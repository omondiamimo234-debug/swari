import React, { useCallback, useEffect, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  Clock,
  Loader2,
  Mail,
  RefreshCw,
  Send,
  Smartphone,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import { auth } from '../../firebase';
import { safeParseJson } from '../../utils/safeFetch';

interface AiAutomationSettings {
  enabled: boolean;
  dailyAutoPostEnabled: boolean;
  dailyPushEnabled: boolean;
  dailyNewClientsPushEnabled: boolean;
  newDevicePushEnabled: boolean;
  gmailEnabled: boolean;
  dailyScheduleHourEat: number;
  lastDailyRunEatDate: string;
  lastNewClientRunEatDate: string;
}

interface AiAutoPostLog {
  id: string;
  mode: 'daily' | 'new_clients' | 'manual' | 'new_device' | 'welcome_client';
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
  const [runningMode, setRunningMode] = useState<'daily' | 'new_clients' | null>(null);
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
    dailyScheduleHourEat: 9,
    lastDailyRunEatDate: '',
    lastNewClientRunEatDate: '',
  });

  const notify = (ok: boolean, text: string) => {
    setLocalMsg({ ok, text });
    onStatus?.({ ok, text });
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
    } finally {
      setTestingEmail(false);
    }
  };

  return (
    <div className="rounded-2xl border border-emerald-500/30 bg-white dark:bg-[#121A27] p-5 flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <Bot className="w-4 h-4 text-emerald-500" />
            <span>Autonomous AI Auto-Post, Daily Push &amp; Gmail Alerts</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            AI writes and publishes daily highlight posts directly to the homepage, sends daily push &amp; Gmail digests to all players, welcomes new clients, and alerts new devices automatically.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadStatus()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Live Status Counters */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D1420] p-3">
          <div className="text-[10px] uppercase font-bold text-slate-500">Gemini AI</div>
          <div className={`mt-0.5 font-extrabold ${data?.geminiConfigured ? 'text-emerald-500' : 'text-amber-500'}`}>
            {data?.geminiConfigured ? 'Ready' : 'Key Missing'}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D1420] p-3">
          <div className="text-[10px] uppercase font-bold text-slate-500">Gmail Delivery</div>
          <div className={`mt-0.5 font-extrabold truncate ${data?.gmail.configured ? 'text-emerald-500' : 'text-amber-500'}`}>
            {data?.gmail.configured ? data.gmail.maskedUser : 'Set Server Env'}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D1420] p-3">
          <div className="text-[10px] uppercase font-bold text-slate-500">Player Emails</div>
          <div className="mt-0.5 font-mono font-extrabold text-slate-900 dark:text-white">
            {data?.audience.deliverableEmails ?? 0} reachable
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D1420] p-3">
          <div className="text-[10px] uppercase font-bold text-slate-500">New Clients (72h)</div>
          <div className="mt-0.5 font-mono font-extrabold text-emerald-500">
            {data?.audience.newClients72h ?? 0} clients
          </div>
        </div>
      </div>

      {!data?.gmail.configured && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-700 dark:text-amber-300">
          To enable real Gmail sending, add <code className="font-mono font-bold">GMAIL_USER</code> and a Google App Password as <code className="font-mono font-bold">GMAIL_APP_PASSWORD</code> in your server environment variables (Render / Secrets).
        </div>
      )}

      {localMsg && (
        <div
          className={`px-3 py-2 rounded-xl text-xs font-semibold border ${
            localMsg.ok
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-rose-300'
          }`}
        >
          {localMsg.text}
        </div>
      )}

      {/* Automation Toggles & Daily EAT Hour */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex flex-col gap-2.5 text-xs">
          {(
            [
              ['enabled', 'Master Autonomous AI Engine'],
              ['dailyAutoPostEnabled', 'Daily AI Auto-Create & Publish Post'],
              ['dailyPushEnabled', 'Daily Push Notification to All Devices'],
              ['dailyNewClientsPushEnabled', 'Daily Push & Email for New Clients'],
              ['newDevicePushEnabled', 'Instant Push on New Device Registration'],
              ['gmailEnabled', 'Send Real Gmail Alerts & Daily Digest'],
            ] as Array<[keyof AiAutomationSettings, string]>
          ).map(([key, label]) => (
            <label key={key} className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-200 cursor-pointer">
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
                className="accent-emerald-500 w-4 h-4 cursor-pointer"
              />
            </label>
          ))}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex flex-col justify-between gap-3">
          <div className="flex flex-col gap-2">
            <label className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
              <span className="inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-emerald-500" />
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
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-xs"
              >
                {Array.from({ length: 24 }, (_, h) => (
                  <option key={h} value={h}>
                    {String(h).padStart(2, '0')}:00 EAT
                  </option>
                ))}
              </select>
            </label>

            <input
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Optional focus topic (leave blank for AI to pick tonight’s real games)"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={runningMode !== null}
              onClick={() => void runNow('daily')}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer min-h-[38px]"
            >
              {runningMode === 'daily' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              <span>AI Create &amp; Publish Post Now</span>
            </button>
            <button
              type="button"
              disabled={runningMode !== null}
              onClick={() => void runNow('new_clients')}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 text-xs font-extrabold cursor-pointer min-h-[38px]"
            >
              {runningMode === 'new_clients' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserPlus className="w-3.5 h-3.5" />}
              <span>Push New Clients Now</span>
            </button>
          </div>
        </div>
      </div>

      {/* Gmail Test Bar */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D1420] p-3">
        <Mail className="w-4 h-4 text-emerald-500 shrink-0" />
        <input
          type="email"
          value={testEmailTo}
          onChange={(e) => setTestEmailTo(e.target.value)}
          placeholder="Admin Gmail address for test"
          className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
        />
        <button
          type="button"
          disabled={testingEmail || !testEmailTo.trim() || !data?.gmail.configured}
          onClick={() => void handleTestGmail()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-emerald-600 hover:opacity-90 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
        >
          {testingEmail ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
          Send Test Gmail
        </button>
      </div>

      {/* Recent Autonomous AI Activity Log */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex flex-col gap-2">
        <div className="flex items-center justify-between text-xs font-bold text-slate-900 dark:text-white">
          <span className="inline-flex items-center gap-1.5">
            <Smartphone className="w-3.5 h-3.5 text-emerald-500" />
            Recent Autonomous Posts, Push &amp; Gmail Runs ({data?.logs.length ?? 0})
          </span>
          {settings.lastDailyRunEatDate && (
            <span className="text-[10px] font-mono text-slate-400">
              Last daily EAT: {settings.lastDailyRunEatDate}
            </span>
          )}
        </div>
        {!data?.logs.length ? (
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            No autonomous runs logged yet. Click &ldquo;AI Create &amp; Publish Post Now&rdquo; to publish your first live highlight post.
          </div>
        ) : (
          <div className="max-h-52 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800 text-[11px]">
            {data.logs.map((entry) => (
              <div key={entry.id} className="py-2 flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <CheckCircle2
                      className={`w-3.5 h-3.5 shrink-0 ${
                        entry.status === 'ok'
                          ? 'text-emerald-500'
                          : entry.status === 'partial'
                          ? 'text-amber-500'
                          : 'text-rose-500'
                      }`}
                    />
                    <span className="font-bold text-slate-900 dark:text-white">{entry.postTitle}</span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 font-mono text-[9px] uppercase text-slate-600 dark:text-slate-300">
                      {entry.mode}
                    </span>
                  </div>
                  <div className="text-slate-500 dark:text-slate-400 mt-0.5 break-words">{entry.note}</div>
                </div>
                <span className="text-[10px] font-mono text-slate-400 shrink-0">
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
