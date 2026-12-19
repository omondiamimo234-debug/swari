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

export function computeWithdrawalFee(amount: number, limits: SasaPayLimitsAndFees): {
  fee: number;
  totalDebit: number;
  netPayout: number;
} {
  const safeAmt = Math.max(0, Math.round(amount));
  const flat = Math.max(0, Number(limits.withdrawFeeFlat) || 0);
  const pct = Math.max(0, Math.min(20, Number(limits.withdrawFeePct) || 0));
  const fee = Math.round(flat + (safeAmt * pct) / 100);
  return {
    fee,
    totalDebit: safeAmt + fee,
    netPayout: safeAmt,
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
      withdrawFeeFlat: 0,
      withdrawFeePct: 0,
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
  const minDeposit = Math.round(clampNum(lim.minDeposit, fallback.limits.minDeposit, 10, 100000));
  const maxDeposit = Math.round(clampNum(lim.maxDeposit, fallback.limits.maxDeposit, minDeposit, 1000000));
  const minWithdraw = Math.round(clampNum(lim.minWithdraw, fallback.limits.minWithdraw, 10, 100000));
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
