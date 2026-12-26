import React, { useCallback, useEffect, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Mail,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { auth } from '../../firebase';
import { safeParseJson } from '../../utils/safeFetch';
import { AdminFreeAiProvidersCard, type FreeAiStatus } from './AdminFreeAiProvidersCard';

interface AiAutomationSettings {
  enabled: boolean;
  dailyAutoPostEnabled: boolean;
  dailyPushEnabled: boolean;
  dailyNewClientsPushEnabled: boolean;
  newDevicePushEnabled: boolean;
  gmailEnabled: boolean;
  autoTextPopupsEnabled: boolean;
  sportsTextAlertsEnabled: boolean;
  casinoTextAlertsEnabled: boolean;
  autoPopupIntervalMinutes: number;
  lastAutoPopupAtMs?: number;
  dailyScheduleHourEat: number;
  lastDailyRunEatDate: string;
  lastNewClientRunEatDate: string;
}

interface AiAutoPostLog {
  id: string;
  mode: 'daily' | 'new_clients' | 'manual' | 'new_device' | 'welcome_client' | 'text_popups';
  status: 'ok' | 'partial' | 'error';
  postTitle: string;
  pushTitle: string;
  pushSent: number;
  pushFailed: number;
  emailSent: number;
  emailFailed: number;
  note: string;
  actor: string;
  createdAtIso: string;
}

interface AiAutomationStatusResponse {
  ok: boolean;
  settings: AiAutomationSettings;
  gmail: {
    configured: boolean;
    fromName: string;
    maskedUser: string;
    reason?: string;
  };
  geminiConfigured: boolean;
  freeAi?: FreeAiStatus;
  envStatus?: {
    gmailUser: boolean;
    gmailAppPassword: boolean;
    vapidPublicKey: boolean;
    firebaseServiceAccount: boolean;
  };
  audience: {
    totalPlayers: number;
    deliverableEmails: number;
    newClients72h: number;
  };
  eatNow: { dateKey: string; hour: number };
  logs: AiAutoPostLog[];
}

export const AdminAiAutomationPanel: React.FC<{
  onStatus?: (msg: { ok: boolean; text: string }) => void;
}> = ({ onStatus }) => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [runningMode, setRunningMode] = useState<'daily' | 'new_clients' | 'text_popups' | null>(null);
  const [testingEmail, setTestingEmail] = useState(false);
  const [topic, setTopic] = useState('');
  const [testEmailTo, setTestEmailTo] = useState('');
  const [localMsg, setLocalMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [data, setData] = useState<AiAutomationStatusResponse | null>(null);
  const [settings, setSettings] = useState<AiAutomationSettings>({
    enabled: true,
    dailyAutoPostEnabled: true,
    dailyPushEnabled: true,
    dailyNewClientsPushEnabled: true,
    newDevicePushEnabled: true,
    gmailEnabled: true,
    autoTextPopupsEnabled: true,
    sportsTextAlertsEnabled: true,
    casinoTextAlertsEnabled: true,
    autoPopupIntervalMinutes: 180,
    lastAutoPopupAtMs: 0,
    dailyScheduleHourEat: 9,
    lastDailyRunEatDate: '',
    lastNewClientRunEatDate: '',
  });

  const [copiedVar, setCopiedVar] = useState<string | null>(null);
  const [gmailUserInput, setGmailUserInput] = useState('');
  const [gmailPassInput, setGmailPassInput] = useState('');
  const [showGmailPass, setShowGmailPass] = useState(false);
  const [vapidInput, setVapidInput] = useState('');
  const [saJsonInput, setSaJsonInput] = useState('');
  const [savingIntegrations, setSavingIntegrations] = useState(false);
  const [clearingGmail, setClearingGmail] = useState(false);
  const [confirmClearGmail, setConfirmClearGmail] = useState(false);

  const notify = (ok: boolean, text: string) => {
    setLocalMsg({ ok, text });
    onStatus?.({ ok, text });
  };

  const copyEnvKey = (keyName: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(keyName).then(() => {
        setCopiedVar(keyName);
        window.setTimeout(() => setCopiedVar((prev) => (prev === keyName ? null : prev)), 1800);
      });
    }
  };

  const loadStatus = useCallback(async () => {
    setLoading(true);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) return;
      const res = await fetch('/api/admin/ai-automation/status', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      const json = await safeParseJson<AiAutomationStatusResponse>(res);
      if (json?.ok && json.settings) {
        setData(json);
        setSettings(json.settings);
        if (!testEmailTo && auth.currentUser?.email) {
          setTestEmailTo(auth.currentUser.email);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [testEmailTo]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const saveSettings = async (next: AiAutomationSettings) => {
    setSettings(next);
    setSaving(true);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) return;
      const res = await fetch('/api/admin/ai-automation/settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(next),
      });
      const json = await safeParseJson<{ ok?: boolean; settings?: AiAutomationSettings; error?: string }>(res);
      if (!res.ok || !json?.ok) {
        notify(false, json?.error || 'Could not save AI automation settings.');
        return;
      }
      if (json.settings) setSettings(json.settings);
      notify(true, 'Autonomous AI posting, push & Gmail settings updated.');
    } finally {
      setSaving(false);
    }
  };

  const runNow = async (mode: 'daily' | 'new_clients') => {
    setRunningMode(mode);
    setLocalMsg(null);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) return;
      const res = await fetch('/api/admin/ai-automation/run-now', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          mode,
          topic: topic.trim() || undefined,
          publishAdvert: mode === 'daily',
        }),
      });
      const json = await safeParseJson<{
        ok?: boolean;
        error?: string;
        advert?: { title?: string };
        pushSent?: number;
        emailSent?: number;
      }>(res);
      if (!res.ok || !json?.ok) {
        notify(false, json?.error || 'AI autonomous run failed.');
        return;
      }
      setTopic('');
      notify(
        true,
        mode === 'daily'
          ? `AI published "${json.advert?.title || 'Daily Highlight'}" to homepage + sent ${json.pushSent || 0} push & ${json.emailSent || 0} Gmail alerts.`
          : `AI sent New Clients blast: ${json.pushSent || 0} push & ${json.emailSent || 0} Gmail alerts.`
      );
      void loadStatus();
    } finally {
      setRunningMode(null);
    }
  };

  const runTextPopups = async (scope: 'both' | 'sports' | 'casino' = 'both') => {
    setRunningMode('text_popups');
    setLocalMsg(null);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) return;
      const res = await fetch('/api/admin/ai-automation/run-text-popups', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          scope,
          topic: topic.trim() || undefined,
          sendWebPush: true,
        }),
      });
      const json = await safeParseJson<{
        ok?: boolean;
        error?: string;
        notifications?: Array<{ category?: string; title?: string }>;
        pushSent?: number;
      }>(res);
      if (!res.ok || !json?.ok) {
        notify(false, json?.error || 'Could not generate AI text popups.');
        return;
      }
      setTopic('');
      const count = json.notifications?.length || 0;
      notify(
        true,
        `Sent ${count} text-only popup alert${count === 1 ? '' : 's'} (Sports & Casino, no images) + ${json.pushSent || 0} Web Push alerts.`
      );
      void loadStatus();
    } finally {
      setRunningMode(null);
    }
  };

  const handleTestGmail = async () => {
    setTestingEmail(true);
    setLocalMsg(null);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) return;
      const res = await fetch('/api/admin/ai-automation/test-email', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ to: testEmailTo.trim() }),
      });
      const json = await safeParseJson<{ ok?: boolean; to?: string; error?: string }>(res);
      if (!res.ok || !json?.ok) {
        notify(false, json?.error || 'Could not send test Gmail.');
        return;
      }
      notify(true, `Test Gmail delivered to ${json.to}.`);
    } catch (err) {
      notify(
        false,
        err instanceof Error
          ? `Gmail test request failed: ${err.message}`
          : 'Connection timed out while sending test Gmail.'
      );
    } finally {
      setTestingEmail(false);
    }
  };

  const hasIntegrationDraft = Boolean(
    gmailUserInput.trim() || gmailPassInput.trim() || vapidInput.trim() || saJsonInput.trim()
  );

  const handleSaveIntegrations = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasIntegrationDraft) {
      notify(false, 'Enter at least one credential field to save.');
      return;
    }
    setSavingIntegrations(true);
    setLocalMsg(null);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) return;
      const payload: Record<string, string> = {};
      if (gmailUserInput.trim()) payload.gmailUser = gmailUserInput.trim();
      if (gmailPassInput.trim()) payload.gmailAppPassword = gmailPassInput.trim();
      if (vapidInput.trim()) payload.vapidPublicKey = vapidInput.trim();
      if (saJsonInput.trim()) payload.serviceAccountJson = saJsonInput.trim();

      const res = await fetch('/api/admin/ai-automation/integrations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const json = await safeParseJson<{
        ok?: boolean;
        updated?: string[];
        gmail?: AiAutomationStatusResponse['gmail'];
        envStatus?: AiAutomationStatusResponse['envStatus'];
        error?: string;
      }>(res);
      if (!res.ok || !json?.ok) {
        notify(false, json?.error || 'Could not save integration credentials.');
        return;
      }
      setGmailUserInput('');
      setGmailPassInput('');
      setShowGmailPass(false);
      setVapidInput('');
      setSaJsonInput('');
      setData((prev) =>
        prev
          ? {
              ...prev,
              gmail: json.gmail || prev.gmail,
              envStatus: json.envStatus || prev.envStatus,
            }
          : prev
      );
      const savedList = json.updated?.length ? json.updated.join(', ') : 'Credentials';
      notify(true, `Saved ${savedList} securely on the server. Secret values are cleared from this form.`);
      void loadStatus();
    } finally {
      setSavingIntegrations(false);
    }
  };

  const handleClearGmail = async () => {
    setClearingGmail(true);
    setLocalMsg(null);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) return;
      const res = await fetch('/api/admin/ai-automation/gmail', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await safeParseJson<{
        ok?: boolean;
        gmail?: AiAutomationStatusResponse['gmail'];
        envStatusPartial?: { gmailUser: boolean; gmailAppPassword: boolean };
        error?: string;
      }>(res);
      if (!res.ok || !json?.ok) {
        notify(false, json?.error || 'Could not clear saved Gmail credentials.');
        return;
      }
      setConfirmClearGmail(false);
      setData((prev) =>
        prev
          ? {
              ...prev,
              gmail: json.gmail || prev.gmail,
              envStatus: prev.envStatus
                ? {
                    ...prev.envStatus,
                    gmailUser: json.envStatusPartial?.gmailUser ?? false,
                    gmailAppPassword: json.envStatusPartial?.gmailAppPassword ?? false,
                  }
                : prev.envStatus,
            }
          : prev
      );
      notify(true, 'Cleared saved Gmail credentials from server storage.');
      void loadStatus();
    } finally {
      setClearingGmail(false);
    }
  };

  return (
    <div className="rounded-2xl border border-[#A3F500]/30 bg-white dark:bg-[#101F33] p-5 flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <Bot className="w-4 h-4 text-[#A3F500]" />
            <span>Autonomous AI Auto-Post, Daily Push &amp; Gmail Alerts</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-[#AAB6C8] mt-0.5">
            AI writes and publishes daily highlight posts directly to the homepage, sends daily push &amp; Gmail digests to all players, welcomes new clients, and alerts new devices automatically.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadStatus()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-100 dark:bg-[#14243A] hover:border-[#00B8FF] text-xs font-bold text-slate-700 dark:text-white cursor-pointer transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Live Status Counters */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#14243A] p-3">
          <div className="text-[10px] uppercase font-bold text-slate-500 dark:text-[#64748B]">AI Engine (3.5 + Free)</div>
          <div
            className={`mt-0.5 font-extrabold truncate ${
              data?.freeAi?.anyConfigured || data?.geminiConfigured ? 'text-[#22C55E]' : 'text-[#FFB020]'
            }`}
          >
            {data?.freeAi?.activeChain?.length
              ? `${data.freeAi.activeChain.length} Ready (3.5 first)`
              : data?.geminiConfigured
              ? 'Gemini 3.5 Ready'
              : 'Add Free AI'}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#14243A] p-3">
          <div className="text-[10px] uppercase font-bold text-slate-500 dark:text-[#64748B]">Gmail Delivery</div>
          <div className={`mt-0.5 font-extrabold truncate ${data?.gmail.configured ? 'text-[#22C55E]' : 'text-[#FFB020]'}`}>
            {data?.gmail.configured ? data.gmail.maskedUser : 'Set Server Env'}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#14243A] p-3">
          <div className="text-[10px] uppercase font-bold text-slate-500 dark:text-[#64748B]">Player Emails</div>
          <div className="mt-0.5 font-mono tabular-nums font-extrabold text-slate-900 dark:text-white">
            {data?.audience.deliverableEmails ?? 0} reachable
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#14243A] p-3">
          <div className="text-[10px] uppercase font-bold text-slate-500 dark:text-[#64748B]">New Clients (72h)</div>
          <div className="mt-0.5 font-mono tabular-nums font-extrabold text-[#A3F500]">
            {data?.audience.newClients72h ?? 0} clients
          </div>
        </div>
      </div>

      {/* Guided Gmail & Push Setup Checklist with Direct Official Links */}
      <div className="rounded-xl border border-[#FFB020]/35 bg-[#FFB020]/5 dark:bg-[#14243A] p-4 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-extrabold text-slate-900 dark:text-white">
            <KeyRound className="w-4 h-4 text-[#FFB020] shrink-0" />
            <span>Gmail &amp; Push Setup Guide (Official Quick Links)</span>
          </div>
          <span
            className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded border ${
              data?.gmail.configured
                ? 'bg-[#22C55E]/15 border-[#22C55E]/30 text-[#22C55E]'
                : 'bg-[#FFB020]/15 border-[#FFB020]/30 text-[#FFB020]'
            }`}
          >
            {data?.gmail.configured ? 'Gmail Connected' : 'Setup Needed'}
          </span>
        </div>

        <p className="text-[11px] text-slate-600 dark:text-[#AAB6C8] leading-relaxed">
          Paste and save your Gmail, Web Push VAPID Key, and optional Firebase Service Account JSON directly below — or still use host environment variables if you prefer. Saved credentials are stored strictly server-side in a private file and are never returned raw to browsers.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
          <a
            href="https://myaccount.google.com/signinoptions/two-step-verification"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] hover:border-[#A3F500] transition-colors"
          >
            <div className="min-w-0">
              <div className="font-bold text-slate-900 dark:text-white">1. Turn on 2-Step Verification</div>
              <div className="text-[10px] text-slate-500 dark:text-[#64748B] truncate">Required on sender Gmail account</div>
            </div>
            <ExternalLink className="w-3.5 h-3.5 text-[#00B8FF] shrink-0" />
          </a>

          <a
            href="https://myaccount.google.com/apppasswords"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] hover:border-[#A3F500] transition-colors"
          >
            <div className="min-w-0">
              <div className="font-bold text-slate-900 dark:text-white">2. Create 16-Char App Password</div>
              <div className="text-[10px] text-slate-500 dark:text-[#64748B] truncate">Paste into GMAIL_APP_PASSWORD field below</div>
            </div>
            <ExternalLink className="w-3.5 h-3.5 text-[#00B8FF] shrink-0" />
          </a>

          <a
            href="https://console.firebase.google.com/project/swaribet/settings/cloudmessaging"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] hover:border-[#A3F500] transition-colors"
          >
            <div className="min-w-0">
              <div className="font-bold text-slate-900 dark:text-white">3. Copy Firebase Web Push VAPID Key</div>
              <div className="text-[10px] text-slate-500 dark:text-[#64748B] truncate">Paste into FIREBASE_VAPID_KEY field below</div>
            </div>
            <ExternalLink className="w-3.5 h-3.5 text-[#00B8FF] shrink-0" />
          </a>

          <a
            href="https://console.firebase.google.com/project/gen-lang-client-0944318272/settings/serviceaccounts/adminsdk"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] hover:border-[#A3F500] transition-colors"
          >
            <div className="min-w-0">
              <div className="font-bold text-slate-900 dark:text-white">4. Firebase Service Account JSON</div>
              <div className="text-[10px] text-slate-500 dark:text-[#64748B] truncate">Optional for external Node.js hosts / VPS</div>
            </div>
            <ExternalLink className="w-3.5 h-3.5 text-[#00B8FF] shrink-0" />
          </a>
        </div>

        {/* Exact Server Secret Names + Live Status */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          {(
            [
              { key: 'GMAIL_USER', label: 'Sender Gmail', ready: Boolean(data?.envStatus?.gmailUser) },
              { key: 'GMAIL_APP_PASSWORD', label: '16-Char App Password', ready: Boolean(data?.envStatus?.gmailAppPassword) },
              { key: 'FIREBASE_VAPID_KEY', label: 'Web Push VAPID Key', ready: Boolean(data?.envStatus?.vapidPublicKey) },
              { key: 'FIREBASE_SERVICE_ACCOUNT_JSON', label: 'Service Account (Optional)', ready: Boolean(data?.envStatus?.firebaseServiceAccount) },
            ] as const
          ).map((item) => (
            <div
              key={item.key}
              className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white/80 dark:bg-[#071426]"
            >
              <div className="min-w-0">
                <div className="font-mono text-[10px] font-bold text-slate-800 dark:text-white truncate">
                  {item.key}
                </div>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span className={`text-[9px] font-bold uppercase ${item.ready ? 'text-[#22C55E]' : 'text-[#FFB020]'}`}>
                    {item.ready ? 'Ready' : 'Not Set'}
                  </span>
                  <span className="text-[9px] text-[#64748B] truncate">· {item.label}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => copyEnvKey(item.key)}
                title={`Copy ${item.key}`}
                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-100 dark:bg-[#172A42] hover:bg-slate-200 dark:hover:bg-[#14243A] border border-transparent dark:border-[#30445F] text-[10px] font-bold text-slate-700 dark:text-[#AAB6C8] cursor-pointer shrink-0"
              >
                <Copy className="w-3 h-3" />
                <span>{copiedVar === item.key ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          ))}
        </div>

        {/* Inline Server-Side Integration Form */}
        <form
          onSubmit={(e) => void handleSaveIntegrations(e)}
          className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] p-3 flex flex-col gap-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-slate-900 dark:text-white">
              <ShieldCheck className="w-3.5 h-3.5 text-[#22C55E]" />
              Save Integrations Directly (Write-Only Server Storage)
            </span>
            <span className="text-[10px] text-slate-500 dark:text-[#64748B]">
              Leave any field blank to keep its saved value
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label className="flex flex-col gap-1">
              <span className="font-mono text-[10px] font-bold text-slate-600 dark:text-[#AAB6C8]">
                GMAIL_USER
                {data?.gmail.maskedUser ? (
                  <span className="ml-1.5 text-[#22C55E] font-semibold">({data.gmail.maskedUser})</span>
                ) : null}
              </span>
              <input
                type="email"
                autoComplete="off"
                value={gmailUserInput}
                onChange={(e) => setGmailUserInput(e.target.value)}
                placeholder={data?.envStatus?.gmailUser ? 'Saved — enter new Gmail to replace' : 'sender@gmail.com'}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#30445F] bg-white dark:bg-[#101F33] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-mono text-[10px] font-bold text-slate-600 dark:text-[#AAB6C8]">
                GMAIL_APP_PASSWORD
                {data?.envStatus?.gmailAppPassword ? (
                  <span className="ml-1.5 text-[#22C55E] font-semibold">(Saved)</span>
                ) : null}
              </span>
              <div className="relative flex items-center">
                <input
                  type={showGmailPass ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={gmailPassInput}
                  onChange={(e) => setGmailPassInput(e.target.value)}
                  placeholder={data?.envStatus?.gmailAppPassword ? 'Saved — paste 16-char password to replace' : '16-char Google App Password'}
                  className="w-full pl-3 pr-9 py-2 rounded-lg border border-slate-300 dark:border-[#30445F] bg-white dark:bg-[#101F33] text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
                />
                <button
                  type="button"
                  onClick={() => setShowGmailPass((v) => !v)}
                  aria-label={showGmailPass ? 'Hide app password' : 'Show app password'}
                  className="absolute right-2.5 text-[#64748B] hover:text-white cursor-pointer"
                >
                  {showGmailPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </label>
          </div>

          <label className="flex flex-col gap-1">
            <span className="font-mono text-[10px] font-bold text-slate-600 dark:text-[#AAB6C8]">
              FIREBASE_VAPID_KEY
              {data?.envStatus?.vapidPublicKey ? (
                <span className="ml-1.5 text-[#22C55E] font-semibold">(Saved)</span>
              ) : null}
            </span>
            <input
              type="text"
              autoComplete="off"
              spellCheck={false}
              value={vapidInput}
              onChange={(e) => setVapidInput(e.target.value)}
              placeholder={data?.envStatus?.vapidPublicKey ? 'Saved — paste new public Web Push VAPID key to replace' : 'Public Web Push VAPID Key (starts with B...)'}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#30445F] bg-white dark:bg-[#101F33] text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-mono text-[10px] font-bold text-slate-600 dark:text-[#AAB6C8]">
              FIREBASE_SERVICE_ACCOUNT_JSON
              {data?.envStatus?.firebaseServiceAccount ? (
                <span className="ml-1.5 text-[#22C55E] font-semibold">(Saved)</span>
              ) : null}
            </span>
            <textarea
              rows={3}
              autoComplete="off"
              spellCheck={false}
              value={saJsonInput}
              onChange={(e) => setSaJsonInput(e.target.value)}
              placeholder={
                data?.envStatus?.firebaseServiceAccount
                  ? 'Saved — paste new Service Account JSON {...} only if replacing'
                  : 'Optional: paste full Firebase Service Account JSON {...}'
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#30445F] bg-white dark:bg-[#101F33] text-[11px] font-mono text-slate-900 dark:text-white resize-y focus:outline-none focus:border-[#A3F500]"
            />
          </label>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <button
              type="submit"
              disabled={savingIntegrations || !hasIntegrationDraft}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#A3F500] hover:bg-[#93DF00] disabled:opacity-50 text-[#071426] text-xs font-extrabold cursor-pointer min-h-[36px] transition-colors"
            >
              {savingIntegrations ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>Save Integrations</span>
            </button>

            {(data?.gmail.configured || data?.envStatus?.gmailUser || data?.envStatus?.gmailAppPassword) && (
              confirmClearGmail ? (
                <div className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={clearingGmail}
                    onClick={() => void handleClearGmail()}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#EF4444] hover:bg-[#DC2626] disabled:opacity-50 text-white text-[11px] font-bold cursor-pointer"
                  >
                    {clearingGmail ? <Loader2 className="w-3 h-3 animate-spin" /> : <Trash2 className="w-3 h-3" />}
                    Confirm Clear Gmail
                  </button>
                  <button
                    type="button"
                    disabled={clearingGmail}
                    onClick={() => setConfirmClearGmail(false)}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-200 dark:bg-[#14243A] text-[11px] font-bold text-slate-700 dark:text-[#AAB6C8] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClearGmail(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#EF4444]/35 text-[#EF4444] hover:bg-[#EF4444]/10 text-[11px] font-bold cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Clear Gmail
                </button>
              )
            )}
          </div>
        </form>
      </div>

      <AdminFreeAiProvidersCard
        freeAi={data?.freeAi}
        onUpdated={(next) =>
          setData((prev) => (prev ? { ...prev, freeAi: next } : prev))
        }
        onNotify={notify}
      />

      {localMsg && (
        <div
          className={`px-3 py-2 rounded-xl text-xs font-semibold border ${
            localMsg.ok
              ? 'bg-[#22C55E]/10 border-[#22C55E]/30 text-[#22C55E]'
              : 'bg-[#EF4444]/10 border-[#EF4444]/30 text-[#EF4444]'
          }`}
        >
          {localMsg.text}
        </div>
      )}

      {/* Automation Toggles & Daily EAT Hour */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#14243A] p-3 flex flex-col gap-2.5 text-xs">
          {(
            [
              ['enabled', 'Master Autonomous AI Engine'],
              ['dailyAutoPostEnabled', 'Daily AI Auto-Create & Publish Post'],
              ['dailyPushEnabled', 'Daily Push Notification to All Devices'],
              ['dailyNewClientsPushEnabled', 'Daily Push & Email for New Clients'],
              ['newDevicePushEnabled', 'Instant Push on New Device Registration'],
              ['gmailEnabled', 'Send Real Gmail Alerts & Daily Digest'],
              ['autoTextPopupsEnabled', 'Auto AI Text-Only Popups (No Images)'],
              ['sportsTextAlertsEnabled', 'Auto Text Alerts for Sportsbook'],
              ['casinoTextAlertsEnabled', 'Auto Text Alerts for Casino & Aviator'],
            ] as Array<[keyof AiAutomationSettings, string]>
          ).map(([key, label]) => (
            <label key={key} className="flex items-center justify-between gap-2 text-slate-700 dark:text-[#AAB6C8] cursor-pointer">
              <span className="font-medium">{label}</span>
              <input
                type="checkbox"
                disabled={saving}
                checked={Boolean(settings[key])}
                onChange={() =>
                  void saveSettings({
                    ...settings,
                    [key]: !settings[key],
                  })
                }
                className="accent-[#A3F500] w-4 h-4 cursor-pointer"
              />
            </label>
          ))}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#14243A] p-3 flex flex-col justify-between gap-3">
          <div className="flex flex-col gap-2">
            <label className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-700 dark:text-[#AAB6C8]">
              <span className="inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[#A3F500]" />
                Daily Schedule Hour (EAT / Nairobi)
              </span>
              <select
                value={settings.dailyScheduleHourEat}
                disabled={saving}
                onChange={(e) =>
                  void saveSettings({
                    ...settings,
                    dailyScheduleHourEat: Number(e.target.value),
                  })
                }
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-[#30445F] bg-white dark:bg-[#071426] font-mono text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
              >
                {Array.from({ length: 24 }, (_, h) => (
                  <option key={h} value={h}>
                    {String(h).padStart(2, '0')}:00 EAT
                  </option>
                ))}
              </select>
            </label>

            <label className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-700 dark:text-[#AAB6C8]">
              <span className="inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[#FFB020]" />
                Text Popup Auto-Frequency
              </span>
              <select
                value={settings.autoPopupIntervalMinutes ?? 180}
                disabled={saving}
                onChange={(e) =>
                  void saveSettings({
                    ...settings,
                    autoPopupIntervalMinutes: Number(e.target.value),
                  })
                }
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-[#30445F] bg-white dark:bg-[#071426] font-mono text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
              >
                <option value={30}>Every 30 mins</option>
                <option value={60}>Every 1 hour</option>
                <option value={180}>Every 3 hours</option>
                <option value={360}>Every 6 hours</option>
                <option value={720}>Every 12 hours</option>
              </select>
            </label>

            <input
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Optional focus topic (leave blank for AI to pick live sports & casino)"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#30445F] bg-white dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={runningMode !== null}
              onClick={() => void runNow('daily')}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#A3F500] hover:bg-[#93DF00] disabled:opacity-50 text-[#071426] text-xs font-extrabold cursor-pointer min-h-[38px] transition-colors"
            >
              {runningMode === 'daily' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              <span>AI Create &amp; Publish Post Now</span>
            </button>
            <button
              type="button"
              disabled={runningMode !== null}
              onClick={() => void runNow('new_clients')}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#FFB020] hover:bg-[#F59E0B] disabled:opacity-50 text-[#071426] text-xs font-extrabold cursor-pointer min-h-[38px] transition-colors"
            >
              {runningMode === 'new_clients' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserPlus className="w-3.5 h-3.5" />}
              <span>Push New Clients Now</span>
            </button>
            <button
              type="button"
              disabled={runningMode !== null}
              onClick={() => void runTextPopups('both')}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#00B8FF] hover:bg-[#009EE0] disabled:opacity-50 text-[#071426] text-xs font-extrabold cursor-pointer min-h-[38px] transition-colors"
            >
              {runningMode === 'text_popups' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              <span>Send AI Text Popups (Sports + Casino, No Images)</span>
            </button>
          </div>
        </div>
      </div>

      {/* Gmail Test Bar */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#14243A] p-3">
        <Mail className="w-4 h-4 text-[#00B8FF] shrink-0" />
        <input
          type="email"
          value={testEmailTo}
          onChange={(e) => setTestEmailTo(e.target.value)}
          placeholder="Admin Gmail address for test"
          className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-[#30445F] bg-white dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
        />
        <button
          type="button"
          disabled={testingEmail || !testEmailTo.trim() || !data?.gmail.configured}
          onClick={() => void handleTestGmail()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#00B8FF] hover:bg-[#009EE0] disabled:opacity-50 text-[#071426] text-xs font-extrabold cursor-pointer transition-colors"
        >
          {testingEmail ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
          Send Test Gmail
        </button>
      </div>

      {/* Recent Autonomous AI Activity Log */}
      <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#14243A] p-3 flex flex-col gap-2">
        <div className="flex items-center justify-between text-xs font-bold text-slate-900 dark:text-white">
          <span className="inline-flex items-center gap-1.5">
            <Smartphone className="w-3.5 h-3.5 text-[#A3F500]" />
            Recent Autonomous Posts, Push &amp; Gmail Runs ({data?.logs.length ?? 0})
          </span>
          {settings.lastDailyRunEatDate && (
            <span className="text-[10px] font-mono text-[#64748B]">
              Last daily EAT: {settings.lastDailyRunEatDate}
            </span>
          )}
        </div>
        {!data?.logs.length ? (
          <div className="text-[11px] text-slate-500 dark:text-[#AAB6C8]">
            No autonomous runs logged yet. Click &ldquo;AI Create &amp; Publish Post Now&rdquo; to publish your first live highlight post.
          </div>
        ) : (
          <div className="max-h-52 overflow-y-auto divide-y divide-slate-200 dark:divide-[#30445F] text-[11px]">
            {data.logs.map((entry) => (
              <div key={entry.id} className="py-2 flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <CheckCircle2
                      className={`w-3.5 h-3.5 shrink-0 ${
                        entry.status === 'ok'
                          ? 'text-[#22C55E]'
                          : entry.status === 'partial'
                          ? 'text-[#FFB020]'
                          : 'text-[#EF4444]'
                      }`}
                    />
                    <span className="font-bold text-slate-900 dark:text-white">{entry.postTitle}</span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-[#071426] font-mono text-[9px] uppercase text-slate-600 dark:text-[#AAB6C8]">
                      {entry.mode}
                    </span>
                  </div>
                  <div className="text-slate-500 dark:text-[#AAB6C8] mt-0.5 break-words">{entry.note}</div>
                </div>
                <span className="text-[10px] font-mono tabular-nums text-[#64748B] shrink-0">
                  {new Date(entry.createdAtIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
