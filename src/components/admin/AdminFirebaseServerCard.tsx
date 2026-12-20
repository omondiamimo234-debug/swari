import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { auth } from '../../firebase';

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
  const [target, setTarget] = useState<'primary' | 'secondary'>('primary');
  const [primaryMeta, setPrimaryMeta] = useState<ServiceAccountMetadata | null>(null);
  const [secondaryMeta, setSecondaryMeta] = useState<ServiceAccountMetadata | null>(null);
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
    FIREBASE_SECONDARY_PROJECT_ID: '',
    FIREBASE_SECONDARY_DATABASE_ID: '',
    FIREBASE_SERVICE_ACCOUNT_JSON: '',
    FIREBASE_SECONDARY_SERVICE_ACCOUNT_JSON: '',
  });
  const [envFlags, setEnvFlags] = useState({
    primarySaSet: false,
    secondarySaSet: false,
    updatedAtIso: '',
  });
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const meta = target === 'secondary' ? secondaryMeta : primaryMeta;

  const fetchMeta = useCallback(async () => {
    if (!auth.currentUser) return;
    setLoading(true);
    try {
      const token = await auth.currentUser.getIdToken();
      const [saRes, envRes] = await Promise.allSettled([
        fetch('/api/admin/firebase/service-account', {
          cache: 'no-store',
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch('/api/admin/firebase/env', {
          cache: 'no-store',
          headers: { Authorization: `Bearer ${token}` },
        }),
      ]);
      if (saRes.status === 'fulfilled' && saRes.value.ok) {
        const data = await saRes.value.json().catch(() => null);
        if (data?.ok) {
          if (data.serviceAccount) setPrimaryMeta(data.serviceAccount as ServiceAccountMetadata);
          if (data.secondaryServiceAccount) {
            setSecondaryMeta(data.secondaryServiceAccount as ServiceAccountMetadata);
          }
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
            FIREBASE_SECONDARY_PROJECT_ID: String(e.FIREBASE_SECONDARY_PROJECT_ID || ''),
            FIREBASE_SECONDARY_DATABASE_ID: String(e.FIREBASE_SECONDARY_DATABASE_ID || ''),
          }));
          setEnvFlags({
            primarySaSet: Boolean(e.FIREBASE_SERVICE_ACCOUNT_JSON_SET),
            secondarySaSet: Boolean(e.FIREBASE_SECONDARY_SERVICE_ACCOUNT_JSON_SET),
            updatedAtIso: String(e.updatedAtIso || ''),
          });
        }
      }
    } catch {
      // Non-fatal
    } finally {
      setLoading(false);
    }
  }, []);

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
        FIREBASE_SECONDARY_PROJECT_ID: envForm.FIREBASE_SECONDARY_PROJECT_ID,
        FIREBASE_SECONDARY_DATABASE_ID: envForm.FIREBASE_SECONDARY_DATABASE_ID,
      };
      if (envForm.FIREBASE_SERVICE_ACCOUNT_JSON.trim()) {
        payload.FIREBASE_SERVICE_ACCOUNT_JSON = envForm.FIREBASE_SERVICE_ACCOUNT_JSON.trim();
      }
      if (envForm.FIREBASE_SECONDARY_SERVICE_ACCOUNT_JSON.trim()) {
        payload.FIREBASE_SECONDARY_SERVICE_ACCOUNT_JSON =
          envForm.FIREBASE_SECONDARY_SERVICE_ACCOUNT_JSON.trim();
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
      if (data.secondaryServiceAccount) {
        setSecondaryMeta(data.secondaryServiceAccount as ServiceAccountMetadata);
      }
      setEnvForm((prev) => ({
        ...prev,
        ...(data.env
          ? {
              VITE_FIREBASE_VAPID_KEY: String(data.env.VITE_FIREBASE_VAPID_KEY || ''),
              FIREBASE_VAPID_KEY: String(data.env.FIREBASE_VAPID_KEY || ''),
              FIREBASE_PROJECT_ID: String(data.env.FIREBASE_PROJECT_ID || ''),
              FIREBASE_DATABASE_ID: String(data.env.FIREBASE_DATABASE_ID || ''),
              FIREBASE_SECONDARY_PROJECT_ID: String(data.env.FIREBASE_SECONDARY_PROJECT_ID || ''),
              FIREBASE_SECONDARY_DATABASE_ID: String(data.env.FIREBASE_SECONDARY_DATABASE_ID || ''),
            }
          : {}),
        FIREBASE_SERVICE_ACCOUNT_JSON: '',
        FIREBASE_SECONDARY_SERVICE_ACCOUNT_JSON: '',
      }));
      setEnvFlags({
        primarySaSet: Boolean(data.env?.FIREBASE_SERVICE_ACCOUNT_JSON_SET || data.serviceAccount?.configured),
        secondarySaSet: Boolean(
          data.env?.FIREBASE_SECONDARY_SERVICE_ACCOUNT_JSON_SET || data.secondaryServiceAccount?.configured
        ),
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
        text: `Loaded "${file.name}" for ${target === 'secondary' ? 'Secondary' : 'Primary'} DB. Click "Save Service Account JSON" to store it on the server.`,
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
        body: JSON.stringify({ target, serviceAccountJson: trimmed }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        setNotice({ ok: false, text: data?.error || 'Could not save Firebase service-account JSON.' });
        return;
      }
      if (data.serviceAccount) setPrimaryMeta(data.serviceAccount as ServiceAccountMetadata);
      if (data.secondaryServiceAccount) {
        setSecondaryMeta(data.secondaryServiceAccount as ServiceAccountMetadata);
      }
      setJsonDraft('');
      setSelectedFileName('');
      const targetOk =
        target === 'secondary'
          ? data.secondary?.status === 'ok'
          : data.primary?.status === 'ok';
      const savedMeta = target === 'secondary' ? data.secondaryServiceAccount : data.serviceAccount;
      setNotice({
        ok: true,
        text: targetOk
          ? `Saved ${target} key for project "${savedMeta?.projectId}" and verified Firestore access (status: ok).`
          : `Saved ${target} key for project "${savedMeta?.projectId}". Check IAM role (Cloud Datastore User) if status shows pending.`,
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
      const res = await fetch(`/api/admin/firebase/service-account?target=${target}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.ok) {
        if (data.serviceAccount) setPrimaryMeta(data.serviceAccount as ServiceAccountMetadata);
        if (data.secondaryServiceAccount) {
          setSecondaryMeta(data.secondaryServiceAccount as ServiceAccountMetadata);
        }
        setNotice({ ok: true, text: `Removed stored ${target} service-account JSON from the server.` });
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

  const displayProject =
    meta?.projectId || (target === 'secondary' ? 'gen-lang-client-0944318272' : defaultProjectId);

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/80 dark:bg-slate-900/60 p-4 flex flex-col gap-3">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
        <div className="flex items-start gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-amber-500/15 text-amber-500 flex items-center justify-center shrink-0 mt-0.5">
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
                    ? 'bg-emerald-500/15 text-emerald-500'
                    : meta?.activeSource === 'adc'
                    ? 'bg-sky-500/15 text-sky-500'
                    : 'bg-slate-500/15 text-slate-400'
                }`}
              >
                {meta?.configured
                  ? 'Service Account Stored'
                  : meta?.activeSource === 'adc'
                  ? 'Using Server ADC'
                  : 'No Key Uploaded'}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
              Upload the Firebase service-account JSON for project{' '}
              <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                {displayProject || 'your-project-id'}
              </span>
              . The private key is stored in a server-only{' '}
              <span className="font-mono">private/</span> folder (equivalent to{' '}
              <span className="font-mono">htdocs/private</span> on cPanel/Apache) protected from
              direct web access; it is never sent to customer browsers.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void fetchMeta()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer shrink-0 disabled:opacity-50"
        >
          <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Slot Switcher (Primary vs Secondary DB) */}
      <div className="flex items-center gap-2 flex-wrap">
        <button
          type="button"
          onClick={() => {
            setTarget('primary');
            setNotice(null);
            setJsonDraft('');
            setSelectedFileName('');
          }}
          className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer ${
            target === 'primary'
              ? 'bg-emerald-600 text-white border-emerald-600'
              : 'bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
          }`}
        >
          <span>Upload 1 / Paste 1 · Primary (swaribet) {primaryMeta?.configured ? '✓' : '· missing'}</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setTarget('secondary');
            setNotice(null);
            setJsonDraft('');
            setSelectedFileName('');
          }}
          className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer ${
            target === 'secondary'
              ? 'bg-emerald-600 text-white border-emerald-600'
              : 'bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
          }`}
        >
          <span>Upload 2 / Paste 2 · Secondary (gen-lang-client-0944318272) {secondaryMeta?.configured ? '✓' : '· missing'}</span>
        </button>
      </div>

      {/* Saved Key Metadata (never shows private key) */}
      {meta?.configured && (
        <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/5 px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex flex-col gap-0.5 min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>Private key stored securely (never exposed to clients)</span>
            </div>
            <div className="text-[11px] font-mono text-slate-600 dark:text-slate-300 truncate">
              Project: {meta.projectId} · Account: {meta.clientEmail}
            </div>
            <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 truncate">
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
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 text-[11px] font-bold cursor-pointer shrink-0 disabled:opacity-50"
          >
            <Trash2 className="w-3 h-3" />
            <span>{removing ? 'Removing...' : 'Remove Key'}</span>
          </button>
        </div>
      )}

      {/* Upload File or Paste JSON */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <label className="text-[11px] font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-amber-500" />
            <span>
              {target === 'secondary'
                ? 'Paste 2 — Secondary Service Account JSON (gen-lang-client-0944318272)'
                : 'Paste 1 — Primary Service Account JSON (swaribet)'}
            </span>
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
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 text-[11px] font-bold cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>
                {selectedFileName
                  ? `Replace (${selectedFileName})`
                  : target === 'secondary'
                  ? 'Upload 2 (.json File)'
                  : 'Upload 1 (.json File)'}
              </span>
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
          className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-[11px] font-mono text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500"
        />

        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="text-[10px] text-slate-500 dark:text-slate-400">
            Field is cleared immediately after upload. Protected with HTTP 403 block &amp; Apache{' '}
            <code className="font-mono">.htaccess</code> deny rule.
          </span>
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving || !jsonDraft.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 text-xs font-extrabold cursor-pointer"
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
              ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/25 text-rose-700 dark:text-rose-300'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* All 8 Firebase Environment & Secret Keys (Server-Only Save) */}
      <div
        role="group"
        aria-label="Save All Firebase Environment and Secret Keys"
        className="mt-2 pt-3 border-t border-slate-200 dark:border-slate-700/80 flex flex-col gap-3"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h5 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-emerald-500" />
              <span>Save All Firebase Environment &amp; Secret Keys</span>
            </h5>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Saved directly to your server&apos;s protected <span className="font-mono">private/</span> folder (never exposed to player browsers).
            </p>
          </div>
          {envFlags.updatedAtIso && (
            <span className="text-[10px] font-mono text-emerald-500 shrink-0">
              Updated {new Date(envFlags.updatedAtIso).toLocaleString()}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {(
            [
              { key: 'VITE_FIREBASE_VAPID_KEY', placeholder: 'Web Push public Key pair (B...)' },
              { key: 'FIREBASE_VAPID_KEY', placeholder: 'Web Push public Key pair (B...)' },
              { key: 'FIREBASE_PROJECT_ID', placeholder: 'swaribet' },
              { key: 'FIREBASE_DATABASE_ID', placeholder: 'ai-studio-swaribet-...' },
              { key: 'FIREBASE_SECONDARY_PROJECT_ID', placeholder: 'gen-lang-client-0944318272' },
              { key: 'FIREBASE_SECONDARY_DATABASE_ID', placeholder: 'ai-studio-8ca8d73f-...' },
            ] as const
          ).map((field) => {
            const val = envForm[field.key];
            return (
              <label key={field.key} className="flex flex-col gap-1 min-w-0">
                <span className="flex items-center justify-between gap-2 text-[10px] font-mono font-bold text-slate-600 dark:text-slate-300">
                  <span className="truncate">{field.key}</span>
                  <span className={val.trim() ? 'text-emerald-500' : 'text-slate-400'}>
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
                  className="w-full min-w-0 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-[11px] font-mono text-slate-900 dark:text-white"
                />
              </label>
            );
          })}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          <label className="flex flex-col gap-1 min-w-0">
            <span className="flex items-center justify-between gap-2 text-[10px] font-mono font-bold text-slate-600 dark:text-slate-300">
              <span className="truncate">FIREBASE_SERVICE_ACCOUNT_JSON</span>
              <span className={envFlags.primarySaSet ? 'text-emerald-500' : 'text-slate-400'}>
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
              className="w-full min-w-0 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-[11px] font-mono text-slate-900 dark:text-white"
            />
          </label>

          <label className="flex flex-col gap-1 min-w-0">
            <span className="flex items-center justify-between gap-2 text-[10px] font-mono font-bold text-slate-600 dark:text-slate-300">
              <span className="truncate">FIREBASE_SECONDARY_SERVICE_ACCOUNT_JSON</span>
              <span className={envFlags.secondarySaSet ? 'text-emerald-500' : 'text-slate-400'}>
                {envFlags.secondarySaSet ? 'Stored on server' : 'Not set'}
              </span>
            </span>
            <textarea
              rows={3}
              value={envForm.FIREBASE_SECONDARY_SERVICE_ACCOUNT_JSON}
              onChange={(e) =>
                setEnvForm((prev) => ({
                  ...prev,
                  FIREBASE_SECONDARY_SERVICE_ACCOUNT_JSON: e.target.value,
                }))
              }
              placeholder={
                envFlags.secondarySaSet
                  ? 'Leave blank to keep stored key, or paste new JSON to replace'
                  : 'Paste Secondary service-account JSON'
              }
              spellCheck={false}
              autoComplete="off"
              className="w-full min-w-0 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-[11px] font-mono text-slate-900 dark:text-white"
            />
          </label>
        </div>

        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => void handleSaveAllEnv()}
            disabled={envSaving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{envSaving ? 'Saving All Keys...' : 'Save All Firebase Keys'}</span>
          </button>
        </div>

        {envNotice && (
          <div
            className={`px-3 py-2 rounded-lg text-[11px] font-medium border ${
              envNotice.ok
                ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-300'
                : 'bg-rose-500/10 border-rose-500/25 text-rose-700 dark:text-rose-300'
            }`}
          >
            {envNotice.text}
          </div>
        )}
      </div>
    </div>
  );
};
