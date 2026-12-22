import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  ExternalLink,
  KeyRound,
  Loader2,
  RefreshCw,
  Send,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { auth } from '../../firebase';
import { PushCategory, PushPreferences } from '../../utils/fcmPush';

interface PushOverviewResponse {
  ok: boolean;
  projectInfo: {
    projectId: string;
    senderId: string;
    domain: string;
    databaseId: string;
    appName: string;
    credentialSource: 'service_account' | 'adc' | 'none';
  };
  settings: {
    vapidPublicKey: string;
    categories: PushPreferences;
    updatedAtIso: string;
  };
  vapidConfigured: boolean;
  stats: {
    totalDevices: number;
    activeDevices: number;
    optedInUsers: number;
    totalSent: number;
    totalFailures: number;
    prunedTokens: number;
    byPlatform: Record<string, number>;
    byCategoryOptIn: Record<PushCategory, number>;
  };
  users: Array<{
    uid: string;
    email: string;
    displayName: string;
    deviceCount: number;
    activeDeviceCount: number;
    platforms: string[];
    tokenSuffixes: string[];
    lastSeenIso: string;
    preferences: PushPreferences;
  }>;
  history: Array<{
    eventId: string;
    category: PushCategory;
    title: string;
    body: string;
    url: string;
    targetType: string;
    attemptedCount: number;
    sentCount: number;
    failureCount: number;
    skippedCount: number;
    prunedTokensCount: number;
    status: string;
    note?: string;
    errors: Array<{
      uid: string;
      tokenSuffix: string;
      code: string;
      message: string;
      pruned: boolean;
    }>;
    createdBy: string;
    createdAtIso: string;
  }>;
  errors: Array<{
    id: string;
    eventId: string;
    category: PushCategory;
    uid: string;
    tokenSuffix: string;
    code: string;
    message: string;
    pruned: boolean;
    createdAtIso: string;
  }>;
}

const CATEGORY_LABELS: Record<PushCategory, string> = {
  welcome: 'Welcome',
  deposits: 'Deposits',
  bets: 'Bet Status',
  account: 'Account',
  announcements: 'Announcements',
};

const ALL_CATEGORIES: PushCategory[] = [
  'welcome',
  'deposits',
  'bets',
  'account',
  'announcements',
];

interface AdminPushDashboardProps {
  onStatus?: (msg: { ok: boolean; text: string }) => void;
}

