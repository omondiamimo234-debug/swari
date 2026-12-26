const STATIC_FRONTEND_ONLY_HOSTS = new Set([
  'swaribet.gt.tc',
  'www.swaribet.gt.tc',
]);

export const RUNTIME_API_URL_STORAGE_KEY = 'swaribet_runtime_api_base_url';

let runtimeApiBaseUrlMemory: string | null = null;
const apiBaseUrlListeners = new Set<(nextBaseUrl: string) => void>();

export function normalizeValidApiBaseUrl(
  raw: string,
  options?: { allowLocalhostHttp?: boolean }
): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed || /MY_APP_URL|your-backend|your-service|example\.invalid/i.test(trimmed)) {
    return '';
  }
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (STATIC_FRONTEND_ONLY_HOSTS.has(host)) {
      return '';
    }
    const isLocalhost = host === 'localhost' || host === '127.0.0.1';
    const allowHttp = options?.allowLocalhostHttp === false ? false : true;
    const isAllowedProto =
      parsed.protocol === 'https:' ||
      (parsed.protocol === 'http:' && (allowHttp || isLocalhost));
    if (!isAllowedProto) {
      return '';
    }
    const cleanPath = parsed.pathname.replace(/\/+$/, '');
    return `${parsed.origin}${cleanPath === '/' ? '' : cleanPath}`;
  } catch {
    return '';
  }
}

export function getBuildTimeApiBaseUrl(): string {
  const raw = String(
    (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_API_BASE_URL || ''
  ).trim();
  return normalizeValidApiBaseUrl(raw);
}

export function getRuntimeApiBaseUrl(): string {
  if (runtimeApiBaseUrlMemory !== null) {
    return runtimeApiBaseUrlMemory;
  }
  if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
    try {
      const stored = window.localStorage.getItem(RUNTIME_API_URL_STORAGE_KEY) || '';
      const normalized = normalizeValidApiBaseUrl(stored);
      runtimeApiBaseUrlMemory = normalized;
      return normalized;
    } catch {
      // Ignore storage restrictions
    }
  }
  return '';
}

export function getConfiguredApiBaseUrl(): string {
  return getRuntimeApiBaseUrl() || getBuildTimeApiBaseUrl();
}

export function setRuntimeApiBaseUrl(rawUrl: string): string {
  const prevEffective = getConfiguredApiBaseUrl();
  const normalized = normalizeValidApiBaseUrl(rawUrl);
  runtimeApiBaseUrlMemory = normalized;
  if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
    try {
      if (normalized) {
        window.localStorage.setItem(RUNTIME_API_URL_STORAGE_KEY, normalized);
      } else {
        window.localStorage.removeItem(RUNTIME_API_URL_STORAGE_KEY);
      }
    } catch {
      // Ignore storage restrictions
    }
  }
  const nextEffective = getConfiguredApiBaseUrl();
  if (nextEffective !== prevEffective) {
    for (const listener of apiBaseUrlListeners) {
      try {
        listener(nextEffective);
      } catch {
        // Ignore subscriber errors
      }
    }
  }
  return normalized;
}

export function subscribeApiBaseUrlChange(
  listener: (nextBaseUrl: string) => void
): () => void {
  apiBaseUrlListeners.add(listener);
  return () => {
    apiBaseUrlListeners.delete(listener);
  };
}

export function isExternalApiConfigured(): boolean {
  return Boolean(getConfiguredApiBaseUrl());
}

export interface BackendHealthCheckResult {
  ok: boolean;
  testedUrl: string;
  normalizedBaseUrl: string;
  statusCode: number;
  service?: string;
  database?: string;
  neonConfigured?: boolean;
  neonConnected?: boolean;
  neonError?: string;
  latencyMs: number;
  error?: string;
}

