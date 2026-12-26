import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  EmailAuthProvider,
  User as FirebaseUser,
  createUserWithEmailAndPassword,
  getRedirectResult,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updatePassword,
  updateProfile,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Flame,
  Gamepad2,
  Home,
  MessageSquare,
  Moon,
  PlayCircle,
  Receipt,
  Search,
  ShieldCheck,
  Sparkles,
  Sun,
  Trophy,
  Tv,
  User,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import { withAssetVersion } from './utils/assetVersion';
import {
  getNotificationPermissionState,
  playNotificationChime,
  requestAppNotificationPermission,
  showLockscreenNotification,
  unlockNotificationAudio,
} from './utils/notifications';
import {
  enablePushNotifications,
  getBrowserNotificationPermission,
  reportVerifiedBetStatusEvent,
  subscribeForegroundMessages,
} from './utils/fcmPush';
import {
  buildApiUrl,
  isExternalApiConfigured,
  normalizeValidApiBaseUrl,
  readApiResponse,
  setRuntimeApiBaseUrl,
  subscribeApiBaseUrlChange,
} from './utils/apiConfig';
import { unlockCrashAudio } from './utils/crashAudio';
import { AuthView } from './components/AuthView';
import { BetSlipPanel } from './components/BetSlipPanel';
import { FlashAdvertOverlay } from './components/FlashAdvertOverlay';
import { AdSenseZone } from './components/AdSenseZone';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import type { JackpotTicketSubmission } from './components/JackpotsView';
import { LeftSidebar } from './components/LeftSidebar';
import type { UploadcareDraftEntry } from './components/MediaUploaderCard';
import { MyBetsView } from './components/MyBetsView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { OpeningSplash } from './components/OpeningSplash';
import { PWAAutoInstallBanner } from './components/PWAAutoInstallBanner';
import { PWAInstallButton } from './components/PWAInstallButton';
import { NotificationOptInPrompt } from './components/NotificationOptInPrompt';
import { MessagesView } from './components/MessagesView';
import {
  NotificationMessageItem,
  OverscreenNotificationToast,
} from './components/NotificationsInboxModal';
import { SportsView } from './components/SportsView';
import { SupportModal, SupportTopic } from './components/SupportModal';
import { WalletActionResult, WalletModal } from './components/WalletModal';
import { CrashBetProvider } from './context/CrashBetContext';
import { CASINO_GAMES, JACKPOT_POOLS } from './data/sportsbookData';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  isDegradableFirestoreError,
  isFirestoreOfflineError,
  isPermissionDeniedError,
  OperationType,
} from './firebase';
import {
  AdminApiIntegrations,
  AdminDepositAccount,
  AdminWalletAdjustmentRecord,
  BetEvaluationResult,
  BetSelection,
  CasinoGame,
  FlashAdvertPoster,
  FootballHubData,
  FootballMatchDetails,
  JackpotPool,
  LogoHistoryEntry,
  ManualDepositRequest,
  MatchItem,
  NavSection,
  OddsOption,
  OpeningAnimationStyle,
  PaymentGatewayConfig,
  PaymentGatewaysMap,
  PaymentProviderId,
  PlacedBet,
  PublicGatewayOption,
  SiteConfig,
  SportId,
  SportsApiIntegration,
  UploadedMediaRecord,
  WalletLedgerEntry,
  WalletTransaction,
  WelcomeBonusStatus,
} from './types/sportsbook';
import {
  defaultSportDurationMs,
  evaluateOpenBets,
  formatNairobiKickoff,
  persistTicketMetadata,
} from './utils/betMetadata';
import {
  getMatchBetLock,
  matchesSelectedLeague,
  OddsTrendMap,
  tickLiveMatchOdds,
} from './utils/matchRules';
import {
  extractPhoneFromAuthEmail,
  getCountryOption,
  inferCountryFromPhone,
  isValidPhoneNumber,
  normalizePhoneForStorage as normalizeIntlPhoneForStorage,
  phoneToAuthEmail,
  readSavedCountry,
  readSavedPhone,
  saveLocalCountry,
  saveLocalPhone,
} from './utils/phone';
import { safeParseJson } from './utils/safeFetch';
import {
  PendingWalletOp,
  readPersistedUserBets,
  readPersistedUserWallet,
  sanitizePlacedBet,
  writePersistedUserBets,
  writePersistedUserWallet,
} from './utils/walletPersistence';

function lazyWithRetry<T extends React.ComponentType<any>>(
  factory: () => Promise<{ default: T }>,
  retries = 2,
  delayMs = 500
) {
  return lazy(async () => {
    let lastError: unknown;
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        return await factory();
      } catch (err) {
        lastError = err;
        if (attempt < retries) {
          await new Promise((resolve) => window.setTimeout(resolve, delayMs * (attempt + 1)));
        }
      }
    }
    // If a dynamic module fails to fetch due to a server restart or updated bundle hash,
    // reload cleanly once (guarded to avoid loops).
    try {
      const msg = String((lastError as Error)?.message || lastError || '');
      const isChunkFetchErr =
        /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module/i.test(
          msg
        );
      const lastReloadAt = Number(window.sessionStorage.getItem('swari_chunk_reload_at') || '0');
      if (isChunkFetchErr && Date.now() - lastReloadAt > 15000) {
        window.sessionStorage.setItem('swari_chunk_reload_at', String(Date.now()));
        window.location.reload();
        return await new Promise<{ default: T }>(() => {});
      }
    } catch {
      // Ignore storage access errors
    }
    throw lastError;
  });
}

function withTimeoutMs<T>(promise: Promise<T>, ms: number, label = 'Request'): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(new Error(`${label} timed out after ${Math.round(ms / 1000)}s.`));
    }, ms);
    promise.then(
      (val) => {
        window.clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        window.clearTimeout(timer);
        reject(err);
      }
    );
  });
}

async function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit = {},
  timeoutMs = 15_000,
  externalSignal?: AbortSignal
): Promise<Response> {
  const controller = new AbortController();
  let timedOut = false;
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }
  const timer = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } catch (err) {
    if (timedOut) {
      throw new Error(`Request timed out after ${Math.round(timeoutMs / 1000)}s.`);
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

function sleepAbortable(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return Promise.resolve();
  return new Promise<void>((resolve) => {
    const onAbort = () => {
      window.clearTimeout(timer);
      resolve();
    };
    const timer = window.setTimeout(() => {
      if (signal) signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    if (signal) {
      signal.addEventListener('abort', onAbort, { once: true });
    }
  });
}


const AdminStudioView = lazyWithRetry(() =>
  import('./components/AdminStudioView').then((m) => ({ default: m.AdminStudioView }))
);
const CasinoGamePlayView = lazyWithRetry(() =>
  import('./components/CasinoGamePlayView').then((m) => ({ default: m.CasinoGamePlayView }))
);
const CasinoView = lazyWithRetry(() =>
  import('./components/CasinoView').then((m) => ({ default: m.CasinoView }))
);
const CrashGameArena = lazyWithRetry(() =>
  import('./components/CrashGameArena').then((m) => ({ default: m.CrashGameArena }))
);
const JackpotsView = lazyWithRetry(() =>
  import('./components/JackpotsView').then((m) => ({ default: m.JackpotsView }))
);
const MatchDetailView = lazyWithRetry(() =>
  import('./components/MatchDetailView').then((m) => ({ default: m.MatchDetailView }))
);
const ProfileView = lazyWithRetry(() =>
  import('./components/ProfileView').then((m) => ({ default: m.ProfileView }))
);
const VirtualsView = lazyWithRetry(() =>
  import('./components/VirtualsView').then((m) => ({ default: m.VirtualsView }))
);

const THEME_PREF_KEY = 'swaribet_dark_mode';
const PENDING_REF_KEY = 'swaribet_pending_ref';
const PENDING_GOOGLE_CTX_KEY = 'swaribet_google_ctx';
const MATCHES_CACHE_KEY = 'swaribet_cache_matches_v1';
const SITE_CONFIG_CACHE_KEY = 'swaribet_cache_site_config_v1';
const JACKPOTS_CACHE_KEY = 'swaribet_cache_jackpots_v1';
const PAYMENT_STATUS_CACHE_KEY = 'swaribet_cache_pay_status_v1';
const ADMIN_EMAILS = ['amivoncompanyltd@gmail.com'];

const DEFAULT_BRAND_LOGO_URL = '/swaribet-logo.png';

const DEFAULT_SITE_CONFIG: SiteConfig = {
  siteName: 'SwariBet',
  logoUrl: DEFAULT_BRAND_LOGO_URL,
  faviconUrl: '/favicon-192x192.png',
  appLogoUrl: DEFAULT_BRAND_LOGO_URL,
  logoHistory: [],
  openingAnimation: 'kinetic',
  openingAnimationUrl: '',
  megaJackpotBgUrl: '',
  megaJackpotBgType: 'image',
  dailyJackpotBgUrl: '',
  dailyJackpotBgType: 'image',
  casinoBgUrl: '',
  casinoBgType: 'image',
  virtualsBgUrl: '',
  virtualsBgType: 'image',
  casinoGameImages: {},
  megaJackpotPrize: 50_000_000,
  megaJackpotStake: 99,
  dailyJackpotPrize: 2_500_000,
  dailyJackpotStake: 50,
  slides: [],
  adverts: [],
  flashAdverts: [],
  updatedAtIso: '',
};

const DEFAULT_ADMIN_INTEGRATIONS: AdminApiIntegrations = {
  payment: {
    primaryProvider: 'sasapay',
    gateways: {
      sasapay: {
        provider: 'sasapay',
        label: 'SasaPay',
        enabled: false,
        allowDeposit: true,
        allowWithdraw: true,
        environment: 'sandbox',
        baseUrl: 'https://sandbox.sasapay.app/api/v1',
        apiKey: '',
        secretKey: '',
        webhookSecret: '',
        merchantCode: '',
        paybillCode: '',
        tillCode: '',
        defaultMerchantType: 'paybill',
        callbackUrl: buildApiUrl('/api/sasapay/callback'),
        ipnUrl: buildApiUrl('/api/sasapay/ipn'),
        shortcode: '',
        passkey: '',
        initiatorName: '',
        securityCredential: '',
        depositPath: '/payments/request-payment/',
        withdrawPath: '/payments/b2c/',
        quotePath: '',
      },
      astropay: {
        provider: 'astropay',
        label: 'AstroPay',
        enabled: false,
        allowDeposit: true,
        allowWithdraw: true,
        environment: 'sandbox',
        baseUrl: 'https://onetouch-api-sandbox.astropay.com',
        apiKey: '',
        secretKey: '',
        webhookSecret: '',
        merchantCode: '',
        callbackUrl: buildApiUrl('/api/astropay/callback'),
        ipnUrl: buildApiUrl('/api/astropay/callback'),
        shortcode: '',
        passkey: '',
        initiatorName: '',
        securityCredential: '',
        depositPath: '/merchant/v1/deposit/init',
        withdrawPath: '/merchant/v2/cashout/init',
        quotePath: '',
      },
      paystack: {
        provider: 'paystack',
        label: 'Paystack',
        enabled: false,
        allowDeposit: true,
        allowWithdraw: true,
        environment: 'sandbox',
        baseUrl: 'https://api.paystack.co',
        apiKey: '',
        secretKey: '',
        webhookSecret: '',
        merchantCode: '',
        callbackUrl: buildApiUrl('/api/paystack/callback'),
        ipnUrl: buildApiUrl('/api/paystack/webhook'),
        shortcode: '',
        passkey: '',
        initiatorName: '',
        securityCredential: '',
        depositPath: '/charge',
        withdrawPath: '/transfer',
        quotePath: '/balance',
      },
      daraja: {
        provider: 'daraja',
        label: 'M-Pesa Daraja',
        enabled: false,
        allowDeposit: true,
        allowWithdraw: true,
        environment: 'sandbox',
        baseUrl: 'https://sandbox.safaricom.co.ke',
        apiKey: '',
        secretKey: '',
        webhookSecret: '',
        merchantCode: '',
        callbackUrl: buildApiUrl('/api/daraja/callback'),
        ipnUrl: buildApiUrl('/api/daraja/callback'),
        shortcode: '',
        passkey: '',
        initiatorName: '',
        securityCredential: '',
        depositPath: '/mpesa/stkpush/v1/processrequest',
        withdrawPath: '/mpesa/b2c/v3/paymentrequest',
        quotePath: '',
      },
      custom: {
        provider: 'custom',
        label: 'Custom Gateway',
        enabled: false,
        allowDeposit: true,
        allowWithdraw: true,
        environment: 'production',
        baseUrl: 'https://api.example.com/v1',
        apiKey: '',
        secretKey: '',
        webhookSecret: '',
        merchantCode: '',
        callbackUrl: buildApiUrl('/api/custom/callback'),
        ipnUrl: buildApiUrl('/api/custom/callback'),
        shortcode: '',
        passkey: '',
        initiatorName: '',
        securityCredential: '',
        depositPath: '/charges',
        withdrawPath: '/disbursements',
        quotePath: '/disbursements/quote',
      },
    },
  },
  sports: {
    provider: 'sportscore',
    baseUrl: '',
    apiKey: '',
    apiKeyHeader: 'X-Api-Key',
    liveEndpoint: '/api/v1/{sport}/live',
    fixturesEndpoint: '/api/v1/fixtures?sport={sport}&date={date}&limit=500',
  },
  updatedAtIso: '',
};

function siteConfigHasContent(cfg: Partial<SiteConfig> | null | undefined): boolean {
  if (!cfg) return false;
  return Boolean(
    cfg.logoUrl ||
      cfg.faviconUrl ||
      cfg.appLogoUrl ||
      cfg.openingAnimationUrl ||
      cfg.megaJackpotBgUrl ||
      cfg.dailyJackpotBgUrl ||
      cfg.casinoBgUrl ||
      cfg.virtualsBgUrl ||
      (cfg.casinoGameImages && Object.keys(cfg.casinoGameImages).length > 0) ||
      (Array.isArray(cfg.slides) && cfg.slides.length > 0) ||
      (Array.isArray(cfg.adverts) && cfg.adverts.length > 0) ||
      (Array.isArray(cfg.flashAdverts) && cfg.flashAdverts.length > 0) ||
      cfg.updatedAtIso
  );
}

function isAdminEmail(email?: string | null): boolean {
  return Boolean(email && ADMIN_EMAILS.includes(email.toLowerCase()));
}

interface UserProfileDoc {
  uid: string;
  phoneNumber: string;
  countryCode?: string;
  email: string;
  displayName: string;
  balance: number;
  fakeBalance?: number;
  welcomeBonusAvailable: boolean;
  dailyLimit: number;
  darkMode: boolean;
  role: 'player' | 'admin';
  avatarUuid?: string;
  referralCode?: string;
  referredBy?: string;
  referralCount?: number;
  referralEarnings?: number;
}

function generateCandidateReferralCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 6; i += 1) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `SW${suffix}`;
}

function isValidRefCodeFormat(code?: string | null): boolean {
  return Boolean(code && /^SW[A-Z0-9]{6}$/.test(code));
}

function readPendingReferralCode(): string {
  try {
    const raw = localStorage.getItem(PENDING_REF_KEY) || '';
    const clean = raw.trim().toUpperCase();
    return isValidRefCodeFormat(clean) ? clean : '';
  } catch {
    return '';
  }
}

function savePendingReferralCode(code: string): void {
  try {
    const clean = code.trim().toUpperCase();
    if (isValidRefCodeFormat(clean)) {
      localStorage.setItem(PENDING_REF_KEY, clean);
    }
  } catch {
    // Ignore storage errors
  }
}

function clearPendingReferralCode(): void {
  try {
    localStorage.removeItem(PENDING_REF_KEY);
  } catch {
    // Ignore
  }
}

function loadThemePref(): boolean {
  try {
    const raw = localStorage.getItem(THEME_PREF_KEY);
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
}

function readCachedJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeCachedJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota/storage errors
  }
}

function sanitizeOpeningStyle(raw: unknown): OpeningAnimationStyle {
  if (raw === 'emerald' || raw === 'gold' || raw === 'none' || raw === 'kinetic') {
    return raw;
  }
  return 'kinetic';
}

function hashLogoUrlKey(url: string): string {
  let h = 2166136261;
  for (let i = 0; i < url.length; i += 1) {
    h ^= url.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

function normalizeLogoHistoryList(
  rawList: unknown,
  fallbackUrls: Array<{ url: string; label: string; uploadedAtIso?: string }>
): LogoHistoryEntry[] {
  const seenUrls = new Set<string>();
  const seenIds = new Set<string>();
  const out: LogoHistoryEntry[] = [];
  const push = (urlRaw: unknown, idRaw?: unknown, labelRaw?: unknown, isoRaw?: unknown) => {
    const url = String(urlRaw || '').trim().slice(0, 500);
    if (!url || seenUrls.has(url)) return;
    seenUrls.add(url);
    const baseHash = `logo_${hashLogoUrlKey(url)}`;
    const rawStr = typeof idRaw === 'string' ? idRaw.trim().slice(0, 64) : '';
    let id = !rawStr || rawStr === 'logo_w1000x1000' || seenIds.has(rawStr) ? baseHash : rawStr;
    let suffix = 2;
    while (seenIds.has(id)) {
      id = `${baseHash}_${suffix++}`;
    }
    seenIds.add(id);
    const label = String(labelRaw || '').trim().slice(0, 60);
    const uploadedAtIso =
      typeof isoRaw === 'string' && isoRaw.trim() ? isoRaw : new Date().toISOString();
    out.push({ id, url, ...(label ? { label } : {}), uploadedAtIso });
  };
  if (Array.isArray(rawList)) {
    for (const item of rawList) {
      if (item && typeof item === 'object') {
        const rec = item as Partial<LogoHistoryEntry>;
        push(rec.url, rec.id, rec.label, rec.uploadedAtIso);
      }
      if (out.length >= 40) break;
    }
  }
  for (const fb of fallbackUrls) {
    if (out.length >= 40) break;
    push(fb.url, undefined, fb.label, fb.uploadedAtIso);
  }
  return out;
}

function normalizeSiteConfig(raw: Partial<SiteConfig> | null | undefined): SiteConfig {
  const logoUrl = String(raw?.logoUrl || '').trim() || DEFAULT_BRAND_LOGO_URL;
  const faviconUrl = String(raw?.faviconUrl || '').trim() || '/favicon-192x192.png';
  const appLogoUrl = String(raw?.appLogoUrl || '').trim() || logoUrl || DEFAULT_BRAND_LOGO_URL;
  const updatedAtIso = String(raw?.updatedAtIso || '');
  return {
    siteName: String(raw?.siteName || 'SwariBet'),
    logoUrl,
    faviconUrl,
    appLogoUrl,
    logoHistory: normalizeLogoHistoryList(raw?.logoHistory, [
      { url: logoUrl, label: 'Header Logo', uploadedAtIso: updatedAtIso || undefined },
      { url: faviconUrl, label: 'Browser Favicon', uploadedAtIso: updatedAtIso || undefined },
      { url: appLogoUrl, label: 'App Icon', uploadedAtIso: updatedAtIso || undefined },
    ]),
    openingAnimation: sanitizeOpeningStyle(raw?.openingAnimation),
    openingAnimationUrl: String(raw?.openingAnimationUrl || ''),
    megaJackpotBgUrl: String(raw?.megaJackpotBgUrl || ''),
    megaJackpotBgType: raw?.megaJackpotBgType === 'video' ? 'video' : 'image',
    dailyJackpotBgUrl: String(raw?.dailyJackpotBgUrl || ''),
    dailyJackpotBgType: raw?.dailyJackpotBgType === 'video' ? 'video' : 'image',
    casinoBgUrl: String(raw?.casinoBgUrl || ''),
    casinoBgType: raw?.casinoBgType === 'video' ? 'video' : 'image',
    virtualsBgUrl: String(raw?.virtualsBgUrl || ''),
    virtualsBgType: raw?.virtualsBgType === 'video' ? 'video' : 'image',
    casinoGameImages:
      raw?.casinoGameImages && typeof raw.casinoGameImages === 'object'
        ? Object.fromEntries(
            Object.entries(raw.casinoGameImages)
              .filter(([k, v]) => typeof k === 'string' && typeof v === 'string' && v.trim().length > 0)
              .map(([k, v]) => [k, String(v).trim()])
          )
        : {},
    megaJackpotPrize:
      typeof raw?.megaJackpotPrize === 'number' && Number.isFinite(raw.megaJackpotPrize) && raw.megaJackpotPrize >= 100
        ? Math.round(raw.megaJackpotPrize)
        : 50_000_000,
    megaJackpotStake:
      typeof raw?.megaJackpotStake === 'number' && Number.isFinite(raw.megaJackpotStake) && raw.megaJackpotStake >= 1
        ? Number(raw.megaJackpotStake.toFixed(2))
        : 99,
    dailyJackpotPrize:
      typeof raw?.dailyJackpotPrize === 'number' && Number.isFinite(raw.dailyJackpotPrize) && raw.dailyJackpotPrize >= 100
        ? Math.round(raw.dailyJackpotPrize)
        : 2_500_000,
    dailyJackpotStake:
      typeof raw?.dailyJackpotStake === 'number' && Number.isFinite(raw.dailyJackpotStake) && raw.dailyJackpotStake >= 1
        ? Number(raw.dailyJackpotStake.toFixed(2))
        : 50,
    slides: Array.isArray(raw?.slides) ? raw.slides : [],
    adverts: Array.isArray(raw?.adverts) ? raw.adverts : [],
    flashAdverts: Array.isArray(raw?.flashAdverts) ? raw.flashAdverts : [],
    updatedAtIso: String(raw?.updatedAtIso || ''),
  };
}

function isRecoverableWalletTxError(err: unknown): boolean {
  if (isDegradableFirestoreError(err)) return true;
  const msg = err instanceof Error ? err.message : String(err || '');
  return (
    msg.includes('User wallet profile not found') ||
    msg.includes('offline') ||
    msg.includes('unavailable')
  );
}

function makeDocId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function normalizePhoneForStorage(raw: string, countryCode?: string): string {
  return normalizeIntlPhoneForStorage(raw, countryCode);
}

function formatDisplayEmail(email?: string | null): string | undefined {
  if (!email || email.endsWith('@phone.swaribet.ke') || email.endsWith('@user.swaribet.ke')) {
    return undefined;
  }
  return email;
}

function mapFirebaseAuthError(err: unknown): string {
  const code = String((err as { code?: string })?.code || '');
  switch (code) {
    case 'auth/unauthorized-domain': {
      const host = typeof window !== 'undefined' ? window.location.hostname : 'this preview domain';
      return `Google Sign-In is blocked on this preview URL (${host}) until added in Firebase Console → Authentication → Settings → Authorized domains. Sign in or create an account using email or phone number and password above.`;
    }
    case 'auth/popup-blocked':
    case 'auth/operation-not-supported-in-this-environment':
      return 'Google Sign-In popup was blocked in this preview frame. Open this app in a full browser tab to sign in with Google, or sign in with your email/phone and password above.';
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not enabled yet in Firebase Console (Authentication → Sign-in method).';
    case 'auth/email-already-in-use':
      return 'An account with this phone number or email already exists. Sign in or reset your password.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect credentials. Please check your details and try again.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/invalid-email':
      return 'Enter a valid phone number or email address.';
    default:
      return err instanceof Error ? err.message : 'Authentication failed. Please try again.';
  }
}

function parseRoute(
  pathname: string,
  search: string
): { section: NavSection; game: CasinoGame | null; sport: SportId; matchId: string | null } {
  const clean = pathname.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(search);
  const sportParam = (params.get('sport') || 'all').toLowerCase();
  const validSports: SportId[] = [
    'all',
    'football',
    'basketball',
    'tennis',
    'cricket',
    'virtuals',
  ];
  const parsedSport: SportId = validSports.includes(sportParam as SportId)
    ? (sportParam as SportId)
    : 'all';

  if (clean.startsWith('/match/')) {
    const matchId = decodeURIComponent(clean.slice('/match/'.length));
    if (matchId) {
      return { section: 'match', game: null, sport: 'all', matchId };
    }
  }

  if (clean.startsWith('/casino/play/')) {
    const matched = CASINO_GAMES.find((g) => g.playPath === clean);
    if (matched) {
      return {
        section: matched.isFlagshipAviator ? 'aviator' : 'casino',
        game: matched,
        sport: 'all',
        matchId: null,
      };
    }
    return { section: 'casino', game: null, sport: 'all', matchId: null };
  }
  if (clean === '/casino') return { section: 'casino', game: null, sport: 'all', matchId: null };
  if (clean === '/aviator') {
    const aviator = CASINO_GAMES.find((g) => g.id === 'aviator') || CASINO_GAMES[0];
    return { section: 'aviator', game: aviator, sport: 'all', matchId: null };
  }
  if (clean === '/live') return { section: 'live', game: null, sport: 'all', matchId: null };
  if (clean === '/virtual' || clean === '/virtuals') {
    return { section: 'virtual', game: null, sport: 'all', matchId: null };
  }
  if (clean === '/jackpot' || clean === '/jackpots') {
    return { section: 'jackpots', game: null, sport: 'all', matchId: null };
  }
  if (clean === '/mybets') return { section: 'mybets', game: null, sport: 'all', matchId: null };
  if (clean === '/messages' || clean === '/notifications') {
    return { section: 'messages', game: null, sport: 'all', matchId: null };
  }
  if (clean === '/profile') return { section: 'profile', game: null, sport: 'all', matchId: null };
  if (clean === '/admin') return { section: 'admin', game: null, sport: 'all', matchId: null };
  if (clean === '/login') return { section: 'login', game: null, sport: 'all', matchId: null };
  if (clean === '/register') return { section: 'register', game: null, sport: 'all', matchId: null };
  return { section: 'sports', game: null, sport: parsedSport, matchId: null };
}

export default function App() {
  const initialRoute = parseRoute(window.location.pathname, window.location.search);

  // Capture ?ref=CODE from URL immediately
  const [pendingReferralCode, setPendingReferralCode] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    const refParam = (params.get('ref') || '').trim().toUpperCase();
    if (isValidRefCodeFormat(refParam)) {
      savePendingReferralCode(refParam);
      return refParam;
    }
    return readPendingReferralCode();
  });

  // Auth & Firestore synced user state
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authSignInProvider, setAuthSignInProvider] = useState<string | null>(null);
  const [profile, setProfile] = useState<UserProfileDoc | null>(null);
  const [placedBets, setPlacedBets] = useState<PlacedBet[]>([]);
  const placedBetsRef = useRef<PlacedBet[]>([]);
  placedBetsRef.current = placedBets;
  const optimisticBetIdsRef = useRef<Set<string>>(new Set());
  const serverSavedBetsRef = useRef<PlacedBet[]>([]);
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [serverDeposits, setServerDeposits] = useState<WalletTransaction[]>([]);
  const serverUnappliedFloorRef = useRef<number | null>(null);
  const activeUidRef = useRef<string | null>(null);
  const [uploadedMedia, setUploadedMedia] = useState<UploadedMediaRecord[]>([]);
  const [avatarUuid, setAvatarUuid] = useState<string | null>(null);
  const [uploadsLoading, setUploadsLoading] = useState(false);
  const [darkMode, setDarkMode] = useState<boolean>(loadThemePref);
  const [countryCode, setCountryCode] = useState<string>(() => readSavedCountry());
  const [optimisticBalance, setOptimisticBalance] = useState<number | null>(null);
  const optimisticBalanceRef = useRef<number | null>(null);
  const [optimisticFakeBalance, setOptimisticFakeBalance] = useState<number | null>(null);
  const optimisticFakeBalanceRef = useRef<number | null>(null);
  const profileBalanceRef = useRef<number>(0);
  const profileFakeBalanceRef = useRef<number>(0);
  const reconcileInFlightRef = useRef<boolean>(false);
  const hasReconciledWithServerRef = useRef<boolean>(false);
  const serverAuthoritativeBalanceRef = useRef<{
    uid: string;
    balance: number;
    fakeBalance: number;
    updatedAtMs: number;
  } | null>(null);
  const rawFirestoreBalanceRef = useRef<{
    uid: string;
    balance: number;
    fakeBalance: number;
  } | null>(null);
  const inFlightWalletOpsRef = useRef<number>(0);
  const walletQueueRef = useRef<Promise<void>>(Promise.resolve());
  const [walletLedger, setWalletLedger] = useState<WalletLedgerEntry[]>([]);
  const walletLedgerRef = useRef<WalletLedgerEntry[]>([]);
  const pendingOpsRef = useRef<PendingWalletOp[]>([]);
  const transactionsRef = useRef<WalletTransaction[]>([]);
  transactionsRef.current = transactions;
  const [depositAccounts, setDepositAccounts] = useState<AdminDepositAccount[]>([]);
  const tabSessionIdRef = useRef<string>('');
  if (!tabSessionIdRef.current && typeof window !== 'undefined') {
    try {
      const existing = window.sessionStorage.getItem('swaribet_tab_session_id');
      if (existing && existing.length >= 8) {
        tabSessionIdRef.current = existing;
      } else {
        const created =
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : `tab_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
        window.sessionStorage.setItem('swaribet_tab_session_id', created);
        tabSessionIdRef.current = created;
      }
    } catch {
      tabSessionIdRef.current = `tab_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    }
  }
  const browserDeviceIdRef = useRef<string>('');
  if (!browserDeviceIdRef.current && typeof window !== 'undefined') {
    try {
      const existingDev = window.localStorage.getItem('swaribet_browser_device_id');
      if (existingDev && existingDev.length >= 8) {
        browserDeviceIdRef.current = existingDev;
      } else {
        const createdDev =
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? `dev_${crypto.randomUUID()}`
            : `dev_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
        window.localStorage.setItem('swaribet_browser_device_id', createdDev);
        browserDeviceIdRef.current = createdDev;
      }
    } catch {
      browserDeviceIdRef.current = `dev_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    }
  }
  const sessionClaimGraceUntilRef = useRef<number>(0);
  const [sessionClosedNotice, setSessionClosedNotice] = useState<string | null>(null);

  const displayTransactions = useMemo(() => {
    if (serverDeposits.length === 0) return transactions;
    const merged: WalletTransaction[] = [];
    const byKey = new Map<string, number>();
    const addOrUpgrade = (tx: WalletTransaction) => {
      const refKey = tx.checkoutRequestId && tx.type === 'deposit' ? `dep:${tx.checkoutRequestId}` : tx.id;
      const existingIdx = byKey.get(refKey);
      if (existingIdx === undefined) {
        byKey.set(refKey, merged.length);
        merged.push(tx);
        return;
      }
      const existing = merged[existingIdx];
      if (existing.status !== 'completed' && tx.status === 'completed') {
        merged[existingIdx] = { ...existing, ...tx, status: 'completed' };
      } else if (existing.status === 'pending' && tx.status === 'failed') {
        merged[existingIdx] = { ...existing, ...tx, status: 'failed' };
      }
    };
    for (const tx of transactions) addOrUpgrade(tx);
    for (const sd of serverDeposits) addOrUpgrade(sd);
    return merged;
  }, [transactions, serverDeposits]);

  // Navigation & Sportsbook UI state
  const [activeSection, setActiveSection] = useState<NavSection>(initialRoute.section);
  const [activeCasinoGame, setActiveCasinoGame] = useState<CasinoGame | null>(initialRoute.game);
  const [activeMatchId, setActiveMatchId] = useState<string | null>(initialRoute.matchId);
  const [selectedSport, setSelectedSport] = useState<SportId>(initialRoute.sport);
  const [selectedLeague, setSelectedLeague] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [matches, setMatches] = useState<MatchItem[]>(() =>
    readCachedJson<MatchItem[]>(MATCHES_CACHE_KEY, [])
  );
  const [openedExtraMatch, setOpenedExtraMatch] = useState<MatchItem | null>(null);
  const [matchLookup, setMatchLookup] = useState<{
    id: string | null;
    loading: boolean;
    match: MatchItem | null;
    details: FootballMatchDetails | null;
    notFound: boolean;
    temporaryError: boolean;
    error: string | null;
  }>({
    id: null,
    loading: false,
    match: null,
    details: null,
    notFound: false,
    temporaryError: false,
    error: null,
  });
  const [matchRetryNonce, setMatchRetryNonce] = useState(0);
  const [footballHub, setFootballHub] = useState<FootballHubData | null>(null);
  const [oddsTrends, setOddsTrends] = useState<OddsTrendMap>({});
  const [isLoadingFeed, setIsLoadingFeed] = useState<boolean>(
    () => readCachedJson<MatchItem[]>(MATCHES_CACHE_KEY, []).length === 0
  );
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const [selections, setSelections] = useState<BetSelection[]>([]);
  const [slipTab, setSlipTab] = useState<'slip' | 'bets'>('slip');
  const [mobileSlipOpen, setMobileSlipOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileMenuLogoFailed, setMobileMenuLogoFailed] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [walletOpen, setWalletOpen] = useState(false);
  const [walletInitialTab, setWalletInitialTab] = useState<'deposit' | 'withdraw' | 'history'>(
    'deposit'
  );
  const [welcomeBonusStatus, setWelcomeBonusStatus] = useState<WelcomeBonusStatus>({
    eligible: false,
    claimed: false,
    amount: 0,
    casinoWagerProgress: 0,
    casinoWagerRequired: 0,
    remainingWager: 0,
    withdrawalUnlocked: true,
  });
  const [supportTopic, setSupportTopic] = useState<SupportTopic | null>(null);
  const [betEvaluations, setBetEvaluations] = useState<Record<string, BetEvaluationResult>>({});
  const [evaluatingBets, setEvaluatingBets] = useState(false);
  const settlingBetIdsRef = useRef<Set<string>>(new Set());
  const [siteConfig, setSiteConfig] = useState<SiteConfig>(() =>
    normalizeSiteConfig(readCachedJson<SiteConfig>(SITE_CONFIG_CACHE_KEY, DEFAULT_SITE_CONFIG))
  );
  const latestSiteConfigTimeRef = useRef<number>(
    siteConfig.updatedAtIso ? Date.parse(siteConfig.updatedAtIso) || 0 : 0
  );
  const [showOpeningSplash, setShowOpeningSplash] = useState<boolean>(
    () => siteConfig.openingAnimation !== 'none'
  );
  const [adminIntegrations, setAdminIntegrations] = useState<AdminApiIntegrations>(
    DEFAULT_ADMIN_INTEGRATIONS
  );
  const [integrationStatus, setIntegrationStatus] = useState<{
    paymentConfigured: boolean;
    withdrawConfigured: boolean;
    webhookConfigured: boolean;
    sportsKeyConfigured: boolean;
    activeGateways?: PublicGatewayOption[];
  }>(() =>
    readCachedJson(PAYMENT_STATUS_CACHE_KEY, {
      paymentConfigured: false,
      withdrawConfigured: false,
      webhookConfigured: false,
      sportsKeyConfigured: false,
      activeGateways: [],
    })
  );
  const [forcedFlash, setForcedFlash] = useState<FlashAdvertPoster | null>(null);
  const [flashTriggerKey, setFlashTriggerKey] = useState<number>(0);
  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean>(
    () => getNotificationPermissionState() === 'granted'
  );
  const [inboxMessages, setInboxMessages] = useState<NotificationMessageItem[]>([]);
  const [unreadNotifCount, setUnreadNotifCount] = useState<number>(0);
  const [liveToastNotif, setLiveToastNotif] = useState<NotificationMessageItem | null>(null);
  const liveToastNotifRef = useRef<NotificationMessageItem | null>(null);
  liveToastNotifRef.current = liveToastNotif;
  const toastQueueRef = useRef<NotificationMessageItem[]>([]);
  const activeSectionRef = useRef<NavSection>(activeSection);
  activeSectionRef.current = activeSection;
  const resolvedAppIcon = useMemo(() => {
    const raw = String(
      siteConfig.appLogoUrl || siteConfig.faviconUrl || siteConfig.logoUrl || ''
    ).trim();
    if (raw) {
      return withAssetVersion(raw, siteConfig.updatedAtIso);
    }
    return buildApiUrl('/api/app-icon.png', { size: 192 });
  }, [siteConfig.appLogoUrl, siteConfig.faviconUrl, siteConfig.logoUrl, siteConfig.updatedAtIso]);
  const resolvedAppIconRef = useRef<string>(resolvedAppIcon);
  resolvedAppIconRef.current = resolvedAppIcon;

  const dismissLiveToast = useCallback(() => {
    const next = toastQueueRef.current.shift() || null;
    liveToastNotifRef.current = next;
    setLiveToastNotif(next);
  }, []);

  const pushInboxMessage = useCallback((msg: NotificationMessageItem, showToast = true) => {
    setInboxMessages((prev) => {
      if (prev.some((item) => item.id === msg.id)) return prev;
      return [msg, ...prev].slice(0, 50);
    });
    if (activeSectionRef.current !== 'messages') {
      setUnreadNotifCount((c) => Math.min(99, c + 1));
    } else {
      try {
        localStorage.setItem('swaribet_last_seen_notif_id', msg.id);
      } catch {
        // ignore storage errors
      }
    }
    if (showToast) {
      if (liveToastNotifRef.current && liveToastNotifRef.current.id !== msg.id) {
        if (!toastQueueRef.current.some((item) => item.id === msg.id)) {
          toastQueueRef.current.push(msg);
        }
      } else {
        liveToastNotifRef.current = msg;
        setLiveToastNotif(msg);
      }
    }
  }, []);

  const markMessagesAsRead = useCallback(() => {
    toastQueueRef.current = [];
    liveToastNotifRef.current = null;
    setLiveToastNotif(null);
    setUnreadNotifCount(0);
    setInboxMessages((prev) => {
      if (prev[0]?.id) {
        try {
          localStorage.setItem('swaribet_last_seen_notif_id', prev[0].id);
        } catch {
          // ignore storage errors
        }
      }
      return prev;
    });
  }, []);

  useEffect(() => {
    if (activeSection === 'messages') {
      markMessagesAsRead();
    }
  }, [activeSection, markMessagesAsRead]);

  const openMessagesInbox = useCallback(() => {
    markMessagesAsRead();
    setActiveSection('messages');
    setActiveCasinoGame(null);
    setActiveMatchId(null);
    if (window.location.pathname !== '/messages') {
      window.history.pushState(null, '', '/messages');
    }
  }, [markMessagesAsRead]);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const res = await fetch('/api/notifications/recent', { cache: 'no-store' });
        const data = await res.json().catch(() => null);
        if (!active || !data?.ok || !Array.isArray(data.notifications)) return;
        const list = data.notifications as NotificationMessageItem[];
        setInboxMessages(list);
        let lastSeenId = '';
        try {
          lastSeenId = localStorage.getItem('swaribet_last_seen_notif_id') || '';
        } catch {
          lastSeenId = '';
        }
        if (list.length === 0) {
          setUnreadNotifCount(0);
        } else if (!lastSeenId) {
          setUnreadNotifCount(Math.min(list.length, 99));
        } else {
          const idx = list.findIndex((item) => item.id === lastSeenId);
          setUnreadNotifCount(idx === -1 ? Math.min(list.length, 99) : idx);
        }
      } catch {
        // non-fatal
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const navigateFromNotificationUrl = useCallback(
    (rawUrl: string) => {
      const clean = String(rawUrl || '/').trim();
      if (clean === 'support' || clean.startsWith('support:') || clean.startsWith('/support')) {
        const topicRaw = clean.includes(':') ? clean.split(':')[1] : 'chat';
        setSupportTopic((topicRaw as SupportTopic) || 'chat');
        return;
      }
      if (clean.startsWith('/casino/play/')) {
        const matched = CASINO_GAMES.find((g) => g.playPath === clean);
        if (matched) {
          navigateTo(matched.isFlagshipAviator ? 'aviator' : 'casino', matched);
          return;
        }
      }
      if (clean.startsWith('/aviator')) {
        const av = CASINO_GAMES.find((g) => g.id === 'aviator') || CASINO_GAMES[0];
        navigateTo('aviator', av);
      } else if (clean.startsWith('/virtual')) {
        navigateTo('virtual', null);
      } else if (clean.startsWith('/live')) {
        navigateTo('live', null);
      } else if (clean.startsWith('/jackpot')) {
        navigateTo('jackpots', null);
      } else if (clean.startsWith('/casino')) {
        navigateTo('casino', null);
      } else if (clean.startsWith('/mybets')) {
        navigateTo('mybets', null);
      } else if (clean.startsWith('/messages') || clean.startsWith('/notifications')) {
        navigateTo('messages', null);
      } else {
        navigateTo('sports', null);
      }
    },
    []
  );

  const verifiedPaystackRefsRef = useRef<Set<string>>(new Set());
  const [jackpotPools, setJackpotPools] = useState<JackpotPool[]>(() =>
    readCachedJson<JackpotPool[]>(JACKPOTS_CACHE_KEY, JACKPOT_POOLS)
  );
  const [sharedPosterId, setSharedPosterId] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    return (params.get('poster') || '').trim();
  });
  const [sharedSlipPreview, setSharedSlipPreview] = useState<{
    code: string;
    selections: BetSelection[];
    stake: number;
  } | null>(null);
  const [sharedSlipStake, setSharedSlipStake] = useState<number>(100);
  const [sharedSlipError, setSharedSlipError] = useState<string | null>(null);

  const isLoggedIn = Boolean(firebaseUser);
  const isAdmin = Boolean(
    isAdminEmail(firebaseUser?.email) &&
      firebaseUser?.emailVerified &&
      authSignInProvider === 'google.com'
  );
  const balance = optimisticBalance !== null ? optimisticBalance : (profile?.balance ?? 0);
  const rawFakeBalance =
    optimisticFakeBalance !== null ? optimisticFakeBalance : (profile?.fakeBalance ?? 0);
  const fakeBalance = Number(Math.max(0, Math.min(balance, rawFakeBalance)).toFixed(2));
  const realBalance = Number(Math.max(0, balance - fakeBalance).toFixed(2));
  profileBalanceRef.current = Number(Math.max(0, profile?.balance ?? 0).toFixed(2));
  profileFakeBalanceRef.current = Number(
    Math.max(0, Math.min(profileBalanceRef.current, profile?.fakeBalance ?? 0)).toFixed(2)
  );
  const phoneNumber = useMemo(() => {
    const candidates = [
      profile?.phoneNumber,
      firebaseUser?.phoneNumber,
      extractPhoneFromAuthEmail(firebaseUser?.email || profile?.email),
      transactions.find((t) => t.phone && isValidPhoneNumber(t.phone, countryCode))?.phone,
      firebaseUser?.uid ? readSavedPhone(firebaseUser.uid) : '',
    ];
    for (const candidate of candidates) {
      if (candidate) {
        const normalized = normalizePhoneForStorage(candidate, countryCode);
        if (isValidPhoneNumber(normalized, countryCode)) return normalized;
      }
    }
    return '';
  }, [profile?.phoneNumber, profile?.email, firebaseUser, transactions, countryCode]);
  const hasPriorDepositOrBonus = useMemo(
    () =>
      transactions.some(
        (t) => t.type === 'deposit' || t.reference.includes('Welcome Bonus')
      ),
    [transactions]
  );
  const welcomeBonusAvailable = Boolean(
    !welcomeBonusStatus.claimed &&
      !hasPriorDepositOrBonus &&
      welcomeBonusStatus.eligible
  );
  const dailyLimit = profile?.dailyLimit ?? 10000;

  const openWalletModal = useCallback((initial: 'deposit' | 'withdraw' | 'history' = 'deposit') => {
    setWalletInitialTab(initial);
    setWalletOpen(true);
  }, []);

  const handleFinishSplash = useCallback(() => {
    setShowOpeningSplash(false);
  }, []);

  const navigateTo = useCallback(
    (
      section: NavSection,
      game: CasinoGame | null = null,
      sportOverride?: SportId,
      matchIdOverride: string | null = null
    ) => {
      if (game?.engine === 'crash') {
        unlockCrashAudio();
      }
      setActiveSection(section);
      setActiveCasinoGame(game);
      setActiveMatchId(section === 'match' ? matchIdOverride : null);
      const nextSport = sportOverride ?? selectedSport;
      if (sportOverride !== undefined) setSelectedSport(sportOverride);

      let nextPath = '/';
      if (game) {
        nextPath = game.playPath;
      } else if (section === 'match' && matchIdOverride) {
        nextPath = `/match/${encodeURIComponent(matchIdOverride)}`;
      } else if (section === 'sports') {
        nextPath = nextSport && nextSport !== 'all' ? `/?sport=${nextSport}` : '/';
      } else if (section === 'jackpots') {
        nextPath = '/jackpot';
      } else {
        nextPath = `/${section}`;
      }

      const currentFull = `${window.location.pathname}${window.location.search}`;
      if (currentFull !== nextPath) {
        window.history.pushState(null, '', nextPath);
      }
    },
    [selectedSport]
  );

  useEffect(() => {
    const onPopState = () => {
      const parsed = parseRoute(window.location.pathname, window.location.search);
      setActiveSection(parsed.section);
      setActiveCasinoGame(parsed.game);
      setActiveMatchId(parsed.matchId);
      setSelectedSport(parsed.sport);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Load shared bet slip from ?slip=CODE via Firebase Firestore
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const slipCode = (params.get('slip') || '').trim().toUpperCase();
    if (!slipCode || !/^SW[A-Z0-9]{4,8}$/.test(slipCode)) return;

    void getDoc(doc(db, 'sharedSlips', slipCode))
      .then((snap) => {
        if (!snap.exists()) return;
        const data = snap.data() as {
          code?: string;
          selections?: BetSelection[];
          stake?: number;
        };
        if (Array.isArray(data.selections) && data.selections.length > 0) {
          const loadedStake = Number(data.stake) >= 10 ? Number(data.stake) : 100;
          setSelections(data.selections);
          setSlipTab('slip');
          setSharedSlipStake(loadedStake);
          setSharedSlipPreview({
            code: data.code || slipCode,
            selections: data.selections,
            stake: loadedStake,
          });
        }
      })
      .catch(async (error) => {
        if (isDegradableFirestoreError(error)) {
          try {
            const res = await fetch(`/api/betslip/share/${encodeURIComponent(slipCode)}`);
            if (!res.ok) return;
            const json = await safeParseJson<{
              ok?: boolean;
              code?: string;
              selections?: BetSelection[];
              stake?: number;
            }>(res);
            if (json?.ok && Array.isArray(json.selections) && json.selections.length > 0) {
              const loadedStake = Number(json.stake) >= 10 ? Number(json.stake) : 100;
              setSelections(json.selections);
              setSlipTab('slip');
              setSharedSlipStake(loadedStake);
              setSharedSlipPreview({
                code: json.code || slipCode,
                selections: json.selections,
                stake: loadedStake,
              });
            }
          } catch {
            // Non-fatal
          }
          return;
        }
        handleFirestoreError(error, OperationType.GET, `sharedSlips/${slipCode}`);
      });
  }, []);

  const syncOpToServerWallet = useCallback(
    async (
      user: FirebaseUser,
      payload: {
        op?: {
          id: string;
          delta: number;
          label: string;
          before?: number;
          after?: number;
          timestamp?: string;
          createdAtMs?: number;
          status?: 'pending' | 'synced' | 'local';
        };
        kind?: 'real' | 'fake' | 'wager';
        isDeposit?: boolean;
        isWithdrawal?: boolean;
        isCasinoWager?: boolean;
        isCasinoCancelRefund?: boolean;
        paymentRef?: string;
        balance?: number;
        fakeBalance?: number;
        updatedAtMs?: number;
      }
    ) => {
      try {
        const token = await user.getIdToken();
        const res = await fetch('/api/player/wallet', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
        });
        if (!res.ok) return null;
        const json = await safeParseJson<{
          ok?: boolean;
          wallet?: {
            balance: number;
            fakeBalance: number;
            realBalance: number;
            updatedAtMs: number;
          };
          welcomeBonus?: WelcomeBonusStatus;
        }>(res);
        if (json?.welcomeBonus) {
          setWelcomeBonusStatus(json.welcomeBonus);
        }
        return json?.wallet || null;
      } catch {
        return null;
      }
    },
    []
  );

  const syncOpToServerWalletDetailed = useCallback(
    async (
      user: FirebaseUser,
      payload: {
        op?: {
          id: string;
          delta: number;
          label: string;
          before?: number;
          after?: number;
          timestamp?: string;
          createdAtMs?: number;
          status?: 'pending' | 'synced' | 'local';
        };
        kind?: 'real' | 'fake' | 'wager';
        isDeposit?: boolean;
        isWithdrawal?: boolean;
        isCasinoWager?: boolean;
        isCasinoCancelRefund?: boolean;
        paymentRef?: string;
      }
    ): Promise<
      | {
          ok: boolean;
          code?: string;
          error?: string;
          wallet?: {
            balance: number;
            fakeBalance: number;
            realBalance: number;
            updatedAtMs: number;
          };
        }
      | null
    > => {
      try {
        const token = await user.getIdToken();
        const res = await fetch('/api/player/wallet', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
        });
        const json = await safeParseJson<{
          ok?: boolean;
          code?: string;
          error?: string;
          wallet?: {
            balance: number;
            fakeBalance: number;
            realBalance: number;
            updatedAtMs: number;
          };
          welcomeBonus?: WelcomeBonusStatus;
        }>(res);
        if (json?.welcomeBonus) {
          setWelcomeBonusStatus(json.welcomeBonus);
        }
        if (!res.ok) {
          return {
            ok: false,
            code: json?.code,
            error: json?.error,
            wallet: json?.wallet,
          };
        }
        return {
          ok: Boolean(json?.ok),
          wallet: json?.wallet,
        };
      } catch {
        return null;
      }
    },
    []
  );

  const lastReconcileAtRef = useRef(0);
  const reconcileWalletWithServer = useCallback(
    async (userOverride?: FirebaseUser | null, force = false) => {
      const targetUser = userOverride ?? auth.currentUser;
      if (!targetUser || reconcileInFlightRef.current) return;
      const uid = targetUser.uid;
      if (activeUidRef.current && activeUidRef.current !== uid) return;
      const now = Date.now();
      if (!force && now - lastReconcileAtRef.current < 10_000) return;
      lastReconcileAtRef.current = now;
      reconcileInFlightRef.current = true;
      try {
        const token = await targetUser.getIdToken();
        if (activeUidRef.current !== uid) return;
        const res = await fetch(`/api/player/wallet/reconcile?_t=${Date.now()}`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        });
        if (!res.ok || activeUidRef.current !== uid) return;
        const json = await safeParseJson<{
          ok?: boolean;
          authoritative?: boolean;
          wallet?: {
            uid: string;
            balance: number;
            fakeBalance: number;
            realBalance: number;
            updatedAtMs: number;
            ledger?: WalletLedgerEntry[];
          };
          unappliedDeposits?: Array<{
            reference: string;
            provider: string;
            amount: number;
            creditedAmount?: number;
            bonusAwarded?: number;
            phone?: string;
            currency?: string;
            countryCode?: string;
            receiptNumber?: string;
          }>;
          pendingDeposits?: Array<{
            reference: string;
            provider: string;
            amount: number;
            currency?: string;
            phone?: string;
            updatedAt?: number;
          }>;
          recentDeposits?: Array<{
            reference: string;
            provider: string;
            amount: number;
            bonusAwarded?: number;
            currency?: string;
            countryCode?: string;
            phone?: string;
            receiptNumber?: string;
            status: 'pending' | 'completed' | 'failed';
            resultDesc?: string;
            updatedAt?: number;
          }>;
          unappliedAdjustments?: AdminWalletAdjustmentRecord[];
          welcomeBonus?: WelcomeBonusStatus;
        }>(res);
        if (!json?.ok || activeUidRef.current !== uid) return;
        if (json.welcomeBonus) {
          setWelcomeBonusStatus(json.welcomeBonus);
        }

        if (Array.isArray(json.recentDeposits)) {
          const mapProviderMode = (provider: string): WalletTransaction['providerMode'] => {
            const p = String(provider || '').toLowerCase();
            if (p === 'sasapay') return 'sasapay-live';
            if (p === 'paystack') return 'paystack-live';
            if (p === 'daraja') return 'daraja-live';
            return 'custom-live';
          };
          const mappedServerDeps: WalletTransaction[] = json.recentDeposits
            .filter((d) => d?.reference && Number(d.amount) > 0)
            .map((d) => {
              const safeRefId = d.reference.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 60);
              const ts = d.updatedAt
                ? new Date(d.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                : '';
              return {
                id: `tx_dep_${safeRefId}`,
                type: 'deposit',
                amount: Number(Number(d.amount).toFixed(2)),
                currency: d.currency || 'KES',
                countryCode: d.countryCode || countryCode || 'KE',
                reference: (
                  d.receiptNumber
                    ? `Deposit ${d.receiptNumber} (${String(d.provider || '').toUpperCase()})`
                    : `Deposit (${String(d.provider || '').toUpperCase()})`
                ).slice(0, 140),
                ...(d.phone ? { phone: d.phone } : {}),
                providerMode: mapProviderMode(d.provider),
                checkoutRequestId: d.reference,
                status: d.status,
                timestamp: ts,
              };
            });
          setServerDeposits(mappedServerDeps);

          // Ensure every newly confirmed deposit triggers a visible alert + sound + inbox message
          // even if the player was entering their M-Pesa PIN, locked their screen, refreshed, or missed SSE.
          try {
            const seenKey = `swaribet_seen_completed_deps_${uid}`;
            const rawSeen = localStorage.getItem(seenKey);
            const hasExistingSeen = rawSeen !== null;
            const seenArr: string[] = hasExistingSeen ? JSON.parse(rawSeen) : [];
            const seenSet = new Set<string>(Array.isArray(seenArr) ? seenArr : []);
            const cutoffRecentMs = Date.now() - 30 * 60_000;
            let seenChanged = false;
            for (const d of json.recentDeposits) {
              if (!d?.reference || d.status !== 'completed' || !(Number(d.amount) > 0)) continue;
              if (seenSet.has(d.reference)) continue;
              seenSet.add(d.reference);
              seenChanged = true;
              const completedAt = Number(d.updatedAt || 0);
              const isRecent = !completedAt || completedAt >= cutoffRecentMs;
              if (isRecent) {
                const depId = `dep-${d.reference}`;
                const depTitle = 'Deposit Confirmed!';
                const depCur = d.currency || 'KES';
                const depAmt = Number(d.amount);
                const depBonus = Number(d.bonusAwarded || 0);
                const displayRef = d.receiptNumber || d.reference;
                const depBody = `${depCur} ${depAmt.toLocaleString('en-KE')}${
                  depBonus > 0 ? ` + ${depCur} ${depBonus.toLocaleString('en-KE')} Bonus` : ''
                } credited to your SwariBet wallet${displayRef ? ` (${displayRef})` : ''}.`;
                pushInboxMessage({
                  id: depId,
                  title: depTitle,
                  body: depBody,
                  url: '/',
                  playSound: true,
                  variant: 'deposit',
                  createdAtIso: completedAt ? new Date(completedAt).toISOString() : new Date().toISOString(),
                });
                void showLockscreenNotification({
                  title: depTitle,
                  body: depBody,
                  url: '/',
                  tag: depId,
                  icon: resolvedAppIconRef.current,
                  playSound: true,
                  variant: 'deposit',
                });
              }
            }
            if (seenChanged || !hasExistingSeen) {
              localStorage.setItem(seenKey, JSON.stringify(Array.from(seenSet).slice(-150)));
            }
          } catch {
            // Non-fatal local storage / alert error
          }
        }

        // Proactively check any recent pending deposits (survives accidental page refresh mid-PIN or AstroPay return)
        const pendingDeps = Array.isArray(json.pendingDeposits) ? json.pendingDeposits.slice(0, 3) : [];
        for (const pdep of pendingDeps) {
          if (!pdep?.reference) continue;
          try {
            const statusBase =
              String(pdep.provider || '').toLowerCase() === 'astropay'
                ? '/api/astropay/status'
                : '/api/mpesa/status';
            const pRes = await fetch(`${statusBase}/${encodeURIComponent(pdep.reference)}?_t=${Date.now()}`, {
              headers: { Authorization: `Bearer ${token}` },
              cache: 'no-store',
            });
            if (pRes.ok) {
              const pJson = await safeParseJson<{ status?: string }>(pRes);
              if (pJson?.status === 'completed') {
                // Re-fetch reconcile immediately on next loop tick so new balance + alert appear fast
                window.setTimeout(() => void reconcileWalletWithServer(targetUser, true), 1200);
              }
            }
          } catch {
            // Keep tracking silently on next sync
          }
        }

        if (activeUidRef.current !== uid) return;
        const userRef = doc(db, 'users', uid);
        const appliedPaymentRefs: string[] = [];
        const appliedAdjustmentIds: string[] = [];
        const nowLabel = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

        // 1. Apply any truly unapplied deposits ONLY when server wallet is not yet authoritative.
        // Always use net creditedAmount (never gross pre-fee amount) so balances never inflate.
        const unappliedDeposits =
          json.authoritative && json.wallet
            ? []
            : Array.isArray(json.unappliedDeposits)
            ? json.unappliedDeposits
            : [];
        for (const dep of unappliedDeposits) {
          const rawDepAmt =
            dep?.creditedAmount !== undefined && Number.isFinite(Number(dep.creditedAmount))
              ? Number(dep.creditedAmount)
              : Number(dep?.amount);
          if (!dep?.reference || !(rawDepAmt > 0)) continue;
          const safeRefId = dep.reference.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 60);
          const depTxId = `tx_dep_${safeRefId}`;
          const depAmount = Number(rawDepAmt.toFixed(2));
          const depBonus = Number(Number(dep.bonusAwarded || 0).toFixed(2));
          let txSucceeded = false;
          inFlightWalletOpsRef.current += 1;
          try {
            await runTransaction(db, async (tx) => {
              const txRef = doc(db, 'users', uid, 'transactions', depTxId);
              const [userSnap, existingTx] = await Promise.all([tx.get(userRef), tx.get(txRef)]);
              if (existingTx.exists()) {
                txSucceeded = true;
                return;
              }
              if (!userSnap.exists()) throw new Error('User wallet profile not found.');
              const current = userSnap.data() as UserProfileDoc;
              const nextBal = Math.min(
                50_000_000,
                Number(((current.balance || 0) + depAmount + depBonus).toFixed(2))
              );
              const safeFake = Math.max(0, Math.min(nextBal, Number(current.fakeBalance || 0)));
              tx.update(userRef, {
                balance: nextBal,
                fakeBalance: safeFake,
                welcomeBonusAvailable: false,
                updatedAt: serverTimestamp(),
              });
              tx.set(txRef, {
                id: depTxId,
                userId: uid,
                type: 'deposit',
                amount: depAmount,
                currency: dep.currency || 'KES',
                countryCode: dep.countryCode || countryCode || 'KE',
                reference: (dep.receiptNumber
                  ? `Deposit ${dep.receiptNumber} (${dep.provider.toUpperCase()})`
                  : `Deposit (${dep.provider.toUpperCase()})`).slice(0, 140),
                ...(dep.phone ? { phone: dep.phone } : {}),
                providerMode: 'wallet',
                checkoutRequestId: dep.reference,
                status: 'completed',
                timestamp: nowLabel,
                createdAt: serverTimestamp(),
              });
              if (depBonus > 0) {
                const bonusTxId = `tx_bon_${safeRefId}`;
                tx.set(doc(db, 'users', uid, 'transactions', bonusTxId), {
                  id: bonusTxId,
                  userId: uid,
                  type: 'win',
                  amount: depBonus,
                  currency: dep.currency || 'KES',
                  countryCode: dep.countryCode || countryCode || 'KE',
                  reference: '1st-Time Deposit Bonus (Play KES 10,000 in Casino to withdraw)',
                  providerMode: 'wallet',
                  status: 'completed',
                  timestamp: nowLabel,
                  createdAt: serverTimestamp(),
                });
              }
            });
            txSucceeded = true;
          } catch (err) {
            if (isPermissionDeniedError(err)) {
              // Legacy firestore.rules fallback (without fakeBalance/currency/countryCode/phone fields)
              try {
                await runTransaction(db, async (tx) => {
                  const txRef = doc(db, 'users', uid, 'transactions', depTxId);
                  const [userSnap, existingTx] = await Promise.all([tx.get(userRef), tx.get(txRef)]);
                  if (existingTx.exists()) {
                    txSucceeded = true;
                    return;
                  }
                  if (!userSnap.exists()) throw new Error('User wallet profile not found.');
                  const current = userSnap.data() as UserProfileDoc;
                  const nextBal = Math.min(
                    50_000_000,
                    Number(((current.balance || 0) + depAmount + depBonus).toFixed(2))
                  );
                  tx.update(userRef, {
                    balance: nextBal,
                    welcomeBonusAvailable: false,
                    updatedAt: serverTimestamp(),
                  });
                  tx.set(txRef, {
                    id: depTxId,
                    userId: uid,
                    type: 'deposit',
                    amount: depAmount,
                    reference: (dep.receiptNumber
                      ? `Deposit ${dep.receiptNumber}`
                      : `Deposit (${dep.provider.toUpperCase()})`).slice(0, 140),
                    providerMode: 'wallet',
                    checkoutRequestId: dep.reference,
                    status: 'completed',
                    timestamp: nowLabel,
                    createdAt: serverTimestamp(),
                  });
                });
                txSucceeded = true;
              } catch {
                // Keep unapplied so next sync retries
              }
            }
          } finally {
            inFlightWalletOpsRef.current = Math.max(0, inFlightWalletOpsRef.current - 1);
          }
          if (txSucceeded) {
            appliedPaymentRefs.push(dep.reference);
            pendingOpsRef.current = pendingOpsRef.current.filter(
              (p) => p.id !== depTxId && p.paymentRef !== dep.reference
            );
          }
        }

        // 2. Apply any server-created Admin Real/Fake adjustments or Payout debits into Firestore
        const unappliedAdjustments = Array.isArray(json.unappliedAdjustments)
          ? json.unappliedAdjustments
          : [];
        for (const adj of unappliedAdjustments) {
          if (!adj?.id) continue;
          const safeAdjId = adj.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 60);
          const adjTxId = `tx_adm_${safeAdjId}`;
          const adjDelta = Number(adj.delta ?? adj.signedDelta ?? 0);
          const adjAmt = Math.abs(adjDelta);
          const adjProviderMode: WalletTransaction['providerMode'] =
            adj.kind === 'fake'
              ? 'admin-fake'
              : adj.id.startsWith('adm_pay_')
              ? 'admin-payout'
              : 'admin-real';
          const adjTxType: WalletTransaction['type'] =
            adj.kind === 'fake'
              ? adjDelta >= 0
                ? 'win'
                : 'bet'
              : adjDelta >= 0
              ? 'deposit'
              : 'withdraw';
          let adjSucceeded = false;
          try {
            await runTransaction(db, async (tx) => {
              const txRef = doc(db, 'users', uid, 'transactions', adjTxId);
              const [userSnap, existingTx] = await Promise.all([tx.get(userRef), tx.get(txRef)]);
              if (existingTx.exists()) {
                adjSucceeded = true;
                return;
              }
              if (!userSnap.exists()) throw new Error('User wallet profile not found.');
              const current = userSnap.data() as UserProfileDoc;
              const curTotal = Number(current.balance || 0);
              const curFake = Math.max(0, Math.min(curTotal, Number(current.fakeBalance || 0)));
              const curReal = Math.max(0, Number((curTotal - curFake).toFixed(2)));
              const nextReal =
                adj.kind === 'real'
                  ? Math.max(0, Math.min(50_000_000, Number((curReal + adjDelta).toFixed(2))))
                  : curReal;
              const nextFake =
                adj.kind === 'fake'
                  ? Math.max(0, Math.min(50_000_000, Number((curFake + adjDelta).toFixed(2))))
                  : curFake;
              const nextTotal = Math.min(50_000_000, Number((nextReal + nextFake).toFixed(2)));
              tx.update(userRef, {
                balance: nextTotal,
                fakeBalance: nextFake,
                updatedAt: serverTimestamp(),
              });
              tx.set(txRef, {
                id: adjTxId,
                userId: uid,
                type: adjTxType,
                amount: Number(adjAmt.toFixed(2)),
                reference: (adj.note || (adj.kind === 'fake' ? 'Promo Chips Credit' : 'Admin Real Cash Credit')).slice(0, 140),
                providerMode: adjProviderMode,
                status: 'completed',
                timestamp: nowLabel,
                createdAt: serverTimestamp(),
              });
            });
            adjSucceeded = true;
          } catch (err) {
            if (isPermissionDeniedError(err)) {
              try {
                await runTransaction(db, async (tx) => {
                  const txRef = doc(db, 'users', uid, 'transactions', adjTxId);
                  const [userSnap, existingTx] = await Promise.all([tx.get(userRef), tx.get(txRef)]);
                  if (existingTx.exists()) {
                    adjSucceeded = true;
                    return;
                  }
                  if (!userSnap.exists()) throw new Error('User wallet profile not found.');
                  const current = userSnap.data() as UserProfileDoc;
                  const nextTotal = Math.max(
                    0,
                    Math.min(50_000_000, Number(((current.balance || 0) + adjDelta).toFixed(2)))
                  );
                  tx.update(userRef, {
                    balance: nextTotal,
                    updatedAt: serverTimestamp(),
                  });
                  tx.set(txRef, {
                    id: adjTxId,
                    userId: uid,
                    type: adjTxType,
                    amount: Number(adjAmt.toFixed(2)),
                    reference: (adj.note || 'Admin Wallet Update').slice(0, 140),
                    providerMode: 'wallet',
                    status: 'completed',
                    timestamp: nowLabel,
                    createdAt: serverTimestamp(),
                  });
                });
                adjSucceeded = true;
              } catch {
                // Keep unapplied
              }
            }
          }
          if (adjSucceeded) {
            appliedAdjustmentIds.push(adj.id);
          }
        }

        if (appliedPaymentRefs.length > 0 || appliedAdjustmentIds.length > 0) {
          await fetch('/api/player/wallet/mark-reconciled', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              paymentRefs: appliedPaymentRefs,
              adjustmentIds: appliedAdjustmentIds,
            }),
          }).catch(() => {});
        }

        const hasRemainingUnapplied =
          appliedPaymentRefs.length < unappliedDeposits.length ||
          appliedAdjustmentIds.length < unappliedAdjustments.length;

        if (json.wallet) {
          const srvBal = Number(Math.max(0, json.wallet.balance || 0).toFixed(2));
          if (hasRemainingUnapplied && srvBal > 0) {
            serverUnappliedFloorRef.current = srvBal;
          } else if (!hasRemainingUnapplied && unappliedDeposits.length === 0 && unappliedAdjustments.length === 0) {
            serverUnappliedFloorRef.current = null;
          }
        }

        if (activeUidRef.current !== uid) return;
        hasReconciledWithServerRef.current = true;
        if (json.wallet && pendingOpsRef.current.length === 0 && inFlightWalletOpsRef.current === 0) {
          const srvBal = Number(Math.max(0, json.wallet.balance || 0).toFixed(2));
          const srvFake = Number(Math.max(0, Math.min(srvBal, json.wallet.fakeBalance || 0)).toFixed(2));
          const srvUpdatedAtMs = Number(json.wallet.updatedAtMs) || 0;
          const curLocal = readPersistedUserWallet(uid);
          const srvLedger = Array.isArray(json.wallet.ledger) ? json.wallet.ledger : [];
          const hasAuthoritativeLedger = srvLedger.length > 0;
          const isServerAuthoritative = Boolean(
            json.authoritative || hasAuthoritativeLedger || srvBal === 0
          );

          if (srvFake !== profileFakeBalanceRef.current) {
            profileFakeBalanceRef.current = srvFake;
            optimisticFakeBalanceRef.current = srvFake;
            setOptimisticFakeBalance(srvFake);
            setProfile((prev) => (prev ? { ...prev, fakeBalance: srvFake } : prev));
          }

          // CRITICAL: Never resurrect an old non-zero balance over a freshly spent KSh 0.00 or KSh 40.00 balance.
          // Always adopt the server's exact balance when the server confirms authoritative wallet history.
          const localUpdatedMs = curLocal?.updatedAtMs || 0;
          const shouldAdoptServerWallet =
            isServerAuthoritative ||
            unappliedDeposits.length > 0 ||
            unappliedAdjustments.length > 0 ||
            (!curLocal && srvUpdatedAtMs > 0) ||
            (srvUpdatedAtMs > 0 && srvUpdatedAtMs >= localUpdatedMs);

          if (shouldAdoptServerWallet) {
            const nextLedger = hasAuthoritativeLedger ? srvLedger : walletLedgerRef.current;
            if (hasAuthoritativeLedger) {
              walletLedgerRef.current = srvLedger;
              setWalletLedger(srvLedger);
            }
            const adoptedAtMs = srvUpdatedAtMs || localUpdatedMs || Date.now();
            serverAuthoritativeBalanceRef.current = {
              uid,
              balance: srvBal,
              fakeBalance: srvFake,
              updatedAtMs: adoptedAtMs,
            };
            const rawFs = rawFirestoreBalanceRef.current?.uid === uid ? rawFirestoreBalanceRef.current : null;
            profileBalanceRef.current = srvBal;
            profileFakeBalanceRef.current = srvFake;
            optimisticBalanceRef.current = srvBal;
            setOptimisticBalance(srvBal);
            optimisticFakeBalanceRef.current = srvFake;
            setOptimisticFakeBalance(srvFake);
            setProfile((prev) => (prev ? { ...prev, balance: srvBal, fakeBalance: srvFake } : prev));
            writePersistedUserWallet(uid, {
              balance: srvBal,
              fakeBalance: srvFake,
              updatedAtMs: adoptedAtMs,
              transactions: transactionsRef.current,
              ledger: nextLedger,
              pendingOps: pendingOpsRef.current,
            });
            // Heal stale Firestore users/{uid} document if it held a different balance (stops blink on next refresh/device)
            if (
              rawFs &&
              (Math.abs(rawFs.balance - srvBal) > 0.005 || Math.abs(rawFs.fakeBalance - srvFake) > 0.005)
            ) {
              void updateDoc(doc(db, 'users', uid), {
                balance: srvBal,
                fakeBalance: srvFake,
                updatedAt: serverTimestamp(),
              }).catch(() => {});
            }
          }
        }
      } catch {
        // Ignore transient network errors
      } finally {
        if (activeUidRef.current === uid) {
          reconcileInFlightRef.current = false;
        }
      }
    },
    [countryCode, syncOpToServerWallet]
  );

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      const nextUid = user?.uid ?? null;
      const prevUid = activeUidRef.current;
      activeUidRef.current = nextUid;
      setFirebaseUser(user);
      if (!user) {
        setAuthSignInProvider(null);
      } else {
        void user
          .getIdTokenResult()
          .then((res) => {
            if (activeUidRef.current === user.uid) {
              setAuthSignInProvider(res.signInProvider || null);
            }
          })
          .catch(() => {
            if (activeUidRef.current === user.uid) {
              setAuthSignInProvider(null);
            }
          });
      }
      setAuthReady(true);

      // Strictly isolate every account — reset ALL in-memory wallet/bet/tx state on logout OR user switch
      if (!user || prevUid !== nextUid) {
        setProfile(null);
        optimisticBetIdsRef.current.clear();
        serverSavedBetsRef.current = [];
        placedBetsRef.current = [];
        setPlacedBets([]);
        transactionsRef.current = [];
        setTransactions([]);
        setServerDeposits([]);
        setWelcomeBonusStatus({
          eligible: false,
          claimed: false,
          amount: 0,
          casinoWagerProgress: 0,
          casinoWagerRequired: 0,
          remainingWager: 0,
          withdrawalUnlocked: true,
        });
        serverUnappliedFloorRef.current = null;
        reconcileInFlightRef.current = false;
        lastReconcileAtRef.current = 0;
        hasReconciledWithServerRef.current = false;
        serverAuthoritativeBalanceRef.current = null;
        rawFirestoreBalanceRef.current = null;
        setUploadedMedia([]);
        setAvatarUuid(null);
        const instantCached = user ? readPersistedUserWallet(user.uid) : null;
        if (instantCached) {
          const safeFake = Math.max(0, Math.min(instantCached.balance, instantCached.fakeBalance ?? 0));
          optimisticBalanceRef.current = instantCached.balance;
          setOptimisticBalance(instantCached.balance);
          optimisticFakeBalanceRef.current = safeFake;
          setOptimisticFakeBalance(safeFake);
          profileBalanceRef.current = instantCached.balance;
          profileFakeBalanceRef.current = safeFake;
          walletLedgerRef.current = instantCached.ledger;
          setWalletLedger(instantCached.ledger);
          pendingOpsRef.current = instantCached.pendingOps;
        } else {
          optimisticBalanceRef.current = null;
          setOptimisticBalance(null);
          optimisticFakeBalanceRef.current = null;
          setOptimisticFakeBalance(null);
          profileBalanceRef.current = 0;
          profileFakeBalanceRef.current = 0;
          pendingOpsRef.current = [];
          walletLedgerRef.current = [];
          setWalletLedger([]);
        }
      }

      if (!user) {
        setCountryCode(readSavedCountry());
      } else {
        setCountryCode(readSavedCountry(user.uid));
      }
    });
    return () => unsub();
  }, []);

  // Hydrate persistent wallet & flush uncommitted pending operations across page refreshes
  useEffect(() => {
    if (!authReady || !firebaseUser) return;

    const uid = firebaseUser.uid;
    const cachedBets = readPersistedUserBets(uid);
    if (cachedBets.length > 0) {
      placedBetsRef.current = cachedBets;
      setPlacedBets((prev) => (prev.length === 0 ? cachedBets : prev));
    }
    const persisted = readPersistedUserWallet(uid);
    if (persisted) {
      walletLedgerRef.current = persisted.ledger;
      setWalletLedger(persisted.ledger);
      pendingOpsRef.current = persisted.pendingOps;
      if (persisted.transactions.length > 0) {
        setTransactions((prev) => (prev.length === 0 ? persisted.transactions : prev));
      }
      if (persisted.pendingOps.length > 0 || persisted.balance >= 0) {
        optimisticBalanceRef.current = persisted.balance;
        setOptimisticBalance(persisted.balance);
        const safeFake = Math.max(0, Math.min(persisted.balance, persisted.fakeBalance ?? 0));
        optimisticFakeBalanceRef.current = safeFake;
        setOptimisticFakeBalance(safeFake);
      }

      if (persisted.pendingOps.length > 0) {
        const opsToFlush = [...persisted.pendingOps];
        walletQueueRef.current = walletQueueRef.current.then(async () => {
          const userRef = doc(db, 'users', uid);
          for (const op of opsToFlush) {
            try {
              const txRef = doc(db, 'users', uid, 'transactions', op.id);
              const commitOpInFirestore = async (allowFakeField: boolean) => {
                await runTransaction(db, async (tx) => {
                  const [userSnap, existingTx] = await Promise.all([tx.get(userRef), tx.get(txRef)]);
                  if (!userSnap.exists() || existingTx.exists()) return;
                  const current = userSnap.data() as UserProfileDoc;
                  const curBal = Number(current.balance || 0);
                  const curFake = Math.max(0, Math.min(curBal, Number(current.fakeBalance || 0)));
                  if (op.delta < 0 && curBal + op.delta < 0) return;
                  const nextBal = Math.max(0, Math.min(50_000_000, Number((curBal + op.delta).toFixed(2))));
                  let nextFake = curFake;
                  if (op.kind === 'fake') {
                    nextFake = Math.max(0, Math.min(nextBal, Number((curFake + op.delta).toFixed(2))));
                  } else if (op.kind === 'real') {
                    nextFake = Math.min(nextBal, curFake);
                  } else if (op.delta < 0) {
                    const fakeUsed = Math.min(curFake, Math.abs(op.delta));
                    nextFake = Number((curFake - fakeUsed).toFixed(2));
                  }
                  const txType = op.txType || (op.delta >= 0 ? 'win' : 'bet');
                  const txProviderMode: WalletTransaction['providerMode'] =
                    allowFakeField && op.providerMode
                      ? op.providerMode
                      : 'wallet';
                  tx.update(userRef, {
                    balance: nextBal,
                    ...(allowFakeField ? { fakeBalance: nextFake } : {}),
                    updatedAt: serverTimestamp(),
                  });
                  tx.set(txRef, {
                    id: op.id,
                    userId: uid,
                    type: txType,
                    amount: Number(Math.abs(op.delta).toFixed(2)),
                    reference: op.label,
                    providerMode: txProviderMode,
                    ...(op.paymentRef ? { checkoutRequestId: op.paymentRef } : {}),
                    status: 'completed',
                    timestamp: op.timestamp,
                    createdAt: serverTimestamp(),
                  });
                });
              };
              try {
                await commitOpInFirestore(true);
              } catch (innerErr) {
                if (isPermissionDeniedError(innerErr)) {
                  await commitOpInFirestore(false);
                } else {
                  throw innerErr;
                }
              }
              pendingOpsRef.current = pendingOpsRef.current.filter((p) => p.id !== op.id);
              walletLedgerRef.current = walletLedgerRef.current.map((item) =>
                item.id === op.id ? { ...item, status: 'synced' } : item
              );
              setWalletLedger(walletLedgerRef.current);
              void syncOpToServerWallet(firebaseUser, {
                op: { ...op, status: 'synced' },
                kind: op.kind || (op.txType === 'deposit' ? 'real' : 'wager'),
                isDeposit: op.txType === 'deposit',
                isWithdrawal: op.txType === 'withdraw',
                paymentRef: op.paymentRef,
              });
            } catch {
              // Keep pending op if offline/degraded
            }
          }
          const finalBal = optimisticBalanceRef.current ?? persisted.balance;
          const finalFake = optimisticFakeBalanceRef.current ?? persisted.fakeBalance ?? 0;
          writePersistedUserWallet(uid, {
            balance: finalBal,
            fakeBalance: finalFake,
            updatedAtMs: Date.now(),
            transactions: transactionsRef.current,
            ledger: walletLedgerRef.current,
            pendingOps: pendingOpsRef.current,
          });
          if (pendingOpsRef.current.length === 0 && inFlightWalletOpsRef.current === 0) {
            optimisticBalanceRef.current = null;
            setOptimisticBalance(null);
            optimisticFakeBalanceRef.current = null;
            setOptimisticFakeBalance(null);
          }
        });
      }
    }

    void reconcileWalletWithServer(firebaseUser);
    void firebaseUser
      .getIdToken()
      .then((token) =>
        fetch('/api/player/bets', {
          headers: { Authorization: `Bearer ${token}` },
        })
      )
      .then((r) => (r.ok ? safeParseJson<{ ok?: boolean; bets?: unknown[] }>(r) : null))
      .then((data) => {
        if (activeUidRef.current !== uid) return;
        if (!data?.ok || !Array.isArray(data.bets) || data.bets.length === 0) return;
        const parsed = data.bets
          .map((raw) => {
            const rec = raw as Record<string, unknown>;
            return sanitizePlacedBet(rec, String(rec?.id || ''));
          })
          .filter((b): b is PlacedBet => b !== null);
        if (parsed.length === 0) return;
        serverSavedBetsRef.current = parsed;
        const existingIds = new Set(placedBetsRef.current.map((b) => b.id));
        const extras = parsed.filter((b) => !existingIds.has(b.id));
        if (extras.length > 0) {
          const merged = [...extras, ...placedBetsRef.current].slice(0, 50);
          placedBetsRef.current = merged;
          setPlacedBets(merged);
          writePersistedUserBets(uid, merged);
        }
      })
      .catch(() => {
        // Non-fatal
      });

    const userPath = `users/${uid}`;
    const userRef = doc(db, 'users', uid);

    setUploadsLoading(true);
    const unsubProfile = onSnapshot(
      userRef,
      (snap) => {
        if (activeUidRef.current !== uid) return;
        if (snap.exists()) {
          const data = snap.data() as UserProfileDoc & { updatedAt?: { toMillis?: () => number } };
          const fsBal = Number(Math.max(0, data.balance || 0).toFixed(2));
          const fsUpdatedMs =
            data.updatedAt && typeof data.updatedAt.toMillis === 'function'
              ? data.updatedAt.toMillis()
              : 0;
          const cachedSnap = readPersistedUserWallet(uid);
          const resolvedFake =
            typeof data.fakeBalance === 'number'
              ? Number(Math.max(0, Math.min(fsBal, data.fakeBalance)).toFixed(2))
              : Number(Math.max(0, Math.min(fsBal, cachedSnap?.fakeBalance ?? 0)).toFixed(2));
          rawFirestoreBalanceRef.current = { uid, balance: fsBal, fakeBalance: resolvedFake };

          const srvAuth =
            serverAuthoritativeBalanceRef.current?.uid === uid
              ? serverAuthoritativeBalanceRef.current
              : null;
          const staleRelativeToServer =
            srvAuth !== null &&
            (Math.abs(fsBal - srvAuth.balance) > 0.005 ||
              Math.abs(resolvedFake - srvAuth.fakeBalance) > 0.005) &&
            (!fsUpdatedMs || fsUpdatedMs <= srvAuth.updatedAtMs + 2000);

          const keepCachedPreReconcile =
            !hasReconciledWithServerRef.current &&
            cachedSnap !== null &&
            cachedSnap.balance !== fsBal;

          if (staleRelativeToServer && srvAuth) {
            void updateDoc(userRef, {
              balance: srvAuth.balance,
              fakeBalance: srvAuth.fakeBalance,
              updatedAt: serverTimestamp(),
            }).catch(() => {});
          }

          const effectiveSnapBal = staleRelativeToServer && srvAuth
            ? srvAuth.balance
            : keepCachedPreReconcile && cachedSnap
            ? cachedSnap.balance
            : fsBal;
          const effectiveSnapFake = staleRelativeToServer && srvAuth
            ? srvAuth.fakeBalance
            : keepCachedPreReconcile && cachedSnap
            ? (cachedSnap.fakeBalance ?? resolvedFake)
            : resolvedFake;

          setProfile({
            ...data,
            balance: effectiveSnapBal,
            fakeBalance: effectiveSnapFake,
          });
          setAvatarUuid(data.avatarUuid || null);
          if (typeof data.darkMode === 'boolean') {
            setDarkMode(data.darkMode);
          }
          if (data.countryCode) {
            const normCountry = getCountryOption(data.countryCode).code;
            setCountryCode(normCountry);
            saveLocalCountry(uid, normCountry);
          }
          if (inFlightWalletOpsRef.current === 0 && pendingOpsRef.current.length === 0) {
            if ((keepCachedPreReconcile && cachedSnap) || (staleRelativeToServer && srvAuth)) {
              // Hold the exact last-known / server-verified balance so stale Firestore docs never blink on refresh
              profileBalanceRef.current = effectiveSnapBal;
              profileFakeBalanceRef.current = effectiveSnapFake;
              optimisticBalanceRef.current = effectiveSnapBal;
              setOptimisticBalance(effectiveSnapBal);
              optimisticFakeBalanceRef.current = effectiveSnapFake;
              setOptimisticFakeBalance(effectiveSnapFake);
              return;
            }
            const floor = serverUnappliedFloorRef.current;
            if (floor !== null && floor > fsBal) {
              optimisticBalanceRef.current = floor;
              setOptimisticBalance(floor);
              profileBalanceRef.current = Math.max(profileBalanceRef.current, floor);
              setProfile((prev) => (prev ? { ...prev, balance: Math.max(prev.balance || 0, floor) } : prev));
            } else {
              if (floor !== null && fsBal >= floor) {
                serverUnappliedFloorRef.current = null;
              }
              profileBalanceRef.current = fsBal;
              profileFakeBalanceRef.current = resolvedFake;
              optimisticBalanceRef.current = null;
              setOptimisticBalance(null);
              optimisticFakeBalanceRef.current = null;
              setOptimisticFakeBalance(null);
              writePersistedUserWallet(uid, {
                balance: fsBal,
                fakeBalance: resolvedFake,
                updatedAtMs: fsUpdatedMs || (cachedSnap?.balance === fsBal ? cachedSnap.updatedAtMs : 0),
                transactions: transactionsRef.current,
                ledger: walletLedgerRef.current,
                pendingOps: [],
              });
            }
          }
        }
      },
      (error) => {
        if (isDegradableFirestoreError(error)) {
          const fallbackCached = readPersistedUserWallet(uid);
          setProfile((prev) =>
            prev ?? {
              uid,
              phoneNumber:
                normalizePhoneForStorage(firebaseUser.phoneNumber || '', countryCode) ||
                extractPhoneFromAuthEmail(firebaseUser.email) ||
                readSavedPhone(uid),
              countryCode: readSavedCountry(uid),
              email: firebaseUser.email || '',
              displayName:
                firebaseUser.displayName ||
                formatDisplayEmail(firebaseUser.email)?.split('@')[0] ||
                'SwariBet Player',
              balance: fallbackCached?.balance ?? 0,
              fakeBalance: fallbackCached?.fakeBalance ?? 0,
              welcomeBonusAvailable: false,
              dailyLimit: 10000,
              darkMode,
              role: isAdmin ? 'admin' : 'player',
            }
          );
          return;
        }
        handleFirestoreError(error, OperationType.GET, userPath);
      }
    );

    const mergeAndSetBets = (serverRaw: PlacedBet[]) => {
      const serverIds = new Set(serverRaw.map((b) => b.id));
      for (const sid of serverIds) {
        optimisticBetIdsRef.current.delete(sid);
      }
      const pendingLocal = placedBetsRef.current.filter(
        (b) => optimisticBetIdsRef.current.has(b.id) && !serverIds.has(b.id)
      );
      const pendingIds = new Set(pendingLocal.map((b) => b.id));
      const serverFallbackExtras = serverSavedBetsRef.current.filter(
        (b) => !serverIds.has(b.id) && !pendingIds.has(b.id)
      );
      const merged = [...pendingLocal, ...serverFallbackExtras, ...serverRaw].slice(0, 50);
      placedBetsRef.current = merged;
      setPlacedBets(merged);
      writePersistedUserBets(uid, merged);
    };
    const betsQuery = query(
      collection(db, 'users', uid, 'bets'),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const unsubBets = onSnapshot(
      betsQuery,
      (snap) => {
        if (activeUidRef.current !== uid) return;
        const list = snap.docs
          .map((d) => sanitizePlacedBet(d.data(), d.id))
          .filter((b): b is PlacedBet => b !== null);
        mergeAndSetBets(list);
      },
      (error) => {
        console.error('Failed to subscribe to placed bets:', error);
        void getDocs(query(collection(db, 'users', uid, 'bets'), limit(50)))
          .then((fallbackSnap) => {
            const list = fallbackSnap.docs
              .map((d) => sanitizePlacedBet(d.data(), d.id))
              .filter((b): b is PlacedBet => b !== null)
              .sort((a, b) => b.id.localeCompare(a.id));
            if (list.length > 0 || placedBetsRef.current.length === 0) {
              mergeAndSetBets(list);
            }
          })
          .catch((fallbackErr) => {
            console.error('Fallback bets fetch failed:', fallbackErr);
            if (isPermissionDeniedError(fallbackErr)) {
              pushInboxMessage(
                {
                  id: `bets_sync_err_${Date.now()}`,
                  title: 'Could not sync placed bets',
                  body: 'Firestore denied reading your tickets. Check your sign-in session and try again.',
                  url: '/bets',
                  variant: 'alert',
                  createdAtIso: new Date().toISOString(),
                },
                true
              );
            }
          });
      }
    );

    const txPath = `users/${uid}/transactions`;
    const txQuery = query(
      collection(db, 'users', uid, 'transactions'),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const unsubTx = onSnapshot(
      txQuery,
      (snap) => {
        if (activeUidRef.current !== uid) return;
        const list = snap.docs.map((d) => d.data() as WalletTransaction);
        transactionsRef.current = list;
        setTransactions(list);
        const existingLocal = readPersistedUserWallet(uid);
        // CRITICAL: KSh 0.00 is a valid spent balance — NEVER resurrect existingLocal.balance when profile balance is 0!
        const curBal = optimisticBalanceRef.current ?? profileBalanceRef.current;
        const curFake = optimisticFakeBalanceRef.current ?? profileFakeBalanceRef.current;
        writePersistedUserWallet(uid, {
          balance: curBal,
          fakeBalance: curFake,
          updatedAtMs: existingLocal?.updatedAtMs || 0,
          transactions: list,
          ledger: walletLedgerRef.current,
          pendingOps: pendingOpsRef.current,
        });
      },
      (error) => {
        if (isDegradableFirestoreError(error)) return;
        handleFirestoreError(error, OperationType.LIST, txPath);
      }
    );

    const uploadsPath = `users/${uid}/uploads`;
    const uploadsQuery = query(
      collection(db, 'users', uid, 'uploads'),
      orderBy('createdAt', 'desc'),
      limit(60)
    );
    const unsubUploads = onSnapshot(
      uploadsQuery,
      (snap) => {
        const list = snap.docs.map((d) => {
          const raw = d.data() as Record<string, unknown>;
          const createdTs = raw.createdAt as { toDate?: () => Date } | undefined;
          return {
            uuid: String(raw.uuid || d.id),
            userId: String(raw.userId || uid),
            cdnUrl: String(raw.cdnUrl || ''),
            previewUrl: String(raw.previewUrl || ''),
            adaptiveVideoUrl: String(raw.adaptiveVideoUrl || ''),
            name: String(raw.name || 'Upload'),
            mimeType: String(raw.mimeType || 'application/octet-stream'),
            size: Number(raw.size) || 0,
            isImage: Boolean(raw.isImage),
            isVideo: Boolean(raw.isVideo),
            createdAtIso: createdTs?.toDate
              ? createdTs.toDate().toISOString()
              : new Date().toISOString(),
          } satisfies UploadedMediaRecord;
        });
        setUploadedMedia(list);
        setUploadsLoading(false);
        if (list.length === 0) {
          void firebaseUser
            .getIdToken()
            .then((token) =>
              fetch('/api/uploads', {
                headers: { Authorization: `Bearer ${token}` },
              })
            )
            .then((r) =>
              r.ok
                ? safeParseJson<{ files?: UploadedMediaRecord[]; avatarUuid?: string | null }>(r)
                : null
            )
            .then((data) => {
              if (data && Array.isArray(data.files) && data.files.length > 0) {
                setUploadedMedia(data.files);
                if (data.avatarUuid) setAvatarUuid(data.avatarUuid);
              }
            })
            .catch(() => {});
        }
      },
      (error) => {
        if (isDegradableFirestoreError(error)) {
          void firebaseUser
            .getIdToken()
            .then((token) =>
              fetch('/api/uploads', {
                headers: { Authorization: `Bearer ${token}` },
              })
            )
            .then((r) =>
              r.ok
                ? safeParseJson<{ files?: UploadedMediaRecord[]; avatarUuid?: string | null }>(r)
                : null
            )
            .then((data) => {
              if (data && Array.isArray(data.files)) {
                setUploadedMedia(data.files);
                if (data.avatarUuid) setAvatarUuid(data.avatarUuid);
              }
            })
            .catch(() => {})
            .finally(() => setUploadsLoading(false));
          return;
        }
        setUploadsLoading(false);
        handleFirestoreError(error, OperationType.LIST, uploadsPath);
      }
    );

    return () => {
      unsubProfile();
      unsubBets();
      unsubTx();
      unsubUploads();
    };
  }, [authReady, firebaseUser]);

  // Ensure user profile exists + allocate personal referral code + atomic +10/+10 KES referral reward on new signup
  const ensureUserProfile = useCallback(
    async (
      user: FirebaseUser,
      initialPhone = '',
      explicitRefCode?: string,
      explicitCountryCode?: string
    ) => {
      const userPath = `users/${user.uid}`;
      const userRef = doc(db, 'users', user.uid);
      const resolvedCountry = getCountryOption(
        explicitCountryCode ||
          countryCode ||
          inferCountryFromPhone(initialPhone).code ||
          readSavedCountry(user.uid)
      ).code;
      saveLocalCountry(user.uid, resolvedCountry);
      setCountryCode(resolvedCountry);
      try {
        const snap = await getDoc(userRef);
        const detectedPhone =
          normalizePhoneForStorage(initialPhone, resolvedCountry) ||
          normalizePhoneForStorage(user.phoneNumber || '', resolvedCountry) ||
          extractPhoneFromAuthEmail(user.email) ||
          readSavedPhone(user.uid);
        const validPhone = isValidPhoneNumber(detectedPhone, resolvedCountry) ? detectedPhone : '';
        if (validPhone) {
          saveLocalPhone(user.uid, validPhone, resolvedCountry);
        }
        const safeEmail =
          (user.email && user.email.trim().length >= 3 ? user.email.trim() : '') ||
          (validPhone ? phoneToAuthEmail(validPhone, resolvedCountry) : `${user.uid.slice(0, 12)}@user.swaribet.ke`);

        const claimUniqueReferralCode = async (): Promise<string> => {
          for (let attempt = 0; attempt < 4; attempt += 1) {
            const candidate = generateCandidateReferralCode();
            const codeSnap = await getDoc(doc(db, 'referralCodes', candidate));
            if (!codeSnap.exists()) return candidate;
          }
          return `SW${user.uid.replace(/[^A-Z0-9]/gi, '').slice(0, 6).toUpperCase().padEnd(6, '7')}`;
        };

        if (!snap.exists()) {
          const fallbackName = validPhone
            ? `Player ${validPhone.slice(-4)}`
            : formatDisplayEmail(user.email)?.split('@')[0] || 'SwariBet Player';
          const myRefCode = await claimUniqueReferralCode();

          const candidateRef = (explicitRefCode || pendingReferralCode || readPendingReferralCode())
            .trim()
            .toUpperCase();
          let referrerUid: string | null = null;

          if (isValidRefCodeFormat(candidateRef) && candidateRef !== myRefCode) {
            const refCodeSnap = await getDoc(doc(db, 'referralCodes', candidateRef));
            if (refCodeSnap.exists()) {
              const ownerUid = String(refCodeSnap.data()?.ownerUid || '');
              if (ownerUid && ownerUid !== user.uid) {
                const alreadyReferred = await getDoc(doc(db, 'referrals', user.uid));
                if (!alreadyReferred.exists()) {
                  referrerUid = ownerUid;
                }
              }
            }
          }

          const batch = writeBatch(db);
          const nowLabel = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

          batch.set(userRef, {
            uid: user.uid,
            phoneNumber: validPhone,
            countryCode: resolvedCountry,
            email: safeEmail.slice(0, 160),
            displayName: (user.displayName || fallbackName).slice(0, 80),
            balance: 0,
            fakeBalance: 0,
            welcomeBonusAvailable: false,
            dailyLimit: 10000,
            darkMode,
            role: 'player',
            referralCode: myRefCode,
            ...(referrerUid ? { referredBy: referrerUid } : {}),
            referralCount: 0,
            referralEarnings: 0,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          batch.set(doc(db, 'referralCodes', myRefCode), {
            code: myRefCode,
            ownerUid: user.uid,
            createdAt: serverTimestamp(),
          });

          if (referrerUid) {
            batch.set(doc(db, 'referrals', user.uid), {
              referredUid: user.uid,
              referrerUid,
              code: candidateRef,
              referredBonus: 0,
              referrerBonus: 0,
              createdAt: serverTimestamp(),
            });

            batch.update(doc(db, 'users', referrerUid), {
              referralCount: increment(1),
              updatedAt: serverTimestamp(),
            });

            clearPendingReferralCode();
            setPendingReferralCode('');
          }

          await batch.commit();
        } else {
          const existingData = snap.data() as UserProfileDoc;
          if (!existingData.referralCode) {
            const myRefCode = await claimUniqueReferralCode();
            const batch = writeBatch(db);
            batch.update(userRef, {
              referralCode: myRefCode,
              referralCount: existingData.referralCount ?? 0,
              referralEarnings: existingData.referralEarnings ?? 0,
              updatedAt: serverTimestamp(),
            });
            batch.set(doc(db, 'referralCodes', myRefCode), {
              code: myRefCode,
              ownerUid: user.uid,
              createdAt: serverTimestamp(),
            });
            await batch.commit();
          }
          if ((validPhone && !existingData.phoneNumber) || (!existingData.countryCode && resolvedCountry)) {
            await updateDoc(userRef, {
              ...(validPhone && !existingData.phoneNumber ? { phoneNumber: validPhone } : {}),
              ...(!existingData.countryCode ? { countryCode: resolvedCountry } : {}),
              updatedAt: serverTimestamp(),
            });
          }
        }
      } catch (error) {
        if (isDegradableFirestoreError(error)) {
          const detectedPhone =
            normalizePhoneForStorage(initialPhone, resolvedCountry) ||
            normalizePhoneForStorage(user.phoneNumber || '', resolvedCountry) ||
            extractPhoneFromAuthEmail(user.email) ||
            readSavedPhone(user.uid);
          const validPhone = isValidPhoneNumber(detectedPhone, resolvedCountry) ? detectedPhone : '';
          if (validPhone) saveLocalPhone(user.uid, validPhone, resolvedCountry);
          setProfile((prev) =>
            prev ?? {
              uid: user.uid,
              phoneNumber: validPhone,
              countryCode: resolvedCountry,
              email: user.email || '',
              displayName:
                user.displayName ||
                (validPhone ? `Player ${validPhone.slice(-4)}` : 'SwariBet Player'),
              balance: 0,
              fakeBalance: 0,
              welcomeBonusAvailable: false,
              dailyLimit: 10000,
              darkMode,
              role: isAdmin ? 'admin' : 'player',
            }
          );
          return;
        }
        handleFirestoreError(error, OperationType.WRITE, userPath);
      }
    },
    [darkMode, pendingReferralCode, countryCode]
  );

  // Ensure Firestore user document exists on page reload for already signed-in users
  useEffect(() => {
    if (authReady && firebaseUser) {
      void ensureUserProfile(firebaseUser);
      const rawPhone =
        normalizePhoneForStorage(firebaseUser.phoneNumber || '', countryCode) ||
        extractPhoneFromAuthEmail(firebaseUser.email) ||
        readSavedPhone(firebaseUser.uid);
      if (rawPhone) {
        void firebaseUser
          .getIdToken()
          .then((token) =>
            fetch('/api/player/account/claim-phone', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({ phone: rawPhone }),
            })
          )
          .catch(() => {});
      }
    }
  }, [authReady, firebaseUser, ensureUserProfile, countryCode]);

  // Single Remote Device Session Lock: close older device ONLY if a DIFFERENT browser/phone logs in.
  // Never sign out sibling tabs of the same browser (Firebase shares Auth across same-browser tabs).
  useEffect(() => {
    if (!authReady || !firebaseUser) return;
    const uid = firebaseUser.uid;
    const myDeviceId = browserDeviceIdRef.current;
    let active = true;
    sessionClaimGraceUntilRef.current = Date.now() + 4000;
    const deviceLabel =
      typeof navigator !== 'undefined' && /Android|iPhone|iPad/i.test(navigator.userAgent)
        ? 'Mobile device'
        : 'Another browser';

    const closeBecauseOtherDevice = () => {
      if (!active) return;
      if (Date.now() < sessionClaimGraceUntilRef.current) return;
      active = false;
      setActiveCasinoGame(null);
      setSessionClosedNotice(
        'Your account was signed in on another device or browser, so this device was signed out automatically to protect your wallet balance.'
      );
      void signOut(auth).catch(() => {});
    };

    const claim = async () => {
      try {
        const token = await firebaseUser.getIdToken();
        await fetch('/api/player/session/claim', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ sessionId: myDeviceId, deviceLabel }),
        });
      } catch {
        // Ignore transient network errors
      }
    };
    void claim();

    const onSseSessionConflict = (ev: Event) => {
      const detail = (ev as CustomEvent<{ uid?: string; newSessionId?: string }>).detail;
      if (detail?.uid === uid && detail.newSessionId && detail.newSessionId !== myDeviceId) {
        closeBecauseOtherDevice();
      }
    };
    window.addEventListener('swaribet:session-conflict', onSseSessionConflict);

    const heartbeatTimer = window.setInterval(async () => {
      if (!active) return;
      try {
        const token = await firebaseUser.getIdToken();
        const res = await fetch('/api/player/session/heartbeat', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ sessionId: myDeviceId }),
        });
        const json = await safeParseJson<{ ok?: boolean; active?: boolean }>(res);
        if (json?.ok && json.active === false) {
          closeBecauseOtherDevice();
        }
      } catch {
        // Ignore transient network errors
      }
    }, 35_000);

    return () => {
      active = false;
      window.clearInterval(heartbeatTimer);
      window.removeEventListener('swaribet:session-conflict', onSseSessionConflict);
    };
  }, [authReady, firebaseUser]);

  // Single Active Game Lock: do not allow 2 logins to play the same game simultaneously
  useEffect(() => {
    if (!authReady || !firebaseUser) return;
    const isPlayingGame =
      activeSection === 'aviator' || (activeSection === 'casino' && Boolean(activeCasinoGame));
    if (!isPlayingGame) return;

    const uid = firebaseUser.uid;
    const mySessionId = tabSessionIdRef.current;
    const gameId = activeSection === 'aviator' ? 'aviator' : activeCasinoGame?.id || 'casino';
    const gameTitle =
      activeSection === 'aviator' ? 'Aviator' : activeCasinoGame?.title || 'Casino Game';
    let active = true;

    const closeGameBecauseConflict = (title?: string) => {
      if (!active) return;
      active = false;
      setActiveCasinoGame(null);
      setSessionClosedNotice(
        `${title || gameTitle} was opened on another login or tab, so this game window was closed automatically.`
      );
      navigateTo('sports', null);
    };

    void firebaseUser
      .getIdToken()
      .then((token) =>
        fetch('/api/player/game/claim', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ sessionId: mySessionId, gameId, gameTitle }),
        })
      )
      .catch(() => {});

    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        bc = new BroadcastChannel('swaribet_game_lock');
        bc.postMessage({ type: 'game_claim', uid, sessionId: mySessionId, gameId, gameTitle });
        bc.onmessage = (ev) => {
          const msg = ev.data as {
            type?: string;
            uid?: string;
            sessionId?: string;
            gameTitle?: string;
          } | null;
          if (!msg || msg.uid !== uid || !msg.sessionId || msg.sessionId === mySessionId) return;
          if (msg.type === 'game_claim') {
            closeGameBecauseConflict(msg.gameTitle);
          }
        };
      } catch {
        bc = null;
      }
    }

    const onSseGameConflict = (ev: Event) => {
      const detail = (
        ev as CustomEvent<{ uid?: string; newSessionId?: string; gameTitle?: string }>
      ).detail;
      if (detail?.uid === uid && detail.newSessionId && detail.newSessionId !== mySessionId) {
        closeGameBecauseConflict(detail.gameTitle);
      }
    };
    window.addEventListener('swaribet:game-conflict', onSseGameConflict);

    return () => {
      active = false;
      window.removeEventListener('swaribet:game-conflict', onSseGameConflict);
      if (bc) {
        try {
          bc.close();
        } catch {
          // ignore
        }
      }
      void firebaseUser
        .getIdToken()
        .then((token) =>
          fetch('/api/player/game/release', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ sessionId: mySessionId }),
          })
        )
        .catch(() => {});
    };
  }, [authReady, firebaseUser, activeSection, activeCasinoGame, navigateTo]);

  // Handle Google sign-in redirect result (fallback when popups are blocked)
  useEffect(() => {
    let active = true;
    void getRedirectResult(auth)
      .then(async (res) => {
        if (!active || !res?.user) return;
        let savedPhone = '';
        let savedRef = '';
        let savedMode = 'login';
        try {
          const raw = sessionStorage.getItem(PENDING_GOOGLE_CTX_KEY);
          if (raw) {
            const parsed = JSON.parse(raw) as { phone?: string; ref?: string; mode?: string };
            savedPhone = parsed.phone || '';
            savedRef = parsed.ref || '';
            savedMode = parsed.mode || 'login';
            sessionStorage.removeItem(PENDING_GOOGLE_CTX_KEY);
          }
        } catch {
          // Ignore storage errors
        }
        const tokenRes = await res.user.getIdTokenResult().catch(() => null);
        const provider = tokenRes?.signInProvider || (res.user.providerData.some((p) => p.providerId === 'google.com') ? 'google.com' : null);
        setAuthSignInProvider(provider);
        await ensureUserProfile(res.user, savedPhone, savedRef);
        const isGoogleAdmin =
          isAdminEmail(res.user.email) &&
          res.user.emailVerified &&
          provider === 'google.com';
        navigateTo(isGoogleAdmin ? 'admin' : 'sports', null);
        if (!isGoogleAdmin && savedMode === 'register') {
          setWalletOpen(true);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [ensureUserProfile, navigateTo]);

  // Sync player balances & recent tickets directly to Firebase Firestore for Admin monitoring (excludes admin accounts)
  useEffect(() => {
    if (!authReady || !firebaseUser || isAdmin) return;
    const timer = window.setTimeout(() => {
      const uid = firebaseUser.uid;
      const openBetsCount = placedBets.filter((b) => b.status === 'open').length;
      const totalStaked = placedBets.reduce((sum, b) => sum + (b.stake || 0), 0);
      const totalDeposited = transactions
        .filter((t) => t.type === 'deposit' && t.status === 'completed')
        .reduce((sum, t) => sum + (t.amount || 0), 0);
      const totalWithdrawn = transactions
        .filter((t) => t.type === 'withdraw' && t.status === 'completed')
        .reduce((sum, t) => sum + (t.amount || 0), 0);
      const syncedTotal = Math.max(0, Math.min(50_000_000, balance));
      const syncedFake = Math.max(0, Math.min(syncedTotal, fakeBalance));
      const syncedReal = Math.max(0, Number((syncedTotal - syncedFake).toFixed(2)));

      const summaryPayload = {
        uid,
        displayName: (firebaseUser.displayName || profile?.displayName || 'SwariBet Player').slice(0, 80),
        phoneNumber: phoneNumber || '',
        balance: syncedTotal,
        realBalance: syncedReal,
        fakeBalance: syncedFake,
        openBetsCount,
        totalBetsCount: placedBets.length,
        totalStaked,
        totalDeposited,
        totalWithdrawn,
        recentBets: placedBets.slice(0, 6).map((b) => ({
          ticketCode: b.ticketCode.slice(0, 24),
          type: b.type,
          stake: b.stake,
          potentialWin: b.potentialWin,
          status: b.status,
          placedAt: b.placedAt.slice(0, 40),
        })),
        updatedAtIso: new Date().toISOString(),
        updatedAt: serverTimestamp(),
      };

      const syncToServerSummary = async () => {
        try {
          const token = await firebaseUser.getIdToken();
          await fetch('/api/player/sync', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify(summaryPayload),
          });
        } catch {
          // Non-fatal fallback
        }
      };

      void setDoc(doc(db, 'playerSummaries', uid), summaryPayload)
        .then(() => {
          void syncToServerSummary();
        })
        .catch(async (err) => {
          if (isDegradableFirestoreError(err)) {
            if (isPermissionDeniedError(err)) {
              const legacyPayload = {
                uid,
                displayName: summaryPayload.displayName,
                phoneNumber: summaryPayload.phoneNumber,
                balance: summaryPayload.balance,
                openBetsCount: summaryPayload.openBetsCount,
                totalBetsCount: summaryPayload.totalBetsCount,
                totalStaked: summaryPayload.totalStaked,
                totalDeposited: summaryPayload.totalDeposited,
                recentBets: summaryPayload.recentBets,
                updatedAtIso: summaryPayload.updatedAtIso,
                updatedAt: serverTimestamp(),
              };
              void setDoc(doc(db, 'playerSummaries', uid), legacyPayload).catch(() => {});
            }
            await syncToServerSummary();
            return;
          }
          handleFirestoreError(err, OperationType.WRITE, `playerSummaries/${uid}`);
        });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [
    authReady,
    firebaseUser,
    isAdmin,
    balance,
    fakeBalance,
    profile?.displayName,
    phoneNumber,
    placedBets,
    transactions,
  ]);

  // Keep localStorage + Firestore phoneNumber synced whenever auto-detected from any source
  useEffect(() => {
    if (!firebaseUser || !phoneNumber || !isValidPhoneNumber(phoneNumber, countryCode)) return;
    saveLocalPhone(firebaseUser.uid, phoneNumber, countryCode);
    if (profile && !profile.phoneNumber) {
      void updateDoc(doc(db, 'users', firebaseUser.uid), {
        phoneNumber,
        countryCode,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
  }, [firebaseUser, phoneNumber, profile, countryCode]);

  const handleSaveUploads = useCallback(
    async (entries: UploadcareDraftEntry[]): Promise<{ ok: boolean; error?: string }> => {
      if (!firebaseUser) {
        return { ok: false, error: 'Please sign in first to save uploads.' };
      }
      const uid = firebaseUser.uid;
      try {
        const batch = writeBatch(db);
        const validEntries = entries.filter((entry) =>
          /^[a-f0-9-]{36}$/i.test(entry.uuid)
        );
        if (validEntries.length === 0) {
          return { ok: false, error: 'No valid Uploadcare UUIDs found.' };
        }
        for (const entry of validEntries) {
          const cleanUuid = entry.uuid.trim().toLowerCase();
          batch.set(doc(db, 'users', uid, 'uploads', cleanUuid), {
            uuid: cleanUuid,
            userId: uid,
            cdnUrl: entry.cdnUrl.slice(0, 320),
            previewUrl: entry.previewUrl.slice(0, 320),
            adaptiveVideoUrl: entry.adaptiveVideoUrl.slice(0, 320),
            name: (entry.name || `upload-${cleanUuid.slice(0, 6)}`).slice(0, 160),
            mimeType: (entry.mimeType || 'application/octet-stream').slice(0, 100),
            size: Math.max(0, Number(entry.size) || 0),
            isImage: Boolean(entry.isImage),
            isVideo: Boolean(entry.isVideo),
            createdAt: serverTimestamp(),
          });
        }
        const firstImg = validEntries.find((e) => e.isImage);
        if (!avatarUuid && firstImg) {
          const cleanAvatar = firstImg.uuid.trim().toLowerCase();
          batch.update(doc(db, 'users', uid), {
            avatarUuid: cleanAvatar,
            updatedAt: serverTimestamp(),
          });
          setAvatarUuid(cleanAvatar);
        }
        await batch.commit();
        void firebaseUser
          .getIdToken()
          .then((token) =>
            fetch('/api/uploads', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({
                files: entries,
                setAvatar: !avatarUuid,
              }),
            })
          )
          .catch(() => {});
        return { ok: true };
      } catch (err) {
        if (isDegradableFirestoreError(err)) {
          try {
            const token = await firebaseUser.getIdToken();
            const res = await fetch('/api/uploads', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({
                files: entries,
                setAvatar: !avatarUuid,
              }),
            });
            const json = await safeParseJson<{
              ok?: boolean;
              error?: string;
              files?: UploadedMediaRecord[];
              avatarUuid?: string | null;
            }>(res);
            if (res.ok && json?.ok) {
              if (Array.isArray(json.files)) setUploadedMedia(json.files);
              if (json.avatarUuid !== undefined) setAvatarUuid(json.avatarUuid);
              return { ok: true };
            }
            return { ok: false, error: json?.error || 'Could not save uploads.' };
          } catch {
            return { ok: false, error: 'Could not save uploads.' };
          }
        }
        handleFirestoreError(err, OperationType.WRITE, `users/${uid}/uploads`);
      }
    },
    [firebaseUser, avatarUuid]
  );

  const handleSetAvatar = useCallback(
    async (uuid: string | null): Promise<{ ok: boolean; error?: string }> => {
      if (!firebaseUser) return { ok: false, error: 'Sign in required.' };
      const uid = firebaseUser.uid;
      const cleanUuid = uuid ? uuid.trim().toLowerCase() : '';
      try {
        await updateDoc(doc(db, 'users', uid), {
          avatarUuid: cleanUuid,
          updatedAt: serverTimestamp(),
        });
        setAvatarUuid(cleanUuid || null);
        return { ok: true };
      } catch (err) {
        if (isDegradableFirestoreError(err)) {
          try {
            const token = await firebaseUser.getIdToken();
            const res = await fetch('/api/uploads/avatar', {
              method: 'PATCH',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({ uuid: cleanUuid || null }),
            });
            const json = await safeParseJson<{
              ok?: boolean;
              error?: string;
              avatarUuid?: string | null;
            }>(res);
            if (res.ok && json?.ok) {
              setAvatarUuid(json.avatarUuid ?? null);
              return { ok: true };
            }
            return { ok: false, error: json?.error || 'Could not update profile photo.' };
          } catch {
            return { ok: false, error: 'Could not update profile photo.' };
          }
        }
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
      }
    },
    [firebaseUser]
  );

  const handleDeleteUpload = useCallback(
    async (uuid: string): Promise<{ ok: boolean; error?: string }> => {
      if (!firebaseUser) return { ok: false, error: 'Sign in required.' };
      const uid = firebaseUser.uid;
      const cleanUuid = uuid.trim().toLowerCase();
      try {
        const batch = writeBatch(db);
        batch.delete(doc(db, 'users', uid, 'uploads', cleanUuid));
        if (avatarUuid === cleanUuid) {
          batch.update(doc(db, 'users', uid), {
            avatarUuid: '',
            updatedAt: serverTimestamp(),
          });
          setAvatarUuid(null);
        }
        await batch.commit();
        return { ok: true };
      } catch (err) {
        if (isDegradableFirestoreError(err)) {
          try {
            const token = await firebaseUser.getIdToken();
            const res = await fetch(`/api/uploads/${encodeURIComponent(cleanUuid)}`, {
              method: 'DELETE',
              headers: { Authorization: `Bearer ${token}` },
            });
            const json = await safeParseJson<{
              ok?: boolean;
              error?: string;
              files?: UploadedMediaRecord[];
              avatarUuid?: string | null;
            }>(res);
            if (res.ok && json?.ok) {
              if (Array.isArray(json.files)) setUploadedMedia(json.files);
              if (json.avatarUuid !== undefined) setAvatarUuid(json.avatarUuid);
              return { ok: true };
            }
            return { ok: false, error: json?.error || 'Could not delete file.' };
          } catch {
            return { ok: false, error: 'Could not delete file.' };
          }
        }
        handleFirestoreError(err, OperationType.DELETE, `users/${uid}/uploads/${cleanUuid}`);
      }
    },
    [firebaseUser, avatarUuid]
  );

  const applyLatestSiteConfig = useCallback(
    (raw: Partial<SiteConfig>, options?: { authoritative?: boolean }) => {
      const incomingTime = raw?.updatedAtIso ? Date.parse(raw.updatedAtIso) || 0 : 0;
      // Never allow an older or equal-timestamp snapshot to overwrite a newer saved setup
      if (incomingTime > 0 && latestSiteConfigTimeRef.current > 0) {
        if (incomingTime < latestSiteConfigTimeRef.current) return;
        if (incomingTime === latestSiteConfigTimeRef.current && !options?.authoritative) return;
      }
      setSiteConfig((prev) => {
        const mergedRaw: Partial<SiteConfig> = {
          ...raw,
          megaJackpotPrize:
            typeof raw?.megaJackpotPrize === 'number' && Number.isFinite(raw.megaJackpotPrize) && raw.megaJackpotPrize >= 100
              ? raw.megaJackpotPrize
              : prev.megaJackpotPrize,
          megaJackpotStake:
            typeof raw?.megaJackpotStake === 'number' && Number.isFinite(raw.megaJackpotStake) && raw.megaJackpotStake >= 1
              ? raw.megaJackpotStake
              : prev.megaJackpotStake,
          dailyJackpotPrize:
            typeof raw?.dailyJackpotPrize === 'number' && Number.isFinite(raw.dailyJackpotPrize) && raw.dailyJackpotPrize >= 100
              ? raw.dailyJackpotPrize
              : prev.dailyJackpotPrize,
          dailyJackpotStake:
            typeof raw?.dailyJackpotStake === 'number' && Number.isFinite(raw.dailyJackpotStake) && raw.dailyJackpotStake >= 1
              ? raw.dailyJackpotStake
              : prev.dailyJackpotStake,
          logoHistory: Array.isArray(raw?.logoHistory) && raw.logoHistory.length > 0 ? raw.logoHistory : prev.logoHistory,
        };
        const normalized = normalizeSiteConfig(mergedRaw);
        if (incomingTime === 0 && !siteConfigHasContent(normalized) && latestSiteConfigTimeRef.current > 0) {
          return prev;
        }
        if (incomingTime > 0) {
          latestSiteConfigTimeRef.current = incomingTime;
        }
        const prevKey = JSON.stringify({ ...prev, updatedAtIso: '' });
        const nextKey = JSON.stringify({ ...normalized, updatedAtIso: '' });
        if (prevKey === nextKey && prev.updatedAtIso === normalized.updatedAtIso) {
          return prev;
        }
        writeCachedJson(SITE_CONFIG_CACHE_KEY, normalized);
        if (prevKey === nextKey) {
          return prev;
        }
        return normalized;
      });
    },
    []
  );

  const refreshPaymentGatewayStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/mpesa/config-status', { cache: 'no-store' });
      if (!res.ok) return null;
      const json = await safeParseJson<{
        configured?: boolean;
        withdrawConfigured?: boolean;
        webhookConfigured?: boolean;
        sportsKeyConfigured?: boolean;
        activeGateways?: PublicGatewayOption[];
      }>(res);
      if (!json) return null;
      const nextStatus = {
        paymentConfigured: Boolean(json.configured),
        withdrawConfigured: Boolean(json.withdrawConfigured),
        webhookConfigured: Boolean(json.webhookConfigured),
        sportsKeyConfigured: Boolean(json.sportsKeyConfigured),
        activeGateways: Array.isArray(json.activeGateways) ? json.activeGateways : [],
      };
      setIntegrationStatus(nextStatus);
      writeCachedJson(PAYMENT_STATUS_CACHE_KEY, nextStatus);
      return nextStatus;
    } catch {
      return null;
    }
  }, []);

  const fetchDepositAccounts = useCallback(async (countryOverride?: string) => {
    try {
      const cc = encodeURIComponent((countryOverride || countryCode || 'KE').toUpperCase());
      const res = await fetch(`/api/deposit-accounts?country=${cc}`, { cache: 'no-store' });
      if (!res.ok) return;
      const json = await safeParseJson<{ ok?: boolean; accounts?: AdminDepositAccount[] }>(res);
      if (json?.ok && Array.isArray(json.accounts)) {
        setDepositAccounts(json.accounts);
      }
    } catch {
      // Ignore transient network errors
    }
  }, [countryCode]);

  const creditingManualIdsRef = useRef<Set<string>>(new Set());

  const processApprovedManualRequests = useCallback(
    async (requestsList: ManualDepositRequest[]) => {
      if (!firebaseUser) return;
      const uid = firebaseUser.uid;
      const token = await firebaseUser.getIdToken().catch(() => '');
      const uncredited = requestsList.filter((r) => r.status === 'approved' && !r.creditedToWallet);
      if (uncredited.length === 0) return;

      // Server approval endpoint is the single source of truth for crediting manual deposits.
      // Never run a client-side additive runTransaction on users/{uid}.balance here (prevents double-crediting).
      let refreshedAny = false;
      for (const reqItem of uncredited) {
        if (!reqItem.id || creditingManualIdsRef.current.has(reqItem.id)) continue;
        creditingManualIdsRef.current.add(reqItem.id);
        try {
          refreshedAny = true;
          await updateDoc(doc(db, 'manualDeposits', reqItem.id), {
            creditedToWallet: true,
            updatedAtIso: new Date().toISOString(),
            updatedAt: serverTimestamp(),
          }).catch(() => {});

          if (token) {
            await fetch('/api/deposits/manual/mark-credited', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({ id: reqItem.id }),
            }).catch(() => {});
          }
        } finally {
          creditingManualIdsRef.current.delete(reqItem.id);
        }
      }
      if (refreshedAny && activeUidRef.current === uid) {
        await reconcileWalletWithServer(firebaseUser, true);
      }
    },
    [firebaseUser, reconcileWalletWithServer]
  );

  const syncApprovedManualDeposits = useCallback(async () => {
    if (!firebaseUser) return;
    try {
      const token = await firebaseUser.getIdToken();
      const res = await fetch('/api/deposits/manual/my', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      if (!res.ok) return;
      const json = await safeParseJson<{ ok?: boolean; requests?: ManualDepositRequest[] }>(res);
      if (json?.ok && Array.isArray(json.requests)) {
        await processApprovedManualRequests(json.requests);
      }
    } catch {
      // Ignore transient errors
    }
  }, [firebaseUser, processApprovedManualRequests]);

  // Subscribe to public runtime Node.js Backend URL saved in Admin Area (synced live across swaribet.shop & swaribet.gt.tc)
  useEffect(() => {
    let active = true;
    const unsubBackend = onSnapshot(
      doc(db, 'backendConfig', 'public'),
      (snap) => {
        if (!active || !snap.exists()) return;
        const data = snap.data() as { apiBaseUrl?: string };
        if (typeof data.apiBaseUrl !== 'string') return;
        const normalized = normalizeValidApiBaseUrl(data.apiBaseUrl);
        if (normalized) {
          setRuntimeApiBaseUrl(normalized);
        } else if (!snap.metadata.fromCache && data.apiBaseUrl === '') {
          setRuntimeApiBaseUrl('');
        }
      },
      (error) => {
        if (isDegradableFirestoreError(error)) return;
        console.warn('[SwariBet] backendConfig/public listener warning:', error);
      }
    );
    return () => {
      active = false;
      unsubBackend();
    };
  }, []);

  // Site Config (Logo, Favicon, App Logo, Opening Animation, Posters) + Payment Gateways + Deposit Accounts live across domains
  useEffect(() => {
    let active = true;
    let serverConfigUpdatedAt = '';
    const loadServerSiteConfig = async () => {
      try {
        const r = await fetch(`/api/site-config?_t=${Date.now()}`, { cache: 'no-store' });
        const data = r.ok
          ? await safeParseJson<{ ok?: boolean; config?: SiteConfig }>(r)
          : null;
        if (!active || !data?.ok || !data.config) return;
        serverConfigUpdatedAt = String(data.config.updatedAtIso || '');
        applyLatestSiteConfig(data.config, { authoritative: true });
      } catch {
        // Ignore transient network errors
      }
    };

    void loadServerSiteConfig();
    const secondaryBootTimer = window.setTimeout(() => {
      if (!active) return;
      void refreshPaymentGatewayStatus();
      void fetchDepositAccounts();
      void fetch('/api/jackpots', { cache: 'no-store' })
        .then((r) => (r.ok ? safeParseJson<{ ok?: boolean; pools?: JackpotPool[] }>(r) : null))
        .then((data) => {
          if (active && data?.ok && Array.isArray(data.pools) && data.pools.length > 0) {
            setJackpotPools(data.pools);
            writeCachedJson(JACKPOTS_CACHE_KEY, data.pools);
          }
        })
        .catch(() => {});
    }, 1_500);

    const siteConfigPath = 'siteConfig/public';
    let unsubSiteConfig: (() => void) | null = null;
    let siteConfigRetryTimer: number | null = null;
    const subscribeSiteConfig = () => {
      if (!active) return;
      unsubSiteConfig?.();
      unsubSiteConfig = onSnapshot(
        doc(db, 'siteConfig', 'public'),
        (snap) => {
          if (!active) return;
          if (snap.exists()) {
            const fsData = snap.data() as Partial<SiteConfig>;
            const fromServer = !snap.metadata.fromCache;
            applyLatestSiteConfig(fsData, { authoritative: fromServer });
            const fsUpdatedIso = String(fsData.updatedAtIso || '');
            const fsMs = fsUpdatedIso ? Date.parse(fsUpdatedIso) || 0 : 0;
            const srvMs = serverConfigUpdatedAt ? Date.parse(serverConfigUpdatedAt) || 0 : 0;
            if (
              siteConfigHasContent(fsData) &&
              firebaseUser &&
              isAdmin &&
              (srvMs === 0 || fsMs > srvMs)
            ) {
              serverConfigUpdatedAt = fsUpdatedIso || new Date().toISOString();
              void firebaseUser
                .getIdToken()
                .then((token) =>
                  fetch('/api/site-config', {
                    method: 'PUT',
                    headers: {
                      'Content-Type': 'application/json',
                      Authorization: `Bearer ${token}`,
                    },
                    body: JSON.stringify(normalizeSiteConfig(fsData)),
                  })
                )
                .catch(() => {});
            }
          }
        },
        (error) => {
          if (isDegradableFirestoreError(error)) {
            void loadServerSiteConfig();
            if (active && siteConfigRetryTimer === null) {
              siteConfigRetryTimer = window.setTimeout(() => {
                siteConfigRetryTimer = null;
                subscribeSiteConfig();
              }, 5_000);
            }
            return;
          }
          handleFirestoreError(error, OperationType.GET, siteConfigPath);
        }
      );
    };
    subscribeSiteConfig();

    const unsubPaymentConfig = onSnapshot(
      doc(db, 'paymentConfig', 'public'),
      (snap) => {
        if (!active || !snap.exists()) return;
        const d = snap.data() as {
          paymentConfigured?: boolean;
          withdrawConfigured?: boolean;
          webhookConfigured?: boolean;
          sportsKeyConfigured?: boolean;
          activeGateways?: PublicGatewayOption[];
        };
        const nextStatus = {
          paymentConfigured: Boolean(d.paymentConfigured),
          withdrawConfigured: Boolean(d.withdrawConfigured),
          webhookConfigured: Boolean(d.webhookConfigured),
          sportsKeyConfigured: Boolean(d.sportsKeyConfigured),
          activeGateways: Array.isArray(d.activeGateways) ? d.activeGateways : [],
        };
        setIntegrationStatus((prev) => ({
          ...prev,
          ...nextStatus,
        }));
        writeCachedJson(PAYMENT_STATUS_CACHE_KEY, nextStatus);
      },
      (error) => {
        if (isDegradableFirestoreError(error)) return;
        handleFirestoreError(error, OperationType.GET, 'paymentConfig/public');
      }
    );

    const unsubDepositAccounts = onSnapshot(
      query(collection(db, 'depositAccounts'), where('active', '==', true), limit(80)),
      (snap) => {
        if (!active) return;
        const ccUpper = (countryCode || 'KE').toUpperCase();
        const remoteList = snap.docs
          .map((d) => d.data() as AdminDepositAccount)
          .filter((acc) => acc && acc.id && acc.active)
          .sort((a, b) => {
            const aScore = a.countryCode === ccUpper ? 0 : a.countryCode === 'GLOBAL' ? 1 : 2;
            const bScore = b.countryCode === ccUpper ? 0 : b.countryCode === 'GLOBAL' ? 1 : 2;
            if (aScore !== bScore) return aScore - bScore;
            return (b.updatedAtIso || '').localeCompare(a.updatedAtIso || '');
          });
        setDepositAccounts(remoteList);
      },
      (error) => {
        if (isDegradableFirestoreError(error)) return;
        handleFirestoreError(error, OperationType.LIST, 'depositAccounts');
      }
    );

    // Real-time Server-Sent Events stream across all domains and subdomains (zero delay even if Firestore WS lags)
    let evtSource: EventSource | null = null;
    const openRealtimeStream = () => {
      evtSource?.close();
      evtSource = null;
      if (!active || typeof EventSource === 'undefined') return;
      try {
        evtSource = new EventSource(buildApiUrl('/api/realtime-events'));
        evtSource.addEventListener('siteConfig', (ev) => {
          if (!active) return;
          try {
            const parsed = JSON.parse((ev as MessageEvent).data) as Partial<SiteConfig>;
            if (parsed && typeof parsed === 'object') {
              serverConfigUpdatedAt = String(parsed.updatedAtIso || serverConfigUpdatedAt);
              applyLatestSiteConfig(parsed, { authoritative: true });
            }
          } catch {
            void loadServerSiteConfig();
          }
        });
        evtSource.addEventListener('paymentConfig', () => {
          if (active) void refreshPaymentGatewayStatus();
        });
        evtSource.addEventListener('depositAccounts', () => {
          if (active) void fetchDepositAccounts();
        });
        evtSource.addEventListener('walletUpdate', (ev) => {
          if (!active || !firebaseUser) return;
          try {
            const payload = JSON.parse((ev as MessageEvent).data) as {
              uid?: string;
              balance?: number;
              realBalance?: number;
              fakeBalance?: number;
              updatedAtMs?: number;
              depositConfirmed?: boolean;
              resetZero?: boolean;
              amount?: number;
              bonusAwarded?: number;
              currency?: string;
              reference?: string;
              receiptNumber?: string;
              welcomeBonus?: WelcomeBonusStatus;
            };
            if (payload?.uid && payload.uid === firebaseUser.uid) {
              if (payload?.welcomeBonus) {
                setWelcomeBonusStatus(payload.welcomeBonus);
              }
              if (
                (payload.depositConfirmed || payload.resetZero) &&
                typeof payload.balance === 'number' &&
                Number.isFinite(payload.balance)
              ) {
                const nextBal = payload.resetZero ? 0 : Number(Math.max(0, payload.balance).toFixed(2));
                const nextFake = payload.resetZero
                  ? 0
                  : Number(
                      Math.max(
                        0,
                        Math.min(nextBal, Number(payload.fakeBalance ?? profileFakeBalanceRef.current))
                      ).toFixed(2)
                    );
                const nextMs = Number(payload.updatedAtMs) || Date.now();
                serverAuthoritativeBalanceRef.current = {
                  uid: firebaseUser.uid,
                  balance: nextBal,
                  fakeBalance: nextFake,
                  updatedAtMs: nextMs,
                };
                if (payload.resetZero) {
                  pendingOpsRef.current = [];
                  serverUnappliedFloorRef.current = null;
                }
                profileBalanceRef.current = nextBal;
                profileFakeBalanceRef.current = nextFake;
                optimisticBalanceRef.current = nextBal;
                optimisticFakeBalanceRef.current = nextFake;
                setOptimisticBalance(nextBal);
                setOptimisticFakeBalance(nextFake);
                setProfile((prev) =>
                  prev
                    ? {
                        ...prev,
                        balance: nextBal,
                        fakeBalance: nextFake,
                        ...(payload.resetZero ? { welcomeBonusAvailable: false } : {}),
                      }
                    : prev
                );
                if (payload.resetZero) {
                  writePersistedUserWallet(firebaseUser.uid, {
                    balance: 0,
                    fakeBalance: 0,
                    updatedAtMs: nextMs,
                    transactions: transactionsRef.current,
                    ledger: walletLedgerRef.current,
                    pendingOps: [],
                  });
                }
              }
              // Force immediate reconcile (bypass 10s throttle) so confirmed deposits or zero-resets always show up instantly
              void reconcileWalletWithServer(firebaseUser, true);
              if (payload.depositConfirmed && payload.amount && payload.amount > 0) {
                const canonicalRef = payload.reference || payload.receiptNumber || String(Date.now());
                const displayRef = payload.receiptNumber || payload.reference || '';
                const depTitle = 'Deposit Confirmed!';
                const depBonus = Number(payload.bonusAwarded || 0);
                const depCur = payload.currency || 'KES';
                const depBody = `${depCur} ${Number(payload.amount).toLocaleString('en-KE')}${
                  depBonus > 0 ? ` + ${depCur} ${depBonus.toLocaleString('en-KE')} Bonus` : ''
                } credited to your SwariBet wallet${displayRef ? ` (${displayRef})` : ''}.`;
                const depId = `dep-${canonicalRef}`;
                try {
                  const seenKey = `swaribet_seen_completed_deps_${firebaseUser.uid}`;
                  const seenArr: string[] = JSON.parse(localStorage.getItem(seenKey) || '[]');
                  if (!seenArr.includes(canonicalRef)) {
                    seenArr.push(canonicalRef);
                    localStorage.setItem(seenKey, JSON.stringify(seenArr.slice(-150)));
                  }
                } catch {
                  // ignore storage errors
                }
                pushInboxMessage({
                  id: depId,
                  title: depTitle,
                  body: depBody,
                  url: '/',
                  playSound: true,
                  variant: 'deposit',
                  createdAtIso: new Date().toISOString(),
                });
                void showLockscreenNotification({
                  title: depTitle,
                  body: depBody,
                  url: '/',
                  tag: depId,
                  icon: resolvedAppIconRef.current,
                  playSound: true,
                  variant: 'deposit',
                });
              }
            }
          } catch {
            void reconcileWalletWithServer(firebaseUser, true);
          }
        });
        evtSource.addEventListener('notification', (ev) => {
          if (!active) return;
          try {
            const payload = JSON.parse((ev as MessageEvent).data) as {
              id?: string;
              title?: string;
              body?: string;
              url?: string;
              playSound?: boolean;
              variant?: 'default' | 'deposit' | 'alert';
              textOnly?: boolean;
              category?: 'sports' | 'casino' | 'general';
              createdAtIso?: string;
            };
            if (payload?.title && payload?.body) {
              const notifId = payload.id || `swb-${Date.now()}`;
              const isTextOnly = Boolean(payload.textOnly);
              pushInboxMessage({
                id: notifId,
                title: payload.title,
                body: payload.body,
                url: payload.url || '/',
                playSound: payload.playSound !== false,
                variant: payload.variant || 'alert',
                textOnly: isTextOnly,
                category: payload.category,
                createdAtIso: payload.createdAtIso || new Date().toISOString(),
              });
              void showLockscreenNotification({
                title: payload.title,
                body: payload.body,
                url: payload.url || '/',
                tag: notifId,
                icon: isTextOnly ? undefined : resolvedAppIconRef.current,
                playSound: payload.playSound !== false,
                variant: payload.variant || 'alert',
                textOnly: isTextOnly,
              });
            }
          } catch {
            // Ignore malformed notification event
          }
        });
        evtSource.addEventListener('casinoControl', (ev) => {
          if (!active) return;
          try {
            const parsed = JSON.parse((ev as MessageEvent).data);
            if (parsed && Array.isArray(parsed.pausedGames)) {
              window.dispatchEvent(
                new CustomEvent('swaribet:casino-control-updated', { detail: parsed })
              );
            }
          } catch {
            window.dispatchEvent(new CustomEvent('swaribet:casino-control-updated'));
          }
        });
        evtSource.addEventListener('crashChat', (ev) => {
          if (!active) return;
          try {
            const parsed = JSON.parse((ev as MessageEvent).data);
            window.dispatchEvent(new CustomEvent('swaribet:crash-chat', { detail: parsed }));
          } catch {
            // ignore
          }
        });
        evtSource.addEventListener('crashRain', (ev) => {
          if (!active) return;
          try {
            const parsed = JSON.parse((ev as MessageEvent).data);
            window.dispatchEvent(new CustomEvent('swaribet:crash-rain', { detail: parsed }));
          } catch {
            // ignore
          }
        });
        evtSource.addEventListener('crashFreeBets', (ev) => {
          if (!active) return;
          try {
            const parsed = JSON.parse((ev as MessageEvent).data);
            if (!parsed?.uid || (firebaseUser && parsed.uid === firebaseUser.uid)) {
              window.dispatchEvent(new CustomEvent('swaribet:crash-free-bets', { detail: parsed }));
            }
          } catch {
            window.dispatchEvent(new CustomEvent('swaribet:crash-free-bets'));
          }
        });
        evtSource.addEventListener('crashLiveRoom', (ev) => {
          if (!active) return;
          try {
            const parsed = JSON.parse((ev as MessageEvent).data);
            window.dispatchEvent(new CustomEvent('swaribet:crash-live-room-ping', { detail: parsed }));
          } catch {
            // ignore
          }
        });
        evtSource.addEventListener('sessionConflict', (ev) => {
          if (!active) return;
          try {
            const parsed = JSON.parse((ev as MessageEvent).data);
            window.dispatchEvent(new CustomEvent('swaribet:session-conflict', { detail: parsed }));
          } catch {
            // ignore
          }
        });
        evtSource.addEventListener('gameConflict', (ev) => {
          if (!active) return;
          try {
            const parsed = JSON.parse((ev as MessageEvent).data);
            window.dispatchEvent(new CustomEvent('swaribet:game-conflict', { detail: parsed }));
          } catch {
            // ignore
          }
        });
        evtSource.addEventListener('betUpdated', (ev) => {
          if (!active || !firebaseUser) return;
          try {
            const payload = JSON.parse((ev as MessageEvent).data) as {
              uid?: string;
              betId?: string;
              ticketCode?: string;
              status?: 'open' | 'won' | 'lost' | 'cashed_out';
              deleted?: boolean;
            };
            if (!payload?.uid || payload.uid !== firebaseUser.uid || !payload.betId) return;
            if (payload.deleted) {
              optimisticBetIdsRef.current.delete(payload.betId);
              setPlacedBets((prev) => {
                const next = prev.filter(
                  (b) =>
                    b.id !== payload.betId &&
                    (!payload.ticketCode || b.ticketCode !== payload.ticketCode)
                );
                placedBetsRef.current = next;
                writePersistedUserBets(firebaseUser.uid, next);
                return next;
              });
              setBetEvaluations((prev) => {
                if (!(payload.betId! in prev)) return prev;
                const next = { ...prev };
                delete next[payload.betId!];
                return next;
              });
            } else if (
              payload.status === 'open' ||
              payload.status === 'won' ||
              payload.status === 'lost' ||
              payload.status === 'cashed_out'
            ) {
              setPlacedBets((prev) => {
                const next = prev.map((b) =>
                  b.id === payload.betId ||
                  (payload.ticketCode && b.ticketCode === payload.ticketCode)
                    ? { ...b, status: payload.status! }
                    : b
                );
                placedBetsRef.current = next;
                writePersistedUserBets(firebaseUser.uid, next);
                return next;
              });
            }
            void reconcileWalletWithServer(firebaseUser);
          } catch {
            // Ignore malformed betUpdated event
          }
        });
      } catch {
        evtSource = null;
      }
    };
    openRealtimeStream();

    let lastVisibilityRefreshAt = Date.now();
    const handleVisibilityOrFocus = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      const now = Date.now();
      if (now - lastVisibilityRefreshAt < 15_000) return;
      lastVisibilityRefreshAt = now;
      void loadServerSiteConfig();
      void refreshPaymentGatewayStatus();
      void fetchDepositAccounts();
      if (firebaseUser) {
        void reconcileWalletWithServer(firebaseUser);
        void syncApprovedManualDeposits();
      }
    };
    window.addEventListener('focus', handleVisibilityOrFocus);
    window.addEventListener('online', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        bc = new BroadcastChannel('swaribet_sync_v1');
        bc.onmessage = () => {
          void loadServerSiteConfig();
          void refreshPaymentGatewayStatus();
          void fetchDepositAccounts();
        };
      } catch {
        bc = null;
      }
    }

    const unsubApiBaseChange = subscribeApiBaseUrlChange(() => {
      if (!active) return;
      void loadServerSiteConfig();
      void refreshPaymentGatewayStatus();
      void fetchDepositAccounts();
      openRealtimeStream();
    });

    return () => {
      active = false;
      window.clearTimeout(secondaryBootTimer);
      unsubSiteConfig?.();
      if (siteConfigRetryTimer !== null) window.clearTimeout(siteConfigRetryTimer);
      unsubPaymentConfig();
      unsubDepositAccounts();
      unsubApiBaseChange();
      evtSource?.close();
      window.removeEventListener('focus', handleVisibilityOrFocus);
      window.removeEventListener('online', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      bc?.close();
    };
  }, [
    applyLatestSiteConfig,
    refreshPaymentGatewayStatus,
    fetchDepositAccounts,
    firebaseUser,
    isAdmin,
    countryCode,
    reconcileWalletWithServer,
    syncApprovedManualDeposits,
    pushInboxMessage,
  ]);

  useEffect(() => {
    if (walletOpen || activeSection === 'profile') {
      void refreshPaymentGatewayStatus();
      void fetchDepositAccounts();
      void syncApprovedManualDeposits();
      if (firebaseUser) {
        void reconcileWalletWithServer(firebaseUser);
      }
    }
  }, [
    walletOpen,
    activeSection,
    refreshPaymentGatewayStatus,
    fetchDepositAccounts,
    syncApprovedManualDeposits,
    reconcileWalletWithServer,
    firebaseUser,
  ]);

  // Verify AstroPay checkout return redirect immediately (?wallet=astropay&reference=...)
  useEffect(() => {
    if (!firebaseUser) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('wallet') !== 'astropay') return;
    const ref = (params.get('reference') || '').trim();
    params.delete('wallet');
    params.delete('reference');
    const qs = params.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`);
    if (!ref) {
      void reconcileWalletWithServer(firebaseUser, true);
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const token = await firebaseUser.getIdToken();
        for (let i = 0; i < 6 && !cancelled; i++) {
          const res = await fetch(`/api/astropay/status/${encodeURIComponent(ref)}?_t=${Date.now()}`, {
            headers: { Authorization: `Bearer ${token}` },
            cache: 'no-store',
          });
          if (res.ok) {
            const json = await safeParseJson<{ status?: string; walletCreditStatus?: string }>(res);
            if (json?.status === 'completed' || json?.status === 'failed') break;
          }
          await new Promise((r) => setTimeout(r, 2000));
        }
      } catch {
        // Reconcile will pick up status on next pass
      }
      if (!cancelled) {
        void reconcileWalletWithServer(firebaseUser, true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [firebaseUser, reconcileWalletWithServer]);

  useEffect(() => {
    if (!authReady || !firebaseUser) return;
    void syncApprovedManualDeposits();
    const unsubManual = onSnapshot(
      query(collection(db, 'manualDeposits'), where('userId', '==', firebaseUser.uid), limit(30)),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as ManualDepositRequest);
        if (list.some((r) => r.status === 'approved' && !r.creditedToWallet)) {
          void processApprovedManualRequests(list);
        }
      },
      (error) => {
        if (isDegradableFirestoreError(error)) return;
        handleFirestoreError(error, OperationType.LIST, 'manualDeposits');
      }
    );
    return () => unsubManual();
  }, [authReady, firebaseUser, syncApprovedManualDeposits, processApprovedManualRequests]);

  // Dynamically apply custom Admin Favicon, App Icon, Canonical URL & Site Name to document.head without stripping multi-size Google Search favicons
  useEffect(() => {
    setMobileMenuLogoFailed(false);
    const rawAppIcon = (siteConfig.appLogoUrl || siteConfig.faviconUrl || siteConfig.logoUrl || '').trim();
    const rawFavicon = (siteConfig.faviconUrl || siteConfig.appLogoUrl || siteConfig.logoUrl || '').trim();
    const isDefaultFavicon =
      !rawFavicon ||
      rawFavicon === '/favicon-192x192.png' ||
      rawFavicon === '/favicon.ico';

    if (!isDefaultFavicon) {
      const customFavicon = withAssetVersion(rawFavicon, siteConfig.updatedAtIso);
      let customIconLink = document.querySelector<HTMLLinkElement>('link[data-swaribet-custom-icon="true"]');
      if (!customIconLink) {
        customIconLink = document.createElement('link');
        customIconLink.rel = 'icon';
        customIconLink.setAttribute('data-swaribet-custom-icon', 'true');
        document.head.prepend(customIconLink);
      }
      if (customIconLink.getAttribute('href') !== customFavicon) {
        customIconLink.href = customFavicon;
      }
    }

    const customAppIcon = withAssetVersion(rawAppIcon, siteConfig.updatedAtIso);
    const existingAppleLink = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]');
    if (customAppIcon && rawAppIcon !== '/favicon-192x192.png') {
      const appleLink = existingAppleLink || document.createElement('link');
      if (appleLink.getAttribute('href') !== customAppIcon) {
        appleLink.rel = 'apple-touch-icon';
        appleLink.href = customAppIcon;
      }
      if (!existingAppleLink) document.head.appendChild(appleLink);
    }

    if (siteConfig.siteName) {
      const appleTitle = document.querySelector<HTMLMetaElement>(
        'meta[name="apple-mobile-web-app-title"]'
      );
      if (appleTitle && appleTitle.content !== siteConfig.siteName) {
        appleTitle.content = siteConfig.siteName;
      }
    }
  }, [siteConfig.faviconUrl, siteConfig.appLogoUrl, siteConfig.logoUrl, siteConfig.siteName, siteConfig.updatedAtIso]);

  // Listen for Firebase Cloud Messaging foreground messages while the app tab is open
  useEffect(() => {
    if (!firebaseUser) return;
    let active = true;
    let unsub: (() => void) | null = null;
    void subscribeForegroundMessages((payload) => {
      if (!active) return;
      const notif = payload.notification || {};
      const data = payload.data || {};
      const title = String(notif.title || data.title || siteConfig.siteName || 'SwariBet').slice(0, 90);
      const body = String(notif.body || data.body || '').slice(0, 260);
      if (!body) return;
      const category = String(data.category || 'announcements');
      const variant: 'deposit' | 'alert' | 'default' =
        category === 'deposits' ? 'deposit' : category === 'bets' || category === 'account' ? 'alert' : 'default';
      const fcmId = String(data.eventId || `fcm-${Date.now()}`);
      pushInboxMessage({
        id: fcmId,
        title,
        body,
        url: String(data.url || '/'),
        playSound: true,
        variant,
        createdAtIso: new Date().toISOString(),
      });
      void showLockscreenNotification({
        title,
        body,
        url: String(data.url || '/'),
        tag: fcmId,
        icon: resolvedAppIconRef.current,
        playSound: true,
        variant,
      });
    }).then((fn) => {
      if (active) unsub = fn;
      else if (fn) fn();
    });
    return () => {
      active = false;
      if (unsub) unsub();
    };
  }, [firebaseUser, siteConfig.siteName, pushInboxMessage]);

  const persistSiteConfigToFirestore = useCallback(
    async (
      updater: (current: SiteConfig) => SiteConfig
    ): Promise<{ ok: boolean; error?: string }> => {
      if (!firebaseUser || !isAdmin) {
        return { ok: false, error: 'Google Administrator sign-in required.' };
      }
      const ref = doc(db, 'siteConfig', 'public');
      let existing: SiteConfig = siteConfig;
      try {
        const snap = await getDoc(ref);
        if (snap.exists()) {
          const rawFs = snap.data() as Partial<SiteConfig>;
          const fsTime = typeof rawFs.updatedAtIso === 'string' ? Date.parse(rawFs.updatedAtIso) || 0 : 0;
          if (fsTime > latestSiteConfigTimeRef.current) {
            existing = normalizeSiteConfig({
              ...siteConfig,
              ...rawFs,
              megaJackpotPrize:
                typeof rawFs.megaJackpotPrize === 'number' ? rawFs.megaJackpotPrize : siteConfig.megaJackpotPrize,
              megaJackpotStake:
                typeof rawFs.megaJackpotStake === 'number' ? rawFs.megaJackpotStake : siteConfig.megaJackpotStake,
              dailyJackpotPrize:
                typeof rawFs.dailyJackpotPrize === 'number' ? rawFs.dailyJackpotPrize : siteConfig.dailyJackpotPrize,
              dailyJackpotStake:
                typeof rawFs.dailyJackpotStake === 'number' ? rawFs.dailyJackpotStake : siteConfig.dailyJackpotStake,
            });
          }
        }
      } catch (err) {
        if (!isDegradableFirestoreError(err)) {
          handleFirestoreError(err, OperationType.GET, 'siteConfig/public');
        }
      }

      const nextConfig = updater(existing);
      const nowIso = new Date(Math.max(Date.now(), latestSiteConfigTimeRef.current + 1)).toISOString();
      const sanitizedGameImages: Record<string, string> = {};
      for (const [k, v] of Object.entries(nextConfig.casinoGameImages || {})) {
        const cleanK = String(k || '').trim().slice(0, 60);
        const cleanV = String(v || '').trim().slice(0, 500);
        if (cleanK && cleanV) sanitizedGameImages[cleanK] = cleanV;
        if (Object.keys(sanitizedGameImages).length >= 60) break;
      }
      const logoUrlClean = (nextConfig.logoUrl || '').trim().slice(0, 500);
      const faviconUrlClean = (nextConfig.faviconUrl || '').trim().slice(0, 500);
      const appLogoUrlClean = (nextConfig.appLogoUrl || '').trim().slice(0, 500);
      const sanitizedPayload: SiteConfig = {
        siteName: (nextConfig.siteName || 'SwariBet').trim().slice(0, 40) || 'SwariBet',
        logoUrl: logoUrlClean,
        faviconUrl: faviconUrlClean,
        appLogoUrl: appLogoUrlClean,
        logoHistory: normalizeLogoHistoryList(nextConfig.logoHistory, [
          { url: logoUrlClean, label: 'Header Logo', uploadedAtIso: nowIso },
          { url: faviconUrlClean, label: 'Browser Favicon', uploadedAtIso: nowIso },
          { url: appLogoUrlClean, label: 'App Icon', uploadedAtIso: nowIso },
        ]),
        openingAnimation: sanitizeOpeningStyle(nextConfig.openingAnimation),
        openingAnimationUrl: (nextConfig.openingAnimationUrl || '').trim().slice(0, 500),
        megaJackpotBgUrl: (nextConfig.megaJackpotBgUrl || '').trim().slice(0, 500),
        megaJackpotBgType: nextConfig.megaJackpotBgType === 'video' ? 'video' : 'image',
        dailyJackpotBgUrl: (nextConfig.dailyJackpotBgUrl || '').trim().slice(0, 500),
        dailyJackpotBgType: nextConfig.dailyJackpotBgType === 'video' ? 'video' : 'image',
        casinoBgUrl: (nextConfig.casinoBgUrl || '').trim().slice(0, 500),
        casinoBgType: nextConfig.casinoBgType === 'video' ? 'video' : 'image',
        virtualsBgUrl: (nextConfig.virtualsBgUrl || '').trim().slice(0, 500),
        virtualsBgType: nextConfig.virtualsBgType === 'video' ? 'video' : 'image',
        casinoGameImages: sanitizedGameImages,
        megaJackpotPrize: Math.max(100, Math.min(10_000_000_000, Math.round(Number(nextConfig.megaJackpotPrize) || 50_000_000))),
        megaJackpotStake: Math.max(1, Math.min(1_000_000, Number((Number(nextConfig.megaJackpotStake) || 99).toFixed(2)))),
        dailyJackpotPrize: Math.max(100, Math.min(10_000_000_000, Math.round(Number(nextConfig.dailyJackpotPrize) || 2_500_000))),
        dailyJackpotStake: Math.max(1, Math.min(1_000_000, Number((Number(nextConfig.dailyJackpotStake) || 50).toFixed(2)))),
        slides: nextConfig.slides.slice(0, 20),
        adverts: nextConfig.adverts.slice(0, 24),
        flashAdverts: nextConfig.flashAdverts.slice(0, 15),
        updatedAtIso: nowIso,
      };

      const mirrorBrandingToBackend = async () => {
        const sendPut = async (forceRefresh: boolean) => {
          const token = await withTimeoutMs(
            firebaseUser.getIdToken(forceRefresh),
            8_000,
            'Auth token refresh'
          );
          return fetchWithTimeout(
            '/api/site-config',
            {
              method: 'PUT',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify(sanitizedPayload),
            },
            12_000
          );
        };
        try {
          let res = await sendPut(false);
          if (res.status === 401) {
            res = await sendPut(true);
          }
          const json = await safeParseJson<{
            ok?: boolean;
            error?: string;
            config?: SiteConfig;
          }>(res);
          return { resOk: res.ok, status: res.status, json };
        } catch (netErr) {
          return {
            resOk: false,
            status: 0,
            json: {
              ok: false,
              error:
                netErr instanceof Error && netErr.message
                  ? netErr.message
                  : 'Server request failed.',
            },
          };
        }
      };

      const notifyTabs = (cfg: SiteConfig) => {
        if (typeof BroadcastChannel !== 'undefined') {
          try {
            const bc = new BroadcastChannel('swaribet_sync_v1');
            bc.postMessage({ type: 'siteConfig', config: cfg });
            bc.close();
          } catch {
            // Ignore BroadcastChannel unavailability
          }
        }
      };

      // Save to backend authoritatively first so SSE broadcasts immediately and never loses updates
      const backendResult = await mirrorBrandingToBackend();
      const effectiveSaved = backendResult.resOk && backendResult.json?.config
        ? backendResult.json.config
        : sanitizedPayload;

      // Attempt direct Firestore write ONLY with the complete payload so newer fields
      // (like megaJackpotPrize, stakes, and logoHistory) are NEVER stripped & wiped back to 50,000,000!
      const saveDirectToFirstFirebase = async (payload: SiteConfig) => {
        try {
          await withTimeoutMs(
            setDoc(ref, { ...payload, updatedAt: serverTimestamp() }),
            8_000,
            'Firestore save'
          );
          return { ok: true as const };
        } catch (firstErr) {
          return { ok: false as const, err: firstErr };
        }
      };

      // If the backend already saved authoritatively, apply immediately and mirror to client Firestore non-blockingly
      if (backendResult.resOk && backendResult.json?.ok) {
        applyLatestSiteConfig(effectiveSaved, { authoritative: true });
        notifyTabs(effectiveSaved);
        void saveDirectToFirstFirebase(effectiveSaved);
        return { ok: true };
      }

      const fsResult = await saveDirectToFirstFirebase(effectiveSaved);
      if (fsResult.ok) {
        applyLatestSiteConfig(effectiveSaved, { authoritative: true });
        notifyTabs(effectiveSaved);
        return { ok: true };
      }

      const err = fsResult.err;
      if (isDegradableFirestoreError(err) || err instanceof Error) {
        const statusHint =
          backendResult.status > 0 ? ` (HTTP ${backendResult.status})` : '';
        return {
          ok: false,
          error:
            backendResult.json?.error ||
            (err instanceof Error && err.message ? err.message : '') ||
            `Could not save site configuration${statusHint}.`,
        };
      }
      handleFirestoreError(err, OperationType.WRITE, 'siteConfig/public');
    },
    [firebaseUser, isAdmin, siteConfig, applyLatestSiteConfig]
  );

  // Refresh jackpot pool pricing whenever Admin updates Mega/Daily jackpot prize or stake
  useEffect(() => {
    let active = true;
    void fetch(`/api/jackpots?_t=${Date.now()}`, { cache: 'no-store' })
      .then((r) => (r.ok ? safeParseJson<{ ok?: boolean; pools?: JackpotPool[] }>(r) : null))
      .then((data) => {
        if (active && data?.ok && Array.isArray(data.pools) && data.pools.length > 0) {
          setJackpotPools(data.pools);
          writeCachedJson(JACKPOTS_CACHE_KEY, data.pools);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [
    siteConfig.megaJackpotPrize,
    siteConfig.megaJackpotStake,
    siteConfig.dailyJackpotPrize,
    siteConfig.dailyJackpotStake,
  ]);

  // Verify Paystack redirect return (?wallet=verified&reference=... or ?reference=...)
  useEffect(() => {
    if (!firebaseUser) return;
    const params = new URLSearchParams(window.location.search);
    const ref = (params.get('reference') || params.get('trxref') || '').trim();
    const walletFlag = params.get('wallet');
    if (!ref && walletFlag !== 'verified') return;
    if (ref && verifiedPaystackRefsRef.current.has(ref)) return;
    if (ref) verifiedPaystackRefsRef.current.add(ref);

    let active = true;
    (async () => {
      try {
        const token = await firebaseUser.getIdToken();
        if (ref) {
          const res = await fetch(`/api/paystack/verify/${encodeURIComponent(ref)}?_t=${Date.now()}`, {
            headers: { Authorization: `Bearer ${token}` },
            cache: 'no-store',
          });
          const json = await safeParseJson<{
            ok?: boolean;
            status?: 'pending' | 'completed' | 'failed';
            amount?: number;
            currency?: string;
            receiptNumber?: string;
          }>(res);
          if (active && json?.ok && json.status === 'completed' && json.amount) {
            const pTitle = 'Paystack Deposit Confirmed!';
            const pBody = `${json.currency || 'KES'} ${Number(json.amount).toLocaleString('en-KE')} added to your SwariBet account.`;
            pushInboxMessage({
              id: `paystack-${ref}`,
              title: pTitle,
              body: pBody,
              url: '/',
              playSound: true,
              variant: 'deposit',
              createdAtIso: new Date().toISOString(),
            });
            await showLockscreenNotification({
              title: pTitle,
              body: pBody,
              url: '/',
              icon: resolvedAppIconRef.current,
              playSound: true,
              variant: 'deposit',
            });
          }
        }
        if (active) {
          await reconcileWalletWithServer(firebaseUser, true);
        }
      } catch {
        if (active) {
          await reconcileWalletWithServer(firebaseUser, true);
        }
      } finally {
        if (active) {
          params.delete('wallet');
          params.delete('reference');
          params.delete('trxref');
          const nextSearch = params.toString();
          const cleanUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`;
          window.history.replaceState({}, '', cleanUrl);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [firebaseUser, reconcileWalletWithServer]);

  // Unlock audio on first user gesture anywhere in the app
  useEffect(() => {
    const onGesture = () => {
      unlockNotificationAudio();
      window.removeEventListener('pointerdown', onGesture);
      window.removeEventListener('keydown', onGesture);
    };
    window.addEventListener('pointerdown', onGesture, { passive: true });
    window.addEventListener('keydown', onGesture, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', onGesture);
      window.removeEventListener('keydown', onGesture);
    };
  }, []);

  // Sync admin API integrations & cross-server siteConfig hydration in real time when signed in as Admin
  useEffect(() => {
    if (!firebaseUser || !isAdmin) return;
    let active = true;
    let lastKnownUpdatedMs = 0;

    const hydrateServerIntegrationsFromFirestore = async (fsData: Partial<AdminApiIntegrations>) => {
      if (!active || (!fsData.payment && !fsData.sports)) return;
      const fsUpdatedMs = fsData.updatedAtIso ? Date.parse(fsData.updatedAtIso) || 0 : 0;
      if (lastKnownUpdatedMs > 0 && fsUpdatedMs > 0 && fsUpdatedMs <= lastKnownUpdatedMs) {
        return;
      }
      const rawPay = (fsData.payment || {}) as Partial<AdminApiIntegrations['payment']> & {
        provider?: PaymentProviderId;
      };
      const baseGws = DEFAULT_ADMIN_INTEGRATIONS.payment.gateways;
      const incomingGws = (rawPay.gateways || {}) as Partial<PaymentGatewaysMap>;
      const primaryId: PaymentProviderId =
        rawPay.primaryProvider &&
        ['sasapay', 'astropay', 'paystack', 'daraja', 'custom'].includes(
          rawPay.primaryProvider
        )
          ? rawPay.primaryProvider
          : rawPay.provider &&
              ['sasapay', 'astropay', 'paystack', 'daraja', 'custom'].includes(
                rawPay.provider
              )
            ? rawPay.provider
            : 'sasapay';
      const merged: AdminApiIntegrations = {
        payment: {
          primaryProvider: primaryId,
          gateways: {
            sasapay: { ...baseGws.sasapay, ...(incomingGws.sasapay || {}) },
            astropay: { ...baseGws.astropay, ...(incomingGws.astropay || {}) },
            paystack: { ...baseGws.paystack, ...(incomingGws.paystack || {}) },
            daraja: { ...baseGws.daraja, ...(incomingGws.daraja || {}) },
            custom: { ...baseGws.custom, ...(incomingGws.custom || {}) },
          },
        },
        sports: { ...DEFAULT_ADMIN_INTEGRATIONS.sports, ...(fsData.sports || {}) },
        updatedAtIso: String(fsData.updatedAtIso || new Date().toISOString()),
      };
      try {
        const token = await firebaseUser.getIdToken();
        const syncRes = await fetch('/api/admin/integrations', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(merged),
        });
        if (!syncRes.ok) return;
        const syncJson = await safeParseJson<{
          ok?: boolean;
          integrations?: AdminApiIntegrations;
          effectiveStatus?: {
            paymentConfigured: boolean;
            withdrawConfigured: boolean;
            webhookConfigured: boolean;
            sportsKeyConfigured: boolean;
            activeGateways?: PublicGatewayOption[];
          };
        }>(syncRes);
        if (active && syncJson?.ok && syncJson.integrations) {
          lastKnownUpdatedMs = fsUpdatedMs || Date.now();
          setAdminIntegrations(syncJson.integrations);
          if (syncJson.effectiveStatus) {
            setIntegrationStatus(syncJson.effectiveStatus);
            writeCachedJson(PAYMENT_STATUS_CACHE_KEY, syncJson.effectiveStatus);
            setDoc(doc(db, 'paymentConfig', 'public'), {
              primaryProvider: syncJson.integrations.payment.primaryProvider,
              paymentConfigured: Boolean(syncJson.effectiveStatus.paymentConfigured),
              withdrawConfigured: Boolean(syncJson.effectiveStatus.withdrawConfigured),
              webhookConfigured: Boolean(syncJson.effectiveStatus.webhookConfigured),
              sportsKeyConfigured: Boolean(syncJson.effectiveStatus.sportsKeyConfigured),
              activeGateways: Array.isArray(syncJson.effectiveStatus.activeGateways)
                ? syncJson.effectiveStatus.activeGateways.slice(0, 16)
                : [],
              updatedAtIso: syncJson.integrations.updatedAtIso || new Date().toISOString(),
              updatedAt: serverTimestamp(),
            }).catch(() => {});
          }
        }
      } catch {
        // Ignore transient errors
      }
    };

    let unsubIntegrations: (() => void) | null = null;
    const loadServerAdminIntegrations = async () => {
      try {
        const token = await firebaseUser.getIdToken();
        const res = await fetch('/api/admin/integrations', {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        });
        if (res.ok) {
          const json = await safeParseJson<{
            ok?: boolean;
            integrations?: AdminApiIntegrations;
            effectiveStatus?: {
              paymentConfigured: boolean;
              withdrawConfigured: boolean;
              webhookConfigured: boolean;
              sportsKeyConfigured: boolean;
              activeGateways?: PublicGatewayOption[];
            };
          }>(res);
          if (active && json?.ok && json.integrations) {
            lastKnownUpdatedMs = json.integrations.updatedAtIso
              ? Date.parse(json.integrations.updatedAtIso) || 0
              : 0;
            setAdminIntegrations(json.integrations);
            if (json.effectiveStatus) {
              setIntegrationStatus(json.effectiveStatus);
              writeCachedJson(PAYMENT_STATUS_CACHE_KEY, json.effectiveStatus);
            }
          }
        }
      } catch {
        // Ignore transient network errors
      }
    };

    const unsubBackendBaseChange = subscribeApiBaseUrlChange(() => {
      if (!active) return;
      void loadServerAdminIntegrations();
    });

    (async () => {
      await loadServerAdminIntegrations();
      if (!active) return;
      unsubIntegrations = onSnapshot(
        doc(db, 'adminIntegrations', 'config'),
        (snap) => {
          if (!active || !snap.exists()) return;
          void hydrateServerIntegrationsFromFirestore(snap.data() as Partial<AdminApiIntegrations>);
        },
        () => {
          // Ignore Firestore permission error on fresh environment
        }
      );
    })();

    return () => {
      active = false;
      unsubBackendBaseChange();
      unsubIntegrations?.();
    };
  }, [firebaseUser, isAdmin]);

  const handleSaveAdminUploadEntries = useCallback(
    async (
      entries: Array<{
        uuid: string;
        cdnUrl: string;
        name?: string;
        mimeType?: string;
        size?: number;
        isVideo?: boolean;
        isImage?: boolean;
      }>
    ) => {
      const normalized: UploadcareDraftEntry[] = entries.map((e) => {
        const isVideo = Boolean(e.isVideo || e.mimeType?.startsWith('video/'));
        const isImage = e.isImage ?? !isVideo;
        return {
          uuid: e.uuid,
          cdnUrl: e.cdnUrl,
          previewUrl: `https://48uir294af.ucarecd.net/${e.uuid}/-/preview/1000x1000/`,
          adaptiveVideoUrl: `https://48uir294af.ucarecd.net/${e.uuid}/adaptive_video/`,
          name:
            e.name ||
            (isVideo ? `poster-${e.uuid.slice(0, 6)}.mp4` : `poster-${e.uuid.slice(0, 6)}.jpg`),
          mimeType: e.mimeType || (isVideo ? 'video/mp4' : 'image/jpeg'),
          size: e.size || 0,
          isImage,
          isVideo,
        };
      });
      return handleSaveUploads(normalized);
    },
    [handleSaveUploads]
  );

  const fetchFootballHub = useCallback(async () => {
    try {
      const res = await fetch(buildApiUrl('/api/sportsbook/football/hub'));
      if (res.ok) {
        const json = await safeParseJson<{ ok?: boolean } & Partial<FootballHubData>>(res);
        if (json?.ok) {
          setFootballHub({
            topCompetitions: Array.isArray(json.topCompetitions) ? json.topCompetitions : [],
            topLeagues: Array.isArray(json.topLeagues) ? json.topLeagues : [],
            topScorers: Array.isArray(json.topScorers) ? json.topScorers : [],
            recentResults: Array.isArray(json.recentResults) ? json.recentResults : [],
            counts: json.counts || { live: 0, scheduled: 0, finished: 0 },
          });
        }
      }
    } catch {
      // Non-fatal hub refresh
    }
  }, []);

  // Live sportsbook fetch (SWR cached + non-blocking refresh)
  const matchesCountRef = useRef<number>(matches.length);
  matchesCountRef.current = matches.length;

  const fetchLiveMatches = useCallback(async () => {
    setIsLoadingFeed((prev) => prev && matchesCountRef.current === 0);
    try {
      const res = await fetch(buildApiUrl('/api/sportsbook/matches', { sport: 'all' }));
      if (res.ok) {
        const json = await safeParseJson<{ ok?: boolean; matches?: MatchItem[] }>(res);
        if (json?.ok && Array.isArray(json.matches)) {
          setMatches(json.matches);
          writeCachedJson(MATCHES_CACHE_KEY, json.matches);
          setLastUpdated(
            new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          );
        }
      }
    } catch {
      // Keep cached/current matches if network temporarily unavailable
    } finally {
      setIsLoadingFeed(false);
    }
    void fetchFootballHub();
  }, [fetchFootballHub]);

  useEffect(() => {
    void fetchLiveMatches();
    const poll = window.setInterval(() => {
      void fetchLiveMatches();
    }, 60_000);
    return () => window.clearInterval(poll);
  }, [fetchLiveMatches]);

  // Single-fixture resolution for /match/:id (supports direct links, refresh, finished/postponed fixtures)
  useEffect(() => {
    if (activeSection !== 'match' || !activeMatchId) return;
    let cancelled = false;
    setMatchLookup((prev) => ({
      id: activeMatchId,
      loading: true,
      match: prev.id === activeMatchId ? prev.match : null,
      details: prev.id === activeMatchId ? prev.details : null,
      notFound: false,
      temporaryError: false,
      error: null,
    }));

    fetch(buildApiUrl(`/api/sportsbook/match/${encodeURIComponent(activeMatchId)}`))
      .then(async (res) => {
        const json = await safeParseJson<{
          ok?: boolean;
          match?: MatchItem;
          details?: FootballMatchDetails | null;
          notFound?: boolean;
          temporaryError?: boolean;
          error?: string;
        }>(res);
        if (cancelled) return;
        if (res.ok && json?.ok && json.match) {
          setMatchLookup({
            id: activeMatchId,
            loading: false,
            match: json.match,
            details: json.details || null,
            notFound: false,
            temporaryError: false,
            error: null,
          });
          setOpenedExtraMatch(json.match);
          return;
        }
        const isNotFound = res.status === 404 || Boolean(json?.notFound);
        setMatchLookup((prev) => ({
          id: activeMatchId,
          loading: false,
          match: prev.id === activeMatchId ? prev.match : null,
          details: prev.id === activeMatchId ? prev.details : null,
          notFound: isNotFound,
          temporaryError: !isNotFound,
          error:
            json?.error ||
            (isNotFound
              ? 'This fixture could not be found.'
              : 'Live fixture details are temporarily unavailable. Please try again.'),
        }));
      })
      .catch(() => {
        if (cancelled) return;
        setMatchLookup((prev) => ({
          id: activeMatchId,
          loading: false,
          match: prev.id === activeMatchId ? prev.match : null,
          details: prev.id === activeMatchId ? prev.details : null,
          notFound: false,
          temporaryError: true,
          error: 'Network error loading fixture details. Please try again.',
        }));
      });

    return () => {
      cancelled = true;
    };
  }, [activeSection, activeMatchId, matchRetryNonce]);

  // Betika-style auto-updating live odds ticker once games have started (unlocked live games only)
  useEffect(() => {
    const id = window.setInterval(() => {
      setMatches((prev) => {
        if (prev.length === 0) return prev;
        const { nextMatches, trends } = tickLiveMatchOdds(prev);
        if (Object.keys(trends).length > 0) {
          setOddsTrends((old) => ({ ...old, ...trends }));
          // Keep any active unlocked live selection's odds synchronized cleanly
          setSelections((prevSel) =>
            prevSel.map((sel) => {
              if (!sel.isLive) return sel;
              const match = nextMatches.find((m) => m.id === sel.matchId);
              if (!match || getMatchBetLock(match).locked) return sel;
              const allOpts = [
                ...match.markets['1X2'],
                ...match.markets.DC,
                ...match.markets.OU25,
                ...match.markets.BTTS,
              ];
              const opt = allOpts.find((o) => `${match.id}:${o.id}` === sel.id);
              return opt ? { ...sel, odds: opt.odds } : sel;
            })
          );
        }
        return nextMatches;
      });
    }, 4500);
    return () => window.clearInterval(id);
  }, []);

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_PREF_KEY, String(darkMode));
    } catch {
      // Ignore storage errors
    }
  }, [darkMode]);

  const filteredMatches = useMemo(() => {
    return matches.filter((m) => {
      if (activeSection === 'sports' && m.isLive) return false;
      if (activeSection === 'live' && !m.isLive) return false;
      if (selectedSport !== 'all' && m.sport !== selectedSport) return false;
      if (selectedLeague && !matchesSelectedLeague(m.league, selectedLeague, m.country)) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hit =
          m.homeTeam.toLowerCase().includes(q) ||
          m.awayTeam.toLowerCase().includes(q) ||
          m.league.toLowerCase().includes(q) ||
          m.country.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [matches, activeSection, selectedSport, selectedLeague, searchQuery]);

  const liveCount = useMemo(() => matches.filter((m) => m.isLive).length, [matches]);

  const sportCounts = useMemo(() => {
    const counts: Record<string, number> = { all: matches.length };
    for (const m of matches) {
      counts[m.sport] = (counts[m.sport] || 0) + 1;
    }
    return counts;
  }, [matches]);

  const liveSportCounts = useMemo(() => {
    const liveOnlyList = matches.filter((m) => m.isLive);
    const counts: Record<string, number> = { all: liveOnlyList.length };
    for (const m of liveOnlyList) {
      counts[m.sport] = (counts[m.sport] || 0) + 1;
    }
    return counts;
  }, [matches]);

  const popularLeagues = useMemo(() => {
    const map = new Map<
      string,
      { name: string; country: string; sport: Exclude<SportId, 'all'>; count: number; logo?: string }
    >();
    const hubLogos = new Map<string, string>();
    if (footballHub) {
      for (const c of [...footballHub.topLeagues, ...footballHub.topCompetitions]) {
        if (c.logo) hubLogos.set(c.name.toLowerCase(), c.logo);
      }
    }
    for (const m of matches) {
      const existing = map.get(m.league);
      if (existing) {
        existing.count += 1;
        if (!existing.logo && m.leagueLogo) existing.logo = m.leagueLogo;
      } else {
        map.set(m.league, {
          name: m.league,
          country: m.country,
          sport: m.sport,
          count: 1,
          logo: m.leagueLogo || hubLogos.get(m.league.toLowerCase()),
        });
      }
    }
    return Array.from(map.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 12);
  }, [matches, footballHub]);

  const handleToggleTheme = () => {
    const next = !darkMode;
    setDarkMode(next);
    if (firebaseUser) {
      updateDoc(doc(db, 'users', firebaseUser.uid), {
        darkMode: next,
        updatedAt: serverTimestamp(),
      }).catch((err) => {
        if (!isDegradableFirestoreError(err)) {
          handleFirestoreError(err, OperationType.UPDATE, `users/${firebaseUser.uid}`);
        }
      });
    }
  };

  const handleGoogleAuth = async (
    enteredPhone: string,
    mode: 'login' | 'register',
    referralCode?: string,
    enteredCountryCode?: string
  ): Promise<{ ok: boolean; error?: string }> => {
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const tokenRes = await cred.user.getIdTokenResult().catch(() => null);
      const provider = tokenRes?.signInProvider || 'google.com';
      setAuthSignInProvider(provider);
      await ensureUserProfile(cred.user, enteredPhone, referralCode, enteredCountryCode);
      const isGoogleAdmin =
        isAdminEmail(cred.user.email) &&
        cred.user.emailVerified &&
        provider === 'google.com';
      navigateTo(isGoogleAdmin ? 'admin' : 'sports', null);
      setFlashTriggerKey((k) => k + 1);
      if (!isGoogleAdmin && mode === 'register') {
        setWalletOpen(true);
      }
      return { ok: true };
    } catch (err: unknown) {
      const code = String((err as { code?: string })?.code || '');
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return { ok: false, error: 'Sign-in cancelled. Click Continue with Google to proceed.' };
      }
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment'
      ) {
        try {
          sessionStorage.setItem(
            PENDING_GOOGLE_CTX_KEY,
            JSON.stringify({ phone: enteredPhone, mode, ref: referralCode || '' })
          );
          await signInWithRedirect(auth, googleProvider);
          return { ok: true };
        } catch (redirErr) {
          return { ok: false, error: mapFirebaseAuthError(redirErr) };
        }
      }
      return {
        ok: false,
        error: mapFirebaseAuthError(err),
      };
    }
  };

  const handlePhoneSignup = async (
    enteredIdentifier: string,
    password: string,
    enteredName: string,
    referralCode?: string,
    enteredCountryCode?: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const trimmed = enteredIdentifier.trim();
    if (isAdminEmail(trimmed)) {
      return {
        ok: false,
        error: 'Administrator access requires Google Sign-In with amivoncompanyltd@gmail.com.',
      };
    }
    const activeCountry = enteredCountryCode || countryCode;
    const isEmail = trimmed.includes('@');
    const cleanPhone = isEmail ? '' : normalizePhoneForStorage(trimmed, activeCountry);
    const authEmail = isEmail ? trimmed : phoneToAuthEmail(cleanPhone, activeCountry);
    if (!isEmail && cleanPhone) {
      try {
        const chkRes = await fetch(
          `/api/auth/check-phone?phone=${encodeURIComponent(cleanPhone)}`,
          { cache: 'no-store' }
        );
        const chkJson = await safeParseJson<{ ok?: boolean; available?: boolean }>(chkRes);
        if (chkJson?.ok && chkJson.available === false) {
          return {
            ok: false,
            error:
              'This phone number is already registered to an existing SwariBet account. Sign in to that account so your balance stays together.',
          };
        }
      } catch {
        // Proceed to Firebase Auth which also enforces unique phone-email accounts
      }
    }
    try {
      const cred = await createUserWithEmailAndPassword(auth, authEmail, password);
      const fallbackName = isEmail
        ? trimmed.split('@')[0]
        : `Player ${cleanPhone.slice(-4)}`;
      const nameToSave = (enteredName || fallbackName).slice(0, 80);
      await updateProfile(cred.user, { displayName: nameToSave }).catch(() => {});
      if (cleanPhone) {
        try {
          const token = await cred.user.getIdToken();
          await fetch('/api/player/account/claim-phone', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ phone: cleanPhone }),
          });
        } catch {
          // Best-effort mirror right after signup
        }
      }
      await ensureUserProfile(cred.user, cleanPhone, referralCode, activeCountry);
      navigateTo('sports', null);
      setFlashTriggerKey((k) => k + 1);
      if (!isEmail) setWalletOpen(true);
      return { ok: true };
    } catch (err: unknown) {
      return { ok: false, error: mapFirebaseAuthError(err) };
    }
  };

  const handlePhoneLogin = async (
    identifier: string,
    password: string,
    enteredCountryCode?: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const trimmed = identifier.trim();
    if (isAdminEmail(trimmed)) {
      return {
        ok: false,
        error: 'Administrator login requires Continue with Google using amivoncompanyltd@gmail.com.',
      };
    }
    const activeCountry = enteredCountryCode || countryCode;
    const isEmail = trimmed.includes('@');
    const authEmail = isEmail ? trimmed : phoneToAuthEmail(trimmed, activeCountry);
    try {
      const cred = await signInWithEmailAndPassword(auth, authEmail, password);
      sessionClaimGraceUntilRef.current = Date.now() + 5000;
      setSessionClosedNotice(null);
      await ensureUserProfile(
        cred.user,
        isEmail ? '' : normalizePhoneForStorage(trimmed, activeCountry),
        undefined,
        activeCountry
      );
      navigateTo('sports', null);
      setFlashTriggerKey((k) => k + 1);
      return { ok: true };
    } catch (err: unknown) {
      return { ok: false, error: mapFirebaseAuthError(err) };
    }
  };

  const handleResetPassword = async (
    identifier: string
  ): Promise<{ ok: boolean; message?: string; error?: string }> => {
    const trimmed = identifier.trim();
    if (isAdminEmail(trimmed)) {
      return {
        ok: false,
        error: 'Administrator access uses Google Sign-In only (password reset is disabled).',
      };
    }
    if (!trimmed.includes('@')) {
      return {
        ok: false,
        error:
          'Phone-number accounts do not have an email inbox for reset links. If you are signed in, update your password in Profile → Password & Security, or contact 24/7 Support for help.',
      };
    }
    try {
      await sendPasswordResetEmail(auth, trimmed);
      return {
        ok: true,
        message: `Password reset link sent to ${trimmed}. Check your inbox and spam folder.`,
      };
    } catch (err: unknown) {
      return { ok: false, error: mapFirebaseAuthError(err) };
    }
  };

  const handleChangePassword = async (
    currentPassword: string,
    newPassword: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!firebaseUser || !firebaseUser.email) {
      return { ok: false, error: 'Sign in with your phone number and password first.' };
    }
    try {
      const credential = EmailAuthProvider.credential(firebaseUser.email, currentPassword);
      await reauthenticateWithCredential(firebaseUser, credential);
      await updatePassword(firebaseUser, newPassword);
      return { ok: true };
    } catch (err: unknown) {
      return { ok: false, error: mapFirebaseAuthError(err) };
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
    setWalletOpen(false);
    navigateTo('sports', null);
  };

  const handleCloseAccount = async () => {
    if (!firebaseUser) return;
    const uid = firebaseUser.uid;
    try {
      await deleteDoc(doc(db, 'users', uid));
      await signOut(auth);
      setWalletOpen(false);
      navigateTo('sports', null);
    } catch (err) {
      if (isDegradableFirestoreError(err)) {
        await signOut(auth);
        setWalletOpen(false);
        navigateTo('sports', null);
        return;
      }
      handleFirestoreError(err, OperationType.DELETE, `users/${uid}`);
    }
  };

  const handleToggleSelection = (match: MatchItem, option: OddsOption) => {
    if (getMatchBetLock(match).locked) {
      return;
    }
    const selectionId = `${match.id}:${option.id}`;
    setSelections((prev) => {
      const exists = prev.some((s) => s.id === selectionId);
      if (exists) {
        return prev.filter((s) => s.id !== selectionId);
      }
      const withoutSameMatch = prev.filter((s) => s.matchId !== match.id);
      const startMs =
        typeof match.startTimeMs === 'number'
          ? match.startTimeMs
          : Date.now() + 15 * 60_000;
      const endMs =
        typeof match.endTimeMs === 'number'
          ? match.endTimeMs
          : startMs + defaultSportDurationMs(match.sport);
      const next: BetSelection = {
        id: selectionId,
        matchId: match.id,
        matchLabel: `${match.homeTeam} vs ${match.awayTeam}`,
        league: match.league,
        sport: match.sport,
        marketLabel: option.market,
        pickLabel: option.label,
        odds: option.odds,
        isLive: match.isLive,
        startTimeMs: startMs,
        endTimeMs: endMs,
        startTimeLabel: match.startTimeLabel || match.kickoff || formatNairobiKickoff(startMs),
        endTimeLabel: match.endTimeLabel || formatNairobiKickoff(endMs),
      };
      return [...withoutSameMatch, next];
    });
    setSlipTab('slip');
  };

  // Multi-Country Instant Deposit (Requires configured Payment API + Atomic Firestore Credit + Persistent Ledger)
  const handleMpesaDeposit = async (
    amount: number,
    phone: string,
    provider?: PaymentProviderId,
    opts?: {
      countryCode?: string;
      currency?: string;
      network?: string;
      channel?: string;
      networkCode?: string;
      checkoutMode?: 'collection' | 'payment_link';
      signal?: AbortSignal;
    }
  ): Promise<WalletActionResult> => {
    if (!firebaseUser) {
      return { ok: false, error: 'Please sign in first to deposit.' };
    }
    if (!integrationStatus.paymentConfigured) {
      const freshStatus = await refreshPaymentGatewayStatus();
      if (!freshStatus?.paymentConfigured) {
        return {
          ok: false,
          error: 'Deposits are currently disabled because no Payment API is configured.',
        };
      }
    }
    const activeCountry = getCountryOption(opts?.countryCode || countryCode);
    const activeCurrency = (opts?.currency || activeCountry.currency || 'KES').toUpperCase();
    if (!Number.isFinite(amount) || amount < 1 || amount > 250000) {
      return { ok: false, error: `Deposit amount must be between ${activeCurrency} 1 and ${activeCurrency} 250,000.` };
    }
    const cleanPhone = normalizePhoneForStorage(phone, activeCountry.code);
    try {
      let idToken = await withTimeoutMs(firebaseUser.getIdToken(), 8_000, 'Auth token');
      const chosenProvider: PaymentProviderId =
        provider === 'astropay' ? 'astropay' : 'sasapay';
      const depositEndpoint =
        chosenProvider === 'astropay' ? '/api/astropay/deposit' : '/api/mpesa/deposit';
      const depositPayload = JSON.stringify({
        amount,
        phone: cleanPhone || phone,
        countryCode: activeCountry.code,
        currency: activeCurrency,
        network: opts?.channel || opts?.network || activeCountry.defaultNetwork,
        ...(opts?.channel ? { channel: opts.channel } : {}),
        ...(opts?.networkCode ? { networkCode: opts.networkCode } : {}),
        ...(opts?.checkoutMode ? { checkoutMode: opts.checkoutMode } : {}),
        provider: chosenProvider,
      });
      let res = await fetchWithTimeout(
        depositEndpoint,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: depositPayload,
        },
        25_000,
        opts?.signal
      );
      if (res.status === 401) {
        idToken = await withTimeoutMs(firebaseUser.getIdToken(true), 8_000, 'Auth token refresh');
        res = await fetchWithTimeout(
          depositEndpoint,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${idToken}`,
            },
            body: depositPayload,
          },
          25_000,
          opts?.signal
        );
      }

      const parsed = await readApiResponse<{
        ok?: boolean;
        code?: string;
        mode?: 'sasapay-live' | 'astropay-live' | 'astropay-sandbox' | 'paystack-live' | 'custom-live' | 'daraja-live' | 'daraja-sandbox';
        status?: 'pending' | 'completed' | 'failed';
        checkoutRequestId?: string;
        receiptNumber?: string;
        creditedAmount?: number;
        authorizationUrl?: string;
        message?: string;
        error?: string;
      }>(res);
      const data = parsed.data;

      if (!res.ok || !data?.ok) {
        if (data?.code === 'PAYMENT_API_NOT_CONFIGURED') {
          void refreshPaymentGatewayStatus();
        }
        return {
          ok: false,
          error:
            data?.error ||
            parsed.errorText ||
            'Payment service is temporarily unavailable. Please try again.',
        };
      }

      const creditedAmount = Number((data.creditedAmount ?? amount).toFixed(2));
      let finalStatus = data.status || 'completed';
      let receipt = data.receiptNumber;
      let finalMessage = data.message;

      if (data.authorizationUrl && finalStatus === 'pending') {
        return {
          ok: true,
          status: 'pending',
          authorizationUrl: data.authorizationUrl,
          message:
            finalMessage ||
            'Checkout link ready — payment is not complete yet. Finish payment on the secure page and your balance will credit once confirmed.',
        };
      }

      // Poll Payment Gateway status rapidly (1.5s first, then every 2s for up to 3 minutes) with network-blip resilience
      let serverConfirmedWallet: { balance: number; fakeBalance: number; realBalance: number } | null = null;
      let serverWalletCredited = false;
      let serverBonusAwarded = 0;
      let serverWelcomeBonus: WelcomeBonusStatus | null = null;
      if (finalStatus === 'pending' && data.checkoutRequestId) {
        const statusBase =
          chosenProvider === 'astropay' ? '/api/astropay/status' : '/api/mpesa/status';
        const deadline = Date.now() + 180_000;
        let pollAttempt = 0;
        while (Date.now() < deadline) {
          if (opts?.signal?.aborted) {
            return {
              ok: false,
              status: 'pending',
              error:
                'Stopped waiting for payment prompt. If you already paid, enter your M-Pesa confirmation code below to verify and credit your wallet.',
            };
          }
          await sleepAbortable(pollAttempt === 0 ? 1500 : 2000, opts?.signal);
          if (opts?.signal?.aborted) {
            return {
              ok: false,
              status: 'pending',
              error:
                'Stopped waiting for payment prompt. If you already paid, enter your M-Pesa confirmation code below to verify and credit your wallet.',
            };
          }
          pollAttempt += 1;
          try {
            const pollRes = await fetchWithTimeout(
              `${statusBase}/${encodeURIComponent(data.checkoutRequestId)}?_t=${Date.now()}`,
              { headers: { Authorization: `Bearer ${idToken}` }, cache: 'no-store' },
              12_000,
              opts?.signal
            );
            if (pollRes.ok) {
              const pollJson = await safeParseJson<{
                status?: 'pending' | 'completed' | 'failed';
                receiptNumber?: string;
                resultDesc?: string;
                walletCreditStatus?: 'pending' | 'credited' | 'failed';
                bonusAwarded?: number;
                welcomeBonus?: WelcomeBonusStatus;
                wallet?: { balance: number; fakeBalance: number; realBalance: number } | null;
              }>(pollRes);
              if (pollJson?.status === 'completed') {
                finalStatus = 'completed';
                receipt = pollJson.receiptNumber || receipt;
                serverWalletCredited = pollJson.walletCreditStatus === 'credited';
                serverConfirmedWallet = serverWalletCredited ? pollJson.wallet || null : null;
                serverBonusAwarded = Math.max(0, Number(Number(pollJson.bonusAwarded || 0).toFixed(2)));
                serverWelcomeBonus = pollJson.welcomeBonus || null;
                finalMessage = `Payment confirmed (${receipt || data.checkoutRequestId}) · ${activeCurrency} ${creditedAmount.toLocaleString()} credited.`;
                break;
              }
              if (pollJson?.status === 'failed') {
                return {
                  ok: false,
                  error: pollJson.resultDesc || 'Transaction was cancelled or failed.',
                };
              }
            }
          } catch {
            if (opts?.signal?.aborted) {
              return {
                ok: false,
                status: 'pending',
                error:
                  'Stopped waiting for payment prompt. If you already paid, enter your M-Pesa confirmation code below to verify and credit your wallet.',
              };
            }
            // Brief mobile network blip (e.g. switching Wi-Fi/4G while entering PIN) — keep polling safely
          }
        }
        if (finalStatus === 'pending') {
          return {
            ok: false,
            status: 'pending',
            error:
              'Still awaiting payment confirmation. If you already paid, enter your M-Pesa confirmation code below or wait for automatic crediting.',
          };
        }
      }

      const uid = firebaseUser.uid;
      const userRef = doc(db, 'users', uid);
      const nowLabel = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      let bonusAwarded = serverBonusAwarded;
      let ledgerBefore = optimisticBalanceRef.current ?? profileBalanceRef.current;
      let ledgerAfter = ledgerBefore + creditedAmount + bonusAwarded;
      const safePayRef = data.checkoutRequestId
        ? data.checkoutRequestId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 60)
        : '';
      const depositTxId = safePayRef ? `tx_dep_${safePayRef}` : makeDocId('tx_dep');
      let firestoreSynced = false;

      if (!profile) {
        await ensureUserProfile(firebaseUser, cleanPhone, undefined, activeCountry.code).catch(() => {});
      }

      const safeDepositRef = (receipt
        ? `Deposit ${receipt} (${cleanPhone})`
        : `Deposit (${cleanPhone})`
      ).slice(0, 140);

      // ONLY treat serverConfirmedWallet as authoritative when server confirms the deposit credit committed!
      const hasAuthoritativeServerWallet = Boolean(
        serverWalletCredited && serverConfirmedWallet && Number.isFinite(serverConfirmedWallet.balance)
      );

      inFlightWalletOpsRef.current += 1;
      try {
        if (hasAuthoritativeServerWallet && serverConfirmedWallet) {
          // Server already atomically credited durableWallet / server wallet and mirrored to Firestore.
          // Adopt its exact balance — NEVER run an additive client-side transaction on top!
          ledgerAfter = Number(Math.max(0, serverConfirmedWallet.balance).toFixed(2));
          firestoreSynced = true;
        } else {
        try {
          await runTransaction(db, async (tx) => {
            const depositTxRef = doc(db, 'users', uid, 'transactions', depositTxId);
            const [snap, existingTx] = await Promise.all([tx.get(userRef), tx.get(depositTxRef)]);
            if (existingTx.exists()) {
              const current = snap.exists() ? (snap.data() as UserProfileDoc) : null;
              ledgerBefore = current?.balance ?? ledgerBefore;
              ledgerAfter = ledgerBefore;
              return;
            }
            if (!snap.exists()) {
              throw new Error('User wallet profile not found.');
            }
            const current = snap.data() as UserProfileDoc;
            bonusAwarded = serverBonusAwarded;
            ledgerBefore = current.balance;
            const nextBalance = Math.min(
              50_000_000,
              Number((current.balance + creditedAmount + bonusAwarded).toFixed(2))
            );
            ledgerAfter = nextBalance;

            tx.update(userRef, {
              balance: nextBalance,
              welcomeBonusAvailable: false,
              phoneNumber: cleanPhone,
              countryCode: activeCountry.code,
              updatedAt: serverTimestamp(),
            });

            tx.set(depositTxRef, {
              id: depositTxId,
              userId: uid,
              type: 'deposit',
              amount: creditedAmount,
              currency: activeCurrency,
              countryCode: activeCountry.code,
              reference: safeDepositRef,
              phone: cleanPhone,
              providerMode: data.mode || 'custom-live',
              ...(data.checkoutRequestId ? { checkoutRequestId: data.checkoutRequestId } : {}),
              status: 'completed',
              timestamp: nowLabel,
              createdAt: serverTimestamp(),
            });

            if (bonusAwarded > 0) {
              const bonusTxId = safePayRef ? `tx_bon_${safePayRef}` : makeDocId('tx_bon');
              const bonusTxRef = doc(db, 'users', uid, 'transactions', bonusTxId);
              tx.set(bonusTxRef, {
                id: bonusTxId,
                userId: uid,
                type: 'win',
                amount: bonusAwarded,
                currency: activeCurrency,
                countryCode: activeCountry.code,
                reference: '1st-Time Deposit Bonus (Play KES 10,000 in Casino to withdraw)',
                providerMode: 'wallet',
                status: 'completed',
                timestamp: nowLabel,
                createdAt: serverTimestamp(),
              });
            }
          });
          firestoreSynced = true;
        } catch (txErr) {
          if (isPermissionDeniedError(txErr)) {
            // Legacy firestore.rules fallback (minimal allowed keys)
            try {
              await runTransaction(db, async (tx) => {
                const depositTxRef = doc(db, 'users', uid, 'transactions', depositTxId);
                const [snap, existingTx] = await Promise.all([tx.get(userRef), tx.get(depositTxRef)]);
                if (existingTx.exists()) {
                  const current = snap.exists() ? (snap.data() as UserProfileDoc) : null;
                  ledgerBefore = current?.balance ?? ledgerBefore;
                  ledgerAfter = ledgerBefore;
                  return;
                }
                if (!snap.exists()) throw new Error('User wallet profile not found.');
                const current = snap.data() as UserProfileDoc;
                bonusAwarded = serverBonusAwarded;
                ledgerBefore = current.balance;
                const nextBalance = Math.min(
                  50_000_000,
                  Number((current.balance + creditedAmount + bonusAwarded).toFixed(2))
                );
                ledgerAfter = nextBalance;

                tx.update(userRef, {
                  balance: nextBalance,
                  welcomeBonusAvailable: false,
                  updatedAt: serverTimestamp(),
                });
                tx.set(depositTxRef, {
                  id: depositTxId,
                  userId: uid,
                  type: 'deposit',
                  amount: creditedAmount,
                  reference: safeDepositRef,
                  providerMode: 'wallet',
                  ...(data.checkoutRequestId ? { checkoutRequestId: data.checkoutRequestId } : {}),
                  status: 'completed',
                  timestamp: nowLabel,
                  createdAt: serverTimestamp(),
                });
              });
              firestoreSynced = true;
            } catch (legacyErr) {
              if (!isRecoverableWalletTxError(legacyErr)) {
                throw legacyErr;
              }
            }
          } else if (!isRecoverableWalletTxError(txErr)) {
            throw txErr;
          }
        }
        }
      } finally {
        inFlightWalletOpsRef.current = Math.max(0, inFlightWalletOpsRef.current - 1);
      }

      if (!firestoreSynced) {
        // Use server-verified bonus amount only (never invent unverified bonus)
        bonusAwarded = serverBonusAwarded;
        ledgerAfter = Math.min(
          50_000_000,
          Number((ledgerBefore + creditedAmount + bonusAwarded).toFixed(2))
        );
        const pendingDepOp: PendingWalletOp = {
          id: depositTxId,
          delta: Number((creditedAmount + bonusAwarded).toFixed(2)),
          label: safeDepositRef,
          before: ledgerBefore,
          after: ledgerAfter,
          timestamp: nowLabel,
          createdAtMs: Date.now(),
          kind: 'real',
          txType: 'deposit',
          providerMode: data.mode || 'custom-live',
          ...(data.checkoutRequestId ? { paymentRef: data.checkoutRequestId } : {}),
        };
        pendingOpsRef.current = [
          ...pendingOpsRef.current.filter((p) => p.id !== depositTxId),
          pendingDepOp,
        ].slice(-40);
        const fallbackDepositTx: WalletTransaction = {
          id: depositTxId,
          type: 'deposit',
          amount: creditedAmount,
          currency: activeCurrency,
          countryCode: activeCountry.code,
          reference: safeDepositRef,
          phone: cleanPhone,
          providerMode: data.mode || 'custom-live',
          ...(data.checkoutRequestId ? { checkoutRequestId: data.checkoutRequestId } : {}),
          status: 'completed',
          timestamp: nowLabel,
        };
        const nextLocalTxList = [
          fallbackDepositTx,
          ...transactionsRef.current.filter((t) => t.id !== depositTxId),
        ];
        transactionsRef.current = nextLocalTxList;
        setTransactions(nextLocalTxList);
        setServerDeposits((prev) => [
          fallbackDepositTx,
          ...prev.filter((t) => t.id !== depositTxId),
        ]);
        window.setTimeout(() => void reconcileWalletWithServer(firebaseUser, true), 2500);
      } else {
        const confirmedDepositTx: WalletTransaction = {
          id: depositTxId,
          type: 'deposit',
          amount: creditedAmount,
          currency: activeCurrency,
          countryCode: activeCountry.code,
          reference: safeDepositRef,
          phone: cleanPhone,
          providerMode: data.mode || 'custom-live',
          ...(data.checkoutRequestId ? { checkoutRequestId: data.checkoutRequestId } : {}),
          status: 'completed',
          timestamp: nowLabel,
        };
        setServerDeposits((prev) => [
          confirmedDepositTx,
          ...prev.filter((t) => t.id !== depositTxId),
        ]);
      }

      const finalPersistedBal =
        hasAuthoritativeServerWallet && serverConfirmedWallet
          ? Number(Math.max(0, serverConfirmedWallet.balance).toFixed(2))
          : ledgerAfter;
      ledgerAfter = finalPersistedBal;
      if (!firestoreSynced && finalPersistedBal > 0) {
        serverUnappliedFloorRef.current = finalPersistedBal;
      }
      if (hasAuthoritativeServerWallet && serverConfirmedWallet) {
        serverAuthoritativeBalanceRef.current = {
          uid,
          balance: finalPersistedBal,
          fakeBalance: Number(Math.max(0, serverConfirmedWallet.fakeBalance || 0).toFixed(2)),
          updatedAtMs: Date.now(),
        };
      }
      optimisticBalanceRef.current = finalPersistedBal;
      setOptimisticBalance(finalPersistedBal);
      setProfile((prev) =>
        prev
          ? {
              ...prev,
              balance: finalPersistedBal,
              welcomeBonusAvailable: false,
              phoneNumber: cleanPhone,
              countryCode: activeCountry.code,
            }
          : {
              uid,
              phoneNumber: cleanPhone,
              countryCode: activeCountry.code,
              email: firebaseUser.email || '',
              displayName: firebaseUser.displayName || 'SwariBet Player',
              balance: finalPersistedBal,
              fakeBalance: 0,
              welcomeBonusAvailable: false,
              dailyLimit: 10000,
              darkMode,
              role: isAdmin ? 'admin' : 'player',
            }
      );

      if (!hasAuthoritativeServerWallet) {
        // Let the server retry the verified payment ledger credit atomically instead of writing a client-side deposit op.
        window.setTimeout(() => void reconcileWalletWithServer(firebaseUser, true), 1200);
      } else if (firestoreSynced && serverWalletCredited && data.checkoutRequestId) {
        void fetch('/api/player/wallet/mark-reconciled', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({ paymentRefs: [data.checkoutRequestId] }),
        }).catch(() => {});
      }
      if (serverWelcomeBonus) {
        setWelcomeBonusStatus(serverWelcomeBonus);
      } else if (bonusAwarded > 0) {
        void reconcileWalletWithServer(firebaseUser, true);
      }

      const depLedger: WalletLedgerEntry = {
        id: makeDocId('led_dep'),
        delta: Number((creditedAmount + bonusAwarded).toFixed(2)),
        before: ledgerBefore,
        after: ledgerAfter,
        label: bonusAwarded > 0 ? `Deposit + Welcome Bonus (${activeCurrency})` : `Deposit (${activeCurrency})`,
        timestamp: nowLabel,
        createdAtMs: Date.now(),
        status: firestoreSynced ? 'synced' : 'pending',
      };
      const depMsgId = `dep-${data.checkoutRequestId || Date.now()}`;
      const depMsgTitle = 'Deposit Successful!';
      const depMsgBody = `${activeCurrency} ${creditedAmount.toLocaleString('en-KE')}${bonusAwarded > 0 ? ` + ${activeCurrency} ${bonusAwarded.toLocaleString('en-KE')} 1st-Time Bonus (Play KES 10,000 in Casino to withdraw)` : ''} credited to your SwariBet wallet${receipt ? ` (${receipt})` : ''}.`;
      if (data.checkoutRequestId) {
        try {
          const seenKey = `swaribet_seen_completed_deps_${uid}`;
          const seenArr: string[] = JSON.parse(localStorage.getItem(seenKey) || '[]');
          if (!seenArr.includes(data.checkoutRequestId)) {
            seenArr.push(data.checkoutRequestId);
            localStorage.setItem(seenKey, JSON.stringify(seenArr.slice(-150)));
          }
        } catch {
          // ignore storage errors
        }
      }
      pushInboxMessage({
        id: depMsgId,
        title: depMsgTitle,
        body: depMsgBody,
        url: '/',
        playSound: true,
        variant: 'deposit',
        createdAtIso: new Date().toISOString(),
      });
      void showLockscreenNotification({
        title: depMsgTitle,
        body: depMsgBody,
        url: '/',
        tag: depMsgId,
        icon: resolvedAppIconRef.current,
        playSound: true,
        variant: 'deposit',
      });
      walletLedgerRef.current = [depLedger, ...walletLedgerRef.current].slice(0, 30);
      setWalletLedger(walletLedgerRef.current);
      writePersistedUserWallet(uid, {
        balance: ledgerAfter,
        fakeBalance: optimisticFakeBalanceRef.current ?? profileFakeBalanceRef.current,
        updatedAtMs: Date.now(),
        transactions: transactionsRef.current,
        ledger: walletLedgerRef.current,
        pendingOps: pendingOpsRef.current,
      });

      return {
        ok: true,
        bonusAwarded,
        message:
          bonusAwarded > 0
            ? `${finalMessage || `Deposit confirmed · ${activeCurrency} ${creditedAmount.toLocaleString()} credited.`} + ${activeCurrency} ${bonusAwarded.toLocaleString()} 1st-Time Bonus! Play KES 10,000 in Casino games to unlock withdrawals.`
            : finalMessage || `Deposit confirmed · ${activeCurrency} ${creditedAmount.toLocaleString()} credited.`,
      };
    } catch (err) {
      if (opts?.signal?.aborted) {
        return {
          ok: false,
          status: 'pending',
          error:
            'Stopped waiting for payment prompt. If you already paid, enter your M-Pesa confirmation code below to verify and credit your wallet.',
        };
      }
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Deposit failed.',
      };
    }
  };

  // Recover & verify a missing/delayed M-Pesa/SasaPay deposit using the confirmation code
  const handleVerifyMpesaCode = async (
    codeRaw: string,
    amount?: number,
    phone?: string
  ): Promise<WalletActionResult> => {
    if (!firebaseUser) {
      return { ok: false, error: 'Please sign in first to verify your M-Pesa code.' };
    }
    const cleanCode = String(codeRaw || '').trim().toUpperCase();
    if (!/^[A-Z0-9_-]{6,48}$/.test(cleanCode)) {
      return {
        ok: false,
        error: 'Enter a valid M-Pesa confirmation code (6–48 letters/numbers, e.g. SLK84ABCD2).',
      };
    }
    try {
      let idToken = await withTimeoutMs(firebaseUser.getIdToken(), 8_000, 'Auth token');
      const bodyPayload = JSON.stringify({
        code: cleanCode,
        ...(typeof amount === 'number' && Number.isFinite(amount) && amount >= 1
          ? { amount: Number(amount.toFixed(2)) }
          : {}),
        ...(phone ? { phone: String(phone).trim() } : {}),
      });
      let res = await fetchWithTimeout(
        '/api/mpesa/verify-code',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: bodyPayload,
        },
        25_000
      );
      if (res.status === 401) {
        idToken = await withTimeoutMs(firebaseUser.getIdToken(true), 8_000, 'Auth token refresh');
        res = await fetchWithTimeout(
          '/api/mpesa/verify-code',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${idToken}`,
            },
            body: bodyPayload,
          },
          25_000
        );
      }

      const json = await safeParseJson<{
        ok?: boolean;
        status?: 'completed' | 'pending' | 'pending_review' | 'failed';
        alreadyCredited?: boolean;
        reference?: string;
        receiptNumber?: string;
        creditedAmount?: number;
        currency?: string;
        bonusAwarded?: number;
        welcomeBonus?: WelcomeBonusStatus;
        wallet?: { balance: number; fakeBalance: number; realBalance: number } | null;
        message?: string;
        error?: string;
      }>(res);

      if (!res.ok || !json?.ok) {
        return {
          ok: false,
          error:
            json?.error ||
            'Could not verify that M-Pesa code yet. Please include the amount paid and try again.',
        };
      }

      if (json.status === 'pending_review' || json.status === 'pending') {
        return {
          ok: true,
          status: 'pending_review',
          message:
            json.message ||
            `Code ${cleanCode} logged for verification. Your wallet will be credited once confirmed.`,
        };
      }

      if (json.status === 'completed') {
        const uid = firebaseUser.uid;
        const depCur = (json.currency || 'KES').toUpperCase();
        const depAmt = Number(Number(json.creditedAmount || amount || 0).toFixed(2));
        const depBonus = Math.max(0, Number(Number(json.bonusAwarded || 0).toFixed(2)));
        const depRef = json.reference || json.receiptNumber || cleanCode;
        const displayRef = json.receiptNumber || depRef;

        if (json.wallet && Number.isFinite(json.wallet.balance)) {
          const serverBal = Number(Math.max(0, json.wallet.balance).toFixed(2));
          const serverFake = Number(Math.max(0, json.wallet.fakeBalance || 0).toFixed(2));
          serverAuthoritativeBalanceRef.current = {
            uid,
            balance: serverBal,
            fakeBalance: serverFake,
            updatedAtMs: Date.now(),
          };
          optimisticBalanceRef.current = serverBal;
          setOptimisticBalance(serverBal);
          setProfile((prev) => (prev ? { ...prev, balance: serverBal } : prev));
          writePersistedUserWallet(uid, {
            balance: serverBal,
            fakeBalance: serverFake,
            updatedAtMs: Date.now(),
            transactions: transactionsRef.current,
            ledger: walletLedgerRef.current,
            pendingOps: pendingOpsRef.current,
          });
        }
        if (json.welcomeBonus) {
          setWelcomeBonusStatus(json.welcomeBonus);
        }

        try {
          const seenKey = `swaribet_seen_completed_deps_${uid}`;
          const seenArr: string[] = JSON.parse(localStorage.getItem(seenKey) || '[]');
          const seenSet = new Set<string>(Array.isArray(seenArr) ? seenArr : []);
          if (depRef) seenSet.add(depRef);
          if (json.receiptNumber) seenSet.add(json.receiptNumber);
          seenSet.add(cleanCode);
          localStorage.setItem(seenKey, JSON.stringify(Array.from(seenSet).slice(-150)));
        } catch {
          // ignore storage errors
        }

        if (!json.alreadyCredited) {
          const depMsgId = `dep-${depRef}`;
          const depMsgTitle = 'Deposit Verified & Credited!';
          const depMsgBody = `${depCur} ${depAmt.toLocaleString('en-KE')}${
            depBonus > 0 ? ` + ${depCur} ${depBonus.toLocaleString('en-KE')} Bonus` : ''
          } credited to your SwariBet wallet (${displayRef}).`;
          pushInboxMessage({
            id: depMsgId,
            title: depMsgTitle,
            body: depMsgBody,
            url: '/',
            playSound: true,
            variant: 'deposit',
            createdAtIso: new Date().toISOString(),
          });
          void showLockscreenNotification({
            title: depMsgTitle,
            body: depMsgBody,
            url: '/',
            tag: depMsgId,
            icon: resolvedAppIconRef.current,
            playSound: true,
            variant: 'deposit',
          });
        }

        void reconcileWalletWithServer(firebaseUser, true);
        return {
          ok: true,
          status: 'completed',
          bonusAwarded: depBonus,
          message:
            json.message ||
            (json.alreadyCredited
              ? `Code ${displayRef} was already credited to your wallet.`
              : `Verified! ${depCur} ${depAmt.toLocaleString('en-KE')} credited to your wallet (${displayRef}).`),
        };
      }

      return {
        ok: false,
        error: json.error || 'Transaction could not be confirmed as completed.',
      };
    } catch (err) {
      return {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : 'Could not reach verification server. Please try again.',
      };
    }
  };

  // Multi-Country Instant Withdrawal (Requires configured Payment API + Atomic Firestore Debit + Persistent Ledger)
  const handleMpesaWithdraw = async (
    amount: number,
    phone: string,
    provider?: PaymentProviderId,
    opts?: { countryCode?: string; currency?: string; network?: string; channel?: string; networkCode?: string }
  ): Promise<WalletActionResult> => {
    if (!firebaseUser) {
      return { ok: false, error: 'Please sign in first to withdraw.' };
    }
    if (!integrationStatus.withdrawConfigured) {
      const freshStatus = await refreshPaymentGatewayStatus();
      if (!freshStatus?.withdrawConfigured) {
        return {
          ok: false,
          error: 'Withdrawals are currently disabled because no Payment API is configured.',
        };
      }
    }
    const activeCountry = getCountryOption(opts?.countryCode || countryCode);
    const activeCurrency = (opts?.currency || activeCountry.currency || 'KES').toUpperCase();
    if (!Number.isFinite(amount) || amount < 150 || amount > 250000) {
      return { ok: false, error: `Minimum withdrawal is ${activeCurrency} 150 (max ${activeCurrency} 250,000).` };
    }
    if (welcomeBonusStatus.claimed && !welcomeBonusStatus.withdrawalUnlocked) {
      return {
        ok: false,
        error: `1st-Time Bonus active: Wager KES ${welcomeBonusStatus.remainingWager.toLocaleString()} more in Casino games (KES ${welcomeBonusStatus.casinoWagerProgress.toLocaleString()} / KES ${welcomeBonusStatus.casinoWagerRequired.toLocaleString()}) to unlock withdrawals.`,
      };
    }
    if (realBalance < amount) {
      return {
        ok: false,
        error:
          fakeBalance > 0
            ? `Only KES ${realBalance.toLocaleString()} real cash is withdrawable (KES ${fakeBalance.toLocaleString()} is promo/bonus balance).`
            : 'Withdrawal exceeds available balance.',
      };
    }
    const cleanPhone = normalizePhoneForStorage(phone, activeCountry.code);
    if (!profile) {
      await ensureUserProfile(firebaseUser, cleanPhone, undefined, activeCountry.code).catch(() => {});
    }
    try {
      const idToken = await firebaseUser.getIdToken();
      const chosenWithdrawProvider: PaymentProviderId =
        provider === 'astropay' ? 'astropay' : 'sasapay';
      const withdrawEndpoint =
        chosenWithdrawProvider === 'astropay' ? '/api/astropay/withdraw' : '/api/mpesa/withdraw';
      const statusBaseEndpoint =
        chosenWithdrawProvider === 'astropay' ? '/api/astropay/status' : '/api/mpesa/status';
      const res = await fetch(withdrawEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          amount,
          phone: cleanPhone || phone,
          countryCode: activeCountry.code,
          currency: activeCurrency,
          network: opts?.channel || opts?.network || activeCountry.defaultNetwork,
          ...(opts?.channel ? { channel: opts.channel } : {}),
          ...(opts?.networkCode ? { networkCode: opts.networkCode } : {}),
          provider: chosenWithdrawProvider,
          recipientName: firebaseUser.displayName || profile?.displayName || 'SwariBet Player',
        }),
      });

      const parsed = await readApiResponse<{
        ok?: boolean;
        code?: string;
        mode?: 'sasapay-live' | 'astropay-live' | 'astropay-sandbox' | 'paystack-live' | 'custom-live' | 'daraja-live' | 'daraja-sandbox';
        status?: 'pending' | 'pending_review' | 'completed' | 'failed';
        checkoutRequestId?: string;
        receiptNumber?: string;
        fee?: number;
        totalDebit?: number;
        message?: string;
        error?: string;
        wallet?: { balance: number; fakeBalance: number; realBalance: number; updatedAtMs?: number } | null;
      }>(res);
      const data = parsed.data;

      if (!res.ok || !data?.ok) {
        if (data?.code === 'PAYMENT_API_NOT_CONFIGURED') {
          void refreshPaymentGatewayStatus();
        }
        if (data?.wallet && Number.isFinite(data.wallet.balance)) {
          const restored = Number(Math.max(0, data.wallet.balance).toFixed(2));
          optimisticBalanceRef.current = restored;
          profileBalanceRef.current = restored;
          setOptimisticBalance(restored);
          setProfile((prev) => (prev ? { ...prev, balance: restored } : prev));
        }
        return {
          ok: false,
          error:
            data?.error ||
            parsed.errorText ||
            'Payout service is temporarily unavailable. Please try again.',
        };
      }

      let finalStatus: 'pending' | 'pending_review' | 'completed' | 'failed' = data.status || 'completed';
      let receipt = data.receiptNumber;
      let finalMessage = data.message;
      const effectiveDebit =
        typeof data.totalDebit === 'number' && Number.isFinite(data.totalDebit) && data.totalDebit > 0
          ? Number(data.totalDebit.toFixed(2))
          : amount;
      let serverConfirmedWithdrawWallet: {
        balance: number;
        fakeBalance: number;
        realBalance: number;
        updatedAtMs?: number;
      } | null = data.wallet && Number.isFinite(data.wallet.balance) ? data.wallet : null;

      // Immediately reflect server-reserved deduction in UI before polling
      if (serverConfirmedWithdrawWallet) {
        const reservedBal = Number(Math.max(0, serverConfirmedWithdrawWallet.balance).toFixed(2));
        const reservedFake = Number(Math.max(0, Math.min(reservedBal, serverConfirmedWithdrawWallet.fakeBalance || 0)).toFixed(2));
        serverAuthoritativeBalanceRef.current = {
          uid: firebaseUser.uid,
          balance: reservedBal,
          fakeBalance: reservedFake,
          updatedAtMs: serverConfirmedWithdrawWallet.updatedAtMs || Date.now(),
        };
        profileBalanceRef.current = reservedBal;
        profileFakeBalanceRef.current = reservedFake;
        optimisticBalanceRef.current = reservedBal;
        optimisticFakeBalanceRef.current = reservedFake;
        setOptimisticBalance(reservedBal);
        setOptimisticFakeBalance(reservedFake);
        setProfile((prev) => (prev ? { ...prev, balance: reservedBal, fakeBalance: reservedFake } : prev));
      }

      // Poll Payment Gateway disbursement status every 3s up to 30s so confirmed failures release cleanly
      if (finalStatus === 'pending' && data.checkoutRequestId) {
        const deadline = Date.now() + 30_000;
        while (Date.now() < deadline) {
          await new Promise((r) => setTimeout(r, 3000));
          const pollRes = await fetch(
            `${statusBaseEndpoint}/${encodeURIComponent(data.checkoutRequestId)}`,
            { headers: { Authorization: `Bearer ${idToken}` } }
          );
          if (pollRes.ok) {
            const pollJson = await safeParseJson<{
              status?: 'pending' | 'pending_review' | 'completed' | 'failed';
              receiptNumber?: string;
              resultDesc?: string;
              wallet?: { balance: number; fakeBalance: number; realBalance: number; updatedAtMs?: number } | null;
            }>(pollRes);
            if (pollJson?.wallet && Number.isFinite(pollJson.wallet.balance)) {
              serverConfirmedWithdrawWallet = pollJson.wallet;
            }
            if (pollJson?.status === 'completed') {
              finalStatus = 'completed';
              receipt = pollJson.receiptNumber || receipt;
              finalMessage = `Sent KSh ${amount.toLocaleString()} to ${cleanPhone}${receipt ? ` (${receipt})` : ''}.`;
              break;
            }
            if (pollJson?.status === 'failed') {
              void reconcileWalletWithServer(firebaseUser, true);
              return {
                ok: false,
                error: pollJson.resultDesc || 'M-Pesa rejected the payout.',
              };
            }
          }
        }
      }

      const uid = firebaseUser.uid;
      const userRef = doc(db, 'users', uid);
      const nowLabel = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const wdrBefore = optimisticBalanceRef.current ?? profileBalanceRef.current;
      let wdrAfter = serverConfirmedWithdrawWallet
        ? Number(Math.max(0, serverConfirmedWithdrawWallet.balance).toFixed(2))
        : Math.max(0, Number((wdrBefore - effectiveDebit).toFixed(2)));
      const txId = makeDocId('tx_wdr');
      let wdrFirestoreSynced = false;
      const hasServerWithdrawWallet = Boolean(serverConfirmedWithdrawWallet);
      const txStatusForDoc: 'pending' | 'completed' | 'failed' =
        finalStatus === 'pending_review' ? 'pending' : finalStatus;

      if (hasServerWithdrawWallet && serverConfirmedWithdrawWallet) {
        // Server ALREADY atomically deducted/reserved totalDebit in durableWallet & mirrored users/{uid}.
        // Record only the transaction receipt locally — NEVER double-subtract in a client runTransaction!
        wdrAfter = Number(Math.max(0, serverConfirmedWithdrawWallet.balance).toFixed(2));
        wdrFirestoreSynced = true;
        const wdrTxRecord: WalletTransaction = {
          id: txId,
          type: 'withdraw',
          amount: effectiveDebit,
          currency: activeCurrency,
          countryCode: activeCountry.code,
          reference: receipt ? `Payout ${receipt} (${cleanPhone})` : `Payout (${cleanPhone})`,
          phone: cleanPhone,
          providerMode: data.mode || 'custom-live',
          ...(data.checkoutRequestId ? { checkoutRequestId: data.checkoutRequestId } : {}),
          status: txStatusForDoc,
          timestamp: nowLabel,
        };
        setTransactions((prev) => [wdrTxRecord, ...prev.filter((t) => t.id !== txId)]);
      } else {
        try {
          await runTransaction(db, async (tx) => {
            const snap = await tx.get(userRef);
            if (!snap.exists()) {
              throw new Error('User wallet profile not found.');
            }
            const current = snap.data() as UserProfileDoc;
            const currentFake = Math.max(0, Math.min(current.balance || 0, Number(current.fakeBalance || 0)));
            const currentReal = Math.max(0, Number(((current.balance || 0) - currentFake).toFixed(2)));
            if (currentReal < effectiveDebit) {
              throw new Error('Insufficient withdrawable real balance.');
            }
            const nextBalance = Number((current.balance - effectiveDebit).toFixed(2));
            wdrAfter = nextBalance;
            tx.update(userRef, {
              balance: nextBalance,
              updatedAt: serverTimestamp(),
            });

            const txRef = doc(db, 'users', uid, 'transactions', txId);
            tx.set(txRef, {
              id: txId,
              userId: uid,
              type: 'withdraw',
              amount: effectiveDebit,
              currency: activeCurrency,
              countryCode: activeCountry.code,
              reference: receipt
                ? `Payout ${receipt} (${cleanPhone})`
                : `Payout (${cleanPhone})`,
              phone: cleanPhone,
              providerMode: data.mode || 'custom-live',
              ...(data.checkoutRequestId ? { checkoutRequestId: data.checkoutRequestId } : {}),
              status: txStatusForDoc,
              timestamp: nowLabel,
              createdAt: serverTimestamp(),
            });
          });
          wdrFirestoreSynced = true;
        } catch (txErr) {
          if (!isRecoverableWalletTxError(txErr)) {
            throw txErr;
          }
          wdrAfter = Math.max(0, Number((wdrBefore - effectiveDebit).toFixed(2)));
          const pendingWdrOp: PendingWalletOp = {
            id: txId,
            delta: -effectiveDebit,
            label: receipt ? `Payout ${receipt} (${cleanPhone})` : `Payout (${cleanPhone})`,
            before: wdrBefore,
            after: wdrAfter,
            timestamp: nowLabel,
            createdAtMs: Date.now(),
            kind: 'real',
            txType: 'withdraw',
            providerMode: data.mode || 'custom-live',
            ...(data.checkoutRequestId ? { paymentRef: data.checkoutRequestId } : {}),
          };
          pendingOpsRef.current = [...pendingOpsRef.current, pendingWdrOp].slice(-40);
          setProfile((prev) => (prev ? { ...prev, balance: wdrAfter } : prev));
          setTransactions((prev) => [
            {
              id: txId,
              type: 'withdraw',
              amount: effectiveDebit,
              currency: activeCurrency,
              countryCode: activeCountry.code,
              reference: receipt
                ? `Payout ${receipt} (${cleanPhone})`
                : `Payout (${cleanPhone})`,
              phone: cleanPhone,
              providerMode: data.mode || 'custom-live',
              status: txStatusForDoc,
              timestamp: nowLabel,
            },
            ...prev,
          ]);
        }
      }

      const wdrFake = serverConfirmedWithdrawWallet
        ? Number(Math.max(0, Math.min(wdrAfter, serverConfirmedWithdrawWallet.fakeBalance || 0)).toFixed(2))
        : optimisticFakeBalanceRef.current ?? profileFakeBalanceRef.current;
      serverAuthoritativeBalanceRef.current = {
        uid,
        balance: wdrAfter,
        fakeBalance: wdrFake,
        updatedAtMs: serverConfirmedWithdrawWallet?.updatedAtMs || Date.now(),
      };
      profileBalanceRef.current = wdrAfter;
      profileFakeBalanceRef.current = wdrFake;
      optimisticBalanceRef.current = wdrAfter;
      optimisticFakeBalanceRef.current = wdrFake;
      setOptimisticBalance(wdrAfter);
      setOptimisticFakeBalance(wdrFake);
      setProfile((prev) => (prev ? { ...prev, balance: wdrAfter, fakeBalance: wdrFake } : prev));

      if (!hasServerWithdrawWallet) {
        void syncOpToServerWallet(firebaseUser, {
          op: {
            id: txId,
            delta: -effectiveDebit,
            label: receipt ? `Payout ${receipt} (${cleanPhone})` : `Payout (${cleanPhone})`,
            before: wdrBefore,
            after: wdrAfter,
            timestamp: nowLabel,
            createdAtMs: Date.now(),
            status: wdrFirestoreSynced ? 'synced' : 'pending',
          },
          kind: 'real',
          isWithdrawal: true,
          paymentRef: data.checkoutRequestId,
        });
      }

      const wdrLedger: WalletLedgerEntry = {
        id: makeDocId('led_wdr'),
        delta: -effectiveDebit,
        before: wdrBefore,
        after: wdrAfter,
        label: `Withdraw (${activeCurrency} · ${cleanPhone})`,
        timestamp: nowLabel,
        createdAtMs: Date.now(),
        status: wdrFirestoreSynced ? 'synced' : 'pending',
      };
      walletLedgerRef.current = [wdrLedger, ...walletLedgerRef.current].slice(0, 30);
      setWalletLedger(walletLedgerRef.current);
      writePersistedUserWallet(uid, {
        balance: wdrAfter,
        fakeBalance: wdrFake,
        updatedAtMs: serverConfirmedWithdrawWallet?.updatedAtMs || Date.now(),
        transactions: transactionsRef.current,
        ledger: walletLedgerRef.current,
        pendingOps: pendingOpsRef.current,
      });

      void reconcileWalletWithServer(firebaseUser, true);
      return { ok: true, message: finalMessage };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Withdrawal failed.',
      };
    }
  };

  // Atomic Crash / Casino Wager & Win Sync (single-source durable server commit, zero client race)
  const applyWalletDelta = useCallback(
    (delta: number, reference: string): boolean => {
      if (!firebaseUser) {
        navigateTo('login', null);
        return false;
      }
      if (delta === 0) return true;

      const currentEffective = optimisticBalanceRef.current ?? profileBalanceRef.current;
      const currentFake = Math.max(
        0,
        Math.min(currentEffective, optimisticFakeBalanceRef.current ?? profileFakeBalanceRef.current)
      );

      if (delta < 0 && Math.round(currentEffective * 100) + Math.round(delta * 100) < 0) {
        return false;
      }

      const nextEffective = Math.max(0, Math.min(50_000_000, Number((currentEffective + delta).toFixed(2))));
      const nextFakeEffective =
        delta < 0
          ? Number(Math.max(0, currentFake - Math.min(currentFake, Math.abs(delta))).toFixed(2))
          : currentFake;
      const uid = firebaseUser.uid;
      const userRef = doc(db, 'users', uid);
      const txId = makeDocId('tx_game');
      const txRef = doc(db, 'users', uid, 'transactions', txId);
      const nowLabel = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const cleanRef = reference.slice(0, 140) || 'Casino Transaction';

      const pendingOp: PendingWalletOp = {
        id: txId,
        delta: Number(delta.toFixed(2)),
        label: cleanRef,
        before: currentEffective,
        after: nextEffective,
        timestamp: nowLabel,
        createdAtMs: Date.now(),
        kind: 'wager',
        txType: delta >= 0 ? 'win' : 'bet',
        providerMode: 'wallet',
      };
      const ledgerItem: WalletLedgerEntry = {
        id: txId,
        delta: Number(delta.toFixed(2)),
        before: currentEffective,
        after: nextEffective,
        label: cleanRef,
        timestamp: nowLabel,
        createdAtMs: Date.now(),
        status: 'pending',
      };

      inFlightWalletOpsRef.current += 1;
      optimisticBalanceRef.current = nextEffective;
      setOptimisticBalance(nextEffective);
      optimisticFakeBalanceRef.current = nextFakeEffective;
      setOptimisticFakeBalance(nextFakeEffective);
      pendingOpsRef.current = [...pendingOpsRef.current, pendingOp].slice(-40);
      walletLedgerRef.current = [ledgerItem, ...walletLedgerRef.current].slice(0, 30);
      setWalletLedger(walletLedgerRef.current);

      writePersistedUserWallet(uid, {
        balance: nextEffective,
        fakeBalance: nextFakeEffective,
        updatedAtMs: Date.now(),
        transactions: transactionsRef.current,
        ledger: walletLedgerRef.current,
        pendingOps: pendingOpsRef.current,
      });

      const isCasinoWager = delta < 0;
      const isCasinoCancelRefund = delta > 0 && /Bet Cancelled/i.test(cleanRef);

      // Serialize EVERY stake, win, and cancel refund in FIFO order against the durable server wallet
      // so wins ALWAYS persist after refresh and lost stakes stay permanently deleted.
      walletQueueRef.current = walletQueueRef.current
        .then(async () => {
          const srvRes = await syncOpToServerWalletDetailed(firebaseUser, {
            op: pendingOp,
            kind: 'wager',
            isCasinoWager,
            isCasinoCancelRefund,
          });

          if (srvRes?.ok && srvRes.wallet && Number.isFinite(srvRes.wallet.balance)) {
            const exactBal = Number(Math.max(0, srvRes.wallet.balance).toFixed(2));
            const exactFake = Number(Math.max(0, Math.min(exactBal, srvRes.wallet.fakeBalance || 0)).toFixed(2));
            const exactUpdatedMs = srvRes.wallet.updatedAtMs || Date.now();
            serverAuthoritativeBalanceRef.current = {
              uid,
              balance: exactBal,
              fakeBalance: exactFake,
              updatedAtMs: exactUpdatedMs,
            };
            pendingOpsRef.current = pendingOpsRef.current.filter((p) => p.id !== txId);
            walletLedgerRef.current = walletLedgerRef.current.map((item) =>
              item.id === txId ? { ...item, status: 'synced', after: exactBal } : item
            );
            setWalletLedger(walletLedgerRef.current);
            const txEntry: WalletTransaction = {
              id: txId,
              type: delta >= 0 ? 'win' : 'bet',
              amount: Number(Math.abs(delta).toFixed(2)),
              reference: cleanRef,
              providerMode: 'wallet',
              status: 'completed',
              timestamp: nowLabel,
            };
            const nextTxs = [txEntry, ...transactionsRef.current.filter((t) => t.id !== txId)].slice(0, 50);
            transactionsRef.current = nextTxs;
            setTransactions(nextTxs);
            profileBalanceRef.current = exactBal;
            profileFakeBalanceRef.current = exactFake;
            optimisticBalanceRef.current = exactBal;
            optimisticFakeBalanceRef.current = exactFake;
            setOptimisticBalance(exactBal);
            setOptimisticFakeBalance(exactFake);
            setProfile((prev) => (prev ? { ...prev, balance: exactBal, fakeBalance: exactFake } : prev));
            writePersistedUserWallet(uid, {
              balance: exactBal,
              fakeBalance: exactFake,
              updatedAtMs: exactUpdatedMs,
              transactions: nextTxs,
              ledger: walletLedgerRef.current,
              pendingOps: pendingOpsRef.current,
            });
            return;
          }

          if (srvRes && !srvRes.ok && srvRes.code === 'insufficient_balance' && srvRes.wallet) {
            const exactBal = Number(Math.max(0, srvRes.wallet.balance).toFixed(2));
            const exactFake = Number(Math.max(0, Math.min(exactBal, srvRes.wallet.fakeBalance || 0)).toFixed(2));
            serverAuthoritativeBalanceRef.current = {
              uid,
              balance: exactBal,
              fakeBalance: exactFake,
              updatedAtMs: srvRes.wallet.updatedAtMs || Date.now(),
            };
            pendingOpsRef.current = pendingOpsRef.current.filter((p) => p.id !== txId);
            walletLedgerRef.current = walletLedgerRef.current.filter((item) => item.id !== txId);
            setWalletLedger(walletLedgerRef.current);
            profileBalanceRef.current = exactBal;
            profileFakeBalanceRef.current = exactFake;
            optimisticBalanceRef.current = exactBal;
            optimisticFakeBalanceRef.current = exactFake;
            setOptimisticBalance(exactBal);
            setOptimisticFakeBalance(exactFake);
            setProfile((prev) => (prev ? { ...prev, balance: exactBal, fakeBalance: exactFake } : prev));
            writePersistedUserWallet(uid, {
              balance: exactBal,
              fakeBalance: exactFake,
              updatedAtMs: srvRes.wallet.updatedAtMs || Date.now(),
              transactions: transactionsRef.current,
              ledger: walletLedgerRef.current,
              pendingOps: pendingOpsRef.current,
            });
            return;
          }

          // Offline fallback: write directly to Firestore client transaction ONLY if server was unreachable
          let committedBalance: number | null = null;
          let committedFake: number | null = null;
          const runWagerTx = async (allowFakeField: boolean) => {
            await runTransaction(db, async (tx) => {
              const [snap, existingTx] = await Promise.all([tx.get(userRef), tx.get(txRef)]);
              if (!snap.exists() || existingTx.exists()) return;
              const current = snap.data() as UserProfileDoc;
              const curBal = Number(current.balance || 0);
              const curFake = Math.max(0, Math.min(curBal, Number(current.fakeBalance || 0)));
              if (delta < 0 && curBal + delta < 0) {
                throw new Error('Insufficient wallet balance.');
              }
              const nextBalance = Math.min(50000000, Number((curBal + delta).toFixed(2)));
              const nextFake =
                delta < 0
                  ? Number(Math.max(0, curFake - Math.min(curFake, Math.abs(delta))).toFixed(2))
                  : curFake;
              committedBalance = nextBalance;
              committedFake = nextFake;
              tx.update(userRef, {
                balance: nextBalance,
                ...(allowFakeField ? { fakeBalance: nextFake } : {}),
                updatedAt: serverTimestamp(),
              });
              tx.set(txRef, {
                id: txId,
                userId: uid,
                type: delta >= 0 ? 'win' : 'bet',
                amount: Number(Math.abs(delta).toFixed(2)),
                reference: cleanRef,
                providerMode: 'wallet',
                status: 'completed',
                timestamp: nowLabel,
                createdAt: serverTimestamp(),
              });
            });
          };
          try {
            await runWagerTx(true);
          } catch (txErr) {
            if (isPermissionDeniedError(txErr)) {
              await runWagerTx(false);
            } else {
              throw txErr;
            }
          }
          pendingOpsRef.current = pendingOpsRef.current.filter((p) => p.id !== txId);
          walletLedgerRef.current = walletLedgerRef.current.map((item) =>
            item.id === txId ? { ...item, status: 'synced' } : item
          );
          setWalletLedger(walletLedgerRef.current);
          if (committedBalance !== null) {
            profileBalanceRef.current = committedBalance;
            if (committedFake !== null) profileFakeBalanceRef.current = committedFake;
            setProfile((prev) =>
              prev
                ? {
                    ...prev,
                    balance: committedBalance!,
                    ...(committedFake !== null ? { fakeBalance: committedFake } : {}),
                  }
                : prev
            );
          }
          writePersistedUserWallet(uid, {
            balance: optimisticBalanceRef.current ?? committedBalance ?? nextEffective,
            fakeBalance: optimisticFakeBalanceRef.current ?? committedFake ?? nextFakeEffective,
            updatedAtMs: Date.now(),
            transactions: transactionsRef.current,
            ledger: walletLedgerRef.current,
            pendingOps: pendingOpsRef.current,
          });
        })
        .catch((err) => {
          if (isDegradableFirestoreError(err)) {
            writePersistedUserWallet(uid, {
              balance: optimisticBalanceRef.current ?? nextEffective,
              fakeBalance: optimisticFakeBalanceRef.current ?? nextFakeEffective,
              updatedAtMs: Date.now(),
              transactions: transactionsRef.current,
              ledger: walletLedgerRef.current,
              pendingOps: pendingOpsRef.current,
            });
          } else {
            console.error('Wallet transaction error:', err);
          }
        })
        .finally(() => {
          inFlightWalletOpsRef.current = Math.max(0, inFlightWalletOpsRef.current - 1);
          if (inFlightWalletOpsRef.current === 0 && pendingOpsRef.current.length === 0) {
            optimisticBalanceRef.current = null;
            setOptimisticBalance(null);
            optimisticFakeBalanceRef.current = null;
            setOptimisticFakeBalance(null);
          }
        });

      return true;
    },
    [firebaseUser, navigateTo, syncOpToServerWalletDetailed]
  );

  const recordGameLossSettlement = useCallback(
    (stake: number, betId: string, reason: string) => {
      if (!firebaseUser || !betId || !(stake > 0)) return;
      void firebaseUser
        .getIdToken()
        .then((token) =>
          fetch('/api/player/wallet/loss-settlement', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ stake, betId, reason }),
          })
        )
        .catch(() => {});
    },
    [firebaseUser]
  );

  // Atomic Sportsbook Bet Placement
  const handlePlaceBet = (
    stake: number,
    bonusAmount: number,
    potentialWin: number,
    overrideSelections?: BetSelection[]
  ): string | null => {
    const activeSelections = overrideSelections ?? selections;
    if (!firebaseUser) {
      navigateTo('login', null);
      return 'Sign in to place bets and save tickets.';
    }
    if (activeSelections.length === 0) return 'No selections in slip.';
    const lockedSelection = activeSelections.find((sel) => {
      const match =
        matches.find((m) => m.id === sel.matchId) ||
        (openedExtraMatch && openedExtraMatch.id === sel.matchId ? openedExtraMatch : undefined) ||
        (matchLookup.match && matchLookup.match.id === sel.matchId ? matchLookup.match : undefined);
      return match ? getMatchBetLock(match).locked : false;
    });
    if (lockedSelection) {
      const lockedMatch =
        matches.find((m) => m.id === lockedSelection.matchId) ||
        (openedExtraMatch && openedExtraMatch.id === lockedSelection.matchId
          ? openedExtraMatch
          : undefined) ||
        (matchLookup.match && matchLookup.match.id === lockedSelection.matchId
          ? matchLookup.match
          : undefined);
      const lockInfo = lockedMatch ? getMatchBetLock(lockedMatch) : null;
      return `Market closed for ${lockedSelection.matchLabel}${lockInfo?.reason ? ` (${lockInfo.reason})` : ''}.`;
    }
    if (activeSelections.length > 25) return 'Maximum 25 selections allowed per ticket.';
    if (stake < 10) return 'Minimum stake is KSh 10.';
    if (balance < stake) return 'Insufficient wallet balance. Deposit via M-Pesa.';

    const uid = firebaseUser.uid;
    const betId = makeDocId('bet');
    const txId = makeDocId('tx_bet');
    const ticketCode = `SW-${Math.floor(100000 + Math.random() * 900000)}`;
    const placedAt = (formatNairobiKickoff(Date.now()) || new Date().toLocaleString()).slice(0, 40);
    const boundedSelections = activeSelections.slice(0, 25);
    const safeStake = Number(Math.max(10, Math.min(50_000_000, Number(stake) || 10)).toFixed(2));
    const safeTotalOdds = Number(
      Math.max(
        1,
        Math.min(
          100_000,
          Number(
            boundedSelections
              .reduce((acc, s) => acc * Math.max(1.0, Math.min(10000, Number(s.odds) || 1.0)), 1)
              .toFixed(2)
          ) || 1
        )
      ).toFixed(2)
    );
    const safeBonusAmount = Math.max(0, Math.min(10_000_000, Math.round(Number(bonusAmount) || 0)));
    const safePotentialWin = Math.max(
      10,
      Math.min(50_000_000, Math.round(Number(potentialWin) || safeStake * safeTotalOdds))
    );
    const ticketType: 'single' | 'multi' = boundedSelections.length === 1 ? 'single' : 'multi';

    const ticketSelections = boundedSelections.map((s) => ({
      matchLabel: (String(s.matchLabel || 'Match').trim() || 'Match').slice(0, 140),
      marketLabel: (String(s.marketLabel || '1X2').trim() || '1X2').slice(0, 40),
      pickLabel: (String(s.pickLabel || 'Selection').trim() || 'Selection').slice(0, 100),
      odds: Number(Math.max(1.0, Math.min(10_000, Number(s.odds) || 1.0)).toFixed(2)),
    }));

    const newPlacedBet: PlacedBet = {
      id: betId,
      ticketCode,
      placedAt,
      type: ticketType,
      selections: ticketSelections,
      stake: safeStake,
      totalOdds: safeTotalOdds,
      bonusAmount: safeBonusAmount,
      potentialWin: safePotentialWin,
      status: 'open',
    };

    const legMetadata = boundedSelections.map((s) => {
      const match = matches.find((m) => m.id === s.matchId);
      const startMs = s.startTimeMs ?? match?.startTimeMs ?? Date.now() + 15 * 60_000;
      const endMs =
        s.endTimeMs ??
        match?.endTimeMs ??
        startMs + defaultSportDurationMs(s.sport || match?.sport || 'football');
      return {
        matchId: s.matchId,
        matchLabel: (String(s.matchLabel || 'Match').trim() || 'Match').slice(0, 140),
        league: s.league || match?.league || 'Sportsbook',
        sport: s.sport || match?.sport || 'football',
        marketLabel: (String(s.marketLabel || '1X2').trim() || '1X2').slice(0, 40),
        pickLabel: (String(s.pickLabel || 'Selection').trim() || 'Selection').slice(0, 100),
        odds: Number(Math.max(1.0, Math.min(10_000, Number(s.odds) || 1.0)).toFixed(2)),
        startTimeMs: startMs,
        endTimeMs: endMs,
        startTimeLabel: s.startTimeLabel || match?.startTimeLabel || formatNairobiKickoff(startMs),
        endTimeLabel: s.endTimeLabel || match?.endTimeLabel || formatNairobiKickoff(endMs),
      };
    });

    void persistTicketMetadata({
      betId,
      ticketCode,
      type: ticketType,
      legs: legMetadata,
    });

    const curBal = optimisticBalanceRef.current ?? profileBalanceRef.current;
    const curFake = Math.max(
      0,
      Math.min(curBal, optimisticFakeBalanceRef.current ?? profileFakeBalanceRef.current)
    );
    const nextBal = Math.max(0, Number((curBal - safeStake).toFixed(2)));
    const nextFake = Number(Math.max(0, curFake - Math.min(curFake, safeStake)).toFixed(2));
    const nowLabel = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const betPendingOp: PendingWalletOp = {
      id: txId,
      delta: -safeStake,
      label: `Bet Ticket ${ticketCode}`,
      before: curBal,
      after: nextBal,
      timestamp: nowLabel,
      createdAtMs: Date.now(),
      kind: 'wager',
      txType: 'bet',
      providerMode: 'wallet',
    };

    optimisticBetIdsRef.current.add(betId);
    const nextBets = [newPlacedBet, ...placedBetsRef.current.filter((b) => b.id !== betId)].slice(
      0,
      50
    );
    placedBetsRef.current = nextBets;
    setPlacedBets(nextBets);
    writePersistedUserBets(uid, nextBets);

    inFlightWalletOpsRef.current += 1;
    optimisticBalanceRef.current = nextBal;
    setOptimisticBalance(nextBal);
    optimisticFakeBalanceRef.current = nextFake;
    setOptimisticFakeBalance(nextFake);
    pendingOpsRef.current = [...pendingOpsRef.current, betPendingOp].slice(-40);
    walletLedgerRef.current = [
      {
        id: txId,
        delta: -safeStake,
        before: curBal,
        after: nextBal,
        label: `Bet Ticket ${ticketCode}`,
        timestamp: nowLabel,
        createdAtMs: Date.now(),
        status: 'pending' as const,
      },
      ...walletLedgerRef.current,
    ].slice(0, 30);
    setWalletLedger(walletLedgerRef.current);
    writePersistedUserWallet(uid, {
      balance: nextBal,
      fakeBalance: nextFake,
      updatedAtMs: Date.now(),
      transactions: transactionsRef.current,
      ledger: walletLedgerRef.current,
      pendingOps: pendingOpsRef.current,
    });

    let committedBal: number | null = null;
    let committedFake: number | null = null;
    let usedServerFallback = false;

    const runBetTx = async (allowFakeField: boolean) => {
      await runTransaction(db, async (tx) => {
        const userRef = doc(db, 'users', uid);
        const snap = await tx.get(userRef);
        if (!snap.exists()) throw new Error('Wallet profile missing.');
        const current = snap.data() as UserProfileDoc;
        const curFsBal = Number(current.balance || 0);
        if (Math.round(curFsBal * 100) < Math.round(safeStake * 100)) {
          throw new Error('Insufficient wallet balance.');
        }
        const cFake = Math.max(0, Math.min(curFsBal, Number(current.fakeBalance || 0)));
        const nBal = Math.max(0, Number((curFsBal - safeStake).toFixed(2)));
        const nFake = Number(Math.max(0, cFake - Math.min(cFake, safeStake)).toFixed(2));
        committedBal = nBal;
        committedFake = nFake;

        tx.update(userRef, {
          balance: nBal,
          ...(allowFakeField ? { fakeBalance: nFake } : {}),
          updatedAt: serverTimestamp(),
        });

        tx.set(doc(db, 'users', uid, 'bets', betId), {
          id: betId,
          userId: uid,
          ticketCode,
          placedAt,
          type: ticketType,
          selections: ticketSelections,
          stake: safeStake,
          totalOdds: safeTotalOdds,
          bonusAmount: safeBonusAmount,
          potentialWin: safePotentialWin,
          status: 'open',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        tx.set(doc(db, 'users', uid, 'transactions', txId), {
          id: txId,
          userId: uid,
          type: 'bet',
          amount: safeStake,
          reference: `Bet Ticket ${ticketCode}`,
          providerMode: 'wallet',
          status: 'completed',
          timestamp: placedAt,
          createdAt: serverTimestamp(),
        });
      });
    };

    walletQueueRef.current = walletQueueRef.current
      .then(async () => {
        // Server-first atomic bet stake deduction via durableWallet (single source of truth)
        let serverHandled = false;
        try {
          const token = await firebaseUser.getIdToken();
          const res = await fetch('/api/bets/place', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              betId,
              txId,
              ticketCode,
              placedAt,
              type: ticketType,
              selections: boundedSelections.map((s, idx) => ({
                ...ticketSelections[idx],
                matchId: s.matchId,
              })),
              stake: safeStake,
              bonusAmount: safeBonusAmount,
              potentialWin: safePotentialWin,
              label: `Bet Ticket ${ticketCode}`,
            }),
          });
          const json = await safeParseJson<{
            ok?: boolean;
            error?: string;
            wallet?: { balance: number; fakeBalance: number; updatedAtMs?: number };
          }>(res);
          if (res.ok && json?.ok && json.wallet) {
            serverHandled = true;
            const srvBal = Number(Math.max(0, json.wallet.balance || 0).toFixed(2));
            const srvFake = Number(Math.max(0, Math.min(srvBal, json.wallet.fakeBalance || 0)).toFixed(2));
            serverAuthoritativeBalanceRef.current = {
              uid,
              balance: srvBal,
              fakeBalance: srvFake,
              updatedAtMs: json.wallet.updatedAtMs || Date.now(),
            };
            serverSavedBetsRef.current = [
              newPlacedBet,
              ...serverSavedBetsRef.current.filter((b) => b.id !== betId),
            ].slice(0, 50);
            pendingOpsRef.current = pendingOpsRef.current.filter((p) => p.id !== txId);
            walletLedgerRef.current = walletLedgerRef.current.map((item) =>
              item.id === txId ? { ...item, status: 'synced', after: srvBal } : item
            );
            setWalletLedger(walletLedgerRef.current);
            profileBalanceRef.current = srvBal;
            profileFakeBalanceRef.current = srvFake;
            optimisticBalanceRef.current = srvBal;
            optimisticFakeBalanceRef.current = srvFake;
            setOptimisticBalance(srvBal);
            setOptimisticFakeBalance(srvFake);
            setProfile((prev) => (prev ? { ...prev, balance: srvBal, fakeBalance: srvFake } : prev));
            const fallbackTx: WalletTransaction = {
              id: txId,
              type: 'bet',
              amount: safeStake,
              reference: `Bet Ticket ${ticketCode}`,
              providerMode: 'wallet',
              status: 'completed',
              timestamp: placedAt,
            };
            const nextTxs = [fallbackTx, ...transactionsRef.current.filter((t) => t.id !== txId)].slice(0, 50);
            transactionsRef.current = nextTxs;
            setTransactions(nextTxs);
            writePersistedUserWallet(uid, {
              balance: srvBal,
              fakeBalance: srvFake,
              updatedAtMs: json.wallet.updatedAtMs || Date.now(),
              transactions: nextTxs,
              ledger: walletLedgerRef.current,
              pendingOps: pendingOpsRef.current,
            });
            // Persist bet ticket document for match evaluation WITHOUT touching users/{uid}.balance
            void updateDoc(doc(db, 'users', uid, 'bets', betId), { updatedAt: serverTimestamp() }).catch(() => {
              void setDoc(doc(db, 'users', uid, 'bets', betId), {
                id: betId,
                userId: uid,
                ticketCode,
                placedAt,
                type: ticketType,
                selections: ticketSelections,
                stake: safeStake,
                totalOdds: safeTotalOdds,
                bonusAmount: safeBonusAmount,
                potentialWin: safePotentialWin,
                status: 'open',
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              }).catch(() => {});
            });
            return;
          }
          if (res.status >= 400 && res.status < 500 && !json?.ok) {
            throw new Error(json?.error || 'Insufficient wallet balance.');
          }
        } catch (srvErr) {
          if (srvErr instanceof Error && /insufficient|invalid/i.test(srvErr.message)) {
            throw srvErr;
          }
        }
        if (serverHandled) return;

        // Offline fallback ONLY when server endpoint was unreachable
        try {
          await runBetTx(true);
        } catch (err) {
          if (isPermissionDeniedError(err)) {
            await runBetTx(false);
          } else {
            throw err;
          }
        }
        pendingOpsRef.current = pendingOpsRef.current.filter((p) => p.id !== txId);
        walletLedgerRef.current = walletLedgerRef.current.map((item) =>
          item.id === txId ? { ...item, status: 'synced' } : item
        );
        setWalletLedger(walletLedgerRef.current);
        if (committedBal !== null) {
          profileBalanceRef.current = committedBal;
          if (committedFake !== null) profileFakeBalanceRef.current = committedFake;
          setProfile((prev) =>
            prev
              ? {
                  ...prev,
                  balance: committedBal!,
                  ...(committedFake !== null ? { fakeBalance: committedFake } : {}),
                }
              : prev
          );
          writePersistedUserWallet(uid, {
            balance: committedBal,
            fakeBalance: committedFake ?? profileFakeBalanceRef.current,
            updatedAtMs: Date.now(),
            transactions: transactionsRef.current,
            ledger: walletLedgerRef.current,
            pendingOps: pendingOpsRef.current,
          });
        }
      })
      .catch(async (err) => {
        console.error('Bet placement transaction failed:', err);
        if (isFirestoreOfflineError(err)) {
          pushInboxMessage(
            {
              id: `bet_offline_${betId}`,
              title: `Ticket ${ticketCode} queued`,
              body: 'Saved locally while offline. It will sync to your account as soon as you reconnect.',
              url: '/bets',
              variant: 'default',
              createdAtIso: new Date().toISOString(),
            },
            true
          );
          return;
        }

        const errMsg = err instanceof Error ? err.message : '';
        const canTryServerWallet =
          isPermissionDeniedError(err) ||
          errMsg.includes('Wallet profile missing') ||
          errMsg.includes('Insufficient wallet balance');

        let serverReason = '';
        let serverReturnedBal: number | null = null;
        let serverReturnedFake: number | null = null;

        if (canTryServerWallet) {
          try {
            const token = await firebaseUser.getIdToken();
            const res = await fetch('/api/bets/place', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({
                betId,
                txId,
                ticketCode,
                placedAt,
                type: ticketType,
                selections: ticketSelections,
                stake: safeStake,
                bonusAmount: safeBonusAmount,
                potentialWin: safePotentialWin,
                label: `Bet Ticket ${ticketCode}`,
              }),
            });
            const json = await safeParseJson<{
              ok?: boolean;
              error?: string;
              wallet?: { balance: number; fakeBalance: number; updatedAtMs?: number };
            }>(res);
            if (res.ok && json?.ok && json.wallet) {
              usedServerFallback = true;
              const srvBal = Number(Math.max(0, json.wallet.balance || 0).toFixed(2));
              const srvFake = Number(Math.max(0, Math.min(srvBal, json.wallet.fakeBalance || 0)).toFixed(2));
              serverSavedBetsRef.current = [
                newPlacedBet,
                ...serverSavedBetsRef.current.filter((b) => b.id !== betId),
              ].slice(0, 50);
              pendingOpsRef.current = pendingOpsRef.current.filter((p) => p.id !== txId);
              walletLedgerRef.current = walletLedgerRef.current.map((item) =>
                item.id === txId ? { ...item, status: 'synced', after: srvBal } : item
              );
              setWalletLedger(walletLedgerRef.current);
              const fallbackTx: WalletTransaction = {
                id: txId,
                type: 'bet',
                amount: safeStake,
                reference: `Bet Ticket ${ticketCode}`,
                providerMode: 'wallet',
                status: 'completed',
                timestamp: placedAt,
              };
              const nextTxs = [fallbackTx, ...transactionsRef.current.filter((t) => t.id !== txId)].slice(0, 50);
              transactionsRef.current = nextTxs;
              setTransactions(nextTxs);
              profileBalanceRef.current = srvBal;
              profileFakeBalanceRef.current = srvFake;
              optimisticBalanceRef.current = srvBal;
              setOptimisticBalance(srvBal);
              optimisticFakeBalanceRef.current = srvFake;
              setOptimisticFakeBalance(srvFake);
              setProfile((prev) => (prev ? { ...prev, balance: srvBal, fakeBalance: srvFake } : prev));
              writePersistedUserWallet(uid, {
                balance: srvBal,
                fakeBalance: srvFake,
                updatedAtMs: json.wallet.updatedAtMs || Date.now(),
                transactions: nextTxs,
                ledger: walletLedgerRef.current,
                pendingOps: pendingOpsRef.current,
              });
              return;
            }
            if (json?.error) serverReason = json.error;
            if (json?.wallet) {
              serverReturnedBal = Number(Math.max(0, json.wallet.balance || 0).toFixed(2));
              serverReturnedFake = Number(
                Math.max(0, Math.min(serverReturnedBal, json.wallet.fakeBalance || 0)).toFixed(2)
              );
            }
          } catch {
            // Fall through to rollback below
          }
        }

        const restoreBal = serverReturnedBal !== null ? serverReturnedBal : curBal;
        const restoreFake = serverReturnedFake !== null ? serverReturnedFake : curFake;
        optimisticBetIdsRef.current.delete(betId);
        const rolledBackBets = placedBetsRef.current.filter((b) => b.id !== betId);
        placedBetsRef.current = rolledBackBets;
        setPlacedBets(rolledBackBets);
        writePersistedUserBets(uid, rolledBackBets);
        pendingOpsRef.current = pendingOpsRef.current.filter((p) => p.id !== txId);
        walletLedgerRef.current = walletLedgerRef.current.filter((item) => item.id !== txId);
        setWalletLedger(walletLedgerRef.current);
        profileBalanceRef.current = restoreBal;
        profileFakeBalanceRef.current = restoreFake;
        optimisticBalanceRef.current = restoreBal;
        setOptimisticBalance(restoreBal);
        optimisticFakeBalanceRef.current = restoreFake;
        setOptimisticFakeBalance(restoreFake);
        setProfile((prev) => (prev ? { ...prev, balance: restoreBal, fakeBalance: restoreFake } : prev));
        writePersistedUserWallet(uid, {
          balance: restoreBal,
          fakeBalance: restoreFake,
          updatedAtMs: Date.now(),
          transactions: transactionsRef.current,
          ledger: walletLedgerRef.current,
          pendingOps: pendingOpsRef.current,
        });
        const reason =
          serverReason ||
          (err instanceof Error && err.message
            ? err.message
            : 'Could not save your bet. Please try again.');
        pushInboxMessage(
          {
            id: `bet_err_${betId}`,
            title: `Bet ${ticketCode} failed`,
            body: `${reason} Your stake of KSh ${safeStake.toLocaleString('en-KE')} was returned.`,
            url: '/bets',
            variant: 'alert',
            createdAtIso: new Date().toISOString(),
          },
          true
        );
      })
      .finally(() => {
        inFlightWalletOpsRef.current = Math.max(0, inFlightWalletOpsRef.current - 1);
        if (
          !usedServerFallback &&
          inFlightWalletOpsRef.current === 0 &&
          pendingOpsRef.current.length === 0
        ) {
          optimisticBalanceRef.current = null;
          setOptimisticBalance(null);
          optimisticFakeBalanceRef.current = null;
          setOptimisticFakeBalance(null);
        }
      });

    setSelections([]);
    setSlipTab('bets');
    return null;
  };

  // Atomic Jackpot Entry (Stores every fixture pick + waits until real finishTimeMs to settle)
  const handleSubmitJackpot = (submission: JackpotTicketSubmission): boolean => {
    const { pool, picks } = submission;
    if (!firebaseUser) {
      navigateTo('login', null);
      return false;
    }
    if (typeof pool.closesAtMs === 'number' && Date.now() >= pool.closesAtMs) {
      return false;
    }
    const stake = pool.stakePerTicket;
    if (balance < stake) return false;

    const uid = firebaseUser.uid;
    const betId = makeDocId('jp');
    const txId = makeDocId('tx_jp');
    const ticketCode = `JP-${Math.floor(100000 + Math.random() * 900000)}`;
    const placedAt = (formatNairobiKickoff(Date.now()) || new Date().toLocaleString()).slice(0, 40);
    const safeStake = Number(Math.max(10, Math.min(50_000_000, Number(stake) || 10)).toFixed(2));
    const safePrize = Math.max(10, Math.min(50_000_000, Math.round(Number(pool.prizeAmount) || safeStake)));

    const ticketSelections = pool.fixtures.slice(0, 25).map((f) => {
      const pick = picks[f.id] || '1';
      const sideName = pick === '1' ? f.homeTeam : pick === '2' ? f.awayTeam : 'Draw';
      const rawOdd = Number(f.odds[pick]);
      return {
        matchLabel: (`${f.homeTeam} vs ${f.awayTeam}`.trim() || 'Jackpot Match').slice(0, 140),
        marketLabel: (`JP ${String(f.order).padStart(2, '0')} · ${f.kickoff}`.trim() || 'JP').slice(0, 40),
        pickLabel: (`${pick} (${sideName})`.trim() || String(pick)).slice(0, 100),
        odds: Number(Math.max(1.0, Math.min(10_000, Number.isFinite(rawOdd) ? rawOdd : 1.0)).toFixed(2)),
      };
    });

    const newJackpotBet: PlacedBet = {
      id: betId,
      ticketCode,
      placedAt,
      type: 'jackpot',
      selections: ticketSelections,
      stake: safeStake,
      totalOdds: 1,
      bonusAmount: 0,
      potentialWin: safePrize,
      status: 'open',
    };

    const legMetadata = pool.fixtures.map((f) => {
      const pick = picks[f.id] || '1';
      const sideName = pick === '1' ? f.homeTeam : pick === '2' ? f.awayTeam : 'Draw';
      const startMs = f.startTimeMs ?? Date.now() + f.order * 3600_000;
      const endMs = f.endTimeMs ?? startMs + 115 * 60_000;
      const rawOdd = Number(f.odds[pick]);
      return {
        matchId: f.id,
        matchLabel: (`${f.homeTeam} vs ${f.awayTeam}`.trim() || 'Jackpot Match').slice(0, 140),
        league: f.league,
        sport: 'football' as const,
        marketLabel: `JP ${String(f.order).padStart(2, '0')}`.slice(0, 40),
        pickLabel: (`${pick} (${sideName})`.trim() || String(pick)).slice(0, 100),
        odds: Number(Math.max(1.0, Math.min(10_000, Number.isFinite(rawOdd) ? rawOdd : 1.0)).toFixed(2)),
        startTimeMs: startMs,
        endTimeMs: endMs,
        startTimeLabel: f.startTimeLabel || f.kickoff || formatNairobiKickoff(startMs),
        endTimeLabel: f.endTimeLabel || formatNairobiKickoff(endMs),
      };
    });

    const finishMs =
      pool.finishTimeMs ||
      Math.max(...legMetadata.map((l) => l.endTimeMs), Date.now() + 2 * 3600_000);

    void persistTicketMetadata({
      betId,
      ticketCode,
      type: 'jackpot',
      jackpotPoolId: pool.id,
      jackpotFinishTimeMs: finishMs,
      jackpotFinishLabel: pool.finishTimeLabel || formatNairobiKickoff(finishMs),
      legs: legMetadata,
    });

    const curBal = optimisticBalanceRef.current ?? profileBalanceRef.current;
    const curFake = Math.max(
      0,
      Math.min(curBal, optimisticFakeBalanceRef.current ?? profileFakeBalanceRef.current)
    );
    const nextBal = Math.max(0, Number((curBal - safeStake).toFixed(2)));
    const nextFake = Number(Math.max(0, curFake - Math.min(curFake, safeStake)).toFixed(2));
    const jpOp: PendingWalletOp = {
      id: txId,
      delta: -safeStake,
      label: `${pool.title} (${ticketCode})`.slice(0, 140),
      before: curBal,
      after: nextBal,
      timestamp: placedAt,
      createdAtMs: Date.now(),
      kind: 'wager',
      txType: 'bet',
      providerMode: 'wallet',
    };

    optimisticBetIdsRef.current.add(betId);
    const nextBets = [newJackpotBet, ...placedBetsRef.current.filter((b) => b.id !== betId)].slice(
      0,
      50
    );
    placedBetsRef.current = nextBets;
    setPlacedBets(nextBets);
    writePersistedUserBets(uid, nextBets);

    inFlightWalletOpsRef.current += 1;
    optimisticBalanceRef.current = nextBal;
    setOptimisticBalance(nextBal);
    optimisticFakeBalanceRef.current = nextFake;
    setOptimisticFakeBalance(nextFake);
    pendingOpsRef.current = [...pendingOpsRef.current, jpOp].slice(-40);
    walletLedgerRef.current = [
      {
        id: txId,
        delta: -safeStake,
        before: curBal,
        after: nextBal,
        label: jpOp.label,
        timestamp: placedAt,
        createdAtMs: Date.now(),
        status: 'pending' as const,
      },
      ...walletLedgerRef.current,
    ].slice(0, 30);
    setWalletLedger(walletLedgerRef.current);
    writePersistedUserWallet(uid, {
      balance: nextBal,
      fakeBalance: nextFake,
      updatedAtMs: Date.now(),
      transactions: transactionsRef.current,
      ledger: walletLedgerRef.current,
      pendingOps: pendingOpsRef.current,
    });

    let jpCommittedBal: number | null = null;
    let jpCommittedFake: number | null = null;
    let jpUsedServerFallback = false;

    const runJackpotTx = async (allowFakeField: boolean) => {
      await runTransaction(db, async (tx) => {
        const userRef = doc(db, 'users', uid);
        const snap = await tx.get(userRef);
        if (!snap.exists()) throw new Error('Wallet profile missing.');
        const current = snap.data() as UserProfileDoc;
        const curFsBal = Number(current.balance || 0);
        if (Math.round(curFsBal * 100) < Math.round(safeStake * 100)) {
          throw new Error('Insufficient balance.');
        }
        const cFake = Math.max(0, Math.min(curFsBal, Number(current.fakeBalance || 0)));
        const nBal = Math.max(0, Number((curFsBal - safeStake).toFixed(2)));
        const nFake = Number(Math.max(0, cFake - Math.min(cFake, safeStake)).toFixed(2));
        jpCommittedBal = nBal;
        jpCommittedFake = nFake;

        tx.update(userRef, {
          balance: nBal,
          ...(allowFakeField ? { fakeBalance: nFake } : {}),
          updatedAt: serverTimestamp(),
        });

        tx.set(doc(db, 'users', uid, 'bets', betId), {
          id: betId,
          userId: uid,
          ticketCode,
          placedAt,
          type: 'jackpot',
          selections: ticketSelections,
          stake: safeStake,
          totalOdds: 1,
          bonusAmount: 0,
          potentialWin: safePrize,
          status: 'open',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        tx.set(doc(db, 'users', uid, 'transactions', txId), {
          id: txId,
          userId: uid,
          type: 'bet',
          amount: safeStake,
          reference: `${pool.title} (${ticketCode})`.slice(0, 140),
          providerMode: 'wallet',
          status: 'completed',
          timestamp: placedAt,
          createdAt: serverTimestamp(),
        });
      });
    };

    walletQueueRef.current = walletQueueRef.current
      .then(async () => {
        try {
          await runJackpotTx(true);
        } catch (err) {
          if (isPermissionDeniedError(err)) {
            await runJackpotTx(false);
          } else {
            throw err;
          }
        }
        pendingOpsRef.current = pendingOpsRef.current.filter((p) => p.id !== txId);
        walletLedgerRef.current = walletLedgerRef.current.map((item) =>
          item.id === txId ? { ...item, status: 'synced' } : item
        );
        setWalletLedger(walletLedgerRef.current);
        if (jpCommittedBal !== null) {
          profileBalanceRef.current = jpCommittedBal;
          if (jpCommittedFake !== null) profileFakeBalanceRef.current = jpCommittedFake;
          setProfile((prev) =>
            prev
              ? {
                  ...prev,
                  balance: jpCommittedBal!,
                  ...(jpCommittedFake !== null ? { fakeBalance: jpCommittedFake } : {}),
                }
              : prev
          );
          writePersistedUserWallet(uid, {
            balance: jpCommittedBal,
            fakeBalance: jpCommittedFake ?? profileFakeBalanceRef.current,
            updatedAtMs: Date.now(),
            transactions: transactionsRef.current,
            ledger: walletLedgerRef.current,
            pendingOps: pendingOpsRef.current,
          });
        }
        void syncOpToServerWallet(firebaseUser, {
          op: { ...jpOp, status: 'synced' },
          kind: 'wager',
        });
      })
      .catch(async (err) => {
        console.error('Jackpot entry transaction failed:', err);
        if (isFirestoreOfflineError(err)) {
          pushInboxMessage(
            {
              id: `jp_offline_${betId}`,
              title: `Jackpot ${ticketCode} queued`,
              body: 'Saved locally while offline. It will sync to your account as soon as you reconnect.',
              url: '/bets',
              variant: 'default',
              createdAtIso: new Date().toISOString(),
            },
            true
          );
          return;
        }

        const errMsg = err instanceof Error ? err.message : '';
        const canTryServerWallet =
          isPermissionDeniedError(err) ||
          errMsg.includes('Wallet profile missing') ||
          errMsg.includes('Insufficient balance');

        let serverReason = '';
        let serverReturnedBal: number | null = null;
        let serverReturnedFake: number | null = null;

        if (canTryServerWallet) {
          try {
            const token = await firebaseUser.getIdToken();
            const res = await fetch('/api/bets/place', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({
                betId,
                txId,
                ticketCode,
                placedAt,
                type: 'jackpot',
                selections: ticketSelections,
                stake: safeStake,
                bonusAmount: 0,
                potentialWin: safePrize,
                label: `${pool.title} (${ticketCode})`.slice(0, 140),
              }),
            });
            const json = await safeParseJson<{
              ok?: boolean;
              error?: string;
              wallet?: { balance: number; fakeBalance: number; updatedAtMs?: number };
            }>(res);
            if (res.ok && json?.ok && json.wallet) {
              jpUsedServerFallback = true;
              const srvBal = Number(Math.max(0, json.wallet.balance || 0).toFixed(2));
              const srvFake = Number(Math.max(0, Math.min(srvBal, json.wallet.fakeBalance || 0)).toFixed(2));
              serverSavedBetsRef.current = [
                newJackpotBet,
                ...serverSavedBetsRef.current.filter((b) => b.id !== betId),
              ].slice(0, 50);
              pendingOpsRef.current = pendingOpsRef.current.filter((p) => p.id !== txId);
              walletLedgerRef.current = walletLedgerRef.current.map((item) =>
                item.id === txId ? { ...item, status: 'synced', after: srvBal } : item
              );
              setWalletLedger(walletLedgerRef.current);
              const fallbackTx: WalletTransaction = {
                id: txId,
                type: 'bet',
                amount: safeStake,
                reference: `${pool.title} (${ticketCode})`.slice(0, 140),
                providerMode: 'wallet',
                status: 'completed',
                timestamp: placedAt,
              };
              const nextTxs = [fallbackTx, ...transactionsRef.current.filter((t) => t.id !== txId)].slice(0, 50);
              transactionsRef.current = nextTxs;
              setTransactions(nextTxs);
              profileBalanceRef.current = srvBal;
              profileFakeBalanceRef.current = srvFake;
              optimisticBalanceRef.current = srvBal;
              setOptimisticBalance(srvBal);
              optimisticFakeBalanceRef.current = srvFake;
              setOptimisticFakeBalance(srvFake);
              setProfile((prev) => (prev ? { ...prev, balance: srvBal, fakeBalance: srvFake } : prev));
              writePersistedUserWallet(uid, {
                balance: srvBal,
                fakeBalance: srvFake,
                updatedAtMs: json.wallet.updatedAtMs || Date.now(),
                transactions: nextTxs,
                ledger: walletLedgerRef.current,
                pendingOps: pendingOpsRef.current,
              });
              return;
            }
            if (json?.error) serverReason = json.error;
            if (json?.wallet) {
              serverReturnedBal = Number(Math.max(0, json.wallet.balance || 0).toFixed(2));
              serverReturnedFake = Number(
                Math.max(0, Math.min(serverReturnedBal, json.wallet.fakeBalance || 0)).toFixed(2)
              );
            }
          } catch {
            // Fall through to rollback below
          }
        }

        const restoreBal = serverReturnedBal !== null ? serverReturnedBal : curBal;
        const restoreFake = serverReturnedFake !== null ? serverReturnedFake : curFake;
        optimisticBetIdsRef.current.delete(betId);
        const rolledBackBets = placedBetsRef.current.filter((b) => b.id !== betId);
        placedBetsRef.current = rolledBackBets;
        setPlacedBets(rolledBackBets);
        writePersistedUserBets(uid, rolledBackBets);
        pendingOpsRef.current = pendingOpsRef.current.filter((p) => p.id !== txId);
        walletLedgerRef.current = walletLedgerRef.current.filter((item) => item.id !== txId);
        setWalletLedger(walletLedgerRef.current);
        profileBalanceRef.current = restoreBal;
        profileFakeBalanceRef.current = restoreFake;
        optimisticBalanceRef.current = restoreBal;
        setOptimisticBalance(restoreBal);
        optimisticFakeBalanceRef.current = restoreFake;
        setOptimisticFakeBalance(restoreFake);
        setProfile((prev) => (prev ? { ...prev, balance: restoreBal, fakeBalance: restoreFake } : prev));
        writePersistedUserWallet(uid, {
          balance: restoreBal,
          fakeBalance: restoreFake,
          updatedAtMs: Date.now(),
          transactions: transactionsRef.current,
          ledger: walletLedgerRef.current,
          pendingOps: pendingOpsRef.current,
        });
        const reason =
          serverReason ||
          (err instanceof Error && err.message
            ? err.message
            : 'Could not save your jackpot ticket. Please try again.');
        pushInboxMessage(
          {
            id: `jp_err_${betId}`,
            title: `Jackpot ${ticketCode} failed`,
            body: `${reason} Your stake of KSh ${safeStake.toLocaleString('en-KE')} was returned.`,
            url: '/bets',
            variant: 'alert',
            createdAtIso: new Date().toISOString(),
          },
          true
        );
      })
      .finally(() => {
        inFlightWalletOpsRef.current = Math.max(0, inFlightWalletOpsRef.current - 1);
        if (
          !jpUsedServerFallback &&
          inFlightWalletOpsRef.current === 0 &&
          pendingOpsRef.current.length === 0
        ) {
          optimisticBalanceRef.current = null;
          setOptimisticBalance(null);
          optimisticFakeBalanceRef.current = null;
          setOptimisticFakeBalance(null);
        }
      });

    setSlipTab('bets');
    return true;
  };

  // Atomic Cash Out (pre-kickoff only, blocked on jackpots and lost tickets)
  const handleCashOutBet = (betId: string) => {
    if (!firebaseUser) return;
    const bet = placedBets.find((b) => b.id === betId);
    if (!bet || bet.status !== 'open' || bet.type === 'jackpot') return;
    const ev = betEvaluations[betId];
    if (ev && (ev.lostCount > 0 || ev.legs.some((l) => l.legStatus !== 'upcoming'))) {
      return;
    }

    const uid = firebaseUser.uid;
    const cashoutAmount = Math.round(bet.stake * 0.92);
    const txId = makeDocId('tx_cash');
    const nowLabel = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const curBal = optimisticBalanceRef.current ?? profileBalanceRef.current;
    const nextBal = Math.min(50_000_000, Number((curBal + cashoutAmount).toFixed(2)));
    const cashOp: PendingWalletOp = {
      id: txId,
      delta: cashoutAmount,
      label: `Cash Out ${bet.ticketCode}`,
      before: curBal,
      after: nextBal,
      timestamp: nowLabel,
      createdAtMs: Date.now(),
      kind: 'wager',
      txType: 'win',
      providerMode: 'wallet',
    };

    inFlightWalletOpsRef.current += 1;
    optimisticBalanceRef.current = nextBal;
    setOptimisticBalance(nextBal);
    pendingOpsRef.current = [...pendingOpsRef.current, cashOp].slice(-40);
    walletLedgerRef.current = [
      {
        id: txId,
        delta: cashoutAmount,
        before: curBal,
        after: nextBal,
        label: cashOp.label,
        timestamp: nowLabel,
        createdAtMs: Date.now(),
        status: 'pending' as const,
      },
      ...walletLedgerRef.current,
    ].slice(0, 30);
    setWalletLedger(walletLedgerRef.current);
    writePersistedUserWallet(uid, {
      balance: nextBal,
      fakeBalance: optimisticFakeBalanceRef.current ?? profileFakeBalanceRef.current,
      updatedAtMs: Date.now(),
      transactions: transactionsRef.current,
      ledger: walletLedgerRef.current,
      pendingOps: pendingOpsRef.current,
    });
    void syncOpToServerWallet(firebaseUser, { op: cashOp, kind: 'wager' });

    walletQueueRef.current = walletQueueRef.current
      .then(async () => {
        await runTransaction(db, async (tx) => {
          const userRef = doc(db, 'users', uid);
          const betRef = doc(db, 'users', uid, 'bets', betId);
          const [userSnap, betSnap] = await Promise.all([tx.get(userRef), tx.get(betRef)]);
          if (!userSnap.exists() || !betSnap.exists()) return;
          const betData = betSnap.data() as PlacedBet;
          if (betData.status !== 'open') return;

          const current = userSnap.data() as UserProfileDoc;
          tx.update(userRef, {
            balance: Number((current.balance + cashoutAmount).toFixed(2)),
            updatedAt: serverTimestamp(),
          });
          tx.update(betRef, {
            status: 'cashed_out',
            cashoutValue: cashoutAmount,
            updatedAt: serverTimestamp(),
          });
          tx.set(doc(db, 'users', uid, 'transactions', txId), {
            id: txId,
            userId: uid,
            type: 'win',
            amount: cashoutAmount,
            reference: `Cash Out ${bet.ticketCode}`,
            providerMode: 'wallet',
            status: 'completed',
            timestamp: nowLabel,
            createdAt: serverTimestamp(),
          });
        });
        pendingOpsRef.current = pendingOpsRef.current.filter((p) => p.id !== txId);
        walletLedgerRef.current = walletLedgerRef.current.map((item) =>
          item.id === txId ? { ...item, status: 'synced' } : item
        );
        setWalletLedger(walletLedgerRef.current);
        void syncOpToServerWallet(firebaseUser, {
          op: { ...cashOp, status: 'synced' },
          kind: 'wager',
        });
        void reportVerifiedBetStatusEvent(firebaseUser, betId);
      })
      .catch((err) => {
        if (!isDegradableFirestoreError(err)) {
          handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/bets/${betId}`);
        }
      })
      .finally(() => {
        inFlightWalletOpsRef.current = Math.max(0, inFlightWalletOpsRef.current - 1);
        if (inFlightWalletOpsRef.current === 0 && pendingOpsRef.current.length === 0) {
          optimisticBalanceRef.current = null;
          setOptimisticBalance(null);
        }
      });
  };

  // Atomic Bet Settlement (triggered only by real match/jackpot evaluation results)
  const handleSettleBet = useCallback(
    async (betId: string, won: boolean) => {
      if (!firebaseUser) return;
      if (settlingBetIdsRef.current.has(betId)) return;
      const bet = placedBets.find((b) => b.id === betId);
      if (!bet || bet.status !== 'open') return;

      settlingBetIdsRef.current.add(betId);
      const uid = firebaseUser.uid;
      const nowLabel = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

      try {
        if (!won) {
          // Record losing bet durably — stake remains permanently deleted forever
          recordGameLossSettlement(
            bet.stake,
            `bet_${betId}`,
            `Sportsbook ticket ${bet.ticketCode} lost — stake retained`
          );
          const batch = writeBatch(db);
          batch.update(doc(db, 'users', uid, 'bets', betId), {
            status: 'lost',
            updatedAt: serverTimestamp(),
          });
          await batch.commit().catch(() => {});
          void reportVerifiedBetStatusEvent(firebaseUser, betId);
          return;
        }

        const txId = `tx_win_${betId}`;
        const curBal = optimisticBalanceRef.current ?? profileBalanceRef.current;
        const nextBal = Math.min(50_000_000, Number((curBal + bet.potentialWin).toFixed(2)));
        const winOp: PendingWalletOp = {
          id: txId,
          delta: bet.potentialWin,
          label: `Won Ticket ${bet.ticketCode}`,
          before: curBal,
          after: nextBal,
          timestamp: nowLabel,
          createdAtMs: Date.now(),
          kind: 'wager',
          txType: 'win',
          providerMode: 'wallet',
        };

        // Credit win FIRST on the durable server wallet (single source of truth; mirrors users/{uid})
        const srvRes = await syncOpToServerWalletDetailed(firebaseUser, {
          op: winOp,
          kind: 'wager',
        });

        if (srvRes?.ok && srvRes.wallet && Number.isFinite(srvRes.wallet.balance)) {
          const exactBal = Number(Math.max(0, srvRes.wallet.balance).toFixed(2));
          const exactFake = Number(Math.max(0, Math.min(exactBal, srvRes.wallet.fakeBalance || 0)).toFixed(2));
          serverAuthoritativeBalanceRef.current = {
            uid,
            balance: exactBal,
            fakeBalance: exactFake,
            updatedAtMs: srvRes.wallet.updatedAtMs || Date.now(),
          };
          profileBalanceRef.current = exactBal;
          profileFakeBalanceRef.current = exactFake;
          optimisticBalanceRef.current = exactBal;
          optimisticFakeBalanceRef.current = exactFake;
          setOptimisticBalance(exactBal);
          setOptimisticFakeBalance(exactFake);
          setProfile((prev) => (prev ? { ...prev, balance: exactBal, fakeBalance: exactFake } : prev));
          writePersistedUserWallet(uid, {
            balance: exactBal,
            fakeBalance: exactFake,
            updatedAtMs: srvRes.wallet.updatedAtMs || Date.now(),
            transactions: transactionsRef.current,
            ledger: walletLedgerRef.current,
            pendingOps: pendingOpsRef.current,
          });
          // Update bet status doc without touching users/{uid}.balance again (no double-credit!)
          await updateDoc(doc(db, 'users', uid, 'bets', betId), {
            status: 'won',
            updatedAt: serverTimestamp(),
          }).catch(() => {});
          void reportVerifiedBetStatusEvent(firebaseUser, betId);
          return;
        }

        // Offline fallback when server was unreachable
        await runTransaction(db, async (tx) => {
          const userRef = doc(db, 'users', uid);
          const betRef = doc(db, 'users', uid, 'bets', betId);
          const [userSnap, betSnap] = await Promise.all([tx.get(userRef), tx.get(betRef)]);
          if (!userSnap.exists() || !betSnap.exists()) return;
          const betData = betSnap.data() as PlacedBet;
          if (betData.status !== 'open') return;

          const current = userSnap.data() as UserProfileDoc;
          tx.update(userRef, {
            balance: Math.min(50_000_000, Number((current.balance + bet.potentialWin).toFixed(2))),
            updatedAt: serverTimestamp(),
          });
          tx.update(betRef, {
            status: 'won',
            updatedAt: serverTimestamp(),
          });
          tx.set(doc(db, 'users', uid, 'transactions', txId), {
            id: txId,
            userId: uid,
            type: 'win',
            amount: bet.potentialWin,
            reference: `Won Ticket ${bet.ticketCode}`,
            providerMode: 'wallet',
            status: 'completed',
            timestamp: nowLabel,
            createdAt: serverTimestamp(),
          });
        });
        void reportVerifiedBetStatusEvent(firebaseUser, betId);
      } catch (err) {
        if (!isDegradableFirestoreError(err)) {
          handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/bets/${betId}`);
        }
      } finally {
        settlingBetIdsRef.current.delete(betId);
      }
    },
    [firebaseUser, placedBets, recordGameLossSettlement, syncOpToServerWalletDetailed]
  );

  // Real-time Bet & Jackpot Evaluation Loop (no fake money; waits until match/jackpot end times)
  const refreshBetEvaluations = useCallback(async () => {
    if (!firebaseUser || placedBets.length === 0) return;
    setEvaluatingBets(true);
    try {
      const map = await evaluateOpenBets(placedBets);
      setBetEvaluations(map);

      for (const bet of placedBets) {
        if (bet.status !== 'open') continue;
        const ev = map[bet.id];
        if (!ev || ev.manualOverride || !ev.verifiedByFeed) continue;
        if (
          ev.ticketStatus === 'won' &&
          ev.totalCount > 0 &&
          ev.wonCount === ev.totalCount &&
          ev.lostCount === 0
        ) {
          await handleSettleBet(bet.id, true);
        } else if (ev.ticketStatus === 'lost' && ev.lostCount >= 1) {
          await handleSettleBet(bet.id, false);
        }
      }
    } finally {
      setEvaluatingBets(false);
    }
  }, [firebaseUser, placedBets, handleSettleBet]);

  useEffect(() => {
    if (!firebaseUser || placedBets.length === 0) return;
    void refreshBetEvaluations();
    const hasOpen = placedBets.some((b) => b.status === 'open');
    if (!hasOpen) return;
    const id = window.setInterval(() => {
      void refreshBetEvaluations();
    }, 30_000);
    return () => window.clearInterval(id);
  }, [firebaseUser, placedBets, refreshBetEvaluations]);

  const handleUpdateProfile = async (
    nextPhone: string,
    nextLimit: number,
    nextCountryCode?: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!firebaseUser) {
      return { ok: false, error: 'Sign in required.' };
    }
    const activeCountry = getCountryOption(nextCountryCode || countryCode).code;
    setCountryCode(activeCountry);
    saveLocalCountry(firebaseUser.uid, activeCountry);
    const cleanPhone = normalizePhoneForStorage(nextPhone, activeCountry);
    if (cleanPhone && isValidPhoneNumber(cleanPhone, activeCountry)) {
      try {
        const token = await firebaseUser.getIdToken();
        const claimRes = await fetch('/api/player/account/claim-phone', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ phone: cleanPhone }),
        });
        if (claimRes.status === 409) {
          const claimJson = await safeParseJson<{ error?: string }>(claimRes);
          return {
            ok: false,
            error:
              claimJson?.error ||
              'This phone number is already registered to another SwariBet account.',
          };
        }
      } catch {
        // Proceed if server is temporarily unreachable
      }
      saveLocalPhone(firebaseUser.uid, cleanPhone, activeCountry);
    }
    try {
      const userRef = doc(db, 'users', firebaseUser.uid);
      const snap = await getDoc(userRef);
      if (!snap.exists()) {
        await ensureUserProfile(firebaseUser, cleanPhone, undefined, activeCountry);
      }
      await updateDoc(userRef, {
        phoneNumber: cleanPhone,
        countryCode: activeCountry,
        dailyLimit: nextLimit,
        updatedAt: serverTimestamp(),
      });
      setProfile((prev) =>
        prev
          ? { ...prev, phoneNumber: cleanPhone, countryCode: activeCountry, dailyLimit: nextLimit }
          : prev
      );
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to save profile preferences.',
      };
    }
  };

  const showBetSlipSidebar =
    activeSection === 'sports' ||
    activeSection === 'live' ||
    activeSection === 'match' ||
    activeSection === 'virtual';

  const activeMatch = useMemo(() => {
    if (!activeMatchId) return null;
    const fromSlate = matches.find((m) => m.id === activeMatchId);
    if (fromSlate) return fromSlate;
    if (openedExtraMatch && openedExtraMatch.id === activeMatchId) return openedExtraMatch;
    if (matchLookup.id === activeMatchId && matchLookup.match) return matchLookup.match;
    return null;
  }, [activeMatchId, matches, openedExtraMatch, matchLookup]);

  // Dynamic canonical (https://swaribet.shop), SEO title/description, and private noindex rules
  useEffect(() => {
    const brand = siteConfig.siteName || 'SWARIBET';
    const canonicalHost = 'https://swaribet.shop';
    const rawSearch = typeof window !== 'undefined' ? window.location.search : '';
    const hasSlipParam = /(?:^|[?&])slip=/i.test(rawSearch);

    let path = '/';
    let title = `${brand} (Swari Bet) — Kenya Sports Betting, Live Scores, Casino & Aviator`;
    let description =
      'SWARIBET (SWARI BET) is Kenya online sportsbook, live football odds, live scores, Aviator crash game, jackpots and casino games with M-Pesa deposits.';
    let isPrivate = hasSlipParam;

    if (activeSection === 'match' && activeMatch) {
      path = `/match/${encodeURIComponent(activeMatch.id)}`;
      const scoreText =
        activeMatch.isLive || activeMatch.isFinished
          ? ` (${activeMatch.homeScore ?? 0}-${activeMatch.awayScore ?? 0})`
          : '';
      title = `${activeMatch.homeTeam} vs ${activeMatch.awayTeam}${scoreText} | ${activeMatch.league} | ${brand}`;
      description = `${activeMatch.homeTeam} vs ${activeMatch.awayTeam} in ${activeMatch.league} on SWARIBET: live score, match statistics, lineups and markets.`;
    } else if (activeSection === 'match' && activeMatchId) {
      path = `/match/${encodeURIComponent(activeMatchId)}`;
      title = `Match Center | ${brand} Football & Live Scores`;
    } else if (activeSection === 'aviator' || activeCasinoGame) {
      const game = activeCasinoGame;
      path = game?.playPath || '/aviator';
      title =
        game && !game.isFlagshipAviator
          ? `${game.title} — Play at ${brand} Casino Kenya`
          : `SWARIBET Aviator — Play Crash Game & Instant Cashout | Swari Bet`;
      description = game
        ? `Play ${game.title} on SWARIBET Casino with instant M-Pesa wallet settlements.`
        : 'Play SWARIBET Aviator crash game online in Kenya with live rounds and fast payouts.';
    } else if (activeSection === 'live') {
      path = '/live';
      title = `SWARIBET Live Scores & In-Play Betting Odds | Swari Bet`;
      description = 'Follow SWARIBET Live Scores, real-time football match trackers, and in-play odds across global leagues.';
    } else if (activeSection === 'casino') {
      path = '/casino';
      title = `SWARIBET Casino — Slots, Aviator, Crash & Table Games`;
      description = 'Explore SWARIBET Casino games including Aviator, slots, roulette, blackjack and instant-win titles.';
    } else if (activeSection === 'jackpots') {
      path = '/jackpot';
      title = `SWARIBET Jackpots — Mega & Daily Football Jackpots Kenya`;
      description = 'Enter weekly Mega and Daily football jackpots on SWARIBET Kenya.';
    } else if (activeSection === 'virtual') {
      path = '/virtuals';
      title = `SWARIBET Virtual Sports — Instant Virtual Football`;
      description = 'Play 24/7 virtual football leagues with fast settlements on SWARIBET.';
    } else if (activeSection === 'login') {
      path = '/login';
      title = `SWARIBET Login & Register — Swari Bet Account Kenya`;
      description = 'Sign in or create your SWARIBET (SWARI BET) account to bet on football, live matches, casino and Aviator.';
    } else if (
      activeSection === 'admin' ||
      activeSection === 'mybets' ||
      activeSection === 'profile' ||
      activeSection === 'messages'
    ) {
      isPrivate = true;
      path = `/${activeSection}`;
      title = `${activeSection.charAt(0).toUpperCase() + activeSection.slice(1)} | ${brand}`;
    } else if (activeSection === 'sports' && selectedSport && selectedSport !== 'all') {
      path = `/?sport=${encodeURIComponent(selectedSport)}`;
      const sportName = selectedSport.charAt(0).toUpperCase() + selectedSport.slice(1);
      title = `SWARIBET ${sportName} Betting & Live Odds | Swari Bet Kenya`;
      description = `Bet on ${sportName} matches, today fixtures and live scores on SWARIBET Sports Betting.`;
    }

    const canonicalUrl = `${canonicalHost}${path}`;
    if (document.title !== title) document.title = title;

    const setMeta = (selector: string, attrName: 'name' | 'property', key: string, content: string) => {
      let el = document.querySelector<HTMLMetaElement>(selector);
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attrName, key);
        document.head.appendChild(el);
      }
      if (el.content !== content) el.content = content;
    };

    setMeta('meta[name="description"]', 'name', 'description', description);
    setMeta(
      'meta[name="robots"]',
      'name',
      'robots',
      isPrivate ? 'noindex, nofollow' : 'index, follow, max-image-preview:large, max-snippet:-1'
    );
    setMeta('meta[property="og:title"]', 'property', 'og:title', title);
    setMeta('meta[property="og:description"]', 'property', 'og:description', description);
    setMeta('meta[property="og:url"]', 'property', 'og:url', canonicalUrl);
    setMeta('meta[name="twitter:title"]', 'name', 'twitter:title', title);
    setMeta('meta[name="twitter:description"]', 'name', 'twitter:description', description);

    let canonicalLink = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonicalLink) {
      canonicalLink = document.createElement('link');
      canonicalLink.rel = 'canonical';
      document.head.appendChild(canonicalLink);
    }
    if (canonicalLink.getAttribute('href') !== canonicalUrl) {
      canonicalLink.href = canonicalUrl;
    }
  }, [activeSection, activeCasinoGame, activeMatch, activeMatchId, selectedSport, siteConfig.siteName]);

  const sharedPoster = useMemo(() => {
    if (!sharedPosterId) return null;
    const slide = siteConfig.slides.find((s) => s.id === sharedPosterId);
    if (slide) {
      return {
        id: slide.id,
        badge: slide.kicker || 'Promo Poster',
        title: slide.title,
        subtitle: slide.subtitle,
        imageUrl: slide.imageUrl,
        mediaType: slide.mediaType,
        ctaLabel: slide.ctaLabel || 'Open Promotion',
        target: slide.target || 'sports',
      };
    }
    const advert = siteConfig.adverts.find((a) => a.id === sharedPosterId);
    if (advert) {
      return {
        id: advert.id,
        badge: advert.badge || 'Special Offer',
        title: advert.title,
        subtitle: advert.subtitle,
        imageUrl: advert.imageUrl,
        mediaType: advert.mediaType,
        ctaLabel: advert.ctaLabel || 'Explore Now',
        target: advert.target || 'sports',
      };
    }
    const flash = siteConfig.flashAdverts.find((f) => f.id === sharedPosterId);
    if (flash) {
      return {
        id: flash.id,
        badge: 'Featured Alert',
        title: flash.title,
        subtitle: flash.message,
        imageUrl: flash.imageUrl,
        mediaType: flash.mediaType,
        ctaLabel: flash.ctaLabel || 'Play Now',
        target: flash.target || 'sports',
      };
    }
    return null;
  }, [sharedPosterId, siteConfig.slides, siteConfig.adverts, siteConfig.flashAdverts]);

  const clearSharedPoster = () => {
    setSharedPosterId('');
    const url = new URL(window.location.href);
    url.searchParams.delete('poster');
    window.history.replaceState(null, '', url.pathname + url.search);
  };

  const clearSharedSlipPreview = () => {
    setSharedSlipPreview(null);
    setSharedSlipError(null);
    const url = new URL(window.location.href);
    url.searchParams.delete('slip');
    window.history.replaceState(null, '', url.pathname + url.search);
  };

  return (
    <CrashBetProvider
      userId={firebaseUser?.uid || null}
      walletReady={authReady}
      onWalletDelta={applyWalletDelta}
      onLossSettled={recordGameLossSettlement}
    >
    <div className="min-h-screen w-full max-w-full overflow-x-clip flex flex-col bg-slate-50 dark:bg-[#071426] text-slate-900 dark:text-white pb-16 md:pb-0">
      <OpeningSplash
        visible={showOpeningSplash}
        siteName={siteConfig.siteName}
        appLogoUrl={siteConfig.appLogoUrl}
        logoUrl={siteConfig.logoUrl}
        brandVersion={siteConfig.updatedAtIso}
        animationStyle={siteConfig.openingAnimation}
        animationMediaUrl={siteConfig.openingAnimationUrl}
        onFinish={handleFinishSplash}
      />

      {/* Top 3-Zone Header (No top Login/Register; guests enter directly) */}
      <Header
        activeSection={activeSection}
        onSelectSection={(sec) => {
          if (sec === 'sports') setSelectedLeague(null);
          if (sec === 'aviator') {
            const aviator = CASINO_GAMES.find((g) => g.id === 'aviator') || CASINO_GAMES[0];
            navigateTo('aviator', aviator);
          } else {
            navigateTo(sec, null);
          }
        }}
        balance={balance}
        isLoggedIn={isLoggedIn}
        isAdmin={isAdmin}
        liveCount={liveCount}
        megaJackpotPrize={siteConfig.megaJackpotPrize}
        siteName={siteConfig.siteName}
        logoUrl={siteConfig.logoUrl}
        appLogoUrl={siteConfig.appLogoUrl}
        brandVersion={siteConfig.updatedAtIso}
        openingAnimationUrl={siteConfig.openingAnimationUrl}
        notificationsEnabled={notificationsEnabled}
        unreadNotifCount={unreadNotifCount}
        onOpenMessages={openMessagesInbox}
        onToggleNotifications={() => {
          void (async () => {
            unlockNotificationAudio();
            const currentPerm = getBrowserNotificationPermission();
            if (currentPerm === 'denied') {
              navigateTo(isLoggedIn ? 'profile' : 'login', null);
              return;
            }
            if (firebaseUser) {
              const fcmRes = await enablePushNotifications({ user: firebaseUser });
              if (fcmRes.ok) {
                setNotificationsEnabled(true);
                playNotificationChime('deposit');
                return;
              }
              if (fcmRes.reason === 'denied') {
                setNotificationsEnabled(false);
                return;
              }
            }
            const perm = await requestAppNotificationPermission();
            const granted = perm === 'granted';
            setNotificationsEnabled(granted);
            if (granted) {
              await showLockscreenNotification({
                title: 'SwariBet Alerts Active',
                body: 'You will receive jackpot, deposit, and match alerts with sound.',
                url: '/',
                icon: resolvedAppIconRef.current,
                playSound: true,
                variant: 'deposit',
              });
            } else {
              playNotificationChime('default');
            }
          })();
        }}
        onOpenWallet={() => openWalletModal('deposit')}
        onOpenAccount={() => navigateTo(isLoggedIn ? 'profile' : 'login', null)}
        onToggleMobileMenu={() => setMobileMenuOpen(true)}
        onToggleSearch={() => setMobileSearchOpen((v) => !v)}
      />

      {/* Mobile Expandable Search Bar (desktop search lives inline in Sportsbook header) */}
      {mobileSearchOpen && (
        <div className="md:hidden border-b border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] px-3 py-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 dark:text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (activeSection !== 'sports' && activeSection !== 'live') {
                  navigateTo('sports', null);
                }
              }}
              placeholder="Search teams, leagues..."
              aria-label="Search matches"
              className="w-full pl-9 pr-3 min-h-[38px] rounded-full border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#A3F500]"
            />
          </div>
        </div>
      )}

      {/* Main Content Shell */}
      <main className="flex-1 max-w-[1440px] w-full min-w-0 overflow-x-clip mx-auto px-2.5 sm:px-4 lg:px-6 py-3 sm:py-5 flex items-start gap-4 xl:gap-6">
        {(activeSection === 'sports' ||
          activeSection === 'live' ||
          activeSection === 'match' ||
          activeSection === 'virtual') && (
          <LeftSidebar
            selectedSport={selectedSport}
            selectedLeague={selectedLeague}
            onSelectSport={(sp) => {
              setSelectedLeague(null);
              navigateTo('sports', null, sp);
            }}
            onSelectLeague={(lg, sp) => {
              setSelectedLeague(lg);
              navigateTo('sports', null, sp ?? selectedSport);
            }}
            onNavigate={(sec) => {
              if (sec === 'aviator') {
                const aviator = CASINO_GAMES.find((g) => g.id === 'aviator') || CASINO_GAMES[0];
                navigateTo('aviator', aviator);
              } else {
                navigateTo(sec, null);
              }
            }}
            liveCount={liveCount}
            openBetsCount={placedBets.filter((b) => b.status === 'open').length}
            unreadNotifCount={unreadNotifCount}
            sportCounts={sportCounts}
            siteName={siteConfig.siteName}
            logoUrl={siteConfig.logoUrl}
            appLogoUrl={siteConfig.appLogoUrl}
            brandVersion={siteConfig.updatedAtIso}
            openingAnimationUrl={siteConfig.openingAnimationUrl}
            popularLeagues={popularLeagues}
          />
        )}

        <div className="flex-1 min-w-0">
          {activeSection === 'sports' && (
            <SportsView
              matches={filteredMatches}
              availableLeagues={Array.from(new Set(matches.map((m) => m.league)))}
              liveCount={liveCount}
              sportCounts={sportCounts}
              isLoadingFeed={isLoadingFeed}
              lastUpdated={lastUpdated}
              onRefreshFeed={fetchLiveMatches}
              selectedSport={selectedSport}
              selectedLeague={selectedLeague}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              onSelectLeague={(lg, sp) => {
                setSelectedLeague(lg);
                if (sp) navigateTo('sports', null, sp);
              }}
              oddsTrends={oddsTrends}
              onSelectSport={(sp) => {
                setSelectedLeague(null);
                navigateTo('sports', null, sp);
              }}
              onClearFilters={() => {
                setSelectedLeague(null);
                setSearchQuery('');
                navigateTo('sports', null, 'all');
              }}
              onToggleSelection={handleToggleSelection}
              onOpenMatch={(m) => {
                setOpenedExtraMatch(m);
                navigateTo('match', null, undefined, m.id);
              }}
              onOpenCasinoGame={(g) =>
                navigateTo(g.isFlagshipAviator ? 'aviator' : 'casino', g)
              }
              selections={selections}
              onNavigate={(sec) => {
                if (sec === 'aviator') {
                  const aviator = CASINO_GAMES.find((g) => g.id === 'aviator') || CASINO_GAMES[0];
                  navigateTo('aviator', aviator);
                } else {
                  navigateTo(sec, null);
                }
              }}
              adminSlides={siteConfig.slides}
              adminAdverts={siteConfig.adverts}
              megaJackpotBgUrl={siteConfig.megaJackpotBgUrl}
              megaJackpotBgType={siteConfig.megaJackpotBgType}
              dailyJackpotBgUrl={siteConfig.dailyJackpotBgUrl}
              dailyJackpotBgType={siteConfig.dailyJackpotBgType}
              jackpotPools={jackpotPools}
              casinoGameImages={siteConfig.casinoGameImages}
              footballHub={footballHub}
              darkMode={darkMode}
              onToggleTheme={handleToggleTheme}
              onOpenSupport={(topic) => setSupportTopic(topic)}
            />
          )}

          {activeSection === 'live' && (
            <SportsView
              matches={filteredMatches}
              availableLeagues={Array.from(new Set(matches.map((m) => m.league)))}
              liveCount={liveCount}
              sportCounts={liveSportCounts}
              liveOnly
              isLoadingFeed={isLoadingFeed}
              lastUpdated={lastUpdated}
              onRefreshFeed={fetchLiveMatches}
              selectedSport={selectedSport}
              selectedLeague={selectedLeague}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              onSelectLeague={(lg) => setSelectedLeague(lg)}
              oddsTrends={oddsTrends}
              onSelectSport={(sp) => {
                setSelectedLeague(null);
                setSelectedSport(sp);
              }}
              onClearFilters={() => {
                setSelectedSport('all');
                setSelectedLeague(null);
                setSearchQuery('');
              }}
              onToggleSelection={handleToggleSelection}
              onOpenMatch={(m) => {
                setOpenedExtraMatch(m);
                navigateTo('match', null, undefined, m.id);
              }}
              onOpenCasinoGame={(g) =>
                navigateTo(g.isFlagshipAviator ? 'aviator' : 'casino', g)
              }
              selections={selections}
              onNavigate={(sec) => navigateTo(sec, null)}
              adminSlides={siteConfig.slides}
              adminAdverts={siteConfig.adverts}
              megaJackpotBgUrl={siteConfig.megaJackpotBgUrl}
              megaJackpotBgType={siteConfig.megaJackpotBgType}
              dailyJackpotBgUrl={siteConfig.dailyJackpotBgUrl}
              dailyJackpotBgType={siteConfig.dailyJackpotBgType}
              jackpotPools={jackpotPools}
              casinoGameImages={siteConfig.casinoGameImages}
              darkMode={darkMode}
              onToggleTheme={handleToggleTheme}
              onOpenSupport={(topic) => setSupportTopic(topic)}
            />
          )}

          {activeSection === 'match' && (
            activeMatch ? (
              <Suspense fallback={null}>
                <MatchDetailView
                  match={activeMatch}
                  initialDetails={matchLookup.id === activeMatch.id ? matchLookup.details : null}
                  selections={selections}
                  oddsTrends={oddsTrends}
                  onToggleSelection={handleToggleSelection}
                  onBack={() => navigateTo(activeMatch.isLive ? 'live' : 'sports', null)}
                />
              </Suspense>
            ) : (
              <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-8 text-center flex flex-col items-center gap-3">
                {isLoadingFeed ||
                matchLookup.loading ||
                (Boolean(activeMatchId) &&
                  matchLookup.id !== activeMatchId &&
                  !matchLookup.notFound &&
                  !matchLookup.temporaryError) ? (
                  <p className="text-sm font-semibold text-slate-800 dark:text-white">
                    Loading fixture markets and match details...
                  </p>
                ) : matchLookup.temporaryError ? (
                  <>
                    <p className="text-sm font-semibold text-slate-800 dark:text-white">
                      {matchLookup.error || 'Live fixture details are temporarily unavailable.'}
                    </p>
                    <div className="flex items-center gap-2 flex-wrap justify-center">
                      <button
                        type="button"
                        onClick={() => setMatchRetryNonce((n) => n + 1)}
                        className="sb-btn-lime px-4 py-2 rounded-lg text-xs cursor-pointer"
                      >
                        Retry Fixture
                      </button>
                      <button
                        type="button"
                        onClick={() => navigateTo('sports', null)}
                        className="px-4 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] text-xs font-semibold text-slate-700 dark:text-white cursor-pointer"
                      >
                        Back to Sportsbook
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <p className="text-sm font-semibold text-slate-800 dark:text-white">
                      {matchLookup.error || 'This fixture is unavailable or could not be found.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => navigateTo('sports', null)}
                      className="sb-btn-lime px-4 py-2 rounded-lg text-xs cursor-pointer"
                    >
                      Back to Sportsbook
                    </button>
                  </>
                )}
              </div>
            )
          )}

          {activeSection === 'virtual' && (
            <Suspense fallback={null}>
              <VirtualsView
                selections={selections}
                onToggleSelection={handleToggleSelection}
                balance={balance}
                isLoggedIn={isLoggedIn}
                onPlaceBet={handlePlaceBet}
                onOpenBetSlip={() => {
                  setSlipTab('slip');
                  setMobileSlipOpen(true);
                }}
                onOpenWallet={() => openWalletModal('deposit')}
                onLogin={() => navigateTo('login', null)}
                onClearSlip={() => setSelections([])}
                heroBgUrl={siteConfig.virtualsBgUrl}
                heroBgType={siteConfig.virtualsBgType}
              />
            </Suspense>
          )}

          {activeSection === 'aviator' && (() => {
            const aviatorGame =
              activeCasinoGame || CASINO_GAMES.find((g) => g.id === 'aviator') || CASINO_GAMES[0];
            return (
              <Suspense fallback={null}>
                <CrashGameArena
                  game={aviatorGame}
                  customImageUrl={siteConfig.casinoGameImages?.[aviatorGame.id]}
                  balance={balance}
                  isLoggedIn={isLoggedIn}
                  walletLedger={walletLedger}
                  onWalletDelta={applyWalletDelta}
                  onSelectGame={(peer) => navigateTo(peer.isFlagshipAviator ? 'aviator' : 'casino', peer)}
                  onBackToCasino={() => navigateTo('casino', null)}
                  onOpenWallet={() => (isLoggedIn ? openWalletModal('deposit') : navigateTo('login', null))}
                />
              </Suspense>
            );
          })()}

          {activeSection === 'jackpots' && (
            <Suspense fallback={null}>
              <JackpotsView
                balance={balance}
                megaJackpotBgUrl={siteConfig.megaJackpotBgUrl}
                megaJackpotBgType={siteConfig.megaJackpotBgType}
                dailyJackpotBgUrl={siteConfig.dailyJackpotBgUrl}
                dailyJackpotBgType={siteConfig.dailyJackpotBgType}
                refreshKey={`${siteConfig.megaJackpotPrize || 50000000}-${siteConfig.megaJackpotStake || 99}-${siteConfig.dailyJackpotPrize || 2500000}-${siteConfig.dailyJackpotStake || 50}`}
                onSubmitJackpot={handleSubmitJackpot}
              />
            </Suspense>
          )}

          {activeSection === 'mybets' && (
            <MyBetsView
              placedBets={placedBets}
              evaluations={betEvaluations}
              evaluatingBets={evaluatingBets}
              matches={matches}
              footballHub={footballHub}
              transactions={displayTransactions}
              onCashOutBet={handleCashOutBet}
              onRefreshResults={() => void refreshBetEvaluations()}
              onRefreshFeed={() => void fetchLiveMatches()}
              onOpenMatch={(m) => {
                setOpenedExtraMatch(m);
                navigateTo('match', null, undefined, m.id);
              }}
              onBrowseSports={() => navigateTo('sports', null, 'football')}
            />
          )}

          {activeSection === 'messages' && (
            <MessagesView
              messages={inboxMessages}
              iconUrl={resolvedAppIcon}
              notificationsEnabled={notificationsEnabled}
              onOpenTargetUrl={navigateFromNotificationUrl}
              onEnableAlerts={() => {
                void (async () => {
                  unlockNotificationAudio();
                  if (notificationsEnabled) {
                    const testMsg: NotificationMessageItem = {
                      id: `test-${Date.now()}`,
                      title: `${siteConfig.siteName || 'SwariBet'} Test Alert`,
                      body: 'Your overscreen and browser notifications are active with the SwariBet logo.',
                      url: '/messages',
                      playSound: true,
                      variant: 'deposit',
                      createdAtIso: new Date().toISOString(),
                    };
                    setLiveToastNotif(testMsg);
                    await showLockscreenNotification({
                      title: testMsg.title,
                      body: testMsg.body,
                      url: '/messages',
                      icon: resolvedAppIconRef.current,
                      playSound: true,
                      variant: 'deposit',
                    });
                    return;
                  }
                  if (firebaseUser) {
                    const fcmRes = await enablePushNotifications({ user: firebaseUser });
                    if (fcmRes.ok) {
                      setNotificationsEnabled(true);
                      playNotificationChime('deposit');
                      return;
                    }
                  }
                  const perm = await requestAppNotificationPermission();
                  const granted = perm === 'granted';
                  setNotificationsEnabled(granted);
                  if (granted) {
                    await showLockscreenNotification({
                      title: `${siteConfig.siteName || 'SwariBet'} Alerts Active`,
                      body: 'You will receive jackpot, deposit, and match alerts with sound.',
                      url: '/messages',
                      icon: resolvedAppIconRef.current,
                      playSound: true,
                      variant: 'deposit',
                    });
                  }
                })();
              }}
            />
          )}

          {activeSection === 'profile' && (
            <Suspense fallback={null}>
              <ProfileView
                siteName={siteConfig.siteName}
                logoUrl={siteConfig.logoUrl}
                appLogoUrl={siteConfig.appLogoUrl}
                brandVersion={siteConfig.updatedAtIso}
                balance={balance}
                phoneNumber={phoneNumber}
                countryCode={countryCode}
                userEmail={formatDisplayEmail(firebaseUser?.email || profile?.email)}
                displayName={firebaseUser?.displayName || profile?.displayName}
                dailyLimit={dailyLimit}
                isLoggedIn={isLoggedIn}
                hasPasswordProvider={Boolean(
                  firebaseUser?.providerData.some((p) => p.providerId === 'password')
                )}
                darkMode={darkMode}
                paymentConfigured={integrationStatus.paymentConfigured}
                withdrawConfigured={integrationStatus.withdrawConfigured}
                welcomeBonusAvailable={welcomeBonusAvailable}
                welcomeBonusStatus={welcomeBonusStatus}
                referralCode={profile?.referralCode}
                referralCount={profile?.referralCount ?? 0}
                referralEarnings={profile?.referralEarnings ?? 0}
                placedBets={placedBets}
                transactions={displayTransactions}
                uploadedMedia={uploadedMedia}
                avatarUuid={avatarUuid}
                uploadsLoading={uploadsLoading}
                onSaveUploads={handleSaveUploads}
                onSetAvatar={handleSetAvatar}
                onDeleteUpload={handleDeleteUpload}
                onToggleTheme={handleToggleTheme}
                onOpenWallet={(initial) => openWalletModal(initial || 'deposit')}
                onOpenCasino={() => navigateTo('casino', null)}
                onDeposit={handleMpesaDeposit}
                onWithdraw={handleMpesaWithdraw}
                onUpdateProfile={handleUpdateProfile}
                onChangePassword={handleChangePassword}
                onRefreshWallet={() => reconcileWalletWithServer(firebaseUser, true)}
                onLogin={() => navigateTo('login', null)}
                onLogout={handleLogout}
              />
            </Suspense>
          )}

          {(activeSection === 'login' || activeSection === 'register') && (
            <AuthView
              mode={activeSection}
              siteName={siteConfig.siteName}
              logoUrl={siteConfig.logoUrl}
              appLogoUrl={siteConfig.appLogoUrl}
              brandVersion={siteConfig.updatedAtIso}
              initialReferralCode={pendingReferralCode}
              onSwitchMode={(m) => navigateTo(m, null)}
              onPhoneSignup={handlePhoneSignup}
              onPhoneLogin={handlePhoneLogin}
              onResetPassword={handleResetPassword}
              onGoogleAuth={handleGoogleAuth}
              onOpenSupport={() => setSupportTopic('help')}
            />
          )}

          {activeSection === 'admin' && (
            isAdmin ? (
              <Suspense fallback={null}>
                <AdminStudioView
                  siteConfig={siteConfig}
                  uploadedMedia={uploadedMedia}
                  adminIntegrations={adminIntegrations}
                  integrationStatus={integrationStatus}
                  onPreviewOpeningAnimation={() => setShowOpeningSplash(true)}
                  onSaveBranding={(payload) =>
                    persistSiteConfigToFirestore((cur) => ({
                      ...cur,
                      siteName: payload.siteName.trim() || cur.siteName || 'SwariBet',
                      logoUrl: payload.logoUrl.trim(),
                      faviconUrl: payload.faviconUrl.trim(),
                      appLogoUrl: payload.appLogoUrl.trim(),
                      ...(payload.logoHistory !== undefined
                        ? { logoHistory: payload.logoHistory }
                        : {}),
                      openingAnimation: payload.openingAnimation,
                      openingAnimationUrl: payload.openingAnimationUrl.trim(),
                      ...(payload.megaJackpotBgUrl !== undefined
                        ? { megaJackpotBgUrl: payload.megaJackpotBgUrl.trim() }
                        : {}),
                      ...(payload.megaJackpotBgType !== undefined
                        ? { megaJackpotBgType: payload.megaJackpotBgType }
                        : {}),
                      ...(payload.dailyJackpotBgUrl !== undefined
                        ? { dailyJackpotBgUrl: payload.dailyJackpotBgUrl.trim() }
                        : {}),
                      ...(payload.dailyJackpotBgType !== undefined
                        ? { dailyJackpotBgType: payload.dailyJackpotBgType }
                        : {}),
                      ...(payload.casinoBgUrl !== undefined
                        ? { casinoBgUrl: payload.casinoBgUrl.trim() }
                        : {}),
                      ...(payload.casinoBgType !== undefined
                        ? { casinoBgType: payload.casinoBgType }
                        : {}),
                      ...(payload.virtualsBgUrl !== undefined
                        ? { virtualsBgUrl: payload.virtualsBgUrl.trim() }
                        : {}),
                      ...(payload.virtualsBgType !== undefined
                        ? { virtualsBgType: payload.virtualsBgType }
                        : {}),
                      ...(payload.casinoGameImages !== undefined
                        ? { casinoGameImages: payload.casinoGameImages }
                        : {}),
                      ...(payload.megaJackpotPrize !== undefined
                        ? { megaJackpotPrize: payload.megaJackpotPrize }
                        : {}),
                      ...(payload.megaJackpotStake !== undefined
                        ? { megaJackpotStake: payload.megaJackpotStake }
                        : {}),
                      ...(payload.dailyJackpotPrize !== undefined
                        ? { dailyJackpotPrize: payload.dailyJackpotPrize }
                        : {}),
                      ...(payload.dailyJackpotStake !== undefined
                        ? { dailyJackpotStake: payload.dailyJackpotStake }
                        : {}),
                    }))
                  }
                  onBroadcastNotification={async (payload) => {
                    if (!firebaseUser || !isAdmin) {
                      return { ok: false, error: 'Administrator sign-in required.' };
                    }
                    try {
                      const token = await firebaseUser.getIdToken();
                      const res = await fetch('/api/admin/notifications/broadcast', {
                        method: 'POST',
                        headers: {
                          'Content-Type': 'application/json',
                          Authorization: `Bearer ${token}`,
                        },
                        body: JSON.stringify(payload),
                      });
                      const json = await safeParseJson<{
                        ok?: boolean;
                        deliveredClients?: number;
                        pushSent?: number;
                        emailSent?: number;
                        emailConfigured?: boolean;
                        error?: string;
                      }>(res);
                      if (!res.ok || !json?.ok) {
                        return { ok: false, error: json?.error || 'Could not send notification.' };
                      }
                      return {
                        ok: true,
                        deliveredClients: json.deliveredClients,
                        pushSent: json.pushSent,
                        emailSent: json.emailSent,
                        emailConfigured: json.emailConfigured,
                      };
                    } catch {
                      return { ok: false, error: 'Network error sending notification.' };
                    }
                  }}
                  onAddSlide={(payload) => {
                    const cleanImg = payload.imageUrl.trim();
                    if (!cleanImg) {
                      return Promise.resolve({ ok: false, error: 'Provide a slide image or video URL.' });
                    }
                    const newSlide = {
                      id: makeDocId('slide'),
                      kicker: payload.kicker.trim().slice(0, 40) || 'Featured',
                      title: payload.title.trim().slice(0, 100),
                      subtitle: payload.subtitle.trim().slice(0, 180),
                      imageUrl: cleanImg,
                      mediaType: payload.mediaType || 'image',
                      ctaLabel: payload.ctaLabel.trim().slice(0, 30) || 'Play Now',
                      target: payload.target || 'sports',
                      active: true,
                      createdAtIso: new Date().toISOString(),
                    };
                    return persistSiteConfigToFirestore((cur) => ({
                      ...cur,
                      slides: [newSlide, ...cur.slides].slice(0, 20),
                    }));
                  }}
                  onToggleSlide={(id, active) =>
                    persistSiteConfigToFirestore((cur) => ({
                      ...cur,
                      slides: cur.slides.map((s) => (s.id === id ? { ...s, active } : s)),
                    }))
                  }
                  onDeleteSlide={(id) =>
                    persistSiteConfigToFirestore((cur) => ({
                      ...cur,
                      slides: cur.slides.filter((s) => s.id !== id),
                    }))
                  }
                  onAddAdvert={(payload) => {
                    const cleanImg = payload.imageUrl.trim();
                    if (!cleanImg) {
                      return Promise.resolve({ ok: false, error: 'Provide an advert image or video URL.' });
                    }
                    const newAdv = {
                      id: makeDocId('adv'),
                      badge: payload.badge.trim().slice(0, 30) || 'Promo',
                      title: payload.title.trim().slice(0, 90),
                      subtitle: payload.subtitle.trim().slice(0, 160),
                      imageUrl: cleanImg,
                      mediaType: payload.mediaType || 'image',
                      ctaLabel: payload.ctaLabel.trim().slice(0, 30) || 'Play Now',
                      target: payload.target || 'sports',
                      active: true,
                      createdAtIso: new Date().toISOString(),
                    };
                    return persistSiteConfigToFirestore((cur) => ({
                      ...cur,
                      adverts: [newAdv, ...cur.adverts].slice(0, 24),
                    }));
                  }}
                  onToggleAdvert={(id, active) =>
                    persistSiteConfigToFirestore((cur) => ({
                      ...cur,
                      adverts: cur.adverts.map((a) => (a.id === id ? { ...a, active } : a)),
                    }))
                  }
                  onDeleteAdvert={(id) =>
                    persistSiteConfigToFirestore((cur) => ({
                      ...cur,
                      adverts: cur.adverts.filter((a) => a.id !== id),
                    }))
                  }
                  onAddFlashAdvert={(payload) => {
                    const newFlash: FlashAdvertPoster = {
                      id: makeDocId('flash'),
                      title: payload.title.trim().slice(0, 90),
                      message: payload.message.trim().slice(0, 200),
                      imageUrl: payload.imageUrl.trim(),
                      ...(payload.mediaType ? { mediaType: payload.mediaType } : {}),
                      ctaLabel: payload.ctaLabel.trim().slice(0, 30) || 'Check Offer',
                      target: payload.target || 'jackpots',
                      durationSeconds: Math.max(3, Math.min(30, Number(payload.durationSeconds) || 3)),
                      repeatSeconds: Math.max(15, Math.min(86400, Number(payload.repeatSeconds) || 18000)),
                      active: true,
                      createdAtIso: new Date().toISOString(),
                    };
                    return persistSiteConfigToFirestore((cur) => ({
                      ...cur,
                      flashAdverts: [newFlash, ...cur.flashAdverts].slice(0, 15),
                    }));
                  }}
                  onToggleFlashAdvert={(id, active) =>
                    persistSiteConfigToFirestore((cur) => ({
                      ...cur,
                      flashAdverts: cur.flashAdverts.map((f) => (f.id === id ? { ...f, active } : f)),
                    }))
                  }
                  onDeleteFlashAdvert={(id) =>
                    persistSiteConfigToFirestore((cur) => ({
                      ...cur,
                      flashAdverts: cur.flashAdverts.filter((f) => f.id !== id),
                    }))
                  }
                  onPreviewFlash={(flash) => setForcedFlash(flash)}
                  onSaveIntegrations={async (payload) => {
                    if (!firebaseUser || !isAdmin) {
                      return { ok: false, error: 'Administrator sign-in required.' };
                    }
                    const saveDirectToFirestoreFallback = async (): Promise<{
                      ok: boolean;
                      error?: string;
                      message?: string;
                    }> => {
                      const isMasked = (val?: string) => !val || /^[*•\s]+$/.test(val);
                      const mergeGw = (
                        id: PaymentProviderId,
                        incoming?: Partial<PaymentGatewayConfig>
                      ): PaymentGatewayConfig => {
                        const base = DEFAULT_ADMIN_INTEGRATIONS.payment.gateways[id];
                        const existing = adminIntegrations.payment.gateways[id] || base;
                        const inc = incoming || {};
                        return {
                          ...base,
                          ...existing,
                          ...inc,
                          provider: id,
                          apiKey: isMasked(inc.apiKey) ? existing.apiKey : inc.apiKey || '',
                          secretKey: isMasked(inc.secretKey) ? existing.secretKey : inc.secretKey || '',
                          webhookSecret: isMasked(inc.webhookSecret)
                            ? existing.webhookSecret
                            : inc.webhookSecret || '',
                          passkey: isMasked(inc.passkey) ? existing.passkey : inc.passkey || '',
                          securityCredential: isMasked(inc.securityCredential)
                            ? existing.securityCredential
                            : inc.securityCredential || '',
                        };
                      };
                      const nowIso = payload.updatedAtIso || new Date().toISOString();
                      const mergedIntegrations: AdminApiIntegrations = {
                        payment: {
                          primaryProvider:
                            payload.payment?.primaryProvider ||
                            adminIntegrations.payment.primaryProvider ||
                            'sasapay',
                          gateways: {
                            sasapay: mergeGw('sasapay', payload.payment?.gateways?.sasapay),
                            astropay: mergeGw('astropay', payload.payment?.gateways?.astropay),
                            paystack: mergeGw('paystack', payload.payment?.gateways?.paystack),
                            daraja: mergeGw('daraja', payload.payment?.gateways?.daraja),
                            custom: mergeGw('custom', payload.payment?.gateways?.custom),
                          },
                        },
                        sports: {
                          ...DEFAULT_ADMIN_INTEGRATIONS.sports,
                          ...adminIntegrations.sports,
                          ...(payload.sports || {}),
                          apiKey: isMasked(payload.sports?.apiKey)
                            ? adminIntegrations.sports.apiKey
                            : payload.sports?.apiKey || '',
                        },
                        updatedAtIso: nowIso,
                      };
                      const activeGateways: PublicGatewayOption[] = Object.values(
                        mergedIntegrations.payment.gateways
                      )
                        .filter((gw) => gw && gw.enabled)
                        .map((gw) => {
                          const hasCreds = Boolean(
                            gw.apiKey || gw.merchantCode || gw.secretKey || gw.baseUrl
                          );
                          return {
                            id: gw.provider,
                            label: gw.label || gw.provider,
                            allowDeposit: Boolean(gw.allowDeposit),
                            allowWithdraw: Boolean(gw.allowWithdraw),
                            depositConfigured: Boolean(gw.allowDeposit && hasCreds),
                            withdrawConfigured: Boolean(gw.allowWithdraw && hasCreds),
                          };
                        });
                      const effectiveStatus = {
                        paymentConfigured: activeGateways.some((g) => g.depositConfigured),
                        withdrawConfigured: activeGateways.some((g) => g.withdrawConfigured),
                        webhookConfigured: Object.values(mergedIntegrations.payment.gateways).some(
                          (g) => Boolean(g.enabled && (g.callbackUrl || g.ipnUrl || g.webhookSecret))
                        ),
                        sportsKeyConfigured: Boolean(mergedIntegrations.sports.apiKey),
                        activeGateways,
                      };

                      await withTimeoutMs(
                        Promise.all([
                          setDoc(doc(db, 'adminIntegrations', 'config'), {
                            ...mergedIntegrations,
                            updatedAt: serverTimestamp(),
                          }),
                          setDoc(doc(db, 'paymentConfig', 'public'), {
                            primaryProvider: mergedIntegrations.payment.primaryProvider,
                            paymentConfigured: effectiveStatus.paymentConfigured,
                            withdrawConfigured: effectiveStatus.withdrawConfigured,
                            webhookConfigured: effectiveStatus.webhookConfigured,
                            sportsKeyConfigured: effectiveStatus.sportsKeyConfigured,
                            activeGateways: effectiveStatus.activeGateways.slice(0, 16),
                            updatedAtIso: nowIso,
                            updatedAt: serverTimestamp(),
                          }),
                        ]),
                        15_000,
                        'Firestore admin save'
                      );
                      setAdminIntegrations(mergedIntegrations);
                      setIntegrationStatus(effectiveStatus);
                      writeCachedJson(PAYMENT_STATUS_CACHE_KEY, effectiveStatus);
                      return {
                        ok: true,
                        message:
                          'Saved to Firebase Firestore Admin config (no live Node backend connected yet). Save your Node.js Backend URL in the "Backend API Server Connection" card above to activate live payment callbacks & sports proxies.',
                      };
                    };

                    try {
                      const token = await withTimeoutMs(
                        firebaseUser.getIdToken(),
                        8_000,
                        'Auth token'
                      );
                      const res = await fetchWithTimeout(
                        '/api/admin/integrations',
                        {
                          method: 'PUT',
                          headers: {
                            'Content-Type': 'application/json',
                            Authorization: `Bearer ${token}`,
                          },
                          body: JSON.stringify(payload),
                        },
                        12_000
                      );
                      const parsed = await readApiResponse<{
                        ok?: boolean;
                        error?: string;
                        firebaseSaved?: boolean;
                        mirroredCount?: number;
                        integrations?: AdminApiIntegrations;
                        effectiveStatus?: {
                          paymentConfigured: boolean;
                          withdrawConfigured: boolean;
                          webhookConfigured: boolean;
                          sportsKeyConfigured: boolean;
                          activeGateways?: PublicGatewayOption[];
                        };
                      }>(res);
                      const json = parsed.data;
                      if (!res.ok || !json?.ok || !json.integrations) {
                        const staticHtml404 =
                          parsed.data === null &&
                          (res.status === 404 || !isExternalApiConfigured());
                        if (staticHtml404) {
                          return await saveDirectToFirestoreFallback();
                        }
                        return {
                          ok: false,
                          error: json?.error || parsed.errorText || 'Could not save API settings.',
                        };
                      }
                      setAdminIntegrations(json.integrations);
                      if (json.effectiveStatus) {
                        setIntegrationStatus(json.effectiveStatus);
                        writeCachedJson(PAYMENT_STATUS_CACHE_KEY, json.effectiveStatus);
                        setDoc(doc(db, 'paymentConfig', 'public'), {
                          primaryProvider: json.integrations.payment.primaryProvider,
                          paymentConfigured: Boolean(json.effectiveStatus.paymentConfigured),
                          withdrawConfigured: Boolean(json.effectiveStatus.withdrawConfigured),
                          webhookConfigured: Boolean(json.effectiveStatus.webhookConfigured),
                          sportsKeyConfigured: Boolean(json.effectiveStatus.sportsKeyConfigured),
                          activeGateways: Array.isArray(json.effectiveStatus.activeGateways)
                            ? json.effectiveStatus.activeGateways.slice(0, 16)
                            : [],
                          updatedAtIso: json.integrations.updatedAtIso || new Date().toISOString(),
                          updatedAt: serverTimestamp(),
                        }).catch(() => {});
                      }
                      if (typeof BroadcastChannel !== 'undefined') {
                        try {
                          const bc = new BroadcastChannel('swaribet_sync_v1');
                          bc.postMessage({ type: 'integrations' });
                          bc.close();
                        } catch {
                          // Ignore BroadcastChannel unavailability
                        }
                      }
                      void fetchLiveMatches();
                      const writeClientIntegrations = () =>
                        setDoc(doc(db, 'adminIntegrations', 'config'), {
                          ...json.integrations,
                          updatedAt: serverTimestamp(),
                        });
                      const syncClientBackup = () =>
                        withTimeoutMs(writeClientIntegrations(), 15_000, 'Firestore backup');
                      // If the server already saved authoritatively to Firebase, return immediately
                      // and mirror from client non-blockingly so slow client Firestore never hangs saves.
                      if (json.firebaseSaved) {
                        void syncClientBackup().catch(() => {});
                        return { ok: true };
                      }
                      try {
                        await syncClientBackup();
                        return { ok: true };
                      } catch (fsErr) {
                        const errMsg =
                          fsErr instanceof Error && fsErr.message
                            ? fsErr.message
                            : 'Cloud backup unavailable.';
                        const isTimeoutOrOffline =
                          /timed out|offline|unavailable|network|deadline/i.test(errMsg) ||
                          isFirestoreOfflineError(fsErr);
                        if (isTimeoutOrOffline) {
                          // Server already saved and activated these settings; keep syncing to Firestore in the background.
                          void writeClientIntegrations().catch(() => {});
                          return { ok: true };
                        }
                        return {
                          ok: false,
                          error: `Settings saved on server, but Firestore rules rejected the backup (${errMsg}). Make sure you are signed in with a verified admin account.`,
                        };
                      }
                    } catch (saveErr) {
                      if (!isExternalApiConfigured()) {
                        try {
                          return await saveDirectToFirestoreFallback();
                        } catch (fbErr) {
                          return {
                            ok: false,
                            error:
                              fbErr instanceof Error && fbErr.message
                                ? fbErr.message
                                : 'Could not save API settings to Firestore.',
                          };
                        }
                      }
                      return {
                        ok: false,
                        error:
                          saveErr instanceof Error && saveErr.message
                            ? saveErr.message
                            : 'Could not save API settings.',
                      };
                    }
                  }}
                  onTestPaymentApi={async (pay: PaymentGatewayConfig) => {
                    if (!firebaseUser || !isAdmin) {
                      return { ok: false, error: 'Administrator sign-in required.' };
                    }
                    try {
                      const token = await firebaseUser.getIdToken();
                      const res = await fetch('/api/admin/integrations/test-payment', {
                        method: 'POST',
                        headers: {
                          'Content-Type': 'application/json',
                          Authorization: `Bearer ${token}`,
                        },
                        body: JSON.stringify(pay),
                      });
                      const parsed = await readApiResponse<{
                        ok?: boolean;
                        message?: string;
                        error?: string;
                        detectedEnvironment?: 'sandbox' | 'production';
                        detectedBaseUrl?: string;
                        outboundIp?: string;
                      }>(res);
                      const json = parsed.data;
                      return {
                        ok: Boolean(res.ok && json?.ok),
                        message: json?.message,
                        error: json?.error || (!res.ok ? parsed.errorText : undefined),
                        detectedEnvironment: json?.detectedEnvironment,
                        detectedBaseUrl: json?.detectedBaseUrl,
                        outboundIp: json?.outboundIp,
                      };
                    } catch {
                      return { ok: false, error: 'Payment API connection test failed.' };
                    }
                  }}
                  onTestSportsApi={async (sprt: SportsApiIntegration) => {
                    if (!firebaseUser || !isAdmin) {
                      return { ok: false, error: 'Administrator sign-in required.' };
                    }
                    try {
                      const token = await firebaseUser.getIdToken();
                      const res = await fetch(buildApiUrl('/api/admin/integrations/test-sports'), {
                        method: 'POST',
                        headers: {
                          'Content-Type': 'application/json',
                          Authorization: `Bearer ${token}`,
                        },
                        body: JSON.stringify(sprt),
                      });
                      const json = await safeParseJson<{
                        ok?: boolean;
                        message?: string;
                        error?: string;
                      }>(res);
                      return {
                        ok: Boolean(res.ok && json?.ok),
                        message: json?.message,
                        error: json?.error,
                      };
                    } catch {
                      return { ok: false, error: 'Sports API connection test failed.' };
                    }
                  }}
                  onSaveUploads={handleSaveAdminUploadEntries}
                />
              </Suspense>
            ) : (
              <div className="max-w-md mx-auto my-8 rounded-2xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-6 text-center flex flex-col items-center gap-3 shadow-xl">
                <ShieldCheck className="w-8 h-8 text-[#FFB020]" />
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Admin Studio Access
                </h2>
                <p className="text-xs text-slate-500 dark:text-[#AAB6C8]">
                  Only Google Sign-In with amivoncompanyltd@gmail.com is authorized to access Admin Studio.
                </p>
                <button
                  type="button"
                  onClick={() => navigateTo('login', null)}
                  className="sb-btn-lime px-4 py-2.5 rounded-xl text-xs cursor-pointer"
                >
                  Sign In with Google
                </button>
              </div>
            )
          )}

          {activeSection === 'casino' && activeCasinoGame && (
            activeCasinoGame.engine === 'crash' ? (
              <Suspense fallback={null}>
                <CrashGameArena
                  game={activeCasinoGame}
                  customImageUrl={siteConfig.casinoGameImages?.[activeCasinoGame.id]}
                  balance={balance}
                  isLoggedIn={isLoggedIn}
                  walletLedger={walletLedger}
                  onWalletDelta={applyWalletDelta}
                  onSelectGame={(peer) => navigateTo(peer.isFlagshipAviator ? 'aviator' : 'casino', peer)}
                  onBackToCasino={() => navigateTo('casino', null)}
                  onOpenWallet={() => (isLoggedIn ? openWalletModal('deposit') : navigateTo('login', null))}
                />
              </Suspense>
            ) : (
              <Suspense fallback={null}>
                <CasinoGamePlayView
                  game={activeCasinoGame}
                  userId={firebaseUser?.uid || null}
                  customImageUrl={siteConfig.casinoGameImages?.[activeCasinoGame.id]}
                  balance={balance}
                  isLoggedIn={isLoggedIn}
                  walletLedger={walletLedger}
                  onWalletDelta={applyWalletDelta}
                  onBackToCasino={() => navigateTo('casino', null)}
                  onOpenWallet={() => (isLoggedIn ? openWalletModal('deposit') : navigateTo('login', null))}
                  onLogin={() => navigateTo('login', null)}
                  onOpenSupport={(topic) => setSupportTopic(topic)}
                />
              </Suspense>
            )
          )}

          {activeSection === 'casino' && !activeCasinoGame && (
            <Suspense fallback={null}>
              <CasinoView
                onLogin={() => navigateTo('login', null)}
                onSelectGame={(selectedGame) =>
                  navigateTo(selectedGame.isFlagshipAviator ? 'aviator' : 'casino', selectedGame)
                }
                phoneNumber={phoneNumber}
                displayName={firebaseUser?.displayName || profile?.displayName}
                userEmail={firebaseUser?.email || profile?.email}
                balance={balance}
                isLoggedIn={isLoggedIn}
                heroBgUrl={siteConfig.casinoBgUrl}
                heroBgType={siteConfig.casinoBgType}
                casinoGameImages={siteConfig.casinoGameImages}
                onWalletDelta={applyWalletDelta}
                onOpenWallet={() => (isLoggedIn ? openWalletModal('deposit') : navigateTo('login', null))}
                onSavePhone={(nextPhone) => handleUpdateProfile(nextPhone, dailyLimit)}
                onOpenSupport={(topic) => setSupportTopic(topic)}
              />
            </Suspense>
          )}
        </div>

        {/* Desktop & Laptop Sticky Bet Slip */}
        {showBetSlipSidebar && (
          <aside className="hidden lg:block w-72 xl:w-80 shrink-0 sticky top-20">
            <BetSlipPanel
              selections={selections}
              placedBets={placedBets}
              evaluations={betEvaluations}
              evaluatingBets={evaluatingBets}
              balance={balance}
              isLoggedIn={isLoggedIn}
              matches={matches}
              onRemoveSelection={(id) =>
                setSelections((prev) => prev.filter((s) => s.id !== id))
              }
              onClearSlip={() => setSelections([])}
              onLoadSharedSlip={(loaded) => {
                setSelections(loaded);
                setSlipTab('slip');
              }}
              onPlaceBet={handlePlaceBet}
              onCashOutBet={handleCashOutBet}
              onRefreshResults={() => void refreshBetEvaluations()}
              activeTab={slipTab}
              onTabChange={setSlipTab}
            />
          </aside>
        )}
      </main>

      {/* Non-intrusive Google AdSense Safe Zone (never overlaps games, slip, or betting controls) */}
      {activeSection !== 'admin' &&
        activeSection !== 'aviator' &&
        activeSection !== 'login' &&
        activeSection !== 'register' && (
          <AdSenseZone
            primarySlotId={import.meta.env.VITE_ADSENSE_SLOT_PRIMARY || undefined}
            secondarySlotId={import.meta.env.VITE_ADSENSE_SLOT_SECONDARY || undefined}
          />
        )}

      {/* Clean Regulatory Footer */}
      <Footer
        siteName={siteConfig.siteName}
        logoUrl={siteConfig.logoUrl}
        appLogoUrl={siteConfig.appLogoUrl}
        brandVersion={siteConfig.updatedAtIso}
        onOpenSupport={(topic) => setSupportTopic(topic)}
      />

      {/* PWA Offline Mode Toast */}
      <OfflineIndicator />
      <PWAAutoInstallBanner
        siteName={siteConfig.siteName}
        logoUrl={siteConfig.logoUrl}
        appLogoUrl={siteConfig.appLogoUrl}
        brandVersion={siteConfig.updatedAtIso}
        openingAnimationUrl={siteConfig.openingAnimationUrl}
      />

      {/* Timed Flash Adverts & 24/7 Support Overlay */}
      <FlashAdvertOverlay
        flashAdverts={siteConfig.flashAdverts}
        forcedFlash={forcedFlash}
        triggerKey={flashTriggerKey}
        onClearForced={() => setForcedFlash(null)}
        onNavigate={(sec) => navigateTo(sec, null)}
        onOpenGame={(g) => navigateTo(g.isFlagshipAviator ? 'aviator' : 'casino', g)}
        onOpenSupport={(topic) => setSupportTopic(topic)}
      />

      {/* Notification Permission Opt-In Gate (respects browser permission rules) */}
      <NotificationOptInPrompt
        firebaseUser={firebaseUser}
        siteName={siteConfig.siteName}
        logoUrl={siteConfig.logoUrl}
        appLogoUrl={siteConfig.appLogoUrl}
        brandVersion={siteConfig.updatedAtIso}
        activeSection={activeSection}
        onPermissionChange={setNotificationsEnabled}
      />

      {/* Overscreen Notification Toast Banner (supports pure text alerts & queued Sports/Casino popups) */}
      <OverscreenNotificationToast
        toast={liveToastNotif}
        iconUrl={resolvedAppIcon}
        onDismiss={dismissLiveToast}
        onViewMessage={(item) => {
          dismissLiveToast();
          const target = String(item.url || '').trim();
          if (target && target !== '/') {
            navigateFromNotificationUrl(target);
          } else {
            openMessagesInbox();
          }
        }}
      />

      {/* Saved Messages open as a full dedicated tab/page (/messages) */}

      {/* Mobile 5-Slot Sticky Bottom Navigation (Home | Casino | Slip | Live | My Bets) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 h-14 border-t border-slate-200 dark:border-[#30445F] bg-white/95 dark:bg-[#071426]/95 backdrop-blur-md grid grid-cols-5 items-center text-[11px] font-medium"
      >
        <button
          type="button"
          onClick={() => navigateTo('sports', null)}
          className={`flex flex-col items-center justify-center gap-0.5 h-full cursor-pointer ${
            activeSection === 'sports'
              ? 'text-[#A3F500] font-semibold'
              : 'text-slate-500 dark:text-[#AAB6C8]'
          }`}
        >
          <Home className="w-4 h-4" />
          <span>Home</span>
        </button>

        <button
          type="button"
          onClick={() => navigateTo('casino', null)}
          className={`flex flex-col items-center justify-center gap-0.5 h-full cursor-pointer ${
            activeSection === 'casino' || activeSection === 'aviator'
              ? 'text-[#A3F500] font-semibold'
              : 'text-slate-500 dark:text-[#AAB6C8]'
          }`}
        >
          <Gamepad2 className="w-4 h-4" />
          <span>Casino</span>
        </button>

        <div className="flex items-center justify-center">
          <button
            type="button"
            onClick={() => {
              setSlipTab('slip');
              setMobileSlipOpen(true);
            }}
            aria-label="Open bet slip"
            className="sb-btn-lime relative w-12 h-12 -mt-4 rounded-2xl shadow-lg flex items-center justify-center cursor-pointer border-2 border-white dark:border-[#071426]"
          >
            <Receipt className="w-5 h-5" />
            <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-slate-900 dark:bg-white text-white dark:text-[#071426] font-mono text-[10px] font-bold flex items-center justify-center tabular-nums">
              {selections.length}
            </span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => navigateTo('live', null)}
          className={`relative flex flex-col items-center justify-center gap-0.5 h-full cursor-pointer ${
            activeSection === 'live'
              ? 'text-[#A3F500] font-semibold'
              : 'text-slate-500 dark:text-[#AAB6C8]'
          }`}
        >
          <div className="relative">
            <PlayCircle className="w-4 h-4" />
            {liveCount > 0 && (
              <span className="absolute -top-1.5 -right-3 min-w-[16px] h-4 px-1 rounded-full bg-[#EF4444] text-white font-mono text-[9px] font-bold flex items-center justify-center tabular-nums">
                {liveCount}
              </span>
            )}
          </div>
          <span>Live</span>
        </button>

        <button
          type="button"
          onClick={() => navigateTo('mybets', null)}
          className={`flex flex-col items-center justify-center gap-0.5 h-full cursor-pointer ${
            activeSection === 'mybets'
              ? 'text-[#A3F500] font-semibold'
              : 'text-slate-500 dark:text-[#AAB6C8]'
          }`}
        >
          <Receipt className="w-4 h-4" />
          <span>My Bets</span>
        </button>
      </nav>

      {/* Mobile Slide-Out Menu Drawer */}
      {mobileMenuOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Mobile menu"
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex"
        >
          <div className="w-72 max-w-[85vw] h-full bg-white dark:bg-[#101F33] border-r border-slate-200 dark:border-[#30445F] flex flex-col justify-between overflow-y-auto">
            <div>
              <div className="px-4 h-14 border-b border-slate-200 dark:border-[#30445F] flex items-center justify-between">
                <div className="flex items-center gap-2 min-w-0">
                  {(siteConfig.logoUrl || siteConfig.appLogoUrl) && !mobileMenuLogoFailed ? (
                    <img
                      src={withAssetVersion(
                        siteConfig.logoUrl || siteConfig.appLogoUrl,
                        siteConfig.updatedAtIso
                      )}
                      alt={siteConfig.siteName || 'SwariBet'}
                      decoding="sync"
                      onError={() => setMobileMenuLogoFailed(true)}
                      className="h-7 w-7 rounded-lg object-contain shrink-0"
                    />
                  ) : mobileMenuLogoFailed ? (
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#EF4444]/15 text-[#EF4444] border border-[#EF4444]/30 shrink-0">
                      Logo err
                    </span>
                  ) : null}
                  <span className="text-lg font-extrabold font-display text-slate-900 dark:text-white truncate">
                    {!siteConfig.siteName || siteConfig.siteName.toLowerCase() === 'swaribet' ? (
                      <>
                        Swari<span className="text-emerald-600 dark:text-[#A3F500]">Bet</span>
                      </>
                    ) : (
                      siteConfig.siteName
                    )}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close menu"
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-[#AAB6C8] hover:bg-slate-100 dark:hover:bg-[#172A42] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-3 flex flex-col gap-1">
                {(
                  [
                    { id: 'sports', label: 'Sportsbook & Prematch', icon: Trophy },
                    { id: 'live', label: `Live Games (${liveCount})`, icon: Tv },
                    { id: 'jackpots', label: 'Mega & Daily Jackpots', icon: Trophy },
                    { id: 'aviator', label: 'Aviator Crash', icon: Flame },
                    { id: 'virtual', label: 'Virtual Football', icon: Zap },
                    { id: 'casino', label: 'Casino & Slots', icon: Flame },
                    { id: 'mybets', label: `My Bets (${placedBets.length})`, icon: Receipt },
                    { id: 'messages', label: `Messages${unreadNotifCount > 0 ? ` (${unreadNotifCount})` : ''}`, icon: MessageSquare },
                    { id: 'profile', label: isLoggedIn ? 'Profile & M-Pesa Wallet' : 'Account Sign In', icon: User },
                    ...(isAdmin
                      ? [{ id: 'admin', label: 'Admin Studio CMS', icon: ShieldCheck } as const]
                      : []),
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  const active = activeSection === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        if (item.id === 'aviator') {
                          const aviator =
                            CASINO_GAMES.find((g) => g.id === 'aviator') || CASINO_GAMES[0];
                          navigateTo('aviator', aviator);
                        } else if (item.id === 'profile' && !isLoggedIn) {
                          navigateTo('login', null);
                        } else {
                          navigateTo(item.id, null);
                        }
                      }}
                      className={`w-full min-h-[44px] px-3 rounded-lg flex items-center gap-3 text-sm font-medium cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#A3F500]/15 text-[#A3F500] border border-[#A3F500]/30 font-semibold'
                          : 'text-slate-700 dark:text-[#AAB6C8] hover:bg-slate-100 dark:hover:bg-[#172A42] dark:hover:text-white'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
                <div className="pt-1">
                  <PWAInstallButton
                    variant="sidebar"
                    siteName={siteConfig.siteName}
                    logoUrl={siteConfig.logoUrl}
                    appLogoUrl={siteConfig.appLogoUrl}
                    brandVersion={siteConfig.updatedAtIso}
                    openingAnimationUrl={siteConfig.openingAnimationUrl}
                  />
                </div>
              </div>

              <div className="px-4 py-3 border-t border-slate-200 dark:border-[#30445F] flex flex-col gap-2">
                <button
                  type="button"
                  onClick={handleToggleTheme}
                  className="w-full min-h-[44px] px-3 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#14243A] flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-white cursor-pointer"
                >
                  <span>Display Theme</span>
                  <span className="inline-flex items-center gap-1.5">
                    {darkMode ? <Sun className="w-4 h-4 text-[#FFB020]" /> : <Moon className="w-4 h-4" />}
                    {darkMode ? 'Dark' : 'Light'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setSupportTopic('responsible');
                  }}
                  className="w-full min-h-[44px] px-3 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#14243A] flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-white cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4 text-[#22C55E]" />
                  <span>Responsible Gaming &amp; Support</span>
                </button>
              </div>
            </div>

            <div className="p-4 border-t border-slate-200 dark:border-[#30445F]">
              {isLoggedIn ? (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    void handleLogout();
                  }}
                  className="w-full min-h-[44px] rounded-xl border border-[#EF4444]/40 text-[#EF4444] hover:bg-[#EF4444]/10 text-xs font-semibold cursor-pointer"
                >
                  Sign Out
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    navigateTo('login', null);
                  }}
                  className="sb-btn-lime w-full min-h-[44px] rounded-xl text-xs cursor-pointer"
                >
                  Account Sign In
                </button>
              )}
            </div>
          </div>
          <button
            type="button"
            aria-label="Close navigation menu overlay"
            onClick={() => setMobileMenuOpen(false)}
            className="flex-1 cursor-pointer"
          />
        </div>
      )}

      {/* Mobile / Tablet Bet Slip Drawer */}
      {mobileSlipOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Bet Slip"
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div className="w-full sm:max-w-md max-h-[88vh] flex flex-col bg-white dark:bg-[#101F33] border border-slate-200 dark:border-[#30445F] rounded-t-2xl sm:rounded-2xl overflow-hidden shadow-2xl">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-[#30445F] flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <Wallet className="w-4 h-4 text-[#A3F500]" />
                <span>SwariBet Ticket</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileSlipOpen(false)}
                aria-label="Close bet slip"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-[#AAB6C8] hover:bg-slate-100 dark:hover:bg-[#172A42] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="overflow-y-auto flex-1">
              <BetSlipPanel
                selections={selections}
                placedBets={placedBets}
                evaluations={betEvaluations}
                evaluatingBets={evaluatingBets}
                balance={balance}
                isLoggedIn={isLoggedIn}
                matches={matches}
                onRemoveSelection={(id) =>
                  setSelections((prev) => prev.filter((s) => s.id !== id))
                }
                onClearSlip={() => setSelections([])}
                onLoadSharedSlip={(loaded) => {
                  setSelections(loaded);
                  setSlipTab('slip');
                }}
                onPlaceBet={handlePlaceBet}
                onCashOutBet={handleCashOutBet}
                onRefreshResults={() => void refreshBetEvaluations()}
                activeTab={slipTab}
                onTabChange={setSlipTab}
              />
            </div>
          </div>
        </div>
      )}

      {/* Global Wallet & Admin Deposit Accounts Modal */}
      <WalletModal
        isOpen={walletOpen}
        initialTab={walletInitialTab}
        onClose={() => setWalletOpen(false)}
        siteName={siteConfig.siteName}
        logoUrl={siteConfig.logoUrl}
        appLogoUrl={siteConfig.appLogoUrl}
        brandVersion={siteConfig.updatedAtIso}
        balance={balance}
        realBalance={realBalance}
        fakeBalance={fakeBalance}
        phoneNumber={phoneNumber}
        countryCode={countryCode}
        userEmail={formatDisplayEmail(firebaseUser?.email || profile?.email)}
        isLoggedIn={isLoggedIn}
        welcomeBonusAvailable={welcomeBonusAvailable}
        welcomeBonusStatus={welcomeBonusStatus}
        paymentConfigured={integrationStatus.paymentConfigured}
        withdrawConfigured={integrationStatus.withdrawConfigured}
        activeGateways={integrationStatus.activeGateways || []}
        depositAccounts={depositAccounts}
        transactions={displayTransactions}
        onChangeCountry={(nextCc) => {
          const norm = getCountryOption(nextCc).code;
          setCountryCode(norm);
          if (firebaseUser) saveLocalCountry(firebaseUser.uid, norm);
          void fetchDepositAccounts(norm);
        }}
        onManualDepositSubmitted={() => void syncApprovedManualDeposits()}
        onOpenCasino={() => {
          setWalletOpen(false);
          navigateTo('casino', null);
        }}
        onDeposit={handleMpesaDeposit}
        onVerifyMpesaCode={handleVerifyMpesaCode}
        onWithdraw={handleMpesaWithdraw}
        onLogin={() => {
          setWalletOpen(false);
          navigateTo('login', null);
        }}
        onLogout={handleLogout}
        onOpenSupport={() => {
          setWalletOpen(false);
          setSupportTopic('chat');
        }}
      />

      {/* Support, Live Chat & Legal Modal */}
      <SupportModal
        topic={supportTopic}
        onClose={() => setSupportTopic(null)}
        onCloseAccount={handleCloseAccount}
        onOpenLogin={() => navigateTo('login', null)}
        isLoggedIn={isLoggedIn}
        userId={firebaseUser?.uid}
        displayName={firebaseUser?.displayName || profile?.displayName}
        phoneNumber={phoneNumber}
        siteName={siteConfig.siteName}
        logoUrl={siteConfig.logoUrl}
        appLogoUrl={siteConfig.appLogoUrl}
        openingAnimationUrl={siteConfig.openingAnimationUrl}
      />

      {/* Shared Poster Link Preview Modal (?poster=ID) */}
      {sharedPoster && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Shared Promotion Poster"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-2xl overflow-hidden bg-[#101F33] border border-[#30445F] shadow-2xl">
            <div className="relative w-full max-h-[300px] bg-[#071426] flex items-center justify-center overflow-hidden">
              {sharedPoster.mediaType === 'video' ||
              sharedPoster.imageUrl.includes('/adaptive_video') ||
              /\.(mp4|webm|mov|m3u8)(\?|$)/i.test(sharedPoster.imageUrl) ? (
                <video
                  src={sharedPoster.imageUrl}
                  controls
                  autoPlay
                  muted
                  loop
                  playsInline
                  className="relative z-10 w-full max-h-[300px] min-h-[180px] object-contain"
                />
              ) : (
                <>
                  <img
                    src={sharedPoster.imageUrl}
                    alt=""
                    aria-hidden="true"
                    className="absolute inset-0 w-full h-full object-cover blur-xl opacity-35 scale-110 pointer-events-none"
                  />
                  <img
                    src={sharedPoster.imageUrl}
                    alt={sharedPoster.title}
                    className="relative z-10 w-full max-h-[300px] object-contain"
                  />
                </>
              )}
              <button
                type="button"
                onClick={clearSharedPoster}
                aria-label="Close shared poster"
                className="absolute top-3 right-3 w-9 h-9 rounded-full bg-black/60 text-white hover:bg-black/80 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
              <span className="absolute top-3 left-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#FFB020] text-[#071426] text-[10px] font-extrabold uppercase tracking-wider">
                <Sparkles className="w-3 h-3" />
                {sharedPoster.badge}
              </span>
            </div>
            <div className="p-5 flex flex-col gap-3">
              <h3 className="text-lg font-extrabold text-white leading-snug">{sharedPoster.title}</h3>
              {sharedPoster.subtitle && (
                <p className="text-xs text-[#AAB6C8] leading-relaxed">{sharedPoster.subtitle}</p>
              )}
              <div className="pt-2 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const target = sharedPoster.target as NavSection;
                    clearSharedPoster();
                    if (target === 'aviator') {
                      const aviator = CASINO_GAMES.find((g) => g.id === 'aviator') || CASINO_GAMES[0];
                      navigateTo('aviator', aviator);
                    } else {
                      navigateTo(target || 'sports', null);
                    }
                  }}
                  className="sb-btn-lime flex-1 min-h-[44px] rounded-xl text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <span>{sharedPoster.ctaLabel}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={clearSharedPoster}
                  className="min-h-[44px] px-4 rounded-xl border border-[#30445F] text-[#AAB6C8] hover:text-white text-xs font-semibold cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Shared Bet Slip Preview Modal (?slip=CODE) */}
      {sharedSlipPreview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Shared Bet Slip"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-2xl overflow-hidden bg-[#101F33] border border-[#30445F] shadow-2xl flex flex-col max-h-[90vh]">
            <div className="px-4 py-3.5 border-b border-[#30445F] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-[#A3F500]/15 text-[#A3F500] flex items-center justify-center">
                  <Receipt className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-white">
                    Shared Bet Slip · {sharedSlipPreview.code}
                  </h3>
                  <p className="text-[11px] text-[#AAB6C8]">
                    {sharedSlipPreview.selections.length} selection
                    {sharedSlipPreview.selections.length === 1 ? '' : 's'} ready to place
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={clearSharedSlipPreview}
                aria-label="Close shared bet slip"
                className="w-9 h-9 rounded-lg text-[#AAB6C8] hover:text-white hover:bg-[#172A42] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto flex flex-col gap-2.5">
              {sharedSlipPreview.selections.map((sel) => (
                <div
                  key={sel.id}
                  className="rounded-xl border border-[#30445F] bg-[#071426] px-3 py-2.5 flex flex-col gap-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white truncate">{sel.matchLabel}</span>
                    <span className="font-mono text-xs font-extrabold text-[#FFB020] tabular-nums shrink-0">
                      {sel.odds.toFixed(2)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-[#AAB6C8]">
                    <span>
                      {sel.marketLabel}: <strong className="text-[#22C55E]">{sel.pickLabel}</strong>
                    </span>
                    {sel.startTimeLabel && (
                      <span className="inline-flex items-center gap-1 text-[10px]">
                        <Clock className="w-3 h-3" />
                        {sel.startTimeLabel}
                        {sel.endTimeLabel ? ` → ${sel.endTimeLabel}` : ''}
                      </span>
                    )}
                  </div>
                </div>
              ))}

              {(() => {
                const legCount = sharedSlipPreview.selections.length;
                const totalOdds = Number(
                  sharedSlipPreview.selections.reduce((acc, s) => acc * s.odds, 1).toFixed(2)
                );
                const bonusPct =
                  legCount >= 5 ? 0.15 : legCount === 4 ? 0.08 : legCount === 3 ? 0.05 : 0;
                const gross = sharedSlipStake * totalOdds;
                const bonusAmount = Math.round(gross * bonusPct);
                const potentialWin = Math.min(50000000, Math.round(gross + bonusAmount));

                return (
                  <div className="rounded-xl border border-[#30445F] bg-[#14243A] p-3 flex flex-col gap-2.5 mt-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#AAB6C8]">Total Odds</span>
                      <span className="font-mono font-extrabold text-[#FFB020] tabular-nums">
                        {totalOdds.toFixed(2)}x
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <label className="text-xs text-white font-semibold">Stake (KES)</label>
                      <input
                        type="number"
                        min={10}
                        value={sharedSlipStake}
                        onChange={(e) => {
                          setSharedSlipError(null);
                          setSharedSlipStake(Math.max(10, Number(e.target.value) || 10));
                        }}
                        className="w-32 min-h-[38px] px-3 rounded-lg bg-[#071426] border border-[#30445F] text-right font-mono text-sm font-bold text-white focus:outline-none focus:ring-2 focus:ring-[#A3F500]"
                      />
                    </div>
                    <div className="flex items-center justify-between text-xs border-t border-[#30445F] pt-2">
                      <span className="text-white font-semibold">Potential Payout</span>
                      <span className="font-mono text-base font-extrabold text-[#22C55E] tabular-nums">
                        KES {potentialWin.toLocaleString()}
                      </span>
                    </div>

                    {sharedSlipError && (
                      <div className="rounded-lg bg-[#EF4444]/15 border border-[#EF4444]/30 px-3 py-2 text-xs text-[#EF4444] flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>{sharedSlipError}</span>
                      </div>
                    )}

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setSelections(sharedSlipPreview.selections);
                          setSlipTab('slip');
                          clearSharedSlipPreview();
                          setMobileSlipOpen(true);
                        }}
                        className="min-h-[44px] px-3.5 rounded-xl border border-[#30445F] text-white hover:bg-[#172A42] text-xs font-semibold cursor-pointer"
                      >
                        Load into Slip
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (!isLoggedIn) {
                            setSelections(sharedSlipPreview.selections);
                            setSlipTab('slip');
                            clearSharedSlipPreview();
                            navigateTo('login', null);
                            return;
                          }
                          const err = handlePlaceBet(
                            sharedSlipStake,
                            bonusAmount,
                            potentialWin,
                            sharedSlipPreview.selections
                          );
                          if (err) {
                            setSharedSlipError(err);
                            return;
                          }
                          clearSharedSlipPreview();
                          navigateTo('mybets', null);
                        }}
                        className="sb-btn-lime flex-1 min-h-[44px] rounded-xl text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>
                          {isLoggedIn ? `Place Bet · KES ${sharedSlipStake}` : 'Sign In to Place Bet'}
                        </span>
                      </button>
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}
      {sessionClosedNotice && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-[#FFB020]/40 bg-[#101F33] p-5 text-white shadow-2xl flex flex-col gap-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 text-[#FFB020] font-extrabold text-sm">
                <AlertCircle className="w-5 h-5 shrink-0" />
                <span>Session Closed</span>
              </div>
              <button
                type="button"
                onClick={() => setSessionClosedNotice(null)}
                aria-label="Close notice"
                className="text-[#AAB6C8] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#AAB6C8] leading-relaxed">{sessionClosedNotice}</p>
            <button
              type="button"
              onClick={() => {
                setSessionClosedNotice(null);
                if (!firebaseUser) navigateTo('login', null);
              }}
              className="sb-btn-lime w-full min-h-[40px] rounded-xl text-xs cursor-pointer"
            >
              {firebaseUser ? 'Got It' : 'Sign In Again'}
            </button>
          </div>
        </div>
      )}
    </div>
    </CrashBetProvider>
  );
}
