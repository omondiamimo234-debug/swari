import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export type WalletLedgerEntryType =
  | 'deposit'
  | 'stake'
  | 'win'
  | 'loss_settlement'
  | 'refund'
  | 'withdrawal'
  | 'admin_adjustment'
  | 'reversal';

export type WalletLedgerEntryStatus = 'completed' | 'pending' | 'failed' | 'reversed';

export interface WalletLedgerEntry {
  id: string;
  uid: string;
  type: WalletLedgerEntryType;
  /** Signed balance delta in integer minor units (KES cents). Zero for pending/failed/loss_settlement. */
  deltaCents: number;
  /** Absolute nominal amount in integer minor units (KES cents). */
  amountCents: number;
  previousBalanceCents: number;
  newBalanceCents: number;
  /** Human-readable KES values derived directly from integer cents. */
  amount: number;
  previousBalance: number;
  newBalance: number;
  status: WalletLedgerEntryStatus;
  timestamp: string;
  reference: string;
  idempotencyKey: string;
  reason: string;
  actor: string;
  reversesEntryId?: string;
}

export interface WalletOpResult {
  ok: boolean;
  duplicate?: boolean;
  balanceCents: number;
  balance: number;
  entry?: WalletLedgerEntry;
  error?: string;
  code?:
    | 'invalid_amount'
    | 'insufficient_balance'
    | 'reason_required'
    | 'not_found'
    | 'already_reversed';
}

export interface WalletReconciliationRow {
  uid: string;
  ledgerBalanceCents: number;
  walletBalanceCents: number;
  discrepancyCents: number;
  ledgerBalance: number;
  walletBalance: number;
  discrepancy: number;
}

export interface WalletFinancialSummary {
  totalVerifiedDeposits: number;
  totalStakesPlaced: number;
  totalLosingStakes: number;
  totalVerifiedWinnings: number;
  totalRefunds: number;
  totalWithdrawals: number;
  totalAdminAdjustments: number;
  totalReversals: number;
  totalCustomerBalances: number;
  totalLedgerBalances: number;
  pendingPaymentsCount: number;
  pendingPaymentsAmount: number;
  failedTransactionsCount: number;
  failedTransactionsAmount: number;
  discrepancyCount: number;
  totalDiscrepancy: number;
  discrepancies: WalletReconciliationRow[];
  entryCount: number;
  recentEntries: WalletLedgerEntry[];
}

export function toMinorUnits(amount: number): number {
  if (!Number.isFinite(amount)) return NaN;
  return Math.round(amount * 100);
}

export function fromMinorUnits(cents: number): number {
  return Number((Math.trunc(cents) / 100).toFixed(2));
}

export class WalletLedgerEngine {
  private readonly filePath: string;
  private entries: WalletLedgerEntry[] = [];
  private byIdempotencyKey = new Map<string, WalletLedgerEntry>();
  private balancesCents = new Map<string, number>();
  private locks = new Map<string, Promise<unknown>>();
  private persistEnabled: boolean;

  constructor(options?: { filePath?: string; persist?: boolean }) {
    this.filePath = options?.filePath || path.resolve(process.cwd(), '.data', 'wallet_ledger_v2.json');
    this.persistEnabled = options?.persist !== false;
    if (this.persistEnabled) {
      this.loadFromDisk();
    }
  }

