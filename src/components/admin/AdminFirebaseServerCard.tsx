import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Database,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { auth } from '../../firebase';

interface FreeExternalDbStatus {
  turso: { configured: boolean; host: string; tokenSet: boolean };
  neon: { configured: boolean; host: string };
  supabase: { configured: boolean; host: string; keySet: boolean };
  upstash: { configured: boolean; host: string; tokenSet: boolean };
  activeCount: number;
  updatedAtIso: string;
}

interface ServiceAccountMetadata {
  configured: boolean;
  activeSource: 'service_account' | 'adc' | 'none';
  projectId: string;
  clientEmail: string;
  privateKeyId: string;
  storageLabel: string;
  updatedAtIso: string;
}

interface AdminFirebaseServerCardProps {
  defaultProjectId: string;
  onStatusUpdated?: () => void;
}

export const AdminFirebaseServerCard: React.FC<AdminFirebaseServerCardProps> = ({
  defaultProjectId,
  onStatusUpdated,
}) => {
  const [primaryMeta, setPrimaryMeta] = useState<ServiceAccountMetadata | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [jsonDraft, setJsonDraft] = useState('');
  const [selectedFileName, setSelectedFileName] = useState('');
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [envSaving, setEnvSaving] = useState(false);
  const [envNotice, setEnvNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [envForm, setEnvForm] = useState({
    VITE_FIREBASE_VAPID_KEY: '',
    FIREBASE_VAPID_KEY: '',
    FIREBASE_PROJECT_ID: '',
    FIREBASE_DATABASE_ID: '',
    FIREBASE_SERVICE_ACCOUNT_JSON: '',
  });
  const [envFlags, setEnvFlags] = useState({
    primarySaSet: false,
    updatedAtIso: '',
  });
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [freeDbStatus, setFreeDbStatus] = useState<FreeExternalDbStatus | null>(null);
  const [freeDbForm, setFreeDbForm] = useState({
    tursoUrl: '',
    tursoAuthToken: '',
    neonDatabaseUrl: '',
    supabaseUrl: '',
    supabaseKey: '',
    upstashUrl: '',
    upstashToken: '',
  });
  const [freeDbBusy, setFreeDbBusy] = useState(false);
  const [freeDbNotice, setFreeDbNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const meta = primaryMeta;

  const fetchMeta = useCallback(async () => {
    if (!auth.currentUser) return;
    setLoading(true);
    try {
      const token = await auth.currentUser.getIdToken();
      const [saRes, envRes, freeDbRes] = await Promise.allSettled([
        fetch('/api/admin/firebase/service-account', {
          cache: 'no-store',
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch('/api/admin/firebase/env', {
          cache: 'no-store',
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch('/api/admin/free-db/status', {
          cache: 'no-store',
          headers: { Authorization: `Bearer ${token}` },
        }),
      ]);
      if (saRes.status === 'fulfilled' && saRes.value.ok) {
        const data = await saRes.value.json().catch(() => null);
        if (data?.ok && data.serviceAccount) {
          setPrimaryMeta(data.serviceAccount as ServiceAccountMetadata);
        }
      }
      if (envRes.status === 'fulfilled' && envRes.value.ok) {
        const envData = await envRes.value.json().catch(() => null);
        if (envData?.ok && envData.env) {
          const e = envData.env as Record<string, unknown>;
          setEnvForm((prev) => ({
            ...prev,
            VITE_FIREBASE_VAPID_KEY: String(e.VITE_FIREBASE_VAPID_KEY || ''),
            FIREBASE_VAPID_KEY: String(e.FIREBASE_VAPID_KEY || ''),
            FIREBASE_PROJECT_ID: String(e.FIREBASE_PROJECT_ID || ''),
            FIREBASE_DATABASE_ID: String(e.FIREBASE_DATABASE_ID || ''),
          }));
          setEnvFlags({
            primarySaSet: Boolean(e.FIREBASE_SERVICE_ACCOUNT_JSON_SET),
            updatedAtIso: String(e.updatedAtIso || ''),
          });
        }
      }
      if (freeDbRes.status === 'fulfilled' && freeDbRes.value.ok) {
        const freeData = await freeDbRes.value.json().catch(() => null);
        if (freeData?.ok && freeData.status) {
          setFreeDbStatus(freeData.status as FreeExternalDbStatus);
        }
      }
    } catch {
      // Non-fatal
    } finally {
      setLoading(false);
    }
  }, []);

  const handleSaveFreeDb = async () => {
    if (!auth.currentUser) return;
    setFreeDbBusy(true);
    setFreeDbNotice(null);
    try {
      const token = await auth.currentUser.getIdToken();
      const payload: Record<string, string> = {};
      if (freeDbForm.tursoUrl.trim()) payload.tursoUrl = freeDbForm.tursoUrl.trim();
      if (freeDbForm.tursoAuthToken.trim()) payload.tursoAuthToken = freeDbForm.tursoAuthToken.trim();
      if (freeDbForm.neonDatabaseUrl.trim()) payload.neonDatabaseUrl = freeDbForm.neonDatabaseUrl.trim();
      if (freeDbForm.supabaseUrl.trim()) payload.supabaseUrl = freeDbForm.supabaseUrl.trim();
      if (freeDbForm.supabaseKey.trim()) payload.supabaseKey = freeDbForm.supabaseKey.trim();
      if (freeDbForm.upstashUrl.trim()) payload.upstashUrl = freeDbForm.upstashUrl.trim();
      if (freeDbForm.upstashToken.trim()) payload.upstashToken = freeDbForm.upstashToken.trim();

      const res = await fetch('/api/admin/free-db/config', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        setFreeDbNotice({ ok: false, text: data?.error || 'Failed to save free database credentials.' });
        return;
      }
      setFreeDbStatus(data.status as FreeExternalDbStatus);
      setFreeDbForm({
        tursoUrl: '',
        tursoAuthToken: '',
        neonDatabaseUrl: '',
        supabaseUrl: '',
        supabaseKey: '',
        upstashUrl: '',
        upstashToken: '',
      });
      setFreeDbNotice({
        ok: true,
        text: `Saved free database backup settings (${data.status?.activeCount ?? 0} active HTTPS DBs).`,
      });
    } catch {
      setFreeDbNotice({ ok: false, text: 'Network error while saving free DB settings.' });
    } finally {
      setFreeDbBusy(false);
    }
  };

  const handleTestFreeDb = async (provider: 'turso' | 'neon' | 'supabase' | 'upstash') => {
    if (!auth.currentUser) return;
    setFreeDbBusy(true);
    setFreeDbNotice(null);
    try {
      const token = await auth.currentUser.getIdToken();
      const res = await fetch('/api/admin/free-db/test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ provider }),
      });
      const data = await res.json().catch(() => null);
      setFreeDbNotice({
        ok: Boolean(res.ok && data?.ok),
        text: data?.message || data?.error || `Could not verify ${provider}.`,
      });
    } catch {
      setFreeDbNotice({ ok: false, text: `Network error testing ${provider}.` });
    } finally {
      setFreeDbBusy(false);
    }
  };

  const handleSyncFreeDbsNow = async () => {
    if (!auth.currentUser) return;
    setFreeDbBusy(true);
    setFreeDbNotice(null);
    try {
      const token = await auth.currentUser.getIdToken();
      const res = await fetch('/api/admin/free-db/sync-now', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => null);
      setFreeDbNotice({
        ok: Boolean(res.ok && data?.ok),
        text: data?.message || data?.error || 'Could not run multi-DB sync.',
      });
    } catch {
      setFreeDbNotice({ ok: false, text: 'Network error during multi-DB sync.' });
    } finally {
      setFreeDbBusy(false);
    }
  };

  const handleDisconnectFreeDb = async (provider: 'turso' | 'neon' | 'supabase' | 'upstash') => {
    if (!auth.currentUser) return;
    setFreeDbBusy(true);
    setFreeDbNotice(null);
    try {
      const token = await auth.currentUser.getIdToken();
      const res = await fetch(`/api/admin/free-db/${provider}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.ok) {
        setFreeDbStatus(data.status as FreeExternalDbStatus);
        setFreeDbNotice({ ok: true, text: `Disconnected ${provider} backup mirror.` });
      }
    } catch {
      setFreeDbNotice({ ok: false, text: `Failed to disconnect ${provider}.` });
    } finally {
      setFreeDbBusy(false);
    }
  };

  const handleSaveAllEnv = async () => {
    if (!auth.currentUser) return;
    setEnvSaving(true);
    setEnvNotice(null);
    try {
      const token = await auth.currentUser.getIdToken();
      const payload: Record<string, string> = {
        VITE_FIREBASE_VAPID_KEY: envForm.VITE_FIREBASE_VAPID_KEY,
        FIREBASE_VAPID_KEY: envForm.FIREBASE_VAPID_KEY,
        FIREBASE_PROJECT_ID: envForm.FIREBASE_PROJECT_ID,
        FIREBASE_DATABASE_ID: envForm.FIREBASE_DATABASE_ID,
      };
      if (envForm.FIREBASE_SERVICE_ACCOUNT_JSON.trim()) {
        payload.FIREBASE_SERVICE_ACCOUNT_JSON = envForm.FIREBASE_SERVICE_ACCOUNT_JSON.trim();
      }
      const res = await fetch('/api/admin/firebase/env', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        setEnvNotice({ ok: false, text: data?.error || 'Failed to save Firebase environment keys.' });
        return;
      }
      if (data.serviceAccount) setPrimaryMeta(data.serviceAccount as ServiceAccountMetadata);
      setEnvForm((prev) => ({
        ...prev,
        ...(data.env
          ? {
              VITE_FIREBASE_VAPID_KEY: String(data.env.VITE_FIREBASE_VAPID_KEY || ''),
              FIREBASE_VAPID_KEY: String(data.env.FIREBASE_VAPID_KEY || ''),
              FIREBASE_PROJECT_ID: String(data.env.FIREBASE_PROJECT_ID || ''),
              FIREBASE_DATABASE_ID: String(data.env.FIREBASE_DATABASE_ID || ''),
            }
          : {}),
        FIREBASE_SERVICE_ACCOUNT_JSON: '',
      }));
      setEnvFlags({
        primarySaSet: Boolean(data.env?.FIREBASE_SERVICE_ACCOUNT_JSON_SET || data.serviceAccount?.configured),
        updatedAtIso: String(data.env?.updatedAtIso || new Date().toISOString()),
      });
      setEnvNotice({
        ok: true,
        text: 'All Firebase settings saved securely on your server (private JSON keys cleared from browser memory).',
      });
      onStatusUpdated?.();
    } catch {
      setEnvNotice({ ok: false, text: 'Network error while saving Firebase settings.' });
    } finally {
      setEnvSaving(false);
    }
  };

  useEffect(() => {
    void fetchMeta();
  }, [fetchMeta]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setNotice(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 32 * 1024) {
      setNotice({ ok: false, text: 'Selected file is too large (max 32 KB JSON).' });
      e.target.value = '';
      return;
    }
    try {
      const text = await file.text();
      setJsonDraft(text);
      setSelectedFileName(file.name);
      setNotice({
        ok: true,
        text: `Loaded "${file.name}" for Primary DB. Click "Save Service Account JSON" to store it on the server.`,
      });
    } catch {
      setNotice({ ok: false, text: 'Could not read the selected JSON file.' });
    } finally {
      e.target.value = '';
    }
  };

  const handleSave = async () => {
    if (!auth.currentUser) return;
    const trimmed = jsonDraft.trim();
    if (!trimmed) {
      setNotice({ ok: false, text: 'Upload a .json file or paste the Firebase service-account JSON first.' });
      return;
    }
    setSaving(true);
    setNotice(null);
    try {
      const token = await auth.currentUser.getIdToken();
      const res = await fetch('/api/admin/firebase/service-account', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ target: 'primary', serviceAccountJson: trimmed }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        setNotice({ ok: false, text: data?.error || 'Could not save Firebase service-account JSON.' });
        return;
      }
      if (data.serviceAccount) setPrimaryMeta(data.serviceAccount as ServiceAccountMetadata);
      setJsonDraft('');
      setSelectedFileName('');
      const targetOk = data.primary?.status === 'ok';
      const savedMeta = data.serviceAccount;
      setNotice({
        ok: true,
        text: targetOk
          ? `Saved primary key for project "${savedMeta?.projectId}" and verified Firestore access (status: ok).`
          : `Saved primary key for project "${savedMeta?.projectId}". Check IAM role (Cloud Datastore User) if status shows pending.`,
      });
      onStatusUpdated?.();
    } catch {
      setNotice({ ok: false, text: 'Network error while saving service-account JSON.' });
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = async () => {
    if (!auth.currentUser) return;
    setRemoving(true);
    setNotice(null);
    try {
      const token = await auth.currentUser.getIdToken();
      const res = await fetch('/api/admin/firebase/service-account?target=primary', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.ok) {
        if (data.serviceAccount) setPrimaryMeta(data.serviceAccount as ServiceAccountMetadata);
        setNotice({ ok: true, text: 'Removed stored primary service-account JSON from the server.' });
        onStatusUpdated?.();
      } else {
        setNotice({ ok: false, text: data?.error || 'Could not remove stored key.' });
      }
    } catch {
      setNotice({ ok: false, text: 'Network error while removing key.' });
    } finally {
      setRemoving(false);
    }
  };

  const displayProject = meta?.projectId || defaultProjectId;

  return (
    <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50/80 dark:bg-[#14243A] p-4 flex flex-col gap-3">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
        <div className="flex items-start gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#FFB020]/15 text-[#FFB020] flex items-center justify-center shrink-0 mt-0.5">
            <KeyRound className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                Firebase Server Configuration
              </h4>
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                  meta?.configured
                    ? 'bg-[#22C55E]/15 text-[#22C55E]'
                    : meta?.activeSource === 'adc'
                    ? 'bg-[#00B8FF]/15 text-[#00B8FF]'
                    : 'bg-[#64748B]/15 text-[#AAB6C8]'
                }`}
              >
                {meta?.configured
                  ? 'Service Account Stored'
                  : meta?.activeSource === 'adc'
                  ? 'Using Server ADC'
                  : 'No Key Uploaded'}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-[#AAB6C8] mt-1 leading-relaxed">
              Upload the Firebase service-account JSON for project{' '}
              <span className="font-mono font-semibold text-slate-700 dark:text-white">
                {displayProject || 'your-project-id'}
              </span>
              . The private key is stored in a server-only{' '}
              <span className="font-mono">private/</span> folder protected from direct web access; it is never sent to customer browsers.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void fetchMeta()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] hover:border-[#00B8FF] text-[11px] font-semibold text-slate-700 dark:text-white cursor-pointer shrink-0 disabled:opacity-50"
        >
          <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Saved Key Metadata (never shows private key) */}
      {meta?.configured && (
        <div className="rounded-lg border border-[#22C55E]/30 bg-[#22C55E]/10 px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex flex-col gap-0.5 min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#22C55E]">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>Private key stored securely (never exposed to clients)</span>
            </div>
            <div className="text-[11px] font-mono text-slate-600 dark:text-white truncate">
              Project: {meta.projectId} · Account: {meta.clientEmail}
            </div>
            <div className="text-[10px] font-mono text-slate-500 dark:text-[#AAB6C8] truncate">
              Path: {meta.storageLabel}
              {meta.privateKeyId ? ` · Key ID: ${meta.privateKeyId.slice(0, 12)}…` : ''}
              {meta.updatedAtIso
                ? ` · Saved: ${new Date(meta.updatedAtIso).toLocaleString()}`
                : ''}
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleRemove()}
            disabled={removing}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#EF4444]/30 bg-[#EF4444]/10 hover:bg-[#EF4444]/20 text-[#EF4444] text-[11px] font-bold cursor-pointer shrink-0 disabled:opacity-50"
          >
            <Trash2 className="w-3 h-3" />
            <span>{removing ? 'Removing...' : 'Remove Key'}</span>
          </button>
        </div>
      )}

      {/* Upload File or Paste JSON */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <label className="text-[11px] font-bold text-slate-700 dark:text-white flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-[#FFB020]" />
            <span>Primary Service Account JSON</span>
          </label>
          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#FFB020]/40 bg-[#FFB020]/10 hover:bg-[#FFB020]/20 text-[#FFB020] text-[11px] font-bold cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{selectedFileName ? `Replace (${selectedFileName})` : 'Upload (.json File)'}</span>
            </button>
          </div>
        </div>

        <textarea
          value={jsonDraft}
          onChange={(e) => {
            setJsonDraft(e.target.value);
            if (selectedFileName) setSelectedFileName('');
          }}
          rows={5}
          spellCheck={false}
          autoComplete="off"
          placeholder={
            '{\n  "type": "service_account",\n  "project_id": "...",\n  "private_key_id": "...",\n  "private_key": "-----BEGIN PRIVATE KEY-----\\n...\\n-----END PRIVATE KEY-----\\n",\n  "client_email": "firebase-adminsdk-...@...iam.gserviceaccount.com"\n}'
          }
          className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] text-[11px] font-mono text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-[#64748B] focus:outline-none focus:border-[#A3F500]"
        />

        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="text-[10px] text-slate-500 dark:text-[#AAB6C8]">
            Field is cleared immediately after upload. Protected with HTTP 403 block &amp; Apache{' '}
            <code className="font-mono">.htaccess</code> deny rule.
          </span>
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving || !jsonDraft.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FFB020] hover:bg-[#ffbe47] disabled:opacity-50 text-[#071426] text-xs font-extrabold cursor-pointer"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{saving ? 'Validating & Saving...' : 'Save Service Account JSON'}</span>
          </button>
        </div>
      </div>

      {notice && (
        <div
          className={`px-3 py-2 rounded-lg text-[11px] font-medium border ${
            notice.ok
              ? 'bg-[#22C55E]/10 border-[#22C55E]/30 text-[#22C55E]'
              : 'bg-[#EF4444]/10 border-[#EF4444]/30 text-[#EF4444]'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Firebase Environment & Secret Keys (Server-Only Save) */}
      <div
        role="group"
        aria-label="Save All Firebase Environment and Secret Keys"
        className="mt-2 pt-3 border-t border-slate-200 dark:border-[#30445F] flex flex-col gap-3"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h5 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-[#A3F500]" />
              <span>Save Firebase Environment &amp; Secret Keys</span>
            </h5>
            <p className="text-[11px] text-slate-500 dark:text-[#AAB6C8]">
              Saved directly to your server&apos;s protected <span className="font-mono">private/</span> folder (never exposed to player browsers).
            </p>
          </div>
          {envFlags.updatedAtIso && (
            <span className="text-[10px] font-mono text-[#22C55E] shrink-0">
              Updated {new Date(envFlags.updatedAtIso).toLocaleString()}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {(
            [
              { key: 'VITE_FIREBASE_VAPID_KEY', placeholder: 'Web Push public Key pair (B...)' },
              { key: 'FIREBASE_VAPID_KEY', placeholder: 'Web Push public Key pair (B...)' },
              { key: 'FIREBASE_PROJECT_ID', placeholder: 'gen-lang-client-...' },
              { key: 'FIREBASE_DATABASE_ID', placeholder: 'ai-studio-...' },
            ] as const
          ).map((field) => {
            const val = envForm[field.key];
            return (
              <label key={field.key} className="flex flex-col gap-1 min-w-0">
                <span className="flex items-center justify-between gap-2 text-[10px] font-mono font-bold text-slate-600 dark:text-[#AAB6C8]">
                  <span className="truncate">{field.key}</span>
                  <span className={val.trim() ? 'text-[#22C55E]' : 'text-[#64748B]'}>
                    {val.trim() ? 'Saved' : 'Not set'}
                  </span>
                </span>
                <input
                  type="text"
                  value={val}
                  onChange={(e) =>
                    setEnvForm((prev) => ({ ...prev, [field.key]: e.target.value }))
                  }
                  placeholder={field.placeholder}
                  spellCheck={false}
                  autoComplete="off"
                  className="w-full min-w-0 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] text-[11px] font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
                />
              </label>
            );
          })}
        </div>

        <label className="flex flex-col gap-1 min-w-0">
          <span className="flex items-center justify-between gap-2 text-[10px] font-mono font-bold text-slate-600 dark:text-[#AAB6C8]">
            <span className="truncate">FIREBASE_SERVICE_ACCOUNT_JSON</span>
            <span className={envFlags.primarySaSet ? 'text-[#22C55E]' : 'text-[#64748B]'}>
              {envFlags.primarySaSet ? 'Stored on server' : 'Not set'}
            </span>
          </span>
          <textarea
            rows={3}
            value={envForm.FIREBASE_SERVICE_ACCOUNT_JSON}
            onChange={(e) =>
              setEnvForm((prev) => ({ ...prev, FIREBASE_SERVICE_ACCOUNT_JSON: e.target.value }))
            }
            placeholder={
              envFlags.primarySaSet
                ? 'Leave blank to keep stored key, or paste new JSON to replace'
                : 'Paste Primary service-account JSON'
            }
            spellCheck={false}
            autoComplete="off"
            className="w-full min-w-0 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] text-[11px] font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
          />
        </label>

        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => void handleSaveAllEnv()}
            disabled={envSaving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#A3F500] hover:bg-[#b5ff1a] disabled:opacity-50 text-[#071426] text-xs font-extrabold cursor-pointer"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{envSaving ? 'Saving All Keys...' : 'Save All Firebase Keys'}</span>
          </button>
        </div>

        {envNotice && (
          <div
            className={`px-3 py-2 rounded-lg text-[11px] font-medium border ${
              envNotice.ok
                ? 'bg-[#22C55E]/10 border-[#22C55E]/30 text-[#22C55E]'
                : 'bg-[#EF4444]/10 border-[#EF4444]/30 text-[#EF4444]'
            }`}
          >
            {envNotice.text}
          </div>
        )}
      </div>

      {/* Multi-Database Free Cloud Backups (Turso 5GB, Neon 1-20GB, Supabase 500MB, Upstash REST) */}
      <div className="mt-2 pt-3 border-t border-slate-200 dark:border-[#30445F] flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h5 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Database className="w-3.5 h-3.5 text-[#00B8FF]" />
              <span>Free Cloud Backup Databases (Zero-Error HTTPS Mirrors)</span>
            </h5>
            <p className="text-[11px] text-slate-500 dark:text-[#AAB6C8]">
              Connect free external databases over HTTPS alongside Firebase Firestore so wallets, ledger, and site settings stay backed up with zero TCP firewall errors.
            </p>
          </div>
          <span
            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase shrink-0 ${
              (freeDbStatus?.activeCount || 0) > 0
                ? 'bg-[#22C55E]/15 text-[#22C55E]'
                : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-[#AAB6C8]'
            }`}
          >
            {freeDbStatus?.activeCount || 0} Active Mirror{(freeDbStatus?.activeCount || 0) === 1 ? '' : 's'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {/* Turso 5 GB */}
          <div className="rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] p-3 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-slate-900 dark:text-white">
                Turso libSQL (5 GB Free)
              </span>
              <span className={`text-[10px] font-mono ${freeDbStatus?.turso.configured ? 'text-[#22C55E]' : 'text-[#64748B]'}`}>
                {freeDbStatus?.turso.configured ? `Connected (${freeDbStatus.turso.host})` : 'Optional'}
              </span>
            </div>
            <input
              type="text"
              value={freeDbForm.tursoUrl}
              onChange={(e) => setFreeDbForm((p) => ({ ...p, tursoUrl: e.target.value }))}
              placeholder="libsql://your-db.turso.io"
              autoComplete="off"
              className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#14243A] text-[11px] font-mono text-slate-900 dark:text-white"
            />
            <input
              type="password"
              value={freeDbForm.tursoAuthToken}
              onChange={(e) => setFreeDbForm((p) => ({ ...p, tursoAuthToken: e.target.value }))}
              placeholder={freeDbStatus?.turso.tokenSet ? 'Token stored (paste to replace)' : 'Turso Auth Token'}
              autoComplete="off"
              className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#14243A] text-[11px] font-mono text-slate-900 dark:text-white"
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={freeDbBusy || !freeDbStatus?.turso.configured}
                onClick={() => void handleTestFreeDb('turso')}
                className="px-2.5 py-1 rounded bg-[#00B8FF]/15 text-[#00B8FF] text-[10px] font-bold disabled:opacity-40 cursor-pointer"
              >
                Test Turso
              </button>
              {freeDbStatus?.turso.configured && (
                <button
                  type="button"
                  disabled={freeDbBusy}
                  onClick={() => void handleDisconnectFreeDb('turso')}
                  className="px-2.5 py-1 rounded bg-[#EF4444]/10 text-[#EF4444] text-[10px] font-bold cursor-pointer"
                >
                  Disconnect
                </button>
              )}
            </div>
          </div>

          {/* Neon Serverless Postgres */}
          <div className="rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] p-3 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-slate-900 dark:text-white">
                Neon Postgres (1–20 GB Free)
              </span>
              <span className={`text-[10px] font-mono ${freeDbStatus?.neon.configured ? 'text-[#22C55E]' : 'text-[#64748B]'}`}>
                {freeDbStatus?.neon.configured ? `Connected (${freeDbStatus.neon.host})` : 'Optional'}
              </span>
            </div>
            <input
              type="password"
              value={freeDbForm.neonDatabaseUrl}
              onChange={(e) => setFreeDbForm((p) => ({ ...p, neonDatabaseUrl: e.target.value }))}
              placeholder={
                freeDbStatus?.neon.configured
                  ? 'Connection stored (paste postgres:// to replace)'
                  : 'postgresql://user:pass@ep-...neon.tech/neondb?sslmode=require'
              }
              autoComplete="off"
              className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#14243A] text-[11px] font-mono text-slate-900 dark:text-white"
            />
            <div className="text-[10px] text-slate-500 dark:text-[#AAB6C8]">
              Uses Neon Serverless HTTP (<code className="font-mono">/sql</code>) so queries work over HTTPS.
            </div>
            <div className="flex items-center gap-2 mt-auto">
              <button
                type="button"
                disabled={freeDbBusy || !freeDbStatus?.neon.configured}
                onClick={() => void handleTestFreeDb('neon')}
                className="px-2.5 py-1 rounded bg-[#00B8FF]/15 text-[#00B8FF] text-[10px] font-bold disabled:opacity-40 cursor-pointer"
              >
                Test Neon
              </button>
              {freeDbStatus?.neon.configured && (
                <button
                  type="button"
                  disabled={freeDbBusy}
                  onClick={() => void handleDisconnectFreeDb('neon')}
                  className="px-2.5 py-1 rounded bg-[#EF4444]/10 text-[#EF4444] text-[10px] font-bold cursor-pointer"
                >
                  Disconnect
                </button>
              )}
            </div>
          </div>

          {/* Supabase */}
          <div className="rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] p-3 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-slate-900 dark:text-white">
                Supabase Postgres (500 MB Free)
              </span>
              <span className={`text-[10px] font-mono ${freeDbStatus?.supabase.configured ? 'text-[#22C55E]' : 'text-[#64748B]'}`}>
                {freeDbStatus?.supabase.configured ? `Connected (${freeDbStatus.supabase.host})` : 'Optional'}
              </span>
            </div>
            <input
              type="text"
              value={freeDbForm.supabaseUrl}
              onChange={(e) => setFreeDbForm((p) => ({ ...p, supabaseUrl: e.target.value }))}
              placeholder="https://yourproject.supabase.co"
              autoComplete="off"
              className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#14243A] text-[11px] font-mono text-slate-900 dark:text-white"
            />
            <input
              type="password"
              value={freeDbForm.supabaseKey}
              onChange={(e) => setFreeDbForm((p) => ({ ...p, supabaseKey: e.target.value }))}
              placeholder={freeDbStatus?.supabase.keySet ? 'Key stored (paste to replace)' : 'Supabase Service Role Key'}
              autoComplete="off"
              className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#14243A] text-[11px] font-mono text-slate-900 dark:text-white"
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={freeDbBusy || !freeDbStatus?.supabase.configured}
                onClick={() => void handleTestFreeDb('supabase')}
                className="px-2.5 py-1 rounded bg-[#00B8FF]/15 text-[#00B8FF] text-[10px] font-bold disabled:opacity-40 cursor-pointer"
              >
                Test Supabase
              </button>
              {freeDbStatus?.supabase.configured && (
                <button
                  type="button"
                  disabled={freeDbBusy}
                  onClick={() => void handleDisconnectFreeDb('supabase')}
                  className="px-2.5 py-1 rounded bg-[#EF4444]/10 text-[#EF4444] text-[10px] font-bold cursor-pointer"
                >
                  Disconnect
                </button>
              )}
            </div>
          </div>

          {/* Upstash Redis */}
          <div className="rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] p-3 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-slate-900 dark:text-white">
                Upstash Redis REST (500K/mo Free)
              </span>
              <span className={`text-[10px] font-mono ${freeDbStatus?.upstash.configured ? 'text-[#22C55E]' : 'text-[#64748B]'}`}>
                {freeDbStatus?.upstash.configured ? `Connected (${freeDbStatus.upstash.host})` : 'Optional'}
              </span>
            </div>
            <input
              type="text"
              value={freeDbForm.upstashUrl}
              onChange={(e) => setFreeDbForm((p) => ({ ...p, upstashUrl: e.target.value }))}
              placeholder="https://your-redis.upstash.io"
              autoComplete="off"
              className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#14243A] text-[11px] font-mono text-slate-900 dark:text-white"
            />
            <input
              type="password"
              value={freeDbForm.upstashToken}
              onChange={(e) => setFreeDbForm((p) => ({ ...p, upstashToken: e.target.value }))}
              placeholder={freeDbStatus?.upstash.tokenSet ? 'Token stored (paste to replace)' : 'Upstash REST Token'}
              autoComplete="off"
              className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#14243A] text-[11px] font-mono text-slate-900 dark:text-white"
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={freeDbBusy || !freeDbStatus?.upstash.configured}
                onClick={() => void handleTestFreeDb('upstash')}
                className="px-2.5 py-1 rounded bg-[#00B8FF]/15 text-[#00B8FF] text-[10px] font-bold disabled:opacity-40 cursor-pointer"
              >
                Test Upstash
              </button>
              {freeDbStatus?.upstash.configured && (
                <button
                  type="button"
                  disabled={freeDbBusy}
                  onClick={() => void handleDisconnectFreeDb('upstash')}
                  className="px-2.5 py-1 rounded bg-[#EF4444]/10 text-[#EF4444] text-[10px] font-bold cursor-pointer"
                >
                  Disconnect
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 flex-wrap">
          {(freeDbStatus?.activeCount || 0) > 0 && (
            <button
              type="button"
              disabled={freeDbBusy}
              onClick={() => void handleSyncFreeDbsNow()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#00B8FF]/40 bg-[#00B8FF]/10 text-[#00B8FF] text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${freeDbBusy ? 'animate-spin' : ''}`} />
              <span>Sync All Mirrors Now</span>
            </button>
          )}
          <button
            type="button"
            disabled={freeDbBusy}
            onClick={() => void handleSaveFreeDb()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#00B8FF] hover:bg-[#33c7ff] disabled:opacity-50 text-[#071426] text-xs font-extrabold cursor-pointer"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{freeDbBusy ? 'Saving...' : 'Save Free Backup DBs'}</span>
          </button>
        </div>

        {freeDbNotice && (
          <div
            className={`px-3 py-2 rounded-lg text-[11px] font-medium border ${
              freeDbNotice.ok
                ? 'bg-[#22C55E]/10 border-[#22C55E]/30 text-[#22C55E]'
                : 'bg-[#EF4444]/10 border-[#EF4444]/30 text-[#EF4444]'
            }`}
          >
            {freeDbNotice.text}
          </div>
        )}
      </div>
    </div>
  );
};
