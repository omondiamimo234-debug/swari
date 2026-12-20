import { CountryOption } from '../types/sportsbook';

const PHONE_STORAGE_PREFIX = 'swaribet_phone_';
const LAST_PHONE_KEY = 'swaribet_last_phone';
const COUNTRY_STORAGE_PREFIX = 'swaribet_country_';
const LAST_COUNTRY_KEY = 'swaribet_last_country';

// Valid Kenyan mobile prefixes explicitly supported by SwariBet for SasaPay
export const KENYAN_MOBILE_PREFIXES = [
  '010',
  '011',
  '070',
  '071',
  '072',
  '074',
  '075',
  '076',
  '077',
  '078',
  '079',
] as const;

export const KENYAN_PHONE_REGEX = /^(?:0(?:10|11|7[012456789])\d{7}|254(?:10|11|7[012456789])\d{7}|\+254(?:10|11|7[012456789])\d{7})$/;
export const INTERNATIONAL_PHONE_REGEX = /^\+[1-9][0-9]{6,14}$/;

export const SASAPAY_NETWORK_CODES = {
  mpesa: '63902',
  airtel: '63903',
  tkash: '63907',
  sasapay: '0',
} as const;

export type KenyanMobileNetwork = 'mpesa' | 'airtel';

export interface ParsedPhoneResult {
  valid: boolean;
  isKenyan: boolean;
  detectedCountry: string;
  normalizedSasaPay: string; // e.g. 254712345678 (no +)
  localKe: string | null; // e.g. 0712345678
  e164: string; // e.g. +254712345678
  detectedNetwork: KenyanMobileNetwork | null;
  networkCode: string | null; // 63902 M-PESA, 63903 Airtel Money
  networkNote: string;
  error?: string;
}

