const STATIC_FRONTEND_ONLY_HOSTS = new Set([
  'swaribet.gt.tc',
  'www.swaribet.gt.tc',
]);

export function getConfiguredApiBaseUrl(): string {
  const raw = String(
    (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_API_BASE_URL || ''
  ).trim();
  if (!raw || /MY_APP_URL|your-backend|your-service|example\.invalid/i.test(raw)) {
    return '';
  }
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      const host = parsed.hostname.toLowerCase();
      if (STATIC_FRONTEND_ONLY_HOSTS.has(host)) {
        return '';
      }
      const cleanPath = parsed.pathname.replace(/\/+$/, '');
      return `${parsed.origin}${cleanPath === '/' ? '' : cleanPath}`;
    }
  } catch {
    // Ignore invalid VITE_API_BASE_URL
  }
  return '';
}

export function isExternalApiConfigured(): boolean {
  return Boolean(getConfiguredApiBaseUrl());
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
      errorText: `Backend API unreachable (HTTP ${res.status}): received HTML instead of JSON. Static hosting (InfinityFree) cannot execute Node.js APIs; configure VITE_API_BASE_URL to your Node.js backend.`,
    };
  }
  return {
    data: null,
    errorText: trimmed.slice(0, 180) || `HTTP ${res.status}`,
  };
}

let fetchBridgeInstalled = false;

function isApiPathname(pathname: string): boolean {
  return pathname.startsWith('/api/') || pathname === '/api' || pathname === '/health';
}

/**
 * Ensures any relative `fetch('/api/...')` call automatically resolves against `VITE_API_BASE_URL`
 * when the React frontend is served separately (e.g. InfinityFree at https://swaribet.gt.tc / https://swaribet.shop).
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
      if (
        input.startsWith('/api/') ||
        input === '/api' ||
        input === '/health' ||
        input.startsWith('/health?')
      ) {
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