export async function testBackendHealthUrl(rawUrl: string): Promise<BackendHealthCheckResult> {
  const startedAt = Date.now();
  const normalized = normalizeValidApiBaseUrl(rawUrl, { allowLocalhostHttp: true });
  if (!normalized) {
    return {
      ok: false,
      testedUrl: String(rawUrl || '').trim(),
      normalizedBaseUrl: '',
      statusCode: 0,
      latencyMs: 0,
      error:
        'Enter a valid HTTPS Node.js backend URL (for example https://api.yourdomain.com). Static InfinityFree domains (swaribet.gt.tc) cannot run Node.js.',
    };
  }

  const parsed = new URL(normalized);
  const host = parsed.hostname.toLowerCase();
  if (parsed.protocol === 'http:' && host !== 'localhost' && host !== '127.0.0.1') {
    return {
      ok: false,
      testedUrl: `${normalized}/health`,
      normalizedBaseUrl: '',
      statusCode: 0,
      latencyMs: 0,
      error: 'Production backend URLs must use HTTPS (https://...).',
    };
  }

  const testedUrl = `${normalized}/health?_t=${Date.now()}`;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeout = controller ? setTimeout(() => controller.abort(), 12_000) : null;

  try {
    const res = await fetch(testedUrl, {
      cache: 'no-store',
      mode: 'cors',
      signal: controller?.signal,
    });
    const latencyMs = Math.max(1, Date.now() - startedAt);
    const parsedBody = await readApiResponse<{
      ok?: boolean;
      status?: string;
      service?: string;
      database?: string;
      neon?: {
        configured?: boolean;
        connected?: boolean;
        error?: string;
      };
      neonConfigured?: boolean;
      neonConnected?: boolean;
      error?: string;
    }>(res);

    const json = parsedBody.data;
    if (!json || (!res.ok && !json.service)) {
      return {
        ok: false,
        testedUrl,
        normalizedBaseUrl: normalized,
        statusCode: res.status,
        latencyMs,
        error:
          parsedBody.errorText ||
          `Backend health endpoint failed (HTTP ${res.status}). Ensure this points to your Express server, not static InfinityFree hosting.`,
      };
    }

    const neonConfigured = Boolean(json.neon?.configured ?? json.neonConfigured);
    const neonConnected = Boolean(json.neon?.connected ?? json.neonConnected);
    const neonError = typeof json.neon?.error === 'string' ? json.neon.error : undefined;

    return {
      ok: Boolean(res.ok && (json.ok === true || json.status === 'ok')),
      testedUrl,
      normalizedBaseUrl: normalized,
      statusCode: res.status,
      service: typeof json.service === 'string' ? json.service : 'swaribet-api',
      database: typeof json.database === 'string' ? json.database : undefined,
      neonConfigured,
      neonConnected,
      neonError,
      latencyMs,
      error: res.ok
        ? undefined
        : json.error || `Backend health check returned status "${json.status || res.status}".`,
    };
  } catch (err) {
    const latencyMs = Math.max(1, Date.now() - startedAt);
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      testedUrl,
      normalizedBaseUrl: normalized,
      statusCode: 0,
      latencyMs,
      error: isAbort
        ? 'Timed out after 12s trying to reach /health on that backend server.'
        : err instanceof Error
          ? `Could not connect to backend (${err.message}). Verify DNS, HTTPS, and CORS headers.`
          : 'Could not connect to backend server.',
    };
  } finally {
    if (timeout !== null) {
      clearTimeout(timeout);
    }
  }
}

function readPublicApiBaseUrl(): string {
  const configured = getConfiguredApiBaseUrl();
  if (configured) {
    return configured;
  }
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }
  return '';
}

export function buildApiUrl(
  path: string,
  queryParams?: Record<string, string | number | boolean | undefined>
): string {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  const baseOrigin = readPublicApiBaseUrl();

  if (!baseOrigin) {
    if (!queryParams) return cleanPath;
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(queryParams)) {
      if (v !== undefined && v !== null && String(v) !== '') {
        params.set(k, String(v));
      }
    }
    const qs = params.toString();
    return qs ? `${cleanPath}?${qs}` : cleanPath;
  }

  const baseForResolve = baseOrigin.endsWith('/') ? baseOrigin : `${baseOrigin}/`;
  const url = new URL(cleanPath.replace(/^\/+/, ''), baseForResolve);
  if (queryParams) {
    for (const [k, v] of Object.entries(queryParams)) {
      if (v !== undefined && v !== null && String(v) !== '') {
        url.searchParams.set(k, String(v));
      }
    }
  }
  return url.toString();
}