export const AdminPushDashboard: React.FC<AdminPushDashboardProps> = ({ onStatus }) => {
  const [overview, setOverview] = useState<PushOverviewResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [vapidDraft, setVapidDraft] = useState('');
  const [savingConfig, setSavingConfig] = useState(false);
  const [sending, setSending] = useState(false);
  const [resultBanner, setResultBanner] = useState<{ ok: boolean; text: string } | null>(null);

  const [targetType, setTargetType] = useState<'all' | 'selected' | 'test'>('all');
  const [selectedUids, setSelectedUids] = useState<string[]>([]);
  const [category, setCategory] = useState<PushCategory>('announcements');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [url, setUrl] = useState('/');
  const [eventId, setEventId] = useState('');

  const getAuthHeader = useCallback(async (): Promise<Record<string, string>> => {
    const token = await auth.currentUser?.getIdToken();
    return token ? { Authorization: `Bearer ${token}` } : {};
  }, []);

  const loadOverview = useCallback(async (clearBanner = false) => {
    if (!auth.currentUser) return;
    setLoading(true);
    if (clearBanner) {
      setResultBanner(null);
    }
    try {
      const headers = await getAuthHeader();
      const res = await fetch('/api/admin/push/overview', {
        cache: 'no-store',
        headers,
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        setResultBanner({ ok: false, text: err.error || 'Could not load FCM push overview.' });
        return;
      }
      const data = (await res.json()) as PushOverviewResponse;
      setOverview(data);
      setVapidDraft(data.settings.vapidPublicKey || '');
      if (clearBanner) {
        setResultBanner(null);
      }
    } catch {
      setResultBanner({ ok: false, text: 'Network error loading FCM push overview.' });
    } finally {
      setLoading(false);
    }
  }, [getAuthHeader]);

  useEffect(() => {
    void loadOverview(false);
  }, [loadOverview]);

  const handleSaveConfig = async (nextCategories?: Partial<PushPreferences>, nextVapid?: string) => {
    if (!auth.currentUser) return;
    setSavingConfig(true);
    setResultBanner(null);
    try {
      const headers = await getAuthHeader();
      const cleanedVapid =
        nextVapid !== undefined
          ? nextVapid
              .trim()
              .replace(/^(?:firebase_)?(?:vite_)?vapid(?:_public)?_key\s*[:=]\s*/i, '')
              .replace(/^(?:web\s*push\s*)?(?:certificate\s*)?(?:key\s*pair|public\s*key)\s*[:=]\s*/i, '')
              .replace(/^["'`]+|["'`]+$/g, '')
              .replace(/\s+/g, '')
              .replace(/\+/g, '-')
              .replace(/\//g, '_')
              .replace(/=+$/g, '')
          : undefined;
      const res = await fetch('/api/admin/push/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          ...(cleanedVapid !== undefined ? { vapidPublicKey: cleanedVapid } : {}),
          ...(nextCategories ? { categories: nextCategories } : {}),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        settings?: { vapidPublicKey?: string };
      };
      if (!res.ok || !data.ok) {
        const msg = data.error || 'Could not save push settings.';
        setResultBanner({ ok: false, text: msg });
        onStatus?.({ ok: false, text: msg });
        return;
      }
      if (data.settings?.vapidPublicKey !== undefined) {
        setVapidDraft(data.settings.vapidPublicKey);
      }
      const msg = 'Firebase Web Push settings saved.';
      setResultBanner({ ok: true, text: msg });
      onStatus?.({ ok: true, text: msg });
      await loadOverview(false);
    } finally {
      setSavingConfig(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) {
      setResultBanner({ ok: false, text: 'Enter both a notification title and message.' });
      return;
    }
    if (targetType === 'selected' && selectedUids.length === 0) {
      setResultBanner({ ok: false, text: 'Select at least one opted-in customer below.' });
      return;
    }
    setSending(true);
    setResultBanner(null);
    try {
      const headers = await getAuthHeader();
      const res = await fetch('/api/admin/push/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          targetType,
          targetUids: targetType === 'selected' ? selectedUids : undefined,
          category,
          title: title.trim(),
          body: body.trim(),
          url,
          eventId: eventId.trim() || undefined,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        record?: PushOverviewResponse['history'][number];
      };
      if (!res.ok || !data.ok || !data.record) {
        const msg = data.error || 'Push dispatch failed.';
        setResultBanner({ ok: false, text: msg });
        onStatus?.({ ok: false, text: msg });
        return;
      }
      const r = data.record;
      const ok = r.status === 'sent' && r.sentCount > 0;
      const msg = r.note || `Status: ${r.status} · Sent: ${r.sentCount}, Failed: ${r.failureCount}.`;
      setResultBanner({ ok, text: msg });
      onStatus?.({ ok, text: msg });
      if (ok && targetType !== 'test') {
        setTitle('');
        setBody('');
        setEventId('');
      }
      await loadOverview();
    } finally {
      setSending(false);
    }
  };

  const toggleUserUid = (uid: string) => {
    setSelectedUids((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const stats = overview?.stats;

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-5 flex flex-col gap-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Bell className="w-4 h-4 text-[#A3F500]" />
            <span>Firebase Cloud Messaging (HTTP v1)</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-[#AAB6C8] mt-0.5">
            Project <span className="font-mono font-semibold text-white">swaribet</span> · Sender ID{' '}
            <span className="font-mono font-semibold text-white">628983004230</span> · Domain{' '}
            <span className="font-mono font-semibold text-[#00B8FF]">https://swaribet.shop</span>
            {overview && (
              <>
                {' '}
                · Credential:{' '}
                <span className="font-mono font-semibold">{overview.projectInfo.credentialSource}</span>
              </>
            )}
          </p>
        </div>
        <button
          type="button"
          disabled={loading}
          onClick={() => void loadOverview(true)}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#14243A] hover:border-[#00B8FF] text-slate-700 dark:text-white text-xs font-semibold cursor-pointer min-h-[38px] transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {resultBanner && (
        <div
          className={`flex items-start gap-2 rounded-lg border px-3.5 py-2.5 text-xs font-medium ${
            resultBanner.ok
              ? 'bg-[#22C55E]/10 border-[#22C55E]/30 text-[#22C55E]'
              : 'bg-[#FFB020]/10 border-[#FFB020]/30 text-[#FFB020]'
          }`}
        >
          {resultBanner.ok ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span>{resultBanner.text}</span>
        </div>
      )}

      {/* Metrics Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#14243A] p-3">
          <div className="text-[11px] text-slate-500 dark:text-[#AAB6C8]">Registered Devices</div>
          <div className="text-lg font-extrabold text-slate-900 dark:text-white tabular-nums mt-0.5">
            {stats?.totalDevices ?? 0}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#14243A] p-3">
          <div className="text-[11px] text-slate-500 dark:text-[#AAB6C8]">Active Opted-In</div>
          <div className="text-lg font-extrabold text-[#22C55E] tabular-nums mt-0.5">
            {stats?.activeDevices ?? 0}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#14243A] p-3">
          <div className="text-[11px] text-slate-500 dark:text-[#AAB6C8]">Opted-In Users</div>
          <div className="text-lg font-extrabold text-slate-900 dark:text-white tabular-nums mt-0.5">
            {stats?.optedInUsers ?? 0}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#14243A] p-3">
          <div className="text-[11px] text-slate-500 dark:text-[#AAB6C8]">Delivered</div>
          <div className="text-lg font-extrabold text-[#A3F500] tabular-nums mt-0.5">
            {stats?.totalSent ?? 0}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#14243A] p-3">
          <div className="text-[11px] text-slate-500 dark:text-[#AAB6C8]">Delivery Errors</div>
          <div className="text-lg font-extrabold text-[#EF4444] tabular-nums mt-0.5">
            {stats?.totalFailures ?? 0}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#14243A] p-3">
          <div className="text-[11px] text-slate-500 dark:text-[#AAB6C8]">Expired Pruned</div>
          <div className="text-lg font-extrabold text-slate-700 dark:text-[#AAB6C8] tabular-nums mt-0.5">
            {stats?.prunedTokens ?? 0}
          </div>
        </div>
      </div>

      {/* VAPID Public Key & Global Category Toggles */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50/70 dark:bg-[#14243A] p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-[#FFB020]" />
              <span>Web Push VAPID Public Key</span>
            </h3>
            <span
              className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded border ${
                overview?.vapidConfigured
                  ? 'bg-[#22C55E]/15 border-[#22C55E]/30 text-[#22C55E]'
                  : 'bg-[#FFB020]/15 border-[#FFB020]/30 text-[#FFB020]'
              }`}
            >
              {overview?.vapidConfigured ? 'Configured' : 'Missing'}
            </span>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-[#AAB6C8] leading-relaxed">
            In Firebase Console → Project <strong>swaribet</strong> → Project Settings → Cloud Messaging → Web Push certificates, copy the public Key pair and paste it below. Private keys remain strictly server-side in your server Secrets.
          </p>
          <div className="flex flex-wrap gap-2">
            <a
              href="https://console.firebase.google.com/project/swaribet/settings/cloudmessaging"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] hover:border-[#A3F500] text-[11px] font-bold text-slate-700 dark:text-white transition-colors"
            >
              <span>Open Firebase Cloud Messaging</span>
              <ExternalLink className="w-3 h-3 text-[#00B8FF]" />
            </a>
            <a
              href="https://console.firebase.google.com/project/swaribet/settings/serviceaccounts/adminsdk"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] hover:border-[#A3F500] text-[11px] font-bold text-slate-700 dark:text-white transition-colors"
            >
              <span>Open Service Accounts</span>
              <ExternalLink className="w-3 h-3 text-[#00B8FF]" />
            </a>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={vapidDraft}
              onChange={(e) => setVapidDraft(e.target.value)}
              placeholder="Paste public VAPID key (e.g. B...)"
              className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
            />
            <button
              type="button"
              disabled={savingConfig}
              onClick={() => void handleSaveConfig(undefined, vapidDraft)}
              className="px-4 py-2 rounded-lg bg-[#A3F500] hover:bg-[#93DF00] disabled:opacity-60 text-[#071426] text-xs font-extrabold cursor-pointer whitespace-nowrap transition-colors"
            >
              {savingConfig ? 'Saving…' : 'Save Key'}
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50/70 dark:bg-[#14243A] p-4 flex flex-col gap-3">
          <h3 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#22C55E]" />
            <span>Notification Categories</span>
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {ALL_CATEGORIES.map((cat) => {
              const enabled = overview?.settings.categories[cat] ?? true;
              const optInCount = overview?.stats.byCategoryOptIn[cat] ?? 0;
              return (
                <label
                  key={cat}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] px-3 py-2 text-xs cursor-pointer"
                >
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {CATEGORY_LABELS[cat]}
                    </div>
                    <div className="text-[10px] text-[#64748B]">
                      {optInCount} opted-in device(s)
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={enabled}
                    disabled={savingConfig}
                    onChange={() => void handleSaveConfig({ [cat]: !enabled })}
                    className="w-4 h-4 accent-[#A3F500]"
                  />
                </label>
              );
            })}
          </div>
        </div>
      </div>

      {/* Send Notification Composer */}
      <form
        onSubmit={(e) => void handleSend(e)}
        className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50/70 dark:bg-[#14243A] p-4 flex flex-col gap-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h3 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
            <Send className="w-3.5 h-3.5 text-[#A3F500]" />
            <span>Send FCM Push Notification</span>
          </h3>
          <div className="flex items-center gap-1.5 flex-wrap">
            {(
              [
                { id: 'all', label: 'All Opted-In Users' },
                { id: 'selected', label: `Selected Users (${selectedUids.length})` },
                { id: 'test', label: 'Test (My Admin Devices)' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTargetType(opt.id)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer border transition-colors ${
                  targetType === opt.id
                    ? 'bg-[#A3F500] text-[#071426] border-[#A3F500]'
                    : 'bg-white dark:bg-[#071426] text-slate-600 dark:text-[#AAB6C8] border-slate-200 dark:border-[#30445F]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-bold text-slate-700 dark:text-[#AAB6C8]">Category</span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as PushCategory)}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
            >
              {ALL_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-bold text-slate-700 dark:text-[#AAB6C8]">
              Click Action Page
            </span>
            <select
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
            >
              <option value="/">Sportsbook Home (/)</option>
              <option value="/live">Live Matches (/live)</option>
              <option value="/jackpot">Jackpots (/jackpot)</option>
              <option value="/casino">Casino &amp; Aviator (/casino)</option>
              <option value="/mybets">My Bets (/mybets)</option>
              <option value="/profile">Account &amp; Wallet (/profile)</option>
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-bold text-slate-700 dark:text-[#AAB6C8]">
              Event ID (optional idempotency key)
            </span>
            <input
              type="text"
              value={eventId}
              onChange={(e) => setEventId(e.target.value)}
              placeholder="Auto-generated if blank"
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-bold text-slate-700 dark:text-[#AAB6C8]">Title</span>
            <input
              type="text"
              maxLength={90}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Weekend Mega Jackpot Update"
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-bold text-slate-700 dark:text-[#AAB6C8]">Message</span>
            <input
              type="text"
              maxLength={260}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Short, clear notification text for opted-in users."
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
            />
          </label>
        </div>

        {targetType === 'selected' && (
          <div className="rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] p-3 max-h-48 overflow-y-auto">
            {overview && overview.users.length > 0 ? (
              <div className="flex flex-col gap-1.5">
                {overview.users.map((u) => (
                  <label
                    key={u.uid}
                    className="flex items-center justify-between gap-2 text-xs py-1 cursor-pointer"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={selectedUids.includes(u.uid)}
                        onChange={() => toggleUserUid(u.uid)}
                        className="w-4 h-4 accent-[#A3F500]"
                      />
                      <span className="font-semibold text-slate-800 dark:text-white truncate">
                        {u.displayName || u.email || u.uid}
                      </span>
                      <span className="text-[10px] text-[#64748B] font-mono truncate">
                        {u.platforms.join(', ')}
                      </span>
                    </div>
                    <span className="text-[10px] text-[#22C55E] font-bold shrink-0">
                      {u.activeDeviceCount} device(s)
                    </span>
                  </label>
                ))}
              </div>
            ) : (
              <div className="text-xs text-[#64748B] py-3 text-center flex items-center justify-center gap-1.5">
                <Users className="w-3.5 h-3.5" />
                <span>No customers have registered an FCM push device yet.</span>
              </div>
            )}
          </div>
        )}

        <div className="flex items-center justify-between gap-3 flex-wrap">
          <span className="text-[11px] text-slate-500 dark:text-[#AAB6C8]">
            Strictly delivers only to users who opted in and kept the selected category enabled.
          </span>
          <button
            type="submit"
            disabled={sending}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#A3F500] hover:bg-[#93DF00] disabled:opacity-60 text-[#071426] text-xs font-extrabold cursor-pointer min-h-[40px] transition-colors"
          >
            {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            <span>{sending ? 'Sending via FCM…' : 'Send Push Notification'}</span>
          </button>
        </div>
      </form>

      {/* History & Delivery Errors */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#14243A] p-4 flex flex-col gap-2">
          <h3 className="text-xs font-bold text-slate-900 dark:text-white">
            Notification History
          </h3>
          {overview && overview.history.length > 0 ? (
            <div className="divide-y divide-slate-100 dark:divide-[#30445F] max-h-72 overflow-y-auto">
              {overview.history.map((item) => (
                <div key={item.eventId} className="py-2.5 text-xs flex flex-col gap-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900 dark:text-white truncate">
                      {item.title}
                    </span>
                    <span
                      className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded shrink-0 ${
                        item.status === 'sent'
                          ? 'bg-[#22C55E]/15 text-[#22C55E]'
                          : item.status === 'partial' || item.status === 'skipped'
                          ? 'bg-[#FFB020]/15 text-[#FFB020]'
                          : 'bg-[#EF4444]/15 text-[#EF4444]'
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-[#AAB6C8]">
                    {item.body}
                  </div>
                  <div className="text-[10px] text-[#64748B] font-mono tabular-nums flex flex-wrap gap-x-2">
                    <span>{CATEGORY_LABELS[item.category]}</span>
                    <span>target:{item.targetType}</span>
                    <span>sent:{item.sentCount}</span>
                    <span>fail:{item.failureCount}</span>
                    {item.prunedTokensCount > 0 && <span>pruned:{item.prunedTokensCount}</span>}
                    <span>{new Date(item.createdAtIso).toLocaleString()}</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-xs text-[#64748B] py-6 text-center">
              No FCM notifications sent yet.
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#14243A] p-4 flex flex-col gap-2">
          <h3 className="text-xs font-bold text-slate-900 dark:text-white">
            Delivery Errors &amp; Token Cleanup
          </h3>
          {overview && overview.errors.length > 0 ? (
            <div className="divide-y divide-slate-100 dark:divide-[#30445F] max-h-72 overflow-y-auto">
              {overview.errors.map((err) => (
                <div key={err.id} className="py-2 text-xs flex flex-col gap-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-[#EF4444] text-[11px]">
                      {err.code}
                    </span>
                    {err.pruned && (
                      <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-slate-200 dark:bg-[#071426] text-slate-600 dark:text-[#AAB6C8]">
                        Token Removed
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-[#AAB6C8]">
                    {err.message}
                  </div>
                  <div className="text-[10px] text-[#64748B] font-mono tabular-nums">
                    {err.tokenSuffix ? `token:${err.tokenSuffix} · ` : ''}
                    {new Date(err.createdAtIso).toLocaleString()}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-xs text-[#64748B] py-6 text-center">
              No FCM delivery errors recorded.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
