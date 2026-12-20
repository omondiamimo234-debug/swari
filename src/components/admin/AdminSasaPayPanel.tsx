import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  KeyRound,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Wallet,
  Wifi,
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
  providerRef?: string;
  receiptNumber?: string;
  uid: string;
  type: 'deposit' | 'withdraw';
  channel?: string;
  networkCode?: string;
  amount: number;
  currency?: string;
  fee?: number;
  totalDebit?: number;
  phone: string;
  status: string;
  resultDesc: string;
  verificationError?: string;
  walletCreditStatus?: 'pending' | 'credited' | 'failed';
  walletCreditError?: string;
  appliedToFirestore?: boolean;
  callbackCount?: number;
  lastCallbackAtIso?: string;
  lastCheckedAtIso?: string;
  updatedAt: number;
}

interface CallbackLogRow {
  id: string;
  provider: string;
  reference: string;
  sourceIp: string;
  hmacValid: boolean;
  outcome: string;
  statusCode: number;
  amount?: number;
  note: string;
  timestamp: string;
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

interface AiConfigStatus {
  configured: boolean;
  source: 'admin' | 'env' | 'none';
  maskedHint: string;
  updatedAtIso: string;
}

interface MerchantBalanceInfo {
  ok: true;
  currency: string;
  orgAccountBalance: number;
  accounts: Array<{ label: string; balance: number }>;
  primaryPayoutBalance: number;
  primaryPayoutLabel: string;
  checkedAtIso: string;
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
  depositFeeFlat: 0,
  depositFeePct: 10,
  withdrawFeeFlat: 0,
  withdrawFeePct: 10,
  requireManualApprovalAbove: 50000,
  indicativeUsdToKesRate: 129,
};

function badgeClassForStatus(status: string): string {
  const s = status.toLowerCase();
  if (s.includes('connected') && !s.includes('not connected')) {
    return 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/30';
  }
  if (s.includes('confirmed') || s === 'completed' || s === 'credited') {
    return 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/30';
  }
  if (s.includes('callback received') || s.includes('pending') || s.includes('missing')) {
    return 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/30';
  }
  if (s.includes('fail') || s.includes('not connected') || s.includes('rejected')) {
    return 'bg-rose-500/15 text-rose-600 dark:text-rose-300 border-rose-500/30';
  }
  return 'bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-500/30';
}

export const AdminSasaPayPanel: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [reviewingRef, setReviewingRef] = useState<string | null>(null);
  const [recheckingRef, setRecheckingRef] = useState<string | null>(null);
  const [diagBusy, setDiagBusy] = useState<string | null>(null);
  const [diagStatus, setDiagStatus] = useState<{ label: string; detail: string; detailsJson?: string } | null>(null);
  const [showLogs, setShowLogs] = useState(true);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [environment, setEnvironment] = useState<'sandbox' | 'production'>('sandbox');
  const [channels, setChannels] = useState<SasaPayChannelFlags>(DEFAULT_CHANNELS);
  const [limits, setLimits] = useState<SasaPayLimitsAndFees>(DEFAULT_LIMITS);
  const [creds, setCreds] = useState<CredentialsStatus | null>(null);

