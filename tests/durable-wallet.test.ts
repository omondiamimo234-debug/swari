import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  DurableWalletService,
  type DocRefLike,
  type DocSnapLike,
  type DurableDbAdapter,
  type TxLike,
} from '../serverDurableWallet.ts';

/**
 * Isolated in-memory Firestore-semantics transaction emulator.
 * - Deep-clones all reads and writes (zero accidental shared references).
 * - Enforces Firestore's strict "all reads before writes" rule.
 * - Tracks per-document version counters and retries conflicting concurrent transactions
 *   (optimistic concurrency control), guaranteeing real race-condition testing.
 * - Aborted/throwing transactions leave database state untouched.
 */
class InMemoryFirestoreEmulator implements DurableDbAdapter {
  private readonly docs = new Map<string, Record<string, unknown>>();
  private readonly versions = new Map<string, number>();

  private clone<T>(value: T): T {
    return JSON.parse(JSON.stringify(value));
  }

  seedRaw(docPath: string, data: Record<string, unknown>): void {
    this.docs.set(docPath, this.clone(data));
    this.versions.set(docPath, (this.versions.get(docPath) || 0) + 1);
  }

  peekRaw(docPath: string): Record<string, unknown> | undefined {
    const val = this.docs.get(docPath);
    return val ? this.clone(val) : undefined;
  }

  doc(docPath: string): DocRefLike {
    const self = this;
    return {
      path: docPath,
      async get(): Promise<DocSnapLike> {
        const val = self.docs.get(docPath);
        return {
          exists: val !== undefined,
          data: () => (val !== undefined ? self.clone(val) : undefined),
        };
      },
      async set(data: Record<string, unknown>, opts?: { merge?: boolean }) {
        const next = opts?.merge
          ? { ...(self.docs.get(docPath) || {}), ...self.clone(data) }
          : self.clone(data);
        self.docs.set(docPath, next);
        self.versions.set(docPath, (self.versions.get(docPath) || 0) + 1);
      },
      async update(data: Record<string, unknown>) {
        const cur = self.docs.get(docPath);
        if (!cur) throw new Error(`NOT_FOUND: ${docPath}`);
        self.docs.set(docPath, { ...cur, ...self.clone(data) });
        self.versions.set(docPath, (self.versions.get(docPath) || 0) + 1);
      },
    };
  }

  async runTransaction<T>(fn: (tx: TxLike) => Promise<T>): Promise<T> {
    const maxAttempts = 12;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const readVersions = new Map<string, number>();
      const stagedWrites: Array<{
        op: 'set' | 'update';
        path: string;
        data: Record<string, unknown>;
        merge?: boolean;
      }> = [];
      let wroteYet = false;

      const tx: TxLike = {
        get: async (docRef: DocRefLike): Promise<DocSnapLike> => {
          if (wroteYet) {
            throw new Error(`Firestore transaction violation: read after write on ${docRef.path}`);
          }
          // Yield to microtask/macrotask so concurrent Promise.all transactions actually interleave reads!
          await Promise.resolve();
          if (!readVersions.has(docRef.path)) {
            readVersions.set(docRef.path, this.versions.get(docRef.path) || 0);
          }
          const val = this.docs.get(docRef.path);
          return {
            exists: val !== undefined,
            data: () => (val !== undefined ? this.clone(val) : undefined),
          };
        },
        set: (docRef: DocRefLike, data: Record<string, unknown>, opts?: { merge?: boolean }) => {
          wroteYet = true;
          stagedWrites.push({
            op: 'set',
            path: docRef.path,
            data: this.clone(data),
            merge: opts?.merge,
          });
        },
        update: (docRef: DocRefLike, data: Record<string, unknown>) => {
          wroteYet = true;
          stagedWrites.push({
            op: 'update',
            path: docRef.path,
            data: this.clone(data),
          });
        },
      };

      const result = await fn(tx);

      // Validate snapshot isolation: abort & retry if any read doc changed concurrently.
      let conflict = false;
      for (const [docPath, seenVersion] of readVersions.entries()) {
        if ((this.versions.get(docPath) || 0) !== seenVersion) {
          conflict = true;
          break;
        }
      }
      if (conflict) {
        if (attempt === maxAttempts) {
          throw new Error('Transaction aborted due to persistent contention.');
        }
        continue;
      }

      // Atomic commit of staged writes.
      for (const w of stagedWrites) {
        if (w.op === 'set') {
          const next = w.merge
            ? { ...(this.docs.get(w.path) || {}), ...w.data }
            : w.data;
          this.docs.set(w.path, next);
          this.versions.set(w.path, (this.versions.get(w.path) || 0) + 1);
        } else {
          const cur = this.docs.get(w.path);
          if (!cur) throw new Error(`NOT_FOUND during commit: ${w.path}`);
          this.docs.set(w.path, { ...cur, ...w.data });
          this.versions.set(w.path, (this.versions.get(w.path) || 0) + 1);
        }
      }
      return result;
    }
    throw new Error('Unreachable transaction loop exit.');
  }

  async listSubcollection(parentDocPath: string, subcollectionName: string, limitCount = 100) {
    const prefix = `${parentDocPath}/${subcollectionName}/`;
    const rows: Array<Record<string, unknown>> = [];
    for (const [key, val] of this.docs.entries()) {
      if (key.startsWith(prefix)) {
        const rest = key.slice(prefix.length);
        if (!rest.includes('/')) rows.push(this.clone(val));
      }
    }
    rows.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    return rows.slice(0, limitCount);
  }
}

