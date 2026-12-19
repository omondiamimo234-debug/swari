import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Loader2,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { auth } from '../../firebase';
import { SasaPayChannelFlags, SasaPayLimitsAndFees, SasaPayPublicConfig } from '../../types/sportsbook';
import { safeParseJson } from '../../utils/safeFetch';

interface CredentialsStatus {
  clientIdConfigured: boolean;
  clientSecretConfigured: boolean;
  merchantCodeConfigured: boolean;
  webhookSecretConfigured: boolean;
  depositEnabled: boolean;
  withdrawEnabled: boolean;
  callbackUrl: string;
}

interface ReconcileSummary {
  totalDeposited: number;
  totalWithdrawn: number;
  totalFees: number;
  pendingDeposits: number;
  pendingWithdrawals: number;
  pendingReviewWithdrawals: number;
  failedCount: number;
  totalTransactions: number;
}

interface LedgerRow {
  reference: string;
  uid: string;
  type: 'deposit' | 'withdraw';
  channel?: string;
  networkCode?: string;
  amount: number;
  fee?: number;
  totalDebit?: number;
  phone: string;
  status: string;
  resultDesc: string;
  updatedAt: number;
}

interface AuditRow {
  id: string;
  event: string;
  reference: string;
  channel?: string;
  networkCode?: string;
  amount?: number;
  status: string;
  note: string;
  actorEmail?: string;
  createdAtIso: string;
}

const DEFAULT_CHANNELS: SasaPayChannelFlags = {
  mpesaDeposit: true,
  airtelDeposit: true,
  tkashDeposit: false,
  sasapayWalletDeposit: true,
  cardDeposit: false,
  intlCardDeposit: false,
  paymentLinkDeposit: false,
  mpesaWithdraw: true,
  airtelWithdraw: true,
  tkashWithdraw: false,
  sasapayWalletWithdraw: true,
};

const DEFAULT_LIMITS: SasaPayLimitsAndFees = {
  minDeposit: 50,
  maxDeposit: 250000,
  minWithdraw: 150,
  maxWithdraw: 150000,
  withdrawFeeFlat: 0,
  withdrawFeePct: 0,
  requireManualApprovalAbove: 50000,
  indicativeUsdToKesRate: 129,
};

