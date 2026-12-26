export type SportsBaseUrlSource =
  | 'explicit'
  | 'saved'
  | 'env_sports'
  | 'env_render'
  | 'env_app'
  | 'request_origin';

export interface ResolveSportsBaseUrlInput {
  explicitBaseUrl?: string;
  savedBaseUrl?: string;
  env?: Record<string, string | undefined>;
  requestOrigin?: string;
  isProduction?: boolean;
}

export type ResolveSportsBaseUrlResult =
  | {
      ok: true;
      baseUrl: string;
      source: SportsBaseUrlSource;
    }
  | {
      ok: false;
      error: string;
    };

export interface BuildFixturesUrlInput {
  baseUrl: string;
  endpointTemplate?: string;
  sport?: string;
  date?: string;
  limit?: number | string;
  status?: string;
}

export interface BuiltApiUrl {
  url: string;
  pathname: string;
  searchParams: Record<string, string>;
}

const DEFAULT_FIXTURES_TEMPLATE = '/api/v1/fixtures?sport={sport}&date={date}&limit=500';
const DEFAULT_LIVE_TEMPLATE = '/api/v1/{sport}/live';
const PLACEHOLDER_URL_RE = /MY_APP_URL|your-service|example\.invalid/i;

export function isDisallowedInternalHost(hostname: string): boolean {
  const h = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!h) return true;
  if (
    h === 'localhost' ||
    h === '0.0.0.0' ||
    h === '::' ||
    h === '::1' ||
    h.endsWith('.localhost') ||
    h.endsWith('.local') ||
    h.endsWith('.internal') ||
    h === 'metadata.google.internal'
  ) {
    return true;
  }
  if (/^127\./.test(h) || /^10\./.test(h) || /^169\.254\./.test(h) || /^192\.168\./.test(h)) {
    return true;
  }
  const m172 = h.match(/^172\.(\d{1,3})\./);
  if (m172 && Number(m172[1]) >= 16 && Number(m172[1]) <= 31) {
    return true;
  }
  const mCgnat = h.match(/^100\.(\d{1,3})\./);
  if (mCgnat && Number(mCgnat[1]) >= 64 && Number(mCgnat[1]) <= 127) {
    return true;
  }
  if (/^(fe80|fc00|fd[0-9a-f]{2}|::ffff:127\.|::ffff:10\.|::ffff:192\.168\.|::ffff:169\.254\.)/i.test(h)) {
    return true;
  }
  return false;
}

export function normalizeAbsoluteBaseUrl(
  rawUrl: string | undefined,
  options?: { allowHttpForOrigin?: boolean; allowInternalHost?: boolean }
): { ok: true; baseUrl: string } | { ok: false; error: string } {
  const trimmed = String(rawUrl || '').trim().slice(0, 400);
  if (!trimmed) {
    return { ok: false, error: 'Base URL is empty.' };
  }
  if (PLACEHOLDER_URL_RE.test(trimmed)) {
    return { ok: false, error: 'Base URL uses a placeholder value.' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      ok: false,
      error: `Invalid URL "${trimmed}". Must be an absolute URL including https://.`,
    };
  }

  const allowedProtocols = options?.allowHttpForOrigin ? ['https:', 'http:'] : ['https:'];
  if (!allowedProtocols.includes(parsed.protocol)) {
    return {
      ok: false,
      error: `API Base URL must use HTTPS (received ${parsed.protocol}).`,
    };
  }
  if (parsed.username || parsed.password) {
    return {
      ok: false,
      error: 'API Base URL must not contain embedded credentials.',
    };
  }
  if (!options?.allowInternalHost && isDisallowedInternalHost(parsed.hostname)) {
    return {
      ok: false,
      error: 'API Base URL cannot target private or local network addresses.',
    };
  }

  const cleanPath = parsed.pathname.replace(/\/+$/, '');
  const baseUrl = `${parsed.origin}${cleanPath === '/' ? '' : cleanPath}`;
  return { ok: true, baseUrl };
}

