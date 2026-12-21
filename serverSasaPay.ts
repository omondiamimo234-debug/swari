import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

export const SASAPAY_NETWORK_CODES = {
  mpesa: '63902',
  airtel: '63903',
  tkash: '63907',
  sasapay: '0',
} as const;

export type SasaPayChannelId =
  | 'mpesa'
  | 'airtel'
  | 'tkash'
  | 'sasapay_wallet'
  | 'card'
  | 'intl_card'
  | 'payment_link';

export interface SasaPayChannelFlags {
  mpesaDeposit: boolean;
  airtelDeposit: boolean;
  tkashDeposit: boolean;
  sasapayWalletDeposit: boolean;
  cardDeposit: boolean;
  intlCardDeposit: boolean;
  paymentLinkDeposit: boolean;
  mpesaWithdraw: boolean;
  airtelWithdraw: boolean;
  tkashWithdraw: boolean;
  sasapayWalletWithdraw: boolean;
}

export interface SasaPayLimitsAndFees {
  minDeposit: number;
  maxDeposit: number;
  minWithdraw: number;
  maxWithdraw: number;
  depositFeeFlat: number;
  depositFeePct: number;
  withdrawFeeFlat: number;
  withdrawFeePct: number;
  requireManualApprovalAbove: number;
  indicativeUsdToKesRate: number;
}

export interface SasaPayMerchantSettings {
  environment: 'sandbox' | 'production';
  channels: SasaPayChannelFlags;
  limits: SasaPayLimitsAndFees;
  updatedAtIso: string;
}

export interface FinancialAuditLogEntry {
  id: string;
  event:
    | 'deposit_initiated'
    | 'deposit_completed'
    | 'deposit_failed'
    | 'withdraw_requested'
    | 'withdraw_manual_review'
    | 'withdraw_approved'
    | 'withdraw_rejected'
    | 'withdraw_completed'
    | 'withdraw_failed_reversed'
    | 'callback_duplicate_ignored'
    | 'callback_rejected'
    | 'config_updated';
  reference: string;
  uid?: string;
  actorEmail?: string;
  channel?: string;
  networkCode?: string;
  amount?: number;
  fee?: number;
  currency?: string;
  status: string;
  note: string;
  createdAtIso: string;
}

export interface NormalizedSasaPayPhone {
  valid: true;
  isKenyan: boolean;
  countryCode: string;
  normalizedSasaPay: string; // 254XXXXXXXXX (no +)
  localKe: string | null; // 0XXXXXXXXX
  e164: string; // +254XXXXXXXXX
  suggestedNetwork: 'mpesa' | 'airtel' | null;
  networkCode: string | null;
}

export interface InvalidSasaPayPhone {
  valid: false;
  error: string;
}

const VALID_KE_LOCAL_RE = /^0(?:10|11|7[012456789])\d{7}$/;
const VALID_KE_INTL_RE = /^\+?254((?:10|11|7[012456789])\d{7})$/;
const DUP_DIAL_RE = /^(?:254254|256256|255255|250250)/;

export function cleanRawPhone(raw: string): string {
  return String(raw || '').replace(/[\s\-().]/g, '').trim();
}

export function detectKenyanNetwork(localKe: string): 'mpesa' | 'airtel' {
  // Prefix hints only — number portability means the selected channel can override
  if (
    /^010\d{7}$/.test(localKe) ||
    /^078\d{7}$/.test(localKe) ||
    /^075[0-6]\d{6}$/.test(localKe) ||
    /^0762\d{6}$/.test(localKe)
  ) {
    return 'airtel';
  }
  return 'mpesa';
}

export function resolveSasaPayNetworkCode(channel?: string, localKe?: string | null): string {
  const c = String(channel || '').trim().toLowerCase();
  if (c === 'airtel' || c === 'airtel_ke') return SASAPAY_NETWORK_CODES.airtel;
  if (c === 'tkash' || c === 'tkash_ke') return SASAPAY_NETWORK_CODES.tkash;
  if (c === 'sasapay_wallet' || c === 'sasapay') return SASAPAY_NETWORK_CODES.sasapay;
  if (c === 'mpesa' || c === 'mpesa_ke') return SASAPAY_NETWORK_CODES.mpesa;
  if (localKe) return SASAPAY_NETWORK_CODES[detectKenyanNetwork(localKe)];
  return SASAPAY_NETWORK_CODES.mpesa;
}