function makeService(primaryDb: DurableDbAdapter, secondaryDb?: InMemoryFirestoreEmulator) {
  return new DurableWalletService({
    getPrimaryAdapter: () => primaryDb,
    onCommittedMirror: secondaryDb
      ? (account) => {
          secondaryDb.seedRaw(`users/${account.uid}`, {
            uid: account.uid,
            balance: account.availableBalance / 100,
          });
        }
      : undefined,
  });
}

async function run() {
  const results: string[] = [];
  const check = async (name: string, fn: () => Promise<void> | void) => {
    await fn();
    results.push(`PASS: ${name}`);
  };

  // Shared isolated emulator for sequential core ledger tests
  const primary = new InMemoryFirestoreEmulator();
  const secondary = new InMemoryFirestoreEmulator();
  const wallet = makeService(primary, secondary);
  const uid = 'test_user_alpha';

  // 1. Deposit credits once
  await check('1. Deposit credits once', async () => {
    const res = await wallet.creditVerifiedDeposit({
      uid,
      amountCents: 10_000, // KSh 100.00
      reference: 'DEP_REF_001',
      receiptNumber: 'RCP_001',
      provider: 'sasapay',
    });
    assert.equal(res.ok, true);
    assert.equal(res.duplicate, undefined);
    assert.equal(res.account?.availableBalance, 10_000);
    assert.equal(res.account?.totalDeposits, 10_000);
    assert.equal(res.ledgerEntry?.type, 'deposit');
    assert.equal(res.ledgerEntry?.balanceBefore, 0);
    assert.equal(res.ledgerEntry?.balanceAfter, 10_000);
  });

  // 2. Duplicate deposit callback does not credit twice (same ref AND different ref with same receipt)
  await check('2. Duplicate deposit callback does not credit twice', async () => {
    const dupSameRef = await wallet.creditVerifiedDeposit({
      uid,
      amountCents: 10_000,
      reference: 'DEP_REF_001',
      receiptNumber: 'RCP_001',
    });
    assert.equal(dupSameRef.ok, true);
    assert.equal(dupSameRef.duplicate, true);
    assert.equal(dupSameRef.account?.availableBalance, 10_000);

    const dupSameReceiptDiffRef = await wallet.creditVerifiedDeposit({
      uid,
      amountCents: 10_000,
      reference: 'DEP_REF_002_REPLAY',
      receiptNumber: 'RCP_001',
    });
    assert.equal(dupSameReceiptDiffRef.ok, false);
    assert.equal(dupSameReceiptDiffRef.code, 'already_finalized');

    const acct = await wallet.getAccount(uid);
    assert.equal(acct.account?.availableBalance, 10_000);
  });

  // 3. Pending deposit does not credit
  await check('3. Pending deposit does not credit', async () => {
    const res = await wallet.recordNonCompletedDeposit({
      uid,
      amountCents: 50_000,
      reference: 'DEP_PENDING_001',
      status: 'pending',
    });
    assert.equal(res.ok, true);
    assert.equal(res.account?.availableBalance, 10_000);
    assert.equal(res.ledgerEntry?.status, 'pending');
    assert.equal(res.ledgerEntry?.direction, 'none');
  });

  // 4. Failed deposit does not credit
  await check('4. Failed deposit does not credit', async () => {
    const res = await wallet.recordNonCompletedDeposit({
      uid,
      amountCents: 25_000,
      reference: 'DEP_FAILED_001',
      status: 'failed',
    });
    assert.equal(res.ok, true);
    assert.equal(res.account?.availableBalance, 10_000);
    assert.equal(res.ledgerEntry?.status, 'failed');
  });

  // 5. Stake deduction succeeds with sufficient balance
  await check('5. Stake deduction succeeds with sufficient balance', async () => {
    const res = await wallet.deductBetStake({
      uid,
      stakeCents: 3_000, // KSh 30.00
      betId: 'BET_001',
    });
    assert.equal(res.ok, true);
    assert.equal(res.account?.availableBalance, 7_000);
    assert.equal(res.account?.totalStakes, 3_000);

    // Duplicate stake for same betId must not deduct twice
    const dupStake = await wallet.deductBetStake({
      uid,
      stakeCents: 3_000,
      betId: 'BET_001',
    });
    assert.equal(dupStake.ok, true);
    assert.equal(dupStake.duplicate, true);
    assert.equal(dupStake.account?.availableBalance, 7_000);
  });

  // 6. Insufficient funds rejects bet without mutating wallet
  await check('6. Insufficient funds rejects bet without mutating wallet', async () => {
    const res = await wallet.deductBetStake({
      uid,
      stakeCents: 99_900,
      betId: 'BET_TOO_BIG',
    });
    assert.equal(res.ok, false);
    assert.equal(res.code, 'insufficient_balance');
    const acct = await wallet.getAccount(uid);
    assert.equal(acct.account?.availableBalance, 7_000);
  });

  // 7. Concurrent bets cannot spend the same money twice
  await check('7. Concurrent bets cannot spend the same money twice', async () => {
    const raceDb = new InMemoryFirestoreEmulator();
    const raceWallet = makeService(raceDb);
    const raceUid = 'race_user';
    await raceWallet.creditVerifiedDeposit({
      uid: raceUid,
      amountCents: 10_000, // KSh 100.00
      reference: 'RACE_DEP',
    });

    const [betA, betB] = await Promise.all([
      raceWallet.deductBetStake({ uid: raceUid, stakeCents: 6_000, betId: 'RACE_BET_A' }),
      raceWallet.deductBetStake({ uid: raceUid, stakeCents: 6_000, betId: 'RACE_BET_B' }),
    ]);

    const outcomes = [betA.ok, betB.ok].sort();
    assert.deepEqual(outcomes, [false, true], 'Exactly one concurrent KSh 60 bet on KSh 100 balance must succeed');
    const rejected = !betA.ok ? betA : betB;
    assert.equal(rejected.code, 'insufficient_balance');

    const finalAcct = await raceWallet.getAccount(raceUid);
    assert.equal(finalAcct.account?.availableBalance, 4_000, 'Final balance must be exactly KSh 40.00');
  });

  // 8. Bet loss does not return stake
  await check('8. Bet loss does not return stake', async () => {
    const loss = await wallet.settleBetLoss({
      uid,
      stakeCents: 3_000,
      betId: 'BET_001',
    });
    assert.equal(loss.ok, true);
    assert.equal(loss.ledgerEntry?.direction, 'none');
    assert.equal(loss.account?.availableBalance, 7_000);
  });

  // 9. Winning payout credits once
  await check('9. Winning payout credits once', async () => {
    const stake = await wallet.deductBetStake({ uid, stakeCents: 2_000, betId: 'BET_002' });
    assert.equal(stake.account?.availableBalance, 5_000);

    const win = await wallet.creditBetWin({ uid, payoutCents: 4_500, betId: 'BET_002' });
    assert.equal(win.ok, true);
    assert.equal(win.account?.availableBalance, 9_500);
    assert.equal(win.account?.totalWinnings, 4_500);
  });

  // 10. Duplicate settlement (win->win, loss->win, win->loss) cannot credit twice
  await check('10. Duplicate settlement cannot credit twice', async () => {
    const winAgain = await wallet.creditBetWin({ uid, payoutCents: 4_500, betId: 'BET_002' });
    assert.equal(winAgain.ok, true);
    assert.equal(winAgain.duplicate, true);
    assert.equal(winAgain.account?.availableBalance, 9_500);

    const lossThenWin = await wallet.creditBetWin({ uid, payoutCents: 9_000, betId: 'BET_001' });
    assert.equal(lossThenWin.ok, true);
    assert.equal(lossThenWin.duplicate, true);
    assert.equal(lossThenWin.account?.availableBalance, 9_500);

    const winThenLoss = await wallet.settleBetLoss({ uid, stakeCents: 2_000, betId: 'BET_002' });
    assert.equal(winThenLoss.ok, true);
    assert.equal(winThenLoss.duplicate, true);
    assert.equal(winThenLoss.account?.availableBalance, 9_500);
  });

  // 11. Withdrawal reserves once (available -> reserved)
  await check('11. Withdrawal reserves once', async () => {
    const w1 = await wallet.reserveWithdrawal({
      uid,
      totalDebitCents: 4_000,
      reference: 'WDR_FAIL_001',
    });
    assert.equal(w1.ok, true);
    assert.equal(w1.account?.availableBalance, 5_500);
    assert.equal(w1.account?.reservedBalance, 4_000);

    const wDup = await wallet.reserveWithdrawal({
      uid,
      totalDebitCents: 4_000,
      reference: 'WDR_FAIL_001',
    });
    assert.equal(wDup.ok, true);
    assert.equal(wDup.duplicate, true);
    assert.equal(wDup.account?.availableBalance, 5_500);
    assert.equal(wDup.account?.reservedBalance, 4_000);
  });

  // 12. Failed withdrawal releases reserved funds once
  await check('12. Failed withdrawal releases reserved funds once', async () => {
    const rel1 = await wallet.releaseFailedWithdrawal({
      uid,
      reference: 'WDR_FAIL_001',
      reason: 'Provider timeout confirmed failed',
    });
    assert.equal(rel1.ok, true);
    assert.equal(rel1.account?.availableBalance, 9_500);
    assert.equal(rel1.account?.reservedBalance, 0);

    const relDup = await wallet.releaseFailedWithdrawal({
      uid,
      reference: 'WDR_FAIL_001',
      reason: 'Duplicate failure webhook',
    });
    assert.equal(relDup.ok, true);
    assert.equal(relDup.duplicate, true);
    assert.equal(relDup.account?.availableBalance, 9_500);
    assert.equal(relDup.account?.reservedBalance, 0);
  });

  // 13. Successful (paid) withdrawal cannot be refunded/released
  await check('13. Successful withdrawal cannot be refunded/released', async () => {
    const resv = await wallet.reserveWithdrawal({
      uid,
      totalDebitCents: 5_000,
      reference: 'WDR_PAID_001',
    });
    assert.equal(resv.ok, true);
    assert.equal(resv.account?.availableBalance, 4_500);
    assert.equal(resv.account?.reservedBalance, 5_000);

    const paid = await wallet.confirmWithdrawalPaid({
      uid,
      reference: 'WDR_PAID_001',
      receiptNumber: 'MPESA_PAY_999',
    });
    assert.equal(paid.ok, true);
    assert.equal(paid.account?.availableBalance, 4_500);
    assert.equal(paid.account?.reservedBalance, 0);
    assert.equal(paid.account?.totalWithdrawals, 5_000);

    const tryRelease = await wallet.releaseFailedWithdrawal({
      uid,
      reference: 'WDR_PAID_001',
      reason: 'Erroneous late failure callback',
    });
    assert.equal(tryRelease.ok, false);
    assert.equal(tryRelease.code, 'already_finalized');

    const acct = await wallet.getAccount(uid);
    assert.equal(acct.account?.availableBalance, 4_500);
  });

  // 14. Refresh (fresh read) does not restore spent money
  await check('14. Refresh does not restore spent money', async () => {
    const fresh = await wallet.getAccount(uid);
    assert.equal(fresh.ok, true);
    assert.equal(fresh.account?.availableBalance, 4_500);
    assert.equal(fresh.account?.reservedBalance, 0);
  });

  // 15. Server restart (brand-new DurableWalletService instance over same primary DB) does not restore lost money
  await check('15. Server restart does not restore lost money', async () => {
    const restartedWallet = makeService(primary);
    const afterRestart = await restartedWallet.getAccount(uid);
    assert.equal(afterRestart.ok, true);
    assert.equal(afterRestart.account?.availableBalance, 4_500);
    assert.equal(afterRestart.account?.totalDeposits, 10_000);
    assert.equal(afterRestart.account?.totalWithdrawals, 5_000);
  });

  // 16. Old users/{uid}.balance cannot overwrite newer durable wallet
  await check('16. Old users/{uid}.balance cannot overwrite newer durable wallet', async () => {
    const migDry = await wallet.migrateLegacyUserOnce({
      uid,
      primaryLegacyBalanceCents: 999_900, // stale old value KSh 9,999.00
      dryRun: true,
    });
    assert.equal(migDry.status, 'skipped');
    assert.equal(migDry.newAvailableCents, 4_500);

    const migLive = await wallet.migrateLegacyUserOnce({
      uid,
      primaryLegacyBalanceCents: 999_900,
      dryRun: false,
    });
    assert.equal(migLive.status, 'skipped');
    assert.equal(migLive.newAvailableCents, 4_500);

    // Brand-new legacy user DOES migrate exactly once and refuses re-migration
    const legUid = 'legacy_only_user';
    const first = await wallet.migrateLegacyUserOnce({
      uid: legUid,
      primaryLegacyBalanceCents: 2_500,
      dryRun: false,
    });
    assert.equal(first.status, 'migrated');
    assert.equal(first.newAvailableCents, 2_500);

    // Spend all migrated money to 0, then attempt re-migration with old balance
    await wallet.deductBetStake({ uid: legUid, stakeCents: 2_500, betId: 'LEG_ALL_IN' });
    await wallet.settleBetLoss({ uid: legUid, stakeCents: 2_500, betId: 'LEG_ALL_IN' });
    const reMig = await wallet.migrateLegacyUserOnce({
      uid: legUid,
      primaryLegacyBalanceCents: 2_500,
      dryRun: false,
    });
    assert.equal(reMig.status, 'already_migrated');
    assert.equal(reMig.newAvailableCents, 0);
  });

  // 17. Secondary database cannot resurrect a stale balance
  await check('17. Secondary database cannot resurrect a stale balance', async () => {
    // Pollute secondary mirror with a huge stale balance while primary has 0
    const spentUid = 'legacy_only_user';
    secondary.seedRaw(`users/${spentUid}`, { uid: spentUid, balance: 50_000 });
    secondary.seedRaw(`walletAccounts/${spentUid}`, { uid: spentUid, availableBalance: 5_000_000 });

    const acct = await wallet.getAccount(spentUid);
    assert.equal(acct.ok, true);
    assert.equal(acct.account?.availableBalance, 0, 'Secondary mirror MUST never be read as balance authority');
  });

  // 18. Customer cannot modify another customer's wallet (firestore.rules + server ownership contract)
  await check('18. Customer cannot modify another customer wallet (rules contract)', async () => {
    const rules = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
    assert.match(rules, /match \/walletAccounts\/\{userId\}[\s\S]*allow get: if isValidId\(userId\) && \(isOwner\(userId\) \|\| isAdmin\(\)\);/);
    assert.match(rules, /match \/walletAccounts\/\{userId\}[\s\S]*allow create, update, delete: if false;/);
    assert.match(rules, /match \/ledger\/\{transactionId\}[\s\S]*allow create, update, delete: if false;/);
    assert.match(rules, /match \/walletIdempotency\/\{keyId\}[\s\S]*allow read, write: if false;/);
    assert.match(rules, /match \/walletMigrations\/\{userId\}[\s\S]*allow get, list: if isAdmin\(\);/);
    assert.match(rules, /match \/walletMigrations\/\{userId\}[\s\S]*allow create, update, delete: if false;/);
  });

  // 19. Customer cannot access admin wallet operations (route auth middleware + withdrawal ownership check)
  await check('19. Customer cannot access admin wallet operations', async () => {
    const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
    assert.match(serverSrc, /app\.get\('\/api\/admin\/wallet\/status',\s*requireFirebaseAuth,\s*requireAdminAuth/);
    assert.match(serverSrc, /app\.get\('\/api\/admin\/wallet\/accounts\/:uid',\s*requireFirebaseAuth,\s*requireAdminAuth/);
    assert.match(serverSrc, /app\.post\('\/api\/admin\/wallet\/adjust',\s*requireFirebaseAuth,\s*requireAdminAuth/);
    assert.match(serverSrc, /app\.post\('\/api\/admin\/wallet\/migration-report',\s*requireFirebaseAuth,\s*requireAdminAuth/);

    // Also verify cross-user withdrawal release is rejected in DurableWalletService
    await wallet.reserveWithdrawal({ uid, totalDebitCents: 500, reference: 'WDR_OWNER_LOCK' });
    const crossUserRelease = await wallet.releaseFailedWithdrawal({
      uid: 'intruder_uid',
      reference: 'WDR_OWNER_LOCK',
      reason: 'Attempted cross-account hijack',
    });
    assert.equal(crossUserRelease.ok, false);
    assert.equal(crossUserRelease.code, 'unauthorized');
  });

  // 20. Admin adjustment creates an auditable immutable ledger entry with actor & reason
  await check('20. Admin adjustment creates auditable ledger entry', async () => {
    const missingReason = await wallet.adminAdjustWallet({
      uid,
      deltaCents: 1_000,
      kind: 'real',
      reference: 'ADJ_NO_REASON',
      reason: 'no',
      actor: 'admin@swaribet.test',
    });
    assert.equal(missingReason.ok, false);
    assert.equal(missingReason.code, 'reason_required');

    const adj = await wallet.adminAdjustWallet({
      uid,
      deltaCents: -1_000,
      kind: 'real',
      reference: 'ADJ_AUDIT_001',
      reason: 'Chargeback reconciliation verified',
      actor: 'admin@swaribet.test',
    });
    assert.equal(adj.ok, true);
    assert.equal(adj.ledgerEntry?.type, 'admin_adjustment');
    assert.equal(adj.ledgerEntry?.actor, 'admin@swaribet.test');
    assert.match(adj.ledgerEntry?.description || '', /Chargeback reconciliation verified/);

    // Verify full ledger contains immutable audit entries
    const ledger = await wallet.listLedger(uid, 50);
    assert.equal(ledger.ok, true);
    assert.ok(ledger.entries.some((e) => e.reference === 'ADJ_AUDIT_001' && e.actor === 'admin@swaribet.test'));
    assert.ok(ledger.entries.some((e) => e.reference === 'DEP_REF_001' && e.type === 'deposit'));
  });

  // 21. Exact deposit amount regression: 0 balance + KES 45 deposit must credit EXACTLY KES 45.00 once
  await check('21. Exact deposit amount regression (0 + 45 = 45, no bonus doubling, no dup)', async () => {
    const exactDb = new InMemoryFirestoreEmulator();
    const exactWallet = makeService(exactDb);
    const exactUid = 'exact_45_user';

    const calls = await Promise.all([
      exactWallet.creditVerifiedDeposit({
        uid: exactUid,
        amountCents: 4_500,
        reference: 'DEP_EXACT_45',
        receiptNumber: 'RCP_EXACT_45',
        provider: 'sasapay',
        grantWelcomeBonusUpToCents: 0,
      }),
      exactWallet.creditVerifiedDeposit({
        uid: exactUid,
        amountCents: 4_500,
        reference: 'DEP_EXACT_45',
        receiptNumber: 'RCP_EXACT_45',
        provider: 'sasapay',
        grantWelcomeBonusUpToCents: 0,
      }),
      exactWallet.creditVerifiedDeposit({
        uid: exactUid,
        amountCents: 4_500,
        reference: 'DEP_EXACT_45_ALT',
        receiptNumber: 'RCP_EXACT_45',
        provider: 'sasapay',
        grantWelcomeBonusUpToCents: 0,
      }),
    ]);

    const creditedNow = calls.filter((c) => c.ok && !c.duplicate);
    assert.equal(creditedNow.length, 1, 'Exactly one concurrent deposit credit call may mutate balance');
    const finalAcct = await exactWallet.getAccount(exactUid);
    assert.equal(finalAcct.account?.availableBalance, 4_500, 'Final balance must be exact KES 45.00');
    assert.equal(finalAcct.account?.totalDeposits, 4_500, 'Total deposits must be exact KES 45.00');
    assert.equal(finalAcct.account?.welcomeBonusClaimed, false, 'No surprise welcome bonus should be claimed');
  });

  for (const line of results) console.log(line);
  console.log(`\nTotal passed: ${results.length}/21`);
}

run().catch((err) => {
  console.error('TEST SUITE FAILED:', err);
  process.exit(1);
});