export function extractRequestOrigin(headers: {
  host?: string | string[];
  'x-forwarded-host'?: string | string[];
  'x-forwarded-proto'?: string | string[];
  protocol?: string;
}): string {
  const rawHost = String(
    Array.isArray(headers['x-forwarded-host'])
      ? headers['x-forwarded-host'][0]
      : headers['x-forwarded-host'] || headers.host || ''
  )
    .split(',')[0]
    .trim();
  if (!rawHost) return '';

  const rawProto = String(
    Array.isArray(headers['x-forwarded-proto'])
      ? headers['x-forwarded-proto'][0]
      : headers['x-forwarded-proto'] || headers.protocol || 'https'
  )
    .split(',')[0]
    .trim()
    .toLowerCase();

  const isLocal = isDisallowedInternalHost(rawHost.split(':')[0] || '');
  const proto = isLocal && rawProto === 'http' ? 'http' : 'https';
  try {
    const parsed = new URL(`${proto}://${rawHost}`);
    return parsed.origin;
  } catch {
    return '';
  }
}

export function resolveSportsApiBaseUrl(
  input: ResolveSportsBaseUrlInput
): ResolveSportsBaseUrlResult {
  const env = input.env || {};
  const explicit = String(input.explicitBaseUrl || '').trim();
  if (explicit) {
    const check = normalizeAbsoluteBaseUrl(explicit, {
      allowHttpForOrigin: false,
      allowInternalHost: false,
    });
    if (!check.ok) {
      return check;
    }
    return { ok: true, baseUrl: check.baseUrl, source: 'explicit' };
  }

  const saved = String(input.savedBaseUrl || '').trim();
  if (saved) {
    const check = normalizeAbsoluteBaseUrl(saved, {
      allowHttpForOrigin: false,
      allowInternalHost: false,
    });
    if (check.ok) {
      return { ok: true, baseUrl: check.baseUrl, source: 'saved' };
    }
  }

  const envSports = String(env.SPORTS_API_BASE_URL || '').trim();
  if (envSports && !PLACEHOLDER_URL_RE.test(envSports)) {
    const check = normalizeAbsoluteBaseUrl(envSports, {
      allowHttpForOrigin: env.NODE_ENV !== 'production',
      allowInternalHost: false,
    });
    if (check.ok) {
      return { ok: true, baseUrl: check.baseUrl, source: 'env_sports' };
    }
    return {
      ok: false,
      error: `Invalid SPORTS_API_BASE_URL environment variable: ${check.error}`,
    };
  }

  const envRender = String(env.RENDER_EXTERNAL_URL || '').trim();
  if (envRender && !PLACEHOLDER_URL_RE.test(envRender)) {
    const check = normalizeAbsoluteBaseUrl(envRender, {
      allowHttpForOrigin: false,
      allowInternalHost: false,
    });
    if (check.ok) {
      return { ok: true, baseUrl: check.baseUrl, source: 'env_render' };
    }
  }

  const envApp = String(env.APP_URL || '').trim();
  if (envApp && !PLACEHOLDER_URL_RE.test(envApp)) {
    const check = normalizeAbsoluteBaseUrl(envApp, {
      allowHttpForOrigin: env.NODE_ENV !== 'production',
      allowInternalHost: false,
    });
    if (check.ok) {
      return { ok: true, baseUrl: check.baseUrl, source: 'env_app' };
    }
  }

  const reqOrigin = String(input.requestOrigin || '').trim();
  if (reqOrigin) {
    const check = normalizeAbsoluteBaseUrl(reqOrigin, {
      allowHttpForOrigin: !input.isProduction,
      allowInternalHost: !input.isProduction,
    });
    if (check.ok) {
      return { ok: true, baseUrl: check.baseUrl, source: 'request_origin' };
    }
  }

  return {
    ok: false,
    error:
      'No valid Sports API base URL configured. Set SPORTS_API_BASE_URL or RENDER_EXTERNAL_URL in your Render environment variables, or provide an HTTPS Base URL.',
  };
}

export function clampFixturesLimit(rawLimit: unknown, fallback = 500): number {
  const n = Number(rawLimit);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.max(1, Math.min(1000, Math.floor(n)));
}

export function getNairobiDateString(offsetDays = 0, nowMs = Date.now()): string {
  const target = new Date(nowMs + offsetDays * 86_400_000);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Nairobi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(target);
}

