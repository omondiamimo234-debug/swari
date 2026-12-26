import { buildApiUrl, readApiResponse } from './apiConfig';

export type FirebasePhpEndpoint =
  | 'env'
  | 'service-account'
  | 'test'
  | 'status'
  | 'diagnose';

export function buildFirebasePhpUrl(
  endpoint: FirebasePhpEndpoint,
  queryString?: string
): string {
  const path = `/api/admin/firebase/${endpoint}.php${
    queryString ? (queryString.startsWith('?') ? queryString : `?${queryString}`) : ''
  }`;
  if (typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}${path}`;
  }
  return path;
}

export interface FirebaseConfigApiResponse<T extends Record<string, unknown>> {
  ok: boolean;
  status: number;
  data: T | null;
  errorText: string;
  viaPhp: boolean;
}

/**
 * Calls InfinityFree same-origin PHP endpoints (`/api/admin/firebase/<endpoint>.php`)
 * without requiring a Node.js backend.
 *
 * When running inside local Node/Vite dev preview where `.php` is returned unexecuted
 * as raw `<?php` text, cleanly delegates to the Express `/api/admin/firebase/<endpoint>` route.
 */
export async function callFirebaseConfigApi<T extends Record<string, unknown>>(
  endpoint: FirebasePhpEndpoint,
  options: {
    method?: 'GET' | 'POST' | 'DELETE';
    token: string;
    body?: Record<string, unknown>;
    query?: string;
  }
): Promise<FirebaseConfigApiResponse<T>> {
  const method = options.method || 'GET';
  const phpUrl = buildFirebasePhpUrl(endpoint, options.query);
  const headers: Record<string, string> = {
    Authorization: `Bearer ${options.token}`,
    'X-Firebase-Auth': `Bearer ${options.token}`,
  };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(phpUrl, {
    method,
    cache: 'no-store',
    credentials: 'same-origin',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const rawText = await res.text().catch(() => '');
  const trimmed = rawText.trim();

  // Only inside Node/Vite dev server (not PHP hosting): raw `<?php` source is served as text.
  if (trimmed.startsWith('<?php') || trimmed.startsWith('<?=')) {
    const nodeMethod =
      endpoint === 'service-account' && options.body?.action === 'delete'
        ? 'DELETE'
        : method;
    const nodeQuery =
      nodeMethod === 'DELETE' && !options.query ? '?target=primary' : options.query || '';
    const nodePath = `/api/admin/firebase/${endpoint}${nodeQuery}`;
    const nodeRes = await fetch(buildApiUrl(nodePath), {
      method: nodeMethod,
      cache: 'no-store',
      headers,
      body:
        nodeMethod === 'GET' || nodeMethod === 'DELETE' || options.body === undefined
          ? undefined
          : JSON.stringify(options.body),
    });
    const nodeParsed = await readApiResponse<T>(nodeRes);
    return {
      ok: Boolean(nodeRes.ok && nodeParsed.data),
      status: nodeRes.status,
      data: nodeParsed.data,
      errorText: nodeParsed.errorText,
      viaPhp: false,
    };
  }

  if (!trimmed) {
    return {
      ok: false,
      status: res.status,
      data: null,
      errorText: `Empty response from PHP Firebase API (HTTP ${res.status}).`,
      viaPhp: true,
    };
  }

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed) as T;
      const errMsg = typeof parsed?.error === 'string' ? parsed.error : '';
      return {
        ok: Boolean(res.ok),
        status: res.status,
        data: parsed,
        errorText: errMsg || `Request failed (HTTP ${res.status}).`,
        viaPhp: true,
      };
    } catch {
      return {
        ok: false,
        status: res.status,
        data: null,
        errorText: `Malformed JSON from PHP Firebase API (HTTP ${res.status}).`,
        viaPhp: true,
      };
    }
  }

  if (trimmed.startsWith('<')) {
    return {
      ok: false,
      status: res.status,
      data: null,
      errorText: `PHP Firebase endpoint returned HTML instead of JSON (HTTP ${res.status}). Confirm api/admin/firebase/*.php is uploaded to InfinityFree htdocs/.`,
      viaPhp: true,
    };
  }

  return {
    ok: false,
    status: res.status,
    data: null,
    errorText: trimmed.slice(0, 180) || `HTTP ${res.status}`,
    viaPhp: true,
  };
}