  const [summary, setSummary] = useState<ReconcileSummary | null>(null);
  const [pendingReview, setPendingReview] = useState<LedgerRow[]>([]);
  const [recentTransactions, setRecentTransactions] = useState<LedgerRow[]>([]);
  const [callbackLogs, setCallbackLogs] = useState<CallbackLogRow[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditRow[]>([]);

  // Gemini AI Key state (server-side only; raw key never fetched back)
  const [aiStatus, setAiStatus] = useState<AiConfigStatus | null>(null);
  const [aiKeyInput, setAiKeyInput] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiMsg, setAiMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Live SasaPay Merchant Balance state (Admin-only)
  const [merchantBalance, setMerchantBalance] = useState<MerchantBalanceInfo | null>(null);
  const [merchantBalEnv, setMerchantBalEnv] = useState<'sandbox' | 'production' | null>(null);
  const [merchantBalBusy, setMerchantBalBusy] = useState(false);
  const [merchantBalError, setMerchantBalError] = useState<string | null>(null);

  const loadMerchantBalance = useCallback(async () => {
    setMerchantBalBusy(true);
    setMerchantBalError(null);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) return;
      const res = await fetch('/api/admin/sasapay/balance', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      const json = await safeParseJson<{
        ok?: boolean;
        environment?: 'sandbox' | 'production';
        balance?: MerchantBalanceInfo;
        error?: string;
      }>(res);
      if (!res.ok || !json?.ok || !json.balance) {
        setMerchantBalance(null);
        setMerchantBalEnv(json?.environment || null);
        setMerchantBalError(json?.error || 'Could not retrieve SasaPay merchant balance.');
        return;
      }
      setMerchantBalance(json.balance);
      setMerchantBalEnv(json.environment || null);
    } catch {
      setMerchantBalance(null);
      setMerchantBalError('Network error checking SasaPay merchant balance.');
    } finally {
      setMerchantBalBusy(false);
    }
  }, []);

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
      const [cfgRes, recRes, aiRes] = await Promise.all([
        fetch('/api/admin/sasapay/config', { headers, cache: 'no-store' }),
        fetch('/api/admin/sasapay/reconcile', { headers, cache: 'no-store' }),
        fetch('/api/admin/ai-config', { headers, cache: 'no-store' }),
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
        recentTransactions?: LedgerRow[];
        callbackLogs?: CallbackLogRow[];
        auditLogs?: AuditRow[];
      }>(recRes);
      if (recJson?.ok) {
        setSummary(recJson.summary || null);
        setPendingReview(Array.isArray(recJson.pendingReview) ? recJson.pendingReview : []);
        setRecentTransactions(Array.isArray(recJson.recentTransactions) ? recJson.recentTransactions : []);
        setCallbackLogs(Array.isArray(recJson.callbackLogs) ? recJson.callbackLogs : []);
        setAuditLogs(Array.isArray(recJson.auditLogs) ? recJson.auditLogs : []);
      }
      const aiJson = await safeParseJson<{
        ok?: boolean;
        configured?: boolean;
        source?: 'admin' | 'env' | 'none';
        maskedHint?: string;
        updatedAtIso?: string;
      }>(aiRes);
      if (aiJson?.ok) {
        setAiStatus({
          configured: Boolean(aiJson.configured),
          source: aiJson.source || 'none',
          maskedHint: aiJson.maskedHint || '',
          updatedAtIso: aiJson.updatedAtIso || '',
        });
      }
    } catch {
      setMsg({ type: 'err', text: 'Failed to load SasaPay management data.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
    void loadMerchantBalance();
  }, [loadAll, loadMerchantBalance]);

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

  const runDiagnostic = async (
    key: 'test-connection' | 'check-oauth' | 'check-merchant' | 'test-callback'
  ) => {
    setDiagBusy(key);
    setDiagStatus(null);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) return;
      const res = await fetch(`/api/admin/sasapay/${key}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await safeParseJson<{
        ok?: boolean;
        status?: string;
        message?: string;
        error?: string;
        checks?: Record<string, unknown>;
        callbackCheck?: { url?: string; ok?: boolean; httpStatus?: number; error?: string };
        ipnCheck?: { url?: string; ok?: boolean; httpStatus?: number; error?: string };
      }>(res);
      const label = json?.status || (json?.ok ? 'Connected' : 'Not Connected');
      const detail =
        json?.message ||
        json?.error ||
        (key === 'test-callback'
          ? `Callback HTTP ${json?.callbackCheck?.httpStatus ?? 0} · IPN HTTP ${json?.ipnCheck?.httpStatus ?? 0}`
          : json?.ok
          ? 'Diagnostic passed.'
          : 'Diagnostic check failed.');
      const detailsJson = json?.checks
        ? JSON.stringify(json.checks, null, 2)
        : json?.callbackCheck
        ? JSON.stringify({ callbackCheck: json.callbackCheck, ipnCheck: json.ipnCheck }, null, 2)
        : undefined;
      setDiagStatus({ label, detail, detailsJson });
    } catch {
      setDiagStatus({ label: 'Not Connected', detail: 'Network error calling diagnostic endpoint.' });
    } finally {
      setDiagBusy(null);
    }
  };

  const handleRecheckDeposit = async (reference: string) => {
    setRecheckingRef(reference);
    setMsg(null);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) return;
      const res = await fetch(`/api/admin/payments/${encodeURIComponent(reference)}/verify`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await safeParseJson<{
        ok?: boolean;
        status?: string;
        receiptNumber?: string;
        resultDesc?: string;
        verificationError?: string;
        walletCreditStatus?: string;
        walletCreditError?: string;
        error?: string;
      }>(res);
      if (!res.ok || !json?.ok) {
        setMsg({ type: 'err', text: json?.error || `Failed to verify ${reference}.` });
        return;
      }
      const statusLabel =
        json.status === 'completed'
          ? 'Payment Confirmed'
          : json.status === 'failed'
          ? 'Payment Failed'
          : 'Payment Verification Pending';
      setMsg({
        type: json.status === 'completed' ? 'ok' : 'err',
        text: `${reference}: ${statusLabel}${json.receiptNumber ? ` (${json.receiptNumber})` : ''} — ${
          json.verificationError || json.resultDesc || ''
        }${json.walletCreditError ? ` · Backup note: ${json.walletCreditError}` : ''}`,
      });
      void loadAll();
    } catch {
      setMsg({ type: 'err', text: `Network error checking ${reference}.` });
    } finally {
      setRecheckingRef(null);
    }
  };

  const handleReview = async (reference: string, action: 'approve' | 'mark_paid' | 'reject') => {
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
            : action === 'mark_paid'
            ? `Withdrawal ${reference} marked paid and deducted from player wallet.`
            : `Withdrawal ${reference} rejected and reserved funds released.`,
      });
      void loadAll();
    } finally {
      setReviewingRef(null);
    }
  };

  const handleSaveAiKey = async (clear = false) => {
    setAiBusy(true);
    setAiMsg(null);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) return;
      const res = await fetch('/api/admin/ai-config', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(clear ? { clear: true } : { apiKey: aiKeyInput }),
      });
      const json = await safeParseJson<{
        ok?: boolean;
        configured?: boolean;
        source?: 'admin' | 'env' | 'none';
        maskedHint?: string;
        updatedAtIso?: string;
        error?: string;
      }>(res);
      if (!res.ok || !json?.ok) {
        setAiMsg({ type: 'err', text: json?.error || 'Could not update Gemini API key.' });
        return;
      }
      setAiStatus({
        configured: Boolean(json.configured),
        source: json.source || 'none',
        maskedHint: json.maskedHint || '',
        updatedAtIso: json.updatedAtIso || '',
      });
      setAiKeyInput('');
      setAiMsg({
        type: 'ok',
        text: clear ? 'Gemini API key cleared.' : 'Gemini API key saved securely on server.',
      });
    } catch {
      setAiMsg({ type: 'err', text: 'Network error saving Gemini API key.' });
    } finally {
      setAiBusy(false);
    }
  };

  const handleTestAiKey = async () => {
    setAiBusy(true);
    setAiMsg(null);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) return;
      const res = await fetch('/api/admin/ai-config/test', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await safeParseJson<{ ok?: boolean; reply?: string; source?: string; error?: string }>(res);
      if (!res.ok || !json?.ok) {
        setAiMsg({ type: 'err', text: json?.error || 'Gemini AI test failed.' });
        return;
      }
      setAiMsg({ type: 'ok', text: `Gemini AI connected (${json.source}): "${json.reply || 'OK'}"` });
    } catch {
      setAiMsg({ type: 'err', text: 'Network error testing Gemini AI.' });
    } finally {
      setAiBusy(false);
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
            SasaPay Channels, Diagnostics, Review &amp; Reconciliation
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

      {/* Diagnostic Actions Bar */}
      <div className="flex flex-wrap gap-1.5">
        {(
          [
            ['test-connection', 'Test API Connection'],
            ['check-oauth', 'Check OAuth Token'],
            ['check-merchant', 'Check Merchant Config'],
            ['test-callback', 'Test Callback Endpoint'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            disabled={diagBusy !== null}
            onClick={() => void runDiagnostic(key)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer disabled:opacity-50"
          >
            {diagBusy === key ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-500" />
            ) : (
              <Wifi className="w-3.5 h-3.5 text-emerald-500" />
            )}
            {label}
          </button>
        ))}
        <button
          type="button"
          disabled={merchantBalBusy}
          onClick={() => void loadMerchantBalance()}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 cursor-pointer disabled:opacity-50"
        >
          {merchantBalBusy ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-500" />
          ) : (
            <Wallet className="w-3.5 h-3.5 text-emerald-500" />
          )}
          Check Merchant Balance
        </button>
        <button
          type="button"
          onClick={() => setShowLogs((prev) => !prev)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
        >
          <Activity className="w-3.5 h-3.5 text-amber-500" />
          {showLogs ? 'Hide Payment Logs' : 'View Payment Logs'}
        </button>
      </div>

      {/* Live SasaPay Merchant Balance (Admin Only) */}
      <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 dark:bg-emerald-500/10 p-3 flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Wallet className="w-4 h-4 text-emerald-500" />
            <span className="text-xs font-bold text-slate-900 dark:text-white">
              Live SasaPay Merchant Balance
              {merchantBalEnv ? ` (${merchantBalEnv.toUpperCase()})` : ''}
            </span>
          </div>
          {merchantBalance && (
            <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
              Checked {new Date(merchantBalance.checkedAtIso).toLocaleTimeString()}
            </span>
          )}
        </div>
        {merchantBalBusy && !merchantBalance ? (
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-500" />
            Querying SasaPay merchant balance...
          </div>
        ) : merchantBalance ? (
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="text-xl font-black font-mono text-emerald-600 dark:text-emerald-400">
                {merchantBalance.currency} {merchantBalance.orgAccountBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
              <div className="text-[11px] text-slate-600 dark:text-slate-300">
                Payout source: <span className="font-bold">{merchantBalance.primaryPayoutLabel}</span> (
                {merchantBalance.currency} {merchantBalance.primaryPayoutBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })})
              </div>
            </div>
            {merchantBalance.accounts.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {merchantBalance.accounts.map((acc) => (
                  <div
                    key={acc.label}
                    className="rounded-lg bg-white/80 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 px-2.5 py-1.5"
                  >
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">{acc.label}</div>
                    <div className="text-xs font-mono font-bold text-slate-900 dark:text-white">
                      {merchantBalance.currency} {acc.balance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                  </div>
                ))}
              </div>
            )}
            <p className="text-[10px] text-slate-600 dark:text-slate-400">
              Withdrawals check this balance automatically before sending B2C payouts. Keep enough float for each payout plus SasaPay&apos;s provider fee (~KES 7 tx + KES 1 SMS).
            </p>
          </div>
        ) : (
          <div className="text-[11px] text-amber-600 dark:text-amber-400">
            {merchantBalError || 'Click "Check Merchant Balance" to query SasaPay.'}
          </div>
        )}
      </div>

      {diagStatus && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-3 flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`px-2 py-0.5 rounded-md border text-[10px] font-extrabold uppercase ${badgeClassForStatus(diagStatus.label)}`}>
              {diagStatus.label}
            </span>
            <span className="text-xs text-slate-700 dark:text-slate-200">{diagStatus.detail}</span>
          </div>
          {diagStatus.detailsJson && (
            <pre className="text-[10px] font-mono bg-slate-950 text-slate-200 rounded-lg p-2 overflow-x-auto max-h-40">
              {diagStatus.detailsJson}
            </pre>
          )}
        </div>
      )}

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
                {ok ? 'Set' : 'Optional/Missing'}
              </span>
            </div>
          ))}
        </div>
      )}

      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div className="rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-2.5">
            <div className="text-[10px] uppercase text-slate-500">Confirmed Deposits</div>
            <div className="text-sm font-black font-mono text-emerald-500">
              KES {summary.totalDeposited.toLocaleString()}
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-2.5">
            <div className="text-[10px] uppercase text-slate-500">Pending Deposits</div>
            <div className="text-sm font-black font-mono text-amber-500">
              KES {summary.pendingDeposits.toLocaleString()}
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-2.5">
            <div className="text-[10px] uppercase text-slate-500">Withdrawals</div>
            <div className="text-sm font-black font-mono text-slate-900 dark:text-white">
              KES {summary.totalWithdrawn.toLocaleString()}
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

      {/* Gemini AI Key (Server-Side Only) */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-3 flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-500" />
            <span className="text-xs font-bold text-slate-900 dark:text-white">Gemini AI API Key (Server-Side)</span>
          </div>
          <span
            className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase ${
              aiStatus?.configured
                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/30'
                : 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/30'
            }`}
          >
            {aiStatus?.configured
              ? `Configured (${aiStatus.source}${aiStatus.maskedHint ? ` · ${aiStatus.maskedHint}` : ''})`
              : 'Not Configured'}
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <KeyRound className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="password"
              value={aiKeyInput}
              onChange={(e) => setAiKeyInput(e.target.value)}
              placeholder="Paste GEMINI_API_KEY (stored encrypted/private on server only)"
              autoComplete="off"
              className="w-full pl-8 pr-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
            />
          </div>
          <button
            type="button"
            disabled={aiBusy || aiKeyInput.trim().length < 16}
            onClick={() => void handleSaveAiKey(false)}
            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
          >
            Save Key
          </button>
          <button
            type="button"
            disabled={aiBusy || !aiStatus?.configured}
            onClick={() => void handleTestAiKey()}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
          >
            Test AI
          </button>
          {aiStatus?.source === 'admin' && (
            <button
              type="button"
              disabled={aiBusy}
              onClick={() => void handleSaveAiKey(true)}
              className="px-3 py-1.5 rounded-lg bg-rose-600/15 hover:bg-rose-600/25 text-rose-600 dark:text-rose-300 text-xs font-bold cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>
        {aiMsg && (
          <div className={`text-[11px] font-semibold ${aiMsg.type === 'ok' ? 'text-emerald-500' : 'text-rose-500'}`}>
            {aiMsg.text}
          </div>
        )}
      </div>

      {/* Environment */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 p-3">
        <div>
          <div className="text-xs font-bold text-slate-900 dark:text-white">Active Environment</div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            Use Production (api.sasapay.app) for live payments and Sandbox for testing.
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
            ['depositFeeFlat', 'Deposit Fee (KES)'],
            ['depositFeePct', 'Deposit Fee (%)'],
            ['withdrawFeeFlat', 'Withdraw Fee (KES)'],
            ['withdrawFeePct', 'Withdraw Fee (%)'],
            ['requireManualApprovalAbove', 'Manual Review ≥'],
            ['indicativeUsdToKesRate', '1 USD ≈ KES'],
          ] as Array<[keyof SasaPayLimitsAndFees, string]>
        ).map(([key, label]) => (
          <label key={key} className="flex flex-col gap-1 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
            <span>{label}</span>
            <input
              type="number"
              min={key === 'minDeposit' || key === 'minWithdraw' ? 1 : 0}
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
      <p className="text-[11px] text-slate-500 dark:text-slate-400 -mt-1">
        Min Deposit and Min Withdraw can be lowered down to KES 1. Click &ldquo;Save SasaPay Settings&rdquo; to apply immediately.
      </p>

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
                <div className="min-w-0 flex-1">
                  <div className="font-mono font-bold text-slate-900 dark:text-white">
                    {row.reference} · KES {row.amount.toLocaleString()}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {row.phone} · {row.channel || 'mpesa'} ({row.networkCode || '63902'}) · Fee KES {row.fee || 0} · Net KES {Math.max(0, row.amount - (row.fee || 0)).toLocaleString()}
                  </div>
                  {row.resultDesc && (
                    <div className="text-[11px] text-amber-600 dark:text-amber-400 mt-0.5 break-words">
                      {row.resultDesc}
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={reviewingRef === row.reference}
                    onClick={() => void handleReview(row.reference, 'approve')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Approve &amp; Pay
                  </button>
                  <button
                    type="button"
                    disabled={reviewingRef === row.reference}
                    onClick={() => void handleReview(row.reference, 'mark_paid')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-bold cursor-pointer"
                  >
                    <Wallet className="w-3.5 h-3.5" />
                    Mark Paid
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

      {/* Live Deposits, Receipts, Errors & Safe Manual Recheck */}
      {showLogs && (
        <>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex flex-col gap-2">
            <div className="text-xs font-bold text-slate-900 dark:text-white">
              Transactions &amp; Verification Status ({recentTransactions.length})
            </div>
            {recentTransactions.length === 0 ? (
              <div className="text-[11px] text-slate-500 dark:text-slate-400">No SasaPay transactions recorded yet.</div>
            ) : (
              <div className="max-h-72 overflow-y-auto flex flex-col divide-y divide-slate-200 dark:divide-slate-800 text-[11px]">
                {recentTransactions.slice(0, 40).map((tx) => (
                  <div key={tx.reference} className="py-2 flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono font-bold text-slate-900 dark:text-white">{tx.reference}</span>
                        <span className={`px-1.5 py-0.5 rounded border text-[9px] font-extrabold uppercase ${badgeClassForStatus(tx.status)}`}>
                          {tx.status === 'completed'
                            ? 'Payment Confirmed'
                            : tx.status === 'failed'
                            ? 'Payment Failed'
                            : 'Payment Verification Pending'}
                        </span>
                        {tx.walletCreditStatus && (
                          <span className={`px-1.5 py-0.5 rounded border text-[9px] font-bold uppercase ${badgeClassForStatus(tx.walletCreditStatus)}`}>
                            Wallet: {tx.walletCreditStatus}
                          </span>
                        )}
                      </div>
                      <div className="text-slate-600 dark:text-slate-300 mt-0.5">
                        {tx.type.toUpperCase()} · {tx.currency || 'KES'} {Number(tx.amount || 0).toLocaleString()} · {tx.phone}
                        {tx.receiptNumber ? ` · Receipt: ${tx.receiptNumber}` : ''}
                        {tx.providerRef && tx.providerRef !== tx.reference ? ` · Provider Ref: ${tx.providerRef}` : ''}
                      </div>
                      <div className="text-slate-500 dark:text-slate-400 break-words">
                        {tx.verificationError || tx.resultDesc}
                      </div>
                      {tx.walletCreditError && (
                        <div className="text-amber-600 dark:text-amber-400 break-words">
                          Cloud backup note: {tx.walletCreditError}
                        </div>
                      )}
                    </div>
                    {tx.type === 'deposit' && tx.status === 'pending' && (
                      <button
                        type="button"
                        disabled={recheckingRef === tx.reference}
                        onClick={() => void handleRecheckDeposit(tx.reference)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-[10px] font-bold cursor-pointer shrink-0 disabled:opacity-50"
                      >
                        {recheckingRef === tx.reference ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <RefreshCw className="w-3 h-3" />
                        )}
                        Recheck SasaPay
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex flex-col gap-2">
            <div className="text-xs font-bold text-slate-900 dark:text-white">
              Callback / IPN History ({callbackLogs.length})
            </div>
            {callbackLogs.length === 0 ? (
              <div className="text-[11px] text-slate-500 dark:text-slate-400">No SasaPay callbacks received yet.</div>
            ) : (
              <div className="max-h-56 overflow-y-auto flex flex-col divide-y divide-slate-200 dark:divide-slate-800 text-[11px]">
                {callbackLogs.slice(0, 40).map((cb) => (
                  <div key={cb.id} className="py-1.5 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`px-1.5 py-0.5 rounded border text-[9px] font-extrabold uppercase ${badgeClassForStatus(cb.outcome)}`}>
                          {cb.outcome} ({cb.statusCode})
                        </span>
                        <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                          {cb.reference || 'no-ref'}
                        </span>
                        <span className="text-slate-400 font-mono text-[10px]">{cb.sourceIp}</span>
                      </div>
                      <div className="text-slate-500 dark:text-slate-400 break-words">
                        HMAC: {cb.hmacValid ? 'verified' : 'unverified (API verified)'} · {cb.note}
                      </div>
                    </div>
                    <span className="text-[10px] font-mono text-slate-400 shrink-0">
                      {cb.amount !== undefined ? `KES ${cb.amount}` : ''}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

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