export function normalizeSasaPayPhone(
  raw: string,
  requestedCountry = 'KE',
  requestedChannel?: string
): NormalizedSasaPayPhone | InvalidSasaPayPhone {
  const clean = cleanRawPhone(raw);
  if (!clean) {
    return { valid: false, error: 'Enter a mobile phone number.' };
  }
  if (/[^\d+]/.test(clean) || clean.lastIndexOf('+') > 0) {
    return { valid: false, error: 'Phone number may only contain digits and a leading + sign.' };
  }
  const strippedPlus = clean.replace(/^\+/, '');
  if (DUP_DIAL_RE.test(strippedPlus)) {
    return {
      valid: false,
      error: 'Duplicate country code detected (e.g. 254254...). Enter the country code once or start with 07/01.',
    };
  }

  // Strictly match valid Kenyan formats first (never add 254 twice)
  if (VALID_KE_LOCAL_RE.test(clean)) {
    const normalized = `254${clean.slice(1)}`;
    const suggested = detectKenyanNetwork(clean);
    return {
      valid: true,
      isKenyan: true,
      countryCode: 'KE',
      normalizedSasaPay: normalized,
      localKe: clean,
      e164: `+${normalized}`,
      suggestedNetwork: suggested,
      networkCode: resolveSasaPayNetworkCode(requestedChannel, clean),
    };
  }
  const keIntl = clean.match(VALID_KE_INTL_RE);
  if (keIntl) {
    const localKe = `0${keIntl[1]}`;
    const normalized = `254${keIntl[1]}`;
    const suggested = detectKenyanNetwork(localKe);
    return {
      valid: true,
      isKenyan: true,
      countryCode: 'KE',
      normalizedSasaPay: normalized,
      localKe,
      e164: `+${normalized}`,
      suggestedNetwork: suggested,
      networkCode: resolveSasaPayNetworkCode(requestedChannel, localKe),
    };
  }

  const upperCc = String(requestedCountry || 'KE').trim().toUpperCase();
  const isKeAttempt = (upperCc === 'KE' && !/^(?:\+|00)(?!254)/.test(clean)) || /^(?:\+|00)?254/.test(clean);
  if (isKeAttempt) {
    return {
      valid: false,
      error:
        'Invalid Kenyan mobile number. Use 07XXXXXXXX, 01XXXXXXXX, 254XXXXXXXXX, or +254XXXXXXXXX with valid prefix (010, 011, 070–072, 074–079).',
    };
  }

  // International format (must NOT be coerced to Kenyan)
  const intlCandidate = clean.startsWith('00') ? `+${clean.slice(2)}` : clean.startsWith('+') ? clean : `+${clean}`;
  if (!/^\+[1-9]\d{6,14}$/.test(intlCandidate)) {
    return {
      valid: false,
      error: 'Enter a valid international phone number including country dialing code (e.g. +256771234567, +12025550123).',
    };
  }

  return {
    valid: true,
    isKenyan: false,
    countryCode: upperCc || 'GLOBAL',
    normalizedSasaPay: intlCandidate.slice(1),
    localKe: null,
    e164: intlCandidate,
    suggestedNetwork: null,
    networkCode: null,
  };
}

export function computeDepositFee(amount: number, limits: SasaPayLimitsAndFees): {
  creditAmount: number;
  fee: number;
  chargeAmount: number;
} {
  const safePaid = Math.max(0, Math.round(amount));
  const flat = Math.max(0, Number(limits.depositFeeFlat) || 0);
  const pct = Math.max(0, Math.min(20, Number(limits.depositFeePct) || 0));
  const fee = Math.min(safePaid, Math.round(flat + (safePaid * pct) / 100));
  return {
    creditAmount: Math.max(0, safePaid - fee),
    fee,
    chargeAmount: safePaid,
  };
}

export function computeWithdrawalFee(amount: number, limits: SasaPayLimitsAndFees): {
  fee: number;
  totalDebit: number;
  netPayout: number;
} {
  const safeAmt = Math.max(0, Math.round(amount));
  const flat = Math.max(0, Number(limits.withdrawFeeFlat) || 0);
  const pct = Math.max(0, Math.min(20, Number(limits.withdrawFeePct) || 0));
  const fee = Math.min(safeAmt, Math.round(flat + (safeAmt * pct) / 100));
  return {
    fee,
    totalDebit: safeAmt,
    netPayout: Math.max(0, safeAmt - fee),
  };
}

export function defaultSasaPaySettings(): SasaPayMerchantSettings {
  return {
    environment: 'sandbox',
    channels: {
      mpesaDeposit: true,
      airtelDeposit: true,
      tkashDeposit: false,
      sasapayWalletDeposit: true,
      cardDeposit: false,
      intlCardDeposit: false,
      paymentLinkDeposit: false,
      mpesaWithdraw: true,
      airtelWithdraw: true,
      tkashWithdraw: false,
      sasapayWalletWithdraw: true,
    },
    limits: {
      minDeposit: 50,
      maxDeposit: 250000,
      minWithdraw: 150,
      maxWithdraw: 150000,
      depositFeeFlat: 0,
      depositFeePct: 10,
      withdrawFeeFlat: 0,
      withdrawFeePct: 10,
      requireManualApprovalAbove: 50000,
      indicativeUsdToKesRate: 129,
    },
    updatedAtIso: new Date().toISOString(),
  };
}

