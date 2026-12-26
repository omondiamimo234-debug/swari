import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  KeyRound,
  Loader2,
  MessageSquare,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Wallet,
  Wifi,
  XCircle,
} from 'lucide-react';
import { auth } from '../../firebase';
import { SasaPayChannelFlags, SasaPayLimitsAndFees, SasaPayPublicConfig } from '../../types/sportsbook';
import { subscribeApiBaseUrlChange } from '../../utils/apiConfig';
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

interface DirectWithdrawalRow {
  reference: string;
  b2cRequestId?: string;
  amount: number;
  currency: string;
  channel: 'mpesa' | 'airtel' | 'sasapay_wallet';
  networkCode: string;
  recipientPhone: string;
  reason: string;
  status: 'submitted' | 'completed' | 'failed';
  resultDesc: string;
  environment: 'sandbox' | 'production';
  actorEmail: string;
  createdAtIso: string;
}

interface SmsConfigPublic {
  provider: 'africastalking' | 'twilio' | 'none';
  atUsername: string;
  atApiKeyConfigured: boolean;
  atApiKeyMasked: string;
  atSenderId: string;
  twilioAccountSid: string;
  twilioAuthTokenConfigured: boolean;
  twilioAuthTokenMasked: string;
  twilioFromNumber: string;
  autoSmsEnabled: boolean;
  smsOnDeposit: boolean;
  smsOnWithdraw: boolean;
  smsOnAdminWithdraw: boolean;
  smsOnWelcome: boolean;
  alertPhone: string;
  smsConfigured: boolean;
  updatedAtIso: string;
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
    return 'bg-[#22C55E]/15 text-[#15803D] dark:text-[#22C55E] border-[#22C55E]/30';
  }
  if (s.includes('confirmed') || s === 'completed' || s === 'credited') {
    return 'bg-[#22C55E]/15 text-[#15803D] dark:text-[#22C55E] border-[#22C55E]/30';
  }
  if (s.includes('callback received') || s.includes('pending') || s.includes('missing')) {
    return 'bg-[#FFB020]/15 text-[#B45309] dark:text-[#FFB020] border-[#FFB020]/30';
  }
  if (s.includes('fail') || s.includes('not connected') || s.includes('rejected')) {
    return 'bg-[#EF4444]/15 text-[#DC2626] dark:text-[#EF4444] border-[#EF4444]/30';
  }
  return 'bg-[#64748B]/15 text-slate-600 dark:text-[#AAB6C8] border-[#30445F]';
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
  const [merchantBalStale, setMerchantBalStale] = useState(false);
  const [merchantBalCooldownSec, setMerchantBalCooldownSec] = useState(0);
  const didInitRef = useRef(false);

  // Direct Admin SasaPay Withdrawal state (no SasaPay portal login needed)
  const [dwChannel, setDwChannel] = useState<'mpesa' | 'airtel' | 'sasapay_wallet'>('mpesa');
  const [dwPhone, setDwPhone] = useState('');
  const [dwAmount, setDwAmount] = useState('');
  const [dwReason, setDwReason] = useState('SwariBet Admin Settlement');
  const [dwConfirming, setDwConfirming] = useState(false);
  const [dwBusy, setDwBusy] = useState(false);
  const [dwMsg, setDwMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [dwHistory, setDwHistory] = useState<DirectWithdrawalRow[]>([]);

  // Permanent Auto SMS settings state (Admin-only Firestore persistence)
  const [smsCfg, setSmsCfg] = useState<SmsConfigPublic | null>(null);
  const [smsAtApiKey, setSmsAtApiKey] = useState('');
  const [smsTwilioToken, setSmsTwilioToken] = useState('');
  const [smsTestPhone, setSmsTestPhone] = useState('');
  const [smsBusy, setSmsBusy] = useState(false);
  const [smsMsg, setSmsMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (merchantBalCooldownSec <= 0) return;
    const timer = window.setTimeout(() => {
      setMerchantBalCooldownSec((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [merchantBalCooldownSec]);

  const loadMerchantBalance = useCallback(async (forceRefresh = false) => {
    setMerchantBalBusy(true);
    setMerchantBalError(null);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) return;
      const endpoint = forceRefresh
        ? '/api/admin/sasapay/balance?refresh=1'
        : '/api/admin/sasapay/balance';
      const res = await fetch(endpoint, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      const json = await safeParseJson<{
        ok?: boolean;
        environment?: 'sandbox' | 'production';
        balance?: MerchantBalanceInfo;
        lastKnownBalance?: MerchantBalanceInfo;
        fromCache?: boolean;
        cooldownRemainingSec?: number;
        throttled?: boolean;
        temporaryUnavailable?: boolean;
        retryAfterSec?: number;
        error?: string;
      }>(res);
      if (!res.ok || !json?.ok || !json.balance) {
        if (json?.lastKnownBalance) {
          setMerchantBalance(json.lastKnownBalance);
          setMerchantBalStale(true);
        } else {
          // Keep existing visible balance if we have one, marking it outdated
          setMerchantBalance((prev) => {
            if (prev) setMerchantBalStale(true);
            return prev;
          });
        }
        if (json?.environment) setMerchantBalEnv(json.environment);
        if (json?.retryAfterSec && json.retryAfterSec > 0) {
          setMerchantBalCooldownSec((prev) => Math.max(prev, Number(json.retryAfterSec) || 0));
        } else if (forceRefresh) {
          setMerchantBalCooldownSec((prev) => Math.max(prev, 20));
        }
        setMerchantBalError(
          json?.error || 'SasaPay merchant balance is temporarily unavailable. Please retry shortly.'
        );
        return;
      }
      setMerchantBalance(json.balance);
      setMerchantBalStale(false);
      setMerchantBalEnv(json.environment || null);
      if (forceRefresh) {
        setMerchantBalCooldownSec(Math.max(10, Number(json.cooldownRemainingSec) || 20));
      }
    } catch {
      setMerchantBalance((prev) => {
        if (prev) setMerchantBalStale(true);
        return prev;
      });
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
      const [cfgRes, recRes, aiRes, dwRes, smsRes] = await Promise.all([
        fetch('/api/admin/sasapay/config', { headers, cache: 'no-store' }),
        fetch('/api/admin/sasapay/reconcile', { headers, cache: 'no-store' }),
        fetch('/api/admin/ai-config', { headers, cache: 'no-store' }),
        fetch('/api/admin/sasapay/direct-withdrawals', { headers, cache: 'no-store' }),
        fetch('/api/admin/sms/config', { headers, cache: 'no-store' }),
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
      const dwJson = await safeParseJson<{ ok?: boolean; withdrawals?: DirectWithdrawalRow[] }>(dwRes);
      if (dwJson?.ok && Array.isArray(dwJson.withdrawals)) {
        setDwHistory(dwJson.withdrawals);
      }
      const smsJson = await safeParseJson<{ ok?: boolean; config?: SmsConfigPublic }>(smsRes);
      if (smsJson?.ok && smsJson.config) {
        setSmsCfg(smsJson.config);
      }
    } catch {
      setMsg({ type: 'err', text: 'Failed to load SasaPay management data.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!didInitRef.current) {
      didInitRef.current = true;
      void loadAll();
      void loadMerchantBalance(false);
    }
    return subscribeApiBaseUrlChange(() => {
      void loadAll();
      void loadMerchantBalance(false);
    });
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

  const handleDirectWithdraw = async () => {
    setDwBusy(true);
    setDwMsg(null);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) {
        setDwMsg({ type: 'err', text: 'Admin session expired. Please sign in again.' });
        return;
      }
      const res = await fetch('/api/admin/sasapay/direct-withdraw', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          channel: dwChannel,
          phone: dwPhone.trim(),
          amount: Number(dwAmount),
          reason: dwReason.trim() || 'SwariBet Admin Settlement',
        }),
      });
      const json = await safeParseJson<{
        ok?: boolean;
        message?: string;
        error?: string;
        withdrawal?: DirectWithdrawalRow;
      }>(res);
      if (!res.ok || !json?.ok) {
        setDwMsg({ type: 'err', text: json?.error || 'Direct SasaPay withdrawal failed.' });
        return;
      }
      setDwMsg({ type: 'ok', text: json.message || 'Direct SasaPay withdrawal submitted.' });
      setDwConfirming(false);
      setDwAmount('');
      void loadAll();
      void loadMerchantBalance(true);
    } catch {
      setDwMsg({ type: 'err', text: 'Network error sending direct SasaPay withdrawal.' });
    } finally {
      setDwBusy(false);
    }
  };

  const handleSaveSmsConfig = async () => {
    if (!smsCfg) return;
    setSmsBusy(true);
    setSmsMsg(null);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) return;
      const res = await fetch('/api/admin/sms/config', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          provider: smsCfg.provider,
          atUsername: smsCfg.atUsername,
          ...(smsAtApiKey.trim() ? { atApiKey: smsAtApiKey.trim() } : {}),
          atSenderId: smsCfg.atSenderId,
          twilioAccountSid: smsCfg.twilioAccountSid,
          ...(smsTwilioToken.trim() ? { twilioAuthToken: smsTwilioToken.trim() } : {}),
          twilioFromNumber: smsCfg.twilioFromNumber,
          autoSmsEnabled: smsCfg.autoSmsEnabled,
          smsOnDeposit: smsCfg.smsOnDeposit,
          smsOnWithdraw: smsCfg.smsOnWithdraw,
          smsOnAdminWithdraw: smsCfg.smsOnAdminWithdraw,
          smsOnWelcome: smsCfg.smsOnWelcome,
          alertPhone: smsCfg.alertPhone,
        }),
      });
      const json = await safeParseJson<{ ok?: boolean; config?: SmsConfigPublic; error?: string }>(res);
      if (!res.ok || !json?.ok || !json.config) {
        setSmsMsg({ type: 'err', text: json?.error || 'Could not save Auto SMS settings.' });
        return;
      }
      setSmsCfg(json.config);
      setSmsAtApiKey('');
      setSmsTwilioToken('');
      setSmsMsg({ type: 'ok', text: 'Auto SMS settings saved permanently to the database.' });
    } catch {
      setSmsMsg({ type: 'err', text: 'Network error saving Auto SMS settings.' });
    } finally {
      setSmsBusy(false);
    }
  };

  const handleTestSms = async () => {
    const dest = smsTestPhone.trim() || smsCfg?.alertPhone.trim() || '';
    if (!dest) {
      setSmsMsg({ type: 'err', text: 'Enter a phone number (e.g. 07XXXXXXXX) to send a test SMS.' });
      return;
    }
    setSmsBusy(true);
    setSmsMsg(null);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) return;
      const res = await fetch('/api/admin/sms/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          to: dest,
          message: 'SwariBet: Auto SMS alerts are connected and active.',
        }),
      });
      const json = await safeParseJson<{ ok?: boolean; provider?: string; error?: string }>(res);
      if (!res.ok || !json?.ok) {
        setSmsMsg({ type: 'err', text: json?.error || 'Test SMS failed.' });
        return;
      }
      setSmsMsg({ type: 'ok', text: `Test SMS sent via ${json.provider || 'SMS provider'} to ${dest}.` });
    } catch {
      setSmsMsg({ type: 'err', text: 'Network error sending test SMS.' });
    } finally {
      setSmsBusy(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-4 flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#A3F500]" />
          <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
            SasaPay Channels, Diagnostics, Review &amp; Reconciliation
          </h4>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-[#172A42] border border-slate-200 dark:border-[#30445F] text-xs font-bold text-slate-700 dark:text-white hover:bg-slate-200 dark:hover:bg-[#1e3654] cursor-pointer"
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
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-[#30445F] bg-slate-50 dark:bg-[#14243A] hover:bg-slate-100 dark:hover:bg-[#172A42] text-[11px] font-bold text-slate-700 dark:text-white cursor-pointer disabled:opacity-50"
          >
            {diagBusy === key ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#A3F500]" />
            ) : (
              <Wifi className="w-3.5 h-3.5 text-[#00B8FF]" />
            )}
            {label}
          </button>
        ))}
        <button
          type="button"
          disabled={merchantBalBusy || merchantBalCooldownSec > 0}
          onClick={() => void loadMerchantBalance(true)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#22C55E]/40 bg-[#22C55E]/10 hover:bg-[#22C55E]/20 text-[11px] font-bold text-[#15803D] dark:text-[#22C55E] cursor-pointer disabled:opacity-50"
        >
          {merchantBalBusy ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#22C55E]" />
          ) : (
            <Wallet className="w-3.5 h-3.5 text-[#22C55E]" />
          )}
          {merchantBalCooldownSec > 0
            ? `Refresh Balance (${merchantBalCooldownSec}s)`
            : 'Check Merchant Balance'}
        </button>
        <button
          type="button"
          onClick={() => setShowLogs((prev) => !prev)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-[#30445F] bg-slate-50 dark:bg-[#14243A] hover:bg-slate-100 dark:hover:bg-[#172A42] text-[11px] font-bold text-slate-700 dark:text-white cursor-pointer"
        >
          <Activity className="w-3.5 h-3.5 text-[#FFB020]" />
          {showLogs ? 'Hide Payment Logs' : 'View Payment Logs'}
        </button>
      </div>

      {/* Live SasaPay Merchant Balance (Admin Only) */}
      <div
        className={`rounded-xl border p-3 flex flex-col gap-2 ${
          merchantBalStale
            ? 'border-[#FFB020]/50 bg-[#FFB020]/10'
            : 'border-[#22C55E]/30 bg-[#22C55E]/5 dark:bg-[#22C55E]/10'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Wallet className={`w-4 h-4 ${merchantBalStale ? 'text-[#FFB020]' : 'text-[#22C55E]'}`} />
            <span className="text-xs font-bold text-slate-900 dark:text-white">
              Live SasaPay Merchant Balance
              {merchantBalEnv ? ` (${merchantBalEnv.toUpperCase()})` : ''}
            </span>
            {merchantBalStale && merchantBalance && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-[#FFB020]/40 bg-[#FFB020]/15 text-[9px] font-extrabold uppercase text-[#B45309] dark:text-[#FFB020]">
                <AlertTriangle className="w-2.5 h-2.5" />
                Cached · May Be Outdated
              </span>
            )}
          </div>
          {merchantBalance && (
            <span className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-[#AAB6C8]">
              Last updated {new Date(merchantBalance.checkedAtIso).toLocaleTimeString()}
            </span>
          )}
        </div>
        {merchantBalError && (
          <div className="rounded-lg border border-[#FFB020]/40 bg-[#FFB020]/10 px-2.5 py-1.5 text-[11px] font-medium text-[#B45309] dark:text-[#FFB020]">
            {merchantBalError}
          </div>
        )}
        {merchantBalBusy && !merchantBalance ? (
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-[#AAB6C8]">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#22C55E]" />
            Querying SasaPay merchant balance...
          </div>
        ) : merchantBalance ? (
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div
                className={`text-xl font-black font-mono tabular-nums ${
                  merchantBalStale
                    ? 'text-[#B45309] dark:text-[#FFB020]'
                    : 'text-[#15803D] dark:text-[#22C55E]'
                }`}
              >
                {merchantBalance.currency} {(Number(merchantBalance.orgAccountBalance) || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
              <div className="text-[11px] text-slate-600 dark:text-[#AAB6C8]">
                Payout source: <span className="font-bold text-slate-900 dark:text-white">{merchantBalance.primaryPayoutLabel}</span> (
                {merchantBalance.currency} {(Number(merchantBalance.primaryPayoutBalance) || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })})
              </div>
            </div>
            {Array.isArray(merchantBalance.accounts) && merchantBalance.accounts.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {merchantBalance.accounts.map((acc) => (
                  <div
                    key={acc.label}
                    className="rounded-lg bg-white/80 dark:bg-[#071426] border border-slate-200 dark:border-[#30445F] px-2.5 py-1.5"
                  >
                    <div className="text-[10px] text-slate-500 dark:text-[#AAB6C8] truncate">{acc.label}</div>
                    <div className="text-xs font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                      {merchantBalance.currency} {(Number(acc.balance) || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                  </div>
                ))}
              </div>
            )}
            <p className="text-[10px] text-slate-600 dark:text-[#AAB6C8]">
              Withdrawals check this balance automatically before sending B2C payouts. Keep enough float for each payout plus SasaPay&apos;s provider fee (~KES 7 tx + KES 1 SMS).
            </p>
          </div>
        ) : (
          !merchantBalError && (
            <div className="text-[11px] text-[#B45309] dark:text-[#FFB020]">
              Click &ldquo;Check Merchant Balance&rdquo; to query SasaPay.
            </div>
          )
        )}
      </div>

      {/* Direct Admin SasaPay Withdrawal (No SasaPay Portal Login Needed) */}
      <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50/70 dark:bg-[#14243A] p-3 flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ArrowUpRight className="w-4 h-4 text-[#A3F500]" />
            <div>
              <div className="text-xs font-bold text-slate-900 dark:text-white">
                Direct SasaPay Withdrawal (Admin Payout)
              </div>
              <div className="text-[10px] text-slate-500 dark:text-[#AAB6C8]">
                Send money straight from your SasaPay merchant balance to M-Pesa, Airtel Money, or SasaPay Wallet without logging in to SasaPay.
              </div>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
          <select
            value={dwChannel}
            onChange={(e) => {
              setDwChannel(e.target.value as 'mpesa' | 'airtel' | 'sasapay_wallet');
              setDwConfirming(false);
            }}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-[#30445F] bg-white dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
          >
            <option value="mpesa">M-Pesa (63902)</option>
            <option value="airtel">Airtel Money (63903)</option>
            <option value="sasapay_wallet">SasaPay Wallet (0)</option>
          </select>
          <input
            type="tel"
            value={dwPhone}
            onChange={(e) => {
              setDwPhone(e.target.value);
              setDwConfirming(false);
            }}
            placeholder="Phone (07XXXXXXXX)"
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-[#30445F] bg-white dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
          />
          <input
            type="number"
            min={10}
            max={500000}
            step="1"
            value={dwAmount}
            onChange={(e) => {
              setDwAmount(e.target.value);
              setDwConfirming(false);
            }}
            placeholder="Amount (KES)"
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-[#30445F] bg-white dark:bg-[#071426] text-xs text-slate-900 dark:text-white font-mono tabular-nums focus:outline-none focus:border-[#A3F500]"
          />
          <input
            type="text"
            value={dwReason}
            onChange={(e) => setDwReason(e.target.value)}
            placeholder="Reason / Note"
            maxLength={120}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-[#30445F] bg-white dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
          />
        </div>
        {!dwConfirming ? (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={dwBusy || !dwPhone.trim() || !(Number(dwAmount) >= 10)}
              onClick={() => {
                setDwMsg(null);
                setDwConfirming(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#A3F500] hover:bg-[#b5ff1a] disabled:opacity-50 text-[#071426] text-xs font-extrabold cursor-pointer"
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
              Withdraw Now
            </button>
          </div>
        ) : (
          <div className="rounded-lg border border-[#FFB020]/40 bg-[#FFB020]/10 p-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="text-[11px] font-semibold text-[#B45309] dark:text-[#FFB020]">
              Confirm instant payout of <span className="font-mono tabular-nums font-black">KES {(Number(dwAmount) || 0).toLocaleString()}</span> to{' '}
              <span className="font-mono font-bold">{dwPhone.trim()}</span> ({dwChannel.toUpperCase()})?
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={dwBusy}
                onClick={() => setDwConfirming(false)}
                className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-[#172A42] border border-slate-300 dark:border-[#30445F] text-slate-700 dark:text-white text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={dwBusy}
                onClick={() => void handleDirectWithdraw()}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#A3F500] hover:bg-[#b5ff1a] disabled:opacity-50 text-[#071426] text-xs font-extrabold cursor-pointer"
              >
                {dwBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Confirm &amp; Send
              </button>
            </div>
          </div>
        )}
        {dwMsg && (
          <div className={`text-[11px] font-semibold ${dwMsg.type === 'ok' ? 'text-[#22C55E]' : 'text-[#EF4444]'}`}>
            {dwMsg.text}
          </div>
        )}
        {dwHistory.length > 0 && (
          <div className="max-h-40 overflow-y-auto flex flex-col divide-y divide-slate-200 dark:divide-[#30445F] text-[11px] border-t border-slate-200 dark:border-[#30445F] pt-1.5">
            {dwHistory.slice(0, 10).map((w) => (
              <div key={w.reference} className="py-1 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="font-mono font-bold text-slate-800 dark:text-white">{w.recipientPhone}</span>
                  <span className="mx-1.5 text-slate-400 dark:text-[#64748B]">·</span>
                  <span className="text-slate-500 dark:text-[#AAB6C8] uppercase">{w.channel}</span>
                  <span className="mx-1.5 text-slate-400 dark:text-[#64748B]">·</span>
                  <span className="font-mono text-[10px] text-slate-400 dark:text-[#64748B]">{w.reference}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                    KES {(Number(w.amount) || 0).toLocaleString()}
                  </span>
                  <span className={`px-1.5 py-0.5 rounded border text-[9px] font-extrabold uppercase ${badgeClassForStatus(w.status)}`}>
                    {w.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {diagStatus && (
        <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#14243A] p-3 flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`px-2 py-0.5 rounded-md border text-[10px] font-extrabold uppercase ${badgeClassForStatus(diagStatus.label)}`}>
              {diagStatus.label}
            </span>
            <span className="text-xs text-slate-700 dark:text-white">{diagStatus.detail}</span>
          </div>
          {diagStatus.detailsJson && (
            <pre className="text-[10px] font-mono bg-[#071426] border border-[#30445F] text-[#AAB6C8] rounded-lg p-2 overflow-x-auto max-h-40">
              {diagStatus.detailsJson}
            </pre>
          )}
        </div>
      )}

      {msg && (
        <div
          className={`px-3 py-2 rounded-xl text-xs font-semibold border ${
            msg.type === 'ok'
              ? 'bg-[#22C55E]/10 border-[#22C55E]/30 text-[#15803D] dark:text-[#22C55E]'
              : 'bg-[#EF4444]/10 border-[#EF4444]/30 text-[#DC2626] dark:text-[#EF4444]'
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
              className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50/70 dark:bg-[#14243A] px-3 py-2 flex items-center justify-between"
            >
              <span className="text-slate-500 dark:text-[#AAB6C8]">{label}</span>
              <span className={ok ? 'text-[#22C55E] font-bold' : 'text-[#FFB020] font-bold'}>
                {ok ? 'Set' : 'Optional/Missing'}
              </span>
            </div>
          ))}
        </div>
      )}

      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div className="rounded-xl bg-slate-50 dark:bg-[#14243A] border border-slate-200 dark:border-[#30445F] p-2.5">
            <div className="text-[10px] uppercase text-slate-500 dark:text-[#AAB6C8]">Confirmed Deposits</div>
            <div className="text-sm font-black font-mono tabular-nums text-[#22C55E]">
              KES {(Number(summary.totalDeposited) || 0).toLocaleString()}
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 dark:bg-[#14243A] border border-slate-200 dark:border-[#30445F] p-2.5">
            <div className="text-[10px] uppercase text-slate-500 dark:text-[#AAB6C8]">Pending Deposits</div>
            <div className="text-sm font-black font-mono tabular-nums text-[#FFB020]">
              KES {(Number(summary.pendingDeposits) || 0).toLocaleString()}
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 dark:bg-[#14243A] border border-slate-200 dark:border-[#30445F] p-2.5">
            <div className="text-[10px] uppercase text-slate-500 dark:text-[#AAB6C8]">Withdrawals</div>
            <div className="text-sm font-black font-mono tabular-nums text-slate-900 dark:text-white">
              KES {(Number(summary.totalWithdrawn) || 0).toLocaleString()}
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 dark:bg-[#14243A] border border-slate-200 dark:border-[#30445F] p-2.5">
            <div className="text-[10px] uppercase text-slate-500 dark:text-[#AAB6C8]">Fees / Failed</div>
            <div className="text-sm font-black font-mono tabular-nums text-slate-700 dark:text-white">
              KES {(Number(summary.totalFees) || 0).toLocaleString()} / {Number(summary.failedCount) || 0}
            </div>
          </div>
        </div>
      )}

      {/* Gemini AI Key (Server-Side Only) */}
      <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50/70 dark:bg-[#14243A] p-3 flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#FFB020]" />
            <span className="text-xs font-bold text-slate-900 dark:text-white">Gemini AI API Key (Server-Side)</span>
          </div>
          <span
            className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase ${
              aiStatus?.configured
                ? 'bg-[#22C55E]/15 text-[#15803D] dark:text-[#22C55E] border-[#22C55E]/30'
                : 'bg-[#FFB020]/15 text-[#B45309] dark:text-[#FFB020] border-[#FFB020]/30'
            }`}
          >
            {aiStatus?.configured
              ? `Configured (${aiStatus.source}${aiStatus.maskedHint ? ` · ${aiStatus.maskedHint}` : ''})`
              : 'Not Configured'}
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <KeyRound className="w-3.5 h-3.5 text-slate-400 dark:text-[#64748B] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="password"
              value={aiKeyInput}
              onChange={(e) => setAiKeyInput(e.target.value)}
              placeholder="Paste GEMINI_API_KEY (stored encrypted/private on server only)"
              autoComplete="off"
              className="w-full pl-8 pr-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-[#30445F] bg-white dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
            />
          </div>
          <button
            type="button"
            disabled={aiBusy || aiKeyInput.trim().length < 16}
            onClick={() => void handleSaveAiKey(false)}
            className="px-3 py-1.5 rounded-lg bg-[#A3F500] hover:bg-[#b5ff1a] disabled:opacity-50 text-[#071426] text-xs font-extrabold cursor-pointer"
          >
            Save Key
          </button>
          <button
            type="button"
            disabled={aiBusy || !aiStatus?.configured}
            onClick={() => void handleTestAiKey()}
            className="px-3 py-1.5 rounded-lg bg-[#172A42] hover:bg-[#1e3654] border border-[#30445F] disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
          >
            Test AI
          </button>
          {aiStatus?.source === 'admin' && (
            <button
              type="button"
              disabled={aiBusy}
              onClick={() => void handleSaveAiKey(true)}
              className="px-3 py-1.5 rounded-lg bg-[#EF4444]/15 hover:bg-[#EF4444]/25 text-[#DC2626] dark:text-[#EF4444] text-xs font-bold cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>
        {aiMsg && (
          <div className={`text-[11px] font-semibold ${aiMsg.type === 'ok' ? 'text-[#22C55E]' : 'text-[#EF4444]'}`}>
            {aiMsg.text}
          </div>
        )}
      </div>

      {/* Environment */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50/50 dark:bg-[#14243A] p-3">
        <div>
          <div className="text-xs font-bold text-slate-900 dark:text-white">Active Environment</div>
          <div className="text-[11px] text-slate-500 dark:text-[#AAB6C8]">
            Use Production (api.sasapay.app) for live payments and Sandbox for testing.
          </div>
        </div>
        <div className="flex gap-1.5">
          {(['sandbox', 'production'] as const).map((env) => (
            <button
              key={env}
              type="button"
              onClick={() => setEnvironment(env)}
              className={`px-3 py-1.5 rounded-lg text-xs font-extrabold uppercase cursor-pointer ${
                environment === env
                  ? env === 'production'
                    ? 'bg-[#22C55E] text-[#071426]'
                    : 'bg-[#FFB020] text-[#071426]'
                  : 'bg-slate-100 dark:bg-[#071426] border border-slate-200 dark:border-[#30445F] text-slate-600 dark:text-[#AAB6C8]'
              }`}
            >
              {env}
            </button>
          ))}
        </div>
      </div>

      {/* Channels */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50/50 dark:bg-[#14243A] p-3 flex flex-col gap-2">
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
            <label key={key} className="flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-[#AAB6C8] cursor-pointer">
              <span>{label}</span>
              <input
                type="checkbox"
                checked={channels[key]}
                onChange={() => toggleFlag(key)}
                className="accent-[#A3F500] w-4 h-4"
              />
            </label>
          ))}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50/50 dark:bg-[#14243A] p-3 flex flex-col gap-2">
          <div className="text-xs font-bold text-slate-900 dark:text-white">Withdrawal Channels (Money Out)</div>
          {(
            [
              ['mpesaWithdraw', 'M-PESA B2C (63902)'],
              ['airtelWithdraw', 'Airtel Money B2C (63903)'],
              ['tkashWithdraw', 'T-Kash (only if approved)'],
              ['sasapayWalletWithdraw', 'SasaPay Wallet'],
            ] as Array<[keyof SasaPayChannelFlags, string]>
          ).map(([key, label]) => (
            <label key={key} className="flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-[#AAB6C8] cursor-pointer">
              <span>{label}</span>
              <input
                type="checkbox"
                checked={channels[key]}
                onChange={() => toggleFlag(key)}
                className="accent-[#A3F500] w-4 h-4"
              />
            </label>
          ))}
          <p className="text-[10px] text-[#B45309] dark:text-[#FFB020] mt-1">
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
          <label key={key} className="flex flex-col gap-1 text-[11px] font-semibold text-slate-600 dark:text-[#AAB6C8]">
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
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-[#30445F] bg-white dark:bg-[#071426] text-xs font-mono tabular-nums text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
            />
          </label>
        ))}
      </div>
      <p className="text-[11px] text-slate-500 dark:text-[#AAB6C8] -mt-1">
        Min Deposit and Min Withdraw can be lowered down to KES 1. Click &ldquo;Save SasaPay Settings&rdquo; to apply immediately.
      </p>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => void handleSave()}
          disabled={saving}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#A3F500] hover:bg-[#b5ff1a] disabled:opacity-50 text-[#071426] text-xs font-extrabold cursor-pointer"
        >
          {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          Save SasaPay Settings
        </button>
      </div>

      {/* Manual Review Queue */}
      <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50/50 dark:bg-[#14243A] p-3 flex flex-col gap-2">
        <div className="text-xs font-bold text-slate-900 dark:text-white">
          Pending Manual Withdrawal Reviews ({pendingReview.length})
        </div>
        {pendingReview.length === 0 ? (
          <div className="text-[11px] text-slate-500 dark:text-[#AAB6C8]">
            No withdrawals currently queued for manual review.
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {pendingReview.map((row) => (
              <div
                key={row.reference}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white dark:bg-[#071426] px-3 py-2 border border-slate-200 dark:border-[#30445F] text-xs"
              >
                <div className="min-w-0 flex-1">
                  <div className="font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                    {row.reference} · KES {(Number(row.amount) || 0).toLocaleString()}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-[#AAB6C8]">
                    {row.phone} · {row.channel || 'mpesa'} ({row.networkCode || '63902'}) · Fee KES {Number(row.fee) || 0} · Net KES {Math.max(0, (Number(row.amount) || 0) - (Number(row.fee) || 0)).toLocaleString()}
                  </div>
                  {row.resultDesc && (
                    <div className="text-[11px] text-[#B45309] dark:text-[#FFB020] mt-0.5 break-words">
                      {row.resultDesc}
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={reviewingRef === row.reference}
                    onClick={() => void handleReview(row.reference, 'approve')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#A3F500] hover:bg-[#b5ff1a] text-[#071426] text-[11px] font-extrabold cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Approve &amp; Pay
                  </button>
                  <button
                    type="button"
                    disabled={reviewingRef === row.reference}
                    onClick={() => void handleReview(row.reference, 'mark_paid')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FFB020] hover:bg-[#f59e0b] text-[#071426] text-[11px] font-extrabold cursor-pointer"
                  >
                    <Wallet className="w-3.5 h-3.5" />
                    Mark Paid
                  </button>
                  <button
                    type="button"
                    disabled={reviewingRef === row.reference}
                    onClick={() => void handleReview(row.reference, 'reject')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#EF4444] hover:bg-[#dc2626] text-white text-[11px] font-bold cursor-pointer"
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
          <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50/50 dark:bg-[#14243A] p-3 flex flex-col gap-2">
            <div className="text-xs font-bold text-slate-900 dark:text-white">
              Transactions &amp; Verification Status ({recentTransactions.length})
            </div>
            {recentTransactions.length === 0 ? (
              <div className="text-[11px] text-slate-500 dark:text-[#AAB6C8]">No SasaPay transactions recorded yet.</div>
            ) : (
              <div className="max-h-72 overflow-y-auto flex flex-col divide-y divide-slate-200 dark:divide-[#30445F] text-[11px]">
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
                      <div className="text-slate-600 dark:text-[#AAB6C8] mt-0.5">
                        {tx.type.toUpperCase()} · {tx.currency || 'KES'} {Number(tx.amount || 0).toLocaleString()} · {tx.phone}
                        {tx.receiptNumber ? ` · Receipt: ${tx.receiptNumber}` : ''}
                        {tx.providerRef && tx.providerRef !== tx.reference ? ` · Provider Ref: ${tx.providerRef}` : ''}
                      </div>
                      <div className="text-slate-500 dark:text-[#64748B] break-words">
                        {tx.verificationError || tx.resultDesc}
                      </div>
                      {tx.walletCreditError && (
                        <div className="text-[#B45309] dark:text-[#FFB020] break-words">
                          Cloud backup note: {tx.walletCreditError}
                        </div>
                      )}
                    </div>
                    {tx.type === 'deposit' && tx.status === 'pending' && (
                      <button
                        type="button"
                        disabled={recheckingRef === tx.reference}
                        onClick={() => void handleRecheckDeposit(tx.reference)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#172A42] hover:bg-[#1e3654] border border-[#30445F] text-white text-[10px] font-bold cursor-pointer shrink-0 disabled:opacity-50"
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

          <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50/50 dark:bg-[#14243A] p-3 flex flex-col gap-2">
            <div className="text-xs font-bold text-slate-900 dark:text-white">
              Callback / IPN History ({callbackLogs.length})
            </div>
            {callbackLogs.length === 0 ? (
              <div className="text-[11px] text-slate-500 dark:text-[#AAB6C8]">No SasaPay callbacks received yet.</div>
            ) : (
              <div className="max-h-56 overflow-y-auto flex flex-col divide-y divide-slate-200 dark:divide-[#30445F] text-[11px]">
                {callbackLogs.slice(0, 40).map((cb) => (
                  <div key={cb.id} className="py-1.5 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`px-1.5 py-0.5 rounded border text-[9px] font-extrabold uppercase ${badgeClassForStatus(cb.outcome)}`}>
                          {cb.outcome} ({cb.statusCode})
                        </span>
                        <span className="font-mono font-bold text-slate-800 dark:text-white">
                          {cb.reference || 'no-ref'}
                        </span>
                        <span className="text-slate-400 dark:text-[#64748B] font-mono text-[10px]">{cb.sourceIp}</span>
                      </div>
                      <div className="text-slate-500 dark:text-[#AAB6C8] break-words">
                        HMAC: {cb.hmacValid ? 'verified' : 'unverified (API verified)'} · {cb.note}
                      </div>
                    </div>
                    <span className="text-[10px] font-mono tabular-nums text-slate-400 dark:text-[#64748B] shrink-0">
                      {cb.amount !== undefined ? `KES ${cb.amount}` : ''}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {/* Permanent Auto SMS & Alerts Settings */}
      {smsCfg && (
        <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50/70 dark:bg-[#14243A] p-3 flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-[#A3F500]" />
              <span className="text-xs font-bold text-slate-900 dark:text-white">
                Permanent Auto SMS &amp; Alerts
              </span>
            </div>
            <span
              className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase ${
                smsCfg.smsConfigured
                  ? 'bg-[#22C55E]/15 text-[#15803D] dark:text-[#22C55E] border-[#22C55E]/30'
                  : 'bg-[#FFB020]/15 text-[#B45309] dark:text-[#FFB020] border-[#FFB020]/30'
              }`}
            >
              {smsCfg.smsConfigured ? 'Saved & Ready' : 'Needs SMS Key'}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <select
              value={smsCfg.provider}
              onChange={(e) =>
                setSmsCfg({ ...smsCfg, provider: e.target.value as SmsConfigPublic['provider'] })
              }
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-[#30445F] bg-white dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
            >
              <option value="africastalking">Africa&apos;s Talking (KE)</option>
              <option value="twilio">Twilio (Global)</option>
              <option value="none">Disabled</option>
            </select>
            <input
              type="tel"
              value={smsCfg.alertPhone}
              onChange={(e) => setSmsCfg({ ...smsCfg, alertPhone: e.target.value })}
              placeholder="Admin alert phone (07XXXXXXXX)"
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-[#30445F] bg-white dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
            />
            {smsCfg.provider === 'twilio' ? (
              <input
                type="text"
                value={smsCfg.twilioFromNumber}
                onChange={(e) => setSmsCfg({ ...smsCfg, twilioFromNumber: e.target.value })}
                placeholder="Twilio From Number"
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-[#30445F] bg-white dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
              />
            ) : (
              <input
                type="text"
                value={smsCfg.atSenderId}
                onChange={(e) => setSmsCfg({ ...smsCfg, atSenderId: e.target.value })}
                placeholder="Sender ID (e.g. SWARI)"
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-[#30445F] bg-white dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
              />
            )}
          </div>
          {smsCfg.provider === 'twilio' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={smsCfg.twilioAccountSid}
                onChange={(e) => setSmsCfg({ ...smsCfg, twilioAccountSid: e.target.value })}
                placeholder="Twilio Account SID"
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-[#30445F] bg-white dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
              />
              <input
                type="password"
                value={smsTwilioToken}
                onChange={(e) => setSmsTwilioToken(e.target.value)}
                placeholder={smsCfg.twilioAuthTokenConfigured ? `Saved (${smsCfg.twilioAuthTokenMasked}) — paste to replace` : 'Twilio Auth Token'}
                autoComplete="off"
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-[#30445F] bg-white dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={smsCfg.atUsername}
                onChange={(e) => setSmsCfg({ ...smsCfg, atUsername: e.target.value })}
                placeholder="Africa's Talking Username (or sandbox)"
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-[#30445F] bg-white dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
              />
              <input
                type="password"
                value={smsAtApiKey}
                onChange={(e) => setSmsAtApiKey(e.target.value)}
                placeholder={smsCfg.atApiKeyConfigured ? `Saved (${smsCfg.atApiKeyMasked}) — paste to replace` : "Africa's Talking API Key"}
                autoComplete="off"
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-[#30445F] bg-white dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
              />
            </div>
          )}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
            {(
              [
                ['autoSmsEnabled', 'Auto SMS On'],
                ['smsOnDeposit', 'On Deposit'],
                ['smsOnWithdraw', 'On Withdraw'],
                ['smsOnAdminWithdraw', 'Admin Payout'],
              ] as const
            ).map(([k, label]) => (
              <label key={k} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white/70 dark:bg-[#071426] px-2.5 py-1.5 cursor-pointer text-slate-700 dark:text-[#AAB6C8]">
                <span>{label}</span>
                <input
                  type="checkbox"
                  checked={Boolean(smsCfg[k])}
                  onChange={() => setSmsCfg({ ...smsCfg, [k]: !smsCfg[k] })}
                  className="accent-[#A3F500] w-4 h-4"
                />
              </label>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={smsBusy}
              onClick={() => void handleSaveSmsConfig()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#A3F500] hover:bg-[#b5ff1a] disabled:opacity-50 text-[#071426] text-xs font-extrabold cursor-pointer"
            >
              {smsBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Save Auto SMS
            </button>
            <input
              type="tel"
              value={smsTestPhone}
              onChange={(e) => setSmsTestPhone(e.target.value)}
              placeholder="Test phone (optional)"
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-[#30445F] bg-white dark:bg-[#071426] text-xs text-slate-900 dark:text-white w-44 focus:outline-none focus:border-[#A3F500]"
            />
            <button
              type="button"
              disabled={smsBusy || !smsCfg.smsConfigured}
              onClick={() => void handleTestSms()}
              className="px-3 py-1.5 rounded-lg bg-[#172A42] hover:bg-[#1e3654] border border-[#30445F] disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
            >
              Send Test SMS
            </button>
          </div>
          {smsMsg && (
            <div className={`text-[11px] font-semibold ${smsMsg.type === 'ok' ? 'text-[#22C55E]' : 'text-[#EF4444]'}`}>
              {smsMsg.text}
            </div>
          )}
        </div>
      )}

      {/* Audit Log */}
      <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50/50 dark:bg-[#14243A] p-3 flex flex-col gap-2">
        <div className="text-xs font-bold text-slate-900 dark:text-white">
          Recent Financial Audit Log ({auditLogs.length})
        </div>
        {auditLogs.length === 0 ? (
          <div className="text-[11px] text-slate-500 dark:text-[#AAB6C8]">No financial audit events recorded yet.</div>
        ) : (
          <div className="max-h-48 overflow-y-auto flex flex-col divide-y divide-slate-200 dark:divide-[#30445F] text-[11px]">
            {auditLogs.slice(0, 25).map((a) => (
              <div key={a.id} className="py-1.5 flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <span className="font-bold text-slate-800 dark:text-white">{a.event}</span>
                  <span className="mx-1.5 text-slate-400 dark:text-[#64748B]">·</span>
                  <span className="font-mono text-slate-500 dark:text-[#AAB6C8]">{a.reference}</span>
                  <div className="text-slate-500 dark:text-[#64748B] truncate">{a.note}</div>
                </div>
                <span className="font-mono tabular-nums text-slate-400 dark:text-[#AAB6C8] shrink-0">
                  {a.amount ? `KES ${(Number(a.amount) || 0).toLocaleString()}` : a.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