export function normalizeFixturesDate(rawDate: unknown, nowMs = Date.now()): string {
  const candidate = String(rawDate || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(candidate)) {
    return candidate;
  }
  return getNairobiDateString(0, nowMs);
}

export function buildFixturesRequestUrl(input: BuildFixturesUrlInput): BuiltApiUrl {
  const baseCheck = normalizeAbsoluteBaseUrl(input.baseUrl, {
    allowHttpForOrigin: true,
    allowInternalHost: true,
  });
  if (!baseCheck.ok) {
    throw new Error(baseCheck.error);
  }

  const sport = String(input.sport || 'football')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '') || 'football';
  const date = normalizeFixturesDate(input.date);
  const limit = clampFixturesLimit(input.limit, 500);
  const status = String(input.status || '').trim().toLowerCase();

  const rawTemplate = String(input.endpointTemplate || DEFAULT_FIXTURES_TEMPLATE).trim() || DEFAULT_FIXTURES_TEMPLATE;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(rawTemplate) || rawTemplate.startsWith('//')) {
    throw new Error('Fixtures endpoint template must be a relative path (e.g. /api/v1/fixtures).');
  }

  const safePathWithLeadingSlash = rawTemplate.startsWith('/') ? rawTemplate : `/${rawTemplate}`;
  const [rawPathPart, rawQueryPart = ''] = safePathWithLeadingSlash.split('?');
  const resolvedPath = rawPathPart
    .replace(/\{sport\}/g, encodeURIComponent(sport))
    .replace(/\{date\}/g, encodeURIComponent(date));

  const parsedBase = new URL(baseCheck.baseUrl);
  const basePrefix = parsedBase.pathname.replace(/\/+$/, '');
  const fullPathname =
    basePrefix && !resolvedPath.startsWith(`${basePrefix}/`) && resolvedPath !== basePrefix
      ? `${basePrefix}${resolvedPath}`
      : resolvedPath;

  const finalUrl = new URL(fullPathname, parsedBase.origin);
  const params = new URLSearchParams(rawQueryPart);

  // Replace any {sport} / {date} template placeholders cleanly via URLSearchParams
  for (const [key, val] of Array.from(params.entries())) {
    if (val === '{sport}') {
      params.set(key, sport);
    } else if (val === '{date}') {
      params.set(key, date);
    } else if (val.includes('{sport}') || val.includes('{date}')) {
      params.set(
        key,
        val.replace(/\{sport\}/g, sport).replace(/\{date\}/g, date)
      );
    }
  }

  const isBuiltinFixturesPath = finalUrl.pathname.endsWith('/api/v1/fixtures');
  if (isBuiltinFixturesPath || params.has('sport')) {
    params.set('sport', sport);
  }
  if (isBuiltinFixturesPath || params.has('date')) {
    params.set('date', date);
  }
  if (isBuiltinFixturesPath || params.has('limit') || input.limit !== undefined) {
    params.set('limit', String(limit));
  }
  if (status && (status === 'upcoming' || status === 'live' || status === 'finished' || status === 'all')) {
    params.set('status', status);
  }

  finalUrl.search = params.toString();

  return {
    url: finalUrl.toString(),
    pathname: finalUrl.pathname,
    searchParams: Object.fromEntries(finalUrl.searchParams.entries()),
  };
}

