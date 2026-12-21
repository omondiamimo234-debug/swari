import crypto from 'crypto';

export interface AstroPayDepositInitResult {
  ok: boolean;
  depositId?: string;
  url?: string;
  status?: string;
  raw?: Record<string, unknown>;
  error?: string;
  httpStatus?: number;
}

export interface AstroPayCashoutInitResult {
  ok: boolean;
  cashoutId?: string;
  status?: string;
  raw?: Record<string, unknown>;
  error?: string;
  httpStatus?: number;
}

export interface AstroPayStatusResult {
  ok: boolean;
  status?: string;
  amount?: number;
  currency?: string;
  raw?: Record<string, unknown>;
  error?: string;
}

export interface ParsedAstroPayCallback {
  merchantRef: string;
  providerRef: string;
  statusRaw: string;
  statusNormalized: 'approved' | 'pending' | 'failed';
  amount?: number;
  currency?: string;
  raw: Record<string, unknown>;
}

export function resolveAstroPayBaseUrl(
  configuredUrl: string | undefined,
  env: 'sandbox' | 'production'
): string {
  const clean = String(configuredUrl || '').trim().replace(/\/+$/, '');
  if (clean && clean.startsWith('https://')) {
    return clean;
  }
  return env === 'production'
    ? 'https://onetouch-api.astropay.com'
    : 'https://onetouch-api-sandbox.astropay.com';
}

export function signAstroPayBody(rawBody: string | Buffer, secretKey: string): string {
  return crypto
    .createHmac('sha256', String(secretKey || '').trim())
    .update(rawBody)
    .digest('hex');
}

export function verifyAstroPayWebhookSignature(params: {
  rawPayload: Buffer;
  signatureHeader: string;
  secretKey: string;
}): { valid: boolean; rejected: boolean } {
  const secret = String(params.secretKey || '').trim();
  const provided = String(params.signatureHeader || '').trim().toLowerCase();
  if (!secret) {
    // Reject unsigned callbacks when no signing secret is configured in production
    return { valid: false, rejected: false };
  }
  if (!provided) {
    return { valid: false, rejected: true };
  }
  const expected = signAstroPayBody(params.rawPayload, secret).toLowerCase();
  try {
    const a = Buffer.from(provided, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length !== b.length) return { valid: false, rejected: true };
    const matched = crypto.timingSafeEqual(a, b);
    return { valid: matched, rejected: !matched };
  } catch {
    return { valid: false, rejected: true };
  }
}

export function normalizeAstroPayStatus(rawStatus: unknown): 'approved' | 'pending' | 'failed' {
  const upper = String(rawStatus || '').trim().toUpperCase();
  if (
    upper === 'APPROVED' ||
    upper === 'COMPLETED' ||
    upper === 'PAID' ||
    upper === 'SUCCESS' ||
    upper === 'SUCCESSFUL'
  ) {
    return 'approved';
  }
  if (
    upper === 'CANCELLED' ||
    upper === 'CANCELED' ||
    upper === 'REJECTED' ||
    upper === 'FAILED' ||
    upper === 'EXPIRED' ||
    upper === 'ERROR'
  ) {
    return 'failed';
  }
  return 'pending';
}

export function parseAstroPayCallbackPayload(input: unknown): ParsedAstroPayCallback {
  const raw =
    input && typeof input === 'object' ? (input as Record<string, unknown>) : {};
  const merchantRef = String(
    raw.merchant_deposit_id ||
      raw.merchant_cashout_id ||
      raw.partner_deposit_id ||
      raw.external_id ||
      ''
  ).trim();
  const providerRef = String(
    raw.deposit_external_id ||
      raw.cashout_external_id ||
      raw.deposit_id ||
      raw.cashout_id ||
      raw.id ||
      ''
  ).trim();
  const statusRaw = String(raw.status || raw.state || '').trim().toUpperCase();
  const parsedAmount = Number(raw.amount);
  const currency = String(raw.currency || '').trim().toUpperCase() || undefined;
  return {
    merchantRef,
    providerRef,
    statusRaw,
    statusNormalized: normalizeAstroPayStatus(statusRaw),
    amount: Number.isFinite(parsedAmount) && parsedAmount > 0 ? parsedAmount : undefined,
    currency,
    raw,
  };
}

