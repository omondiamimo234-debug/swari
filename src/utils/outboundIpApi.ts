import {
  buildApiUrl,
  isExternalApiConfigured,
  readApiResponse,
} from './apiConfig';

export interface OutboundIpDetectionResult {
  ok: boolean;
  ip: string;
  source: string;
  runtime: 'node_backend' | 'infinityfree_php' | 'blocked';
  outboundPermitted: boolean;
  requiresSeparateBackend: boolean;
  sharedHostingNotice?: string;
  checkedAtIso?: string;
  errorText: string;
}

export function isValidPublicIpLiteral(value: string): boolean {
  const clean = String(value || '').trim();
  if (!clean || clean.length > 64) return false;
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(clean);
  if (ipv4) {
    const octets = ipv4.slice(1).map(Number);
    if (octets.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return false;
    const [a, b] = octets;
    if (a === 0 || a === 10 || a === 127) return false;
    if (a === 169 && b === 254) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && b === 168) return false;
    if (a === 100 && b >= 64 && b <= 127) return false;
    if (a >= 224) return false;
    return true;
  }
  if (clean.includes(':') && /^[0-9a-fA-F:]+$/.test(clean)) {
    const lower = clean.toLowerCase();
    if (lower === '::' || lower === '::1') return false;
    if (lower.startsWith('fe80:') || lower.startsWith('fc') || lower.startsWith('fd')) {
      return false;
    }
    return true;
  }
  return false;
}

function buildPhpOutboundIpUrl(forceRefresh: boolean): string {
  const path = `/api/admin/integrations/outbound-ip.php${forceRefresh ? '?refresh=1' : ''}`;
  if (typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}${path}`;
  }
  return path;
}

async function fetchNodeOutboundIp(
  token: string,
  forceRefresh: boolean
): Promise<OutboundIpDetectionResult> {
  const nodeUrl = buildApiUrl(
    `/api/admin/integrations/outbound-ip${forceRefresh ? '?refresh=1' : ''}`
  );
  const res = await fetch(nodeUrl, {
    cache: 'no-store',
    headers: { Authorization: `Bearer ${token}` },
  });
  const parsed = await readApiResponse<{
    ok?: boolean;
    ip?: string;
    source?: string;
    runtime?: string;
    outboundPermitted?: boolean;
    requiresSeparateBackend?: boolean;
    checkedAtIso?: string;
    error?: string;
  }>(res);

  const rawIp = String(parsed.data?.ip || '').trim();
  const validIp = isValidPublicIpLiteral(rawIp) ? rawIp : '';

  if (res.ok && parsed.data?.ok && validIp) {
    return {
      ok: true,
      ip: validIp,
      source: String(parsed.data.source || 'ipify'),
      runtime: 'node_backend',
      outboundPermitted: true,
      requiresSeparateBackend: false,
      checkedAtIso: parsed.data.checkedAtIso,
      errorText: '',
    };
  }

  return {
    ok: false,
    ip: '',
    source: String(parsed.data?.source || 'blocked'),
    runtime: 'blocked',
    outboundPermitted: false,
    requiresSeparateBackend: Boolean(parsed.data?.requiresSeparateBackend),
    checkedAtIso: parsed.data?.checkedAtIso,
    errorText:
      parsed.data?.error ||
      parsed.errorText ||
      `Node.js outbound IP endpoint returned HTTP ${res.status}.`,
  };
}

/**
 * Detects the actual server outbound public IP:
 * - When an external Node.js backend URL (`VITE_API_BASE_URL` / Runtime Backend URL) is configured,
 *   queries the Node.js backend directly because SasaPay API calls originate from that server.
 * - Otherwise, queries InfinityFree's same-origin PHP endpoint `/api/admin/integrations/outbound-ip.php`.
 *   (Inside local Vite/Node dev preview where `.php` returns raw PHP source, falls back to Node.)
 */
export async function detectServerOutboundIpApi(
  token: string,
  forceRefresh = false
): Promise<OutboundIpDetectionResult> {
  if (!token) {
    return {
      ok: false,
      ip: '',
      source: 'unauthenticated',
      runtime: 'blocked',
      outboundPermitted: false,
      requiresSeparateBackend: false,
      errorText: 'Administrator Google Sign-In session is required to query server outbound IP.',
    };
  }

  if (isExternalApiConfigured()) {
    return fetchNodeOutboundIp(token, forceRefresh);
  }

  const phpUrl = buildPhpOutboundIpUrl(forceRefresh);
  const res = await fetch(phpUrl, {
    method: 'GET',
    cache: 'no-store',
    credentials: 'same-origin',
    headers: {
      Authorization: `Bearer ${token}`,
      'X-Firebase-Auth': `Bearer ${token}`,
    },
  });

  const rawText = await res.text().catch(() => '');
  const trimmed = rawText.trim();

  // Local Vite/Node dev preview serves `.php` as plain text source -> query local Express server
  if (trimmed.startsWith('<?php') || trimmed.startsWith('<?=')) {
    return fetchNodeOutboundIp(token, forceRefresh);
  }

  if (!trimmed) {
    return {
      ok: false,
      ip: '',
      source: 'empty_response',
      runtime: 'blocked',
      outboundPermitted: false,
      requiresSeparateBackend: true,
      errorText: `InfinityFree PHP outbound IP endpoint returned an empty response (HTTP ${res.status}). Confirm api/admin/integrations/outbound-ip.php is uploaded.`,
    };
  }

  if (trimmed.startsWith('<')) {
    return {
      ok: false,
      ip: '',
      source: 'html_response',
      runtime: 'blocked',
      outboundPermitted: false,
      requiresSeparateBackend: true,
      errorText: `Outbound IP PHP endpoint returned HTML instead of JSON (HTTP ${res.status}). Upload api/admin/integrations/outbound-ip.php to htdocs/ or configure a separate Node.js backend URL.`,
    };
  }

  let data: Record<string, unknown> | null = null;
  try {
    data = JSON.parse(trimmed) as Record<string, unknown>;
  } catch {
    return {
      ok: false,
      ip: '',
      source: 'invalid_json',
      runtime: 'blocked',
      outboundPermitted: false,
      requiresSeparateBackend: true,
      errorText: `InfinityFree PHP outbound IP endpoint returned malformed JSON (HTTP ${res.status}).`,
    };
  }

  const rawIp = typeof data.ip === 'string' ? data.ip.trim() : '';
  const validIp = isValidPublicIpLiteral(rawIp) ? rawIp : '';

  if (res.ok && data.ok === true && validIp) {
    return {
      ok: true,
      ip: validIp,
      source: typeof data.source === 'string' ? data.source : 'ipify',
      runtime: 'infinityfree_php',
      outboundPermitted: true,
      requiresSeparateBackend: false,
      sharedHostingNotice:
        typeof data.sharedHostingNotice === 'string' ? data.sharedHostingNotice : undefined,
      checkedAtIso: typeof data.checkedAtIso === 'string' ? data.checkedAtIso : undefined,
      errorText: '',
    };
  }

  return {
    ok: false,
    ip: '',
    source: typeof data.source === 'string' ? data.source : 'blocked',
    runtime: 'blocked',
    outboundPermitted: false,
    requiresSeparateBackend: Boolean(data.requiresSeparateBackend ?? true),
    checkedAtIso: typeof data.checkedAtIso === 'string' ? data.checkedAtIso : undefined,
    errorText:
      (typeof data.error === 'string' && data.error) ||
      `Outbound server IP detection failed (HTTP ${res.status}). A separate Node.js backend with a stable outbound IP is required for SasaPay.`,
  };
}
