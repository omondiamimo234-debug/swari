import { CountryOption } from '../types/sportsbook';

const PHONE_STORAGE_PREFIX = 'swaribet_phone_';
const LAST_PHONE_KEY = 'swaribet_last_phone';
const COUNTRY_STORAGE_PREFIX = 'swaribet_country_';
const LAST_COUNTRY_KEY = 'swaribet_last_country';

export const KENYAN_PHONE_REGEX = /^(07|01|2547|2541|\+2547|\+2541)[0-9]{8}$/;
export const INTERNATIONAL_PHONE_REGEX = /^(\+?[1-9][0-9]{6,14}|0[17][0-9]{8})$/;

export const COUNTRY_OPTIONS: CountryOption[] = [
  { code: 'KE', name: 'Kenya', dialCode: '+254', currency: 'KES', defaultNetwork: 'mpesa_ke', phonePlaceholder: '0712345678 or +254712345678', flag: '🇰🇪' },
  { code: 'UG', name: 'Uganda', dialCode: '+256', currency: 'UGX', defaultNetwork: 'mtn_ug', phonePlaceholder: '+256771234567', flag: '🇺🇬' },
  { code: 'TZ', name: 'Tanzania', dialCode: '+255', currency: 'TZS', defaultNetwork: 'mpesa_tz', phonePlaceholder: '+255712345678', flag: '🇹🇿' },
  { code: 'RW', name: 'Rwanda', dialCode: '+250', currency: 'RWF', defaultNetwork: 'mtn_rw', phonePlaceholder: '+250781234567', flag: '🇷🇼' },
  { code: 'GH', name: 'Ghana', dialCode: '+233', currency: 'GHS', defaultNetwork: 'mtn_gh', phonePlaceholder: '+233241234567', flag: '🇬🇭' },
  { code: 'NG', name: 'Nigeria', dialCode: '+234', currency: 'NGN', defaultNetwork: 'bank_ng', phonePlaceholder: '+2348012345678', flag: '🇳🇬' },
  { code: 'ZA', name: 'South Africa', dialCode: '+27', currency: 'ZAR', defaultNetwork: 'bank_za', phonePlaceholder: '+27821234567', flag: '🇿🇦' },
  { code: 'ZM', name: 'Zambia', dialCode: '+260', currency: 'ZMW', defaultNetwork: 'mtn_zm', phonePlaceholder: '+260971234567', flag: '🇿🇲' },
  { code: 'MW', name: 'Malawi', dialCode: '+265', currency: 'MWK', defaultNetwork: 'airtel_mw', phonePlaceholder: '+265991234567', flag: '🇲🇼' },
  { code: 'CD', name: 'DR Congo', dialCode: '+243', currency: 'CDF', defaultNetwork: 'mpesa_cd', phonePlaceholder: '+243811234567', flag: '🇨🇩' },
  { code: 'ET', name: 'Ethiopia', dialCode: '+251', currency: 'ETB', defaultNetwork: 'telebirr_et', phonePlaceholder: '+251911234567', flag: '🇪🇹' },
  { code: 'CM', name: 'Cameroon', dialCode: '+237', currency: 'XAF', defaultNetwork: 'mtn_cm', phonePlaceholder: '+237671234567', flag: '🇨🇲' },
  { code: 'CI', name: "Cote d'Ivoire", dialCode: '+225', currency: 'XOF', defaultNetwork: 'mtn_ci', phonePlaceholder: '+225071234567', flag: '🇨🇮' },
  { code: 'SN', name: 'Senegal', dialCode: '+221', currency: 'XOF', defaultNetwork: 'wave_sn', phonePlaceholder: '+221771234567', flag: '🇸🇳' },
  { code: 'BW', name: 'Botswana', dialCode: '+267', currency: 'BWP', defaultNetwork: 'orange_bw', phonePlaceholder: '+26771123456', flag: '🇧🇼' },
  { code: 'ZW', name: 'Zimbabwe', dialCode: '+263', currency: 'USD', defaultNetwork: 'ecocash_zw', phonePlaceholder: '+263771234567', flag: '🇿🇼' },
  { code: 'GB', name: 'United Kingdom', dialCode: '+44', currency: 'GBP', defaultNetwork: 'bank_gb', phonePlaceholder: '+447911123456', flag: '🇬🇧' },
  { code: 'US', name: 'United States', dialCode: '+1', currency: 'USD', defaultNetwork: 'bank_us', phonePlaceholder: '+12025550123', flag: '🇺🇸' },
  { code: 'IN', name: 'India', dialCode: '+91', currency: 'INR', defaultNetwork: 'upi_in', phonePlaceholder: '+919812345678', flag: '🇮🇳' },
  { code: 'AE', name: 'United Arab Emirates', dialCode: '+971', currency: 'AED', defaultNetwork: 'bank_ae', phonePlaceholder: '+971501234567', flag: '🇦🇪' },
  { code: 'DE', name: 'Germany', dialCode: '+49', currency: 'EUR', defaultNetwork: 'sepa_eu', phonePlaceholder: '+4915123456789', flag: '🇩🇪' },
  { code: 'FR', name: 'France', dialCode: '+33', currency: 'EUR', defaultNetwork: 'sepa_eu', phonePlaceholder: '+33612345678', flag: '🇫🇷' },
  { code: 'GLOBAL', name: 'Other Country (Global)', dialCode: '+', currency: 'USD', defaultNetwork: 'international', phonePlaceholder: '+CountryCodeNumber', flag: '🌍' },
];

