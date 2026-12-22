import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Database,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { auth } from '../../firebase';
import { safeParseJson } from '../../utils/safeFetch';

interface LedgerEntry {
  id: string;
  uid: string;
  type:
    | 'deposit'
    | 'stake'
    | 'win'
    | 'loss_settlement'
    | 'refund'
    | 'withdrawal'
    | 'admin_adjustment'
    | 'reversal';
  deltaCents: number;
  amount: number;
  previousBalance: number;
  newBalance: number;
  status: 'completed' | 'pending' | 'failed' | 'reversed';
  timestamp: string;
  reference: string;
  reason: string;
  actor: string;
  reversesEntryId?: string;
}

interface DiscrepancyRow {
  uid: string;
  ledgerBalance: number;
  walletBalance: number;
  discrepancy: number;
}

interface LedgerSummary {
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
  discrepancies: DiscrepancyRow[];
  entryCount: number;
  recentEntries: LedgerEntry[];
}

interface AdminFinanceLedgerPanelProps {
  onStatus?: (msg: { ok: boolean; text: string }) => void;
  refreshSignal?: number;
}

interface DurableWalletStatus {
  primaryDb: {
    projectId?: string;
    databaseId?: string;
    credentialSource?: string;
    readyForDurableWrites: boolean;
    role: string;
  };
  secondaryDb: {
    projectId?: string;
    databaseId?: string;
    configured: boolean;
    role: string;
  };
  requiredEnvIfNotReady: string[];
}

interface MigrationDryRunReport {
  dryRun: boolean;
  generatedAt: string;
  totalScanned: number;
  migratedCount: number;
  alreadyMigratedCount: number;
  skippedCount: number;
  failedCount: number;
  totalMigratedCents: number;
}

const TYPE_LABELS: Record<LedgerEntry['type'], string> = {
  deposit: 'Deposit',
  stake: 'Stake',
  win: 'Win Payout',
  loss_settlement: 'Loss Settled',
  refund: 'Refund',
  withdrawal: 'Withdrawal',
  admin_adjustment: 'Manual Adj',
  reversal: 'Reversal',
};

const TYPE_COLORS: Record<LedgerEntry['type'], string> = {
  deposit: 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/30',
  stake: 'bg-[#FFB020]/15 text-[#FFB020] border-[#FFB020]/30',
  win: 'bg-[#A3F500]/15 text-[#A3F500] border-[#A3F500]/30',
  loss_settlement: 'bg-[#EF4444]/15 text-[#EF4444] border-[#EF4444]/30',
  refund: 'bg-[#00B8FF]/15 text-[#00B8FF] border-[#00B8FF]/30',
  withdrawal: 'bg-[#FFB020]/15 text-[#FFB020] border-[#FFB020]/30',
  admin_adjustment: 'bg-[#00B8FF]/15 text-[#00B8FF] border-[#00B8FF]/30',
  reversal: 'bg-[#64748B]/20 text-[#AAB6C8] border-[#30445F]',
};