export const COUNTRY_OPTIONS: CountryOption[] = [
  { code: 'KE', name: 'Kenya', dialCode: '+254', currency: 'KES', defaultNetwork: 'mpesa_ke', phonePlaceholder: '0712345678, 0112345678, or +254712345678', flag: '🇰🇪' },
  { code: 'UG', name: 'Uganda', dialCode: '+256', currency: 'UGX', defaultNetwork: 'intl_card', phonePlaceholder: '+256771234567', flag: '🇺🇬' },
  { code: 'TZ', name: 'Tanzania', dialCode: '+255', currency: 'TZS', defaultNetwork: 'intl_card', phonePlaceholder: '+255712345678', flag: '🇹🇿' },
  { code: 'RW', name: 'Rwanda', dialCode: '+250', currency: 'RWF', defaultNetwork: 'intl_card', phonePlaceholder: '+250781234567', flag: '🇷🇼' },
  { code: 'GH', name: 'Ghana', dialCode: '+233', currency: 'GHS', defaultNetwork: 'intl_card', phonePlaceholder: '+233241234567', flag: '🇬🇭' },
  { code: 'NG', name: 'Nigeria', dialCode: '+234', currency: 'NGN', defaultNetwork: 'intl_card', phonePlaceholder: '+2348012345678', flag: '🇳🇬' },
  { code: 'ZA', name: 'South Africa', dialCode: '+27', currency: 'ZAR', defaultNetwork: 'intl_card', phonePlaceholder: '+27821234567', flag: '🇿🇦' },
  { code: 'ZM', name: 'Zambia', dialCode: '+260', currency: 'ZMW', defaultNetwork: 'intl_card', phonePlaceholder: '+260971234567', flag: '🇿🇲' },
  { code: 'MW', name: 'Malawi', dialCode: '+265', currency: 'MWK', defaultNetwork: 'intl_card', phonePlaceholder: '+265991234567', flag: '🇲🇼' },
  { code: 'CD', name: 'DR Congo', dialCode: '+243', currency: 'CDF', defaultNetwork: 'intl_card', phonePlaceholder: '+243811234567', flag: '🇨🇩' },
  { code: 'ET', name: 'Ethiopia', dialCode: '+251', currency: 'ETB', defaultNetwork: 'intl_card', phonePlaceholder: '+251911234567', flag: '🇪🇹' },
  { code: 'CM', name: 'Cameroon', dialCode: '+237', currency: 'XAF', defaultNetwork: 'intl_card', phonePlaceholder: '+237671234567', flag: '🇨🇲' },
  { code: 'CI', name: "Cote d'Ivoire", dialCode: '+225', currency: 'XOF', defaultNetwork: 'intl_card', phonePlaceholder: '+225071234567', flag: '🇨🇮' },
  { code: 'SN', name: 'Senegal', dialCode: '+221', currency: 'XOF', defaultNetwork: 'intl_card', phonePlaceholder: '+221771234567', flag: '🇸🇳' },
  { code: 'BW', name: 'Botswana', dialCode: '+267', currency: 'BWP', defaultNetwork: 'intl_card', phonePlaceholder: '+26771123456', flag: '🇧🇼' },
  { code: 'ZW', name: 'Zimbabwe', dialCode: '+263', currency: 'USD', defaultNetwork: 'intl_card', phonePlaceholder: '+263771234567', flag: '🇿🇼' },
  { code: 'GB', name: 'United Kingdom', dialCode: '+44', currency: 'GBP', defaultNetwork: 'intl_card', phonePlaceholder: '+447911123456', flag: '🇬🇧' },
  { code: 'US', name: 'United States', dialCode: '+1', currency: 'USD', defaultNetwork: 'intl_card', phonePlaceholder: '+12025550123', flag: '🇺🇸' },
  { code: 'IN', name: 'India', dialCode: '+91', currency: 'INR', defaultNetwork: 'intl_card', phonePlaceholder: '+919812345678', flag: '🇮🇳' },
  { code: 'AE', name: 'United Arab Emirates', dialCode: '+971', currency: 'AED', defaultNetwork: 'intl_card', phonePlaceholder: '+971501234567', flag: '🇦🇪' },
  { code: 'DE', name: 'Germany', dialCode: '+49', currency: 'EUR', defaultNetwork: 'intl_card', phonePlaceholder: '+4915123456789', flag: '🇩🇪' },
  { code: 'FR', name: 'France', dialCode: '+33', currency: 'EUR', defaultNetwork: 'intl_card', phonePlaceholder: '+33612345678', flag: '🇫🇷' },
  { code: 'GLOBAL', name: 'Other Country (Global)', dialCode: '+', currency: 'USD', defaultNetwork: 'intl_card', phonePlaceholder: '+CountryCodeNumber', flag: '🌍' },
];

export function getCountryOption(code?: string | null): CountryOption {
  const upper = (code || 'KE').trim().toUpperCase();
  return COUNTRY_OPTIONS.find((c) => c.code === upper) || COUNTRY_OPTIONS[0];
}

export function cleanPhoneInput(raw: string): string {
  return String(raw || '').replace(/[\s\-().]/g, '').trim();
}