export function sanitizeSasaPaySettings(
  input: Partial<SasaPayMerchantSettings> | undefined,
  fallback: SasaPayMerchantSettings = defaultSasaPaySettings()
): SasaPayMerchantSettings {
  const ch = (input?.channels || {}) as Partial<SasaPayChannelFlags>;
  const lim = (input?.limits || {}) as Partial<SasaPayLimitsAndFees>;
  const clampNum = (v: unknown, def: number, min: number, max: number) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return def;
    return Math.min(max, Math.max(min, n));
  };
  const minDeposit = Math.round(clampNum(lim.minDeposit, fallback.limits.minDeposit, 1, 100000));
  const maxDeposit = Math.round(clampNum(lim.maxDeposit, fallback.limits.maxDeposit, minDeposit, 1000000));
  const minWithdraw = Math.round(clampNum(lim.minWithdraw, fallback.limits.minWithdraw, 1, 100000));
  const maxWithdraw = Math.round(clampNum(lim.maxWithdraw, fallback.limits.maxWithdraw, minWithdraw, 1000000));
  return {
    environment: input?.environment === 'production' ? 'production' : input?.environment === 'sandbox' ? 'sandbox' : fallback.environment,
    channels: {
      mpesaDeposit: ch.mpesaDeposit !== undefined ? Boolean(ch.mpesaDeposit) : fallback.channels.mpesaDeposit,
      airtelDeposit: ch.airtelDeposit !== undefined ? Boolean(ch.airtelDeposit) : fallback.channels.airtelDeposit,
      tkashDeposit: ch.tkashDeposit !== undefined ? Boolean(ch.tkashDeposit) : fallback.channels.tkashDeposit,
      sasapayWalletDeposit:
        ch.sasapayWalletDeposit !== undefined ? Boolean(ch.sasapayWalletDeposit) : fallback.channels.sasapayWalletDeposit,
      cardDeposit: ch.cardDeposit !== undefined ? Boolean(ch.cardDeposit) : fallback.channels.cardDeposit,
      intlCardDeposit: ch.intlCardDeposit !== undefined ? Boolean(ch.intlCardDeposit) : fallback.channels.intlCardDeposit,
      paymentLinkDeposit:
        ch.paymentLinkDeposit !== undefined ? Boolean(ch.paymentLinkDeposit) : fallback.channels.paymentLinkDeposit,
      mpesaWithdraw: ch.mpesaWithdraw !== undefined ? Boolean(ch.mpesaWithdraw) : fallback.channels.mpesaWithdraw,
      airtelWithdraw: ch.airtelWithdraw !== undefined ? Boolean(ch.airtelWithdraw) : fallback.channels.airtelWithdraw,
      tkashWithdraw: ch.tkashWithdraw !== undefined ? Boolean(ch.tkashWithdraw) : fallback.channels.tkashWithdraw,
      sasapayWalletWithdraw:
        ch.sasapayWalletWithdraw !== undefined ? Boolean(ch.sasapayWalletWithdraw) : fallback.channels.sasapayWalletWithdraw,
    },
    limits: {
      minDeposit,
      maxDeposit,
      minWithdraw,
      maxWithdraw,
      depositFeeFlat: Math.round(clampNum(lim.depositFeeFlat, fallback.limits.depositFeeFlat, 0, 5000)),
      depositFeePct: Number(clampNum(lim.depositFeePct, fallback.limits.depositFeePct, 0, 20).toFixed(2)),
      withdrawFeeFlat: Math.round(clampNum(lim.withdrawFeeFlat, fallback.limits.withdrawFeeFlat, 0, 5000)),
      withdrawFeePct: Number(clampNum(lim.withdrawFeePct, fallback.limits.withdrawFeePct, 0, 20).toFixed(2)),
      requireManualApprovalAbove: Math.round(
        clampNum(lim.requireManualApprovalAbove, fallback.limits.requireManualApprovalAbove, 1000, 1000000)
      ),
      indicativeUsdToKesRate: Number(
        clampNum(lim.indicativeUsdToKesRate, fallback.limits.indicativeUsdToKesRate, 50, 300).toFixed(2)
      ),
    },
    updatedAtIso: new Date().toISOString(),
  };
}