export async function initAstroPayDeposit(params: {
  baseUrl: string;
  apiKey: string;
  secretKey: string;
  depositPath?: string;
  amount: number;
  currency: string;
  country: string;
  merchantDepositId: string;
  merchantUserId: string;
  callbackUrl: string;
  redirectUrl: string;
  description?: string;
}): Promise<AstroPayDepositInitResult> {
  const endpointPath =
    params.depositPath && params.depositPath.startsWith('/')
      ? params.depositPath
      : '/merchant/v1/deposit/init';
  const payload = {
    amount: Number(params.amount.toFixed(2)),
    currency: String(params.currency || 'USD').toUpperCase().slice(0, 3),
    country: String(params.country || 'KE').toUpperCase().slice(0, 2),
    merchant_deposit_id: params.merchantDepositId,
    callback_url: params.callbackUrl,
    redirect_url: params.redirectUrl,
    description: (params.description || 'SWARI SHOP').slice(0, 64),
    user: {
      merchant_user_id: params.merchantUserId,
    },
  };
  const bodyStr = JSON.stringify(payload);
  const signature = signAstroPayBody(bodyStr, params.secretKey);
  try {
    const resp = await fetch(`${params.baseUrl}${endpointPath}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'Merchant-Gateway-Api-Key': params.apiKey,
        Signature: signature,
      },
      body: bodyStr,
      signal: AbortSignal.timeout(15000),
    });
    const json = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
    const checkoutUrl = String(
      json.url || json.payment_url || json.redirect_url || json.checkout_url || ''
    ).trim();
    const depositId = String(
      json.deposit_external_id || json.deposit_id || json.id || params.merchantDepositId
    ).trim();
    if (!resp.ok || !checkoutUrl) {
      const errMsg = String(
        json.description ||
          json.message ||
          json.error ||
          `AstroPay could not start deposit (HTTP ${resp.status}).`
      );
      return { ok: false, error: errMsg, httpStatus: resp.status, raw: json };
    }
    return {
      ok: true,
      depositId,
      url: checkoutUrl,
      status: String(json.status || 'PENDING').toUpperCase(),
      raw: json,
      httpStatus: resp.status,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'AstroPay connection failed.',
    };
  }
}

export async function initAstroPayCashout(params: {
  baseUrl: string;
  apiKey: string;
  secretKey: string;
  withdrawPath?: string;
  amount: number;
  currency: string;
  country: string;
  merchantCashoutId: string;
  merchantUserId: string;
  callbackUrl: string;
  phone?: string;
}): Promise<AstroPayCashoutInitResult> {
  const endpointPath =
    params.withdrawPath && params.withdrawPath.startsWith('/')
      ? params.withdrawPath
      : '/merchant/v2/cashout/init';
  const payload = {
    amount: Number(params.amount.toFixed(2)),
    currency: String(params.currency || 'USD').toUpperCase().slice(0, 3),
    country: String(params.country || 'KE').toUpperCase().slice(0, 2),
    merchant_cashout_id: params.merchantCashoutId,
    callback_url: params.callbackUrl,
    description: 'SWARI SHOP Payout',
    user: {
      merchant_user_id: params.merchantUserId,
      ...(params.phone ? { phone: params.phone } : {}),
    },
  };
  const bodyStr = JSON.stringify(payload);
  const signature = signAstroPayBody(bodyStr, params.secretKey);
  try {
    const resp = await fetch(`${params.baseUrl}${endpointPath}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'Merchant-Gateway-Api-Key': params.apiKey,
        Signature: signature,
      },
      body: bodyStr,
      signal: AbortSignal.timeout(15000),
    });
    const json = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
    const cashoutId = String(
      json.cashout_external_id || json.cashout_id || json.id || params.merchantCashoutId
    ).trim();
    if (!resp.ok) {
      const errMsg = String(
        json.description ||
          json.message ||
          json.error ||
          `AstroPay cashout failed (HTTP ${resp.status}).`
      );
      return { ok: false, error: errMsg, httpStatus: resp.status, raw: json };
    }
    return {
      ok: true,
      cashoutId,
      status: String(json.status || 'PENDING').toUpperCase(),
      raw: json,
      httpStatus: resp.status,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'AstroPay cashout connection failed.',
    };
  }
}

export async function checkAstroPayDepositStatus(params: {
  baseUrl: string;
  apiKey: string;
  secretKey: string;
  depositExternalId: string;
}): Promise<AstroPayStatusResult> {
  const safeId = encodeURIComponent(params.depositExternalId);
  const signature = signAstroPayBody('', params.secretKey);
  try {
    const resp = await fetch(`${params.baseUrl}/merchant/v1/deposit/${safeId}/status`, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'Merchant-Gateway-Api-Key': params.apiKey,
        Signature: signature,
      },
      signal: AbortSignal.timeout(12000),
    });
    const json = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
    if (!resp.ok) {
      return {
        ok: false,
        error: String(json.message || json.description || `HTTP ${resp.status}`),
        raw: json,
      };
    }
    const amt = Number(json.amount);
    return {
      ok: true,
      status: String(json.status || 'PENDING').toUpperCase(),
      amount: Number.isFinite(amt) && amt > 0 ? amt : undefined,
      currency: String(json.currency || '').toUpperCase() || undefined,
      raw: json,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'AstroPay status check failed.',
    };
  }
}
