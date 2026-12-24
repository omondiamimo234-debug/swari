function readPublicApiBaseUrl(): string {
  const raw = String(
    (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_API_BASE_URL || ''
  ).trim();
  if (raw) {
    try {
      const parsed = new URL(raw);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.origin;
      }
    } catch {
      // Ignore invalid VITE_API_BASE_URL and fall back to browser origin
    }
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

  const url = new URL(cleanPath, baseOrigin);
  if (queryParams) {
    for (const [k, v] of Object.entries(queryParams)) {
      if (v !== undefined && v !== null && String(v) !== '') {
        url.searchParams.set(k, String(v));
      }
    }
  }
  return url.toString();
}
