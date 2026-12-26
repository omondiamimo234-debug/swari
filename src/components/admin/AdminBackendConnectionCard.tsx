import React, { useEffect, useState } from 'react';
import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  Activity,
  CheckCircle2,
  Globe,
  Link2,
  Server,
  Trash2,
  XCircle,
} from 'lucide-react';
import { auth, db, isDegradableFirestoreError } from '../../firebase';
import {
  BackendHealthCheckResult,
  getBuildTimeApiBaseUrl,
  getConfiguredApiBaseUrl,
  getRuntimeApiBaseUrl,
  normalizeValidApiBaseUrl,
  setRuntimeApiBaseUrl,
  subscribeApiBaseUrlChange,
  testBackendHealthUrl,
} from '../../utils/apiConfig';

interface AdminBackendConnectionCardProps {
  onBackendConnected?: (nextUrl: string) => void;
}

export const AdminBackendConnectionCard: React.FC<AdminBackendConnectionCardProps> = ({
  onBackendConnected,
}) => {
  const [urlInput, setUrlInput] = useState<string>(
    () => getRuntimeApiBaseUrl() || getBuildTimeApiBaseUrl() || ''
  );
  const [savedRuntimeUrl, setSavedRuntimeUrl] = useState<string>(() => getRuntimeApiBaseUrl());
  const [buildTimeUrl] = useState<string>(() => getBuildTimeApiBaseUrl());
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [healthResult, setHealthResult] = useState<BackendHealthCheckResult | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    const unsubChange = subscribeApiBaseUrlChange(() => {
      const rt = getRuntimeApiBaseUrl();
      setSavedRuntimeUrl(rt);
      if (rt) {
        setUrlInput((prev) => prev || rt);
      }
    });

    const unsubDoc = onSnapshot(
      doc(db, 'backendConfig', 'public'),
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data() as { apiBaseUrl?: string; updatedAtIso?: string; updatedBy?: string };
        const remote = typeof data.apiBaseUrl === 'string' ? normalizeValidApiBaseUrl(data.apiBaseUrl) : '';
        if (remote) {
          setSavedRuntimeUrl(remote);
          setUrlInput((prev) => prev || remote);
        }
      },
      (err) => {
        if (!isDegradableFirestoreError(err)) {
          console.warn('[AdminBackendConnectionCard] Firestore listener warning:', err);
        }
      }
    );

    return () => {
      unsubChange();
      unsubDoc();
    };
  }, []);

  const currentOrigin =
    typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '';
  const isInfinityFreeHost =
    typeof window !== 'undefined' &&
    /swaribet\.(shop|gt\.tc)$/i.test(window.location.hostname || '');
  const activeUrl = savedRuntimeUrl || buildTimeUrl;

  const handleTestHealth = async () => {
    const candidate = urlInput.trim();
    if (!candidate) {
      setNotice({
        ok: false,
        text: 'Enter your deployed Node.js backend HTTPS URL first (for example https://api.yourdomain.com).',
      });
      return;
    }
    setTesting(true);
    setNotice(null);
    const result = await testBackendHealthUrl(candidate);
    setHealthResult(result);
    setTesting(false);
    if (result.ok) {
      setUrlInput(result.normalizedBaseUrl);
      setNotice({
        ok: true,
        text: `Backend reachable (${result.latencyMs}ms)${
          result.neonConnected
            ? ' · Neon PostgreSQL connected'
            : result.neonConfigured
              ? ' · Neon configured'
              : ''
        }. Click "Save Backend URL" to connect the whole site.`,
      });
    } else {
      setNotice({
        ok: false,
        text: result.error || 'Could not verify backend /health endpoint.',
      });
    }
  };

  const handleSaveBackendUrl = async () => {
    if (!auth.currentUser) {
      setNotice({ ok: false, text: 'Sign in with your administrator Google account first.' });
      return;
    }
    const candidate = urlInput.trim();
    const normalized = normalizeValidApiBaseUrl(candidate, { allowLocalhostHttp: true });
    if (!normalized) {
      setNotice({
        ok: false,
        text: 'Enter a valid HTTPS backend URL (InfinityFree static domains like swaribet.gt.tc cannot run Node.js).',
      });
      return;
    }
    const parsed = new URL(normalized);
    if (
      parsed.protocol !== 'https:' &&
      parsed.hostname !== 'localhost' &&
      parsed.hostname !== '127.0.0.1'
    ) {
      setNotice({
        ok: false,
        text: 'Backend URL must start with https:// so all browsers and Firestore security rules accept it.',
      });
      return;
    }
    if (currentOrigin && normalized === currentOrigin && isInfinityFreeHost) {
      setNotice({
        ok: false,
        text: `${currentOrigin} is static InfinityFree frontend hosting and returns HTML 404 for /api/* routes. Enter your external Node.js Express server URL instead.`,
      });
      return;
    }

    setSaving(true);
    setNotice(null);
    try {
      const check = await testBackendHealthUrl(normalized);
      setHealthResult(check);
      if (!check.ok) {
        setNotice({
          ok: false,
          text:
            check.error ||
            'Backend /health check failed. Fix backend URL or CORS before saving.',
        });
        return;
      }

      setRuntimeApiBaseUrl(normalized);
      setSavedRuntimeUrl(normalized);
      setUrlInput(normalized);

      let syncedToFirestore = false;
      let firestoreSyncNote = '';
      if (parsed.protocol === 'https:') {
        try {
          await setDoc(doc(db, 'backendConfig', 'public'), {
            apiBaseUrl: normalized,
            updatedBy: auth.currentUser.email || auth.currentUser.uid,
            updatedAtIso: new Date().toISOString(),
            updatedAt: serverTimestamp(),
          });
          syncedToFirestore = true;
        } catch (fsErr) {
          const fsMsg = fsErr instanceof Error ? fsErr.message : String(fsErr || '');
          firestoreSyncNote = /permission/i.test(fsMsg)
            ? ' (Publish updated firestore.rules in Firebase Console so other visitors also receive this URL automatically.)'
            : ` (Firestore sync pending: ${fsMsg})`;
        }
      }

      setNotice({
        ok: true,
        text:
          parsed.protocol === 'https:'
            ? syncedToFirestore
              ? `Backend URL saved to browser + Firestore (${normalized}). All Firebase key saves, Neon SQL, SasaPay, and API calls now route live across swaribet.shop & swaribet.gt.tc without rebuilding.`
              : `Backend URL active in this Admin browser (${normalized}). All Firebase, Neon, and SasaPay saves here now work immediately!${firestoreSyncNote}`
            : `Local backend URL active (${normalized}) in this browser.`,
      });
      onBackendConnected?.(normalized);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save backend URL.';
      setNotice({ ok: false, text: msg });
    } finally {
      setSaving(false);
    }
  };

  const handleClearBackendUrl = async () => {
    setClearing(true);
    setNotice(null);
    try {
      if (auth.currentUser) {
        await setDoc(doc(db, 'backendConfig', 'public'), {
          apiBaseUrl: '',
          updatedBy: auth.currentUser.email || auth.currentUser.uid,
          updatedAtIso: new Date().toISOString(),
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
      setRuntimeApiBaseUrl('');
      setSavedRuntimeUrl('');
      setHealthResult(null);
      setUrlInput(buildTimeUrl || '');
      setNotice({
        ok: true,
        text: buildTimeUrl
          ? `Cleared Admin override; reverted to build-time VITE_API_BASE_URL (${buildTimeUrl}).`
          : 'Cleared saved Backend URL override.',
      });
      onBackendConnected?.(buildTimeUrl || '');
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-5 flex flex-col gap-3.5">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#A3F500]/15 text-[#A3F500] flex items-center justify-center shrink-0 mt-0.5">
            <Server className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Backend API Server Connection (InfinityFree Live Bridge)
              </h3>
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                  activeUrl
                    ? 'bg-[#22C55E]/15 text-[#22C55E]'
                    : 'bg-[#FFB020]/15 text-[#FFB020]'
                }`}
              >
                {savedRuntimeUrl
                  ? 'Connected · Admin Saved'
                  : buildTimeUrl
                    ? 'Connected · Build Env'
                    : 'Backend URL Required'}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-[#AAB6C8] mt-1 leading-relaxed">
              InfinityFree serves the static frontend cleanly, while Node.js (<code className="font-mono">server.ts</code>) and Neon PostgreSQL run on your external Node host.
              Save your Node.js Backend HTTPS URL once here to sync it live to all visitors and unlock every Firebase, Neon, and SasaPay save in the Admin Area without rebuilding on GitHub.
            </p>
          </div>
        </div>

        <div className="text-[11px] font-mono text-slate-500 dark:text-[#AAB6C8] shrink-0">
          Active: <span className="text-slate-900 dark:text-white font-semibold">{getConfiguredApiBaseUrl() || 'Not Configured'}</span>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <Globe className="w-4 h-4 text-slate-400 dark:text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="url"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="https://your-node-backend-domain.com"
            spellCheck={false}
            autoComplete="off"
            className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-xs font-mono text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-[#64748B] focus:outline-none focus:border-[#A3F500]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleTestHealth()}
            disabled={testing || saving || !urlInput.trim()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[#00B8FF]/40 bg-[#00B8FF]/10 hover:bg-[#00B8FF]/20 disabled:opacity-50 text-[#00B8FF] text-xs font-bold cursor-pointer"
          >
            <Activity className={`w-3.5 h-3.5 ${testing ? 'animate-pulse' : ''}`} />
            <span>{testing ? 'Testing /health...' : 'Test /health'}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleSaveBackendUrl()}
            disabled={saving || testing || !urlInput.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#A3F500] hover:bg-[#b5ff1a] disabled:opacity-50 text-[#071426] text-xs font-extrabold cursor-pointer"
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>{saving ? 'Verifying & Saving...' : 'Save Backend URL'}</span>
          </button>

          {savedRuntimeUrl && (
            <button
              type="button"
              onClick={() => void handleClearBackendUrl()}
              disabled={clearing || saving}
              title="Clear saved backend URL"
              className="inline-flex items-center gap-1 px-3 py-2.5 rounded-xl border border-[#EF4444]/30 bg-[#EF4444]/10 hover:bg-[#EF4444]/20 disabled:opacity-50 text-[#EF4444] text-xs font-bold cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{clearing ? 'Clearing...' : 'Clear'}</span>
            </button>
          )}
        </div>
      </div>

      {notice && (
        <div
          className={`px-3 py-2 rounded-lg text-[11px] font-medium border flex items-start gap-2 ${
            notice.ok
              ? 'bg-[#22C55E]/10 border-[#22C55E]/30 text-[#22C55E]'
              : 'bg-[#EF4444]/10 border-[#EF4444]/30 text-[#EF4444]'
          }`}
        >
          {notice.ok ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {healthResult && (
        <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] p-3 text-[11px] font-mono flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-3">
            <span className={healthResult.ok ? 'text-[#22C55E] font-bold' : 'text-[#EF4444] font-bold'}>
              GET /health: HTTP {healthResult.statusCode || 'ERR'} · {healthResult.latencyMs}ms
            </span>
            {healthResult.service && (
              <span className="text-slate-600 dark:text-[#AAB6C8]">
                Service: {healthResult.service}
              </span>
            )}
            {typeof healthResult.neonConnected === 'boolean' && (
              <span
                className={
                  healthResult.neonConnected
                    ? 'text-[#22C55E]'
                    : healthResult.neonConfigured
                      ? 'text-[#FFB020]'
                      : 'text-slate-500 dark:text-[#AAB6C8]'
                }
              >
                Neon PostgreSQL:{' '}
                {healthResult.neonConnected
                  ? 'Connected'
                  : healthResult.neonConfigured
                    ? `Configured (${healthResult.neonError || 'unreachable'})`
                    : 'Not Set Yet'}
              </span>
            )}
          </div>
          <span className="text-[10px] text-slate-500 dark:text-[#64748B]">
            Secret-free endpoint · Only URL stored in Firestore
          </span>
        </div>
      )}
    </div>
  );
};