export function getCountryOption(code?: string | null): CountryOption {
  const upper = (code || 'KE').trim().toUpperCase();
  return COUNTRY_OPTIONS.find((c) => c.code === upper) || COUNTRY_OPTIONS[0];
}

export function inferCountryFromPhone(phone?: string | null): CountryOption {
  const clean = cleanPhoneInput(phone || '');
  if (!clean) return COUNTRY_OPTIONS[0];
  if (/^(07|01|254|\+254)/.test(clean)) return getCountryOption('KE');
  const sorted = [...COUNTRY_OPTIONS]
    .filter((c) => c.dialCode.length > 1)
    .sort((a, b) => b.dialCode.length - a.dialCode.length);
  const withPlus = clean.startsWith('+') ? clean : `+${clean}`;
  const found = sorted.find((c) => withPlus.startsWith(c.dialCode));
  return found || getCountryOption('GLOBAL');
}

export function cleanPhoneInput(raw: string): string {
  return raw.replace(/[\s\-()]/g, '').trim();
}

export function extractPhoneFromAuthEmail(email?: string | null): string {
  if (!email) return '';
  const keMatch = email.trim().match(/^(254(?:7|1)\d{8})@phone\.swaribet\.ke$/i);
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

  // +25407XXXXXXXX / 25407XXXXXXXX -> 07XXXXXXXX
  if (/^\+?2540([71]\d{8})$/.test(clean)) {
    return `0${clean.replace(/^\+?2540/, '')}`;
  }
  // 7XXXXXXXX / 1XXXXXXXX (9 digits missing leading 0) -> 07XXXXXXXX
  if (/^([71]\d{8})$/.test(clean)) {
    return `0${clean}`;
  }
  // +2547XXXXXXXX / 2547XXXXXXXX -> keep canonical 07XXXXXXXX
  if (/^\+?254([71]\d{8})$/.test(clean)) {
    const digits = clean.replace(/^\+?254/, '');
    return `0${digits}`;
  }
  return clean;
}

export function normalizePhoneForStorage(raw: string, countryCode?: string): string {
  const clean = cleanPhoneInput(raw);
  if (!clean) return '';

  const fromAuthEmail = extractPhoneFromAuthEmail(clean);
  if (fromAuthEmail) return fromAuthEmail;

  const ke = normalizeKenyanPhoneForStorage(clean);
  if (KENYAN_PHONE_REGEX.test(ke)) {
    return ke;
  }

  // Strip 00 international prefix if entered (00256... -> +256...)
  let candidate = clean.startsWith('00') ? `+${clean.slice(2)}` : clean;

  // If user chose a specific country and entered a local number starting with 0 (non-KE), prepend its dialCode
  if (candidate.startsWith('0') && countryCode && countryCode !== 'KE' && countryCode !== 'GLOBAL') {
    const country = getCountryOption(countryCode);
    if (country.dialCode.startsWith('+') && country.dialCode.length > 1) {
      const localDigits = candidate.replace(/^0+/, '').replace(/\D/g, '');
      if (localDigits.length >= 6) {
        return `${country.dialCode}${localDigits}`;
      }
    }
  }

  // If digits without '+' and matches country local length, attach dialCode
  if (!candidate.startsWith('+') && /^[1-9]\d{6,14}$/.test(candidate)) {
    const country = countryCode ? getCountryOption(countryCode) : null;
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

export function isValidKenyanPhone(raw: string): boolean {
  const normalized = normalizeKenyanPhoneForStorage(raw);
  return KENYAN_PHONE_REGEX.test(normalized);
}

export function isValidPhoneNumber(raw: string, countryCode?: string): boolean {
  const normalized = normalizePhoneForStorage(raw, countryCode);
  return INTERNATIONAL_PHONE_REGEX.test(normalized);
}

export function toCanonicalPhone(raw: string, countryCode?: string): string {
  const normalized = normalizePhoneForStorage(raw, countryCode).replace(/^\+/, '');
  if (normalized.startsWith('0') && normalized.length === 10) {
    return `254${normalized.slice(1)}`;
  }
  return normalized.replace(/\D/g, '');
}

export function toE164Phone(raw: string, countryCode?: string): string {
  const digits = toCanonicalPhone(raw, countryCode);
  return digits ? `+${digits}` : '';
}

export function phoneToAuthEmail(raw: string, countryCode?: string): string {
  return `${toCanonicalPhone(raw, countryCode)}@phone.swaribet.ke`;
}

export function saveLocalPhone(uid: string | undefined, phone: string, countryCode?: string): void {
  const normalized = normalizePhoneForStorage(phone, countryCode);
  if (!normalized || !INTERNATIONAL_PHONE_REGEX.test(normalized)) return;
  try {
    if (uid) {
      localStorage.setItem(`${PHONE_STORAGE_PREFIX}${uid}`, normalized);
    }
    localStorage.setItem(LAST_PHONE_KEY, normalized);
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function readSavedPhone(uid?: string): string {
  try {
    if (uid) {
      const userSaved = localStorage.getItem(`${PHONE_STORAGE_PREFIX}${uid}`) || '';
      return isValidPhoneNumber(userSaved) ? normalizePhoneForStorage(userSaved) : '';
    }
    const last = localStorage.getItem(LAST_PHONE_KEY) || '';
    if (isValidPhoneNumber(last)) {
      return normalizePhoneForStorage(last);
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
