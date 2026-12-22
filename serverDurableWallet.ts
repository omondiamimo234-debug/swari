import crypto from 'node:crypto';
import type { Firestore } from 'firebase-admin/firestore';

/**
 * Durable, Firestore-transaction-backed Wallet & Immutable Ledger Engine.
 *
 * Financial Invariants:
 * - One PRIMARY Firestore database is the sole authoritative financial source of truth.
 * - Secondary databases are strictly post-commit best-effort mirrors; NEVER read as balance authority.
 * - All monetary math uses safe integers in minor units (KES cents = KES * 100). No floats.
 * - Every mutation runs inside an atomic Firestore transaction (all reads before writes).
 * - External payment providers are NEVER called inside a transaction callback.
 * - Ledger records are strictly immutable (append-only). Mistakes use offsetting reversal entries.
 */

export type DurableLedgerType =
  | 'opening_migration'
  | 'deposit'
  | 'stake'
  | 'win'
  | 'loss_settlement'
  | 'refund'
  | 'withdrawal_reserve'
  | 'withdrawal_paid'
  | 'withdrawal_release'
  | 'admin_adjustment'
  | 'welcome_bonus'
  | 'reversal';

export type DurableLedgerDirection = 'credit' | 'debit' | 'none';
export type DurableLedgerStatus = 'completed' | 'pending' | 'failed' | 'reversed';

export interface WalletAccountDoc {
  uid: string;
  currency: string;
  /** Integer minor units (KES cents). Withdrawable real-money balance. */
  availableBalance: number;
  /** Integer minor units (KES cents). Reserved for pending/in-flight withdrawals. */
  reservedBalance: number;
  /** Integer minor units (KES cents). Non-withdrawable promo/bonus chips. */
  fakeBalance: number;
  /** Cumulative integer cents. */
  totalDeposits: number;
  totalWithdrawals: number;
  totalStakes: number;
  totalWinnings: number;
  accountVersion: number;
  migrationStatus: 'initialized' | 'migrated';
  migrationSource?: string;
  welcomeBonusClaimed?: boolean;
  welcomeBonusAmountCents?: number;
  casinoWagerProgressCents?: number;
  casinoWagerRequiredCents?: number;
  createdAt: string;
  updatedAt: string;
}

export interface DurableLedgerRecord {
  transactionId: string;
  uid: string;
  type: DurableLedgerType;
  direction: DurableLedgerDirection;
  /** Positive integer minor units (KES cents). */
  amount: number;
  currency: string;
  balanceBefore: number;
  balanceAfter: number;
  reservedBefore: number;
  reservedAfter: number;
  reference: string;
  idempotencyKey: string;
  status: DurableLedgerStatus;
  description: string;
  actor: string;
  createdAt: string;
  verifiedAt?: string;
  receiptNumber?: string;
  reversesTransactionId?: string;
  metadata?: Record<string, string | number | boolean>;
}

export interface WalletMigrationReportRow {
  uid: string;
  status: 'migrated' | 'already_migrated' | 'skipped' | 'failed';
  legacyBalanceCents: number;
  newAvailableCents: number;
  reason: string;
}

export interface WalletMigrationReport {
  dryRun: boolean;
  generatedAt: string;
  totalScanned: number;
  migratedCount: number;
  alreadyMigratedCount: number;
  skippedCount: number;
  failedCount: number;
  totalMigratedCents: number;
  rows: WalletMigrationReportRow[];
}

export interface DurableWalletOpResult {
  ok: boolean;
  duplicate?: boolean;
  code?:
    | 'primary_db_unavailable'
    | 'invalid_amount'
    | 'invalid_currency'
    | 'invalid_reference'
    | 'insufficient_balance'
    | 'reason_required'
    | 'not_found'
    | 'already_finalized'
    | 'already_reversed'
    | 'unauthorized'
    | 'conflict';
  error?: string;
  transactionId?: string;
  account?: WalletAccountDoc;
  ledgerEntry?: DurableLedgerRecord;
}

export interface DocSnapLike {
  exists: boolean;
  data(): Record<string, unknown> | undefined;
}

export interface DocRefLike {
  readonly path: string;
  get(): Promise<DocSnapLike>;
  set(data: Record<string, unknown>, opts?: { merge?: boolean }): Promise<unknown>;
  update(data: Record<string, unknown>): Promise<unknown>;
}

export interface TxLike {
  get(ref: DocRefLike): Promise<DocSnapLike>;
  set(ref: DocRefLike, data: Record<string, unknown>, opts?: { merge?: boolean }): void;
  update(ref: DocRefLike, data: Record<string, unknown>): void;
}

export interface DurableDbAdapter {
  doc(path: string): DocRefLike;
  runTransaction<T>(fn: (tx: TxLike) => Promise<T>): Promise<T>;
  listSubcollection?(parentDocPath: string, subcollectionName: string, limitCount?: number): Promise<Array<Record<string, unknown>>>;
}

/**
 * Wrap a real firebase-admin Firestore instance into DurableDbAdapter.
 */
export function wrapFirestoreAdmin(db: Firestore): DurableDbAdapter {
  return {
    doc(docPath: string): DocRefLike {
      const ref = db.doc(docPath);
      return {
        path: docPath,
        async get() {
          const snap = await ref.get();
          return { exists: snap.exists, data: () => snap.data() as Record<string, unknown> | undefined };
        },
        set(data, opts) {
          return opts ? ref.set(data, opts) : ref.set(data);
        },
        update(data) {
          return ref.update(data);
        },
      };
    },
    runTransaction<T>(fn: (tx: TxLike) => Promise<T>): Promise<T> {
      return db.runTransaction(async (fsTx) => {
        const wrapped: TxLike = {
          async get(docRef) {
            const snap = await fsTx.get(db.doc(docRef.path));
            return { exists: snap.exists, data: () => snap.data() as Record<string, unknown> | undefined };
          },
          set(docRef, data, opts) {
            if (opts) {
              fsTx.set(db.doc(docRef.path), data, opts);
            } else {
              fsTx.set(db.doc(docRef.path), data);
            }
          },
          update(docRef, data) {
            fsTx.update(db.doc(docRef.path), data);
          },
        };
        return fn(wrapped);
      });
    },
    async listSubcollection(parentDocPath: string, subcollectionName: string, limitCount = 100) {
      const snap = await db
        .doc(parentDocPath)
        .collection(subcollectionName)
        .orderBy('createdAt', 'desc')
        .limit(limitCount)
        .get();
      return snap.docs.map((d) => d.data() as Record<string, unknown>);
    },
  };
}

export const MAX_AMOUNT_CENTS = 5_000_000_000; // KES 50,000,000.00 hard ceiling
const VALID_CURRENCY = 'KES';

export function majorToCentsSafe(amount: number): number {
  if (!Number.isFinite(amount)) return NaN;
  const rounded = Math.round(amount * 100);
  if (!Number.isSafeInteger(rounded)) return NaN;
  return rounded;
}

export function centsToMajor(cents: number): number {
  if (!Number.isFinite(cents)) return 0;
  return Number((Math.trunc(cents) / 100).toFixed(2));
}

export function isValidMinorAmount(cents: number, allowZero = false): boolean {
  if (!Number.isSafeInteger(cents)) return false;
  if (allowZero ? cents < 0 : cents <= 0) return false;
  return cents <= MAX_AMOUNT_CENTS;
}