export function buildLiveMatchesRequestUrl(input: {
  baseUrl: string;
  endpointTemplate?: string;
  sport?: string;
}): BuiltApiUrl {
  const baseCheck = normalizeAbsoluteBaseUrl(input.baseUrl, {
    allowHttpForOrigin: true,
    allowInternalHost: true,
  });
  if (!baseCheck.ok) {
    throw new Error(baseCheck.error);
  }

  const sport = String(input.sport || 'football')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '') || 'football';

  const rawTemplate = String(input.endpointTemplate || DEFAULT_LIVE_TEMPLATE).trim() || DEFAULT_LIVE_TEMPLATE;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(rawTemplate) || rawTemplate.startsWith('//')) {
    throw new Error('Live endpoint template must be a relative path.');
  }

  const safePathWithLeadingSlash = rawTemplate.startsWith('/') ? rawTemplate : `/${rawTemplate}`;
  const [rawPathPart, rawQueryPart = ''] = safePathWithLeadingSlash.split('?');
  const resolvedPath = rawPathPart.replace(/\{sport\}/g, encodeURIComponent(sport));

  const parsedBase = new URL(baseCheck.baseUrl);
  const basePrefix = parsedBase.pathname.replace(/\/+$/, '');
  const fullPathname =
    basePrefix && !resolvedPath.startsWith(`${basePrefix}/`) && resolvedPath !== basePrefix
      ? `${basePrefix}${resolvedPath}`
      : resolvedPath;

  const finalUrl = new URL(fullPathname, parsedBase.origin);
  const params = new URLSearchParams(rawQueryPart);
  for (const [key, val] of Array.from(params.entries())) {
    if (val.includes('{sport}')) {
      params.set(key, val.replace(/\{sport\}/g, sport));
    }
  }
  finalUrl.search = params.toString();

  return {
    url: finalUrl.toString(),
    pathname: finalUrl.pathname,
    searchParams: Object.fromEntries(finalUrl.searchParams.entries()),
  };
}

export function resolveAllowedCorsOrigin(input: {
  origin: string | undefined;
  env?: Record<string, string | undefined>;
  requestOrigin?: string;
  firebaseProjectId?: string;
}): string | null {
  const rawOrigin = String(input.origin || '').trim();
  if (!rawOrigin) return null;

  let parsedOrigin: URL;
  try {
    parsedOrigin = new URL(rawOrigin);
  } catch {
    return null;
  }
  if (parsedOrigin.protocol !== 'https:' && parsedOrigin.protocol !== 'http:') {
    return null;
  }
  const normalizedOrigin = parsedOrigin.origin;

  if (input.requestOrigin) {
    try {
      if (new URL(input.requestOrigin).origin === normalizedOrigin) {
        return normalizedOrigin;
      }
    } catch {
      // Ignore malformed request origin
    }
  }

  const env = input.env || {};
  const explicitList = String(env.CORS_ALLOWED_ORIGINS || '')
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);

  const candidateBases = [
    ...explicitList,
    String(env.RENDER_EXTERNAL_URL || '').trim(),
    String(env.APP_URL || '').trim(),
    String(env.SPORTS_API_BASE_URL || '').trim(),
  ].filter((v) => v && !PLACEHOLDER_URL_RE.test(v));

  for (const candidate of candidateBases) {
    try {
      if (new URL(candidate).origin === normalizedOrigin) {
        return normalizedOrigin;
      }
    } catch {
      // Ignore invalid origin candidate
    }
  }

  // Allow official SwariBet frontend origins (InfinityFree / custom domains)
  if (
    parsedOrigin.protocol === 'https:' &&
    (parsedOrigin.hostname === 'swaribet.gt.tc' ||
      parsedOrigin.hostname === 'www.swaribet.gt.tc' ||
      parsedOrigin.hostname === 'swaribet.shop' ||
      parsedOrigin.hostname === 'www.swaribet.shop' ||
      parsedOrigin.hostname === 'swari.shop' ||
      parsedOrigin.hostname === 'www.swari.shop')
  ) {
    return normalizedOrigin;
  }

  // Allow Firebase Hosting domains if FIREBASE_PROJECT_ID or primary projectId is configured
  const fbProject = String(input.firebaseProjectId || env.FIREBASE_PROJECT_ID || '').trim().toLowerCase();
  if (
    fbProject &&
    parsedOrigin.protocol === 'https:' &&
    (parsedOrigin.hostname === `${fbProject}.web.app` ||
      parsedOrigin.hostname === `${fbProject}.firebaseapp.com`)
  ) {
    return normalizedOrigin;
  }

  return null;
}

export function redactUrlForLogs(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    for (const key of Array.from(parsed.searchParams.keys())) {
      if (/(key|token|secret|auth|pass)/i.test(key)) {
        parsed.searchParams.set(key, '[REDACTED]');
      }
    }
    parsed.username = '';
    parsed.password = '';
    return parsed.toString();
  } catch {
    return '[invalid-url]';
  }
}