export function createSasaPaySettingsStore(dataDir: string) {
  const settingsFile = path.join(dataDir, 'sasapay_config.json');
  const auditFile = path.join(dataDir, 'financial_audit_log.json');

  let settings: SasaPayMerchantSettings = defaultSasaPaySettings();
  let auditLogs: FinancialAuditLogEntry[] = [];

  try {
    if (fs.existsSync(settingsFile)) {
      const parsed = JSON.parse(fs.readFileSync(settingsFile, 'utf8')) as Partial<SasaPayMerchantSettings>;
      settings = sanitizeSasaPaySettings(parsed, settings);
    }
  } catch {
    settings = defaultSasaPaySettings();
  }

  try {
    if (fs.existsSync(auditFile)) {
      const parsed = JSON.parse(fs.readFileSync(auditFile, 'utf8'));
      if (Array.isArray(parsed)) auditLogs = parsed.slice(0, 500);
    }
  } catch {
    auditLogs = [];
  }

  const persistSettings = () => {
    try {
      if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
      const tmp = `${settingsFile}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(settings, null, 2));
      fs.renameSync(tmp, settingsFile);
    } catch {
      // Non-fatal
    }
  };

  const persistAudit = () => {
    try {
      if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
      const tmp = `${auditFile}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(auditLogs.slice(0, 500), null, 2));
      fs.renameSync(tmp, auditFile);
    } catch {
      // Non-fatal
    }
  };

  return {
    getSettings: () => settings,
    updateSettings: (next: Partial<SasaPayMerchantSettings>) => {
      settings = sanitizeSasaPaySettings(next, settings);
      persistSettings();
      return settings;
    },
    getAuditLogs: (limit = 100) => auditLogs.slice(0, Math.min(500, Math.max(1, limit))),
    appendAuditLog: (entry: Omit<FinancialAuditLogEntry, 'id' | 'createdAtIso'>): FinancialAuditLogEntry => {
      const row: FinancialAuditLogEntry = {
        ...entry,
        id: `aud_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
        createdAtIso: new Date().toISOString(),
      };
      auditLogs = [row, ...auditLogs].slice(0, 500);
      persistAudit();
      return row;
    },
  };
}

// ---------------------------------------------------------------------------
// Strict SasaPay Callback, Status-Query & 7-Check Verification Helpers
// ---------------------------------------------------------------------------

export interface ParsedSasaPayCallback {
  referenceCandidates: string[];
  primaryReference: string;
  merchantCode: string;
  checkoutRequestId: string;
  merchantTransactionRef: string;
  receiptNumber: string;
  amount: number | undefined;
  currency: string;
  resultCode: string;
  resultDesc: string;
  statusText: string;
  paidFlag: boolean | undefined;
  hasNestedData: boolean;
  mergedFields: Record<string, unknown>;
}

export interface SasaPayStatusQueryParsed {
  status: 'pending' | 'completed' | 'failed';
  merchantCode: string;
  referenceCandidates: string[];
  receiptNumber: string;
  amount: number | undefined;
  currency: string;
  resultCode: string;
  resultDesc: string;
  statusText: string;
  paidFlag: boolean | undefined;
}

export interface SasaPayVerificationChecks {
  providerConfirmed: boolean;
  merchantMatches: boolean;
  referenceMatches: boolean;
  amountMatches: boolean;
  currencyMatches: boolean;
  receiptPresent: boolean;
  notAlreadyCredited: boolean;
}

export interface SasaPayVerificationInput {
  queryStatus: SasaPayStatusQueryParsed;
  expectedReference: string;
  expectedAliases?: string[];
  expectedAmount: number;
  expectedCurrency?: string;
  expectedMerchantCodes: string[];
  alreadyCredited: boolean;
  receiptAlreadyUsed?: boolean;
}

export interface SasaPayVerificationResult {
  action: 'credit' | 'fail' | 'pending' | 'duplicate';
  checks: SasaPayVerificationChecks;
  failedChecks: string[];
  reason: string;
  receiptNumber: string;
  amount: number | undefined;
  currency: string;
  merchantCode: string;
}

export interface WebhookSignatureCheckResult {
  configured: boolean;
  headerPresent: boolean;
  valid: boolean;
  rejected: boolean;
  reason: string;
}

const SASAPAY_COMPLETED_STATUSES = new Set([
  'success',
  'successful',
  'completed',
  'complete',
  'paid',
  'settled',
  'succeeded',
]);

const SASAPAY_PENDING_STATUSES = new Set([
  'pending',
  'processing',
  'initiated',
  'queued',
  'in_progress',
  'in progress',
  'awaiting_payment',
  'awaiting payment',
]);

const SASAPAY_FAILED_STATUSES = new Set([
  'failed',
  'fail',
  'cancelled',
  'canceled',
  'expired',
  'rejected',
  'reversed',
  'timeout',
  'timed_out',
  'insufficient_funds',
  'declined',
  'error',
]);

function parseNumericAmount(value: unknown): number | undefined {
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  if (typeof value === 'string') {
    const cleaned = value.replace(/[,\sKESkshUSDusd]/gi, '').trim();
    if (!cleaned) return undefined;
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : undefined;
  }
  return undefined;
}

function parseOptionalPaidBoolean(value: unknown): boolean | undefined {
  if (value === true) return true;
  if (value === false) return false;
  if (typeof value === 'string') {
    const lower = value.trim().toLowerCase();
    if (lower === 'true' || lower === '1' || lower === 'yes') return true;
    if (lower === 'false' || lower === '0' || lower === 'no') return false;
  }
  return undefined;
}

function unwrapNestedPayload(rawInput: unknown): {
  merged: Record<string, unknown>;
  nested: Record<string, unknown>;
  hasNestedData: boolean;
} {
  const root =
    rawInput && typeof rawInput === 'object' && !Array.isArray(rawInput)
      ? (rawInput as Record<string, unknown>)
      : {};
  const level1Raw = root.data ?? root.Data ?? root.result ?? root.Result;
  const level1 =
    level1Raw && typeof level1Raw === 'object' && !Array.isArray(level1Raw)
      ? (level1Raw as Record<string, unknown>)
      : {};
  const level2Raw = level1.data ?? level1.Data;
  const level2 =
    level2Raw && typeof level2Raw === 'object' && !Array.isArray(level2Raw)
      ? (level2Raw as Record<string, unknown>)
      : {};

  // Merge deepest first, then let non-empty outer fields override ONLY if non-empty
  const merged: Record<string, unknown> = {};
  const applyNonEmpty = (src: Record<string, unknown>) => {
    for (const [k, v] of Object.entries(src)) {
      if (k === 'data' || k === 'Data' || k === 'result' || k === 'Result') continue;
      if (v !== undefined && v !== null && v !== '') {
        merged[k] = v;
      }
    }
  };
  applyNonEmpty(level2);
  applyNonEmpty(level1);
  applyNonEmpty(root);

  return {
    merged,
    nested: Object.keys(level2).length > 0 ? level2 : level1,
    hasNestedData: Object.keys(level1).length > 0 || Object.keys(level2).length > 0,
  };
}

function collectUniqueStrings(values: unknown[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const val of values) {
    if (val === undefined || val === null) continue;
    const s = String(val).trim();
    if (s && !seen.has(s)) {
      seen.add(s);
      out.push(s);
    }
  }
  return out;
}

export function parseSasaPayCallbackPayload(rawInput: unknown): ParsedSasaPayCallback {
  const { merged, nested, hasNestedData } = unwrapNestedPayload(rawInput);

  const referenceCandidates = collectUniqueStrings([
    merged.MerchantTransactionReference,
    merged.MerchantReference,
    merged.MerchantRequestID,
    merged.CheckoutRequestID,
    merged.CheckoutRequestId,
    merged.CheckoutId,
    merged.PaymentReference,
    merged.AccountReference,
    merged.AccountNumber,
    merged.OriginatorConversationID,
    merged.ConversationID,
    merged.InvoiceNumber,
    merged.BillRefNumber,
    merged.TransactionReference,
    nested.MerchantTransactionReference,
    nested.MerchantReference,
    nested.MerchantRequestID,
    nested.CheckoutRequestID,
    nested.CheckoutRequestId,
    nested.CheckoutId,
    nested.PaymentReference,
    nested.AccountReference,
    nested.AccountNumber,
  ]);

  const merchantCode = String(
    merged.MerchantCode ?? merged.BusinessShortCode ?? merged.ShortCode ?? ''
  ).trim();
  const checkoutRequestId = String(
    merged.CheckoutRequestID ?? merged.CheckoutRequestId ?? merged.CheckoutId ?? ''
  ).trim();
  const merchantTransactionRef = String(
    merged.MerchantTransactionReference ??
      merged.MerchantReference ??
      merged.PaymentReference ??
      merged.AccountReference ??
      ''
  ).trim();
  const receiptNumber = String(
    merged.MpesaReceiptNumber ??
      merged.MPesaReceiptNumber ??
      merged.TransactionCode ??
      merged.SasaPayTransactionCode ??
      merged.TransID ??
      merged.ThirdPartyTransactionCode ??
      merged.ThirdPartyTransID ??
      ''
  ).trim();
  const amount = parseNumericAmount(
    merged.AmountPaid ??
      merged.PaidAmount ??
      merged.TransAmount ??
      merged.TransactionAmount ??
      merged.RequestedAmount ??
      merged.NetAmount ??
      merged.Amount
  );
  const currency = String(merged.Currency ?? merged.currency ?? '').trim().toUpperCase();
  const resultCode = String(
    nested.ResultCode ??
      merged.ResultCode ??
      nested.ResponseCode ??
      nested.responseCode ??
      merged.ResponseCode ??
      merged.responseCode ??
      ''
  ).trim();
  const resultDesc = String(
    nested.ResultDescription ??
      nested.ResultDesc ??
      merged.ResultDescription ??
      merged.ResultDesc ??
      nested.ResponseDescription ??
      merged.ResponseDescription ??
      nested.Message ??
      merged.Message ??
      merged.message ??
      merged.detail ??
      ''
  ).trim();
  const statusText = String(
    nested.TransactionStatus ??
      nested.Status ??
      nested.status ??
      merged.TransactionStatus ??
      merged.Status ??
      (typeof merged.status === 'string' ? merged.status : '') ??
      ''
  )
    .trim()
    .toLowerCase();
  const paidFlag = parseOptionalPaidBoolean(nested.Paid ?? merged.Paid);

  return {
    referenceCandidates,
    primaryReference: referenceCandidates[0] || '',
    merchantCode,
    checkoutRequestId,
    merchantTransactionRef,
    receiptNumber,
    amount,
    currency,
    resultCode,
    resultDesc,
    statusText,
    paidFlag,
    hasNestedData,
    mergedFields: merged,
  };
}

export function extractSasaPayStatusResult(rawInput: unknown): SasaPayStatusQueryParsed {
  const parsed = parseSasaPayCallbackPayload(rawInput);
  const { merged, nested } = unwrapNestedPayload(rawInput);

  // Only treat ResultCode as authoritative from nested data or when no nested data exists,
  // avoiding SasaPay API wrapper ResponseCode="0" / status=true meaning "HTTP query succeeded".
  const hasNestedPayload = Object.keys(nested).length > 0;
  const authoritativeCode = String(
    hasNestedPayload
      ? nested.ResultCode ?? ''
      : merged.ResultCode ?? ''
  ).trim();
  const responseCode = String(merged.ResponseCode ?? '').trim();

  const effectiveStatusText = String(
    nested.TransactionStatus ??
      nested.Status ??
      nested.status ??
      merged.TransactionStatus ??
      merged.Status ??
      (typeof merged.status === 'string' ? merged.status : '')
  )
    .trim()
    .toLowerCase();

  const isReversedFlag = parseOptionalPaidBoolean(nested.IsReversed ?? merged.IsReversed);
  const isPendingText =
    SASAPAY_PENDING_STATUSES.has(effectiveStatusText) ||
    /\b(pending|processing|awaiting|in[ _-]?progress|initiated|queued|waiting for)\b/i.test(
      parsed.resultDesc
    );
  const hasExplicitFailureText =
    /\b(fail(ed|ure)?|cancel(l?ed)?|expir(ed|y)|reject(ed)?|revers(ed|al)|declin(ed)?|insufficient|timeout|timed[ _-]?out|wrong pin|invalid pin|ds timeout|unable to lock|not exist|not found)\b/i.test(
      parsed.resultDesc
    );
  let status: 'pending' | 'completed' | 'failed' = 'pending';

  if (
    isReversedFlag === true ||
    SASAPAY_FAILED_STATUSES.has(effectiveStatusText) ||
    (!isPendingText &&
      authoritativeCode !== '' &&
      authoritativeCode !== '0' &&
      (hasExplicitFailureText || (effectiveStatusText !== '' && !SASAPAY_COMPLETED_STATUSES.has(effectiveStatusText)) || parsed.paidFlag !== false))
  ) {
    // Only mark failed on explicit reversal, failed status text, or non-zero terminal ResultCode
    // that is NOT accompanied by a pending description. Paid:false alone means "not paid yet".
    status = 'failed';
  } else if (
    !isPendingText &&
    (SASAPAY_COMPLETED_STATUSES.has(effectiveStatusText) ||
      parsed.paidFlag === true ||
      (authoritativeCode === '0' && parsed.receiptNumber !== ''))
  ) {
    status = 'completed';
  } else if (
    !hasNestedPayload &&
    effectiveStatusText === '' &&
    !isPendingText &&
    responseCode !== '' &&
    responseCode !== '0' &&
    hasExplicitFailureText
  ) {
    // Only mark failed on explicit terminal failure text; otherwise keep pending
    status = 'failed';
  }

  return {
    status,
    merchantCode: parsed.merchantCode,
    referenceCandidates: parsed.referenceCandidates,
    receiptNumber: parsed.receiptNumber,
    amount: parsed.amount,
    currency: parsed.currency,
    resultCode: authoritativeCode || responseCode,
    resultDesc: isReversedFlag === true ? 'SasaPay transaction was reversed.' : parsed.resultDesc,
    statusText: effectiveStatusText,
    paidFlag: parsed.paidFlag,
  };
}

export function evaluateSasaPayVerification(
  input: SasaPayVerificationInput
): SasaPayVerificationResult {
  const qs = input.queryStatus;
  const expectedCurrency = String(input.expectedCurrency || 'KES').trim().toUpperCase();
  const normalizedExpectedMerchants = new Set(
    input.expectedMerchantCodes.map((m) => String(m || '').trim()).filter(Boolean)
  );
  const expectedRefs = new Set(
    [input.expectedReference, ...(input.expectedAliases || [])]
      .map((r) => String(r || '').trim())
      .filter(Boolean)
  );

  // Check 7: idempotency
  const notAlreadyCredited = !input.alreadyCredited && !input.receiptAlreadyUsed;

  const baseChecks: SasaPayVerificationChecks = {
    providerConfirmed: qs.status === 'completed',
    merchantMatches:
      normalizedExpectedMerchants.size === 0 ||
      (qs.merchantCode !== '' ? normalizedExpectedMerchants.has(qs.merchantCode) : true),
    referenceMatches:
      qs.referenceCandidates.length === 0 ||
      qs.referenceCandidates.some((ref) => expectedRefs.has(ref)),
    amountMatches:
      qs.amount !== undefined &&
      Number.isFinite(qs.amount) &&
      Math.abs(qs.amount - input.expectedAmount) < 0.01,
    currencyMatches:
      qs.currency === '' ? true : qs.currency.toUpperCase() === expectedCurrency,
    receiptPresent: Boolean(qs.receiptNumber && qs.receiptNumber.trim().length > 0),
    notAlreadyCredited,
  };

  if (input.alreadyCredited) {
    return {
      action: 'duplicate',
      checks: baseChecks,
      failedChecks: ['notAlreadyCredited'],
      reason: 'Transaction has already been credited.',
      receiptNumber: qs.receiptNumber,
      amount: qs.amount,
      currency: qs.currency || expectedCurrency,
      merchantCode: qs.merchantCode,
    };
  }

  if (input.receiptAlreadyUsed) {
    return {
      action: 'duplicate',
      checks: baseChecks,
      failedChecks: ['notAlreadyCredited'],
      reason: `Receipt ${qs.receiptNumber} was already applied to another deposit.`,
      receiptNumber: qs.receiptNumber,
      amount: qs.amount,
      currency: qs.currency || expectedCurrency,
      merchantCode: qs.merchantCode,
    };
  }

  if (qs.status === 'failed') {
    return {
      action: 'fail',
      checks: baseChecks,
      failedChecks: ['providerConfirmed'],
      reason: qs.resultDesc || 'SasaPay confirmed payment failure or cancellation.',
      receiptNumber: qs.receiptNumber,
      amount: qs.amount,
      currency: qs.currency || expectedCurrency,
      merchantCode: qs.merchantCode,
    };
  }

  if (qs.status !== 'completed') {
    return {
      action: 'pending',
      checks: baseChecks,
      failedChecks: ['providerConfirmed'],
      reason: qs.resultDesc || 'Payment is still awaiting confirmation from SasaPay.',
      receiptNumber: qs.receiptNumber,
      amount: qs.amount,
      currency: qs.currency || expectedCurrency,
      merchantCode: qs.merchantCode,
    };
  }

  // Provider reports completed: enforce EVERY remaining strict verification check
  const failedChecks: string[] = [];
  if (!baseChecks.merchantMatches) failedChecks.push('merchantMatches');
  if (!baseChecks.referenceMatches) failedChecks.push('referenceMatches');
  if (!baseChecks.amountMatches) failedChecks.push('amountMatches');
  if (!baseChecks.currencyMatches) failedChecks.push('currencyMatches');
  if (!baseChecks.receiptPresent) failedChecks.push('receiptPresent');

  if (failedChecks.length > 0) {
    const reasons: string[] = [];
    if (!baseChecks.merchantMatches) {
      reasons.push(`Merchant code mismatch (received ${qs.merchantCode || 'empty'}).`);
    }
    if (!baseChecks.referenceMatches) {
      reasons.push(
        `Transaction reference mismatch (received ${qs.referenceCandidates.join(', ') || 'empty'}).`
      );
    }
    if (!baseChecks.amountMatches) {
      reasons.push(
        `Amount mismatch (expected ${input.expectedAmount.toFixed(2)}, received ${
          qs.amount !== undefined ? qs.amount.toFixed(2) : 'missing'
        }).`
      );
    }
    if (!baseChecks.currencyMatches) {
      reasons.push(
        `Currency mismatch (expected ${expectedCurrency}, received ${qs.currency || 'missing'}).`
      );
    }
    if (!baseChecks.receiptPresent) {
      reasons.push('Missing provider transaction/receipt reference.');
    }

    // Security rule: explicit mismatch on merchant/reference/amount/currency stays uncredited (pending review / failed).
    // Missing receipt stays pending so a subsequent query can retrieve it; explicit mismatch fails verification.
    const onlyMissingReceipt = failedChecks.length === 1 && failedChecks[0] === 'receiptPresent';
    return {
      action: onlyMissingReceipt ? 'pending' : 'fail',
      checks: baseChecks,
      failedChecks,
      reason: reasons.join(' '),
      receiptNumber: qs.receiptNumber,
      amount: qs.amount,
      currency: qs.currency || expectedCurrency,
      merchantCode: qs.merchantCode,
    };
  }

  return {
    action: 'credit',
    checks: baseChecks,
    failedChecks: [],
    reason: qs.resultDesc || `SasaPay payment verified (${qs.receiptNumber}).`,
    receiptNumber: qs.receiptNumber,
    amount: qs.amount,
    currency: qs.currency || expectedCurrency,
    merchantCode: qs.merchantCode,
  };
}

function constantTimeHexEqual(a: string, b: string): boolean {
  const cleanA = String(a || '').trim().toLowerCase();
  const cleanB = String(b || '').trim().toLowerCase();
  if (!cleanA || !cleanB || cleanA.length !== cleanB.length) return false;
  if (!/^[0-9a-f]+$/.test(cleanA) || !/^[0-9a-f]+$/.test(cleanB)) return false;
  return crypto.timingSafeEqual(Buffer.from(cleanA, 'hex'), Buffer.from(cleanB, 'hex'));
}

/**
 * Verifies SasaPay webhook HMAC ONLY against an explicitly configured dedicated webhook secret.
 * Never falls back to OAuth Client Secret.
 * If no dedicated secret is configured or no signature header is sent, returns rejected=false so
 * the caller proceeds to independent server-to-server status-query verification.
 */
export function verifySasaPayWebhookSignature(params: {
  rawPayload: Buffer | string;
  signatureHeader?: string;
  dedicatedWebhookSecret?: string;
}): WebhookSignatureCheckResult {
  const secret = String(params.dedicatedWebhookSecret || '').trim();
  const header = String(params.signatureHeader || '').trim();
  if (!secret) {
    return {
      configured: false,
      headerPresent: Boolean(header),
      valid: false,
      rejected: false,
      reason: 'No dedicated webhook signing secret configured; relying on server-to-server verification.',
    };
  }
  if (!header) {
    return {
      configured: true,
      headerPresent: false,
      valid: false,
      rejected: false,
      reason: 'Signature header omitted by caller; verifying independently via SasaPay API.',
    };
  }
  const buf = Buffer.isBuffer(params.rawPayload)
    ? params.rawPayload
    : Buffer.from(params.rawPayload || '', 'utf8');
  const sha512 = crypto.createHmac('sha512', secret).update(buf).digest('hex');
  const sha256 = crypto.createHmac('sha256', secret).update(buf).digest('hex');
  const valid = constantTimeHexEqual(header, sha512) || constantTimeHexEqual(header, sha256);
  if (!valid) {
    return {
      configured: true,
      headerPresent: true,
      valid: false,
      rejected: true,
      reason: 'Invalid webhook HMAC signature against dedicated webhook signing secret.',
    };
  }
  return {
    configured: true,
    headerPresent: true,
    valid: true,
    rejected: false,
    reason: 'Webhook HMAC signature verified.',
  };
}

// ---------------------------------------------------------------------------
// SasaPay Merchant Balance & B2C Payout Float Pre-Flight Helpers
// ---------------------------------------------------------------------------

/** Conservative estimate of SasaPay B2C provider charges (KES 7 tx + KES 1 SMS). */
export const DEFAULT_SASAPAY_B2C_PROVIDER_FEE_KES = 8;

export interface SasaPayBalanceAccount {
  label: string;
  balance: number;
}

export interface SasaPayMerchantBalance {
  ok: true;
  currency: string;
  orgAccountBalance: number;
  accounts: SasaPayBalanceAccount[];
  primaryPayoutBalance: number;
  primaryPayoutLabel: string;
  checkedAtIso: string;
}

export interface SasaPayPayoutFloatCheck {
  sufficient: boolean;
  availableBalance: number;
  netPayout: number;
  estimatedProviderFee: number;
  requiredTotal: number;
  shortfall: number;
  reason: string;
}

const MERCHANT_FLOAT_ERROR_RE =
  /insufficient\s*balance|insufficient\s*funds|transaction\s*cost|sms\s*cost|collection\s*cost|merchant\s*(account|balance|float)|working\s*account|bulk\s*payment|utility\s*account|float|liquidity/i;

export function isSasaPayMerchantFloatError(message: string): boolean {
  return MERCHANT_FLOAT_ERROR_RE.test(String(message || ''));
}

export function parseSasaPayBalanceResponse(rawInput: unknown): SasaPayMerchantBalance | null {
  if (!rawInput || typeof rawInput !== 'object' || Array.isArray(rawInput)) {
    return null;
  }
  const root = rawInput as Record<string, unknown>;
  const dataRaw = root.data ?? root.Data ?? root;
  const data =
    dataRaw && typeof dataRaw === 'object' && !Array.isArray(dataRaw)
      ? (dataRaw as Record<string, unknown>)
      : root;

  const currency = String(
    data.CurrencyCode ?? data.currencyCode ?? data.Currency ?? data.currency ?? 'KES'
  )
    .trim()
    .toUpperCase() || 'KES';

  const accountsRaw = data.Accounts ?? data.accounts;
  const accounts: SasaPayBalanceAccount[] = [];
  if (Array.isArray(accountsRaw)) {
    for (const item of accountsRaw) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      const label = String(rec.account_label ?? rec.AccountLabel ?? rec.label ?? rec.name ?? '').trim();
      const bal = parseNumericAmount(rec.account_balance ?? rec.AccountBalance ?? rec.balance ?? rec.amount);
      if (label && bal !== undefined) {
        accounts.push({ label, balance: Number(bal.toFixed(2)) });
      }
    }
  }

  let orgAccountBalance = parseNumericAmount(
    data.OrgAccountBalance ??
      data.orgAccountBalance ??
      data.AccountBalance ??
      data.MerchantBalance ??
      data.TotalBalance ??
      data.AvailableBalance ??
      data.Balance ??
      root.OrgAccountBalance ??
      root.AccountBalance ??
      root.MerchantBalance ??
      root.Balance
  );

  if (orgAccountBalance === undefined) {
    if (accounts.length > 0) {
      orgAccountBalance = accounts.reduce((sum, acc) => sum + acc.balance, 0);
    } else {
      return null;
    }
  }

  orgAccountBalance = Number(orgAccountBalance.toFixed(2));

  // Prefer explicit payout wallets if funded; otherwise reflect org total so admins
  // can see whether funds sit in Working Account vs Utility/Bulk Payment.
  const payoutPriority = ['bulk payment', 'utility account', 'working account'];
  let primaryPayoutLabel = 'Merchant Balance';
  let primaryPayoutBalance = orgAccountBalance;

  if (accounts.length > 0) {
    let highestFunded: SasaPayBalanceAccount | null = null;
    for (const key of payoutPriority) {
      const match = accounts.find((a) => a.label.toLowerCase().includes(key));
      if (match && match.balance > 0) {
        primaryPayoutLabel = match.label;
        primaryPayoutBalance = match.balance;
        highestFunded = match;
        break;
      }
    }
    if (!highestFunded) {
      const maxAcc = accounts.reduce<SasaPayBalanceAccount | null>(
        (best, cur) => (!best || cur.balance > best.balance ? cur : best),
        null
      );
      if (maxAcc && maxAcc.balance > 0) {
        primaryPayoutLabel = maxAcc.label;
        primaryPayoutBalance = maxAcc.balance;
      }
    }
  }

  return {
    ok: true,
    currency,
    orgAccountBalance,
    accounts,
    primaryPayoutBalance: Number(primaryPayoutBalance.toFixed(2)),
    primaryPayoutLabel,
    checkedAtIso: new Date().toISOString(),
  };
}

export function evaluateSasaPayPayoutFloat(params: {
  balance: SasaPayMerchantBalance;
  netPayout: number;
  estimatedProviderFee?: number;
}): SasaPayPayoutFloatCheck {
  const netPayout = Math.max(0, Number(params.netPayout) || 0);
  const estimatedProviderFee = Math.max(
    0,
    params.estimatedProviderFee !== undefined
      ? Number(params.estimatedProviderFee) || 0
      : DEFAULT_SASAPAY_B2C_PROVIDER_FEE_KES
  );
  const requiredTotal = Number((netPayout + estimatedProviderFee).toFixed(2));
  const maxSubAccount = params.balance.accounts.reduce(
    (max, acc) => (acc.balance > max ? acc.balance : max),
    0
  );
  // Use the highest reported balance (OrgAccountBalance or top sub-account) to avoid
  // false blocks when a merchant auto-draws from Working Account vs Utility/Bulk Payment.
  const availableBalance = Number(
    Math.max(params.balance.orgAccountBalance, maxSubAccount).toFixed(2)
  );
  const shortfall = Number(Math.max(0, requiredTotal - availableBalance).toFixed(2));
  const sufficient = availableBalance + 0.001 >= requiredTotal;
  const currency = params.balance.currency || 'KES';

  return {
    sufficient,
    availableBalance,
    netPayout: Number(netPayout.toFixed(2)),
    estimatedProviderFee: Number(estimatedProviderFee.toFixed(2)),
    requiredTotal,
    shortfall,
    reason: sufficient
      ? `Merchant balance (${currency} ${availableBalance.toFixed(2)}) covers payout ${currency} ${netPayout.toFixed(2)} + est. SasaPay charges ${currency} ${estimatedProviderFee.toFixed(2)}.`
      : `Insufficient SasaPay merchant balance: available ${currency} ${availableBalance.toFixed(2)}, need ~${currency} ${requiredTotal.toFixed(2)} (${netPayout.toFixed(2)} payout + ~${estimatedProviderFee.toFixed(2)} provider tx/SMS fee). Short by ${currency} ${shortfall.toFixed(2)}.`,
  };
}