export function inferKenyanNetworkFromLocal(localKe: string): KenyanMobileNetwork {
  // Note: Kenyan mobile number portability means prefix is only an initial hint; user can override.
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

export function hasDuplicateCountryCode(raw: string): boolean {
  const clean = cleanPhoneInput(raw).replace(/^\+/, '');
  return /^(?:254254|256256|255255|250250)/.test(clean);
}

export function inferCountryFromPhone(phone?: string | null): CountryOption {
  const clean = cleanPhoneInput(phone || '');
  if (!clean) return COUNTRY_OPTIONS[0];
  // Explicitly match foreign dial codes first so international numbers are never misclassified as Kenyan
  if (/^(\+|00)?(256|255|250|233|234|27|260|265|243|251|237|225|221|267|263|44|1|91|971|49|33)/.test(clean)) {
    const normalizedPlus = clean.startsWith('00') ? `+${clean.slice(2)}` : clean.startsWith('+') ? clean : `+${clean}`;
    const sorted = [...COUNTRY_OPTIONS]
      .filter((c) => c.dialCode.length > 1 && c.code !== 'KE')
      .sort((a, b) => b.dialCode.length - a.dialCode.length);
    const found = sorted.find((c) => normalizedPlus.startsWith(c.dialCode));
    if (found) return found;
  }
  if (/^(?:0(?:10|11|7[012456789])|\+?254(?:10|11|7[012456789]))/.test(clean)) {
    return getCountryOption('KE');
  }
  const sorted = [...COUNTRY_OPTIONS]
    .filter((c) => c.dialCode.length > 1)
    .sort((a, b) => b.dialCode.length - a.dialCode.length);
  const withPlus = clean.startsWith('+') ? clean : `+${clean}`;
  const found = sorted.find((c) => withPlus.startsWith(c.dialCode));
  return found || getCountryOption('GLOBAL');
}

export function extractPhoneFromAuthEmail(email?: string | null): string {
  if (!email) return '';
  const keMatch = email.trim().match(/^(254(?:10|11|7[012456789])\d{7})@phone\.swaribet\.ke$/i);
  if (keMatch) {
    return `0${keMatch[1].slice(3)}`;
  }
  const intlMatch = email.trim().match(/^([1-9]\d{6,14})@phone\.swaribet\.ke$/i);
  if (intlMatch) {
    return `+${intlMatch[1]}`;
  }
  return '';
}

export function normalizeKenyanPhoneForStorage(raw: string): string {
  const clean = cleanPhoneInput(raw);
  if (!clean) return '';

  const fromAuthEmail = extractPhoneFromAuthEmail(clean);
  if (fromAuthEmail) return fromAuthEmail;

  // Never silently accept or rewrite duplicate country code (e.g. +254254712345678)
  if (hasDuplicateCountryCode(clean)) {
    return '';
  }

  // Strictly reject foreign dial codes
  if (/^(?:\+|00)(?!254)\d+/.test(clean)) {
    return '';
  }

  // 07XXXXXXXX / 01XXXXXXXX (valid prefixes)
  if (/^0(?:10|11|7[012456789])\d{7}$/.test(clean)) {
    return clean;
  }
  // +2547XXXXXXXX / 2547XXXXXXXX / +2541XXXXXXXX / 2541XXXXXXXX
  const intlKe = clean.match(/^\+?254((?:10|11|7[012456789])\d{7})$/);
  if (intlKe) {
    return `0${intlKe[1]}`;
  }
  return '';
}

export function normalizePhoneForStorage(raw: string, countryCode?: string): string {
  const clean = cleanPhoneInput(raw);
  if (!clean) return '';

  const fromAuthEmail = extractPhoneFromAuthEmail(clean);
  if (fromAuthEmail) return fromAuthEmail;

  if (hasDuplicateCountryCode(clean)) {
    return clean;
  }

  const ke = normalizeKenyanPhoneForStorage(clean);
  if (ke) {
    return ke;
  }

  // If user selected Kenya explicitly and entered something starting with 0 / +254 / 254, do NOT mangle invalid Kenyan prefixes into +<digits>
  const upperCc = (countryCode || '').trim().toUpperCase();
  if (upperCc === 'KE' && /^(?:0|\+?254)/.test(clean)) {
    return clean;
  }

  // Strip 00 international prefix if entered (00256... -> +256...)
  const candidate = clean.startsWith('00') ? `+${clean.slice(2)}` : clean;

  if (candidate.startsWith('0') && upperCc && upperCc !== 'KE' && upperCc !== 'GLOBAL') {
    const country = getCountryOption(upperCc);
    if (country.dialCode.startsWith('+') && country.dialCode.length > 1) {
      const localDigits = candidate.replace(/^0+/, '').replace(/\D/g, '');
      if (localDigits.length >= 6 && localDigits.length <= 12) {
        return `${country.dialCode}${localDigits}`;
      }
    }
  }

  if (!candidate.startsWith('+') && /^[1-9]\d{6,14}$/.test(candidate)) {
    const country = upperCc ? getCountryOption(upperCc) : null;
    if (
      country &&
      country.dialCode.length > 1 &&
      !candidate.startsWith(country.dialCode.slice(1)) &&
      candidate.length <= 10
    ) {
      return `${country.dialCode}${candidate}`;
    }
    return `+${candidate}`;
  }

  if (candidate.startsWith('+')) {
    return `+${candidate.slice(1).replace(/\D/g, '')}`;
  }

  return candidate;
}

export function parseAndValidatePhone(
  raw: string,
  countryCode = 'KE',
  overrideNetwork?: KenyanMobileNetwork
): ParsedPhoneResult {
  const clean = cleanPhoneInput(raw);
  if (!clean) {
    return {
      valid: false,
      isKenyan: countryCode.toUpperCase() === 'KE',
      detectedCountry: countryCode.toUpperCase() || 'KE',
      normalizedSasaPay: '',
      localKe: null,
      e164: '',
      detectedNetwork: null,
      networkCode: null,
      networkNote: '',
      error: 'Enter a valid mobile phone number.',
    };
  }

  if (hasDuplicateCountryCode(clean)) {
    return {
      valid: false,
      isKenyan: /^(?:\+?254254)/.test(clean),
      detectedCountry: /^(?:\+?254254)/.test(clean) ? 'KE' : countryCode.toUpperCase(),
      normalizedSasaPay: '',
      localKe: null,
      e164: '',
      detectedNetwork: null,
      networkCode: null,
      networkNote: '',
      error: 'Duplicate country code detected (e.g. 254254...). Enter 07XXXXXXXX, 01XXXXXXXX, or +254XXXXXXXXX once.',
    };
  }

  if (/[^\d+]/.test(clean) || (clean.lastIndexOf('+') > 0)) {
    return {
      valid: false,
      isKenyan: countryCode.toUpperCase() === 'KE',
      detectedCountry: countryCode.toUpperCase(),
      normalizedSasaPay: '',
      localKe: null,
      e164: '',
      detectedNetwork: null,
      networkCode: null,
      networkNote: '',
      error: 'Phone number may only contain digits and a leading + sign.',
    };
  }

  const localKe = normalizeKenyanPhoneForStorage(clean);
  if (localKe) {
    const normalizedSasaPay = `254${localKe.slice(1)}`;
    const detected = overrideNetwork || inferKenyanNetworkFromLocal(localKe);
    return {
      valid: true,
      isKenyan: true,
      detectedCountry: 'KE',
      normalizedSasaPay,
      localKe,
      e164: `+${normalizedSasaPay}`,
      detectedNetwork: detected,
      networkCode: SASAPAY_NETWORK_CODES[detected],
      networkNote: 'Prefix is a hint only; verify carrier matches your active SIM.',
    };
  }

  const upperCc = countryCode.trim().toUpperCase();
  const isExplicitlyKenyanAttempt = upperCc === 'KE' && !/^(?:\+|00)(?!254)/.test(clean);
  if (isExplicitlyKenyanAttempt || /^(?:\+|00)?254/.test(clean)) {
    return {
      valid: false,
      isKenyan: true,
      detectedCountry: 'KE',
      normalizedSasaPay: '',
      localKe: null,
      e164: '',
      detectedNetwork: null,
      networkCode: null,
      networkNote: '',
      error: 'Enter a valid Kenyan number (07XXXXXXXX, 01XXXXXXXX, 254XXXXXXXXX, or +254XXXXXXXXX) with prefix 010, 011, 070–072, or 074–079.',
    };
  }

  const normalized = normalizePhoneForStorage(clean, upperCc);
  if (!INTERNATIONAL_PHONE_REGEX.test(normalized)) {
    return {
      valid: false,
      isKenyan: false,
      detectedCountry: upperCc || 'GLOBAL',
      normalizedSasaPay: '',
      localKe: null,
      e164: '',
      detectedNetwork: null,
      networkCode: null,
      networkNote: '',
      error: `Enter a valid international number with country code (e.g. ${getCountryOption(upperCc).phonePlaceholder}).`,
    };
  }

  const inferred = inferCountryFromPhone(normalized);
  const digits = normalized.replace(/^\+/, '');
  return {
    valid: true,
    isKenyan: false,
    detectedCountry: inferred.code !== 'GLOBAL' ? inferred.code : upperCc || 'GLOBAL',
    normalizedSasaPay: digits,
    localKe: null,
    e164: normalized,
    detectedNetwork: null,
    networkCode: null,
    networkNote: 'International mobile-money networks are not assumed supported by SasaPay.',
  };
}

export function isValidKenyanPhone(raw: string): boolean {
  return Boolean(normalizeKenyanPhoneForStorage(raw));
}

export function isValidPhoneNumber(raw: string, countryCode?: string): boolean {
  if (countryCode && countryCode.toUpperCase() === 'KE') {
    return parseAndValidatePhone(raw, 'KE').valid;
  }
  return parseAndValidatePhone(raw, countryCode || 'GLOBAL').valid;
}

export function toCanonicalPhone(raw: string, countryCode?: string): string {
  const parsed = parseAndValidatePhone(raw, countryCode || 'KE');
  if (parsed.valid) return parsed.normalizedSasaPay;
  const fallback = normalizePhoneForStorage(raw, countryCode).replace(/^\+/, '');
  return fallback.replace(/\D/g, '');
}

export function toE164Phone(raw: string, countryCode?: string): string {
  const digits = toCanonicalPhone(raw, countryCode);
  return digits ? `+${digits}` : '';
}

export function phoneToAuthEmail(raw: string, countryCode?: string): string {
  return `${toCanonicalPhone(raw, countryCode)}@phone.swaribet.ke`;
}

export function saveLocalPhone(uid: string | undefined, phone: string, countryCode?: string): void {
  const parsed = parseAndValidatePhone(phone, countryCode || 'KE');
  if (!parsed.valid) return;
  const toSave = parsed.localKe || parsed.e164;
  try {
    if (uid) {
      localStorage.setItem(`${PHONE_STORAGE_PREFIX}${uid}`, toSave);
    }
    localStorage.setItem(LAST_PHONE_KEY, toSave);
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function readSavedPhone(uid?: string): string {
  try {
    if (uid) {
      const userSaved = localStorage.getItem(`${PHONE_STORAGE_PREFIX}${uid}`) || '';
      return parseAndValidatePhone(userSaved, 'GLOBAL').valid ? userSaved : '';
    }
    const last = localStorage.getItem(LAST_PHONE_KEY) || '';
    if (parseAndValidatePhone(last, 'GLOBAL').valid) {
      return last;
    }
  } catch {
    // Ignore storage errors
  }
  return '';
}

export function saveLocalCountry(uid: string | undefined, countryCode: string): void {
  const code = getCountryOption(countryCode).code;
  try {
    if (uid) {
      localStorage.setItem(`${COUNTRY_STORAGE_PREFIX}${uid}`, code);
    }
    localStorage.setItem(LAST_COUNTRY_KEY, code);
  } catch {
    // Ignore storage errors
  }
}

export function readSavedCountry(uid?: string): string {
  try {
    if (uid) {
      const userSaved = localStorage.getItem(`${COUNTRY_STORAGE_PREFIX}${uid}`);
      if (userSaved) return getCountryOption(userSaved).code;
    }
    const last = localStorage.getItem(LAST_COUNTRY_KEY);
    if (last) return getCountryOption(last).code;
  } catch {
    // Ignore storage errors
  }
  return 'KE';
}
