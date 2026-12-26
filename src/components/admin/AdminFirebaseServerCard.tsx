import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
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
import firebaseAppletConfig from '../../../firebase-applet-config.json';
import {
  buildApiUrl,
  readApiResponse,
  subscribeApiBaseUrlChange,
} from '../../utils/apiConfig';
import { callFirebaseConfigApi } from '../../utils/firebaseConfigApi';

interface FreeExternalDbStatus {
  turso: { configured: boolean; host: string; tokenSet: boolean };
  neon: { configured: boolean; host: string };
  mongodb?: { configured: boolean; host: string; dbName: string; uriSet: boolean };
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

interface FirebaseConnectivityResult {
  ok: boolean;
  checkedAtIso: string;
  storageBackend: 'neon' | 'local' | 'php_file';
  storageLocation?: string;
  storageLabel: string;
  webConfig: {
    ok: boolean;
    missingRequired: string[];
    optionalUnused: string[];
    projectId: string;
    authDomain: string;
    firestoreDatabaseId: string;
  };
  authLookup: {
    ok: boolean;
    status: number;
    message: string;
  };
  neonPersistence: {
    configured: boolean;
    ok: boolean;
    hasSavedRow: boolean;
    message: string;
  };
  firestoreAdmin: {
    status: string;
    latencyMs: number;
    credentialSource: string;
    message?: string;
  };
}

interface AdminFirebaseServerCardProps {
  defaultProjectId: string;
  onStatusUpdated?: () => void;
}

const INITIAL_ENV_FORM = {
  FIREBASE_API_KEY: '',
  FIREBASE_AUTH_DOMAIN: '',
  FIREBASE_PROJECT_ID: '',
  FIREBASE_DATABASE_URL: '',
  FIREBASE_STORAGE_BUCKET: '',
  FIREBASE_MESSAGING_SENDER_ID: '',
  FIREBASE_APP_ID: '',
  FIREBASE_MEASUREMENT_ID: '',
  FIREBASE_DATABASE_ID: '',
  VITE_FIREBASE_VAPID_KEY: '',
  FIREBASE_VAPID_KEY: '',
  FIREBASE_SERVICE_ACCOUNT_JSON: '',
};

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
  const [envTesting, setEnvTesting] = useState(false);
  const [envNotice, setEnvNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [envLoadError, setEnvLoadError] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<FirebaseConnectivityResult | null>(null);
  const [envForm, setEnvForm] = useState(INITIAL_ENV_FORM);
  const [envFlags, setEnvFlags] = useState({
    primarySaSet: false,
    storageBackend: 'php_file' as 'neon' | 'local' | 'php_file',
    storageLabel: 'Protected PHP server storage',
    updatedBy: '',
    updatedAtIso: '',
  });
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [freeDbStatus, setFreeDbStatus] = useState<FreeExternalDbStatus | null>(null);
  const [freeDbForm, setFreeDbForm] = useState({
    tursoUrl: '',
    tursoAuthToken: '',
    neonDatabaseUrl: '',
    mongoUri: '',
  });
  const [freeDbBusy, setFreeDbBusy] = useState(false);
  const [freeDbNotice, setFreeDbNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const meta = primaryMeta;

  const applyServerEnvToState = useCallback(
    (
      e: Record<string, unknown>,
      storageBackend?: 'neon' | 'local' | 'php_file',
      storageLabel?: string
    ) => {
      const hasSaved = Boolean(e.updatedAtIso);
      const resolvedBackend: 'neon' | 'local' | 'php_file' =
        storageBackend ||
        (e.storageBackend === 'neon'
          ? 'neon'
          : e.storageBackend === 'php_file'
            ? 'php_file'
            : 'local');
      setEnvForm((prev) => ({
        ...prev,
        FIREBASE_API_KEY: String(e.FIREBASE_API_KEY || (!hasSaved ? firebaseAppletConfig.apiKey || '' : '')),
        FIREBASE_AUTH_DOMAIN: String(
          e.FIREBASE_AUTH_DOMAIN || firebaseAppletConfig.authDomain || ''
        ),
        FIREBASE_PROJECT_ID: String(
          e.FIREBASE_PROJECT_ID || firebaseAppletConfig.projectId || ''
        ),
        FIREBASE_DATABASE_URL: String(e.FIREBASE_DATABASE_URL || ''),
        FIREBASE_STORAGE_BUCKET: String(
          e.FIREBASE_STORAGE_BUCKET || (!hasSaved ? firebaseAppletConfig.storageBucket || '' : '')
        ),
        FIREBASE_MESSAGING_SENDER_ID: String(
          e.FIREBASE_MESSAGING_SENDER_ID || firebaseAppletConfig.messagingSenderId || ''
        ),
        FIREBASE_APP_ID: String(e.FIREBASE_APP_ID || firebaseAppletConfig.appId || ''),
        FIREBASE_MEASUREMENT_ID: String(e.FIREBASE_MEASUREMENT_ID || ''),
        FIREBASE_DATABASE_ID: String(
          e.FIREBASE_DATABASE_ID || firebaseAppletConfig.firestoreDatabaseId || ''
        ),
        VITE_FIREBASE_VAPID_KEY: String(e.VITE_FIREBASE_VAPID_KEY || ''),
        FIREBASE_VAPID_KEY: String(e.FIREBASE_VAPID_KEY || ''),
      }));
      setEnvFlags({
        primarySaSet: Boolean(e.FIREBASE_SERVICE_ACCOUNT_JSON_SET),
        storageBackend: resolvedBackend,
        storageLabel:
          storageLabel ||
          String(
            e.storageLabel ||
              (resolvedBackend === 'php_file'
                ? 'Protected PHP server storage'
                : 'Server private storage')
          ),
        updatedBy: String(e.updatedBy || ''),
        updatedAtIso: String(e.updatedAtIso || ''),
      });
    },
    []
  );

  const fetchMeta = useCallback(async () => {
    if (!auth.currentUser) return;
    setLoading(true);
    setEnvLoadError(null);
    try {
      const token = await auth.currentUser.getIdToken();
      const [saRes, envRes, freeDbRes] = await Promise.allSettled([
        callFirebaseConfigApi<Record<string, unknown>>('service-account', {
          method: 'GET',
          token,
        }),
        callFirebaseConfigApi<Record<string, unknown>>('env', {
          method: 'GET',
          token,
        }),
        fetch(buildApiUrl('/api/admin/free-db/status'), {
          cache: 'no-store',
          headers: { Authorization: `Bearer ${token}` },
        }),
      ]);

      if (saRes.status === 'fulfilled' && saRes.value.ok && saRes.value.data?.ok && saRes.value.data.serviceAccount) {
        setPrimaryMeta(saRes.value.data.serviceAccount as ServiceAccountMetadata);
      }

      if (envRes.status === 'fulfilled') {
        const resVal = envRes.value;
        if (resVal.ok && resVal.data?.ok && resVal.data.env) {
          const backendType: 'neon' | 'local' | 'php_file' =
            resVal.data.storageBackend === 'neon'
              ? 'neon'
              : resVal.data.storageBackend === 'php_file'
                ? 'php_file'
                : 'local';
          applyServerEnvToState(
            resVal.data.env as Record<string, unknown>,
            backendType,
            typeof resVal.data.storageLabel === 'string' ? resVal.data.storageLabel : undefined
          );
        } else {
          setEnvLoadError(resVal.errorText);
        }
      } else {
        setEnvLoadError('Could not reach Firebase PHP configuration endpoint.');
      }

      if (freeDbRes.status === 'fulfilled' && freeDbRes.value.ok) {
        const parsed = await readApiResponse<Record<string, unknown>>(freeDbRes.value);
        if (parsed.data?.ok && parsed.data.status) {
          setFreeDbStatus(parsed.data.status as FreeExternalDbStatus);
        }
      }
    } catch (err) {
      setEnvLoadError(
        err instanceof Error ? err.message : 'Network error loading Firebase configuration.'
      );
    } finally {
      setLoading(false);
    }
  }, [applyServerEnvToState]);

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
      if (freeDbForm.mongoUri.trim()) payload.mongoUri = freeDbForm.mongoUri.trim();

      const res = await fetch(buildApiUrl('/api/admin/free-db/config'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const parsed = await readApiResponse<Record<string, unknown>>(res);
      if (!res.ok || !parsed.data?.ok) {
        setFreeDbNotice({ ok: false, text: parsed.errorText || 'Failed to save free database credentials.' });
        return;
      }
      setFreeDbStatus(parsed.data.status as FreeExternalDbStatus);
      setFreeDbForm({
        tursoUrl: '',
        tursoAuthToken: '',
        neonDatabaseUrl: '',
        mongoUri: '',
      });
      setFreeDbNotice({
        ok: true,
        text: `Saved backup database settings (${(parsed.data.status as FreeExternalDbStatus)?.activeCount ?? 0} active DBs).`,
      });
      await fetchMeta();
    } catch {
      setFreeDbNotice({ ok: false, text: 'Network error while saving free DB settings.' });
    } finally {
      setFreeDbBusy(false);
    }
  };

  const handleTestFreeDb = async (provider: 'turso' | 'neon' | 'mongodb') => {
    if (!auth.currentUser) return;
    setFreeDbBusy(true);
    setFreeDbNotice(null);
    try {
      const token = await auth.currentUser.getIdToken();
      const res = await fetch(buildApiUrl('/api/admin/free-db/test'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ provider }),
      });
      const parsed = await readApiResponse<Record<string, unknown>>(res);
      setFreeDbNotice({
        ok: Boolean(res.ok && parsed.data?.ok),
        text:
          (typeof parsed.data?.message === 'string' ? parsed.data.message : '') ||
          parsed.errorText ||
          `Could not verify ${provider}.`,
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
      const res = await fetch(buildApiUrl('/api/admin/free-db/sync-now'), {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const parsed = await readApiResponse<Record<string, unknown>>(res);
      setFreeDbNotice({
        ok: Boolean(res.ok && parsed.data?.ok),
        text:
          (typeof parsed.data?.message === 'string' ? parsed.data.message : '') ||
          parsed.errorText ||
          'Could not run multi-DB sync.',
      });
    } catch {
      setFreeDbNotice({ ok: false, text: 'Network error during multi-DB sync.' });
    } finally {
      setFreeDbBusy(false);
    }
  };

  const handleDisconnectFreeDb = async (provider: 'turso' | 'neon' | 'mongodb') => {
    if (!auth.currentUser) return;
    setFreeDbBusy(true);
    setFreeDbNotice(null);
    try {
      const token = await auth.currentUser.getIdToken();
      const res = await fetch(buildApiUrl(`/api/admin/free-db/${provider}`), {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const parsed = await readApiResponse<Record<string, unknown>>(res);
      if (res.ok && parsed.data?.ok) {
        setFreeDbStatus(parsed.data.status as FreeExternalDbStatus);
        setFreeDbNotice({ ok: true, text: `Disconnected ${provider} backup mirror.` });
      } else {
        setFreeDbNotice({ ok: false, text: parsed.errorText || `Failed to disconnect ${provider}.` });
      }
    } catch {
      setFreeDbNotice({ ok: false, text: `Failed to disconnect ${provider}.` });
    } finally {
      setFreeDbBusy(false);
    }
  };

  const handleSaveAllEnv = async () => {
    if (!auth.currentUser) {
      setEnvNotice({ ok: false, text: 'Sign in with an administrator Google account before saving.' });
      return;
    }
    setEnvSaving(true);
    setEnvNotice(null);
    setEnvLoadError(null);
    try {
      const sendPost = async (forceRefresh: boolean) => {
        const token = await auth.currentUser!.getIdToken(forceRefresh);
        const payload: Record<string, string> = {
          FIREBASE_API_KEY: envForm.FIREBASE_API_KEY.trim(),
          FIREBASE_AUTH_DOMAIN: envForm.FIREBASE_AUTH_DOMAIN.trim(),
          FIREBASE_PROJECT_ID: envForm.FIREBASE_PROJECT_ID.trim(),
          FIREBASE_DATABASE_URL: envForm.FIREBASE_DATABASE_URL.trim(),
          FIREBASE_STORAGE_BUCKET: envForm.FIREBASE_STORAGE_BUCKET.trim(),
          FIREBASE_MESSAGING_SENDER_ID: envForm.FIREBASE_MESSAGING_SENDER_ID.trim(),
          FIREBASE_APP_ID: envForm.FIREBASE_APP_ID.trim(),
          FIREBASE_MEASUREMENT_ID: envForm.FIREBASE_MEASUREMENT_ID.trim(),
          FIREBASE_DATABASE_ID: envForm.FIREBASE_DATABASE_ID.trim(),
          VITE_FIREBASE_VAPID_KEY: envForm.VITE_FIREBASE_VAPID_KEY.trim(),
          FIREBASE_VAPID_KEY: envForm.FIREBASE_VAPID_KEY.trim(),
        };
        if (envForm.FIREBASE_SERVICE_ACCOUNT_JSON.trim()) {
          payload.FIREBASE_SERVICE_ACCOUNT_JSON = envForm.FIREBASE_SERVICE_ACCOUNT_JSON.trim();
        }
        return callFirebaseConfigApi<Record<string, unknown>>('env', {
          method: 'POST',
          token,
          body: payload,
        });
      };

      let result = await sendPost(false);
      if (result.status === 401) {
        result = await sendPost(true);
      }
      const data = result.data;
      if (!result.ok || !data || data.ok !== true) {
        setEnvNotice({
          ok: false,
          text: result.errorText || 'Failed to save Firebase environment keys.',
        });
        return;
      }

      if (data.serviceAccount) {
        setPrimaryMeta(data.serviceAccount as ServiceAccountMetadata);
      }
      const backendType: 'neon' | 'local' | 'php_file' =
        data.storageBackend === 'neon'
          ? 'neon'
          : data.storageBackend === 'php_file'
            ? 'php_file'
            : 'local';
      if (data.env && typeof data.env === 'object') {
        applyServerEnvToState(
          data.env as Record<string, unknown>,
          backendType,
          typeof data.storageLabel === 'string' ? data.storageLabel : undefined
        );
      }
      setEnvForm((prev) => ({
        ...prev,
        FIREBASE_SERVICE_ACCOUNT_JSON: '',
      }));

      const storageDesc = String(data.storageLabel || 'protected server storage');
      setEnvNotice({
        ok: true,
        text: `Firebase configuration saved to ${storageDesc} (private JSON credentials are never echoed to browsers).`,
      });
      onStatusUpdated?.();
    } catch (err) {
      setEnvNotice({
        ok: false,
        text:
          err instanceof Error
            ? `Network error while saving Firebase settings: ${err.message}`
            : 'Network error while saving Firebase settings.',
      });
    } finally {
      setEnvSaving(false);
    }
  };

  const handleTestFirebaseConnection = async () => {
    if (!auth.currentUser) {
      setEnvNotice({ ok: false, text: 'Sign in with an administrator Google account first.' });
      return;
    }
    setEnvTesting(true);
    setEnvNotice(null);
    try {
      const token = await auth.currentUser.getIdToken();
      const resp = await callFirebaseConfigApi<Record<string, unknown>>('test', {
        method: 'POST',
        token,
      });
      if (resp.data && typeof resp.data.checkedAtIso === 'string') {
        const result = resp.data as unknown as FirebaseConnectivityResult;
        setTestResult(result);
        setEnvNotice({
          ok: Boolean(resp.ok && result.ok),
          text: result.ok
            ? `Firebase connectivity verified (${result.storageLabel}).`
            : result.authLookup?.message ||
              (result.webConfig?.missingRequired?.length
                ? `Missing required fields: ${result.webConfig.missingRequired.join(', ')}`
                : 'Firebase connectivity check reported an issue—review details below.'),
        });
      } else {
        setEnvNotice({ ok: false, text: resp.errorText });
      }
    } catch (err) {
      setEnvNotice({
        ok: false,
        text: err instanceof Error ? err.message : 'Network error testing Firebase connectivity.',
      });
    } finally {
      setEnvTesting(false);
    }
  };

  useEffect(() => {
    void fetchMeta();
    return subscribeApiBaseUrlChange(() => {
      void fetchMeta();
    });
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
      const resp = await callFirebaseConfigApi<Record<string, unknown>>('service-account', {
        method: 'POST',
        token,
        body: { target: 'primary', serviceAccountJson: trimmed },
      });
      const data = resp.data;
      if (!resp.ok || !data?.ok) {
        setNotice({ ok: false, text: resp.errorText || 'Could not save Firebase service-account JSON.' });
        return;
      }
      if (data.serviceAccount) setPrimaryMeta(data.serviceAccount as ServiceAccountMetadata);
      setJsonDraft('');
      setSelectedFileName('');
      const primaryInfo = data.primary as { status?: string; message?: string } | undefined;
      const targetOk = primaryInfo?.status === 'ok';
      const savedMeta = data.serviceAccount as ServiceAccountMetadata | undefined;
      setNotice({
        ok: true,
        text: targetOk
          ? `Saved primary key for project "${savedMeta?.projectId}" to ${savedMeta?.storageLabel || 'protected storage'} and verified Firestore access (status: ok).`
          : `Saved primary key for project "${savedMeta?.projectId}" to ${savedMeta?.storageLabel || 'protected storage'}. ${primaryInfo?.message || 'Check IAM role (Cloud Datastore User) if REST check shows pending.'}`,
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
      const resp = await callFirebaseConfigApi<Record<string, unknown>>('service-account', {
        method: 'POST',
        token,
        body: { action: 'delete', target: 'primary' },
      });
      if (resp.ok && resp.data?.ok) {
        if (resp.data.serviceAccount) setPrimaryMeta(resp.data.serviceAccount as ServiceAccountMetadata);
        setNotice({ ok: true, text: 'Removed stored primary service-account JSON from protected server storage.' });
        onStatusUpdated?.();
      } else {
        setNotice({ ok: false, text: resp.errorText || 'Could not remove stored key.' });
      }
    } catch {
      setNotice({ ok: false, text: 'Network error while removing key.' });
    } finally {
      setRemoving(false);
    }
  };

  const displayProject = envForm.FIREBASE_PROJECT_ID || meta?.projectId || defaultProjectId;

  const webConfigFields = [
    {
      key: 'FIREBASE_API_KEY' as const,
      label: 'Firebase API Key (FIREBASE_API_KEY)',
      placeholder: 'AIzaSy...',
      optional: false,
    },
    {
      key: 'FIREBASE_AUTH_DOMAIN' as const,
      label: 'Auth Domain (FIREBASE_AUTH_DOMAIN)',
      placeholder: 'your-project.firebaseapp.com',
      optional: false,
    },
    {
      key: 'FIREBASE_PROJECT_ID' as const,
      label: 'Project ID (FIREBASE_PROJECT_ID)',
      placeholder: 'gen-lang-client-...',
      optional: false,
    },
    {
      key: 'FIREBASE_DATABASE_URL' as const,
      label: 'Database URL (FIREBASE_DATABASE_URL)',
      placeholder: 'Optional — https://your-project-default-rtdb.firebaseio.com',
      optional: true,
    },
    {
      key: 'FIREBASE_STORAGE_BUCKET' as const,
      label: 'Storage Bucket (FIREBASE_STORAGE_BUCKET)',
      placeholder: 'Optional — leave blank if Firebase Storage is unused',
      optional: true,
    },
    {
      key: 'FIREBASE_MESSAGING_SENDER_ID' as const,
      label: 'Messaging Sender ID (FIREBASE_MESSAGING_SENDER_ID)',
      placeholder: '1007381340996',
      optional: false,
    },
    {
      key: 'FIREBASE_APP_ID' as const,
      label: 'App ID (FIREBASE_APP_ID)',
      placeholder: '1:1007381340996:web:...',
      optional: false,
    },
    {
      key: 'FIREBASE_MEASUREMENT_ID' as const,
      label: 'Measurement ID (FIREBASE_MEASUREMENT_ID)',
      placeholder: 'Optional — G-XXXXXXXXXX',
      optional: true,
    },
    {
      key: 'FIREBASE_DATABASE_ID' as const,
      label: 'Firestore Database ID (FIREBASE_DATABASE_ID)',
      placeholder: '(default) or ai-studio-...',
      optional: false,
    },
    {
      key: 'VITE_FIREBASE_VAPID_KEY' as const,
      label: 'Web Push VAPID Key (VITE_FIREBASE_VAPID_KEY)',
      placeholder: 'Optional — Web Push public Key pair (B...)',
      optional: true,
    },
    {
      key: 'FIREBASE_VAPID_KEY' as const,
      label: 'Server VAPID Key (FIREBASE_VAPID_KEY)',
      placeholder: 'Optional — Web Push public Key pair (B...)',
      optional: true,
    },
  ];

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
                  : 'Web Config Only'}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-[#AAB6C8] mt-1 leading-relaxed">
              Manage Firebase web settings and optional Admin SDK service-account JSON for project{' '}
              <span className="font-mono font-semibold text-slate-700 dark:text-white">
                {displayProject || 'your-project-id'}
              </span>
              . Private keys are encrypted server-side and never sent to customer browsers.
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
              Storage: {meta.storageLabel}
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
            <span>Primary Service Account JSON (Server-Only Optional)</span>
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
          rows={4}
          spellCheck={false}
          autoComplete="off"
          placeholder={
            '{\n  "type": "service_account",\n  "project_id": "...",\n  "private_key_id": "...",\n  "private_key": "-----BEGIN PRIVATE KEY-----\\n...\\n-----END PRIVATE KEY-----\\n",\n  "client_email": "firebase-adminsdk-...@...iam.gserviceaccount.com"\n}'
          }
          className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] text-[11px] font-mono text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-[#64748B] focus:outline-none focus:border-[#A3F500]"
        />

        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="text-[10px] text-slate-500 dark:text-[#AAB6C8]">
            {envFlags.storageBackend === 'php_file'
              ? 'Stored on InfinityFree PHP server in protected storage (outside web root if supported, or .htaccess + PHP exit-guarded private/ folder). Neon PostgreSQL is not required.'
              : envFlags.storageBackend === 'neon'
              ? 'AES-256-GCM encrypted in Neon PostgreSQL when configured, plus HTTP-blocked private/ storage.'
              : 'Stored in server-only protected storage (private keys are never sent to browsers).'}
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

      {/* Firebase Web Configuration & Environment Keys */}
      <div
        role="group"
        aria-label="Save All Firebase Environment and Secret Keys"
        className="mt-2 pt-3 border-t border-slate-200 dark:border-[#30445F] flex flex-col gap-3"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h5 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-[#A3F500]" />
              <span>Firebase Environment &amp; Web App Configuration</span>
            </h5>
            <p className="text-[11px] text-slate-500 dark:text-[#AAB6C8]">
              Storage target:{' '}
              <span className="font-mono font-semibold text-slate-700 dark:text-white">
                {envFlags.storageLabel}
              </span>
              . Leave Storage Bucket or Database URL blank if unused.
            </p>
          </div>
          {envFlags.updatedAtIso && (
            <span className="text-[10px] font-mono text-[#22C55E] shrink-0">
              Saved {new Date(envFlags.updatedAtIso).toLocaleString()}
              {envFlags.updatedBy ? ` · ${envFlags.updatedBy}` : ''}
            </span>
          )}
        </div>

        {envLoadError && (
          <div className="px-3 py-2 rounded-lg text-[11px] font-medium border bg-[#EF4444]/10 border-[#EF4444]/30 text-[#EF4444]">
            {envLoadError}
            <span className="block mt-1 text-slate-700 dark:text-[#AAB6C8]">
              Tip: Confirm the InfinityFree PHP files in{' '}
              <code className="font-mono">api/admin/firebase/*.php</code> and{' '}
              <code className="font-mono">private/</code> are uploaded to your <code className="font-mono">htdocs/</code> directory.
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {webConfigFields.map((field) => {
            const val = envForm[field.key];
            return (
              <label key={field.key} className="flex flex-col gap-1 min-w-0">
                <span className="flex items-center justify-between gap-2 text-[10px] font-mono font-bold text-slate-600 dark:text-[#AAB6C8]">
                  <span className="truncate">{field.label}</span>
                  <span
                    className={
                      val.trim()
                        ? 'text-[#22C55E]'
                        : field.optional
                        ? 'text-[#64748B]'
                        : 'text-[#FFB020]'
                    }
                  >
                    {val.trim() ? 'Set' : field.optional ? 'Optional' : 'Required'}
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
            <span className="truncate">FIREBASE_SERVICE_ACCOUNT_JSON (Private Server Credential — Never Sent to Browsers)</span>
            <span className={envFlags.primarySaSet ? 'text-[#22C55E]' : 'text-[#64748B]'}>
              {envFlags.primarySaSet ? 'Stored on server' : 'Optional'}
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
                ? 'Leave blank to keep existing stored private key, or paste new service-account JSON to replace'
                : 'Optional — paste Primary service-account JSON'
            }
            spellCheck={false}
            autoComplete="off"
            className="w-full min-w-0 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] text-[11px] font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#A3F500]"
          />
        </label>

        <div className="flex items-center justify-end gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => void handleTestFirebaseConnection()}
            disabled={envTesting || envSaving}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#00B8FF]/40 bg-[#00B8FF]/10 hover:bg-[#00B8FF]/20 disabled:opacity-50 text-[#00B8FF] text-xs font-bold cursor-pointer"
          >
            <Activity className={`w-3.5 h-3.5 ${envTesting ? 'animate-pulse' : ''}`} />
            <span>{envTesting ? 'Testing Connection...' : 'Test Firebase Connection'}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleSaveAllEnv()}
            disabled={envSaving || envTesting}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#A3F500] hover:bg-[#b5ff1a] disabled:opacity-50 text-[#071426] text-xs font-extrabold cursor-pointer"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{envSaving ? 'Saving Firebase Settings...' : 'Save All Firebase Keys'}</span>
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

        {testResult && (
          <div className="rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] p-3 text-[11px] font-mono flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-slate-900 dark:text-white">
                Firebase Connection Verification ({new Date(testResult.checkedAtIso).toLocaleTimeString()})
              </span>
              <span className={testResult.ok ? 'text-[#22C55E] font-bold' : 'text-[#EF4444] font-bold'}>
                {testResult.ok ? 'PASSED' : 'ATTENTION'}
              </span>
            </div>
            <div className={testResult.webConfig.ok ? 'text-[#22C55E]' : 'text-[#EF4444]'}>
              Web Config: {testResult.webConfig.ok ? 'All required keys set' : `Missing: ${testResult.webConfig.missingRequired.join(', ')}`}
              {testResult.webConfig.optionalUnused.length > 0
                ? ` (Optional unused: ${testResult.webConfig.optionalUnused.join(', ')})`
                : ''}
            </div>
            <div className={testResult.authLookup.ok ? 'text-[#22C55E]' : 'text-[#EF4444]'}>
              Auth API: {testResult.authLookup.message}
            </div>
            <div className={testResult.neonPersistence.ok ? 'text-[#22C55E]' : 'text-[#FFB020]'}>
              {testResult.storageBackend === 'php_file' ? 'PHP Server Storage' : 'Neon PostgreSQL'}: {testResult.neonPersistence.message}
            </div>
            <div className="text-slate-600 dark:text-[#AAB6C8]">
              {testResult.storageBackend === 'php_file' ? 'Firestore REST Check' : 'Firestore Admin SDK'}: {testResult.firestoreAdmin.status} ({testResult.firestoreAdmin.latencyMs}ms ·{' '}
              {testResult.firestoreAdmin.credentialSource})
              {testResult.firestoreAdmin.message ? ` — ${testResult.firestoreAdmin.message}` : ''}
            </div>
          </div>
        )}
      </div>

      {/* Multi-Database Free Cloud Backups (Turso 5GB, Neon 1-20GB) */}
      <div className="mt-2 pt-3 border-t border-slate-200 dark:border-[#30445F] flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h5 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Database className="w-3.5 h-3.5 text-[#00B8FF]" />
              <span>Free Cloud Backup Databases (Zero-Error HTTPS Mirrors)</span>
            </h5>
            <p className="text-[11px] text-slate-500 dark:text-[#AAB6C8]">
              Connect Neon PostgreSQL (primary SQL store) and optional backup mirrors over HTTPS.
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
                Neon Postgres (Primary SQL)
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
              Uses Neon Serverless HTTP (<code className="font-mono">/sql</code>) &amp; TLS pooling for durable SQL storage.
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

          {/* MongoDB / Firestore MongoDB-Compatibility API */}
          <div className="md:col-span-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#071426] p-3 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-slate-900 dark:text-white">
                MongoDB / Firestore Enterprise Mongo API (TLS :443)
              </span>
              <span className={`text-[10px] font-mono ${freeDbStatus?.mongodb?.configured ? 'text-[#22C55E]' : 'text-[#64748B]'}`}>
                {freeDbStatus?.mongodb?.configured
                  ? `Connected (${freeDbStatus.mongodb.host} · ${freeDbStatus.mongodb.dbName})`
                  : 'Optional'}
              </span>
            </div>
            <input
              type="password"
              value={freeDbForm.mongoUri}
              onChange={(e) => setFreeDbForm((p) => ({ ...p, mongoUri: e.target.value }))}
              placeholder={
                freeDbStatus?.mongodb?.configured
                  ? 'Connection stored (paste mongodb:// URI to replace)'
                  : 'mongodb://USER:PASS@....firestore.goog:443/ai-studio-...?loadBalanced=true&tls=true&authMechanism=SCRAM-SHA-256&retryWrites=false'
              }
              autoComplete="off"
              className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#14243A] text-[11px] font-mono text-slate-900 dark:text-white"
            />
            <div className="text-[10px] text-slate-500 dark:text-[#AAB6C8]">
              Works with Firestore Enterprise MongoDB compatibility (<code className="font-mono">:443</code> TLS) or MongoDB Atlas. Stored server-side only.
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={freeDbBusy || !freeDbStatus?.mongodb?.configured}
                onClick={() => void handleTestFreeDb('mongodb')}
                className="px-2.5 py-1 rounded bg-[#00B8FF]/15 text-[#00B8FF] text-[10px] font-bold disabled:opacity-40 cursor-pointer"
              >
                Test MongoDB
              </button>
              {freeDbStatus?.mongodb?.configured && (
                <button
                  type="button"
                  disabled={freeDbBusy}
                  onClick={() => void handleDisconnectFreeDb('mongodb')}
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