  private loadFromDisk(): void {
    try {
      if (!fs.existsSync(this.filePath)) return;
      const raw = fs.readFileSync(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as WalletLedgerEntry[];
      if (!Array.isArray(parsed)) return;
      this.entries = [];
      this.byIdempotencyKey.clear();
      this.balancesCents.clear();
      for (const e of parsed) {
        if (!e || !e.id || !e.uid || !e.idempotencyKey) continue;
        this.entries.push(e);
        this.byIdempotencyKey.set(e.idempotencyKey, e);
        if (e.status === 'completed' || e.status === 'reversed') {
          const prev = this.balancesCents.get(e.uid) || 0;
          this.balancesCents.set(e.uid, prev + Math.trunc(e.deltaCents || 0));
        }
      }
    } catch {
      // Never delete/overwrite corrupt ledger automatically
    }
  }

  private persist(): void {
    if (!this.persistEnabled) return;
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      const tmp = `${this.filePath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.entries), 'utf8');
      fs.renameSync(tmp, this.filePath);
    } catch {
      // Best-effort flush
    }
  }

  private async withUidLock<T>(uid: string, fn: () => T | Promise<T>): Promise<T> {
    const prev = this.locks.get(uid) || Promise.resolve();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const chained = prev.then(() => gate);
    this.locks.set(uid, chained);
    try {
      await prev;
      return await fn();
    } finally {
      release();
      if (this.locks.get(uid) === chained) {
        this.locks.delete(uid);
      }
    }
  }

  getBalanceCents(uid: string): number {
    return this.balancesCents.get(uid) || 0;
  }

  getBalance(uid: string): number {
    return fromMinorUnits(this.getBalanceCents(uid));
  }

  hasEntries(uid: string): boolean {
    return this.entries.some((e) => e.uid === uid);
  }

  private appendEntry(entry: Omit<WalletLedgerEntry, 'id' | 'timestamp' | 'amount' | 'previousBalance' | 'newBalance'>): WalletLedgerEntry {
    const full: WalletLedgerEntry = {
      ...entry,
      id: `ltx_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`,
      timestamp: new Date().toISOString(),
      amount: fromMinorUnits(entry.amountCents),
      previousBalance: fromMinorUnits(entry.previousBalanceCents),
      newBalance: fromMinorUnits(entry.newBalanceCents),
    };
    this.entries.push(full);
    this.byIdempotencyKey.set(full.idempotencyKey, full);
    if (full.status === 'completed' || full.status === 'reversed') {
      this.balancesCents.set(full.uid, full.newBalanceCents);
    }
    this.persist();
    return full;
  }

  async seedOpeningBalance(params: {
    uid: string;
    balance: number;
    actor?: string;
    reference?: string;
  }): Promise<WalletOpResult> {
    return this.withUidLock(params.uid, () => {
      const key = `opening:${params.uid}`;
      const existing = this.byIdempotencyKey.get(key);
      if (existing) {
        const cur = this.getBalanceCents(params.uid);
        return { ok: true, duplicate: true, balanceCents: cur, balance: fromMinorUnits(cur), entry: existing };
      }
      if (this.hasEntries(params.uid)) {
        const cur = this.getBalanceCents(params.uid);
        return { ok: true, duplicate: true, balanceCents: cur, balance: fromMinorUnits(cur) };
      }
      const cents = toMinorUnits(params.balance);
      if (!Number.isFinite(cents) || cents <= 0) {
        return { ok: true, balanceCents: 0, balance: 0 };
      }
      const entry = this.appendEntry({
        uid: params.uid,
        type: 'admin_adjustment',
        deltaCents: cents,
        amountCents: cents,
        previousBalanceCents: 0,
        newBalanceCents: cents,
        status: 'completed',
        reference: params.reference || 'MIGRATION_OPENING_BALANCE',
        idempotencyKey: key,
        reason: 'One-time opening balance migration from existing wallet record',
        actor: params.actor || 'system:migration',
      });
      return { ok: true, balanceCents: cents, balance: fromMinorUnits(cents), entry };
    });
  }

  async recordVerifiedDeposit(params: {
    uid: string;
    amount: number;
    reference: string;
    reason?: string;
    actor?: string;
  }): Promise<WalletOpResult> {
    return this.withUidLock(params.uid, () => {
      const amountCents = toMinorUnits(params.amount);
      if (!Number.isFinite(amountCents) || amountCents <= 0 || amountCents > 5_000_000_000) {
        return {
          ok: false,
          code: 'invalid_amount',
          balanceCents: this.getBalanceCents(params.uid),
          balance: this.getBalance(params.uid),
          error: 'Deposit amount must be greater than zero.',
        };
      }
      const ref = String(params.reference || '').trim();
      const key = `deposit:${ref}`;
      const existing = this.byIdempotencyKey.get(key);
      if (existing) {
        const cur = this.getBalanceCents(params.uid);
        return { ok: true, duplicate: true, balanceCents: cur, balance: fromMinorUnits(cur), entry: existing };
      }
      const prev = this.getBalanceCents(params.uid);
      const next = prev + amountCents;
      const entry = this.appendEntry({
        uid: params.uid,
        type: 'deposit',
        deltaCents: amountCents,
        amountCents,
        previousBalanceCents: prev,
        newBalanceCents: next,
        status: 'completed',
        reference: ref,
        idempotencyKey: key,
        reason: params.reason || 'Verified payment provider deposit',
        actor: params.actor || 'provider:webhook',
      });
      return { ok: true, balanceCents: next, balance: fromMinorUnits(next), entry };
    });
  }

  async recordNonCompletedDeposit(params: {
    uid: string;
    amount: number;
    reference: string;
    status: 'pending' | 'failed';
    reason?: string;
    actor?: string;
  }): Promise<WalletOpResult> {
    return this.withUidLock(params.uid, () => {
      const amountCents = Math.max(0, toMinorUnits(params.amount) || 0);
      const ref = String(params.reference || '').trim();
      const key = `deposit_${params.status}:${ref}`;
      const existing = this.byIdempotencyKey.get(key);
      const cur = this.getBalanceCents(params.uid);
      if (existing) {
        return { ok: true, duplicate: true, balanceCents: cur, balance: fromMinorUnits(cur), entry: existing };
      }
      const entry = this.appendEntry({
        uid: params.uid,
        type: 'deposit',
        deltaCents: 0,
        amountCents,
        previousBalanceCents: cur,
        newBalanceCents: cur,
        status: params.status,
        reference: ref,
        idempotencyKey: key,
        reason: params.reason || `Deposit ${params.status} (no balance credited)`,
        actor: params.actor || 'provider:webhook',
      });
      return { ok: true, balanceCents: cur, balance: fromMinorUnits(cur), entry };
    });
  }

  async deductBetStake(params: {
    uid: string;
    stake: number;
    betId: string;
    reason?: string;
    actor?: string;
  }): Promise<WalletOpResult> {
    return this.withUidLock(params.uid, () => {
      const stakeCents = toMinorUnits(params.stake);
      if (!Number.isFinite(stakeCents) || stakeCents <= 0) {
        return {
          ok: false,
          code: 'invalid_amount',
          balanceCents: this.getBalanceCents(params.uid),
          balance: this.getBalance(params.uid),
          error: 'Stake amount must be greater than zero.',
        };
      }
      const ref = String(params.betId || '').trim();
      const key = `stake:${ref}`;
      const existing = this.byIdempotencyKey.get(key);
      if (existing) {
        const cur = this.getBalanceCents(params.uid);
        return { ok: true, duplicate: true, balanceCents: cur, balance: fromMinorUnits(cur), entry: existing };
      }
      const prev = this.getBalanceCents(params.uid);
      if (prev < stakeCents) {
        return {
          ok: false,
          code: 'insufficient_balance',
          balanceCents: prev,
          balance: fromMinorUnits(prev),
          error: `Insufficient balance. Available KSh ${fromMinorUnits(prev).toFixed(2)}.`,
        };
      }
      const next = prev - stakeCents;
      const entry = this.appendEntry({
        uid: params.uid,
        type: 'stake',
        deltaCents: -stakeCents,
        amountCents: stakeCents,
        previousBalanceCents: prev,
        newBalanceCents: next,
        status: 'completed',
        reference: ref,
        idempotencyKey: key,
        reason: params.reason || 'Bet stake deduction',
        actor: params.actor || params.uid,
      });
      return { ok: true, balanceCents: next, balance: fromMinorUnits(next), entry };
    });
  }

  async settleBetWin(params: {
    uid: string;
    payout: number;
    betId: string;
    reason?: string;
    actor?: string;
  }): Promise<WalletOpResult> {
    return this.withUidLock(params.uid, () => {
      const payoutCents = toMinorUnits(params.payout);
      if (!Number.isFinite(payoutCents) || payoutCents <= 0) {
        return {
          ok: false,
          code: 'invalid_amount',
          balanceCents: this.getBalanceCents(params.uid),
          balance: this.getBalance(params.uid),
          error: 'Winning payout must be greater than zero.',
        };
      }
      const ref = String(params.betId || '').trim();
      const key = `win:${ref}`;
      const existing = this.byIdempotencyKey.get(key);
      if (existing) {
        const cur = this.getBalanceCents(params.uid);
        return { ok: true, duplicate: true, balanceCents: cur, balance: fromMinorUnits(cur), entry: existing };
      }
      const prev = this.getBalanceCents(params.uid);
      const next = prev + payoutCents;
      const entry = this.appendEntry({
        uid: params.uid,
        type: 'win',
        deltaCents: payoutCents,
        amountCents: payoutCents,
        previousBalanceCents: prev,
        newBalanceCents: next,
        status: 'completed',
        reference: ref,
        idempotencyKey: key,
        reason: params.reason || 'Verified winning bet payout',
        actor: params.actor || 'system:settlement',
      });
      return { ok: true, balanceCents: next, balance: fromMinorUnits(next), entry };
    });
  }

  async settleBetLoss(params: {
    uid: string;
    stake: number;
    betId: string;
    reason?: string;
    actor?: string;
  }): Promise<WalletOpResult> {
    return this.withUidLock(params.uid, () => {
      const stakeCents = Math.max(0, toMinorUnits(params.stake) || 0);
      const ref = String(params.betId || '').trim();
      const key = `loss:${ref}`;
      const existing = this.byIdempotencyKey.get(key);
      const cur = this.getBalanceCents(params.uid);
      if (existing) {
        return { ok: true, duplicate: true, balanceCents: cur, balance: fromMinorUnits(cur), entry: existing };
      }
      const entry = this.appendEntry({
        uid: params.uid,
        type: 'loss_settlement',
        deltaCents: 0,
        amountCents: stakeCents,
        previousBalanceCents: cur,
        newBalanceCents: cur,
        status: 'completed',
        reference: ref,
        idempotencyKey: key,
        reason: params.reason || 'Settled losing bet (stake retained, zero payout)',
        actor: params.actor || 'system:settlement',
      });
      return { ok: true, balanceCents: cur, balance: fromMinorUnits(cur), entry };
    });
  }

  async refundBet(params: {
    uid: string;
    amount: number;
    betId: string;
    reason: string;
    actor?: string;
  }): Promise<WalletOpResult> {
    return this.withUidLock(params.uid, () => {
      const amountCents = toMinorUnits(params.amount);
      if (!Number.isFinite(amountCents) || amountCents <= 0) {
        return {
          ok: false,
          code: 'invalid_amount',
          balanceCents: this.getBalanceCents(params.uid),
          balance: this.getBalance(params.uid),
          error: 'Refund amount must be greater than zero.',
        };
      }
      const cleanReason = String(params.reason || '').trim();
      if (cleanReason.length < 3) {
        return {
          ok: false,
          code: 'reason_required',
          balanceCents: this.getBalanceCents(params.uid),
          balance: this.getBalance(params.uid),
          error: 'A reason is required for refunds.',
        };
      }
      const ref = String(params.betId || '').trim();
      const key = `refund:${ref}`;
      const existing = this.byIdempotencyKey.get(key);
      if (existing) {
        const cur = this.getBalanceCents(params.uid);
        return { ok: true, duplicate: true, balanceCents: cur, balance: fromMinorUnits(cur), entry: existing };
      }
      const prev = this.getBalanceCents(params.uid);
      const next = prev + amountCents;
      const entry = this.appendEntry({
        uid: params.uid,
        type: 'refund',
        deltaCents: amountCents,
        amountCents,
        previousBalanceCents: prev,
        newBalanceCents: next,
        status: 'completed',
        reference: ref,
        idempotencyKey: key,
        reason: cleanReason,
        actor: params.actor || 'system:refund',
      });
      return { ok: true, balanceCents: next, balance: fromMinorUnits(next), entry };
    });
  }

  async deductWithdrawal(params: {
    uid: string;
    amount: number;
    reference: string;
    reason?: string;
    actor?: string;
  }): Promise<WalletOpResult> {
    return this.withUidLock(params.uid, () => {
      const amountCents = toMinorUnits(params.amount);
      if (!Number.isFinite(amountCents) || amountCents <= 0) {
        return {
          ok: false,
          code: 'invalid_amount',
          balanceCents: this.getBalanceCents(params.uid),
          balance: this.getBalance(params.uid),
          error: 'Withdrawal amount must be greater than zero.',
        };
      }
      const ref = String(params.reference || '').trim();
      const key = `withdrawal:${ref}`;
      const existing = this.byIdempotencyKey.get(key);
      if (existing) {
        const cur = this.getBalanceCents(params.uid);
        return { ok: true, duplicate: true, balanceCents: cur, balance: fromMinorUnits(cur), entry: existing };
      }
      const prev = this.getBalanceCents(params.uid);
      if (prev < amountCents) {
        return {
          ok: false,
          code: 'insufficient_balance',
          balanceCents: prev,
          balance: fromMinorUnits(prev),
          error: `Insufficient balance for withdrawal. Available KSh ${fromMinorUnits(prev).toFixed(2)}.`,
        };
      }
      const next = prev - amountCents;
      const entry = this.appendEntry({
        uid: params.uid,
        type: 'withdrawal',
        deltaCents: -amountCents,
        amountCents,
        previousBalanceCents: prev,
        newBalanceCents: next,
        status: 'completed',
        reference: ref,
        idempotencyKey: key,
        reason: params.reason || 'Wallet withdrawal',
        actor: params.actor || params.uid,
      });
      return { ok: true, balanceCents: next, balance: fromMinorUnits(next), entry };
    });
  }

  async adminAdjust(params: {
    uid: string;
    delta: number;
    reference: string;
    reason: string;
    actor: string;
    idempotencyKey?: string;
  }): Promise<WalletOpResult> {
    return this.withUidLock(params.uid, () => {
      const deltaCents = toMinorUnits(params.delta);
      if (!Number.isFinite(deltaCents) || deltaCents === 0) {
        return {
          ok: false,
          code: 'invalid_amount',
          balanceCents: this.getBalanceCents(params.uid),
          balance: this.getBalance(params.uid),
          error: 'Adjustment amount must be non-zero.',
        };
      }
      const cleanReason = String(params.reason || '').trim();
      if (cleanReason.length < 4) {
        return {
          ok: false,
          code: 'reason_required',
          balanceCents: this.getBalanceCents(params.uid),
          balance: this.getBalance(params.uid),
          error: 'Enter a clear reason (at least 4 characters) for every manual wallet adjustment.',
        };
      }
      const key = params.idempotencyKey || `admin_adj:${params.reference}`;
      const existing = this.byIdempotencyKey.get(key);
      if (existing) {
        const cur = this.getBalanceCents(params.uid);
        return { ok: true, duplicate: true, balanceCents: cur, balance: fromMinorUnits(cur), entry: existing };
      }
      const prev = this.getBalanceCents(params.uid);
      const next = prev + deltaCents;
      if (next < 0) {
        return {
          ok: false,
          code: 'insufficient_balance',
          balanceCents: prev,
          balance: fromMinorUnits(prev),
          error: `Cannot deduct KSh ${fromMinorUnits(Math.abs(deltaCents)).toFixed(2)}. Available KSh ${fromMinorUnits(prev).toFixed(2)}.`,
        };
      }
      const entry = this.appendEntry({
        uid: params.uid,
        type: 'admin_adjustment',
        deltaCents,
        amountCents: Math.abs(deltaCents),
        previousBalanceCents: prev,
        newBalanceCents: next,
        status: 'completed',
        reference: params.reference,
        idempotencyKey: key,
        reason: cleanReason,
        actor: params.actor,
      });
      return { ok: true, balanceCents: next, balance: fromMinorUnits(next), entry };
    });
  }

  async reverseEntry(params: {
    uid: string;
    originalIdempotencyKey?: string;
    originalEntryId?: string;
    reason: string;
    actor: string;
  }): Promise<WalletOpResult> {
    return this.withUidLock(params.uid, () => {
      const cleanReason = String(params.reason || '').trim();
      if (cleanReason.length < 4) {
        return {
          ok: false,
          code: 'reason_required',
          balanceCents: this.getBalanceCents(params.uid),
          balance: this.getBalance(params.uid),
          error: 'Enter a clear reason (at least 4 characters) for every reversal.',
        };
      }
      const orig = params.originalIdempotencyKey
        ? this.byIdempotencyKey.get(params.originalIdempotencyKey)
        : this.entries.find((e) => e.id === params.originalEntryId && e.uid === params.uid);
      if (!orig || orig.uid !== params.uid) {
        return {
          ok: false,
          code: 'not_found',
          balanceCents: this.getBalanceCents(params.uid),
          balance: this.getBalance(params.uid),
          error: 'Original ledger entry not found.',
        };
      }
      const revKey = `reversal:${orig.id}`;
      const existingRev = this.byIdempotencyKey.get(revKey);
      if (existingRev) {
        const cur = this.getBalanceCents(params.uid);
        return { ok: true, duplicate: true, balanceCents: cur, balance: fromMinorUnits(cur), entry: existingRev };
      }
      const prev = this.getBalanceCents(params.uid);
      const revDelta = -orig.deltaCents;
      const next = prev + revDelta;
      if (next < 0) {
        return {
          ok: false,
          code: 'insufficient_balance',
          balanceCents: prev,
          balance: fromMinorUnits(prev),
          error: `Reversal would create a negative balance (available KSh ${fromMinorUnits(prev).toFixed(2)}).`,
        };
      }
      const entry = this.appendEntry({
        uid: params.uid,
        type: 'reversal',
        deltaCents: revDelta,
        amountCents: Math.abs(revDelta),
        previousBalanceCents: prev,
        newBalanceCents: next,
        status: 'completed',
        reference: orig.reference,
        idempotencyKey: revKey,
        reason: cleanReason,
        actor: params.actor,
        reversesEntryId: orig.id,
      });
      return { ok: true, balanceCents: next, balance: fromMinorUnits(next), entry };
    });
  }

  getEntriesForUser(uid: string, limit = 100): WalletLedgerEntry[] {
    return this.entries.filter((e) => e.uid === uid).slice(-limit).reverse();
  }

  getFinancialSummary(walletBalances: Map<string, number>, recentLimit = 120): WalletFinancialSummary {
    let totalDepositsCents = 0;
    let totalStakesCents = 0;
    let totalLosingStakesCents = 0;
    let totalWinningsCents = 0;
    let totalRefundsCents = 0;
    let totalWithdrawalsCents = 0;
    let totalAdminAdjCents = 0;
    let totalReversalsCents = 0;
    let pendingPaymentsCount = 0;
    let pendingPaymentsCents = 0;
    let failedTransactionsCount = 0;
    let failedTransactionsCents = 0;

    for (const e of this.entries) {
      if (e.status === 'pending') {
        pendingPaymentsCount += 1;
        pendingPaymentsCents += e.amountCents;
        continue;
      }
      if (e.status === 'failed') {
        failedTransactionsCount += 1;
        failedTransactionsCents += e.amountCents;
        continue;
      }
      if (e.type === 'deposit') totalDepositsCents += e.deltaCents;
      else if (e.type === 'stake') totalStakesCents += Math.abs(e.deltaCents);
      else if (e.type === 'loss_settlement') totalLosingStakesCents += e.amountCents;
      else if (e.type === 'win') totalWinningsCents += e.deltaCents;
      else if (e.type === 'refund') totalRefundsCents += e.deltaCents;
      else if (e.type === 'withdrawal') totalWithdrawalsCents += Math.abs(e.deltaCents);
      else if (e.type === 'admin_adjustment') totalAdminAdjCents += e.deltaCents;
      else if (e.type === 'reversal') totalReversalsCents += e.deltaCents;
    }

    const allUids = new Set<string>([
      ...Array.from(this.balancesCents.keys()),
      ...Array.from(walletBalances.keys()),
    ]);

    let totalCustomerBalancesCents = 0;
    let totalLedgerBalancesCents = 0;
    const discrepancies: WalletReconciliationRow[] = [];

    for (const uid of allUids) {
      const ledgerCents = this.getBalanceCents(uid);
      const walletCents = toMinorUnits(walletBalances.get(uid) || 0) || 0;
      totalLedgerBalancesCents += ledgerCents;
      totalCustomerBalancesCents += walletCents;
      const diff = walletCents - ledgerCents;
      if (diff !== 0) {
        discrepancies.push({
          uid,
          ledgerBalanceCents: ledgerCents,
          walletBalanceCents: walletCents,
          discrepancyCents: diff,
          ledgerBalance: fromMinorUnits(ledgerCents),
          walletBalance: fromMinorUnits(walletCents),
          discrepancy: fromMinorUnits(diff),
        });
      }
    }

    return {
      totalVerifiedDeposits: fromMinorUnits(totalDepositsCents),
      totalStakesPlaced: fromMinorUnits(totalStakesCents),
      totalLosingStakes: fromMinorUnits(totalLosingStakesCents),
      totalVerifiedWinnings: fromMinorUnits(totalWinningsCents),
      totalRefunds: fromMinorUnits(totalRefundsCents),
      totalWithdrawals: fromMinorUnits(totalWithdrawalsCents),
      totalAdminAdjustments: fromMinorUnits(totalAdminAdjCents),
      totalReversals: fromMinorUnits(totalReversalsCents),
      totalCustomerBalances: fromMinorUnits(totalCustomerBalancesCents),
      totalLedgerBalances: fromMinorUnits(totalLedgerBalancesCents),
      pendingPaymentsCount,
      pendingPaymentsAmount: fromMinorUnits(pendingPaymentsCents),
      failedTransactionsCount,
      failedTransactionsAmount: fromMinorUnits(failedTransactionsCents),
      discrepancyCount: discrepancies.length,
      totalDiscrepancy: fromMinorUnits(totalCustomerBalancesCents - totalLedgerBalancesCents),
      discrepancies,
      entryCount: this.entries.length,
      recentEntries: this.entries.slice(-recentLimit).reverse(),
    };
  }
}