export async function readApiResponse<T extends Record<string, unknown>>(
  res: Response
): Promise<{ data: T | null; errorText: string }> {
  const raw = await res.text().catch(() => '');
  const trimmed = raw.trim();
  if (!trimmed) {
    return {
      data: null,
      errorText: `Empty server response (HTTP ${res.status}).`,
    };
  }
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed) as T;
      const errMsg = typeof parsed?.error === 'string' ? parsed.error : '';
      return {
        data: parsed,
        errorText: errMsg || `Request failed (HTTP ${res.status}).`,
      };
    } catch {
      return {
        data: null,
        errorText: `Malformed JSON response from server (HTTP ${res.status}).`,
      };
    }
  }
  if (trimmed.startsWith('<')) {
    return {
      data: null,
      errorText: `Backend API unreachable (HTTP ${res.status}): received HTML instead of JSON. Static hosting (InfinityFree) cannot execute Node.js APIs; configure your Node.js Backend URL above or set VITE_API_BASE_URL.`,
    };
  }
  return {
    data: null,
    errorText: trimmed.slice(0, 180) || `HTTP ${res.status}`,
  };
}

let fetchBridgeInstalled = false;

function isApiPathname(pathname: string): boolean {
  if (pathname.endsWith('.php')) {
    return false;
  }
  return pathname.startsWith('/api/') || pathname === '/api' || pathname === '/health';
}

/**
 * Ensures any relative `fetch('/api/...')` call automatically resolves against the active
 * Node.js backend base URL (saved in Admin Area / Firestore or build-time `VITE_API_BASE_URL`)
 * when the React frontend is served statically on InfinityFree (`https://swaribet.shop` / `https://swaribet.gt.tc`).
 * Same-origin `.php` scripts (such as InfinityFree PHP Firebase config endpoints) remain on `window.location.origin`.
 */
export function installGlobalApiFetchBridge(): void {
  if (fetchBridgeInstalled || typeof window === 'undefined' || typeof window.fetch !== 'function') {
    return;
  }
  fetchBridgeInstalled = true;
  const nativeFetch = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const apiBase = getConfiguredApiBaseUrl();
    if (!apiBase) {
      return nativeFetch(input, init);
    }
    if (typeof input === 'string') {
      const pathOnly = input.split('?')[0];
      if (!pathOnly.endsWith('.php') && isApiPathname(pathOnly)) {
        return nativeFetch(buildApiUrl(input), init);
      }
      return nativeFetch(input, init);
    }
    if (input instanceof URL) {
      if (input.origin === window.location.origin && isApiPathname(input.pathname)) {
        return nativeFetch(buildApiUrl(`${input.pathname}${input.search}`), init);
      }
      return nativeFetch(input, init);
    }
    if (typeof Request !== 'undefined' && input instanceof Request) {
      try {
        const parsed = new URL(input.url);
        if (parsed.origin === window.location.origin && isApiPathname(parsed.pathname)) {
          const rewrittenUrl = buildApiUrl(`${parsed.pathname}${parsed.search}`);
          const nextMode = input.mode === 'same-origin' ? 'cors' : input.mode;
          const redirected = new Request(rewrittenUrl, {
            method: input.method,
            headers: input.headers,
            body: input.method === 'GET' || input.method === 'HEAD' ? undefined : input.body,
            mode: nextMode,
            credentials: input.credentials,
            cache: input.cache,
            redirect: input.redirect,
            referrer: input.referrer,
            signal: input.signal,
          });
          return nativeFetch(redirected, init);
        }
      } catch {
        // Ignore URL parsing errors and pass through
      }
    }
    return nativeFetch(input, init);
  };
}