function hashKey(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex').slice(0, 48);
}

function makeTxId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(5).toString('hex')}`;
}

function normalizeDocId(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 120);
}

function defaultAccount(uid: string, nowIso: string, currency = VALID_CURRENCY): WalletAccountDoc {
  return {
    uid,
    currency,
    availableBalance: 0,
    reservedBalance: 0,
    fakeBalance: 0,
    totalDeposits: 0,
    totalWithdrawals: 0,
    totalStakes: 0,
    totalWinnings: 0,
    accountVersion: 0,
    migrationStatus: 'initialized',
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

function parseAccount(uid: string, raw: Record<string, unknown> | undefined, nowIso: string): WalletAccountDoc {
  if (!raw) return defaultAccount(uid, nowIso);
  const toSafeInt = (v: unknown) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return 0;
    return Math.max(0, Math.min(MAX_AMOUNT_CENTS * 10, Math.trunc(n)));
  };
  return {
    uid: String(raw.uid || uid),
    currency: String(raw.currency || VALID_CURRENCY).toUpperCase(),
    availableBalance: toSafeInt(raw.availableBalance),
    reservedBalance: toSafeInt(raw.reservedBalance),
    fakeBalance: toSafeInt(raw.fakeBalance),
    totalDeposits: toSafeInt(raw.totalDeposits),
    totalWithdrawals: toSafeInt(raw.totalWithdrawals),
    totalStakes: toSafeInt(raw.totalStakes),
    totalWinnings: toSafeInt(raw.totalWinnings),
    accountVersion: toSafeInt(raw.accountVersion),
    migrationStatus: raw.migrationStatus === 'migrated' ? 'migrated' : 'initialized',
    ...(raw.migrationSource ? { migrationSource: String(raw.migrationSource) } : {}),
    welcomeBonusClaimed: Boolean(raw.welcomeBonusClaimed),
    welcomeBonusAmountCents: toSafeInt(raw.welcomeBonusAmountCents),
    casinoWagerProgressCents: toSafeInt(raw.casinoWagerProgressCents),
    casinoWagerRequiredCents: toSafeInt(raw.casinoWagerRequiredCents),
    createdAt: typeof raw.createdAt === 'string' && raw.createdAt ? raw.createdAt : nowIso,
    updatedAt: typeof raw.updatedAt === 'string' && raw.updatedAt ? raw.updatedAt : nowIso,
  };
}

export interface DurableWalletOptions {
  /** Resolves the configured PRIMARY Firestore database adapter. Never return a secondary mirror here. */
  getPrimaryAdapter: () => Promise<DurableDbAdapter | null> | DurableDbAdapter | null;
  /** Optional post-commit mirror callback (legacy users/playerSummaries + secondary DB). Never throws. */
  onCommittedMirror?: (account: WalletAccountDoc, entry?: DurableLedgerRecord) => Promise<void> | void;
  /** Optional logger for operational visibility of mirror failures (does not reverse committed transactions). */
  logMirrorFailure?: (uid: string, err: unknown) => void;
}

export class DurableWalletService {
  private readonly getPrimaryAdapter: DurableWalletOptions['getPrimaryAdapter'];
  private readonly onCommittedMirror?: DurableWalletOptions['onCommittedMirror'];
  private readonly logMirrorFailure?: DurableWalletOptions['logMirrorFailure'];

  constructor(options: DurableWalletOptions) {
    this.getPrimaryAdapter = options.getPrimaryAdapter;
    this.onCommittedMirror = options.onCommittedMirror;
    this.logMirrorFailure = options.logMirrorFailure;
  }

  private async requireDb(): Promise<DurableDbAdapter | null> {
    const adapter = await this.getPrimaryAdapter();
    return adapter || null;
  }

  private scheduleMirror(account: WalletAccountDoc, entry?: DurableLedgerRecord): void {
    if (!this.onCommittedMirror) return;
    Promise.resolve()
      .then(() => this.onCommittedMirror!(account, entry))
      .catch((err) => {
        if (this.logMirrorFailure) {
          this.logMirrorFailure(account.uid, err);
        } else {
          console.error(`[durable-wallet] mirror_failed uid=${account.uid}:`, err instanceof Error ? err.message : err);
        }
      });
  }

  private unavailable(): DurableWalletOpResult {
    return {
      ok: false,
      code: 'primary_db_unavailable',
      error:
        'Primary Firestore database credentials are not configured on the server. Set FIREBASE_SERVICE_ACCOUNT_JSON before processing financial writes.',
    };
  }

  async isAvailable(): Promise<boolean> {
    return Boolean(await this.requireDb());
  }

  async getAccount(uid: string): Promise<DurableWalletOpResult> {
    const cleanUid = normalizeDocId(uid);
    if (!cleanUid) return { ok: false, code: 'unauthorized', error: 'Invalid user ID.' };
    const db = await this.requireDb();
    if (!db) return this.unavailable();
    const snap = await db.doc(`walletAccounts/${cleanUid}`).get();
    const nowIso = new Date().toISOString();
    return { ok: true, account: parseAccount(cleanUid, snap.exists ? snap.data() : undefined, nowIso) };
  }

  async listLedger(uid: string, limitCount = 100): Promise<{ ok: boolean; entries: DurableLedgerRecord[]; error?: string }> {
    const cleanUid = normalizeDocId(uid);
    if (!cleanUid) return { ok: false, entries: [], error: 'Invalid user ID.' };
    const db = await this.requireDb();
    if (!db) return { ok: false, entries: [], error: this.unavailable().error };
    if (!db.listSubcollection) return { ok: true, entries: [] };
    const rows = await db.listSubcollection(`walletAccounts/${cleanUid}`, 'ledger', Math.min(250, Math.max(1, limitCount)));
    return { ok: true, entries: rows as unknown as DurableLedgerRecord[] };
  }

  /**
   * 1. Verified Deposit Credit (atomic, strictly idempotent on BOTH reference and provider receipt).
   */
  async creditVerifiedDeposit(params: {
    uid: string;
    amountCents: number;
    currency?: string;
    reference: string;
    receiptNumber?: string;
    provider?: string;
    description?: string;
    actor?: string;
    verifiedAt?: string;
    grantWelcomeBonusUpToCents?: number;
    casinoWagerRequiredCents?: number;
  }): Promise<DurableWalletOpResult & { bonusCents?: number }> {
    const cleanUid = normalizeDocId(params.uid);
    const currency = String(params.currency || VALID_CURRENCY).toUpperCase();
    const reference = String(params.reference || '').trim().slice(0, 120);
    const receipt = String(params.receiptNumber || '').trim().slice(0, 80);

    if (!cleanUid) return { ok: false, code: 'unauthorized', error: 'Missing user ID.' };
    if (currency !== VALID_CURRENCY) return { ok: false, code: 'invalid_currency', error: `Unsupported currency: ${currency}` };
    if (!isValidMinorAmount(params.amountCents)) return { ok: false, code: 'invalid_amount', error: 'Deposit amount must be a positive integer in cents.' };
    if (!reference) return { ok: false, code: 'invalid_reference', error: 'Deposit reference is required.' };

    const db = await this.requireDb();
    if (!db) return this.unavailable();

    const idemKey = `deposit:${reference}`;
    const idemRef = db.doc(`walletIdempotency/${hashKey(idemKey)}`);
    const receiptLockRef = receipt ? db.doc(`walletIdempotency/${hashKey(`receipt:${receipt}`)}`) : null;
    const acctRef = db.doc(`walletAccounts/${cleanUid}`);
    const nowIso = new Date().toISOString();
    const verifiedAt = params.verifiedAt || nowIso;

    const result = await db.runTransaction(async (tx): Promise<DurableWalletOpResult & { bonusCents?: number }> => {
      // ALL READS FIRST
      const [idemSnap, acctSnap, receiptSnap] = await Promise.all([
        tx.get(idemRef),
        tx.get(acctRef),
        receiptLockRef ? tx.get(receiptLockRef) : Promise.resolve(null),
      ]);

      const current = parseAccount(cleanUid, acctSnap.exists ? acctSnap.data() : undefined, nowIso);
      if (idemSnap.exists) {
        const existingTxId = String(idemSnap.data()?.transactionId || '');
        return { ok: true, duplicate: true, transactionId: existingTxId, account: current };
      }
      if (receiptSnap && receiptSnap.exists) {
        const existingRef = String(receiptSnap.data()?.reference || '');
        if (existingRef && existingRef !== reference) {
          return {
            ok: false,
            code: 'already_finalized',
            error: `Provider receipt ${receipt} was already credited under reference ${existingRef}.`,
            account: current,
          };
        }
        return { ok: true, duplicate: true, transactionId: String(receiptSnap.data()?.transactionId || ''), account: current };
      }

      const maxWelcomeCents = Math.max(0, Math.trunc(Number(params.grantWelcomeBonusUpToCents) || 0));
      const eligibleBonus =
        maxWelcomeCents > 0 && !current.welcomeBonusClaimed && current.totalDeposits === 0;
      const bonusCents = eligibleBonus ? Math.min(maxWelcomeCents, params.amountCents) : 0;
      const wagerReqCents =
        bonusCents > 0
          ? Math.max(100, Math.trunc(Number(params.casinoWagerRequiredCents) || 1_000_000))
          : current.casinoWagerRequiredCents || 0;

      const nextAfterDeposit = current.availableBalance + params.amountCents;
      const nextAvailable = nextAfterDeposit + bonusCents;
      if (!Number.isSafeInteger(nextAvailable) || nextAvailable > MAX_AMOUNT_CENTS * 10) {
        return { ok: false, code: 'invalid_amount', error: 'Deposit exceeds account balance limit.', account: current };
      }

      const txId = makeTxId('dep');
      const bonusTxId = bonusCents > 0 ? makeTxId('wbon') : '';
      const nextAccount: WalletAccountDoc = {
        ...current,
        availableBalance: nextAvailable,
        totalDeposits: current.totalDeposits + params.amountCents,
        ...(bonusCents > 0
          ? {
              welcomeBonusClaimed: true,
              welcomeBonusAmountCents: bonusCents,
              casinoWagerProgressCents: 0,
              casinoWagerRequiredCents: wagerReqCents,
            }
          : {}),
        accountVersion: current.accountVersion + (bonusCents > 0 ? 2 : 1),
        updatedAt: nowIso,
      };
      const entry: DurableLedgerRecord = {
        transactionId: txId,
        uid: cleanUid,
        type: 'deposit',
        direction: 'credit',
        amount: params.amountCents,
        currency,
        balanceBefore: current.availableBalance,
        balanceAfter: nextAfterDeposit,
        reservedBefore: current.reservedBalance,
        reservedAfter: current.reservedBalance,
        reference,
        idempotencyKey: idemKey,
        status: 'completed',
        description: String(params.description || `Verified deposit ${receipt || reference}`).slice(0, 180),
        actor: String(params.actor || `provider:${params.provider || 'sasapay'}`).slice(0, 80),
        createdAt: nowIso,
        verifiedAt,
        ...(receipt ? { receiptNumber: receipt } : {}),
      };

      // WRITES ONLY AFTER ALL READS
      tx.set(acctRef, nextAccount as unknown as Record<string, unknown>);
      tx.set(db.doc(`walletAccounts/${cleanUid}/ledger/${txId}`), entry as unknown as Record<string, unknown>);
      if (bonusCents > 0 && bonusTxId) {
        const bonusEntry: DurableLedgerRecord = {
          transactionId: bonusTxId,
          uid: cleanUid,
          type: 'welcome_bonus',
          direction: 'credit',
          amount: bonusCents,
          currency,
          balanceBefore: nextAfterDeposit,
          balanceAfter: nextAvailable,
          reservedBefore: current.reservedBalance,
          reservedAfter: current.reservedBalance,
          reference: `wbon_${reference}`,
          idempotencyKey: `welcome_bonus:${cleanUid}`,
          status: 'completed',
          description: `100% First-Time Real Bonus (Play KES ${centsToMajor(wagerReqCents).toLocaleString()} Casino to Withdraw)`,
          actor: 'promo:welcome_bonus',
          createdAt: nowIso,
          verifiedAt,
        };
        tx.set(db.doc(`walletAccounts/${cleanUid}/ledger/${bonusTxId}`), bonusEntry as unknown as Record<string, unknown>);
      }
      tx.set(idemRef, { uid: cleanUid, transactionId: txId, reference, type: 'deposit', createdAt: nowIso });
      if (receiptLockRef) {
        tx.set(receiptLockRef, { uid: cleanUid, transactionId: txId, reference, receiptNumber: receipt, createdAt: nowIso });
      }
      return { ok: true, transactionId: txId, bonusCents, account: nextAccount, ledgerEntry: entry };
    });

    if (result.ok && !result.duplicate && result.account) {
      this.scheduleMirror(result.account, result.ledgerEntry);
    }
    return result;
  }

  /**
   * Record pending or failed deposit (NEVER modifies balance).
   */
  async recordNonCompletedDeposit(params: {
    uid: string;
    amountCents: number;
    currency?: string;
    reference: string;
    status: 'pending' | 'failed';
    description?: string;
    actor?: string;
  }): Promise<DurableWalletOpResult> {
    const cleanUid = normalizeDocId(params.uid);
    const reference = String(params.reference || '').trim().slice(0, 120);
    if (!cleanUid || !reference) return { ok: false, code: 'invalid_reference', error: 'UID and reference are required.' };
    if (!isValidMinorAmount(params.amountCents, true)) return { ok: false, code: 'invalid_amount', error: 'Invalid deposit amount.' };

    const db = await this.requireDb();
    if (!db) return this.unavailable();

    const idemKey = `deposit_${params.status}:${reference}`;
    const idemRef = db.doc(`walletIdempotency/${hashKey(idemKey)}`);
    const acctRef = db.doc(`walletAccounts/${cleanUid}`);
    const nowIso = new Date().toISOString();

    return db.runTransaction(async (tx): Promise<DurableWalletOpResult> => {
      const [idemSnap, acctSnap] = await Promise.all([tx.get(idemRef), tx.get(acctRef)]);
      const current = parseAccount(cleanUid, acctSnap.exists ? acctSnap.data() : undefined, nowIso);
      if (idemSnap.exists) {
        return { ok: true, duplicate: true, transactionId: String(idemSnap.data()?.transactionId || ''), account: current };
      }
      const txId = makeTxId(params.status === 'pending' ? 'depp' : 'depf');
      const entry: DurableLedgerRecord = {
        transactionId: txId,
        uid: cleanUid,
        type: 'deposit',
        direction: 'none',
        amount: params.amountCents,
        currency: String(params.currency || VALID_CURRENCY).toUpperCase(),
        balanceBefore: current.availableBalance,
        balanceAfter: current.availableBalance,
        reservedBefore: current.reservedBalance,
        reservedAfter: current.reservedBalance,
        reference,
        idempotencyKey: idemKey,
        status: params.status,
        description: String(params.description || `Deposit ${params.status} — balance unchanged`).slice(0, 180),
        actor: String(params.actor || 'provider:sasapay').slice(0, 80),
        createdAt: nowIso,
      };
      tx.set(db.doc(`walletAccounts/${cleanUid}/ledger/${txId}`), entry as unknown as Record<string, unknown>);
      tx.set(idemRef, { uid: cleanUid, transactionId: txId, reference, type: `deposit_${params.status}`, createdAt: nowIso });
      return { ok: true, transactionId: txId, account: current, ledgerEntry: entry };
    });
  }

  /**
   * 2. Atomic Bet Stake Deduction (rejects insufficient funds, blocks duplicate stake).
   */
  async deductBetStake(params: {
    uid: string;
    stakeCents: number;
    betId: string;
    currency?: string;
    description?: string;
    actor?: string;
    consumeFakeFirst?: boolean;
    isCasinoWager?: boolean;
  }): Promise<DurableWalletOpResult> {
    const cleanUid = normalizeDocId(params.uid);
    const betId = String(params.betId || '').trim().slice(0, 120);
    const currency = String(params.currency || VALID_CURRENCY).toUpperCase();
    if (!cleanUid) return { ok: false, code: 'unauthorized', error: 'Missing user ID.' };
    if (currency !== VALID_CURRENCY) return { ok: false, code: 'invalid_currency', error: `Unsupported currency: ${currency}` };
    if (!isValidMinorAmount(params.stakeCents)) return { ok: false, code: 'invalid_amount', error: 'Stake must be greater than zero.' };
    if (!betId) return { ok: false, code: 'invalid_reference', error: 'Bet reference is required.' };

    const db = await this.requireDb();
    if (!db) return this.unavailable();

    const idemKey = `stake:${cleanUid}:${betId}`;
    const idemRef = db.doc(`walletIdempotency/${hashKey(idemKey)}`);
    const acctRef = db.doc(`walletAccounts/${cleanUid}`);
    const nowIso = new Date().toISOString();

    const result = await db.runTransaction(async (tx): Promise<DurableWalletOpResult> => {
      const [idemSnap, acctSnap] = await Promise.all([tx.get(idemRef), tx.get(acctRef)]);
      const current = parseAccount(cleanUid, acctSnap.exists ? acctSnap.data() : undefined, nowIso);
      if (idemSnap.exists) {
        return { ok: true, duplicate: true, transactionId: String(idemSnap.data()?.transactionId || ''), account: current };
      }

      const useFake = Boolean(params.consumeFakeFirst);
      const fakeAvailable = useFake ? current.fakeBalance : 0;
      if (current.availableBalance + fakeAvailable < params.stakeCents) {
        return {
          ok: false,
          code: 'insufficient_balance',
          error: `Insufficient balance. Available KSh ${centsToMajor(current.availableBalance).toFixed(2)}.`,
          account: current,
        };
      }

      const fakeUsed = useFake ? Math.min(current.fakeBalance, params.stakeCents) : 0;
      const realUsed = params.stakeCents - fakeUsed;
      const nextAvailable = current.availableBalance - realUsed;
      const nextFake = current.fakeBalance - fakeUsed;
      const nextCasinoWagerProgress =
        params.isCasinoWager &&
        realUsed > 0 &&
        current.welcomeBonusClaimed &&
        (current.casinoWagerRequiredCents || 0) > 0
          ? Math.min(MAX_AMOUNT_CENTS * 10, (current.casinoWagerProgressCents || 0) + realUsed)
          : current.casinoWagerProgressCents || 0;

      const txId = makeTxId('stk');
      const nextAccount: WalletAccountDoc = {
        ...current,
        availableBalance: nextAvailable,
        fakeBalance: nextFake,
        totalStakes: current.totalStakes + params.stakeCents,
        ...(current.welcomeBonusClaimed
          ? { casinoWagerProgressCents: nextCasinoWagerProgress }
          : {}),
        accountVersion: current.accountVersion + 1,
        updatedAt: nowIso,
      };
      const entry: DurableLedgerRecord = {
        transactionId: txId,
        uid: cleanUid,
        type: 'stake',
        direction: realUsed > 0 ? 'debit' : 'none',
        amount: params.stakeCents,
        currency,
        balanceBefore: current.availableBalance,
        balanceAfter: nextAvailable,
        reservedBefore: current.reservedBalance,
        reservedAfter: current.reservedBalance,
        reference: betId,
        idempotencyKey: idemKey,
        status: 'completed',
        description: String(params.description || `Bet stake ${betId}`).slice(0, 180),
        actor: String(params.actor || cleanUid).slice(0, 80),
        createdAt: nowIso,
        metadata: {
          realUsedCents: realUsed,
          fakeUsedCents: fakeUsed,
          isCasinoWager: Boolean(params.isCasinoWager),
        },
      };

      tx.set(acctRef, nextAccount as unknown as Record<string, unknown>);
      tx.set(db.doc(`walletAccounts/${cleanUid}/ledger/${txId}`), entry as unknown as Record<string, unknown>);
      tx.set(idemRef, { uid: cleanUid, transactionId: txId, reference: betId, type: 'stake', createdAt: nowIso });
      return { ok: true, transactionId: txId, account: nextAccount, ledgerEntry: entry };
    });

    if (result.ok && !result.duplicate && result.account) {
      this.scheduleMirror(result.account, result.ledgerEntry);
    }
    return result;
  }

  /**
   * Adjust casino wager progress when a pre-flight casino bet is cancelled & refunded.
   */
  async adjustCasinoWagerProgress(params: {
    uid: string;
    deltaCents: number;
    reference: string;
  }): Promise<DurableWalletOpResult> {
    const cleanUid = normalizeDocId(params.uid);
    const reference = String(params.reference || '').trim().slice(0, 120);
    if (!cleanUid || !reference) return { ok: false, code: 'invalid_reference', error: 'UID and reference are required.' };
    if (!Number.isSafeInteger(params.deltaCents) || params.deltaCents === 0) {
      return { ok: false, code: 'invalid_amount', error: 'Delta cents must be non-zero.' };
    }
    const db = await this.requireDb();
    if (!db) return this.unavailable();
    const idemRef = db.doc(`walletIdempotency/${hashKey(`wager_adj:${cleanUid}:${reference}`)}`);
    const acctRef = db.doc(`walletAccounts/${cleanUid}`);
    const nowIso = new Date().toISOString();
    return db.runTransaction(async (tx): Promise<DurableWalletOpResult> => {
      const [idemSnap, acctSnap] = await Promise.all([tx.get(idemRef), tx.get(acctRef)]);
      const current = parseAccount(cleanUid, acctSnap.exists ? acctSnap.data() : undefined, nowIso);
      if (idemSnap.exists || !current.welcomeBonusClaimed || (current.casinoWagerRequiredCents || 0) <= 0) {
        return { ok: true, duplicate: idemSnap.exists, account: current };
      }
      const nextProgress = Math.max(
        0,
        Math.min(MAX_AMOUNT_CENTS * 10, (current.casinoWagerProgressCents || 0) + params.deltaCents)
      );
      const nextAccount: WalletAccountDoc = {
        ...current,
        casinoWagerProgressCents: nextProgress,
        updatedAt: nowIso,
      };
      tx.set(acctRef, nextAccount as unknown as Record<string, unknown>);
      tx.set(idemRef, { uid: cleanUid, reference, deltaCents: params.deltaCents, createdAt: nowIso });
      return { ok: true, account: nextAccount };
    });
  }

  /**
   * 3. Settle Losing Bet (idempotent, zero balance delta — stake remains deducted forever).
   */
  async settleBetLoss(params: {
    uid: string;
    stakeCents: number;
    betId: string;
    description?: string;
    actor?: string;
  }): Promise<DurableWalletOpResult> {
    const cleanUid = normalizeDocId(params.uid);
    const betId = String(params.betId || '').trim().slice(0, 120);
    if (!cleanUid || !betId) return { ok: false, code: 'invalid_reference', error: 'UID and betId are required.' };
    if (!isValidMinorAmount(params.stakeCents, true)) return { ok: false, code: 'invalid_amount', error: 'Invalid stake amount.' };

    const db = await this.requireDb();
    if (!db) return this.unavailable();

    const settleKey = `settlement:${cleanUid}:${betId}`;
    const settleRef = db.doc(`walletIdempotency/${hashKey(settleKey)}`);
    const acctRef = db.doc(`walletAccounts/${cleanUid}`);
    const nowIso = new Date().toISOString();

    return db.runTransaction(async (tx): Promise<DurableWalletOpResult> => {
      const [settleSnap, acctSnap] = await Promise.all([tx.get(settleRef), tx.get(acctRef)]);
      const current = parseAccount(cleanUid, acctSnap.exists ? acctSnap.data() : undefined, nowIso);
      if (settleSnap.exists) {
        return { ok: true, duplicate: true, transactionId: String(settleSnap.data()?.transactionId || ''), account: current };
      }
      const txId = makeTxId('los');
      const entry: DurableLedgerRecord = {
        transactionId: txId,
        uid: cleanUid,
        type: 'loss_settlement',
        direction: 'none',
        amount: params.stakeCents,
        currency: current.currency,
        balanceBefore: current.availableBalance,
        balanceAfter: current.availableBalance,
        reservedBefore: current.reservedBalance,
        reservedAfter: current.reservedBalance,
        reference: betId,
        idempotencyKey: settleKey,
        status: 'completed',
        description: String(params.description || `Bet ${betId} settled as LOST (stake retained)`).slice(0, 180),
        actor: String(params.actor || 'system:settlement').slice(0, 80),
        createdAt: nowIso,
        verifiedAt: nowIso,
      };
      tx.set(db.doc(`walletAccounts/${cleanUid}/ledger/${txId}`), entry as unknown as Record<string, unknown>);
      tx.set(settleRef, { uid: cleanUid, transactionId: txId, reference: betId, outcome: 'lost', createdAt: nowIso });
      return { ok: true, transactionId: txId, account: current, ledgerEntry: entry };
    });
  }

  /**
   * 4. Settle Winning Bet Payout (idempotent across ALL settlement outcomes for a betId).
   */
  async creditBetWin(params: {
    uid: string;
    payoutCents: number;
    betId: string;
    currency?: string;
    description?: string;
    actor?: string;
    verifiedAt?: string;
  }): Promise<DurableWalletOpResult> {
    const cleanUid = normalizeDocId(params.uid);
    const betId = String(params.betId || '').trim().slice(0, 120);
    const currency = String(params.currency || VALID_CURRENCY).toUpperCase();
    if (!cleanUid || !betId) return { ok: false, code: 'invalid_reference', error: 'UID and betId are required.' };
    if (currency !== VALID_CURRENCY) return { ok: false, code: 'invalid_currency', error: `Unsupported currency: ${currency}` };
    if (!isValidMinorAmount(params.payoutCents)) return { ok: false, code: 'invalid_amount', error: 'Payout must be greater than zero.' };

    const db = await this.requireDb();
    if (!db) return this.unavailable();

    const settleKey = `settlement:${cleanUid}:${betId}`;
    const settleRef = db.doc(`walletIdempotency/${hashKey(settleKey)}`);
    const acctRef = db.doc(`walletAccounts/${cleanUid}`);
    const nowIso = new Date().toISOString();

    const result = await db.runTransaction(async (tx): Promise<DurableWalletOpResult> => {
      const [settleSnap, acctSnap] = await Promise.all([tx.get(settleRef), tx.get(acctRef)]);
      const current = parseAccount(cleanUid, acctSnap.exists ? acctSnap.data() : undefined, nowIso);
      if (settleSnap.exists) {
        return {
          ok: true,
          duplicate: true,
          transactionId: String(settleSnap.data()?.transactionId || ''),
          account: current,
        };
      }
      const nextAvailable = current.availableBalance + params.payoutCents;
      const txId = makeTxId('win');
      const nextAccount: WalletAccountDoc = {
        ...current,
        availableBalance: nextAvailable,
        totalWinnings: current.totalWinnings + params.payoutCents,
        accountVersion: current.accountVersion + 1,
        updatedAt: nowIso,
      };
      const entry: DurableLedgerRecord = {
        transactionId: txId,
        uid: cleanUid,
        type: 'win',
        direction: 'credit',
        amount: params.payoutCents,
        currency,
        balanceBefore: current.availableBalance,
        balanceAfter: nextAvailable,
        reservedBefore: current.reservedBalance,
        reservedAfter: current.reservedBalance,
        reference: betId,
        idempotencyKey: settleKey,
        status: 'completed',
        description: String(params.description || `Verified win payout for ${betId}`).slice(0, 180),
        actor: String(params.actor || 'system:settlement').slice(0, 80),
        createdAt: nowIso,
        verifiedAt: params.verifiedAt || nowIso,
      };
      tx.set(acctRef, nextAccount as unknown as Record<string, unknown>);
      tx.set(db.doc(`walletAccounts/${cleanUid}/ledger/${txId}`), entry as unknown as Record<string, unknown>);
      tx.set(settleRef, { uid: cleanUid, transactionId: txId, reference: betId, outcome: 'won', createdAt: nowIso });
      return { ok: true, transactionId: txId, account: nextAccount, ledgerEntry: entry };
    });

    if (result.ok && !result.duplicate && result.account) {
      this.scheduleMirror(result.account, result.ledgerEntry);
    }
    return result;
  }

  /**
   * 5. Withdrawal Step A: Reserve funds atomically (availableBalance -> reservedBalance).
   */
  async reserveWithdrawal(params: {
    uid: string;
    totalDebitCents: number;
    reference: string;
    currency?: string;
    description?: string;
    actor?: string;
  }): Promise<DurableWalletOpResult> {
    const cleanUid = normalizeDocId(params.uid);
    const reference = String(params.reference || '').trim().slice(0, 120);
    if (!cleanUid || !reference) return { ok: false, code: 'invalid_reference', error: 'UID and reference are required.' };
    if (!isValidMinorAmount(params.totalDebitCents)) return { ok: false, code: 'invalid_amount', error: 'Withdrawal amount must be greater than zero.' };

    const db = await this.requireDb();
    if (!db) return this.unavailable();

    const wKey = `withdrawal:${reference}`;
    const wLockRef = db.doc(`walletIdempotency/${hashKey(wKey)}`);
    const acctRef = db.doc(`walletAccounts/${cleanUid}`);
    const nowIso = new Date().toISOString();

    const result = await db.runTransaction(async (tx): Promise<DurableWalletOpResult> => {
      const [lockSnap, acctSnap] = await Promise.all([tx.get(wLockRef), tx.get(acctRef)]);
      const current = parseAccount(cleanUid, acctSnap.exists ? acctSnap.data() : undefined, nowIso);
      if (lockSnap.exists) {
        return { ok: true, duplicate: true, transactionId: String(lockSnap.data()?.transactionId || ''), account: current };
      }
      if (current.availableBalance < params.totalDebitCents) {
        return {
          ok: false,
          code: 'insufficient_balance',
          error: `Insufficient available real balance. Available KSh ${centsToMajor(current.availableBalance).toFixed(2)}.`,
          account: current,
        };
      }
      const nextAvailable = current.availableBalance - params.totalDebitCents;
      const nextReserved = current.reservedBalance + params.totalDebitCents;
      const txId = makeTxId('wdr');
      const nextAccount: WalletAccountDoc = {
        ...current,
        availableBalance: nextAvailable,
        reservedBalance: nextReserved,
        accountVersion: current.accountVersion + 1,
        updatedAt: nowIso,
      };
      const entry: DurableLedgerRecord = {
        transactionId: txId,
        uid: cleanUid,
        type: 'withdrawal_reserve',
        direction: 'debit',
        amount: params.totalDebitCents,
        currency: String(params.currency || VALID_CURRENCY).toUpperCase(),
        balanceBefore: current.availableBalance,
        balanceAfter: nextAvailable,
        reservedBefore: current.reservedBalance,
        reservedAfter: nextReserved,
        reference,
        idempotencyKey: wKey,
        status: 'pending',
        description: String(params.description || `Withdrawal reserved (${reference})`).slice(0, 180),
        actor: String(params.actor || cleanUid).slice(0, 80),
        createdAt: nowIso,
      };
      tx.set(acctRef, nextAccount as unknown as Record<string, unknown>);
      tx.set(db.doc(`walletAccounts/${cleanUid}/ledger/${txId}`), entry as unknown as Record<string, unknown>);
      tx.set(wLockRef, {
        uid: cleanUid,
        transactionId: txId,
        reference,
        amountCents: params.totalDebitCents,
        state: 'reserved',
        createdAt: nowIso,
      });
      return { ok: true, transactionId: txId, account: nextAccount, ledgerEntry: entry };
    });

    if (result.ok && !result.duplicate && result.account) {
      this.scheduleMirror(result.account, result.ledgerEntry);
    }
    return result;
  }

  /**
   * 6. Withdrawal Step B (Success): Clear reserved funds only after verified provider payout confirmation.
   */
  async confirmWithdrawalPaid(params: {
    uid: string;
    reference: string;
    receiptNumber?: string;
    actor?: string;
    verifiedAt?: string;
  }): Promise<DurableWalletOpResult> {
    const cleanUid = normalizeDocId(params.uid);
    const reference = String(params.reference || '').trim().slice(0, 120);
    if (!cleanUid || !reference) return { ok: false, code: 'invalid_reference', error: 'UID and reference are required.' };

    const db = await this.requireDb();
    if (!db) return this.unavailable();

    const wKey = `withdrawal:${reference}`;
    const wLockRef = db.doc(`walletIdempotency/${hashKey(wKey)}`);
    const acctRef = db.doc(`walletAccounts/${cleanUid}`);
    const nowIso = new Date().toISOString();

    const result = await db.runTransaction(async (tx): Promise<DurableWalletOpResult> => {
      const [lockSnap, acctSnap] = await Promise.all([tx.get(wLockRef), tx.get(acctRef)]);
      const current = parseAccount(cleanUid, acctSnap.exists ? acctSnap.data() : undefined, nowIso);
      if (!lockSnap.exists) {
        return { ok: false, code: 'not_found', error: `No reserved withdrawal found for ${reference}.`, account: current };
      }
      const lock = lockSnap.data()!;
      if (String(lock.uid || '') !== cleanUid) {
        return { ok: false, code: 'unauthorized', error: 'Withdrawal belongs to a different user.', account: current };
      }
      const state = String(lock.state || '');
      if (state === 'paid') {
        return { ok: true, duplicate: true, transactionId: String(lock.paidTxId || lock.transactionId || ''), account: current };
      }
      if (state === 'released') {
        return { ok: false, code: 'already_finalized', error: 'Withdrawal was already released/failed.', account: current };
      }
      const amountCents = Math.max(0, Math.trunc(Number(lock.amountCents) || 0));
      if (current.reservedBalance < amountCents) {
        return { ok: false, code: 'conflict', error: 'Reserved balance mismatch during payout confirmation.', account: current };
      }
      const nextReserved = current.reservedBalance - amountCents;
      const txId = makeTxId('wdp');
      const nextAccount: WalletAccountDoc = {
        ...current,
        reservedBalance: nextReserved,
        totalWithdrawals: current.totalWithdrawals + amountCents,
        accountVersion: current.accountVersion + 1,
        updatedAt: nowIso,
      };
      const entry: DurableLedgerRecord = {
        transactionId: txId,
        uid: cleanUid,
        type: 'withdrawal_paid',
        direction: 'none',
        amount: amountCents,
        currency: current.currency,
        balanceBefore: current.availableBalance,
        balanceAfter: current.availableBalance,
        reservedBefore: current.reservedBalance,
        reservedAfter: nextReserved,
        reference,
        idempotencyKey: `withdrawal_paid:${reference}`,
        status: 'completed',
        description: `Verified payout completed${params.receiptNumber ? ` · Receipt ${params.receiptNumber}` : ''}`,
        actor: String(params.actor || 'provider:sasapay').slice(0, 80),
        createdAt: nowIso,
        verifiedAt: params.verifiedAt || nowIso,
        ...(params.receiptNumber ? { receiptNumber: params.receiptNumber } : {}),
      };
      tx.set(acctRef, nextAccount as unknown as Record<string, unknown>);
      tx.set(db.doc(`walletAccounts/${cleanUid}/ledger/${txId}`), entry as unknown as Record<string, unknown>);
      tx.update(wLockRef, { state: 'paid', paidTxId: txId, paidAt: nowIso });
      return { ok: true, transactionId: txId, account: nextAccount, ledgerEntry: entry };
    });

    if (result.ok && !result.duplicate && result.account) {
      this.scheduleMirror(result.account, result.ledgerEntry);
    }
    return result;
  }

  /**
   * 7. Withdrawal Step C (Failure): Release reserved funds back to availableBalance ONCE.
   *    Strictly refuses to release a withdrawal that has already been confirmed as PAID.
   */
  async releaseFailedWithdrawal(params: {
    uid: string;
    reference: string;
    reason: string;
    actor?: string;
  }): Promise<DurableWalletOpResult> {
    const cleanUid = normalizeDocId(params.uid);
    const reference = String(params.reference || '').trim().slice(0, 120);
    if (!cleanUid || !reference) return { ok: false, code: 'invalid_reference', error: 'UID and reference are required.' };

    const db = await this.requireDb();
    if (!db) return this.unavailable();

    const wKey = `withdrawal:${reference}`;
    const wLockRef = db.doc(`walletIdempotency/${hashKey(wKey)}`);
    const acctRef = db.doc(`walletAccounts/${cleanUid}`);
    const nowIso = new Date().toISOString();

    const result = await db.runTransaction(async (tx): Promise<DurableWalletOpResult> => {
      const [lockSnap, acctSnap] = await Promise.all([tx.get(wLockRef), tx.get(acctRef)]);
      const current = parseAccount(cleanUid, acctSnap.exists ? acctSnap.data() : undefined, nowIso);
      if (!lockSnap.exists) {
        return { ok: false, code: 'not_found', error: `No reserved withdrawal found for ${reference}.`, account: current };
      }
      const lock = lockSnap.data()!;
      if (String(lock.uid || '') !== cleanUid) {
        return { ok: false, code: 'unauthorized', error: 'Withdrawal belongs to a different user.', account: current };
      }
      const state = String(lock.state || '');
      if (state === 'released') {
        return { ok: true, duplicate: true, transactionId: String(lock.releasedTxId || ''), account: current };
      }
      if (state === 'paid') {
        return {
          ok: false,
          code: 'already_finalized',
          error: 'Cannot refund/release a withdrawal that has already been paid.',
          account: current,
        };
      }
      const amountCents = Math.max(0, Math.trunc(Number(lock.amountCents) || 0));
      if (current.reservedBalance < amountCents) {
        return { ok: false, code: 'conflict', error: 'Reserved balance mismatch during release.', account: current };
      }
      const nextAvailable = current.availableBalance + amountCents;
      const nextReserved = current.reservedBalance - amountCents;
      const txId = makeTxId('wdr_rel');
      const nextAccount: WalletAccountDoc = {
        ...current,
        availableBalance: nextAvailable,
        reservedBalance: nextReserved,
        accountVersion: current.accountVersion + 1,
        updatedAt: nowIso,
      };
      const entry: DurableLedgerRecord = {
        transactionId: txId,
        uid: cleanUid,
        type: 'withdrawal_release',
        direction: 'credit',
        amount: amountCents,
        currency: current.currency,
        balanceBefore: current.availableBalance,
        balanceAfter: nextAvailable,
        reservedBefore: current.reservedBalance,
        reservedAfter: nextReserved,
        reference,
        idempotencyKey: `withdrawal_release:${reference}`,
        status: 'completed',
        description: String(params.reason || `Failed withdrawal released (${reference})`).slice(0, 180),
        actor: String(params.actor || 'system:withdrawal_release').slice(0, 80),
        createdAt: nowIso,
      };
      tx.set(acctRef, nextAccount as unknown as Record<string, unknown>);
      tx.set(db.doc(`walletAccounts/${cleanUid}/ledger/${txId}`), entry as unknown as Record<string, unknown>);
      tx.update(wLockRef, { state: 'released', releasedTxId: txId, releasedAt: nowIso });
      return { ok: true, transactionId: txId, account: nextAccount, ledgerEntry: entry };
    });

    if (result.ok && !result.duplicate && result.account) {
      this.scheduleMirror(result.account, result.ledgerEntry);
    }
    return result;
  }

  /**
   * 8. Admin Auditable Adjustment (requires admin actor + clear reason >= 4 chars).
   */
  async adminAdjustWallet(params: {
    uid: string;
    deltaCents: number;
    kind: 'real' | 'fake';
    reference: string;
    reason: string;
    actor: string;
  }): Promise<DurableWalletOpResult> {
    const cleanUid = normalizeDocId(params.uid);
    const reference = String(params.reference || '').trim().slice(0, 120);
    const cleanReason = String(params.reason || '').trim().slice(0, 200);
    const cleanActor = String(params.actor || '').trim().slice(0, 100);
    if (!cleanUid || !reference || !cleanActor) return { ok: false, code: 'unauthorized', error: 'UID, reference, and admin actor are required.' };
    if (cleanReason.length < 4) return { ok: false, code: 'reason_required', error: 'A clear audit reason (min 4 chars) is required.' };
    if (!Number.isSafeInteger(params.deltaCents) || params.deltaCents === 0 || Math.abs(params.deltaCents) > MAX_AMOUNT_CENTS) {
      return { ok: false, code: 'invalid_amount', error: 'Adjustment amount must be a non-zero integer in cents.' };
    }

    const db = await this.requireDb();
    if (!db) return this.unavailable();

    const idemKey = `admin_adj:${reference}`;
    const idemRef = db.doc(`walletIdempotency/${hashKey(idemKey)}`);
    const acctRef = db.doc(`walletAccounts/${cleanUid}`);
    const nowIso = new Date().toISOString();

    const result = await db.runTransaction(async (tx): Promise<DurableWalletOpResult> => {
      const [idemSnap, acctSnap] = await Promise.all([tx.get(idemRef), tx.get(acctRef)]);
      const current = parseAccount(cleanUid, acctSnap.exists ? acctSnap.data() : undefined, nowIso);
      if (idemSnap.exists) {
        return { ok: true, duplicate: true, transactionId: String(idemSnap.data()?.transactionId || ''), account: current };
      }

      let nextAvailable = current.availableBalance;
      let nextFake = current.fakeBalance;
      if (params.kind === 'fake') {
        nextFake = current.fakeBalance + params.deltaCents;
        if (nextFake < 0) {
          return {
            ok: false,
            code: 'insufficient_balance',
            error: `Insufficient promo balance (KSh ${centsToMajor(current.fakeBalance).toFixed(2)}).`,
            account: current,
          };
        }
      } else {
        nextAvailable = current.availableBalance + params.deltaCents;
        if (nextAvailable < 0) {
          return {
            ok: false,
            code: 'insufficient_balance',
            error: `Insufficient real balance (KSh ${centsToMajor(current.availableBalance).toFixed(2)}).`,
            account: current,
          };
        }
      }

      const txId = makeTxId('adj');
      const nextAccount: WalletAccountDoc = {
        ...current,
        availableBalance: nextAvailable,
        fakeBalance: nextFake,
        accountVersion: current.accountVersion + 1,
        updatedAt: nowIso,
      };
      const entry: DurableLedgerRecord = {
        transactionId: txId,
        uid: cleanUid,
        type: 'admin_adjustment',
        direction: params.deltaCents > 0 ? 'credit' : 'debit',
        amount: Math.abs(params.deltaCents),
        currency: current.currency,
        balanceBefore: current.availableBalance,
        balanceAfter: nextAvailable,
        reservedBefore: current.reservedBalance,
        reservedAfter: current.reservedBalance,
        reference,
        idempotencyKey: idemKey,
        status: 'completed',
        description: `[${params.kind.toUpperCase()}] ${cleanReason}`.slice(0, 180),
        actor: cleanActor,
        createdAt: nowIso,
        verifiedAt: nowIso,
      };

      tx.set(acctRef, nextAccount as unknown as Record<string, unknown>);
      tx.set(db.doc(`walletAccounts/${cleanUid}/ledger/${txId}`), entry as unknown as Record<string, unknown>);
      tx.set(idemRef, { uid: cleanUid, transactionId: txId, reference, type: 'admin_adjustment', createdAt: nowIso });
      return { ok: true, transactionId: txId, account: nextAccount, ledgerEntry: entry };
    });

    if (result.ok && !result.duplicate && result.account) {
      this.scheduleMirror(result.account, result.ledgerEntry);
    }
    return result;
  }

  /**
   * 9. Safe One-Time Legacy Balance Migration (PRIMARY database user doc ONLY — NEVER sums secondary mirrors!).
   *    Idempotent via walletMigrations/{uid} marker AND checks walletAccounts/{uid}.accountVersion.
   */
  async migrateLegacyUserOnce(params: {
    uid: string;
    primaryLegacyBalanceCents: number;
    primaryLegacyFakeCents?: number;
    sourceLabel?: string;
    dryRun?: boolean;
  }): Promise<WalletMigrationReportRow> {
    const cleanUid = normalizeDocId(params.uid);
    const legacyCents = Math.trunc(Number(params.primaryLegacyBalanceCents) || 0);
    const legacyFakeCents = Math.max(0, Math.trunc(Number(params.primaryLegacyFakeCents) || 0));

    if (!cleanUid || !Number.isSafeInteger(legacyCents) || legacyCents < 0) {
      return {
        uid: cleanUid || String(params.uid || ''),
        status: 'failed',
        legacyBalanceCents: 0,
        newAvailableCents: 0,
        reason: 'Invalid legacy balance or UID.',
      };
    }

    const db = await this.requireDb();
    if (!db) {
      return {
        uid: cleanUid,
        status: 'failed',
        legacyBalanceCents: legacyCents,
        newAvailableCents: 0,
        reason: 'Primary Firestore database unavailable.',
      };
    }

    const migRef = db.doc(`walletMigrations/${cleanUid}`);
    const acctRef = db.doc(`walletAccounts/${cleanUid}`);
    const nowIso = new Date().toISOString();

    if (params.dryRun !== false) {
      const [migSnap, acctSnap] = await Promise.all([migRef.get(), acctRef.get()]);
      if (migSnap.exists) {
        const acct = parseAccount(cleanUid, acctSnap.exists ? acctSnap.data() : undefined, nowIso);
        return {
          uid: cleanUid,
          status: 'already_migrated',
          legacyBalanceCents: legacyCents,
          newAvailableCents: acct.availableBalance,
          reason: 'Migration marker already present — will never re-import old balance.',
        };
      }
      if (acctSnap.exists && Number(acctSnap.data()?.accountVersion || 0) > 0) {
        const acct = parseAccount(cleanUid, acctSnap.data(), nowIso);
        return {
          uid: cleanUid,
          status: 'skipped',
          legacyBalanceCents: legacyCents,
          newAvailableCents: acct.availableBalance,
          reason: 'Account already has active ledger history (accountVersion > 0) — old user doc will NOT overwrite it.',
        };
      }
      return {
        uid: cleanUid,
        status: 'migrated',
        legacyBalanceCents: legacyCents,
        newAvailableCents: legacyCents,
        reason: 'DRY-RUN: Eligible for one-time migration from primary users doc.',
      };
    }

    return db.runTransaction(async (tx): Promise<WalletMigrationReportRow> => {
      const [migSnap, acctSnap] = await Promise.all([tx.get(migRef), tx.get(acctRef)]);
      if (migSnap.exists) {
        const acct = parseAccount(cleanUid, acctSnap.exists ? acctSnap.data() : undefined, nowIso);
        return {
          uid: cleanUid,
          status: 'already_migrated',
          legacyBalanceCents: legacyCents,
          newAvailableCents: acct.availableBalance,
          reason: 'Migration marker already present.',
        };
      }
      if (acctSnap.exists && Number(acctSnap.data()?.accountVersion || 0) > 0) {
        const acct = parseAccount(cleanUid, acctSnap.data(), nowIso);
        tx.set(migRef, {
          uid: cleanUid,
          status: 'skipped',
          legacyBalanceCents: legacyCents,
          preservedAvailableCents: acct.availableBalance,
          migratedAt: nowIso,
        });
        return {
          uid: cleanUid,
          status: 'skipped',
          legacyBalanceCents: legacyCents,
          newAvailableCents: acct.availableBalance,
          reason: 'Newer durable wallet exists — preserved without overwriting.',
        };
      }

      const nextAccount: WalletAccountDoc = {
        uid: cleanUid,
        currency: VALID_CURRENCY,
        availableBalance: legacyCents,
        reservedBalance: 0,
        fakeBalance: legacyFakeCents,
        totalDeposits: 0,
        totalWithdrawals: 0,
        totalStakes: 0,
        totalWinnings: 0,
        accountVersion: 1,
        migrationStatus: 'migrated',
        migrationSource: params.sourceLabel || 'primary:users',
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      const txId = makeTxId('mig');
      const entry: DurableLedgerRecord = {
        transactionId: txId,
        uid: cleanUid,
        type: 'opening_migration',
        direction: legacyCents > 0 ? 'credit' : 'none',
        amount: legacyCents,
        currency: VALID_CURRENCY,
        balanceBefore: 0,
        balanceAfter: legacyCents,
        reservedBefore: 0,
        reservedAfter: 0,
        reference: `MIGRATION_${cleanUid}`,
        idempotencyKey: `opening_migration:${cleanUid}`,
        status: 'completed',
        description: `One-time migration from ${params.sourceLabel || 'primary:users'}`,
        actor: 'system:migration',
        createdAt: nowIso,
        verifiedAt: nowIso,
      };
      tx.set(acctRef, nextAccount as unknown as Record<string, unknown>);
      tx.set(db.doc(`walletAccounts/${cleanUid}/ledger/${txId}`), entry as unknown as Record<string, unknown>);
      tx.set(migRef, {
        uid: cleanUid,
        status: 'migrated',
        legacyBalanceCents: legacyCents,
        newAvailableCents: legacyCents,
        transactionId: txId,
        source: params.sourceLabel || 'primary:users',
        migratedAt: nowIso,
      });
      return {
        uid: cleanUid,
        status: 'migrated',
        legacyBalanceCents: legacyCents,
        newAvailableCents: legacyCents,
        reason: 'Migrated once atomically.',
      };
    });
  }

  async runMigrationBatch(params: {
    legacyUsers: Array<{ uid: string; primaryLegacyBalanceCents: number; primaryLegacyFakeCents?: number; sourceLabel?: string }>;
    dryRun?: boolean;
  }): Promise<WalletMigrationReport> {
    const dryRun = params.dryRun !== false;
    const rows: WalletMigrationReportRow[] = [];
    for (const u of params.legacyUsers) {
      try {
        rows.push(await this.migrateLegacyUserOnce({ ...u, dryRun }));
      } catch (err) {
        rows.push({
          uid: u.uid,
          status: 'failed',
          legacyBalanceCents: Math.max(0, Math.trunc(Number(u.primaryLegacyBalanceCents) || 0)),
          newAvailableCents: 0,
          reason: err instanceof Error ? err.message : 'Migration error',
        });
      }
    }
    return {
      dryRun,
      generatedAt: new Date().toISOString(),
      totalScanned: rows.length,
      migratedCount: rows.filter((r) => r.status === 'migrated').length,
      alreadyMigratedCount: rows.filter((r) => r.status === 'already_migrated').length,
      skippedCount: rows.filter((r) => r.status === 'skipped').length,
      failedCount: rows.filter((r) => r.status === 'failed').length,
      totalMigratedCents: rows
        .filter((r) => r.status === 'migrated')
        .reduce((sum, r) => sum + r.newAvailableCents, 0),
      rows,
    };
  }
}