function fmtKes(val: number): string {
  return `KSh ${Number(val || 0).toLocaleString('en-KE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export const AdminFinanceLedgerPanel: React.FC<AdminFinanceLedgerPanelProps> = ({
  onStatus,
  refreshSignal = 0,
}) => {
  const [summary, setSummary] = useState<LedgerSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | LedgerEntry['type']>('all');

  const [reversingEntry, setReversingEntry] = useState<LedgerEntry | null>(null);
  const [reverseReason, setReverseReason] = useState('');
  const [reversingBusy, setReversingBusy] = useState(false);

  const [durableStatus, setDurableStatus] = useState<DurableWalletStatus | null>(null);
  const [migrationReport, setMigrationReport] = useState<MigrationDryRunReport | null>(null);
  const [migrationBusy, setMigrationBusy] = useState(false);
  const [migrationError, setMigrationError] = useState<string | null>(null);

  const fetchDurableStatus = useCallback(async () => {
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) return;
      const res = await fetch('/api/admin/wallet/status', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      const json = await safeParseJson<{ ok?: boolean } & DurableWalletStatus>(res);
      if (res.ok && json?.ok && json.primaryDb) {
        setDurableStatus({
          primaryDb: json.primaryDb,
          secondaryDb: json.secondaryDb,
          requiredEnvIfNotReady: Array.isArray(json.requiredEnvIfNotReady)
            ? json.requiredEnvIfNotReady
            : [],
        });
      }
    } catch {
      // Non-fatal: keep main ledger visible
    }
  }, []);

  const handleRunMigrationDryRun = useCallback(async () => {
    setMigrationBusy(true);
    setMigrationError(null);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) {
        setMigrationError('Admin session expired. Sign in again.');
        return;
      }
      const res = await fetch('/api/admin/wallet/migration-report', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ dryRun: true }),
      });
      const json = await safeParseJson<{
        ok?: boolean;
        report?: MigrationDryRunReport;
        error?: string;
      }>(res);
      if (!res.ok || !json?.ok || !json.report) {
        setMigrationError(json?.error || 'Could not run dry-run migration check.');
        return;
      }
      setMigrationReport(json.report);
      onStatus?.({
        ok: true,
        text: `Dry-run scanned ${json.report.totalScanned} account(s): ${json.report.migratedCount} eligible, ${json.report.alreadyMigratedCount} already migrated, ${json.report.skippedCount} skipped.`,
      });
    } catch {
      setMigrationError('Network error running dry-run migration check.');
    } finally {
      setMigrationBusy(false);
    }
  }, [onStatus]);

  const fetchSummary = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) {
        setError('Admin session expired. Sign in again.');
        return;
      }
      const res = await fetch('/api/admin/finance/ledger-summary', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      const json = await safeParseJson<{ ok?: boolean; summary?: LedgerSummary; error?: string }>(res);
      if (!res.ok || !json?.ok || !json.summary) {
        setError(json?.error || 'Could not load financial ledger summary.');
        return;
      }
      setSummary(json.summary);
    } catch {
      setError('Network error loading financial overview.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchSummary();
    void fetchDurableStatus();
  }, [fetchSummary, fetchDurableStatus, refreshSignal]);

  const filteredEntries = useMemo(() => {
    if (!summary) return [];
    const q = query.trim().toLowerCase();
    return summary.recentEntries.filter((e) => {
      if (typeFilter !== 'all' && e.type !== typeFilter) return false;
      if (!q) return true;
      return (
        e.id.toLowerCase().includes(q) ||
        e.uid.toLowerCase().includes(q) ||
        e.reference.toLowerCase().includes(q) ||
        e.reason.toLowerCase().includes(q) ||
        e.actor.toLowerCase().includes(q)
      );
    });
  }, [summary, query, typeFilter]);

  const reversedIds = useMemo(() => {
    const s = new Set<string>();
    for (const e of summary?.recentEntries || []) {
      if (e.reversesEntryId) s.add(e.reversesEntryId);
    }
    return s;
  }, [summary]);

  const handleConfirmReverse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reversingEntry) return;
    if (reverseReason.trim().length < 4) {
      onStatus?.({ ok: false, text: 'Enter a clear reason (at least 4 characters) for reversal.' });
      return;
    }
    setReversingBusy(true);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) {
        onStatus?.({ ok: false, text: 'Admin session expired.' });
        return;
      }
      const res = await fetch('/api/admin/finance/reverse-entry', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          uid: reversingEntry.uid,
          entryId: reversingEntry.id,
          reason: reverseReason.trim(),
        }),
      });
      const json = await safeParseJson<{
        ok?: boolean;
        message?: string;
        error?: string;
        summary?: LedgerSummary;
      }>(res);
      if (!res.ok || !json?.ok) {
        onStatus?.({ ok: false, text: json?.error || 'Could not reverse ledger entry.' });
        return;
      }
      if (json.summary) setSummary(json.summary);
      setReversingEntry(null);
      setReverseReason('');
      onStatus?.({ ok: true, text: json.message || 'Ledger entry reversed.' });
    } catch {
      onStatus?.({ ok: false, text: 'Network error while reversing entry.' });
    } finally {
      setReversingBusy(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-5 flex flex-col gap-4 shadow-sm">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#A3F500]" />
            Real-Money Financial Overview &amp; Permanent Ledger
          </h2>
          <p className="text-xs text-slate-500 dark:text-[#AAB6C8] mt-0.5">
            Append-only integer-cent accounting across every verified deposit, stake, payout, refund, withdrawal, and authorized reversal. Records are never deleted.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            void fetchSummary();
            void fetchDurableStatus();
          }}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-[#30445F] bg-slate-50 dark:bg-[#14243A] text-xs font-semibold text-slate-700 dark:text-white hover:border-[#00B8FF] cursor-pointer disabled:opacity-50 transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Ledger</span>
        </button>
      </div>

      {durableStatus && (
        <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#14243A] p-3 flex flex-col gap-2.5 text-xs">
          <div className="flex items-start justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <Database
                className={`w-4 h-4 ${
                  durableStatus.primaryDb.readyForDurableWrites
                    ? 'text-[#22C55E]'
                    : 'text-[#FFB020]'
                }`}
              />
              <div>
                <div className="font-bold text-slate-900 dark:text-white">
                  Durable Primary Ledger &amp; Migration Status
                </div>
                <div className="text-[11px] text-slate-500 dark:text-[#AAB6C8]">
                  Primary (Authoritative):{' '}
                  <span className="font-mono text-slate-700 dark:text-white">
                    {durableStatus.primaryDb.projectId || 'unset'} /{' '}
                    {durableStatus.primaryDb.databaseId || '(default)'}
                  </span>
                  {' · '}
                  <span
                    className={
                      durableStatus.primaryDb.readyForDurableWrites
                        ? 'text-[#22C55E] font-semibold'
                        : 'text-[#FFB020] font-semibold'
                    }
                  >
                    {durableStatus.primaryDb.readyForDurableWrites
                      ? 'Ready for atomic writes'
                      : 'Awaiting server credentials'}
                  </span>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleRunMigrationDryRun()}
              disabled={migrationBusy || !durableStatus.primaryDb.readyForDurableWrites}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-[#30445F] bg-white dark:bg-[#071426] text-[11px] font-semibold text-slate-700 dark:text-white hover:border-[#A3F500] cursor-pointer disabled:opacity-50 transition-colors"
            >
              <RefreshCw className={`w-3 h-3 ${migrationBusy ? 'animate-spin' : ''}`} />
              <span>{migrationBusy ? 'Scanning...' : 'Run Dry-Run Migration Check'}</span>
            </button>
          </div>

          {!durableStatus.primaryDb.readyForDurableWrites &&
            durableStatus.requiredEnvIfNotReady.length > 0 && (
              <div className="rounded-lg border border-[#FFB020]/30 bg-[#FFB020]/10 px-2.5 py-1.5 text-[11px] text-amber-700 dark:text-[#FFB020]">
                Missing server environment variables for durable primary writes:{' '}
                <span className="font-mono font-semibold">
                  {durableStatus.requiredEnvIfNotReady.join(', ')}
                </span>
              </div>
            )}

          {migrationError && (
            <div className="rounded-lg border border-[#EF4444]/30 bg-[#EF4444]/10 px-2.5 py-1.5 text-[11px] text-[#EF4444]">
              {migrationError}
            </div>
          )}

          {migrationReport && (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-[11px] font-mono tabular-nums">
              <div className="rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] px-2.5 py-1.5">
                <div className="text-[10px] uppercase text-slate-500 dark:text-[#AAB6C8]">Scanned</div>
                <div className="font-bold text-slate-900 dark:text-white">{migrationReport.totalScanned}</div>
              </div>
              <div className="rounded-lg border border-[#22C55E]/30 bg-[#22C55E]/10 px-2.5 py-1.5">
                <div className="text-[10px] uppercase text-[#22C55E]">Eligible</div>
                <div className="font-bold text-[#22C55E]">{migrationReport.migratedCount}</div>
              </div>
              <div className="rounded-lg border border-[#00B8FF]/30 bg-[#00B8FF]/10 px-2.5 py-1.5">
                <div className="text-[10px] uppercase text-[#00B8FF]">Already Migrated</div>
                <div className="font-bold text-[#00B8FF]">{migrationReport.alreadyMigratedCount}</div>
              </div>
              <div className="rounded-lg border border-[#FFB020]/30 bg-[#FFB020]/10 px-2.5 py-1.5">
                <div className="text-[10px] uppercase text-[#FFB020]">Skipped</div>
                <div className="font-bold text-[#FFB020]">{migrationReport.skippedCount}</div>
              </div>
              <div className="rounded-lg border border-[#EF4444]/30 bg-[#EF4444]/10 px-2.5 py-1.5">
                <div className="text-[10px] uppercase text-[#EF4444]">Failed</div>
                <div className="font-bold text-[#EF4444]">{migrationReport.failedCount}</div>
              </div>
            </div>
          )}
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 px-3 py-2 text-xs text-[#EF4444]">
          {error}
        </div>
      )}

      {summary && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 text-xs font-mono">
            <div className="rounded-xl border border-[#22C55E]/30 bg-[#22C55E]/10 p-3">
              <div className="text-[10px] font-bold uppercase text-[#22C55E]">Verified Deposits</div>
              <div className="text-sm font-black text-[#22C55E] tabular-nums mt-1">
                {fmtKes(summary.totalVerifiedDeposits)}
              </div>
            </div>

            <div className="rounded-xl border border-[#FFB020]/30 bg-[#FFB020]/10 p-3">
              <div className="text-[10px] font-bold uppercase text-[#FFB020]">Stakes Placed</div>
              <div className="text-sm font-black text-[#FFB020] tabular-nums mt-1">
                {fmtKes(summary.totalStakesPlaced)}
              </div>
            </div>

            <div className="rounded-xl border border-[#EF4444]/30 bg-[#EF4444]/10 p-3">
              <div className="text-[10px] font-bold uppercase text-[#EF4444]">Losing Stakes</div>
              <div className="text-sm font-black text-[#EF4444] tabular-nums mt-1">
                {fmtKes(summary.totalLosingStakes)}
              </div>
            </div>

            <div className="rounded-xl border border-[#00B8FF]/30 bg-[#00B8FF]/10 p-3">
              <div className="text-[10px] font-bold uppercase text-[#00B8FF]">Verified Winnings</div>
              <div className="text-sm font-black text-[#00B8FF] tabular-nums mt-1">
                {fmtKes(summary.totalVerifiedWinnings)}
              </div>
            </div>

            <div className="rounded-xl border border-[#FFB020]/30 bg-[#FFB020]/10 p-3">
              <div className="text-[10px] font-bold uppercase text-[#FFB020]">Withdrawals</div>
              <div className="text-sm font-black text-[#FFB020] tabular-nums mt-1">
                {fmtKes(summary.totalWithdrawals)}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#14243A] p-3">
              <div className="text-[10px] font-bold uppercase text-slate-500 dark:text-[#AAB6C8] flex items-center gap-1">
                <Wallet className="w-3 h-3 text-[#A3F500]" />
                Customer Balances
              </div>
              <div className="text-sm font-black text-slate-900 dark:text-white tabular-nums mt-1">
                {fmtKes(summary.totalCustomerBalances)}
              </div>
            </div>

            <div className="rounded-xl border border-[#FFB020]/30 bg-[#FFB020]/10 p-3">
              <div className="text-[10px] font-bold uppercase text-[#FFB020]">
                Pending ({summary.pendingPaymentsCount})
              </div>
              <div className="text-sm font-black text-[#FFB020] tabular-nums mt-1">
                {fmtKes(summary.pendingPaymentsAmount)}
              </div>
            </div>

            <div className="rounded-xl border border-[#EF4444]/30 bg-[#EF4444]/10 p-3">
              <div className="text-[10px] font-bold uppercase text-[#EF4444]">
                Failed ({summary.failedTransactionsCount})
              </div>
              <div className="text-sm font-black text-[#EF4444] tabular-nums mt-1">
                {fmtKes(summary.failedTransactionsAmount)}
              </div>
            </div>

            <div
              className={`rounded-xl border p-3 sm:col-span-2 lg:col-span-2 ${
                summary.discrepancyCount === 0
                  ? 'border-[#22C55E]/40 bg-[#22C55E]/10'
                  : 'border-[#EF4444]/50 bg-[#EF4444]/15'
              }`}
            >
              <div
                className={`text-[10px] font-bold uppercase flex items-center gap-1 ${
                  summary.discrepancyCount === 0 ? 'text-[#22C55E]' : 'text-[#EF4444]'
                }`}
              >
                {summary.discrepancyCount === 0 ? (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                ) : (
                  <AlertTriangle className="w-3.5 h-3.5" />
                )}
                Reconciliation Discrepancies ({summary.discrepancyCount})
              </div>
              <div
                className={`text-sm font-black tabular-nums mt-1 ${
                  summary.discrepancyCount === 0 ? 'text-[#22C55E]' : 'text-[#EF4444]'
                }`}
              >
                {summary.discrepancyCount === 0
                  ? 'Balanced · KSh 0.00 diff'
                  : `${fmtKes(summary.totalDiscrepancy)} (Ledger: ${fmtKes(summary.totalLedgerBalances)})`}
              </div>
            </div>
          </div>

          {summary.discrepancies.length > 0 && (
            <div className="rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 p-3 flex flex-col gap-2">
              <div className="text-xs font-extrabold text-[#EF4444] flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" />
                Accounts With Balance vs Ledger Discrepancy
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[11px] font-mono tabular-nums">
                  <thead>
                    <tr className="text-[10px] uppercase text-[#EF4444] border-b border-[#EF4444]/25">
                      <th className="py-1 pr-3">UID</th>
                      <th className="py-1 pr-3 text-right">Ledger Balance</th>
                      <th className="py-1 pr-3 text-right">Wallet Balance</th>
                      <th className="py-1 text-right">Difference</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.discrepancies.map((d) => (
                      <tr key={d.uid} className="border-b border-[#EF4444]/15">
                        <td className="py-1 pr-3 text-slate-800 dark:text-white">{d.uid}</td>
                        <td className="py-1 pr-3 text-right text-slate-800 dark:text-white">{fmtKes(d.ledgerBalance)}</td>
                        <td className="py-1 pr-3 text-right text-slate-800 dark:text-white">{fmtKes(d.walletBalance)}</td>
                        <td className="py-1 text-right font-bold text-[#EF4444]">{fmtKes(d.discrepancy)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 dark:text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by transaction ID, UID, reference, reason, or actor..."
                className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-[#64748B] focus:outline-none focus:border-[#A3F500]"
              />
            </div>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as 'all' | LedgerEntry['type'])}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
            >
              <option value="all">All Types ({summary.entryCount})</option>
              <option value="deposit">Deposits</option>
              <option value="stake">Stakes</option>
              <option value="win">Win Payouts</option>
              <option value="loss_settlement">Loss Settlements</option>
              <option value="refund">Refunds</option>
              <option value="withdrawal">Withdrawals</option>
              <option value="admin_adjustment">Manual Adjustments</option>
              <option value="reversal">Reversals</option>
            </select>
          </div>

          <div className="overflow-x-auto max-h-[380px] overflow-y-auto rounded-xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426]">
            <table className="w-full text-left text-[11px]">
              <thead className="sticky top-0 bg-slate-100 dark:bg-[#14243A] text-[10px] uppercase text-slate-500 dark:text-[#AAB6C8] border-b border-slate-200 dark:border-[#30445F]">
                <tr>
                  <th className="py-2 px-2.5">Type</th>
                  <th className="py-2 px-2.5">Ref / Customer</th>
                  <th className="py-2 px-2.5 text-right">Amount</th>
                  <th className="py-2 px-2.5 text-right">Prev → New</th>
                  <th className="py-2 px-2.5">Status</th>
                  <th className="py-2 px-2.5">Reason / Actor</th>
                  <th className="py-2 px-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredEntries.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-500 dark:text-[#AAB6C8]">
                      No matching ledger entries recorded yet.
                    </td>
                  </tr>
                ) : (
                  filteredEntries.map((entry) => {
                    const isCredit = entry.deltaCents > 0;
                    const isDebit = entry.deltaCents < 0;
                    const alreadyReversed = reversedIds.has(entry.id);
                    const canReverse =
                      entry.status === 'completed' &&
                      entry.deltaCents !== 0 &&
                      entry.type !== 'reversal' &&
                      !alreadyReversed;
                    return (
                      <tr
                        key={entry.id}
                        className="border-t border-slate-100 dark:border-[#30445F]/60 hover:bg-slate-50/60 dark:hover:bg-[#14243A]/70 font-mono"
                      >
                        <td className="py-2 px-2.5 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-bold uppercase ${TYPE_COLORS[entry.type]}`}
                          >
                            {isCredit ? (
                              <ArrowDownLeft className="w-3 h-3" />
                            ) : isDebit ? (
                              <ArrowUpRight className="w-3 h-3" />
                            ) : null}
                            {TYPE_LABELS[entry.type]}
                          </span>
                        </td>
                        <td className="py-2 px-2.5">
                          <div className="font-bold text-slate-900 dark:text-white truncate max-w-[160px]">
                            {entry.reference}
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-[#64748B] truncate max-w-[160px]">
                            {entry.uid} · {new Date(entry.timestamp).toLocaleString()}
                          </div>
                        </td>
                        <td
                          className={`py-2 px-2.5 text-right font-bold whitespace-nowrap tabular-nums ${
                            isCredit
                              ? 'text-[#22C55E]'
                              : isDebit
                              ? 'text-[#EF4444]'
                              : 'text-[#64748B]'
                          }`}
                        >
                          {isCredit ? '+' : isDebit ? '−' : ''}
                          {fmtKes(entry.amount)}
                        </td>
                        <td className="py-2 px-2.5 text-right whitespace-nowrap text-[10px] text-slate-500 dark:text-[#AAB6C8] tabular-nums">
                          {entry.previousBalance.toFixed(2)} →{' '}
                          <span className="text-slate-900 dark:text-white font-bold">
                            {entry.newBalance.toFixed(2)}
                          </span>
                        </td>
                        <td className="py-2 px-2.5 whitespace-nowrap">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                              alreadyReversed
                                ? 'bg-[#30445F]/50 text-[#AAB6C8]'
                                : entry.status === 'completed'
                                ? 'bg-[#22C55E]/15 text-[#22C55E]'
                                : entry.status === 'failed'
                                ? 'bg-[#EF4444]/15 text-[#EF4444]'
                                : 'bg-[#FFB020]/15 text-[#FFB020]'
                            }`}
                          >
                            {alreadyReversed ? 'reversed' : entry.status}
                          </span>
                        </td>
                        <td className="py-2 px-2.5 font-sans">
                          <div className="text-[11px] text-slate-700 dark:text-white max-w-[230px] truncate" title={entry.reason}>
                            {entry.reason}
                          </div>
                          <div className="text-[10px] font-mono text-slate-500 dark:text-[#64748B] truncate max-w-[230px]">
                            by {entry.actor}
                          </div>
                        </td>
                        <td className="py-2 px-2.5 text-right whitespace-nowrap">
                          {canReverse ? (
                            <button
                              type="button"
                              onClick={() => {
                                setReversingEntry(entry);
                                setReverseReason('');
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 dark:border-[#30445F] bg-white dark:bg-[#14243A] hover:border-[#FFB020] text-[10px] font-bold text-slate-700 dark:text-white cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" />
                              Reverse
                            </button>
                          ) : (
                            <span className="text-[10px] text-[#64748B]">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      {reversingEntry && (
        <div className="fixed inset-0 z-50 bg-[#071426]/80 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmReverse}
            className="w-full max-w-md rounded-2xl border border-[#30445F] bg-[#101F33] text-white p-5 flex flex-col gap-3.5 shadow-2xl"
          >
            <h3 className="text-base font-extrabold flex items-center gap-2">
              <RotateCcw className="w-4 h-4 text-[#FFB020]" />
              Authorize Ledger Reversal
            </h3>
            <p className="text-xs text-[#AAB6C8] leading-relaxed">
              This creates a new permanent offsetting entry for{' '}
              <strong className="font-mono text-white">{reversingEntry.reference}</strong> (
              <strong className="font-mono text-white">
                {reversingEntry.deltaCents > 0 ? '+' : '−'}
                {fmtKes(reversingEntry.amount)}
              </strong>
              ). The original record is preserved forever.
            </p>
            <label className="flex flex-col gap-1 text-[11px] font-bold text-[#AAB6C8]">
              Mandatory Reversal Reason
              <input
                type="text"
                required
                minLength={4}
                maxLength={180}
                value={reverseReason}
                onChange={(e) => setReverseReason(e.target.value)}
                placeholder="e.g. Duplicate callback / payment chargeback confirmed"
                className="px-3 py-2 rounded-xl border border-[#30445F] bg-[#071426] text-xs text-white placeholder:text-[#64748B] focus:outline-none focus:border-[#A3F500]"
              />
            </label>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setReversingEntry(null)}
                className="px-4 py-2 rounded-xl border border-[#30445F] bg-[#14243A] text-xs font-semibold text-[#AAB6C8] hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={reversingBusy || reverseReason.trim().length < 4}
                className="px-4 py-2 rounded-xl bg-[#FFB020] hover:bg-[#ffbe47] disabled:opacity-50 text-[#071426] text-xs font-extrabold cursor-pointer"
              >
                {reversingBusy ? 'Reversing...' : 'Confirm Reversal'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