export const AdminSasaPayPanel: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [reviewingRef, setReviewingRef] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [environment, setEnvironment] = useState<'sandbox' | 'production'>('sandbox');
  const [channels, setChannels] = useState<SasaPayChannelFlags>(DEFAULT_CHANNELS);
  const [limits, setLimits] = useState<SasaPayLimitsAndFees>(DEFAULT_LIMITS);
  const [creds, setCreds] = useState<CredentialsStatus | null>(null);

  const [summary, setSummary] = useState<ReconcileSummary | null>(null);
  const [pendingReview, setPendingReview] = useState<LedgerRow[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditRow[]>([]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setMsg(null);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) {
        setMsg({ type: 'err', text: 'Admin session missing. Please sign in again.' });
        return;
      }
      const headers = { Authorization: `Bearer ${token}` };
      const [cfgRes, recRes] = await Promise.all([
        fetch('/api/admin/sasapay/config', { headers, cache: 'no-store' }),
        fetch('/api/admin/sasapay/reconcile', { headers, cache: 'no-store' }),
      ]);
      const cfgJson = await safeParseJson<{
        ok?: boolean;
        settings?: SasaPayPublicConfig;
        credentials?: CredentialsStatus;
        error?: string;
      }>(cfgRes);
      if (cfgJson?.ok && cfgJson.settings) {
        setEnvironment(cfgJson.settings.environment);
        setChannels(cfgJson.settings.channels);
        setLimits(cfgJson.settings.limits);
        setCreds(cfgJson.credentials || null);
      }
      const recJson = await safeParseJson<{
        ok?: boolean;
        summary?: ReconcileSummary;
        pendingReview?: LedgerRow[];
        auditLogs?: AuditRow[];
      }>(recRes);
      if (recJson?.ok) {
        setSummary(recJson.summary || null);
        setPendingReview(Array.isArray(recJson.pendingReview) ? recJson.pendingReview : []);
        setAuditLogs(Array.isArray(recJson.auditLogs) ? recJson.auditLogs : []);
      }
    } catch {
      setMsg({ type: 'err', text: 'Failed to load SasaPay management data.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSave = async () => {
    setSaving(true);
    setMsg(null);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) return;
      const res = await fetch('/api/admin/sasapay/config', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ environment, channels, limits }),
      });
      const json = await safeParseJson<{ ok?: boolean; error?: string }>(res);
      if (!res.ok || !json?.ok) {
        setMsg({ type: 'err', text: json?.error || 'Could not save SasaPay settings.' });
        return;
      }
      setMsg({ type: 'ok', text: `SasaPay settings saved (${environment}).` });
      void loadAll();
    } catch {
      setMsg({ type: 'err', text: 'Network error while saving SasaPay settings.' });
    } finally {
      setSaving(false);
    }
  };

  const handleReview = async (reference: string, action: 'approve' | 'reject') => {
    setReviewingRef(reference);
    setMsg(null);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) return;
      const res = await fetch(`/api/admin/sasapay/withdrawals/${encodeURIComponent(reference)}/review`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ action }),
      });
      const json = await safeParseJson<{ ok?: boolean; error?: string; status?: string }>(res);
      if (!res.ok || !json?.ok) {
        setMsg({ type: 'err', text: json?.error || `Failed to ${action} ${reference}.` });
        return;
      }
      setMsg({
        type: 'ok',
        text:
          action === 'approve'
            ? `Withdrawal ${reference} approved and submitted to SasaPay.`
            : `Withdrawal ${reference} rejected and reserved funds released.`,
      });
      void loadAll();
    } finally {
      setReviewingRef(null);
    }
  };

  const toggleFlag = (key: keyof SasaPayChannelFlags) => {
    setChannels((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-4 flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-500" />
          <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
            SasaPay Channels, Limits, Review &amp; Reconciliation
          </h4>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {msg && (
        <div
          className={`px-3 py-2 rounded-xl text-xs font-semibold border ${
            msg.type === 'ok'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-rose-300'
          }`}
        >
          {msg.text}
        </div>
      )}

      {creds && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
          {[
            ['Client ID', creds.clientIdConfigured],
            ['Client Secret', creds.clientSecretConfigured],
            ['Merchant Code', creds.merchantCodeConfigured],
            ['Webhook Secret', creds.webhookSecretConfigured],
          ].map(([label, ok]) => (
            <div
              key={String(label)}
              className="rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 flex items-center justify-between"
            >
              <span className="text-slate-500 dark:text-slate-400">{label}</span>
              <span className={ok ? 'text-emerald-500 font-bold' : 'text-amber-500 font-bold'}>
                {ok ? 'Set' : 'Missing'}
              </span>
            </div>
          ))}
        </div>
      )}

      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div className="rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-2.5">
            <div className="text-[10px] uppercase text-slate-500">Deposits</div>
            <div className="text-sm font-black font-mono text-emerald-500">
              KES {summary.totalDeposited.toLocaleString()}
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-2.5">
            <div className="text-[10px] uppercase text-slate-500">Withdrawals</div>
            <div className="text-sm font-black font-mono text-slate-900 dark:text-white">
              KES {summary.totalWithdrawn.toLocaleString()}
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-2.5">
            <div className="text-[10px] uppercase text-slate-500">Manual Review</div>
            <div className="text-sm font-black font-mono text-amber-500">
              KES {summary.pendingReviewWithdrawals.toLocaleString()}
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-2.5">
            <div className="text-[10px] uppercase text-slate-500">Fees / Failed</div>
            <div className="text-sm font-black font-mono text-slate-700 dark:text-slate-200">
              KES {summary.totalFees.toLocaleString()} / {summary.failedCount}
            </div>
          </div>
        </div>
      )}

      {/* Environment */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 p-3">
        <div>
          <div className="text-xs font-bold text-slate-900 dark:text-white">Active Environment</div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            Test in sandbox before enabling production payouts.
          </div>
        </div>
        <div className="flex gap-1.5">
          {(['sandbox', 'production'] as const).map((env) => (
            <button
              key={env}
              type="button"
              onClick={() => setEnvironment(env)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase cursor-pointer ${
                environment === env
                  ? env === 'production'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-amber-500 text-slate-950'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {env}
            </button>
          ))}
        </div>
      </div>

      {/* Channels */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex flex-col gap-2">
          <div className="text-xs font-bold text-slate-900 dark:text-white">Deposit Channels (Money In)</div>
          {(
            [
              ['mpesaDeposit', 'M-PESA STK Push (63902)'],
              ['airtelDeposit', 'Airtel Money (63903)'],
              ['tkashDeposit', 'T-Kash (only if approved)'],
              ['sasapayWalletDeposit', 'SasaPay Wallet'],
              ['cardDeposit', 'Visa / Mastercard (if approved)'],
              ['intlCardDeposit', 'International Cards (if approved)'],
              ['paymentLinkDeposit', 'Hosted Payment Links (if approved)'],
            ] as Array<[keyof SasaPayChannelFlags, string]>
          ).map(([key, label]) => (
            <label key={key} className="flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <span>{label}</span>
              <input
                type="checkbox"
                checked={channels[key]}
                onChange={() => toggleFlag(key)}
                className="accent-emerald-500 w-4 h-4"
              />
            </label>
          ))}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex flex-col gap-2">
          <div className="text-xs font-bold text-slate-900 dark:text-white">Withdrawal Channels (Money Out)</div>
          {(
            [
              ['mpesaWithdraw', 'M-PESA B2C (63902)'],
              ['airtelWithdraw', 'Airtel Money B2C (63903)'],
              ['tkashWithdraw', 'T-Kash (only if approved)'],
              ['sasapayWalletWithdraw', 'SasaPay Wallet'],
            ] as Array<[keyof SasaPayChannelFlags, string]>
          ).map(([key, label]) => (
            <label key={key} className="flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <span>{label}</span>
              <input
                type="checkbox"
                checked={channels[key]}
                onChange={() => toggleFlag(key)}
                className="accent-emerald-500 w-4 h-4"
              />
            </label>
          ))}
          <p className="text-[10px] text-amber-500 mt-1">
            Do not enable T-Kash, Cards, or International Cards until SasaPay confirms merchant approval.
          </p>
        </div>
      </div>

      {/* Limits & Fees */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {(
          [
            ['minDeposit', 'Min Deposit (KES)'],
            ['maxDeposit', 'Max Deposit (KES)'],
            ['minWithdraw', 'Min Withdraw (KES)'],
            ['maxWithdraw', 'Max Withdraw (KES)'],
            ['withdrawFeeFlat', 'Flat Fee (KES)'],
            ['withdrawFeePct', 'Fee (%)'],
            ['requireManualApprovalAbove', 'Manual Review ≥'],
            ['indicativeUsdToKesRate', '1 USD ≈ KES'],
          ] as Array<[keyof SasaPayLimitsAndFees, string]>
        ).map(([key, label]) => (
          <label key={key} className="flex flex-col gap-1 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
            <span>{label}</span>
            <input
              type="number"
              value={limits[key]}
              onChange={(e) =>
                setLimits((prev) => ({
                  ...prev,
                  [key]: Number(e.target.value) || 0,
                }))
              }
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono text-slate-900 dark:text-white"
            />
          </label>
        ))}
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => void handleSave()}
          disabled={saving}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
        >
          {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          Save SasaPay Settings
        </button>
      </div>

      {/* Manual Review Queue */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex flex-col gap-2">
        <div className="text-xs font-bold text-slate-900 dark:text-white">
          Pending Manual Withdrawal Reviews ({pendingReview.length})
        </div>
        {pendingReview.length === 0 ? (
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            No withdrawals currently queued for manual review.
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {pendingReview.map((row) => (
              <div
                key={row.reference}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 dark:bg-slate-900 px-3 py-2 border border-slate-200 dark:border-slate-800 text-xs"
              >
                <div>
                  <div className="font-mono font-bold text-slate-900 dark:text-white">
                    {row.reference} · KES {row.amount.toLocaleString()}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {row.phone} · {row.channel || 'mpesa'} ({row.networkCode || '63902'}) · Fee KES {row.fee || 0}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={reviewingRef === row.reference}
                    onClick={() => void handleReview(row.reference, 'approve')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Approve
                  </button>
                  <button
                    type="button"
                    disabled={reviewingRef === row.reference}
                    onClick={() => void handleReview(row.reference, 'reject')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold cursor-pointer"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Audit Log */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex flex-col gap-2">
        <div className="text-xs font-bold text-slate-900 dark:text-white">
          Recent Financial Audit Log ({auditLogs.length})
        </div>
        {auditLogs.length === 0 ? (
          <div className="text-[11px] text-slate-500 dark:text-slate-400">No financial audit events recorded yet.</div>
        ) : (
          <div className="max-h-48 overflow-y-auto flex flex-col divide-y divide-slate-200 dark:divide-slate-800 text-[11px]">
            {auditLogs.slice(0, 25).map((a) => (
              <div key={a.id} className="py-1.5 flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <span className="font-bold text-slate-800 dark:text-slate-200">{a.event}</span>
                  <span className="mx-1.5 text-slate-400">·</span>
                  <span className="font-mono text-slate-500">{a.reference}</span>
                  <div className="text-slate-500 dark:text-slate-400 truncate">{a.note}</div>
                </div>
                <span className="font-mono text-slate-400 shrink-0">
                  {a.amount ? `KES ${a.amount.toLocaleString()}` : a.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
