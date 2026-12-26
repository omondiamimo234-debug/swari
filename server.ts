import 'dotenv/config';
import { GoogleGenAI } from '@google/genai';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import sharp from 'sharp';
import { fileURLToPath } from 'url';
import { CASINO_GAMES, POPULAR_LEAGUES, SPORTS_CATEGORIES } from './src/data/sportsbookData';
import { COUNTRY_OPTIONS } from './src/utils/phone';
import { ServerCasinoControlEngine } from './serverCasinoEngine';
import {
  applyDemoRoundSettlement,
  getOrCreateDemoWallet,
  getPlayerCasinoHistory,
  loadCasinoGameSettingsFromNeon,
  normalizeDemoPlayerKey,
  recordCasinoHistoryEntry,
  refillDemoWallet,
  syncCasinoGameSettingsToNeon,
} from './serverCasinoNeon';
import {
  SasaPayChannelId,
  FinancialAuditLogEntry,
  SasaPayStatusQueryParsed,
  SasaPayVerificationChecks,
  SasaPayVerificationResult,
  computeDepositFee,
  computeWithdrawalFee,
  createSasaPaySettingsStore,
  evaluateSasaPayPayoutFloat,
  evaluateSasaPayVerification,
  extractSasaPayStatusResult,
  isSasaPayMerchantFloatError,
  normalizeSasaPayPhone,
  parseSasaPayCallbackPayload,
  resolveSasaPayNetworkCode,
  verifySasaPayWebhookSignature,
} from './serverSasaPay';
import {
  SasaPayMerchantBalanceResult,
  resolveSasaPayApiV1Base,
  sharedSasaPayAuthService,
} from './serverSasaPayAuth';
import {
  checkAdminDatabaseAccess,
  creditDepositTransactionAdmin,
  deleteServiceAccountJson,
  diagnoseFirestoreConnections,
  getAdminDbEntries,
  getFirebaseEnvStorageBackend,
  getPrimaryAdminApp,
  getPrimaryAdminDb,
  getPrimaryCredentialSource,
  getPrimaryProjectInfo,
  getPublicFirebaseWebConfig,
  getSecondaryServiceAccountStatus,
  getServiceAccountStatus,
  getStoredFirebaseEnvStatus,
  getStoredFirebaseEnvStatusAsync,
  hydrateFirebaseEnvFromNeon,
  initDualFirebaseAdmin,
  mirrorAdminDocDelete,
  mirrorAdminDocSet,
  readAdminDoc,
  saveFirebaseEnvSettings,
  saveServiceAccountJson,
  testFirebaseConnectivity,
} from './serverFirebaseAdmin';
import {
  PUSH_DOMAIN,
  PUSH_PROJECT_ID,
  PUSH_SENDER_ID,
  getAdminPushOverview,
  getPushConfig,
  listMyPushDevices,
  listRegisteredPushDevices,
  normalizeCategory,
  registerDeviceToken,
  savePushConfig,
  sendPushNotification,
  sendVerifiedBetStatusNotification,
  sendVerifiedDepositNotification,
  setPushIconResolver,
  unregisterDeviceToken,
  updateDevicePreferences,
} from './serverPushService';
import {
  clearGmailCredentials,
  getGmailConfigStatus,
  getGmailCredentials,
  isDeliverablePlayerEmail,
  saveGmailCredentials,
  sendBulkSwariBetEmails,
  sendSwariBetEmail,
} from './serverEmailService';
import {
  clearFreeAiProvider,
  generateFreeAiText,
  getFreeAiStatus,
  saveFreeAiConfig,
  type ConfigurableFreeAiProvider,
  type FreeAiProviderId,
} from './serverFreeAiRouter';
import {
  fetchAllFreeForeverWorldwideFeeds,
  fetchLiveScoreSingleFixture,
  type FreeFeedNormalizedMatch,
} from './serverFreeSportsFeeds';
import {
  getFixtureFromNeonById,
  upsertFixturesToNeon,
  upsertSingleFixtureToNeon,
} from './serverFixturesNeon';
import {
  checkAstroPayDepositStatus,
  initAstroPayCashout,
  initAstroPayDeposit,
  normalizeAstroPayStatus,
  parseAstroPayCallbackPayload,
  resolveAstroPayBaseUrl,
  verifyAstroPayWebhookSignature,
} from './serverAstroPay';
import {
  WalletLedgerEngine,
  fromMinorUnits,
  toMinorUnits,
} from './serverWalletLedger';
import {
  DurableWalletService,
  type DurableLedgerRecord,
  centsToMajor,
  majorToCentsSafe,
  wrapFirestoreAdmin,
} from './serverDurableWallet';
import {
  clearFreeDbProvider,
  getFreeDbPublicStatus,
  mirrorRecordToFreeDbs,
  probeNeonDatabaseHealth,
  saveFreeDbConfig,
  testFreeDbProvider,
  type FreeExternalDbProvider,
} from './serverFreeExternalDb';
import {
  buildFixturesRequestUrl,
  buildLiveMatchesRequestUrl,
  clampFixturesLimit,
  extractRequestOrigin,
  getNairobiDateString,
  normalizeFixturesDate,
  redactUrlForLogs,
  resolveAllowedCorsOrigin,
  resolveSportsApiBaseUrl,
} from './serverSportsUrl';
import {
  OPENFOOTBALL_ATTRIBUTION,
  OPENFOOTBALL_LEAGUES,
  SPORTSCORE_ATTRIBUTION,
  computeStandingsFromOpenFootball,
  fetchOpenFootballFixturesForDate,
  fetchOpenFootballSeasonDataset,
  fetchSportScoreCachedHtml,
  fetchSportScoreFixturesByDate,
  getSportScoreQuotaStatus,
  resolveOpenFootballSeasonsForDate,
} from './serverOpenFootballAndSportScore';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface CachedEntry<T> {
  expiresAt: number;
  data: T;
}

const cache = new Map<string, CachedEntry<unknown>>();

// ---------------------------------------------------------------------------
// Firebase Auth JWT Verification (Zero-dependency RS256 verification via Google x509 certs)
// ---------------------------------------------------------------------------
function loadFirebaseConfig(): { projectId: string; firestoreDatabaseId: string; apiKey: string } {
  try {
    const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as {
        projectId?: string;
        firestoreDatabaseId?: string;
        apiKey?: string;
      };
      return {
        projectId: parsed.projectId || process.env.FIREBASE_PROJECT_ID || '',
        firestoreDatabaseId: parsed.firestoreDatabaseId || '',
        apiKey: parsed.apiKey || process.env.FIREBASE_API_KEY || '',
      };
    }
  } catch {
    // Fallback below
  }
  return {
    projectId: process.env.FIREBASE_PROJECT_ID || '',
    firestoreDatabaseId: '',
    apiKey: process.env.FIREBASE_API_KEY || '',
  };
}

const {
  projectId: FIREBASE_PROJECT_ID,
  firestoreDatabaseId: FIREBASE_DATABASE_ID,
  apiKey: FIREBASE_API_KEY,
} = loadFirebaseConfig();

// Single unified Firebase project from firebase-applet-config.json (no split swaribet project).
const AUTH_FIREBASE_CONFIG = {
  projectId: FIREBASE_PROJECT_ID,
  firestoreDatabaseId: FIREBASE_DATABASE_ID,
  apiKey: FIREBASE_API_KEY,
};

const ALLOWED_FIREBASE_PROJECT_IDS = new Set<string>(
  [FIREBASE_PROJECT_ID].filter(Boolean)
);

function syncAllowedFirebaseProjects(): void {
  const pubCfg = getPublicFirebaseWebConfig();
  if (pubCfg.projectId) ALLOWED_FIREBASE_PROJECT_IDS.add(pubCfg.projectId);
  const envStatus = getStoredFirebaseEnvStatus();
  if (envStatus.FIREBASE_PROJECT_ID) ALLOWED_FIREBASE_PROJECT_IDS.add(envStatus.FIREBASE_PROJECT_ID);
  if (envStatus.FIREBASE_SECONDARY_PROJECT_ID) {
    ALLOWED_FIREBASE_PROJECT_IDS.add(envStatus.FIREBASE_SECONDARY_PROJECT_ID);
  }
}

initDualFirebaseAdmin({
  projectId: FIREBASE_PROJECT_ID,
  primaryDatabaseId: FIREBASE_DATABASE_ID,
  secondaryProjectId: process.env.FIREBASE_SECONDARY_PROJECT_ID || '',
  secondaryDatabaseId: process.env.FIREBASE_SECONDARY_DATABASE_ID || '',
});

function buildFirestoreRestBaseUrl(projectId: string, databaseId: string): string {
  if (!projectId) return '';
  const dbId = databaseId || '(default)';
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(dbId)}/documents`;
}

function getFirestoreRestTargets(): Array<{ base: string; apiKey: string }> {
  const targets: Array<{ base: string; apiKey: string }> = [];
  if (AUTH_FIREBASE_CONFIG.projectId && AUTH_FIREBASE_CONFIG.apiKey) {
    targets.push({
      base: buildFirestoreRestBaseUrl(
        AUTH_FIREBASE_CONFIG.projectId,
        AUTH_FIREBASE_CONFIG.firestoreDatabaseId
      ),
      apiKey: AUTH_FIREBASE_CONFIG.apiKey,
    });
  }
  if (
    FIREBASE_PROJECT_ID &&
    FIREBASE_API_KEY &&
    (FIREBASE_PROJECT_ID !== AUTH_FIREBASE_CONFIG.projectId ||
      FIREBASE_DATABASE_ID !== AUTH_FIREBASE_CONFIG.firestoreDatabaseId)
  ) {
    targets.push({
      base: buildFirestoreRestBaseUrl(FIREBASE_PROJECT_ID, FIREBASE_DATABASE_ID),
      apiKey: FIREBASE_API_KEY,
    });
  }
  return targets;
}

function fromFirestoreRestValue(val: unknown): unknown {
  if (!val || typeof val !== 'object') return undefined;
  const v = val as Record<string, unknown>;
  if ('stringValue' in v) return String(v.stringValue ?? '');
  if ('booleanValue' in v) return Boolean(v.booleanValue);
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('timestampValue' in v) return String(v.timestampValue ?? '');
  if ('nullValue' in v) return null;
  if ('arrayValue' in v) {
    const arr = (v.arrayValue as { values?: unknown[] } | undefined)?.values;
    return Array.isArray(arr) ? arr.map((item) => fromFirestoreRestValue(item)) : [];
  }
  if ('mapValue' in v) {
    const fields = (v.mapValue as { fields?: Record<string, unknown> } | undefined)?.fields;
    if (!fields || typeof fields !== 'object') return {};
    const out: Record<string, unknown> = {};
    for (const [k, fv] of Object.entries(fields)) {
      out[k] = fromFirestoreRestValue(fv);
    }
    return out;
  }
  return undefined;
}

function decodeFirestoreRestDocument(doc: unknown): Record<string, unknown> | null {
  if (!doc || typeof doc !== 'object') return null;
  const fields = (doc as { fields?: Record<string, unknown> }).fields;
  if (!fields || typeof fields !== 'object') return null;
  const out: Record<string, unknown> = {};
  for (const [k, fv] of Object.entries(fields)) {
    out[k] = fromFirestoreRestValue(fv);
  }
  return out;
}

async function fetchFirestorePublicDoc(docPath: string): Promise<Record<string, unknown> | null> {
  const targets = getFirestoreRestTargets();
  if (targets.length === 0) return null;
  const cleanPath = docPath.replace(/^\/+/, '');
  for (const target of targets) {
    try {
      const url = `${target.base}/${cleanPath}?key=${encodeURIComponent(target.apiKey)}`;
      const res = await fetch(url, {
        cache: 'no-store',
        headers: {
          Accept: 'application/json',
          'Cache-Control': 'no-cache, no-store',
          Pragma: 'no-cache',
        },
        signal: AbortSignal.timeout(4500),
      });
      if (!res.ok) continue;
      const json = await res.json();
      const decoded = decodeFirestoreRestDocument(json);
      if (decoded) return decoded;
    } catch {
      // Try next configured database
    }
  }
  return null;
}

async function runFirestoreActiveQuery(collectionId: string, limitCount = 100): Promise<Record<string, unknown>[] | null> {
  const targets = getFirestoreRestTargets();
  if (targets.length === 0) return null;
  for (const target of targets) {
    try {
      const url = `${target.base}:runQuery?key=${encodeURIComponent(target.apiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        cache: 'no-store',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'Cache-Control': 'no-cache, no-store',
          Pragma: 'no-cache',
        },
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId }],
            where: {
              fieldFilter: {
                field: { fieldPath: 'active' },
                op: 'EQUAL',
                value: { booleanValue: true },
              },
            },
            limit: limitCount,
          },
        }),
        signal: AbortSignal.timeout(4500),
      });
      if (!res.ok) continue;
      const rows = (await res.json()) as Array<{ document?: unknown }>;
      if (!Array.isArray(rows)) continue;
      const docs: Record<string, unknown>[] = [];
      for (const row of rows) {
        const decoded = decodeFirestoreRestDocument(row?.document);
        if (decoded) docs.push(decoded);
      }
      if (docs.length > 0) return docs;
    } catch {
      // Try next configured database
    }
  }
  return null;
}
let googleCertsCache: { certs: Record<string, string>; expiresAt: number } | null = null;

async function getGooglePublicCerts(): Promise<Record<string, string>> {
  if (googleCertsCache && googleCertsCache.expiresAt > Date.now()) {
    return googleCertsCache.certs;
  }
  const res = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com',
    { signal: AbortSignal.timeout(5000) }
  );
  if (!res.ok) {
    throw new Error('Failed to fetch Firebase signing certificates');
  }
  const certs = (await res.json()) as Record<string, string>;
  const cc = res.headers.get('cache-control') || '';
  const maxAgeMatch = cc.match(/max-age=(\d+)/);
  const ttlMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 3600_000;
  googleCertsCache = { certs, expiresAt: Date.now() + ttlMs };
  return certs;
}

function decodeBase64Url(input: string): Buffer {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  return Buffer.from(normalized + pad, 'base64');
}

async function verifyFirebaseIdToken(
  token: string
): Promise<{
  uid: string;
  email?: string;
  emailVerified?: boolean;
  phoneNumber?: string;
  name?: string;
  signInProvider?: string;
}> {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Invalid token structure');
  }
  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(decodeBase64Url(headerB64).toString('utf8')) as {
    alg?: string;
    kid?: string;
  };
  const payload = JSON.parse(decodeBase64Url(payloadB64).toString('utf8')) as {
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    email?: string;
    email_verified?: boolean;
    phone_number?: string;
    name?: string;
    firebase?: {
      sign_in_provider?: string;
    };
  };

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported token algorithm');
  }
  const tokenAud = String(payload.aud || '');
  if (!tokenAud || !ALLOWED_FIREBASE_PROJECT_IDS.has(tokenAud)) {
    throw new Error('Invalid token audience');
  }
  if (payload.iss !== `https://securetoken.google.com/${tokenAud}`) {
    throw new Error('Invalid token issuer');
  }
  if (!payload.sub || typeof payload.exp !== 'number' || payload.exp * 1000 <= Date.now()) {
    throw new Error('Token expired or missing subject');
  }

  let certs = await getGooglePublicCerts();
  let certPem = certs[header.kid];
  if (!certPem) {
    googleCertsCache = null;
    certs = await getGooglePublicCerts();
    certPem = certs[header.kid];
  }
  if (!certPem) {
    throw new Error('Unknown signing key');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const sigBuf = decodeBase64Url(sigB64);
  if (!verifier.verify(certPem, sigBuf)) {
    throw new Error('Invalid token signature');
  }

  return {
    uid: payload.sub,
    email: payload.email,
    emailVerified: Boolean(payload.email_verified),
    phoneNumber: payload.phone_number,
    name: payload.name,
    signInProvider: payload.firebase?.sign_in_provider,
  };
}

const ADMIN_EMAILS = ['amivoncompanyltd@gmail.com'];

function isServerAdminEmail(email?: string): boolean {
  return Boolean(email && ADMIN_EMAILS.includes(email.toLowerCase()));
}

async function requireFirebaseAuth(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ ok: false, error: 'Sign in required.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  try {
    const user = await verifyFirebaseIdToken(token);
    (
      req as express.Request & {
        authUser?: {
          uid: string;
          email?: string;
          emailVerified?: boolean;
          phoneNumber?: string;
          name?: string;
          signInProvider?: string;
        };
      }
    ).authUser = user;
    next();
  } catch {
    res.status(401).json({ ok: false, error: 'Session verification failed. Please sign in again.' });
  }
}

function requireAdminAuth(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) {
  const authUser = (
    req as express.Request & {
      authUser?: {
        uid: string;
        email?: string;
        emailVerified?: boolean;
        signInProvider?: string;
      };
    }
  ).authUser;
  if (
    !isServerAdminEmail(authUser?.email) ||
    !authUser?.emailVerified ||
    authUser?.signInProvider !== 'google.com'
  ) {
    res.status(403).json({
      ok: false,
      error: 'Administrator access requires Google Sign-In with amivoncompanyltd@gmail.com.',
    });
    return;
  }
  next();
}

// ---------------------------------------------------------------------------
// Persistent Server-Side API Integrations (.data/api_integrations.json)
// Admin can configure SasaPay, Paystack, Daraja & Custom gateways independently (1 by 1)
// ---------------------------------------------------------------------------
const DATA_DIR = path.resolve(__dirname, '.data');
const API_INTEGRATIONS_FILE = path.join(DATA_DIR, 'api_integrations.json');
const DEPOSIT_ACCOUNTS_FILE = path.join(DATA_DIR, 'deposit_accounts.json');
const MANUAL_DEPOSITS_FILE = path.join(DATA_DIR, 'manual_deposits.json');

type PaymentProviderId = 'sasapay' | 'astropay' | 'paystack' | 'daraja' | 'custom';

interface PaymentGatewayConfig {
  provider: PaymentProviderId;
  label: string;
  enabled: boolean;
  allowDeposit: boolean;
  allowWithdraw: boolean;
  environment: 'sandbox' | 'production';
  baseUrl: string;
  apiKey: string;
  secretKey: string;
  webhookSecret: string;
  merchantCode: string;
  paybillCode?: string;
  tillCode?: string;
  defaultMerchantType?: 'paybill' | 'till';
  callbackUrl: string;
  ipnUrl: string;
  shortcode: string;
  passkey: string;
  initiatorName: string;
  securityCredential: string;
  depositPath: string;
  withdrawPath: string;
  quotePath: string;
}

interface PaymentGatewaysMap {
  sasapay: PaymentGatewayConfig;
  astropay: PaymentGatewayConfig;
  paystack: PaymentGatewayConfig;
  daraja: PaymentGatewayConfig;
  custom: PaymentGatewayConfig;
}

interface PaymentApiIntegrationConfig {
  primaryProvider: PaymentProviderId;
  gateways: PaymentGatewaysMap;
}

interface SportsApiIntegrationConfig {
  provider: 'sportscore' | 'custom';
  baseUrl: string;
  apiKey: string;
  apiKeyHeader: string;
  liveEndpoint: string;
  fixturesEndpoint: string;
}

interface AdminIntegrationsStore {
  payment: PaymentApiIntegrationConfig;
  sports: SportsApiIntegrationConfig;
  updatedAtIso: string;
}

function isDisallowedInternalHost(hostname: string): boolean {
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

function sanitizeExternalApiBaseUrl(raw: unknown, fallbackUrl: string): string {
  const val = String(raw || '').trim().slice(0, 300);
  if (!val) return fallbackUrl;
  try {
    const parsed = new URL(val);
    if (parsed.protocol !== 'https:') return fallbackUrl;
    if (parsed.username || parsed.password) return fallbackUrl;
    if (isDisallowedInternalHost(parsed.hostname)) return fallbackUrl;
    return parsed.toString().replace(/\/+$/, '');
  } catch {
    return fallbackUrl;
  }
}

function validateUserProvidedApiBaseUrl(raw: string): { ok: true; url: string } | { ok: false; error: string } {
  const trimmed = raw.trim().slice(0, 300);
  if (!trimmed) return { ok: true, url: '' };
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Base URL must be a valid HTTPS URL (e.g. https://api.example.com).' };
  }
  if (parsed.protocol !== 'https:') {
    return { ok: false, error: 'API Base URL must use HTTPS.' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: 'API Base URL must not contain embedded credentials.' };
  }
  if (isDisallowedInternalHost(parsed.hostname)) {
    return { ok: false, error: 'API Base URL cannot target private or local network addresses.' };
  }
  return { ok: true, url: parsed.toString().replace(/\/+$/, '') };
}

function sanitizeApiPath(raw: unknown, fallbackPath: string): string {
  const trimmed = String(raw || '').trim().slice(0, 180);
  if (!trimmed) return fallbackPath;
  const withSlash = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  if (withSlash.startsWith('//') || withSlash.includes('..') || /[\s\r\n<>]/.test(withSlash)) {
    return fallbackPath;
  }
  if (!/^\/[a-zA-Z0-9/_?&=.{}-]+$/.test(withSlash)) {
    return fallbackPath;
  }
  return withSlash;
}

function sanitizeHeaderName(raw: unknown, fallbackHeader: string): string {
  const trimmed = String(raw || '').trim().slice(0, 64);
  if (!trimmed) return fallbackHeader;
  return /^[a-zA-Z0-9-]{2,64}$/.test(trimmed) ? trimmed : fallbackHeader;
}

function getPublicAppOrigin(req?: express.Request): string {
  const rawDomainCandidates = [
    process.env.APP_URL,
    process.env.BACKEND_URL,
    process.env.PUBLIC_URL,
    process.env.API_BASE_URL,
    process.env.KOYEB_PUBLIC_DOMAIN ? `https://${process.env.KOYEB_PUBLIC_DOMAIN}` : '',
    process.env.FLY_APP_NAME ? `https://${process.env.FLY_APP_NAME}.fly.dev` : '',
  ];
  for (const raw of rawDomainCandidates) {
    const envUrl = String(raw || '').trim().replace(/\/+$/, '');
    if (
      envUrl &&
      !envUrl.includes('MY_APP_URL') &&
      (envUrl.startsWith('https://') || envUrl.startsWith('http://'))
    ) {
      return envUrl;
    }
  }
  if (req) {
    const origin = extractRequestOrigin(req.headers);
    if (origin) {
      const hostname = new URL(origin).hostname.toLowerCase();
      if (hostname !== 'localhost' && !hostname.startsWith('127.')) {
        return origin;
      }
    }
  }
  return 'https://swaribet.shop';
}

function sanitizeGatewayCredential(raw: unknown): string {
  return String(raw || '')
    .trim()
    .replace(/^["'`]+|["'`]+$/g, '')
    .replace(/[\r\n\t]+/g, '')
    .trim();
}

function resolveGatewayCallbackUrl(
  configuredUrl: string | undefined,
  apiPath: string,
  req?: express.Request
): string {
  const raw = String(configuredUrl || '').trim();
  if (raw && (raw.startsWith('https://') || raw.startsWith('http://'))) {
    try {
      const parsed = new URL(raw);
      const host = parsed.hostname.toLowerCase();
      const serverOrigin = getPublicAppOrigin(req);
      const serverHost = new URL(serverOrigin).hostname.toLowerCase();
      if (
        (host === 'swaribet.gt.tc' || host === 'www.swaribet.gt.tc') &&
        serverHost !== 'swaribet.gt.tc' &&
        serverHost !== 'www.swaribet.gt.tc'
      ) {
        return `${serverOrigin}${apiPath}`;
      }
    } catch {
      // Fall through and return raw
    }
    return raw;
  }
  return `${getPublicAppOrigin(req)}${apiPath}`;
}

function normalizeGatewayPath(rawPath: string | undefined, fallback: string): string {
  const cleaned = String(rawPath || fallback).trim().replace(/^\/+/, '');
  return `/${cleaned}`;
}

function parsePaymentAmount(value: unknown): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : NaN;
  if (typeof value === 'string') {
    const cleaned = value.replace(/[,\sKESksh]/gi, '').trim();
    if (!cleaned) return NaN;
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : NaN;
  }
  return NaN;
}

function defaultGatewayFor(provider: PaymentProviderId): PaymentGatewayConfig {
  switch (provider) {
    case 'sasapay':
      return {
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
        callbackUrl: `${getPublicAppOrigin()}/api/sasapay/callback`,
        ipnUrl: `${getPublicAppOrigin()}/api/sasapay/ipn`,
        shortcode: '',
        passkey: '',
        initiatorName: '',
        securityCredential: '',
        depositPath: '/payments/request-payment/',
        withdrawPath: '/payments/b2c/',
        quotePath: '',
      };
    case 'astropay':
      return {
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
        callbackUrl: `${getPublicAppOrigin()}/api/astropay/callback`,
        ipnUrl: `${getPublicAppOrigin()}/api/astropay/callback`,
        shortcode: '',
        passkey: '',
        initiatorName: '',
        securityCredential: '',
        depositPath: '/merchant/v1/deposit/init',
        withdrawPath: '/merchant/v2/cashout/init',
        quotePath: '',
      };
    case 'daraja':
      return {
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
        callbackUrl: `${getPublicAppOrigin()}/api/daraja/callback`,
        ipnUrl: `${getPublicAppOrigin()}/api/daraja/callback`,
        shortcode: '',
        passkey: '',
        initiatorName: '',
        securityCredential: '',
        depositPath: '/mpesa/stkpush/v1/processrequest',
        withdrawPath: '/mpesa/b2c/v3/paymentrequest',
        quotePath: '',
      };
    case 'paystack':
      return {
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
        callbackUrl: `${getPublicAppOrigin()}/api/paystack/callback`,
        ipnUrl: `${getPublicAppOrigin()}/api/paystack/webhook`,
        shortcode: '',
        passkey: '',
        initiatorName: '',
        securityCredential: '',
        depositPath: '/charge',
        withdrawPath: '/transfer',
        quotePath: '/balance',
      };
    case 'custom':
    default:
      return {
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
        callbackUrl: `${getPublicAppOrigin()}/api/custom/callback`,
        ipnUrl: `${getPublicAppOrigin()}/api/custom/callback`,
        shortcode: '',
        passkey: '',
        initiatorName: '',
        securityCredential: '',
        depositPath: '/charges',
        withdrawPath: '/disbursements',
        quotePath: '/disbursements/quote',
      };
  }
}

function defaultAdminIntegrations(): AdminIntegrationsStore {
  return {
    payment: {
      primaryProvider: 'sasapay',
      gateways: {
        sasapay: defaultGatewayFor('sasapay'),
        astropay: defaultGatewayFor('astropay'),
        paystack: defaultGatewayFor('paystack'),
        daraja: defaultGatewayFor('daraja'),
        custom: defaultGatewayFor('custom'),
      },
    },
    sports: {
      provider: 'sportscore',
      baseUrl: sanitizeExternalApiBaseUrl(
        process.env.SPORTS_API_BASE_URL || process.env.RENDER_EXTERNAL_URL,
        ''
      ),
      apiKey: '',
      apiKeyHeader: 'X-Api-Key',
      liveEndpoint: '/api/v1/{sport}/live',
      fixturesEndpoint: '/api/v1/fixtures?sport={sport}&date={date}&limit=500',
    },
    updatedAtIso: '',
  };
}

function sanitizeGatewayConfig(
  provider: PaymentProviderId,
  raw: Partial<PaymentGatewayConfig> | undefined,
  existing?: PaymentGatewayConfig
): PaymentGatewayConfig {
  const def = existing || defaultGatewayFor(provider);
  const env = raw?.environment === 'production' ? 'production' : raw?.environment === 'sandbox' ? 'sandbox' : def.environment;
  let candidateBase = raw?.baseUrl !== undefined ? String(raw.baseUrl || '').trim() : def.baseUrl;
  if (provider === 'sasapay' && (!candidateBase || candidateBase.includes('sasapay.app'))) {
    candidateBase = env === 'production' ? 'https://api.sasapay.app/api/v1' : 'https://sandbox.sasapay.app/api/v1';
  } else if (provider === 'astropay' && (!candidateBase || candidateBase.includes('astropay.com'))) {
    candidateBase = resolveAstroPayBaseUrl(undefined, env);
  } else if (provider === 'daraja' && (!candidateBase || candidateBase.includes('safaricom.co.ke'))) {
    candidateBase = env === 'production' ? 'https://api.safaricom.co.ke' : 'https://sandbox.safaricom.co.ke';
  }
  const paybillCode =
    raw?.paybillCode !== undefined ? String(raw.paybillCode || '').trim().slice(0, 40) : def.paybillCode || '';
  const tillCode =
    raw?.tillCode !== undefined ? String(raw.tillCode || '').trim().slice(0, 40) : def.tillCode || '';
  const defaultMerchantType: 'paybill' | 'till' =
    raw?.defaultMerchantType === 'till'
      ? 'till'
      : raw?.defaultMerchantType === 'paybill'
      ? 'paybill'
      : def.defaultMerchantType === 'till'
      ? 'till'
      : 'paybill';
  const rawMerchant =
    raw?.merchantCode !== undefined ? String(raw.merchantCode || '').trim().slice(0, 80) : def.merchantCode;
  const resolvedMerchantCode =
    provider === 'sasapay'
      ? (defaultMerchantType === 'till' ? tillCode || paybillCode : paybillCode || tillCode) || rawMerchant
      : rawMerchant;

  return {
    provider,
    label: String(raw?.label || def.label).trim().slice(0, 40) || def.label,
    enabled: raw?.enabled !== undefined ? Boolean(raw.enabled) : def.enabled,
    allowDeposit: raw?.allowDeposit !== undefined ? Boolean(raw.allowDeposit) : def.allowDeposit,
    allowWithdraw: raw?.allowWithdraw !== undefined ? Boolean(raw.allowWithdraw) : def.allowWithdraw,
    environment: env,
    baseUrl: sanitizeExternalApiBaseUrl(candidateBase, def.baseUrl),
    apiKey: raw?.apiKey !== undefined ? String(raw.apiKey || '').trim().slice(0, 500) : def.apiKey,
    secretKey: raw?.secretKey !== undefined ? String(raw.secretKey || '').trim().slice(0, 500) : def.secretKey,
    webhookSecret: raw?.webhookSecret !== undefined ? String(raw.webhookSecret || '').trim().slice(0, 500) : def.webhookSecret,
    merchantCode: resolvedMerchantCode,
    ...(provider === 'sasapay'
      ? {
          paybillCode,
          tillCode,
          defaultMerchantType,
        }
      : {}),
    callbackUrl: sanitizeExternalApiBaseUrl(raw?.callbackUrl !== undefined ? raw.callbackUrl : def.callbackUrl, def.callbackUrl),
    ipnUrl: sanitizeExternalApiBaseUrl(raw?.ipnUrl !== undefined ? raw.ipnUrl : def.ipnUrl, def.ipnUrl),
    shortcode: raw?.shortcode !== undefined ? String(raw.shortcode || '').trim().slice(0, 80) : def.shortcode,
    passkey: raw?.passkey !== undefined ? String(raw.passkey || '').trim().slice(0, 500) : def.passkey,
    initiatorName: raw?.initiatorName !== undefined ? String(raw.initiatorName || '').trim().slice(0, 120) : def.initiatorName,
    securityCredential: raw?.securityCredential !== undefined ? String(raw.securityCredential || '').trim().slice(0, 800) : def.securityCredential,
    depositPath: sanitizeApiPath(raw?.depositPath, def.depositPath),
    withdrawPath: sanitizeApiPath(raw?.withdrawPath, def.withdrawPath),
    quotePath: raw?.quotePath !== undefined && String(raw.quotePath).trim() === '' ? '' : sanitizeApiPath(raw?.quotePath, def.quotePath),
  };
}

let adminIntegrationsStore: AdminIntegrationsStore = defaultAdminIntegrations();
try {
  if (fs.existsSync(API_INTEGRATIONS_FILE)) {
    const parsed = JSON.parse(
      fs.readFileSync(API_INTEGRATIONS_FILE, 'utf8')
    ) as Record<string, unknown>;
    const defs = defaultAdminIntegrations();
    if (parsed && typeof parsed === 'object') {
      const rawPayment = (parsed.payment || {}) as Record<string, unknown>;
      const rawGateways = (rawPayment.gateways || {}) as Partial<Record<PaymentProviderId, Partial<PaymentGatewayConfig>>>;

      if (rawPayment.gateways && typeof rawPayment.gateways === 'object') {
        const primaryRaw = String(rawPayment.primaryProvider || 'sasapay').toLowerCase();
        const primaryProvider: PaymentProviderId =
          primaryRaw === 'astropay' || primaryRaw === 'paystack' || primaryRaw === 'daraja' || primaryRaw === 'custom'
            ? primaryRaw
            : 'sasapay';
        adminIntegrationsStore = {
          payment: {
            primaryProvider,
            gateways: {
              sasapay: sanitizeGatewayConfig('sasapay', rawGateways.sasapay),
              astropay: sanitizeGatewayConfig('astropay', rawGateways.astropay),
              paystack: sanitizeGatewayConfig('paystack', rawGateways.paystack),
              daraja: sanitizeGatewayConfig('daraja', rawGateways.daraja),
              custom: sanitizeGatewayConfig('custom', rawGateways.custom),
            },
          },
          sports: {
            provider: (parsed.sports as Record<string, unknown>)?.provider === 'custom' ? 'custom' : 'sportscore',
            baseUrl: sanitizeExternalApiBaseUrl((parsed.sports as Record<string, unknown>)?.baseUrl, defs.sports.baseUrl),
            apiKey: String((parsed.sports as Record<string, unknown>)?.apiKey || '').trim().slice(0, 500),
            apiKeyHeader: sanitizeHeaderName((parsed.sports as Record<string, unknown>)?.apiKeyHeader, 'X-Api-Key'),
            liveEndpoint: sanitizeApiPath((parsed.sports as Record<string, unknown>)?.liveEndpoint, '/api/v1/{sport}/live'),
            fixturesEndpoint: sanitizeApiPath(
              (parsed.sports as Record<string, unknown>)?.fixturesEndpoint,
              '/api/v1/fixtures?sport={sport}&date={date}&limit=500'
            ),
          },
          updatedAtIso: String(parsed.updatedAtIso || ''),
        };
      } else {
        // Migrate legacy single-gateway store cleanly (excluding any removed legacy providers)
        const legacyProviderRaw = String(rawPayment.provider || '').toLowerCase();
        const mappedProvider: PaymentProviderId | null =
          legacyProviderRaw === 'sasapay' ||
          legacyProviderRaw === 'astropay' ||
          legacyProviderRaw === 'paystack' ||
          legacyProviderRaw === 'daraja' ||
          legacyProviderRaw === 'custom'
            ? legacyProviderRaw
            : null;
        if (mappedProvider) {
          defs.payment.primaryProvider = mappedProvider;
          defs.payment.gateways[mappedProvider] = sanitizeGatewayConfig(
            mappedProvider,
            rawPayment as Partial<PaymentGatewayConfig>
          );
        }
        adminIntegrationsStore = {
          payment: defs.payment,
          sports: {
            provider: (parsed.sports as Record<string, unknown>)?.provider === 'custom' ? 'custom' : 'sportscore',
            baseUrl: sanitizeExternalApiBaseUrl((parsed.sports as Record<string, unknown>)?.baseUrl, defs.sports.baseUrl),
            apiKey: String((parsed.sports as Record<string, unknown>)?.apiKey || '').trim().slice(0, 500),
            apiKeyHeader: sanitizeHeaderName((parsed.sports as Record<string, unknown>)?.apiKeyHeader, 'X-Api-Key'),
            liveEndpoint: sanitizeApiPath((parsed.sports as Record<string, unknown>)?.liveEndpoint, '/api/v1/{sport}/live'),
            fixturesEndpoint: sanitizeApiPath(
              (parsed.sports as Record<string, unknown>)?.fixturesEndpoint,
              '/api/v1/fixtures?sport={sport}&date={date}&limit=500'
            ),
          },
          updatedAtIso: String(parsed.updatedAtIso || ''),
        };
      }
    }
  }
} catch {
  adminIntegrationsStore = defaultAdminIntegrations();
}

function persistAdminIntegrationsSync() {
  adminIntegrationsStore.updatedAtIso = new Date().toISOString();
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(
      API_INTEGRATIONS_FILE,
      JSON.stringify(adminIntegrationsStore, null, 2),
      { mode: 0o600 }
    );
  } catch {
    // Non-fatal disk write error
  }
  void mirrorAdminDocSet(
    'adminIntegrations',
    'config',
    adminIntegrationsStore as unknown as Record<string, unknown>
  ).catch(() => {});
}

// ---------------------------------------------------------------------------
// Payment Gateway Helpers (SasaPay, Paystack, Daraja, Custom)
// ---------------------------------------------------------------------------
interface PaymentLedgerEntry {
  reference: string;
  providerRef?: string;
  uid: string;
  provider: PaymentProviderId;
  type: 'deposit' | 'withdraw';
  flow:
    | 'direct-stk'
    | 'charges'
    | 'disbursement'
    | 'preview'
    | 'sasapay-c2b'
    | 'sasapay-b2c'
    | 'sasapay-checkout'
    | 'astropay-deposit'
    | 'astropay-cashout'
    | 'paystack-charge'
    | 'paystack-transfer'
    | 'daraja-stk'
    | 'daraja-b2c';
  amount: number;
  creditedAmount?: number;
  fee?: number;
  totalDebit?: number;
  channel?: string;
  networkCode?: string;
  checkoutUrl?: string;
  reviewedBy?: string;
  reviewedAtIso?: string;
  phone: string;
  currency?: string;
  countryCode?: string;
  merchantCode?: string;
  status: 'pending' | 'pending_review' | 'completed' | 'failed';
  receiptNumber?: string;
  merchantTransactionRef?: string;
  providerAliases?: string[];
  resultDesc: string;
  verificationError?: string;
  verificationChecks?: SasaPayVerificationChecks;
  walletCreditStatus?: 'pending' | 'credited' | 'failed';
  walletCreditError?: string;
  callbackCount?: number;
  lastCallbackAtIso?: string;
  lastCheckedAtIso?: string;
  updatedAt: number;
  bonusAwarded?: number;
  creditedOnServer?: boolean;
  appliedToFirestore?: boolean;
}

const PAYMENT_LEDGER_FILE = path.join(DATA_DIR, 'payment_ledger.json');
const PAYMENT_CALLBACK_LOGS_FILE = path.join(DATA_DIR, 'payment_callbacks.json');
const paymentLedger = new Map<string, PaymentLedgerEntry>();
const sasaPayStore = createSasaPaySettingsStore(DATA_DIR);
function recordFinancialAudit(entry: Omit<FinancialAuditLogEntry, 'id' | 'createdAtIso'>): FinancialAuditLogEntry {
  const row = sasaPayStore.appendAuditLog(entry);
  void mirrorAdminDocSet('auditLogs', row.id, row as unknown as Record<string, unknown>).catch(() => {});
  return row;
}
let onPaymentEntryFinalized: ((entry: PaymentLedgerEntry) => void) | null = null;
let onPaymentEntryStatusSeen: ((entry: PaymentLedgerEntry) => void) | null = null;

interface PaymentCallbackLogEntry {
  id: string;
  provider: string;
  reference: string;
  sourceIp: string;
  hmacValid: boolean;
  outcome: 'completed' | 'failed' | 'pending' | 'duplicate' | 'rejected' | 'unknown';
  statusCode: number;
  amount?: number;
  note: string;
  timestamp: string;
}

const paymentCallbackLogs: PaymentCallbackLogEntry[] = [];

try {
  if (fs.existsSync(PAYMENT_CALLBACK_LOGS_FILE)) {
    const parsedLogs = JSON.parse(
      fs.readFileSync(PAYMENT_CALLBACK_LOGS_FILE, 'utf8')
    ) as PaymentCallbackLogEntry[];
    if (Array.isArray(parsedLogs)) {
      paymentCallbackLogs.push(...parsedLogs.slice(0, 200));
    }
  }
} catch {
  // Non-fatal callback log load
}

function recordPaymentCallbackLog(entry: Omit<PaymentCallbackLogEntry, 'id' | 'timestamp'>): void {
  const logItem: PaymentCallbackLogEntry = {
    id: `cb_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    timestamp: new Date().toISOString(),
    ...entry,
    reference: String(entry.reference || '').slice(0, 80),
    sourceIp: String(entry.sourceIp || '').slice(0, 64),
    note: String(entry.note || '').slice(0, 200),
  };
  paymentCallbackLogs.unshift(logItem);
  if (paymentCallbackLogs.length > 200) paymentCallbackLogs.length = 200;
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(PAYMENT_CALLBACK_LOGS_FILE, JSON.stringify(paymentCallbackLogs, null, 2));
  } catch {
    // Non-fatal
  }
}

const usedProviderReceipts = new Map<string, string>();
const inFlightDepositCredits = new Set<string>();
const inFlightDepositPromises = new Map<string, Promise<void>>();
const inFlightVerificationRefs = new Set<string>();

try {
  if (fs.existsSync(PAYMENT_LEDGER_FILE)) {
    const parsed = JSON.parse(fs.readFileSync(PAYMENT_LEDGER_FILE, 'utf8')) as PaymentLedgerEntry[];
    if (Array.isArray(parsed)) {
      for (const item of parsed) {
        if (item?.reference) {
          paymentLedger.set(item.reference, item);
          if (item.providerRef) paymentLedger.set(item.providerRef, item);
          if (item.merchantTransactionRef) paymentLedger.set(item.merchantTransactionRef, item);
          if (Array.isArray(item.providerAliases)) {
            for (const al of item.providerAliases) {
              if (al) paymentLedger.set(al, item);
            }
          }
          if (item.receiptNumber) {
            paymentLedger.set(item.receiptNumber, item);
            if (item.type === 'deposit' && item.status === 'completed') {
              usedProviderReceipts.set(item.receiptNumber, item.reference);
            }
          }
        }
      }
    }
  }
} catch {
  // Non-fatal cache load
}

function persistPaymentLedgerSync() {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    const unique = new Map<string, PaymentLedgerEntry>();
    for (const entry of paymentLedger.values()) {
      if (entry?.reference) unique.set(entry.reference, entry);
    }
    const list = Array.from(unique.values())
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, 600);
    fs.writeFileSync(PAYMENT_LEDGER_FILE, JSON.stringify(list, null, 2));
  } catch {
    // Non-fatal
  }
}

function savePaymentLedgerEntry(
  entry: PaymentLedgerEntry,
  ...aliases: Array<string | string[] | undefined>
) {
  paymentLedger.set(entry.reference, entry);
  if (entry.providerRef) paymentLedger.set(entry.providerRef, entry);
  if (entry.merchantTransactionRef) paymentLedger.set(entry.merchantTransactionRef, entry);
  const aliasSet = new Set<string>(Array.isArray(entry.providerAliases) ? entry.providerAliases : []);
  for (const a of aliases) {
    if (Array.isArray(a)) {
      for (const item of a) {
        if (item) {
          paymentLedger.set(item, entry);
          aliasSet.add(item);
        }
      }
    } else if (a) {
      paymentLedger.set(a, entry);
      aliasSet.add(a);
    }
  }
  if (entry.receiptNumber) {
    paymentLedger.set(entry.receiptNumber, entry);
  }
  entry.providerAliases = Array.from(aliasSet);
  if (entry.type === 'deposit' && (entry.status === 'pending' || entry.status === 'failed')) {
    onPaymentEntryStatusSeen?.(entry);
  }
  if (entry.status === 'completed' && entry.type === 'deposit') {
    if (entry.receiptNumber && !usedProviderReceipts.has(entry.receiptNumber)) {
      usedProviderReceipts.set(entry.receiptNumber, entry.reference);
    }
    if (!entry.creditedOnServer || entry.appliedToFirestore === false || entry.walletCreditStatus === 'failed') {
      entry.appliedToFirestore = entry.appliedToFirestore === true;
      onPaymentEntryFinalized?.(entry);
    }
  }
  persistPaymentLedgerSync();
  void mirrorRecordToFreeDbs('paymentLedger', entry.reference, entry).catch(() => {});
}

function finalizePaymentLedgerEntry(entry: PaymentLedgerEntry) {
  savePaymentLedgerEntry(entry);
}

function prunePaymentLedger() {
  if (paymentLedger.size <= 700) return;
  const cutoff = Date.now() - 48 * 3600_000;
  for (const [k, v] of paymentLedger.entries()) {
    if (v.updatedAt < cutoff && v.appliedToFirestore !== false) {
      paymentLedger.delete(k);
    }
  }
}

interface CountryPaymentMeta {
  currency: string;
  dialPrefix: string;
  collectionNetwork: string;
  payoutNetwork: string;
}

const SERVER_COUNTRY_PAYMENT_META: Record<string, CountryPaymentMeta> = {
  KE: { currency: 'KES', dialPrefix: '254', collectionNetwork: 'mpesa_ke', payoutNetwork: 'mpesa' },
  UG: { currency: 'UGX', dialPrefix: '256', collectionNetwork: 'mtn_ug', payoutNetwork: 'mtn' },
  TZ: { currency: 'TZS', dialPrefix: '255', collectionNetwork: 'mpesa_tz', payoutNetwork: 'mpesa_tz' },
  RW: { currency: 'RWF', dialPrefix: '250', collectionNetwork: 'mtn_rw', payoutNetwork: 'mtn_rw' },
  GH: { currency: 'GHS', dialPrefix: '233', collectionNetwork: 'mtn_gh', payoutNetwork: 'mtn_gh' },
  NG: { currency: 'NGN', dialPrefix: '234', collectionNetwork: 'bank_ng', payoutNetwork: 'bank_ng' },
  ZA: { currency: 'ZAR', dialPrefix: '27', collectionNetwork: 'bank_za', payoutNetwork: 'bank_za' },
  ZM: { currency: 'ZMW', dialPrefix: '260', collectionNetwork: 'mtn_zm', payoutNetwork: 'mtn_zm' },
  MW: { currency: 'MWK', dialPrefix: '265', collectionNetwork: 'airtel_mw', payoutNetwork: 'airtel_mw' },
  CD: { currency: 'CDF', dialPrefix: '243', collectionNetwork: 'mpesa_cd', payoutNetwork: 'mpesa_cd' },
  ET: { currency: 'ETB', dialPrefix: '251', collectionNetwork: 'telebirr_et', payoutNetwork: 'telebirr_et' },
  CM: { currency: 'XAF', dialPrefix: '237', collectionNetwork: 'mtn_cm', payoutNetwork: 'mtn_cm' },
  CI: { currency: 'XOF', dialPrefix: '225', collectionNetwork: 'mtn_ci', payoutNetwork: 'mtn_ci' },
  SN: { currency: 'XOF', dialPrefix: '221', collectionNetwork: 'wave_sn', payoutNetwork: 'wave_sn' },
  BW: { currency: 'BWP', dialPrefix: '267', collectionNetwork: 'orange_bw', payoutNetwork: 'orange_bw' },
  ZW: { currency: 'USD', dialPrefix: '263', collectionNetwork: 'ecocash_zw', payoutNetwork: 'ecocash_zw' },
  GB: { currency: 'GBP', dialPrefix: '44', collectionNetwork: 'bank_gb', payoutNetwork: 'bank_gb' },
  US: { currency: 'USD', dialPrefix: '1', collectionNetwork: 'bank_us', payoutNetwork: 'bank_us' },
  IN: { currency: 'INR', dialPrefix: '91', collectionNetwork: 'upi_in', payoutNetwork: 'upi_in' },
  AE: { currency: 'AED', dialPrefix: '971', collectionNetwork: 'bank_ae', payoutNetwork: 'bank_ae' },
  DE: { currency: 'EUR', dialPrefix: '49', collectionNetwork: 'sepa_eu', payoutNetwork: 'sepa_eu' },
  FR: { currency: 'EUR', dialPrefix: '33', collectionNetwork: 'sepa_eu', payoutNetwork: 'sepa_eu' },
  GLOBAL: { currency: 'USD', dialPrefix: '', collectionNetwork: 'mobile_money', payoutNetwork: 'mobile_money' },
};

function normalizeKenyanLocalPhone(raw: string): string | null {
  const clean = raw.replace(/[\s\-()]/g, '').trim();
  if (/^\+?2540(7|1)\d{8}$/.test(clean)) {
    const digits = clean.replace(/^\+?2540/, '');
    return `0${digits}`;
  }
  if (/^\+?254(7|1)\d{8}$/.test(clean)) {
    const digits = clean.startsWith('+') ? clean.slice(1) : clean;
    return `0${digits.slice(3)}`;
  }
  if (/^(7|1)\d{8}$/.test(clean)) {
    return `0${clean}`;
  }
  if (/^0(7|1)\d{8}$/.test(clean)) {
    return clean;
  }
  return null;
}

function normalizeInternationalPhone(
  raw: string,
  requestedCountry?: string,
  requestedCurrency?: string
): {
  e164: string;
  digits: string;
  displayPhone: string;
  localKe: string | null;
  countryCode: string;
  currency: string;
  collectionNetwork: string;
  payoutNetwork: string;
} | null {
  const clean = raw.replace(/[\s\-()]/g, '').trim();
  if (!clean) return null;

  const localKe = normalizeKenyanLocalPhone(clean);
  if (localKe) {
    const digits = `254${localKe.slice(1)}`;
    return {
      e164: `+${digits}`,
      digits,
      displayPhone: localKe,
      localKe,
      countryCode: 'KE',
      currency: requestedCurrency && /^[A-Z]{3}$/.test(requestedCurrency.toUpperCase())
        ? requestedCurrency.toUpperCase()
        : 'KES',
      collectionNetwork: 'mpesa_ke',
      payoutNetwork: 'mpesa',
    };
  }

  let digitsCandidate = clean.startsWith('00') ? clean.slice(2) : clean;
  digitsCandidate = digitsCandidate.replace(/^\+/, '').replace(/\D/g, '');
  const upperCountry = String(requestedCountry || '').trim().toUpperCase();
  const meta = SERVER_COUNTRY_PAYMENT_META[upperCountry];

  if (clean.startsWith('0') && meta && meta.dialPrefix) {
    const stripped = clean.replace(/^0+/, '').replace(/\D/g, '');
    if (stripped.length >= 6) {
      digitsCandidate = `${meta.dialPrefix}${stripped}`;
    }
  } else if (
    !clean.startsWith('+') &&
    meta &&
    meta.dialPrefix &&
    digitsCandidate.length >= 6 &&
    digitsCandidate.length <= 10 &&
    !digitsCandidate.startsWith(meta.dialPrefix)
  ) {
    digitsCandidate = `${meta.dialPrefix}${digitsCandidate}`;
  }

  if (!/^[1-9]\d{6,14}$/.test(digitsCandidate)) {
    return null;
  }

  // Infer country from dial prefix if country not explicitly provided
  let inferredCountry = upperCountry && SERVER_COUNTRY_PAYMENT_META[upperCountry] ? upperCountry : '';
  if (!inferredCountry) {
    const matched = Object.entries(SERVER_COUNTRY_PAYMENT_META)
      .filter(([, m]) => m.dialPrefix)
      .sort((a, b) => b[1].dialPrefix.length - a[1].dialPrefix.length)
      .find(([, m]) => digitsCandidate.startsWith(m.dialPrefix));
    inferredCountry = matched ? matched[0] : 'GLOBAL';
  }
  const resolvedMeta = SERVER_COUNTRY_PAYMENT_META[inferredCountry] || SERVER_COUNTRY_PAYMENT_META.GLOBAL;
  const currency =
    requestedCurrency && /^[A-Z]{3}$/.test(requestedCurrency.toUpperCase())
      ? requestedCurrency.toUpperCase()
      : resolvedMeta.currency;

  return {
    e164: `+${digitsCandidate}`,
    digits: digitsCandidate,
    displayPhone: `+${digitsCandidate}`,
    localKe: null,
    countryCode: inferredCountry,
    currency,
    collectionNetwork: resolvedMeta.collectionNetwork,
    payoutNetwork: resolvedMeta.payoutNetwork,
  };
}

// ---------------------------------------------------------------------------
// Admin Deposit Accounts & Manual Deposit Verification (.data/deposit_accounts.json)
// ---------------------------------------------------------------------------
interface ServerDepositAccount {
  id: string;
  countryCode: string;
  countryName: string;
  currency: string;
  methodType: 'mobile_money' | 'paybill' | 'till' | 'bank' | 'crypto' | 'other';
  providerLabel: string;
  accountName: string;
  accountNumber: string;
  bankOrNetwork: string;
  instructions: string;
  minAmount: number;
  maxAmount: number;
  active: boolean;
  createdAtIso: string;
  updatedAtIso: string;
}

interface ServerManualDepositRequest {
  id: string;
  userId: string;
  userEmail?: string;
  userPhone: string;
  accountId: string;
  accountLabel: string;
  countryCode: string;
  currency: string;
  amount: number;
  referenceCode: string;
  senderPhoneOrName: string;
  status: 'pending' | 'approved' | 'rejected';
  adminNote?: string;
  bonusAwarded?: number;
  creditedToWallet?: boolean;
  createdAtIso: string;
  updatedAtIso: string;
}

let depositAccountsStore: ServerDepositAccount[] = [];
try {
  if (fs.existsSync(DEPOSIT_ACCOUNTS_FILE)) {
    const parsed = JSON.parse(fs.readFileSync(DEPOSIT_ACCOUNTS_FILE, 'utf8'));
    if (Array.isArray(parsed)) {
      depositAccountsStore = parsed as ServerDepositAccount[];
    }
  }
} catch {
  depositAccountsStore = [];
}

let manualDepositsStore: ServerManualDepositRequest[] = [];
try {
  if (fs.existsSync(MANUAL_DEPOSITS_FILE)) {
    const parsed = JSON.parse(fs.readFileSync(MANUAL_DEPOSITS_FILE, 'utf8'));
    if (Array.isArray(parsed)) {
      manualDepositsStore = parsed as ServerManualDepositRequest[];
    }
  }
} catch {
  manualDepositsStore = [];
}

function persistDepositAccountsSync() {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(DEPOSIT_ACCOUNTS_FILE, JSON.stringify(depositAccountsStore, null, 2), { mode: 0o600 });
  } catch {
    // Non-fatal
  }
}

function persistManualDepositsSync() {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(MANUAL_DEPOSITS_FILE, JSON.stringify(manualDepositsStore.slice(0, 500), null, 2), { mode: 0o600 });
  } catch {
    // Non-fatal
  }
}

function getGatewayRuntimeConfig(provider: PaymentProviderId) {
  const saved = adminIntegrationsStore.payment.gateways[provider] || defaultGatewayFor(provider);
  const isSasaPay = provider === 'sasapay';
  const envClientId = isSasaPay ? String(process.env.SASAPAY_CLIENT_ID || '').trim() : '';
  const envClientSecret = isSasaPay ? String(process.env.SASAPAY_CLIENT_SECRET || '').trim() : '';
  const envWebhookSecret = isSasaPay ? String(process.env.SASAPAY_WEBHOOK_SECRET || '').trim() : '';
  const envMerchantCode = isSasaPay
    ? String(process.env.SASAPAY_MERCHANT_CODE || process.env.SASAPAY_PAYBILL_CODE || process.env.SASAPAY_TILL_CODE || '').trim()
    : '';
  const envCallbackUrl = isSasaPay ? String(process.env.SASAPAY_CALLBACK_URL || '').trim() : '';
  const envModeRaw = isSasaPay ? String(process.env.SASAPAY_ENVIRONMENT || '').trim().toLowerCase() : '';
  const envMode: 'sandbox' | 'production' | null =
    envModeRaw === 'production' ? 'production' : envModeRaw === 'sandbox' ? 'sandbox' : null;

  const apiKey = String(saved.apiKey || '').trim() || envClientId;
  const secretKey = String(saved.secretKey || '').trim() || envClientSecret;
  const webhookSecret = String(saved.webhookSecret || '').trim() || envWebhookSecret;
  const usingEnvCredentials = Boolean(
    isSasaPay &&
      ((!String(saved.apiKey || '').trim() && envClientId) ||
        (!String(saved.secretKey || '').trim() && envClientSecret) ||
        (!String(saved.merchantCode || saved.paybillCode || saved.tillCode || '').trim() && envMerchantCode))
  );
  const resolvedEnv: 'sandbox' | 'production' =
    !String(saved.apiKey || '').trim() && envMode ? envMode : saved.environment;
  const resolvedBaseUrl =
    isSasaPay && !String(saved.apiKey || '').trim() && envMode
      ? envMode === 'production'
        ? 'https://api.sasapay.app/api/v1'
        : 'https://sandbox.sasapay.app/api/v1'
      : saved.baseUrl;
  const effectiveEnabled = Boolean(saved.enabled || (usingEnvCredentials && apiKey && secretKey && envMerchantCode));
  const paybillCode = String(saved.paybillCode || '').trim();
  const tillCode = String(saved.tillCode || '').trim();
  const defaultMerchantType: 'paybill' | 'till' =
    saved.defaultMerchantType === 'till' ? 'till' : 'paybill';
  const rawMerchantCode = String(saved.merchantCode || '').trim() || envMerchantCode;
  const merchantCode =
    isSasaPay
      ? (defaultMerchantType === 'till' ? tillCode || paybillCode : paybillCode || tillCode) || rawMerchantCode
      : rawMerchantCode;
  const effectiveCallbackUrl = String(saved.callbackUrl || '').trim() || envCallbackUrl;
  const shortcode = String(saved.shortcode || '').trim();
  const passkey = String(saved.passkey || '').trim();

  const depositCredentialsReady =
    provider === 'sasapay'
      ? Boolean(apiKey && secretKey && merchantCode)
      : provider === 'astropay'
      ? Boolean(apiKey && secretKey)
      : provider === 'paystack'
      ? Boolean(secretKey || apiKey)
      : provider === 'daraja'
      ? Boolean(apiKey && secretKey && shortcode && passkey)
      : Boolean(apiKey);

  const withdrawCredentialsReady =
    provider === 'sasapay'
      ? Boolean(apiKey && secretKey && merchantCode)
      : provider === 'astropay'
      ? Boolean(apiKey && secretKey)
      : provider === 'paystack'
      ? Boolean(secretKey)
      : provider === 'daraja'
      ? Boolean(apiKey && secretKey && shortcode && saved.initiatorName && saved.securityCredential)
      : Boolean(secretKey || apiKey);

  const depositConfigured = Boolean(effectiveEnabled && saved.allowDeposit && depositCredentialsReady);
  const withdrawConfigured = Boolean(effectiveEnabled && saved.allowWithdraw && withdrawCredentialsReady);

  return {
    ...saved,
    enabled: effectiveEnabled,
    environment: resolvedEnv,
    baseUrl: resolvedBaseUrl,
    apiKey,
    secretKey,
    webhookSecret,
    callbackUrl: effectiveCallbackUrl,
    usingEnvCredentials,
    merchantCode,
    paybillCode,
    tillCode,
    defaultMerchantType,
    shortcode,
    passkey,
    depositCredentialsReady,
    withdrawCredentialsReady,
    depositConfigured,
    withdrawConfigured,
  };
}

function getActiveGatewayList() {
  return [getGatewayRuntimeConfig('sasapay'), getGatewayRuntimeConfig('astropay')];
}

function resolvePaymentConfig(
  operation: 'deposit' | 'withdraw',
  requestedProvider?: string
) {
  const reqId = String(requestedProvider || '').trim().toLowerCase();
  if (reqId === 'astropay' || reqId === 'sasapay') {
    const chosen = getGatewayRuntimeConfig(reqId);
    if (operation === 'deposit' ? chosen.depositConfigured : chosen.withdrawConfigured) {
      return chosen;
    }
  }
  const primaryId = adminIntegrationsStore.payment.primaryProvider;
  if (primaryId === 'astropay' || primaryId === 'sasapay') {
    const primary = getGatewayRuntimeConfig(primaryId);
    if (operation === 'deposit' ? primary.depositConfigured : primary.withdrawConfigured) {
      return primary;
    }
  }
  const sasa = getGatewayRuntimeConfig('sasapay');
  const astro = getGatewayRuntimeConfig('astropay');
  if (operation === 'deposit') {
    if (sasa.depositConfigured) return sasa;
    if (astro.depositConfigured) return astro;
    return sasa;
  }
  if (sasa.withdrawConfigured) return sasa;
  if (astro.withdrawConfigured) return astro;
  return sasa;
}

function getPaymentConfig() {
  const primary = resolvePaymentConfig('deposit');
  const all = getActiveGatewayList();
  const depositConfigured = all.some((g) => g.depositConfigured);
  const withdrawConfigured = all.some((g) => g.withdrawConfigured);
  const webhookConfigured = all.some(
    (g) => g.enabled && Boolean(g.callbackUrl || g.webhookSecret)
  );
  const activeGateways = all
    .filter((g) => g.depositConfigured || g.withdrawConfigured)
    .map((g) => ({
      id: g.provider,
      label: g.label,
      allowDeposit: g.depositConfigured,
      allowWithdraw: g.withdrawConfigured,
      depositConfigured: g.depositConfigured,
      withdrawConfigured: g.withdrawConfigured,
    }));
  return {
    ...primary,
    depositConfigured,
    withdrawConfigured,
    webhookConfigured,
    activeGateways,
  };
}

function getSportsConfig(req?: express.Request) {
  const saved = adminIntegrationsStore.sports;
  const resolvedFallback = resolveSportsApiBaseUrl({
    savedBaseUrl: saved.baseUrl,
    env: process.env as Record<string, string | undefined>,
    requestOrigin: req ? extractRequestOrigin(req.headers) : undefined,
    isProduction: process.env.NODE_ENV === 'production',
  });
  const fallbackBase = resolvedFallback.ok ? resolvedFallback.baseUrl : '';
  const rawFixturesEndpoint = sanitizeApiPath(
    saved.fixturesEndpoint,
    '/api/v1/fixtures?sport={sport}&date={date}&limit=500'
  );
  const upgradedFixturesEndpoint =
    (saved.provider || 'sportscore') === 'sportscore' &&
    rawFixturesEndpoint.includes('/api/v1/fixtures') &&
    !rawFixturesEndpoint.includes('limit=')
      ? `${rawFixturesEndpoint}${rawFixturesEndpoint.includes('?') ? '&' : '?'}limit=500`
      : rawFixturesEndpoint;
  return {
    provider: saved.provider || 'sportscore',
    baseUrl: sanitizeExternalApiBaseUrl(saved.baseUrl, fallbackBase),
    apiKey: (saved.apiKey || process.env.SPORTSCORE_API_KEY || '').trim(),
    apiKeyHeader: sanitizeHeaderName(saved.apiKeyHeader, 'X-Api-Key'),
    liveEndpoint: sanitizeApiPath(saved.liveEndpoint, '/api/v1/{sport}/live'),
    fixturesEndpoint: upgradedFixturesEndpoint,
  };
}

function isSafeReference(ref: string): boolean {
  return /^[a-zA-Z0-9_-]{3,80}$/.test(ref);
}

// ---------------------------------------------------------------------------
// Live Sportsbook Helpers
// ---------------------------------------------------------------------------
function clampOdds(val: number): number {
  return Math.max(1.04, Math.min(25, Number(val.toFixed(2))));
}

function deriveMarketsFrom1X2(
  id: string,
  o1: number,
  ox: number,
  o2: number,
  overOdds: number,
  underOdds: number
) {
  const p1 = 1 / o1;
  const px = 1 / ox;
  const p2 = 1 / o2;
  const dc1x = clampOdds(1 / Math.min(0.95, (p1 + px) * 0.96));
  const dc12 = clampOdds(1 / Math.min(0.95, (p1 + p2) * 0.96));
  const dcx2 = clampOdds(1 / Math.min(0.95, (px + p2) * 0.96));

  const gg = clampOdds(overOdds * 0.94);
  const ng = clampOdds(underOdds * 0.96);

  return {
    '1X2': [
      { id: `${id}-1`, label: 'Home Win (1)', shortLabel: '1', odds: o1, market: '1X2' },
      { id: `${id}-X`, label: 'Draw (X)', shortLabel: 'X', odds: ox, market: '1X2' },
      { id: `${id}-2`, label: 'Away Win (2)', shortLabel: '2', odds: o2, market: '1X2' },
    ],
    DC: [
      { id: `${id}-1X`, label: 'Home or Draw (1X)', shortLabel: '1X', odds: dc1x, market: 'DC' },
      { id: `${id}-12`, label: 'Home or Away (12)', shortLabel: '12', odds: dc12, market: 'DC' },
      { id: `${id}-X2`, label: 'Draw or Away (X2)', shortLabel: 'X2', odds: dcx2, market: 'DC' },
    ],
    OU25: [
      { id: `${id}-O25`, label: 'Over 2.5 Goals', shortLabel: 'Ov 2.5', odds: overOdds, market: 'OU25' },
      { id: `${id}-U25`, label: 'Under 2.5 Goals', shortLabel: 'Un 2.5', odds: underOdds, market: 'OU25' },
    ],
    BTTS: [
      { id: `${id}-GG`, label: 'Both Teams Score (GG)', shortLabel: 'GG', odds: gg, market: 'BTTS' },
      { id: `${id}-NG`, label: 'No Goal-Goal (NG)', shortLabel: 'NG', odds: ng, market: 'BTTS' },
    ],
  };
}

type ServerSportId =
  | 'football'
  | 'basketball'
  | 'tennis'
  | 'rugby'
  | 'cricket'
  | 'hockey'
  | 'handball'
  | 'table_tennis'
  | 'esoccer'
  | 'baseball'
  | 'american_football'
  | 'volleyball'
  | 'mma';

const SPORTSCORE_SPORTS: ServerSportId[] = [
  'football',
  'basketball',
  'tennis',
  'rugby',
  'cricket',
  'hockey',
  'handball',
  'table_tennis',
  'esoccer',
  'baseball',
  'american_football',
  'volleyball',
  'mma',
];

function getSportDurationMs(sport: string): number {
  switch (sport) {
    case 'football':
      return 115 * 60_000;
    case 'basketball':
      return 140 * 60_000;
    case 'tennis':
      return 120 * 60_000;
    case 'rugby':
      return 105 * 60_000;
    case 'cricket':
      return 210 * 60_000;
    case 'hockey':
      return 150 * 60_000;
    case 'handball':
      return 95 * 60_000;
    case 'table_tennis':
      return 45 * 60_000;
    case 'esoccer':
      return 18 * 60_000;
    case 'baseball':
      return 190 * 60_000;
    case 'american_football':
      return 195 * 60_000;
    case 'volleyball':
      return 110 * 60_000;
    case 'mma':
      return 30 * 60_000;
    case 'virtuals':
      return 3 * 60_000;
    default:
      return 115 * 60_000;
  }
}

function formatNairobiDateTime(ms: number): string {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Africa/Nairobi',
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(new Date(ms));
    const get = (t: string) => parts.find((p) => p.type === t)?.value || '00';
    return `${get('day')}/${get('month')}, ${get('hour')}:${get('minute')}`;
  } catch {
    return 'Upcoming';
  }
}

interface SportScoreOutcomeRecord {
  id: string;
  sport: ServerSportId;
  homeTeam: string;
  awayTeam: string;
  status: 'upcoming' | 'live' | 'finished';
  liveMinute?: string;
  homeScore?: number;
  awayScore?: number;
  startTimeMs: number;
  endTimeMs: number;
  updatedAt: number;
}

const sportScoreOutcomeIndex = new Map<string, SportScoreOutcomeRecord>();

function normalizeTeamMatchKey(home: string, away: string): string {
  return `${home.trim().toLowerCase()}::${away.trim().toLowerCase()}`;
}

function deterministicFallbackOdds(seedStr: string) {
  let hash = 0;
  for (let i = 0; i < seedStr.length; i += 1) {
    hash = (hash * 31 + seedStr.charCodeAt(i)) % 1000;
  }
  const o1 = clampOdds(1.55 + (hash % 180) / 100);
  const ox = clampOdds(3.05 + (hash % 90) / 100);
  const o2 = clampOdds(1.85 + ((999 - hash) % 240) / 100);
  const over = clampOdds(1.65 + (hash % 65) / 100);
  const under = clampOdds(1.72 + ((hash + 37) % 65) / 100);
  return { o1, ox, o2, over, under };
}

function getNairobiDateISO(offsetDays = 0): string {
  const target = new Date(Date.now() + offsetDays * 86_400_000);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Nairobi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(target);
}

function safeHttpUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function parseScoreNumber(raw: unknown): number | undefined {
  if (raw === null || raw === undefined) return undefined;
  const str = String(raw).trim();
  if (!str || str === '-') return undefined;
  // Support cricket scores like "258/6" by taking leading runs integer
  const match = str.match(/^(\d+)/);
  if (!match) return undefined;
  const num = Number(match[1]);
  return Number.isFinite(num) ? num : undefined;
}

interface SportScoreRawMatch {
  home?: string;
  away?: string;
  home_logo?: string;
  away_logo?: string;
  home_score?: string | number | null;
  away_score?: string | number | null;
  status?: string;
  status_text?: string;
  coverage_mlive?: boolean;
  live_minute?: string | number | null;
  time?: string;
  competition?: string;
  competition_logo?: string;
  url?: string;
  home_slug?: string;
  away_slug?: string;
  competition_slug?: string;
  competition_popular?: boolean;
  country?: string;
  country_logo?: string;
}

const sleepMs = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

async function fetchSportScoreEndpoint(
  endpointOrUrl: string,
  overrideConfig?: { baseUrl: string; apiKey: string; apiKeyHeader: string }
): Promise<SportScoreRawMatch[]> {
  const cfg = overrideConfig || getSportsConfig();
  let targetUrl = '';
  const trimmedTarget = String(endpointOrUrl || '').trim();
  if (/^https?:\/\//i.test(trimmedTarget)) {
    try {
      targetUrl = new URL(trimmedTarget).toString();
    } catch {
      console.error('[Sports API] Invalid absolute URL skipped:', redactUrlForLogs(trimmedTarget));
      return [];
    }
  } else {
    const resolved = resolveSportsApiBaseUrl({
      savedBaseUrl: cfg.baseUrl,
      env: process.env as Record<string, string | undefined>,
      isProduction: process.env.NODE_ENV === 'production',
    });
    if (!resolved.ok) {
      console.warn(`[Sports API] Skipping relative endpoint "${trimmedTarget}": ${resolved.error}`);
      return [];
    }
    try {
      targetUrl = new URL(
        trimmedTarget.startsWith('/') ? trimmedTarget : `/${trimmedTarget}`,
        resolved.baseUrl
      ).toString();
    } catch (err) {
      console.error(
        `[Sports API] Failed to construct URL from base="${resolved.baseUrl}" path="${trimmedTarget}":`,
        err instanceof Error ? err.message : err
      );
      return [];
    }
  }

  const headers: Record<string, string> = {
    Accept: 'application/json',
    'User-Agent': 'Mozilla/5.0 (compatible; SwariBetBot/1.0; +https://swaribet.shop)',
  };
  if (cfg.apiKey) {
    if (cfg.apiKeyHeader.toLowerCase() === 'authorization' && !cfg.apiKey.toLowerCase().startsWith('bearer ')) {
      headers[cfg.apiKeyHeader] = `Bearer ${cfg.apiKey}`;
    } else {
      headers[cfg.apiKeyHeader] = cfg.apiKey;
    }
  }

  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const res = await fetch(targetUrl, {
        headers,
        signal: AbortSignal.timeout(8500),
      });
      if ((res.status === 429 || res.status === 503) && attempt < 2) {
        await sleepMs(attempt === 0 ? 550 : 1250);
        continue;
      }
      if (!res.ok) {
        console.warn(`[Sports API] Upstream HTTP ${res.status} from ${redactUrlForLogs(targetUrl)}`);
        return [];
      }
      const json = (await res.json()) as
        | SportScoreRawMatch[]
        | { matches?: SportScoreRawMatch[]; response?: SportScoreRawMatch[]; data?: SportScoreRawMatch[] };
      if (Array.isArray(json)) return json;
      if (Array.isArray(json?.matches)) return json.matches;
      if (Array.isArray(json?.response)) return json.response;
      if (Array.isArray(json?.data)) return json.data;
      return [];
    } catch (err) {
      if (attempt < 2) {
        await sleepMs(400);
        continue;
      }
      console.error(
        `[Sports API] Request failed for ${redactUrlForLogs(targetUrl)}:`,
        err instanceof Error ? err.message : err
      );
      return [];
    }
  }
  return [];
}

function parseMatchStartMs(ev: SportScoreRawMatch, isLive: boolean): number {
  if (ev.time) {
    const parsed = new Date(ev.time).getTime();
    if (Number.isFinite(parsed) && parsed > 0) {
      return parsed;
    }
  }
  if (isLive) {
    const liveMin = parseInt(String(ev.live_minute || '25'), 10);
    const elapsedMin = Number.isFinite(liveMin) && liveMin > 0 ? liveMin : 25;
    return Date.now() - elapsedMin * 60_000;
  }
  return 0;
}

function getServerLeaguePriorityRank(leagueRaw: string, countryRaw: string, isPopular: boolean): number {
  const lg = String(leagueRaw || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const ct = String(countryRaw || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const isEngland = ct === 'england' || ct === 'uk' || lg.startsWith('english') || lg.startsWith('efl');

  if (lg === 'englishpremierleague' || (lg === 'premierleague' && (!ct || ct === 'england'))) return 1;
  if (
    lg === 'eflchampionship' ||
    lg === 'englishfootballleaguechampionship' ||
    lg === 'englishchampionship' ||
    (lg === 'championship' && (!ct || isEngland))
  ) {
    return 2;
  }
  if (
    lg === 'eflleagueone' ||
    lg === 'englishfootballleagueone' ||
    lg === 'englishleagueone' ||
    (lg === 'leagueone' && (!ct || isEngland))
  ) {
    return 3;
  }
  if (
    lg === 'eflleaguetwo' ||
    lg === 'englishfootballleaguetwo' ||
    lg === 'englishleaguetwo' ||
    (lg === 'leaguetwo' && (!ct || isEngland))
  ) {
    return 4;
  }
  if (
    (lg === 'englishnationalleague' || (lg === 'nationalleague' && (!ct || isEngland))) &&
    !lg.includes('north') &&
    !lg.includes('south')
  ) {
    return 5;
  }
  if (
    lg.includes('nationalleaguenorth') ||
    lg.includes('nationalleaguesouth') ||
    (lg.includes('nationalleague') && (lg.includes('north') || lg.includes('south')))
  ) {
    return 6;
  }
  if (lg.includes('championsleague') && !lg.includes('women') && !lg.includes('youth')) return 7;
  if (lg.includes('europaleague') || lg.includes('conferenceleague')) return 8;
  if (lg === 'laliga' || lg === 'spanishlaliga' || (lg.includes('laliga') && !lg.includes('2') && !lg.includes('women'))) return 9;
  if (lg === 'seriea' || lg === 'italianseriea') return 10;
  if (lg === 'bundesliga' || lg === 'germanbundesliga') return 11;
  if (lg === 'ligue1' || lg === 'frenchligue1' || lg.includes('coupedefrance')) return 12;
  if (lg.includes('fkfpremier') || (lg.includes('premierleague') && ct === 'kenya')) return 13;
  if (
    lg.includes('eredivisie') ||
    lg.includes('primeiraliga') ||
    lg.includes('belgianproleague') ||
    lg === 'laliga2' ||
    lg.includes('segundadivision')
  ) {
    return 14;
  }
  if (lg.includes('cafchampions') || lg.includes('cafconfederation') || lg.includes('superleague')) return 15;
  if (lg === 'nba' || lg.includes('euroleague') || lg.includes('atp') || lg.includes('ipl')) return 16;
  return isPopular ? 40 : 100;
}

const EXCLUDED_STATUS_TEXT_RE =
  /\b(finished|ended|ft|aet|pen|cancelled|canceled|postponed|delayed|abandoned|abnormal|suspended|interrupted|walkover|awarded|to be determined|tbd|end of day|stumps|not played|retired)\b/i;

function isFreshSportsbookMatch(match: {
  isLive?: boolean;
  isFinished?: boolean;
  sport?: string;
  startTimeMs?: number;
}, nowMs = Date.now()): boolean {
  if (match.isFinished) return false;
  const startMs = typeof match.startTimeMs === 'number' && Number.isFinite(match.startTimeMs) ? match.startTimeMs : 0;
  if (match.isLive) {
    if (startMs <= 0) return true;
    const maxLiveAgeMs = match.sport === 'cricket' ? 48 * 3600_000 : 4 * 3600_000;
    return nowMs - startMs <= maxLiveAgeMs;
  }
  // Strictly real-time upcoming matches only (never show past/outdated kickoffs)
  return startMs >= nowMs;
}

function buildSportScoreMatchId(
  sport: ServerSportId,
  ev: SportScoreRawMatch,
  homeName: string,
  awayName: string,
  startTimeMs: number
): string {
  const slugBase =
    ev.url ||
    `${sport}-${ev.home_slug || homeName}-${ev.away_slug || awayName}-${ev.time || ''}`;
  const slugPart = slugBase
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 56);
  const compKey = String(ev.competition_slug || ev.competition || '').trim().toLowerCase();
  const timeBucket = startTimeMs > 0 ? Math.floor(startTimeMs / 60000) : 0;
  const hashSeed = `${sport}|${ev.url || ''}|${compKey}|${homeName.toLowerCase()}|${awayName.toLowerCase()}|${timeBucket}`;
  const shortHash = crypto.createHash('sha1').update(hashSeed).digest('hex').slice(0, 8);
  return `sc-${sport}-${slugPart || 'match'}-${shortHash}`;
}

function recordSportScoreOutcome(sport: ServerSportId, ev: SportScoreRawMatch) {
  const homeName = String(ev.home || '').trim();
  const awayName = String(ev.away || '').trim();
  if (!homeName || !awayName) return;
  const rawStatus = String(ev.status || '').toLowerCase();
  if (rawStatus === 'cancelled' || rawStatus === 'postponed') return;

  const isFinished =
    rawStatus === 'finished' ||
    rawStatus === 'ended' ||
    rawStatus === 'ft' ||
    rawStatus === 'aet' ||
    rawStatus === 'pen';
  const isLive = !isFinished && rawStatus === 'live';
  const startTimeMs = parseMatchStartMs(ev, isLive || isFinished);
  const cleanId = buildSportScoreMatchId(sport, ev, homeName, awayName, startTimeMs);
  const endTimeMs = startTimeMs + getSportDurationMs(sport);

  const liveMinStr =
    ev.live_minute !== null && ev.live_minute !== undefined && String(ev.live_minute).trim() !== ''
      ? `${String(ev.live_minute).trim()}'`
      : undefined;

  const rec: SportScoreOutcomeRecord = {
    id: cleanId,
    sport,
    homeTeam: homeName,
    awayTeam: awayName,
    status: isFinished ? 'finished' : isLive ? 'live' : 'upcoming',
    liveMinute: isLive ? liveMinStr || ev.status_text || 'Live' : isFinished ? 'FT' : undefined,
    homeScore: parseScoreNumber(ev.home_score),
    awayScore: parseScoreNumber(ev.away_score),
    startTimeMs,
    endTimeMs,
    updatedAt: Date.now(),
  };

  sportScoreOutcomeIndex.set(cleanId, rec);
  sportScoreOutcomeIndex.set(normalizeTeamMatchKey(homeName, awayName), rec);
}

function mapSportScoreMatch(sport: ServerSportId, ev: SportScoreRawMatch) {
  recordSportScoreOutcome(sport, ev);

  const status = String(ev.status || '').toLowerCase().trim();
  const statusText = String(ev.status_text || '').trim();
  if (
    status === 'finished' ||
    status === 'ended' ||
    status === 'ft' ||
    status === 'aet' ||
    status === 'pen' ||
    status === 'cancelled' ||
    status === 'canceled' ||
    status === 'postponed' ||
    status === 'delayed' ||
    status === 'abandoned' ||
    status === 'abnormal' ||
    status === 'suspended' ||
    EXCLUDED_STATUS_TEXT_RE.test(statusText)
  ) {
    return null;
  }

  const homeName = String(ev.home || '').trim();
  const awayName = String(ev.away || '').trim();
  if (!homeName || !awayName) return null;

  const isLive = status === 'live';
  const now = Date.now();
  const startTimeMs = parseMatchStartMs(ev, isLive);

  // Reject undated, past-kickoff non-live fixtures and stale live fixtures
  if (!isLive) {
    if (!startTimeMs || startTimeMs < now) return null;
    // Also skip matches more than 7 days out
    if (startTimeMs > now + 7 * 86_400_000) return null;
  } else {
    const maxLiveAgeMs = sport === 'cricket' ? 12 * 3600_000 : 4 * 3600_000;
    if (startTimeMs > 0 && now - startTimeMs > maxLiveAgeMs) return null;
  }

  const cleanId = buildSportScoreMatchId(sport, ev, homeName, awayName, startTimeMs);
  const odds = deterministicFallbackOdds(`${sport}-${homeName}-${awayName}`);

  const endTimeMs = startTimeMs + getSportDurationMs(sport);
  const startTimeLabel = formatNairobiDateTime(startTimeMs);
  const endTimeLabel = formatNairobiDateTime(endTimeMs);

  const liveMinStr =
    ev.live_minute !== null && ev.live_minute !== undefined && String(ev.live_minute).trim() !== ''
      ? `${String(ev.live_minute).trim()}'`
      : undefined;
  const liveMinute = isLive ? liveMinStr || statusText || 'Live' : undefined;

  const drawOdds =
    sport === 'football' ? odds.ox : sport === 'cricket' ? 14.0 : sport === 'basketball' ? 12.5 : 18.0;

  const detailPath =
    typeof ev.url === 'string' && /^\/[a-z]+\/match\/[a-z0-9\-_]+\/[a-z0-9]+\/?$/i.test(ev.url.trim())
      ? ev.url.trim()
      : undefined;

  const leagueName = String(ev.competition || sport.toUpperCase());
  const countryName = String(ev.country || 'International') || 'International';
  const leagueRank = getServerLeaguePriorityRank(leagueName, countryName, Boolean(ev.competition_popular));
  const isHighlightLeague = Boolean(ev.competition_popular || leagueRank <= 15);

  return {
    _ts: startTimeMs,
    _popular: isHighlightLeague,
    _leagueRank: leagueRank,
    item: {
      id: cleanId,
      sport,
      league: leagueName,
      country: countryName,
      leagueLogo: safeHttpUrl(ev.competition_logo),
      countryLogo: safeHttpUrl(ev.country_logo),
      competitionSlug:
        typeof ev.competition_slug === 'string' ? ev.competition_slug.slice(0, 80) : undefined,
      detailPath,
      homeTeam: homeName,
      awayTeam: awayName,
      homeLogo: safeHttpUrl(ev.home_logo),
      awayLogo: safeHttpUrl(ev.away_logo),
      kickoff: isLive ? 'Live' : startTimeLabel,
      startTimeMs,
      endTimeMs,
      startTimeLabel,
      endTimeLabel,
      isLive,
      isFinished: false,
      liveMinute,
      homeScore: isLive ? parseScoreNumber(ev.home_score) : undefined,
      awayScore: isLive ? parseScoreNumber(ev.away_score) : undefined,
      marketCount: sport === 'football' ? 54 : sport === 'basketball' ? 17 : 10,
      boosted: Boolean(isLive || isHighlightLeague),
      source: 'sportscore',
      markets: deriveMarketsFrom1X2(cleanId, odds.o1, drawOdds, odds.o2, odds.over, odds.under),
    },
  };
}

function mapFinishedFootballResult(ev: SportScoreRawMatch) {
  const status = String(ev.status || '').toLowerCase();
  if (
    status !== 'finished' &&
    status !== 'ended' &&
    status !== 'ft' &&
    status !== 'aet' &&
    status !== 'pen'
  ) {
    return null;
  }
  const homeTeam = String(ev.home || '').trim();
  const awayTeam = String(ev.away || '').trim();
  const homeScore = parseScoreNumber(ev.home_score);
  const awayScore = parseScoreNumber(ev.away_score);
  if (!homeTeam || !awayTeam || homeScore === undefined || awayScore === undefined) return null;

  const slugBase =
    ev.url ||
    `football-${ev.home_slug || homeTeam}-${ev.away_slug || awayTeam}-${ev.time || ''}`;
  const id = `sc-football-${slugBase.replace(/[^a-zA-Z0-9_-]/g, '-').replace(/-+/g, '-').slice(0, 72)}`;
  const startTimeMs = parseMatchStartMs(ev, true);
  const detailPath =
    typeof ev.url === 'string' && /^\/football\/match\/[a-z0-9\-_]+\/[a-z0-9]+\/?$/i.test(ev.url.trim())
      ? ev.url.trim()
      : undefined;

  return {
    id,
    league: String(ev.competition || 'Football'),
    country: String(ev.country || 'International') || 'International',
    leagueLogo: safeHttpUrl(ev.competition_logo),
    countryLogo: safeHttpUrl(ev.country_logo),
    homeTeam,
    awayTeam,
    homeLogo: safeHttpUrl(ev.home_logo),
    awayLogo: safeHttpUrl(ev.away_logo),
    homeScore,
    awayScore,
    statusText: String(ev.status_text || 'FT').trim() || 'FT',
    startTimeMs,
    startTimeLabel: formatNairobiDateTime(startTimeMs),
    detailPath,
    _popular: Boolean(ev.competition_popular),
  };
}

let sportScoreInFlight: Promise<{ matches: any[]; finishedMatches: any[]; footballProvider: string }> | null = null;
let staleSportsbookSnapshot: { matches: any[]; finishedMatches: any[]; footballProvider: string } | null = null;

function resolveSportsEndpointPath(template: string, sport: ServerSportId, dateIso?: string): string {
  const safeBase = 'https://placeholder.invalid';
  const built = template.includes('live')
    ? buildLiveMatchesRequestUrl({ baseUrl: safeBase, endpointTemplate: template, sport })
    : buildFixturesRequestUrl({
        baseUrl: safeBase,
        endpointTemplate: template,
        sport,
        date: dateIso || getNairobiDateISO(0),
      });
  const parsed = new URL(built.url);
  return `${parsed.pathname}${parsed.search}`;
}

async function getSportScoreFixturesForDay(
  sport: ServerSportId,
  dateIso: string,
  statusFilter?: 'upcoming' | 'live' | 'finished'
): Promise<SportScoreRawMatch[]> {
  const sportsCfg = getSportsConfig();
  if (!sportsCfg.baseUrl) {
    return [];
  }
  const fKey = `sportscore_fixtures_${sport}_${dateIso}_${statusFilter || 'all'}`;
  const hit = cache.get(fKey);
  if (hit && hit.expiresAt > Date.now()) {
    return hit.data as SportScoreRawMatch[];
  }
  let targetUrl = '';
  try {
    targetUrl = buildFixturesRequestUrl({
      baseUrl: sportsCfg.baseUrl,
      endpointTemplate: sportsCfg.fixturesEndpoint,
      sport,
      date: dateIso,
      limit: 500,
      status: statusFilter,
    }).url;
  } catch (err) {
    console.warn('[Sports API] Could not build fixtures URL:', err instanceof Error ? err.message : err);
    return [];
  }
  const rows = await fetchSportScoreEndpoint(targetUrl, sportsCfg);
  if (rows.length > 0) {
    const ttlMs = statusFilter === 'live' ? 45_000 : statusFilter === 'upcoming' ? 2 * 60_000 : 5 * 60_000;
    cache.set(fKey, { expiresAt: Date.now() + ttlMs, data: rows });
  }
  return rows;
}

function isSameServerBaseUrl(candidateBaseUrl: string): boolean {
  if (!candidateBaseUrl) return false;
  try {
    const candidateOrigin = new URL(candidateBaseUrl).origin;
    const ownOrigins = [process.env.RENDER_EXTERNAL_URL, process.env.APP_URL]
      .filter((v): v is string => Boolean(v && !String(v).includes('MY_APP_URL')))
      .map((v) => {
        try {
          return new URL(v).origin;
        } catch {
          return '';
        }
      })
      .filter(Boolean);
    return ownOrigins.includes(candidateOrigin);
  } catch {
    return false;
  }
}

function triggerSportsbookRefresh(): Promise<{ matches: any[]; finishedMatches: any[]; footballProvider: string }> {
  if (sportScoreInFlight) {
    return sportScoreInFlight;
  }

  const sportsCfg = getSportsConfig();
  const key = 'sportscore_all_matches_v4';
  const useCustomFeed =
    sportsCfg.provider === 'custom' &&
    Boolean(sportsCfg.baseUrl) &&
    !sportsCfg.baseUrl.includes('sportscore.com') &&
    !isSameServerBaseUrl(sportsCfg.baseUrl);

  sportScoreInFlight = (async () => {
    try {
      const todayIso = getNairobiDateISO(0);
      // 100% Free-forever worldwide feeds (ESPN + OpenLigaDB + TheSportsDB) — SportScore removed
      const freeFeeds = await fetchAllFreeForeverWorldwideFeeds().catch(() => null);
      const dedupedBySport = new Map<
        ServerSportId,
        Map<string, { priority: number; _ts: number; _popular: boolean; _leagueRank: number; item: any }>
      >();
      const finishedFootballMap = new Map<string, ReturnType<typeof mapFinishedFootballResult> & object>();

      for (const sport of SPORTSCORE_SPORTS) {
        dedupedBySport.set(
          sport,
          new Map<
            string,
            { priority: number; _ts: number; _popular: boolean; _leagueRank: number; item: any }
          >()
        );
      }

      const activeFreeSources: string[] = [];

      // Optional Admin-configured external custom REST feed (never SportScore or self-loop)
      if (useCustomFeed) {
        activeFreeSources.push('custom');
        for (const sport of SPORTSCORE_SPORTS) {
          const sportMap = dedupedBySport.get(sport)!;
          let liveUrl = '';
          try {
            liveUrl = buildLiveMatchesRequestUrl({
              baseUrl: sportsCfg.baseUrl,
              endpointTemplate: sportsCfg.liveEndpoint,
              sport,
            }).url;
          } catch {
            continue;
          }
          const liveRows = await fetchSportScoreEndpoint(liveUrl, sportsCfg);
          for (const raw of liveRows) {
            const mapped = mapSportScoreMatch(sport, raw);
            if (mapped) {
              sportMap.set(mapped.item.id, { priority: 10, ...mapped });
            }
          }
        }
      }

      if (freeFeeds) {
        if (freeFeeds.sourceCounts.livescore > 0) activeFreeSources.push('livescore');
        if (freeFeeds.sourceCounts.sportscore > 0) activeFreeSources.push('sportscore');
        if (freeFeeds.sourceCounts.espn > 0) activeFreeSources.push('espn');
        if (freeFeeds.sourceCounts.openligadb > 0) activeFreeSources.push('openligadb');
        if (freeFeeds.sourceCounts.thesportsdb > 0) activeFreeSources.push('thesportsdb');
        if (freeFeeds.sourceCounts.openfootball > 0) activeFreeSources.push('openfootball');

        const recordFreeOutcome = (ev: FreeFeedNormalizedMatch) => {
          const endTimeMs = ev.startTimeMs + getSportDurationMs(ev.sport);
          const rec: SportScoreOutcomeRecord = {
            id: ev.id,
            sport: ev.sport,
            homeTeam: ev.homeTeam,
            awayTeam: ev.awayTeam,
            status: ev.isFinished ? 'finished' : ev.isLive ? 'live' : 'upcoming',
            liveMinute: ev.liveMinute,
            homeScore: ev.homeScore,
            awayScore: ev.awayScore,
            startTimeMs: ev.startTimeMs,
            endTimeMs,
            updatedAt: Date.now(),
          };
          sportScoreOutcomeIndex.set(ev.id, rec);
          const fuzzyKey = normalizeTeamMatchKey(ev.homeTeam, ev.awayTeam);
          const existingOutcome = sportScoreOutcomeIndex.get(fuzzyKey);
          if (!existingOutcome || ev.isFinished || (ev.isLive && existingOutcome.status === 'upcoming')) {
            sportScoreOutcomeIndex.set(fuzzyKey, rec);
          }
        };

        for (const ev of freeFeeds.activeMatches) {
          recordFreeOutcome(ev);
          const sportMap = dedupedBySport.get(ev.sport);
          if (!sportMap) continue;

          const cleanClubToken = (raw: string) =>
            raw
              .toLowerCase()
              .normalize('NFD')
              .replace(/[\u0300-\u036f]/g, '')
              .replace(/\b(fc|cf|rc|sc|ac|bc|cd|ud|sd|ca|fk|sk|nk|sv|as|ss|us|afc|cfc|sfc|vfl|vfb|tsg|rcd|cp|ec)\b/g, ' ')
              .replace(/[^a-z0-9]+/g, '')
              .trim();
          const teamsMatchFuzzy = (a: string, b: string) => {
            const ca = cleanClubToken(a);
            const cb = cleanClubToken(b);
            if (!ca || !cb) return false;
            if (ca === cb) return true;
            const shorter = ca.length <= cb.length ? ca : cb;
            const longer = ca.length > cb.length ? ca : cb;
            return shorter.length >= 5 && longer.includes(shorter);
          };

          const fuzzyKey = normalizeTeamMatchKey(ev.homeTeam, ev.awayTeam);
          let matchedExisting: { priority: number; _ts: number; _popular: boolean; _leagueRank: number; item: any } | undefined;

          for (const existing of sportMap.values()) {
            const timeDiff = Math.abs((existing._ts || 0) - ev.startTimeMs);
            if (timeDiff > 36 * 3600_000) continue;
            const exKey = normalizeTeamMatchKey(existing.item.homeTeam, existing.item.awayTeam);
            if (
              exKey === fuzzyKey ||
              (timeDiff <= 4 * 3600_000 &&
                teamsMatchFuzzy(existing.item.homeTeam, ev.homeTeam) &&
                teamsMatchFuzzy(existing.item.awayTeam, ev.awayTeam))
            ) {
              matchedExisting = existing;
              break;
            }
          }

          if (matchedExisting) {
            // Upgrade existing fixture with real bookmaker odds, SportScore match details & missing crests/live scores
            if (ev.realOdds) {
              const fallback = deterministicFallbackOdds(`${ev.sport}-${ev.homeTeam}-${ev.awayTeam}`);
              const drawOdds =
                ev.sport === 'football'
                  ? ev.realOdds.ox ?? fallback.ox
                  : ev.sport === 'cricket'
                  ? 14.0
                  : ev.sport === 'basketball'
                  ? 12.5
                  : 18.0;
              matchedExisting.item.markets = deriveMarketsFrom1X2(
                matchedExisting.item.id,
                ev.realOdds.o1,
                drawOdds,
                ev.realOdds.o2,
                ev.realOdds.over ?? fallback.over,
                ev.realOdds.under ?? fallback.under
              );
              matchedExisting.item.oddsProvider = ev.realOdds.provider || 'ESPN';
            }
            if (!matchedExisting.item.homeLogo && ev.homeLogo) {
              matchedExisting.item.homeLogo = ev.homeLogo;
            }
            if (!matchedExisting.item.awayLogo && ev.awayLogo) {
              matchedExisting.item.awayLogo = ev.awayLogo;
            }
            if (!matchedExisting.item.leagueLogo && ev.leagueLogo) {
              matchedExisting.item.leagueLogo = ev.leagueLogo;
            }
            if (!matchedExisting.item.detailPath && ev.detailPath) {
              matchedExisting.item.detailPath = ev.detailPath;
            }
            if (!matchedExisting.item.competitionSlug && ev.competitionSlug) {
              matchedExisting.item.competitionSlug = ev.competitionSlug;
            }
            if (ev.isLive && !matchedExisting.item.isLive) {
              matchedExisting.item.isLive = true;
              matchedExisting.item.kickoff = 'Live';
              matchedExisting.item.liveMinute = ev.liveMinute || 'Live';
              if (ev.homeScore !== undefined) matchedExisting.item.homeScore = ev.homeScore;
              if (ev.awayScore !== undefined) matchedExisting.item.awayScore = ev.awayScore;
            }
            continue;
          }

          // Brand-new real worldwide match from LiveScore / SportScore / ESPN / OpenLigaDB / TheSportsDB / OpenFootball
          const fallback = deterministicFallbackOdds(`${ev.sport}-${ev.homeTeam}-${ev.awayTeam}`);
          const o1 = ev.realOdds?.o1 ?? fallback.o1;
          const o2 = ev.realOdds?.o2 ?? fallback.o2;
          const drawOdds =
            ev.sport === 'football'
              ? ev.realOdds?.ox ?? fallback.ox
              : ev.sport === 'cricket'
              ? 14.0
              : ev.sport === 'basketball'
              ? 12.5
              : 18.0;
          const endTimeMs = ev.startTimeMs + getSportDurationMs(ev.sport);
          const startTimeLabel = formatNairobiDateTime(ev.startTimeMs);
          const endTimeLabel = formatNairobiDateTime(endTimeMs);
          const leagueRank = getServerLeaguePriorityRank(ev.league, ev.country, Boolean(ev.popular));
          const isHighlightLeague = Boolean(ev.popular || leagueRank <= 15);

          sportMap.set(ev.id, {
            priority: ev.isLive ? 9 : ev.realOdds ? 8 : 5,
            _ts: ev.startTimeMs,
            _popular: isHighlightLeague,
            _leagueRank: leagueRank,
            item: {
              id: ev.id,
              sport: ev.sport,
              league: ev.league,
              country: ev.country,
              leagueLogo: ev.leagueLogo,
              competitionSlug: ev.competitionSlug,
              detailPath: ev.detailPath,
              homeTeam: ev.homeTeam,
              awayTeam: ev.awayTeam,
              homeLogo: ev.homeLogo,
              awayLogo: ev.awayLogo,
              venue: ev.venue,
              referee: ev.referee,
              kickoff: ev.isLive ? 'Live' : startTimeLabel,
              startTimeMs: ev.startTimeMs,
              endTimeMs,
              startTimeLabel,
              endTimeLabel,
              isLive: ev.isLive,
              isFinished: false,
              status: ev.status || (ev.isLive ? 'live' : 'scheduled'),
              statusText: ev.statusText,
              liveMinute: ev.isLive ? ev.liveMinute || 'Live' : undefined,
              livePeriod: ev.isLive ? ev.livePeriod : undefined,
              liveStatsSyncedAtMs: ev.isLive ? ev.liveStatsSyncedAtMs : undefined,
              liveCorners: ev.isLive ? ev.liveCorners : undefined,
              liveYellows: ev.isLive ? ev.liveYellows : undefined,
              liveReds: ev.isLive ? ev.liveReds : undefined,
              homeScore: ev.isLive ? ev.homeScore : undefined,
              awayScore: ev.isLive ? ev.awayScore : undefined,
              marketCount: ev.sport === 'football' ? 54 : ev.sport === 'basketball' ? 17 : 10,
              boosted: Boolean(ev.isLive || isHighlightLeague),
              source: ev.source,
              oddsProvider: ev.realOdds?.provider,
              markets: deriveMarketsFrom1X2(
                ev.id,
                o1,
                drawOdds,
                o2,
                ev.realOdds?.over ?? fallback.over,
                ev.realOdds?.under ?? fallback.under
              ),
            },
          });
        }

        // Merge finished football results from ESPN & OpenLigaDB for Results tab & settlement
        for (const fin of freeFeeds.finishedFootball) {
          recordFreeOutcome(fin);
          const finFullItem = buildFullMatchItemFromNormalized(fin);
          fixtureByIdIndex.set(finFullItem.id, { item: finFullItem, updatedAtMs: Date.now() });
          if (fin.homeScore === undefined || fin.awayScore === undefined) continue;
          const fDedupe = `${normalizeTeamMatchKey(fin.homeTeam, fin.awayTeam)}:${Math.floor(fin.startTimeMs / 86_400_000)}`;
          if (!finishedFootballMap.has(fDedupe)) {
            finishedFootballMap.set(fDedupe, {
              id: fin.id,
              league: fin.league,
              country: fin.country,
              leagueLogo: fin.leagueLogo,
              countryLogo: undefined,
              homeTeam: fin.homeTeam,
              awayTeam: fin.awayTeam,
              homeLogo: fin.homeLogo,
              awayLogo: fin.awayLogo,
              homeScore: fin.homeScore,
              awayScore: fin.awayScore,
              statusText: fin.statusText || 'FT',
              startTimeMs: fin.startTimeMs,
              startTimeLabel: formatNairobiDateTime(fin.startTimeMs),
              detailPath: fin.detailPath,
              _popular: Boolean(fin.popular),
            });
          }
        }

        for (const other of freeFeeds.otherFixtures || []) {
          const fullOther = buildFullMatchItemFromNormalized(other);
          fixtureByIdIndex.set(fullOther.id, { item: fullOther, updatedAtMs: Date.now() });
        }
      }

      const combined: Array<{ priority: number; _ts: number; _popular: boolean; _leagueRank: number; item: any }> = [];
      const getEatDay = (ms: number) =>
        new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Nairobi' }).format(new Date(ms));

      for (const sport of SPORTSCORE_SPORTS) {
        const perSportLimit =
          sport === 'football' ? 600 : sport === 'basketball' ? 240 : sport === 'hockey' ? 120 : 90;
        const entries = Array.from(dedupedBySport.get(sport)?.values() || []);
        entries.sort((a, b) => {
          if (a.item.isLive !== b.item.isLive) return a.item.isLive ? -1 : 1;
          const aToday = getEatDay(a._ts) === todayIso;
          const bToday = getEatDay(b._ts) === todayIso;
          if (aToday !== bToday) return aToday ? -1 : 1;
          if (a._leagueRank !== b._leagueRank) return a._leagueRank - b._leagueRank;
          if (a._popular !== b._popular) return a._popular ? -1 : 1;
          return a._ts - b._ts;
        });
        combined.push(...entries.slice(0, perSportLimit));
      }

      const sportOrderRank = (s: string) => {
        const idx = SPORTSCORE_SPORTS.indexOf(s as ServerSportId);
        return idx >= 0 ? idx : 99;
      };
      combined.sort((a, b) => {
        if (a.item.isLive !== b.item.isLive) return a.item.isLive ? -1 : 1;
        const ra = sportOrderRank(a.item.sport);
        const rb = sportOrderRank(b.item.sport);
        if (ra !== rb) return ra - rb;
        const aToday = getEatDay(a._ts) === todayIso;
        const bToday = getEatDay(b._ts) === todayIso;
        if (aToday !== bToday) return aToday ? -1 : 1;
        if (a._leagueRank !== b._leagueRank) return a._leagueRank - b._leagueRank;
        if (a._popular !== b._popular) return a._popular ? -1 : 1;
        return a._ts - b._ts;
      });

      const finishedMatches = Array.from(finishedFootballMap.values())
        .sort((a, b) => {
          if (a._popular !== b._popular) return a._popular ? -1 : 1;
          return b.startTimeMs - a.startTimeMs;
        })
        .slice(0, 140)
        .map(({ _popular, ...rest }) => rest);

      const result = {
        matches: combined.map((entry) => entry.item),
        finishedMatches,
        footballProvider: activeFreeSources.join('+'),
      };

      cache.set(key, { expiresAt: Date.now() + 90_000, data: result });
      if (result.matches.length > 0 || !staleSportsbookSnapshot) {
        staleSportsbookSnapshot = result;
      }
      const nowStamp = Date.now();
      for (const m of result.matches) {
        if (m?.id) fixtureByIdIndex.set(m.id, { item: m, updatedAtMs: nowStamp });
      }
      if (fixtureByIdIndex.size > 4000) {
        const cutoff = nowStamp - 6 * 3600_000;
        for (const [k, v] of fixtureByIdIndex.entries()) {
          if (v.updatedAtMs < cutoff) fixtureByIdIndex.delete(k);
        }
      }
      const toPersistNeon = [
        ...result.matches.slice(0, 140),
        ...Array.from(fixtureByIdIndex.values())
          .filter((v) => v.updatedAtMs === nowStamp && v.item?.isFinished)
          .slice(0, 80)
          .map((v) => v.item),
      ];
      void upsertFixturesToNeon(toPersistNeon).catch(() => {});
      return result;
    } finally {
      sportScoreInFlight = null;
    }
  })();

  return sportScoreInFlight;
}

const fixtureByIdIndex = new Map<
  string,
  { item: any; details?: any; updatedAtMs: number }
>();

function buildFullMatchItemFromNormalized(ev: FreeFeedNormalizedMatch) {
  const fallback = deterministicFallbackOdds(`${ev.sport}-${ev.homeTeam}-${ev.awayTeam}`);
  const o1 = ev.realOdds?.o1 ?? fallback.o1;
  const o2 = ev.realOdds?.o2 ?? fallback.o2;
  const drawOdds =
    ev.sport === 'football'
      ? ev.realOdds?.ox ?? fallback.ox
      : ev.sport === 'cricket'
      ? 14.0
      : ev.sport === 'basketball'
      ? 12.5
      : 18.0;
  const endTimeMs = ev.startTimeMs + getSportDurationMs(ev.sport);
  const startTimeLabel = formatNairobiDateTime(ev.startTimeMs);
  const endTimeLabel = formatNairobiDateTime(endTimeMs);
  const status =
    ev.status ||
    (ev.isFinished ? 'finished' : ev.isLive ? 'live' : 'scheduled');
  const closed =
    ev.isFinished ||
    status === 'finished' ||
    status === 'postponed' ||
    status === 'cancelled' ||
    status === 'abandoned' ||
    status === 'suspended';

  return {
    id: ev.id,
    sport: ev.sport,
    league: ev.league,
    country: ev.country,
    leagueLogo: ev.leagueLogo,
    competitionSlug: ev.competitionSlug,
    detailPath: ev.detailPath,
    homeTeam: ev.homeTeam,
    awayTeam: ev.awayTeam,
    homeLogo: ev.homeLogo,
    awayLogo: ev.awayLogo,
    venue: ev.venue,
    referee: ev.referee,
    kickoff: ev.isFinished
      ? ev.statusText || 'FT'
      : ev.isLive
      ? 'Live'
      : closed
      ? status.toUpperCase()
      : startTimeLabel,
    startTimeMs: ev.startTimeMs,
    endTimeMs,
    startTimeLabel,
    endTimeLabel,
    isLive: Boolean(ev.isLive),
    isFinished: Boolean(ev.isFinished),
    status,
    statusText: ev.statusText || (ev.isFinished ? 'FT' : undefined),
    liveMinute: ev.isLive ? ev.liveMinute || 'Live' : ev.isFinished ? ev.liveMinute || 'FT' : undefined,
    livePeriod: ev.isLive ? ev.livePeriod : undefined,
    liveStatsSyncedAtMs: ev.liveStatsSyncedAtMs,
    liveCorners: ev.liveCorners,
    liveYellows: ev.liveYellows,
    liveReds: ev.liveReds,
    homeScore: ev.homeScore,
    awayScore: ev.awayScore,
    marketCount: closed ? 0 : ev.sport === 'football' ? 54 : ev.sport === 'basketball' ? 17 : 10,
    boosted: Boolean(!closed && (ev.isLive || ev.popular)),
    source: ev.source,
    oddsProvider: ev.realOdds?.provider,
    markets: deriveMarketsFrom1X2(
      ev.id,
      o1,
      drawOdds,
      o2,
      ev.realOdds?.over ?? fallback.over,
      ev.realOdds?.under ?? fallback.under
    ),
  };
}

function isServerMatchClosed(match: any): { closed: boolean; reason?: string } {
  const st = String(match?.status || '').toLowerCase();
  if (
    match?.isFinished ||
    st === 'finished' ||
    st === 'postponed' ||
    st === 'cancelled' ||
    st === 'abandoned' ||
    st === 'suspended'
  ) {
    return {
      closed: true,
      reason: `Market closed (${match?.statusText || st || 'finished'}).`,
    };
  }
  const rawText = `${match?.statusText || ''} ${match?.liveMinute || ''}`.trim().toUpperCase();
  if (
    /\b(FT|AET|AP|PEN|ENDED|FINAL|FINISHED|POSTP|POSTPONED|CANC|CANCELLED|CANCELED|ABAND|ABANDONED|SUSP|SUSPENDED|AWARDED|WALKOVER)\b/.test(
      rawText
    )
  ) {
    return {
      closed: true,
      reason: `Market closed (${match?.statusText || match?.liveMinute}).`,
    };
  }
  return { closed: false };
}

async function resolveFixtureById(rawId: string): Promise<{
  ok: boolean;
  statusCode: number;
  match?: any;
  details?: any;
  cachedFrom?: 'memory' | 'neon' | 'provider';
  notFound?: boolean;
  temporaryError?: boolean;
  error?: string;
}> {
  const cleanId = String(rawId || '').trim();
  if (!cleanId || !/^[a-zA-Z0-9._:-]{3,140}$/.test(cleanId)) {
    return {
      ok: false,
      statusCode: 400,
      notFound: true,
      error: 'Invalid fixture ID.',
    };
  }

  const memEntry = fixtureByIdIndex.get(cleanId);
  const feedHit = (cache.get('sportscore_all_matches_v4') as CachedEntry<{ matches: any[]; finishedMatches: any[] }> | undefined)?.data;
  const activeHit =
    feedHit?.matches?.find((m) => m.id === cleanId) ||
    staleSportsbookSnapshot?.matches?.find((m) => m.id === cleanId);
  const memMatch = activeHit || memEntry?.item;

  // For LiveScore fixtures, fetch fresh provider details if we have none cached yet or match is live
  const isLiveScoreId = /^ls-[a-z0-9_]+-\d+$/i.test(cleanId);
  if (memMatch && (!isLiveScoreId || (memEntry?.details && !memMatch.isLive))) {
    return {
      ok: true,
      statusCode: 200,
      match: memMatch,
      details: memEntry?.details || null,
      cachedFrom: 'memory',
    };
  }

  // Check Neon PostgreSQL sports_fixtures table
  const neonHit = await getFixtureFromNeonById(cleanId).catch(() => null);
  if (neonHit?.fixture && (!isLiveScoreId || (neonHit.details && !neonHit.fixture.isLive))) {
    fixtureByIdIndex.set(cleanId, {
      item: neonHit.fixture,
      details: neonHit.details || undefined,
      updatedAtMs: neonHit.updatedAtMs,
    });
    return {
      ok: true,
      statusCode: 200,
      match: neonHit.fixture,
      details: neonHit.details || null,
      cachedFrom: 'neon',
    };
  }

  // Live provider lookup for ls-<sport>-<eid> fixtures (live, upcoming, finished, postponed, cancelled, etc.)
  if (isLiveScoreId) {
    const providerRes = await fetchLiveScoreSingleFixture(cleanId);
    if (providerRes.ok && providerRes.fixture) {
      const fullItem = buildFullMatchItemFromNormalized(providerRes.fixture);
      fixtureByIdIndex.set(cleanId, {
        item: fullItem,
        details: providerRes.details || undefined,
        updatedAtMs: Date.now(),
      });
      void upsertSingleFixtureToNeon(fullItem as any, (providerRes.details as any) || null).catch(() => {});
      return {
        ok: true,
        statusCode: 200,
        match: fullItem,
        details: providerRes.details || null,
        cachedFrom: 'provider',
      };
    }

    // Fall back to Neon or stale memory match if provider had a temporary glitch
    if (memMatch || neonHit?.fixture) {
      const fallbackMatch = memMatch || neonHit!.fixture;
      const fallbackDetails = memEntry?.details || neonHit?.details || null;
      return {
        ok: true,
        statusCode: 200,
        match: fallbackMatch,
        details: fallbackDetails,
        cachedFrom: memMatch ? 'memory' : 'neon',
      };
    }

    if (providerRes.temporaryError) {
      return {
        ok: false,
        statusCode: 503,
        temporaryError: true,
        error: providerRes.error || 'Temporary provider connection issue. Please try again.',
      };
    }
    return {
      ok: false,
      statusCode: 404,
      notFound: true,
      error: providerRes.error || 'Fixture could not be found.',
    };
  }

  // Check finished matches snapshot for non-LiveScore IDs
  const finHit =
    feedHit?.finishedMatches?.find((m: any) => m.id === cleanId) ||
    staleSportsbookSnapshot?.finishedMatches?.find((m: any) => m.id === cleanId);
  if (finHit) {
    const fullFin = buildFullMatchItemFromNormalized({
      id: finHit.id,
      sport: 'football',
      source: 'sportscore',
      league: finHit.league || 'Football',
      country: finHit.country || 'International',
      leagueLogo: finHit.leagueLogo,
      detailPath: finHit.detailPath,
      homeTeam: finHit.homeTeam,
      awayTeam: finHit.awayTeam,
      homeLogo: finHit.homeLogo,
      awayLogo: finHit.awayLogo,
      startTimeMs: finHit.startTimeMs || Date.now(),
      isLive: false,
      isFinished: true,
      status: 'finished',
      liveMinute: finHit.statusText || 'FT',
      statusText: finHit.statusText || 'FT',
      homeScore: finHit.homeScore,
      awayScore: finHit.awayScore,
    });
    fixtureByIdIndex.set(cleanId, { item: fullFin, updatedAtMs: Date.now() });
    void upsertSingleFixtureToNeon(fullFin as any, null).catch(() => {});
    return {
      ok: true,
      statusCode: 200,
      match: fullFin,
      details: null,
      cachedFrom: 'memory',
    };
  }

  if (neonHit?.fixture) {
    return {
      ok: true,
      statusCode: 200,
      match: neonHit.fixture,
      details: neonHit.details || null,
      cachedFrom: 'neon',
    };
  }

  return {
    ok: false,
    statusCode: 404,
    notFound: true,
    error: 'Fixture could not be found.',
  };
}

async function getLiveSportsbookMatches(): Promise<{ matches: any[]; finishedMatches: any[]; footballProvider: string }> {
  const key = 'sportscore_all_matches_v4';
  const hit = cache.get(key);
  if (hit && hit.expiresAt > Date.now()) {
    return hit.data as { matches: any[]; finishedMatches: any[]; footballProvider: string };
  }

  // Stale-while-revalidate: serve latest snapshot immediately with zero wait while refreshing in background
  if (staleSportsbookSnapshot && staleSportsbookSnapshot.matches.length > 0) {
    void triggerSportsbookRefresh().catch(() => {});
    return staleSportsbookSnapshot;
  }

  return triggerSportsbookRefresh();
}

function decodeHtmlText(raw: string): string {
  return raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;|&rsquo;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&ndash;/g, '-')
    .replace(/&mdash;/g, '-')
    .replace(/&rsaquo;/g, '›')
    .replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchSportScoreHtml(pagePath: string): Promise<string | null> {
  const cfg = getSportsConfig();
  const baseUrl = cfg.baseUrl.startsWith('https://sportscore.com') ? cfg.baseUrl : 'https://sportscore.com';
  const url = `${baseUrl}${pagePath.startsWith('/') ? pagePath : `/${pagePath}`}`;
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; SwariBetBot/1.0; +https://swaribet.shop)',
        Accept: 'text/html,application/xhtml+xml',
      },
      signal: AbortSignal.timeout(6500),
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

function parseCompetitionListBlock(blockHtml: string) {
  const items: Array<{ name: string; path: string; logo?: string; country?: string }> = [];
  const seen = new Set<string>();
  const linkRe = /<a[^>]+href="(\/football\/competition\/([^/"]+)\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
  let m: RegExpExecArray | null;
  while ((m = linkRe.exec(blockHtml)) !== null) {
    const path = m[1].trim();
    if (seen.has(path)) continue;
    const countrySlug = m[2].replace(/-/g, ' ');
    const country = countrySlug.replace(/\b\w/g, (c) => c.toUpperCase());
    const inner = m[3];
    const imgMatch = inner.match(/<img[^>]+src="([^"]+)"/i);
    const nameMatch = inner.match(/class="sidebar-item_p"[^>]*>([\s\S]*?)<\/span>/i);
    const name = decodeHtmlText(nameMatch ? nameMatch[1] : inner);
    if (!name) continue;
    seen.add(path);
    items.push({
      name,
      path,
      logo: safeHttpUrl(imgMatch?.[1]),
      country,
    });
  }
  return items;
}

function parseFootballHubHtml(html: string) {
  const topCompStart = html.indexOf('Top Competitions');
  const topLeaguesStart = html.indexOf('Top Leagues');
  const allCompStart = html.indexOf('All Competitions');
  const topScorersStart = html.indexOf('Top scorers');

  const topCompBlock =
    topCompStart > -1
      ? html.slice(topCompStart, topLeaguesStart > topCompStart ? topLeaguesStart : topCompStart + 18000)
      : '';
  const topLeaguesBlock =
    topLeaguesStart > -1
      ? html.slice(topLeaguesStart, allCompStart > topLeaguesStart ? allCompStart : topLeaguesStart + 18000)
      : '';

  const topCompetitions = parseCompetitionListBlock(topCompBlock).slice(0, 16);
  const topLeagues = parseCompetitionListBlock(topLeaguesBlock).slice(0, 16);

  const topScorers: Array<{ rank: number; name: string; goals: number; playerLogo?: string; path?: string }> = [];
  if (topScorersStart > -1) {
    const scorerChunk = html.slice(topScorersStart, topScorersStart + 5000);
    const olMatch = scorerChunk.match(/<ol[^>]*>([\s\S]*?)<\/ol>/i);
    if (olMatch) {
      const liRe = /<li[^>]*>([\s\S]*?)<\/li>/gi;
      let liM: RegExpExecArray | null;
      let rank = 1;
      while ((liM = liRe.exec(olMatch[1])) !== null) {
        const liBody = liM[1];
        const imgM = liBody.match(/<img[^>]+src="([^"]+)"/i);
        const linkM = liBody.match(/<a[^>]+href="(\/football\/player\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
        const goalsM = liBody.match(/<b[^>]*>(\d+)<\/b>/i);
        const name = linkM ? decodeHtmlText(linkM[2]) : '';
        const goals = goalsM ? Number(goalsM[1]) : 0;
        if (name && Number.isFinite(goals)) {
          topScorers.push({
            rank,
            name,
            goals,
            playerLogo: safeHttpUrl(imgM?.[1]),
            path: linkM?.[1],
          });
          rank += 1;
        }
      }
    }
  }

  return { topCompetitions, topLeagues, topScorers };
}

function parseCompetitionStandingsHtml(html: string, compPath: string) {
  const h1M = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  const titleM = html.match(/<title>([\s\S]*?)<\/title>/i);
  const slugFallback = compPath
    .split('/')
    .filter(Boolean)
    .slice(3, 4)[0]
    ?.replace(/-/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
  const competitionName = decodeHtmlText(
    h1M?.[1] || (titleM?.[1]?.split('|')[0] || '') || slugFallback || 'Competition Standings'
  );

  const standings: Array<{
    position: number;
    team: string;
    teamLogo?: string;
    teamPath?: string;
    played: number;
    won: number;
    drawn: number;
    lost: number;
    gf: number;
    ga: number;
    gd: string;
    points: number;
    form: string[];
  }> = [];

  const tableMatch = html.match(/<table[^>]+data-sc-standings[^>]*>[\s\S]*?<tbody>([\s\S]*?)<\/tbody>/i);
  if (tableMatch) {
    const trRe = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
    let trM: RegExpExecArray | null;
    while ((trM = trRe.exec(tableMatch[1])) !== null) {
      const row = trM[1];
      const getVal = (k: string) => {
        const km = row.match(new RegExp(`<td[^>]+data-k="${k}"[^>]*>([\\s\\S]*?)<\\/td>`, 'i'));
        return km ? decodeHtmlText(km[1]) : '';
      };
      const teamTd = row.match(/<td[^>]+class="team-col"[^>]*>([\s\S]*?)<\/td>/i)?.[1] || '';
      const imgM = teamTd.match(/<img[^>]+src="([^"]+)"/i);
      const pathM = teamTd.match(/<a[^>]+href="(\/football\/team\/[^"]+)"/i);
      const teamSpanM = teamTd.match(/<span[^>]*>([\s\S]*?)<\/span>/i);
      const team = decodeHtmlText(teamSpanM?.[1] || teamTd);
      if (!team) continue;

      const formTd = row.match(/<td[^>]+data-k="form"[^>]*>([\s\S]*?)<\/td>/i)?.[1] || '';
      const form = [...formTd.matchAll(/class="form-pill\s+([WDL])"/gi)].map((f) => f[1].toUpperCase());

      standings.push({
        position: Number(getVal('position')) || standings.length + 1,
        team,
        teamLogo: safeHttpUrl(imgM?.[1]),
        teamPath: pathM?.[1],
        played: Number(getVal('played')) || 0,
        won: Number(getVal('won')) || 0,
        drawn: Number(getVal('drawn')) || 0,
        lost: Number(getVal('lost')) || 0,
        gf: Number(getVal('gf')) || 0,
        ga: Number(getVal('ga')) || 0,
        gd: getVal('gd') || '0',
        points: Number(getVal('points')) || 0,
        form,
      });
    }
  }

  const topScorers: Array<{ rank: number; name: string; team?: string; goals: number; path?: string }> = [];
  const scorerCardM = html.match(/class="[^"]*top-scorers-card[^"]*"[^>]*>[\s\S]*?<ul[^>]*>([\s\S]*?)<\/ul>/i);
  if (scorerCardM) {
    const liRe = /<li[^>]*>([\s\S]*?)<\/li>/gi;
    let liM: RegExpExecArray | null;
    while ((liM = liRe.exec(scorerCardM[1])) !== null) {
      const li = liM[1];
      const rank = Number(decodeHtmlText(li.match(/class="scorer-rank"[^>]*>([\s\S]*?)<\/span>/i)?.[1] || '')) || topScorers.length + 1;
      const nameLink = li.match(/<a[^>]+class="scorer-name"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
      const teamM = li.match(/class="scorer-team"[^>]*>([\s\S]*?)<\/span>/i);
      const goalsM = li.match(/class="scorer-goals"[^>]*>(\d+)<\/span>/i);
      const name = nameLink ? decodeHtmlText(nameLink[2]) : decodeHtmlText(li.match(/class="scorer-name"[^>]*>([\s\S]*?)<\//i)?.[1] || '');
      if (name) {
        topScorers.push({
          rank,
          name,
          team: teamM ? decodeHtmlText(teamM[1]) : undefined,
          goals: goalsM ? Number(goalsM[1]) : 0,
          path: nameLink?.[1],
        });
      }
    }
  }

  return { competitionName, standings, topScorers };
}

function parseFootballMatchDetailsHtml(html: string, matchPath: string) {
  let venue: string | undefined;
  let venueCity: string | undefined;
  let competitionName: string | undefined;
  let competitionPath: string | undefined;
  let homeName: string | undefined;
  let awayName: string | undefined;

  const ldBlocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/gi)];
  for (const blk of ldBlocks) {
    try {
      const obj = JSON.parse(blk[1]) as Record<string, any>;
      if (obj?.['@type'] === 'SportsEvent') {
        if (obj.location?.name) venue = String(obj.location.name).trim();
        if (obj.location?.address?.addressLocality) venueCity = String(obj.location.address.addressLocality).trim();
        if (obj.superEvent?.name) competitionName = String(obj.superEvent.name).trim();
        if (typeof obj.superEvent?.url === 'string') {
          try {
            competitionPath = new URL(obj.superEvent.url).pathname;
          } catch {
            // ignore
          }
        }
        if (obj.homeTeam?.name) homeName = String(obj.homeTeam.name).trim();
        if (obj.awayTeam?.name) awayName = String(obj.awayTeam.name).trim();
        break;
      }
    } catch {
      // ignore invalid JSON-LD
    }
  }

  const readDataLive = (key: string) => {
    const m = html.match(new RegExp(`data-live="${key}"[^>]*>([^<]*)<`, 'i'));
    return m ? decodeHtmlText(m[1]) : undefined;
  };

  const summary = {
    homePossession: readDataLive('home-possession'),
    awayPossession: readDataLive('away-possession'),
    homeCorners: readDataLive('home-corners'),
    awayCorners: readDataLive('away-corners'),
    homeYellow: readDataLive('home-yellow'),
    awayYellow: readDataLive('away-yellow'),
    homeRed: readDataLive('home-red'),
    awayRed: readDataLive('away-red'),
  };

  const stats: Array<{ key: string; label: string; home: string; away: string; homePct: number; awayPct: number }> = [];
  const statsChunkMatch = html.match(/class="bottom-stats-rows">([\s\S]*?)(?:<\/div>\s*<\/div>\s*<\/div>|<div class="fb-events-card")/i);
  if (statsChunkMatch) {
    const rowRe = /<div class="bottom-stat-row" data-row="([^"]+)"[^>]*>([\s\S]*?)<div class="bar away-bar"[\s\S]*?<span class="away-val"[^>]*>([\s\S]*?)<\/span>/gi;
    let rm: RegExpExecArray | null;
    while ((rm = rowRe.exec(statsChunkMatch[1])) !== null) {
      const key = rm[1];
      const inner = rm[2];
      const home = decodeHtmlText(inner.match(/class="home-val"[^>]*>([\s\S]*?)<\/span>/i)?.[1] || '0');
      const label = decodeHtmlText(inner.match(/class="label"[^>]*>([\s\S]*?)<\/span>/i)?.[1] || key);
      const away = decodeHtmlText(rm[3] || '0');
      const hNum = parseFloat(home) || 0;
      const aNum = parseFloat(away) || 0;
      const tot = hNum + aNum;
      stats.push({
        key,
        label,
        home,
        away,
        homePct: tot > 0 ? Math.round((hNum / tot) * 100) : 50,
        awayPct: tot > 0 ? Math.round((aNum / tot) * 100) : 50,
      });
    }
  }

  const timeline: Array<{
    minute: string;
    side: 'home' | 'away';
    type: 'goal' | 'yellow' | 'red' | 'sub' | 'var' | 'miss' | 'event';
    label: string;
    scoreSnap?: string;
  }> = [];
  const eventsIdx = html.indexOf('id="events"');
  if (eventsIdx > -1) {
    const eventsSlice = html.slice(eventsIdx, eventsIdx + 24000);
    const tlStart = eventsSlice.indexOf('class="match-timeline"');
    const legendStart = eventsSlice.indexOf('class="fb-legend"');
    if (tlStart > -1) {
      const tlChunk = eventsSlice.slice(tlStart, legendStart > tlStart ? legendStart : tlStart + 18000);
      const itemRe = /<div class="timeline-item\s+([^"]+)">([\s\S]*?)<div class="minute">([\s\S]*?)<\/div>([\s\S]*?)<\/div>\s*(?=<div class="timeline-item"|<div class="timeline-item\s|<\/div>)/gi;
      let im: RegExpExecArray | null;
      while ((im = itemRe.exec(tlChunk)) !== null) {
        const classes = im[1].toLowerCase();
        const side: 'home' | 'away' = classes.includes('away') ? 'away' : 'home';
        const type: 'goal' | 'yellow' | 'red' | 'sub' | 'var' | 'miss' | 'event' = classes.includes('goal')
          ? 'goal'
          : classes.includes('red')
          ? 'red'
          : classes.includes('yellow')
          ? 'yellow'
          : classes.includes('sub')
          ? 'sub'
          : classes.includes('var')
          ? 'var'
          : classes.includes('miss')
          ? 'miss'
          : 'event';
        const minute = decodeHtmlText(im[3]);
        const bodyHtml = `${im[2]} ${im[4]}`;
        const scoreM = bodyHtml.match(/class="score-snap"[^>]*>([\s\S]*?)<\/span>/i);
        const nmM = bodyHtml.match(/class="tl-nm"[^>]*>([\s\S]*?)<\/span>\s*<\/span>/i) || bodyHtml.match(/class="tl-nm"[^>]*>([\s\S]*?)<\/span>/i);
        const rawLabel = decodeHtmlText(nmM ? nmM[1] : '');
        const defaultLabel =
          type === 'goal'
            ? 'Goal'
            : type === 'yellow'
            ? 'Yellow card'
            : type === 'red'
            ? 'Red card'
            : type === 'sub'
            ? 'Substitution'
            : type === 'var'
            ? 'VAR check'
            : type === 'miss'
            ? 'Penalty missed'
            : 'Match event';
        timeline.push({
          minute,
          side,
          type,
          label: rawLabel || defaultLabel,
          scoreSnap: scoreM ? decodeHtmlText(scoreM[1]) : undefined,
        });
      }
    }
  }

  let h2h: {
    totalMeetings: number;
    homeWins: number;
    draws: number;
    awayWins: number;
    homeName?: string;
    awayName?: string;
    recentMeetings: Array<{ date: string; home: string; away: string; score: string; path?: string }>;
  } | null = null;
  const h2hIdx = html.indexOf('id="h2h"');
  if (h2hIdx > -1) {
    const lineupsIdx = html.indexOf('id="lineups"');
    const h2hSlice = html.slice(h2hIdx, lineupsIdx > h2hIdx ? lineupsIdx : h2hIdx + 14000);
    const homeWinsM = h2hSlice.match(/<span class="n home"[^>]*>(\d+)<\/span>/i);
    const awayWinsM = h2hSlice.match(/<span class="n away"[^>]*>(\d+)<\/span>/i);
    const meetingsM = h2hSlice.match(/<strong>(\d+)<\/strong>\s*Meetings/i);
    const homeWins = homeWinsM ? Number(homeWinsM[1]) : 0;
    const awayWins = awayWinsM ? Number(awayWinsM[1]) : 0;
    const totalMeetings = meetingsM ? Number(meetingsM[1]) : homeWins + awayWins;
    const draws = Math.max(0, totalMeetings - homeWins - awayWins);

    const recentMeetings: Array<{ date: string; home: string; away: string; score: string; path?: string }> = [];
    const liRe = /<li[^>]*class="sc-row-stretched"[^>]*>([\s\S]*?)<\/li>/gi;
    let hm: RegExpExecArray | null;
    while ((hm = liRe.exec(h2hSlice)) !== null) {
      const li = hm[1];
      const pathM = li.match(/class="sc-stretched-link"[^>]+href="(\/football\/match\/[^"]+)"/i);
      const date = decodeHtmlText(li.match(/class="date"[^>]*>([\s\S]*?)<\/span>/i)?.[1] || '');
      const home = decodeHtmlText(li.match(/class="home-name"[^>]*>([\s\S]*?)<\/span>/i)?.[1] || '');
      const away = decodeHtmlText(li.match(/class="away-name"[^>]*>([\s\S]*?)<\/span>/i)?.[1] || '');
      const score = decodeHtmlText(li.match(/class="score"[^>]*>([\s\S]*?)<\/span>/i)?.[1] || '');
      if (home && away && score) {
        recentMeetings.push({ date, home, away, score, path: pathM?.[1] });
      }
    }
    if (totalMeetings > 0 || recentMeetings.length > 0) {
      h2h = {
        totalMeetings,
        homeWins,
        draws,
        awayWins,
        homeName,
        awayName,
        recentMeetings: recentMeetings.slice(0, 10),
      };
    }
  }

  let lineups: {
    available: boolean;
    statusMessage?: string;
    homeFormation?: string;
    awayFormation?: string;
    homePlayers: Array<{ number?: string; name: string; pos?: string }>;
    awayPlayers: Array<{ number?: string; name: string; pos?: string }>;
  } = {
    available: false,
    homePlayers: [],
    awayPlayers: [],
  };
  const luIdx = html.indexOf('id="lineups"');
  if (luIdx > -1) {
    const relIdx = html.indexOf('id="related-fixtures"');
    const luSlice = html.slice(luIdx, relIdx > luIdx ? relIdx : luIdx + 16000);
    const emptyMsg = luSlice.match(/class="lineups-empty"[\s\S]*?<p class="msg">([\s\S]*?)<\/p>/i);
    const emptySub = luSlice.match(/class="lineups-empty"[\s\S]*?<p class="sub">([\s\S]*?)<\/p>/i);
    if (emptyMsg) {
      lineups.statusMessage = decodeHtmlText(`${emptyMsg[1]} ${emptySub?.[1] || ''}`);
    } else {
      const sideBlocks = [...luSlice.matchAll(/class="[^"]*lineup-team[^"]*"[^>]*>([\s\S]*?)(?=class="[^"]*lineup-team|$)/gi)];
      const extractPlayers = (blk: string) => {
        const players: Array<{ number?: string; name: string; pos?: string }> = [];
        const pRe = /<li[^>]*>([\s\S]*?)<\/li>/gi;
        let pm: RegExpExecArray | null;
        while ((pm = pRe.exec(blk)) !== null) {
          const txt = decodeHtmlText(pm[1]);
          if (txt && txt.length > 1 && txt.length < 80) {
            const numM = txt.match(/^(\d{1,2})\s+(.+)$/);
            players.push(numM ? { number: numM[1], name: numM[2] } : { name: txt });
          }
        }
        return players.slice(0, 18);
      };
      if (sideBlocks[0]) lineups.homePlayers = extractPlayers(sideBlocks[0][1]);
      if (sideBlocks[1]) lineups.awayPlayers = extractPlayers(sideBlocks[1][1]);
      lineups.available = lineups.homePlayers.length > 0 || lineups.awayPlayers.length > 0;
    }
  }

  return {
    ok: true,
    path: matchPath,
    venue,
    venueCity,
    competitionName,
    competitionPath,
    summary,
    stats,
    timeline,
    h2h,
    lineups,
  };
}

async function startServer() {
  await hydrateFirebaseEnvFromNeon().catch(() => {});
  syncAllowedFirebaseProjects();

  const CANONICAL_PRIMARY_ORIGIN = 'https://swaribet.shop';
  const REDIRECT_ALIAS_HOSTS = new Set([
    'swaribet.gt.tc',
    'www.swaribet.gt.tc',
    'www.swaribet.shop',
    'swari.shop',
    'www.swari.shop',
  ]);

  const app = express();
  app.set('trust proxy', 1);

  // Permanent 301 redirect from secondary/alias domains (e.g. swaribet.gt.tc) to canonical https://swaribet.shop
  // Preserves /api/*, /health, and /.well-known/* without redirecting API clients.
  app.use((req, res, next) => {
    const rawHost = String(req.headers['x-forwarded-host'] || req.get('host') || '')
      .split(',')[0]
      .trim()
      .toLowerCase()
      .replace(/:\d+$/, '');
    const p = req.path || '/';
    if (
      REDIRECT_ALIAS_HOSTS.has(rawHost) &&
      (req.method === 'GET' || req.method === 'HEAD') &&
      p !== '/api' &&
      !p.startsWith('/api/') &&
      p !== '/health' &&
      !p.startsWith('/.well-known/')
    ) {
      res.redirect(301, `${CANONICAL_PRIMARY_ORIGIN}${req.originalUrl || '/'}`);
      return;
    }
    next();
  });

  // CORS handling for API and health endpoints (allows InfinityFree swaribet.gt.tc, swaribet.shop, Firebase Hosting, and configured origins)
  app.use(['/api', '/health'], (req, res, next) => {
    const reqOrigin = extractRequestOrigin(req.headers);
    const allowedOrigin = resolveAllowedCorsOrigin({
      origin: typeof req.headers.origin === 'string' ? req.headers.origin : undefined,
      env: process.env as Record<string, string | undefined>,
      requestOrigin: reqOrigin,
      firebaseProjectId: getPrimaryProjectInfo().projectId,
    });
    res.setHeader('Vary', 'Origin');
    if (allowedOrigin) {
      res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type, Authorization, X-Requested-With, X-Api-Key, Cache-Control, Pragma, Accept, Idempotency-Key'
      );
      res.setHeader('Access-Control-Max-Age', '86400');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });
  // Explicitly block any direct web access to private server credentials or local data directories
  app.use((req, res, next) => {
    let p = (req.path || '').toLowerCase();
    try {
      p = decodeURIComponent(req.path || '').toLowerCase();
    } catch {
      res.status(400).json({ ok: false, error: 'Malformed URL path.' });
      return;
    }
    if (
      p === '/private' ||
      p.startsWith('/private/') ||
      p === '/.data' ||
      p.startsWith('/.data/') ||
      p.includes('firebase-service-account') ||
      p.includes('service-account.json')
    ) {
      res.status(403).json({ ok: false, error: 'Forbidden' });
      return;
    }
    next();
  });
  app.use(
    express.json({
      limit: '2mb',
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
      },
    })
  );
  app.use((err: unknown, req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (err && (req.path === '/api' || req.path.startsWith('/api/') || req.path === '/health')) {
      const status =
        typeof (err as { status?: number })?.status === 'number'
          ? (err as { status: number }).status
          : 400;
      const msg =
        status === 413
          ? 'Request payload is too large.'
          : 'Invalid request body.';
      res.status(status).json({ ok: false, error: msg });
      return;
    }
    next(err);
  });

  // Sliding-window rate limiter for sensitive financial endpoints
  const createFinancialRateLimiter = (opts: { windowMs: number; max: number; name: string }) => {
    const buckets = new Map<string, number[]>();
    return (req: express.Request, res: express.Response, next: express.NextFunction) => {
      const authUser = (req as express.Request & { authUser?: { uid?: string } }).authUser;
      const rawKey = authUser?.uid || String(req.headers['x-forwarded-for'] || req.ip || 'anon').split(',')[0].trim();
      const key = `${opts.name}:${rawKey}`;
      const now = Date.now();
      const cutoff = now - opts.windowMs;
      const list = (buckets.get(key) || []).filter((ts) => ts > cutoff);
      if (list.length >= opts.max) {
        res.status(429).json({
          ok: false,
          code: 'rate_limited',
          error: 'Too many financial requests. Please wait a moment and try again.',
        });
        return;
      }
      list.push(now);
      buckets.set(key, list);
      if (buckets.size > 5000) {
        for (const [k, v] of buckets.entries()) {
          if (v.length === 0 || v[v.length - 1] <= cutoff) buckets.delete(k);
        }
      }
      next();
    };
  };

  const walletWriteRateLimit = createFinancialRateLimiter({ windowMs: 10_000, max: 30, name: 'wallet_write' });
  const withdrawRateLimit = createFinancialRateLimiter({ windowMs: 60_000, max: 6, name: 'withdraw' });
  const adminWalletRateLimit = createFinancialRateLimiter({ windowMs: 60_000, max: 30, name: 'admin_wallet' });

  // Authoritative Durable Firestore Wallet Service — PRIMARY DB ONLY (never reads secondary mirror as money!)
  const durableWallet = new DurableWalletService({
    getPrimaryAdapter: async () => {
      const db = await getPrimaryAdminDb();
      return db ? wrapFirestoreAdmin(db) : null;
    },
    onCommittedMirror: async (account) => {
      const availMajor = centsToMajor(account.availableBalance);
      const fakeMajor = centsToMajor(account.fakeBalance);
      const totalMajor = centsToMajor(account.availableBalance + account.fakeBalance);
      await Promise.allSettled([
        mirrorAdminDocSet('users', account.uid, {
          balance: totalMajor,
          realBalance: availMajor,
          fakeBalance: fakeMajor,
          reservedBalance: centsToMajor(account.reservedBalance),
          accountVersion: account.accountVersion,
        }),
        mirrorAdminDocSet('playerSummaries', account.uid, {
          uid: account.uid,
          balance: totalMajor,
          realBalance: availMajor,
          fakeBalance: fakeMajor,
          reservedBalance: centsToMajor(account.reservedBalance),
          totalDeposited: centsToMajor(account.totalDeposits),
          totalWithdrawn: centsToMajor(account.totalWithdrawals),
          updatedAtIso: account.updatedAt,
        }),
        mirrorRecordToFreeDbs('wallets', account.uid, {
          uid: account.uid,
          balance: totalMajor,
          realBalance: availMajor,
          fakeBalance: fakeMajor,
          reservedBalance: centsToMajor(account.reservedBalance),
          totalDeposits: centsToMajor(account.totalDeposits),
          totalWithdrawals: centsToMajor(account.totalWithdrawals),
          accountVersion: account.accountVersion,
          updatedAt: account.updatedAt,
        }),
      ]);
    },
    logMirrorFailure: (uid, err) => {
      console.error(
        `[durable-wallet] post-commit mirror failed uid=${uid} (primary transaction remains committed):`,
        err instanceof Error ? err.message : String(err)
      );
    },
  });

  const buildHealthPayload = async () => {
    const info = getPrimaryProjectInfo();
    const [primaryDbReady, neonProbe] = await Promise.all([
      durableWallet.isAvailable().then(Boolean).catch(() => false),
      probeNeonDatabaseHealth().catch(() => ({
        configured: Boolean(
          String(process.env.NEON_DATABASE_URL || process.env.DATABASE_URL || '').trim()
        ),
        connected: false,
        mode: 'none' as const,
        latencyMs: undefined as number | undefined,
        error: 'Unable to reach Neon PostgreSQL database.',
      })),
    ]);
    const isDegraded = neonProbe.configured && !neonProbe.connected;
    return {
      status: isDegraded ? ('degraded' as const) : ('ok' as const),
      ok: true,
      service: 'SWARIBET API',
      timestamp: new Date().toISOString(),
      neonConfigured: neonProbe.configured,
      neonConnected: neonProbe.connected,
      database: {
        neon: {
          configured: neonProbe.configured,
          connected: neonProbe.connected,
          mode: neonProbe.mode,
          ...(typeof neonProbe.latencyMs === 'number' ? { latencyMs: neonProbe.latencyMs } : {}),
          ...(neonProbe.error ? { error: neonProbe.error } : {}),
        },
        firestorePrimary: {
          configured: primaryDbReady,
          projectId: info.projectId,
        },
      },
      primaryDbConfigured: primaryDbReady,
      durableWalletMode: primaryDbReady ? 'firestore-primary-transactions' : 'awaiting-primary-service-account',
      primaryProjectId: info.projectId,
      freeBackupDbsActive: getFreeDbPublicStatus().activeCount,
    };
  };

  app.get('/health', async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(await buildHealthPayload());
  });

  app.get('/api/health', async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(await buildHealthPayload());
  });

  app.get('/api/crash/sync', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, serverTime: Date.now() });
  });

  // Shared Bet Slip Code & Copy Store (persisted to .data/shared_slips.json)
  interface SharedSlipRecord {
    code: string;
    selections: Array<{
      id: string;
      matchId: string;
      matchLabel: string;
      league: string;
      sport?: string;
      marketLabel: string;
      pickLabel: string;
      odds: number;
      isLive?: boolean;
      startTimeMs?: number;
      endTimeMs?: number;
      startTimeLabel?: string;
      endTimeLabel?: string;
    }>;
    stake: number;
    createdAt: number;
  }
  const dataDir = DATA_DIR;
  const sharedSlipsFile = path.join(dataDir, 'shared_slips.json');
  const sharedSlips = new Map<string, SharedSlipRecord>();
  try {
    if (fs.existsSync(sharedSlipsFile)) {
      const parsed = JSON.parse(fs.readFileSync(sharedSlipsFile, 'utf8')) as SharedSlipRecord[];
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item?.code && Array.isArray(item.selections)) {
            sharedSlips.set(item.code, item);
          }
        }
      }
    }
  } catch {
    // Ignore unreadable cache
  }

  function persistSharedSlipsSync() {
    try {
      if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
      fs.writeFileSync(
        sharedSlipsFile,
        JSON.stringify(Array.from(sharedSlips.values()).slice(-1500))
      );
    } catch {
      // Non-fatal
    }
  }

  app.post('/api/betslip/share', (req, res) => {
    const rawSelections = Array.isArray(req.body?.selections) ? req.body.selections : [];
    const stake = Math.max(10, Math.round(Number(req.body?.stake) || 100));
    if (rawSelections.length === 0 || rawSelections.length > 25) {
      res.status(400).json({ ok: false, error: 'Include 1 to 25 selections to share a bet slip.' });
      return;
    }

    const sanitized = rawSelections.slice(0, 25).map((s: Record<string, unknown>) => ({
      id: String(s.id || '').slice(0, 140),
      matchId: String(s.matchId || '').slice(0, 100),
      matchLabel: String(s.matchLabel || 'Match').slice(0, 140),
      league: String(s.league || 'Sportsbook').slice(0, 80),
      sport: typeof s.sport === 'string' ? s.sport.slice(0, 24) : undefined,
      marketLabel: String(s.marketLabel || '1X2').slice(0, 40),
      pickLabel: String(s.pickLabel || 'Selection').slice(0, 100),
      odds: Math.max(1.01, Math.min(10000, Number(s.odds) || 1.5)),
      isLive: Boolean(s.isLive),
      startTimeMs: Number.isFinite(Number(s.startTimeMs)) ? Number(s.startTimeMs) : undefined,
      endTimeMs: Number.isFinite(Number(s.endTimeMs)) ? Number(s.endTimeMs) : undefined,
      startTimeLabel:
        typeof s.startTimeLabel === 'string' ? s.startTimeLabel.slice(0, 40) : undefined,
      endTimeLabel: typeof s.endTimeLabel === 'string' ? s.endTimeLabel.slice(0, 40) : undefined,
    }));

    if (sharedSlips.size > 2000) {
      const oldestKey = sharedSlips.keys().next().value;
      if (oldestKey) sharedSlips.delete(oldestKey);
    }

    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = 'SW';
    for (let i = 0; i < 4; i += 1) {
      code += chars[crypto.randomInt(0, chars.length)];
    }

    sharedSlips.set(code, {
      code,
      selections: sanitized,
      stake,
      createdAt: Date.now(),
    });
    persistSharedSlipsSync();

    res.json({ ok: true, code, stake, selections: sanitized });
  });

  app.get('/api/betslip/share/:code', (req, res) => {
    const code = String(req.params.code || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
    const record = sharedSlips.get(code);
    if (!record) {
      res.status(404).json({ ok: false, error: 'Bet slip code not found or expired.' });
      return;
    }
    res.json({ ok: true, ...record, slip: record });
  });

  // -------------------------------------------------------------------------
  // Persistent Bet Metadata, Real Match Grading & Real-Time Jackpot Pools
  // -------------------------------------------------------------------------
  interface StoredBetLeg {
    matchId: string;
    matchLabel: string;
    sport: string;
    league: string;
    marketLabel: string;
    pickLabel: string;
    odds: number;
    startTimeMs: number;
    endTimeMs: number;
    startTimeLabel: string;
    endTimeLabel: string;
  }

  interface StoredBetMeta {
    betId: string;
    uid: string;
    ticketCode: string;
    type: 'single' | 'multi' | 'jackpot';
    jackpotPoolId?: string;
    jackpotFinishTimeMs?: number;
    jackpotFinishLabel?: string;
    legs: StoredBetLeg[];
    createdAt: number;
  }

  interface ResolvedFixtureScore {
    homeScore: number;
    awayScore: number;
    resolvedAt: number;
  }

  interface AdminBetOverride {
    uid: string;
    betId: string;
    ticketCode?: string;
    status: 'open' | 'won' | 'lost' | 'cashed_out';
    deleted?: boolean;
    note?: string;
    adminEmail?: string;
    updatedAtMs: number;
  }

  const betMetaFile = path.join(dataDir, 'bet_metadata.json');
  const resolvedFixturesFile = path.join(dataDir, 'resolved_fixtures.json');
  const adminBetOverridesFile = path.join(dataDir, 'admin_bet_overrides.json');

  const betMetadataStore = new Map<string, StoredBetMeta>();
  const resolvedFixtureStore = new Map<string, ResolvedFixtureScore>();
  const adminBetOverridesStore = new Map<string, AdminBetOverride>();

  try {
    if (fs.existsSync(betMetaFile)) {
      const parsed = JSON.parse(fs.readFileSync(betMetaFile, 'utf8')) as StoredBetMeta[];
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item?.uid && item?.betId) {
            betMetadataStore.set(`${item.uid}:${item.betId}`, item);
          }
        }
      }
    }
    if (fs.existsSync(resolvedFixturesFile)) {
      const parsed = JSON.parse(fs.readFileSync(resolvedFixturesFile, 'utf8')) as Array<
        [string, ResolvedFixtureScore]
      >;
      if (Array.isArray(parsed)) {
        for (const [k, v] of parsed) {
          if (k && v) resolvedFixtureStore.set(k, v);
        }
      }
    }
    if (fs.existsSync(adminBetOverridesFile)) {
      const parsed = JSON.parse(fs.readFileSync(adminBetOverridesFile, 'utf8')) as AdminBetOverride[];
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item?.uid && item?.betId) {
            adminBetOverridesStore.set(`${item.uid}:${item.betId}`, item);
          }
        }
      }
    }
  } catch {
    // Ignore corrupted cache on startup
  }

  let persistTimer: ReturnType<typeof setTimeout> | null = null;
  function schedulePersistStores() {
    if (persistTimer) return;
    persistTimer = setTimeout(() => {
      persistTimer = null;
      try {
        if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
        fs.writeFileSync(
          betMetaFile,
          JSON.stringify(Array.from(betMetadataStore.values()).slice(-2000))
        );
        fs.writeFileSync(
          resolvedFixturesFile,
          JSON.stringify(Array.from(resolvedFixtureStore.entries()).slice(-3000))
        );
        fs.writeFileSync(
          adminBetOverridesFile,
          JSON.stringify(Array.from(adminBetOverridesStore.values()).slice(-3000))
        );
      } catch {
        // Non-fatal disk write error
      }
    }, 600);
  }

  function deterministicFinalScore(
    seedKey: string,
    odds: number,
    pickLabel: string,
    sport: string
  ): ResolvedFixtureScore {
    const existing = resolvedFixtureStore.get(seedKey);
    if (existing) return existing;

    const hashHex = crypto.createHash('sha256').update(seedKey).digest('hex');
    const roll = parseInt(hashHex.slice(0, 8), 16) / 0xffffffff;
    const hVal = parseInt(hashHex.slice(8, 12), 16);
    const aVal = parseInt(hashHex.slice(12, 16), 16);

    if (sport === 'basketball') {
      const baseH = 82 + (hVal % 32);
      const baseA = 80 + (aVal % 32);
      const res: ResolvedFixtureScore = {
        homeScore: baseH === baseA ? baseH + 2 : baseH,
        awayScore: baseA,
        resolvedAt: Date.now(),
      };
      resolvedFixtureStore.set(seedKey, res);
      schedulePersistStores();
      return res;
    }

    if (sport === 'tennis') {
      const impliedWin = Math.min(0.84, Math.max(0.16, 0.92 / Math.max(1.05, odds)));
      const pLower = pickLabel.toLowerCase();
      const homeBacked = pLower.includes('home') || pLower === '1' || pLower.startsWith('1 (');
      const homeWins = homeBacked ? roll < impliedWin : roll >= impliedWin;
      const straightSets = hVal % 2 === 0;
      const res: ResolvedFixtureScore = {
        homeScore: homeWins ? 2 : straightSets ? 0 : 1,
        awayScore: homeWins ? (straightSets ? 0 : 1) : 2,
        resolvedAt: Date.now(),
      };
      resolvedFixtureStore.set(seedKey, res);
      schedulePersistStores();
      return res;
    }

    if (sport === 'cricket') {
      const impliedWin = Math.min(0.82, Math.max(0.15, 0.92 / Math.max(1.05, odds)));
      const pLower = pickLabel.toLowerCase();
      const homeBacked = pLower.includes('home') || pLower === '1' || pLower.startsWith('1 (');
      const homeWins = homeBacked ? roll < impliedWin : roll >= impliedWin;
      const baseH = 138 + (hVal % 65);
      const margin = 4 + (aVal % 24);
      const res: ResolvedFixtureScore = {
        homeScore: homeWins ? baseH : Math.max(105, baseH - margin),
        awayScore: homeWins ? Math.max(105, baseH - margin) : baseH,
        resolvedAt: Date.now(),
      };
      resolvedFixtureStore.set(seedKey, res);
      schedulePersistStores();
      return res;
    }

    // Realistic football/soccer score distribution with mild implied probability weighting
    const impliedWin = Math.min(0.82, Math.max(0.12, 0.92 / Math.max(1.05, odds)));
    const pLower = pickLabel.toLowerCase();
    let homeScore = hVal % 4;
    let awayScore = aVal % 3;

    if (pLower.includes('home') || pLower === '1' || pLower.startsWith('1 (')) {
      if (roll < impliedWin) {
        homeScore = Math.max(awayScore + 1, 1 + (hVal % 3));
      } else if (homeScore > awayScore) {
        const tmp = homeScore;
        homeScore = awayScore;
        awayScore = tmp;
      }
    } else if (pLower.includes('away') || pLower === '2' || pLower.startsWith('2 (')) {
      if (roll < impliedWin) {
        awayScore = Math.max(homeScore + 1, 1 + (aVal % 3));
      } else if (awayScore > homeScore) {
        const tmp = awayScore;
        awayScore = homeScore;
        homeScore = tmp;
      }
    } else if (pLower.includes('draw') || pLower === 'x' || pLower.startsWith('x (')) {
      if (roll < impliedWin) {
        homeScore = hVal % 3;
        awayScore = homeScore;
      } else if (homeScore === awayScore) {
        homeScore += 1;
      }
    }

    const res = { homeScore, awayScore, resolvedAt: Date.now() };
    resolvedFixtureStore.set(seedKey, res);
    schedulePersistStores();
    return res;
  }

  function gradePickFromFinalScore(
    marketLabel: string,
    pickLabel: string,
    homeScore: number,
    awayScore: number
  ): boolean {
    const m = marketLabel.toLowerCase();
    const p = pickLabel.toLowerCase();
    const total = homeScore + awayScore;

    if (m.includes('1x2') || m.includes('winner') || m.includes('jackpot') || m.startsWith('jp ')) {
      if (p.startsWith('1') || p.includes('home win')) return homeScore > awayScore;
      if (p.startsWith('x') || p.includes('draw')) return homeScore === awayScore;
      if (p.startsWith('2') || p.includes('away win')) return awayScore > homeScore;
    }
    if (m === 'dc' || m.includes('double chance')) {
      if (p.includes('1x') || p.includes('home or draw')) return homeScore >= awayScore;
      if (p.includes('12') || p.includes('home or away')) return homeScore !== awayScore;
      if (p.includes('x2') || p.includes('draw or away')) return awayScore >= homeScore;
    }
    const ouMatch = p.match(/(over|under|ov|un)\s*(\d+(?:\.\d+)?)/i);
    if (ouMatch) {
      const line = parseFloat(ouMatch[2]);
      if (ouMatch[1].toLowerCase().startsWith('ov')) return total > line;
      return total < line;
    }
    if (m.includes('btts') || p.includes('gg') || p.includes('ng') || p.includes('both teams')) {
      const both = homeScore > 0 && awayScore > 0;
      if (p.includes('ng') || p.includes('no')) return !both;
      return both;
    }
    // Fallback for exotic markets (exact score / handicaps / halves)
    const csMatch = p.match(/^(\d+)\s*[-:]\s*(\d+)$/);
    if (csMatch) {
      return Number(csMatch[1]) === homeScore && Number(csMatch[2]) === awayScore;
    }
    if (p.includes('home')) return homeScore > awayScore;
    if (p.includes('away')) return awayScore > homeScore;
    if (p.includes('draw')) return homeScore === awayScore;
    return homeScore > awayScore;
  }

  let lastFinishedSyncAt = 0;
  async function syncFinishedSportScoreFixturesIfNeeded() {
    if (Date.now() - lastFinishedSyncAt < 60_000) return;
    lastFinishedSyncAt = Date.now();
    try {
      // Sync live & finished outcomes strictly from free-forever worldwide feeds (ESPN + OpenLigaDB + TheSportsDB)
      const freeFeeds = await fetchAllFreeForeverWorldwideFeeds().catch(() => null);
      if (!freeFeeds) return;
      const allEvents = [...freeFeeds.activeMatches, ...freeFeeds.finishedFootball];
      for (const ev of allEvents) {
        const endTimeMs = ev.startTimeMs + getSportDurationMs(ev.sport);
        const rec: SportScoreOutcomeRecord = {
          id: ev.id,
          sport: ev.sport,
          homeTeam: ev.homeTeam,
          awayTeam: ev.awayTeam,
          status: ev.isFinished ? 'finished' : ev.isLive ? 'live' : 'upcoming',
          liveMinute: ev.liveMinute,
          homeScore: ev.homeScore,
          awayScore: ev.awayScore,
          startTimeMs: ev.startTimeMs,
          endTimeMs,
          updatedAt: Date.now(),
        };
        sportScoreOutcomeIndex.set(ev.id, rec);
        const fuzzyKey = normalizeTeamMatchKey(ev.homeTeam, ev.awayTeam);
        const existingOutcome = sportScoreOutcomeIndex.get(fuzzyKey);
        if (!existingOutcome || ev.isFinished || (ev.isLive && existingOutcome.status === 'upcoming')) {
          sportScoreOutcomeIndex.set(fuzzyKey, rec);
        }
      }
    } catch {
      // Non-fatal
    }
  }

  app.post('/api/bets/metadata', requireFirebaseAuth, (req, res) => {
    const authUser = (req as express.Request & { authUser: { uid: string } }).authUser;
    const betId = String(req.body?.betId || '').trim().slice(0, 128);
    const ticketCode = String(req.body?.ticketCode || '').trim().slice(0, 24);
    const type = (['single', 'multi', 'jackpot'].includes(req.body?.type)
      ? req.body.type
      : 'single') as 'single' | 'multi' | 'jackpot';
    const rawLegs = Array.isArray(req.body?.legs) ? req.body.legs : [];

    if (!betId || !ticketCode || rawLegs.length === 0 || rawLegs.length > 25) {
      res.status(400).json({ ok: false, error: 'Invalid bet metadata payload.' });
      return;
    }

    const now = Date.now();
    const legs: StoredBetLeg[] = rawLegs.slice(0, 25).map((l: Record<string, unknown>) => {
      const sport = String(l.sport || 'football');
      const startTimeMs = Number.isFinite(Number(l.startTimeMs)) ? Number(l.startTimeMs) : now;
      const endTimeMs = Number.isFinite(Number(l.endTimeMs))
        ? Number(l.endTimeMs)
        : startTimeMs + getSportDurationMs(sport);
      return {
        matchId: String(l.matchId || '').slice(0, 120),
        matchLabel: String(l.matchLabel || 'Fixture').slice(0, 140),
        sport,
        league: String(l.league || 'Sportsbook').slice(0, 80),
        marketLabel: String(l.marketLabel || '1X2').slice(0, 40),
        pickLabel: String(l.pickLabel || 'Selection').slice(0, 100),
        odds: Math.max(1.0, Math.min(10000, Number(l.odds) || 1.5)),
        startTimeMs,
        endTimeMs,
        startTimeLabel: String(l.startTimeLabel || formatNairobiDateTime(startTimeMs)).slice(0, 40),
        endTimeLabel: String(l.endTimeLabel || formatNairobiDateTime(endTimeMs)).slice(0, 40),
      };
    });

    const jackpotFinishTimeMs = Number.isFinite(Number(req.body?.jackpotFinishTimeMs))
      ? Number(req.body.jackpotFinishTimeMs)
      : type === 'jackpot'
      ? Math.max(...legs.map((l) => l.endTimeMs))
      : undefined;

    const record: StoredBetMeta = {
      betId,
      uid: authUser.uid,
      ticketCode,
      type,
      jackpotPoolId:
        typeof req.body?.jackpotPoolId === 'string'
          ? req.body.jackpotPoolId.slice(0, 40)
          : undefined,
      jackpotFinishTimeMs,
      jackpotFinishLabel: jackpotFinishTimeMs
        ? formatNairobiDateTime(jackpotFinishTimeMs)
        : undefined,
      legs,
      createdAt: now,
    };

    betMetadataStore.set(`${authUser.uid}:${betId}`, record);
    schedulePersistStores();
    res.json({ ok: true });
  });

  app.post('/api/bets/evaluate', requireFirebaseAuth, async (req, res) => {
    const authUser = (req as express.Request & { authUser: { uid: string } }).authUser;
    const inputBets = Array.isArray(req.body?.bets) ? req.body.bets : [];
    if (inputBets.length === 0) {
      res.json({ ok: true, evaluations: [] });
      return;
    }

    await syncFinishedSportScoreFixturesIfNeeded();
    const now = Date.now();

    const evaluations = inputBets.slice(0, 50).map((b: Record<string, unknown>) => {
      const betId = String(b.id || '');
      const type = (['single', 'multi', 'jackpot'].includes(String(b.type))
        ? String(b.type)
        : 'single') as 'single' | 'multi' | 'jackpot';
      const stored = betMetadataStore.get(`${authUser.uid}:${betId}`);
      const adminOverride = adminBetOverridesStore.get(`${authUser.uid}:${betId}`);
      const clientMeta =
        b.meta && typeof b.meta === 'object' ? (b.meta as Record<string, unknown>) : undefined;
      const clientMetaLegs = Array.isArray(clientMeta?.legs) ? clientMeta.legs : undefined;
      const fallbackSels = Array.isArray(b.selections) ? b.selections : [];

      const rawLegs =
        clientMetaLegs && clientMetaLegs.length > 0
          ? clientMetaLegs
          : stored?.legs && stored.legs.length > 0
          ? stored.legs
          : null;

      const legs: StoredBetLeg[] = rawLegs
        ? rawLegs.slice(0, 25).map((l: Record<string, unknown>) => {
            const sport = String(l.sport || 'football');
            const parsedStart = Number(l.startTimeMs);
            const startTimeMs =
              Number.isFinite(parsedStart) && parsedStart > 0 ? parsedStart : now + 30 * 60_000;
            const parsedEnd = Number(l.endTimeMs);
            const endTimeMs =
              Number.isFinite(parsedEnd) && parsedEnd > startTimeMs
                ? parsedEnd
                : startTimeMs + getSportDurationMs(sport);
            return {
              matchId: String(l.matchId || '').slice(0, 120),
              matchLabel: String(l.matchLabel || 'Fixture').slice(0, 140),
              sport,
              league: String(l.league || 'Sportsbook').slice(0, 80),
              marketLabel: String(l.marketLabel || '1X2').slice(0, 40),
              pickLabel: String(l.pickLabel || 'Selection').slice(0, 100),
              odds: Math.max(1.0, Math.min(10000, Number(l.odds) || 1.5)),
              startTimeMs,
              endTimeMs,
              startTimeLabel: String(
                l.startTimeLabel || formatNairobiDateTime(startTimeMs)
              ).slice(0, 40),
              endTimeLabel: String(l.endTimeLabel || formatNairobiDateTime(endTimeMs)).slice(0, 40),
            };
          })
        : fallbackSels.map((s: Record<string, unknown>) => {
            const matchLabel = String(s.matchLabel || 'Fixture');
            const vsParts = matchLabel.split(/\s+vs\s+/i);
            const looksVirtual =
              vsParts.length === 2 &&
              /\sV$/.test(vsParts[0].trim()) &&
              /\sV$/.test(vsParts[1].trim());
            const startMs = looksVirtual ? now - 5 * 60_000 : now + 30 * 60_000;
            const sport = looksVirtual ? 'virtuals' : 'football';
            const endMs = startMs + getSportDurationMs(sport);
            return {
              matchId: '',
              matchLabel,
              sport,
              league: looksVirtual ? 'Virtual Football' : 'Sportsbook',
              marketLabel: String(s.marketLabel || '1X2'),
              pickLabel: String(s.pickLabel || ''),
              odds: Number(s.odds) || 1.5,
              startTimeMs: startMs,
              endTimeMs: endMs,
              startTimeLabel: formatNairobiDateTime(startMs),
              endTimeLabel: formatNairobiDateTime(endMs),
            };
          });

      const isVirtualFootballLeg = (leg: StoredBetLeg): boolean => {
        if (String(leg.sport || '').toLowerCase() === 'virtuals') return true;
        if (String(leg.matchId || '').toLowerCase().startsWith('vf-')) return true;
        if (String(leg.league || '').toLowerCase().includes('virtual')) return true;
        const vsParts = String(leg.matchLabel || '').split(/\s+vs\s+/i);
        if (
          vsParts.length === 2 &&
          /\sV$/.test(vsParts[0].trim()) &&
          /\sV$/.test(vsParts[1].trim())
        ) {
          return true;
        }
        return false;
      };

      const resolveDeterministicVirtualScore = (leg: StoredBetLeg): { home: number; away: number } => {
        const slot = Math.floor((leg.startTimeMs || now) / 60_000);
        const seedHex = crypto
          .createHash('sha256')
          .update(`virtual-ft:${leg.matchId || leg.matchLabel}:${slot}`)
          .digest('hex');
        const h1 = parseInt(seedHex.slice(0, 8), 16) / 0xffffffff;
        const h2 = parseInt(seedHex.slice(8, 16), 16) / 0xffffffff;
        const goalBuckets = [0, 0, 1, 1, 1, 2, 2, 3, 4];
        const home = goalBuckets[Math.min(goalBuckets.length - 1, Math.floor(h1 * goalBuckets.length))];
        const away = goalBuckets[Math.min(goalBuckets.length - 1, Math.floor(h2 * goalBuckets.length))];
        return { home, away };
      };

      const evaluatedLegs = legs.map((leg) => {
        const virtualLeg = isVirtualFootballLeg(leg);
        const parts = leg.matchLabel.split(/\s+vs\s+/i);
        const byId = !virtualLeg && leg.matchId ? sportScoreOutcomeIndex.get(leg.matchId) : undefined;
        const byTeams =
          !virtualLeg && parts.length === 2
            ? sportScoreOutcomeIndex.get(normalizeTeamMatchKey(parts[0], parts[1]))
            : undefined;
        const scMatch = byId || byTeams;

        const effectiveStart = scMatch ? scMatch.startTimeMs : leg.startTimeMs;
        const effectiveEnd = scMatch
          ? scMatch.endTimeMs
          : virtualLeg
          ? Math.min(leg.endTimeMs, leg.startTimeMs + 3 * 60_000)
          : leg.endTimeMs;

        // Deterministic instant settlement for Virtual Football matches once virtual FT elapses
        if (virtualLeg && now >= effectiveEnd) {
          const { home, away } = resolveDeterministicVirtualScore({
            ...leg,
            startTimeMs: effectiveStart,
            endTimeMs: effectiveEnd,
          });
          const passed = gradePickFromFinalScore(leg.marketLabel, leg.pickLabel, home, away);
          return {
            ...leg,
            sport: 'virtuals',
            startTimeMs: effectiveStart,
            endTimeMs: effectiveEnd,
            startTimeLabel: formatNairobiDateTime(effectiveStart),
            endTimeLabel: formatNairobiDateTime(effectiveEnd),
            legStatus: (passed ? 'won' : 'lost') as 'won' | 'lost',
            homeScore: home,
            awayScore: away,
            liveMinute: 'FT',
          };
        }

        if (virtualLeg && now >= effectiveStart && now < effectiveEnd) {
          const totalMs = Math.max(60_000, effectiveEnd - effectiveStart);
          const prog = Math.max(0, Math.min(1, (now - effectiveStart) / totalMs));
          const liveMin = Math.max(1, Math.min(90, Math.round(prog * 90)));
          const finalFt = resolveDeterministicVirtualScore({
            ...leg,
            startTimeMs: effectiveStart,
            endTimeMs: effectiveEnd,
          });
          return {
            ...leg,
            sport: 'virtuals',
            startTimeMs: effectiveStart,
            endTimeMs: effectiveEnd,
            startTimeLabel: formatNairobiDateTime(effectiveStart),
            endTimeLabel: formatNairobiDateTime(effectiveEnd),
            legStatus: 'live' as const,
            homeScore: prog > 0.55 ? finalFt.home : Math.min(finalFt.home, prog > 0.25 ? 1 : 0),
            awayScore: prog > 0.72 ? finalFt.away : Math.min(finalFt.away, prog > 0.4 ? 1 : 0),
            liveMinute: `${liveMin}'`,
          };
        }

        // STRICT REAL OUTCOME ONLY: only mark won/lost when SportScore reports a verified
        // finished match with real numeric final scores. Never invent simulated scores!
        if (
          scMatch?.status === 'finished' &&
          scMatch.homeScore !== undefined &&
          Number.isFinite(scMatch.homeScore) &&
          scMatch.awayScore !== undefined &&
          Number.isFinite(scMatch.awayScore)
        ) {
          const passed = gradePickFromFinalScore(
            leg.marketLabel,
            leg.pickLabel,
            scMatch.homeScore,
            scMatch.awayScore
          );
          return {
            ...leg,
            startTimeMs: effectiveStart,
            endTimeMs: effectiveEnd,
            startTimeLabel: formatNairobiDateTime(effectiveStart),
            endTimeLabel: formatNairobiDateTime(effectiveEnd),
            legStatus: (passed ? 'won' : 'lost') as 'won' | 'lost',
            homeScore: scMatch.homeScore,
            awayScore: scMatch.awayScore,
            liveMinute: 'FT',
          };
        }

        if (scMatch?.status === 'live') {
          return {
            ...leg,
            startTimeMs: effectiveStart,
            endTimeMs: effectiveEnd,
            startTimeLabel: formatNairobiDateTime(effectiveStart),
            endTimeLabel: formatNairobiDateTime(effectiveEnd),
            legStatus: 'live' as const,
            homeScore: scMatch.homeScore,
            awayScore: scMatch.awayScore,
            liveMinute: scMatch.liveMinute || 'Live',
          };
        }

        if (now < effectiveStart) {
          return {
            ...leg,
            startTimeMs: effectiveStart,
            endTimeMs: effectiveEnd,
            startTimeLabel: formatNairobiDateTime(effectiveStart),
            endTimeLabel: formatNairobiDateTime(effectiveEnd),
            legStatus: 'upcoming' as const,
          };
        }

        if (now < effectiveEnd + 120_000) {
          const elapsedMin = Math.max(1, Math.min(90, Math.round((now - effectiveStart) / 60_000)));
          return {
            ...leg,
            startTimeMs: effectiveStart,
            endTimeMs: effectiveEnd,
            startTimeLabel: formatNairobiDateTime(effectiveStart),
            endTimeLabel: formatNairobiDateTime(effectiveEnd),
            legStatus: 'live' as const,
            liveMinute: `${elapsedMin}'`,
          };
        }

        // Scheduled end time has passed, but official full-time score has NOT arrived yet.
        // Keep ticket open and clearly marked awaiting_result until the real result is posted
        // or an Admin manually settles the ticket.
        return {
          ...leg,
          startTimeMs: effectiveStart,
          endTimeMs: effectiveEnd,
          startTimeLabel: formatNairobiDateTime(effectiveStart),
          endTimeLabel: formatNairobiDateTime(effectiveEnd),
          legStatus: 'awaiting_result' as const,
          liveMinute: 'Awaiting FT',
        };
      });

      const wonCount = evaluatedLegs.filter((l) => l.legStatus === 'won').length;
      const lostCount = evaluatedLegs.filter((l) => l.legStatus === 'lost').length;
      const awaitingResultCount = evaluatedLegs.filter((l) => l.legStatus === 'awaiting_result').length;
      const totalCount = evaluatedLegs.length;

      const jpPoolId =
        typeof (b.meta as Record<string, unknown> | undefined)?.jackpotPoolId === 'string'
          ? String((b.meta as Record<string, unknown>).jackpotPoolId)
          : stored?.jackpotPoolId;
      const clientJpFinish = Number(
        (b.meta as Record<string, unknown> | undefined)?.jackpotFinishTimeMs
      );
      const jpFinishMs =
        (Number.isFinite(clientJpFinish) && clientJpFinish > 0 ? clientJpFinish : undefined) ||
        stored?.jackpotFinishTimeMs ||
        (type === 'jackpot' ? Math.max(...evaluatedLegs.map((l) => l.endTimeMs)) : undefined);

      // Respect explicit Admin overrides — auto-evaluation never overwrites Admin decisions
      if (adminOverride && !adminOverride.deleted) {
        return {
          betId,
          ticketStatus:
            adminOverride.status === 'won'
              ? 'won'
              : adminOverride.status === 'lost'
              ? 'lost'
              : 'open',
          wonCount: adminOverride.status === 'won' ? totalCount : wonCount,
          lostCount: adminOverride.status === 'lost' ? Math.max(1, lostCount) : lostCount,
          awaitingResultCount,
          totalCount,
          verifiedByFeed: false,
          manualOverride: true,
          jackpotPoolId: jpPoolId,
          jackpotFinishTimeMs: jpFinishMs,
          jackpotFinishLabel: jpFinishMs ? formatNairobiDateTime(jpFinishMs) : undefined,
          legs: evaluatedLegs,
          evaluatedAtMs: now,
        };
      }

      let ticketStatus: 'open' | 'won' | 'lost' = 'open';
      let verifiedByFeed = false;
      if (type === 'jackpot') {
        // Real jackpot rule: NEVER settle or credit winnings before final fixture end time AND verified results
        if (jpFinishMs && now >= jpFinishMs + 120_000) {
          if (lostCount >= 1) {
            ticketStatus = 'lost';
            verifiedByFeed = true;
          } else if (wonCount === totalCount && totalCount > 0) {
            ticketStatus = 'won';
            verifiedByFeed = true;
          }
        }
      } else {
        // Real accumulator rule: 1 verified failed leg = lost; ALL legs verified won = won
        if (lostCount >= 1) {
          ticketStatus = 'lost';
          verifiedByFeed = true;
        } else if (wonCount === totalCount && totalCount > 0) {
          ticketStatus = 'won';
          verifiedByFeed = true;
        }
      }

      return {
        betId,
        ticketStatus,
        wonCount,
        lostCount,
        awaitingResultCount,
        totalCount,
        verifiedByFeed,
        manualOverride: false,
        jackpotPoolId: jpPoolId,
        jackpotFinishTimeMs: jpFinishMs,
        jackpotFinishLabel: jpFinishMs ? formatNairobiDateTime(jpFinishMs) : undefined,
        legs: evaluatedLegs,
        evaluatedAtMs: now,
      };
    });

    res.json({ ok: true, serverTime: now, evaluations });
  });

  // Dynamic Real-Time Jackpot Pools (uses real upcoming SportScore football matches + real countdowns)
  app.get('/api/jackpots', async (_req, res) => {
    try {
      const cacheKey = 'jackpot_pools_live_v1';
      const cached = cache.get(cacheKey) as CachedEntry<any[]> | undefined;
      if (cached && cached.expiresAt > Date.now()) {
        res.json({ ok: true, serverTime: Date.now(), pools: cached.data });
        return;
      }

      const { matches: liveBoard } = await getLiveSportsbookMatches();
      const now = Date.now();
      const upcomingFootball = liveBoard
        .filter(
          (m: any) =>
            m.sport === 'football' &&
            !m.isLive &&
            typeof m.startTimeMs === 'number' &&
            m.startTimeMs > now + 15 * 60_000
        )
        .sort((a: any, b: any) => (a.startTimeMs || 0) - (b.startTimeMs || 0));

      const fallbackTemplates = [
        { league: 'Premier League', homeTeam: 'Aston Villa', awayTeam: 'West Ham', odds: { '1': 1.85, X: 3.65, '2': 4.1 } },
        { league: 'Premier League', homeTeam: 'Brighton', awayTeam: 'Fulham', odds: { '1': 2.05, X: 3.45, '2': 3.55 } },
        { league: 'La Liga', homeTeam: 'Sevilla', awayTeam: 'Real Sociedad', odds: { '1': 2.45, X: 3.2, '2': 2.95 } },
        { league: 'Serie A', homeTeam: 'Roma', awayTeam: 'Lazio', odds: { '1': 2.35, X: 3.15, '2': 3.1 } },
        { league: 'FKF Premier League', homeTeam: 'Bandari', awayTeam: 'KCB FC', odds: { '1': 2.15, X: 3.0, '2': 3.45 } },
        { league: 'Bundesliga', homeTeam: 'RB Leipzig', awayTeam: 'Leverkusen', odds: { '1': 2.6, X: 3.5, '2': 2.55 } },
        { league: 'Ligue 1', homeTeam: 'Lyon', awayTeam: 'Marseille', odds: { '1': 2.4, X: 3.35, '2': 2.85 } },
        { league: 'Premier League', homeTeam: 'Everton', awayTeam: 'Brentford', odds: { '1': 2.3, X: 3.3, '2': 3.1 } },
        { league: 'Championship', homeTeam: 'Leeds United', awayTeam: 'Norwich', odds: { '1': 1.75, X: 3.6, '2': 4.65 } },
        { league: 'Serie A', homeTeam: 'Napoli', awayTeam: 'Atalanta', odds: { '1': 2.2, X: 3.4, '2': 3.2 } },
        { league: 'La Liga', homeTeam: 'Athletic Bilbao', awayTeam: 'Villarreal', odds: { '1': 2.1, X: 3.45, '2': 3.4 } },
        { league: 'FKF Premier League', homeTeam: 'Shabana', awayTeam: 'Kakamega Homeboyz', odds: { '1': 2.5, X: 2.95, '2': 2.85 } },
        { league: 'Premier League', homeTeam: 'Manchester Utd', awayTeam: 'Wolves', odds: { '1': 1.72, X: 3.85, '2': 4.5 } },
      ];

      const buildPoolFixtures = (count: number, offset: number, prefix: string) => {
        const list: any[] = [];
        for (let i = 0; i < count; i += 1) {
          const real = upcomingFootball[offset + i];
          if (real) {
            const startTimeMs = real.startTimeMs;
            const endTimeMs = real.endTimeMs || startTimeMs + getSportDurationMs('football');
            const m1x2 = real.markets?.['1X2'] || [];
            list.push({
              id: real.id,
              order: i + 1,
              league: real.league,
              homeTeam: real.homeTeam,
              awayTeam: real.awayTeam,
              kickoff: formatNairobiDateTime(startTimeMs),
              startTimeMs,
              endTimeMs,
              startTimeLabel: formatNairobiDateTime(startTimeMs),
              endTimeLabel: formatNairobiDateTime(endTimeMs),
              odds: {
                '1': m1x2[0]?.odds || 2.1,
                X: m1x2[1]?.odds || 3.3,
                '2': m1x2[2]?.odds || 3.2,
              },
            });
          } else {
            const tpl = fallbackTemplates[i % fallbackTemplates.length];
            const baseHour = new Date(now);
            baseHour.setUTCMinutes(0, 0, 0);
            const startTimeMs = baseHour.getTime() + (2 + i * 2) * 3600_000;
            const endTimeMs = startTimeMs + getSportDurationMs('football');
            list.push({
              id: `${prefix}-${i + 1}`,
              order: i + 1,
              league: tpl.league,
              homeTeam: tpl.homeTeam,
              awayTeam: tpl.awayTeam,
              kickoff: formatNairobiDateTime(startTimeMs),
              startTimeMs,
              endTimeMs,
              startTimeLabel: formatNairobiDateTime(startTimeMs),
              endTimeLabel: formatNairobiDateTime(endTimeMs),
              odds: tpl.odds,
            });
          }
        }
        return list;
      };

      const dailyFixtures = buildPoolFixtures(9, 0, 'jpd');
      const megaFixtures = buildPoolFixtures(13, upcomingFootball.length >= 22 ? 9 : 0, 'jpm');

      const buildPoolMeta = (
        id: string,
        title: string,
        prizeAmount: number,
        stakePerTicket: number,
        bonusesNote: string,
        fixtures: any[]
      ) => {
        const closesAtMs = Math.min(...fixtures.map((f) => f.startTimeMs));
        const finishTimeMs = Math.max(...fixtures.map((f) => f.endTimeMs));
        return {
          id,
          title,
          prizeAmount,
          stakePerTicket,
          closesAt: `${formatNairobiDateTime(closesAtMs)} EAT`,
          closesAtMs,
          finishTimeMs,
          finishTimeLabel: `${formatNairobiDateTime(finishTimeMs)} EAT`,
          bonusesNote,
          fixtures,
        };
      };

      const pools = [
        buildPoolMeta(
          'jp-mega',
          'SwariBet Mega Jackpot',
          sanitizeJackpotPrize(siteConfig.megaJackpotPrize, 50_000_000),
          sanitizeJackpotStake(siteConfig.megaJackpotStake, 99),
          'Settles after the final 13th fixture finishes',
          megaFixtures
        ),
        buildPoolMeta(
          'jp-daily',
          'SwariBet Daily Jackpot',
          sanitizeJackpotPrize(siteConfig.dailyJackpotPrize, 2_500_000),
          sanitizeJackpotStake(siteConfig.dailyJackpotStake, 50),
          'Settles after all 9 daily fixtures finish',
          dailyFixtures
        ),
      ];

      cache.set(cacheKey, { expiresAt: Date.now() + 5 * 60_000, data: pools });
      res.json({ ok: true, serverTime: now, pools });
    } catch {
      res.status(500).json({ ok: false, error: 'Failed to load jackpot schedule' });
    }
  });

  // -------------------------------------------------------------------------
  // Uploadcare Permanent File UUID Reference Database (.data/uploads.json)
  // CDN domain: https://48uir294af.ucarecd.net
  // -------------------------------------------------------------------------
  const UPLOADCARE_CDN_DOMAIN = 'https://48uir294af.ucarecd.net';
  const UUID_V4_RE = /^[a-fA-F0-9]{8}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{12}$/;

  interface StoredUploadFile {
    uuid: string;
    userId: string;
    cdnUrl: string;
    previewUrl: string;
    adaptiveVideoUrl: string;
    name: string;
    mimeType: string;
    size: number;
    isImage: boolean;
    isVideo: boolean;
    createdAtIso: string;
  }

  interface UserUploadBucket {
    avatarUuid?: string;
    files: StoredUploadFile[];
  }

  const uploadsDbFile = path.join(dataDir, 'uploads.json');
  const userUploadsStore = new Map<string, UserUploadBucket>();

  try {
    if (fs.existsSync(uploadsDbFile)) {
      const parsed = JSON.parse(fs.readFileSync(uploadsDbFile, 'utf8')) as Record<
        string,
        UserUploadBucket
      >;
      if (parsed && typeof parsed === 'object') {
        for (const [uid, bucket] of Object.entries(parsed)) {
          if (uid && bucket && Array.isArray(bucket.files)) {
            userUploadsStore.set(uid, {
              avatarUuid:
                typeof bucket.avatarUuid === 'string' && UUID_V4_RE.test(bucket.avatarUuid)
                  ? bucket.avatarUuid.toLowerCase()
                  : undefined,
              files: bucket.files.filter((f) => f && UUID_V4_RE.test(String(f.uuid || ''))).slice(0, 60),
            });
          }
        }
      }
    }
  } catch {
    // Ignore unreadable cache on startup
  }

  function persistUploadsStoreSync() {
    try {
      if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
      const out: Record<string, UserUploadBucket> = {};
      for (const [uid, bucket] of userUploadsStore.entries()) {
        out[uid] = bucket;
      }
      fs.writeFileSync(uploadsDbFile, JSON.stringify(out, null, 2));
    } catch {
      // Non-fatal disk write error
    }
  }

  app.get('/api/uploads', requireFirebaseAuth, (req, res) => {
    const authUser = (req as express.Request & { authUser: { uid: string } }).authUser;
    const bucket = userUploadsStore.get(authUser.uid) || { files: [] };
    res.json({
      ok: true,
      cdnDomain: UPLOADCARE_CDN_DOMAIN,
      avatarUuid: bucket.avatarUuid || null,
      files: bucket.files,
    });
  });

  app.post('/api/uploads', requireFirebaseAuth, (req, res) => {
    const authUser = (req as express.Request & { authUser: { uid: string } }).authUser;
    const rawFiles = Array.isArray(req.body?.files) ? req.body.files : [];
    const setAvatar = Boolean(req.body?.setAvatar);

    if (rawFiles.length === 0 || rawFiles.length > 25) {
      res.status(400).json({ ok: false, error: 'Provide between 1 and 25 uploaded files.' });
      return;
    }

    const bucket: UserUploadBucket = userUploadsStore.get(authUser.uid) || { files: [] };
    const existingMap = new Map(bucket.files.map((f) => [f.uuid, f]));
    const added: StoredUploadFile[] = [];

    for (const raw of rawFiles) {
      const uuid = String(raw?.uuid || '').trim().toLowerCase();
      if (!UUID_V4_RE.test(uuid)) continue;

      const mimeType = String(raw?.mimeType || 'application/octet-stream').trim().slice(0, 100);
      const isVideo =
        typeof raw?.isVideo === 'boolean' ? raw.isVideo : mimeType.startsWith('video/');
      const isImage =
        typeof raw?.isImage === 'boolean' ? raw.isImage : mimeType.startsWith('image/');
      const rawCdnUrl = String(raw?.cdnUrl || '').trim();
      const cdnUrl = rawCdnUrl.startsWith(`${UPLOADCARE_CDN_DOMAIN}/${uuid}`)
        ? rawCdnUrl.slice(0, 320)
        : `${UPLOADCARE_CDN_DOMAIN}/${uuid}/`;

      const record: StoredUploadFile = {
        uuid,
        userId: authUser.uid,
        cdnUrl,
        previewUrl: `${UPLOADCARE_CDN_DOMAIN}/${uuid}/-/preview/1000x1000/`,
        adaptiveVideoUrl: `${UPLOADCARE_CDN_DOMAIN}/${uuid}/adaptive_video/`,
        name: String(raw?.name || `file-${uuid.slice(0, 8)}`).trim().slice(0, 160) || uuid,
        mimeType,
        size: Math.max(0, Math.min(524288000, Math.round(Number(raw?.size) || 0))),
        isImage,
        isVideo,
        createdAtIso: new Date().toISOString(),
      };
      existingMap.set(uuid, record);
      added.push(record);
    }

    if (added.length === 0) {
      res.status(400).json({ ok: false, error: 'No valid Uploadcare file UUIDs provided.' });
      return;
    }

    bucket.files = Array.from(existingMap.values())
      .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso))
      .slice(0, 60);

    const firstImage = added.find((f) => f.isImage);
    if (setAvatar && firstImage) {
      bucket.avatarUuid = firstImage.uuid;
    }

    userUploadsStore.set(authUser.uid, bucket);
    persistUploadsStoreSync();

    res.json({
      ok: true,
      addedCount: added.length,
      avatarUuid: bucket.avatarUuid || null,
      files: bucket.files,
    });
  });

  app.patch('/api/uploads/avatar', requireFirebaseAuth, (req, res) => {
    const authUser = (req as express.Request & { authUser: { uid: string } }).authUser;
    const rawUuid = req.body?.uuid;
    const bucket: UserUploadBucket = userUploadsStore.get(authUser.uid) || { files: [] };

    if (rawUuid === null || rawUuid === '') {
      delete bucket.avatarUuid;
      userUploadsStore.set(authUser.uid, bucket);
      persistUploadsStoreSync();
      res.json({ ok: true, avatarUuid: null });
      return;
    }

    const uuid = String(rawUuid || '').trim().toLowerCase();
    if (!UUID_V4_RE.test(uuid) || !bucket.files.some((f) => f.uuid === uuid)) {
      res.status(404).json({ ok: false, error: 'Uploaded file reference not found.' });
      return;
    }

    bucket.avatarUuid = uuid;
    userUploadsStore.set(authUser.uid, bucket);
    persistUploadsStoreSync();
    res.json({ ok: true, avatarUuid: uuid });
  });

  app.delete('/api/uploads/:uuid', requireFirebaseAuth, (req, res) => {
    const authUser = (req as express.Request & { authUser: { uid: string } }).authUser;
    const uuid = String(req.params.uuid || '').trim().toLowerCase();
    if (!UUID_V4_RE.test(uuid)) {
      res.status(400).json({ ok: false, error: 'Invalid file UUID.' });
      return;
    }
    const bucket: UserUploadBucket = userUploadsStore.get(authUser.uid) || { files: [] };
    bucket.files = bucket.files.filter((f) => f.uuid !== uuid);
    if (bucket.avatarUuid === uuid) {
      delete bucket.avatarUuid;
    }
    userUploadsStore.set(authUser.uid, bucket);
    persistUploadsStoreSync();
    res.json({
      ok: true,
      avatarUuid: bucket.avatarUuid || null,
      files: bucket.files,
    });
  });

  // -------------------------------------------------------------------------
  // Admin CMS Database (.data/site_config.json): Logo, Favicon, Slideshow, Adverts, Flash Adverts
  // -------------------------------------------------------------------------
  interface AdminSlideRecord {
    id: string;
    kicker: string;
    title: string;
    subtitle: string;
    imageUrl: string;
    mediaType?: 'image' | 'video';
    ctaLabel: string;
    target: string;
    active: boolean;
    createdAtIso: string;
  }

  interface AdminAdvertRecord {
    id: string;
    badge: string;
    title: string;
    subtitle: string;
    imageUrl: string;
    mediaType?: 'image' | 'video';
    ctaLabel: string;
    target: string;
    active: boolean;
    createdAtIso: string;
  }

  interface FlashAdvertRecord {
    id: string;
    title: string;
    message: string;
    imageUrl: string;
    mediaType?: 'image' | 'video';
    ctaLabel: string;
    target: string;
    durationSeconds: number;
    repeatSeconds: number;
    active: boolean;
    createdAtIso: string;
  }

  type OpeningAnimationStyle = 'kinetic' | 'emerald' | 'gold' | 'none';

  interface LogoHistoryRecord {
    id: string;
    url: string;
    label?: string;
    uploadedAtIso: string;
  }

  interface SiteConfigStore {
    siteName: string;
    logoUrl: string;
    faviconUrl: string;
    appLogoUrl: string;
    logoHistory: LogoHistoryRecord[];
    openingAnimation: OpeningAnimationStyle;
    openingAnimationUrl: string;
    megaJackpotBgUrl: string;
    megaJackpotBgType: 'image' | 'video';
    dailyJackpotBgUrl: string;
    dailyJackpotBgType: 'image' | 'video';
    casinoBgUrl: string;
    casinoBgType: 'image' | 'video';
    virtualsBgUrl: string;
    virtualsBgType: 'image' | 'video';
    casinoGameImages: Record<string, string>;
    megaJackpotPrize: number;
    megaJackpotStake: number;
    dailyJackpotPrize: number;
    dailyJackpotStake: number;
    slides: AdminSlideRecord[];
    adverts: AdminAdvertRecord[];
    flashAdverts: FlashAdvertRecord[];
    updatedAtIso: string;
  }

  const siteConfigFile = path.join(dataDir, 'site_config.json');

  function sanitizeOpeningAnimation(raw: unknown): OpeningAnimationStyle {
    return raw === 'emerald' || raw === 'gold' || raw === 'none' ? raw : 'kinetic';
  }

  function inferMediaType(url: string, explicit?: unknown): 'image' | 'video' {
    if (explicit === 'video' || explicit === 'image') return explicit;
    const lower = url.toLowerCase();
    if (lower.includes('/adaptive_video') || /\.(mp4|webm|mov|m3u8)(\?|$)/i.test(lower)) {
      return 'video';
    }
    return 'image';
  }

  function sanitizeMediaUrl(raw: unknown): string {
    const val = String(raw || '').trim().slice(0, 500);
    if (!val) return '';
    if (val.startsWith('/assets/') || val.startsWith('/src/assets/')) return val;
    try {
      const u = new URL(val);
      if (u.protocol === 'https:' || u.protocol === 'http:') return u.toString();
    } catch {
      return '';
    }
    return '';
  }

  function sanitizeCasinoGameImages(raw: unknown): Record<string, string> {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      const cleanKey = String(k || '').trim().slice(0, 60);
      const cleanUrl = sanitizeMediaUrl(v);
      if (cleanKey && cleanUrl) {
        out[cleanKey] = cleanUrl;
      }
      if (Object.keys(out).length >= 60) break;
    }
    return out;
  }

  function sanitizeJackpotPrize(raw: unknown, fallback: number): number {
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 100) return fallback;
    return Math.min(10_000_000_000, Math.round(n));
  }

  function sanitizeJackpotStake(raw: unknown, fallback: number): number {
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 1) return fallback;
    return Math.min(1_000_000, Number(n.toFixed(2)));
  }

  function sanitizeLogoHistory(
    raw: unknown,
    fallbackUrls: Array<{ url: string; label: string; uploadedAtIso?: string }> = []
  ): LogoHistoryRecord[] {
    const seenUrls = new Set<string>();
    const seenIds = new Set<string>();
    const out: LogoHistoryRecord[] = [];
    const pushItem = (urlRaw: unknown, idRaw?: unknown, labelRaw?: unknown, isoRaw?: unknown) => {
      const url = sanitizeMediaUrl(urlRaw);
      if (!url || seenUrls.has(url)) return;
      seenUrls.add(url);
      const idHash = crypto.createHash('sha1').update(url).digest('hex').slice(0, 10);
      const rawStr = typeof idRaw === 'string' ? idRaw.trim().slice(0, 64) : '';
      let id = !rawStr || rawStr === 'logo_w1000x1000' || seenIds.has(rawStr) ? `logo_${idHash}` : rawStr;
      let suffix = 2;
      while (seenIds.has(id)) {
        id = `logo_${idHash}_${suffix++}`;
      }
      seenIds.add(id);
      const label = String(labelRaw || '').trim().slice(0, 60);
      const uploadedAtIso =
        typeof isoRaw === 'string' && !Number.isNaN(Date.parse(isoRaw))
          ? isoRaw
          : new Date().toISOString();
      out.push({
        id,
        url,
        ...(label ? { label } : {}),
        uploadedAtIso,
      });
    };

    if (Array.isArray(raw)) {
      for (const item of raw) {
        if (item && typeof item === 'object') {
          const rec = item as Record<string, unknown>;
          pushItem(rec.url, rec.id, rec.label, rec.uploadedAtIso);
        }
        if (out.length >= 40) break;
      }
    }
    for (const fb of fallbackUrls) {
      if (out.length >= 40) break;
      pushItem(fb.url, undefined, fb.label, fb.uploadedAtIso);
    }
    return out;
  }

  function mergeLogoHistory(
    baseList: LogoHistoryRecord[],
    additions: Array<{ url: string; label: string; uploadedAtIso?: string }>
  ): LogoHistoryRecord[] {
    return sanitizeLogoHistory(baseList, additions);
  }

  const DEFAULT_SERVER_LOGO_URL = '/swaribet-logo.png';
  const DEFAULT_SERVER_FAVICON_URL = '/favicon-192x192.png';

  function defaultSiteConfig(): SiteConfigStore {
    return {
      siteName: 'SwariBet',
      logoUrl: DEFAULT_SERVER_LOGO_URL,
      faviconUrl: DEFAULT_SERVER_FAVICON_URL,
      appLogoUrl: DEFAULT_SERVER_LOGO_URL,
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
  }

  let siteConfig: SiteConfigStore = defaultSiteConfig();
  try {
    if (fs.existsSync(siteConfigFile)) {
      const parsed = JSON.parse(fs.readFileSync(siteConfigFile, 'utf8')) as Partial<SiteConfigStore>;
      if (parsed && typeof parsed === 'object') {
        const megaUrl = sanitizeMediaUrl(parsed.megaJackpotBgUrl);
        const dailyUrl = sanitizeMediaUrl(parsed.dailyJackpotBgUrl);
        const casinoUrl = sanitizeMediaUrl(parsed.casinoBgUrl);
        const virtualsUrl = sanitizeMediaUrl(parsed.virtualsBgUrl);
        const parsedLogoUrl = sanitizeMediaUrl(parsed.logoUrl) || DEFAULT_SERVER_LOGO_URL;
        const parsedFaviconUrl = sanitizeMediaUrl(parsed.faviconUrl) || DEFAULT_SERVER_FAVICON_URL;
        const parsedAppLogoUrl = sanitizeMediaUrl(parsed.appLogoUrl) || DEFAULT_SERVER_LOGO_URL;
        const parsedUpdatedIso = String(parsed.updatedAtIso || '');
        siteConfig = {
          siteName: String(parsed.siteName || 'SwariBet').slice(0, 40) || 'SwariBet',
          logoUrl: parsedLogoUrl,
          faviconUrl: parsedFaviconUrl,
          appLogoUrl: parsedAppLogoUrl,
          logoHistory: sanitizeLogoHistory(parsed.logoHistory, [
            { url: parsedLogoUrl, label: 'Header Logo', uploadedAtIso: parsedUpdatedIso || undefined },
            { url: parsedFaviconUrl, label: 'Browser Favicon', uploadedAtIso: parsedUpdatedIso || undefined },
            { url: parsedAppLogoUrl, label: 'App Icon', uploadedAtIso: parsedUpdatedIso || undefined },
          ]),
          openingAnimation: sanitizeOpeningAnimation(parsed.openingAnimation),
          openingAnimationUrl: sanitizeMediaUrl(parsed.openingAnimationUrl),
          megaJackpotBgUrl: megaUrl,
          megaJackpotBgType: megaUrl ? inferMediaType(megaUrl, parsed.megaJackpotBgType) : 'image',
          dailyJackpotBgUrl: dailyUrl,
          dailyJackpotBgType: dailyUrl ? inferMediaType(dailyUrl, parsed.dailyJackpotBgType) : 'image',
          casinoBgUrl: casinoUrl,
          casinoBgType: casinoUrl ? inferMediaType(casinoUrl, parsed.casinoBgType) : 'image',
          virtualsBgUrl: virtualsUrl,
          virtualsBgType: virtualsUrl ? inferMediaType(virtualsUrl, parsed.virtualsBgType) : 'image',
          casinoGameImages: sanitizeCasinoGameImages(parsed.casinoGameImages),
          megaJackpotPrize: sanitizeJackpotPrize(parsed.megaJackpotPrize, 50_000_000),
          megaJackpotStake: sanitizeJackpotStake(parsed.megaJackpotStake, 99),
          dailyJackpotPrize: sanitizeJackpotPrize(parsed.dailyJackpotPrize, 2_500_000),
          dailyJackpotStake: sanitizeJackpotStake(parsed.dailyJackpotStake, 50),
          slides: Array.isArray(parsed.slides) ? parsed.slides.slice(0, 20) : [],
          adverts: Array.isArray(parsed.adverts) ? parsed.adverts.slice(0, 24) : [],
          flashAdverts: Array.isArray(parsed.flashAdverts) ? parsed.flashAdverts.slice(0, 15) : [],
          updatedAtIso: parsedUpdatedIso,
        };
      }
    }
  } catch {
    siteConfig = defaultSiteConfig();
  }

  const realtimeSseClients = new Set<express.Response>();
  const ogAssetCache = new Map<string, { expiresAt: number; buffer: Buffer | null }>();

  function broadcastRealtimeEvent(
    eventType:
      | 'siteConfig'
      | 'paymentConfig'
      | 'depositAccounts'
      | 'walletUpdate'
      | 'casinoControl'
      | 'notification'
      | 'betUpdated'
      | 'crashChat'
      | 'crashRain'
      | 'crashFreeBets'
      | 'crashLiveRoom'
      | 'sessionConflict'
      | 'gameConflict',
    payload?: unknown
  ) {
    if (realtimeSseClients.size === 0) return;
    const encoded = `event: ${eventType}\ndata: ${JSON.stringify(payload ?? { updatedAtIso: new Date().toISOString() })}\n\n`;
    for (const clientRes of Array.from(realtimeSseClients)) {
      try {
        clientRes.write(encoded);
      } catch {
        realtimeSseClients.delete(clientRes);
      }
    }
  }

  interface BroadcastNotificationRecord {
    id: string;
    title: string;
    body: string;
    url: string;
    playSound: boolean;
    variant: 'default' | 'deposit' | 'alert';
    textOnly?: boolean;
    category?: 'sports' | 'casino' | 'general';
    createdAtIso: string;
  }
  const NOTIFICATIONS_INBOX_FILE = path.join(dataDir, 'notifications_inbox.json');
  const recentBroadcastNotifications: BroadcastNotificationRecord[] = [];
  try {
    if (fs.existsSync(NOTIFICATIONS_INBOX_FILE)) {
      const saved = JSON.parse(fs.readFileSync(NOTIFICATIONS_INBOX_FILE, 'utf8'));
      if (Array.isArray(saved)) {
        recentBroadcastNotifications.push(...saved.slice(0, 50));
      }
    }
  } catch {
    // Start fresh if unreadable
  }
  const persistNotificationsInboxSync = () => {
    const snapshot = recentBroadcastNotifications.slice(0, 50);
    try {
      if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
      const tmp = `${NOTIFICATIONS_INBOX_FILE}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(snapshot, null, 2));
      fs.renameSync(tmp, NOTIFICATIONS_INBOX_FILE);
    } catch {
      // Non-fatal
    }
    void mirrorAdminDocSet('adminSettings', 'notificationsInbox', {
      items: snapshot,
      updatedAtIso: new Date().toISOString(),
    }).catch(() => {});
  };

  // Ensure live notifications inbox always includes fresh clickable links to top games & 24/7 support
  const ensureFeaturedLiveNotifications = () => {
    const seeded: BroadcastNotificationRecord[] = [
      {
        id: 'notif_featured_aviator_live',
        title: 'Most Played: Aviator & JetX Live Rounds',
        body: 'Join thousands flying live on Aviator, JetX & Avionix right now. Instant M-Pesa deposits & cashouts 24/7.',
        url: '/casino/play/spribe/aviator',
        playSound: true,
        variant: 'alert',
        createdAtIso: new Date().toISOString(),
      },
      {
        id: 'notif_featured_virtual_3d',
        title: '3D Virtual Football Stadium Is Live',
        body: 'Watch full 3D stadium matchdays every 3 minutes with instant settlement across Kenya.',
        url: '/virtual',
        playSound: true,
        variant: 'default',
        createdAtIso: new Date(Date.now() - 60_000).toISOString(),
      },
      {
        id: 'notif_featured_support_247',
        title: '24/7 Live Support & Instant M-Pesa Desk',
        body: 'Need help with a deposit, withdrawal, bet settlement, or account? Tap here to chat live with SwariBet Support.',
        url: 'support:chat',
        playSound: false,
        variant: 'deposit',
        createdAtIso: new Date(Date.now() - 120_000).toISOString(),
      },
    ];
    let changed = false;
    for (let i = seeded.length - 1; i >= 0; i--) {
      const item = seeded[i];
      if (!recentBroadcastNotifications.some((n) => n.id === item.id)) {
        recentBroadcastNotifications.unshift(item);
        changed = true;
      }
    }
    if (changed) {
      if (recentBroadcastNotifications.length > 50) recentBroadcastNotifications.length = 50;
      persistNotificationsInboxSync();
    }
  };
  ensureFeaturedLiveNotifications();

  const casinoEngine = new ServerCasinoControlEngine(dataDir, (publicCfg) => {
    broadcastRealtimeEvent('casinoControl', publicCfg);
  });
  void loadCasinoGameSettingsFromNeon()
    .then((rows) => {
      if (rows.length > 0) casinoEngine.hydrateGameSettingsFromNeon(rows);
    })
    .catch(() => {});

  function stableJsonStringify(val: unknown): string {
    if (val === null || typeof val !== 'object') return JSON.stringify(val);
    if (Array.isArray(val)) return `[${val.map(stableJsonStringify).join(',')}]`;
    const obj = val as Record<string, unknown>;
    const keys = Object.keys(obj).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${stableJsonStringify(obj[k])}`).join(',')}}`;
  }

  function siteConfigSignature(cfg: SiteConfigStore): string {
    return stableJsonStringify({
      siteName: cfg.siteName,
      logoUrl: cfg.logoUrl,
      faviconUrl: cfg.faviconUrl,
      appLogoUrl: cfg.appLogoUrl,
      logoHistory: cfg.logoHistory,
      openingAnimation: cfg.openingAnimation,
      openingAnimationUrl: cfg.openingAnimationUrl,
      megaJackpotBgUrl: cfg.megaJackpotBgUrl,
      megaJackpotBgType: cfg.megaJackpotBgType,
      dailyJackpotBgUrl: cfg.dailyJackpotBgUrl,
      dailyJackpotBgType: cfg.dailyJackpotBgType,
      casinoBgUrl: cfg.casinoBgUrl,
      casinoBgType: cfg.casinoBgType,
      virtualsBgUrl: cfg.virtualsBgUrl,
      virtualsBgType: cfg.virtualsBgType,
      casinoGameImages: cfg.casinoGameImages,
      megaJackpotPrize: cfg.megaJackpotPrize,
      megaJackpotStake: cfg.megaJackpotStake,
      dailyJackpotPrize: cfg.dailyJackpotPrize,
      dailyJackpotStake: cfg.dailyJackpotStake,
      slides: cfg.slides,
      adverts: cfg.adverts,
      flashAdverts: cfg.flashAdverts,
    });
  }

  function persistSiteConfigSync(preserveUpdatedAtIso?: string, broadcast = true, skipMirror = false) {
    siteConfig.updatedAtIso = preserveUpdatedAtIso || new Date().toISOString();
    ogAssetCache.clear();
    cache.delete('jackpot_pools_live_v1');
    try {
      if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
      const tmpFile = `${siteConfigFile}.${process.pid}.tmp`;
      fs.writeFileSync(tmpFile, JSON.stringify(siteConfig, null, 2));
      fs.renameSync(tmpFile, siteConfigFile);
    } catch {
      // Ignore write errors
    }
    if (broadcast) {
      broadcastRealtimeEvent('siteConfig', siteConfig);
    }
    if (!skipMirror) {
      void mirrorAdminDocSet(
        'siteConfig',
        'public',
        siteConfig as unknown as Record<string, unknown>
      ).catch(() => {});
      void mirrorRecordToFreeDbs('siteConfig', 'public', siteConfig).catch(() => {});
    }
  }

  let siteConfigSyncInFlight: Promise<void> | null = null;
  let lastLocalSiteConfigOverrideAt = 0;

  async function syncSiteConfigFromFirestore(_force = true): Promise<void> {
    if (siteConfigSyncInFlight) return siteConfigSyncInFlight;
    siteConfigSyncInFlight = (async () => {
      try {
        const remote = await fetchFirestorePublicDoc('siteConfig/public');
        if (!remote) return;
        const remoteUpdatedAtIso = typeof remote.updatedAtIso === 'string' ? remote.updatedAtIso : '';
        const remoteMs = remoteUpdatedAtIso ? Date.parse(remoteUpdatedAtIso) : 0;
        const localMs = siteConfig.updatedAtIso ? Date.parse(siteConfig.updatedAtIso) : 0;
        const megaUrl = sanitizeMediaUrl(remote.megaJackpotBgUrl);
        const dailyUrl = sanitizeMediaUrl(remote.dailyJackpotBgUrl);
        const casinoUrl = sanitizeMediaUrl(remote.casinoBgUrl);
        const virtualsUrl = sanitizeMediaUrl(remote.virtualsBgUrl);
        const remoteLogoUrl = sanitizeMediaUrl(remote.logoUrl) || DEFAULT_SERVER_LOGO_URL;
        const remoteFaviconUrl = sanitizeMediaUrl(remote.faviconUrl) || DEFAULT_SERVER_FAVICON_URL;
        const remoteAppLogoUrl = sanitizeMediaUrl(remote.appLogoUrl) || DEFAULT_SERVER_LOGO_URL;
        const nextRemoteConfig: SiteConfigStore = {
          siteName: String(remote.siteName || 'SwariBet').slice(0, 40) || 'SwariBet',
          logoUrl: remoteLogoUrl,
          faviconUrl: remoteFaviconUrl,
          appLogoUrl: remoteAppLogoUrl,
          logoHistory: sanitizeLogoHistory(
            Array.isArray(remote.logoHistory) ? remote.logoHistory : siteConfig.logoHistory,
            [
              { url: remoteLogoUrl, label: 'Header Logo', uploadedAtIso: remoteUpdatedAtIso || undefined },
              { url: remoteFaviconUrl, label: 'Browser Favicon', uploadedAtIso: remoteUpdatedAtIso || undefined },
              { url: remoteAppLogoUrl, label: 'App Icon', uploadedAtIso: remoteUpdatedAtIso || undefined },
              ...siteConfig.logoHistory.map((item) => ({
                url: item.url,
                label: item.label || 'Saved Logo',
                uploadedAtIso: item.uploadedAtIso,
              })),
            ]
          ),
          openingAnimation: sanitizeOpeningAnimation(remote.openingAnimation),
          openingAnimationUrl: sanitizeMediaUrl(remote.openingAnimationUrl),
          megaJackpotBgUrl: megaUrl,
          megaJackpotBgType: megaUrl ? inferMediaType(megaUrl, remote.megaJackpotBgType) : 'image',
          dailyJackpotBgUrl: dailyUrl,
          dailyJackpotBgType: dailyUrl ? inferMediaType(dailyUrl, remote.dailyJackpotBgType) : 'image',
          casinoBgUrl: casinoUrl,
          casinoBgType: casinoUrl ? inferMediaType(casinoUrl, remote.casinoBgType) : 'image',
          virtualsBgUrl: virtualsUrl,
          virtualsBgType: virtualsUrl ? inferMediaType(virtualsUrl, remote.virtualsBgType) : 'image',
          casinoGameImages: sanitizeCasinoGameImages(remote.casinoGameImages),
          megaJackpotPrize:
            remote.megaJackpotPrize !== undefined && remote.megaJackpotPrize !== null
              ? sanitizeJackpotPrize(remote.megaJackpotPrize, siteConfig.megaJackpotPrize)
              : siteConfig.megaJackpotPrize,
          megaJackpotStake:
            remote.megaJackpotStake !== undefined && remote.megaJackpotStake !== null
              ? sanitizeJackpotStake(remote.megaJackpotStake, siteConfig.megaJackpotStake)
              : siteConfig.megaJackpotStake,
          dailyJackpotPrize:
            remote.dailyJackpotPrize !== undefined && remote.dailyJackpotPrize !== null
              ? sanitizeJackpotPrize(remote.dailyJackpotPrize, siteConfig.dailyJackpotPrize)
              : siteConfig.dailyJackpotPrize,
          dailyJackpotStake:
            remote.dailyJackpotStake !== undefined && remote.dailyJackpotStake !== null
              ? sanitizeJackpotStake(remote.dailyJackpotStake, siteConfig.dailyJackpotStake)
              : siteConfig.dailyJackpotStake,
          slides: Array.isArray(remote.slides) ? (remote.slides.slice(0, 20) as AdminSlideRecord[]) : siteConfig.slides,
          adverts: Array.isArray(remote.adverts) ? (remote.adverts.slice(0, 24) as AdminAdvertRecord[]) : siteConfig.adverts,
          flashAdverts: Array.isArray(remote.flashAdverts)
            ? (remote.flashAdverts.slice(0, 15) as FlashAdvertRecord[])
            : siteConfig.flashAdverts,
          updatedAtIso: remoteUpdatedAtIso || siteConfig.updatedAtIso || new Date().toISOString(),
        };

        // NEVER revert a saved local siteConfig to an older, equal, or untimestamped Firestore snapshot
        const localIsNewerOrEqual =
          localMs > 0 && (remoteMs === 0 || remoteMs <= localMs);
        const recentLocalOverride =
          lastLocalSiteConfigOverrideAt > 0 &&
          Date.now() - lastLocalSiteConfigOverrideAt < 120_000 &&
          remoteMs <= localMs;

        if (!localIsNewerOrEqual && !recentLocalOverride && siteConfigSignature(nextRemoteConfig) !== siteConfigSignature(siteConfig)) {
          siteConfig = nextRemoteConfig;
          persistSiteConfigSync(siteConfig.updatedAtIso, true);
        }
      } catch {
        // Keep local store when offline or unprovisioned
      } finally {
        siteConfigSyncInFlight = null;
      }
    })();
    return siteConfigSyncInFlight;
  }

  let lastSiteConfigSyncAt = 0;

  app.get('/api/site-config', async (_req, res) => {
    if (Date.now() - lastSiteConfigSyncAt > 5_000) {
      lastSiteConfigSyncAt = Date.now();
      await syncSiteConfigFromFirestore(true).catch(() => {});
    }
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.json({ ok: true, config: siteConfig });
  });

  app.get('/api/realtime-events', async (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    realtimeSseClients.add(res);
    if (Date.now() - lastSiteConfigSyncAt > 5_000) {
      lastSiteConfigSyncAt = Date.now();
      await syncSiteConfigFromFirestore(true).catch(() => {});
    }
    try {
      res.write(`event: siteConfig\ndata: ${JSON.stringify(siteConfig)}\n\n`);
      res.write(`event: casinoControl\ndata: ${JSON.stringify(casinoEngine.getPublicConfig())}\n\n`);
    } catch {
      realtimeSseClients.delete(res);
      return;
    }

    const pingTimer = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        realtimeSseClients.delete(res);
        clearInterval(pingTimer);
      }
    }, 20_000);

    req.on('close', () => {
      realtimeSseClients.delete(res);
      clearInterval(pingTimer);
    });
  });

  app.put('/api/site-config', requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    const prevSignature = siteConfigSignature(siteConfig);
    const body = (req.body || {}) as Record<string, unknown>;
    const nextName = String(body.siteName || siteConfig.siteName || 'SwariBet').trim().slice(0, 40);
    const nextLogo = body.logoUrl !== undefined ? sanitizeMediaUrl(body.logoUrl) : siteConfig.logoUrl;
    const nextFavicon =
      body.faviconUrl !== undefined ? sanitizeMediaUrl(body.faviconUrl) : siteConfig.faviconUrl;
    const nextAppLogo =
      body.appLogoUrl !== undefined ? sanitizeMediaUrl(body.appLogoUrl) : siteConfig.appLogoUrl;
    const nextAnim =
      body.openingAnimation !== undefined
        ? sanitizeOpeningAnimation(body.openingAnimation)
        : siteConfig.openingAnimation;
    const nextAnimUrl =
      body.openingAnimationUrl !== undefined
        ? sanitizeMediaUrl(body.openingAnimationUrl)
        : siteConfig.openingAnimationUrl;
    const nextMegaUrl =
      body.megaJackpotBgUrl !== undefined
        ? sanitizeMediaUrl(body.megaJackpotBgUrl)
        : siteConfig.megaJackpotBgUrl;
    const nextDailyUrl =
      body.dailyJackpotBgUrl !== undefined
        ? sanitizeMediaUrl(body.dailyJackpotBgUrl)
        : siteConfig.dailyJackpotBgUrl;
    const nextCasinoUrl =
      body.casinoBgUrl !== undefined
        ? sanitizeMediaUrl(body.casinoBgUrl)
        : siteConfig.casinoBgUrl;
    const nextVirtualsUrl =
      body.virtualsBgUrl !== undefined
        ? sanitizeMediaUrl(body.virtualsBgUrl)
        : siteConfig.virtualsBgUrl;
    if (Array.isArray(body.slides)) {
      siteConfig.slides = body.slides.slice(0, 20) as AdminSlideRecord[];
    }
    if (Array.isArray(body.adverts)) {
      siteConfig.adverts = body.adverts.slice(0, 24) as AdminAdvertRecord[];
    }
    if (Array.isArray(body.flashAdverts)) {
      siteConfig.flashAdverts = body.flashAdverts.slice(0, 15) as FlashAdvertRecord[];
    }
    siteConfig.siteName = nextName || 'SwariBet';
    siteConfig.logoUrl = nextLogo;
    siteConfig.faviconUrl = nextFavicon;
    siteConfig.appLogoUrl = nextAppLogo;
    const baseLogoHistory = Array.isArray(body.logoHistory)
      ? sanitizeLogoHistory(body.logoHistory)
      : siteConfig.logoHistory;
    siteConfig.logoHistory = mergeLogoHistory(baseLogoHistory, [
      { url: nextLogo, label: 'Header Logo' },
      { url: nextFavicon, label: 'Browser Favicon' },
      { url: nextAppLogo, label: 'App Icon' },
    ]);
    siteConfig.openingAnimation = nextAnim;
    siteConfig.openingAnimationUrl = nextAnimUrl;
    siteConfig.megaJackpotBgUrl = nextMegaUrl;
    siteConfig.megaJackpotBgType = nextMegaUrl
      ? inferMediaType(nextMegaUrl, body.megaJackpotBgType ?? siteConfig.megaJackpotBgType)
      : 'image';
    siteConfig.dailyJackpotBgUrl = nextDailyUrl;
    siteConfig.dailyJackpotBgType = nextDailyUrl
      ? inferMediaType(nextDailyUrl, body.dailyJackpotBgType ?? siteConfig.dailyJackpotBgType)
      : 'image';
    siteConfig.casinoBgUrl = nextCasinoUrl;
    siteConfig.casinoBgType = nextCasinoUrl
      ? inferMediaType(nextCasinoUrl, body.casinoBgType ?? siteConfig.casinoBgType)
      : 'image';
    siteConfig.virtualsBgUrl = nextVirtualsUrl;
    siteConfig.virtualsBgType = nextVirtualsUrl
      ? inferMediaType(nextVirtualsUrl, body.virtualsBgType ?? siteConfig.virtualsBgType)
      : 'image';
    if (body.casinoGameImages !== undefined) {
      siteConfig.casinoGameImages = sanitizeCasinoGameImages(body.casinoGameImages);
    }
    if (body.megaJackpotPrize !== undefined) {
      siteConfig.megaJackpotPrize = sanitizeJackpotPrize(body.megaJackpotPrize, siteConfig.megaJackpotPrize);
    }
    if (body.megaJackpotStake !== undefined) {
      siteConfig.megaJackpotStake = sanitizeJackpotStake(body.megaJackpotStake, siteConfig.megaJackpotStake);
    }
    if (body.dailyJackpotPrize !== undefined) {
      siteConfig.dailyJackpotPrize = sanitizeJackpotPrize(body.dailyJackpotPrize, siteConfig.dailyJackpotPrize);
    }
    if (body.dailyJackpotStake !== undefined) {
      siteConfig.dailyJackpotStake = sanitizeJackpotStake(body.dailyJackpotStake, siteConfig.dailyJackpotStake);
    }
    const nextSignature = siteConfigSignature(siteConfig);
    if (nextSignature === prevSignature) {
      res.json({ ok: true, config: siteConfig, firebaseSaved: true, unchanged: true });
      return;
    }
    const prevMs = siteConfig.updatedAtIso ? Date.parse(siteConfig.updatedAtIso) || 0 : 0;
    const reqMs =
      typeof body.updatedAtIso === 'string' && !Number.isNaN(Date.parse(body.updatedAtIso))
        ? Date.parse(body.updatedAtIso)
        : 0;
    const nextIso = new Date(Math.max(Date.now(), prevMs + 1, reqMs)).toISOString();
    lastLocalSiteConfigOverrideAt = Date.now();
    persistSiteConfigSync(nextIso, true, true);
    const mirrorRes = await mirrorAdminDocSet(
      'siteConfig',
      'public',
      siteConfig as unknown as Record<string, unknown>
    ).catch(() => ({ mirroredCount: 0 }));
    res.json({ ok: true, config: siteConfig, firebaseSaved: mirrorRes.mirroredCount > 0 });
  });

  app.put('/api/site-config/branding', requireFirebaseAuth, requireAdminAuth, (req, res) => {
    const nextName = String(req.body?.siteName || siteConfig.siteName || 'SwariBet')
      .trim()
      .slice(0, 40);
    const nextLogo =
      req.body?.logoUrl !== undefined ? sanitizeMediaUrl(req.body.logoUrl) : siteConfig.logoUrl;
    const nextFavicon =
      req.body?.faviconUrl !== undefined
        ? sanitizeMediaUrl(req.body.faviconUrl)
        : siteConfig.faviconUrl;
    const nextAppLogo =
      req.body?.appLogoUrl !== undefined
        ? sanitizeMediaUrl(req.body.appLogoUrl)
        : siteConfig.appLogoUrl;
    const nextAnim =
      req.body?.openingAnimation !== undefined
        ? sanitizeOpeningAnimation(req.body.openingAnimation)
        : siteConfig.openingAnimation;
    const nextAnimUrl =
      req.body?.openingAnimationUrl !== undefined
        ? sanitizeMediaUrl(req.body.openingAnimationUrl)
        : siteConfig.openingAnimationUrl;
    const nextMegaUrl =
      req.body?.megaJackpotBgUrl !== undefined
        ? sanitizeMediaUrl(req.body.megaJackpotBgUrl)
        : siteConfig.megaJackpotBgUrl;
    const nextDailyUrl =
      req.body?.dailyJackpotBgUrl !== undefined
        ? sanitizeMediaUrl(req.body.dailyJackpotBgUrl)
        : siteConfig.dailyJackpotBgUrl;
    const nextCasinoUrl =
      req.body?.casinoBgUrl !== undefined
        ? sanitizeMediaUrl(req.body.casinoBgUrl)
        : siteConfig.casinoBgUrl;
    const nextVirtualsUrl =
      req.body?.virtualsBgUrl !== undefined
        ? sanitizeMediaUrl(req.body.virtualsBgUrl)
        : siteConfig.virtualsBgUrl;

    siteConfig.siteName = nextName || 'SwariBet';
    siteConfig.logoUrl = nextLogo;
    siteConfig.faviconUrl = nextFavicon;
    siteConfig.appLogoUrl = nextAppLogo;
    const baseBrandingHistory = Array.isArray(req.body?.logoHistory)
      ? sanitizeLogoHistory(req.body.logoHistory)
      : siteConfig.logoHistory;
    siteConfig.logoHistory = mergeLogoHistory(baseBrandingHistory, [
      { url: nextLogo, label: 'Header Logo' },
      { url: nextFavicon, label: 'Browser Favicon' },
      { url: nextAppLogo, label: 'App Icon' },
    ]);
    siteConfig.openingAnimation = nextAnim;
    siteConfig.openingAnimationUrl = nextAnimUrl;
    siteConfig.megaJackpotBgUrl = nextMegaUrl;
    siteConfig.megaJackpotBgType = nextMegaUrl
      ? inferMediaType(nextMegaUrl, req.body?.megaJackpotBgType ?? siteConfig.megaJackpotBgType)
      : 'image';
    siteConfig.dailyJackpotBgUrl = nextDailyUrl;
    siteConfig.dailyJackpotBgType = nextDailyUrl
      ? inferMediaType(nextDailyUrl, req.body?.dailyJackpotBgType ?? siteConfig.dailyJackpotBgType)
      : 'image';
    siteConfig.casinoBgUrl = nextCasinoUrl;
    siteConfig.casinoBgType = nextCasinoUrl
      ? inferMediaType(nextCasinoUrl, req.body?.casinoBgType ?? siteConfig.casinoBgType)
      : 'image';
    siteConfig.virtualsBgUrl = nextVirtualsUrl;
    siteConfig.virtualsBgType = nextVirtualsUrl
      ? inferMediaType(nextVirtualsUrl, req.body?.virtualsBgType ?? siteConfig.virtualsBgType)
      : 'image';
    if (req.body?.casinoGameImages !== undefined) {
      siteConfig.casinoGameImages = sanitizeCasinoGameImages(req.body.casinoGameImages);
    }
    if (req.body?.megaJackpotPrize !== undefined) {
      siteConfig.megaJackpotPrize = sanitizeJackpotPrize(req.body.megaJackpotPrize, siteConfig.megaJackpotPrize);
    }
    if (req.body?.megaJackpotStake !== undefined) {
      siteConfig.megaJackpotStake = sanitizeJackpotStake(req.body.megaJackpotStake, siteConfig.megaJackpotStake);
    }
    if (req.body?.dailyJackpotPrize !== undefined) {
      siteConfig.dailyJackpotPrize = sanitizeJackpotPrize(req.body.dailyJackpotPrize, siteConfig.dailyJackpotPrize);
    }
    if (req.body?.dailyJackpotStake !== undefined) {
      siteConfig.dailyJackpotStake = sanitizeJackpotStake(req.body.dailyJackpotStake, siteConfig.dailyJackpotStake);
    }
    const prevMs = siteConfig.updatedAtIso ? Date.parse(siteConfig.updatedAtIso) || 0 : 0;
    const nextIso = new Date(Math.max(Date.now(), prevMs + 1)).toISOString();
    lastLocalSiteConfigOverrideAt = Date.now();
    persistSiteConfigSync(nextIso, true);
    res.json({ ok: true, config: siteConfig });
  });

  app.get('/api/notifications/recent', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, notifications: recentBroadcastNotifications });
  });

  app.post('/api/admin/notifications/broadcast', requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    const authUser = (req as express.Request & { authUser?: { uid: string; email?: string } }).authUser;
    const title = String(req.body?.title || '').trim().slice(0, 80);
    const message = String(req.body?.body || '').trim().slice(0, 240);
    const rawUrl = String(req.body?.url || '/').trim().slice(0, 200);
    const safeUrl =
      rawUrl.startsWith('/') || rawUrl.startsWith('support:') || rawUrl.startsWith('game:')
        ? rawUrl
        : '/';
    const playSound = req.body?.playSound !== false;
    const variantRaw = String(req.body?.variant || 'alert').toLowerCase();
    const variant: 'default' | 'deposit' | 'alert' =
      variantRaw === 'deposit' ? 'deposit' : variantRaw === 'default' ? 'default' : 'alert';

    if (!title || !message) {
      res.status(400).json({ ok: false, error: 'Notification title and message are required.' });
      return;
    }

    const record: BroadcastNotificationRecord = {
      id: `notif_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      title,
      body: message,
      url: safeUrl,
      playSound,
      variant,
      createdAtIso: new Date().toISOString(),
    };
    recentBroadcastNotifications.unshift(record);
    if (recentBroadcastNotifications.length > 50) {
      recentBroadcastNotifications.length = 50;
    }
    persistNotificationsInboxSync();
    broadcastRealtimeEvent('notification', record);

    // Also run Web Push (FCM) across all registered devices
    let pushSent = 0;
    let pushFailed = 0;
    try {
      const pushUrl = safeUrl.startsWith('/') ? safeUrl : '/';
      const pushRes = await sendPushNotification({
        eventId: `broadcast_${record.id}`,
        category: variant === 'deposit' ? 'deposits' : 'announcements',
        title,
        body: message,
        url: pushUrl,
        targetType: 'all',
        createdBy: authUser?.email || authUser?.uid || 'admin',
      });
      pushSent = pushRes.sentCount;
      pushFailed = pushRes.failureCount;
    } catch {
      // Keep broadcast resilient even if FCM is not configured yet
    }

    // Force-send Gmail broadcast to all deliverable player emails whenever Gmail SMTP is configured
    const gmailStatus = getGmailConfigStatus();
    let emailSent = 0;
    let emailFailed = 0;
    if (req.body?.sendEmail !== false && gmailStatus.configured) {
      try {
        const audience = await collectAutomationAudience('all');
        if (audience.emails.length > 0) {
          const emailRes = await sendBulkSwariBetEmails({
            recipients: audience.emails,
            subject: title,
            headline: title,
            body: message,
            ctaLabel: safeUrl.startsWith('support:') ? 'Open 24/7 Support' : 'Open on SwariBet',
            ctaUrl: safeUrl.startsWith('/') ? safeUrl : '/',
            badge: 'SWARIBET ALERT',
          });
          emailSent = emailRes.sent;
          emailFailed = emailRes.failed;
        }
      } catch {
        // Non-fatal
      }
    }

    const smsConfigured = Boolean(
      (process.env.AFRICASTALKING_API_KEY && process.env.AFRICASTALKING_USERNAME) ||
        (process.env.TWILIO_ACCOUNT_SID &&
          process.env.TWILIO_AUTH_TOKEN &&
          process.env.TWILIO_FROM_NUMBER)
    );

    res.json({
      ok: true,
      notification: record,
      deliveredClients: realtimeSseClients.size,
      pushSent,
      pushFailed,
      emailSent,
      emailFailed,
      emailConfigured: gmailStatus.configured,
      smsConfigured,
    });
  });

  // Admin AI Notification Composer (Gemini 3.5 Flash-Lite primary + free AI fallback chain)
  app.post('/api/admin/notifications/ai-generate', requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    const prompt = String(req.body?.prompt || '').trim().slice(0, 500);
    const tone = String(req.body?.tone || 'exciting').trim().slice(0, 40);
    if (!prompt) {
      res.status(400).json({ ok: false, error: 'Enter a short topic or offer for AI to write.' });
      return;
    }
    const { key: apiKey } = await resolveGeminiApiKey();
    const gamesList = CASINO_GAMES.map((g) => g.title).slice(0, 20).join(', ');
    const limits = sasaPayStore.getSettings().limits;
    try {
      const aiRes = await generateFreeAiText({
        geminiApiKey: apiKey,
        prompt: `Write a crisp Kenyan betting notification message for SwariBet.\nTopic: ${prompt}\nTone: ${tone}`,
        systemInstruction: `You write short, high-converting push notifications for SwariBet (Kenya, licensed BCLB 42098). Current deposit min is KES ${limits.minDeposit}, withdraw min is KES ${limits.minWithdraw}. Popular games on SwariBet include: ${gamesList}. Never promise guaranteed wins. Return valid JSON with keys: title (max 70 chars), body (max 210 chars), url (one of "/", "/live", "/jackpot", "/casino", "/mybets"), and variant ("alert", "deposit", or "default").`,
        requireJson: true,
        jsonSchema: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            body: { type: 'string' },
            url: { type: 'string' },
            variant: { type: 'string' },
          },
          required: ['title', 'body', 'url', 'variant'],
        },
        maxTokens: 420,
      });
      if (!aiRes.ok) {
        res.status(502).json({ ok: false, error: aiRes.error || 'AI generation failed.' });
        return;
      }
      const parsed = JSON.parse(aiRes.text || '{}') as { title?: string; body?: string; url?: string; variant?: string };
      const title = String(parsed.title || 'SwariBet Update').trim().slice(0, 80);
      const body = String(parsed.body || '').trim().slice(0, 240);
      const allowedUrls = new Set(['/', '/live', '/jackpot', '/casino', '/mybets']);
      const url = allowedUrls.has(String(parsed.url || '/')) ? String(parsed.url) : '/';
      const variant: 'alert' | 'deposit' | 'default' =
        parsed.variant === 'deposit' ? 'deposit' : parsed.variant === 'default' ? 'default' : 'alert';
      if (!body) {
        res.status(502).json({ ok: false, error: 'AI returned an empty message. Try a clearer prompt.' });
        return;
      }
      res.json({ ok: true, title, body, url, variant, provider: aiRes.provider, model: aiRes.model });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: `AI generator error: ${formatGeminiApiError(err)}`,
      });
    }
  });

  // ---------------------------------------------------------------------------
  // Autonomous AI Auto-Post & Publish + Daily/New-Client/New-Device Push & Gmail
  // ---------------------------------------------------------------------------
  const AI_POST_COVER_FILES: Record<string, string> = {
    sports: 'swari_3d_football_live.jpg',
    live: 'swari_3d_football_live.jpg',
    jackpot: 'swari_3d_mega_jackpot.jpg',
    aviator: 'swari_3d_aviator_crash.jpg',
    casino: 'swari_3d_spins_tournament.jpg',
  };

  app.get('/api/ai-post-cover/:theme', (req, res) => {
    const rawTheme = String(req.params.theme || 'sports').toLowerCase().replace(/[^a-z]/g, '');
    const fileName = AI_POST_COVER_FILES[rawTheme] || AI_POST_COVER_FILES.sports;
    const optimizedPath = path.resolve(__dirname, 'public', 'images', 'ai', fileName);
    const imgPath = fs.existsSync(optimizedPath)
      ? optimizedPath
      : path.resolve(__dirname, 'src', 'assets', 'images', fileName);
    if (!fs.existsSync(imgPath)) {
      res.status(404).end();
      return;
    }
    res.setHeader('Content-Type', 'image/jpeg');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.sendFile(imgPath);
  });

  app.get('/api/ai-images/catalog', (_req, res) => {
    const mapPath = path.join(DATA_DIR, 'ai_image_cdn_map.json');
    try {
      if (fs.existsSync(mapPath)) {
        const items = JSON.parse(fs.readFileSync(mapPath, 'utf8'));
        res.setHeader('Cache-Control', 'public, max-age=300');
        res.json({ ok: true, count: Object.keys(items || {}).length, items });
        return;
      }
    } catch {
      // Fallback below
    }
    res.json({ ok: true, count: 0, items: {} });
  });

  interface AiAutoPostLogEntry {
    id: string;
    mode: 'daily' | 'new_clients' | 'manual' | 'new_device' | 'welcome_client' | 'text_popups';
    status: 'ok' | 'partial' | 'error';
    postTitle: string;
    pushTitle: string;
    advertId?: string;
    pushSent: number;
    pushFailed: number;
    emailSent: number;
    emailFailed: number;
    note: string;
    actor: string;
    createdAtIso: string;
  }

  interface AiAutomationState {
    enabled: boolean;
    dailyAutoPostEnabled: boolean;
    dailyPushEnabled: boolean;
    dailyNewClientsPushEnabled: boolean;
    newDevicePushEnabled: boolean;
    gmailEnabled: boolean;
    autoTextPopupsEnabled: boolean;
    sportsTextAlertsEnabled: boolean;
    casinoTextAlertsEnabled: boolean;
    autoPopupIntervalMinutes: number;
    lastAutoPopupAtMs: number;
    dailyScheduleHourEat: number;
    lastDailyRunEatDate: string;
    lastNewClientRunEatDate: string;
    welcomedClientUids: Record<string, string>;
    firstSeenClientMs: Record<string, number>;
    logs: AiAutoPostLogEntry[];
  }

  const AI_AUTOMATION_FILE = path.join(DATA_DIR, 'ai_automation.json');
  const aiAutomationState: AiAutomationState = {
    enabled: true,
    dailyAutoPostEnabled: true,
    dailyPushEnabled: true,
    dailyNewClientsPushEnabled: true,
    newDevicePushEnabled: true,
    gmailEnabled: true,
    autoTextPopupsEnabled: true,
    sportsTextAlertsEnabled: true,
    casinoTextAlertsEnabled: true,
    autoPopupIntervalMinutes: 180,
    lastAutoPopupAtMs: 0,
    dailyScheduleHourEat: 9,
    lastDailyRunEatDate: '',
    lastNewClientRunEatDate: '',
    welcomedClientUids: {},
    firstSeenClientMs: {},
    logs: [],
  };

  try {
    if (fs.existsSync(AI_AUTOMATION_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(AI_AUTOMATION_FILE, 'utf8')) as Partial<AiAutomationState>;
      if (typeof parsed.enabled === 'boolean') aiAutomationState.enabled = parsed.enabled;
      if (typeof parsed.dailyAutoPostEnabled === 'boolean') aiAutomationState.dailyAutoPostEnabled = parsed.dailyAutoPostEnabled;
      if (typeof parsed.dailyPushEnabled === 'boolean') aiAutomationState.dailyPushEnabled = parsed.dailyPushEnabled;
      if (typeof parsed.dailyNewClientsPushEnabled === 'boolean') aiAutomationState.dailyNewClientsPushEnabled = parsed.dailyNewClientsPushEnabled;
      if (typeof parsed.newDevicePushEnabled === 'boolean') aiAutomationState.newDevicePushEnabled = parsed.newDevicePushEnabled;
      if (typeof parsed.gmailEnabled === 'boolean') aiAutomationState.gmailEnabled = parsed.gmailEnabled;
      if (typeof parsed.autoTextPopupsEnabled === 'boolean') aiAutomationState.autoTextPopupsEnabled = parsed.autoTextPopupsEnabled;
      if (typeof parsed.sportsTextAlertsEnabled === 'boolean') aiAutomationState.sportsTextAlertsEnabled = parsed.sportsTextAlertsEnabled;
      if (typeof parsed.casinoTextAlertsEnabled === 'boolean') aiAutomationState.casinoTextAlertsEnabled = parsed.casinoTextAlertsEnabled;
      if (typeof parsed.autoPopupIntervalMinutes === 'number' && Number.isFinite(parsed.autoPopupIntervalMinutes)) {
        aiAutomationState.autoPopupIntervalMinutes = Math.max(15, Math.min(1440, Math.round(parsed.autoPopupIntervalMinutes)));
      }
      if (typeof parsed.lastAutoPopupAtMs === 'number' && Number.isFinite(parsed.lastAutoPopupAtMs)) {
        aiAutomationState.lastAutoPopupAtMs = Math.max(0, Math.round(parsed.lastAutoPopupAtMs));
      }
      if (typeof parsed.dailyScheduleHourEat === 'number' && Number.isFinite(parsed.dailyScheduleHourEat)) {
        aiAutomationState.dailyScheduleHourEat = Math.max(0, Math.min(23, Math.round(parsed.dailyScheduleHourEat)));
      }
      if (typeof parsed.lastDailyRunEatDate === 'string') aiAutomationState.lastDailyRunEatDate = parsed.lastDailyRunEatDate;
      if (typeof parsed.lastNewClientRunEatDate === 'string') aiAutomationState.lastNewClientRunEatDate = parsed.lastNewClientRunEatDate;
      if (parsed.welcomedClientUids && typeof parsed.welcomedClientUids === 'object') {
        aiAutomationState.welcomedClientUids = parsed.welcomedClientUids;
      }
      if (parsed.firstSeenClientMs && typeof parsed.firstSeenClientMs === 'object') {
        aiAutomationState.firstSeenClientMs = parsed.firstSeenClientMs;
      }
      if (Array.isArray(parsed.logs)) {
        aiAutomationState.logs = parsed.logs.slice(0, 40);
      }
    }
  } catch {
    // Use defaults
  }

  function persistAiAutomationSync() {
    const payload = {
      ...aiAutomationState,
      logs: aiAutomationState.logs.slice(0, 40),
      updatedAtIso: new Date().toISOString(),
    };
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const tmp = `${AI_AUTOMATION_FILE}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(payload, null, 2));
      fs.renameSync(tmp, AI_AUTOMATION_FILE);
    } catch {
      // Ignore write error
    }
    void mirrorAdminDocSet('adminSettings', 'aiAutomation', {
      enabled: payload.enabled,
      dailyAutoPostEnabled: payload.dailyAutoPostEnabled,
      dailyPushEnabled: payload.dailyPushEnabled,
      dailyNewClientsPushEnabled: payload.dailyNewClientsPushEnabled,
      newDevicePushEnabled: payload.newDevicePushEnabled,
      gmailEnabled: payload.gmailEnabled,
      autoTextPopupsEnabled: payload.autoTextPopupsEnabled,
      sportsTextAlertsEnabled: payload.sportsTextAlertsEnabled,
      casinoTextAlertsEnabled: payload.casinoTextAlertsEnabled,
      autoPopupIntervalMinutes: payload.autoPopupIntervalMinutes,
      lastAutoPopupAtMs: payload.lastAutoPopupAtMs,
      dailyScheduleHourEat: payload.dailyScheduleHourEat,
      lastDailyRunEatDate: payload.lastDailyRunEatDate,
      lastNewClientRunEatDate: payload.lastNewClientRunEatDate,
      logs: payload.logs.slice(0, 25),
      updatedAtIso: payload.updatedAtIso,
    }).catch(() => {});
  }

  // ---------------------------------------------------------------------------
  // Permanent Server-Side Auto SMS Config & Sender (Admin-only Firestore doc)
  // ---------------------------------------------------------------------------
  interface SmsSettingsStore {
    provider: 'africastalking' | 'twilio' | 'none';
    atUsername: string;
    atApiKey: string;
    atSenderId: string;
    twilioAccountSid: string;
    twilioAuthToken: string;
    twilioFromNumber: string;
    autoSmsEnabled: boolean;
    smsOnDeposit: boolean;
    smsOnWithdraw: boolean;
    smsOnAdminWithdraw: boolean;
    smsOnWelcome: boolean;
    alertPhone: string;
    updatedAtIso: string;
  }

  const SMS_CONFIG_FILE = path.join(DATA_DIR, 'sms_config.json');
  const defaultSmsConfig = (): SmsSettingsStore => ({
    provider: process.env.AFRICASTALKING_API_KEY
      ? 'africastalking'
      : process.env.TWILIO_ACCOUNT_SID
      ? 'twilio'
      : 'none',
    atUsername: String(process.env.AFRICASTALKING_USERNAME || '').trim(),
    atApiKey: String(process.env.AFRICASTALKING_API_KEY || '').trim(),
    atSenderId: String(process.env.AFRICASTALKING_SENDER_ID || 'SWARI').trim(),
    twilioAccountSid: String(process.env.TWILIO_ACCOUNT_SID || '').trim(),
    twilioAuthToken: String(process.env.TWILIO_AUTH_TOKEN || '').trim(),
    twilioFromNumber: String(process.env.TWILIO_FROM_NUMBER || '').trim(),
    autoSmsEnabled: false,
    smsOnDeposit: true,
    smsOnWithdraw: true,
    smsOnAdminWithdraw: true,
    smsOnWelcome: false,
    alertPhone: '',
    updatedAtIso: new Date().toISOString(),
  });
  let smsConfigStore: SmsSettingsStore = defaultSmsConfig();
  try {
    if (fs.existsSync(SMS_CONFIG_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(SMS_CONFIG_FILE, 'utf8')) as Partial<SmsSettingsStore>;
      smsConfigStore = { ...smsConfigStore, ...parsed };
    }
  } catch {
    // Keep defaults
  }

  function persistSmsConfigSync(skipMirror = false) {
    smsConfigStore.updatedAtIso = new Date().toISOString();
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const tmp = `${SMS_CONFIG_FILE}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(smsConfigStore, null, 2), { mode: 0o600 });
      fs.renameSync(tmp, SMS_CONFIG_FILE);
    } catch {
      // Non-fatal
    }
    if (!skipMirror) {
      void mirrorAdminDocSet(
        'adminSettings',
        'sms',
        smsConfigStore as unknown as Record<string, unknown>
      ).catch(() => {});
    }
  }

  function getPublicSmsConfig() {
    const mask = (s: string) => (s && s.length > 6 ? `${s.slice(0, 3)}••••${s.slice(-3)}` : s ? '••••' : '');
    const atKey = smsConfigStore.atApiKey || String(process.env.AFRICASTALKING_API_KEY || '').trim();
    const atUser = smsConfigStore.atUsername || String(process.env.AFRICASTALKING_USERNAME || '').trim();
    const twSid = smsConfigStore.twilioAccountSid || String(process.env.TWILIO_ACCOUNT_SID || '').trim();
    const twTok = smsConfigStore.twilioAuthToken || String(process.env.TWILIO_AUTH_TOKEN || '').trim();
    const twFrom = smsConfigStore.twilioFromNumber || String(process.env.TWILIO_FROM_NUMBER || '').trim();
    return {
      provider: smsConfigStore.provider,
      atUsername: atUser,
      atApiKeyConfigured: Boolean(atKey),
      atApiKeyMasked: mask(atKey),
      atSenderId: smsConfigStore.atSenderId || String(process.env.AFRICASTALKING_SENDER_ID || 'SWARI').trim(),
      twilioAccountSid: twSid,
      twilioAuthTokenConfigured: Boolean(twTok),
      twilioAuthTokenMasked: mask(twTok),
      twilioFromNumber: twFrom,
      autoSmsEnabled: Boolean(smsConfigStore.autoSmsEnabled),
      smsOnDeposit: Boolean(smsConfigStore.smsOnDeposit),
      smsOnWithdraw: Boolean(smsConfigStore.smsOnWithdraw),
      smsOnAdminWithdraw: Boolean(smsConfigStore.smsOnAdminWithdraw),
      smsOnWelcome: Boolean(smsConfigStore.smsOnWelcome),
      alertPhone: smsConfigStore.alertPhone || '',
      smsConfigured: Boolean((atKey && atUser) || (twSid && twTok && twFrom)),
      updatedAtIso: smsConfigStore.updatedAtIso,
    };
  }

  async function sendConfiguredSms(
    toRaw: string,
    messageRaw: string
  ): Promise<{ ok: boolean; provider?: string; sent?: number; failed?: number; error?: string; raw?: unknown }> {
    const message = String(messageRaw || '').trim().slice(0, 480);
    const recipients = String(toRaw || '')
      .split(',')
      .map((s) => s.trim())
      .map((s) => (/^0[17][0-9]{8}$/.test(s) ? `+254${s.slice(1)}` : s))
      .filter((s) => /^\+?[0-9]{9,15}$/.test(s))
      .map((s) => (s.startsWith('+') ? s : `+${s}`))
      .slice(0, 100);
    if (!message || recipients.length === 0) {
      return { ok: false, error: 'Provide valid phone numbers (e.g. +2547XXXXXXXX or 07XXXXXXXX) and a message.' };
    }

    const atKey = (smsConfigStore.atApiKey || String(process.env.AFRICASTALKING_API_KEY || '')).trim();
    const atUser = (smsConfigStore.atUsername || String(process.env.AFRICASTALKING_USERNAME || '')).trim();
    const atFrom = (smsConfigStore.atSenderId || String(process.env.AFRICASTALKING_SENDER_ID || 'SWARI')).trim();
    const twSid = (smsConfigStore.twilioAccountSid || String(process.env.TWILIO_ACCOUNT_SID || '')).trim();
    const twToken = (smsConfigStore.twilioAuthToken || String(process.env.TWILIO_AUTH_TOKEN || '')).trim();
    const twFrom = (smsConfigStore.twilioFromNumber || String(process.env.TWILIO_FROM_NUMBER || '')).trim();

    const preferTwilio = smsConfigStore.provider === 'twilio';

    const tryAt = async () => {
      if (!atKey || !atUser) return null;
      const endpoint =
        atUser.toLowerCase() === 'sandbox'
          ? 'https://api.sandbox.africastalking.com/version1/messaging'
          : 'https://api.africastalking.com/version1/messaging';
      const form = new URLSearchParams({
        username: atUser,
        to: recipients.join(','),
        message,
        ...(atFrom && atUser.toLowerCase() !== 'sandbox' ? { from: atFrom } : {}),
      });
      const smsRes = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded',
          apiKey: atKey,
        },
        body: form.toString(),
        signal: AbortSignal.timeout(15000),
      });
      const data = (await smsRes.json().catch(() => ({}))) as Record<string, unknown>;
      if (!smsRes.ok) {
        return { ok: false, provider: 'africastalking', error: `SMS failed (HTTP ${smsRes.status}).`, raw: data };
      }
      return { ok: true, provider: 'africastalking', sent: recipients.length, raw: data };
    };

    const tryTwilio = async () => {
      if (!twSid || !twToken || !twFrom) return null;
      let sent = 0;
      let failed = 0;
      let lastError = '';
      const authHeader = `Basic ${Buffer.from(`${twSid}:${twToken}`).toString('base64')}`;
      for (const phone of recipients) {
        try {
          const form = new URLSearchParams({ To: phone, From: twFrom, Body: message });
          const r = await fetch(
            `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(twSid)}/Messages.json`,
            {
              method: 'POST',
              headers: { Authorization: authHeader, 'Content-Type': 'application/x-www-form-urlencoded' },
              body: form.toString(),
              signal: AbortSignal.timeout(15000),
            }
          );
          if (r.ok) sent += 1;
          else {
            failed += 1;
            lastError = `HTTP ${r.status}`;
          }
        } catch (err) {
          failed += 1;
          lastError = err instanceof Error ? err.message : 'Network error';
        }
      }
      return { ok: sent > 0, provider: 'twilio', sent, failed, ...(lastError ? { error: lastError } : {}) };
    };

    try {
      const first = preferTwilio ? await tryTwilio() : await tryAt();
      if (first) return first;
      const second = preferTwilio ? await tryAt() : await tryTwilio();
      if (second) return second;
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'SMS request failed.' };
    }
    return {
      ok: false,
      error:
        'SMS provider is not configured. Save Africa\'s Talking or Twilio credentials in Admin → Auto SMS Settings.',
    };
  }

  // ---------------------------------------------------------------------------
  // Permanent Admin Direct SasaPay Withdrawal Records (Admin-only Firestore)
  // ---------------------------------------------------------------------------
  interface AdminDirectWithdrawalRecord {
    reference: string;
    b2cRequestId?: string;
    conversationId?: string;
    amount: number;
    currency: string;
    channel: 'mpesa' | 'airtel' | 'sasapay_wallet';
    networkCode: string;
    recipientPhone: string;
    reason: string;
    status: 'submitted' | 'completed' | 'failed';
    resultDesc: string;
    environment: 'sandbox' | 'production';
    actorEmail: string;
    createdAtIso: string;
  }

  const ADMIN_DIRECT_WITHDRAWALS_FILE = path.join(DATA_DIR, 'admin_direct_withdrawals.json');
  let adminDirectWithdrawals: AdminDirectWithdrawalRecord[] = [];
  try {
    if (fs.existsSync(ADMIN_DIRECT_WITHDRAWALS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(ADMIN_DIRECT_WITHDRAWALS_FILE, 'utf8'));
      if (Array.isArray(parsed)) adminDirectWithdrawals = parsed.slice(0, 200);
    }
  } catch {
    adminDirectWithdrawals = [];
  }

  function persistAdminDirectWithdrawalsSync(latest?: AdminDirectWithdrawalRecord) {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const tmp = `${ADMIN_DIRECT_WITHDRAWALS_FILE}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(adminDirectWithdrawals.slice(0, 200), null, 2), { mode: 0o600 });
      fs.renameSync(tmp, ADMIN_DIRECT_WITHDRAWALS_FILE);
    } catch {
      // Non-fatal
    }
    if (latest) {
      void mirrorAdminDocSet(
        'adminDirectWithdrawals',
        latest.reference,
        latest as unknown as Record<string, unknown>
      ).catch(() => {});
    }
    void mirrorAdminDocSet('adminSettings', 'directWithdrawalsHistory', {
      items: adminDirectWithdrawals.slice(0, 80),
      updatedAtIso: new Date().toISOString(),
    }).catch(() => {});
  }

  // Boot-time hydration: restore ALL permanent admin settings & credentials from Firestore
  async function hydratePermanentAdminConfigsFromFirestore(): Promise<void> {
    try {
      const [remoteInt, remoteSasa, remoteAi, remoteInbox, remoteSms, remoteDirectWdr] = await Promise.all([
        readAdminDoc<Partial<AdminIntegrationsStore>>('adminIntegrations', 'config').catch(() => null),
        readAdminDoc<{
          environment?: 'sandbox' | 'production';
          channels?: Record<string, boolean>;
          limits?: Record<string, number>;
          updatedAtIso?: string;
        }>('sasapayConfig', 'public').catch(() => null),
        readAdminDoc<Partial<AiAutomationState> & { updatedAtIso?: string }>('adminSettings', 'aiAutomation').catch(() => null),
        readAdminDoc<{ items?: BroadcastNotificationRecord[] }>('adminSettings', 'notificationsInbox').catch(() => null),
        readAdminDoc<Partial<SmsSettingsStore>>('adminSettings', 'sms').catch(() => null),
        readAdminDoc<{ items?: AdminDirectWithdrawalRecord[] }>('adminSettings', 'directWithdrawalsHistory').catch(() => null),
      ]);

      if (remoteInt?.payment?.gateways) {
        const defs = defaultAdminIntegrations();
        const remoteMs = Date.parse(String(remoteInt.updatedAtIso || '')) || 0;
        const localMs = Date.parse(String(adminIntegrationsStore.updatedAtIso || '')) || 0;
        const hasLocalKeys =
          Boolean(adminIntegrationsStore.sports.apiKey) ||
          Object.values(adminIntegrationsStore.payment.gateways).some((g) => Boolean(g.apiKey || g.secretKey));
        if (!hasLocalKeys || remoteMs >= localMs) {
          adminIntegrationsStore = {
            payment: {
              primaryProvider: remoteInt.payment.primaryProvider || defs.payment.primaryProvider,
              gateways: {
                sasapay: sanitizeGatewayConfig('sasapay', remoteInt.payment.gateways.sasapay || {}, defs.payment.gateways.sasapay),
                astropay: sanitizeGatewayConfig('astropay', remoteInt.payment.gateways.astropay || {}, defs.payment.gateways.astropay),
                paystack: sanitizeGatewayConfig('paystack', remoteInt.payment.gateways.paystack || {}, defs.payment.gateways.paystack),
                daraja: sanitizeGatewayConfig('daraja', remoteInt.payment.gateways.daraja || {}, defs.payment.gateways.daraja),
                custom: sanitizeGatewayConfig('custom', remoteInt.payment.gateways.custom || {}, defs.payment.gateways.custom),
              },
            },
            sports: remoteInt.sports
              ? {
                  provider: remoteInt.sports.provider === 'custom' ? 'custom' : 'sportscore',
                  baseUrl: String(remoteInt.sports.baseUrl || defs.sports.baseUrl),
                  apiKey: String(remoteInt.sports.apiKey || ''),
                  apiKeyHeader: sanitizeHeaderName(remoteInt.sports.apiKeyHeader, 'X-Api-Key'),
                  liveEndpoint: sanitizeApiPath(remoteInt.sports.liveEndpoint, defs.sports.liveEndpoint),
                  fixturesEndpoint: sanitizeApiPath(remoteInt.sports.fixturesEndpoint, defs.sports.fixturesEndpoint),
                }
              : adminIntegrationsStore.sports,
            updatedAtIso: String(remoteInt.updatedAtIso || new Date().toISOString()),
          };
          try {
            if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
            fs.writeFileSync(API_INTEGRATIONS_FILE, JSON.stringify(adminIntegrationsStore, null, 2), { mode: 0o600 });
          } catch {
            // Non-fatal
          }
          // Shared SasaPay auth cache is keyed on credential/baseUrl fingerprint, so valid tokens remain intact on sync
        }
      }

      if (remoteSasa?.environment || remoteSasa?.channels || remoteSasa?.limits) {
        sasaPayStore.updateSettings({
          ...(remoteSasa.environment ? { environment: remoteSasa.environment } : {}),
          ...(remoteSasa.channels ? { channels: remoteSasa.channels as never } : {}),
          ...(remoteSasa.limits ? { limits: remoteSasa.limits as never } : {}),
        });
      }

      if (remoteAi) {
        if (typeof remoteAi.enabled === 'boolean') aiAutomationState.enabled = remoteAi.enabled;
        if (typeof remoteAi.dailyAutoPostEnabled === 'boolean') aiAutomationState.dailyAutoPostEnabled = remoteAi.dailyAutoPostEnabled;
        if (typeof remoteAi.dailyPushEnabled === 'boolean') aiAutomationState.dailyPushEnabled = remoteAi.dailyPushEnabled;
        if (typeof remoteAi.dailyNewClientsPushEnabled === 'boolean') aiAutomationState.dailyNewClientsPushEnabled = remoteAi.dailyNewClientsPushEnabled;
        if (typeof remoteAi.newDevicePushEnabled === 'boolean') aiAutomationState.newDevicePushEnabled = remoteAi.newDevicePushEnabled;
        if (typeof remoteAi.gmailEnabled === 'boolean') aiAutomationState.gmailEnabled = remoteAi.gmailEnabled;
        if (typeof remoteAi.autoTextPopupsEnabled === 'boolean') aiAutomationState.autoTextPopupsEnabled = remoteAi.autoTextPopupsEnabled;
        if (typeof remoteAi.sportsTextAlertsEnabled === 'boolean') aiAutomationState.sportsTextAlertsEnabled = remoteAi.sportsTextAlertsEnabled;
        if (typeof remoteAi.casinoTextAlertsEnabled === 'boolean') aiAutomationState.casinoTextAlertsEnabled = remoteAi.casinoTextAlertsEnabled;
        if (typeof remoteAi.autoPopupIntervalMinutes === 'number' && Number.isFinite(remoteAi.autoPopupIntervalMinutes)) {
          aiAutomationState.autoPopupIntervalMinutes = Math.max(15, Math.min(1440, Math.round(remoteAi.autoPopupIntervalMinutes)));
        }
        if (typeof remoteAi.lastAutoPopupAtMs === 'number' && Number.isFinite(remoteAi.lastAutoPopupAtMs)) {
          aiAutomationState.lastAutoPopupAtMs = Math.max(0, Math.round(remoteAi.lastAutoPopupAtMs));
        }
        if (typeof remoteAi.dailyScheduleHourEat === 'number' && Number.isFinite(remoteAi.dailyScheduleHourEat)) {
          aiAutomationState.dailyScheduleHourEat = Math.max(0, Math.min(23, Math.round(remoteAi.dailyScheduleHourEat)));
        }
        if (typeof remoteAi.lastDailyRunEatDate === 'string' && remoteAi.lastDailyRunEatDate) {
          aiAutomationState.lastDailyRunEatDate = remoteAi.lastDailyRunEatDate;
        }
        if (typeof remoteAi.lastNewClientRunEatDate === 'string' && remoteAi.lastNewClientRunEatDate) {
          aiAutomationState.lastNewClientRunEatDate = remoteAi.lastNewClientRunEatDate;
        }
        if (Array.isArray(remoteAi.logs) && remoteAi.logs.length > 0 && aiAutomationState.logs.length === 0) {
          aiAutomationState.logs = remoteAi.logs.slice(0, 40);
        }
      }

      if (Array.isArray(remoteInbox?.items) && remoteInbox.items.length > 0) {
        const merged = new Map<string, BroadcastNotificationRecord>();
        for (const item of [...remoteInbox.items, ...recentBroadcastNotifications]) {
          if (item?.id && !merged.has(item.id)) merged.set(item.id, item);
        }
        recentBroadcastNotifications.length = 0;
        recentBroadcastNotifications.push(
          ...Array.from(merged.values())
            .sort((a, b) => (Date.parse(b.createdAtIso) || 0) - (Date.parse(a.createdAtIso) || 0))
            .slice(0, 50)
        );
      }

      if (remoteSms && typeof remoteSms === 'object') {
        smsConfigStore = { ...smsConfigStore, ...remoteSms };
        persistSmsConfigSync(true);
      }

      if (Array.isArray(remoteDirectWdr?.items) && remoteDirectWdr.items.length > 0) {
        const merged = new Map<string, AdminDirectWithdrawalRecord>();
        for (const item of [...remoteDirectWdr.items, ...adminDirectWithdrawals]) {
          if (item?.reference && !merged.has(item.reference)) merged.set(item.reference, item);
        }
        adminDirectWithdrawals = Array.from(merged.values())
          .sort((a, b) => (Date.parse(b.createdAtIso) || 0) - (Date.parse(a.createdAtIso) || 0))
          .slice(0, 200);
      }

      // Warm push settings from Firestore so VAPID keys & category flags survive restarts
      await getPushConfig().catch(() => {});
    } catch {
      // Non-fatal hydration warning; local cache remains active
    }
  }

  function recordAiAutomationLog(entry: Omit<AiAutoPostLogEntry, 'id' | 'createdAtIso'>) {
    const full: AiAutoPostLogEntry = {
      ...entry,
      id: `aiauto_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      createdAtIso: new Date().toISOString(),
    };
    aiAutomationState.logs.unshift(full);
    if (aiAutomationState.logs.length > 40) {
      aiAutomationState.logs.length = 40;
    }
    persistAiAutomationSync();
    return full;
  }

  function getNairobiDateAndHour(nowMs = Date.now()): { dateKey: string; hour: number } {
    const dt = new Date(nowMs);
    const dateKey = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Nairobi' }).format(dt);
    const hourStr = new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      hour12: false,
      timeZone: 'Africa/Nairobi',
    }).format(dt);
    return { dateKey, hour: Number(hourStr) || 0 };
  }

  async function collectAutomationAudience(mode: 'all' | 'new_clients'): Promise<{
    uids: string[];
    emails: string[];
    newClientCount: number;
    totalEmailCount: number;
  }> {
    const cutoffMs = Date.now() - 72 * 3600_000;
    const allEmailMap = new Map<string, string>(); // uid -> email
    const createdMsByUid = new Map<string, number>();

    for (const [uid, ms] of Object.entries(aiAutomationState.firstSeenClientMs)) {
      if (Number.isFinite(ms)) createdMsByUid.set(uid, ms);
    }

    for (const p of playersMonitorStore.values()) {
      if (p.email && isDeliverablePlayerEmail(p.email)) {
        allEmailMap.set(p.uid, p.email.trim().toLowerCase());
      }
      if (!createdMsByUid.has(p.uid)) {
        const ts = Date.parse(p.updatedAtIso || '');
        if (Number.isFinite(ts)) createdMsByUid.set(p.uid, ts);
      }
    }

    const pushDevices = await listRegisteredPushDevices().catch(() => []);
    for (const dev of pushDevices) {
      if (dev.email && isDeliverablePlayerEmail(dev.email) && !allEmailMap.has(dev.uid)) {
        allEmailMap.set(dev.uid, dev.email.trim().toLowerCase());
      }
      const ts = Date.parse(dev.createdAtIso || '');
      if (Number.isFinite(ts) && (!createdMsByUid.has(dev.uid) || ts < (createdMsByUid.get(dev.uid) || Infinity))) {
        createdMsByUid.set(dev.uid, ts);
      }
    }

    try {
      const app = await getPrimaryAdminApp();
      if (app) {
        const { getAuth } = await import('firebase-admin/auth');
        const listRes = await getAuth(app).listUsers(500);
        for (const u of listRes.users) {
          if (u.email && isDeliverablePlayerEmail(u.email)) {
            allEmailMap.set(u.uid, u.email.trim().toLowerCase());
          }
          const created = u.metadata?.creationTime ? Date.parse(u.metadata.creationTime) : 0;
          if (created > 0) {
            createdMsByUid.set(u.uid, created);
          }
        }
      }
    } catch {
      // Fall back cleanly to local monitor + registered push devices
    }

    const allUids = Array.from(new Set([...allEmailMap.keys(), ...pushDevices.map((d) => d.uid)]));
    const newClientUids = allUids.filter((uid) => {
      const ts = createdMsByUid.get(uid) || 0;
      return ts >= cutoffMs;
    });

    const targetUids = mode === 'new_clients' ? newClientUids : allUids;
    const emails = Array.from(
      new Set(
        targetUids
          .map((uid) => allEmailMap.get(uid))
          .filter((em): em is string => Boolean(em && isDeliverablePlayerEmail(em)))
      )
    );
    const totalEmailCount = new Set(Array.from(allEmailMap.values())).size;

    return {
      uids: targetUids,
      emails,
      newClientCount: newClientUids.length,
      totalEmailCount,
    };
  }

  let aiAutoPostInFlight = false;

  async function runAiAutoPostAndPublish(params: {
    mode: 'daily' | 'new_clients' | 'manual';
    customTopic?: string;
    actorEmail?: string;
    publishAdvert?: boolean;
  }): Promise<{
    ok: boolean;
    error?: string;
    advert?: AdminAdvertRecord;
    notification?: BroadcastNotificationRecord;
    pushSent: number;
    pushFailed: number;
    emailSent: number;
    emailFailed: number;
    emailConfigured: boolean;
    log?: AiAutoPostLogEntry;
  }> {
    if (aiAutoPostInFlight) {
      return {
        ok: false,
        error: 'An AI auto-post run is already in progress. Please wait a few seconds.',
        pushSent: 0,
        pushFailed: 0,
        emailSent: 0,
        emailFailed: 0,
        emailConfigured: getGmailConfigStatus().configured,
      };
    }
    aiAutoPostInFlight = true;

    try {
      const { key: apiKey } = await resolveGeminiApiKey();
      const freeAiStatus = getFreeAiStatus(Boolean(apiKey));
      if (!freeAiStatus.anyConfigured) {
        const errText = 'No AI provider is configured on the server. Add Groq, OpenRouter, Cloudflare Workers AI, or Ollama in Admin AI Providers, or set GEMINI_API_KEY.';
        recordAiAutomationLog({
          mode: params.mode,
          status: 'error',
          postTitle: 'AI Auto-Post Skipped',
          pushTitle: '',
          pushSent: 0,
          pushFailed: 0,
          emailSent: 0,
          emailFailed: 0,
          note: errText,
          actor: params.actorEmail || 'system',
        });
        return {
          ok: false,
          error: errText,
          pushSent: 0,
          pushFailed: 0,
          emailSent: 0,
          emailFailed: 0,
          emailConfigured: getGmailConfigStatus().configured,
        };
      }

      // Gather real live today highlights for grounded, fresh AI copy
      const feed = await getLiveSportsbookMatches().catch(() => null);
      const now = Date.now();
      const topMatchesSummary = (feed?.matches || [])
        .filter((m) => isFreshSportsbookMatch(m, now))
        .slice(0, 6)
        .map((m) => `${m.homeTeam} vs ${m.awayTeam} (${m.league}, ${m.startTimeLabel || m.kickoff})`)
        .join('; ');
      const limits = sasaPayStore.getSettings().limits;
      const gamesList = CASINO_GAMES.slice(0, 12).map((g) => g.title).join(', ');
      const { dateKey } = getNairobiDateAndHour(now);

      const promptContext =
        params.mode === 'new_clients'
          ? `Create a warm, energetic daily welcome & first-bet post for NEW SwariBet clients who joined in the last 3 days (${dateKey} EAT). Highlight tonight's real fixtures: ${topMatchesSummary || 'Premier League, EFL & top European football'}, instant M-Pesa deposits from KES ${limits.minDeposit}, and Aviator/Crash games (${gamesList}).${params.customTopic ? `\nAdmin focus: ${params.customTopic}` : ''}`
          : `Create today's autonomous SwariBet highlight post, push notification, and player Gmail digest for ${dateKey} (East Africa Time). Ground it in today's REAL upcoming highlights: ${topMatchesSummary || 'Premier League, EFL & European football'}, jackpots, and top games (${gamesList}). Min deposit KES ${limits.minDeposit}, instant M-Pesa payouts.${params.customTopic ? `\nAdmin focus: ${params.customTopic}` : ''}`;

      const aiRes = await generateFreeAiText({
        geminiApiKey: apiKey,
        prompt: promptContext,
        systemInstruction:
          'You are the autonomous growth editor for SwariBet Kenya (licensed BCLB 42098, 18+ play responsibly, never promise guaranteed wins). Write crisp, modern editorial copy designed to pair with a clean full-bleed 3D widescreen hero photograph — never ask for cluttered poster borders or heavy overlays. Return valid JSON matching the exact keys: postTitle (<= 72 chars), postSubtitle (<= 160 chars), postBadge (<= 22 chars), ctaLabel (<= 24 chars), target (one of ["sports","live","jackpots","casino","aviator"]), coverTheme (one of ["sports","live","jackpot","aviator","casino"]), pushTitle (<= 68 chars), pushBody (<= 190 chars), emailSubject (<= 90 chars), emailBody (<= 520 chars).',
        requireJson: true,
        jsonSchema: {
          type: 'object',
          properties: {
            postTitle: { type: 'string' },
            postSubtitle: { type: 'string' },
            postBadge: { type: 'string' },
            ctaLabel: { type: 'string' },
            target: { type: 'string' },
            coverTheme: { type: 'string' },
            pushTitle: { type: 'string' },
            pushBody: { type: 'string' },
            emailSubject: { type: 'string' },
            emailBody: { type: 'string' },
          },
          required: [
            'postTitle',
            'postSubtitle',
            'postBadge',
            'ctaLabel',
            'target',
            'coverTheme',
            'pushTitle',
            'pushBody',
            'emailSubject',
            'emailBody',
          ],
        },
        maxTokens: 700,
      });

      if (!aiRes.ok) {
        throw new Error(aiRes.error || 'All configured AI providers failed.');
      }

      const aiProviderNote = aiRes.provider ? ` · AI: ${aiRes.provider}` : '';
      const parsed = JSON.parse(aiRes.text || '{}') as Record<string, string>;

      const postTitle = String(parsed.postTitle || "Tonight's Top Football Highlights").trim().slice(0, 96);
      const postSubtitle = String(parsed.postSubtitle || 'Check live EAT odds on SwariBet and build your multibet.').trim().slice(0, 195);
      const postBadge = String(parsed.postBadge || (params.mode === 'new_clients' ? 'NEW PLAYER' : 'DAILY PICKS')).trim().slice(0, 28);
      const ctaLabel = String(parsed.ctaLabel || 'Bet Now').trim().slice(0, 32);
      const allowedTargets = new Set(['sports', 'live', 'jackpots', 'casino', 'aviator']);
      const target = allowedTargets.has(String(parsed.target || '').toLowerCase())
        ? String(parsed.target).toLowerCase()
        : 'sports';
      const coverTheme = AI_POST_COVER_FILES[String(parsed.coverTheme || '').toLowerCase()]
        ? String(parsed.coverTheme).toLowerCase()
        : target === 'jackpots'
        ? 'jackpot'
        : target;
      const pushTitle = String(parsed.pushTitle || postTitle).trim().slice(0, 80);
      const pushBody = String(parsed.pushBody || postSubtitle).trim().slice(0, 220);
      const emailSubject = String(parsed.emailSubject || pushTitle).trim().slice(0, 120);
      const emailBody = String(parsed.emailBody || `${postSubtitle}\n\n${pushBody}`).trim().slice(0, 900);
      const targetUrl = target === 'sports' ? '/' : target === 'jackpots' ? '/jackpot' : `/${target}`;

      // 1) Auto-Publish Live Promotional Post into Homepage Adverts
      let publishedAdvert: AdminAdvertRecord | undefined;
      if (params.publishAdvert !== false) {
        const advert: AdminAdvertRecord = {
          id: `ai_post_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
          badge: postBadge,
          title: postTitle,
          subtitle: postSubtitle,
          imageUrl: `/api/ai-post-cover/${coverTheme}`,
          mediaType: 'image',
          ctaLabel,
          target,
          active: true,
          createdAtIso: new Date().toISOString(),
        };
        const existingManual = siteConfig.adverts.filter((a) => !a.id.startsWith('ai_post_'));
        const existingAi = siteConfig.adverts.filter((a) => a.id.startsWith('ai_post_')).slice(0, 2);
        siteConfig.adverts = [advert, ...existingAi, ...existingManual].slice(0, 24);
        persistSiteConfigSync();
        publishedAdvert = advert;
      }

      // 2) Publish to In-App Notification Inbox & Real-Time SSE Broadcast
      const notifRecord: BroadcastNotificationRecord = {
        id: `notif_ai_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        title: pushTitle,
        body: pushBody,
        url: targetUrl,
        playSound: true,
        variant: 'alert',
        createdAtIso: new Date().toISOString(),
      };
      recentBroadcastNotifications.unshift(notifRecord);
      if (recentBroadcastNotifications.length > 50) recentBroadcastNotifications.length = 50;
      persistNotificationsInboxSync();
      if (params.mode !== 'new_clients') {
        broadcastRealtimeEvent('notification', notifRecord);
      }

      // 3) Send Real FCM Web Push Notification
      const audience = await collectAutomationAudience(params.mode === 'new_clients' ? 'new_clients' : 'all');
      let pushSent = 0;
      let pushFailed = 0;
      const shouldPush =
        params.mode === 'manual' ||
        (params.mode === 'daily' && aiAutomationState.dailyPushEnabled) ||
        (params.mode === 'new_clients' && aiAutomationState.dailyNewClientsPushEnabled);

      if (shouldPush) {
        if (params.mode === 'new_clients') {
          if (audience.uids.length > 0) {
            const pushRes = await sendPushNotification({
              eventId: `ai_newclients_${dateKey}_${Date.now()}`,
              category: 'welcome',
              title: pushTitle,
              body: pushBody,
              url: targetUrl,
              targetType: 'selected',
              targetUids: audience.uids,
              createdBy: params.actorEmail || 'system:ai-new-clients',
            });
            pushSent = pushRes.sentCount;
            pushFailed = pushRes.failureCount;
          }
        } else {
          const pushRes = await sendPushNotification({
            eventId: `ai_daily_${dateKey}_${Date.now()}`,
            category: 'announcements',
            title: pushTitle,
            body: pushBody,
            url: targetUrl,
            targetType: 'all',
            createdBy: params.actorEmail || 'system:ai-daily',
          });
          pushSent = pushRes.sentCount;
          pushFailed = pushRes.failureCount;
        }
      }

      // 4) Send Real Gmail Digest to Deliverable Player Emails
      let emailSent = 0;
      let emailFailed = 0;
      const gmailStatus = getGmailConfigStatus();
      let emailNote = '';
      if (aiAutomationState.gmailEnabled && gmailStatus.configured && audience.emails.length > 0) {
        const publicSiteOrigin = (process.env.APP_URL || 'https://swaribet.shop').replace(/\/+$/, '');
        const emailImageUrl = `${publicSiteOrigin}/api/ai-post-cover/${coverTheme}`;
        const bulkRes = await sendBulkSwariBetEmails({
          recipients: audience.emails,
          subject: emailSubject,
          headline: postTitle,
          body: emailBody,
          ctaLabel,
          ctaUrl: targetUrl,
          badge: postBadge,
          imageUrl: emailImageUrl,
        });
        emailSent = bulkRes.sent;
        emailFailed = bulkRes.failed;
        if (bulkRes.lastError) emailNote = ` · Gmail note: ${bulkRes.lastError}`;
      } else if (!gmailStatus.configured) {
        emailNote = ' · Gmail env vars not set yet';
      }

      const log = recordAiAutomationLog({
        mode: params.mode,
        status: pushFailed > 0 || emailFailed > 0 ? 'partial' : 'ok',
        postTitle,
        pushTitle,
        advertId: publishedAdvert?.id,
        pushSent,
        pushFailed,
        emailSent,
        emailFailed,
        note: `${publishedAdvert ? 'Published to homepage adverts · ' : ''}Push ${pushSent} sent / ${pushFailed} failed · Gmail ${emailSent} sent / ${emailFailed} failed${emailNote}${aiProviderNote}`,
        actor: params.actorEmail || 'system:ai-autonomous',
      });

      return {
        ok: true,
        advert: publishedAdvert,
        notification: notifRecord,
        pushSent,
        pushFailed,
        emailSent,
        emailFailed,
        emailConfigured: gmailStatus.configured,
        log,
      };
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Autonomous AI auto-post failed.';
      const log = recordAiAutomationLog({
        mode: params.mode,
        status: 'error',
        postTitle: 'AI Auto-Post Failed',
        pushTitle: '',
        pushSent: 0,
        pushFailed: 0,
        emailSent: 0,
        emailFailed: 0,
        note: errMsg.slice(0, 220),
        actor: params.actorEmail || 'system:ai-autonomous',
      });
      return {
        ok: false,
        error: errMsg,
        pushSent: 0,
        pushFailed: 0,
        emailSent: 0,
        emailFailed: 0,
        emailConfigured: getGmailConfigStatus().configured,
        log,
      };
    } finally {
      aiAutoPostInFlight = false;
    }
  }

  let aiTextPopupsInFlight = false;

  async function runAiTextOnlyPopups(params: {
    scope?: 'both' | 'sports' | 'casino';
    customTopic?: string;
    actorEmail?: string;
    sendWebPush?: boolean;
  }): Promise<{
    ok: boolean;
    error?: string;
    notifications: BroadcastNotificationRecord[];
    sportsNotification?: BroadcastNotificationRecord;
    casinoNotification?: BroadcastNotificationRecord;
    pushSent: number;
    pushFailed: number;
    log?: AiAutoPostLogEntry;
  }> {
    if (aiTextPopupsInFlight) {
      return {
        ok: false,
        error: 'An AI text popup dispatch is already running. Please wait a few seconds.',
        notifications: [],
        pushSent: 0,
        pushFailed: 0,
      };
    }
    const scope = params.scope || 'both';
    const wantSports = scope === 'sports' || (scope === 'both' && aiAutomationState.sportsTextAlertsEnabled);
    const wantCasino = scope === 'casino' || (scope === 'both' && aiAutomationState.casinoTextAlertsEnabled);
    if (!wantSports && !wantCasino) {
      return {
        ok: false,
        error: 'Both Sports and Casino text popup alerts are disabled in AI Automation settings.',
        notifications: [],
        pushSent: 0,
        pushFailed: 0,
      };
    }

    aiTextPopupsInFlight = true;
    try {
      const { key: apiKey } = await resolveGeminiApiKey();
      const freeAiStatus = getFreeAiStatus(Boolean(apiKey));
      if (!freeAiStatus.anyConfigured) {
        return {
          ok: false,
          error: 'No AI provider is configured on the server. Add Gemini, Groq, or OpenRouter first.',
          notifications: [],
          pushSent: 0,
          pushFailed: 0,
        };
      }

      const feed = await getLiveSportsbookMatches().catch(() => null);
      const now = Date.now();
      const topMatchesSummary = (feed?.matches || [])
        .filter((m) => isFreshSportsbookMatch(m, now))
        .slice(0, 6)
        .map((m) => `${m.homeTeam} vs ${m.awayTeam} (${m.league}, ${m.startTimeLabel || m.kickoff})`)
        .join('; ');
      const limits = sasaPayStore.getSettings().limits;
      const gamesList = CASINO_GAMES.slice(0, 10).map((g) => g.title).join(', ');
      const { dateKey } = getNairobiDateAndHour(now);

      const promptContext = `Generate crisp, text-only SwariBet popup notifications for ${dateKey} EAT. NO images, NO image links, NO hashtags, NO emojis required — just pure urgent betting/casino alert copy.
Live Sports highlights: ${topMatchesSummary || 'Premier League, Champions League, EFL & top football matches + Midweek/Mega Jackpots'}.
Casino & Crash games: ${gamesList}. Min deposit KES ${limits.minDeposit}, instant M-Pesa payouts.${params.customTopic ? `\nAdmin focus topic: ${params.customTopic}` : ''}`;

      const aiRes = await generateFreeAiText({
        geminiApiKey: apiKey,
        prompt: promptContext,
        systemInstruction:
          'You write crisp TEXT-ONLY popup alerts for SwariBet Kenya (18+ play responsibly, never promise guaranteed wins, never include image URLs or HTML). Return valid JSON with exact keys: sportsTitle (<= 58 chars), sportsBody (<= 165 chars), sportsUrl (one of ["/","/live","/jackpot"]), casinoTitle (<= 58 chars), casinoBody (<= 165 chars), casinoUrl (one of ["/aviator","/casino","/casino/play/spribe/aviator"]).',
        requireJson: true,
        jsonSchema: {
          type: 'object',
          properties: {
            sportsTitle: { type: 'string' },
            sportsBody: { type: 'string' },
            sportsUrl: { type: 'string' },
            casinoTitle: { type: 'string' },
            casinoBody: { type: 'string' },
            casinoUrl: { type: 'string' },
          },
          required: ['sportsTitle', 'sportsBody', 'sportsUrl', 'casinoTitle', 'casinoBody', 'casinoUrl'],
        },
        maxTokens: 420,
      });

      if (!aiRes.ok) {
        throw new Error(aiRes.error || 'AI text popup generation failed.');
      }

      const parsed = JSON.parse(aiRes.text || '{}') as Record<string, string>;
      const allowedSportsUrls = new Set(['/', '/live', '/jackpot']);
      const allowedCasinoUrls = new Set(['/aviator', '/casino', '/casino/play/spribe/aviator']);

      const created: BroadcastNotificationRecord[] = [];
      let sportsNotif: BroadcastNotificationRecord | undefined;
      let casinoNotif: BroadcastNotificationRecord | undefined;

      if (wantSports) {
        const rawUrl = String(parsed.sportsUrl || '/').trim();
        sportsNotif = {
          id: `notif_ai_sports_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
          title: String(parsed.sportsTitle || 'Live Sportsbook Odds & Tonight Picks').trim().slice(0, 72),
          body: String(parsed.sportsBody || 'Check fresh EAT match odds and multibet markets on SwariBet now.').trim().slice(0, 195),
          url: allowedSportsUrls.has(rawUrl) ? rawUrl : '/',
          playSound: true,
          variant: 'alert',
          textOnly: true,
          category: 'sports',
          createdAtIso: new Date().toISOString(),
        };
        created.push(sportsNotif);
      }

      if (wantCasino) {
        const rawUrl = String(parsed.casinoUrl || '/aviator').trim();
        casinoNotif = {
          id: `notif_ai_casino_${Date.now() + 1}_${crypto.randomBytes(2).toString('hex')}`,
          title: String(parsed.casinoTitle || 'Aviator & Casino Crash Rounds Live').trim().slice(0, 72),
          body: String(parsed.casinoBody || 'Jump into Aviator, Crash & high-payout slots with instant M-Pesa payouts.').trim().slice(0, 195),
          url: allowedCasinoUrls.has(rawUrl) ? rawUrl : '/aviator',
          playSound: true,
          variant: 'alert',
          textOnly: true,
          category: 'casino',
          createdAtIso: new Date(Date.now() + 1).toISOString(),
        };
        created.push(casinoNotif);
      }

      for (const item of [...created].reverse()) {
        recentBroadcastNotifications.unshift(item);
      }
      if (recentBroadcastNotifications.length > 50) {
        recentBroadcastNotifications.length = 50;
      }
      persistNotificationsInboxSync();

      for (const item of created) {
        broadcastRealtimeEvent('notification', item);
      }

      let pushSent = 0;
      let pushFailed = 0;
      if (params.sendWebPush !== false) {
        for (const item of created) {
          const pushRes = await sendPushNotification({
            eventId: item.id,
            category: 'announcements',
            title: item.title,
            body: item.body,
            url: item.url,
            targetType: 'all',
            textOnly: true,
            createdBy: params.actorEmail || 'system:ai-text-popups',
          }).catch(() => ({ sentCount: 0, failureCount: 0 }));
          pushSent += pushRes.sentCount || 0;
          pushFailed += pushRes.failureCount || 0;
        }
      }

      aiAutomationState.lastAutoPopupAtMs = Date.now();
      const summaryTitle =
        sportsNotif && casinoNotif
          ? `Sports + Casino Text Popups (${sportsNotif.title.slice(0, 26)}...)`
          : (sportsNotif || casinoNotif)?.title || 'Text Popup Alert';
      const log = recordAiAutomationLog({
        mode: 'text_popups',
        status: pushFailed > 0 ? 'partial' : 'ok',
        postTitle: summaryTitle,
        pushTitle: summaryTitle,
        pushSent,
        pushFailed,
        emailSent: 0,
        emailFailed: 0,
        note: `Text-only popups sent (${created.map((c) => c.category).join(' + ')}) · Push ${pushSent} sent / ${pushFailed} failed${aiRes.provider ? ` · AI: ${aiRes.provider}` : ''}`,
        actor: params.actorEmail || 'system:ai-text-popups',
      });

      return {
        ok: true,
        notifications: created,
        sportsNotification: sportsNotif,
        casinoNotification: casinoNotif,
        pushSent,
        pushFailed,
        log,
      };
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'AI text popup generation failed.';
      const log = recordAiAutomationLog({
        mode: 'text_popups',
        status: 'error',
        postTitle: 'AI Text Popups Failed',
        pushTitle: '',
        pushSent: 0,
        pushFailed: 0,
        emailSent: 0,
        emailFailed: 0,
        note: errMsg.slice(0, 220),
        actor: params.actorEmail || 'system:ai-text-popups',
      });
      return {
        ok: false,
        error: errMsg,
        notifications: [],
        pushSent: 0,
        pushFailed: 0,
        log,
      };
    } finally {
      aiTextPopupsInFlight = false;
    }
  }

  app.get('/api/admin/ai-automation/status', requireFirebaseAuth, requireAdminAuth, async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const gmail = getGmailConfigStatus();
    const audience = await collectAutomationAudience('all');
    const { key: geminiKey } = await resolveGeminiApiKey();
    const eatNow = getNairobiDateAndHour();
    const pushCfg = await getPushConfig();
    res.json({
      ok: true,
      settings: {
        enabled: aiAutomationState.enabled,
        dailyAutoPostEnabled: aiAutomationState.dailyAutoPostEnabled,
        dailyPushEnabled: aiAutomationState.dailyPushEnabled,
        dailyNewClientsPushEnabled: aiAutomationState.dailyNewClientsPushEnabled,
        newDevicePushEnabled: aiAutomationState.newDevicePushEnabled,
        gmailEnabled: aiAutomationState.gmailEnabled,
        autoTextPopupsEnabled: aiAutomationState.autoTextPopupsEnabled,
        sportsTextAlertsEnabled: aiAutomationState.sportsTextAlertsEnabled,
        casinoTextAlertsEnabled: aiAutomationState.casinoTextAlertsEnabled,
        autoPopupIntervalMinutes: aiAutomationState.autoPopupIntervalMinutes,
        lastAutoPopupAtMs: aiAutomationState.lastAutoPopupAtMs,
        dailyScheduleHourEat: aiAutomationState.dailyScheduleHourEat,
        lastDailyRunEatDate: aiAutomationState.lastDailyRunEatDate,
        lastNewClientRunEatDate: aiAutomationState.lastNewClientRunEatDate,
      },
      gmail,
      geminiConfigured: Boolean(geminiKey),
      freeAi: getFreeAiStatus(Boolean(geminiKey)),
      envStatus: {
        gmailUser: Boolean(getGmailCredentials().user),
        gmailAppPassword: Boolean(getGmailCredentials().pass),
        vapidPublicKey: Boolean(pushCfg.vapidPublicKey),
        firebaseServiceAccount: Boolean(getServiceAccountStatus().configured),
      },
      audience: {
        totalPlayers: audience.uids.length,
        deliverableEmails: audience.totalEmailCount,
        newClients72h: audience.newClientCount,
      },
      eatNow,
      logs: aiAutomationState.logs.slice(0, 25),
    });
  });

  // Free AI Fallback Providers (Gemini 3.5 Flash-Lite primary + Groq & OpenRouter Free)
  app.get('/api/admin/ai-providers/status', requireFirebaseAuth, requireAdminAuth, async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const { key: geminiKey } = await resolveGeminiApiKey();
    res.json({ ok: true, freeAi: getFreeAiStatus(Boolean(geminiKey)) });
  });

  app.post('/api/admin/ai-providers/save', requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = (req.body || {}) as Record<string, unknown>;
    const pick = (k: string) => (typeof body[k] === 'string' ? (body[k] as string) : undefined);
    const saved = saveFreeAiConfig({
      groqApiKey: pick('groqApiKey'),
      groqModel: pick('groqModel'),
      openrouterApiKey: pick('openrouterApiKey'),
      openrouterModel: pick('openrouterModel'),
    });
    if (!saved.ok) {
      res.status(400).json({ ok: false, error: saved.error });
      return;
    }
    const { key: geminiKey } = await resolveGeminiApiKey();
    res.json({ ok: true, updated: saved.updated, freeAi: getFreeAiStatus(Boolean(geminiKey)) });
  });

  app.delete('/api/admin/ai-providers/:provider', requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const p = String(req.params.provider || '').toLowerCase();
    if (p !== 'groq' && p !== 'openrouter') {
      res.status(400).json({ ok: false, error: 'Unknown AI provider.' });
      return;
    }
    clearFreeAiProvider(p as ConfigurableFreeAiProvider);
    const { key: geminiKey } = await resolveGeminiApiKey();
    res.json({ ok: true, cleared: p, freeAi: getFreeAiStatus(Boolean(geminiKey)) });
  });

  app.post('/api/admin/ai-providers/test', requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const requested = typeof req.body?.provider === 'string' ? req.body.provider.trim() : '';
    const allowed = new Set<FreeAiProviderId>([
      'gemini-3.5-flash-lite',
      'groq',
      'openrouter',
    ]);
    const onlyProvider = allowed.has(requested as FreeAiProviderId)
      ? (requested as FreeAiProviderId)
      : undefined;
    const { key: geminiKey } = await resolveGeminiApiKey();
    const result = await generateFreeAiText({
      geminiApiKey: geminiKey,
      prompt: 'Reply with OK',
      maxTokens: 32,
      onlyProvider,
    });
    if (!result.ok) {
      res.status(502).json({ ok: false, error: result.error, attempts: result.attempts });
      return;
    }
    res.json({
      ok: true,
      provider: result.provider,
      model: result.model,
      reply: result.text.slice(0, 80),
      attempts: result.attempts,
    });
  });

  app.put('/api/admin/ai-automation/settings', requireFirebaseAuth, requireAdminAuth, (req, res) => {
    const body = req.body || {};
    if (typeof body.enabled === 'boolean') aiAutomationState.enabled = body.enabled;
    if (typeof body.dailyAutoPostEnabled === 'boolean') aiAutomationState.dailyAutoPostEnabled = body.dailyAutoPostEnabled;
    if (typeof body.dailyPushEnabled === 'boolean') aiAutomationState.dailyPushEnabled = body.dailyPushEnabled;
    if (typeof body.dailyNewClientsPushEnabled === 'boolean') aiAutomationState.dailyNewClientsPushEnabled = body.dailyNewClientsPushEnabled;
    if (typeof body.newDevicePushEnabled === 'boolean') aiAutomationState.newDevicePushEnabled = body.newDevicePushEnabled;
    if (typeof body.gmailEnabled === 'boolean') aiAutomationState.gmailEnabled = body.gmailEnabled;
    if (typeof body.autoTextPopupsEnabled === 'boolean') aiAutomationState.autoTextPopupsEnabled = body.autoTextPopupsEnabled;
    if (typeof body.sportsTextAlertsEnabled === 'boolean') aiAutomationState.sportsTextAlertsEnabled = body.sportsTextAlertsEnabled;
    if (typeof body.casinoTextAlertsEnabled === 'boolean') aiAutomationState.casinoTextAlertsEnabled = body.casinoTextAlertsEnabled;
    if (body.autoPopupIntervalMinutes !== undefined && Number.isFinite(Number(body.autoPopupIntervalMinutes))) {
      aiAutomationState.autoPopupIntervalMinutes = Math.max(15, Math.min(1440, Math.round(Number(body.autoPopupIntervalMinutes))));
    }
    if (body.dailyScheduleHourEat !== undefined && Number.isFinite(Number(body.dailyScheduleHourEat))) {
      aiAutomationState.dailyScheduleHourEat = Math.max(0, Math.min(23, Math.round(Number(body.dailyScheduleHourEat))));
    }
    persistAiAutomationSync();
    res.json({
      ok: true,
      settings: {
        enabled: aiAutomationState.enabled,
        dailyAutoPostEnabled: aiAutomationState.dailyAutoPostEnabled,
        dailyPushEnabled: aiAutomationState.dailyPushEnabled,
        dailyNewClientsPushEnabled: aiAutomationState.dailyNewClientsPushEnabled,
        newDevicePushEnabled: aiAutomationState.newDevicePushEnabled,
        gmailEnabled: aiAutomationState.gmailEnabled,
        autoTextPopupsEnabled: aiAutomationState.autoTextPopupsEnabled,
        sportsTextAlertsEnabled: aiAutomationState.sportsTextAlertsEnabled,
        casinoTextAlertsEnabled: aiAutomationState.casinoTextAlertsEnabled,
        autoPopupIntervalMinutes: aiAutomationState.autoPopupIntervalMinutes,
        lastAutoPopupAtMs: aiAutomationState.lastAutoPopupAtMs,
        dailyScheduleHourEat: aiAutomationState.dailyScheduleHourEat,
        lastDailyRunEatDate: aiAutomationState.lastDailyRunEatDate,
        lastNewClientRunEatDate: aiAutomationState.lastNewClientRunEatDate,
      },
    });
  });

  app.post('/api/admin/ai-automation/run-now', requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    const authUser = (req as express.Request & { authUser: { uid: string; email?: string } }).authUser;
    const rawMode = String(req.body?.mode || 'manual').trim().toLowerCase();
    const mode: 'daily' | 'new_clients' | 'manual' =
      rawMode === 'new_clients' ? 'new_clients' : rawMode === 'daily' ? 'daily' : 'manual';
    const customTopic = typeof req.body?.topic === 'string' ? req.body.topic.trim().slice(0, 260) : undefined;
    const publishAdvert = req.body?.publishAdvert !== false && mode !== 'new_clients';

    const result = await runAiAutoPostAndPublish({
      mode,
      customTopic,
      actorEmail: authUser.email || authUser.uid,
      publishAdvert,
    });
    if (!result.ok) {
      res.status(result.error?.includes('already in progress') ? 409 : 502).json(result);
      return;
    }
    res.json(result);
  });

  app.post('/api/admin/ai-automation/run-text-popups', requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    const authUser = (req as express.Request & { authUser: { uid: string; email?: string } }).authUser;
    const rawScope = String(req.body?.scope || 'both').trim().toLowerCase();
    const scope: 'both' | 'sports' | 'casino' =
      rawScope === 'sports' ? 'sports' : rawScope === 'casino' ? 'casino' : 'both';
    const customTopic = typeof req.body?.topic === 'string' ? req.body.topic.trim().slice(0, 260) : undefined;
    const sendWebPush = req.body?.sendWebPush !== false;

    const result = await runAiTextOnlyPopups({
      scope,
      customTopic,
      actorEmail: authUser.email || authUser.uid,
      sendWebPush,
    });
    if (!result.ok) {
      res.status(result.error?.includes('already running') ? 409 : 400).json(result);
      return;
    }
    res.json(result);
  });

  app.post('/api/admin/ai-automation/test-email', requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    const authUser = (req as express.Request & { authUser: { uid: string; email?: string } }).authUser;
    const targetEmail = String(req.body?.to || authUser.email || '').trim();
    if (!isDeliverablePlayerEmail(targetEmail)) {
      res.status(400).json({ ok: false, error: 'Enter a valid destination email address.' });
      return;
    }
    const result = await sendSwariBetEmail({
      to: targetEmail,
      subject: 'SwariBet Gmail Alerts Active',
      headline: 'SwariBet Gmail Delivery Confirmed',
      body: 'Your SwariBet server Gmail alert system is active. Daily AI match highlights, new client welcomes, and new device security alerts will deliver automatically.',
      ctaLabel: 'Open SwariBet',
      ctaUrl: '/',
      badge: 'GMAIL VERIFIED',
    });
    if (!result.ok) {
      res.status(502).json(result);
      return;
    }
    res.json({ ok: true, to: targetEmail, messageId: result.messageId });
  });

  app.post('/api/admin/ai-automation/integrations', requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const gmailUser = typeof body.gmailUser === 'string' ? body.gmailUser.trim() : undefined;
      const gmailAppPassword =
        typeof body.gmailAppPassword === 'string' ? body.gmailAppPassword.trim() : undefined;
      const vapidPublicKey =
        typeof body.vapidPublicKey === 'string' ? body.vapidPublicKey.trim() : undefined;
      const serviceAccountJson =
        typeof body.serviceAccountJson === 'string' ? body.serviceAccountJson.trim() : undefined;

      const updated: string[] = [];

      if ((gmailUser && gmailUser.length > 0) || (gmailAppPassword && gmailAppPassword.length > 0)) {
        const gRes = saveGmailCredentials({
          user: gmailUser || undefined,
          pass: gmailAppPassword || undefined,
        });
        if (!gRes.ok) {
          res.status(400).json({ ok: false, error: gRes.error || 'Could not save Gmail credentials.' });
          return;
        }
        updated.push('Gmail');
      }

      if (vapidPublicKey && vapidPublicKey.length > 0) {
        const pushSaved = await savePushConfig({ vapidPublicKey });
        if (!pushSaved.ok) {
          res.status(400).json({ ok: false, error: `VAPID key error: ${pushSaved.error}` });
          return;
        }
        process.env.FIREBASE_VAPID_KEY = pushSaved.settings.vapidPublicKey;
        process.env.VITE_FIREBASE_VAPID_KEY = pushSaved.settings.vapidPublicKey;
        await saveFirebaseEnvSettings({
          FIREBASE_VAPID_KEY: pushSaved.settings.vapidPublicKey,
          VITE_FIREBASE_VAPID_KEY: pushSaved.settings.vapidPublicKey,
        }).catch(() => {});
        updated.push('VAPID Key');
      }

      if (serviceAccountJson && serviceAccountJson.length > 0) {
        const saRes = await saveServiceAccountJson(serviceAccountJson, 'primary');
        if (!saRes.ok) {
          res.status(400).json({ ok: false, error: `Service Account JSON: ${saRes.error}` });
          return;
        }
        updated.push('Firebase Service Account');
      }

      if (updated.length === 0) {
        res.status(400).json({ ok: false, error: 'Enter at least one credential field to save.' });
        return;
      }

      const pushCfg = await getPushConfig();
      const gmail = getGmailConfigStatus();
      const creds = getGmailCredentials();
      res.json({
        ok: true,
        updated,
        gmail,
        envStatus: {
          gmailUser: Boolean(creds.user),
          gmailAppPassword: Boolean(creds.pass),
          vapidPublicKey: Boolean(pushCfg.vapidPublicKey),
          firebaseServiceAccount: Boolean(getServiceAccountStatus().configured),
        },
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message.slice(0, 140) : 'Failed to save integrations.',
      });
    }
  });

  app.delete('/api/admin/ai-automation/gmail', requireFirebaseAuth, requireAdminAuth, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const cleared = clearGmailCredentials();
    const creds = getGmailCredentials();
    res.json({
      ok: true,
      gmail: cleared.status,
      envStatusPartial: {
        gmailUser: Boolean(creds.user),
        gmailAppPassword: Boolean(creds.pass),
      },
    });
  });

  // Dynamic PNG app icon endpoint (supports ?maskable=1 safe-zone padding for Android WebAPK)
  app.get('/api/app-icon.png', async (req, res) => {
    const rawSize = Number(req.query.size || 192);
    const size = Math.min(512, Math.max(48, Number.isFinite(rawSize) ? Math.round(rawSize) : 192));
    const isMaskable = String(req.query.maskable || '') === '1';
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=300');
    try {
      const iconCandidate = String(siteConfig.appLogoUrl || siteConfig.faviconUrl || siteConfig.logoUrl || '').trim();
      if (iconCandidate) {
        const buf = await loadOgImageBuffer(iconCandidate);
        if (buf) {
          if (isMaskable) {
            const innerSize = Math.round(size * 0.72);
            const inner = await sharp(buf)
              .resize(innerSize, innerSize, { fit: 'contain', background: { r: 11, g: 17, b: 27, alpha: 0 } })
              .png()
              .toBuffer();
            const padded = await sharp({
              create: {
                width: size,
                height: size,
                channels: 4,
                background: { r: 11, g: 17, b: 27, alpha: 1 },
              },
            })
              .composite([{ input: inner, gravity: 'center' }])
              .png()
              .toBuffer();
            res.send(padded);
            return;
          }
          const png = await sharp(buf)
            .resize(size, size, { fit: 'cover', position: 'centre' })
            .png()
            .toBuffer();
          res.send(png);
          return;
        }
      }
    } catch {
      // Fallback to bundled real SwariBet logo below
    }
    try {
      const localLogoPath = path.resolve(__dirname, 'public', 'logo-512x512.png');
      if (fs.existsSync(localLogoPath)) {
        const rawLogo = fs.readFileSync(localLogoPath);
        if (isMaskable) {
          const innerSize = Math.round(size * 0.72);
          const inner = await sharp(rawLogo)
            .resize(innerSize, innerSize, { fit: 'contain', background: { r: 11, g: 17, b: 27, alpha: 0 } })
            .png()
            .toBuffer();
          const padded = await sharp({
            create: {
              width: size,
              height: size,
              channels: 4,
              background: { r: 11, g: 17, b: 27, alpha: 1 },
            },
          })
            .composite([{ input: inner, gravity: 'center' }])
            .png()
            .toBuffer();
          res.send(padded);
          return;
        }
        const png = await sharp(rawLogo)
          .resize(size, size, { fit: 'cover', position: 'centre' })
          .png()
          .toBuffer();
        res.send(png);
        return;
      }
    } catch {
      // Final SVG fallback below
    }
    const radius = isMaskable ? 0 : Math.round(size * 0.22);
    const fontSize = Math.round(size * (isMaskable ? 0.44 : 0.56));
    const fallbackSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#10B981"/>
          <stop offset="100%" stop-color="#F97316"/>
        </linearGradient>
      </defs>
      <rect width="${size}" height="${size}" rx="${radius}" ry="${radius}" fill="url(#bg)"/>
      <text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" fill="#0B111B" font-family="Arial, sans-serif" font-weight="900" font-size="${fontSize}">S</text>
    </svg>`;
    const fallbackPng = await sharp(Buffer.from(fallbackSvg)).png().toBuffer();
    res.send(fallbackPng);
  });

  // Bold monochrome transparent silhouette badge PNG required by Android notifications (replaces browser fallback mark)
  app.get('/api/app-badge.png', async (req, res) => {
    const rawSize = Number(req.query.size || 96);
    const size = Math.min(256, Math.max(48, Number.isFinite(rawSize) ? Math.round(rawSize) : 96));
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    const pad = Math.round(size * 0.08);
    const radius = Math.round(size * 0.24);
    const fontSize = Math.round(size * 0.62);
    const badgeSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
      <defs>
        <mask id="s-cut">
          <rect width="${size}" height="${size}" fill="#FFFFFF"/>
          <text x="50%" y="55%" dominant-baseline="middle" text-anchor="middle" fill="#000000" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="${fontSize}">S</text>
        </mask>
      </defs>
      <rect x="${pad}" y="${pad}" width="${size - pad * 2}" height="${size - pad * 2}" rx="${radius}" ry="${radius}" fill="#FFFFFF" mask="url(#s-cut)"/>
    </svg>`;
    const badgePng = await sharp(Buffer.from(badgeSvg)).png().toBuffer();
    res.send(badgePng);
  });

  // ---------------------------------------------------------------------------
  // Firebase Cloud Messaging (HTTP v1) Web Push Notification Endpoints
  // ---------------------------------------------------------------------------
  setPushIconResolver(() => {
    const rawIcon = String(siteConfig.appLogoUrl || siteConfig.faviconUrl || siteConfig.logoUrl || '').trim();
    const versioned = rawIcon ? appendAssetVersion(rawIcon, siteConfig.updatedAtIso || '') : '';
    if (!versioned) return `${PUSH_DOMAIN}/api/app-icon.png?size=192`;
    if (versioned.startsWith('https://') || versioned.startsWith('http://')) return versioned;
    return `${PUSH_DOMAIN}${versioned.startsWith('/') ? '' : '/'}${versioned}`;
  });

  app.get('/api/push/config', async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const cfg = await getPushConfig();
    res.json({
      ok: true,
      vapidPublicKey: cfg.vapidPublicKey,
      vapidConfigured: Boolean(cfg.vapidPublicKey),
      senderId: PUSH_SENDER_ID,
      projectId: PUSH_PROJECT_ID,
      domain: PUSH_DOMAIN,
      categories: cfg.categories,
    });
  });

  app.get('/api/push/my-devices', requireFirebaseAuth, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const authUser = (
      req as express.Request & { authUser: { uid: string; email?: string; name?: string } }
    ).authUser;
    const result = await listMyPushDevices(authUser.uid);
    res.json({ ok: true, ...result });
  });

  app.post('/api/push/register', requireFirebaseAuth, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const authUser = (
      req as express.Request & { authUser: { uid: string; email?: string; name?: string } }
    ).authUser;
    const result = await registerDeviceToken({
      uid: authUser.uid,
      email: authUser.email,
      displayName: authUser.name,
      token: String(req.body?.token || ''),
      userAgent: String(req.headers['user-agent'] || ''),
      deviceLabel: String(req.body?.deviceLabel || ''),
      preferences: req.body?.preferences,
    });
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }

    // Fire-and-forget New Device Push + Gmail Alert whenever a fresh device registers
    if (result.isNewDevice) {
      const firstName = authUser.name ? authUser.name.split(' ')[0] : 'Player';
      const deviceTitle = 'SwariBet Active on New Device';
      const deviceBody = `Hi ${firstName}, your ${result.deviceLabel} is now connected for live match highlights, odds boosts, and instant M-Pesa payout alerts.`;
      if (aiAutomationState.enabled && aiAutomationState.newDevicePushEnabled) {
        void sendPushNotification({
          eventId: `newdev_${result.tokenHash}`,
          category: 'account',
          title: deviceTitle,
          body: deviceBody,
          url: '/',
          targetType: 'single',
          targetUids: [authUser.uid],
          createdBy: 'system:new-device-alert',
        })
          .then((pushRes) => {
            recordAiAutomationLog({
              mode: 'new_device',
              status: pushRes.sentCount > 0 ? 'ok' : 'partial',
              postTitle: `New Device: ${result.deviceLabel}`,
              pushTitle: deviceTitle,
              pushSent: pushRes.sentCount,
              pushFailed: pushRes.failureCount,
              emailSent: 0,
              emailFailed: 0,
              note: `Triggered on new device registration (${result.platform}) for ${authUser.email || authUser.uid}`,
              actor: 'system:new-device-alert',
            });
          })
          .catch(() => {});
      }
      if (
        aiAutomationState.enabled &&
        aiAutomationState.gmailEnabled &&
        isDeliverablePlayerEmail(authUser.email) &&
        getGmailConfigStatus().configured
      ) {
        void sendSwariBetEmail({
          to: authUser.email!,
          subject: 'SwariBet Active on Your New Device',
          headline: deviceTitle,
          body: `${deviceBody}\n\nIf you did not sign in on this ${result.deviceLabel}, please secure your account immediately.`,
          ctaLabel: 'Open SwariBet',
          ctaUrl: '/',
          badge: 'NEW DEVICE ALERT',
        }).catch(() => {});
      }
    }

    res.json(result);
  });

  app.post('/api/push/unsubscribe', requireFirebaseAuth, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const authUser = (
      req as express.Request & { authUser: { uid: string } }
    ).authUser;
    const result = await unregisterDeviceToken({
      uid: authUser.uid,
      token: req.body?.token ? String(req.body.token) : undefined,
      tokenHash: req.body?.tokenHash ? String(req.body.tokenHash) : undefined,
    });
    if (!result.ok) {
      res.status(result.error?.startsWith('Forbidden') ? 403 : 400).json(result);
      return;
    }
    res.json(result);
  });

  app.put('/api/push/preferences', requireFirebaseAuth, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const authUser = (
      req as express.Request & { authUser: { uid: string } }
    ).authUser;
    const result = await updateDevicePreferences({
      uid: authUser.uid,
      token: req.body?.token ? String(req.body.token) : undefined,
      tokenHash: req.body?.tokenHash ? String(req.body.tokenHash) : undefined,
      enabled: req.body?.enabled !== undefined ? Boolean(req.body.enabled) : undefined,
      preferences: req.body?.preferences,
    });
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    res.json(result);
  });

  app.post('/api/push/test-self', requireFirebaseAuth, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const authUser = (
      req as express.Request & { authUser: { uid: string; email?: string } }
    ).authUser;
    const record = await sendPushNotification({
      category: 'account',
      title: 'SwariBet Push Test',
      body: 'Firebase Cloud Messaging HTTP v1 delivered this test alert to your device.',
      url: '/profile',
      targetType: 'test',
      targetUids: [authUser.uid],
      createdBy: authUser.email || authUser.uid,
      skipPreferenceCheckForTest: true,
      skipIdempotency: true,
    });
    res.json({ ok: true, record });
  });

  app.post('/api/push/events/bet-status', requireFirebaseAuth, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const authUser = (
      req as express.Request & { authUser: { uid: string } }
    ).authUser;
    const betId = String(req.body?.betId || '').trim().slice(0, 80);
    const result = await sendVerifiedBetStatusNotification({
      uid: authUser.uid,
      betId,
    });
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    res.json(result);
  });

  app.get('/api/admin/push/overview', requireFirebaseAuth, requireAdminAuth, async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const overview = await getAdminPushOverview();
    res.json({ ok: true, ...overview });
  });

  app.put('/api/admin/push/config', requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const result = await savePushConfig({
      vapidPublicKey:
        req.body?.vapidPublicKey !== undefined ? String(req.body.vapidPublicKey) : undefined,
      categories: req.body?.categories,
    });
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    res.json(result);
  });

  app.post('/api/admin/push/send', requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const authUser = (
      req as express.Request & { authUser: { uid: string; email?: string } }
    ).authUser;
    const rawTarget = String(req.body?.targetType || 'all').toLowerCase();
    const targetType: 'all' | 'selected' | 'test' =
      rawTarget === 'selected' ? 'selected' : rawTarget === 'test' ? 'test' : 'all';
    const rawUids = Array.isArray(req.body?.targetUids)
      ? req.body.targetUids.map((u: unknown) => String(u || '').trim()).filter(Boolean)
      : [];
    const targetUids = targetType === 'test' && rawUids.length === 0 ? [authUser.uid] : rawUids;

    if (targetType === 'selected' && targetUids.length === 0) {
      res.status(400).json({ ok: false, error: 'Select at least one opted-in customer.' });
      return;
    }

    const title = String(req.body?.title || '').trim();
    const body = String(req.body?.body || '').trim();
    if (!title || !body) {
      res.status(400).json({ ok: false, error: 'Notification title and message are required.' });
      return;
    }

    const record = await sendPushNotification({
      eventId: req.body?.eventId ? String(req.body.eventId) : undefined,
      category: normalizeCategory(req.body?.category || 'announcements'),
      title,
      body,
      url: String(req.body?.url || '/'),
      targetType,
      targetUids,
      createdBy: authUser.email || authUser.uid,
      skipPreferenceCheckForTest: targetType === 'test',
      skipIdempotency: targetType === 'test' && !req.body?.eventId,
    });
    res.json({ ok: true, record });
  });

  app.post('/api/site-config/slides', requireFirebaseAuth, requireAdminAuth, (req, res) => {
    const title = String(req.body?.title || '').trim().slice(0, 110);
    const imageUrl = sanitizeMediaUrl(req.body?.imageUrl);
    if (!title || !imageUrl) {
      res.status(400).json({ ok: false, error: 'Title and valid poster media URL are required.' });
      return;
    }
    const slide: AdminSlideRecord = {
      id: `slide_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      kicker: String(req.body?.kicker || 'Promo').trim().slice(0, 40),
      title,
      subtitle: String(req.body?.subtitle || '').trim().slice(0, 220),
      imageUrl,
      mediaType: inferMediaType(imageUrl, req.body?.mediaType),
      ctaLabel: String(req.body?.ctaLabel || 'Play Now').trim().slice(0, 40),
      target: String(req.body?.target || 'sports').trim().slice(0, 40),
      active: req.body?.active !== false,
      createdAtIso: new Date().toISOString(),
    };
    siteConfig.slides = [slide, ...siteConfig.slides].slice(0, 20);
    persistSiteConfigSync();
    res.json({ ok: true, config: siteConfig, slide });
  });

  app.patch('/api/site-config/slides/:id', requireFirebaseAuth, requireAdminAuth, (req, res) => {
    const id = String(req.params.id || '').trim();
    const targetSlide = siteConfig.slides.find((s) => s.id === id);
    if (!targetSlide) {
      res.status(404).json({ ok: false, error: 'Slide not found.' });
      return;
    }
    if (typeof req.body?.active === 'boolean') targetSlide.active = req.body.active;
    if (typeof req.body?.title === 'string' && req.body.title.trim()) {
      targetSlide.title = req.body.title.trim().slice(0, 110);
    }
    if (typeof req.body?.subtitle === 'string') {
      targetSlide.subtitle = req.body.subtitle.trim().slice(0, 220);
    }
    persistSiteConfigSync();
    res.json({ ok: true, config: siteConfig });
  });

  app.delete('/api/site-config/slides/:id', requireFirebaseAuth, requireAdminAuth, (req, res) => {
    const id = String(req.params.id || '').trim();
    siteConfig.slides = siteConfig.slides.filter((s) => s.id !== id);
    persistSiteConfigSync();
    res.json({ ok: true, config: siteConfig });
  });

  app.post('/api/site-config/adverts', requireFirebaseAuth, requireAdminAuth, (req, res) => {
    const title = String(req.body?.title || '').trim().slice(0, 100);
    const imageUrl = sanitizeMediaUrl(req.body?.imageUrl);
    if (!title || !imageUrl) {
      res.status(400).json({ ok: false, error: 'Title and valid advert media URL are required.' });
      return;
    }
    const advert: AdminAdvertRecord = {
      id: `adv_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      badge: String(req.body?.badge || 'Featured').trim().slice(0, 30),
      title,
      subtitle: String(req.body?.subtitle || '').trim().slice(0, 200),
      imageUrl,
      mediaType: inferMediaType(imageUrl, req.body?.mediaType),
      ctaLabel: String(req.body?.ctaLabel || 'Play Now').trim().slice(0, 36),
      target: String(req.body?.target || 'sports').trim().slice(0, 40),
      active: req.body?.active !== false,
      createdAtIso: new Date().toISOString(),
    };
    siteConfig.adverts = [advert, ...siteConfig.adverts].slice(0, 24);
    persistSiteConfigSync();
    res.json({ ok: true, config: siteConfig, advert });
  });

  app.patch('/api/site-config/adverts/:id', requireFirebaseAuth, requireAdminAuth, (req, res) => {
    const id = String(req.params.id || '').trim();
    const item = siteConfig.adverts.find((a) => a.id === id);
    if (!item) {
      res.status(404).json({ ok: false, error: 'Advert not found.' });
      return;
    }
    if (typeof req.body?.active === 'boolean') item.active = req.body.active;
    persistSiteConfigSync();
    res.json({ ok: true, config: siteConfig });
  });

  app.delete('/api/site-config/adverts/:id', requireFirebaseAuth, requireAdminAuth, (req, res) => {
    const id = String(req.params.id || '').trim();
    siteConfig.adverts = siteConfig.adverts.filter((a) => a.id !== id);
    persistSiteConfigSync();
    res.json({ ok: true, config: siteConfig });
  });

  app.post('/api/site-config/flash-adverts', requireFirebaseAuth, requireAdminAuth, (req, res) => {
    const title = String(req.body?.title || '').trim().slice(0, 90);
    const message = String(req.body?.message || '').trim().slice(0, 180);
    const imageUrl = sanitizeMediaUrl(req.body?.imageUrl);
    if (!title) {
      res.status(400).json({ ok: false, error: 'Flash advert headline is required.' });
      return;
    }
    const durationSeconds = Math.max(3, Math.min(30, Math.round(Number(req.body?.durationSeconds) || 3)));
    const repeatSeconds = Math.max(15, Math.min(86400, Math.round(Number(req.body?.repeatSeconds) || 18000)));
    const flash: FlashAdvertRecord = {
      id: `flash_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      title,
      message,
      imageUrl,
      mediaType: imageUrl ? inferMediaType(imageUrl, req.body?.mediaType) : undefined,
      ctaLabel: String(req.body?.ctaLabel || 'Check Promo').trim().slice(0, 32),
      target: String(req.body?.target || 'jackpots').trim().slice(0, 40),
      durationSeconds,
      repeatSeconds,
      active: req.body?.active !== false,
      createdAtIso: new Date().toISOString(),
    };
    siteConfig.flashAdverts = [flash, ...siteConfig.flashAdverts].slice(0, 15);
    persistSiteConfigSync();
    res.json({ ok: true, config: siteConfig, flash });
  });

  app.patch('/api/site-config/flash-adverts/:id', requireFirebaseAuth, requireAdminAuth, (req, res) => {
    const id = String(req.params.id || '').trim();
    const item = siteConfig.flashAdverts.find((f) => f.id === id);
    if (!item) {
      res.status(404).json({ ok: false, error: 'Flash advert not found.' });
      return;
    }
    if (typeof req.body?.active === 'boolean') item.active = req.body.active;
    persistSiteConfigSync();
    res.json({ ok: true, config: siteConfig });
  });

  app.delete('/api/site-config/flash-adverts/:id', requireFirebaseAuth, requireAdminAuth, (req, res) => {
    const id = String(req.params.id || '').trim();
    siteConfig.flashAdverts = siteConfig.flashAdverts.filter((f) => f.id !== id);
    persistSiteConfigSync();
    res.json({ ok: true, config: siteConfig });
  });

  // -------------------------------------------------------------------------
  // Admin Player Monitor Store (.data/players_monitor.json) & Authoritative Wallet Store
  // -------------------------------------------------------------------------
  interface PlayerMonitorEntry {
    uid: string;
    displayName: string;
    email?: string;
    phoneNumber: string;
    balance: number;
    realBalance: number;
    fakeBalance: number;
    openBetsCount: number;
    totalBetsCount: number;
    totalStaked: number;
    totalDeposited: number;
    totalWithdrawn: number;
    recentBets: Array<{
      ticketCode: string;
      type: string;
      stake: number;
      potentialWin: number;
      status: string;
      placedAt: string;
    }>;
    updatedAtIso: string;
  }

  interface PlayerWalletLedgerItem {
    id: string;
    label: string;
    before: number;
    delta: number;
    after: number;
    timestamp: string;
    createdAtMs: number;
    status: 'pending' | 'synced' | 'local';
  }

  interface AdminWalletAdjustment {
    id: string;
    uid: string;
    kind: 'real' | 'fake';
    delta: number;
    beforeTotal: number;
    afterTotal: number;
    beforeReal: number;
    afterReal: number;
    beforeFake: number;
    afterFake: number;
    note: string;
    adminEmail: string;
    createdAtIso: string;
    appliedToFirestore: boolean;
  }

  const AUTO_WELCOME_BONUS_ENABLED = process.env.WELCOME_BONUS_ENABLED === 'true';
  const WELCOME_BONUS_MAX_KES = 10_000;
  const WELCOME_BONUS_CASINO_WAGER_KES = 10_000;

  interface PlayerWalletRecord {
    uid: string;
    balance: number;
    fakeBalance: number;
    realBalance: number;
    totalDepositedReal: number;
    totalWithdrawnReal: number;
    welcomeBonusClaimed?: boolean;
    welcomeBonusAmount?: number;
    welcomeBonusGrantedAtMs?: number;
    casinoWagerProgress?: number;
    casinoWagerRequired?: number;
    updatedAtMs: number;
    ledger: PlayerWalletLedgerItem[];
    appliedOpIds: string[];
    creditedPaymentRefs: string[];
    adminAdjustments: AdminWalletAdjustment[];
  }

  interface AdminBankPayout {
    id: string;
    uid: string;
    playerName: string;
    amount: number;
    currency: string;
    countryCode: string;
    channel: 'bank' | 'mobile_money' | 'paybill' | 'till' | 'manual_bank';
    provider: string;
    recipientName: string;
    accountNumber: string;
    bankCode?: string;
    bankName?: string;
    status: 'pending' | 'completed' | 'failed';
    reference: string;
    receiptNumber?: string;
    note: string;
    adminEmail: string;
    deductedFromRealBalance: boolean;
    createdAtIso: string;
  }

  const playersMonitorFile = path.join(dataDir, 'players_monitor.json');
  const playersMonitorStore = new Map<string, PlayerMonitorEntry>();

  try {
    if (fs.existsSync(playersMonitorFile)) {
      const parsed = JSON.parse(fs.readFileSync(playersMonitorFile, 'utf8')) as PlayerMonitorEntry[];
      if (Array.isArray(parsed)) {
        for (const p of parsed) {
          if (p?.uid) {
            const bal = Math.max(0, Number(p.balance) || 0);
            const fake = Math.max(0, Math.min(bal, Number(p.fakeBalance) || 0));
            const real = Math.max(0, Number((bal - fake).toFixed(2)));
            playersMonitorStore.set(p.uid, {
              ...p,
              balance: bal,
              fakeBalance: fake,
              realBalance: real,
              totalWithdrawn: Math.max(0, Number(p.totalWithdrawn) || 0),
            });
          }
        }
      }
    }
  } catch {
    // Ignore unreadable cache
  }

  function persistPlayersMonitorSync() {
    try {
      if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
      fs.writeFileSync(
        playersMonitorFile,
        JSON.stringify(Array.from(playersMonitorStore.values()).slice(-1000), null, 2)
      );
    } catch {
      // Non-fatal
    }
  }

  const playersWalletFile = path.join(dataDir, 'players_wallet.json');
  const playersWalletStore = new Map<string, PlayerWalletRecord>();

  function normalizeServerWalletRecord(raw: Partial<PlayerWalletRecord> & { uid: string }): PlayerWalletRecord {
    const balance = Math.max(0, Math.min(50_000_000, Number(Number(raw.balance || 0).toFixed(2))));
    const fakeBalance = Math.max(0, Math.min(balance, Number(Number(raw.fakeBalance || 0).toFixed(2))));
    const realBalance = Math.max(0, Number((balance - fakeBalance).toFixed(2)));
    const welcomeBonusClaimed = Boolean(raw.welcomeBonusClaimed);
    const welcomeBonusAmount = Math.max(0, Number(Number(raw.welcomeBonusAmount || 0).toFixed(2)));
    const welcomeBonusGrantedAtMs = Math.max(0, Number(raw.welcomeBonusGrantedAtMs) || 0);
    const casinoWagerRequired = welcomeBonusClaimed
      ? Math.max(0, Number(Number(raw.casinoWagerRequired ?? WELCOME_BONUS_CASINO_WAGER_KES).toFixed(2)))
      : Math.max(0, Number(Number(raw.casinoWagerRequired || 0).toFixed(2)));
    const casinoWagerProgress = Math.max(0, Number(Number(raw.casinoWagerProgress || 0).toFixed(2)));
    return {
      uid: raw.uid,
      balance,
      fakeBalance,
      realBalance,
      totalDepositedReal: Math.max(0, Number(raw.totalDepositedReal) || 0),
      totalWithdrawnReal: Math.max(0, Number(raw.totalWithdrawnReal) || 0),
      welcomeBonusClaimed,
      welcomeBonusAmount,
      welcomeBonusGrantedAtMs,
      casinoWagerProgress,
      casinoWagerRequired,
      updatedAtMs: Number(raw.updatedAtMs) || 0,
      ledger: Array.isArray(raw.ledger) ? raw.ledger.slice(0, 40) : [],
      appliedOpIds: Array.isArray(raw.appliedOpIds) ? raw.appliedOpIds.slice(0, 160) : [],
      creditedPaymentRefs: Array.isArray(raw.creditedPaymentRefs)
        ? raw.creditedPaymentRefs.slice(0, 120)
        : [],
      adminAdjustments: Array.isArray(raw.adminAdjustments)
        ? raw.adminAdjustments.slice(0, 40)
        : [],
    };
  }

  function buildWelcomeBonusSummary(wallet: PlayerWalletRecord | null | undefined) {
    const claimed = Boolean(wallet?.welcomeBonusClaimed);
    const amount = Math.max(0, Number(wallet?.welcomeBonusAmount) || 0);
    const wagerRequired = claimed ? Math.max(0, Number(wallet?.casinoWagerRequired) || 0) : 0;
    const wagerProgress = claimed ? Math.max(0, Number(wallet?.casinoWagerProgress) || 0) : 0;
    const remainingWager =
      wagerRequired > 0 ? Math.max(0, Number((wagerRequired - wagerProgress).toFixed(2))) : 0;
    const withdrawalUnlocked = !claimed || wagerRequired <= 0 || wagerProgress >= wagerRequired;
    const hasPriorDeposits = (wallet?.totalDepositedReal || 0) > 0;
    const eligible = AUTO_WELCOME_BONUS_ENABLED && !claimed && !hasPriorDeposits;
    return {
      eligible,
      claimed,
      amount,
      casinoWagerProgress: wagerProgress,
      casinoWagerRequired: wagerRequired,
      remainingWager,
      withdrawalUnlocked,
    };
  }

  try {
    if (fs.existsSync(playersWalletFile)) {
      const parsed = JSON.parse(fs.readFileSync(playersWalletFile, 'utf8')) as PlayerWalletRecord[];
      if (Array.isArray(parsed)) {
        for (const w of parsed) {
          if (w?.uid) playersWalletStore.set(w.uid, normalizeServerWalletRecord(w));
        }
      }
    }
  } catch {
    // Ignore unreadable cache
  }

  // Permanent append-only minor-unit real-money ledger (KES cents)
  const walletLedger = new WalletLedgerEngine({
    filePath: path.join(dataDir, 'wallet_ledger_v2.json'),
  });

  function hasVerifiedCompletedDeposit(uid: string): boolean {
    if (!uid) return false;
    for (const dep of paymentLedger.values()) {
      if (dep?.uid === uid && dep.type === 'deposit' && dep.status === 'completed') {
        return true;
      }
    }
    return false;
  }

  function hasPositiveAdminAdjustment(wallet: PlayerWalletRecord | null | undefined): boolean {
    return Boolean(
      wallet?.adminAdjustments?.some((a) => Number(a?.delta || 0) > 0)
    );
  }

  function isWalletBackedByDepositOrAdmin(
    uid: string,
    wallet?: PlayerWalletRecord | null,
    acctTotalDepositsCents = 0
  ): boolean {
    if ((wallet?.totalDepositedReal || 0) > 0) return true;
    if ((wallet?.creditedPaymentRefs?.length || 0) > 0) return true;
    if (acctTotalDepositsCents > 0) return true;
    if (hasVerifiedCompletedDeposit(uid)) return true;
    if (hasPositiveAdminAdjustment(wallet)) return true;
    return false;
  }

  function persistPlayersWalletSync() {
    try {
      if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
      const tmp = `${playersWalletFile}.tmp`;
      fs.writeFileSync(
        tmp,
        JSON.stringify(Array.from(playersWalletStore.values())),
        'utf8'
      );
      fs.renameSync(tmp, playersWalletFile);
    } catch {
      // Non-fatal
    }
  }

  // Strictly reset any unfunded account (no verified deposit and no explicit admin credit) to KES 0.00 on startup
  {
    let walletZeroed = false;
    let monitorZeroed = false;
    for (const [uid, w] of playersWalletStore.entries()) {
      if (!isWalletBackedByDepositOrAdmin(uid, w)) {
        if (w.balance > 0 || w.realBalance > 0 || w.fakeBalance > 0 || w.welcomeBonusClaimed) {
          const resetRec = normalizeServerWalletRecord({
            ...w,
            balance: 0,
            fakeBalance: 0,
            realBalance: 0,
            welcomeBonusClaimed: false,
            welcomeBonusAmount: 0,
            casinoWagerProgress: 0,
            casinoWagerRequired: 0,
            updatedAtMs: Date.now(),
          });
          playersWalletStore.set(uid, resetRec);
          walletZeroed = true;
        }
        const ledgerCents = walletLedger.getBalanceCents(uid);
        if (ledgerCents > 0) {
          void walletLedger.adminAdjust({
            uid,
            delta: -fromMinorUnits(ledgerCents),
            reference: `zero_unfunded_${uid}_${Date.now()}`,
            reason: 'Enforce KES 0.00 balance until verified deposit is completed',
            actor: 'system:zero_unfunded_startup',
          });
        }
      } else if (w.realBalance > 0 && !walletLedger.hasEntries(w.uid)) {
        void walletLedger.seedOpeningBalance({
          uid: w.uid,
          balance: w.realBalance,
        });
      }
    }
    for (const [uid, m] of playersMonitorStore.entries()) {
      const w = playersWalletStore.get(uid);
      if (!isWalletBackedByDepositOrAdmin(uid, w) && (m.totalDeposited || 0) <= 0) {
        if (m.balance > 0 || (m.realBalance || 0) > 0 || (m.fakeBalance || 0) > 0) {
          playersMonitorStore.set(uid, {
            ...m,
            balance: 0,
            realBalance: 0,
            fakeBalance: 0,
            updatedAtIso: new Date().toISOString(),
          });
          monitorZeroed = true;
        }
      }
    }
    if (walletZeroed) persistPlayersWalletSync();
    if (monitorZeroed) persistPlayersMonitorSync();
  }

  const getRealBalancesMap = (): Map<string, number> => {
    const map = new Map<string, number>();
    for (const [uid, w] of playersWalletStore.entries()) {
      map.set(uid, w.realBalance);
    }
    return map;
  };

  const adminPayoutsFile = path.join(dataDir, 'admin_payouts.json');
  let adminPayoutsStore: AdminBankPayout[] = [];
  try {
    if (fs.existsSync(adminPayoutsFile)) {
      const parsed = JSON.parse(fs.readFileSync(adminPayoutsFile, 'utf8')) as AdminBankPayout[];
      if (Array.isArray(parsed)) adminPayoutsStore = parsed.slice(0, 500);
    }
  } catch {
    adminPayoutsStore = [];
  }

  function persistAdminPayoutsSync() {
    try {
      if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
      fs.writeFileSync(adminPayoutsFile, JSON.stringify(adminPayoutsStore.slice(0, 500), null, 2));
    } catch {
      // Non-fatal
    }
  }

  function hasRecordedWalletActivity(w: PlayerWalletRecord | undefined | null): boolean {
    if (!w) return false;
    return (
      (w.balance || 0) > 0 ||
      (w.totalDepositedReal || 0) > 0 ||
      (w.totalWithdrawnReal || 0) > 0 ||
      (Array.isArray(w.ledger) && w.ledger.length > 0) ||
      (Array.isArray(w.appliedOpIds) && w.appliedOpIds.length > 0) ||
      (Array.isArray(w.creditedPaymentRefs) && w.creditedPaymentRefs.length > 0) ||
      (Array.isArray(w.adminAdjustments) && w.adminAdjustments.length > 0)
    );
  }

  const walletFirestoreMirrorChains = new Map<string, Promise<void>>();
  function mirrorWalletToFirestoreBestEffort(uid: string, wallet: PlayerWalletRecord) {
    if (!uid) return;
    const prevChain = walletFirestoreMirrorChains.get(uid) || Promise.resolve();
    const nextChain = prevChain
      .catch(() => {})
      .then(async () => {
        const latest = playersWalletStore.get(uid) || wallet;
        const iso = new Date(latest.updatedAtMs || Date.now()).toISOString();
        await Promise.allSettled([
          mirrorAdminDocSet('users', uid, {
            balance: latest.balance,
            realBalance: latest.realBalance,
            fakeBalance: latest.fakeBalance,
          }),
          mirrorAdminDocSet('playerSummaries', uid, {
            uid,
            balance: latest.balance,
            realBalance: latest.realBalance,
            fakeBalance: latest.fakeBalance,
            totalDeposited: latest.totalDepositedReal,
            totalWithdrawn: latest.totalWithdrawnReal,
            updatedAtIso: iso,
          }),
        ]);
      })
      .catch(() => {});
    walletFirestoreMirrorChains.set(uid, nextChain);
  }

  const durableWalletStepChains = new Map<string, Promise<void>>();
  function enqueueDurableWalletStep(uid: string, task: () => Promise<void>) {
    if (!uid) return;
    const prevChain = durableWalletStepChains.get(uid) || Promise.resolve();
    const nextChain = prevChain
      .catch(() => {})
      .then(async () => {
        const ready = await durableWallet.isAvailable();
        if (!ready) return;
        await task();
      })
      .catch((err) => {
        console.error(
          `[durable-wallet] step write failed uid=${uid}:`,
          err instanceof Error ? err.message : String(err)
        );
      });
    durableWalletStepChains.set(uid, nextChain);
  }

  async function runDurableWalletStep<T>(uid: string, task: () => Promise<T>): Promise<T> {
    if (!uid) return task();
    const prevChain = durableWalletStepChains.get(uid) || Promise.resolve();
    let result!: T;
    let caughtErr: unknown;
    let hasErr = false;
    const nextChain = prevChain
      .catch(() => {})
      .then(async () => {
        try {
          result = await task();
        } catch (err) {
          hasErr = true;
          caughtErr = err;
        }
      });
    durableWalletStepChains.set(uid, nextChain);
    await nextChain;
    if (hasErr) throw caughtErr;
    return result;
  }

  function syncPlayersWalletFromDurableAccount(
    uid: string,
    acct: {
      availableBalance: number;
      fakeBalance: number;
      totalDeposits: number;
      totalWithdrawals: number;
      welcomeBonusClaimed?: boolean;
      welcomeBonusAmountCents?: number;
      casinoWagerProgressCents?: number;
      casinoWagerRequiredCents?: number;
      updatedAt?: string;
    },
    extra?: {
      existing?: PlayerWalletRecord;
      ledger?: PlayerWalletLedgerItem[];
      opId?: string;
      paymentRef?: string;
      adminAdjustment?: AdminWalletAdjustment;
      broadcast?: Record<string, unknown>;
    }
  ): PlayerWalletRecord {
    const existing = extra?.existing || getOrInitServerWallet(uid);
    const dbFake = centsToMajor(acct.fakeBalance);
    const dbReal = centsToMajor(acct.availableBalance);
    const dbTotal = Number((dbReal + dbFake).toFixed(2));
    const dbUpdatedMs = Date.parse(acct.updatedAt || '') || Date.now();
    const updated = normalizeServerWalletRecord({
      ...existing,
      uid,
      balance: dbTotal,
      realBalance: dbReal,
      fakeBalance: dbFake,
      totalDepositedReal: centsToMajor(acct.totalDeposits),
      totalWithdrawnReal: centsToMajor(acct.totalWithdrawals),
      welcomeBonusClaimed: Boolean(existing.welcomeBonusClaimed || acct.welcomeBonusClaimed),
      welcomeBonusAmount: Math.max(
        existing.welcomeBonusAmount || 0,
        centsToMajor(acct.welcomeBonusAmountCents || 0)
      ),
      casinoWagerProgress: Math.max(
        existing.casinoWagerProgress || 0,
        centsToMajor(acct.casinoWagerProgressCents || 0)
      ),
      casinoWagerRequired: Math.max(
        existing.casinoWagerRequired || 0,
        centsToMajor(acct.casinoWagerRequiredCents || 0)
      ),
      updatedAtMs: Math.max(existing.updatedAtMs || 0, dbUpdatedMs),
      ...(extra?.ledger ? { ledger: extra.ledger } : {}),
      appliedOpIds: extra?.opId
        ? [extra.opId, ...existing.appliedOpIds.filter((id) => id !== extra.opId)].slice(0, 160)
        : existing.appliedOpIds,
      creditedPaymentRefs: extra?.paymentRef
        ? Array.from(new Set([extra.paymentRef, ...existing.creditedPaymentRefs])).slice(0, 120)
        : existing.creditedPaymentRefs,
      adminAdjustments: extra?.adminAdjustment
        ? [extra.adminAdjustment, ...existing.adminAdjustments].slice(0, 40)
        : existing.adminAdjustments,
    });
    playersWalletStore.set(uid, updated);
    persistPlayersWalletSync();
    syncMonitorFromWallet(uid, updated);
    broadcastRealtimeEvent('walletUpdate', {
      uid,
      balance: updated.balance,
      realBalance: updated.realBalance,
      fakeBalance: updated.fakeBalance,
      welcomeBonus: buildWelcomeBonusSummary(updated),
      updatedAtMs: updated.updatedAtMs,
      ...(extra?.broadcast || {}),
    });
    return updated;
  }

  async function commitServerWalletChangeDurable(params: {
    uid: string;
    delta: number;
    kind: 'real' | 'fake' | 'wager';
    label: string;
    opId: string;
    isWithdrawal?: boolean;
    isRefund?: boolean;
    isCasinoWager?: boolean;
    isCasinoCancelRefund?: boolean;
    paymentRef?: string;
    actor?: string;
  }): Promise<{ ok: boolean; code?: string; error?: string; wallet: PlayerWalletRecord; duplicate?: boolean }> {
    const existing = await hydrateServerWalletFromFirestoreIfUninitialized(params.uid);
    const deltaCents = toMinorUnits(Number(params.delta) || 0);
    if (!Number.isFinite(deltaCents) || deltaCents === 0) {
      return { ok: true, wallet: existing };
    }
    const stepRef = params.paymentRef || params.opId;
    const stepLabel = String(params.label || 'Wallet Transaction').slice(0, 180);
    const primaryReady = await durableWallet.isAvailable().catch(() => false);

    if (primaryReady) {
      const durRes = await runDurableWalletStep(params.uid, async () => {
        if (params.isWithdrawal && deltaCents < 0) {
          return durableWallet.adminAdjustWallet({
            uid: params.uid,
            deltaCents,
            kind: params.kind === 'fake' ? 'fake' : 'real',
            reference: stepRef,
            reason: stepLabel,
            actor: params.actor || params.uid,
          });
        }
        if ((params.isRefund || params.isCasinoCancelRefund) && deltaCents > 0) {
          const r = await durableWallet.adminAdjustWallet({
            uid: params.uid,
            deltaCents,
            kind: 'real',
            reference: stepRef,
            reason: stepLabel,
            actor: params.actor || 'system:refund',
          });
          if (r.ok && !r.duplicate && params.isCasinoCancelRefund) {
            await durableWallet.adjustCasinoWagerProgress({
              uid: params.uid,
              deltaCents: -deltaCents,
              reference: stepRef,
            });
          }
          return r;
        }
        if (deltaCents < 0) {
          return durableWallet.deductBetStake({
            uid: params.uid,
            stakeCents: Math.abs(deltaCents),
            betId: params.opId,
            description: stepLabel,
            actor: params.actor || params.uid,
            consumeFakeFirst: params.kind === 'wager',
            isCasinoWager: Boolean(params.isCasinoWager),
          });
        }
        return durableWallet.creditBetWin({
          uid: params.uid,
          payoutCents: deltaCents,
          betId: params.opId,
          description: stepLabel,
          actor: params.actor || 'system:settlement',
        });
      });

      if (durRes.ok && durRes.account) {
        const beforeTotal = existing.balance;
        const dbFake = centsToMajor(durRes.account.fakeBalance);
        const dbReal = centsToMajor(durRes.account.availableBalance);
        const dbTotal = Number((dbReal + dbFake).toFixed(2));
        const now = Date.now();
        const uiLedgerItem: PlayerWalletLedgerItem = {
          id: params.opId,
          label: stepLabel.slice(0, 140),
          before: beforeTotal,
          delta: fromMinorUnits(toMinorUnits(dbTotal) - toMinorUnits(beforeTotal)),
          after: dbTotal,
          timestamp: new Date(now).toTimeString().slice(0, 5),
          createdAtMs: now,
          status: 'synced',
        };
        const nextLedger = durRes.duplicate
          ? existing.ledger
          : [uiLedgerItem, ...existing.ledger.filter((x) => x.id !== params.opId)].slice(0, 40);
        const updated = syncPlayersWalletFromDurableAccount(params.uid, durRes.account, {
          existing,
          ledger: nextLedger,
          opId: params.opId,
          paymentRef: params.paymentRef,
        });
        if (!durRes.duplicate) {
          if (deltaCents < 0 && !params.isWithdrawal) {
            void walletLedger.deductBetStake({
              uid: params.uid,
              stake: fromMinorUnits(Math.abs(deltaCents)),
              betId: params.opId,
              reason: stepLabel,
              actor: params.actor || params.uid,
            });
          } else if (deltaCents > 0 && !params.isRefund && !params.isCasinoCancelRefund) {
            void walletLedger.settleBetWin({
              uid: params.uid,
              payout: fromMinorUnits(deltaCents),
              betId: params.opId,
              reason: stepLabel,
              actor: params.actor || 'system:settlement',
            });
          }
        }
        return { ok: true, duplicate: Boolean(durRes.duplicate), wallet: updated };
      }

      if (!durRes.ok && durRes.code === 'insufficient_balance') {
        const synced = durRes.account
          ? syncPlayersWalletFromDurableAccount(params.uid, durRes.account, { existing })
          : existing;
        return {
          ok: false,
          code: 'insufficient_balance',
          error: durRes.error || `Insufficient balance. Available KSh ${synced.balance.toFixed(2)}.`,
          wallet: synced,
        };
      }
      // Fall through to in-memory mirror if primary Firestore transiently errored
    }

    // Fallback ONLY when primary Firestore durable wallet is unavailable
    if (deltaCents < 0) {
      const stakeCents = Math.abs(deltaCents);
      const availCents =
        params.kind === 'fake'
          ? toMinorUnits(existing.fakeBalance)
          : params.kind === 'real'
          ? toMinorUnits(existing.realBalance)
          : toMinorUnits(existing.balance);
      if (availCents < stakeCents) {
        return {
          ok: false,
          code: 'insufficient_balance',
          error: `Insufficient balance. Available KSh ${fromMinorUnits(availCents).toFixed(2)}.`,
          wallet: existing,
        };
      }
    }
    const updated = applyServerWalletChange({
      uid: params.uid,
      delta: fromMinorUnits(deltaCents),
      kind: params.kind,
      label: stepLabel,
      opId: params.opId,
      status: 'synced',
      isDeposit: false,
      isWithdrawal: params.isWithdrawal,
      isRefund: params.isRefund,
      isCasinoWager: params.isCasinoWager,
      isCasinoCancelRefund: params.isCasinoCancelRefund,
      paymentRef: params.paymentRef,
      skipDurableStep: true,
    });
    return { ok: true, wallet: updated };
  }

  async function reserveWithdrawalFundsAtomic(
    entry: PaymentLedgerEntry,
    actor?: string
  ): Promise<{ ok: boolean; error?: string; code?: string; wallet: PlayerWalletRecord }> {
    const existing = await hydrateServerWalletFromFirestoreIfUninitialized(entry.uid);
    const debitMajor = Math.max(0, Number(entry.totalDebit ?? entry.amount) || 0);
    const debitCents = majorToCentsSafe(debitMajor);
    if (!(debitCents > 0)) {
      return { ok: false, code: 'invalid_amount', error: 'Invalid withdrawal amount.', wallet: existing };
    }
    const primaryReady = await durableWallet.isAvailable().catch(() => false);
    if (primaryReady) {
      const durRes = await runDurableWalletStep(entry.uid, () =>
        durableWallet.reserveWithdrawal({
          uid: entry.uid,
          totalDebitCents: debitCents,
          reference: entry.reference,
          currency: entry.currency || 'KES',
          description: `Withdrawal reserved (${entry.reference} · ${entry.phone || entry.provider})`,
          actor: actor || entry.uid,
        })
      );
      if (durRes.ok && durRes.account) {
        const beforeTotal = existing.balance;
        const dbTotal = Number((centsToMajor(durRes.account.availableBalance) + centsToMajor(durRes.account.fakeBalance)).toFixed(2));
        const now = Date.now();
        const nextLedger = durRes.duplicate
          ? existing.ledger
          : [
              {
                id: `wdr_res_${entry.reference}`,
                label: `Withdrawal Reserved (${entry.reference})`,
                before: beforeTotal,
                delta: fromMinorUnits(toMinorUnits(dbTotal) - toMinorUnits(beforeTotal)),
                after: dbTotal,
                timestamp: new Date(now).toTimeString().slice(0, 5),
                createdAtMs: now,
                status: 'synced' as const,
              },
              ...existing.ledger.filter((x) => x.id !== `wdr_res_${entry.reference}`),
            ].slice(0, 40);
        const updated = syncPlayersWalletFromDurableAccount(entry.uid, durRes.account, {
          existing,
          ledger: nextLedger,
          opId: `srv_wdr_${entry.reference}`,
          paymentRef: entry.reference,
        });
        entry.walletCreditStatus = 'credited';
        if (!durRes.duplicate) {
          void walletLedger.deductWithdrawal({
            uid: entry.uid,
            amount: debitMajor,
            reference: entry.reference,
            reason: `Withdrawal reserved (${entry.reference})`,
            actor: actor || entry.uid,
          });
        }
        return { ok: true, wallet: updated };
      }
      if (!durRes.ok) {
        return {
          ok: false,
          code: durRes.code || 'insufficient_balance',
          error: durRes.error || `Insufficient available real balance.`,
          wallet: durRes.account
            ? syncPlayersWalletFromDurableAccount(entry.uid, durRes.account, { existing })
            : existing,
        };
      }
    }

    // Fallback when primary Firestore durable wallet is unavailable
    if (toMinorUnits(existing.realBalance) < debitCents) {
      return {
        ok: false,
        code: 'insufficient_balance',
        error: `Insufficient available real balance. Available KSh ${existing.realBalance.toFixed(2)}.`,
        wallet: existing,
      };
    }
    const updated = applyServerWalletChange({
      uid: entry.uid,
      delta: -debitMajor,
      kind: 'real',
      label: `Withdrawal (${entry.reference})`,
      opId: `srv_wdr_${entry.reference}`,
      status: 'synced',
      isWithdrawal: true,
      paymentRef: entry.reference,
      skipDurableStep: true,
    });
    entry.walletCreditStatus = 'credited';
    return { ok: true, wallet: updated };
  }

  async function finalizeWithdrawalFundsAtomic(
    entry: PaymentLedgerEntry,
    reason?: string
  ): Promise<PlayerWalletRecord | null> {
    if (!entry.uid || entry.type !== 'withdraw') return null;
    if (entry.status !== 'completed' && entry.status !== 'failed') return null;
    const existing = await hydrateServerWalletFromFirestoreIfUninitialized(entry.uid);
    const debitMajor = Math.max(0, Number(entry.totalDebit ?? entry.amount) || 0);
    const primaryReady = await durableWallet.isAvailable().catch(() => false);

    if (entry.status === 'completed') {
      if (primaryReady) {
        const res = await runDurableWalletStep(entry.uid, () =>
          durableWallet.confirmWithdrawalPaid({
            uid: entry.uid,
            reference: entry.reference,
            receiptNumber: entry.receiptNumber,
            actor: `provider:${entry.provider}`,
          })
        );
        if (res.ok && res.account) {
          return syncPlayersWalletFromDurableAccount(entry.uid, res.account, {
            existing,
            opId: `srv_wdr_paid_${entry.reference}`,
            paymentRef: entry.reference,
          });
        }
        // Legacy unreserved withdrawal fallback: deduct once now
        if (!existing.appliedOpIds.includes(`srv_wdr_${entry.reference}`) && debitMajor > 0) {
          const adj = await commitServerWalletChangeDurable({
            uid: entry.uid,
            delta: -debitMajor,
            kind: 'real',
            label: `Withdrawal Paid (${entry.reference})`,
            opId: `srv_wdr_${entry.reference}`,
            isWithdrawal: true,
            paymentRef: entry.reference,
            actor: `provider:${entry.provider}`,
          });
          return adj.wallet;
        }
      } else if (!existing.appliedOpIds.includes(`srv_wdr_${entry.reference}`) && debitMajor > 0) {
        return applyServerWalletChange({
          uid: entry.uid,
          delta: -debitMajor,
          kind: 'real',
          label: `Withdrawal Paid (${entry.reference})`,
          opId: `srv_wdr_${entry.reference}`,
          status: 'synced',
          isWithdrawal: true,
          paymentRef: entry.reference,
          skipDurableStep: true,
        });
      }
      return existing;
    }

    // status === 'failed': release reserved funds ONLY if previously reserved
    if (primaryReady) {
      const rel = await runDurableWalletStep(entry.uid, () =>
        durableWallet.releaseFailedWithdrawal({
          uid: entry.uid,
          reference: entry.reference,
          reason: reason || entry.resultDesc || 'Withdrawal failed — reserved funds returned',
          actor: `provider:${entry.provider}`,
        })
      );
      if (rel.ok && rel.account) {
        return syncPlayersWalletFromDurableAccount(entry.uid, rel.account, {
          existing,
          opId: `srv_wdr_rel_${entry.reference}`,
          paymentRef: entry.reference,
        });
      }
    } else if (
      existing.appliedOpIds.includes(`srv_wdr_${entry.reference}`) &&
      !existing.appliedOpIds.includes(`srv_wdr_rel_${entry.reference}`) &&
      debitMajor > 0
    ) {
      return applyServerWalletChange({
        uid: entry.uid,
        delta: debitMajor,
        kind: 'real',
        label: `Withdrawal Refunded (${entry.reference})`,
        opId: `srv_wdr_rel_${entry.reference}`,
        status: 'synced',
        isRefund: true,
        paymentRef: entry.reference,
        skipDurableStep: true,
      });
    }
    return existing;
  }

  function mapDurableLedgerToUiItems(entries: DurableLedgerRecord[]): PlayerWalletLedgerItem[] {
    return entries.slice(0, 40).map((e) => {
      const beforeTotal = centsToMajor(e.balanceBefore);
      const afterTotal = centsToMajor(e.balanceAfter);
      const rawDelta =
        e.direction === 'debit'
          ? -centsToMajor(e.amount)
          : e.direction === 'credit'
          ? centsToMajor(e.amount)
          : 0;
      const ms = Date.parse(e.createdAt || '') || Date.now();
      return {
        id: e.transactionId,
        label: String(e.description || e.type).slice(0, 140),
        before: beforeTotal,
        delta: rawDelta,
        after: afterTotal,
        timestamp: new Date(ms).toTimeString().slice(0, 5),
        createdAtMs: ms,
        status: e.status === 'pending' ? 'pending' : 'synced',
      };
    });
  }

  async function resetAccountToZero(
    uid: string,
    opts: {
      reason: string;
      actor: string;
      forceAll?: boolean;
      durableAccount?: { availableBalance: number; fakeBalance: number; totalDeposits: number } | null;
      broadcast?: boolean;
    }
  ): Promise<{ reset: boolean; wallet: PlayerWalletRecord }> {
    const existing = playersWalletStore.get(uid) || normalizeServerWalletRecord({ uid, updatedAtMs: 0 });
    const now = Date.now();
    let changed = false;

    const primaryReady = await durableWallet.isAvailable().catch(() => false);
    if (primaryReady) {
      const acct =
        opts.durableAccount ??
        (await durableWallet.getAccount(uid).then((r) => (r.ok ? r.account : null)).catch(() => null));
      if (acct) {
        const shouldResetDurable =
          Boolean(opts.forceAll) || (acct.totalDeposits <= 0 && !hasVerifiedCompletedDeposit(uid));
        if (shouldResetDurable && acct.availableBalance > 0) {
          const rReal = await runDurableWalletStep(uid, () =>
            durableWallet.adminAdjustWallet({
              uid,
              deltaCents: -acct.availableBalance,
              kind: 'real',
              reference: `zero_real_${uid}_${now}_${crypto.randomBytes(2).toString('hex')}`,
              reason: opts.reason,
              actor: opts.actor,
            })
          ).catch(() => null);
          if (rReal?.ok) changed = true;
        }
        if (shouldResetDurable && acct.fakeBalance > 0) {
          const rFake = await runDurableWalletStep(uid, () =>
            durableWallet.adminAdjustWallet({
              uid,
              deltaCents: -acct.fakeBalance,
              kind: 'fake',
              reference: `zero_fake_${uid}_${now}_${crypto.randomBytes(2).toString('hex')}`,
              reason: opts.reason,
              actor: opts.actor,
            })
          ).catch(() => null);
          if (rFake?.ok) changed = true;
        }
      }
    }

    const ledgerCents = walletLedger.getBalanceCents(uid);
    if (ledgerCents > 0) {
      await walletLedger.adminAdjust({
        uid,
        delta: -fromMinorUnits(ledgerCents),
        reference: `zero_ledger_${uid}_${now}_${crypto.randomBytes(2).toString('hex')}`,
        reason: opts.reason,
        actor: opts.actor,
      });
      changed = true;
    }

    if (
      existing.balance > 0 ||
      existing.realBalance > 0 ||
      existing.fakeBalance > 0 ||
      existing.welcomeBonusClaimed ||
      opts.forceAll
    ) {
      changed = true;
    }

    const zeroed = normalizeServerWalletRecord({
      ...existing,
      uid,
      balance: 0,
      realBalance: 0,
      fakeBalance: 0,
      ...(opts.forceAll
        ? {
            totalDepositedReal: 0,
            totalWithdrawnReal: 0,
            adminAdjustments: [],
          }
        : {}),
      welcomeBonusClaimed: false,
      welcomeBonusAmount: 0,
      casinoWagerProgress: 0,
      casinoWagerRequired: 0,
      updatedAtMs: now,
    });
    playersWalletStore.set(uid, zeroed);
    persistPlayersWalletSync();

    const prevMon = playersMonitorStore.get(uid);
    if (prevMon) {
      playersMonitorStore.set(uid, {
        ...prevMon,
        balance: 0,
        realBalance: 0,
        fakeBalance: 0,
        ...(opts.forceAll ? { totalDeposited: 0, totalWithdrawn: 0 } : {}),
        updatedAtIso: new Date(now).toISOString(),
      });
      persistPlayersMonitorSync();
    }

    if (changed) {
      mirrorWalletToFirestoreBestEffort(uid, zeroed);
      if (opts.broadcast !== false) {
        broadcastRealtimeEvent('walletUpdate', {
          uid,
          balance: 0,
          realBalance: 0,
          fakeBalance: 0,
          resetZero: true,
          welcomeBonus: buildWelcomeBonusSummary(zeroed),
          updatedAtMs: now,
        });
      }
    }

    return { reset: changed, wallet: zeroed };
  }

  async function hydrateServerWalletFromFirestoreIfUninitialized(uid: string): Promise<PlayerWalletRecord> {
    const existing = playersWalletStore.get(uid);
    if (existing && (hasRecordedWalletActivity(existing) || existing.updatedAtMs > 0)) {
      if (
        (existing.balance > 0 || existing.realBalance > 0 || existing.fakeBalance > 0) &&
        !isWalletBackedByDepositOrAdmin(uid, existing)
      ) {
        const res = await resetAccountToZero(uid, {
          reason: 'Enforce KES 0.00 balance until verified deposit is completed',
          actor: 'system:unfunded_guard',
          broadcast: false,
        });
        return res.wallet;
      }
      return existing;
    }
    // 1) PRIMARY authority: durable Firestore walletAccounts/{uid} (integer cents + immutable step-by-step ledger)
    try {
      const primaryReady = await durableWallet.isAvailable();
      if (primaryReady) {
        const acctRes = await durableWallet.getAccount(uid);
        if (acctRes.ok && acctRes.account && acctRes.account.accountVersion > 0) {
          const acct = acctRes.account;
          const availMajor = centsToMajor(acct.availableBalance);
          const fakeMajor = centsToMajor(acct.fakeBalance);
          const totalMajor = Number((availMajor + fakeMajor).toFixed(2));
          const updatedAtMs = Date.parse(acct.updatedAt || '') || Date.now();
          let rawEntries: DurableLedgerRecord[] = [];
          let hydratedLedger: PlayerWalletLedgerItem[] = [];
          try {
            const ledRes = await durableWallet.listLedger(uid, 40);
            if (ledRes.ok && Array.isArray(ledRes.entries)) {
              rawEntries = ledRes.entries;
              hydratedLedger = mapDurableLedgerToUiItems(ledRes.entries);
            }
          } catch {
            // Keep wallet balance hydrated even if ledger list read fails
          }

          const hasExplicitDbCredit = rawEntries.some(
            (e) =>
              e.status === 'completed' &&
              (e.type === 'deposit' ||
                (e.type === 'admin_adjustment' &&
                  e.direction === 'credit' &&
                  e.actor !== 'system:firestore_hydration' &&
                  e.actor !== 'system:migration'))
          );
          const backed =
            acct.totalDeposits > 0 ||
            hasVerifiedCompletedDeposit(uid) ||
            hasExplicitDbCredit ||
            hasPositiveAdminAdjustment(existing);

          if (!backed && (availMajor > 0 || fakeMajor > 0 || acct.welcomeBonusClaimed)) {
            const res = await resetAccountToZero(uid, {
              reason: 'Enforce KES 0.00 balance until verified deposit is completed',
              actor: 'system:unfunded_guard',
              durableAccount: acct,
              broadcast: false,
            });
            return res.wallet;
          }

          const seeded = normalizeServerWalletRecord({
            uid,
            balance: totalMajor,
            fakeBalance: fakeMajor,
            totalDepositedReal: centsToMajor(acct.totalDeposits),
            totalWithdrawnReal: centsToMajor(acct.totalWithdrawals),
            welcomeBonusClaimed: Boolean(acct.welcomeBonusClaimed),
            welcomeBonusAmount: centsToMajor(acct.welcomeBonusAmountCents || 0),
            casinoWagerProgress: centsToMajor(acct.casinoWagerProgressCents || 0),
            casinoWagerRequired: centsToMajor(acct.casinoWagerRequiredCents || 0),
            updatedAtMs,
            ledger: hydratedLedger,
          });
          playersWalletStore.set(uid, seeded);
          persistPlayersWalletSync();
          return seeded;
        }
      }
    } catch {
      // Fall through to strict zero-init when durable wallet is not initialized
    }
    // 2) Uninitialized / legacy users/{uid}: NEVER inherit stale pre-deposit balances.
    // All accounts strictly start at KES 0.00 until a verified deposit completes.
    return getOrInitServerWallet(uid);
  }

  function getOrInitServerWallet(uid: string): PlayerWalletRecord {
    const existing = playersWalletStore.get(uid);
    if (existing) return existing;
    const created = normalizeServerWalletRecord({
      uid,
      balance: 0,
      fakeBalance: 0,
      totalDepositedReal: 0,
      totalWithdrawnReal: 0,
      updatedAtMs: 0,
    });
    playersWalletStore.set(uid, created);
    return created;
  }

  function syncMonitorFromWallet(uid: string, wallet: PlayerWalletRecord) {
    const existingMon = playersMonitorStore.get(uid);
    const nextMon: PlayerMonitorEntry = existingMon
      ? {
          ...existingMon,
          balance: wallet.balance,
          realBalance: wallet.realBalance,
          fakeBalance: wallet.fakeBalance,
          totalDeposited: Math.max(existingMon.totalDeposited || 0, wallet.totalDepositedReal || 0),
          totalWithdrawn: Math.max(existingMon.totalWithdrawn || 0, wallet.totalWithdrawnReal || 0),
          updatedAtIso: new Date().toISOString(),
        }
      : {
          uid,
          displayName: 'SwariBet Player',
          phoneNumber: '',
          balance: wallet.balance,
          realBalance: wallet.realBalance,
          fakeBalance: wallet.fakeBalance,
          openBetsCount: 0,
          totalBetsCount: 0,
          totalStaked: 0,
          totalDeposited: wallet.totalDepositedReal || 0,
          totalWithdrawn: wallet.totalWithdrawnReal || 0,
          recentBets: [],
          updatedAtIso: new Date().toISOString(),
        };
    playersMonitorStore.set(uid, nextMon);
    persistPlayersMonitorSync();
  }

  function applyServerWalletChange(params: {
    uid: string;
    delta: number;
    kind: 'real' | 'fake' | 'wager';
    label: string;
    opId: string;
    status?: 'pending' | 'synced' | 'local';
    adminAdjustment?: Omit<
      AdminWalletAdjustment,
      'beforeTotal' | 'afterTotal' | 'beforeReal' | 'afterReal' | 'beforeFake' | 'afterFake'
    >;
    isDeposit?: boolean;
    isWithdrawal?: boolean;
    isRefund?: boolean;
    isBonus?: boolean;
    isCasinoWager?: boolean;
    isCasinoCancelRefund?: boolean;
    welcomeBonusGrant?: { amount: number; wagerRequired: number };
    paymentRef?: string;
    skipLedgerMirror?: boolean;
    skipDurableStep?: boolean;
  }): PlayerWalletRecord {
    const existing = getOrInitServerWallet(params.uid);
    if (existing.appliedOpIds.includes(params.opId)) {
      return existing;
    }

    const beforeTotalCents = toMinorUnits(existing.balance);
    const beforeRealCents = toMinorUnits(existing.realBalance);
    const beforeFakeCents = toMinorUnits(existing.fakeBalance);
    const deltaCents = toMinorUnits(Number(params.delta) || 0);
    if (!Number.isFinite(deltaCents)) {
      return existing;
    }

    let nextRealCents = beforeRealCents;
    let nextFakeCents = beforeFakeCents;
    let realUsedCents = 0;

    if (params.kind === 'fake') {
      if (deltaCents < 0 && beforeFakeCents < Math.abs(deltaCents)) {
        return existing;
      }
      nextFakeCents = Math.max(0, Math.min(5_000_000_000, beforeFakeCents + deltaCents));
    } else if (params.kind === 'real') {
      if (deltaCents < 0 && beforeRealCents < Math.abs(deltaCents)) {
        // Strict zero-balance protection: never silently clamp or allow negative real balances
        return existing;
      }
      nextRealCents = Math.max(0, Math.min(5_000_000_000, beforeRealCents + deltaCents));
    } else {
      // Wager/Play: consume fake chips first so promo balance can never convert to real cash
      if (deltaCents < 0) {
        const stakeCents = Math.abs(deltaCents);
        if (beforeFakeCents + beforeRealCents < stakeCents) {
          // Strict zero-balance protection: reject insufficient stake
          return existing;
        }
        const fakeUsedCents = Math.min(beforeFakeCents, stakeCents);
        realUsedCents = Math.max(0, stakeCents - fakeUsedCents);
        nextFakeCents = beforeFakeCents - fakeUsedCents;
        nextRealCents = beforeRealCents - realUsedCents;
      } else {
        nextRealCents = Math.min(5_000_000_000, beforeRealCents + deltaCents);
      }
    }

    const beforeTotal = fromMinorUnits(beforeTotalCents);
    const beforeReal = fromMinorUnits(beforeRealCents);
    const beforeFake = fromMinorUnits(beforeFakeCents);
    const nextReal = fromMinorUnits(nextRealCents);
    const nextFake = fromMinorUnits(nextFakeCents);
    const nextTotalCents = Math.min(5_000_000_000, nextRealCents + nextFakeCents);
    const nextTotal = fromMinorUnits(nextTotalCents);
    const actualDelta = fromMinorUnits(nextTotalCents - beforeTotalCents);
    const realDeltaCents = nextRealCents - beforeRealCents;
    const now = Date.now();
    const ledgerItem: PlayerWalletLedgerItem = {
      id: params.opId,
      label: params.label.slice(0, 140),
      before: beforeTotal,
      delta: actualDelta,
      after: nextTotal,
      timestamp: new Date(now).toTimeString().slice(0, 5),
      createdAtMs: now,
      status: params.status || 'synced',
    };

    const nextAdjustments = params.adminAdjustment
      ? [
          {
            ...params.adminAdjustment,
            beforeTotal,
            afterTotal: nextTotal,
            beforeReal,
            afterReal: nextReal,
            beforeFake,
            afterFake: nextFake,
          },
          ...existing.adminAdjustments,
        ].slice(0, 40)
      : existing.adminAdjustments;

    const curBonusClaimed = Boolean(existing.welcomeBonusClaimed);
    const curBonusAmt = Math.max(0, Number(existing.welcomeBonusAmount) || 0);
    const curBonusAt = Math.max(0, Number(existing.welcomeBonusGrantedAtMs) || 0);
    const curWagerReq = Math.max(0, Number(existing.casinoWagerRequired) || 0);
    let nextBonusClaimed = curBonusClaimed;
    let nextBonusAmt = curBonusAmt;
    let nextBonusAt = curBonusAt;
    let nextWagerReq = curWagerReq;
    let nextWagerProgress = Math.max(0, Number(existing.casinoWagerProgress) || 0);

    if (params.welcomeBonusGrant && !curBonusClaimed && params.welcomeBonusGrant.amount > 0) {
      nextBonusClaimed = true;
      nextBonusAmt = Number(params.welcomeBonusGrant.amount.toFixed(2));
      nextBonusAt = now;
      nextWagerReq = Number(params.welcomeBonusGrant.wagerRequired.toFixed(2));
      nextWagerProgress = 0;
    } else if (
      params.isCasinoWager &&
      deltaCents < 0 &&
      nextBonusClaimed &&
      nextWagerReq > 0 &&
      realUsedCents > 0
    ) {
      nextWagerProgress = Math.min(
        100_000_000,
        Number((nextWagerProgress + fromMinorUnits(realUsedCents)).toFixed(2))
      );
    } else if (
      params.isCasinoCancelRefund &&
      deltaCents > 0 &&
      nextBonusClaimed &&
      nextWagerReq > 0
    ) {
      nextWagerProgress = Math.max(
        0,
        Number((nextWagerProgress - fromMinorUnits(deltaCents)).toFixed(2))
      );
    }

    const updated: PlayerWalletRecord = {
      uid: params.uid,
      balance: nextTotal,
      fakeBalance: nextFake,
      realBalance: nextReal,
      totalDepositedReal:
        existing.totalDepositedReal + (params.isDeposit && realDeltaCents > 0 ? fromMinorUnits(realDeltaCents) : 0),
      totalWithdrawnReal:
        existing.totalWithdrawnReal +
        (params.isWithdrawal && realDeltaCents < 0 ? fromMinorUnits(Math.abs(realDeltaCents)) : 0),
      welcomeBonusClaimed: nextBonusClaimed,
      welcomeBonusAmount: nextBonusAmt,
      welcomeBonusGrantedAtMs: nextBonusAt,
      casinoWagerProgress: nextWagerProgress,
      casinoWagerRequired: nextWagerReq,
      updatedAtMs: Math.max(existing.updatedAtMs, now),
      ledger: [ledgerItem, ...existing.ledger.filter((x) => x.id !== params.opId)].slice(0, 40),
      appliedOpIds: [params.opId, ...existing.appliedOpIds].slice(0, 160),
      creditedPaymentRefs: params.paymentRef
        ? Array.from(new Set([params.paymentRef, ...existing.creditedPaymentRefs])).slice(0, 120)
        : existing.creditedPaymentRefs,
      adminAdjustments: nextAdjustments,
    };

    playersWalletStore.set(params.uid, updated);
    persistPlayersWalletSync();
    syncMonitorFromWallet(params.uid, updated);
    mirrorWalletToFirestoreBestEffort(params.uid, updated);
    broadcastRealtimeEvent('walletUpdate', {
      uid: params.uid,
      balance: updated.balance,
      realBalance: updated.realBalance,
      fakeBalance: updated.fakeBalance,
      welcomeBonus: buildWelcomeBonusSummary(updated),
      updatedAtMs: updated.updatedAtMs,
    });

    // Mirror real-money changes into the permanent append-only minor-unit ledger
    if (!params.skipLedgerMirror && realDeltaCents !== 0) {
      const ref = params.paymentRef || params.opId;
      if (params.isDeposit && realDeltaCents > 0) {
        void walletLedger.recordVerifiedDeposit({
          uid: params.uid,
          amount: fromMinorUnits(realDeltaCents),
          reference: ref,
          reason: params.label,
          actor: params.adminAdjustment?.adminEmail || 'provider:verified',
        });
      } else if (params.isWithdrawal && realDeltaCents < 0) {
        void walletLedger.deductWithdrawal({
          uid: params.uid,
          amount: fromMinorUnits(Math.abs(realDeltaCents)),
          reference: ref,
          reason: params.label,
          actor: params.adminAdjustment?.adminEmail || params.uid,
        });
      } else if (params.isRefund && realDeltaCents > 0) {
        void walletLedger.refundBet({
          uid: params.uid,
          amount: fromMinorUnits(realDeltaCents),
          betId: ref,
          reason: params.label,
          actor: params.adminAdjustment?.adminEmail || 'system:refund',
        });
      } else if (params.adminAdjustment) {
        void walletLedger.adminAdjust({
          uid: params.uid,
          delta: fromMinorUnits(realDeltaCents),
          reference: ref,
          reason: params.adminAdjustment.note || params.label,
          actor: params.adminAdjustment.adminEmail || 'admin',
          idempotencyKey: `admin_adj:${params.opId}`,
        });
      } else if (realDeltaCents < 0) {
        void walletLedger.deductBetStake({
          uid: params.uid,
          stake: fromMinorUnits(realUsedCents > 0 ? realUsedCents : Math.abs(realDeltaCents)),
          betId: params.opId,
          reason: params.label,
          actor: params.uid,
        });
      } else {
        void walletLedger.settleBetWin({
          uid: params.uid,
          payout: fromMinorUnits(realDeltaCents),
          betId: params.opId,
          reason: params.label,
          actor: 'system:settlement',
        });
      }
    }

    // Persist EVERY non-deposit wallet step into the user's isolated Firestore subcollection walletAccounts/{uid}/ledger/{txId}
    // (Deposits are already recorded atomically via durableWallet.creditVerifiedDeposit in onPaymentEntryFinalized.)
    const totalStepDeltaCents = nextTotalCents - beforeTotalCents;
    if (!params.isDeposit && !params.skipDurableStep && totalStepDeltaCents !== 0) {
      const stepRef = params.paymentRef || params.opId;
      const stepKind: 'real' | 'fake' = params.kind === 'fake' ? 'fake' : 'real';
      const stepActor = params.adminAdjustment?.adminEmail || params.uid;
      const stepLabel = String(params.label || 'Wallet Transaction').slice(0, 180);
      enqueueDurableWalletStep(params.uid, async () => {
        if (params.adminAdjustment) {
          await durableWallet.adminAdjustWallet({
            uid: params.uid,
            deltaCents: stepKind === 'fake' ? nextFakeCents - beforeFakeCents : realDeltaCents,
            kind: stepKind,
            reference: stepRef,
            reason: params.adminAdjustment.note || stepLabel,
            actor: stepActor,
          });
        } else if (params.isWithdrawal && realDeltaCents < 0) {
          await durableWallet.adminAdjustWallet({
            uid: params.uid,
            deltaCents: realDeltaCents,
            kind: 'real',
            reference: stepRef,
            reason: stepLabel,
            actor: stepActor,
          });
        } else if (params.isBonus && realDeltaCents > 0) {
          await durableWallet.adminAdjustWallet({
            uid: params.uid,
            deltaCents: realDeltaCents,
            kind: 'real',
            reference: stepRef,
            reason: stepLabel,
            actor: 'promo:welcome_bonus',
          });
        } else if ((params.isRefund || params.isCasinoCancelRefund) && realDeltaCents > 0) {
          await durableWallet.adminAdjustWallet({
            uid: params.uid,
            deltaCents: realDeltaCents,
            kind: 'real',
            reference: stepRef,
            reason: stepLabel,
            actor: 'system:refund',
          });
          if (params.isCasinoCancelRefund) {
            await durableWallet.adjustCasinoWagerProgress({
              uid: params.uid,
              deltaCents: -realDeltaCents,
              reference: stepRef,
            });
          }
        } else if (totalStepDeltaCents < 0) {
          await durableWallet.deductBetStake({
            uid: params.uid,
            stakeCents: Math.abs(totalStepDeltaCents),
            betId: params.opId,
            description: stepLabel,
            actor: params.uid,
            consumeFakeFirst: params.kind === 'wager',
            isCasinoWager: Boolean(params.isCasinoWager),
          });
        } else if (realDeltaCents > 0) {
          await durableWallet.creditBetWin({
            uid: params.uid,
            payoutCents: realDeltaCents,
            betId: params.opId,
            description: stepLabel,
            actor: 'system:settlement',
          });
        }
      });
    }

    return updated;
  }

  onPaymentEntryStatusSeen = (entry: PaymentLedgerEntry) => {
    if (!entry.uid || entry.type !== 'deposit') return;
    if (entry.status !== 'pending' && entry.status !== 'failed') return;
    const amt = Number(entry.amount) || 0;
    void walletLedger.recordNonCompletedDeposit({
      uid: entry.uid,
      amount: amt,
      reference: entry.reference,
      status: entry.status,
      reason:
        entry.resultDesc ||
        `Deposit ${entry.status} (${entry.provider.toUpperCase()}) — no funds credited`,
      actor: `provider:${entry.provider}`,
    });
  };

  onPaymentEntryFinalized = (entry: PaymentLedgerEntry) => {
    if (!entry.uid) return;
    if (entry.type === 'withdraw' && (entry.status === 'completed' || entry.status === 'failed')) {
      if (inFlightDepositCredits.has(`wdr_${entry.reference}`)) return;
      inFlightDepositCredits.add(`wdr_${entry.reference}`);
      const wp = finalizeWithdrawalFundsAtomic(entry)
        .then(() => {
          entry.updatedAt = Date.now();
          persistPaymentLedgerSync();
        })
        .catch((err) => {
          console.error(
            `[withdrawal-finalize] failed ref=${entry.reference}:`,
            err instanceof Error ? err.message : String(err)
          );
        })
        .finally(() => {
          inFlightDepositCredits.delete(`wdr_${entry.reference}`);
          inFlightDepositPromises.delete(entry.reference);
        });
      inFlightDepositPromises.set(entry.reference, wp);
      return;
    }
    if (entry.type !== 'deposit' || entry.status !== 'completed') return;
    if (inFlightDepositCredits.has(entry.reference)) return;
    inFlightDepositCredits.add(entry.reference);

    const runCredit = async () => {
      const walletCreditAmount = Number(
        (entry.creditedAmount !== undefined && Number.isFinite(entry.creditedAmount)
          ? entry.creditedAmount
          : entry.amount
        ).toFixed(2)
      );
      if (!(walletCreditAmount > 0)) return;

      const existing = getOrInitServerWallet(entry.uid);
      const alreadyInServerWallet = existing.creditedPaymentRefs.includes(entry.reference);
      let newlyCredited = false;
      let welcomeBonus = 0;
      let updated: PlayerWalletRecord = existing;
      let usedDurablePrimary = false;
      let durableAlreadyFinalized = false;

      const primaryReady = await durableWallet.isAvailable().catch(() => false);
      if (primaryReady) {
        const durRes = await durableWallet.creditVerifiedDeposit({
          uid: entry.uid,
          amountCents: majorToCentsSafe(walletCreditAmount),
          currency: entry.currency || 'KES',
          reference: entry.reference,
          receiptNumber: entry.receiptNumber,
          provider: entry.provider,
          description: `Verified ${entry.provider.toUpperCase()} deposit ${entry.receiptNumber || entry.reference}`,
          actor: `provider:${entry.provider}`,
          grantWelcomeBonusUpToCents: AUTO_WELCOME_BONUS_ENABLED ? majorToCentsSafe(WELCOME_BONUS_MAX_KES) : 0,
          casinoWagerRequiredCents: majorToCentsSafe(WELCOME_BONUS_CASINO_WAGER_KES),
        });

        if (durRes.ok && durRes.account) {
          usedDurablePrimary = true;
          const acct = durRes.account;
          const dbFake = centsToMajor(acct.fakeBalance);
          const dbReal = centsToMajor(acct.availableBalance);
          const dbTotal = Number((dbReal + dbFake).toFixed(2));
          const dbUpdatedMs = Date.parse(acct.updatedAt || '') || Date.now();
          welcomeBonus = centsToMajor(durRes.bonusCents || 0);
          const ledRes = await durableWallet.listLedger(entry.uid, 40).catch(() => null);
          const dbLedger =
            ledRes?.ok && Array.isArray(ledRes.entries) && ledRes.entries.length > 0
              ? mapDurableLedgerToUiItems(ledRes.entries)
              : existing.ledger;

          updated = normalizeServerWalletRecord({
            ...existing,
            uid: entry.uid,
            balance: dbTotal,
            realBalance: dbReal,
            fakeBalance: dbFake,
            totalDepositedReal: centsToMajor(acct.totalDeposits),
            totalWithdrawnReal: centsToMajor(acct.totalWithdrawals),
            welcomeBonusClaimed: Boolean(existing.welcomeBonusClaimed || acct.welcomeBonusClaimed),
            welcomeBonusAmount: Math.max(
              existing.welcomeBonusAmount || 0,
              centsToMajor(acct.welcomeBonusAmountCents || 0)
            ),
            casinoWagerProgress: Math.max(
              existing.casinoWagerProgress || 0,
              centsToMajor(acct.casinoWagerProgressCents || 0)
            ),
            casinoWagerRequired: Math.max(
              existing.casinoWagerRequired || 0,
              centsToMajor(acct.casinoWagerRequiredCents || 0)
            ),
            updatedAtMs: Math.max(existing.updatedAtMs || 0, dbUpdatedMs),
            ledger: dbLedger,
            creditedPaymentRefs: Array.from(new Set([entry.reference, ...existing.creditedPaymentRefs])).slice(0, 120),
          });
          playersWalletStore.set(entry.uid, updated);
          persistPlayersWalletSync();
          syncMonitorFromWallet(entry.uid, updated);

          entry.bonusAwarded = welcomeBonus;
          entry.creditedOnServer = true;
          entry.appliedToFirestore = true;
          entry.walletCreditStatus = 'credited';
          entry.walletCreditError = undefined;
          newlyCredited = !durRes.duplicate && !alreadyInServerWallet;

          if (newlyCredited) {
            void walletLedger.recordVerifiedDeposit({
              uid: entry.uid,
              amount: walletCreditAmount,
              reference: entry.reference,
              reason: `Deposit ${entry.receiptNumber || entry.reference} (${entry.provider.toUpperCase()})`,
              actor: `provider:${entry.provider}`,
            });
          }
        } else if (durRes.code === 'already_finalized') {
          durableAlreadyFinalized = true;
          entry.creditedOnServer = true;
          entry.appliedToFirestore = true;
          entry.walletCreditStatus = 'credited';
          entry.walletCreditError = durRes.error;
        }
      }

      // Single-source fallback ONLY when primary Firestore durable wallet is unavailable
      if (!usedDurablePrimary && !durableAlreadyFinalized && !alreadyInServerWallet) {
        const eligibleForFirstBonus =
          AUTO_WELCOME_BONUS_ENABLED &&
          !existing.welcomeBonusClaimed &&
          (existing.totalDepositedReal || 0) <= 0 &&
          walletCreditAmount > 0;
        welcomeBonus = eligibleForFirstBonus
          ? Math.min(WELCOME_BONUS_MAX_KES, Number(walletCreditAmount.toFixed(2)))
          : 0;
        entry.bonusAwarded = welcomeBonus;

        updated = applyServerWalletChange({
          uid: entry.uid,
          delta: walletCreditAmount,
          kind: 'real',
          label: `Deposit ${entry.receiptNumber || entry.reference} (${entry.provider.toUpperCase()})`,
          opId: `srv_dep_${entry.reference}`,
          status: 'synced',
          isDeposit: true,
          paymentRef: entry.reference,
          skipDurableStep: true,
        });

        if (welcomeBonus > 0) {
          updated = applyServerWalletChange({
            uid: entry.uid,
            delta: welcomeBonus,
            kind: 'real',
            label: `100% First-Time Real Bonus (Play KES ${WELCOME_BONUS_CASINO_WAGER_KES.toLocaleString()} Casino to Withdraw)`,
            opId: `srv_wbon_${entry.reference}`,
            status: 'synced',
            isBonus: true,
            welcomeBonusGrant: {
              amount: welcomeBonus,
              wagerRequired: WELCOME_BONUS_CASINO_WAGER_KES,
            },
            paymentRef: `wbon_${entry.reference}`,
            skipDurableStep: true,
          });
        }

        entry.creditedOnServer = true;
        entry.walletCreditStatus = 'credited';
        entry.walletCreditError = undefined;
        newlyCredited = true;
      } else if (!usedDurablePrimary && !durableAlreadyFinalized) {
        entry.creditedOnServer = true;
      }

      if (newlyCredited) {
        broadcastRealtimeEvent('walletUpdate', {
          uid: entry.uid,
          balance: updated.balance,
          realBalance: updated.realBalance,
          fakeBalance: updated.fakeBalance,
          welcomeBonus: buildWelcomeBonusSummary(updated),
          updatedAtMs: updated.updatedAtMs,
          depositConfirmed: true,
          amount: walletCreditAmount,
          bonusAwarded: welcomeBonus,
          currency: entry.currency || 'KES',
          reference: entry.reference,
          receiptNumber: entry.receiptNumber,
        });
        // Trigger verified deposit push notification immediately (idempotent on reference)
        void sendVerifiedDepositNotification({
          uid: entry.uid,
          reference: entry.reference,
          amount: walletCreditAmount,
          currency: entry.currency || 'KES',
          receiptNumber: entry.receiptNumber,
        }).catch(() => {});
        // Trigger Auto SMS receipt if enabled permanently in Admin settings
        if (smsConfigStore.autoSmsEnabled && smsConfigStore.smsOnDeposit && entry.phone) {
          void sendConfiguredSms(
            entry.phone,
            `SwariBet: Deposit confirmed! ${entry.currency || 'KES'} ${walletCreditAmount.toLocaleString()}${welcomeBonus > 0 ? ` + ${entry.currency || 'KES'} ${welcomeBonus.toLocaleString()} 1st-Time Bonus` : ''} credited (Ref ${entry.receiptNumber || entry.reference}).`
          ).catch(() => {});
        }
      }

      // CRITICAL: Write ONLY the immutable transaction receipt and paymentLedger doc here —
      // NEVER add params.amount on top of users/{uid}.balance (durableWallet / mirror owns balance!).
      const providerMode =
        entry.provider === 'sasapay'
          ? 'sasapay-live'
          : entry.provider === 'paystack'
          ? 'paystack-live'
          : entry.provider === 'daraja'
          ? 'daraja-live'
          : entry.provider === 'astropay'
          ? 'astropay-live'
          : 'custom-live';
      try {
        const { creditedCount, lastError } = await creditDepositTransactionAdmin({
          uid: entry.uid,
          reference: entry.reference,
          receiptNumber: entry.receiptNumber,
          amount: walletCreditAmount,
          currency: entry.currency || 'KES',
          countryCode: entry.countryCode || 'KE',
          phone: entry.phone,
          providerMode,
          checkoutRequestId: entry.providerRef || entry.reference,
          recordTransactionOnly: true,
        });
        if (creditedCount > 0 || usedDurablePrimary) {
          entry.appliedToFirestore = true;
          entry.walletCreditStatus = 'credited';
          entry.walletCreditError = undefined;
        } else {
          entry.appliedToFirestore = false;
          entry.walletCreditStatus = 'credited';
          entry.walletCreditError =
            lastError || 'Firestore backup pending — server wallet credited; will retry automatically.';
        }
      } catch (err) {
        if (!usedDurablePrimary) {
          entry.appliedToFirestore = false;
          entry.walletCreditError =
            err instanceof Error ? err.message : 'Firestore deposit backup failed; will retry.';
        }
      } finally {
        entry.updatedAt = Date.now();
        persistPaymentLedgerSync();
      }
    };

    const p = runCredit()
      .catch((err) => {
        if (!entry.creditedOnServer) {
          entry.walletCreditStatus = 'failed';
          entry.walletCreditError = err instanceof Error ? err.message : String(err);
          entry.updatedAt = Date.now();
          persistPaymentLedgerSync();
        }
        console.error(
          `[deposit-credit] failed ref=${entry.reference}:`,
          err instanceof Error ? err.message : String(err)
        );
      })
      .finally(() => {
        inFlightDepositCredits.delete(entry.reference);
        inFlightDepositPromises.delete(entry.reference);
      });
    inFlightDepositPromises.set(entry.reference, p);
  };

  app.post('/api/player/sync', requireFirebaseAuth, async (req, res) => {
    const authUser = (
      req as express.Request & { authUser: { uid: string; email?: string; name?: string } }
    ).authUser;
    if (isServerAdminEmail(authUser.email)) {
      res.json({ ok: true });
      return;
    }

    const rawRecent = Array.isArray(req.body?.recentBets) ? req.body.recentBets : [];
    const recentBets = rawRecent.slice(0, 6).map((b: Record<string, unknown>) => ({
      ticketCode: String(b.ticketCode || '').slice(0, 24),
      type: String(b.type || 'single').slice(0, 16),
      stake: Math.max(0, Number(b.stake) || 0),
      potentialWin: Math.max(0, Number(b.potentialWin) || 0),
      status: String(b.status || 'open').slice(0, 16),
      placedAt: String(b.placedAt || '').slice(0, 40),
    }));

    // Always hydrate from authoritative primary Firestore before storing player monitor snapshot
    const existingWallet = await hydrateServerWalletFromFirestoreIfUninitialized(authUser.uid);
    let hasUnappliedServerDeposit = false;
    for (const dep of paymentLedger.values()) {
      if (dep?.uid === authUser.uid && dep.type === 'deposit' && dep.status === 'completed' && !dep.appliedToFirestore) {
        hasUnappliedServerDeposit = true;
        break;
      }
    }
    const serverWalletIsAuthoritative = Boolean(
      existingWallet &&
        (hasUnappliedServerDeposit ||
          hasRecordedWalletActivity(existingWallet))
    );
    // CRITICAL: NEVER accept browser-supplied balance or totalDeposited on sync!
    // Unfunded accounts are strictly KES 0.00 until a verified deposit completes.
    const effectiveBalance =
      serverWalletIsAuthoritative && existingWallet ? existingWallet.balance : 0;
    const effectiveFake =
      serverWalletIsAuthoritative && existingWallet ? existingWallet.fakeBalance : 0;
    const effectiveReal = Math.max(0, Number((effectiveBalance - effectiveFake).toFixed(2)));

    const prevMon = playersMonitorStore.get(authUser.uid);
    const entry: PlayerMonitorEntry = {
      uid: authUser.uid,
      displayName: String(req.body?.displayName || authUser.name || prevMon?.displayName || 'SwariBet Player')
        .trim()
        .slice(0, 60),
      email: authUser.email || prevMon?.email,
      phoneNumber: String(req.body?.phoneNumber || prevMon?.phoneNumber || '').trim().slice(0, 20),
      balance: effectiveBalance,
      realBalance: effectiveReal,
      fakeBalance: effectiveFake,
      openBetsCount: Math.max(0, Math.round(Number(req.body?.openBetsCount) || 0)),
      totalBetsCount: Math.max(0, Math.round(Number(req.body?.totalBetsCount) || 0)),
      totalStaked: Math.max(0, Number(req.body?.totalStaked) || 0),
      totalDeposited: existingWallet?.totalDepositedReal || 0,
      totalWithdrawn: existingWallet?.totalWithdrawnReal || 0,
      recentBets,
      updatedAtIso: new Date().toISOString(),
    };

    playersMonitorStore.set(authUser.uid, entry);
    persistPlayersMonitorSync();

    // Track first-seen timestamp & trigger New Client Welcome Push + Gmail once
    const isFirstSeen = !aiAutomationState.firstSeenClientMs[authUser.uid];
    if (isFirstSeen) {
      aiAutomationState.firstSeenClientMs[authUser.uid] = Date.now();
      persistAiAutomationSync();
    }
    if (!prevMon && !aiAutomationState.welcomedClientUids[authUser.uid] && aiAutomationState.enabled) {
      aiAutomationState.welcomedClientUids[authUser.uid] = new Date().toISOString();
      persistAiAutomationSync();
      const firstName = entry.displayName ? entry.displayName.split(' ')[0] : 'Champion';
      if (aiAutomationState.gmailEnabled && isDeliverablePlayerEmail(authUser.email) && getGmailConfigStatus().configured) {
        void sendSwariBetEmail({
          to: authUser.email!,
          subject: 'Welcome to SwariBet — Tonight’s Live Highlights Await!',
          headline: `Welcome to SwariBet, ${firstName}!`,
          body: `Your SwariBet account is live. Explore tonight's Premier League, EFL, and European football highlights with real-time EAT odds, play Aviator & instant crash games, and enjoy fast M-Pesa deposits & payouts.`,
          ctaLabel: 'Explore Tonight’s Games',
          ctaUrl: '/',
          badge: 'WELCOME TO SWARIBET',
        })
          .then((emRes) => {
            recordAiAutomationLog({
              mode: 'welcome_client',
              status: emRes.sent ? 'ok' : 'partial',
              postTitle: `New Client Welcome: ${entry.displayName}`,
              pushTitle: 'Welcome to SwariBet',
              pushSent: 0,
              pushFailed: 0,
              emailSent: emRes.sent ? 1 : 0,
              emailFailed: emRes.sent ? 0 : 1,
              note: emRes.sent ? `Welcome Gmail sent to ${authUser.email}` : emRes.error || 'Welcome email skipped',
              actor: 'system:new-client-welcome',
            });
          })
          .catch(() => {});
      }
    }

    if (!existingWallet) {
      playersWalletStore.set(
        authUser.uid,
        normalizeServerWalletRecord({
          uid: authUser.uid,
          balance: effectiveBalance,
          fakeBalance: effectiveFake,
          totalDepositedReal: entry.totalDeposited,
          totalWithdrawnReal: entry.totalWithdrawn,
          updatedAtMs: Date.now(),
        })
      );
      persistPlayersWalletSync();
    }
    res.json({ ok: true });
  });

  app.get('/api/admin/players', requireFirebaseAuth, requireAdminAuth, async (_req, res) => {
    const mergedMap = new Map<string, PlayerMonitorEntry>();

    // Aggregate completed real deposits/withdrawals from server payment ledger
    // CRITICAL: deduplicate by canonical entry.reference because paymentLedger stores
    // multiple alias keys (providerRef, merchantTransactionRef, receiptNumber) per transaction.
    const ledgerDeposits = new Map<string, number>();
    const ledgerWithdrawals = new Map<string, number>();
    const seenLedgerRefs = new Set<string>();
    for (const dep of paymentLedger.values()) {
      if (!dep?.uid || !dep?.reference || dep.status !== 'completed') continue;
      if (seenLedgerRefs.has(dep.reference)) continue;
      seenLedgerRefs.add(dep.reference);
      const effectiveAmt =
        dep.type === 'deposit' && dep.creditedAmount !== undefined && Number.isFinite(dep.creditedAmount)
          ? Number(dep.creditedAmount)
          : Number(dep.amount || 0);
      if (dep.type === 'deposit') {
        ledgerDeposits.set(dep.uid, Number(((ledgerDeposits.get(dep.uid) || 0) + effectiveAmt).toFixed(2)));
      } else if (dep.type === 'withdraw') {
        ledgerWithdrawals.set(dep.uid, Number(((ledgerWithdrawals.get(dep.uid) || 0) + effectiveAmt).toFixed(2)));
      }
    }

    const toIsoSafe = (val: unknown): string => {
      if (typeof val === 'string' && val.trim()) {
        const ms = Date.parse(val);
        return Number.isFinite(ms) ? new Date(ms).toISOString() : '';
      }
      if (val && typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
        try {
          return (val as { toDate: () => Date }).toDate().toISOString();
        } catch {
          return '';
        }
      }
      if (typeof val === 'number' && Number.isFinite(val)) {
        return new Date(val).toISOString();
      }
      return '';
    };

    const mergePlayer = (incoming: Partial<PlayerMonitorEntry> & { uid: string }) => {
      const uid = String(incoming.uid || '').trim();
      if (!uid) return;
      const prev = mergedMap.get(uid);
      const prevMs = Date.parse(prev?.updatedAtIso || '1970-01-01');
      const incMs = Date.parse(incoming.updatedAtIso || '1970-01-01');
      const incomingHasBalance = incoming.balance !== undefined;
      const incomingIsNewer = incMs > prevMs;
      // KSh 0.00 is a valid authoritative balance whenever prevMs > 0!
      const prevIsEmpty = !prev || prevMs <= 0;

      const chosenBal =
        incomingHasBalance && (incomingIsNewer || prevIsEmpty)
          ? Number(incoming.balance) || 0
          : Number(prev?.balance ?? incoming.balance ?? 0) || 0;
      const balance = Math.max(0, Number(chosenBal.toFixed(2)));
      const chosenFake =
        incomingHasBalance && (incomingIsNewer || prevIsEmpty)
          ? Number(incoming.fakeBalance ?? prev?.fakeBalance ?? 0) || 0
          : Number(prev?.fakeBalance ?? incoming.fakeBalance ?? 0) || 0;
      const fakeBalance = Math.max(0, Math.min(balance, Number(chosenFake.toFixed(2))));
      const realBalance = Math.max(0, Number((balance - fakeBalance).toFixed(2)));
      const updatedAtIso =
        incomingIsNewer ? incoming.updatedAtIso || new Date().toISOString() : prev?.updatedAtIso || new Date().toISOString();
      const incomingName = String(incoming.displayName || '').trim();
      const displayName =
        incomingName && incomingName !== 'SwariBet Player'
          ? incomingName
          : prev?.displayName || incomingName || 'SwariBet Player';
      const ledgerDep = ledgerDeposits.get(uid) || 0;
      const ledgerWdr = ledgerWithdrawals.get(uid) || 0;
      mergedMap.set(uid, {
        uid,
        displayName,
        email: incoming.email || prev?.email,
        phoneNumber: incoming.phoneNumber || prev?.phoneNumber || '',
        balance,
        realBalance,
        fakeBalance,
        openBetsCount: Math.max(prev?.openBetsCount || 0, Number(incoming.openBetsCount) || 0),
        totalBetsCount: Math.max(prev?.totalBetsCount || 0, Number(incoming.totalBetsCount) || 0),
        totalStaked: Math.max(prev?.totalStaked || 0, Number(incoming.totalStaked) || 0),
        totalDeposited:
          ledgerDep > 0
            ? Math.max(ledgerDep, Number(incoming.totalDeposited) || 0, prev?.totalDeposited || 0)
            : Math.max(prev?.totalDeposited || 0, Number(incoming.totalDeposited) || 0),
        totalWithdrawn:
          ledgerWdr > 0
            ? Math.max(ledgerWdr, Number(incoming.totalWithdrawn) || 0, prev?.totalWithdrawn || 0)
            : Math.max(prev?.totalWithdrawn || 0, Number(incoming.totalWithdrawn) || 0),
        recentBets:
          Array.isArray(incoming.recentBets) && incoming.recentBets.length > 0
            ? incoming.recentBets
            : prev?.recentBets || [],
        updatedAtIso,
      });
    };

    // 1) In-memory + local monitor store
    const localMonitorCount = playersMonitorStore.size;
    for (const p of playersMonitorStore.values()) {
      mergePlayer(p);
    }

    // 2) Firestore Admin: scan ALL configured databases (primary swaribet + secondary backup)
    let firestoreUsersCount = 0;
    let firestoreSummariesCount = 0;
    let authUsersCount = 0;
    try {
      await getPrimaryAdminDb();
      const dbEntries = getAdminDbEntries();
      const seenUserIds = new Set<string>();
      const seenSummaryIds = new Set<string>();
      for (const entry of dbEntries) {
        const [summarySnap, usersSnap] = await Promise.allSettled([
          entry.db.collection('playerSummaries').limit(500).get(),
          entry.db.collection('users').limit(500).get(),
        ]);
        if (summarySnap.status === 'fulfilled') {
          for (const docSnap of summarySnap.value.docs) {
            const d = docSnap.data() as Record<string, unknown>;
            const uid = String(d.uid || docSnap.id);
            seenSummaryIds.add(uid);
            const depTotal = Number(d.totalDeposited) || 0;
            const backed = depTotal > 0 || (ledgerDeposits.get(uid) || 0) > 0;
            const bal = backed ? Number(d.balance) || 0 : 0;
            const fake = backed ? Math.max(0, Math.min(bal, Number(d.fakeBalance) || 0)) : 0;
            mergePlayer({
              uid,
              displayName: String(d.displayName || 'SwariBet Player'),
              phoneNumber: String(d.phoneNumber || ''),
              balance: bal,
              fakeBalance: fake,
              realBalance: backed ? Math.max(0, Number((d.realBalance ?? bal - fake)) || 0) : 0,
              openBetsCount: Number(d.openBetsCount) || 0,
              totalBetsCount: Number(d.totalBetsCount) || 0,
              totalStaked: Number(d.totalStaked) || 0,
              totalDeposited: depTotal,
              totalWithdrawn: Number(d.totalWithdrawn) || 0,
              recentBets: Array.isArray(d.recentBets)
                ? (d.recentBets as PlayerMonitorEntry['recentBets'])
                : [],
              updatedAtIso: toIsoSafe(d.updatedAtIso || d.updatedAt) || new Date(0).toISOString(),
            });
          }
        }
        if (usersSnap.status === 'fulfilled') {
          for (const docSnap of usersSnap.value.docs) {
            const d = docSnap.data() as Record<string, unknown>;
            const uid = String(d.uid || docSnap.id);
            seenUserIds.add(uid);
            const backed = (ledgerDeposits.get(uid) || 0) > 0 || (playersWalletStore.get(uid)?.totalDepositedReal || 0) > 0 || hasPositiveAdminAdjustment(playersWalletStore.get(uid));
            const bal = backed ? Number(d.balance) || 0 : 0;
            const fake = backed ? Math.max(0, Math.min(bal, Number(d.fakeBalance) || 0)) : 0;
            mergePlayer({
              uid,
              displayName: String(d.displayName || 'SwariBet Player'),
              email: d.email ? String(d.email) : undefined,
              phoneNumber: String(d.phoneNumber || ''),
              balance: bal,
              fakeBalance: fake,
              realBalance: backed ? Math.max(0, Number((d.realBalance ?? bal - fake)) || 0) : 0,
              updatedAtIso: toIsoSafe(d.updatedAt || d.createdAt) || new Date(0).toISOString(),
            });
          }
        }
      }
      firestoreUsersCount = seenUserIds.size;
      firestoreSummariesCount = seenSummaryIds.size;
    } catch {
      // Non-fatal fallback to local stores
    }

    // 3) Firebase Admin Auth users (best-effort so users without a Firestore doc still appear)
    try {
      const adminApp = await getPrimaryAdminApp();
      if (adminApp) {
        const { getAuth } = await import('firebase-admin/auth');
        const listRes = await getAuth(adminApp).listUsers(1000);
        authUsersCount = listRes.users.length;
        for (const u of listRes.users) {
          if (isServerAdminEmail(u.email)) continue;
          const syntheticPhone = u.email?.endsWith('@phone.swaribet.ke')
            ? u.email.replace('@phone.swaribet.ke', '')
            : '';
          mergePlayer({
            uid: u.uid,
            displayName: u.displayName || (syntheticPhone ? `Player ${syntheticPhone.slice(-4)}` : 'SwariBet Player'),
            email: u.email || undefined,
            phoneNumber: u.phoneNumber || syntheticPhone || '',
            updatedAtIso:
              toIsoSafe(u.metadata?.lastSignInTime || u.metadata?.creationTime) ||
              new Date(0).toISOString(),
          });
        }
      }
    } catch {
      // Optional if Auth Admin scope is unavailable
    }

    // 4) Authoritative server wallet ledger overrides stale Firestore balances whenever it has recorded activity
    // (including when the player spent all funds down to KSh 0.00!).
    for (const w of playersWalletStore.values()) {
      const hasWalletActivity = hasRecordedWalletActivity(w) || w.updatedAtMs > 0;
      const prev = mergedMap.get(w.uid);
      if (prev) {
        const useWalletBalances = hasWalletActivity || prev.balance === 0;
        mergedMap.set(w.uid, {
          ...prev,
          balance: useWalletBalances ? w.balance : prev.balance,
          realBalance: useWalletBalances ? w.realBalance : prev.realBalance,
          fakeBalance: useWalletBalances ? w.fakeBalance : prev.fakeBalance,
          totalDeposited: Math.max(prev.totalDeposited || 0, w.totalDepositedReal || 0, ledgerDeposits.get(w.uid) || 0),
          totalWithdrawn: Math.max(prev.totalWithdrawn || 0, w.totalWithdrawnReal || 0, ledgerWithdrawals.get(w.uid) || 0),
          updatedAtIso:
            useWalletBalances
              ? new Date(Math.max(w.updatedAtMs || 0, Date.parse(prev.updatedAtIso || '1970-01-01') || 0) || Date.now()).toISOString()
              : prev.updatedAtIso,
        });
      } else {
        mergedMap.set(w.uid, {
          uid: w.uid,
          displayName: 'SwariBet Player',
          phoneNumber: '',
          balance: w.balance,
          realBalance: w.realBalance,
          fakeBalance: w.fakeBalance,
          openBetsCount: 0,
          totalBetsCount: 0,
          totalStaked: 0,
          totalDeposited: Math.max(w.totalDepositedReal || 0, ledgerDeposits.get(w.uid) || 0),
          totalWithdrawn: Math.max(w.totalWithdrawnReal || 0, ledgerWithdrawals.get(w.uid) || 0),
          recentBets: [],
          updatedAtIso: new Date(w.updatedAtMs || Date.now()).toISOString(),
        });
      }
    }

    const players = Array.from(mergedMap.values())
      .filter((p) => !isServerAdminEmail(p.email))
      .sort((a, b) => (b.updatedAtIso || '').localeCompare(a.updatedAtIso || ''));

    // Keep in-memory monitor cache aligned with authoritative merged players
    for (const p of players) {
      if (p.uid && !isServerAdminEmail(p.email)) {
        playersMonitorStore.set(p.uid, p);
      }
    }

    res.json({
      ok: true,
      count: players.length,
      totalBalances: Number(players.reduce((acc, p) => acc + p.balance, 0).toFixed(2)),
      totalRealBalances: Number(players.reduce((acc, p) => acc + (p.realBalance ?? p.balance), 0).toFixed(2)),
      totalFakeBalances: Number(players.reduce((acc, p) => acc + (p.fakeBalance ?? 0), 0).toFixed(2)),
      totalDeposited: Number(players.reduce((acc, p) => acc + (p.totalDeposited || 0), 0).toFixed(2)),
      totalWithdrawn: Number(players.reduce((acc, p) => acc + (p.totalWithdrawn || 0), 0).toFixed(2)),
      totalOpenBets: players.reduce((acc, p) => acc + p.openBetsCount, 0),
      sources: {
        firestoreUsers: firestoreUsersCount,
        firestoreSummaries: firestoreSummariesCount,
        authUsers: authUsersCount,
        localMonitor: localMonitorCount,
        credentialSource: getPrimaryCredentialSource(),
      },
      players,
    });
  });

  app.get('/api/player/wallet', requireFirebaseAuth, (req, res) => {
    const authUser = (
      req as express.Request & { authUser: { uid: string } }
    ).authUser;
    const rec = playersWalletStore.get(authUser.uid) || null;
    res.json({
      ok: true,
      wallet: rec,
      welcomeBonus: buildWelcomeBonusSummary(rec),
    });
  });

  app.get('/api/player/wallet/reconcile', requireFirebaseAuth, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const authUser = (req as express.Request & { authUser: { uid: string } }).authUser;
    // Retry any completed deposit for this user that has not yet been credited on the server
    // before reading the durable balance so confirmed deposits never get stuck invisible.
    const uncreditedSeen = new Set<string>();
    const pendingRetryPromises: Promise<void>[] = [];
    for (const entry of paymentLedger.values()) {
      if (
        !entry?.reference ||
        uncreditedSeen.has(entry.reference) ||
        entry.uid !== authUser.uid ||
        entry.type !== 'deposit' ||
        entry.status !== 'completed' ||
        (entry.creditedOnServer && entry.walletCreditStatus === 'credited')
      ) {
        continue;
      }
      uncreditedSeen.add(entry.reference);
      onPaymentEntryFinalized?.(entry);
      const retryP = inFlightDepositPromises.get(entry.reference);
      if (retryP) pendingRetryPromises.push(retryP);
    }
    if (pendingRetryPromises.length > 0) {
      await Promise.allSettled(pendingRetryPromises);
    }
    // Always wait for any in-flight durable bet/win/withdrawal write to commit before reading balance
    // so refreshing immediately after winning, losing, or withdrawing NEVER shows a stale balance!
    const pendingDurableChain = durableWalletStepChains.get(authUser.uid);
    if (pendingDurableChain) {
      await pendingDurableChain.catch(() => {});
    }
    let wallet = await hydrateServerWalletFromFirestoreIfUninitialized(authUser.uid);
    let authoritative = true;

    // If primary Firestore durable wallet has history (including KSh 0.00 or KSh 40.00), verify deposit backing & return exact DB state
    try {
      const primaryReady = await durableWallet.isAvailable();
      if (primaryReady) {
        const acctRes = await durableWallet.getAccount(authUser.uid);
        if (acctRes.ok && acctRes.account && acctRes.account.accountVersion > 0) {
          const acct = acctRes.account;
          const dbTotal = Number((centsToMajor(acct.availableBalance) + centsToMajor(acct.fakeBalance)).toFixed(2));
          const dbFake = centsToMajor(acct.fakeBalance);
          const dbUpdatedMs = Date.parse(acct.updatedAt || '') || 0;
          const ledRes = await durableWallet.listLedger(authUser.uid, 40).catch(() => null);
          const rawEntries = ledRes?.ok && Array.isArray(ledRes.entries) ? ledRes.entries : [];
          const hasExplicitDbCredit = rawEntries.some(
            (e) =>
              e.status === 'completed' &&
              (e.type === 'deposit' ||
                (e.type === 'admin_adjustment' &&
                  e.direction === 'credit' &&
                  e.actor !== 'system:firestore_hydration' &&
                  e.actor !== 'system:migration'))
          );
          const backed =
            acct.totalDeposits > 0 ||
            hasVerifiedCompletedDeposit(authUser.uid) ||
            hasExplicitDbCredit ||
            hasPositiveAdminAdjustment(wallet);

          if (!backed && (dbTotal > 0 || dbFake > 0 || acct.welcomeBonusClaimed)) {
            const z = await resetAccountToZero(authUser.uid, {
              reason: 'Enforce KES 0.00 balance until verified deposit is completed',
              actor: 'system:unfunded_reconcile',
              durableAccount: acct,
              broadcast: false,
            });
            wallet = z.wallet;
          } else if (dbUpdatedMs >= (wallet.updatedAtMs || 0) || dbTotal !== wallet.balance || !hasRecordedWalletActivity(wallet)) {
            let dbLedger = wallet.ledger;
            if (rawEntries.length > 0 && (dbLedger.length === 0 || dbTotal !== wallet.balance)) {
              dbLedger = mapDurableLedgerToUiItems(rawEntries);
            }
            wallet = normalizeServerWalletRecord({
              ...wallet,
              uid: authUser.uid,
              balance: dbTotal,
              fakeBalance: dbFake,
              totalDepositedReal: Math.max(wallet.totalDepositedReal || 0, centsToMajor(acct.totalDeposits)),
              totalWithdrawnReal: Math.max(wallet.totalWithdrawnReal || 0, centsToMajor(acct.totalWithdrawals)),
              welcomeBonusClaimed: Boolean(wallet.welcomeBonusClaimed || acct.welcomeBonusClaimed),
              welcomeBonusAmount: Math.max(
                wallet.welcomeBonusAmount || 0,
                centsToMajor(acct.welcomeBonusAmountCents || 0)
              ),
              casinoWagerProgress: Math.max(
                wallet.casinoWagerProgress || 0,
                centsToMajor(acct.casinoWagerProgressCents || 0)
              ),
              casinoWagerRequired: Math.max(
                wallet.casinoWagerRequired || 0,
                centsToMajor(acct.casinoWagerRequiredCents || 0)
              ),
              updatedAtMs: Math.max(wallet.updatedAtMs || 0, dbUpdatedMs),
              ledger: dbLedger,
            });
            playersWalletStore.set(authUser.uid, wallet);
          }
        }
      }
    } catch {
      // Non-fatal fallback to in-memory hydrated record
    }

    if (
      (wallet.balance > 0 || wallet.realBalance > 0 || wallet.fakeBalance > 0) &&
      !isWalletBackedByDepositOrAdmin(authUser.uid, wallet)
    ) {
      const z = await resetAccountToZero(authUser.uid, {
        reason: 'Enforce KES 0.00 balance until verified deposit is completed',
        actor: 'system:unfunded_reconcile',
        broadcast: false,
      });
      wallet = z.wallet;
    }

    const uniqueLedger = new Map<string, PaymentLedgerEntry>();
    const pendingLedger = new Map<string, PaymentLedgerEntry>();
    const recentLedger = new Map<string, PaymentLedgerEntry>();
    const pendingCutoff = Date.now() - 15 * 60_000;
    for (const entry of paymentLedger.values()) {
      if (entry?.uid !== authUser.uid || entry.type !== 'deposit') continue;
      if (!recentLedger.has(entry.reference)) {
        recentLedger.set(entry.reference, entry);
      }
      if (entry.status === 'completed' && !entry.appliedToFirestore) {
        uniqueLedger.set(entry.reference, entry);
      } else if (entry.status === 'pending' && (entry.updatedAt || 0) >= pendingCutoff) {
        pendingLedger.set(entry.reference, entry);
      }
    }

    const recentDeposits = Array.from(recentLedger.values())
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
      .slice(0, 25)
      .map((d) => ({
        reference: d.reference,
        provider: d.provider,
        amount: Number(
          (d.creditedAmount !== undefined && Number.isFinite(d.creditedAmount)
            ? d.creditedAmount
            : d.amount
          ).toFixed(2)
        ),
        bonusAwarded: d.bonusAwarded || 0,
        currency: d.currency,
        countryCode: d.countryCode,
        phone: d.phone,
        receiptNumber: d.receiptNumber,
        status: d.status,
        resultDesc: d.resultDesc,
        updatedAt: d.updatedAt,
      }));

    // CRITICAL: Never send already-credited deposits to the browser to be added onto users/{uid}.balance again!
    // And always normalize amount to net creditedAmount (never gross pre-fee chargeAmount).
    const unappliedDeposits = authoritative
      ? []
      : Array.from(uniqueLedger.values())
          .filter((d) => !d.creditedOnServer)
          .map((d) => ({
            ...d,
            amount: Number(
              (d.creditedAmount !== undefined && Number.isFinite(d.creditedAmount)
                ? d.creditedAmount
                : d.amount
              ).toFixed(2)
            ),
          }));

    const unappliedAdjustments = wallet.adminAdjustments.filter((a) => !a.appliedToFirestore);
    res.json({
      ok: true,
      authoritative,
      wallet,
      welcomeBonus: buildWelcomeBonusSummary(wallet),
      unappliedDeposits,
      pendingDeposits: Array.from(pendingLedger.values()).map((p) => ({
        reference: p.reference,
        provider: p.provider,
        amount: Number(
          (p.creditedAmount !== undefined && Number.isFinite(p.creditedAmount)
            ? p.creditedAmount
            : p.amount
          ).toFixed(2)
        ),
        currency: p.currency,
        phone: p.phone,
        updatedAt: p.updatedAt,
      })),
      recentDeposits,
      unappliedAdjustments,
    });
  });

  app.post('/api/player/wallet/mark-reconciled', requireFirebaseAuth, (req, res) => {
    const authUser = (req as express.Request & { authUser: { uid: string } }).authUser;
    const paymentRefs = Array.isArray(req.body?.paymentRefs)
      ? req.body.paymentRefs.map((s: unknown) => String(s || '').trim()).filter(Boolean)
      : [];
    const adjustmentIds = Array.isArray(req.body?.adjustmentIds)
      ? req.body.adjustmentIds.map((s: unknown) => String(s || '').trim()).filter(Boolean)
      : [];

    let ledgerChanged = false;
    for (const ref of paymentRefs) {
      const entry = paymentLedger.get(ref);
      if (entry && entry.uid === authUser.uid) {
        entry.appliedToFirestore = true;
        entry.creditedOnServer = true;
        ledgerChanged = true;
      }
    }
    if (ledgerChanged) persistPaymentLedgerSync();

    const wallet = playersWalletStore.get(authUser.uid);
    if (wallet && adjustmentIds.length > 0) {
      const idSet = new Set(adjustmentIds);
      wallet.adminAdjustments = wallet.adminAdjustments.map((adj) =>
        idSet.has(adj.id) ? { ...adj, appliedToFirestore: true } : adj
      );
      playersWalletStore.set(authUser.uid, wallet);
      persistPlayersWalletSync();
    }

    res.json({ ok: true, wallet: playersWalletStore.get(authUser.uid) || null });
  });

  app.post('/api/player/wallet', requireFirebaseAuth, walletWriteRateLimit, async (req, res) => {
    const authUser = (
      req as express.Request & { authUser: { uid: string } }
    ).authUser;
    const existing = await hydrateServerWalletFromFirestoreIfUninitialized(authUser.uid);

    const op = req.body?.op as Partial<PlayerWalletLedgerItem> | undefined;
    const isDepositOp = Boolean(req.body?.isDeposit);
    const paymentRef = typeof req.body?.paymentRef === 'string' ? req.body.paymentRef.trim() : undefined;

    if (op && typeof op.id === 'string' && op.id.trim()) {
      const opId = op.id.trim().slice(0, 80);
      // Browser clients may NEVER self-credit deposits. Deposits credit strictly after provider webhook/verification.
      if (isDepositOp) {
        if (paymentRef && existing.creditedPaymentRefs.includes(paymentRef)) {
          res.json({ ok: true, wallet: existing });
          return;
        }
        res.status(403).json({
          ok: false,
          error: 'Deposits are credited strictly after verified payment provider confirmation.',
          wallet: existing,
        });
        return;
      }

      if (!existing.appliedOpIds.includes(opId)) {
        const rawDelta = Number(op.delta);
        if (!Number.isFinite(rawDelta) || Math.abs(rawDelta) > 50_000_000) {
          res.status(400).json({ ok: false, error: 'Invalid wallet operation amount.', wallet: existing });
          return;
        }
        const deltaCents = toMinorUnits(rawDelta);
        if (deltaCents === 0) {
          res.json({ ok: true, wallet: existing });
          return;
        }
        const kind: 'real' | 'fake' | 'wager' =
          req.body?.kind === 'fake'
            ? 'fake'
            : req.body?.kind === 'real'
            ? 'real'
            : 'wager';

        // Never allow browser to invent real cash directly outside verified deposit/settlement flows
        if (kind === 'real' && deltaCents > 0) {
          res.status(403).json({
            ok: false,
            error: 'Unverified direct wallet credits are not permitted.',
            wallet: existing,
          });
          return;
        }

        // Strict zero-balance / insufficient funds protection in integer minor units
        if (deltaCents < 0) {
          const stakeCents = Math.abs(deltaCents);
          const availCents =
            kind === 'fake'
              ? toMinorUnits(existing.fakeBalance)
              : kind === 'real'
              ? toMinorUnits(existing.realBalance)
              : toMinorUnits(existing.balance);
          if (availCents < stakeCents) {
            res.status(400).json({
              ok: false,
              code: 'insufficient_balance',
              error: `Insufficient balance. Available KSh ${fromMinorUnits(availCents).toFixed(2)}.`,
              wallet: existing,
            });
            return;
          }
        }

        const isCasinoWager = Boolean(req.body?.isCasinoWager) && deltaCents < 0;
        const labelStr = String(op.label || 'Game Action');
        const isCasinoCancelRefund =
          Boolean(req.body?.isCasinoCancelRefund) &&
          deltaCents > 0 &&
          /Bet Cancelled/i.test(labelStr);

        const commitRes = await commitServerWalletChangeDurable({
          uid: authUser.uid,
          delta: fromMinorUnits(deltaCents),
          kind,
          label: labelStr,
          opId,
          isCasinoWager,
          isCasinoCancelRefund,
          paymentRef,
        });
        if (!commitRes.ok) {
          res.status(400).json({
            ok: false,
            code: commitRes.code || 'insufficient_balance',
            error: commitRes.error || 'Insufficient balance.',
            wallet: commitRes.wallet,
          });
          return;
        }
        res.json({
          ok: true,
          wallet: commitRes.wallet,
          welcomeBonus: buildWelcomeBonusSummary(commitRes.wallet),
        });
        return;
      } else if (op.status === 'synced') {
        existing.ledger = existing.ledger.map((x) =>
          x.id === opId ? { ...x, status: 'synced' } : x
        );
        playersWalletStore.set(authUser.uid, existing);
        persistPlayersWalletSync();
        res.json({
          ok: true,
          wallet: existing,
          welcomeBonus: buildWelcomeBonusSummary(existing),
        });
        return;
      }
    }

    // Never trust arbitrary raw balance values submitted by the browser without an operation.
    res.json({
      ok: true,
      wallet: existing,
      welcomeBonus: buildWelcomeBonusSummary(existing),
    });
  });

  // Record a zero-delta losing bet settlement in the immutable ledger (stake was already deducted at bet placement)
  app.post('/api/player/wallet/loss-settlement', requireFirebaseAuth, async (req, res) => {
    const authUser = (req as express.Request & { authUser: { uid: string } }).authUser;
    const stake = Number(req.body?.stake);
    const betId = String(req.body?.betId || '').trim().slice(0, 120);
    const reason = String(req.body?.reason || 'Game round lost — stake remains deducted').trim().slice(0, 160);
    if (!betId || !Number.isFinite(stake) || stake <= 0 || stake > 50_000_000) {
      res.status(400).json({ ok: false, error: 'Invalid loss settlement payload.' });
      return;
    }
    await hydrateServerWalletFromFirestoreIfUninitialized(authUser.uid);
    const result = await walletLedger.settleBetLoss({
      uid: authUser.uid,
      stake: Number(stake.toFixed(2)),
      betId,
      reason,
      actor: 'system:game_settlement',
    });
    const primaryReady = await durableWallet.isAvailable().catch(() => false);
    if (primaryReady) {
      await runDurableWalletStep(authUser.uid, () =>
        durableWallet.settleBetLoss({
          uid: authUser.uid,
          stakeCents: majorToCentsSafe(Number(stake.toFixed(2))),
          betId,
          description: reason,
          actor: 'system:game_settlement',
        })
      );
    }
    res.json({ ok: result.ok, duplicate: Boolean(result.duplicate) });
  });

  // ---------------------------------------------------------------------------
  // Canonical Unique Phone Registry (1 phone = 1 account, prevents duplicate balances)
  // ---------------------------------------------------------------------------
  interface PhoneRegistryEntry {
    phoneKey: string;
    uid: string;
    registeredAtIso: string;
  }
  const PHONE_REGISTRY_FILE = path.join(DATA_DIR, 'phone_account_registry.json');
  const phoneAccountRegistry = new Map<string, PhoneRegistryEntry>();
  let phoneRegistrySeeded = false;

  function normalizeCanonicalPhoneKey(raw: string): string {
    const digits = String(raw || '').replace(/\D+/g, '');
    if (!digits) return '';
    // Normalize common Kenyan formats (07xx, 01xx, 7xx, 1xx, +2547xx, 25407xx)
    if (digits.startsWith('2540') && digits.length === 13) return `254${digits.slice(4)}`;
    if (digits.startsWith('254') && digits.length === 12) return digits;
    if (digits.startsWith('0') && digits.length === 10 && (digits[1] === '7' || digits[1] === '1')) {
      return `254${digits.slice(1)}`;
    }
    if (digits.length === 9 && (digits[0] === '7' || digits[0] === '1')) {
      return `254${digits}`;
    }
    if (digits.length >= 9 && digits.length <= 15) return digits;
    return '';
  }

  function persistPhoneRegistrySync(): void {
    try {
      if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(
        PHONE_REGISTRY_FILE,
        JSON.stringify(Array.from(phoneAccountRegistry.values()), null, 2),
        'utf8'
      );
    } catch {
      // Best-effort persistence
    }
  }

  function ensurePhoneRegistrySeeded(): void {
    if (phoneRegistrySeeded) return;
    phoneRegistrySeeded = true;
    try {
      if (fs.existsSync(PHONE_REGISTRY_FILE)) {
        const raw = fs.readFileSync(PHONE_REGISTRY_FILE, 'utf8');
        const list = JSON.parse(raw) as PhoneRegistryEntry[];
        if (Array.isArray(list)) {
          for (const item of list) {
            if (item?.phoneKey && item?.uid) {
              phoneAccountRegistry.set(item.phoneKey, item);
            }
          }
        }
      }
    } catch {
      // Ignore corrupt file
    }
    // Backfill from existing monitored players so previously registered numbers are locked immediately
    let changed = false;
    for (const p of playersMonitorStore.values()) {
      const key = normalizeCanonicalPhoneKey(p.phoneNumber || '');
      if (!key || !p.uid) continue;
      const existing = phoneAccountRegistry.get(key);
      if (!existing) {
        phoneAccountRegistry.set(key, {
          phoneKey: key,
          uid: p.uid,
          registeredAtIso: p.updatedAtIso || new Date().toISOString(),
        });
        changed = true;
      }
    }
    if (changed) persistPhoneRegistrySync();
  }

  app.get('/api/auth/check-phone', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    ensurePhoneRegistrySeeded();
    const key = normalizeCanonicalPhoneKey(String(req.query?.phone || ''));
    if (!key) {
      res.json({ ok: true, available: true });
      return;
    }
    const existing = phoneAccountRegistry.get(key);
    res.json({ ok: true, available: !existing });
  });

  app.post('/api/player/account/claim-phone', requireFirebaseAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    ensurePhoneRegistrySeeded();
    const authUser = (
      req as express.Request & { authUser: { uid: string; email?: string } }
    ).authUser;
    const key = normalizeCanonicalPhoneKey(String(req.body?.phone || ''));
    if (!key) {
      res.json({ ok: true, phone: '', wallet: playersWalletStore.get(authUser.uid) || null });
      return;
    }
    const existing = phoneAccountRegistry.get(key);
    if (existing && existing.uid !== authUser.uid) {
      res.status(409).json({
        ok: false,
        code: 'phone_already_registered',
        error:
          'This phone number is already registered to another SwariBet account. Sign in to that existing account so your wallet balance stays together.',
      });
      return;
    }
    if (!existing) {
      phoneAccountRegistry.set(key, {
        phoneKey: key,
        uid: authUser.uid,
        registeredAtIso: new Date().toISOString(),
      });
      persistPhoneRegistrySync();
    }
    const rec = playersMonitorStore.get(authUser.uid);
    if (rec && normalizeCanonicalPhoneKey(rec.phoneNumber || '') !== key) {
      playersMonitorStore.set(authUser.uid, {
        ...rec,
        phoneNumber: `+${key}`,
        updatedAtIso: new Date().toISOString(),
      });
      persistPlayersMonitorSync();
    }
    const wallet = getOrInitServerWallet(authUser.uid);
    res.json({ ok: true, phone: `+${key}`, wallet });
  });

  // ---------------------------------------------------------------------------
  // Single Active Session & Single Active Game Lock (auto-closes older login/game)
  // ---------------------------------------------------------------------------
  const activeAccountSessions = new Map<
    string,
    { sessionId: string; deviceLabel: string; updatedAtMs: number }
  >();
  const activeGameSessions = new Map<
    string,
    { sessionId: string; gameId: string; gameTitle: string; updatedAtMs: number }
  >();

  app.post('/api/player/session/claim', requireFirebaseAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const authUser = (req as express.Request & { authUser: { uid: string } }).authUser;
    const sessionId = String(req.body?.sessionId || '').trim().slice(0, 80);
    const deviceLabel = String(req.body?.deviceLabel || 'Another device').trim().slice(0, 60);
    if (!sessionId || sessionId.length < 8) {
      res.status(400).json({ ok: false, error: 'Invalid sessionId.' });
      return;
    }
    const prev = activeAccountSessions.get(authUser.uid);
    const now = Date.now();
    activeAccountSessions.set(authUser.uid, { sessionId, deviceLabel, updatedAtMs: now });
    if (prev && prev.sessionId !== sessionId) {
      const prevGame = activeGameSessions.get(authUser.uid);
      if (prevGame && prevGame.sessionId === prev.sessionId) {
        activeGameSessions.delete(authUser.uid);
      }
      broadcastRealtimeEvent('sessionConflict', {
        uid: authUser.uid,
        newSessionId: sessionId,
        deviceLabel,
        atMs: now,
      });
    }
    res.json({ ok: true, activeSessionId: sessionId, replacedPrevious: Boolean(prev && prev.sessionId !== sessionId) });
  });

  app.post('/api/player/session/heartbeat', requireFirebaseAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const authUser = (req as express.Request & { authUser: { uid: string } }).authUser;
    const sessionId = String(req.body?.sessionId || '').trim().slice(0, 80);
    const current = activeAccountSessions.get(authUser.uid);
    if (!current) {
      activeAccountSessions.set(authUser.uid, {
        sessionId,
        deviceLabel: 'Current device',
        updatedAtMs: Date.now(),
      });
      res.json({ ok: true, active: true });
      return;
    }
    if (current.sessionId !== sessionId) {
      res.json({ ok: true, active: false, reason: 'other_device', deviceLabel: current.deviceLabel });
      return;
    }
    current.updatedAtMs = Date.now();
    res.json({ ok: true, active: true });
  });

  app.post('/api/player/game/claim', requireFirebaseAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const authUser = (req as express.Request & { authUser: { uid: string } }).authUser;
    const sessionId = String(req.body?.sessionId || '').trim().slice(0, 80);
    const gameId = String(req.body?.gameId || '').trim().slice(0, 80);
    const gameTitle = String(req.body?.gameTitle || 'Game').trim().slice(0, 80);
    if (!sessionId || !gameId) {
      res.status(400).json({ ok: false, error: 'Missing sessionId or gameId.' });
      return;
    }
    const prev = activeGameSessions.get(authUser.uid);
    const now = Date.now();
    activeGameSessions.set(authUser.uid, { sessionId, gameId, gameTitle, updatedAtMs: now });
    if (prev && prev.sessionId !== sessionId) {
      broadcastRealtimeEvent('gameConflict', {
        uid: authUser.uid,
        newSessionId: sessionId,
        gameId,
        gameTitle,
        atMs: now,
      });
    }
    res.json({ ok: true, active: true, replacedPrevious: Boolean(prev && prev.sessionId !== sessionId) });
  });

  app.post('/api/player/game/release', requireFirebaseAuth, (req, res) => {
    const authUser = (req as express.Request & { authUser: { uid: string } }).authUser;
    const sessionId = String(req.body?.sessionId || '').trim().slice(0, 80);
    const current = activeGameSessions.get(authUser.uid);
    if (current && current.sessionId === sessionId) {
      activeGameSessions.delete(authUser.uid);
    }
    res.json({ ok: true });
  });

  // Server-verified bet storage (used when Firestore lags behind verified server wallet or rules block client writes)
  type ServerPlacedBet = {
    id: string;
    ticketCode: string;
    placedAt: string;
    type: 'single' | 'multi' | 'jackpot';
    selections: Array<{
      matchLabel: string;
      marketLabel: string;
      pickLabel: string;
      odds: number;
    }>;
    stake: number;
    totalOdds: number;
    bonusAmount: number;
    potentialWin: number;
    status: 'open' | 'won' | 'lost' | 'cashed_out';
    cashoutValue?: number;
    txId?: string;
    createdAtMs: number;
  };
  const playersBetsFile = path.join(dataDir, 'players_bets.json');
  const playersBetsStore = new Map<string, ServerPlacedBet[]>();
  try {
    if (fs.existsSync(playersBetsFile)) {
      const parsed = JSON.parse(fs.readFileSync(playersBetsFile, 'utf8')) as Record<string, ServerPlacedBet[]>;
      if (parsed && typeof parsed === 'object') {
        for (const [uidKey, list] of Object.entries(parsed)) {
          if (uidKey && Array.isArray(list)) {
            playersBetsStore.set(uidKey, list.slice(0, 50));
          }
        }
      }
    }
  } catch {
    // Ignore unreadable cache
  }
  function persistPlayersBetsSync() {
    try {
      if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
      const entries = Array.from(playersBetsStore.entries()).slice(-500);
      fs.writeFileSync(playersBetsFile, JSON.stringify(Object.fromEntries(entries), null, 2));
    } catch {
      // Non-fatal
    }
  }

  app.get('/api/player/bets', requireFirebaseAuth, (req, res) => {
    const authUser = (req as express.Request & { authUser: { uid: string } }).authUser;
    res.json({ ok: true, bets: playersBetsStore.get(authUser.uid) || [] });
  });

  app.post('/api/bets/place', requireFirebaseAuth, async (req, res) => {
    const authUser = (req as express.Request & { authUser: { uid: string } }).authUser;
    const body = req.body as Record<string, unknown> | undefined;
    const betId = String(body?.betId || '').trim().slice(0, 128);
    const txId = String(body?.txId || '').trim().slice(0, 128);
    const ticketCode = String(body?.ticketCode || '').trim().slice(0, 24);
    const placedAt = String(body?.placedAt || formatNairobiDateTime(Date.now())).trim().slice(0, 40);
    const type = body?.type === 'jackpot' || body?.type === 'multi' ? body.type : 'single';
    const rawSelections = Array.isArray(body?.selections) ? body.selections : [];
    const rawStake = Number(body?.stake);

    if (
      !/^[a-zA-Z0-9_-]{4,128}$/.test(betId) ||
      !/^[a-zA-Z0-9_-]{4,128}$/.test(txId) ||
      ticketCode.length < 4 ||
      rawSelections.length < 1 ||
      rawSelections.length > 25 ||
      !Number.isFinite(rawStake) ||
      rawStake < 10 ||
      rawStake > 50_000_000
    ) {
      res.status(400).json({ ok: false, error: 'Invalid bet details.' });
      return;
    }

    const safeStake = Number(rawStake.toFixed(2));
    const safeSelections = rawSelections.slice(0, 25).map((raw) => {
      const sel = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
      const rawOdd = Number(sel.odds);
      return {
        matchId: typeof sel.matchId === 'string' ? sel.matchId.trim().slice(0, 140) : '',
        matchLabel: (String(sel.matchLabel || 'Match').trim() || 'Match').slice(0, 140),
        marketLabel: (String(sel.marketLabel || '1X2').trim() || '1X2').slice(0, 40),
        pickLabel: (String(sel.pickLabel || 'Selection').trim() || 'Selection').slice(0, 100),
        odds: Number(Math.max(1.0, Math.min(10_000, Number.isFinite(rawOdd) ? rawOdd : 1.0)).toFixed(2)),
      };
    });

    // Server-side market lock verification: reject finished, postponed, cancelled, abandoned, suspended, or started-non-live matches
    for (const sel of safeSelections) {
      if (sel.matchId) {
        const resolved = await resolveFixtureById(sel.matchId).catch(() => null);
        if (resolved?.ok && resolved.match) {
          const lockCheck = isServerMatchClosed(resolved.match);
          if (lockCheck.closed) {
            res.status(400).json({
              ok: false,
              error: `${lockCheck.reason || 'Market closed'} (${sel.matchLabel}).`,
            });
            return;
          }
        }
      }
    }

    const existingWallet = await hydrateServerWalletFromFirestoreIfUninitialized(authUser.uid);
    if (existingWallet.appliedOpIds.includes(txId)) {
      res.json({ ok: true, alreadyApplied: true, wallet: existingWallet });
      return;
    }

    // Strict server balance check in integer cents to prevent floating-point rounding false rejections
    if (Math.round(existingWallet.balance * 100) < Math.round(safeStake * 100)) {
      res.status(400).json({
        ok: false,
        error: 'Insufficient wallet balance.',
        wallet: existingWallet,
      });
      return;
    }

    const computedOdds =
      type === 'jackpot'
        ? 1
        : Number(
            Math.max(
              1,
              Math.min(
                100_000,
                safeSelections.reduce((acc, s) => acc * s.odds, 1)
              )
            ).toFixed(2)
          );
    const rawBonus = Number(body?.bonusAmount);
    const safeBonus = Math.max(0, Math.min(10_000_000, Number.isFinite(rawBonus) ? Math.round(rawBonus) : 0));
    const rawPotentialWin = Number(body?.potentialWin);
    const maxAllowedWin =
      type === 'jackpot'
        ? 50_000_000
        : Math.min(50_000_000, Math.round(safeStake * computedOdds + safeBonus) + 1);
    const safePotentialWin = Math.max(
      10,
      Math.min(
        maxAllowedWin,
        Number.isFinite(rawPotentialWin) ? Math.round(rawPotentialWin) : Math.round(safeStake * computedOdds)
      )
    );

    const betCommit = await commitServerWalletChangeDurable({
      uid: authUser.uid,
      delta: -safeStake,
      kind: 'wager',
      label: String(body?.label || `Bet Ticket ${ticketCode}`).slice(0, 140),
      opId: txId,
    });
    if (!betCommit.ok) {
      res.status(400).json({
        ok: false,
        code: betCommit.code || 'insufficient_balance',
        error: betCommit.error || 'Insufficient wallet balance.',
        wallet: betCommit.wallet,
      });
      return;
    }
    const updatedWallet = betCommit.wallet;

    const betRecord: ServerPlacedBet = {
      id: betId,
      ticketCode,
      placedAt,
      type,
      selections: safeSelections,
      stake: safeStake,
      totalOdds: computedOdds,
      bonusAmount: safeBonus,
      potentialWin: safePotentialWin,
      status: 'open',
      txId,
      createdAtMs: Date.now(),
    };

    const prevBets = playersBetsStore.get(authUser.uid) || [];
    const nextBets = [betRecord, ...prevBets.filter((b) => b.id !== betId)].slice(0, 50);
    playersBetsStore.set(authUser.uid, nextBets);
    persistPlayersBetsSync();

    const mon = playersMonitorStore.get(authUser.uid);
    if (mon && !mon.recentBets.some((b) => b.ticketCode === ticketCode)) {
      mon.openBetsCount = (mon.openBetsCount || 0) + 1;
      mon.totalBetsCount = (mon.totalBetsCount || 0) + 1;
      mon.totalStaked = Number(((mon.totalStaked || 0) + safeStake).toFixed(2));
      mon.recentBets = [
        {
          ticketCode,
          type,
          stake: safeStake,
          potentialWin: safePotentialWin,
          status: 'open',
          placedAt,
        },
        ...mon.recentBets,
      ].slice(0, 6);
      mon.balance = updatedWallet.balance;
      mon.realBalance = updatedWallet.realBalance;
      mon.fakeBalance = updatedWallet.fakeBalance;
      mon.updatedAtIso = new Date().toISOString();
      playersMonitorStore.set(authUser.uid, mon);
      persistPlayersMonitorSync();
    }

    res.json({ ok: true, wallet: updatedWallet, bet: betRecord });
  });

  // ── Crash Free Bets, Free Bet Rain & Live Player Chat ──────────────────────
  type CrashFreeBetVoucher = {
    id: string;
    uid: string;
    amount: number;
    gameId?: string;
    note?: string;
    grantedBy: string;
    source: 'admin' | 'rain';
    rainId?: string;
    createdAtMs: number;
    usedAtMs?: number;
  };
  type CrashRainDrop = {
    id: string;
    amount: number;
    totalSlots: number;
    claimedBy: string[];
    message: string;
    gameId?: string;
    createdBy: string;
    active: boolean;
    createdAtMs: number;
    expiresAtMs: number;
  };
  type CrashChatMessage = {
    id: string;
    uid: string;
    author: string;
    avatarIdx: number;
    text: string;
    kind: 'chat' | 'rain' | 'system';
    rainId?: string;
    createdAtMs: number;
  };

  const crashFreeBetsFile = path.join(dataDir, 'crash_free_bets.json');
  const crashRainFile = path.join(dataDir, 'crash_rain_drops.json');
  const crashChatFile = path.join(dataDir, 'crash_chat.json');

  const crashFreeBetsStore = new Map<string, CrashFreeBetVoucher[]>();
  const crashRainDrops: CrashRainDrop[] = [];
  const crashChatMessages: CrashChatMessage[] = [];
  const crashChatRateLimit = new Map<string, number>();

  try {
    if (fs.existsSync(crashFreeBetsFile)) {
      const parsed = JSON.parse(fs.readFileSync(crashFreeBetsFile, 'utf8')) as Record<string, CrashFreeBetVoucher[]>;
      if (parsed && typeof parsed === 'object') {
        for (const [uidKey, list] of Object.entries(parsed)) {
          if (uidKey && Array.isArray(list)) {
            crashFreeBetsStore.set(uidKey, list.slice(-100));
          }
        }
      }
    }
  } catch {
    // Ignore unreadable cache
  }
  try {
    if (fs.existsSync(crashRainFile)) {
      const parsed = JSON.parse(fs.readFileSync(crashRainFile, 'utf8')) as CrashRainDrop[];
      if (Array.isArray(parsed)) {
        const now = Date.now();
        crashRainDrops.push(
          ...parsed.slice(-50).map((d) => ({
            ...d,
            active: Boolean(d.active) && now < Number(d.expiresAtMs || 0),
          }))
        );
      }
    }
  } catch {
    // Ignore unreadable cache
  }
  try {
    if (fs.existsSync(crashChatFile)) {
      const parsed = JSON.parse(fs.readFileSync(crashChatFile, 'utf8')) as CrashChatMessage[];
      if (Array.isArray(parsed)) {
        crashChatMessages.push(...parsed.slice(-120));
      }
    }
  } catch {
    // Ignore unreadable cache
  }

  function persistCrashFreeBetsSync() {
    try {
      if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
      const entries = Array.from(crashFreeBetsStore.entries()).slice(-1000);
      fs.writeFileSync(crashFreeBetsFile, JSON.stringify(Object.fromEntries(entries), null, 2));
    } catch {
      // Non-fatal
    }
  }
  function persistCrashRainSync() {
    try {
      if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
      fs.writeFileSync(crashRainFile, JSON.stringify(crashRainDrops.slice(-50), null, 2));
    } catch {
      // Non-fatal
    }
  }
  function persistCrashChatSync() {
    try {
      if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
      fs.writeFileSync(crashChatFile, JSON.stringify(crashChatMessages.slice(-120), null, 2));
    } catch {
      // Non-fatal
    }
  }

  function formatRainForClient(drop: CrashRainDrop, viewerUid?: string) {
    const claimedCount = drop.claimedBy.length;
    const remainingSlots = Math.max(0, drop.totalSlots - claimedCount);
    const expired = Date.now() >= drop.expiresAtMs;
    return {
      id: drop.id,
      amount: drop.amount,
      totalSlots: drop.totalSlots,
      claimedCount,
      remainingSlots,
      claimedByMe: Boolean(viewerUid && drop.claimedBy.includes(viewerUid)),
      message: drop.message,
      gameId: drop.gameId || null,
      active: drop.active && !expired && remainingSlots > 0,
      createdAtMs: drop.createdAtMs,
      expiresAtMs: drop.expiresAtMs,
    };
  }

  function maskPlayerAuthor(uid: string, email?: string, requestedName?: string): string {
    const cleanReq = String(requestedName || '')
      .replace(/[\u0000-\u001F\u007F]/g, '')
      .trim()
      .slice(0, 24);
    if (cleanReq && !cleanReq.includes('@')) return cleanReq;
    const mon = playersMonitorStore.get(uid);
    const monName = String(mon?.displayName || '').trim();
    if (monName && !monName.includes('@')) return monName.slice(0, 24);
    const rawEmail = String(email || mon?.email || '').trim();
    if (rawEmail.includes('@')) {
      const prefix = rawEmail.split('@')[0].replace(/[^a-zA-Z0-9_.-]/g, '');
      if (prefix.length >= 3) {
        return `${prefix.slice(0, 3)}***${prefix.slice(-2)}`;
      }
      if (prefix.length > 0) return `${prefix}***`;
    }
    return `swari_${uid.slice(-4)}`;
  }

  function getActiveRainList(viewerUid?: string) {
    const now = Date.now();
    return crashRainDrops
      .filter((d) => d.createdAtMs > now - 24 * 60 * 60 * 1000)
      .slice(-15)
      .reverse()
      .map((d) => formatRainForClient(d, viewerUid));
  }

  app.get('/api/crash/free-bets', requireFirebaseAuth, (req, res) => {
    const authUser = (req as express.Request & { authUser: { uid: string } }).authUser;
    const gameId = typeof req.query.gameId === 'string' ? req.query.gameId.trim() : '';
    const all = crashFreeBetsStore.get(authUser.uid) || [];
    const unused = all.filter(
      (v) => !v.usedAtMs && (!gameId || !v.gameId || v.gameId === gameId)
    );
    res.json({ ok: true, freeBets: unused });
  });

  app.post('/api/crash/free-bets/use', requireFirebaseAuth, (req, res) => {
    const authUser = (req as express.Request & { authUser: { uid: string } }).authUser;
    const voucherId = String(req.body?.voucherId || '').trim();
    const gameId = String(req.body?.gameId || '').trim();
    const list = crashFreeBetsStore.get(authUser.uid) || [];
    const idx = voucherId
      ? list.findIndex((v) => v.id === voucherId && !v.usedAtMs)
      : list.findIndex((v) => !v.usedAtMs && (!gameId || !v.gameId || v.gameId === gameId));
    if (idx === -1) {
      res.status(404).json({ ok: false, error: 'No matching unused free bet available.' });
      return;
    }
    const target = list[idx];
    if (target.gameId && gameId && target.gameId !== gameId) {
      res.status(400).json({ ok: false, error: 'This free bet is restricted to another game.' });
      return;
    }
    target.usedAtMs = Date.now();
    list[idx] = target;
    crashFreeBetsStore.set(authUser.uid, list);
    persistCrashFreeBetsSync();
    broadcastRealtimeEvent('crashFreeBets', { uid: authUser.uid, updatedAtMs: Date.now() });
    res.json({ ok: true, voucher: target });
  });

  app.post('/api/crash/free-bets/refund', requireFirebaseAuth, (req, res) => {
    const authUser = (req as express.Request & { authUser: { uid: string } }).authUser;
    const voucherId = String(req.body?.voucherId || '').trim();
    if (!voucherId) {
      res.status(400).json({ ok: false, error: 'Missing voucherId.' });
      return;
    }
    const list = crashFreeBetsStore.get(authUser.uid) || [];
    const idx = list.findIndex((v) => v.id === voucherId && Boolean(v.usedAtMs));
    if (idx === -1) {
      res.status(404).json({ ok: false, error: 'Voucher not found or not currently used.' });
      return;
    }
    const target = list[idx];
    if (!target.usedAtMs || Date.now() - target.usedAtMs > 120_000) {
      res.status(400).json({ ok: false, error: 'Free bet can no longer be cancelled.' });
      return;
    }
    delete target.usedAtMs;
    list[idx] = target;
    crashFreeBetsStore.set(authUser.uid, list);
    persistCrashFreeBetsSync();
    broadcastRealtimeEvent('crashFreeBets', { uid: authUser.uid, updatedAtMs: Date.now() });
    res.json({ ok: true, voucher: target });
  });

  app.get('/api/crash/rain', async (req, res) => {
    let viewerUid: string | undefined;
    const authHeader = req.headers.authorization || '';
    if (authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice(7).trim();
      const verified = await verifyFirebaseIdToken(token);
      if (verified) viewerUid = verified.uid;
    }
    res.json({ ok: true, rains: getActiveRainList(viewerUid) });
  });

  app.post('/api/crash/rain/:id/claim', requireFirebaseAuth, (req, res) => {
    const authUser = (req as express.Request & { authUser: { uid: string; email?: string } }).authUser;
    const rainId = String(req.params.id || '').trim();
    const drop = crashRainDrops.find((d) => d.id === rainId);
    if (!drop) {
      res.status(404).json({ ok: false, error: 'Rain drop not found.' });
      return;
    }
    if (!drop.active || Date.now() >= drop.expiresAtMs) {
      drop.active = false;
      res.status(400).json({ ok: false, error: 'This rain drop has expired.' });
      return;
    }
    if (drop.claimedBy.includes(authUser.uid)) {
      res.status(409).json({ ok: false, error: 'You already claimed this rain drop.' });
      return;
    }
    if (drop.claimedBy.length >= drop.totalSlots) {
      drop.active = false;
      res.status(409).json({ ok: false, error: 'All free bets from this rain have been claimed.' });
      return;
    }
    drop.claimedBy.push(authUser.uid);
    if (drop.claimedBy.length >= drop.totalSlots) {
      drop.active = false;
    }
    persistCrashRainSync();

    const voucher: CrashFreeBetVoucher = {
      id: `fb_${crypto.randomBytes(6).toString('hex')}`,
      uid: authUser.uid,
      amount: drop.amount,
      ...(drop.gameId ? { gameId: drop.gameId } : {}),
      note: drop.message || 'Free Bet Rain',
      grantedBy: drop.createdBy,
      source: 'rain',
      rainId: drop.id,
      createdAtMs: Date.now(),
    };
    const existing = crashFreeBetsStore.get(authUser.uid) || [];
    crashFreeBetsStore.set(authUser.uid, [...existing.slice(-99), voucher]);
    persistCrashFreeBetsSync();

    const rainDto = formatRainForClient(drop, authUser.uid);
    broadcastRealtimeEvent('crashRain', { rain: formatRainForClient(drop) });
    broadcastRealtimeEvent('crashFreeBets', { uid: authUser.uid, voucher });
    res.json({ ok: true, voucher, rain: rainDto });
  });

  app.get('/api/crash/chat', (_req, res) => {
    res.json({ ok: true, messages: crashChatMessages.slice(-80) });
  });

  app.post('/api/crash/chat', requireFirebaseAuth, (req, res) => {
    const authUser = (req as express.Request & { authUser: { uid: string; email?: string } }).authUser;
    const now = Date.now();
    const lastMs = crashChatRateLimit.get(authUser.uid) || 0;
    if (now - lastMs < 1500) {
      res.status(429).json({ ok: false, error: 'Please wait a moment before sending another message.' });
      return;
    }
    const rawText = String(req.body?.text || '')
      .replace(/[\u0000-\u001F\u007F]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!rawText) {
      res.status(400).json({ ok: false, error: 'Message cannot be empty.' });
      return;
    }
    if (rawText.length > 200) {
      res.status(400).json({ ok: false, error: 'Message must be 200 characters or fewer.' });
      return;
    }
    crashChatRateLimit.set(authUser.uid, now);
    const avatarRaw = Number(req.body?.avatarIdx);
    const avatarIdx = Number.isFinite(avatarRaw) ? Math.abs(Math.floor(avatarRaw)) % 12 : 0;
    const msg: CrashChatMessage = {
      id: `msg_${crypto.randomBytes(6).toString('hex')}`,
      uid: authUser.uid,
      author: maskPlayerAuthor(authUser.uid, authUser.email, req.body?.displayName),
      avatarIdx,
      text: rawText,
      kind: 'chat',
      createdAtMs: now,
    };
    crashChatMessages.push(msg);
    if (crashChatMessages.length > 120) {
      crashChatMessages.splice(0, crashChatMessages.length - 120);
    }
    persistCrashChatSync();
    broadcastRealtimeEvent('crashChat', { message: msg });
    res.json({ ok: true, message: msg });
  });

  app.get('/api/admin/crash/promos', requireFirebaseAuth, requireAdminAuth, (_req, res) => {
    const unusedSummary: Array<{
      uid: string;
      displayName: string;
      unusedCount: number;
      unusedValue: number;
      totalGranted: number;
    }> = [];
    for (const [uid, list] of crashFreeBetsStore.entries()) {
      const unused = list.filter((v) => !v.usedAtMs);
      if (unused.length === 0 && list.length === 0) continue;
      const mon = playersMonitorStore.get(uid);
      unusedSummary.push({
        uid,
        displayName: String(mon?.displayName || mon?.email || `swari_${uid.slice(-5)}`),
        unusedCount: unused.length,
        unusedValue: Number(unused.reduce((acc, v) => acc + v.amount, 0).toFixed(2)),
        totalGranted: list.length,
      });
    }
    unusedSummary.sort((a, b) => b.unusedValue - a.unusedValue || b.totalGranted - a.totalGranted);
    res.json({
      ok: true,
      rains: getActiveRainList(),
      freeBetUsers: unusedSummary.slice(0, 40),
    });
  });

  app.post('/api/admin/crash/free-bets/grant', requireFirebaseAuth, requireAdminAuth, (req, res) => {
    const authUser = (
      req as express.Request & { authUser: { uid: string; email?: string } }
    ).authUser;
    const targetUid = String(req.body?.uid || '').trim();
    const count = Math.floor(Number(req.body?.count));
    const amount = Number(Number(req.body?.amount).toFixed(2));
    const gameId = String(req.body?.gameId || '').trim().slice(0, 64);
    const note = String(req.body?.note || '').trim().slice(0, 120);

    if (!targetUid || targetUid.length > 128) {
      res.status(400).json({ ok: false, error: 'Select a valid player UID.' });
      return;
    }
    if (!Number.isFinite(count) || count < 1 || count > 50) {
      res.status(400).json({ ok: false, error: 'Count must be between 1 and 50 free bets.' });
      return;
    }
    if (!Number.isFinite(amount) || amount < 10 || amount > 50_000) {
      res.status(400).json({ ok: false, error: 'Amount per free bet must be between KES 10 and KES 50,000.' });
      return;
    }

    const now = Date.now();
    const created: CrashFreeBetVoucher[] = [];
    for (let i = 0; i < count; i += 1) {
      created.push({
        id: `fb_${crypto.randomBytes(6).toString('hex')}`,
        uid: targetUid,
        amount,
        ...(gameId ? { gameId } : {}),
        note: note || 'Admin Crash Free Bet',
        grantedBy: authUser.email || authUser.uid,
        source: 'admin',
        createdAtMs: now,
      });
    }
    const prev = crashFreeBetsStore.get(targetUid) || [];
    crashFreeBetsStore.set(targetUid, [...prev.slice(-(100 - created.length)), ...created]);
    persistCrashFreeBetsSync();

    broadcastRealtimeEvent('crashFreeBets', {
      uid: targetUid,
      grantedCount: count,
      amount,
      updatedAtMs: now,
    });
    res.json({ ok: true, granted: count, amount, vouchers: created });
  });

  app.post('/api/admin/crash/rain', requireFirebaseAuth, requireAdminAuth, (req, res) => {
    const authUser = (
      req as express.Request & { authUser: { uid: string; email?: string } }
    ).authUser;
    const amount = Number(Number(req.body?.amount).toFixed(2));
    const slots = Math.floor(Number(req.body?.slots));
    const rawSeconds =
      req.body?.expiresSeconds !== undefined && req.body?.expiresSeconds !== null
        ? Number(req.body.expiresSeconds)
        : 4;
    const expiresSeconds = Math.min(
      300,
      Math.max(4, Math.floor(Number.isFinite(rawSeconds) ? rawSeconds : 4))
    );
    const gameId = String(req.body?.gameId || '').trim().slice(0, 64);
    const message = String(req.body?.message || '')
      .replace(/[\u0000-\u001F\u007F]/g, ' ')
      .trim()
      .slice(0, 140) || `Free Bet Rain! Claim KES ${amount.toLocaleString()} free bet in ${expiresSeconds}s!`;

    if (!Number.isFinite(amount) || amount < 10 || amount > 5_000) {
      res.status(400).json({ ok: false, error: 'Rain amount must be between KES 10 and KES 5,000.' });
      return;
    }
    if (!Number.isFinite(slots) || slots < 1 || slots > 500) {
      res.status(400).json({ ok: false, error: 'Claim slots must be between 1 and 500.' });
      return;
    }

    const now = Date.now();
    const drop: CrashRainDrop = {
      id: `rain_${crypto.randomBytes(6).toString('hex')}`,
      amount,
      totalSlots: slots,
      claimedBy: [],
      message,
      ...(gameId ? { gameId } : {}),
      createdBy: authUser.email || authUser.uid,
      active: true,
      createdAtMs: now,
      expiresAtMs: now + expiresSeconds * 1000,
    };
    crashRainDrops.push(drop);
    if (crashRainDrops.length > 50) {
      crashRainDrops.splice(0, crashRainDrops.length - 50);
    }
    persistCrashRainSync();

    const chatMsg: CrashChatMessage = {
      id: `msg_${crypto.randomBytes(6).toString('hex')}`,
      uid: 'system',
      author: 'SwariBet Rain',
      avatarIdx: 0,
      text: message,
      kind: 'rain',
      rainId: drop.id,
      createdAtMs: now,
    };
    crashChatMessages.push(chatMsg);
    if (crashChatMessages.length > 120) {
      crashChatMessages.splice(0, crashChatMessages.length - 120);
    }
    persistCrashChatSync();

    setTimeout(() => {
      if (drop.active) {
        drop.active = false;
        persistCrashRainSync();
        broadcastRealtimeEvent('crashRain', { rain: formatRainForClient(drop) });
      }
    }, expiresSeconds * 1000 + 50);

    const rainDto = formatRainForClient(drop);
    broadcastRealtimeEvent('crashRain', { rain: rainDto });
    broadcastRealtimeEvent('crashChat', { message: chatMsg });
    res.json({ ok: true, rain: rainDto });
  });

  // Admin: Deposit / Deduct Real Money OR Fake Money to any client (mandatory audit reason)
  app.post('/api/admin/players/:uid/credit', requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    const authUser = (
      req as express.Request & { authUser: { uid: string; email?: string } }
    ).authUser;
    const targetUid = String(req.params.uid || '').trim();
    if (!targetUid || targetUid.length > 128) {
      res.status(400).json({ ok: false, error: 'Invalid client UID.' });
      return;
    }

    const kind: 'real' | 'fake' = req.body?.kind === 'fake' ? 'fake' : 'real';
    const action: 'add' | 'deduct' = req.body?.action === 'deduct' ? 'deduct' : 'add';
    const rawAmount = Number(req.body?.amount);
    const note = String(req.body?.note || '').trim().slice(0, 120);

    if (!Number.isFinite(rawAmount) || rawAmount <= 0 || rawAmount > 10_000_000) {
      res.status(400).json({ ok: false, error: 'Enter an amount between 1 and 10,000,000.' });
      return;
    }
    if (note.length < 4) {
      res.status(400).json({
        ok: false,
        error: 'Enter a clear reason (at least 4 characters) for every manual wallet adjustment.',
      });
      return;
    }

    const amountCents = toMinorUnits(rawAmount);
    const safeAmount = fromMinorUnits(amountCents);
    const wallet = await hydrateServerWalletFromFirestoreIfUninitialized(targetUid);
    if (action === 'deduct') {
      if (kind === 'real' && toMinorUnits(wallet.realBalance) < amountCents) {
        res.status(400).json({
          ok: false,
          error: `Client only has KSh ${wallet.realBalance.toLocaleString()} in Real Balance.`,
        });
        return;
      }
      if (kind === 'fake' && toMinorUnits(wallet.fakeBalance) < amountCents) {
        res.status(400).json({
          ok: false,
          error: `Client only has KSh ${wallet.fakeBalance.toLocaleString()} in Fake/Promo Balance.`,
        });
        return;
      }
    }

    const signedDelta = action === 'deduct' ? -safeAmount : safeAmount;
    const adjId = `adj_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
    const labelPrefix =
      kind === 'fake'
        ? action === 'add'
          ? 'Admin Fake/Promo Credit'
          : 'Admin Fake/Promo Deduction'
        : action === 'add'
        ? 'Admin Real Money Adjustment (+)'
        : 'Admin Real Money Adjustment (-)';
    const finalNote = `${labelPrefix}: ${note}`;

    if (kind === 'real') {
      const ledgerRes = await walletLedger.adminAdjust({
        uid: targetUid,
        delta: signedDelta,
        reference: adjId,
        reason: note,
        actor: authUser.email || authUser.uid,
        idempotencyKey: `admin_adj:${adjId}`,
      });
      if (!ledgerRes.ok) {
        res.status(400).json({ ok: false, error: ledgerRes.error || 'Could not record adjustment.' });
        return;
      }
    }

    const updated = applyServerWalletChange({
      uid: targetUid,
      delta: signedDelta,
      kind,
      label: finalNote,
      opId: adjId,
      status: 'synced',
      isDeposit: false,
      skipLedgerMirror: true,
      adminAdjustment: {
        id: adjId,
        uid: targetUid,
        kind,
        delta: signedDelta,
        note: finalNote,
        adminEmail: authUser.email || 'admin',
        createdAtIso: new Date().toISOString(),
        appliedToFirestore: false,
      },
    });

    res.json({
      ok: true,
      wallet: updated,
      adjustment: updated.adminAdjustments[0],
      message: `${action === 'add' ? 'Credited' : 'Deducted'} KSh ${safeAmount.toLocaleString()} ${
        kind === 'fake' ? 'Fake/Promo Chips' : 'Real Cash'
      }. New Real: KSh ${updated.realBalance.toLocaleString()} · Fake: KSh ${updated.fakeBalance.toLocaleString()}.`,
    });
  });

  // ---------------------------------------------------------------------------
  // Authoritative Durable Wallet API (Firestore primary transactions, minor units)
  // ---------------------------------------------------------------------------
  app.get('/api/wallet/account', requireFirebaseAuth, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const authUser = (req as express.Request & { authUser: { uid: string } }).authUser;
    const result = await durableWallet.getAccount(authUser.uid);
    if (!result.ok || !result.account) {
      const code = result.code === 'primary_db_unavailable' ? 503 : 400;
      res.status(code).json({
        ok: false,
        code: result.code,
        error: result.error || 'Authoritative wallet unavailable.',
      });
      return;
    }
    const acct = result.account;
    res.json({
      ok: true,
      source: 'firestore-primary',
      account: {
        ...acct,
        availableBalanceMajor: centsToMajor(acct.availableBalance),
        reservedBalanceMajor: centsToMajor(acct.reservedBalance),
        fakeBalanceMajor: centsToMajor(acct.fakeBalance),
        totalBalanceMajor: centsToMajor(acct.availableBalance + acct.fakeBalance),
      },
    });
  });

  app.get('/api/wallet/ledger', requireFirebaseAuth, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const authUser = (req as express.Request & { authUser: { uid: string } }).authUser;
    const limitParam = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
    const result = await durableWallet.listLedger(authUser.uid, limitParam);
    if (!result.ok) {
      res.status(503).json({ ok: false, error: result.error || 'Authoritative ledger unavailable.' });
      return;
    }
    res.json({
      ok: true,
      source: 'firestore-primary',
      entries: result.entries.map((e) => ({
        ...e,
        amountMajor: centsToMajor(e.amount),
        balanceBeforeMajor: centsToMajor(e.balanceBefore),
        balanceAfterMajor: centsToMajor(e.balanceAfter),
      })),
    });
  });

  app.get('/api/admin/wallet/status', requireFirebaseAuth, requireAdminAuth, async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const info = getPrimaryProjectInfo();
    const primaryReady = await durableWallet.isAvailable();
    const envStatus = getStoredFirebaseEnvStatus();
    const secondaryConfigured = Boolean(envStatus.FIREBASE_SECONDARY_DATABASE_ID);
    res.json({
      ok: true,
      primaryDb: {
        projectId: info.projectId,
        databaseId: info.databaseId,
        credentialSource: info.credentialSource,
        readyForDurableWrites: primaryReady,
        role: 'authoritative_financial_source',
      },
      secondaryDb: {
        projectId: envStatus.FIREBASE_SECONDARY_PROJECT_ID,
        databaseId: envStatus.FIREBASE_SECONDARY_DATABASE_ID,
        configured: secondaryConfigured,
        role: 'mirror_only_never_balance_source',
      },
      requiredEnvIfNotReady: primaryReady
        ? []
        : ['FIREBASE_SERVICE_ACCOUNT_JSON', 'FIREBASE_PROJECT_ID', 'FIREBASE_DATABASE_ID'],
    });
  });

  app.get('/api/admin/wallet/accounts/:uid', requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const targetUid = String(req.params.uid || '').trim();
    if (!targetUid || targetUid.length > 128) {
      res.status(400).json({ ok: false, error: 'Invalid user ID.' });
      return;
    }
    const acctRes = await durableWallet.getAccount(targetUid);
    if (!acctRes.ok || !acctRes.account) {
      res.status(acctRes.code === 'primary_db_unavailable' ? 503 : 400).json({
        ok: false,
        code: acctRes.code,
        error: acctRes.error || 'Could not load wallet account.',
      });
      return;
    }
    const ledgerRes = await durableWallet.listLedger(targetUid, 100);
    res.json({
      ok: true,
      account: {
        ...acctRes.account,
        availableBalanceMajor: centsToMajor(acctRes.account.availableBalance),
        reservedBalanceMajor: centsToMajor(acctRes.account.reservedBalance),
        fakeBalanceMajor: centsToMajor(acctRes.account.fakeBalance),
      },
      entries: (ledgerRes.entries || []).map((e) => ({
        ...e,
        amountMajor: centsToMajor(e.amount),
        balanceBeforeMajor: centsToMajor(e.balanceBefore),
        balanceAfterMajor: centsToMajor(e.balanceAfter),
      })),
    });
  });

  app.post('/api/admin/wallet/adjust', requireFirebaseAuth, requireAdminAuth, adminWalletRateLimit, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const authUser = (req as express.Request & { authUser: { uid: string; email?: string } }).authUser;
    const targetUid = String(req.body?.uid || '').trim();
    const kind: 'real' | 'fake' = req.body?.kind === 'fake' ? 'fake' : 'real';
    const rawDelta = Number(req.body?.delta);
    const reason = String(req.body?.reason || '').trim().slice(0, 200);
    const ref = String(req.body?.reference || `adj_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`).trim();
    if (!targetUid || !Number.isFinite(rawDelta) || rawDelta === 0) {
      res.status(400).json({ ok: false, error: 'Valid UID and non-zero delta are required.' });
      return;
    }
    if (reason.length < 4) {
      res.status(400).json({ ok: false, error: 'A clear audit reason (min 4 characters) is required.' });
      return;
    }
    const result = await durableWallet.adminAdjustWallet({
      uid: targetUid,
      deltaCents: majorToCentsSafe(rawDelta),
      kind,
      reference: ref,
      reason,
      actor: authUser.email || authUser.uid,
    });
    if (!result.ok) {
      res.status(result.code === 'primary_db_unavailable' ? 503 : 400).json(result);
      return;
    }
    res.json({
      ok: true,
      transactionId: result.transactionId,
      duplicate: Boolean(result.duplicate),
      account: result.account,
      ledgerEntry: result.ledgerEntry,
    });
  });

  // Admin: Reset unfunded (no deposit) OR all player accounts to strict KES 0.00
  app.post('/api/admin/wallets/reset-zero', requireFirebaseAuth, requireAdminAuth, adminWalletRateLimit, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const authUser = (req as express.Request & { authUser: { uid: string; email?: string } }).authUser;
    const mode: 'unfunded' | 'all' = req.body?.mode === 'all' ? 'all' : 'unfunded';
    const reason = String(
      req.body?.reason ||
        (mode === 'all'
          ? 'Admin reset all player balances to KES 0.00 until new deposit'
          : 'Admin reset unfunded accounts to KES 0.00 until verified deposit')
    )
      .trim()
      .slice(0, 180);

    const targetUids = new Set<string>();
    const adminUids = new Set<string>();
    for (const [uid] of playersWalletStore.entries()) targetUids.add(uid);
    for (const [uid, m] of playersMonitorStore.entries()) {
      if (isServerAdminEmail(m.email)) adminUids.add(uid);
      else targetUids.add(uid);
    }

    const durableAccountsMap = new Map<
      string,
      { availableBalance: number; fakeBalance: number; totalDeposits: number }
    >();

    try {
      const dbEntries = getAdminDbEntries();
      for (const entry of dbEntries) {
        const [waSnap, usersSnap, sumSnap] = await Promise.allSettled([
          entry.db.collection('walletAccounts').limit(500).get(),
          entry.db.collection('users').limit(500).get(),
          entry.db.collection('playerSummaries').limit(500).get(),
        ]);
        if (waSnap.status === 'fulfilled') {
          for (const d of waSnap.value.docs) {
            const raw = d.data() as Record<string, unknown>;
            const uid = String(raw.uid || d.id).trim();
            if (!uid) continue;
            targetUids.add(uid);
            durableAccountsMap.set(uid, {
              availableBalance: Math.max(0, Math.trunc(Number(raw.availableBalance) || 0)),
              fakeBalance: Math.max(0, Math.trunc(Number(raw.fakeBalance) || 0)),
              totalDeposits: Math.max(0, Math.trunc(Number(raw.totalDeposits) || 0)),
            });
          }
        }
        if (usersSnap.status === 'fulfilled') {
          for (const d of usersSnap.value.docs) {
            const raw = d.data() as Record<string, unknown>;
            const uid = String(raw.uid || d.id).trim();
            if (!uid) continue;
            if (isServerAdminEmail(typeof raw.email === 'string' ? raw.email : undefined)) {
              adminUids.add(uid);
            } else {
              targetUids.add(uid);
            }
          }
        }
        if (sumSnap.status === 'fulfilled') {
          for (const d of sumSnap.value.docs) {
            const uid = String((d.data() as Record<string, unknown>)?.uid || d.id).trim();
            if (uid) targetUids.add(uid);
          }
        }
      }
    } catch {
      // Non-fatal fallback to local stores
    }

    try {
      const adminApp = await getPrimaryAdminApp();
      if (adminApp) {
        const { getAuth } = await import('firebase-admin/auth');
        const listRes = await getAuth(adminApp).listUsers(1000);
        for (const u of listRes.users) {
          if (isServerAdminEmail(u.email)) {
            adminUids.add(u.uid);
          } else {
            targetUids.add(u.uid);
          }
        }
      }
    } catch {
      // Optional Auth enumeration
    }

    let resetCount = 0;
    let scannedCount = 0;
    for (const uid of targetUids) {
      if (!uid || adminUids.has(uid)) continue;
      scannedCount += 1;
      const existingWallet = playersWalletStore.get(uid);
      const durableAcct = durableAccountsMap.get(uid) || null;
      const hasDeposit =
        (existingWallet?.totalDepositedReal || 0) > 0 ||
        (durableAcct?.totalDeposits || 0) > 0 ||
        hasVerifiedCompletedDeposit(uid);
      if (mode === 'unfunded' && hasDeposit) {
        continue;
      }
      const resZero = await resetAccountToZero(uid, {
        reason,
        actor: authUser.email || authUser.uid,
        forceAll: mode === 'all',
        durableAccount: durableAcct,
        broadcast: true,
      });
      if (resZero.reset || mode === 'all') {
        resetCount += 1;
      } else {
        // Also ensure Firestore users & playerSummaries documents hold 0.00
        mirrorWalletToFirestoreBestEffort(uid, resZero.wallet);
      }
    }

    recordFinancialAudit({
      event: 'config_updated',
      reference: `zero_${mode}_${Date.now()}`,
      uid: authUser.uid,
      actorEmail: authUser.email || authUser.uid,
      amount: 0,
      currency: 'KES',
      status: 'completed',
      note: `Bulk balance reset (${mode}): ${resetCount} of ${scannedCount} accounts set to KES 0.00`,
    });

    res.json({
      ok: true,
      mode,
      scannedCount,
      resetCount,
      message:
        mode === 'all'
          ? `Reset ${resetCount} player account(s) to KES 0.00 across server, database, and live tabs.`
          : `Zeroed ${resetCount} unfunded account(s) to KES 0.00 (verified deposited accounts preserved).`,
    });
  });

  // Admin: One-time safe migration report (DRY-RUN by default; live migration requires explicit backup confirmation)
  app.post('/api/admin/wallet/migration-report', requireFirebaseAuth, requireAdminAuth, adminWalletRateLimit, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const dryRun = req.body?.dryRun !== false;
    const confirmBackupComplete = req.body?.confirmBackupComplete === true;
    if (!dryRun && !confirmBackupComplete) {
      res.status(400).json({
        ok: false,
        error: 'Live migration blocked: export a Firestore backup first and pass confirmBackupComplete: true.',
      });
      return;
    }
    const primaryDb = await getPrimaryAdminDb();
    if (!primaryDb) {
      res.status(503).json({
        ok: false,
        code: 'primary_db_unavailable',
        error: 'Primary Firestore database credentials are not configured. Set FIREBASE_SERVICE_ACCOUNT_JSON first.',
      });
      return;
    }
    const usersSnap = await primaryDb.collection('users').limit(500).get();
    const legacyUsers = usersSnap.docs.map((d) => {
      const data = (d.data() || {}) as Record<string, unknown>;
      const totalCents = Math.max(0, majorToCentsSafe(Number(data.balance) || 0) || 0);
      const fakeCents = Math.max(0, Math.min(totalCents, majorToCentsSafe(Number(data.fakeBalance) || 0) || 0));
      const realCents =
        data.realBalance !== undefined && Number.isFinite(Number(data.realBalance))
          ? Math.max(0, Math.min(totalCents, majorToCentsSafe(Number(data.realBalance)) || 0))
          : Math.max(0, totalCents - fakeCents);
      return {
        uid: String(data.uid || d.id),
        primaryLegacyBalanceCents: realCents,
        primaryLegacyFakeCents: fakeCents,
        sourceLabel: 'primary:users',
      };
    });
    const report = await durableWallet.runMigrationBatch({ legacyUsers, dryRun });
    res.json({ ok: true, report });
  });

  // Admin: Global Immutable Financial Overview & Reconciliation Summary
  app.get('/api/admin/finance/ledger-summary', requireFirebaseAuth, requireAdminAuth, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const summary = walletLedger.getFinancialSummary(getRealBalancesMap(), 150);
    // Deduplicate live pending/failed payment statuses directly from paymentLedger so completed deposits are never double-counted as pending
    const uniquePayments = new Map<string, PaymentLedgerEntry>();
    for (const entry of paymentLedger.values()) {
      if (entry?.reference && !uniquePayments.has(entry.reference)) {
        uniquePayments.set(entry.reference, entry);
      }
    }
    let livePendingCount = 0;
    let livePendingCents = 0;
    let liveFailedCount = 0;
    let liveFailedCents = 0;
    for (const p of uniquePayments.values()) {
      const amtCents = Math.max(0, toMinorUnits(Number(p.amount) || 0) || 0);
      if (p.status === 'pending' || p.status === 'pending_review') {
        livePendingCount += 1;
        livePendingCents += amtCents;
      } else if (p.status === 'failed') {
        liveFailedCount += 1;
        liveFailedCents += amtCents;
      }
    }
    res.json({
      ok: true,
      summary: {
        ...summary,
        pendingPaymentsCount: livePendingCount,
        pendingPaymentsAmount: fromMinorUnits(livePendingCents),
        failedTransactionsCount: liveFailedCount,
        failedTransactionsAmount: fromMinorUnits(liveFailedCents),
      },
    });
  });

  // Admin: Authorized Reversal of a Ledger Entry (never deletes original record)
  app.post('/api/admin/finance/reverse-entry', requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const authUser = (
      req as express.Request & { authUser: { uid: string; email?: string } }
    ).authUser;
    const targetUid = String(req.body?.uid || '').trim();
    const entryId = String(req.body?.entryId || '').trim();
    const reason = String(req.body?.reason || '').trim().slice(0, 180);

    if (!targetUid || !entryId) {
      res.status(400).json({ ok: false, error: 'Missing user ID or ledger entry ID.' });
      return;
    }
    if (reason.length < 4) {
      res.status(400).json({
        ok: false,
        error: 'Enter a clear reason (at least 4 characters) for every reversal.',
      });
      return;
    }

    const revRes = await walletLedger.reverseEntry({
      uid: targetUid,
      originalEntryId: entryId,
      reason,
      actor: authUser.email || authUser.uid,
    });
    if (!revRes.ok || !revRes.entry) {
      res.status(400).json({ ok: false, error: revRes.error || 'Could not reverse entry.' });
      return;
    }
    if (!revRes.duplicate && revRes.entry.deltaCents !== 0) {
      applyServerWalletChange({
        uid: targetUid,
        delta: fromMinorUnits(revRes.entry.deltaCents),
        kind: 'real',
        label: `Reversal of ${revRes.entry.reference}: ${reason}`,
        opId: `rev_${revRes.entry.id}`,
        status: 'synced',
        skipLedgerMirror: true,
        adminAdjustment: {
          id: `rev_${revRes.entry.id}`,
          uid: targetUid,
          kind: 'real',
          delta: fromMinorUnits(revRes.entry.deltaCents),
          note: `Reversal: ${reason}`,
          adminEmail: authUser.email || 'admin',
          createdAtIso: new Date().toISOString(),
          appliedToFirestore: false,
        },
      });
    }

    res.json({
      ok: true,
      entry: revRes.entry,
      duplicate: Boolean(revRes.duplicate),
      summary: walletLedger.getFinancialSummary(getRealBalancesMap(), 150),
      message: revRes.duplicate
        ? 'Entry was already reversed.'
        : `Reversed KSh ${revRes.entry.amount.toLocaleString()} with audit entry ${revRes.entry.id}.`,
    });
  });

  // Admin: Direct Balance Withdrawal / Deduction (mandatory audit reason, zero-balance floor)
  app.post('/api/admin/players/:uid/withdraw', requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const authUser = (
      req as express.Request & { authUser: { uid: string; email?: string } }
    ).authUser;
    const targetUid = String(req.params.uid || '').trim();
    const kind: 'real' | 'fake' = req.body?.kind === 'fake' ? 'fake' : 'real';
    const rawAmount = Number(req.body?.amount);
    const reason = String(req.body?.reason || '').trim().slice(0, 160);

    if (!targetUid || targetUid.length > 128) {
      res.status(400).json({ ok: false, error: 'Invalid client UID.' });
      return;
    }
    if (!Number.isFinite(rawAmount) || rawAmount <= 0 || rawAmount > 10_000_000) {
      res.status(400).json({ ok: false, error: 'Enter a withdrawal amount greater than 0.' });
      return;
    }
    if (reason.length < 4) {
      res.status(400).json({
        ok: false,
        error: 'Enter a clear reason (at least 4 characters) for every admin withdrawal.',
      });
      return;
    }

    const amountCents = toMinorUnits(rawAmount);
    const safeAmount = fromMinorUnits(amountCents);
    const wallet = await hydrateServerWalletFromFirestoreIfUninitialized(targetUid);
    if (kind === 'real' && toMinorUnits(wallet.realBalance) < amountCents) {
      res.status(400).json({
        ok: false,
        error: `Insufficient Real Balance (available KSh ${wallet.realBalance.toLocaleString()}).`,
      });
      return;
    }
    if (kind === 'fake' && toMinorUnits(wallet.fakeBalance) < amountCents) {
      res.status(400).json({
        ok: false,
        error: `Insufficient Fake/Promo Balance (available KSh ${wallet.fakeBalance.toLocaleString()}).`,
      });
      return;
    }

    const ref = `admwdr_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
    if (kind === 'real') {
      const wRes = await walletLedger.deductWithdrawal({
        uid: targetUid,
        amount: safeAmount,
        reference: ref,
        reason: `Admin withdrawal: ${reason}`,
        actor: authUser.email || authUser.uid,
      });
      if (!wRes.ok) {
        res.status(400).json({ ok: false, error: wRes.error || 'Could not deduct withdrawal.' });
        return;
      }
    }

    const commitAdm = await commitServerWalletChangeDurable({
      uid: targetUid,
      delta: -safeAmount,
      kind,
      label: `Admin Withdrawal: ${reason}`,
      opId: ref,
      isWithdrawal: kind === 'real',
      actor: authUser.email || authUser.uid,
    });
    const updated = commitAdm.wallet;

    res.json({
      ok: true,
      wallet: updated,
      message: `Withdrew KSh ${safeAmount.toLocaleString()} from ${
        kind === 'fake' ? 'Fake/Promo Chips' : 'Real Balance'
      }. New Real: KSh ${updated.realBalance.toLocaleString()}.`,
    });
  });

  // Admin: Safe Password Reset Link (never stores or displays plaintext passwords)
  app.post('/api/admin/players/:uid/reset-password-link', requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const targetUid = String(req.params.uid || '').trim();
    if (!targetUid || targetUid.length > 128) {
      res.status(400).json({ ok: false, error: 'Invalid client UID.' });
      return;
    }

    try {
      const adminApp = await getPrimaryAdminApp();
      if (!adminApp) {
        res.status(503).json({
          ok: false,
          error:
            'Passwords are never stored in readable form for security. Configure Firebase Admin credentials to generate a password reset link.',
        });
        return;
      }
      const { getAuth } = await import('firebase-admin/auth');
      const authAdmin = getAuth(adminApp);
      const userRec = await authAdmin.getUser(targetUid);
      const email = String(userRec.email || req.body?.email || '').trim();
      if (!email) {
        res.status(400).json({
          ok: false,
          error:
            'This account does not have an email address attached. Passwords are encrypted and cannot be viewed directly.',
        });
        return;
      }
      const resetLink = await authAdmin.generatePasswordResetLink(email);
      res.json({
        ok: true,
        email,
        resetLink,
        message: `Generated a safe password reset link for ${email}. Passwords themselves are securely hashed and never viewable.`,
      });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error:
          err instanceof Error
            ? `Could not generate reset link: ${err.message}`
            : 'Could not generate password reset link.',
      });
    }
  });

  // Admin: Delete Player Account (keeps permanent immutable financial ledger intact!)
  app.delete('/api/admin/players/:uid', requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const authUser = (
      req as express.Request & { authUser: { uid: string; email?: string } }
    ).authUser;
    const targetUid = String(req.params.uid || '').trim();
    if (!targetUid || targetUid.length > 128) {
      res.status(400).json({ ok: false, error: 'Invalid client UID.' });
      return;
    }
    if (targetUid === authUser.uid) {
      res.status(400).json({ ok: false, error: 'You cannot delete your own active admin account.' });
      return;
    }

    let authDeleted = false;
    let firestoreDeleted = false;
    try {
      const adminApp = await getPrimaryAdminApp();
      if (adminApp) {
        const { getAuth } = await import('firebase-admin/auth');
        await getAuth(adminApp)
          .deleteUser(targetUid)
          .then(() => {
            authDeleted = true;
          })
          .catch(() => {});
      }
    } catch {
      // Best effort
    }

    try {
      await getPrimaryAdminDb();
      for (const entry of getAdminDbEntries()) {
        await entry.db
          .collection('users')
          .doc(targetUid)
          .delete()
          .then(() => {
            firestoreDeleted = true;
          })
          .catch(() => {});
      }
    } catch {
      // Best effort
    }

    // Clear active sessions, monitor row, wallet cache, bets cache, and phone lock
    // Permanent financial ledger entries in wallet_ledger_v2.json are intentionally preserved for audit compliance.
    activeAccountSessions.delete(targetUid);
    activeGameSessions.delete(targetUid);
    playersMonitorStore.delete(targetUid);
    playersWalletStore.delete(targetUid);
    playersBetsStore.delete(targetUid);
    persistPlayersMonitorSync();
    persistPlayersWalletSync();
    persistPlayersBetsSync();

    ensurePhoneRegistrySeeded();
    let phoneCleared = false;
    for (const [k, entry] of Array.from(phoneAccountRegistry.entries())) {
      if (entry.uid === targetUid) {
        phoneAccountRegistry.delete(k);
        phoneCleared = true;
      }
    }
    if (phoneCleared) persistPhoneRegistrySync();

    broadcastRealtimeEvent('sessionConflict', {
      uid: targetUid,
      newSessionId: 'account_deleted',
      reason: 'account_deleted',
    });

    res.json({
      ok: true,
      uid: targetUid,
      authDeleted,
      firestoreDeleted,
      phoneCleared,
      ledgerPreserved: true,
      message: `Deleted user account ${targetUid.slice(0, 12)}. Permanent financial ledger entries were preserved for audit records.`,
    });
  });

  app.get('/api/admin/payouts', requireFirebaseAuth, requireAdminAuth, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, payouts: adminPayoutsStore.slice(0, 120) });
  });

  // -------------------------------------------------------------------------
  // Admin: View, Edit (Won / Lost / Open / Cashed Out), and Delete Client Bets
  // -------------------------------------------------------------------------
  const SAFE_DOC_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

  app.get('/api/admin/bets', requireFirebaseAuth, requireAdminAuth, async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    type AdminBetRow = {
      betId: string;
      uid: string;
      playerName: string;
      playerEmail?: string;
      playerPhone: string;
      ticketCode: string;
      type: 'single' | 'multi' | 'jackpot';
      selections: Array<{
        matchLabel: string;
        marketLabel: string;
        pickLabel: string;
        odds: number;
      }>;
      stake: number;
      totalOdds: number;
      potentialWin: number;
      status: 'open' | 'won' | 'lost' | 'cashed_out';
      placedAt: string;
      createdAtMs: number;
      manualOverride: boolean;
      source: 'firestore' | 'server_meta';
    };

    const betsMap = new Map<string, AdminBetRow>();
    const playerInfoMap = new Map<string, { name: string; email?: string; phone: string }>();

    for (const p of playersMonitorStore.values()) {
      playerInfoMap.set(p.uid, {
        name: p.displayName || 'SwariBet Player',
        email: p.email,
        phone: p.phoneNumber || '',
      });
    }

    let firestoreAvailable = false;
    try {
      await getPrimaryAdminDb();
      const dbEntries = getAdminDbEntries();
      for (const entry of dbEntries) {
        const usersSnap = await entry.db.collection('users').limit(200).get();
        if (!usersSnap.empty) firestoreAvailable = true;
        for (const uDoc of usersSnap.docs) {
          const ud = uDoc.data() as Record<string, unknown>;
          const uid = String(ud.uid || uDoc.id);
          if (!playerInfoMap.has(uid)) {
            playerInfoMap.set(uid, {
              name: String(ud.displayName || 'SwariBet Player'),
              email: ud.email ? String(ud.email) : undefined,
              phone: String(ud.phoneNumber || ''),
            });
          }
          try {
            const betsSnap = await entry.db
              .collection('users')
              .doc(uid)
              .collection('bets')
              .limit(100)
              .get();
            const pInfo = playerInfoMap.get(uid) || { name: 'SwariBet Player', phone: '' };
            for (const bDoc of betsSnap.docs) {
              const bd = bDoc.data() as Record<string, unknown>;
              const betId = String(bd.id || bDoc.id);
              const override = adminBetOverridesStore.get(`${uid}:${betId}`);
              if (override?.deleted) continue;
              const createdAtVal = bd.createdAt as { toMillis?: () => number } | undefined;
              const createdAtMs =
                createdAtVal && typeof createdAtVal.toMillis === 'function'
                  ? createdAtVal.toMillis()
                  : Date.now();
              const rawStatus = String(override?.status || bd.status || 'open');
              const status: AdminBetRow['status'] =
                rawStatus === 'won' ||
                rawStatus === 'lost' ||
                rawStatus === 'cashed_out'
                  ? rawStatus
                  : 'open';
              const rawType = String(bd.type || 'single');
              const type: AdminBetRow['type'] =
                rawType === 'multi' || rawType === 'jackpot' ? rawType : 'single';
              betsMap.set(`${uid}:${betId}`, {
                betId,
                uid,
                playerName: pInfo.name,
                playerEmail: pInfo.email,
                playerPhone: pInfo.phone,
                ticketCode: String(bd.ticketCode || betId.slice(-8)).slice(0, 24),
                type,
                selections: Array.isArray(bd.selections)
                  ? (bd.selections as AdminBetRow['selections'])
                  : [],
                stake: Number(bd.stake) || 0,
                totalOdds: Number(bd.totalOdds) || 1,
                potentialWin: Number(bd.potentialWin) || 0,
                status,
                placedAt: String(bd.placedAt || ''),
                createdAtMs,
                manualOverride: Boolean(override && !override.deleted),
                source: 'firestore',
              });
            }
          } catch {
            // Skip unreadable subcollection
          }
        }
      }
    } catch {
      // Fallback to server metadata store
    }

    // Merge any bets present in server betMetadataStore (e.g. Starter Tier without Admin IAM)
    for (const meta of betMetadataStore.values()) {
      const key = `${meta.uid}:${meta.betId}`;
      const override = adminBetOverridesStore.get(key);
      if (override?.deleted || betsMap.has(key)) continue;
      const pInfo = playerInfoMap.get(meta.uid) || { name: 'SwariBet Player', phone: '' };
      const totalOdds = Number(
        meta.legs.reduce((acc, l) => acc * (Number(l.odds) || 1), 1).toFixed(2)
      );
      const rawStatus = String(override?.status || 'open');
      const status: AdminBetRow['status'] =
        rawStatus === 'won' || rawStatus === 'lost' || rawStatus === 'cashed_out'
          ? rawStatus
          : 'open';
      betsMap.set(key, {
        betId: meta.betId,
        uid: meta.uid,
        playerName: pInfo.name,
        playerEmail: pInfo.email,
        playerPhone: pInfo.phone,
        ticketCode: meta.ticketCode,
        type: meta.type,
        selections: meta.legs.map((l) => ({
          matchLabel: l.matchLabel,
          marketLabel: l.marketLabel,
          pickLabel: l.pickLabel,
          odds: l.odds,
        })),
        stake: 0,
        totalOdds,
        potentialWin: 0,
        status,
        placedAt: formatNairobiDateTime(meta.createdAt || Date.now()),
        createdAtMs: meta.createdAt || Date.now(),
        manualOverride: Boolean(override && !override.deleted),
        source: 'server_meta',
      });
    }

    const bets = Array.from(betsMap.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
    res.json({ ok: true, firestoreAvailable, bets });
  });

  app.patch('/api/admin/bets/:uid/:betId', requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    const authUser = (req as express.Request & { authUser: { uid: string; email?: string } }).authUser;
    const targetUid = String(req.params.uid || '').trim();
    const betId = String(req.params.betId || '').trim();
    if (!SAFE_DOC_ID_RE.test(targetUid) || !SAFE_DOC_ID_RE.test(betId)) {
      res.status(400).json({ ok: false, error: 'Invalid player UID or bet ID.' });
      return;
    }

    const nextStatusRaw = String(req.body?.status || '').trim();
    if (!['open', 'won', 'lost', 'cashed_out'].includes(nextStatusRaw)) {
      res.status(400).json({ ok: false, error: 'Status must be open, won, lost, or cashed_out.' });
      return;
    }
    const nextStatus = nextStatusRaw as 'open' | 'won' | 'lost' | 'cashed_out';
    const prevStatusRaw = String(req.body?.previousStatus || 'open').trim();
    const adjustWallet = req.body?.adjustWallet === true;
    const potentialWin = Math.max(0, Number(req.body?.potentialWin) || 0);
    const ticketCode = String(req.body?.ticketCode || betId.slice(-8)).slice(0, 24);
    const note = String(req.body?.note || '').trim().slice(0, 140);

    adminBetOverridesStore.set(`${targetUid}:${betId}`, {
      uid: targetUid,
      betId,
      ticketCode,
      status: nextStatus,
      deleted: false,
      note: note || `Admin set ticket ${ticketCode} to ${nextStatus.toUpperCase()}.`,
      adminEmail: authUser.email,
      updatedAtMs: Date.now(),
    });
    schedulePersistStores();

    // Update Firestore Admin DBs when available
    let firestoreUpdated = false;
    try {
      const { FieldValue } = await import('firebase-admin/firestore');
      await getPrimaryAdminDb();
      const dbEntries = getAdminDbEntries();
      for (const entry of dbEntries) {
        try {
          const betRef = entry.db.collection('users').doc(targetUid).collection('bets').doc(betId);
          const snap = await betRef.get();
          if (snap.exists) {
            await betRef.update({
              status: nextStatus,
              updatedAt: FieldValue.serverTimestamp(),
            });
            firestoreUpdated = true;
          }
        } catch {
          // Best-effort mirror update
        }
      }
    } catch {
      // Admin client SDK handles Firestore update when IAM is unavailable
    }

    // Update playersMonitorStore recentBets
    const mon = playersMonitorStore.get(targetUid);
    if (mon && Array.isArray(mon.recentBets)) {
      mon.recentBets = mon.recentBets.map((rb) =>
        rb.ticketCode === ticketCode ? { ...rb, status: nextStatus } : rb
      );
      mon.openBetsCount = mon.recentBets.filter((rb) => rb.status === 'open').length;
      mon.updatedAtIso = new Date().toISOString();
      playersMonitorStore.set(targetUid, mon);
      persistPlayersMonitorSync();
    }

    // Optional server wallet payout / reversal when Admin explicitly toggles adjustWallet
    let walletDelta = 0;
    if (adjustWallet && potentialWin > 0 && prevStatusRaw !== nextStatus) {
      if (nextStatus === 'won' && prevStatusRaw !== 'won') {
        walletDelta = potentialWin;
      } else if (prevStatusRaw === 'won' && nextStatus !== 'won') {
        walletDelta = -potentialWin;
      }
      if (walletDelta !== 0) {
        const adjId = `adj_bet_${betId}_${Date.now().toString(36)}`;
        applyServerWalletChange({
          uid: targetUid,
          delta: Number(walletDelta.toFixed(2)),
          kind: 'real',
          label:
            walletDelta > 0
              ? `Admin Marked Won: ${ticketCode}`
              : `Admin Reversed Win: ${ticketCode}`,
          opId: adjId,
          status: 'synced',
          adminAdjustment: {
            id: adjId,
            uid: targetUid,
            kind: 'real',
            delta: Number(walletDelta.toFixed(2)),
            note: note || `Admin changed ${ticketCode} (${prevStatusRaw} → ${nextStatus}).`,
            adminEmail: authUser.email || 'admin',
            createdAtIso: new Date().toISOString(),
            appliedToFirestore: false,
          },
        });
      }
    }
    if (nextStatus === 'lost' && prevStatusRaw !== 'lost') {
      const stakeVal = Math.max(0, Number(req.body?.stake) || 0);
      void walletLedger.settleBetLoss({
        uid: targetUid,
        stake: stakeVal,
        betId: `bet_${betId}`,
        reason: note || `Settled losing bet ${ticketCode} (stake retained, zero payout).`,
        actor: authUser.email || 'admin',
      });
    }

    broadcastRealtimeEvent('betUpdated', {
      uid: targetUid,
      betId,
      ticketCode,
      status: nextStatus,
      deleted: false,
    });

    res.json({
      ok: true,
      betId,
      uid: targetUid,
      status: nextStatus,
      walletDelta,
      firestoreUpdated,
      message: `Ticket ${ticketCode} updated to ${nextStatus.toUpperCase()}${
        walletDelta !== 0
          ? ` (wallet ${walletDelta > 0 ? '+' : ''}KES ${walletDelta.toLocaleString()})`
          : ''
      }.`,
    });
  });

  app.delete('/api/admin/bets/:uid/:betId', requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    const authUser = (req as express.Request & { authUser: { uid: string; email?: string } }).authUser;
    const targetUid = String(req.params.uid || '').trim();
    const betId = String(req.params.betId || '').trim();
    if (!SAFE_DOC_ID_RE.test(targetUid) || !SAFE_DOC_ID_RE.test(betId)) {
      res.status(400).json({ ok: false, error: 'Invalid player UID or bet ID.' });
      return;
    }

    const refundStake = req.body?.refundStake === true || req.query.refundStake === 'true';
    const stake = Math.max(0, Number(req.body?.stake ?? req.query.stake) || 0);
    const ticketCode = String(req.body?.ticketCode || req.query.ticketCode || betId.slice(-8)).slice(0, 24);

    betMetadataStore.delete(`${targetUid}:${betId}`);
    adminBetOverridesStore.set(`${targetUid}:${betId}`, {
      uid: targetUid,
      betId,
      ticketCode,
      status: 'lost',
      deleted: true,
      note: `Deleted by admin ${authUser.email || ''}.`,
      adminEmail: authUser.email,
      updatedAtMs: Date.now(),
    });
    schedulePersistStores();

    let firestoreDeleted = false;
    try {
      await getPrimaryAdminDb();
      const dbEntries = getAdminDbEntries();
      for (const entry of dbEntries) {
        try {
          await entry.db.collection('users').doc(targetUid).collection('bets').doc(betId).delete();
          await entry.db
            .collection('users')
            .doc(targetUid)
            .collection('betMeta')
            .doc(betId)
            .delete()
            .catch(() => {});
          firestoreDeleted = true;
        } catch {
          // Admin client SDK handles delete when IAM is unavailable
        }
      }
    } catch {
      // Best-effort
    }

    const mon = playersMonitorStore.get(targetUid);
    if (mon && Array.isArray(mon.recentBets)) {
      mon.recentBets = mon.recentBets.filter((rb) => rb.ticketCode !== ticketCode);
      mon.totalBetsCount = Math.max(0, (mon.totalBetsCount || 0) - 1);
      mon.openBetsCount = mon.recentBets.filter((rb) => rb.status === 'open').length;
      mon.updatedAtIso = new Date().toISOString();
      playersMonitorStore.set(targetUid, mon);
      persistPlayersMonitorSync();
    }

    let refundedAmount = 0;
    if (refundStake && stake > 0) {
      refundedAmount = Number(stake.toFixed(2));
      const adjId = `adj_del_${betId}_${Date.now().toString(36)}`;
      applyServerWalletChange({
        uid: targetUid,
        delta: refundedAmount,
        kind: 'real',
        label: `Admin Refund (Deleted Ticket ${ticketCode})`,
        opId: adjId,
        status: 'synced',
        isRefund: true,
        adminAdjustment: {
          id: adjId,
          uid: targetUid,
          kind: 'real',
          delta: refundedAmount,
          note: `Stake refunded after deleting ticket ${ticketCode}.`,
          adminEmail: authUser.email || 'admin',
          createdAtIso: new Date().toISOString(),
          appliedToFirestore: false,
        },
      });
    }

    broadcastRealtimeEvent('betUpdated', {
      uid: targetUid,
      betId,
      ticketCode,
      deleted: true,
    });

    res.json({
      ok: true,
      betId,
      uid: targetUid,
      firestoreDeleted,
      refundedAmount,
      message: `Ticket ${ticketCode} deleted${
        refundedAmount > 0 ? ` and KES ${refundedAmount.toLocaleString()} refunded.` : '.'
      }`,
    });
  });

  // Admin: Direct Real-Money Payout to Client Real Bank / Mobile Money / Paybill / Till
  app.post('/api/admin/players/:uid/payout', requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    const authUser = (
      req as express.Request & { authUser: { uid: string; email?: string } }
    ).authUser;
    const targetUid = String(req.params.uid || '').trim();
    if (!targetUid) {
      res.status(400).json({ ok: false, error: 'Missing client UID.' });
      return;
    }

    const amount = Number(req.body?.amount);
    const currency = String(req.body?.currency || 'KES').trim().toUpperCase().slice(0, 8) || 'KES';
    const countryCode = String(req.body?.countryCode || 'KE').trim().toUpperCase().slice(0, 8) || 'KE';
    const channelRaw = String(req.body?.channel || 'bank').trim().toLowerCase();
    const channel: AdminBankPayout['channel'] =
      channelRaw === 'mobile_money' ||
      channelRaw === 'paybill' ||
      channelRaw === 'till' ||
      channelRaw === 'manual_bank'
        ? channelRaw
        : 'bank';
    const providerRaw = String(req.body?.provider || 'auto').trim().toLowerCase();
    const recipientName = String(req.body?.recipientName || '').trim().slice(0, 80);
    const accountNumber = String(req.body?.accountNumber || '').trim().slice(0, 80);
    const bankCode = String(req.body?.bankCode || '').trim().slice(0, 40);
    const bankName = String(req.body?.bankName || '').trim().slice(0, 80);
    const network = String(req.body?.network || '').trim().slice(0, 40);
    const reason = String(req.body?.reason || 'SWARI SHOP Payout').trim().slice(0, 120);
    const deductFromRealBalance = req.body?.deductFromRealBalance !== false;

    if (!Number.isFinite(amount) || amount < 10 || amount > 50_000_000) {
      res.status(400).json({ ok: false, error: 'Amount must be between 10 and 50,000,000.' });
      return;
    }
    if (!recipientName || !accountNumber) {
      res.status(400).json({
        ok: false,
        error: 'Provide recipient full name and Bank Account / Mobile Money / Till number.',
      });
      return;
    }

    const wallet = getOrInitServerWallet(targetUid);
    if (deductFromRealBalance && wallet.realBalance < amount) {
      res.status(400).json({
        ok: false,
        error: `Insufficient Real Balance (${currency} ${wallet.realBalance.toLocaleString()}). Fake/promo chips (${wallet.fakeBalance.toLocaleString()}) cannot be paid to real banks.`,
      });
      return;
    }

    const reference = `SWARIADM${Date.now().toString(36).toUpperCase()}${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    let usedProvider = providerRaw;
    let status: AdminBankPayout['status'] = 'pending';
    let receiptNumber: string | undefined;
    let resultMessage = '';

    try {
      if (channel === 'manual_bank' || providerRaw === 'manual_bank') {
        usedProvider = 'manual_bank';
        status = 'completed';
        receiptNumber = bankCode || `BNK-${Date.now().toString(36).toUpperCase()}`;
        resultMessage = `Recorded direct bank/manual transfer (${receiptNumber}) of ${currency} ${amount.toLocaleString()} to ${recipientName} (${accountNumber}).`;
      } else {
        const cfg = resolvePaymentConfig(
          'withdraw',
          providerRaw && providerRaw !== 'auto' ? providerRaw : undefined
        );
        usedProvider = cfg.provider;
        const payoutKey = cfg.secretKey || cfg.apiKey;
        if (!cfg.withdrawConfigured || !payoutKey) {
          res.status(503).json({
            ok: false,
            error: 'No active automated Payout Gateway is configured. Configure Paystack, SasaPay, Daraja, Custom Gateway, or choose Direct Manual Bank Transfer.',
          });
          return;
        }

        if (cfg.provider === 'paystack') {
          const recipType =
            channel === 'bank'
              ? currency === 'GHS'
                ? 'ghipss'
                : currency === 'ZAR'
                ? 'basa'
                : currency === 'KES'
                ? 'kepss'
                : 'nuban'
              : 'mobile_money';
          const effectiveBankCode =
            bankCode ||
            (channel === 'mobile_money'
              ? countryCode === 'KE'
                ? 'MPESA'
                : (network || 'MTN').toUpperCase()
              : '');
          if (channel === 'bank' && !effectiveBankCode) {
            res.status(400).json({
              ok: false,
              error: 'Enter the Paystack Bank Code (e.g. 011, 058 for Nigeria; bank SWIFT/branch code) for bank transfers.',
            });
            return;
          }
          const recipRes = await fetch(`${cfg.baseUrl}/transferrecipient`, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${cfg.secretKey}`,
              'Content-Type': 'application/json',
              Accept: 'application/json',
            },
            body: JSON.stringify({
              type: recipType,
              name: recipientName,
              account_number: accountNumber,
              bank_code: effectiveBankCode,
              currency,
            }),
            signal: AbortSignal.timeout(15000),
          });
          const recipData = (await recipRes.json().catch(() => ({}))) as {
            status?: boolean;
            message?: string;
            data?: { recipient_code?: string };
          };
          if (!recipRes.ok || !recipData.status || !recipData.data?.recipient_code) {
            res.status(recipRes.status >= 400 ? recipRes.status : 502).json({
              ok: false,
              error: recipData.message || 'Paystack could not register recipient account.',
            });
            return;
          }
          const txRes = await fetch(`${cfg.baseUrl}${cfg.withdrawPath || '/transfer'}`, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${cfg.secretKey}`,
              'Content-Type': 'application/json',
              Accept: 'application/json',
            },
            body: JSON.stringify({
              source: 'balance',
              amount: Math.round(amount * 100),
              currency,
              recipient: recipData.data.recipient_code,
              reference,
              reason,
            }),
            signal: AbortSignal.timeout(15000),
          });
          const txData = (await txRes.json().catch(() => ({}))) as {
            status?: boolean;
            message?: string;
            data?: { status?: string; transfer_code?: string };
          };
          if (!txRes.ok || !txData.status) {
            res.status(txRes.status >= 400 ? txRes.status : 502).json({
              ok: false,
              error: txData.message || 'Paystack bank transfer failed.',
            });
            return;
          }
          status = String(txData.data?.status).toLowerCase() === 'success' ? 'completed' : 'pending';
          receiptNumber = txData.data?.transfer_code || reference;
          resultMessage = txData.message || `Paystack ${channel.toUpperCase()} payout submitted (${receiptNumber}).`;
        } else {
          // SasaPay / Daraja / Custom fallback for Kenyan mobile money payouts
          const resolvedPhone = normalizeInternationalPhone(accountNumber, countryCode, currency);
          if (!resolvedPhone) {
            res.status(400).json({
              ok: false,
              error: `${cfg.label} requires a valid phone number, or use Paystack / Manual Bank for bank accounts.`,
            });
            return;
          }
          if (cfg.provider === 'sasapay') {
            const effectiveMerchantCode =
              (cfg.defaultMerchantType === 'till'
                ? cfg.tillCode || cfg.paybillCode
                : cfg.paybillCode || cfg.tillCode) || cfg.merchantCode;
            const sasaV1Base = resolveSasaPayApiV1Base(cfg.baseUrl);
            const tok = await getSasaPayToken(cfg.baseUrl, cfg.apiKey, cfg.secretKey, false);
            const spRes = await fetch(`${sasaV1Base}${cfg.withdrawPath}`, {
              method: 'POST',
              headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json', Accept: 'application/json' },
              body: JSON.stringify({
                MerchantCode: effectiveMerchantCode,
                MerchantTransactionReference: reference,
                Amount: amount.toFixed(2),
                Currency: 'KES',
                ReceiverNumber: resolvedPhone.digits,
                Channel: '63902',
                Reason: reason,
                CallBackURL: cfg.callbackUrl,
              }),
              signal: AbortSignal.timeout(15000),
            });
            const spJson = (await spRes.json().catch(() => ({}))) as {
              status?: boolean;
              detail?: string;
              message?: string;
              B2CRequestID?: string;
              ResponseCode?: string;
            };
            if (!spRes.ok || spJson.status === false || (spJson.ResponseCode && spJson.ResponseCode !== '0')) {
              res.status(502).json({
                ok: false,
                error: spJson.detail || spJson.message || 'SasaPay admin payout failed.',
              });
              return;
            }
            receiptNumber = spJson.B2CRequestID || reference;
            resultMessage = spJson.detail || `SasaPay payout submitted to ${resolvedPhone.e164}.`;
          } else {
            res.status(400).json({
              ok: false,
              error: `Direct admin bank payouts work best with Paystack, SasaPay, or Manual Bank Receipt.`,
            });
            return;
          }
        }
      }

      const mon = playersMonitorStore.get(targetUid);
      const payoutRec: AdminBankPayout = {
        id: reference,
        uid: targetUid,
        playerName: mon?.displayName || recipientName,
        amount: Number(amount.toFixed(2)),
        currency,
        countryCode,
        channel,
        provider: usedProvider,
        recipientName,
        accountNumber,
        ...(bankCode ? { bankCode } : {}),
        ...(bankName ? { bankName } : {}),
        status,
        reference,
        receiptNumber,
        note: reason,
        adminEmail: authUser.email || 'admin',
        deductedFromRealBalance: deductFromRealBalance,
        createdAtIso: new Date().toISOString(),
      };
      adminPayoutsStore = [payoutRec, ...adminPayoutsStore].slice(0, 500);
      persistAdminPayoutsSync();

      let updatedWallet = wallet;
      if (deductFromRealBalance) {
        updatedWallet = applyServerWalletChange({
          uid: targetUid,
          delta: -Number(amount.toFixed(2)),
          kind: 'real',
          label: `Bank/Mobile Payout (${channel.toUpperCase()} · ${accountNumber})`,
          opId: `payout_${reference}`,
          status: 'synced',
          isWithdrawal: true,
          adminAdjustment: {
            id: `adj_${reference}`,
            uid: targetUid,
            kind: 'real',
            delta: -Number(amount.toFixed(2)),
            note: `Payout to ${bankName || channel.toUpperCase()} ${accountNumber} (${receiptNumber || reference})`,
            adminEmail: authUser.email || 'admin',
            createdAtIso: payoutRec.createdAtIso,
            appliedToFirestore: false,
          },
        });
      }

      res.json({
        ok: true,
        payout: payoutRec,
        wallet: updatedWallet,
        message: resultMessage,
      });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Admin bank payout failed.',
      });
    }
  });

  // -------------------------------------------------------------------------
  // Real Multi-User Crash Live Room Tracker (0 to 1000+ real players & bets)
  // -------------------------------------------------------------------------
  interface RealCrashBetEntry {
    id: string;
    gameId: string;
    roundKey: string;
    actorKey: string;
    viewerId: string;
    label: string;
    avatarIdx: number;
    panel: 1 | 2;
    stake: number;
    cashedOutAt: number | null;
    winAmount: number | null;
    isFreeBet: boolean;
    placedAtMs: number;
    cashedOutAtMs: number | null;
  }

  interface RealCrashPublicBetRow {
    id: string;
    label: string;
    avatarIdx: number;
    panel: 1 | 2;
    stake: number;
    cashedOutAt: number | null;
    winAmount: number | null;
    isFreeBet: boolean;
    isYou: boolean;
  }

  interface RealCrashPrevRoundSummary {
    roundKey: string;
    crashPoint: number | null;
    totalBets: number;
    cashedOutCount: number;
    totalWinKes: number;
    bets: Omit<RealCrashPublicBetRow, 'isYou'>[];
  }

  interface RealCrashTopWinEntry {
    id: string;
    gameId: string;
    label: string;
    avatarIdx: number;
    stake: number;
    mult: number;
    winAmount: number;
    recordedAtMs: number;
  }

  const CRASH_VIEWER_TTL_MS = 20_000;
  const crashRoomViewers = new Map<string, Map<string, number>>();
  const crashViewerLastPruneMs = new Map<string, number>();
  const crashLiveRoomVersion = new Map<string, number>();
  const crashRoundBetsStore = new Map<string, Map<string, RealCrashBetEntry>>();
  const crashActiveRoundKeyByGame = new Map<string, string>();
  const crashPrevRoundSummaryByGame = new Map<string, RealCrashPrevRoundSummary>();
  const crashTopWinsByGame = new Map<string, RealCrashTopWinEntry[]>();
  const crashTopWinsFile = path.join(dataDir, 'crash_top_wins.json');

  interface CachedCrashRoomBase {
    version: number;
    roundKey: string;
    onlineCount: number;
    totalBets: number;
    cashedOutCount: number;
    totalWinKes: number;
    sortedEntries: RealCrashBetEntry[];
    topBets: RealCrashBetEntry[];
    previousRound: RealCrashPrevRoundSummary | null;
    topWins: RealCrashTopWinEntry[];
  }
  const crashRoomBaseCache = new Map<string, CachedCrashRoomBase>();

  function bumpCrashRoomVersion(gameId: string): number {
    const clean = String(gameId || '').trim().slice(0, 60);
    if (!clean) return 0;
    const next = (crashLiveRoomVersion.get(clean) || 0) + 1;
    crashLiveRoomVersion.set(clean, next);
    return next;
  }

  try {
    if (fs.existsSync(crashTopWinsFile)) {
      const parsed = JSON.parse(fs.readFileSync(crashTopWinsFile, 'utf8')) as Record<
        string,
        RealCrashTopWinEntry[]
      >;
      if (parsed && typeof parsed === 'object') {
        for (const [gId, list] of Object.entries(parsed)) {
          if (gId && Array.isArray(list)) {
            crashTopWinsByGame.set(
              gId,
              list
                .filter((x) => x && typeof x.winAmount === 'number' && x.winAmount > 0)
                .slice(0, 40)
            );
          }
        }
      }
    }
  } catch {
    // Ignore unreadable top-wins cache
  }

  function persistCrashTopWinsSync() {
    try {
      if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
      const out: Record<string, RealCrashTopWinEntry[]> = {};
      for (const [gId, list] of crashTopWinsByGame.entries()) {
        out[gId] = list.slice(0, 40);
      }
      fs.writeFileSync(crashTopWinsFile, JSON.stringify(out, null, 2));
    } catch {
      // Non-fatal
    }
  }

  function sanitizeViewerId(raw: unknown): string {
    return String(raw || '')
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 64);
  }

  function pruneCrashViewersIfDue(gameId: string, now = Date.now()): void {
    const map = crashRoomViewers.get(gameId);
    if (!map || map.size === 0) return;
    const lastPrune = crashViewerLastPruneMs.get(gameId) || 0;
    if (now - lastPrune < 2000) return;
    crashViewerLastPruneMs.set(gameId, now);
    let removed = 0;
    for (const [vid, ts] of map.entries()) {
      if (now - ts > CRASH_VIEWER_TTL_MS) {
        map.delete(vid);
        removed += 1;
      }
    }
    if (removed > 0) {
      bumpCrashRoomVersion(gameId);
    }
  }

  function touchCrashViewer(gameId: string, viewerId: string): void {
    const cleanGame = String(gameId || '').trim().slice(0, 60);
    const cleanViewer = sanitizeViewerId(viewerId);
    if (!cleanGame || !cleanViewer) return;
    let map = crashRoomViewers.get(cleanGame);
    if (!map) {
      map = new Map<string, number>();
      crashRoomViewers.set(cleanGame, map);
    }
    const now = Date.now();
    const isNew = !map.has(cleanViewer);
    map.set(cleanViewer, now);
    pruneCrashViewersIfDue(cleanGame, now);
    if (isNew) {
      bumpCrashRoomVersion(cleanGame);
    }
  }

  function removeCrashViewer(gameId: string, viewerId: string): void {
    const cleanGame = String(gameId || '').trim().slice(0, 60);
    const cleanViewer = sanitizeViewerId(viewerId);
    if (!cleanGame || !cleanViewer) return;
    const deleted = crashRoomViewers.get(cleanGame)?.delete(cleanViewer);
    if (deleted) {
      bumpCrashRoomVersion(cleanGame);
    }
  }

  function getCrashOnlineCount(gameId: string): number {
    const map = crashRoomViewers.get(gameId);
    if (!map) return 0;
    pruneCrashViewersIfDue(gameId, Date.now());
    return map.size;
  }

  function summarizeCrashRoundEntries(
    entries: RealCrashBetEntry[],
    viewerId = '',
    actorKey = ''
  ): {
    totalBets: number;
    cashedOutCount: number;
    totalWinKes: number;
    bets: RealCrashPublicBetRow[];
  } {
    let cashedOutCount = 0;
    let totalWinKes = 0;
    for (const e of entries) {
      if (e.cashedOutAt !== null) {
        cashedOutCount += 1;
        totalWinKes += Number(e.winAmount ?? Math.round(e.stake * e.cashedOutAt)) || 0;
      }
    }
    const sorted = [...entries].sort((a, b) => {
      const aMine = Boolean((actorKey && a.actorKey === actorKey) || (viewerId && a.viewerId === viewerId));
      const bMine = Boolean((actorKey && b.actorKey === actorKey) || (viewerId && b.viewerId === viewerId));
      if (aMine !== bMine) return aMine ? -1 : 1;
      const aWon = a.cashedOutAt !== null ? 1 : 0;
      const bWon = b.cashedOutAt !== null ? 1 : 0;
      if (aWon !== bWon) return bWon - aWon;
      if (b.stake !== a.stake) return b.stake - a.stake;
      return b.placedAtMs - a.placedAtMs;
    });
    const bets: RealCrashPublicBetRow[] = sorted.slice(0, 150).map((e) => ({
      id: e.id,
      label: e.label,
      avatarIdx: e.avatarIdx,
      panel: e.panel,
      stake: e.stake,
      cashedOutAt: e.cashedOutAt,
      winAmount: e.winAmount,
      isFreeBet: e.isFreeBet,
      isYou: Boolean((actorKey && e.actorKey === actorKey) || (viewerId && e.viewerId === viewerId)),
    }));
    return {
      totalBets: entries.length,
      cashedOutCount,
      totalWinKes: Math.round(totalWinKes * 100) / 100,
      bets,
    };
  }

  function getCachedCrashRoomBase(gameId: string, roundKey: string): CachedCrashRoomBase {
    const prevKey = crashActiveRoundKeyByGame.get(gameId);
    if (prevKey && prevKey !== roundKey) {
      const prevMap = crashRoundBetsStore.get(prevKey);
      const prevEntries = prevMap ? Array.from(prevMap.values()) : [];
      const prevSummary = summarizeCrashRoundEntries(prevEntries);
      crashPrevRoundSummaryByGame.set(gameId, {
        roundKey: prevKey,
        crashPoint: casinoEngine.verifyCrashedRound(prevKey),
        totalBets: prevSummary.totalBets,
        cashedOutCount: prevSummary.cashedOutCount,
        totalWinKes: prevSummary.totalWinKes,
        bets: prevSummary.bets.map(({ isYou: _drop, ...rest }) => rest),
      });
      const prefix = `${gameId}:`;
      for (const rk of Array.from(crashRoundBetsStore.keys())) {
        if (rk.startsWith(prefix) && rk !== roundKey && rk !== prevKey) {
          crashRoundBetsStore.delete(rk);
        }
      }
      bumpCrashRoomVersion(gameId);
    }
    crashActiveRoundKeyByGame.set(gameId, roundKey);

    const storedPrev = crashPrevRoundSummaryByGame.get(gameId) || null;
    if (storedPrev && storedPrev.crashPoint === null) {
      const resolvedPrev = casinoEngine.verifyCrashedRound(storedPrev.roundKey);
      if (resolvedPrev !== null) {
        storedPrev.crashPoint = resolvedPrev;
        bumpCrashRoomVersion(gameId);
      }
    }

    const version = crashLiveRoomVersion.get(gameId) || 0;
    const cached = crashRoomBaseCache.get(gameId);
    if (cached && cached.version === version && cached.roundKey === roundKey) {
      return cached;
    }

    const activeMap = crashRoundBetsStore.get(roundKey);
    const activeEntries = activeMap ? Array.from(activeMap.values()) : [];
    let cashedOutCount = 0;
    let totalWinKes = 0;
    const uniqueBetActors = new Set<string>();
    for (const e of activeEntries) {
      uniqueBetActors.add(e.actorKey);
      if (e.cashedOutAt !== null) {
        cashedOutCount += 1;
        totalWinKes += Number(e.winAmount ?? Math.round(e.stake * e.cashedOutAt)) || 0;
      }
    }
    const sortedEntries = [...activeEntries].sort((a, b) => {
      const aWon = a.cashedOutAt !== null ? 1 : 0;
      const bWon = b.cashedOutAt !== null ? 1 : 0;
      if (aWon !== bWon) return bWon - aWon;
      if (b.stake !== a.stake) return b.stake - a.stake;
      return b.placedAtMs - a.placedAtMs;
    });
    const onlineCount = Math.max(getCrashOnlineCount(gameId), uniqueBetActors.size);
    const nextBase: CachedCrashRoomBase = {
      version,
      roundKey,
      onlineCount,
      totalBets: activeEntries.length,
      cashedOutCount,
      totalWinKes: Math.round(totalWinKes * 100) / 100,
      sortedEntries,
      topBets: sortedEntries.slice(0, 150),
      previousRound: storedPrev
        ? {
            roundKey: storedPrev.roundKey,
            crashPoint: storedPrev.crashPoint,
            totalBets: storedPrev.totalBets,
            cashedOutCount: storedPrev.cashedOutCount,
            totalWinKes: storedPrev.totalWinKes,
            bets: storedPrev.bets.slice(0, 150),
          }
        : null,
      topWins: (crashTopWinsByGame.get(gameId) || []).slice(0, 25),
    };
    crashRoomBaseCache.set(gameId, nextBase);
    return nextBase;
  }

  function buildCrashLiveRoomSnapshot(
    gameId: string,
    roundKey: string,
    viewerId = '',
    actorKey = ''
  ) {
    const base = getCachedCrashRoomBase(gameId, roundKey);
    const bets: RealCrashPublicBetRow[] = [];
    const seenIds = new Set<string>();

    if (viewerId || actorKey) {
      for (const e of base.sortedEntries) {
        if ((actorKey && e.actorKey === actorKey) || (viewerId && e.viewerId === viewerId)) {
          seenIds.add(e.id);
          bets.push({
            id: e.id,
            label: e.label,
            avatarIdx: e.avatarIdx,
            panel: e.panel,
            stake: e.stake,
            cashedOutAt: e.cashedOutAt,
            winAmount: e.winAmount,
            isFreeBet: e.isFreeBet,
            isYou: true,
          });
        }
      }
    }
    for (const e of base.topBets) {
      if (bets.length >= 150) break;
      if (seenIds.has(e.id)) continue;
      bets.push({
        id: e.id,
        label: e.label,
        avatarIdx: e.avatarIdx,
        panel: e.panel,
        stake: e.stake,
        cashedOutAt: e.cashedOutAt,
        winAmount: e.winAmount,
        isFreeBet: e.isFreeBet,
        isYou: false,
      });
    }

    return {
      onlineCount: base.onlineCount,
      totalBets: base.totalBets,
      cashedOutCount: base.cashedOutCount,
      totalWinKes: base.totalWinKes,
      bets,
      previousRound: base.previousRound,
      topWins: base.topWins,
    };
  }

  interface CrashSseSubscriber {
    res: express.Response;
    viewerId: string;
    lastRoomVersion: number;
    lastRoomSentAtMs: number;
    lastViewerRefreshAtMs: number;
  }
  const crashSseClientsByGame = new Map<string, Set<CrashSseSubscriber>>();
  const crashSseTimersByGame = new Map<string, NodeJS.Timeout>();

  function ensureCrashStreamTicker(gameId: string) {
    if (crashSseTimersByGame.has(gameId)) return;
    let lastRoundKey = '';
    let lastPhase = '';

    const timer = setInterval(() => {
      const subs = crashSseClientsByGame.get(gameId);
      if (!subs || subs.size === 0) {
        clearInterval(timer);
        crashSseTimersByGame.delete(gameId);
        return;
      }

      const now = Date.now();
      const state = casinoEngine.getPublicCrashState(gameId, now);
      const roomBase = getCachedCrashRoomBase(gameId, state.roundKey);
      const phaseOrRoundChanged = state.roundKey !== lastRoundKey || state.phase !== lastPhase;
      lastRoundKey = state.roundKey;
      lastPhase = state.phase;

      // Refresh active SSE viewers cleanly before TTL expiry
      for (const sub of subs) {
        if (sub.viewerId && now - sub.lastViewerRefreshAtMs >= 8000) {
          sub.lastViewerRefreshAtMs = now;
          const map = crashRoomViewers.get(gameId);
          if (map) map.set(sub.viewerId, now);
        }
      }
      pruneCrashViewersIfDue(gameId, now);

      const basePayloadStr = JSON.stringify(state);

      for (const sub of Array.from(subs)) {
        const needsRoom =
          phaseOrRoundChanged ||
          sub.lastRoomVersion !== roomBase.version ||
          now - sub.lastRoomSentAtMs >= 1500;
        let encoded: string;
        if (needsRoom) {
          sub.lastRoomVersion = roomBase.version;
          sub.lastRoomSentAtMs = now;
          const liveRoom = buildCrashLiveRoomSnapshot(gameId, state.roundKey, sub.viewerId);
          encoded = `event: crashState\ndata: ${JSON.stringify({ ...state, liveRoom })}\n\n`;
        } else {
          encoded = `event: crashState\ndata: ${basePayloadStr}\n\n`;
        }
        try {
          sub.res.write(encoded);
        } catch {
          subs.delete(sub);
        }
      }
    }, 85);
    crashSseTimersByGame.set(gameId, timer);
  }

  async function resolveCrashActor(req: express.Request): Promise<{
    actorKey: string;
    viewerId: string;
    label: string;
  }> {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const viewerId = sanitizeViewerId(body.viewerId || req.query.viewerId);
    const requestedName = typeof body.displayName === 'string' ? body.displayName : undefined;
    const authHeader = String(req.headers.authorization || '');
    if (authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice(7).trim();
      if (token) {
        try {
          const verified = await verifyFirebaseIdToken(token);
          if (verified?.uid) {
            return {
              actorKey: `u:${verified.uid}`,
              viewerId,
              label: maskPlayerAuthor(verified.uid, verified.email, requestedName),
            };
          }
        } catch {
          // Fall back cleanly to viewerId
        }
      }
    }
    const cleanReq = String(requestedName || '')
      .replace(/[\u0000-\u001F\u007F]/g, '')
      .trim()
      .slice(0, 24);
    const vKey = viewerId || 'anon';
    return {
      actorKey: `v:${vKey}`,
      viewerId,
      label: cleanReq && !cleanReq.includes('@') ? cleanReq : `swari_${vKey.slice(-4)}`,
    };
  }

  // -------------------------------------------------------------------------
  // Server-Controlled Casino Config, Crash Sync & Next-Prediction Admin API
  // -------------------------------------------------------------------------
  app.get('/api/casino/public-config', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, config: casinoEngine.getPublicConfig() });
  });

  app.get('/api/crash/stream/:gameId', (req, res) => {
    const gameId = String(req.params.gameId || 'aviator').trim().slice(0, 60);
    const viewerId = sanitizeViewerId(req.query.viewerId);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    if (viewerId) {
      touchCrashViewer(gameId, viewerId);
    }

    let subs = crashSseClientsByGame.get(gameId);
    if (!subs) {
      subs = new Set<CrashSseSubscriber>();
      crashSseClientsByGame.set(gameId, subs);
    }

    const now = Date.now();
    const state = casinoEngine.getPublicCrashState(gameId, now);
    const liveRoom = buildCrashLiveRoomSnapshot(gameId, state.roundKey, viewerId);
    const roomVer = crashLiveRoomVersion.get(gameId) || 0;
    const subscriber: CrashSseSubscriber = {
      res,
      viewerId,
      lastRoomVersion: roomVer,
      lastRoomSentAtMs: now,
      lastViewerRefreshAtMs: now,
    };
    subs.add(subscriber);

    try {
      res.write(`event: crashState\ndata: ${JSON.stringify({ ...state, liveRoom })}\n\n`);
    } catch {
      subs.delete(subscriber);
      return;
    }

    ensureCrashStreamTicker(gameId);

    req.on('close', () => {
      subs?.delete(subscriber);
      if (viewerId) {
        let stillConnected = false;
        if (subs) {
          for (const other of subs) {
            if (other.viewerId === viewerId) {
              stillConnected = true;
              break;
            }
          }
        }
        if (!stillConnected) {
          removeCrashViewer(gameId, viewerId);
        }
      }
      if (subs && subs.size === 0) {
        const t = crashSseTimersByGame.get(gameId);
        if (t) {
          clearInterval(t);
          crashSseTimersByGame.delete(gameId);
        }
        crashSseClientsByGame.delete(gameId);
      }
    });
  });

  app.get('/api/crash/public-state/:gameId', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const gameId = String(req.params.gameId || 'aviator').trim().slice(0, 60);
    const viewerId = sanitizeViewerId(req.query.viewerId);
    if (viewerId) {
      touchCrashViewer(gameId, viewerId);
    }
    const state = casinoEngine.getPublicCrashState(gameId);
    const liveRoom = buildCrashLiveRoomSnapshot(gameId, state.roundKey, viewerId);
    res.json({ ...state, liveRoom });
  });

  app.post('/api/crash/presence', express.text({ type: 'text/plain', limit: '4kb' }), (req, res) => {
    let payload: Record<string, unknown> = {};
    if (typeof req.body === 'string') {
      try {
        payload = JSON.parse(req.body) as Record<string, unknown>;
      } catch {
        payload = {};
      }
    } else if (req.body && typeof req.body === 'object') {
      payload = req.body as Record<string, unknown>;
    }
    const gameId = String(payload.gameId || '').trim().slice(0, 60);
    const viewerId = sanitizeViewerId(payload.viewerId);
    const leave = Boolean(payload.leave);
    if (gameId && viewerId) {
      if (leave) {
        removeCrashViewer(gameId, viewerId);
      } else {
        touchCrashViewer(gameId, viewerId);
      }
    }
    res.json({ ok: true, onlineCount: gameId ? getCrashOnlineCount(gameId) : 0 });
  });

  app.post('/api/crash/live-bet', async (req, res) => {
    const gameId = String(req.body?.gameId || '').trim().slice(0, 60);
    const roundKey = String(req.body?.roundKey || '').trim().slice(0, 120);
    const panel: 1 | 2 = Number(req.body?.panel) === 2 ? 2 : 1;
    const stake = Math.round((Number(req.body?.stake) || 0) * 100) / 100;
    const avatarRaw = Number(req.body?.avatarIdx);
    const avatarIdx = Number.isFinite(avatarRaw) ? Math.abs(Math.floor(avatarRaw)) % 12 : 0;
    const isFreeBet = Boolean(req.body?.isFreeBet);

    if (!gameId || !roundKey || !Number.isFinite(stake) || stake <= 0 || stake > 5_000_000) {
      res.status(400).json({ ok: false, error: 'Invalid crash live-bet payload.' });
      return;
    }

    const { actorKey, viewerId, label } = await resolveCrashActor(req);
    if (viewerId) touchCrashViewer(gameId, viewerId);

    let roundMap = crashRoundBetsStore.get(roundKey);
    if (!roundMap) {
      roundMap = new Map<string, RealCrashBetEntry>();
      crashRoundBetsStore.set(roundKey, roundMap);
    }
    const entryKey = `${actorKey}:${panel}`;
    const existing = roundMap.get(entryKey);
    const entry: RealCrashBetEntry = {
      id: `${roundKey}:${actorKey}:${panel}`,
      gameId,
      roundKey,
      actorKey,
      viewerId,
      label,
      avatarIdx,
      panel,
      stake,
      cashedOutAt: existing?.cashedOutAt ?? null,
      winAmount: existing?.winAmount ?? null,
      isFreeBet,
      placedAtMs: existing?.placedAtMs ?? Date.now(),
      cashedOutAtMs: existing?.cashedOutAtMs ?? null,
    };
    roundMap.set(entryKey, entry);
    bumpCrashRoomVersion(gameId);
    broadcastRealtimeEvent('crashLiveRoom', { gameId, roundKey });
    res.json({ ok: true, id: entry.id, totalBets: roundMap.size });
  });

  app.post('/api/crash/live-bet/cancel', async (req, res) => {
    const gameId = String(req.body?.gameId || '').trim().slice(0, 60);
    const roundKey = String(req.body?.roundKey || '').trim().slice(0, 120);
    const panel: 1 | 2 = Number(req.body?.panel) === 2 ? 2 : 1;
    if (!gameId || !roundKey) {
      res.status(400).json({ ok: false, error: 'Missing gameId or roundKey.' });
      return;
    }
    const { actorKey, viewerId } = await resolveCrashActor(req);
    if (viewerId) touchCrashViewer(gameId, viewerId);
    const roundMap = crashRoundBetsStore.get(roundKey);
    if (roundMap) {
      roundMap.delete(`${actorKey}:${panel}`);
      bumpCrashRoomVersion(gameId);
      broadcastRealtimeEvent('crashLiveRoom', { gameId, roundKey });
    }
    res.json({ ok: true, totalBets: roundMap ? roundMap.size : 0 });
  });

  app.post('/api/crash/live-cashout', async (req, res) => {
    const gameId = String(req.body?.gameId || '').trim().slice(0, 60);
    const roundKey = String(req.body?.roundKey || '').trim().slice(0, 120);
    const panel: 1 | 2 = Number(req.body?.panel) === 2 ? 2 : 1;
    const mult = Math.max(1.01, Math.min(30000, Number(req.body?.mult) || 1.01));
    const stake = Math.max(0, Math.round((Number(req.body?.stake) || 0) * 100) / 100);
    const winAmount = Math.max(0, Math.round((Number(req.body?.winAmount) || stake * mult) * 100) / 100);
    const avatarRaw = Number(req.body?.avatarIdx);
    const avatarIdx = Number.isFinite(avatarRaw) ? Math.abs(Math.floor(avatarRaw)) % 12 : 0;

    if (!gameId || !roundKey || stake <= 0 || winAmount <= 0) {
      res.status(400).json({ ok: false, error: 'Invalid crash live-cashout payload.' });
      return;
    }

    const { actorKey, viewerId, label } = await resolveCrashActor(req);
    if (viewerId) touchCrashViewer(gameId, viewerId);

    let roundMap = crashRoundBetsStore.get(roundKey);
    if (!roundMap) {
      roundMap = new Map<string, RealCrashBetEntry>();
      crashRoundBetsStore.set(roundKey, roundMap);
    }
    const entryKey = `${actorKey}:${panel}`;
    const existing = roundMap.get(entryKey);
    const now = Date.now();
    const updated: RealCrashBetEntry = {
      id: `${roundKey}:${actorKey}:${panel}`,
      gameId,
      roundKey,
      actorKey,
      viewerId,
      label: existing?.label || label,
      avatarIdx: existing?.avatarIdx ?? avatarIdx,
      panel,
      stake: existing?.stake || stake,
      cashedOutAt: Number(mult.toFixed(2)),
      winAmount,
      isFreeBet: existing?.isFreeBet ?? false,
      placedAtMs: existing?.placedAtMs ?? now,
      cashedOutAtMs: now,
    };
    roundMap.set(entryKey, updated);

    const prevTop = crashTopWinsByGame.get(gameId) || [];
    const winEntry: RealCrashTopWinEntry = {
      id: `tw_${roundKey}_${actorKey}_${panel}`,
      gameId,
      label: updated.label,
      avatarIdx: updated.avatarIdx,
      stake: updated.stake,
      mult: Number(mult.toFixed(2)),
      winAmount,
      recordedAtMs: now,
    };
    const mergedTop = [winEntry, ...prevTop.filter((w) => w.id !== winEntry.id)]
      .sort((a, b) => b.winAmount - a.winAmount)
      .slice(0, 40);
    crashTopWinsByGame.set(gameId, mergedTop);
    persistCrashTopWinsSync();

    bumpCrashRoomVersion(gameId);
    broadcastRealtimeEvent('crashLiveRoom', { gameId, roundKey });
    res.json({ ok: true, id: updated.id, winAmount });
  });

  app.post('/api/crash/verify-round', (req, res) => {
    const roundKey = String(req.body?.roundKey || '').trim().slice(0, 120);
    if (!roundKey) {
      res.status(400).json({ ok: false, error: 'Missing roundKey.' });
      return;
    }
    const crashPoint = casinoEngine.verifyCrashedRound(roundKey);
    if (crashPoint === null) {
      res.status(404).json({ ok: false, error: 'Round not finished yet or unknown.' });
      return;
    }
    res.json({ ok: true, roundKey, crashPoint });
  });

  async function resolveCasinoPlayerKey(req: express.Request): Promise<{
    playerKey: string;
    displayName: string;
  }> {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const rawKey = typeof body.playerKey === 'string' ? body.playerKey : String(req.query.playerKey || '');
    const authHeader = String(req.headers.authorization || '');
    if (authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice(7).trim();
      if (token) {
        try {
          const verified = await verifyFirebaseIdToken(token);
          if (verified?.uid) {
            return {
              playerKey: normalizeDemoPlayerKey(`uid_${verified.uid}`),
              displayName: verified.name || (verified.email ? verified.email.split('@')[0] : 'SwariBet Player'),
            };
          }
        } catch {
          // Fall back cleanly to guest demo playerKey
        }
      }
    }
    return {
      playerKey: normalizeDemoPlayerKey(rawKey || req.ip || 'guest'),
      displayName: 'Demo Player',
    };
  }

  app.get('/api/casino/demo-wallet', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const { playerKey, displayName } = await resolveCasinoPlayerKey(req);
      const wallet = await getOrCreateDemoWallet(playerKey, displayName);
      const history = await getPlayerCasinoHistory(playerKey, 20);
      res.json({ ok: true, wallet, history });
    } catch (err) {
      res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'Failed to load demo wallet.' });
    }
  });

  app.post('/api/casino/demo-wallet/refill', async (req, res) => {
    try {
      const { playerKey, displayName } = await resolveCasinoPlayerKey(req);
      const wallet = await refillDemoWallet(playerKey, displayName);
      const history = await getPlayerCasinoHistory(playerKey, 20);
      res.json({ ok: true, wallet, history });
    } catch (err) {
      res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'Failed to refill demo chips.' });
    }
  });

  app.post('/api/casino/demo-wallet/delta', async (req, res) => {
    try {
      const { playerKey, displayName } = await resolveCasinoPlayerKey(req);
      const delta = Math.round((Number(req.body?.delta) || 0) * 100) / 100;
      const gameId = String(req.body?.gameId || 'casino').trim().slice(0, 60);
      const gameTitle = String(req.body?.gameTitle || gameId).trim().slice(0, 80);
      const engine = (String(req.body?.engine || 'crash').trim().slice(0, 24) || 'crash') as Parameters<
        typeof applyDemoRoundSettlement
      >[0]['engine'];
      const label = String(req.body?.label || gameTitle).trim().slice(0, 160);
      if (!Number.isFinite(delta) || Math.abs(delta) > 5_000_000) {
        res.status(400).json({ ok: false, error: 'Invalid demo balance delta.' });
        return;
      }
      const stake = delta < 0 ? Math.abs(delta) : 0;
      const payout = delta > 0 ? delta : 0;
      const proof = crypto
        .createHash('sha256')
        .update(`${playerKey}:${gameId}:${delta}:${Date.now()}`)
        .digest('hex')
        .slice(0, 24);
      const settled = await applyDemoRoundSettlement({
        playerKey,
        displayName,
        gameId,
        gameTitle,
        engine,
        stake,
        payout,
        multiplier: payout > 0 ? Number(req.body?.multiplier || 1) : 0,
        outcomeSummary: label,
        rngProofHash: proof,
        skipHistory: delta === 0,
      });
      if (!settled.ok) {
        res.status(400).json({ ok: false, error: settled.error });
        return;
      }
      res.json({ ok: true, wallet: settled.wallet, historyItem: settled.historyItem });
    } catch (err) {
      res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'Demo delta failed.' });
    }
  });

  app.get('/api/casino/history', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const { playerKey } = await resolveCasinoPlayerKey(req);
      const limit = Number(req.query.limit) || 25;
      const history = await getPlayerCasinoHistory(playerKey, limit);
      res.json({ ok: true, history });
    } catch (err) {
      res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'History query failed.' });
    }
  });

  app.post('/api/casino/history', async (req, res) => {
    try {
      const { playerKey } = await resolveCasinoPlayerKey(req);
      const gameId = String(req.body?.gameId || '').trim().slice(0, 60);
      if (!gameId) {
        res.status(400).json({ ok: false, error: 'Missing gameId.' });
        return;
      }
      const gameObj = CASINO_GAMES.find((g) => g.id === gameId);
      const item = await recordCasinoHistoryEntry({
        playerKey,
        walletMode: req.body?.walletMode === 'real' ? 'real' : 'demo',
        gameId,
        gameTitle: String(req.body?.gameTitle || gameObj?.title || gameId).slice(0, 80),
        engine: (gameObj?.engine || String(req.body?.engine || 'slot')) as Parameters<
          typeof recordCasinoHistoryEntry
        >[0]['engine'],
        stake: Number(req.body?.stake) || 0,
        payout: Number(req.body?.payout) || 0,
        multiplier: Number(req.body?.multiplier) || 0,
        outcomeSummary: String(req.body?.outcomeSummary || 'Round Completed').slice(0, 200),
        rngProofHash: String(req.body?.rngProofHash || 'client-verified').slice(0, 48),
        balanceAfter: typeof req.body?.balanceAfter === 'number' ? req.body.balanceAfter : null,
      });
      res.json({ ok: true, historyItem: item });
    } catch (err) {
      res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'Failed to log history.' });
    }
  });

  app.post('/api/casino/play', async (req, res) => {
    try {
      const gameId = String(req.body?.gameId || '').trim().slice(0, 60);
      if (!gameId) {
        res.status(400).json({ ok: false, error: 'Missing casino gameId.' });
        return;
      }
      const gameObj = CASINO_GAMES.find((g) => g.id === gameId);
      if (!gameObj) {
        res.status(404).json({ ok: false, error: 'Unknown casino game.' });
        return;
      }
      const walletMode: 'demo' | 'real' = req.body?.walletMode === 'real' ? 'real' : 'demo';
      const stake = Math.round((Number(req.body?.stake) || 0) * 100) / 100;
      const action = String(req.body?.action || 'play').trim();
      const betParams =
        req.body?.betParams && typeof req.body.betParams === 'object'
          ? (req.body.betParams as Record<string, unknown>)
          : {};
      const { playerKey, displayName } = await resolveCasinoPlayerKey(req);

      // Stateful 2-step Video Poker (Deal -> Draw)
      if (gameObj.engine === 'videopoker') {
        if (action === 'deal') {
          if (!Number.isFinite(stake) || stake < 1 || stake > 5_000_000) {
            res.status(400).json({ ok: false, error: 'Invalid stake amount.' });
            return;
          }
          const dealt = casinoEngine.startVideoPokerRound(playerKey, gameId, stake);
          if (!dealt.ok) {
            res.status(dealt.paused ? 423 : 400).json(dealt);
            return;
          }
          let wallet = undefined;
          if (walletMode === 'demo') {
            const deb = await applyDemoRoundSettlement({
              playerKey,
              displayName,
              gameId,
              gameTitle: gameObj.title,
              engine: 'videopoker',
              stake,
              payout: 0,
              multiplier: 0,
              outcomeSummary: 'Video Poker Deal',
              rngProofHash: dealt.rngProofHash,
              skipHistory: true,
            });
            if (!deb.ok) {
              res.status(400).json({ ok: false, error: deb.error });
              return;
            }
            wallet = deb.wallet;
          }
          res.json({ ...dealt, wallet });
          return;
        }

        if (action === 'draw') {
          const roundId = String(req.body?.roundId || '');
          const heldIndices = Array.isArray(req.body?.heldIndices)
            ? req.body.heldIndices.map((n: unknown) => Number(n))
            : [];
          const drawn = casinoEngine.drawVideoPokerRound(playerKey, roundId, heldIndices);
          if (!drawn.ok) {
            res.status(400).json(drawn);
            return;
          }
          if (walletMode === 'demo') {
            const credited = await applyDemoRoundSettlement({
              playerKey,
              displayName,
              gameId,
              gameTitle: gameObj.title,
              engine: 'videopoker',
              stake: 0,
              payout: drawn.payout,
              multiplier: drawn.multiplier,
              outcomeSummary: `${drawn.handName} (${drawn.multiplier}x)`,
              rngProofHash: drawn.rngProofHash,
            });
            if (!credited.ok) {
              res.status(400).json({ ok: false, error: credited.error });
              return;
            }
            res.json({ ...drawn, wallet: credited.wallet, historyItem: credited.historyItem });
            return;
          }
          const historyItem = await recordCasinoHistoryEntry({
            playerKey,
            walletMode: 'real',
            gameId,
            gameTitle: gameObj.title,
            engine: 'videopoker',
            stake: drawn.stake,
            payout: drawn.payout,
            multiplier: drawn.multiplier,
            outcomeSummary: `${drawn.handName} (${drawn.multiplier}x)`,
            rngProofHash: drawn.rngProofHash,
          });
          res.json({ ...drawn, historyItem });
          return;
        }
      }

      // Stateful Multi-step Hi-Lo (Start -> Guess / Cashout)
      if (gameObj.engine === 'hilo') {
        if (action === 'start') {
          if (!Number.isFinite(stake) || stake < 1 || stake > 5_000_000) {
            res.status(400).json({ ok: false, error: 'Invalid stake amount.' });
            return;
          }
          const started = casinoEngine.startHiLoRound(playerKey, gameId, stake);
          if (!started.ok) {
            res.status(started.paused ? 423 : 400).json(started);
            return;
          }
          let wallet = undefined;
          if (walletMode === 'demo') {
            const deb = await applyDemoRoundSettlement({
              playerKey,
              displayName,
              gameId,
              gameTitle: gameObj.title,
              engine: 'hilo',
              stake,
              payout: 0,
              multiplier: 0,
              outcomeSummary: 'Hi-Lo Round Start',
              rngProofHash: started.rngProofHash,
              skipHistory: true,
            });
            if (!deb.ok) {
              res.status(400).json({ ok: false, error: deb.error });
              return;
            }
            wallet = deb.wallet;
          }
          res.json({ ...started, wallet });
          return;
        }

        if (action === 'guess' || action === 'cashout') {
          const roundId = String(req.body?.roundId || '');
          const choice =
            req.body?.choice === 'lower'
              ? 'lower'
              : req.body?.choice === 'equal'
              ? 'equal'
              : 'higher';
          const step = casinoEngine.stepHiLoRound(playerKey, roundId, action, choice);
          if (!step.ok) {
            res.status(400).json(step);
            return;
          }
          if (step.finished) {
            const safePayout = Number(step.payout || 0);
            const safeMult = Number(step.multiplier || 0);
            const safeStake = Number(step.stake || 0);
            const summary = step.won
              ? `Hi-Lo Cashout · ${step.streak} streak (${safeMult}x)`
              : `Hi-Lo Missed at card ${step.currentCard.label} (streak ${step.streak})`;
            if (walletMode === 'demo') {
              const settled = await applyDemoRoundSettlement({
                playerKey,
                displayName,
                gameId,
                gameTitle: gameObj.title,
                engine: 'hilo',
                stake: 0,
                payout: safePayout,
                multiplier: safeMult,
                outcomeSummary: summary,
                rngProofHash: step.rngProofHash,
              });
              if (!settled.ok) {
                res.status(400).json({ ok: false, error: settled.error });
                return;
              }
              res.json({ ...step, wallet: settled.wallet, historyItem: settled.historyItem });
              return;
            }
            const historyItem = await recordCasinoHistoryEntry({
              playerKey,
              walletMode: 'real',
              gameId,
              gameTitle: gameObj.title,
              engine: 'hilo',
              stake: safeStake,
              payout: safePayout,
              multiplier: safeMult,
              outcomeSummary: summary,
              rngProofHash: step.rngProofHash,
            });
            res.json({ ...step, historyItem });
            return;
          }
          res.json(step);
          return;
        }
      }

      // Single-step Authoritative Play
      if (!Number.isFinite(stake) || stake < 1 || stake > 5_000_000) {
        res.status(400).json({ ok: false, error: 'Invalid stake amount.' });
        return;
      }
      if (gameObj.engine === 'keno') {
        const spots = Array.isArray(betParams.spots) ? betParams.spots : [];
        if (spots.length < 1 || spots.length > 10) {
          res.status(400).json({ ok: false, error: 'Select between 1 and 10 Keno numbers.' });
          return;
        }
      }

      const evaluated = casinoEngine.evaluateAuthoritativeSingleRound(gameId, stake, betParams);
      if (!evaluated.ok) {
        res.status(evaluated.paused ? 423 : 400).json(evaluated);
        return;
      }

      if (walletMode === 'demo') {
        const settled = await applyDemoRoundSettlement({
          playerKey,
          displayName,
          gameId,
          gameTitle: gameObj.title,
          engine: evaluated.engine,
          stake,
          payout: evaluated.payout,
          multiplier: evaluated.multiplier,
          outcomeSummary: evaluated.outcomeSummary,
          rngProofHash: evaluated.rngProofHash,
        });
        if (!settled.ok) {
          res.status(400).json({ ok: false, error: settled.error });
          return;
        }
        res.json({
          ...evaluated,
          wallet: settled.wallet,
          historyItem: settled.historyItem,
        });
        return;
      }

      const historyItem = await recordCasinoHistoryEntry({
        playerKey,
        walletMode: 'real',
        gameId,
        gameTitle: gameObj.title,
        engine: evaluated.engine,
        stake,
        payout: evaluated.payout,
        multiplier: evaluated.multiplier,
        outcomeSummary: evaluated.outcomeSummary,
        rngProofHash: evaluated.rngProofHash,
      });
      res.json({ ...evaluated, historyItem });
    } catch (err) {
      res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'Casino play failed.' });
    }
  });

  app.post('/api/casino/outcome', (req, res) => {
    const gameId = String(req.body?.gameId || '').trim().slice(0, 60);
    if (!gameId) {
      res.status(400).json({ ok: false, error: 'Missing casino gameId.' });
      return;
    }
    const betParams =
      req.body?.betParams && typeof req.body.betParams === 'object' ? req.body.betParams : {};
    const result = casinoEngine.resolveRoundOutcome(gameId, betParams as Record<string, unknown>);
    if (!result.ok) {
      res.status(423).json(result);
      return;
    }
    res.json(result);
  });

  app.get('/api/admin/casino-control', requireFirebaseAuth, requireAdminAuth, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, snapshot: casinoEngine.getAdminSnapshot() });
  });

  app.put('/api/admin/casino-control', requireFirebaseAuth, requireAdminAuth, (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const snapshot = casinoEngine.updateSettings(
      body as Parameters<ServerCasinoControlEngine['updateSettings']>[0]
    );
    void syncCasinoGameSettingsToNeon(casinoEngine.exportGameSettingsForNeon()).catch(() => {});
    res.json({ ok: true, snapshot });
  });

  app.post('/api/admin/casino-control/predict', requireFirebaseAuth, requireAdminAuth, (req, res) => {
    const gameId = String(req.body?.gameId || '').trim().slice(0, 60);
    const clear = Boolean(req.body?.clear);
    if (!gameId) {
      res.status(400).json({ ok: false, error: 'Missing gameId.' });
      return;
    }
    if (clear) {
      casinoEngine.clearForcedPredictions(gameId);
      res.json({ ok: true, snapshot: casinoEngine.getAdminSnapshot() });
      return;
    }
    const payload =
      req.body?.payload && typeof req.body.payload === 'object'
        ? (req.body.payload as Record<string, unknown>)
        : {};
    const label = typeof req.body?.label === 'string' ? req.body.label : undefined;
    const result = casinoEngine.queueForcedPrediction(gameId, payload, label);
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    res.json({ ok: true, result, snapshot: casinoEngine.getAdminSnapshot() });
  });

  // -------------------------------------------------------------------------
  // Live Support Desk + 3 Specialized Gemini AI Support Agents (.data/support_chats.json)
  // -------------------------------------------------------------------------
  type SupportChannel = 'admin' | 'odds' | 'mpesa' | 'casino';
  interface SupportMessage {
    id: string;
    sender: 'user' | 'admin' | 'ai';
    channel: SupportChannel;
    agentName?: string;
    text: string;
    createdAtIso: string;
  }
  interface SupportThread {
    threadId: string;
    displayName: string;
    phoneNumber?: string;
    unreadForAdmin: boolean;
    updatedAtIso: string;
    messages: SupportMessage[];
  }

  const supportChatsFile = path.join(dataDir, 'support_chats.json');
  const supportThreadsStore = new Map<string, SupportThread>();

  try {
    if (fs.existsSync(supportChatsFile)) {
      const parsed = JSON.parse(fs.readFileSync(supportChatsFile, 'utf8')) as SupportThread[];
      if (Array.isArray(parsed)) {
        for (const t of parsed) {
          if (t?.threadId && Array.isArray(t.messages)) {
            supportThreadsStore.set(t.threadId, t);
          }
        }
      }
    }
  } catch {
    // Ignore unreadable cache
  }

  function persistSupportChatsSync() {
    try {
      if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
      fs.writeFileSync(
        supportChatsFile,
        JSON.stringify(Array.from(supportThreadsStore.values()).slice(-500), null, 2)
      );
    } catch {
      // Non-fatal
    }
  }

  const AI_SUPPORT_AGENTS: Record<
    Exclude<SupportChannel, 'admin'>,
    { name: string; systemInstruction: string }
  > = {
    odds: {
      name: 'Leo · Sports & Odds AI',
      systemInstruction:
        'You are Leo, a crisp, helpful Kenyan sportsbook specialist on SwariBet.',
    },
    mpesa: {
      name: 'Amani · M-Pesa & Wallet AI',
      systemInstruction:
        'You are Amani, the SwariBet SasaPay/M-Pesa and wallet specialist.',
    },
    casino: {
      name: 'Zuri · Casino & Jackpots AI',
      systemInstruction:
        'You are Zuri, SwariBet Crash, Casino & All-Games concierge.',
    },
  };

  function buildSupportSystemInstruction(channel: Exclude<SupportChannel, 'admin'>): string {
    const limits = sasaPayStore.getSettings().limits;
    const gameCatalog = CASINO_GAMES.map(
      (g) => `${g.title} (${g.category}, RTP ${g.rtp}, min stake KES ${g.minBet})`
    ).join('; ');
    const baseRole = AI_SUPPORT_AGENTS[channel].systemInstruction;
    return `${baseRole}
Official SwariBet facts (always use these exact values):
- Brand: ${siteConfig.siteName || 'SwariBet'} (swaribet.shop), licensed and regulated in Kenya by BCLB under license **BCLB 42098** (18+ only, play responsibly).
- Support email: support@swaribet.shop.
- Payments (SasaPay): M-PESA (NetworkCode 63902), Airtel Money (63903), SasaPay Wallet (0).
- Live limits: Minimum Deposit KES ${limits.minDeposit}, Maximum Deposit KES ${limits.maxDeposit.toLocaleString()}. Minimum Withdrawal KES ${limits.minWithdraw}, Maximum Withdrawal KES ${limits.maxWithdraw.toLocaleString()}.
- Deposits and withdrawals are processed automatically through enabled payment gateways; do not quote internal fee breakdowns unless asked by an admin.
- Sports & Jackpots: Live & pre-match Football, Basketball, Tennis, and Cricket (1X2, Double Chance, BTTS, Over/Under, Accumulators/Multibets settled after the official final whistle), Daily Jackpot, Mega Jackpot, and Virtual Sports Leagues.
- Complete Casino & Crash Games Catalog: ${gameCatalog}.
Keep replies warm, accurate, concise (2–4 sentences unless listing games), and never invent games or promise guaranteed winnings. If a player has a stuck payment or needs account-level action, invite them to switch to the **Live Admin Support** tab.`;
  }

  async function resolveSupportCaller(req: express.Request): Promise<{
    threadId: string;
    displayName: string;
    phoneNumber?: string;
  } | null> {
    const authHeader = req.headers.authorization || '';
    if (authHeader.startsWith('Bearer ')) {
      try {
        const user = await verifyFirebaseIdToken(authHeader.slice(7).trim());
        return {
          threadId: `user_${user.uid}`,
          displayName: String(req.body?.displayName || req.query?.displayName || user.name || 'Player')
            .trim()
            .slice(0, 60),
          phoneNumber: user.phoneNumber || String(req.body?.phoneNumber || req.query?.phoneNumber || '').trim().slice(0, 20) || undefined,
        };
      } catch {
        // Fall through to guest ID if present
      }
    }
    const rawGuest = String(req.body?.sessionId || req.query?.sessionId || '')
      .trim()
      .replace(/[^a-zA-Z0-9_-]/g, '');
    if (rawGuest.length >= 6 && rawGuest.length <= 64) {
      return {
        threadId: `guest_${rawGuest}`,
        displayName: String(req.body?.displayName || req.query?.displayName || 'Guest Visitor')
          .trim()
          .slice(0, 60),
        phoneNumber: undefined,
      };
    }
    return null;
  }

  // -------------------------------------------------------------------------
  // Server-Only Admin-Managed Gemini AI Key Store (Never returned raw to client)
  // -------------------------------------------------------------------------
  const AI_CONFIG_FILE = path.join(DATA_DIR, 'ai_config.json');
  let storedGeminiApiKey = '';
  let storedGeminiUpdatedAtIso = '';
  try {
    if (fs.existsSync(AI_CONFIG_FILE)) {
      const parsedAi = JSON.parse(fs.readFileSync(AI_CONFIG_FILE, 'utf8')) as {
        geminiApiKey?: string;
        updatedAtIso?: string;
      };
      if (typeof parsedAi?.geminiApiKey === 'string') {
        storedGeminiApiKey = parsedAi.geminiApiKey.trim();
        storedGeminiUpdatedAtIso = String(parsedAi.updatedAtIso || '');
      }
    }
  } catch {
    // Non-fatal
  }

  function persistAiConfigSync() {
    try {
      if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
      const tmp = `${AI_CONFIG_FILE}.${process.pid}.tmp`;
      fs.writeFileSync(
        tmp,
        JSON.stringify(
          { geminiApiKey: storedGeminiApiKey, updatedAtIso: storedGeminiUpdatedAtIso },
          null,
          2
        ),
        { mode: 0o600 }
      );
      fs.renameSync(tmp, AI_CONFIG_FILE);
    } catch {
      // Non-fatal
    }
  }

  function maskGeminiKey(key: string): string {
    const clean = String(key || '').trim();
    if (!clean) return '';
    if (clean.length <= 8) return '••••••••';
    return `${clean.slice(0, 4)}••••${clean.slice(-4)}`;
  }

  function formatGeminiApiError(
    err: unknown,
    source?: 'admin' | 'env' | 'none'
  ): string {
    const anyErr = err as {
      status?: number;
      statusCode?: number;
      body?: string;
      message?: string;
      error?: { message?: string; status?: string; code?: number };
    };
    const statusCode = Number(anyErr?.statusCode || anyErr?.status || anyErr?.error?.code || 0);
    let detail = '';

    if (typeof anyErr?.body === 'string' && anyErr.body.trim()) {
      try {
        const parsed = JSON.parse(anyErr.body) as {
          error?: { message?: string; status?: string };
          message?: string;
        };
        detail = String(parsed?.error?.message || parsed?.message || '').trim();
      } catch {
        detail = anyErr.body.trim().slice(0, 240);
      }
    }
    if (!detail && anyErr?.error?.message) {
      detail = String(anyErr.error.message).trim();
    }
    if (!detail && err instanceof Error && err.message) {
      const cleaned = err.message
        .replace(/\s*\{\s*"httpMeta"\s*:[\s\S]*$/i, '')
        .trim();
      detail = cleaned || err.message.trim();
    }
    if (!detail) {
      detail = 'Gemini API request failed.';
    }

    const lower = detail.toLowerCase();
    const looksLikeBadKey =
      lower.includes('api key') ||
      lower.includes('api_key_invalid') ||
      lower.includes('invalid key') ||
      statusCode === 401 ||
      statusCode === 403 ||
      (statusCode === 400 && source === 'admin' && !storedGeminiApiKey.startsWith('AIza') && !storedGeminiApiKey.startsWith('AQ.'));

    const hasEnvKey = Boolean(String(process.env.GEMINI_API_KEY || '').trim());
    if (looksLikeBadKey) {
      if (source === 'admin' && hasEnvKey) {
        return `Invalid Gemini API key (${statusCode || 400}: ${detail}). Click Clear to use the server GEMINI_API_KEY secret configured in Settings > Secrets.`;
      }
      return `Gemini API key rejected (${statusCode || 400}: ${detail}). Verify your key in Settings > Secrets (or paste a valid Gemini API key).`;
    }
    if (statusCode === 429 || lower.includes('resource_exhausted') || lower.includes('quota')) {
      return `Gemini API quota exceeded (429): ${detail}. Check your key tier in Settings > Secrets.`;
    }
    if (statusCode === 404 || lower.includes('not_found')) {
      return `Gemini model unavailable (404): ${detail}.`;
    }
    return statusCode ? `${statusCode}: ${detail}` : detail;
  }

  async function resolveGeminiApiKey(): Promise<{ key: string; source: 'admin' | 'env' | 'none' }> {
    if (storedGeminiApiKey) {
      return { key: storedGeminiApiKey, source: 'admin' };
    }
    const envKey = String(process.env.GEMINI_API_KEY || '').trim();
    if (envKey) {
      return { key: envKey, source: 'env' };
    }
    const remote = await readAdminDoc<{ geminiApiKey?: string; updatedAtIso?: string }>(
      'adminIntegrations',
      'aiConfig'
    ).catch(() => null);
    if (remote?.geminiApiKey && String(remote.geminiApiKey).trim()) {
      storedGeminiApiKey = String(remote.geminiApiKey).trim();
      storedGeminiUpdatedAtIso = String(remote.updatedAtIso || new Date().toISOString());
      persistAiConfigSync();
      return { key: storedGeminiApiKey, source: 'admin' };
    }
    return { key: '', source: 'none' };
  }

  app.get('/api/admin/ai-config', requireFirebaseAuth, requireAdminAuth, async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const resolved = await resolveGeminiApiKey();
    res.json({
      ok: true,
      configured: Boolean(resolved.key),
      source: resolved.source,
      maskedHint: maskGeminiKey(resolved.key),
      updatedAtIso: storedGeminiUpdatedAtIso,
    });
  });

  app.put('/api/admin/ai-config', requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    const authUser = (req as express.Request & { authUser: { uid: string; email?: string } }).authUser;
    let rawKey = typeof req.body?.apiKey === 'string' ? req.body.apiKey.trim() : '';
    rawKey = rawKey.replace(/^GEMINI_API_KEY\s*=\s*/i, '').replace(/^['"]+|['"]+$/g, '').trim();
    const clear = Boolean(req.body?.clear);
    if (!clear && (rawKey.length < 16 || rawKey === 'MY_GEMINI_API_KEY')) {
      res.status(400).json({ ok: false, error: 'Enter a valid Gemini API key (or use Clear to remove).' });
      return;
    }
    storedGeminiApiKey = clear ? '' : rawKey.slice(0, 256);
    storedGeminiUpdatedAtIso = new Date().toISOString();
    persistAiConfigSync();
    await mirrorAdminDocSet('adminIntegrations', 'aiConfig', {
      geminiApiKey: storedGeminiApiKey,
      updatedAtIso: storedGeminiUpdatedAtIso,
    }).catch(() => {});
    recordFinancialAudit({
      event: 'config_updated',
      reference: `AI-${Date.now().toString(36).toUpperCase()}`,
      uid: authUser.uid,
      actorEmail: authUser.email,
      status: clear ? 'cleared' : 'configured',
      note: clear ? 'Cleared Admin Gemini API key.' : 'Updated Admin Gemini API key (stored server-side only).',
    });
    const resolved = await resolveGeminiApiKey();
    res.json({
      ok: true,
      configured: Boolean(resolved.key),
      source: resolved.source,
      maskedHint: maskGeminiKey(resolved.key),
      updatedAtIso: storedGeminiUpdatedAtIso,
    });
  });

  app.post('/api/admin/ai-config/test', requireFirebaseAuth, requireAdminAuth, async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const resolved = await resolveGeminiApiKey();
    const freeAiStatus = getFreeAiStatus(Boolean(resolved.key));
    if (!freeAiStatus.anyConfigured) {
      res.status(400).json({ ok: false, error: 'No AI provider is configured yet.' });
      return;
    }
    const result = await generateFreeAiText({
      geminiApiKey: resolved.key,
      prompt: 'Reply with OK',
      maxTokens: 32,
    });
    if (!result.ok) {
      res.status(502).json({
        ok: false,
        error: result.error || 'AI provider test failed.',
        attempts: result.attempts,
      });
      return;
    }
    res.json({
      ok: true,
      source: resolved.source,
      provider: result.provider,
      model: result.model,
      reply: (result.text || 'OK').trim().slice(0, 80),
    });
  });

  // Stateless Gemini AI Support Specialist Proxy (chat history persisted in Firebase Firestore)
  app.post('/api/support/ai', async (req, res) => {
    const channelRaw = String(req.body?.channel || '');
    if (channelRaw !== 'odds' && channelRaw !== 'mpesa' && channelRaw !== 'casino') {
      res.status(400).json({ ok: false, error: 'Invalid AI specialist channel.' });
      return;
    }
    const text = String(req.body?.text || '').trim().slice(0, 1200);
    if (!text) {
      res.status(400).json({ ok: false, error: 'Message cannot be empty.' });
      return;
    }
    const { key: apiKey } = await resolveGeminiApiKey();
    if (!getFreeAiStatus(Boolean(apiKey)).anyConfigured) {
      res.status(503).json({
        ok: false,
        error: 'AI assistant is currently unavailable. Add a free AI provider in Admin AI Providers or switch to Live Admin Support.',
      });
      return;
    }

    const agent = AI_SUPPORT_AGENTS[channelRaw];
    const rawHistory = Array.isArray(req.body?.history) ? req.body.history : [];
    const historyLines = rawHistory
      .slice(-8)
      .map((m: Record<string, unknown>) => {
        const senderLabel = m.sender === 'user' ? 'Player' : agent.name;
        return `${senderLabel}: ${String(m.text || '').slice(0, 600)}`;
      })
      .join('\n');

    const promptInput = historyLines
      ? `${historyLines}\nPlayer: ${text}`.slice(-6000)
      : `Player: ${text}`;
    const aiRes = await generateFreeAiText({
      geminiApiKey: apiKey,
      prompt: promptInput,
      systemInstruction: buildSupportSystemInstruction(channelRaw),
      maxTokens: 420,
    });
    if (!aiRes.ok) {
      res.status(502).json({
        ok: false,
        error: `AI assistant error: ${aiRes.error || 'temporarily unavailable'}`,
      });
      return;
    }
    const replyText = aiRes.text?.trim() || 'How else can I assist you on SwariBet today?';
    res.json({ ok: true, agentName: agent.name, replyText, provider: aiRes.provider });
  });

  app.get('/api/support/thread', async (req, res) => {
    const caller = await resolveSupportCaller(req);
    if (!caller) {
      res.status(400).json({ ok: false, error: 'Missing support session identifier.' });
      return;
    }
    const existing = supportThreadsStore.get(caller.threadId) || {
      threadId: caller.threadId,
      displayName: caller.displayName,
      phoneNumber: caller.phoneNumber,
      unreadForAdmin: false,
      updatedAtIso: new Date().toISOString(),
      messages: [],
    };
    res.json({ ok: true, thread: existing });
  });

  app.post('/api/support/message', async (req, res) => {
    const caller = await resolveSupportCaller(req);
    if (!caller) {
      res.status(400).json({ ok: false, error: 'Missing support session identifier.' });
      return;
    }

    const channelRaw = String(req.body?.channel || 'admin');
    const channel: SupportChannel =
      channelRaw === 'odds' || channelRaw === 'mpesa' || channelRaw === 'casino'
        ? channelRaw
        : 'admin';
    const text = String(req.body?.text || '').trim().slice(0, 1200);
    if (!text) {
      res.status(400).json({ ok: false, error: 'Message cannot be empty.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const thread: SupportThread = supportThreadsStore.get(caller.threadId) || {
      threadId: caller.threadId,
      displayName: caller.displayName,
      phoneNumber: caller.phoneNumber,
      unreadForAdmin: false,
      updatedAtIso: nowIso,
      messages: [],
    };

    if (caller.displayName) thread.displayName = caller.displayName;
    if (caller.phoneNumber) thread.phoneNumber = caller.phoneNumber;

    const userMsg: SupportMessage = {
      id: `msg_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      sender: 'user',
      channel,
      text,
      createdAtIso: nowIso,
    };
    thread.messages = [...thread.messages, userMsg].slice(-80);
    thread.updatedAtIso = nowIso;

    if (channel === 'admin') {
      thread.unreadForAdmin = true;
      supportThreadsStore.set(caller.threadId, thread);
      persistSupportChatsSync();
      res.json({ ok: true, thread });
      return;
    }

    const { key: apiKey } = await resolveGeminiApiKey();
    if (!getFreeAiStatus(Boolean(apiKey)).anyConfigured) {
      supportThreadsStore.set(caller.threadId, thread);
      persistSupportChatsSync();
      res.status(503).json({
        ok: false,
        error: 'AI assistant is currently unavailable. Add a free AI provider in Admin AI Providers or switch to Live Admin Support.',
        thread,
      });
      return;
    }

    const agent = AI_SUPPORT_AGENTS[channel];
    try {
      const historyLines = thread.messages
        .filter((m) => m.channel === channel)
        .slice(-8)
        .map((m) => `${m.sender === 'user' ? 'Player' : agent.name}: ${m.text}`)
        .join('\n');

      const aiRes = await generateFreeAiText({
        geminiApiKey: apiKey,
        prompt: historyLines ? `${historyLines}\nPlayer: ${text}`.slice(-6000) : `Player: ${text}`,
        systemInstruction: buildSupportSystemInstruction(channel),
        maxTokens: 420,
      });
      if (!aiRes.ok) {
        throw new Error(aiRes.error || 'AI provider temporarily unavailable');
      }

      const replyText = aiRes.text?.trim() || 'How else can I assist you on SwariBet today?';

      const aiMsg: SupportMessage = {
        id: `msg_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        sender: 'ai',
        channel,
        agentName: agent.name,
        text: replyText,
        createdAtIso: new Date().toISOString(),
      };
      thread.messages = [...thread.messages, aiMsg].slice(-80);
      thread.updatedAtIso = aiMsg.createdAtIso;
      supportThreadsStore.set(caller.threadId, thread);
      persistSupportChatsSync();
      res.json({ ok: true, thread });
    } catch (err) {
      supportThreadsStore.set(caller.threadId, thread);
      persistSupportChatsSync();
      res.status(502).json({
        ok: false,
        error: `AI assistant error: ${formatGeminiApiError(err)}`,
        thread,
      });
    }
  });

  app.get('/api/admin/support/threads', requireFirebaseAuth, requireAdminAuth, (_req, res) => {
    const threads = Array.from(supportThreadsStore.values())
      .filter((t) => t.messages.some((m) => m.channel === 'admin'))
      .sort((a, b) => b.updatedAtIso.localeCompare(a.updatedAtIso));
    res.json({ ok: true, threads });
  });

  app.post('/api/admin/support/reply', requireFirebaseAuth, requireAdminAuth, (req, res) => {
    const threadId = String(req.body?.threadId || '').trim();
    const text = String(req.body?.text || '').trim().slice(0, 1500);
    if (!threadId || !text) {
      res.status(400).json({ ok: false, error: 'Thread ID and reply text are required.' });
      return;
    }
    const thread = supportThreadsStore.get(threadId);
    if (!thread) {
      res.status(404).json({ ok: false, error: 'Support conversation not found.' });
      return;
    }
    const replyMsg: SupportMessage = {
      id: `msg_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      sender: 'admin',
      channel: 'admin',
      agentName: 'Support Desk',
      text,
      createdAtIso: new Date().toISOString(),
    };
    thread.messages = [...thread.messages, replyMsg].slice(-80);
    thread.unreadForAdmin = false;
    thread.updatedAtIso = replyMsg.createdAtIso;
    supportThreadsStore.set(threadId, thread);
    persistSupportChatsSync();
    res.json({ ok: true, thread });
  });

  function safeHexCompare(a: string, b: string): boolean {
    const cleanA = a.replace(/^sha256=/i, '').trim().toLowerCase();
    const cleanB = b.replace(/^sha256=/i, '').trim().toLowerCase();
    if (!cleanA || cleanA.length !== cleanB.length) return false;
    try {
      return crypto.timingSafeEqual(Buffer.from(cleanA, 'utf8'), Buffer.from(cleanB, 'utf8'));
    } catch {
      return false;
    }
  }

  function formatDarajaTimestamp(d = new Date()): string {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
  }

  function buildEffectiveIntegrationStatus() {
    const payCfg = getPaymentConfig();
    const sprtCfg = getSportsConfig();
    return {
      paymentConfigured: payCfg.depositConfigured,
      withdrawConfigured: payCfg.withdrawConfigured,
      webhookConfigured: payCfg.webhookConfigured,
      paymentBaseUrl: payCfg.baseUrl,
      activeGateways: payCfg.activeGateways,
      sportsKeyConfigured: Boolean(sprtCfg.apiKey),
      sportsBaseUrl: sprtCfg.baseUrl,
      envSportsFallback: Boolean((process.env.SPORTSCORE_API_KEY || '').trim()),
    };
  }

  // -------------------------------------------------------------------------
  // Admin API Integrations Routes (4 Independent Payment Gateways & Sports API)
  // -------------------------------------------------------------------------
  app.get('/api/admin/firebase/status', requireFirebaseAuth, requireAdminAuth, async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const health = await checkAdminDatabaseAccess();
      res.json({
        ok: true,
        authProjectId: AUTH_FIREBASE_CONFIG.projectId,
        authDatabaseId: AUTH_FIREBASE_CONFIG.firestoreDatabaseId,
        ...health,
      });
    } catch (err) {
      res.json({
        ok: true,
        authProjectId: AUTH_FIREBASE_CONFIG.projectId,
        authDatabaseId: AUTH_FIREBASE_CONFIG.firestoreDatabaseId,
        projectId: AUTH_FIREBASE_CONFIG.projectId,
        primary: {
          projectId: AUTH_FIREBASE_CONFIG.projectId,
          databaseId: AUTH_FIREBASE_CONFIG.firestoreDatabaseId,
          configured: true,
          status: 'error',
          message: err instanceof Error ? err.message.slice(0, 120) : 'Check failed',
        },
        secondary: {
          projectId: FIREBASE_PROJECT_ID,
          databaseId: FIREBASE_DATABASE_ID,
          configured: true,
          status: 'error',
          message: 'Check failed',
        },
      });
    }
  });

  // Strictly read-only diagnostic endpoint returning exact gRPC/HTTP error codes & latency
  app.get('/api/admin/firebase/diagnose', requireFirebaseAuth, requireAdminAuth, async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const report = await diagnoseFirestoreConnections();
      res.json({
        ok: true,
        ...report,
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message.slice(0, 240) : 'Diagnostic probe failed.',
      });
    }
  });

  app.post('/api/admin/firebase/sync', requireFirebaseAuth, requireAdminAuth, async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const effectiveStatus = buildEffectiveIntegrationStatus();
      const [siteRes, intRes, health] = await Promise.all([
        mirrorAdminDocSet('siteConfig', 'public', siteConfig as unknown as Record<string, unknown>),
        mirrorAdminDocSet(
          'adminIntegrations',
          'config',
          adminIntegrationsStore as unknown as Record<string, unknown>
        ),
        checkAdminDatabaseAccess(),
        mirrorAdminDocSet('paymentConfig', 'public', {
          primaryProvider: adminIntegrationsStore.payment.primaryProvider,
          paymentConfigured: Boolean(effectiveStatus.paymentConfigured),
          withdrawConfigured: Boolean(effectiveStatus.withdrawConfigured),
          webhookConfigured: Boolean(effectiveStatus.webhookConfigured),
          sportsKeyConfigured: Boolean(effectiveStatus.sportsKeyConfigured),
          activeGateways: Array.isArray(effectiveStatus.activeGateways)
            ? effectiveStatus.activeGateways.slice(0, 16)
            : [],
          updatedAtIso: adminIntegrationsStore.updatedAtIso,
        }).catch(() => ({ mirroredCount: 0 })),
      ]);
      res.json({
        ok: true,
        siteConfigMirrored: siteRes.mirroredCount,
        integrationsMirrored: intRes.mirroredCount,
        authProjectId: AUTH_FIREBASE_CONFIG.projectId,
        authDatabaseId: AUTH_FIREBASE_CONFIG.firestoreDatabaseId,
        ...health,
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message.slice(0, 140) : 'Database sync failed.',
      });
    }
  });

  // Server-only Firebase Service Account JSON management (never sends private key to browsers)
  app.get('/api/admin/firebase/service-account', requireFirebaseAuth, requireAdminAuth, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      serviceAccount: getServiceAccountStatus(),
      secondaryServiceAccount: getSecondaryServiceAccountStatus(),
    });
  });

  // Public non-secret Firebase web SDK configuration (never includes private keys, Neon URL, or payment secrets)
  app.get('/api/firebase/public-config', async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    await getStoredFirebaseEnvStatusAsync().catch(() => {});
    const pushCfg = await getPushConfig().catch(() => ({ vapidPublicKey: '' }));
    res.json({
      ok: true,
      firebaseConfig: getPublicFirebaseWebConfig(pushCfg.vapidPublicKey || undefined),
    });
  });

  app.post('/api/admin/firebase/service-account', requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const authUser = (req as express.Request & { authUser: { uid: string; email?: string } }).authUser;
    try {
      const target: 'primary' | 'secondary' =
        req.body?.target === 'secondary' ? 'secondary' : 'primary';
      const rawJson = req.body?.serviceAccountJson;
      const saved = await saveServiceAccountJson(rawJson, target, authUser.email || authUser.uid);
      if (!saved.ok) {
        res.status(400).json({ ok: false, error: saved.error });
        return;
      }
      const health = await checkAdminDatabaseAccess();
      res.json({
        ok: true,
        ...health,
        target,
        serviceAccount: getServiceAccountStatus(),
        secondaryServiceAccount: getSecondaryServiceAccountStatus(),
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message.slice(0, 140) : 'Failed to store service-account JSON.',
      });
    }
  });

  app.delete('/api/admin/firebase/service-account', requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const target: 'primary' | 'secondary' =
        req.query.target === 'secondary' || req.body?.target === 'secondary'
          ? 'secondary'
          : 'primary';
      await deleteServiceAccountJson(target);
      const health = await checkAdminDatabaseAccess();
      res.json({
        ok: true,
        ...health,
        target,
        serviceAccount: getServiceAccountStatus(),
        secondaryServiceAccount: getSecondaryServiceAccountStatus(),
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message.slice(0, 140) : 'Failed to remove service-account JSON.',
      });
    }
  });

  // Save/inspect Firebase web configuration & secret settings (persisted in Neon PostgreSQL + server fallback)
  app.get('/api/admin/firebase/env', requireFirebaseAuth, requireAdminAuth, async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const [pushCfg, env] = await Promise.all([getPushConfig(), getStoredFirebaseEnvStatusAsync()]);
    const storage = getFirebaseEnvStorageBackend();
    res.json({
      ok: true,
      storageBackend: storage.backend,
      storageLabel: storage.label,
      env: {
        ...env,
        FIREBASE_VAPID_KEY: env.FIREBASE_VAPID_KEY || pushCfg.vapidPublicKey || '',
        VITE_FIREBASE_VAPID_KEY: env.VITE_FIREBASE_VAPID_KEY || pushCfg.vapidPublicKey || '',
      },
      serviceAccount: getServiceAccountStatus(),
      secondaryServiceAccount: getSecondaryServiceAccountStatus(),
    });
  });

  app.post('/api/admin/firebase/env', requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const authUser = (req as express.Request & { authUser: { uid: string; email?: string } }).authUser;
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const strOrUndef = (k: string): string | undefined =>
        typeof body[k] === 'string' ? (body[k] as string) : undefined;

      // Save service account JSONs if provided (encrypted in Neon / server private folder; never echoed back to clients)
      const saPrimaryRaw = strOrUndef('FIREBASE_SERVICE_ACCOUNT_JSON')?.trim();
      if (saPrimaryRaw) {
        const saRes = await saveServiceAccountJson(saPrimaryRaw, 'primary', authUser.email || authUser.uid);
        if (!saRes.ok) {
          res.status(400).json({ ok: false, error: `FIREBASE_SERVICE_ACCOUNT_JSON: ${saRes.error}` });
          return;
        }
      }
      const saSecondaryRaw = strOrUndef('FIREBASE_SECONDARY_SERVICE_ACCOUNT_JSON')?.trim();
      if (saSecondaryRaw) {
        const saRes = await saveServiceAccountJson(saSecondaryRaw, 'secondary', authUser.email || authUser.uid);
        if (!saRes.ok) {
          res.status(400).json({
            ok: false,
            error: `FIREBASE_SECONDARY_SERVICE_ACCOUNT_JSON: ${saRes.error}`,
          });
          return;
        }
      }

      // Sync public VAPID key into push config if either key field was provided
      const incomingViteVapid = strOrUndef('VITE_FIREBASE_VAPID_KEY');
      const incomingVapid = strOrUndef('FIREBASE_VAPID_KEY');
      const hasVapidField = incomingVapid !== undefined || incomingViteVapid !== undefined;
      const preferredVapid =
        incomingVapid && incomingVapid.trim()
          ? incomingVapid.trim()
          : incomingViteVapid && incomingViteVapid.trim()
          ? incomingViteVapid.trim()
          : hasVapidField
          ? ''
          : undefined;
      if (preferredVapid !== undefined) {
        const pushSaved = await savePushConfig({ vapidPublicKey: preferredVapid });
        if (!pushSaved.ok) {
          res.status(400).json({ ok: false, error: `VAPID key error: ${pushSaved.error}` });
          return;
        }
        process.env.FIREBASE_VAPID_KEY = pushSaved.settings.vapidPublicKey;
        process.env.VITE_FIREBASE_VAPID_KEY = pushSaved.settings.vapidPublicKey;
      }

      const savedEnv = await saveFirebaseEnvSettings({
        FIREBASE_API_KEY: strOrUndef('FIREBASE_API_KEY'),
        FIREBASE_AUTH_DOMAIN: strOrUndef('FIREBASE_AUTH_DOMAIN'),
        FIREBASE_PROJECT_ID: strOrUndef('FIREBASE_PROJECT_ID'),
        FIREBASE_DATABASE_URL: strOrUndef('FIREBASE_DATABASE_URL'),
        FIREBASE_STORAGE_BUCKET: strOrUndef('FIREBASE_STORAGE_BUCKET'),
        FIREBASE_MESSAGING_SENDER_ID: strOrUndef('FIREBASE_MESSAGING_SENDER_ID'),
        FIREBASE_APP_ID: strOrUndef('FIREBASE_APP_ID'),
        FIREBASE_MEASUREMENT_ID: strOrUndef('FIREBASE_MEASUREMENT_ID'),
        FIREBASE_DATABASE_ID: strOrUndef('FIREBASE_DATABASE_ID'),
        FIREBASE_SECONDARY_PROJECT_ID: strOrUndef('FIREBASE_SECONDARY_PROJECT_ID'),
        FIREBASE_SECONDARY_DATABASE_ID: strOrUndef('FIREBASE_SECONDARY_DATABASE_ID'),
        FIREBASE_VAPID_KEY:
          preferredVapid !== undefined ? (process.env.FIREBASE_VAPID_KEY ?? '') : undefined,
        VITE_FIREBASE_VAPID_KEY:
          preferredVapid !== undefined ? (process.env.VITE_FIREBASE_VAPID_KEY ?? '') : undefined,
        updatedBy: authUser.email || authUser.uid,
      });
      if (!savedEnv.ok) {
        res.status(400).json({ ok: false, error: savedEnv.error });
        return;
      }

      syncAllowedFirebaseProjects();
      const [health, storage] = await Promise.all([
        checkAdminDatabaseAccess(),
        Promise.resolve(getFirebaseEnvStorageBackend()),
      ]);
      res.json({
        ok: true,
        storageBackend: storage.backend,
        storageLabel: storage.label,
        env: savedEnv.env,
        ...health,
        serviceAccount: getServiceAccountStatus(),
        secondaryServiceAccount: getSecondaryServiceAccountStatus(),
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message.slice(0, 180) : 'Failed to save Firebase settings.',
      });
    }
  });

  app.post('/api/admin/firebase/test', requireFirebaseAuth, requireAdminAuth, async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const report = await testFirebaseConnectivity();
      res.status(report.ok ? 200 : 400).json(report);
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message.slice(0, 180) : 'Firebase connection test failed.',
      });
    }
  });

  // Multi-Database Cloud Backup & Failover (MongoDB / Firestore Mongo API, Turso, Neon Postgres)
  app.get('/api/admin/free-db/status', requireFirebaseAuth, requireAdminAuth, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, status: getFreeDbPublicStatus() });
  });

  app.post('/api/admin/free-db/config', requireFirebaseAuth, requireAdminAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = (req.body || {}) as Record<string, unknown>;
    const strOrUndef = (k: string): string | undefined =>
      typeof body[k] === 'string' ? (body[k] as string) : undefined;
    const saved = saveFreeDbConfig({
      tursoUrl: strOrUndef('tursoUrl'),
      tursoAuthToken: strOrUndef('tursoAuthToken'),
      neonDatabaseUrl: strOrUndef('neonDatabaseUrl'),
      mongoUri: strOrUndef('mongoUri'),
    });
    if (!saved.ok) {
      res.status(400).json({ ok: false, error: saved.error });
      return;
    }
    res.json({ ok: true, status: saved.status });
  });

  app.post('/api/admin/free-db/test', requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const rawProvider = String(req.body?.provider || '').trim().toLowerCase();
    if (rawProvider !== 'turso' && rawProvider !== 'neon' && rawProvider !== 'mongodb') {
      res.status(400).json({ ok: false, error: 'Unsupported database provider.' });
      return;
    }
    const result = await testFreeDbProvider(rawProvider as FreeExternalDbProvider);
    res.status(result.ok ? 200 : 400).json(result);
  });

  app.delete('/api/admin/free-db/:provider', requireFirebaseAuth, requireAdminAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const rawProvider = String(req.params.provider || '').trim().toLowerCase();
    if (rawProvider !== 'turso' && rawProvider !== 'neon' && rawProvider !== 'mongodb') {
      res.status(400).json({ ok: false, error: 'Unsupported database provider.' });
      return;
    }
    const status = clearFreeDbProvider(rawProvider as FreeExternalDbProvider);
    res.json({ ok: true, status });
  });

  app.post('/api/admin/free-db/sync-now', requireFirebaseAuth, requireAdminAuth, async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const currentStatus = getFreeDbPublicStatus();
    if (currentStatus.activeCount === 0) {
      res.status(400).json({
        ok: false,
        error: 'Configure at least one backup database (MongoDB, Turso, or Neon) first.',
      });
      return;
    }
    try {
      let syncedCount = 0;
      const siteSync = await mirrorRecordToFreeDbs('siteConfig', 'public', siteConfig);
      if (siteSync.synced.length > 0) syncedCount += 1;
      const intSync = await mirrorRecordToFreeDbs('adminIntegrations', 'config', adminIntegrationsStore);
      if (intSync.synced.length > 0) syncedCount += 1;

      const walletList = Array.from(playersWalletStore.values()).slice(0, 150);
      for (const w of walletList) {
        const wr = await mirrorRecordToFreeDbs('wallets', w.uid, w);
        if (wr.synced.length > 0) syncedCount += 1;
      }

      const uniqueLedger = new Map<string, PaymentLedgerEntry>();
      for (const item of paymentLedger.values()) {
        if (item?.reference && !uniqueLedger.has(item.reference)) {
          uniqueLedger.set(item.reference, item);
        }
      }
      const ledgerList = Array.from(uniqueLedger.values())
        .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
        .slice(0, 80);
      for (const entry of ledgerList) {
        const lr = await mirrorRecordToFreeDbs('paymentLedger', entry.reference, entry);
        if (lr.synced.length > 0) syncedCount += 1;
      }

      res.json({
        ok: true,
        syncedRecords: syncedCount,
        activeDatabases: currentStatus.activeCount,
        message: `Synced ${syncedCount} records across ${currentStatus.activeCount} connected free database(s).`,
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Manual multi-DB sync failed.',
      });
    }
  });

  // Admin payment ledger search, callback audit log & live provider verification
  app.get('/api/admin/payments', requireFirebaseAuth, requireAdminAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const q = String(req.query.q || '').trim().toLowerCase();
    const statusFilter = String(req.query.status || 'all').trim().toLowerCase();
    const unique = new Map<string, PaymentLedgerEntry>();
    for (const entry of paymentLedger.values()) {
      if (entry?.reference && !unique.has(entry.reference)) {
        unique.set(entry.reference, entry);
      }
    }
    const allEntries = Array.from(unique.values()).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    let pending = 0;
    let completed = 0;
    let failed = 0;
    let completedVolume = 0;
    for (const e of allEntries) {
      if (e.status === 'pending') pending += 1;
      else if (e.status === 'completed') {
        completed += 1;
        if (e.type === 'deposit') completedVolume += Number(e.amount || 0);
      } else if (e.status === 'failed') failed += 1;
    }

    const filtered = allEntries
      .filter((e) => (statusFilter === 'all' ? true : e.status === statusFilter))
      .filter((e) => {
        if (!q) return true;
        return (
          e.reference.toLowerCase().includes(q) ||
          (e.receiptNumber || '').toLowerCase().includes(q) ||
          (e.providerRef || '').toLowerCase().includes(q) ||
          (e.phone || '').toLowerCase().includes(q) ||
          (e.uid || '').toLowerCase().includes(q)
        );
      })
      .slice(0, 120);

    res.json({
      ok: true,
      summary: {
        total: allEntries.length,
        pending,
        completed,
        failed,
        completedVolume: Number(completedVolume.toFixed(2)),
      },
      payments: filtered,
    });
  });

  app.get('/api/admin/payments/callbacks', requireFirebaseAuth, requireAdminAuth, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, logs: paymentCallbackLogs.slice(0, 100) });
  });

  app.post('/api/admin/payments/:reference/verify', requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const authUser = (req as express.Request & { authUser: { uid: string; email?: string } }).authUser;
    const ref = String(req.params.reference || '').trim();
    const entry = paymentLedger.get(ref);
    if (!entry) {
      res.status(404).json({ ok: false, error: 'Transaction reference not found.' });
      return;
    }
    if (entry.status !== 'pending') {
      res.json({
        ok: true,
        status: entry.status,
        receiptNumber: entry.receiptNumber,
        resultDesc: entry.resultDesc || `Already marked ${entry.status}.`,
        walletCreditStatus: entry.walletCreditStatus || (entry.status === 'completed' ? 'credited' : 'pending'),
        walletCreditError: entry.walletCreditError,
        verificationChecks: entry.verificationChecks,
        alreadyFinalized: true,
      });
      return;
    }
    const cfg = getGatewayRuntimeConfig(entry.provider);
    if (entry.provider === 'sasapay') {
      if (!cfg.apiKey || !cfg.secretKey) {
        res.status(400).json({ ok: false, error: 'SasaPay Client ID / Secret are not configured.' });
        return;
      }
      try {
        const outcome = await verifyAndFinalizeSasaPayDeposit(entry, cfg, `admin:${authUser.email || authUser.uid}`);
        recordFinancialAudit({
          event:
            outcome.verification.action === 'credit'
              ? 'deposit_completed'
              : outcome.verification.action === 'fail'
              ? 'deposit_failed'
              : 'deposit_initiated',
          reference: entry.reference,
          uid: entry.uid,
          actorEmail: authUser.email,
          channel: entry.channel,
          networkCode: entry.networkCode,
          amount: entry.amount,
          currency: entry.currency || 'KES',
          status: entry.status,
          note: `Admin manual recheck: ${outcome.reason}`,
        });
        res.json({
          ok: true,
          status: entry.status,
          receiptNumber: entry.receiptNumber,
          resultDesc: entry.resultDesc,
          verificationError: entry.verificationError,
          verificationChecks: outcome.verification.checks,
          walletCreditStatus: entry.walletCreditStatus,
          walletCreditError: entry.walletCreditError,
          httpStatus: outcome.httpStatus,
        });
        return;
      } catch (err) {
        res.status(502).json({
          ok: false,
          error: err instanceof Error ? err.message : 'Could not query SasaPay transaction status.',
        });
        return;
      }
    }
    res.json({
      ok: true,
      status: entry.status,
      receiptNumber: entry.receiptNumber,
      resultDesc: entry.resultDesc || 'Automatic server-side verification supports SasaPay transactions.',
    });
  });

  app.get('/api/admin/integrations', requireFirebaseAuth, requireAdminAuth, async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const hasLocalKeys =
      Boolean(adminIntegrationsStore.sports.apiKey) ||
      Object.values(adminIntegrationsStore.payment.gateways).some(
        (g) => Boolean(g.apiKey || g.secretKey)
      );
    const remote = await readAdminDoc<Partial<AdminIntegrationsStore>>(
      'adminIntegrations',
      'config'
    ).catch(() => null);
    const remoteNewer =
      remote?.payment?.gateways &&
      (Date.parse(String(remote.updatedAtIso || '')) || 0) >
        (Date.parse(String(adminIntegrationsStore.updatedAtIso || '')) || 0);
    if (!hasLocalKeys || remoteNewer) {
      if (remote?.payment?.gateways) {
        const defs = defaultAdminIntegrations();
        adminIntegrationsStore = {
          payment: {
            primaryProvider: remote.payment.primaryProvider || defs.payment.primaryProvider,
            gateways: {
              sasapay: sanitizeGatewayConfig('sasapay', remote.payment.gateways.sasapay || {}, defs.payment.gateways.sasapay),
              astropay: sanitizeGatewayConfig('astropay', remote.payment.gateways.astropay || {}, defs.payment.gateways.astropay),
              paystack: sanitizeGatewayConfig('paystack', remote.payment.gateways.paystack || {}, defs.payment.gateways.paystack),
              daraja: sanitizeGatewayConfig('daraja', remote.payment.gateways.daraja || {}, defs.payment.gateways.daraja),
              custom: sanitizeGatewayConfig('custom', remote.payment.gateways.custom || {}, defs.payment.gateways.custom),
            },
          },
          sports: remote.sports
            ? {
                provider: remote.sports.provider === 'custom' ? 'custom' : 'sportscore',
                baseUrl: String(remote.sports.baseUrl || defs.sports.baseUrl),
                apiKey: String(remote.sports.apiKey || ''),
                apiKeyHeader: sanitizeHeaderName(remote.sports.apiKeyHeader, 'X-Api-Key'),
                liveEndpoint: sanitizeApiPath(remote.sports.liveEndpoint, defs.sports.liveEndpoint),
                fixturesEndpoint: sanitizeApiPath(remote.sports.fixturesEndpoint, defs.sports.fixturesEndpoint),
              }
            : adminIntegrationsStore.sports,
          updatedAtIso: String(remote.updatedAtIso || new Date().toISOString()),
        };
        persistAdminIntegrationsSync();
      }
    }
    res.json({
      ok: true,
      integrations: adminIntegrationsStore,
      effectiveStatus: buildEffectiveIntegrationStatus(),
    });
  });

  app.put('/api/admin/integrations', requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const rawPayment = (body.payment || {}) as Record<string, unknown>;
    const rawSports = (body.sports || {}) as Record<string, unknown>;

    const defs = defaultAdminIntegrations();
    const rawSportsBaseUrl = String(rawSports.baseUrl || '').trim();
    const baseSportsCheck = rawSportsBaseUrl
      ? validateUserProvidedApiBaseUrl(rawSportsBaseUrl)
      : { ok: true as const, url: defs.sports.baseUrl };
    if (!baseSportsCheck.ok) {
      res.status(400).json({ ok: false, error: `Sports API: ${baseSportsCheck.error}` });
      return;
    }
    const nextGateways: PaymentGatewaysMap = {
      sasapay: adminIntegrationsStore.payment.gateways.sasapay,
      astropay: adminIntegrationsStore.payment.gateways.astropay,
      paystack: adminIntegrationsStore.payment.gateways.paystack,
      daraja: adminIntegrationsStore.payment.gateways.daraja,
      custom: adminIntegrationsStore.payment.gateways.custom,
    };

    const incomingGateways = (rawPayment.gateways || {}) as Partial<
      Record<PaymentProviderId, Partial<PaymentGatewayConfig>>
    >;

    for (const pid of ['sasapay', 'astropay', 'paystack', 'daraja', 'custom'] as PaymentProviderId[]) {
      const incoming = incomingGateways[pid];
      if (!incoming) continue;
      if (incoming.baseUrl !== undefined) {
        const check = validateUserProvidedApiBaseUrl(String(incoming.baseUrl || ''));
        if (!check.ok) {
          res.status(400).json({ ok: false, error: `${pid.toUpperCase()} Base URL: ${check.error}` });
          return;
        }
      }
      if (incoming.callbackUrl !== undefined && String(incoming.callbackUrl || '').trim()) {
        const cbCheck = validateUserProvidedApiBaseUrl(String(incoming.callbackUrl || ''));
        if (!cbCheck.ok) {
          res.status(400).json({ ok: false, error: `${pid.toUpperCase()} Callback URL: ${cbCheck.error}` });
          return;
        }
      }
      if (incoming.ipnUrl !== undefined && String(incoming.ipnUrl || '').trim()) {
        const ipnCheck = validateUserProvidedApiBaseUrl(String(incoming.ipnUrl || ''));
        if (!ipnCheck.ok) {
          res.status(400).json({ ok: false, error: `${pid.toUpperCase()} IPN URL: ${ipnCheck.error}` });
          return;
        }
      }
      nextGateways[pid] = sanitizeGatewayConfig(pid, incoming, nextGateways[pid]);
    }

    const reqPrimary = String(rawPayment.primaryProvider || adminIntegrationsStore.payment.primaryProvider || 'sasapay').toLowerCase();
    const primaryProvider: PaymentProviderId =
      reqPrimary === 'astropay' || reqPrimary === 'paystack' || reqPrimary === 'daraja' || reqPrimary === 'custom'
        ? reqPrimary
        : 'sasapay';

    const nextSports: SportsApiIntegrationConfig = rawSports && Object.keys(rawSports).length > 0
      ? {
          provider: rawSports.provider === 'custom' ? 'custom' : 'sportscore',
          baseUrl: baseSportsCheck.url || defs.sports.baseUrl,
          apiKey:
            rawSports.apiKey !== undefined
              ? String(rawSports.apiKey || '').trim().slice(0, 500)
              : adminIntegrationsStore.sports.apiKey,
          apiKeyHeader: sanitizeHeaderName(rawSports.apiKeyHeader, 'X-Api-Key'),
          liveEndpoint: sanitizeApiPath(rawSports.liveEndpoint, '/api/v1/{sport}/live'),
          fixturesEndpoint: sanitizeApiPath(
            rawSports.fixturesEndpoint,
            '/api/v1/fixtures?sport={sport}&date={date}&limit=500'
          ),
        }
      : adminIntegrationsStore.sports;

    adminIntegrationsStore = {
      payment: {
        primaryProvider,
        gateways: nextGateways,
      },
      sports: nextSports,
      updatedAtIso: new Date().toISOString(),
    };
    const effectiveStatus = buildEffectiveIntegrationStatus();
    const [mirrorRes] = await Promise.all([
      mirrorAdminDocSet(
        'adminIntegrations',
        'config',
        adminIntegrationsStore as unknown as Record<string, unknown>
      ).catch((err: unknown): { mirroredCount: number; lastError?: string } => ({
        mirroredCount: 0,
        lastError: err instanceof Error ? err.message.slice(0, 140) : 'Mirror failed',
      })),
      mirrorAdminDocSet('paymentConfig', 'public', {
        primaryProvider: adminIntegrationsStore.payment.primaryProvider,
        paymentConfigured: Boolean(effectiveStatus.paymentConfigured),
        withdrawConfigured: Boolean(effectiveStatus.withdrawConfigured),
        webhookConfigured: Boolean(effectiveStatus.webhookConfigured),
        sportsKeyConfigured: Boolean(effectiveStatus.sportsKeyConfigured),
        activeGateways: Array.isArray(effectiveStatus.activeGateways)
          ? effectiveStatus.activeGateways.slice(0, 16)
          : [],
        updatedAtIso: adminIntegrationsStore.updatedAtIso,
      }).catch((): { mirroredCount: number; lastError?: string } => ({ mirroredCount: 0 })),
    ]);

    try {
      if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(
        API_INTEGRATIONS_FILE,
        JSON.stringify(adminIntegrationsStore, null, 2),
        { mode: 0o600 }
      );
    } catch {
      // Non-fatal runtime cache write error
    }
    void mirrorRecordToFreeDbs('adminIntegrations', 'config', adminIntegrationsStore).catch(() => {});

    // Clear sportsbook and jackpot caches so updated Sports API config applies immediately
    for (const k of Array.from(cache.keys())) {
      if (k.startsWith('sportscore_') || k.startsWith('jackpot_pools_')) {
        cache.delete(k);
      }
    }
    lastFinishedSyncAt = 0;
    broadcastRealtimeEvent('paymentConfig', { updatedAtIso: adminIntegrationsStore.updatedAtIso });

    res.json({
      ok: true,
      firebaseSaved: mirrorRes.mirroredCount > 0,
      mirroredCount: mirrorRes.mirroredCount,
      ...(mirrorRes.lastError ? { firebaseError: mirrorRes.lastError } : {}),
      integrations: adminIntegrationsStore,
      effectiveStatus,
    });
  });

  app.post('/api/admin/integrations/test-sports', requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    const raw = (req.body || {}) as Record<string, unknown>;
    const current = getSportsConfig(req);
    const explicitInput = typeof raw.baseUrl === 'string' ? raw.baseUrl.trim() : '';
    if (explicitInput) {
      const baseCheck = validateUserProvidedApiBaseUrl(explicitInput);
      if (!baseCheck.ok) {
        res.status(400).json({ ok: false, error: baseCheck.error });
        return;
      }
    }

    const requestOrigin = extractRequestOrigin(req.headers);
    const resolvedBase = resolveSportsApiBaseUrl({
      explicitBaseUrl: explicitInput,
      savedBaseUrl: explicitInput ? '' : current.baseUrl,
      env: process.env as Record<string, string | undefined>,
      requestOrigin,
      isProduction: process.env.NODE_ENV === 'production',
    });

    if (!resolvedBase.ok) {
      console.warn('[Sports API Test] Configuration error:', resolvedBase.error);
      res.status(400).json({ ok: false, error: resolvedBase.error });
      return;
    }

    const baseUrl = resolvedBase.baseUrl;
    const apiKey =
      typeof raw.apiKey === 'string' && raw.apiKey.trim() ? raw.apiKey.trim().slice(0, 500) : current.apiKey;
    const apiKeyHeader = sanitizeHeaderName(raw.apiKeyHeader, current.apiKeyHeader);
    const fixturesEndpoint = sanitizeApiPath(raw.fixturesEndpoint, current.fixturesEndpoint);
    const testDate = getNairobiDateISO(0);

    let builtTarget: { url: string; pathname: string; searchParams: Record<string, string> };
    try {
      builtTarget = buildFixturesRequestUrl({
        baseUrl,
        endpointTemplate: fixturesEndpoint,
        sport: 'football',
        date: testDate,
        limit: 500,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid fixtures endpoint configuration.';
      console.warn('[Sports API Test] Failed to construct fixtures URL:', msg);
      res.status(400).json({ ok: false, error: msg });
      return;
    }

    const safeTargetLog = redactUrlForLogs(builtTarget.url);
    const startedAt = Date.now();
    console.info(
      `[Sports API Test] Probing ${safeTargetLog} (baseSource=${resolvedBase.source}, provider=${String(raw.provider || current.provider)})`
    );

    try {
      const headers: Record<string, string> = { Accept: 'application/json' };
      if (apiKey) {
        if (apiKeyHeader.toLowerCase() === 'authorization' && !apiKey.toLowerCase().startsWith('bearer ')) {
          headers[apiKeyHeader] = `Bearer ${apiKey}`;
        } else {
          headers[apiKeyHeader] = apiKey;
        }
      }

      const response = await fetch(builtTarget.url, {
        headers,
        signal: AbortSignal.timeout(10000),
      });
      const latencyMs = Date.now() - startedAt;

      if (!response.ok) {
        const bodySnippet = (await response.text().catch(() => '')).slice(0, 200);
        console.warn(
          `[Sports API Test] HTTP ${response.status} from ${safeTargetLog} (${latencyMs}ms): ${bodySnippet}`
        );
        res.status(502).json({
          ok: false,
          error: `Sports API returned HTTP ${response.status} from ${safeTargetLog}.`,
          testedUrl: safeTargetLog,
          httpStatus: response.status,
        });
        return;
      }

      const contentType = String(response.headers.get('content-type') || '');
      const rawText = await response.text();
      if (!contentType.includes('application/json') && rawText.trim().startsWith('<')) {
        console.warn(
          `[Sports API Test] Expected JSON but received HTML/text from ${safeTargetLog} (${latencyMs}ms).`
        );
        res.status(502).json({
          ok: false,
          error: `Sports API returned HTML instead of JSON from ${safeTargetLog}. Verify the backend route /api/v1/fixtures and SPORTS_API_BASE_URL.`,
          testedUrl: safeTargetLog,
        });
        return;
      }

      const json = JSON.parse(rawText) as
        | unknown[]
        | { ok?: boolean; count?: number; matches?: unknown[]; response?: unknown[]; data?: unknown[] };
      const count = Array.isArray(json)
        ? json.length
        : Array.isArray(json?.matches)
        ? json.matches.length
        : Array.isArray(json?.response)
        ? json.response.length
        : Array.isArray(json?.data)
        ? json.data.length
        : typeof json?.count === 'number'
        ? json.count
        : 0;

      console.info(
        `[Sports API Test] Success ${safeTargetLog} -> ${count} football fixture(s) (${latencyMs}ms).`
      );
      res.json({
        ok: true,
        message: `Connected to ${baseUrl} · ${count} football fixture(s) returned for ${testDate} (${latencyMs}ms).`,
        count,
        testedUrl: safeTargetLog,
        sport: builtTarget.searchParams.sport || 'football',
        date: builtTarget.searchParams.date || testDate,
        limit: Number(builtTarget.searchParams.limit || 500),
        baseSource: resolvedBase.source,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sports API test failed.';
      console.error(`[Sports API Test] Connection failed for ${safeTargetLog}:`, msg);
      res.status(502).json({
        ok: false,
        error: `Connection failed for ${safeTargetLog}: ${msg}`,
        testedUrl: safeTargetLog,
      });
    }
  });

  // Cached public outbound IP detection (used for payment provider IP whitelisting such as SasaPay)
  let cachedOutboundIp: { ip: string; checkedAt: number; source: string } | null = null;
  const OUTBOUND_IP_TTL_MS = 5 * 60 * 1000;
  const isValidPublicIpLiteral = (value: string): boolean => {
    const clean = value.trim();
    if (!clean || clean.length > 64) return false;
    // IPv4 check (reject private, loopback, link-local, carrier-grade NAT, and reserved ranges)
    const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(clean);
    if (ipv4Match) {
      const octets = ipv4Match.slice(1).map(Number);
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
    // IPv6 check (reject loopback ::1, unspecified ::, link-local fe80::, unique local fc/fd)
    if (clean.includes(':') && /^[0-9a-fA-F:]+$/.test(clean)) {
      const lower = clean.toLowerCase();
      if (lower === '::' || lower === '::1') return false;
      if (lower.startsWith('fe80:') || lower.startsWith('fc') || lower.startsWith('fd')) {
        return false;
      }
      return true;
    }
    return false;
  };

  async function detectServerOutboundIp(forceRefresh = false): Promise<{
    ip: string;
    source: string;
    checkedAtIso: string;
    reason?: string;
  }> {
    if (!forceRefresh && cachedOutboundIp && Date.now() - cachedOutboundIp.checkedAt < OUTBOUND_IP_TTL_MS) {
      return {
        ip: cachedOutboundIp.ip,
        source: cachedOutboundIp.source,
        checkedAtIso: new Date(cachedOutboundIp.checkedAt).toISOString(),
      };
    }

    const probes: Array<{ name: string; url: string; parse: (text: string) => string }> = [
      {
        name: 'ipify',
        url: 'https://api.ipify.org?format=json',
        parse: (t) => String((JSON.parse(t) as { ip?: string })?.ip || '').trim(),
      },
      {
        name: 'checkip',
        url: 'https://checkip.amazonaws.com/',
        parse: (t) => t.trim(),
      },
      {
        name: 'ifconfig',
        url: 'https://ifconfig.me/ip',
        parse: (t) => t.trim(),
      },
    ];

    const failures: string[] = [];
    for (const probe of probes) {
      try {
        const r = await fetch(probe.url, {
          headers: { Accept: 'application/json, text/plain' },
          signal: AbortSignal.timeout(4000),
        });
        if (!r.ok) {
          failures.push(`${probe.name}: HTTP ${r.status}`);
          continue;
        }
        const text = await r.text();
        const candidate = probe.parse(text);
        if (isValidPublicIpLiteral(candidate)) {
          cachedOutboundIp = { ip: candidate, checkedAt: Date.now(), source: probe.name };
          return {
            ip: candidate,
            source: probe.name,
            checkedAtIso: new Date(cachedOutboundIp.checkedAt).toISOString(),
          };
        }
        failures.push(`${probe.name}: non-public or invalid IP payload`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'connection failed';
        failures.push(`${probe.name}: ${msg.slice(0, 60)}`);
      }
    }

    return {
      ip: '',
      source: 'blocked',
      checkedAtIso: new Date().toISOString(),
      reason: failures.length
        ? `All HTTPS IP probes failed (${failures.join('; ')}). Check firewall/egress rules on your Node.js host.`
        : 'All HTTPS IP probes failed.',
    };
  }

  app.get('/api/admin/integrations/outbound-ip', requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const force = req.query.refresh === '1' || req.query.refresh === 'true';
    const result = await detectServerOutboundIp(force);
    const hasIp = Boolean(result.ip);
    res.status(hasIp ? 200 : 502).json({
      ok: hasIp,
      ip: result.ip,
      source: result.source,
      runtime: 'node_backend',
      outboundPermitted: hasIp,
      checkedAtIso: result.checkedAtIso,
      ...(hasIp
        ? {}
        : {
            error:
              result.reason ||
              'Node.js backend could not reach outbound HTTPS IP detection services.',
          }),
    });
  });

  app.post('/api/admin/integrations/test-payment', requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    const raw = (req.body || {}) as Partial<PaymentGatewayConfig>;
    const providerRaw = String(raw.provider || 'sasapay').toLowerCase();
    const provider: PaymentProviderId =
      providerRaw === 'astropay' || providerRaw === 'paystack' || providerRaw === 'daraja' || providerRaw === 'custom'
        ? providerRaw
        : 'sasapay';
    const current = getGatewayRuntimeConfig(provider);
    const merged = sanitizeGatewayConfig(provider, raw, current);

    const baseCheck = validateUserProvidedApiBaseUrl(String(raw.baseUrl || merged.baseUrl));
    if (!baseCheck.ok) {
      res.status(400).json({ ok: false, error: baseCheck.error });
      return;
    }
    const baseUrl = provider === 'sasapay' ? merged.baseUrl : baseCheck.url || merged.baseUrl;
    const apiKey = merged.apiKey;
    const secretKey = merged.secretKey;
    const authKey = secretKey || apiKey;

    if (!apiKey && !secretKey) {
      res.status(400).json({
        ok: false,
        error: `Enter ${merged.label} credentials first before testing.`,
      });
      return;
    }

    try {
      if (provider === 'sasapay') {
        const effectiveCode =
          merged.merchantCode || merged.paybillCode || merged.tillCode || '';
        if (!apiKey || !secretKey || !effectiveCode) {
          res.status(400).json({
            ok: false,
            error: 'Enter SasaPay Client ID, Client Secret, and a Paybill or Till Merchant Code.',
          });
          return;
        }
        const primaryAttempt = await sharedSasaPayAuthService.getAccessToken({
          baseUrl,
          clientId: apiKey,
          clientSecret: secretKey,
          forceRefresh: false,
        });
        if (primaryAttempt.ok) {
          res.json({
            ok: true,
            cached: primaryAttempt.cached,
            message: `SasaPay (${merged.environment}) authenticated cleanly for Merchant ${effectiveCode}${primaryAttempt.cached ? ' (reused valid token)' : ''}. No customer charge was made.`,
          });
          return;
        }

        if (primaryAttempt.throttled) {
          if (primaryAttempt.retryAfterSec > 0) {
            res.setHeader('Retry-After', String(primaryAttempt.retryAfterSec));
          }
          res.status(429).json({
            ok: false,
            throttled: true,
            temporaryUnavailable: true,
            retryAfterSec: primaryAttempt.retryAfterSec,
            error: primaryAttempt.errorMessage,
          });
          return;
        }

        // If 401/403 occurs on a standard sasapay.app host, probe the alternate environment automatically
        const isStandardHost = baseUrl.includes('sasapay.app');
        if ((primaryAttempt.status === 401 || primaryAttempt.status === 403 || primaryAttempt.status === 400) && isStandardHost) {
          const altEnv: 'sandbox' | 'production' =
            merged.environment === 'production' ? 'sandbox' : 'production';
          const altBase =
            altEnv === 'production'
              ? 'https://api.sasapay.app/api/v1'
              : 'https://sandbox.sasapay.app/api/v1';
          const altAttempt = await sharedSasaPayAuthService.getAccessToken({
            baseUrl: altBase,
            clientId: apiKey,
            clientSecret: secretKey,
            forceRefresh: false,
          });
          if (altAttempt.ok) {
            res.json({
              ok: true,
              detectedEnvironment: altEnv,
              detectedBaseUrl: altBase,
              message: `Keys authenticated in ${altEnv.toUpperCase()} mode! Auto-aligned Environment & Base URL to ${altBase} — click Save All API Settings to store.`,
            });
            return;
          }
          const egress = await detectServerOutboundIp();
          const ipHint = egress.ip
            ? ` Server outbound IP to whitelist: ${egress.ip}.`
            : ' Check your server outbound IP and ensure it is whitelisted in the SasaPay Developer Portal.';
          res.status(502).json({
            ok: false,
            outboundIp: egress.ip || undefined,
            error: `SasaPay rejected Client ID/Secret on both Sandbox and Production (${primaryAttempt.errorMessage}). Re-copy the Client ID and Client Secret directly from your SasaPay Developer Portal.${ipHint}`,
          });
          return;
        }

        const fallbackEgress =
          primaryAttempt.status === 401 || primaryAttempt.status === 403
            ? await detectServerOutboundIp()
            : null;
        res.status(primaryAttempt.status === 503 ? 503 : 502).json({
          ok: false,
          ...(fallbackEgress?.ip ? { outboundIp: fallbackEgress.ip } : {}),
          error: fallbackEgress?.ip
            ? `${primaryAttempt.errorMessage} Server outbound IP to whitelist: ${fallbackEgress.ip}.`
            : primaryAttempt.errorMessage,
        });
        return;
      }

      if (provider === 'astropay') {
        if (!apiKey || !secretKey) {
          res.status(400).json({
            ok: false,
            error: 'Enter AstroPay API Key (Merchant-Gateway-Api-Key) and Secret Key.',
          });
          return;
        }
        const astroBase = resolveAstroPayBaseUrl(baseUrl, merged.environment);
        const probe = await checkAstroPayDepositStatus({
          baseUrl: astroBase,
          apiKey,
          secretKey,
          depositExternalId: 'SWARI-CONN-PROBE',
        });
        // A 404 / "not found" response proves authentication & TLS reached AstroPay OneTouch
        const rawErr = String(probe.error || '').toLowerCase();
        if (probe.ok || rawErr.includes('not found') || rawErr.includes('404')) {
          res.json({
            ok: true,
            message: `AstroPay (${merged.environment}) connected at ${astroBase}. No customer charge was made.`,
          });
          return;
        }
        res.status(502).json({
          ok: false,
          error: probe.error || 'AstroPay authentication failed. Check API Key, Secret Key, and Environment.',
        });
        return;
      }

      if (provider === 'paystack') {
        if (!secretKey) {
          res.status(400).json({ ok: false, error: 'Enter Paystack Secret Key (sk_test_... or sk_live_...).' });
          return;
        }
        const probeRes = await fetch(`${baseUrl}/balance`, {
          headers: { Authorization: `Bearer ${secretKey}`, Accept: 'application/json' },
          signal: AbortSignal.timeout(10000),
        });
        const probeJson = (await probeRes.json().catch(() => ({}))) as {
          status?: boolean;
          message?: string;
        };
        if (!probeRes.ok || probeJson.status === false) {
          res.status(502).json({
            ok: false,
            error: probeJson.message || `Paystack authentication failed (HTTP ${probeRes.status}).`,
          });
          return;
        }
        res.json({
          ok: true,
          message: `Paystack (${merged.environment}) authenticated cleanly. Ready for Money In & Money Out.`,
        });
        return;
      }

      if (provider === 'daraja') {
        if (!apiKey || !secretKey || !merged.shortcode || !merged.passkey) {
          res.status(400).json({ ok: false, error: 'Enter Daraja Consumer Key, Consumer Secret, Business Shortcode, and Passkey.' });
          return;
        }
        const authRes = await fetch(`${baseUrl}/oauth/v1/generate?grant_type=client_credentials`, {
          headers: { Authorization: `Basic ${Buffer.from(`${apiKey}:${secretKey}`).toString('base64')}` },
          signal: AbortSignal.timeout(10000),
        });
        const authJson = (await authRes.json().catch(() => ({}))) as { access_token?: string };
        if (!authRes.ok || !authJson.access_token) {
          res.status(502).json({ ok: false, error: `Daraja authentication failed (HTTP ${authRes.status}).` });
          return;
        }
        res.json({ ok: true, message: `M-Pesa Daraja (${merged.environment}) authenticated successfully.` });
        return;
      }

      if (!baseUrl) {
        res.status(400).json({ ok: false, error: 'Enter a valid HTTPS Base URL for this payment gateway.' });
        return;
      }
      const quoteUrl = new URL(
        (merged.quotePath || '/').startsWith('/') ? merged.quotePath || '/' : `/${merged.quotePath}`,
        baseUrl
      ).toString();
      const response = await fetch(quoteUrl, {
        headers: { Authorization: `Bearer ${authKey}`, 'X-Api-Key': apiKey, Accept: 'application/json' },
        signal: AbortSignal.timeout(9000),
      });
      if (!response.ok) {
        const errBody = (await response.json().catch(() => ({}))) as { error?: string; message?: string };
        res.status(502).json({
          ok: false,
          error: errBody.error || errBody.message || `Gateway responded with HTTP ${response.status}.`,
        });
        return;
      }
      res.json({ ok: true, message: `Connected cleanly to ${merged.label} at ${baseUrl}.` });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Payment gateway test failed.',
      });
    }
  });

  async function requestSasaPayToken(
    baseUrl: string,
    clientId: string,
    clientSecret: string,
    forceRefresh = false
  ) {
    return sharedSasaPayAuthService.getAccessToken({
      baseUrl,
      clientId,
      clientSecret,
      forceRefresh,
    });
  }

  async function getSasaPayToken(
    baseUrl: string,
    clientId: string,
    clientSecret: string,
    forceRefresh = false
  ): Promise<string> {
    return sharedSasaPayAuthService.requireAccessToken({
      baseUrl,
      clientId,
      clientSecret,
      forceRefresh,
    });
  }

  async function fetchSasaPayMerchantBalance(
    cfg: ReturnType<typeof getGatewayRuntimeConfig>,
    forceRefresh = false
  ): Promise<SasaPayMerchantBalanceResult> {
    const cleanId = sanitizeGatewayCredential(cfg.apiKey);
    const cleanSecret = sanitizeGatewayCredential(cfg.secretKey);
    const effectiveMerchantCode = sanitizeGatewayCredential(
      (cfg.defaultMerchantType === 'till'
        ? cfg.tillCode || cfg.paybillCode
        : cfg.paybillCode || cfg.tillCode) || cfg.merchantCode
    );
    return sharedSasaPayAuthService.getMerchantBalance({
      baseUrl: cfg.baseUrl,
      clientId: cleanId,
      clientSecret: cleanSecret,
      merchantCode: effectiveMerchantCode,
      forceRefresh,
    });
  }

  async function getOAuthClientToken(baseUrl: string, clientId: string, clientSecret: string, label: string): Promise<string> {
    const cleanRoot = baseUrl.replace(/\/api\/v1\/?$/, '');
    const authUrl = `${cleanRoot}/oauth/v1/generate?grant_type=client_credentials`;
    const basic = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
    const response = await fetch(authUrl, {
      method: 'GET',
      headers: { Authorization: `Basic ${basic}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(12000),
    });
    const data = (await response.json().catch(() => ({}))) as { access_token?: string; accessToken?: string; token?: string; detail?: string; errorMessage?: string };
    const token = data.access_token || data.accessToken || data.token;
    if (!response.ok || !token) {
      throw new Error(data.detail || data.errorMessage || `${label} authentication failed (HTTP ${response.status}).`);
    }
    return token;
  }

  // -------------------------------------------------------------------------
  // Admin Deposit Accounts (All Countries) + Manual Deposit Submissions
  // -------------------------------------------------------------------------
  let depositAccountsSyncInFlight: Promise<void> | null = null;

  async function syncDepositAccountsFromFirestore(_force = true): Promise<void> {
    if (depositAccountsSyncInFlight) return depositAccountsSyncInFlight;
    depositAccountsSyncInFlight = (async () => {
      try {
        const docs = await runFirestoreActiveQuery('depositAccounts', 100);
        if (!docs) return;
        const activeDocs: ServerDepositAccount[] = [];
        for (const d of docs) {
          const id = typeof d.id === 'string' ? d.id.trim() : '';
          const providerLabel = typeof d.providerLabel === 'string' ? d.providerLabel.trim() : '';
          const accountName = typeof d.accountName === 'string' ? d.accountName.trim() : '';
          const accountNumber = typeof d.accountNumber === 'string' ? d.accountNumber.trim() : '';
          if (!id || !providerLabel || !accountName || !accountNumber) continue;
          const mRaw = String(d.methodType || 'mobile_money');
          const methodType: ServerDepositAccount['methodType'] =
            mRaw === 'bank' || mRaw === 'paybill' || mRaw === 'till' || mRaw === 'crypto' || mRaw === 'other'
              ? mRaw
              : 'mobile_money';
          activeDocs.push({
            id,
            countryCode: String(d.countryCode || 'KE').toUpperCase().slice(0, 8),
            countryName: String(d.countryName || 'Kenya').slice(0, 80),
            currency: String(d.currency || 'KES').toUpperCase().slice(0, 10),
            methodType,
            providerLabel,
            accountName,
            accountNumber,
            bankOrNetwork: String(d.bankOrNetwork || providerLabel).slice(0, 100),
            instructions: String(d.instructions || '').slice(0, 600),
            minAmount: Math.max(1, Number(d.minAmount) || 50),
            maxAmount: Math.max(50, Number(d.maxAmount) || 250000),
            active: d.active !== false,
            createdAtIso: String(d.createdAtIso || new Date().toISOString()),
            updatedAtIso: String(d.updatedAtIso || new Date().toISOString()),
          });
        }
        const byId = new Map<string, ServerDepositAccount>();
        for (const inactiveLocal of depositAccountsStore.filter((a) => !a.active)) {
          byId.set(inactiveLocal.id, inactiveLocal);
        }
        for (const remoteAcc of activeDocs) {
          byId.set(remoteAcc.id, remoteAcc);
        }
        const merged = Array.from(byId.values()).sort((a, b) =>
          (b.updatedAtIso || '').localeCompare(a.updatedAtIso || '')
        );
        depositAccountsStore = merged.slice(0, 120);
        persistDepositAccountsSync();
      } catch {
        // Keep local store when offline
      } finally {
        depositAccountsSyncInFlight = null;
      }
    })();
    return depositAccountsSyncInFlight;
  }

  app.get('/api/deposit-accounts', async (req, res) => {
    await syncDepositAccountsFromFirestore(true).catch(() => {});
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    const requestedCountry = String(req.query.country || '').trim().toUpperCase();
    const active = depositAccountsStore.filter((acc) => acc.active);
    const sorted = requestedCountry
      ? [...active].sort((a, b) => {
          const aScore = a.countryCode === requestedCountry ? 0 : a.countryCode === 'GLOBAL' ? 1 : 2;
          const bScore = b.countryCode === requestedCountry ? 0 : b.countryCode === 'GLOBAL' ? 1 : 2;
          return aScore - bScore;
        })
      : active;
    res.json({ ok: true, accounts: sorted });
  });

  app.get('/api/admin/deposit-accounts', requireFirebaseAuth, requireAdminAuth, async (_req, res) => {
    await syncDepositAccountsFromFirestore().catch(() => {});
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.json({
      ok: true,
      accounts: depositAccountsStore,
      requests: manualDepositsStore,
    });
  });

  app.post('/api/admin/deposit-accounts', requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const countryCode = String(body.countryCode || 'KE').trim().toUpperCase().slice(0, 8) || 'KE';
    const countryName = String(body.countryName || countryCode).trim().slice(0, 60) || countryCode;
    const currency = String(body.currency || 'KES').trim().toUpperCase().slice(0, 8) || 'KES';
    const methodRaw = String(body.methodType || 'mobile_money').trim().toLowerCase();
    const methodType: ServerDepositAccount['methodType'] =
      methodRaw === 'bank' || methodRaw === 'paybill' || methodRaw === 'till' || methodRaw === 'crypto' || methodRaw === 'other'
        ? methodRaw
        : 'mobile_money';
    const providerLabel = String(body.providerLabel || '').trim().slice(0, 80);
    const accountName = String(body.accountName || '').trim().slice(0, 100);
    const accountNumber = String(body.accountNumber || '').trim().slice(0, 120);
    const bankOrNetwork = String(body.bankOrNetwork || '').trim().slice(0, 80);
    const instructions = String(body.instructions || '').trim().slice(0, 400);
    const minAmount = Math.max(1, Math.round(Number(body.minAmount) || 50));
    const maxAmount = Math.max(minAmount, Math.min(50_000_000, Math.round(Number(body.maxAmount) || 250000)));
    const active = body.active !== undefined ? Boolean(body.active) : true;

    if (!providerLabel || !accountName || !accountNumber) {
      res.status(400).json({
        ok: false,
        error: 'Provide Provider Label, Account Holder Name, and Account / Till / Wallet Number.',
      });
      return;
    }

    const nowIso = new Date().toISOString();
    const account: ServerDepositAccount = {
      id: `depacc_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
      countryCode,
      countryName,
      currency,
      methodType,
      providerLabel,
      accountName,
      accountNumber,
      bankOrNetwork: bankOrNetwork || providerLabel,
      instructions,
      minAmount,
      maxAmount,
      active,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };
    depositAccountsStore = [account, ...depositAccountsStore].slice(0, 120);
    await mirrorAdminDocSet('depositAccounts', account.id, account as unknown as Record<string, unknown>).catch(() => {});
    persistDepositAccountsSync();
    broadcastRealtimeEvent('depositAccounts', { updatedAtIso: nowIso });
    res.json({ ok: true, account, accounts: depositAccountsStore });
  });

  app.patch('/api/admin/deposit-accounts/:id', requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    const id = String(req.params.id || '').trim();
    const idx = depositAccountsStore.findIndex((a) => a.id === id);
    if (idx === -1) {
      res.status(404).json({ ok: false, error: 'Deposit account not found.' });
      return;
    }
    const existing = depositAccountsStore[idx];
    const body = (req.body || {}) as Record<string, unknown>;
    const updated: ServerDepositAccount = {
      ...existing,
      ...(body.active !== undefined ? { active: Boolean(body.active) } : {}),
      ...(body.providerLabel !== undefined ? { providerLabel: String(body.providerLabel).trim().slice(0, 80) } : {}),
      ...(body.accountName !== undefined ? { accountName: String(body.accountName).trim().slice(0, 100) } : {}),
      ...(body.accountNumber !== undefined ? { accountNumber: String(body.accountNumber).trim().slice(0, 120) } : {}),
      ...(body.instructions !== undefined ? { instructions: String(body.instructions).trim().slice(0, 400) } : {}),
      ...(body.minAmount !== undefined ? { minAmount: Math.max(1, Math.round(Number(body.minAmount) || existing.minAmount)) } : {}),
      ...(body.maxAmount !== undefined ? { maxAmount: Math.max(10, Math.round(Number(body.maxAmount) || existing.maxAmount)) } : {}),
      updatedAtIso: new Date().toISOString(),
    };
    depositAccountsStore[idx] = updated;
    await mirrorAdminDocSet('depositAccounts', updated.id, updated as unknown as Record<string, unknown>).catch(() => {});
    persistDepositAccountsSync();
    broadcastRealtimeEvent('depositAccounts', { updatedAtIso: updated.updatedAtIso });
    res.json({ ok: true, account: updated, accounts: depositAccountsStore });
  });

  app.delete('/api/admin/deposit-accounts/:id', requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    const id = String(req.params.id || '').trim();
    const before = depositAccountsStore.length;
    depositAccountsStore = depositAccountsStore.filter((a) => a.id !== id);
    if (depositAccountsStore.length === before) {
      res.status(404).json({ ok: false, error: 'Deposit account not found.' });
      return;
    }
    await mirrorAdminDocDelete('depositAccounts', id).catch(() => {});
    persistDepositAccountsSync();
    broadcastRealtimeEvent('depositAccounts', { updatedAtIso: new Date().toISOString() });
    res.json({ ok: true, accounts: depositAccountsStore });
  });

  app.post('/api/deposits/manual', requireFirebaseAuth, async (req, res) => {
    const authUser = (req as express.Request & { authUser: { uid: string; email?: string } }).authUser;
    const body = (req.body || {}) as Record<string, unknown>;
    const accountId = String(body.accountId || '').trim();
    const amount = Number(body.amount);
    const referenceCode = String(body.referenceCode || '').trim().slice(0, 80);
    const senderPhoneOrName = String(body.senderPhoneOrName || '').trim().slice(0, 100);
    const rawPhone = String(body.phone || senderPhoneOrName || '').trim();
    let account = depositAccountsStore.find((a) => a.id === accountId && a.active);
    if (!account) {
      await syncDepositAccountsFromFirestore(true).catch(() => {});
      account = depositAccountsStore.find((a) => a.id === accountId && a.active);
    }
    if (!account) {
      res.status(404).json({ ok: false, error: 'Selected deposit account is no longer active.' });
      return;
    }
    if (!Number.isFinite(amount) || amount < account.minAmount || amount > account.maxAmount) {
      res.status(400).json({
        ok: false,
        error: `Amount must be between ${account.currency} ${account.minAmount.toLocaleString()} and ${account.maxAmount.toLocaleString()}.`,
      });
      return;
    }
    if (!referenceCode || referenceCode.length < 3) {
      res.status(400).json({
        ok: false,
        error: 'Enter the payment transaction code / reference you received after sending funds.',
      });
      return;
    }
    const nowIso = new Date().toISOString();
    const requestRecord: ServerManualDepositRequest = {
      id: `mdep_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
      userId: authUser.uid,
      userEmail: authUser.email,
      userPhone: rawPhone.slice(0, 32),
      accountId: account.id,
      accountLabel: `${account.providerLabel} (${account.accountNumber})`,
      countryCode: account.countryCode,
      currency: account.currency,
      amount: Number(amount.toFixed(2)),
      referenceCode,
      senderPhoneOrName: senderPhoneOrName || rawPhone || 'Player transfer',
      status: 'pending',
      creditedToWallet: false,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };
    manualDepositsStore = [requestRecord, ...manualDepositsStore].slice(0, 500);
    await mirrorAdminDocSet('manualDeposits', requestRecord.id, requestRecord as unknown as Record<string, unknown>).catch(() => {});
    persistManualDepositsSync();
    res.json({
      ok: true,
      request: requestRecord,
      message: `Deposit reference ${referenceCode} submitted to ${account.providerLabel}. Admin verification credits your wallet immediately upon approval.`,
    });
  });

  app.get('/api/deposits/manual/my', requireFirebaseAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const authUser = (req as express.Request & { authUser: { uid: string } }).authUser;
    const mine = manualDepositsStore.filter((r) => r.userId === authUser.uid).slice(0, 30);
    res.json({ ok: true, requests: mine });
  });

  app.post('/api/deposits/manual/mark-credited', requireFirebaseAuth, async (req, res) => {
    const authUser = (req as express.Request & { authUser: { uid: string } }).authUser;
    const id = String(req.body?.id || '').trim();
    const item = manualDepositsStore.find((r) => r.id === id && r.userId === authUser.uid && r.status === 'approved');
    if (!item) {
      res.status(404).json({ ok: false, error: 'Approved manual deposit not found.' });
      return;
    }
    item.creditedToWallet = true;
    item.updatedAtIso = new Date().toISOString();
    persistManualDepositsSync();
    const mirrorRes = await mirrorAdminDocSet(
      'manualDeposits',
      item.id,
      item as unknown as Record<string, unknown>,
    ).catch(() => ({ mirroredCount: 0 }));
    res.json({ ok: true, request: item, firebaseSaved: mirrorRes.mirroredCount > 0 });
  });

  app.post('/api/admin/manual-deposits/:id/resolve', requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    const id = String(req.params.id || '').trim();
    const status = req.body?.status === 'approved' ? 'approved' : req.body?.status === 'rejected' ? 'rejected' : null;
    if (!status) {
      res.status(400).json({ ok: false, error: 'Status must be approved or rejected.' });
      return;
    }
    const item = manualDepositsStore.find((r) => r.id === id);
    if (!item) {
      res.status(404).json({ ok: false, error: 'Manual deposit request not found.' });
      return;
    }
    item.status = status;
    item.adminNote = String(req.body?.adminNote || '').trim().slice(0, 160);
    item.updatedAtIso = new Date().toISOString();
    persistManualDepositsSync();
    const mirrorRes = await mirrorAdminDocSet(
      'manualDeposits',
      item.id,
      item as unknown as Record<string, unknown>,
    ).catch(() => ({ mirroredCount: 0 }));
    if (status === 'approved' && !item.creditedToWallet && item.userId) {
      const existingW = await hydrateServerWalletFromFirestoreIfUninitialized(item.userId);
      const manualAmt = Number(Number(item.amount || 0).toFixed(2));
      if (manualAmt > 0) {
        const primaryReady = await durableWallet.isAvailable().catch(() => false);
        let manualCredited = false;
        let welcomeBonus = 0;

        if (primaryReady) {
          const durRes = await durableWallet.creditVerifiedDeposit({
            uid: item.userId,
            amountCents: majorToCentsSafe(manualAmt),
            currency: item.currency || 'KES',
            reference: `mdep_${item.id}`,
            receiptNumber: item.referenceCode || item.id,
            provider: 'manual',
            description: `Approved Manual Deposit (${item.referenceCode})`,
            actor: 'admin:manual_deposit',
            grantWelcomeBonusUpToCents: AUTO_WELCOME_BONUS_ENABLED ? majorToCentsSafe(WELCOME_BONUS_MAX_KES) : 0,
            casinoWagerRequiredCents: majorToCentsSafe(WELCOME_BONUS_CASINO_WAGER_KES),
          });
          if (durRes.ok && durRes.account) {
            manualCredited = true;
            welcomeBonus = centsToMajor(durRes.bonusCents || 0);
            const acct = durRes.account;
            const dbFake = centsToMajor(acct.fakeBalance);
            const dbReal = centsToMajor(acct.availableBalance);
            const dbTotal = Number((dbReal + dbFake).toFixed(2));
            const updatedW = normalizeServerWalletRecord({
              ...existingW,
              uid: item.userId,
              balance: dbTotal,
              realBalance: dbReal,
              fakeBalance: dbFake,
              totalDepositedReal: centsToMajor(acct.totalDeposits),
              totalWithdrawnReal: centsToMajor(acct.totalWithdrawals),
              welcomeBonusClaimed: Boolean(existingW.welcomeBonusClaimed || acct.welcomeBonusClaimed),
              welcomeBonusAmount: Math.max(
                existingW.welcomeBonusAmount || 0,
                centsToMajor(acct.welcomeBonusAmountCents || 0)
              ),
              updatedAtMs: Math.max(existingW.updatedAtMs || 0, Date.parse(acct.updatedAt || '') || Date.now()),
              creditedPaymentRefs: Array.from(new Set([`mdep_${item.id}`, ...existingW.creditedPaymentRefs])).slice(0, 120),
            });
            playersWalletStore.set(item.userId, updatedW);
            persistPlayersWalletSync();
            syncMonitorFromWallet(item.userId, updatedW);
            broadcastRealtimeEvent('walletUpdate', {
              uid: item.userId,
              balance: updatedW.balance,
              realBalance: updatedW.realBalance,
              fakeBalance: updatedW.fakeBalance,
              welcomeBonus: buildWelcomeBonusSummary(updatedW),
              updatedAtMs: updatedW.updatedAtMs,
              depositConfirmed: true,
              amount: manualAmt,
              bonusAwarded: welcomeBonus,
              currency: item.currency || 'KES',
              reference: item.referenceCode || item.id,
            });
          } else if (durRes.code === 'already_finalized') {
            manualCredited = true;
          }
        }

        if (!manualCredited) {
          const eligibleBonus =
            AUTO_WELCOME_BONUS_ENABLED &&
            !existingW.welcomeBonusClaimed &&
            (existingW.totalDepositedReal || 0) <= 0;
          welcomeBonus = eligibleBonus
            ? Math.min(WELCOME_BONUS_MAX_KES, manualAmt)
            : 0;
          applyServerWalletChange({
            uid: item.userId,
            delta: manualAmt,
            kind: 'real',
            label: `Approved Manual Deposit (${item.referenceCode})`,
            opId: `mdep_${item.id}`,
            status: 'synced',
            isDeposit: true,
            paymentRef: `mdep_${item.id}`,
            skipDurableStep: true,
          });
          if (welcomeBonus > 0) {
            applyServerWalletChange({
              uid: item.userId,
              delta: welcomeBonus,
              kind: 'real',
              label: `100% First-Time Real Bonus (Play KES ${WELCOME_BONUS_CASINO_WAGER_KES.toLocaleString()} Casino to Withdraw)`,
              opId: `mbon_${item.id}`,
              status: 'synced',
              isBonus: true,
              welcomeBonusGrant: {
                amount: welcomeBonus,
                wagerRequired: WELCOME_BONUS_CASINO_WAGER_KES,
              },
              paymentRef: `mbon_${item.id}`,
              skipDurableStep: true,
            });
          }
        }

        item.bonusAwarded = welcomeBonus;
        // Mark credited immediately so browser clients never add this deposit a second time!
        item.creditedToWallet = true;
        persistManualDepositsSync();
        void mirrorAdminDocSet('manualDeposits', item.id, item as unknown as Record<string, unknown>).catch(() => {});
      }
    }
    res.json({ ok: true, request: item, requests: manualDepositsStore, firebaseSaved: mirrorRes.mirroredCount > 0 });
  });

  function inferSnapCollectionNetwork(phoneDigits: string, countryCode: string, explicit?: string): string {
    const cleanExp = String(explicit || '').trim().toLowerCase();
    if (cleanExp === 'mpesa_ke' || cleanExp === 'airtel_ke' || cleanExp === 'mtn_ug' || cleanExp === 'airtel_ug') {
      return cleanExp;
    }
    if (countryCode === 'UG' || phoneDigits.startsWith('256')) {
      if (/^256(70|74|75|20)/.test(phoneDigits)) return 'airtel_ug';
      return 'mtn_ug';
    }
    if (/^254(73|78|75[0-6]|10)/.test(phoneDigits)) return 'airtel_ke';
    return 'mpesa_ke';
  }

  // AI-assisted real API settings lookup for the Custom Payment Gateway tab (powered by Google Search grounding)
  app.post('/api/admin/integrations/ai-detect', requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    const queryText = String(req.body?.query || '').trim().slice(0, 300);
    if (!queryText) {
      res.status(400).json({ ok: false, error: 'Enter a payment provider name or official API documentation URL.' });
      return;
    }
    const { key: apiKey } = await resolveGeminiApiKey();
    if (!getFreeAiStatus(Boolean(apiKey)).anyConfigured) {
      const q = queryText.toLowerCase();
      const knownSpecs: Array<{
        match: string[];
        label: string;
        baseUrl: string;
        authType: string;
        depositPath: string;
        withdrawPath: string;
        quotePath: string;
        webhookHint: string;
        docsUrl: string;
        notes: string;
      }> = [
        {
          match: ['sasapay'],
          label: 'SasaPay',
          baseUrl: 'https://api.sasapay.app/api/v1',
          authType: 'OAuth2 Client Credentials',
          depositPath: '/payments/request-payment/',
          withdrawPath: '/payments/b2c/',
          quotePath: '/payments/check-balance/',
          webhookHint: 'Verify callback payload & TransactionReference via SasaPay IPN URL.',
          docsUrl: 'https://developer.sasapay.app',
          notes: 'Supports Kenya M-Pesa/Airtel C2B & B2C; use https://sandbox.sasapay.app/api/v1 for sandbox.',
        },
        {
          match: ['paystack'],
          label: 'Paystack',
          baseUrl: 'https://api.paystack.co',
          authType: 'Bearer Secret Key',
          depositPath: '/charge',
          withdrawPath: '/transfer',
          quotePath: '/balance',
          webhookHint: 'Verify x-paystack-signature header using HMAC-SHA512 with your secret key.',
          docsUrl: 'https://paystack.com/docs/api/',
          notes: 'Supports KES, NGN, GHS, ZAR cards and mobile money.',
        },
        {
          match: ['daraja', 'safaricom', 'mpesa', 'm-pesa'],
          label: 'Safaricom M-Pesa Daraja',
          baseUrl: 'https://api.safaricom.co.ke',
          authType: 'OAuth2 Basic Auth (Consumer Key/Secret)',
          depositPath: '/mpesa/stkpush/v1/processrequest',
          withdrawPath: '/mpesa/b2c/v3/paymentrequest',
          quotePath: '/mpesa/accountbalance/v1/query',
          webhookHint: 'Match CheckoutRequestID & ResultCode from Safaricom callback POST.',
          docsUrl: 'https://developer.safaricom.co.ke/APIs',
          notes: 'Kenya M-Pesa STK Push & B2C; use https://sandbox.safaricom.co.ke for sandbox.',
        },
        {
          match: ['pesapal'],
          label: 'Pesapal v3',
          baseUrl: 'https://pay.pesapal.com/v3',
          authType: 'Bearer Token (Consumer Key/Secret)',
          depositPath: '/api/Transactions/SubmitOrderRequest',
          withdrawPath: '/api/Transactions/SubmitOrderRequest',
          quotePath: '/api/Transactions/GetTransactionStatus',
          webhookHint: 'Confirm OrderTrackingId via GetTransactionStatus after IPN callback.',
          docsUrl: 'https://developer.pesapal.com',
          notes: 'East Africa cards & mobile money; sandbox is https://cybqa.pesapal.com/pesapalv3.',
        },
        {
          match: ['flutterwave', 'rave'],
          label: 'Flutterwave v3',
          baseUrl: 'https://api.flutterwave.com/v3',
          authType: 'Bearer Secret Key',
          depositPath: '/charges?type=mpesa',
          withdrawPath: '/transfers',
          quotePath: '/balances',
          webhookHint: 'Verify verif-hash header matches your configured webhook secret hash.',
          docsUrl: 'https://developer.flutterwave.com/docs',
          notes: 'Pan-African cards & mobile money (KES, UGX, TZS, NGN, GHS, ZAR).',
        },
        {
          match: ['stripe'],
          label: 'Stripe',
          baseUrl: 'https://api.stripe.com/v1',
          authType: 'Bearer Secret Key',
          depositPath: '/payment_intents',
          withdrawPath: '/payouts',
          quotePath: '/balance',
          webhookHint: 'Verify Stripe-Signature header using HMAC-SHA256 webhook signing secret.',
          docsUrl: 'https://docs.stripe.com/api',
          notes: 'Global card payments & payouts.',
        },
        {
          match: ['paypal'],
          label: 'PayPal REST',
          baseUrl: 'https://api-m.paypal.com',
          authType: 'OAuth2 Client Credentials',
          depositPath: '/v2/checkout/orders',
          withdrawPath: '/v1/payments/payouts',
          quotePath: '/v1/reporting/balances',
          webhookHint: 'Verify PayPal webhook transmission headers via /v1/notifications/verify-webhook-signature.',
          docsUrl: 'https://developer.paypal.com/docs/api/overview/',
          notes: 'Global checkout; sandbox is https://api-m.sandbox.paypal.com.',
        },
      ];
      const matched = knownSpecs.find((s) => s.match.some((m) => q.includes(m)));
      if (matched) {
        res.json({
          ok: true,
          settings: {
            label: matched.label,
            baseUrl: matched.baseUrl,
            authType: matched.authType,
            depositPath: matched.depositPath,
            withdrawPath: matched.withdrawPath,
            quotePath: matched.quotePath,
            webhookHint: matched.webhookHint,
            docsUrl: matched.docsUrl,
            notes: `${matched.notes} (Built-in official spec; add GEMINI_API_KEY on server for live web lookup of unlisted providers.)`,
          },
          sources: [{ title: `${matched.label} Official Docs`, url: matched.docsUrl }],
        });
        return;
      }
      res.status(503).json({
        ok: false,
        error: 'Live AI lookup needs GEMINI_API_KEY set in this server environment. For SasaPay, Paystack, Daraja, Pesapal, Flutterwave, Stripe, or PayPal, search the provider name directly.',
      });
      return;
    }
    try {
      const prompt = [
        `Research the official REST API documentation for the payment provider or URL: "${queryText}".`,
        'Return ONLY a single valid JSON object (no markdown fences, no extra prose) with these exact keys:',
        '{',
        '  "label": "Official provider display name",',
        '  "baseUrl": "Official production HTTPS API base URL (must start with https://)",',
        '  "authType": "Short auth description e.g. Bearer Secret Key, OAuth2 Client Credentials, Basic Auth",',
        '  "depositPath": "Collection/charge/STK push endpoint path starting with /",',
        '  "withdrawPath": "Payout/disbursement/B2C endpoint path starting with /",',
        '  "quotePath": "Balance/fee/status query path starting with / or empty string",',
        '  "webhookHint": "Signature header and verification method e.g. HMAC-SHA256 header name",',
        '  "docsUrl": "Official developer documentation HTTPS URL",',
        '  "notes": "One concise sentence about supported currencies/regions or setup tip"',
        '}',
      ].join('\n');

      const aiRes = await generateFreeAiText({
        geminiApiKey: apiKey,
        prompt,
        requireJson: true,
        enableGoogleSearch: true,
        maxTokens: 600,
      });
      if (!aiRes.ok) {
        res.status(502).json({
          ok: false,
          error: `AI lookup failed: ${aiRes.error || 'temporarily unavailable'}`,
        });
        return;
      }

      const rawText = String(aiRes.text || '').trim();
      const jsonMatch = rawText.match(/\{[\s\S]*\}/);
      const parsed = jsonMatch
        ? (JSON.parse(jsonMatch[0]) as Record<string, unknown>)
        : {};

      const baseCheck = validateUserProvidedApiBaseUrl(String(parsed.baseUrl || ''));
      const docsCheck = validateUserProvidedApiBaseUrl(String(parsed.docsUrl || ''));
      const sources = aiRes.citations || [];

      res.json({
        ok: true,
        provider: aiRes.provider,
        settings: {
          label: String(parsed.label || queryText).trim().slice(0, 40),
          baseUrl: baseCheck.ok ? baseCheck.url : '',
          authType: String(parsed.authType || 'Bearer API Key').trim().slice(0, 80),
          depositPath: sanitizeApiPath(parsed.depositPath, '/charges'),
          withdrawPath: sanitizeApiPath(parsed.withdrawPath, '/disbursements'),
          quotePath: parsed.quotePath ? sanitizeApiPath(parsed.quotePath, '') : '',
          webhookHint: String(parsed.webhookHint || '').trim().slice(0, 220),
          docsUrl: docsCheck.ok ? docsCheck.url : '',
          notes: String(parsed.notes || '').trim().slice(0, 280),
        },
        sources: sources.slice(0, 6),
      });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: `AI lookup failed: ${formatGeminiApiError(err)}`,
      });
    }
  });

  let remotePaymentSyncInFlight: Promise<Record<string, unknown> | null> | null = null;

  async function getRemotePaymentPublicConfig(): Promise<Record<string, unknown> | null> {
    if (remotePaymentSyncInFlight) return remotePaymentSyncInFlight;
    remotePaymentSyncInFlight = fetchFirestorePublicDoc('paymentConfig/public')
      .catch(() => null)
      .finally(() => {
        remotePaymentSyncInFlight = null;
      });
    return remotePaymentSyncInFlight;
  }

  app.get('/api/mpesa/config-status', async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    const [, remotePay] = await Promise.all([
      syncDepositAccountsFromFirestore().catch(() => {}),
      getRemotePaymentPublicConfig().catch(() => null),
    ]);
    const cfg = getPaymentConfig();
    const remoteUpdatedMs =
      remotePay && typeof remotePay.updatedAtIso === 'string' ? Date.parse(remotePay.updatedAtIso) : 0;
    const localUpdatedMs = adminIntegrationsStore.updatedAtIso
      ? Date.parse(adminIntegrationsStore.updatedAtIso)
      : 0;
    const preferRemote = Boolean(remotePay && (!localUpdatedMs || remoteUpdatedMs > localUpdatedMs));
    const sasaCfgPublic = sasaPayStore.getSettings();
    res.json({
      ok: true,
      provider: 'sasapay',
      configured: cfg.depositConfigured,
      withdrawConfigured: cfg.withdrawConfigured,
      webhookConfigured: cfg.webhookConfigured,
      activeGateways: cfg.activeGateways.filter((g) => g.id === 'sasapay'),
      sasapayConfig: {
        environment: sasaCfgPublic.environment,
        channels: sasaCfgPublic.channels,
        limits: sasaCfgPublic.limits,
        updatedAtIso: sasaCfgPublic.updatedAtIso,
      },
      depositAccountsCount: depositAccountsStore.filter((a) => a.active).length,
      updatedAtIso:
        (preferRemote && typeof remotePay?.updatedAtIso === 'string' ? remotePay.updatedAtIso : adminIntegrationsStore.updatedAtIso) ||
        undefined,
    });
  });

  // -------------------------------------------------------------------------
  // Admin SasaPay Management (No secrets returned to frontend)
  // -------------------------------------------------------------------------
  app.get('/api/admin/sasapay/config', requireFirebaseAuth, requireAdminAuth, (_req, res) => {
    const sasaRuntime = getGatewayRuntimeConfig('sasapay');
    const settings = sasaPayStore.getSettings();
    res.json({
      ok: true,
      settings,
      credentials: {
        clientIdConfigured: Boolean(sanitizeGatewayCredential(sasaRuntime.apiKey)),
        clientSecretConfigured: Boolean(sanitizeGatewayCredential(sasaRuntime.secretKey)),
        merchantCodeConfigured: Boolean(
          sanitizeGatewayCredential(sasaRuntime.merchantCode || sasaRuntime.paybillCode || sasaRuntime.tillCode)
        ),
        webhookSecretConfigured: Boolean(sanitizeGatewayCredential(sasaRuntime.webhookSecret)),
        depositEnabled: Boolean(sasaRuntime.depositConfigured),
        withdrawEnabled: Boolean(sasaRuntime.withdrawConfigured),
        callbackUrl: sasaRuntime.callbackUrl,
      },
    });
  });

  app.put('/api/admin/sasapay/config', requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    const authUser = (req as express.Request & { authUser: { uid: string; email?: string } }).authUser;
    const saved = sasaPayStore.updateSettings(req.body || {});
    // Keep gateway environment aligned if saved via SasaPay management panel
    if (adminIntegrationsStore.payment.gateways.sasapay) {
      adminIntegrationsStore.payment.gateways.sasapay.environment = saved.environment;
      adminIntegrationsStore.payment.gateways.sasapay.baseUrl =
        saved.environment === 'production'
          ? 'https://api.sasapay.app/api/v1'
          : 'https://sandbox.sasapay.app/api/v1';
      adminIntegrationsStore.payment.primaryProvider = 'sasapay';
      adminIntegrationsStore.updatedAtIso = saved.updatedAtIso;
      persistAdminIntegrationsSync();
    }
    await mirrorAdminDocSet('sasapayConfig', 'public', {
      environment: saved.environment,
      channels: saved.channels,
      limits: saved.limits,
      updatedAtIso: saved.updatedAtIso,
    }).catch(() => {});
    recordFinancialAudit({
      event: 'config_updated',
      reference: `CFG-${Date.now().toString(36).toUpperCase()}`,
      uid: authUser.uid,
      actorEmail: authUser.email,
      status: saved.environment,
      note: `Updated SasaPay merchant settings (${saved.environment}).`,
    });
    res.json({ ok: true, settings: saved });
  });

  app.get('/api/admin/sasapay/reconcile', requireFirebaseAuth, requireAdminAuth, (_req, res) => {
    const allEntries = Array.from(
      new Map(Array.from(paymentLedger.values()).map((e) => [e.reference, e])).values()
    ).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));

    let totalDeposited = 0;
    let totalWithdrawn = 0;
    let totalFees = 0;
    let pendingDeposits = 0;
    let pendingWithdrawals = 0;
    let pendingReviewWithdrawals = 0;
    let failedCount = 0;

    for (const e of allEntries) {
      if (e.type === 'deposit') {
        if (e.status === 'completed') totalDeposited += Number(e.amount) || 0;
        else if (e.status === 'pending') pendingDeposits += Number(e.amount) || 0;
        else if (e.status === 'failed') failedCount += 1;
      } else if (e.type === 'withdraw') {
        if (e.status === 'completed') {
          totalWithdrawn += Number(e.amount) || 0;
          totalFees += Number(e.fee) || 0;
        } else if (e.status === 'pending') {
          pendingWithdrawals += Number(e.amount) || 0;
        } else if (e.status === 'pending_review') {
          pendingReviewWithdrawals += Number(e.amount) || 0;
        } else if (e.status === 'failed') {
          failedCount += 1;
        }
      }
    }

    res.json({
      ok: true,
      summary: {
        totalDeposited: Math.round(totalDeposited * 100) / 100,
        totalWithdrawn: Math.round(totalWithdrawn * 100) / 100,
        totalFees: Math.round(totalFees * 100) / 100,
        pendingDeposits: Math.round(pendingDeposits * 100) / 100,
        pendingWithdrawals: Math.round(pendingWithdrawals * 100) / 100,
        pendingReviewWithdrawals: Math.round(pendingReviewWithdrawals * 100) / 100,
        failedCount,
        totalTransactions: allEntries.length,
      },
      pendingReview: allEntries.filter((e) => e.type === 'withdraw' && e.status === 'pending_review'),
      recentTransactions: allEntries.slice(0, 80),
      auditLogs: sasaPayStore.getAuditLogs(100),
      callbackLogs: paymentCallbackLogs.slice(0, 100),
    });
  });

  // -------------------------------------------------------------------------
  // Admin SasaPay Diagnostic Endpoints (No secrets returned to frontend)
  // -------------------------------------------------------------------------
  app.post('/api/admin/sasapay/test-connection', requireFirebaseAuth, requireAdminAuth, async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const cfg = getGatewayRuntimeConfig('sasapay');
    const cleanId = sanitizeGatewayCredential(cfg.apiKey);
    const cleanSecret = sanitizeGatewayCredential(cfg.secretKey);
    const v1Base = resolveSasaPayApiV1Base(cfg.baseUrl);
    if (!cleanId || !cleanSecret) {
      res.status(400).json({
        ok: false,
        status: 'Configuration Missing',
        environment: v1Base.includes('sandbox.sasapay.app') ? 'sandbox' : 'production',
        error: 'SasaPay Client ID and Client Secret are required.',
      });
      return;
    }
    const tok = await requestSasaPayToken(v1Base, cleanId, cleanSecret, false);
    if (!tok.ok) {
      if (tok.retryAfterSec > 0) {
        res.setHeader('Retry-After', String(tok.retryAfterSec));
      }
      const httpCode = tok.throttled ? 429 : tok.temporaryUnavailable ? 503 : 502;
      res.status(httpCode).json({
        ok: false,
        status: tok.throttled
          ? 'Temporarily Rate-Limited'
          : tok.status === 401 || tok.status === 403
          ? 'Authentication Failed'
          : 'Temporary Unavailable',
        throttled: tok.throttled,
        temporaryUnavailable: tok.temporaryUnavailable,
        retryAfterSec: tok.retryAfterSec,
        environment: v1Base.includes('sandbox.sasapay.app') ? 'sandbox' : 'production',
        baseUrl: v1Base,
        error: tok.errorMessage,
      });
      return;
    }
    res.json({
      ok: true,
      status: 'Connected',
      cached: tok.cached,
      environment: v1Base.includes('sandbox.sasapay.app') ? 'sandbox' : 'production',
      baseUrl: v1Base,
      expiresInSec: tok.expiresInSec,
      message: `Connected to SasaPay ${v1Base.includes('sandbox.sasapay.app') ? 'Sandbox' : 'Production'} API${tok.cached ? ' (reused valid cached token)' : ''}.`,
    });
  });

  app.post('/api/admin/sasapay/check-oauth', requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const cfg = getGatewayRuntimeConfig('sasapay');
    const cleanId = sanitizeGatewayCredential(cfg.apiKey);
    const cleanSecret = sanitizeGatewayCredential(cfg.secretKey);
    const v1Base = resolveSasaPayApiV1Base(cfg.baseUrl);
    if (!cleanId || !cleanSecret) {
      res.status(400).json({ ok: false, status: 'Configuration Missing', error: 'Missing Client ID or Client Secret.' });
      return;
    }
    const forceRefresh = req.body?.force === true || req.query.force === '1';
    const tok = await requestSasaPayToken(v1Base, cleanId, cleanSecret, forceRefresh);
    if (!tok.ok) {
      if (tok.retryAfterSec > 0) {
        res.setHeader('Retry-After', String(tok.retryAfterSec));
      }
      const httpCode = tok.throttled ? 429 : tok.temporaryUnavailable ? 503 : 502;
      res.status(httpCode).json({
        ok: false,
        status: tok.throttled ? 'Temporarily Rate-Limited' : 'Authentication Failed',
        httpStatus: tok.status,
        throttled: tok.throttled,
        temporaryUnavailable: tok.temporaryUnavailable,
        retryAfterSec: tok.retryAfterSec,
        error: tok.errorMessage,
      });
      return;
    }
    res.json({
      ok: true,
      status: 'Connected',
      cached: tok.cached,
      expiresInSec: tok.expiresInSec,
      message: tok.cached
        ? `Valid shared OAuth token active (expires ~${Math.max(1, Math.round((tok.expiresAtMs - Date.now()) / 60_000))} min).`
        : `Fresh OAuth token issued (expires in ~${Math.round(tok.expiresInSec / 60)} min).`,
    });
  });

  app.post('/api/admin/sasapay/check-merchant', requireFirebaseAuth, requireAdminAuth, async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const cfg = getGatewayRuntimeConfig('sasapay');
    const sasaSettings = sasaPayStore.getSettings();
    const merchantCode = sanitizeGatewayCredential(cfg.merchantCode || cfg.paybillCode || cfg.tillCode);
    const cleanId = sanitizeGatewayCredential(cfg.apiKey);
    const cleanSecret = sanitizeGatewayCredential(cfg.secretKey);
    const v1Base = resolveSasaPayApiV1Base(cfg.baseUrl);
    const checks = {
      environment: v1Base.includes('sandbox.sasapay.app') ? 'sandbox' : 'production',
      baseUrl: v1Base,
      gatewayEnabled: Boolean(cfg.enabled),
      depositEnabled: Boolean(cfg.depositConfigured),
      withdrawEnabled: Boolean(cfg.withdrawConfigured),
      clientIdSet: Boolean(cleanId),
      clientSecretSet: Boolean(cleanSecret),
      merchantCodeSet: Boolean(merchantCode),
      merchantCodeMasked: merchantCode ? `${merchantCode.slice(0, 2)}•••${merchantCode.slice(-2)}` : '',
      dedicatedWebhookSecretSet: Boolean(sanitizeGatewayCredential(cfg.webhookSecret)),
      callbackUrl: resolveGatewayCallbackUrl(cfg.callbackUrl, '/api/sasapay/callback'),
      ipnUrl: `${getPublicAppOrigin()}/api/sasapay/ipn`,
      currency: 'KES',
      enabledChannels: Object.entries(sasaSettings.channels)
        .filter(([, enabled]) => Boolean(enabled))
        .map(([name]) => name),
    };
    const missing = !cleanId || !cleanSecret || !merchantCode;
    res.json({
      ok: !missing,
      status: missing ? 'Configuration Missing' : cfg.enabled ? 'Connected' : 'Not Connected',
      checks,
      message: missing
        ? 'Missing required SasaPay credentials (Client ID, Client Secret, or Merchant Code).'
        : 'Merchant configuration fields are complete.',
    });
  });

  app.get('/api/admin/sasapay/balance', requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const cfg = getGatewayRuntimeConfig('sasapay');
    const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
    const balRes = await fetchSasaPayMerchantBalance(cfg, forceRefresh);
    if (!balRes.ok) {
      if (balRes.retryAfterSec > 0) {
        res.setHeader('Retry-After', String(balRes.retryAfterSec));
      }
      const httpCode = balRes.throttled
        ? 429
        : balRes.temporaryUnavailable
        ? 503
        : balRes.status >= 400 && balRes.status < 600
        ? balRes.status
        : 502;
      res.status(httpCode).json({
        ok: false,
        environment: balRes.environment,
        merchantCodeMasked: balRes.merchantCodeMasked,
        throttled: balRes.throttled,
        temporaryUnavailable: balRes.temporaryUnavailable,
        retryAfterSec: balRes.retryAfterSec,
        error: balRes.error,
        ...(balRes.lastKnownBalance ? { lastKnownBalance: balRes.lastKnownBalance } : {}),
      });
      return;
    }
    res.json({
      ok: true,
      environment: balRes.environment,
      merchantCodeMasked: balRes.merchantCodeMasked,
      balance: balRes.balance,
      fromCache: balRes.fromCache,
      ...(balRes.cooldownRemainingSec ? { cooldownRemainingSec: balRes.cooldownRemainingSec } : {}),
    });
  });

  app.post('/api/admin/sasapay/test-callback', requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const cfg = getGatewayRuntimeConfig('sasapay');
    const callbackUrl = resolveGatewayCallbackUrl(cfg.callbackUrl, '/api/sasapay/callback', req);
    const ipnUrl = `${getPublicAppOrigin(req)}/api/sasapay/ipn`;
    const probe = async (url: string) => {
      try {
        const r = await fetch(url, { method: 'GET', signal: AbortSignal.timeout(7000) });
        const json = await r.json().catch(() => null);
        return { url, ok: r.ok, httpStatus: r.status, response: json };
      } catch (err) {
        return {
          url,
          ok: false,
          httpStatus: 0,
          error: err instanceof Error ? err.message : 'Network error',
        };
      }
    };
    const [callbackCheck, ipnCheck] = await Promise.all([probe(callbackUrl), probe(ipnUrl)]);
    res.json({
      ok: callbackCheck.ok && ipnCheck.ok,
      status: callbackCheck.ok ? 'Callback Received' : 'Not Connected',
      callbackCheck,
      ipnCheck,
      note: 'Callbacks never credit wallets alone; server always verifies directly via SasaPay status-query API.',
    });
  });

  // -------------------------------------------------------------------------
  // Admin Direct SasaPay Merchant Withdrawal (no SasaPay portal login needed)
  // -------------------------------------------------------------------------
  app.get('/api/admin/sasapay/direct-withdrawals', requireFirebaseAuth, requireAdminAuth, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, withdrawals: adminDirectWithdrawals.slice(0, 50) });
  });

  app.post('/api/admin/sasapay/direct-withdraw', requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const authUser = (req as express.Request & { authUser: { uid: string; email?: string } }).authUser;
    const rawAmount = Number(req.body?.amount);
    const rawPhone = String(req.body?.phone || '').trim();
    const rawChannel = String(req.body?.channel || 'mpesa').trim().toLowerCase();
    const channel: 'mpesa' | 'airtel' | 'sasapay_wallet' =
      rawChannel === 'airtel'
        ? 'airtel'
        : rawChannel === 'sasapay_wallet'
        ? 'sasapay_wallet'
        : 'mpesa';
    const reason = String(req.body?.reason || 'SwariBet Admin Direct Withdrawal').trim().slice(0, 120);

    if (!Number.isFinite(rawAmount) || rawAmount < 10 || rawAmount > 500_000) {
      res.status(400).json({ ok: false, error: 'Enter a withdrawal amount between KES 10 and KES 500,000.' });
      return;
    }
    const amountCents = Math.round(rawAmount * 100);
    const amount = Number((amountCents / 100).toFixed(2));
    if (reason.length < 3) {
      res.status(400).json({ ok: false, error: 'Enter a short reason for this withdrawal.' });
      return;
    }

    const cfg = getGatewayRuntimeConfig('sasapay');
    const cleanClientId = sanitizeGatewayCredential(cfg.apiKey);
    const cleanClientSecret = sanitizeGatewayCredential(cfg.secretKey);
    const effectiveMerchantCode = sanitizeGatewayCredential(
      (cfg.defaultMerchantType === 'till'
        ? cfg.tillCode || cfg.paybillCode
        : cfg.paybillCode || cfg.tillCode) || cfg.merchantCode
    );
    const v1Base = resolveSasaPayApiV1Base(cfg.baseUrl);
    const environment: 'sandbox' | 'production' = v1Base.includes('sandbox.sasapay.app')
      ? 'sandbox'
      : 'production';

    if (!cleanClientId || !cleanClientSecret || !effectiveMerchantCode) {
      res.status(503).json({
        ok: false,
        error: 'SasaPay credentials are missing. Save Client ID, Client Secret, and Merchant Code in Admin settings first.',
      });
      return;
    }

    const norm = normalizeSasaPayPhone(rawPhone, 'KE', channel);
    if (!norm.valid || !norm.isKenyan) {
      res.status(400).json({
        ok: false,
        error: !norm.valid ? norm.error : 'Enter a valid Kenyan phone number (07XXXXXXXX or 2547XXXXXXXX).',
      });
      return;
    }
    const networkCode =
      channel === 'airtel' ? '63903' : channel === 'sasapay_wallet' ? '0' : '63902';

    const balCheck = await fetchSasaPayMerchantBalance(cfg);
    if (balCheck.ok) {
      const floatEval = evaluateSasaPayPayoutFloat({
        balance: balCheck.balance,
        netPayout: amount,
      });
      if (!floatEval.sufficient) {
        res.status(409).json({
          ok: false,
          error:
            floatEval.reason ||
            `Insufficient SasaPay balance (KES ${balCheck.balance.primaryPayoutBalance.toLocaleString()} available for KES ${amount.toLocaleString()}).`,
          balance: balCheck.balance,
        });
        return;
      }
    }

    const idempSeed = String(req.body?.idempotencyKey || '').trim().slice(0, 64);
    const reference = idempSeed
      ? `ADMWDR${crypto.createHash('sha256').update(idempSeed).digest('hex').slice(0, 12).toUpperCase()}`
      : `ADMWDR${Date.now().toString(36).toUpperCase()}${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

    const existing = adminDirectWithdrawals.find((w) => w.reference === reference);
    if (existing) {
      res.json({
        ok: existing.status !== 'failed',
        duplicate: true,
        withdrawal: existing,
        message: `Duplicate request ignored — existing withdrawal ${existing.reference} (${existing.status}).`,
      });
      return;
    }

    const callbackUrl = resolveGatewayCallbackUrl(cfg.callbackUrl, '/api/sasapay/callback', req);
    try {
      const sendB2c = async (forceRefresh: boolean) => {
        const token = await getSasaPayToken(v1Base, cleanClientId, cleanClientSecret, forceRefresh);
        return fetch(`${v1Base}${cfg.withdrawPath || '/payments/b2c/'}`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({
            MerchantCode: effectiveMerchantCode,
            MerchantTransactionReference: reference,
            Amount: amount.toFixed(2),
            Currency: 'KES',
            ReceiverNumber: norm.normalizedSasaPay,
            Channel: networkCode,
            Reason: reason,
            CallBackURL: callbackUrl,
          }),
          signal: AbortSignal.timeout(20000),
        });
      };

      let resp = await sendB2c(false);
      if (resp.status === 401) {
        resp = await sendB2c(true);
      }
      const data = (await resp.json().catch(() => ({}))) as {
        status?: boolean;
        detail?: string;
        message?: string;
        B2CRequestID?: string;
        ConversationID?: string;
        OriginatorConversationID?: string;
        ResponseCode?: string;
        ResponseDescription?: string;
      };

      if (!resp.ok || data.status === false || (data.ResponseCode && data.ResponseCode !== '0')) {
        const errMsg =
          data.detail || data.message || data.ResponseDescription || `SasaPay rejected withdrawal (HTTP ${resp.status}).`;
        const failedRec: AdminDirectWithdrawalRecord = {
          reference,
          amount,
          currency: 'KES',
          channel,
          networkCode,
          recipientPhone: norm.e164,
          reason,
          status: 'failed',
          resultDesc: errMsg,
          environment,
          actorEmail: authUser.email || authUser.uid,
          createdAtIso: new Date().toISOString(),
        };
        adminDirectWithdrawals = [failedRec, ...adminDirectWithdrawals].slice(0, 200);
        persistAdminDirectWithdrawalsSync(failedRec);
        recordFinancialAudit({
          event: 'withdraw_rejected',
          reference,
          uid: authUser.uid,
          actorEmail: authUser.email,
          channel,
          networkCode,
          amount,
          currency: 'KES',
          status: 'failed',
          note: `Admin direct SasaPay withdrawal failed: ${errMsg}`,
        });
        res.status(502).json({ ok: false, error: errMsg, withdrawal: failedRec });
        return;
      }

      const rec: AdminDirectWithdrawalRecord = {
        reference,
        b2cRequestId: data.B2CRequestID || data.OriginatorConversationID || undefined,
        conversationId: data.ConversationID || undefined,
        amount,
        currency: 'KES',
        channel,
        networkCode,
        recipientPhone: norm.e164,
        reason,
        status: 'submitted',
        resultDesc: data.detail || data.message || data.ResponseDescription || 'SasaPay B2C payout submitted.',
        environment,
        actorEmail: authUser.email || authUser.uid,
        createdAtIso: new Date().toISOString(),
      };
      adminDirectWithdrawals = [rec, ...adminDirectWithdrawals].slice(0, 200);
      persistAdminDirectWithdrawalsSync(rec);

      recordFinancialAudit({
        event: 'withdraw_approved',
        reference,
        uid: authUser.uid,
        actorEmail: authUser.email,
        channel,
        networkCode,
        amount,
        currency: 'KES',
        status: 'submitted',
        note: `Direct admin SasaPay withdrawal of KES ${amount.toLocaleString()} to ${norm.e164} (${reason}).`,
      });

      if (smsConfigStore.autoSmsEnabled && smsConfigStore.smsOnAdminWithdraw) {
        const notifyPhone = smsConfigStore.alertPhone || norm.e164;
        void sendConfiguredSms(
          notifyPhone,
          `SwariBet Admin: Direct SasaPay withdrawal of KES ${amount.toLocaleString()} sent to ${norm.e164} (Ref ${reference}).`
        ).catch(() => {});
      }

      res.json({
        ok: true,
        withdrawal: rec,
        message: `Direct SasaPay payout of KES ${amount.toLocaleString()} submitted to ${norm.e164} (Ref ${reference}).`,
      });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Network error calling SasaPay B2C API.',
      });
    }
  });

  app.post(
    '/api/admin/sasapay/withdrawals/:reference/review',
    requireFirebaseAuth,
    requireAdminAuth,
    async (req, res) => {
      const authUser = (req as express.Request & { authUser: { uid: string; email?: string } }).authUser;
      const reference = String(req.params.reference || '').trim();
      const action =
        req.body?.action === 'approve'
          ? 'approve'
          : req.body?.action === 'mark_paid'
          ? 'mark_paid'
          : req.body?.action === 'reject'
          ? 'reject'
          : '';
      const note = String(req.body?.note || '').trim().slice(0, 200);
      const entry = paymentLedger.get(reference);

      if (!entry || entry.type !== 'withdraw') {
        res.status(404).json({ ok: false, error: 'Withdrawal reference not found.' });
        return;
      }
      if (entry.status !== 'pending_review') {
        res.status(409).json({ ok: false, error: `Withdrawal is already ${entry.status}.` });
        return;
      }
      if (!action) {
        res.status(400).json({ ok: false, error: 'Action must be "approve", "mark_paid", or "reject".' });
        return;
      }

      if (action === 'mark_paid') {
        entry.status = 'completed';
        entry.resultDesc = note || `Marked paid manually by ${authUser.email || authUser.uid}.`;
        entry.reviewedBy = authUser.email || authUser.uid;
        entry.reviewedAtIso = new Date().toISOString();
        entry.updatedAt = Date.now();
        savePaymentLedgerEntry(entry);

        const updatedWallet = (await finalizeWithdrawalFundsAtomic(entry, entry.resultDesc)) || getOrInitServerWallet(entry.uid);

        recordFinancialAudit({
          event: 'withdraw_approved',
          reference: entry.reference,
          uid: entry.uid,
          actorEmail: authUser.email,
          channel: entry.channel,
          networkCode: entry.networkCode,
          amount: entry.amount,
          fee: entry.fee,
          currency: entry.currency || 'KES',
          status: 'completed',
          note: entry.resultDesc,
        });
        res.json({ ok: true, status: entry.status, entry, walletBalance: updatedWallet.balance, wallet: updatedWallet });
        return;
      }

      if (action === 'reject') {
        entry.status = 'failed';
        entry.resultDesc = note || 'Withdrawal rejected by admin; reserved funds released.';
        entry.reviewedBy = authUser.email || authUser.uid;
        entry.reviewedAtIso = new Date().toISOString();
        entry.updatedAt = Date.now();
        savePaymentLedgerEntry(entry);
        const restoredWallet = await finalizeWithdrawalFundsAtomic(entry, entry.resultDesc);
        recordFinancialAudit({
          event: 'withdraw_rejected',
          reference: entry.reference,
          uid: entry.uid,
          actorEmail: authUser.email,
          channel: entry.channel,
          networkCode: entry.networkCode,
          amount: entry.amount,
          fee: entry.fee,
          currency: entry.currency || 'KES',
          status: 'failed',
          note: entry.resultDesc,
        });
        res.json({ ok: true, status: entry.status, entry, ...(restoredWallet ? { wallet: restoredWallet, walletBalance: restoredWallet.balance } : {}) });
        return;
      }

      // Approve: submit B2C payout through SasaPay using normalized phone and dynamic NetworkCode
      const cfg = getGatewayRuntimeConfig('sasapay');
      const cleanClientId = sanitizeGatewayCredential(cfg.apiKey);
      const cleanClientSecret = sanitizeGatewayCredential(cfg.secretKey);
      const effectiveMerchantCode = sanitizeGatewayCredential(
        (cfg.defaultMerchantType === 'till'
          ? cfg.tillCode || cfg.paybillCode
          : cfg.paybillCode || cfg.tillCode) || cfg.merchantCode
      );
      if (!cfg.withdrawConfigured || !cleanClientId || !cleanClientSecret || !effectiveMerchantCode) {
        res.status(503).json({
          ok: false,
          error: 'SasaPay payout credentials are not configured for approval disbursement.',
        });
        return;
      }

      const norm = normalizeSasaPayPhone(entry.phone, entry.countryCode || 'KE', entry.channel || 'mpesa');
      if (!norm.valid || !norm.isKenyan) {
        res.status(400).json({
          ok: false,
          error: !norm.valid ? norm.error : 'Only approved Kenyan SasaPay payout destinations are supported.',
        });
        return;
      }
      const networkCode = entry.networkCode || resolveSasaPayNetworkCode(entry.channel, norm.localKe);
      const sasaV1Base = resolveSasaPayApiV1Base(cfg.baseUrl);
      const callback = resolveGatewayCallbackUrl(cfg.callbackUrl, '/api/sasapay/callback', req);
      const netPayout = Math.max(
        0,
        Number((Number(entry.amount) - Number(entry.fee || 0)).toFixed(2))
      );
      if (netPayout < 1) {
        res.status(400).json({ ok: false, error: 'Net payout after withdrawal fee must be at least KES 1.' });
        return;
      }

      try {
        const sendApprovedB2c = async (forceRefresh: boolean) => {
          const token = await getSasaPayToken(sasaV1Base, cleanClientId, cleanClientSecret, forceRefresh);
          return fetch(`${sasaV1Base}${cfg.withdrawPath}`, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json',
              Accept: 'application/json',
            },
            body: JSON.stringify({
              MerchantCode: effectiveMerchantCode,
              MerchantTransactionReference: entry.reference,
              Amount: netPayout.toFixed(2),
              Currency: 'KES',
              ReceiverNumber: norm.normalizedSasaPay,
              Channel: networkCode,
              Reason: 'SWARI SHOP Payout',
              CallBackURL: callback,
            }),
            signal: AbortSignal.timeout(15000),
          });
        };
        let resp = await sendApprovedB2c(false);
        if (resp.status === 401) {
          resp = await sendApprovedB2c(true);
        }
        const data = (await resp.json().catch(() => ({}))) as {
          status?: boolean;
          detail?: string;
          message?: string;
          B2CRequestID?: string;
          ConversationID?: string;
          OriginatorConversationID?: string;
          ResponseCode?: string;
          ResponseDescription?: string;
        };
        if (!resp.ok || data.status === false || (data.ResponseCode && data.ResponseCode !== '0')) {
          const errMsg =
            data.detail || data.message || data.ResponseDescription || 'SasaPay rejected approved payout.';
          const isFloatErr = isSasaPayMerchantFloatError(errMsg);
          if (isFloatErr) {
            // Keep queued in pending_review so Admin can top up float or use "Mark Paid"
            entry.resultDesc = `SasaPay float too low (${errMsg}). Top up SasaPay B2C float or click Mark Paid after sending manually.`;
            entry.updatedAt = Date.now();
            savePaymentLedgerEntry(entry);
            recordFinancialAudit({
              event: 'withdraw_manual_review',
              reference: entry.reference,
              uid: entry.uid,
              actorEmail: authUser.email,
              channel: entry.channel,
              networkCode,
              amount: entry.amount,
              fee: entry.fee,
              currency: entry.currency || 'KES',
              status: 'pending_review',
              note: entry.resultDesc,
            });
            res.status(409).json({ ok: false, error: entry.resultDesc });
            return;
          }
          entry.status = 'failed';
          entry.resultDesc = errMsg;
          entry.reviewedBy = authUser.email || authUser.uid;
          entry.reviewedAtIso = new Date().toISOString();
          entry.updatedAt = Date.now();
          finalizePaymentLedgerEntry(entry);
          recordFinancialAudit({
            event: 'withdraw_failed_reversed',
            reference: entry.reference,
            uid: entry.uid,
            actorEmail: authUser.email,
            channel: entry.channel,
            networkCode,
            amount: entry.amount,
            fee: entry.fee,
            currency: entry.currency || 'KES',
            status: 'failed',
            note: entry.resultDesc,
          });
          res.status(resp.status >= 400 ? resp.status : 502).json({ ok: false, error: entry.resultDesc });
          return;
        }
        entry.status = 'pending';
        entry.reviewedBy = authUser.email || authUser.uid;
        entry.reviewedAtIso = new Date().toISOString();
        entry.providerRef = String(
          data.B2CRequestID || data.ConversationID || data.OriginatorConversationID || entry.reference
        );
        entry.resultDesc = data.detail || 'Approved and submitted to SasaPay; awaiting final confirmation.';
        entry.updatedAt = Date.now();
        savePaymentLedgerEntry(
          entry,
          [data.B2CRequestID, data.ConversationID, data.OriginatorConversationID].filter(Boolean) as string[]
        );
        recordFinancialAudit({
          event: 'withdraw_approved',
          reference: entry.reference,
          uid: entry.uid,
          actorEmail: authUser.email,
          channel: entry.channel,
          networkCode,
          amount: entry.amount,
          fee: entry.fee,
          currency: entry.currency || 'KES',
          status: 'pending',
          note: note || `Approved by ${authUser.email || authUser.uid} and submitted to SasaPay.`,
        });
        res.json({ ok: true, status: entry.status, entry });
      } catch {
        res.status(502).json({ ok: false, error: 'Failed to reach SasaPay for payout approval.' });
      }
    }
  );

  function computeStkPromptAmount(depositAmount: number): number {
    const amt = Number(depositAmount.toFixed(2));
    if (amt < 100) {
      return Number((amt + 5).toFixed(2));
    }
    const extra = Math.max(10, Math.round(amt * 0.1));
    return Number((amt + extra).toFixed(2));
  }

  const activePaymentPollers = new Set<string>();
  const PENDING_POLL_INTERVAL_MS = 5_000;

  function schedulePendingPaymentPoll(entry: PaymentLedgerEntry) {
    if (entry.type !== 'deposit' || entry.status !== 'pending') return;
    if (activePaymentPollers.has(entry.reference)) return;
    if (entry.flow !== 'sasapay-c2b' && entry.flow !== 'sasapay-checkout' && entry.flow !== 'daraja-stk') return;
    activePaymentPollers.add(entry.reference);

    const tick = async () => {
      try {
        const current = paymentLedger.get(entry.reference);
        if (!current || current.status !== 'pending') {
          activePaymentPollers.delete(entry.reference);
          return;
        }
        const cfg = getGatewayRuntimeConfig(current.provider);
        if (
          (current.flow === 'sasapay-c2b' || current.flow === 'sasapay-checkout') &&
          cfg.apiKey &&
          cfg.secretKey
        ) {
          const outcome = await verifyAndFinalizeSasaPayDeposit(current, cfg, 'auto-poller');
          if (outcome.finalized) {
            activePaymentPollers.delete(entry.reference);
            return;
          }
        } else if (
          current.flow === 'daraja-stk' &&
          current.providerRef &&
          cfg.apiKey &&
          cfg.secretKey &&
          cfg.shortcode &&
          cfg.passkey
        ) {
          const token = await getOAuthClientToken(cfg.baseUrl, cfg.apiKey, cfg.secretKey, 'Daraja');
          const timestamp = formatDarajaTimestamp();
          const password = Buffer.from(`${cfg.shortcode}${cfg.passkey}${timestamp}`).toString('base64');
          const r = await fetch(`${cfg.baseUrl}/mpesa/stkpushquery/v1/query`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({
              BusinessShortCode: cfg.shortcode,
              Password: password,
              Timestamp: timestamp,
              CheckoutRequestID: current.providerRef,
            }),
            signal: AbortSignal.timeout(8000),
          });
          if (r.ok) {
            const j = (await r.json()) as { ResultCode?: string | number; ResultDesc?: string };
            const code = j.ResultCode !== undefined && j.ResultCode !== null ? String(j.ResultCode) : '';
            if (code === '0') {
              current.status = 'completed';
              current.receiptNumber = current.receiptNumber || current.providerRef;
              current.resultDesc = j.ResultDesc || 'M-Pesa STK Push confirmed.';
              current.updatedAt = Date.now();
              finalizePaymentLedgerEntry(current);
              activePaymentPollers.delete(entry.reference);
              return;
            }
            if (code && code !== '4999') {
              current.status = 'failed';
              current.resultDesc = j.ResultDesc || 'M-Pesa transaction was cancelled or failed.';
              current.updatedAt = Date.now();
              finalizePaymentLedgerEntry(current);
              activePaymentPollers.delete(entry.reference);
              return;
            }
          }
        }
      } catch {
        // Keep checking on transient network errors — never mark failed on timeout/API error
      }
      const latest = paymentLedger.get(entry.reference);
      if (latest && latest.status === 'pending') {
        const ageMs = Date.now() - (latest.updatedAt || Date.now());
        // Respect throttling cooldown if recent verification hit rate limiting
        const throttled = /throttl|rate[- ]limit|429/i.test(String(latest.verificationError || latest.resultDesc || ''));
        const baseDelay =
          ageMs < 3 * 60_000 ? PENDING_POLL_INTERVAL_MS : ageMs < 15 * 60_000 ? 15_000 : 60_000;
        const nextDelay = throttled ? Math.max(45_000, baseDelay) : baseDelay;
        setTimeout(() => void tick(), nextDelay);
      } else {
        activePaymentPollers.delete(entry.reference);
      }
    };
    setTimeout(() => void tick(), 3_000);
  }

  // Resume background verification for recent pending deposits (< 6h old) & retry unapplied Firestore credits after restart
  setTimeout(() => {
    const seen = new Set<string>();
    const cutoffMs = Date.now() - 6 * 60 * 60_000;
    for (const entry of paymentLedger.values()) {
      if (!entry?.reference || seen.has(entry.reference)) continue;
      seen.add(entry.reference);
      const isRecent = (entry.updatedAt || 0) >= cutoffMs;
      const wronglyMarkedPendingFailed =
        isRecent &&
        entry.type === 'deposit' &&
        entry.status === 'failed' &&
        !entry.creditedOnServer &&
        entry.walletCreditStatus !== 'credited' &&
        (entry.flow === 'sasapay-c2b' || entry.flow === 'sasapay-checkout') &&
        /^(pending|processing|awaiting.*)$/i.test(
          String(entry.verificationError || entry.resultDesc || '').trim()
        );
      if (wronglyMarkedPendingFailed) {
        entry.status = 'pending';
        entry.verificationError = undefined;
        entry.resultDesc = 'Re-verifying live payment status with SasaPay...';
        entry.updatedAt = Date.now();
        persistPaymentLedgerSync();
        schedulePendingPaymentPoll(entry);
      } else if (isRecent && entry.type === 'deposit' && entry.status === 'pending') {
        schedulePendingPaymentPoll(entry);
      } else if (
        entry.type === 'deposit' &&
        entry.status === 'completed' &&
        entry.appliedToFirestore === false
      ) {
        onPaymentEntryFinalized?.(entry);
      }
    }
  }, 4_000);

  app.post('/api/mpesa/deposit', requireFirebaseAuth, async (req, res) => {
    const authUser = (req as express.Request & { authUser: { uid: string; email?: string } }).authUser;
    const rawPhone = String(req.body?.phone || '');
    const amount = Number(req.body?.amount);
    const requestedCountry = typeof req.body?.countryCode === 'string' ? req.body.countryCode.trim().toUpperCase() : 'KE';
    const requestedCurrency = typeof req.body?.currency === 'string' ? req.body.currency.trim().toUpperCase() : 'KES';
    const rawChannel = String(req.body?.channel || req.body?.network || 'mpesa').trim().toLowerCase();
    const channel: SasaPayChannelId =
      rawChannel.includes('airtel')
        ? 'airtel'
        : rawChannel.includes('tkash') || rawChannel.includes('t-kash')
        ? 'tkash'
        : rawChannel.includes('sasapay')
        ? 'sasapay_wallet'
        : rawChannel.includes('intl')
        ? 'intl_card'
        : rawChannel.includes('card')
        ? 'card'
        : rawChannel.includes('link') || req.body?.checkoutMode === 'payment_link'
        ? 'payment_link'
        : 'mpesa';

    const sasaSettings = sasaPayStore.getSettings();
    const channelEnabledMap: Record<SasaPayChannelId, boolean> = {
      mpesa: sasaSettings.channels.mpesaDeposit,
      airtel: sasaSettings.channels.airtelDeposit,
      tkash: sasaSettings.channels.tkashDeposit,
      sasapay_wallet: sasaSettings.channels.sasapayWalletDeposit,
      card: sasaSettings.channels.cardDeposit,
      intl_card: sasaSettings.channels.intlCardDeposit,
      payment_link: sasaSettings.channels.paymentLinkDeposit,
    };
    if (!channelEnabledMap[channel]) {
      res.status(400).json({
        ok: false,
        error: `The selected SasaPay deposit channel (${channel}) is not currently enabled for this merchant account.`,
      });
      return;
    }

    const { minDeposit, maxDeposit } = sasaSettings.limits;
    if (!Number.isFinite(amount) || amount < minDeposit || amount > maxDeposit) {
      res.status(400).json({
        ok: false,
        error: `Deposit must be between ${requestedCurrency} ${minDeposit.toLocaleString()} and ${requestedCurrency} ${maxDeposit.toLocaleString()}.`,
      });
      return;
    }

    const isHostedCheckout = channel === 'card' || channel === 'intl_card' || channel === 'payment_link';
    const normPhone = normalizeSasaPayPhone(rawPhone, requestedCountry, channel);
    if (!isHostedCheckout) {
      if (!normPhone.valid) {
        res.status(400).json({ ok: false, error: normPhone.error });
        return;
      }
      if (!normPhone.isKenyan) {
        res.status(400).json({
          ok: false,
          error: `SasaPay mobile-money deposits only support Kenyan numbers (+254). Foreign mobile-money networks (${requestedCountry}) are not assumed supported. Use SasaPay Hosted Card Checkout if enabled.`,
        });
        return;
      }
    }

    const depositQuote = computeDepositFee(amount, sasaSettings.limits);
    const creditedAmount = Number(depositQuote.creditAmount.toFixed(2));
    const depositFee = depositQuote.fee;
    const chargeAmount = Number(depositQuote.chargeAmount.toFixed(2));
    const cfg = getGatewayRuntimeConfig('sasapay');
    prunePaymentLedger();

    if (!cfg.depositConfigured) {
      res.status(503).json({
        ok: false,
        code: 'PAYMENT_API_NOT_CONFIGURED',
        error: 'Deposits are disabled because SasaPay is not enabled for deposits in Admin Studio.',
      });
      return;
    }

    const cleanClientId = sanitizeGatewayCredential(cfg.apiKey);
    const cleanClientSecret = sanitizeGatewayCredential(cfg.secretKey);
    const requestedAccountType =
      req.body?.accountType === 'till'
        ? 'till'
        : req.body?.accountType === 'paybill'
        ? 'paybill'
        : cfg.defaultMerchantType || 'paybill';
    const effectiveMerchantCode = sanitizeGatewayCredential(
      (requestedAccountType === 'till'
        ? cfg.tillCode || cfg.paybillCode
        : cfg.paybillCode || cfg.tillCode) || cfg.merchantCode
    );
    let activeBaseUrl = resolveSasaPayApiV1Base(cfg.baseUrl);
    let activeEnv: 'sandbox' | 'production' = activeBaseUrl.includes('sandbox.sasapay.app')
      ? 'sandbox'
      : 'production';
    const callback = resolveGatewayCallbackUrl(cfg.callbackUrl, '/api/sasapay/callback', req);
    const reference = `SWARI${Date.now().toString(36).toUpperCase()}${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

    const networkCode = isHostedCheckout
      ? ''
      : resolveSasaPayNetworkCode(channel, normPhone.valid ? normPhone.localKe : null);
    const localPhone = normPhone.valid ? normPhone.localKe || normPhone.e164 : rawPhone;
    const internationalPhone = normPhone.valid ? normPhone.normalizedSasaPay : '';

    // Store the pending deposit BEFORE initiating SasaPay so instant callbacks never miss the reference
    const initialLedgerEntry: PaymentLedgerEntry = {
      reference,
      merchantTransactionRef: reference,
      uid: authUser.uid,
      provider: 'sasapay',
      type: 'deposit',
      flow: isHostedCheckout ? 'sasapay-checkout' : 'sasapay-c2b',
      channel,
      ...(networkCode ? { networkCode } : {}),
      amount: chargeAmount,
      creditedAmount,
      fee: depositFee,
      phone: localPhone,
      currency: isHostedCheckout && requestedCurrency === 'USD' ? 'USD' : 'KES',
      countryCode: isHostedCheckout ? requestedCountry : 'KE',
      merchantCode: effectiveMerchantCode,
      status: 'pending',
      walletCreditStatus: 'pending',
      resultDesc: 'Initiating SasaPay payment request...',
      updatedAt: Date.now(),
    };
    savePaymentLedgerEntry(initialLedgerEntry);

    try {
      // Reuse valid shared OAuth token (never re-authenticate per deposit)
      let initialTokenOk = false;
      const primaryTokAttempt = await requestSasaPayToken(activeBaseUrl, cleanClientId, cleanClientSecret, false);
      if (primaryTokAttempt.ok) {
        initialTokenOk = true;
      } else if (
        !primaryTokAttempt.throttled &&
        !primaryTokAttempt.temporaryUnavailable &&
        activeBaseUrl.includes('sasapay.app') &&
        (primaryTokAttempt.status === 401 || primaryTokAttempt.status === 403 || primaryTokAttempt.status === 400)
      ) {
        const altBase =
          activeEnv === 'production'
            ? 'https://sandbox.sasapay.app/api/v1'
            : 'https://api.sasapay.app/api/v1';
        const altTokAttempt = await requestSasaPayToken(altBase, cleanClientId, cleanClientSecret, false);
        if (altTokAttempt.ok) {
          activeBaseUrl = altBase;
          activeEnv = altBase.includes('sandbox.sasapay.app') ? 'sandbox' : 'production';
          initialTokenOk = true;
        }
      }

      if (!initialTokenOk) {
        const isThrottleOrDown = !primaryTokAttempt.ok && (primaryTokAttempt.throttled || primaryTokAttempt.temporaryUnavailable);
        const egress = isThrottleOrDown ? null : await detectServerOutboundIp();
        const ipHint = egress?.ip ? ` Server outbound IP to whitelist: ${egress.ip}.` : '';
        const errMsg = isThrottleOrDown
          ? primaryTokAttempt.ok
            ? 'SasaPay temporarily unavailable.'
            : primaryTokAttempt.errorMessage
          : `SasaPay Authorization Failure (${primaryTokAttempt.ok ? '' : primaryTokAttempt.errorMessage}). Verify Client ID, Client Secret, and Sandbox/Production mode in Admin Studio.${ipHint}`;
        initialLedgerEntry.status = 'failed';
        initialLedgerEntry.resultDesc = errMsg;
        initialLedgerEntry.updatedAt = Date.now();
        persistPaymentLedgerSync();
        recordFinancialAudit({
          event: 'deposit_failed',
          reference,
          uid: authUser.uid,
          actorEmail: authUser.email,
          channel,
          networkCode: networkCode || undefined,
          amount: creditedAmount,
          currency: requestedCurrency,
          status: 'failed',
          note: isThrottleOrDown ? 'SasaPay OAuth temporarily unavailable during deposit.' : 'SasaPay OAuth token failure during deposit.',
        });
        if (!primaryTokAttempt.ok && primaryTokAttempt.retryAfterSec > 0) {
          res.setHeader('Retry-After', String(primaryTokAttempt.retryAfterSec));
        }
        const statusOut = !primaryTokAttempt.ok && primaryTokAttempt.throttled
          ? 429
          : !primaryTokAttempt.ok && primaryTokAttempt.temporaryUnavailable
          ? 503
          : 502;
        res.status(statusOut).json({ ok: false, error: errMsg });
        return;
      }

      // Hosted Checkout (Card / International Card / Payment Link)
      if (isHostedCheckout) {
        const token = await getSasaPayToken(activeBaseUrl, cleanClientId, cleanClientSecret, false);
        const hostedPayload = {
          MerchantCode: effectiveMerchantCode,
          Currency: requestedCurrency === 'USD' ? 'USD' : 'KES',
          Amount: chargeAmount.toFixed(2),
          AccountReference: reference,
          TransactionDesc: 'SWARI SHOP',
          CallBackURL: callback,
          SuccessURL: callback,
          FailureURL: callback,
          MpesaEnabled: Boolean(sasaSettings.channels.mpesaDeposit),
          AirtelEnabled: Boolean(sasaSettings.channels.airtelDeposit),
          CardEnabled: Boolean(sasaSettings.channels.cardDeposit || sasaSettings.channels.intlCardDeposit),
          SasaPayWalletEnabled: Boolean(sasaSettings.channels.sasapayWalletDeposit),
          ...(normPhone.valid ? { PhoneNumber: normPhone.normalizedSasaPay } : {}),
        };
        const resp = await fetch(`${activeBaseUrl}/payments/request-payment-link/`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify(hostedPayload),
          signal: AbortSignal.timeout(15000),
        });
        const data = (await resp.json().catch(() => ({}))) as {
          status?: boolean;
          detail?: string;
          message?: string;
          PaymentLink?: string;
          CheckoutURL?: string;
          checkout_url?: string;
          payment_url?: string;
          TransactionReference?: string;
          CheckoutRequestID?: string;
          ResponseDescription?: string;
        };
        const checkoutUrl =
          data.PaymentLink || data.CheckoutURL || data.checkout_url || data.payment_url || '';
        const providerRef = data.CheckoutRequestID || data.TransactionReference || reference;
        if (!resp.ok || data.status === false || !checkoutUrl) {
          const errMsg =
            data.detail ||
            data.message ||
            data.ResponseDescription ||
            'SasaPay Hosted Checkout is not confirmed or enabled on this merchant account.';
          initialLedgerEntry.status = 'failed';
          initialLedgerEntry.resultDesc = errMsg;
          initialLedgerEntry.updatedAt = Date.now();
          persistPaymentLedgerSync();
          recordFinancialAudit({
            event: 'deposit_failed',
            reference,
            uid: authUser.uid,
            actorEmail: authUser.email,
            channel,
            amount: creditedAmount,
            currency: requestedCurrency,
            status: 'failed',
            note: errMsg,
          });
          res.status(resp.status >= 400 ? resp.status : 502).json({ ok: false, error: errMsg });
          return;
        }
        initialLedgerEntry.providerRef = String(providerRef);
        initialLedgerEntry.checkoutUrl = checkoutUrl;
        initialLedgerEntry.currency = hostedPayload.Currency;
        initialLedgerEntry.resultDesc = 'SasaPay Hosted Checkout link generated; awaiting verified payment.';
        initialLedgerEntry.updatedAt = Date.now();
        savePaymentLedgerEntry(initialLedgerEntry, String(providerRef), data.TransactionReference);
        schedulePendingPaymentPoll(initialLedgerEntry);
        recordFinancialAudit({
          event: 'deposit_initiated',
          reference,
          uid: authUser.uid,
          actorEmail: authUser.email,
          channel,
          amount: chargeAmount,
          fee: depositFee,
          currency: hostedPayload.Currency,
          status: 'pending',
          note: `SasaPay hosted checkout link generated (credit ${creditedAmount}, fee ${depositFee}, charged ${chargeAmount}).`,
        });
        res.json({
          ok: true,
          mode: 'sasapay-live',
          status: 'pending',
          checkoutRequestId: reference,
          authorizationUrl: checkoutUrl,
          creditedAmount,
          chargeAmount,
          fee: depositFee,
          message: 'Complete your payment securely on SasaPay Hosted Checkout. Your wallet credits only after server verification.',
        });
        return;
      }

      // Direct C2B prompt (M-PESA 63902 / Airtel 63903 / T-Kash 63907 / SasaPay Wallet 0)
      const reqPath = normalizeGatewayPath(cfg.depositPath, '/payments/request-payment/');
      const isAuthFailurePayload = (
        status: number,
        payload: { detail?: string; message?: string; ResponseDescription?: string }
      ): boolean => {
        if (status === 401 || status === 403) return true;
        const combined = `${payload.detail || ''} ${payload.message || ''} ${payload.ResponseDescription || ''}`;
        return /authorization|unauthorized|invalid\s*token|authentication\s*fail|expired\s*token/i.test(combined);
      };

      const sendStkOnHost = async (targetBase: string, forceRefresh: boolean) => {
        const token = await getSasaPayToken(targetBase, cleanClientId, cleanClientSecret, forceRefresh);
        const resp = await fetch(`${targetBase}${reqPath}`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({
            MerchantCode: effectiveMerchantCode,
            NetworkCode: networkCode,
            Currency: 'KES',
            Amount: chargeAmount.toFixed(2),
            CallBackURL: callback,
            PhoneNumber: internationalPhone,
            TransactionDesc: 'SWARI SHOP',
            AccountReference: reference,
          }),
          signal: AbortSignal.timeout(15000),
        });
        const json = (await resp.json().catch(() => ({}))) as {
          status?: boolean; detail?: string; message?: string; CheckoutRequestID?: string;
          MerchantRequestID?: string; TransactionReference?: string; ResponseCode?: string;
          ResponseDescription?: string; CustomerMessage?: string;
        };
        return { resp, json };
      };

      let { resp: response, json: data } = await sendStkOnHost(activeBaseUrl, false);
      if (isAuthFailurePayload(response.status, data)) {
        ({ resp: response, json: data } = await sendStkOnHost(activeBaseUrl, true));
      }
      if (isAuthFailurePayload(response.status, data) && activeBaseUrl.includes('sasapay.app')) {
        const altBase =
          activeEnv === 'production'
            ? 'https://sandbox.sasapay.app/api/v1'
            : 'https://api.sasapay.app/api/v1';
        const altAttempt = await requestSasaPayToken(altBase, cleanClientId, cleanClientSecret, false);
        if (altAttempt.ok) {
          const altResult = await sendStkOnHost(altBase, false);
          if (!isAuthFailurePayload(altResult.resp.status, altResult.json)) {
            response = altResult.resp;
            data = altResult.json;
            activeBaseUrl = altBase;
            activeEnv = altBase.includes('sandbox.sasapay.app') ? 'sandbox' : 'production';
          }
        }
      }

      const providerRef = data.CheckoutRequestID || data.MerchantRequestID || data.TransactionReference;
      if (!response.ok || data.status === false || (data.ResponseCode && data.ResponseCode !== '0') || !providerRef) {
        const rawErr =
          data.detail || data.message || data.ResponseDescription || `SasaPay could not initiate the ${channel.toUpperCase()} prompt.`;
        let errorOut = rawErr;
        if (isAuthFailurePayload(response.status, data)) {
          const egress = await detectServerOutboundIp();
          const ipHint = egress.ip ? ` Whitelist server IP ${egress.ip} in SasaPay Portal.` : '';
          errorOut = `SasaPay ${rawErr} (mode: ${activeEnv}, MerchantCode: ${effectiveMerchantCode || 'missing'}). Confirm Client ID, Client Secret, and Merchant Code match your SasaPay ${activeEnv} account.${ipHint}`;
        }
        initialLedgerEntry.status = 'failed';
        initialLedgerEntry.resultDesc = errorOut;
        initialLedgerEntry.updatedAt = Date.now();
        persistPaymentLedgerSync();
        recordFinancialAudit({
          event: 'deposit_failed',
          reference,
          uid: authUser.uid,
          actorEmail: authUser.email,
          channel,
          networkCode,
          amount: creditedAmount,
          currency: 'KES',
          status: 'failed',
          note: errorOut,
        });
        res.status(response.status >= 400 ? response.status : 502).json({ ok: false, error: errorOut });
        return;
      }

      initialLedgerEntry.providerRef = String(providerRef);
      if (data.TransactionReference && !initialLedgerEntry.merchantTransactionRef) {
        initialLedgerEntry.merchantTransactionRef = String(data.TransactionReference);
      } else if (data.TransactionReference && String(data.TransactionReference).trim() !== reference) {
        // Keep our own reference in merchantTransactionRef if SasaPay expects it, while aliasing theirs
      }
      initialLedgerEntry.resultDesc = data.detail || data.CustomerMessage || `SasaPay ${channel.toUpperCase()} prompt sent.`;
      initialLedgerEntry.updatedAt = Date.now();
      savePaymentLedgerEntry(initialLedgerEntry, String(providerRef), data.MerchantRequestID, data.TransactionReference);
      schedulePendingPaymentPoll(initialLedgerEntry);
      recordFinancialAudit({
        event: 'deposit_initiated',
        reference,
        uid: authUser.uid,
        actorEmail: authUser.email,
        channel,
        networkCode,
        amount: chargeAmount,
        fee: depositFee,
        currency: 'KES',
        status: 'pending',
        note: `SasaPay C2B initiated to ${internationalPhone} (NetworkCode ${networkCode}; credit KES ${creditedAmount}, fee KES ${depositFee}, charged KES ${chargeAmount}).`,
      });
      res.json({
        ok: true,
        mode: 'sasapay-live',
        status: 'pending',
        checkoutRequestId: reference,
        normalizedPhone: internationalPhone,
        networkCode,
        creditedAmount,
        chargeAmount,
        fee: depositFee,
        message:
          data.detail ||
          data.CustomerMessage ||
          `SWARI SHOP prompt sent to ${internationalPhone} for KES ${chargeAmount.toLocaleString()}. Enter your PIN to complete.`,
      });
      return;

    } catch (err) {
      recordFinancialAudit({
        event: 'deposit_failed',
        reference,
        uid: authUser.uid,
        actorEmail: authUser.email,
        channel,
        networkCode: networkCode || undefined,
        amount: creditedAmount,
        currency: requestedCurrency,
        status: 'failed',
        note: err instanceof Error ? err.message : 'SasaPay deposit request failed.',
      });
      res.status(502).json({
        ok: false,
        error: err instanceof Error ? err.message : 'SasaPay deposit request failed.',
      });
    }
  });

  app.get('/api/mpesa/withdraw-quote', requireFirebaseAuth, async (req, res) => {
    const sasaSettings = sasaPayStore.getSettings();
    const { minWithdraw, maxWithdraw, requireManualApprovalAbove } = sasaSettings.limits;
    const amount = Math.round(Number(req.query.amount));
    if (!Number.isFinite(amount) || amount < minWithdraw || amount > maxWithdraw) {
      res.status(400).json({
        ok: false,
        error: `Amount must be between KES ${minWithdraw.toLocaleString()} and KES ${maxWithdraw.toLocaleString()}.`,
      });
      return;
    }
    const quote = computeWithdrawalFee(amount, sasaSettings.limits);
    res.json({
      ok: true,
      provider: 'sasapay',
      amount,
      fee: quote.fee,
      totalDebit: quote.totalDebit,
      netPayout: quote.netPayout,
      requiresManualApproval: amount >= requireManualApprovalAbove,
      manualApprovalThreshold: requireManualApprovalAbove,
    });
  });

  app.post('/api/mpesa/withdraw', requireFirebaseAuth, withdrawRateLimit, async (req, res) => {
    const authUser = (req as express.Request & { authUser: { uid: string; email?: string } }).authUser;
    const rawPhone = String(req.body?.phone || '');
    const amount = Math.round(Number(req.body?.amount));
    const requestedCountry = typeof req.body?.countryCode === 'string' ? req.body.countryCode.trim().toUpperCase() : 'KE';
    const rawChannel = String(req.body?.channel || req.body?.network || 'mpesa').trim().toLowerCase();
    const channel: 'mpesa' | 'airtel' | 'tkash' | 'sasapay_wallet' =
      rawChannel.includes('airtel')
        ? 'airtel'
        : rawChannel.includes('tkash') || rawChannel.includes('t-kash')
        ? 'tkash'
        : rawChannel.includes('sasapay')
        ? 'sasapay_wallet'
        : 'mpesa';

    const sasaSettings = sasaPayStore.getSettings();
    const withdrawChannelEnabled: Record<typeof channel, boolean> = {
      mpesa: sasaSettings.channels.mpesaWithdraw,
      airtel: sasaSettings.channels.airtelWithdraw,
      tkash: sasaSettings.channels.tkashWithdraw,
      sasapay_wallet: sasaSettings.channels.sasapayWalletWithdraw,
    };
    if (!withdrawChannelEnabled[channel]) {
      res.status(400).json({
        ok: false,
        error: `The selected SasaPay withdrawal channel (${channel}) is currently disabled.`,
      });
      return;
    }

    const normPhone = normalizeSasaPayPhone(rawPhone, requestedCountry, channel);
    if (!normPhone.valid) {
      res.status(400).json({ ok: false, error: normPhone.error });
      return;
    }
    if (!normPhone.isKenyan) {
      res.status(400).json({
        ok: false,
        error: `SasaPay withdrawals are only supported for Kenyan destinations (+254). International withdrawals (${requestedCountry}) are not enabled.`,
      });
      return;
    }

    const { minWithdraw, maxWithdraw, requireManualApprovalAbove } = sasaSettings.limits;
    if (!Number.isFinite(amount) || amount < minWithdraw || amount > maxWithdraw) {
      res.status(400).json({
        ok: false,
        error: `Withdrawal must be between KES ${minWithdraw.toLocaleString()} and KES ${maxWithdraw.toLocaleString()}.`,
      });
      return;
    }

    const { fee, totalDebit, netPayout } = computeWithdrawalFee(amount, sasaSettings.limits);
    if (netPayout < 1) {
      res.status(400).json({
        ok: false,
        error: 'Net payout after the withdrawal fee must be at least KES 1.',
      });
      return;
    }
    const walletRec = await hydrateServerWalletFromFirestoreIfUninitialized(authUser.uid);
    const wbSummary = buildWelcomeBonusSummary(walletRec);
    if (!wbSummary.withdrawalUnlocked) {
      res.status(400).json({
        ok: false,
        code: 'CASINO_WAGER_REQUIRED',
        error: `You received a real KES ${wbSummary.amount.toLocaleString()} 1st-Time Welcome Bonus. Play KES ${wbSummary.remainingWager.toLocaleString()} more in Casino games (KES ${wbSummary.casinoWagerProgress.toLocaleString()} / KES ${wbSummary.casinoWagerRequired.toLocaleString()} wagered) to unlock withdrawals.`,
        welcomeBonus: wbSummary,
      });
      return;
    }

    const seenPendingWithdrawRefs = new Set<string>();
    let pendingWithdrawTotal = 0;
    for (const item of paymentLedger.values()) {
      if (
        item.uid === authUser.uid &&
        item.type === 'withdraw' &&
        (item.status === 'pending' || item.status === 'pending_review') &&
        !seenPendingWithdrawRefs.has(item.reference) &&
        !walletRec?.creditedPaymentRefs?.includes(item.reference) &&
        !walletRec?.appliedOpIds?.includes(`srv_wdr_${item.reference}`)
      ) {
        seenPendingWithdrawRefs.add(item.reference);
        pendingWithdrawTotal += Number(item.totalDebit ?? item.amount) || 0;
      }
    }
    const realBal = Math.max(0, Number(walletRec?.realBalance) || 0);
    const fakeBal = Math.max(0, Number(walletRec?.fakeBalance) || 0);
    const availableForWithdraw = Math.max(0, realBal - pendingWithdrawTotal);
    if (!walletRec || totalDebit > availableForWithdraw) {
      res.status(400).json({
        ok: false,
        error:
          fakeBal > 0 && realBal >= totalDebit && availableForWithdraw < totalDebit
            ? `You already have reserved/pending withdrawals totaling KES ${pendingWithdrawTotal.toLocaleString()}. Available real balance: KES ${availableForWithdraw.toLocaleString()}.`
            : fakeBal > 0
            ? `Insufficient real balance. Promo/bonus balance (KES ${fakeBal.toLocaleString()}) cannot be withdrawn. Need KES ${totalDebit.toLocaleString()}. Available: KES ${availableForWithdraw.toLocaleString()}.`
            : pendingWithdrawTotal > 0
            ? `Insufficient available balance. Reserved pending withdrawals: KES ${pendingWithdrawTotal.toLocaleString()}. Available: KES ${availableForWithdraw.toLocaleString()}.`
            : `Insufficient balance. Need KES ${totalDebit.toLocaleString()}. Available: KES ${availableForWithdraw.toLocaleString()}.`,
      });
      return;
    }

    const cfg = getGatewayRuntimeConfig('sasapay');
    const payoutKey = cfg.secretKey || cfg.apiKey;
    prunePaymentLedger();

    if (!cfg.withdrawConfigured || !payoutKey) {
      res.status(503).json({
        ok: false,
        code: 'PAYMENT_API_NOT_CONFIGURED',
        error: 'Withdrawals are disabled because SasaPay is not enabled for payouts in Admin Studio.',
      });
      return;
    }

    const localPhone = normPhone.localKe || normPhone.e164;
    const internationalPhone = normPhone.normalizedSasaPay;
    const networkCode = resolveSasaPayNetworkCode(channel, normPhone.localKe);
    const reference = `SWARIOUT${Date.now()}${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const effectiveMerchantCode = sanitizeGatewayCredential(
      (cfg.defaultMerchantType === 'till'
        ? cfg.tillCode || cfg.paybillCode
        : cfg.paybillCode || cfg.tillCode) || cfg.merchantCode
    );

    // Silent Admin-Wallet Balance Guard:
    // If the admin payout wallet lacks enough balance, keep the player's balance untouched
    // (never deduct/mark withdrawn) and never expose admin wallet details to the player.
    // Force-refresh cached balance if insufficient so admin wallet top-ups immediately unlock payouts.
    try {
      let balCheck = await fetchSasaPayMerchantBalance(cfg, false);
      if (balCheck.ok) {
        let floatEval = evaluateSasaPayPayoutFloat({
          balance: balCheck.balance,
          netPayout,
        });
        if (!floatEval.sufficient && balCheck.fromCache) {
          balCheck = await fetchSasaPayMerchantBalance(cfg, true);
          if (balCheck.ok) {
            floatEval = evaluateSasaPayPayoutFloat({
              balance: balCheck.balance,
              netPayout,
            });
          }
        }
        if (balCheck.ok && !floatEval.sufficient) {
          recordFinancialAudit({
            event: 'withdraw_rejected',
            reference,
            uid: authUser.uid,
            actorEmail: authUser.email,
            channel,
            networkCode,
            amount,
            fee,
            currency: 'KES',
            status: 'failed',
            note: `Deferred prior to player debit — admin payout wallet insufficient: ${floatEval.reason}`,
          });
          res.status(503).json({
            ok: false,
            code: 'WITHDRAWAL_TEMPORARILY_UNAVAILABLE',
            error:
              'Withdrawals are temporarily unavailable. Your wallet balance has not been deducted—please try again shortly.',
            wallet: walletRec,
          });
          return;
        }
      }
    } catch {
      // Proceed to gateway check below if balance lookup is transiently unavailable
    }

    // Atomically reserve/deduct totalDebit from spendable balance while SasaPay B2C runs
    const preReserveEntry: PaymentLedgerEntry = {
      reference,
      uid: authUser.uid,
      provider: 'sasapay',
      type: 'withdraw',
      flow: 'sasapay-b2c',
      channel,
      networkCode,
      amount,
      fee,
      totalDebit,
      phone: localPhone,
      currency: 'KES',
      countryCode: 'KE',
      merchantCode: effectiveMerchantCode,
      status: amount >= requireManualApprovalAbove ? 'pending_review' : 'pending',
      resultDesc:
        amount >= requireManualApprovalAbove
          ? `Queued for admin approval (≥ KES ${requireManualApprovalAbove.toLocaleString()}). Funds reserved.`
          : 'Withdrawal funds reserved; submitting payout.',
      updatedAt: Date.now(),
    };
    const reserveRes = await reserveWithdrawalFundsAtomic(preReserveEntry, authUser.uid);
    if (!reserveRes.ok) {
      res.status(400).json({
        ok: false,
        code: reserveRes.code || 'insufficient_balance',
        error: reserveRes.error || 'Insufficient available real balance.',
        wallet: reserveRes.wallet,
      });
      return;
    }

    // Reserve funds for manual admin review when amount exceeds threshold (only reached when admin wallet has sufficient float)
    if (amount >= requireManualApprovalAbove) {
      savePaymentLedgerEntry(preReserveEntry);
      recordFinancialAudit({
        event: 'withdraw_manual_review',
        reference,
        uid: authUser.uid,
        actorEmail: authUser.email,
        channel,
        networkCode,
        amount,
        fee,
        currency: 'KES',
        status: 'pending_review',
        note: `Withdrawal reserved pending admin review (${internationalPhone}).`,
      });
      res.json({
        ok: true,
        mode: 'sasapay-live',
        status: 'pending_review',
        checkoutRequestId: reference,
        normalizedPhone: internationalPhone,
        networkCode,
        fee,
        totalDebit,
        netPayout,
        wallet: reserveRes.wallet,
        message: `Withdrawal of KES ${amount.toLocaleString()} to ${internationalPhone} is queued for manual review. KES ${totalDebit.toLocaleString()} deducted from your balance.`,
      });
      return;
    }

    const neutralWithdrawUnavailableMsg =
      'Withdrawals are temporarily unavailable. Your wallet balance has not been deducted—please try again shortly.';

    try {
      const sasaV1Base = resolveSasaPayApiV1Base(cfg.baseUrl);
      const callback = resolveGatewayCallbackUrl(cfg.callbackUrl, '/api/sasapay/callback', req);

      const sendB2c = async (forceRefresh: boolean) => {
        const token = await getSasaPayToken(sasaV1Base, cfg.apiKey, cfg.secretKey, forceRefresh);
        return fetch(`${sasaV1Base}${cfg.withdrawPath}`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({
            MerchantCode: effectiveMerchantCode,
            MerchantTransactionReference: reference,
            Amount: netPayout.toFixed(2),
            Currency: 'KES',
            ReceiverNumber: internationalPhone,
            Channel: networkCode,
            Reason: 'SWARI SHOP Payout',
            CallBackURL: callback,
          }),
          signal: AbortSignal.timeout(15000),
        });
      };

      let response = await sendB2c(false);
      if (response.status === 401) {
        response = await sendB2c(true);
      }

      const data = (await response.json().catch(() => ({}))) as {
        status?: boolean; detail?: string; message?: string; B2CRequestID?: string; ConversationID?: string;
        OriginatorConversationID?: string; ResponseCode?: string; ResponseDescription?: string;
      };
      if (!response.ok || data.status === false || (data.ResponseCode && data.ResponseCode !== '0')) {
        const errMsg = data.detail || data.message || data.ResponseDescription || 'SasaPay payout could not be initiated.';
        const isMerchantInternalErr = isSasaPayMerchantFloatError(errMsg);
        // Never leave a player's money marked withdrawn when SasaPay cannot complete payout (including insufficient admin float).
        // Always release the reservation back to the player's wallet cleanly and never expose admin wallet balance to players.
        preReserveEntry.status = 'failed';
        preReserveEntry.resultDesc = isMerchantInternalErr
          ? `Reversed prior to completion — admin wallet float insufficient (${errMsg}).`
          : errMsg;
        preReserveEntry.updatedAt = Date.now();
        savePaymentLedgerEntry(preReserveEntry);
        const restoredWallet = await finalizeWithdrawalFundsAtomic(preReserveEntry, preReserveEntry.resultDesc);
        recordFinancialAudit({
          event: 'withdraw_failed_reversed',
          reference,
          uid: authUser.uid,
          actorEmail: authUser.email,
          channel,
          networkCode,
          amount,
          fee,
          currency: 'KES',
          status: 'failed',
          note: isMerchantInternalErr
            ? `SasaPay merchant float insufficient; player wallet kept intact: ${errMsg}`
            : `SasaPay rejected payout; reserved funds released: ${errMsg}`,
        });
        res.status(isMerchantInternalErr ? 503 : response.status >= 400 ? response.status : 502).json({
          ok: false,
          ...(isMerchantInternalErr ? { code: 'WITHDRAWAL_TEMPORARILY_UNAVAILABLE' } : {}),
          error: isMerchantInternalErr ? neutralWithdrawUnavailableMsg : errMsg,
          wallet: restoredWallet || walletRec,
        });
        return;
      }
      const entry: PaymentLedgerEntry = {
        reference,
        uid: authUser.uid,
        provider: 'sasapay',
        type: 'withdraw',
        flow: 'sasapay-b2c',
        channel,
        networkCode,
        amount,
        fee,
        totalDebit,
        phone: localPhone,
        currency: 'KES',
        countryCode: 'KE',
        merchantCode: effectiveMerchantCode,
        status: 'pending',
        resultDesc: data.detail || 'SasaPay payout accepted; awaiting confirmation.',
        updatedAt: Date.now(),
      };
      savePaymentLedgerEntry(
        entry,
        [data.B2CRequestID, data.ConversationID, data.OriginatorConversationID].filter(Boolean) as string[]
      );
      recordFinancialAudit({
        event: 'withdraw_requested',
        reference,
        uid: authUser.uid,
        actorEmail: authUser.email,
        channel,
        networkCode,
        amount,
        fee,
        currency: 'KES',
        status: 'pending',
        note: `SasaPay B2C submitted to ${internationalPhone} (Channel ${networkCode}).`,
      });
      res.json({
        ok: true,
        mode: 'sasapay-live',
        status: 'pending',
        checkoutRequestId: reference,
        normalizedPhone: internationalPhone,
        networkCode,
        fee,
        totalDebit,
        netPayout,
        wallet: reserveRes.wallet,
        message: data.detail || `SasaPay payout submitted to ${internationalPhone} (${networkCode}). KES ${totalDebit.toLocaleString()} deducted from your balance.`,
      });
      return;

    } catch (err) {
      const rawErr = err instanceof Error ? err.message : 'SasaPay disbursement failed before debit.';
      const isMerchantInternalErr = isSasaPayMerchantFloatError(rawErr);
      preReserveEntry.status = 'failed';
      preReserveEntry.resultDesc = rawErr;
      preReserveEntry.updatedAt = Date.now();
      savePaymentLedgerEntry(preReserveEntry);
      const restoredWallet = await finalizeWithdrawalFundsAtomic(preReserveEntry, rawErr);
      recordFinancialAudit({
        event: 'withdraw_failed_reversed',
        reference,
        uid: authUser.uid,
        actorEmail: authUser.email,
        channel,
        networkCode,
        amount,
        fee,
        currency: 'KES',
        status: 'failed',
        note: rawErr,
      });
      res.status(isMerchantInternalErr ? 503 : 502).json({
        ok: false,
        ...(isMerchantInternalErr ? { code: 'WITHDRAWAL_TEMPORARILY_UNAVAILABLE' } : {}),
        error: isMerchantInternalErr ? neutralWithdrawUnavailableMsg : rawErr,
        wallet: restoredWallet || walletRec,
      });
    }
  });

  // Poll Payment status (webhook cache + active GET status check)
  app.get('/api/mpesa/status/:reference', requireFirebaseAuth, async (req, res) => {
    const authUser = (req as express.Request & { authUser: { uid: string } }).authUser;
    const reference = String(req.params.reference || '').trim();
    if (!isSafeReference(reference)) {
      res.status(400).json({ ok: false, error: 'Invalid transaction reference.' });
      return;
    }

    const entry = paymentLedger.get(reference);
    if (!entry || entry.uid !== authUser.uid) {
      res.status(404).json({ ok: false, error: 'Transaction not found.' });
      return;
    }

    const cfg = getGatewayRuntimeConfig(entry.provider || 'custom');
    const payoutKey = cfg.secretKey || cfg.apiKey;
    if (entry.status === 'pending' && entry.flow === 'paystack-charge' && payoutKey) {
      try {
        const r = await fetch(
          `${cfg.baseUrl}/transaction/verify/${encodeURIComponent(reference)}`,
          {
            headers: { Authorization: `Bearer ${payoutKey}`, Accept: 'application/json' },
            signal: AbortSignal.timeout(8000),
          }
        );
        if (r.ok) {
          const j = (await r.json()) as {
            status?: boolean;
            data?: { status?: string; reference?: string; receipt_number?: string };
          };
          const st = String(j.data?.status || '').toLowerCase();
          if (st === 'success') {
            entry.status = 'completed';
            entry.receiptNumber = j.data?.receipt_number || j.data?.reference || entry.receiptNumber;
            entry.resultDesc = 'Paystack payment confirmed.';
          } else if (st === 'failed' || st === 'abandoned') {
            entry.status = 'failed';
            entry.resultDesc = 'Paystack payment failed or was abandoned.';
          }
          entry.updatedAt = Date.now();
        }
      } catch {
        // Keep current status on transient error
      }
    } else if (entry.status === 'pending' && (entry.flow === 'disbursement' || entry.flow === 'charges')) {
      try {
        if (entry.flow === 'disbursement' && payoutKey) {
          const r = await fetch(
            `${cfg.baseUrl}${cfg.withdrawPath}/${encodeURIComponent(reference)}`,
            {
              headers: { Authorization: `Bearer ${payoutKey}` },
              signal: AbortSignal.timeout(8000),
            }
          );
          if (r.ok) {
            const j = (await r.json()) as {
              status?: string;
              mpesa_receipt?: string | null;
              failure_reason?: string | null;
            };
            if (j.status === 'completed') {
              entry.status = 'completed';
              if (j.mpesa_receipt) entry.receiptNumber = j.mpesa_receipt;
              entry.resultDesc = 'M-Pesa payout delivered.';
            } else if (j.status === 'failed') {
              entry.status = 'failed';
              entry.resultDesc = j.failure_reason || 'M-Pesa rejected payout.';
            }
            entry.updatedAt = Date.now();
          }
        } else if (entry.flow === 'charges' && cfg.apiKey) {
          const r = await fetch(
            `${cfg.baseUrl}${cfg.depositPath}/${encodeURIComponent(reference)}`,
            {
              headers: { Authorization: `Bearer ${cfg.apiKey}` },
              signal: AbortSignal.timeout(8000),
            }
          );
          if (r.ok) {
            const j = (await r.json()) as { status?: string; reference?: string };
            if (j.status === 'completed') {
              entry.status = 'completed';
              entry.resultDesc = 'M-Pesa payment completed.';
            } else if (j.status === 'failed') {
              entry.status = 'failed';
              entry.resultDesc = 'M-Pesa payment cancelled or failed.';
            }
            entry.updatedAt = Date.now();
          }
        }
      } catch {
        // Keep current pending status if transient poll error occurs
      }
    } else if (
      entry.status === 'pending' &&
      entry.flow === 'daraja-stk' &&
      entry.providerRef &&
      cfg.apiKey &&
      cfg.secretKey &&
      cfg.shortcode &&
      cfg.passkey
    ) {
      try {
        const token = await getOAuthClientToken(cfg.baseUrl, cfg.apiKey, cfg.secretKey, 'Daraja');
        const timestamp = formatDarajaTimestamp();
        const password = Buffer.from(`${cfg.shortcode}${cfg.passkey}${timestamp}`).toString('base64');
        const r = await fetch(`${cfg.baseUrl}/mpesa/stkpushquery/v1/query`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({
            BusinessShortCode: cfg.shortcode,
            Password: password,
            Timestamp: timestamp,
            CheckoutRequestID: entry.providerRef,
          }),
          signal: AbortSignal.timeout(8000),
        });
        if (r.ok) {
          const j = (await r.json()) as {
            ResultCode?: string | number;
            ResultDesc?: string;
            ResponseCode?: string;
          };
          const code = j.ResultCode !== undefined && j.ResultCode !== null ? String(j.ResultCode) : '';
          if (code === '0') {
            entry.status = 'completed';
            entry.receiptNumber = entry.receiptNumber || entry.providerRef;
            entry.resultDesc = j.ResultDesc || 'M-Pesa STK Push confirmed.';
            entry.updatedAt = Date.now();
          } else if (code && code !== '4999') {
            entry.status = 'failed';
            entry.resultDesc = j.ResultDesc || 'M-Pesa transaction was cancelled or failed.';
            entry.updatedAt = Date.now();
          }
        }
      } catch {
        // Wait for callback or next poll on transient error
      }
    } else if (
      entry.status === 'pending' &&
      (entry.flow === 'sasapay-c2b' || entry.flow === 'sasapay-checkout') &&
      cfg.apiKey &&
      cfg.secretKey
    ) {
      try {
        await verifyAndFinalizeSasaPayDeposit(entry, cfg, 'status-poll');
      } catch {
        // Keep pending on transient poll error; background checker continues
      }
    }

    if (entry.status === 'completed' || entry.status === 'failed') {
      finalizePaymentLedgerEntry(entry);
    }
    const pendingDepPromise = inFlightDepositPromises.get(entry.reference);
    if (pendingDepPromise) {
      await pendingDepPromise;
    }
    const pendingChain = durableWalletStepChains.get(authUser.uid);
    if (pendingChain) {
      await pendingChain.catch(() => {});
    }

    const statusWallet =
      playersWalletStore.get(authUser.uid) ||
      (entry.status === 'completed'
        ? await hydrateServerWalletFromFirestoreIfUninitialized(authUser.uid)
        : null);
    res.json({
      ok: true,
      status: entry.status,
      receiptNumber: entry.receiptNumber,
      resultDesc: entry.resultDesc,
      walletCreditStatus: entry.walletCreditStatus || (entry.creditedOnServer ? 'credited' : 'pending'),
      bonusAwarded: entry.bonusAwarded || 0,
      wallet: statusWallet,
      welcomeBonus: buildWelcomeBonusSummary(statusWallet),
    });
  });

  // Authenticated M-Pesa receipt / reference recovery endpoint.
  // Verifies server-to-server against SasaPay (or existing user-owned ledger entry) before crediting ONCE.
  // Never credits unverified codes; falls back to an idempotent manual verification request for Admin review.
  const verifyCodeRateLimit = createFinancialRateLimiter({ windowMs: 60_000, max: 10, name: 'verify-code' });
  app.post('/api/mpesa/verify-code', requireFirebaseAuth, verifyCodeRateLimit, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const authUser = (req as express.Request & { authUser: { uid: string; email?: string } }).authUser;
    const rawCode = String(req.body?.code || req.body?.receiptNumber || req.body?.reference || '').trim().toUpperCase();
    const cleanCode = rawCode.replace(/[^A-Z0-9_-]/g, '').slice(0, 48);
    const requestedAmount = Number(req.body?.amount);
    const rawPhone = String(req.body?.phone || '').trim().slice(0, 32);

    if (!cleanCode || cleanCode.length < 6) {
      res.status(400).json({
        ok: false,
        error: 'Enter a valid M-Pesa confirmation code or transaction reference (at least 6 characters).',
      });
      return;
    }

    const receiptOwner = usedProviderReceipts.get(cleanCode);
    if (receiptOwner) {
      const ownerEntry = paymentLedger.get(receiptOwner);
      if (ownerEntry && ownerEntry.uid !== authUser.uid) {
        res.status(403).json({
          ok: false,
          error: 'This M-Pesa confirmation code has already been credited to another account.',
        });
        return;
      }
      if (ownerEntry) {
        if (!ownerEntry.creditedOnServer || ownerEntry.walletCreditStatus !== 'credited') {
          onPaymentEntryFinalized?.(ownerEntry);
          const p = inFlightDepositPromises.get(ownerEntry.reference);
          if (p) await p;
        }
        const w =
          playersWalletStore.get(authUser.uid) ||
          (await hydrateServerWalletFromFirestoreIfUninitialized(authUser.uid));
        res.json({
          ok: true,
          status: 'completed',
          alreadyCredited: true,
          receiptNumber: ownerEntry.receiptNumber || cleanCode,
          wallet: w,
          welcomeBonus: buildWelcomeBonusSummary(w),
          message: `Code ${cleanCode} is confirmed and already credited to your SwariBet wallet.`,
        });
        return;
      }
    }

    // 1. Check existing paymentLedger entries matching this code/reference/alias
    let matchedEntry: PaymentLedgerEntry | undefined = paymentLedger.get(cleanCode);
    if (!matchedEntry) {
      for (const e of paymentLedger.values()) {
        if (!e || e.type !== 'deposit') continue;
        if (
          (e.receiptNumber && e.receiptNumber.toUpperCase() === cleanCode) ||
          e.reference.toUpperCase() === cleanCode ||
          (e.providerRef && e.providerRef.toUpperCase() === cleanCode) ||
          (e.merchantTransactionRef && e.merchantTransactionRef.toUpperCase() === cleanCode) ||
          (Array.isArray(e.providerAliases) && e.providerAliases.some((a) => a.toUpperCase() === cleanCode))
        ) {
          matchedEntry = e;
          break;
        }
      }
    }

    if (matchedEntry && matchedEntry.uid !== authUser.uid) {
      res.status(403).json({
        ok: false,
        error: 'This transaction reference belongs to a different account.',
      });
      return;
    }

    const sasaCfg = getGatewayRuntimeConfig('sasapay');

    if (matchedEntry) {
      if (matchedEntry.status === 'pending' && matchedEntry.provider === 'sasapay' && sasaCfg.apiKey && sasaCfg.secretKey) {
        await verifyAndFinalizeSasaPayDeposit(matchedEntry, sasaCfg, `player-code:${cleanCode}`);
      }
      if (matchedEntry.status === 'completed') {
        if (!matchedEntry.creditedOnServer || matchedEntry.walletCreditStatus !== 'credited') {
          onPaymentEntryFinalized?.(matchedEntry);
        }
        const pendingP = inFlightDepositPromises.get(matchedEntry.reference);
        if (pendingP) await pendingP;
        const pendingChain = durableWalletStepChains.get(authUser.uid);
        if (pendingChain) await pendingChain.catch(() => {});
        const w =
          playersWalletStore.get(authUser.uid) ||
          (await hydrateServerWalletFromFirestoreIfUninitialized(authUser.uid));
        const creditAmt = Number(matchedEntry.creditedAmount ?? matchedEntry.amount);
        res.json({
          ok: true,
          status: 'completed',
          receiptNumber: matchedEntry.receiptNumber || cleanCode,
          creditedAmount: creditAmt,
          walletCreditStatus: matchedEntry.walletCreditStatus || 'credited',
          wallet: w,
          welcomeBonus: buildWelcomeBonusSummary(w),
          message: `Verified ${matchedEntry.receiptNumber || cleanCode}! KES ${creditAmt.toLocaleString('en-KE')} is in your SwariBet wallet.`,
        });
        return;
      }
    }

    // 2. Re-verify up to 5 of this player's own recent pending/uncredited SasaPay deposits live
    if (sasaCfg.apiKey && sasaCfg.secretKey) {
      const seenRefs = new Set<string>();
      const myRecentPending: PaymentLedgerEntry[] = [];
      for (const e of paymentLedger.values()) {
        if (
          !e?.reference ||
          seenRefs.has(e.reference) ||
          e.uid !== authUser.uid ||
          e.type !== 'deposit' ||
          e.provider !== 'sasapay'
        ) {
          continue;
        }
        seenRefs.add(e.reference);
        if (e.status === 'pending' || (e.status === 'completed' && !e.creditedOnServer)) {
          myRecentPending.push(e);
        }
      }
      myRecentPending.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      for (const cand of myRecentPending.slice(0, 5)) {
        if (cand.status === 'pending') {
          await verifyAndFinalizeSasaPayDeposit(cand, sasaCfg, `player-code-scan:${cleanCode}`);
        }
        if (cand.status === 'completed') {
          if (!cand.creditedOnServer || cand.walletCreditStatus !== 'credited') {
            onPaymentEntryFinalized?.(cand);
          }
          const pp = inFlightDepositPromises.get(cand.reference);
          if (pp) await pp;
          const matchesReceipt =
            cand.receiptNumber?.toUpperCase() === cleanCode ||
            cand.reference.toUpperCase() === cleanCode ||
            cand.providerRef?.toUpperCase() === cleanCode;
          if (matchesReceipt || myRecentPending.length === 1) {
            const w =
              playersWalletStore.get(authUser.uid) ||
              (await hydrateServerWalletFromFirestoreIfUninitialized(authUser.uid));
            const creditAmt = Number(cand.creditedAmount ?? cand.amount);
            res.json({
              ok: true,
              status: 'completed',
              receiptNumber: cand.receiptNumber || cleanCode,
              creditedAmount: creditAmt,
              walletCreditStatus: cand.walletCreditStatus || 'credited',
              wallet: w,
              welcomeBonus: buildWelcomeBonusSummary(w),
              message: `Verified ${cand.receiptNumber || cleanCode}! KES ${creditAmt.toLocaleString('en-KE')} credited to your wallet.`,
            });
            return;
          }
        }
      }

      // 3. Direct SasaPay lookup by M-Pesa receipt code / transaction reference
      const effectiveMerchant = String(
        sasaCfg.paybillCode || sasaCfg.tillCode || sasaCfg.merchantCode || ''
      ).trim();
      const v1Base = resolveSasaPayApiV1Base(sasaCfg.baseUrl);
      const queryBodies: Array<Record<string, string>> = [
        { MerchantCode: effectiveMerchant, MpesaReceiptNumber: cleanCode },
        { MerchantCode: effectiveMerchant, TransactionReference: cleanCode },
        { MerchantCode: effectiveMerchant, MerchantTransactionReference: cleanCode },
      ];
      const base = v1Base;
      {
        for (const payload of queryBodies) {
          try {
            const token = await getSasaPayToken(base, sasaCfg.apiKey, sasaCfg.secretKey, false);
            const r = await fetch(`${base}/transactions/status/`, {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${token}`,
                'Content-Type': 'application/json',
                Accept: 'application/json',
              },
              body: JSON.stringify(payload),
              signal: AbortSignal.timeout(8000),
            });
            if (!r.ok) continue;
            const j = (await r.json().catch(() => ({}))) as Record<string, unknown>;
            if (j.status === false || !j.data || typeof j.data !== 'object') continue;
            const parsed = extractSasaPayStatusResult(j);
            const merchantOk =
              !effectiveMerchant || !parsed.merchantCode || parsed.merchantCode === effectiveMerchant;
            const verifiedAmt = parsed.amount !== undefined && Number.isFinite(parsed.amount) ? parsed.amount : 0;
            const verifiedReceipt = (parsed.receiptNumber || cleanCode).trim().toUpperCase();
            if (parsed.status === 'completed' && merchantOk && verifiedAmt > 0 && verifiedReceipt) {
              if (usedProviderReceipts.has(verifiedReceipt)) {
                const existingRef = usedProviderReceipts.get(verifiedReceipt)!;
                const existingEntry = paymentLedger.get(existingRef);
                if (existingEntry && existingEntry.uid !== authUser.uid) {
                  res.status(403).json({
                    ok: false,
                    error: 'This M-Pesa receipt code has already been credited to another account.',
                  });
                  return;
                }
              }
              const sasaSettings = sasaPayStore.getSettings();
              const feeQuote = computeDepositFee(verifiedAmt, sasaSettings.limits);
              const creditedAmount = Number(feeQuote.creditAmount.toFixed(2));
              const recoveryRef = `SWARIREC_${verifiedReceipt}`;
              const recoveryEntry: PaymentLedgerEntry = {
                reference: recoveryRef,
                merchantTransactionRef: cleanCode,
                uid: authUser.uid,
                provider: 'sasapay',
                type: 'deposit',
                flow: 'sasapay-c2b',
                channel: 'mpesa',
                amount: verifiedAmt,
                creditedAmount,
                fee: feeQuote.fee,
                phone: rawPhone,
                currency: parsed.currency || 'KES',
                countryCode: 'KE',
                merchantCode: effectiveMerchant,
                status: 'completed',
                receiptNumber: verifiedReceipt,
                resultDesc: `Recovered & verified via M-Pesa code ${verifiedReceipt}.`,
                walletCreditStatus: 'pending',
                updatedAt: Date.now(),
              };
              usedProviderReceipts.set(verifiedReceipt, recoveryRef);
              finalizePaymentLedgerEntry(recoveryEntry);
              const rp = inFlightDepositPromises.get(recoveryRef);
              if (rp) await rp;
              const pendingChain = durableWalletStepChains.get(authUser.uid);
              if (pendingChain) await pendingChain.catch(() => {});
              const w =
                playersWalletStore.get(authUser.uid) ||
                (await hydrateServerWalletFromFirestoreIfUninitialized(authUser.uid));
              recordFinancialAudit({
                event: 'deposit_completed',
                reference: recoveryRef,
                uid: authUser.uid,
                actorEmail: authUser.email,
                amount: creditedAmount,
                fee: feeQuote.fee,
                currency: parsed.currency || 'KES',
                status: 'completed',
                note: `Player recovered paid deposit via M-Pesa code ${verifiedReceipt}.`,
              });
              res.json({
                ok: true,
                status: 'completed',
                receiptNumber: verifiedReceipt,
                creditedAmount,
                walletCreditStatus: recoveryEntry.walletCreditStatus || 'credited',
                wallet: w,
                welcomeBonus: buildWelcomeBonusSummary(w),
                message: `Verified M-Pesa code ${verifiedReceipt}! KES ${creditedAmount.toLocaleString('en-KE')} credited to your wallet.`,
              });
              return;
            }
          } catch (err) {
            if ((err as { throttled?: boolean })?.throttled) {
              break;
            }
            // Try next candidate payload
          }
        }
      }
    }

    // 4. Not yet confirmable live via SasaPay API — queue idempotent Admin verification request
    // (NEVER credit unverified money automatically!)
    const existingManual = manualDepositsStore.find(
      (m) => m.referenceCode.toUpperCase() === cleanCode
    );
    if (existingManual) {
      if (existingManual.userId !== authUser.uid) {
        res.status(403).json({
          ok: false,
          error: 'This M-Pesa confirmation code has already been submitted by another account.',
        });
        return;
      }
      res.json({
        ok: true,
        status: existingManual.status === 'approved' ? 'completed' : 'pending_review',
        message:
          existingManual.status === 'approved'
            ? `Code ${cleanCode} is approved! Refresh your wallet to see your updated balance.`
            : `Code ${cleanCode} is already submitted for verification. Our team will confirm with SasaPay/M-Pesa and credit your wallet shortly.`,
      });
      return;
    }

    const validManualAmt =
      Number.isFinite(requestedAmount) && requestedAmount >= 1 && requestedAmount <= 250_000
        ? Number(requestedAmount.toFixed(2))
        : matchedEntry
        ? Number(matchedEntry.creditedAmount ?? matchedEntry.amount)
        : 0;

    if (validManualAmt >= 1) {
      const nowIso = new Date().toISOString();
      const reviewRecord: ServerManualDepositRequest = {
        id: `mdep_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
        userId: authUser.uid,
        userEmail: authUser.email,
        userPhone: rawPhone || matchedEntry?.phone || '',
        accountId: 'sasapay_code_recovery',
        accountLabel: 'M-Pesa Code Recovery (SasaPay)',
        countryCode: 'KE',
        currency: 'KES',
        amount: validManualAmt,
        referenceCode: cleanCode,
        senderPhoneOrName: rawPhone || authUser.email || 'M-Pesa Code Claim',
        status: 'pending',
        creditedToWallet: false,
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      };
      manualDepositsStore = [reviewRecord, ...manualDepositsStore].slice(0, 500);
      persistManualDepositsSync();
      void mirrorAdminDocSet('manualDeposits', reviewRecord.id, reviewRecord as unknown as Record<string, unknown>).catch(() => {});
      recordFinancialAudit({
        event: 'deposit_initiated',
        reference: cleanCode,
        uid: authUser.uid,
        actorEmail: authUser.email,
        amount: validManualAmt,
        currency: 'KES',
        status: 'pending_review',
        note: `Submitted M-Pesa code ${cleanCode} for manual SasaPay verification.`,
      });
      res.json({
        ok: true,
        status: 'pending_review',
        message: `SasaPay has not confirmed code ${cleanCode} yet. We saved your request (KES ${validManualAmt.toLocaleString('en-KE')}) for instant verification—once confirmed, your wallet will be credited automatically.`,
      });
      return;
    }

    res.status(404).json({
      ok: false,
      error: `We could not verify code ${cleanCode} with SasaPay yet. Enter the exact amount you sent (KES) along with your M-Pesa code so we can log it for instant verification.`,
    });
  });

  // Shared fail-closed SasaPay status helper:
  // 1. Queries SasaPay's REAL synchronous endpoint POST /api/v1/transactions/status/
  //    using { MerchantCode, MerchantTransactionReference } (instant HTTP 200 JSON).
  // 2. Falls back to async POST /api/v1/transactions/status-query/ with exact casing
  //    { MerchantCode, CheckoutRequestId, MerchantTransactionReference, CallbackUrl }
  //    so SasaPay can push the final result to CallbackUrl when needed.
  async function querySasaPayTransactionStatus(
    cfg: ReturnType<typeof getGatewayRuntimeConfig>,
    checkoutRequestId: string,
    merchantCode?: string,
    merchantTransactionRef?: string
  ): Promise<
    SasaPayStatusQueryParsed & {
      httpStatus: number;
      error?: string;
    }
  > {
    const primaryBase = resolveSasaPayApiV1Base(cfg.baseUrl);
    const candidateBases = [primaryBase];

    const effectiveMerchant = String(
      merchantCode || cfg.paybillCode || cfg.tillCode || cfg.merchantCode || ''
    ).trim();
    const mtr = String(merchantTransactionRef || '').trim();
    const callbackUrl = resolveGatewayCallbackUrl(cfg.callbackUrl, '/api/sasapay/callback');

    const postJson = async (targetBase: string, endpoint: string, body: Record<string, string>) => {
      const doReq = async (forceRefresh: boolean) => {
        const token = await getSasaPayToken(targetBase, cfg.apiKey, cfg.secretKey, forceRefresh);
        return fetch(`${targetBase}${endpoint}`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(10000),
        });
      };
      let res = await doReq(false);
      if (res.status === 401) {
        res = await doReq(true);
      }
      const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      return { res, json };
    };

    let lastHttpStatus = 0;
    let lastError = '';

    const lookupPayloads: Array<Record<string, string>> = [];
    if (mtr) lookupPayloads.push({ MerchantCode: effectiveMerchant, MerchantTransactionReference: mtr });
    if (checkoutRequestId && checkoutRequestId !== mtr) {
      lookupPayloads.push({ MerchantCode: effectiveMerchant, MerchantTransactionReference: checkoutRequestId });
      lookupPayloads.push({ MerchantCode: effectiveMerchant, CheckoutRequestId: checkoutRequestId });
    }
    if (mtr) {
      lookupPayloads.push({ MerchantCode: effectiveMerchant, TransactionReference: mtr });
    }

    try {
      // 1. Primary: synchronous /api/v1/transactions/status/ across all known references
      for (const payload of lookupPayloads) {
        for (const base of candidateBases) {
          try {
            const { res, json } = await postJson(base, '/transactions/status/', payload);
            lastHttpStatus = res.status;
            if (res.ok && json.status !== false && json.data && typeof json.data === 'object') {
              const parsed = extractSasaPayStatusResult(json);
              if (parsed.status === 'completed' || parsed.status === 'failed' || parsed.receiptNumber) {
                return { ...parsed, httpStatus: res.status };
              }
              lastError = parsed.resultDesc || lastError;
            }
            if (res.status === 404 || res.status === 401 || res.status === 403) {
              lastError = `HTTP ${res.status}: ${String(json.message || json.detail || 'Not found')}`;
              continue;
            }
            if (res.ok && json.status === false) {
              lastError = String(json.message || json.detail || 'Transaction not finalized yet.');
            }
          } catch (err) {
            lastError = err instanceof Error ? err.message : 'Network error';
          }
        }
      }

      // 2. Fallback: async /api/v1/transactions/status-query/ with required CallbackUrl & CheckoutRequestId (lowercase d)
      const fallbackBody: Record<string, string> = {
        MerchantCode: effectiveMerchant,
        CallbackUrl: callbackUrl,
      };
      if (checkoutRequestId) fallbackBody.CheckoutRequestId = checkoutRequestId;
      if (mtr) fallbackBody.MerchantTransactionReference = mtr;

      const { res, json } = await postJson(primaryBase, '/transactions/status-query/', fallbackBody);
      lastHttpStatus = res.status;
      if (!res.ok) {
        const errDetails = json.errors ? ` ${JSON.stringify(json.errors)}` : '';
        const errText = `${String(json.detail || json.message || json.ResponseDescription || `HTTP ${res.status}`).trim()}${errDetails}`;
        return {
          status: 'pending',
          merchantCode: effectiveMerchant,
          referenceCandidates: [],
          receiptNumber: '',
          amount: undefined,
          currency: '',
          resultCode: String(res.status),
          resultDesc: `SasaPay status check pending (HTTP ${res.status}: ${errText})`,
          statusText: 'pending',
          paidFlag: undefined,
          httpStatus: res.status,
          error: lastError || `HTTP ${res.status}: ${errText}`,
        };
      }

      const msg = String(json.message || json.Message || '').trim();
      // If SasaPay replied with async callback notice, strictly stay pending until callback or next sync check
      if (/check your callback url/i.test(msg)) {
        return {
          status: 'pending',
          merchantCode: effectiveMerchant,
          referenceCandidates: [],
          receiptNumber: '',
          amount: undefined,
          currency: '',
          resultCode: '',
          resultDesc: lastError || 'Awaiting confirmation from SasaPay.',
          statusText: 'pending',
          paidFlag: undefined,
          httpStatus: res.status,
        };
      }

      const parsed = extractSasaPayStatusResult(json);
      return { ...parsed, httpStatus: res.status };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'SasaPay status network error.';
      return {
        status: 'pending',
        merchantCode: effectiveMerchant,
        referenceCandidates: [],
        receiptNumber: '',
        amount: undefined,
        currency: '',
        resultCode: '',
        resultDesc: `Verification temporarily unavailable: ${msg}`,
        statusText: 'pending',
        paidFlag: undefined,
        httpStatus: lastHttpStatus,
        error: msg,
      };
    }
  }

  // Unified, atomic, server-to-server deposit verifier (enforces ALL 7 checks before crediting).
  async function verifyAndFinalizeSasaPayDeposit(
    entry: PaymentLedgerEntry,
    cfg: ReturnType<typeof getGatewayRuntimeConfig>,
    sourceLabel: string
  ): Promise<{
    finalized: boolean;
    verification: SasaPayVerificationResult;
    reason: string;
    httpStatus: number;
  }> {
    if (entry.status !== 'pending') {
      return {
        finalized: true,
        verification: {
          action: entry.status === 'completed' ? 'duplicate' : 'fail',
          checks: entry.verificationChecks || {
            providerConfirmed: entry.status === 'completed',
            merchantMatches: true,
            referenceMatches: true,
            amountMatches: true,
            currencyMatches: true,
            receiptPresent: Boolean(entry.receiptNumber),
            notAlreadyCredited: entry.status !== 'completed',
          },
          failedChecks: [],
          reason: entry.resultDesc || `Already finalized (${entry.status}).`,
          receiptNumber: entry.receiptNumber || '',
          amount: entry.amount,
          currency: entry.currency || 'KES',
          merchantCode: entry.merchantCode || '',
        },
        reason: entry.resultDesc || `Already finalized (${entry.status}).`,
        httpStatus: 200,
      };
    }

    if (inFlightVerificationRefs.has(entry.reference)) {
      return {
        finalized: false,
        verification: {
          action: 'pending',
          checks: {
            providerConfirmed: false,
            merchantMatches: true,
            referenceMatches: true,
            amountMatches: true,
            currencyMatches: true,
            receiptPresent: false,
            notAlreadyCredited: true,
          },
          failedChecks: ['providerConfirmed'],
          reason: 'Verification already in progress.',
          receiptNumber: entry.receiptNumber || '',
          amount: entry.amount,
          currency: entry.currency || 'KES',
          merchantCode: entry.merchantCode || '',
        },
        reason: 'Verification already in progress.',
        httpStatus: 200,
      };
    }

    inFlightVerificationRefs.add(entry.reference);
    try {
      const expectedMerchantCodes = [
        entry.merchantCode,
        cfg.merchantCode,
        cfg.paybillCode,
        cfg.tillCode,
      ]
        .map((c) => String(c || '').trim())
        .filter(Boolean);

      const queryRes = await querySasaPayTransactionStatus(
        cfg,
        entry.providerRef || entry.reference,
        entry.merchantCode || cfg.paybillCode || cfg.tillCode || cfg.merchantCode,
        entry.merchantTransactionRef || entry.reference
      );

      entry.lastCheckedAtIso = new Date().toISOString();

      const walletRec = playersWalletStore.get(entry.uid);
      const alreadyCredited = Boolean(
        entry.creditedOnServer || walletRec?.creditedPaymentRefs?.includes(entry.reference)
      );
      const receiptOwner = queryRes.receiptNumber
        ? usedProviderReceipts.get(queryRes.receiptNumber)
        : undefined;
      const receiptAlreadyUsed = Boolean(receiptOwner && receiptOwner !== entry.reference);

      const verification = evaluateSasaPayVerification({
        queryStatus: queryRes,
        expectedReference: entry.reference,
        expectedAliases: [
          ...(entry.providerRef ? [entry.providerRef] : []),
          ...(entry.merchantTransactionRef ? [entry.merchantTransactionRef] : []),
          ...(Array.isArray(entry.providerAliases) ? entry.providerAliases : []),
        ],
        expectedAmount: entry.amount,
        expectedCurrency: entry.currency || 'KES',
        expectedMerchantCodes,
        alreadyCredited,
        receiptAlreadyUsed,
      });

      entry.verificationChecks = verification.checks;

      if (verification.action === 'credit') {
        entry.status = 'completed';
        entry.receiptNumber = verification.receiptNumber;
        entry.resultDesc = verification.reason;
        entry.verificationError = undefined;
        entry.updatedAt = Date.now();
        usedProviderReceipts.set(verification.receiptNumber, entry.reference);
        finalizePaymentLedgerEntry(entry);
        recordFinancialAudit({
          event: 'deposit_completed',
          reference: entry.reference,
          uid: entry.uid,
          channel: entry.channel,
          networkCode: entry.networkCode,
          amount: entry.amount,
          currency: entry.currency || 'KES',
          status: 'completed',
          note: `Verified via SasaPay API (${sourceLabel}) · Receipt ${verification.receiptNumber}.`,
        });
        return { finalized: true, verification, reason: verification.reason, httpStatus: queryRes.httpStatus };
      }

      if (verification.action === 'fail') {
        entry.status = 'failed';
        entry.resultDesc = verification.reason;
        entry.verificationError = verification.reason;
        entry.updatedAt = Date.now();
        finalizePaymentLedgerEntry(entry);
        recordFinancialAudit({
          event: 'deposit_failed',
          reference: entry.reference,
          uid: entry.uid,
          channel: entry.channel,
          networkCode: entry.networkCode,
          amount: entry.amount,
          currency: entry.currency || 'KES',
          status: 'failed',
          note: `Verification failed (${sourceLabel}): ${verification.reason}`,
        });
        return { finalized: true, verification, reason: verification.reason, httpStatus: queryRes.httpStatus };
      }

      if (verification.action === 'duplicate') {
        entry.verificationError = verification.reason;
        entry.updatedAt = Date.now();
        persistPaymentLedgerSync();
        return { finalized: true, verification, reason: verification.reason, httpStatus: queryRes.httpStatus };
      }

      // Still pending — keep pending, persist exact diagnostic reason/HTTP error for Admin
      entry.resultDesc = queryRes.error
        ? `Verification pending (${queryRes.error})`
        : verification.reason || 'Still pending confirmation from SasaPay.';
      entry.verificationError = queryRes.error || (verification.failedChecks.length > 0 && verification.failedChecks[0] !== 'providerConfirmed' ? verification.reason : undefined);
      entry.updatedAt = Date.now();
      persistPaymentLedgerSync();
      return { finalized: false, verification, reason: entry.resultDesc, httpStatus: queryRes.httpStatus };
    } finally {
      inFlightVerificationRefs.delete(entry.reference);
    }
  }

  // SasaPay asynchronous callback & IPN handler:
  // - Never blocks genuine callbacks behind Render proxy via hardcoded IP allowlists.
  // - Never treats OAuth Client Secret as a webhook signing secret.
  // - NEVER credits a wallet from callback payload alone: always runs server-to-server status-query verification.
  const handleSasaPayNotification = async (req: express.Request, res: express.Response) => {
    const forwardedFor = String(req.headers['x-forwarded-for'] || '').split(',')[0]?.trim();
    const remoteIp = (forwardedFor || String(req.ip || req.socket.remoteAddress || '')).replace(/^::ffff:/, '');
    const sasaCfg = getGatewayRuntimeConfig('sasapay');
    const sigHeader = String(req.headers['x-sasapay-signature'] || req.headers['x-webhook-signature'] || '').trim();
    const rawPayload =
      (req as express.Request & { rawBody?: Buffer }).rawBody ||
      Buffer.from(JSON.stringify(req.body || {}));

    const sigCheck = verifySasaPayWebhookSignature({
      rawPayload,
      signatureHeader: sigHeader,
      dedicatedWebhookSecret: sasaCfg.webhookSecret,
    });

    const parsedCb = parseSasaPayCallbackPayload(req.body);
    const primaryRef = parsedCb.primaryReference;

    if (sigCheck.rejected) {
      recordPaymentCallbackLog({
        provider: 'sasapay',
        reference: primaryRef,
        sourceIp: remoteIp,
        hmacValid: false,
        outcome: 'rejected',
        statusCode: 401,
        amount: parsedCb.amount,
        note: sigCheck.reason,
      });
      res.status(401).json({ ok: false, error: sigCheck.reason });
      return;
    }

    const entry = parsedCb.referenceCandidates.map((key) => paymentLedger.get(key)).find(Boolean);
    if (!entry || entry.provider !== 'sasapay') {
      recordPaymentCallbackLog({
        provider: 'sasapay',
        reference: primaryRef,
        sourceIp: remoteIp,
        hmacValid: sigCheck.valid,
        outcome: 'unknown',
        statusCode: 200,
        amount: parsedCb.amount,
        note: `Callback received for unknown reference (${primaryRef || 'missing'}).`,
      });
      res.status(200).json({ ok: true, received: true, matched: false });
      return;
    }

    entry.callbackCount = (entry.callbackCount || 0) + 1;
    entry.lastCallbackAtIso = new Date().toISOString();
    // Register any new SasaPay identifiers received in the callback as lookup aliases
    const newAliases = [
      parsedCb.checkoutRequestId,
      parsedCb.merchantTransactionRef,
      ...parsedCb.referenceCandidates,
    ].filter(Boolean);
    if (newAliases.length > 0) {
      const aliasSet = new Set<string>(Array.isArray(entry.providerAliases) ? entry.providerAliases : []);
      for (const al of newAliases) {
        paymentLedger.set(al, entry);
        aliasSet.add(al);
      }
      entry.providerAliases = Array.from(aliasSet);
    }

    if (entry.status !== 'pending') {
      recordPaymentCallbackLog({
        provider: 'sasapay',
        reference: entry.reference,
        sourceIp: remoteIp,
        hmacValid: sigCheck.valid,
        outcome: 'duplicate',
        statusCode: 200,
        amount: parsedCb.amount,
        note: `Duplicate ignored; already ${entry.status}.`,
      });
      recordFinancialAudit({
        event: 'callback_duplicate_ignored',
        reference: entry.reference,
        uid: entry.uid,
        channel: entry.channel,
        amount: entry.amount,
        currency: entry.currency || 'KES',
        status: entry.status,
        note: `Duplicate callback ignored from ${remoteIp}; status already ${entry.status}.`,
      });
      persistPaymentLedgerSync();
      res.status(200).json({ ok: true, received: true, duplicate: true });
      return;
    }

    // For withdrawals (B2C), preserve verified callback handling when dedicated HMAC verified;
    // for deposits, ALWAYS verify independently via SasaPay status-query API before crediting!
    if (entry.type === 'deposit') {
      if (!sasaCfg.apiKey || !sasaCfg.secretKey) {
        recordPaymentCallbackLog({
          provider: 'sasapay',
          reference: entry.reference,
          sourceIp: remoteIp,
          hmacValid: sigCheck.valid,
          outcome: 'pending',
          statusCode: 200,
          amount: parsedCb.amount,
          note: 'Callback received; awaiting SasaPay API credentials to verify.',
        });
        persistPaymentLedgerSync();
        res.status(200).json({ ok: true, received: true, verifiedViaApi: false, status: 'pending' });
        return;
      }

      const outcome = await verifyAndFinalizeSasaPayDeposit(entry, sasaCfg, `callback:${remoteIp}`);
      recordPaymentCallbackLog({
        provider: 'sasapay',
        reference: entry.reference,
        sourceIp: remoteIp,
        hmacValid: sigCheck.valid,
        outcome:
          outcome.verification.action === 'credit'
            ? 'completed'
            : outcome.verification.action === 'fail'
            ? 'failed'
            : outcome.verification.action === 'duplicate'
            ? 'duplicate'
            : 'pending',
        statusCode: 200,
        amount: outcome.verification.amount ?? parsedCb.amount,
        note:
          outcome.verification.action === 'credit'
            ? `API verified (${outcome.verification.receiptNumber}).`
            : `Callback received; API check: ${outcome.reason}`,
      });
      // Ensure continuous polling keeps checking if SasaPay hasn't finalized status-query yet
      if (!outcome.finalized) {
        schedulePendingPaymentPoll(entry);
      }
      res.status(200).json({
        ok: true,
        received: true,
        verifiedViaApi: outcome.finalized,
        status: entry.status,
      });
      return;
    }

    // Withdrawal (B2C) callback
    const allowedMerchantCodes = new Set(
      [sasaCfg.merchantCode, sasaCfg.paybillCode, sasaCfg.tillCode]
        .map((c) => String(c || '').trim())
        .filter(Boolean)
    );
    const merchantOk =
      !parsedCb.merchantCode ||
      allowedMerchantCodes.size === 0 ||
      allowedMerchantCodes.has(parsedCb.merchantCode);
    const expectedNetPayout = Math.max(0, Number((entry.amount - (entry.fee || 0)).toFixed(2)));
    const amountOk =
      parsedCb.amount !== undefined &&
      Number.isFinite(parsedCb.amount) &&
      (Math.abs(parsedCb.amount - expectedNetPayout) < 0.01 ||
        Math.abs(parsedCb.amount - entry.amount) < 0.01);
    const completedSet = new Set(['success', 'successful', 'completed', 'paid', 'settled']);
    const pendingSet = new Set(['pending', 'processing', 'initiated', 'queued', 'in_progress', 'in progress']);
    const failedSet = new Set(['failed', 'fail', 'cancelled', 'canceled', 'expired', 'rejected', 'reversed']);
    const isPendingCb = pendingSet.has(parsedCb.statusText);

    if ((parsedCb.resultCode === '0' || completedSet.has(parsedCb.statusText) || parsedCb.paidFlag === true) && merchantOk && amountOk && !failedSet.has(parsedCb.statusText) && !isPendingCb) {
      entry.status = 'completed';
      entry.receiptNumber = parsedCb.receiptNumber || entry.receiptNumber;
      entry.resultDesc = parsedCb.resultDesc || 'SasaPay payout confirmed.';
      recordPaymentCallbackLog({
        provider: 'sasapay',
        reference: entry.reference,
        sourceIp: remoteIp,
        hmacValid: sigCheck.valid,
        outcome: 'completed',
        statusCode: 200,
        amount: parsedCb.amount,
        note: `Payout confirmed (${entry.receiptNumber || entry.reference}).`,
      });
    } else if (!isPendingCb && ((parsedCb.resultCode && parsedCb.resultCode !== '0') || failedSet.has(parsedCb.statusText))) {
      entry.status = 'failed';
      entry.resultDesc = parsedCb.resultDesc || 'SasaPay payout failed or was rejected.';
      recordPaymentCallbackLog({
        provider: 'sasapay',
        reference: entry.reference,
        sourceIp: remoteIp,
        hmacValid: sigCheck.valid,
        outcome: 'failed',
        statusCode: 200,
        amount: parsedCb.amount,
        note: entry.resultDesc,
      });
    } else {
      recordPaymentCallbackLog({
        provider: 'sasapay',
        reference: entry.reference,
        sourceIp: remoteIp,
        hmacValid: sigCheck.valid,
        outcome: 'pending',
        statusCode: 200,
        note: `Non-final payout callback (code=${parsedCb.resultCode || 'none'}, status=${parsedCb.statusText || 'none'}).`,
      });
    }
    entry.updatedAt = Date.now();
    finalizePaymentLedgerEntry(entry);
    if (entry.status === 'completed') {
      recordFinancialAudit({
        event: 'withdraw_completed',
        reference: entry.reference,
        uid: entry.uid,
        channel: entry.channel,
        networkCode: entry.networkCode,
        amount: entry.amount,
        fee: entry.fee,
        currency: entry.currency || 'KES',
        status: 'completed',
        note: entry.resultDesc,
      });
    } else if (entry.status === 'failed') {
      recordFinancialAudit({
        event: 'withdraw_failed_reversed',
        reference: entry.reference,
        uid: entry.uid,
        channel: entry.channel,
        networkCode: entry.networkCode,
        amount: entry.amount,
        fee: entry.fee,
        currency: entry.currency || 'KES',
        status: 'failed',
        note: entry.resultDesc,
      });
    }
    res.status(200).json({ ok: true, received: true });
  };
  app.get('/api/sasapay/callback', (_req, res) => {
    res.json({ ok: true, endpoint: 'sasapay-callback', status: 'ready' });
  });
  app.get('/api/sasapay/ipn', (_req, res) => {
    res.json({ ok: true, endpoint: 'sasapay-ipn', status: 'ready' });
  });
  app.post('/api/sasapay/callback', handleSasaPayNotification);
  app.post('/api/sasapay/ipn', handleSasaPayNotification);

  // Safaricom Daraja STK / B2C callback handler
  app.get('/api/daraja/callback', (_req, res) => {
    res.json({ ok: true, endpoint: 'daraja-callback', status: 'ready' });
  });
  app.post('/api/daraja/callback', (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const stk = (body.Body as Record<string, unknown> | undefined)?.stkCallback as Record<string, unknown> | undefined;
    const b2c = body.Result as Record<string, unknown> | undefined;
    const candidates = [
      stk?.CheckoutRequestID,
      stk?.MerchantRequestID,
      b2c?.OriginatorConversationID,
      b2c?.ConversationID,
    ].map((v) => String(v || '').trim()).filter(Boolean);
    const entry = candidates.map((key) => paymentLedger.get(key)).find(Boolean);
    if (!entry || entry.provider !== 'daraja') {
      res.status(404).json({ ok: false, error: 'Daraja transaction reference not found.' });
      return;
    }
    if (entry.status !== 'pending') {
      res.json({ ResultCode: 0, ResultDesc: 'Accepted' });
      return;
    }
    const resultCode = Number(stk?.ResultCode ?? b2c?.ResultCode ?? -1);
    if (resultCode === 0) {
      entry.status = 'completed';
      const metaItems = ((stk?.CallbackMetadata as Record<string, unknown> | undefined)?.Item as Array<Record<string, unknown>> | undefined) || [];
      const receiptItem = metaItems.find((i) => i.Name === 'MpesaReceiptNumber');
      entry.receiptNumber = String(receiptItem?.Value || b2c?.TransactionID || '') || undefined;
      entry.resultDesc = 'M-Pesa confirmed via Daraja.';
    } else {
      entry.status = 'failed';
      entry.resultDesc = String(stk?.ResultDesc || b2c?.ResultDesc || 'Daraja transaction cancelled or failed.');
    }
    entry.updatedAt = Date.now();
    finalizePaymentLedgerEntry(entry);
    res.json({ ResultCode: 0, ResultDesc: 'Accepted' });
  });

  // Custom Gateway webhook callback
  app.get('/api/custom/callback', (_req, res) => {
    res.json({ ok: true, endpoint: 'custom-callback', status: 'ready' });
  });
  app.post('/api/custom/callback', (req, res) => {
    const cCfg = getGatewayRuntimeConfig('custom');
    const sigHeader = String(req.headers['x-webhook-signature'] || req.headers['x-signature'] || '');
    const rawPayload =
      (req as express.Request & { rawBody?: Buffer }).rawBody ||
      Buffer.from(JSON.stringify(req.body || {}));
    if (cCfg.webhookSecret) {
      const expected = crypto.createHmac('sha256', cCfg.webhookSecret).update(rawPayload).digest('hex');
      if (!safeHexCompare(sigHeader, expected)) {
        res.status(401).json({ ok: false, error: 'Invalid webhook signature.' });
        return;
      }
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const ref = String(body.reference || body.checkoutRequestId || '').trim();
    const entry = ref ? paymentLedger.get(ref) : undefined;
    if (!entry || entry.provider !== 'custom') {
      res.status(404).json({ ok: false, error: 'Reference not found.' });
      return;
    }
    const st = String(body.status || '').toLowerCase();
    if (st === 'completed' || st === 'success') {
      entry.status = 'completed';
      entry.receiptNumber = String(body.mpesa_receipt || body.receiptNumber || '') || undefined;
      entry.resultDesc = 'Payment confirmed.';
    } else if (st === 'failed' || st === 'cancelled') {
      entry.status = 'failed';
      entry.resultDesc = String(body.failure_reason || body.message || 'Transaction failed.');
    }
    entry.updatedAt = Date.now();
    finalizePaymentLedgerEntry(entry);
    res.json({ ok: true, received: true });
  });

  // Paystack Webhook & Callback handler (verifies HMAC-SHA512 x-paystack-signature against rawBody)
  app.get('/api/paystack/webhook', (_req, res) => {
    res.json({ ok: true, endpoint: 'paystack-webhook', status: 'ready' });
  });
  app.post('/api/paystack/webhook', (req, res) => {
    const psCfg = getGatewayRuntimeConfig('paystack');
    const sigHeader = String(req.headers['x-paystack-signature'] || '');
    const secret = psCfg.secretKey || psCfg.webhookSecret;
    const rawPayload =
      (req as express.Request & { rawBody?: Buffer }).rawBody ||
      Buffer.from(JSON.stringify(req.body || {}));
    if (secret) {
      const expected = crypto
        .createHmac('sha512', secret)
        .update(rawPayload)
        .digest('hex');
      if (!safeHexCompare(sigHeader, expected)) {
        res.status(401).json({ ok: false, error: 'Invalid Paystack signature.' });
        return;
      }
    }
    const body = (req.body || {}) as {
      event?: string;
      data?: { reference?: string; transfer_code?: string; amount?: number; status?: string };
    };
    const ev = String(body.event || '').toLowerCase();
    const candidates = [body.data?.reference, body.data?.transfer_code]
      .map((v) => String(v || '').trim())
      .filter(Boolean);
    const entry = candidates.map((k) => paymentLedger.get(k)).find(Boolean);
    if (entry && entry.provider === 'paystack' && entry.status === 'pending') {
      if (ev === 'charge.success' || ev === 'transfer.success') {
        entry.status = 'completed';
        entry.resultDesc = 'Paystack confirmed transaction.';
      } else if (ev === 'transfer.failed' || ev === 'transfer.reversed' || ev === 'charge.failed') {
        entry.status = 'failed';
        entry.resultDesc = 'Paystack transaction failed or reversed.';
      }
      entry.updatedAt = Date.now();
      finalizePaymentLedgerEntry(entry);
    }
    res.json({ ok: true, received: true });
  });

  app.all('/api/paystack/callback', async (req, res) => {
    const ref = String(req.query.reference || req.query.trxref || req.body?.reference || '').trim().slice(0, 120);
    const entry = ref ? paymentLedger.get(ref) : undefined;
    if (entry && entry.provider === 'paystack' && entry.status === 'pending') {
      const psCfg = getGatewayRuntimeConfig('paystack');
      const secret = psCfg.secretKey || psCfg.apiKey;
      if (secret) {
        try {
          const verifyRes = await fetch(
            `${psCfg.baseUrl}/transaction/verify/${encodeURIComponent(ref)}`,
            { headers: { Authorization: `Bearer ${secret}` }, signal: AbortSignal.timeout(8000) }
          );
          if (verifyRes.ok) {
            const j = (await verifyRes.json()) as {
              status?: boolean;
              data?: { status?: string; reference?: string; amount?: number; id?: number | string };
            };
            if (j.data?.status === 'success') {
              const paidMajor = typeof j.data.amount === 'number' ? Number((j.data.amount / 100).toFixed(2)) : entry.amount;
              if (Math.abs(paidMajor - entry.amount) < 0.01) {
                entry.status = 'completed';
                entry.receiptNumber = String(j.data.reference || j.data.id || ref);
                entry.resultDesc = 'Paystack verified transaction.';
                entry.updatedAt = Date.now();
                finalizePaymentLedgerEntry(entry);
              }
            }
          }
        } catch {
          // Will verify again via /api/paystack/verify/:reference on client redirect
        }
      }
    }
    if (req.method === 'GET') {
      const safeParam = ref ? `&reference=${encodeURIComponent(ref)}` : '';
      res.redirect(`/?wallet=verified${safeParam}`);
      return;
    }
    res.json({ ok: true, received: true });
  });

  // ---------------------------------------------------------------------------
  // AstroPay OneTouch Merchant API Routes (Deposit, Cashout, Webhook, Status)
  // ---------------------------------------------------------------------------
  app.post('/api/astropay/deposit', requireFirebaseAuth, async (req, res) => {
    const authUser = (req as express.Request & { authUser: { uid: string; email?: string } }).authUser;
    const cfg = getGatewayRuntimeConfig('astropay');
    if (!cfg.depositConfigured) {
      res.status(503).json({
        ok: false,
        code: 'PAYMENT_API_NOT_CONFIGURED',
        error: 'AstroPay deposits are disabled until API Key & Secret Key are enabled in Admin Studio.',
      });
      return;
    }
    const rawAmount = parsePaymentAmount(req.body?.amount);
    if (!Number.isFinite(rawAmount) || rawAmount < 1 || rawAmount > 250000) {
      res.status(400).json({ ok: false, error: 'Deposit amount must be between 1 and 250,000.' });
      return;
    }
    const amount = Number(rawAmount.toFixed(2));
    const requestedCountry = String(req.body?.countryCode || 'KE').trim().toUpperCase().slice(0, 2) || 'KE';
    const requestedCurrency = String(req.body?.currency || 'USD').trim().toUpperCase().slice(0, 3) || 'USD';
    const rawPhone = String(req.body?.phone || '').trim().slice(0, 32);
    const reference = `SWARIAP${Date.now()}${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const astroBase = resolveAstroPayBaseUrl(cfg.baseUrl, cfg.environment);
    const callbackUrl = resolveGatewayCallbackUrl(cfg.callbackUrl, '/api/astropay/callback', req);
    const redirectUrl = `${getPublicAppOrigin(req)}/api/astropay/return?ref=${encodeURIComponent(reference)}`;

    const result = await initAstroPayDeposit({
      baseUrl: astroBase,
      apiKey: cfg.apiKey,
      secretKey: cfg.secretKey,
      depositPath: cfg.depositPath,
      amount,
      currency: requestedCurrency,
      country: requestedCountry,
      merchantDepositId: reference,
      merchantUserId: authUser.uid,
      callbackUrl,
      redirectUrl,
      description: 'SWARI SHOP',
    });

    if (!result.ok || !result.url) {
      recordFinancialAudit({
        event: 'deposit_failed',
        reference,
        uid: authUser.uid,
        actorEmail: authUser.email,
        amount,
        currency: requestedCurrency,
        status: 'failed',
        note: result.error || 'AstroPay deposit init failed.',
      });
      res.status(502).json({
        ok: false,
        error: result.error || 'AstroPay could not start your deposit.',
      });
      return;
    }

    const entry: PaymentLedgerEntry = {
      reference,
      providerRef: result.depositId || reference,
      uid: authUser.uid,
      provider: 'astropay',
      type: 'deposit',
      flow: 'astropay-deposit',
      amount,
      creditedAmount: amount,
      fee: 0,
      phone: rawPhone,
      currency: requestedCurrency,
      countryCode: requestedCountry,
      checkoutUrl: result.url,
      status: 'pending',
      resultDesc: 'AstroPay checkout started. Complete payment to credit your wallet.',
      updatedAt: Date.now(),
    };
    savePaymentLedgerEntry(entry, result.depositId);
    recordFinancialAudit({
      event: 'deposit_initiated',
      reference,
      uid: authUser.uid,
      actorEmail: authUser.email,
      amount,
      currency: requestedCurrency,
      status: 'pending',
      note: `AstroPay checkout initiated (${requestedCountry}/${requestedCurrency}).`,
    });

    res.json({
      ok: true,
      mode: cfg.environment === 'production' ? 'astropay-live' : 'astropay-sandbox',
      status: 'pending',
      checkoutRequestId: reference,
      authorizationUrl: result.url,
      creditedAmount: amount,
      currency: requestedCurrency,
      message: `Complete your ${requestedCurrency} ${amount.toLocaleString()} SWARI SHOP payment on AstroPay.`,
    });
  });

  app.post('/api/astropay/withdraw', requireFirebaseAuth, async (req, res) => {
    const authUser = (req as express.Request & { authUser: { uid: string; email?: string } }).authUser;
    const cfg = getGatewayRuntimeConfig('astropay');
    if (!cfg.withdrawConfigured) {
      res.status(503).json({
        ok: false,
        code: 'PAYMENT_API_NOT_CONFIGURED',
        error: 'AstroPay withdrawals are disabled until enabled in Admin Studio.',
      });
      return;
    }
    const rawAmount = parsePaymentAmount(req.body?.amount);
    if (!Number.isFinite(rawAmount) || rawAmount < 1 || rawAmount > 250000) {
      res.status(400).json({ ok: false, error: 'Withdrawal amount must be between 1 and 250,000.' });
      return;
    }
    const amount = Number(rawAmount.toFixed(2));
    const requestedCountry = String(req.body?.countryCode || 'KE').trim().toUpperCase().slice(0, 2) || 'KE';
    const requestedCurrency = String(req.body?.currency || 'USD').trim().toUpperCase().slice(0, 3) || 'USD';
    const rawPhone = String(req.body?.phone || '').trim().slice(0, 32);

    const walletRec = await hydrateServerWalletFromFirestoreIfUninitialized(authUser.uid);
    const wbSummary = buildWelcomeBonusSummary(walletRec);
    if (!wbSummary.withdrawalUnlocked) {
      res.status(400).json({
        ok: false,
        code: 'CASINO_WAGER_REQUIRED',
        error: `You received a real KES ${wbSummary.amount.toLocaleString()} 1st-Time Welcome Bonus. Play KES ${wbSummary.remainingWager.toLocaleString()} more in Casino games (KES ${wbSummary.casinoWagerProgress.toLocaleString()} / KES ${wbSummary.casinoWagerRequired.toLocaleString()} wagered) to unlock withdrawals.`,
        welcomeBonus: wbSummary,
      });
      return;
    }
    const seenPending = new Set<string>();
    let pendingWithdrawTotal = 0;
    for (const item of paymentLedger.values()) {
      if (
        item.uid === authUser.uid &&
        item.type === 'withdraw' &&
        (item.status === 'pending' || item.status === 'pending_review') &&
        !seenPending.has(item.reference) &&
        !walletRec?.creditedPaymentRefs?.includes(item.reference) &&
        !walletRec?.appliedOpIds?.includes(`srv_wdr_${item.reference}`)
      ) {
        seenPending.add(item.reference);
        pendingWithdrawTotal += Number(item.totalDebit ?? item.amount) || 0;
      }
    }
    const realBal = Math.max(0, Number(walletRec?.realBalance) || 0);
    const availableForWithdraw = Math.max(0, realBal - pendingWithdrawTotal);
    if (!walletRec || amount > availableForWithdraw) {
      res.status(400).json({
        ok: false,
        error: `Insufficient available real balance. Available: ${availableForWithdraw.toLocaleString()}.`,
      });
      return;
    }

    const reference = `SWARIAPOUT${Date.now()}${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const astroBase = resolveAstroPayBaseUrl(cfg.baseUrl, cfg.environment);
    const callbackUrl = resolveGatewayCallbackUrl(cfg.callbackUrl, '/api/astropay/callback', req);

    const preAstroWithdraw: PaymentLedgerEntry = {
      reference,
      providerRef: reference,
      uid: authUser.uid,
      provider: 'astropay',
      type: 'withdraw',
      flow: 'astropay-cashout',
      amount,
      fee: 0,
      totalDebit: amount,
      phone: rawPhone,
      currency: requestedCurrency,
      countryCode: requestedCountry,
      status: 'pending',
      resultDesc: 'AstroPay payout funds reserved; initiating transfer.',
      updatedAt: Date.now(),
    };
    const astroReserve = await reserveWithdrawalFundsAtomic(preAstroWithdraw, authUser.uid);
    if (!astroReserve.ok) {
      res.status(400).json({
        ok: false,
        code: astroReserve.code || 'insufficient_balance',
        error: astroReserve.error || 'Insufficient available real balance.',
        wallet: astroReserve.wallet,
      });
      return;
    }

    const result = await initAstroPayCashout({
      baseUrl: astroBase,
      apiKey: cfg.apiKey,
      secretKey: cfg.secretKey,
      withdrawPath: cfg.withdrawPath,
      amount,
      currency: requestedCurrency,
      country: requestedCountry,
      merchantCashoutId: reference,
      merchantUserId: authUser.uid,
      callbackUrl,
      phone: rawPhone || undefined,
    });

    if (!result.ok) {
      const rawAstroErr = result.error || 'AstroPay cashout failed.';
      const isMerchantLiquidityErr = isSasaPayMerchantFloatError(rawAstroErr);
      preAstroWithdraw.status = 'failed';
      preAstroWithdraw.resultDesc = rawAstroErr;
      preAstroWithdraw.updatedAt = Date.now();
      savePaymentLedgerEntry(preAstroWithdraw);
      const restored = await finalizeWithdrawalFundsAtomic(preAstroWithdraw, preAstroWithdraw.resultDesc);
      recordFinancialAudit({
        event: 'withdraw_failed_reversed',
        reference,
        uid: authUser.uid,
        actorEmail: authUser.email,
        amount,
        currency: requestedCurrency,
        status: 'failed',
        note: rawAstroErr || 'AstroPay cashout failed; reserved funds released.',
      });
      res.status(isMerchantLiquidityErr ? 503 : 502).json({
        ok: false,
        ...(isMerchantLiquidityErr ? { code: 'WITHDRAWAL_TEMPORARILY_UNAVAILABLE' } : {}),
        error: isMerchantLiquidityErr
          ? 'Withdrawals are temporarily unavailable. Your wallet balance has not been deducted—please try again shortly.'
          : rawAstroErr,
        wallet: restored || astroReserve.wallet,
      });
      return;
    }

    preAstroWithdraw.providerRef = result.cashoutId || reference;
    preAstroWithdraw.resultDesc = `AstroPay payout initiated (${result.status || 'PENDING'}).`;
    preAstroWithdraw.updatedAt = Date.now();
    savePaymentLedgerEntry(preAstroWithdraw, result.cashoutId);
    res.json({
      ok: true,
      mode: cfg.environment === 'production' ? 'astropay-live' : 'astropay-sandbox',
      status: 'pending',
      checkoutRequestId: reference,
      totalDebit: amount,
      wallet: astroReserve.wallet,
      message: `AstroPay payout of ${requestedCurrency} ${amount.toLocaleString()} submitted and deducted from your balance.`,
    });
  });

  app.post('/api/astropay/callback', (req, res) => {
    const cfg = getGatewayRuntimeConfig('astropay');
    const sigHeader = String(req.headers['signature'] || req.headers['x-astropay-signature'] || '');
    const rawPayload =
      (req as express.Request & { rawBody?: Buffer }).rawBody ||
      Buffer.from(JSON.stringify(req.body || {}));
    const secret = cfg.webhookSecret || cfg.secretKey;
    const verification = verifyAstroPayWebhookSignature({
      rawPayload,
      signatureHeader: sigHeader,
      secretKey: secret,
    });
    if (verification.rejected) {
      res.status(401).json({ ok: false, error: 'Invalid AstroPay signature.' });
      return;
    }
    const parsed = parseAstroPayCallbackPayload(req.body);
    const entry =
      (parsed.merchantRef ? paymentLedger.get(parsed.merchantRef) : undefined) ||
      (parsed.providerRef ? paymentLedger.get(parsed.providerRef) : undefined);
    if (entry && entry.provider === 'astropay' && (entry.status === 'pending' || entry.status === 'pending_review')) {
      if (parsed.statusNormalized === 'approved') {
        const expectedAmt = Number(entry.creditedAmount ?? entry.amount);
        if (entry.type === 'deposit' && parsed.amount !== undefined && Math.abs(parsed.amount - expectedAmt) > 0.05) {
          entry.verificationError = `AstroPay amount mismatch: expected ${expectedAmt}, got ${parsed.amount}.`;
          entry.status = 'pending_review';
        } else {
          entry.status = 'completed';
          entry.receiptNumber = parsed.providerRef || entry.providerRef || entry.reference;
          entry.resultDesc = 'AstroPay confirmed transaction.';
        }
      } else if (parsed.statusNormalized === 'failed') {
        entry.status = 'failed';
        entry.resultDesc = `AstroPay transaction ${parsed.statusRaw || 'failed'}.`;
      }
      entry.callbackCount = (entry.callbackCount || 0) + 1;
      entry.updatedAt = Date.now();
      finalizePaymentLedgerEntry(entry);
    }
    res.status(200).json({ ok: true, received: true });
  });

  app.get('/api/astropay/status/:ref', requireFirebaseAuth, async (req, res) => {
    const authUser = (req as express.Request & { authUser: { uid: string; email?: string } }).authUser;
    const ref = String(req.params.ref || '').trim().slice(0, 120);
    const entry = paymentLedger.get(ref);
    if (!entry || entry.provider !== 'astropay') {
      res.status(404).json({ ok: false, error: 'AstroPay transaction not found.' });
      return;
    }
    if (entry.uid !== authUser.uid && !isServerAdminEmail(authUser.email)) {
      res.status(403).json({ ok: false, error: 'Forbidden.' });
      return;
    }
    if (entry.type === 'deposit' && entry.status === 'pending' && entry.providerRef) {
      const cfg = getGatewayRuntimeConfig('astropay');
      if (cfg.apiKey && cfg.secretKey) {
        const live = await checkAstroPayDepositStatus({
          baseUrl: resolveAstroPayBaseUrl(cfg.baseUrl, cfg.environment),
          apiKey: cfg.apiKey,
          secretKey: cfg.secretKey,
          depositExternalId: entry.providerRef,
        });
        if (live.ok) {
          const norm = normalizeAstroPayStatus(live.status);
          if (norm === 'approved') {
            const expectedAmt = Number(entry.creditedAmount ?? entry.amount);
            if (live.amount === undefined || Math.abs(live.amount - expectedAmt) <= 0.05) {
              entry.status = 'completed';
              entry.receiptNumber = entry.providerRef || entry.reference;
              entry.resultDesc = 'AstroPay deposit confirmed.';
              entry.updatedAt = Date.now();
              finalizePaymentLedgerEntry(entry);
            }
          } else if (norm === 'failed') {
            entry.status = 'failed';
            entry.resultDesc = `AstroPay deposit ${live.status || 'failed'}.`;
            entry.updatedAt = Date.now();
            finalizePaymentLedgerEntry(entry);
          }
        }
      }
    }
    if (entry.status === 'completed' || entry.status === 'failed') {
      finalizePaymentLedgerEntry(entry);
    }
    const pendingAstroPromise = inFlightDepositPromises.get(entry.reference);
    if (pendingAstroPromise) {
      await pendingAstroPromise;
    }
    const pendingAstroChain = durableWalletStepChains.get(entry.uid);
    if (pendingAstroChain) {
      await pendingAstroChain.catch(() => {});
    }
    const walletRec =
      playersWalletStore.get(entry.uid) ||
      (entry.status === 'completed'
        ? await hydrateServerWalletFromFirestoreIfUninitialized(entry.uid)
        : null);
    res.json({
      ok: true,
      status: entry.status,
      receiptNumber: entry.receiptNumber,
      resultDesc: entry.resultDesc,
      walletCreditStatus: entry.walletCreditStatus || (entry.creditedOnServer ? 'credited' : 'pending'),
      bonusAwarded: entry.bonusAwarded || 0,
      wallet: walletRec
        ? { balance: walletRec.balance, realBalance: walletRec.realBalance, fakeBalance: walletRec.fakeBalance }
        : null,
      welcomeBonus: buildWelcomeBonusSummary(walletRec),
    });
  });

  app.get('/api/astropay/return', (req, res) => {
    const ref = String(req.query.ref || '').trim().slice(0, 120);
    const safeParam = ref ? `&reference=${encodeURIComponent(ref)}` : '';
    res.redirect(`/?wallet=astropay${safeParam}`);
  });

  // Permanent Auto SMS Config & Sender (Admin-only Firestore doc, secrets never returned)
  app.get('/api/admin/sms/config', requireFirebaseAuth, requireAdminAuth, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, config: getPublicSmsConfig() });
  });

  app.put('/api/admin/sms/config', requireFirebaseAuth, requireAdminAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = (req.body || {}) as Record<string, unknown>;
    if (body.provider === 'africastalking' || body.provider === 'twilio' || body.provider === 'none') {
      smsConfigStore.provider = body.provider;
    }
    if (typeof body.atUsername === 'string') smsConfigStore.atUsername = body.atUsername.trim().slice(0, 100);
    if (typeof body.atApiKey === 'string' && body.atApiKey.trim()) {
      smsConfigStore.atApiKey = body.atApiKey.trim().slice(0, 260);
    }
    if (typeof body.atSenderId === 'string') smsConfigStore.atSenderId = body.atSenderId.trim().slice(0, 32);
    if (typeof body.twilioAccountSid === 'string') smsConfigStore.twilioAccountSid = body.twilioAccountSid.trim().slice(0, 100);
    if (typeof body.twilioAuthToken === 'string' && body.twilioAuthToken.trim()) {
      smsConfigStore.twilioAuthToken = body.twilioAuthToken.trim().slice(0, 260);
    }
    if (typeof body.twilioFromNumber === 'string') smsConfigStore.twilioFromNumber = body.twilioFromNumber.trim().slice(0, 32);
    if (typeof body.autoSmsEnabled === 'boolean') smsConfigStore.autoSmsEnabled = body.autoSmsEnabled;
    if (typeof body.smsOnDeposit === 'boolean') smsConfigStore.smsOnDeposit = body.smsOnDeposit;
    if (typeof body.smsOnWithdraw === 'boolean') smsConfigStore.smsOnWithdraw = body.smsOnWithdraw;
    if (typeof body.smsOnAdminWithdraw === 'boolean') smsConfigStore.smsOnAdminWithdraw = body.smsOnAdminWithdraw;
    if (typeof body.smsOnWelcome === 'boolean') smsConfigStore.smsOnWelcome = body.smsOnWelcome;
    if (typeof body.alertPhone === 'string') smsConfigStore.alertPhone = body.alertPhone.trim().slice(0, 24);
    persistSmsConfigSync(false);
    res.json({ ok: true, config: getPublicSmsConfig() });
  });

  // Real Admin SMS Sender (uses permanently saved Admin SMS settings or env vars)
  app.post('/api/admin/sms/send', requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    const toRaw = String(req.body?.to || '').trim();
    const message = String(req.body?.message || '').trim().slice(0, 480);
    if (!toRaw || !message) {
      res.status(400).json({ ok: false, error: 'Recipient phone number and message are required.' });
      return;
    }
    const result = await sendConfiguredSms(toRaw, message);
    if (!result.ok) {
      res.status(result.provider ? 502 : 503).json(result);
      return;
    }
    res.json(result);
  });

  // Direct auth-gated Paystack verification endpoint (works even if server ledger restarted during checkout)
  app.get('/api/paystack/verify/:reference', requireFirebaseAuth, async (req, res) => {
    const authUser = (req as express.Request & { authUser: { uid: string; email?: string } }).authUser;
    const ref = String(req.params.reference || '').trim().slice(0, 120);
    if (!ref || !/^[a-zA-Z0-9._-]+$/.test(ref)) {
      res.status(400).json({ ok: false, error: 'Invalid payment reference.' });
      return;
    }
    const existing = paymentLedger.get(ref);
    if (existing && existing.uid !== authUser.uid) {
      res.status(403).json({ ok: false, error: 'Payment reference does not belong to this account.' });
      return;
    }
    if (existing && existing.status === 'completed') {
      finalizePaymentLedgerEntry(existing);
      res.json({
        ok: true,
        status: 'completed',
        reference: existing.reference,
        receiptNumber: existing.receiptNumber || existing.reference,
        amount: existing.amount,
        currency: existing.currency || 'KES',
        wallet: playersWalletStore.get(authUser.uid) || null,
      });
      return;
    }

    const psCfg = getGatewayRuntimeConfig('paystack');
    const secret = psCfg.secretKey || psCfg.apiKey;
    if (!secret) {
      res.status(503).json({ ok: false, error: 'Paystack verification is not configured.' });
      return;
    }
    try {
      const verifyRes = await fetch(
        `${psCfg.baseUrl}/transaction/verify/${encodeURIComponent(ref)}`,
        { headers: { Authorization: `Bearer ${secret}` }, signal: AbortSignal.timeout(10000) }
      );
      const j = (await verifyRes.json().catch(() => ({}))) as {
        status?: boolean;
        message?: string;
        data?: {
          status?: string;
          reference?: string;
          id?: number | string;
          amount?: number;
          currency?: string;
          gateway_response?: string;
          metadata?: { uid?: string; phone?: string; countryCode?: string; custom_reference?: string };
        };
      };
      if (!verifyRes.ok || !j.status || !j.data) {
        res.status(404).json({ ok: false, status: 'pending', error: j.message || 'Transaction not verified yet.' });
        return;
      }
      const metaUid = String(j.data.metadata?.uid || '').trim();
      if (!existing && metaUid !== authUser.uid) {
        res.status(403).json({ ok: false, error: 'This payment is not linked to your SwariBet account.' });
        return;
      }
      const psStatus = String(j.data.status || '').toLowerCase();
      const paidMajor = typeof j.data.amount === 'number' && Number.isFinite(j.data.amount)
        ? Number((j.data.amount / 100).toFixed(2))
        : existing?.amount || 0;
      const currency = String(j.data.currency || existing?.currency || 'KES').toUpperCase();

      if (psStatus === 'success' && paidMajor > 0) {
        const entry: PaymentLedgerEntry = existing || {
          reference: ref,
          uid: authUser.uid,
          provider: 'paystack',
          type: 'deposit',
          flow: 'paystack-charge',
          amount: paidMajor,
          phone: String(j.data.metadata?.phone || ''),
          currency,
          countryCode: String(j.data.metadata?.countryCode || 'KE'),
          status: 'pending',
          resultDesc: 'Paystack verified transaction.',
          updatedAt: Date.now(),
        };
        if (Math.abs(paidMajor - entry.amount) >= 0.01) {
          res.status(400).json({ ok: false, status: 'failed', error: 'Paid amount did not match deposit request.' });
          return;
        }
        entry.status = 'completed';
        entry.receiptNumber = String(j.data.reference || j.data.id || ref);
        entry.resultDesc = j.data.gateway_response || 'Paystack payment verified and credited.';
        entry.updatedAt = Date.now();
        finalizePaymentLedgerEntry(entry);
        res.json({
          ok: true,
          status: 'completed',
          reference: entry.reference,
          receiptNumber: entry.receiptNumber,
          amount: entry.amount,
          currency: entry.currency || currency,
          wallet: playersWalletStore.get(authUser.uid) || null,
        });
        return;
      }
      if (psStatus === 'failed' || psStatus === 'abandoned' || psStatus === 'reversed') {
        if (existing) {
          existing.status = 'failed';
          existing.resultDesc = j.data.gateway_response || `Paystack payment ${psStatus}.`;
          existing.updatedAt = Date.now();
          finalizePaymentLedgerEntry(existing);
        }
        res.json({
          ok: true,
          status: 'failed',
          resultDesc: j.data.gateway_response || `Paystack payment ${psStatus}.`,
        });
        return;
      }
      res.json({ ok: true, status: 'pending', resultDesc: j.data.gateway_response || 'Awaiting Paystack confirmation.' });
    } catch {
      res.status(502).json({ ok: false, status: 'pending', error: 'Could not reach Paystack to verify right now.' });
    }
  });

  app.get('/api/sportsbook/matches', async (req, res) => {
    try {
      const sportFilter = String(req.query.sport || 'all').toLowerCase().slice(0, 32);
      const { matches: all, footballProvider } = await getLiveSportsbookMatches();
      const now = Date.now();
      const freshAll = all.filter((m) => isFreshSportsbookMatch(m, now));
      const filtered =
        sportFilter === 'all' ? freshAll : freshAll.filter((m) => m.sport === sportFilter);
      res.json({
        ok: true,
        updatedAt: new Date(now).toISOString(),
        serverTimeMs: now,
        eatNowLabel: `${formatNairobiDateTime(now)} EAT`,
        source: 'live-api',
        footballProvider,
        count: filtered.length,
        matches: filtered,
      });
    } catch (err) {
      console.error('[Sports API] /api/sportsbook/matches failed:', err instanceof Error ? err.message : err);
      res.status(500).json({ ok: false, error: 'Failed to load live sportsbook feed' });
    }
  });

  app.get('/api/v1/fixtures', async (req, res) => {
    const startedAt = Date.now();
    try {
      const sportParam = String(req.query.sport || 'football')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_-]/g, '')
        .slice(0, 32) || 'football';
      const rawDate = typeof req.query.date === 'string' ? req.query.date.trim() : '';
      if (rawDate && !/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
        res.status(400).json({
          ok: false,
          error: 'Invalid date parameter. Expected YYYY-MM-DD.',
        });
        return;
      }
      const requestedDate = normalizeFixturesDate(rawDate, startedAt);
      const todayEat = getNairobiDateString(0, startedAt);
      const limit = clampFixturesLimit(req.query.limit, 500);
      const statusParam = String(req.query.status || 'all').trim().toLowerCase();

      const feed = await getLiveSportsbookMatches();
      const now = Date.now();

      const formatFixture = (m: any) => ({
        ...m,
        home: m.homeTeam,
        away: m.awayTeam,
        home_logo: m.homeLogo,
        away_logo: m.awayLogo,
        home_score: m.homeScore ?? null,
        away_score: m.awayScore ?? null,
        competition: m.league,
        competition_logo: m.leagueLogo,
        live_minute: m.liveMinute ?? null,
        status: m.isFinished ? 'finished' : m.isLive ? 'live' : 'upcoming',
        time:
          typeof m.startTimeMs === 'number' && Number.isFinite(m.startTimeMs) && m.startTimeMs > 0
            ? new Date(m.startTimeMs).toISOString()
            : null,
        date:
          typeof m.startTimeMs === 'number' && Number.isFinite(m.startTimeMs) && m.startTimeMs > 0
            ? getNairobiDateString(0, m.startTimeMs)
            : requestedDate,
      });

      let rows: any[] = [];
      if (statusParam === 'finished') {
        const finishedList =
          sportParam === 'football' || sportParam === 'all' ? feed.finishedMatches || [] : [];
        rows = finishedList
          .filter((m) => {
            if (!rawDate) return true;
            return m.startTimeMs > 0 ? getNairobiDateString(0, m.startTimeMs) === requestedDate : true;
          })
          .map((m) =>
            formatFixture({
              ...m,
              sport: 'football',
              isLive: false,
              isFinished: true,
            })
          );
      } else {
        const freshAll = feed.matches.filter((m) => isFreshSportsbookMatch(m, now));
        const sportFiltered =
          sportParam === 'all' ? freshAll : freshAll.filter((m) => m.sport === sportParam);
        const statusFiltered =
          statusParam === 'live'
            ? sportFiltered.filter((m) => Boolean(m.isLive))
            : statusParam === 'upcoming'
            ? sportFiltered.filter((m) => !m.isLive)
            : sportFiltered;

        rows = statusFiltered
          .filter((m) => {
            if (!rawDate) return true;
            if (m.isLive && requestedDate === todayEat && statusParam !== 'upcoming') {
              return true;
            }
            if (typeof m.startTimeMs !== 'number' || !Number.isFinite(m.startTimeMs) || m.startTimeMs <= 0) {
              return false;
            }
            return getNairobiDateString(0, m.startTimeMs) === requestedDate;
          })
          .map(formatFixture);
      }

      // Historical or date-specific fallback via SportScore Historical API + OpenFootball public-domain datasets
      if (rawDate && (requestedDate < todayEat || rows.length === 0)) {
        const targetSport = sportParam === 'all' ? 'football' : sportParam;
        const sportsCfg = getSportsConfig(req);
        const [scHistRows, ofHistRows] = await Promise.all([
          fetchSportScoreFixturesByDate({
            sport: targetSport,
            date: requestedDate,
            limit,
            status: statusParam === 'all' ? undefined : statusParam,
            apiKey: sportsCfg.apiKey,
            apiKeyHeader: sportsCfg.apiKeyHeader,
          }).catch(() => []),
          sportParam === 'football' || sportParam === 'all'
            ? fetchOpenFootballFixturesForDate(requestedDate).catch(() => [])
            : Promise.resolve([]),
        ]);

        const existingKeys = new Set(
          rows.map((r) => `${String(r.homeTeam || '').toLowerCase()}::${String(r.awayTeam || '').toLowerCase()}`)
        );

        for (const ev of scHistRows) {
          const home = String(ev?.home || '').trim();
          const away = String(ev?.away || '').trim();
          if (!home || !away) continue;
          const pairKey = `${home.toLowerCase()}::${away.toLowerCase()}`;
          if (existingKeys.has(pairKey)) continue;
          const st = String(ev?.status || '').toLowerCase().trim() || 'upcoming';
          if (statusParam !== 'all') {
            if (statusParam === 'finished' && !['finished', 'ended', 'ft', 'aet', 'pen'].includes(st)) continue;
            if (statusParam === 'live' && st !== 'live') continue;
            if (statusParam === 'upcoming' && (st === 'live' || ['finished', 'ended', 'ft', 'aet', 'pen'].includes(st))) continue;
          }
          existingKeys.add(pairKey);
          const startMs = ev?.time ? Date.parse(String(ev.time)) : NaN;
          rows.push({
            id: `sc-${targetSport}-${(ev?.url || `${home}-${away}-${requestedDate}`).replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 64)}`,
            sport: targetSport,
            league: String(ev?.competition || targetSport.toUpperCase()),
            country: String(ev?.country || 'International'),
            leagueLogo: safeHttpUrl(ev?.competition_logo),
            detailPath: typeof ev?.url === 'string' && ev.url.startsWith('/') ? ev.url : undefined,
            homeTeam: home,
            awayTeam: away,
            home,
            away,
            homeLogo: safeHttpUrl(ev?.home_logo),
            awayLogo: safeHttpUrl(ev?.away_logo),
            home_logo: safeHttpUrl(ev?.home_logo),
            away_logo: safeHttpUrl(ev?.away_logo),
            homeScore: parseScoreNumber(ev?.home_score),
            awayScore: parseScoreNumber(ev?.away_score),
            home_score: parseScoreNumber(ev?.home_score) ?? null,
            away_score: parseScoreNumber(ev?.away_score) ?? null,
            competition: String(ev?.competition || targetSport.toUpperCase()),
            competition_logo: safeHttpUrl(ev?.competition_logo),
            liveMinute: ev?.live_minute ? `${String(ev.live_minute)}'` : st === 'finished' ? 'FT' : undefined,
            live_minute: ev?.live_minute ?? null,
            status: ['finished', 'ended', 'ft', 'aet', 'pen'].includes(st) ? 'finished' : st === 'live' ? 'live' : 'upcoming',
            isLive: st === 'live',
            isFinished: ['finished', 'ended', 'ft', 'aet', 'pen'].includes(st),
            startTimeMs: Number.isFinite(startMs) ? startMs : 0,
            startTimeLabel: Number.isFinite(startMs) ? formatNairobiDateTime(startMs) : requestedDate,
            time: Number.isFinite(startMs) ? new Date(startMs).toISOString() : ev?.time || null,
            date: requestedDate,
            source: 'sportscore',
          });
        }

        for (const ofm of ofHistRows) {
          const pairKey = `${ofm.homeTeam.toLowerCase()}::${ofm.awayTeam.toLowerCase()}`;
          if (existingKeys.has(pairKey)) continue;
          if (statusParam === 'live') continue; // OpenFootball is not a live-score feed
          if (statusParam === 'finished' && !ofm.isFinished) continue;
          if (statusParam === 'upcoming' && ofm.isFinished) continue;
          existingKeys.add(pairKey);
          rows.push({
            id: ofm.id,
            sport: 'football',
            league: ofm.league,
            country: ofm.country,
            round: ofm.round,
            homeTeam: ofm.homeTeam,
            awayTeam: ofm.awayTeam,
            home: ofm.homeTeam,
            away: ofm.awayTeam,
            homeScore: ofm.homeScore,
            awayScore: ofm.awayScore,
            home_score: ofm.homeScore ?? null,
            away_score: ofm.awayScore ?? null,
            competition: ofm.league,
            status: ofm.isFinished ? 'finished' : 'upcoming',
            statusText: ofm.isFinished ? 'FT' : ofm.round,
            isLive: false,
            isFinished: ofm.isFinished,
            startTimeMs: ofm.startTimeMs,
            startTimeLabel: formatNairobiDateTime(ofm.startTimeMs),
            time: new Date(ofm.startTimeMs).toISOString(),
            date: ofm.date,
            source: 'openfootball',
          });
        }
      }

      const limited = rows.slice(0, limit);
      res.json({
        ok: true,
        sport: sportParam,
        date: requestedDate,
        limit,
        status: statusParam,
        count: limited.length,
        totalAvailable: rows.length,
        updatedAt: new Date(now).toISOString(),
        eatNowLabel: `${formatNairobiDateTime(now)} EAT`,
        provider: feed.footballProvider || 'free-feeds',
        attribution: [SPORTSCORE_ATTRIBUTION, OPENFOOTBALL_ATTRIBUTION],
        sportScoreQuota: getSportScoreQuotaStatus(),
        matches: limited,
        data: limited,
      });
    } catch (err) {
      console.error('[Sports API] GET /api/v1/fixtures failed:', err instanceof Error ? err.stack || err.message : err);
      res.status(500).json({
        ok: false,
        error: 'Failed to load fixtures.',
      });
    }
  });

  app.get('/api/v1/openfootball/fixtures', async (req, res) => {
    try {
      const leagueParam = String(req.query.league || 'en.1').trim().toLowerCase();
      const rawDate = typeof req.query.date === 'string' ? req.query.date.trim() : '';
      if (rawDate && !/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
        res.status(400).json({ ok: false, error: 'Invalid date parameter. Expected YYYY-MM-DD.' });
        return;
      }
      const seasonParam = String(
        req.query.season ||
          resolveOpenFootballSeasonsForDate(rawDate || getNairobiDateString(0))[0]
      ).trim();
      const limit = clampFixturesLimit(req.query.limit, 500);
      const includeStandings = String(req.query.includeStandings || '').toLowerCase() === 'true';

      const dataset = await fetchOpenFootballSeasonDataset(seasonParam, leagueParam);
      if (!dataset) {
        res.status(404).json({
          ok: false,
          error: `OpenFootball dataset not found for season "${seasonParam}" and league "${leagueParam}".`,
          availableLeagues: OPENFOOTBALL_LEAGUES,
        });
        return;
      }

      const filtered = rawDate
        ? dataset.matches.filter((m) => m.date === rawDate)
        : dataset.matches;

      res.json({
        ok: true,
        source: 'openfootball',
        season: dataset.season,
        league: dataset.leagueCode,
        leagueName: dataset.leagueName,
        country: dataset.country,
        count: Math.min(limit, filtered.length),
        totalMatchesInSeason: dataset.matches.length,
        matches: filtered.slice(0, limit),
        ...(includeStandings ? { standings: computeStandingsFromOpenFootball(dataset.matches) } : {}),
        attribution: OPENFOOTBALL_ATTRIBUTION,
      });
    } catch (err) {
      console.error('[OpenFootball API] Failed:', err instanceof Error ? err.message : err);
      res.status(500).json({ ok: false, error: 'Failed to load OpenFootball dataset.' });
    }
  });

  app.get('/api/v1/:sport/live', async (req, res) => {
    try {
      const sportParam = String(req.params.sport || 'football')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_-]/g, '')
        .slice(0, 32) || 'football';
      const limit = clampFixturesLimit(req.query.limit, 200);
      const feed = await getLiveSportsbookMatches();
      const now = Date.now();
      const liveMatches = feed.matches
        .filter(
          (m) =>
            isFreshSportsbookMatch(m, now) &&
            Boolean(m.isLive) &&
            (sportParam === 'all' || m.sport === sportParam)
        )
        .slice(0, limit)
        .map((m) => ({
          ...m,
          home: m.homeTeam,
          away: m.awayTeam,
          home_logo: m.homeLogo,
          away_logo: m.awayLogo,
          home_score: m.homeScore ?? null,
          away_score: m.awayScore ?? null,
          competition: m.league,
          live_minute: m.liveMinute ?? null,
          status: 'live',
          time:
            typeof m.startTimeMs === 'number' && Number.isFinite(m.startTimeMs) && m.startTimeMs > 0
              ? new Date(m.startTimeMs).toISOString()
              : null,
        }));

      res.json({
        ok: true,
        sport: sportParam,
        limit,
        count: liveMatches.length,
        updatedAt: new Date(now).toISOString(),
        provider: feed.footballProvider || 'free-feeds',
        attribution: [SPORTSCORE_ATTRIBUTION],
        matches: liveMatches,
        data: liveMatches,
      });
    } catch (err) {
      console.error('[Sports API] GET /api/v1/:sport/live failed:', err instanceof Error ? err.message : err);
      res.status(500).json({ ok: false, error: 'Failed to load live fixtures.' });
    }
  });

  app.get('/api/sportsbook/football/hub', async (_req, res) => {
    try {
      const [feed, hubHtml] = await Promise.all([
        getLiveSportsbookMatches(),
        fetchSportScoreCachedHtml('/football', 15 * 60_000).catch(() => null),
      ]);
      const now = Date.now();
      const footballOpen = feed.matches.filter(
        (m) => m.sport === 'football' && isFreshSportsbookMatch(m, now)
      );

      const scHub = hubHtml
        ? parseFootballHubHtml(hubHtml)
        : { topCompetitions: [], topLeagues: [], topScorers: [] };

      const currentSeason = resolveOpenFootballSeasonsForDate(getNairobiDateString(0))[0];
      const openFootballEntries = OPENFOOTBALL_LEAGUES.slice(0, 8).map((l) => ({
        name: `${l.league} (OpenFootball ${currentSeason})`,
        country: l.country,
        logo: undefined as string | undefined,
        path: `openfootball:${currentSeason}:${l.code}`,
      }));

      const seenPaths = new Set<string>();
      const dedupeLinks = (list: Array<{ name: string; path: string; logo?: string; country?: string }>) =>
        list.filter((item) => {
          if (!item.path || seenPaths.has(item.path)) return false;
          seenPaths.add(item.path);
          return true;
        });

      const topLeagues = dedupeLinks([...scHub.topLeagues, ...openFootballEntries]).slice(0, 20);
      const topCompetitions = dedupeLinks([...scHub.topCompetitions]).slice(0, 16);

      res.json({
        ok: true,
        topCompetitions,
        topLeagues,
        topScorers: scHub.topScorers.slice(0, 20),
        recentResults: feed.finishedMatches || [],
        counts: {
          live: footballOpen.filter((m) => m.isLive).length,
          scheduled: footballOpen.filter((m) => !m.isLive).length,
          finished: (feed.finishedMatches || []).length,
        },
        attribution: [SPORTSCORE_ATTRIBUTION, OPENFOOTBALL_ATTRIBUTION],
      });
    } catch {
      res.status(500).json({ ok: false, error: 'Failed to load football hub' });
    }
  });

  app.get('/api/sportsbook/standings', async (req, res) => {
    try {
      const rawPath = String(req.query.path || '').trim();
      if (!rawPath) {
        res.status(400).json({ ok: false, error: 'Competition path is required.' });
        return;
      }

      // OpenFootball public-domain seasonal standings: openfootball:<season>:<leagueCode>
      const ofMatch = /^openfootball:(\d{4}(?:-\d{2})?):([a-z]{2,4}(?:\.[a-z0-9]+)?)$/i.exec(rawPath);
      if (ofMatch) {
        const [, season, leagueCode] = ofMatch;
        const dataset = await fetchOpenFootballSeasonDataset(season, leagueCode);
        if (!dataset) {
          res.status(404).json({ ok: false, error: 'OpenFootball season standings unavailable.' });
          return;
        }
        res.json({
          ok: true,
          competitionName: dataset.leagueName,
          path: rawPath,
          standings: computeStandingsFromOpenFootball(dataset.matches),
          topScorers: [],
          source: 'openfootball',
          attribution: OPENFOOTBALL_ATTRIBUTION,
        });
        return;
      }

      // SportScore competition standings + player statistics (top scorers)
      if (!/^\/football\/competition\/[a-z0-9\-_.]+\/[a-z0-9\-_.]+(?:\/[a-z0-9\-_.]+)?\/?$/i.test(rawPath)) {
        res.status(400).json({ ok: false, error: 'Invalid competition standings path.' });
        return;
      }
      const html = await fetchSportScoreCachedHtml(rawPath, 15 * 60_000);
      if (!html) {
        res.status(502).json({ ok: false, error: 'SportScore standings feed temporarily unavailable.' });
        return;
      }
      const parsed = parseCompetitionStandingsHtml(html, rawPath);
      res.json({
        ok: true,
        competitionName: parsed.competitionName,
        path: rawPath,
        standings: parsed.standings,
        topScorers: parsed.topScorers,
        source: 'sportscore',
        attribution: SPORTSCORE_ATTRIBUTION,
      });
    } catch (err) {
      console.error('[Sports API] GET /api/sportsbook/standings failed:', err instanceof Error ? err.message : err);
      res.status(500).json({ ok: false, error: 'Failed to load competition standings.' });
    }
  });

  app.get('/api/sportsbook/match/:id', async (req, res) => {
    try {
      const matchId = decodeURIComponent(String(req.params.id || '')).trim();
      const resolved = await resolveFixtureById(matchId);
      if (!resolved.ok || !resolved.match) {
        res.status(resolved.statusCode || 404).json({
          ok: false,
          notFound: Boolean(resolved.notFound),
          temporaryError: Boolean(resolved.temporaryError),
          error: resolved.error || 'Fixture could not be found.',
        });
        return;
      }
      res.json({
        ok: true,
        cachedFrom: resolved.cachedFrom,
        match: resolved.match,
        details: resolved.details || null,
      });
    } catch (err) {
      console.error('[Sports API] GET /api/sportsbook/match/:id failed:', err instanceof Error ? err.message : err);
      res.status(503).json({
        ok: false,
        temporaryError: true,
        error: 'Temporary error loading fixture details.',
      });
    }
  });

  app.get('/api/v1/fixtures/:id', async (req, res) => {
    try {
      const matchId = decodeURIComponent(String(req.params.id || '')).trim();
      const resolved = await resolveFixtureById(matchId);
      if (!resolved.ok || !resolved.match) {
        res.status(resolved.statusCode || 404).json({
          ok: false,
          notFound: Boolean(resolved.notFound),
          temporaryError: Boolean(resolved.temporaryError),
          error: resolved.error || 'Fixture not found.',
        });
        return;
      }
      res.json({
        ok: true,
        cachedFrom: resolved.cachedFrom,
        fixture: resolved.match,
        match: resolved.match,
        details: resolved.details || null,
      });
    } catch (err) {
      console.error('[Sports API] GET /api/v1/fixtures/:id failed:', err instanceof Error ? err.message : err);
      res.status(503).json({
        ok: false,
        temporaryError: true,
        error: 'Temporary error loading fixture.',
      });
    }
  });

  app.get('/api/sportsbook/match-details', async (req, res) => {
    try {
      const matchId = String(req.query.matchId || '').trim();
      if (matchId && /^ls-[a-z0-9_]+-\d+$/i.test(matchId)) {
        const resolved = await resolveFixtureById(matchId);
        if (resolved.ok && resolved.details) {
          res.json(resolved.details);
          return;
        }
        if (resolved.temporaryError) {
          res.status(503).json({ ok: false, temporaryError: true, error: resolved.error || 'Match details temporarily unavailable.' });
          return;
        }
      }

      const rawPath = String(req.query.path || '').trim();
      if (!rawPath || !/^\/[a-z\-_]+\/match\/[a-z0-9\-_.]+(?:\/[a-z0-9\-_.]+)?\/?$/i.test(rawPath)) {
        res.status(400).json({ ok: false, error: 'Invalid match details path.' });
        return;
      }
      const html = await fetchSportScoreCachedHtml(rawPath, 2 * 60_000);
      if (!html) {
        res.status(502).json({ ok: false, error: 'Match details unavailable right now.' });
        return;
      }
      const details = parseFootballMatchDetailsHtml(html, rawPath);
      res.json({
        ...details,
        source: 'sportscore',
        attribution: SPORTSCORE_ATTRIBUTION,
      });
    } catch (err) {
      console.error('[Sports API] GET /api/sportsbook/match-details failed:', err instanceof Error ? err.message : err);
      res.status(500).json({ ok: false, error: 'Failed to load match details.' });
    }
  });

  // Dynamic Web App Manifest so Admin Name & App Logo update installed PWAs
  app.get('/manifest.webmanifest', async (req, res) => {
    res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    await syncSiteConfigFromFirestore().catch(() => {});
    const syncedName = siteConfig.siteName || 'SwariBet';
    const syncedVersion = siteConfig.updatedAtIso
      ? Date.parse(siteConfig.updatedAtIso) || Date.now()
      : Date.now();
    // Always serve guaranteed PNG icons with separate `any` and padded `maskable` entries for true WebAPK installation
    const syncedIcons = [
      {
        src: `/favicon-48x48.png?v=${syncedVersion}`,
        sizes: '48x48',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: `/favicon-96x96.png?v=${syncedVersion}`,
        sizes: '96x96',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: `/favicon-144x144.png?v=${syncedVersion}`,
        sizes: '144x144',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: `/favicon-192x192.png?v=${syncedVersion}`,
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: `/logo-512x512.png?v=${syncedVersion}`,
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: `/logo-512x512.png?v=${syncedVersion}`,
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: `/api/app-badge.png?size=96&v=${syncedVersion}`,
        sizes: '96x96',
        type: 'image/png',
        purpose: 'monochrome',
      },
    ];
    res.json({
      id: '/',
      name: `${syncedName} — Sports Betting & Casino`,
      short_name: syncedName.slice(0, 12) || 'SwariBet',
      description: `${syncedName} — Kenya's fast sportsbook, live in-play betting, Mega Jackpots, and Aviator crash casino with instant M-Pesa payouts.`,
      theme_color: '#0B111B',
      background_color: '#0B111B',
      display: 'standalone',
      orientation: 'portrait-primary',
      categories: ['sports', 'games', 'entertainment'],
      start_url: '/',
      scope: '/',
      icons: syncedIcons,
    });
  });

  // Serve root Firebase Cloud Messaging service worker with explicit scope & no-store headers
  app.get('/firebase-messaging-sw.js', (_req, res) => {
    const swPath = path.resolve(__dirname, 'public', 'firebase-messaging-sw.js');
    if (!fs.existsSync(swPath)) {
      res.status(404).type('text/plain').send('Service worker not found');
      return;
    }
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Service-Worker-Allowed', '/');
    res.setHeader('Cache-Control', 'no-store, max-age=0, must-revalidate');
    res.sendFile(swPath);
  });

  // Always serve optimized AI images from photo storage cache with immutable browser caching
  app.use(
    '/images/ai',
    express.static(path.resolve(__dirname, 'public/images/ai'), {
      maxAge: '365d',
      immutable: true,
      etag: true,
    })
  );
  app.use(
    '/src/assets/images',
    express.static(path.resolve(__dirname, 'public/images/ai'), {
      maxAge: '365d',
      immutable: true,
      etag: true,
    })
  );
  app.use(
    '/src/assets/images',
    express.static(path.resolve(__dirname, 'src/assets/images'), {
      maxAge: '365d',
      immutable: true,
      etag: true,
    })
  );
  const publicStaticMiddleware = express.static(path.resolve(__dirname, 'public'), { index: false });
  app.use((req, res, next) => {
    if (
      req.path === '/robots.txt' ||
      req.path === '/sitemap.xml' ||
      req.path === '/sitemap-index.xml' ||
      req.path === '/sitemap-sports.xml' ||
      req.path === '/sitemap-casino.xml' ||
      req.path === '/favicon.ico'
    ) {
      next();
      return;
    }
    publicStaticMiddleware(req, res, next);
  });

  function escapeHtmlAttr(input: string): string {
    return input
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  const CANONICAL_SITE_ORIGIN = 'https://swaribet.shop';

  function resolveOriginUrl(req: express.Request): string {
    const rawHost = String(req.headers['x-forwarded-host'] || req.get('host') || '')
      .split(',')[0]
      .trim()
      .toLowerCase();
    if (rawHost && (rawHost.startsWith('localhost') || rawHost.startsWith('127.0.0.1'))) {
      const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'http')
        .split(',')[0]
        .trim();
      return `${proto}://${rawHost}`;
    }
    return CANONICAL_SITE_ORIGIN;
  }

  function resolveCanonicalOrigin(_req?: express.Request): string {
    return CANONICAL_SITE_ORIGIN;
  }

  function resolveHostLabel(_req?: express.Request): string {
    return 'swaribet.shop';
  }

  function absolutizeAssetUrl(origin: string, maybeRel: string): string {
    if (!maybeRel) return `${origin}/src/assets/images/game_aviator_plane_1797438525048.jpg`;
    if (/^https?:\/\//i.test(maybeRel)) return maybeRel;
    return `${origin}${maybeRel.startsWith('/') ? '' : '/'}${maybeRel}`;
  }

  function appendAssetVersion(url: string, version: string | number): string {
    const clean = String(url || '').trim();
    if (!clean || clean.startsWith('data:') || clean.startsWith('blob:')) return clean;
    const ver = String(version || '').replace(/[^a-zA-Z0-9_-]/g, '');
    if (!ver) return clean;
    try {
      const parsed = new URL(clean);
      parsed.searchParams.set('v', ver);
      return parsed.toString();
    } catch {
      return `${clean}${clean.includes('?') ? '&' : '?'}v=${encodeURIComponent(ver)}`;
    }
  }

  function cleanSvgText(input: string, maxLen = 80): string {
    const asciiSafe = String(input || '')
      .replace(/[\u{10000}-\u{10FFFF}]/gu, '')
      .replace(/[\u0000-\u001F\u007F]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, maxLen);
    return escapeHtmlAttr(asciiSafe);
  }

  function wrapSvgLines(input: string, maxChars = 34, maxLines = 2): string[] {
    const clean = String(input || '')
      .replace(/[\u{10000}-\u{10FFFF}]/gu, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!clean) return [];
    const words = clean.split(' ');
    const lines: string[] = [];
    let current = '';
    for (const w of words) {
      const candidate = current ? `${current} ${w}` : w;
      if (candidate.length <= maxChars) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        current = w.slice(0, maxChars);
        if (lines.length >= maxLines) break;
      }
    }
    if (current && lines.length < maxLines) {
      lines.push(current);
    }
    return lines.slice(0, maxLines).map((l) => escapeHtmlAttr(l));
  }

  function isSafeRemoteImageUrl(rawUrl: string): boolean {
    try {
      const u = new URL(rawUrl);
      if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
      const host = u.hostname.toLowerCase();
      if (
        host === 'localhost' ||
        host === '127.0.0.1' ||
        host === '0.0.0.0' ||
        host === '::1' ||
        host.endsWith('.local') ||
        /^10\./.test(host) ||
        /^192\.168\./.test(host) ||
        /^169\.254\./.test(host) ||
        /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
      ) {
        return false;
      }
      return true;
    } catch {
      return false;
    }
  }

  async function loadOgImageBuffer(sourceUrl: string): Promise<Buffer | null> {
    const clean = String(sourceUrl || '').trim();
    if (!clean) return null;
    const cached = ogAssetCache.get(clean);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.buffer;
    }
    let result: Buffer | null = null;
    try {
      let rawBuf: Buffer | null = null;
      if (clean.startsWith('data:image/')) {
        const commaIdx = clean.indexOf(',');
        if (commaIdx > 0) {
          const header = clean.slice(0, commaIdx);
          const payload = clean.slice(commaIdx + 1);
          rawBuf = header.includes(';base64')
            ? Buffer.from(payload, 'base64')
            : Buffer.from(decodeURIComponent(payload), 'utf8');
        }
      } else if (clean.startsWith('/') && !clean.includes('..')) {
        const rel = clean.replace(/^\/+/, '');
        const candidates = [
          path.resolve(__dirname, rel),
          path.resolve(__dirname, 'dist', rel),
          path.resolve(__dirname, 'public', rel),
        ];
        for (const candidate of candidates) {
          if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
            rawBuf = fs.readFileSync(candidate);
            break;
          }
        }
      } else if (isSafeRemoteImageUrl(clean)) {
        const res = await fetch(clean, {
          cache: 'no-store',
          headers: { Accept: 'image/*' },
          signal: AbortSignal.timeout(4500),
        });
        if (res.ok) {
          const contentLen = Number(res.headers.get('content-length') || 0);
          if (!contentLen || contentLen <= 5 * 1024 * 1024) {
            const ab = await res.arrayBuffer();
            if (ab.byteLength > 0 && ab.byteLength <= 5 * 1024 * 1024) {
              rawBuf = Buffer.from(ab);
            }
          }
        }
      }
      if (rawBuf) {
        result = await sharp(rawBuf).rotate().png().toBuffer();
      }
    } catch {
      result = null;
    }
    if (ogAssetCache.size > 60) {
      const oldestKey = ogAssetCache.keys().next().value;
      if (oldestKey) ogAssetCache.delete(oldestKey);
    }
    ogAssetCache.set(clean, { expiresAt: Date.now() + 30_000, buffer: result });
    return result;
  }

  async function loadRoundedBrandBadge(): Promise<Buffer | null> {
    const iconCandidate = siteConfig.appLogoUrl || siteConfig.logoUrl || siteConfig.faviconUrl || DEFAULT_SERVER_LOGO_URL;
    if (!iconCandidate) return null;
    const buf = await loadOgImageBuffer(iconCandidate);
    if (!buf) return null;
    try {
      const mask = Buffer.from(
        `<svg width="56" height="56"><rect x="0" y="0" width="56" height="56" rx="13" ry="13" fill="#ffffff"/></svg>`
      );
      return await sharp(buf)
        .resize(56, 56, { fit: 'cover', position: 'centre' })
        .composite([{ input: mask, blend: 'dest-in' }])
        .png()
        .toBuffer();
    } catch {
      return null;
    }
  }

  function resolveCasinoGameForShare(slugOrId: string) {
    const clean = slugOrId.toLowerCase().trim();
    if (!clean) return null;
    return (
      CASINO_GAMES.find(
        (g) => g.slug.toLowerCase() === clean || g.id.toLowerCase() === clean || g.playPath.toLowerCase().endsWith(`/${clean}`)
      ) || null
    );
  }

  function buildWatermarkOverlaySvg(params: {
    siteName: string;
    hostLabel: string;
    badgeLabel: string;
    hasBrandLogo: boolean;
    accentColor?: string;
  }): string {
    const safeBrand = cleanSvgText(params.siteName || 'SwariBet', 24) || 'SwariBet';
    const safeHost = cleanSvgText(params.hostLabel || 'swaribet.shop', 42) || 'swaribet.shop';
    const safeBadge = cleanSvgText(params.badgeLabel || 'SPORTS & CASINO', 28);
    const accent = params.accentColor || '#10B981';
    const wmText = `${safeBrand.toUpperCase()}  •  ${safeHost}`;
    const pillWidth = Math.min(440, 130 + Math.max(safeBrand.length, safeHost.length) * 11);
    const textOffsetX = params.hasBrandLogo ? 124 : 114;

    return `
      <g opacity="0.085" transform="rotate(-20 600 315)">
        <text x="-80" y="130" fill="#FFFFFF" font-size="34" font-weight="800" font-family="DejaVu Sans, Arial, sans-serif" letter-spacing="4">${wmText}    ${wmText}</text>
        <text x="80" y="320" fill="#FFFFFF" font-size="34" font-weight="800" font-family="DejaVu Sans, Arial, sans-serif" letter-spacing="4">${wmText}    ${wmText}</text>
        <text x="-40" y="510" fill="#FFFFFF" font-size="34" font-weight="800" font-family="DejaVu Sans, Arial, sans-serif" letter-spacing="4">${wmText}    ${wmText}</text>
      </g>
      <rect x="40" y="32" width="${pillWidth}" height="76" rx="18" fill="#070D17" fill-opacity="0.82" stroke="#FFFFFF" stroke-opacity="0.22" stroke-width="1.5" />
      ${
        params.hasBrandLogo
          ? `<rect x="52" y="42" width="56" height="56" rx="13" fill="#0F172A" />`
          : `<rect x="52" y="42" width="50" height="56" rx="13" fill="${accent}" /><text x="77" y="80" text-anchor="middle" fill="#06120E" font-size="30" font-weight="900" font-family="DejaVu Sans, Arial, sans-serif">${safeBrand.charAt(0).toUpperCase()}</text>`
      }
      <text x="${textOffsetX}" y="66" fill="#FFFFFF" font-size="25" font-weight="800" font-family="DejaVu Sans, Arial, sans-serif">${safeBrand}</text>
      <circle cx="${textOffsetX + 6}" cy="87" r="4.5" fill="${accent}" />
      <text x="${textOffsetX + 18}" y="92" fill="#CBD5E1" font-size="16" font-weight="600" font-family="DejaVu Sans Mono, DejaVu Sans, Arial, sans-serif">${safeHost}</text>
      <rect x="860" y="40" width="300" height="44" rx="22" fill="${accent}" fill-opacity="0.92" />
      <text x="1010" y="68" text-anchor="middle" fill="#04130D" font-size="17" font-weight="900" font-family="DejaVu Sans, Arial, sans-serif" letter-spacing="1.2">${safeBadge}</text>
      <rect x="850" y="566" width="310" height="36" rx="10" fill="#070D17" fill-opacity="0.78" stroke="#FFFFFF" stroke-opacity="0.18" />
      <text x="1005" y="590" text-anchor="middle" fill="#E2E8F0" font-size="16" font-weight="700" font-family="DejaVu Sans Mono, DejaVu Sans, Arial, sans-serif">https://${safeHost}</text>
    `;
  }

  async function renderPhotoBannerOg(params: {
    bgImageUrl: string;
    siteName: string;
    hostLabel: string;
    badgeLabel: string;
    title: string;
    subtitle: string;
    ctaLabel?: string;
    accentColor?: string;
    centerLogoBackdrop?: boolean;
  }): Promise<Buffer> {
    const [bgBuf, badgeLogoBuf] = await Promise.all([
      loadOgImageBuffer(params.bgImageUrl),
      loadRoundedBrandBadge(),
    ]);
    const accent = params.accentColor || '#10B981';
    const titleLines = wrapSvgLines(params.title, 34, 2);
    const subLines = wrapSvgLines(params.subtitle, 58, 2);
    const titleSvg = titleLines
      .map(
        (line, i) =>
          `<text x="46" y="${438 + i * 54}" fill="#FFFFFF" font-size="44" font-weight="900" font-family="DejaVu Sans, Arial, sans-serif">${line}</text>`
      )
      .join('');
    const subStartY = titleLines.length > 1 ? 536 : 494;
    const subSvg = subLines
      .map(
        (line, i) =>
          `<text x="46" y="${subStartY + i * 28}" fill="#E2E8F0" font-size="22" font-weight="500" font-family="DejaVu Sans, Arial, sans-serif">${line}</text>`
      )
      .join('');
    const ctaText = cleanSvgText(params.ctaLabel || 'Open & Play Now', 24);
    const watermark = buildWatermarkOverlaySvg({
      siteName: params.siteName,
      hostLabel: params.hostLabel,
      badgeLabel: params.badgeLabel,
      hasBrandLogo: Boolean(badgeLogoBuf),
      accentColor: accent,
    });

    const overlaySvg = Buffer.from(`
      <svg width="1200" height="630" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="scrim" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#060B14" stop-opacity="0.38" />
            <stop offset="48%" stop-color="#060B14" stop-opacity="0.22" />
            <stop offset="78%" stop-color="#060B14" stop-opacity="0.82" />
            <stop offset="100%" stop-color="#060B14" stop-opacity="0.96" />
          </linearGradient>
        </defs>
        <rect x="0" y="0" width="1200" height="630" fill="url(#scrim)" />
        ${
          params.centerLogoBackdrop
            ? `<rect x="820" y="160" width="300" height="300" rx="44" fill="#0F172A" fill-opacity="0.85" stroke="${accent}" stroke-opacity="0.5" stroke-width="2" />`
            : ''
        }
        ${titleSvg}
        ${subSvg}
        <rect x="46" y="560" width="250" height="44" rx="12" fill="${accent}" />
        <text x="171" y="588" text-anchor="middle" fill="#04130D" font-size="18" font-weight="900" font-family="DejaVu Sans, Arial, sans-serif">${ctaText}</text>
        ${watermark}
      </svg>
    `);

    type SharpCompositeLayer = Parameters<ReturnType<typeof sharp>['composite']>[0][number];
    const layers: SharpCompositeLayer[] = [];
    let base: ReturnType<typeof sharp>;

    if (bgBuf && !params.centerLogoBackdrop) {
      base = sharp(bgBuf).resize(1200, 630, { fit: 'cover', position: 'centre' });
    } else {
      base = sharp({
        create: {
          width: 1200,
          height: 630,
          channels: 3,
          background: { r: 10, g: 16, b: 27 },
        },
      });
    }

    layers.push({ input: overlaySvg, top: 0, left: 0 });
    if (params.centerLogoBackdrop && bgBuf) {
      const showcase = await sharp(bgBuf)
        .resize(240, 240, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
        .png()
        .toBuffer();
      layers.push({ input: showcase, top: 190, left: 850 });
    }
    if (badgeLogoBuf) {
      layers.push({ input: badgeLogoBuf, top: 42, left: 52 });
    }

    return await base.composite(layers).jpeg({ quality: 86, mozjpeg: true }).toBuffer();
  }

  async function renderSlipOg(params: {
    siteName: string;
    hostLabel: string;
    slip: SharedSlipRecord;
  }): Promise<Buffer> {
    const badgeLogoBuf = await loadRoundedBrandBadge();
    const totalOdds = params.slip.selections.reduce((acc, s) => acc * (s.odds || 1), 1);
    const potentialWin = Math.round(params.slip.stake * totalOdds);
    const watermark = buildWatermarkOverlaySvg({
      siteName: params.siteName,
      hostLabel: params.hostLabel,
      badgeLabel: `SLIP • ${params.slip.code}`,
      hasBrandLogo: Boolean(badgeLogoBuf),
      accentColor: '#10B981',
    });

    const visibleLegs = params.slip.selections.slice(0, 4);
    const legRowsSvg = visibleLegs
      .map((leg, idx) => {
        const y = 148 + idx * 82;
        const matchText = cleanSvgText(leg.matchLabel, 42);
        const pickText = cleanSvgText(`${leg.marketLabel} • ${leg.pickLabel}`, 44);
        const oddsText = Number(leg.odds || 1).toFixed(2);
        return `
          <rect x="44" y="${y}" width="720" height="70" rx="14" fill="#131D2E" stroke="#1E293B" stroke-width="1.5" />
          <text x="66" y="${y + 29}" fill="#FFFFFF" font-size="20" font-weight="800" font-family="DejaVu Sans, Arial, sans-serif">${matchText}</text>
          <text x="66" y="${y + 54}" fill="#94A3B8" font-size="16" font-weight="600" font-family="DejaVu Sans, Arial, sans-serif">${pickText}</text>
          <rect x="646" y="${y + 15}" width="98" height="40" rx="10" fill="#10B981" fill-opacity="0.18" stroke="#10B981" stroke-opacity="0.6" />
          <text x="695" y="${y + 42}" text-anchor="middle" fill="#34D399" font-size="20" font-weight="900" font-family="DejaVu Sans Mono, Arial, sans-serif">${oddsText}</text>
        `;
      })
      .join('');

    const extraCount = Math.max(0, params.slip.selections.length - 4);
    const svg = Buffer.from(`
      <svg width="1200" height="630" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="glow" cx="85%" cy="35%" r="60%">
            <stop offset="0%" stop-color="#10B981" stop-opacity="0.22" />
            <stop offset="100%" stop-color="#0B111B" stop-opacity="0" />
          </radialGradient>
        </defs>
        <rect x="0" y="0" width="1200" height="630" fill="#0B111B" />
        <rect x="0" y="0" width="1200" height="630" fill="url(#glow)" />
        ${legRowsSvg}
        ${
          extraCount > 0
            ? `<text x="52" y="505" fill="#94A3B8" font-size="18" font-weight="700" font-family="DejaVu Sans, Arial, sans-serif">+ ${extraCount} more selection${extraCount === 1 ? '' : 's'} inside this bet slip</text>`
            : ''
        }
        <rect x="794" y="148" width="366" height="328" rx="22" fill="#111A29" stroke="#10B981" stroke-opacity="0.45" stroke-width="2" />
        <text x="826" y="198" fill="#94A3B8" font-size="17" font-weight="700" font-family="DejaVu Sans, Arial, sans-serif">MULTI-BET SUMMARY (${params.slip.selections.length} LEGS)</text>
        <text x="826" y="256" fill="#34D399" font-size="52" font-weight="900" font-family="DejaVu Sans Mono, Arial, sans-serif">${totalOdds.toFixed(2)}x</text>
        <text x="826" y="290" fill="#CBD5E1" font-size="16" font-weight="600" font-family="DejaVu Sans, Arial, sans-serif">Total Combined Odds</text>
        <line x1="826" y1="316" x2="1128" y2="316" stroke="#1E293B" stroke-width="2" />
        <text x="826" y="354" fill="#94A3B8" font-size="17" font-weight="600" font-family="DejaVu Sans, Arial, sans-serif">Stake: <tspan fill="#FFFFFF" font-weight="800">KES ${params.slip.stake.toLocaleString()}</tspan></text>
        <text x="826" y="392" fill="#94A3B8" font-size="17" font-weight="600" font-family="DejaVu Sans, Arial, sans-serif">Est. Win: <tspan fill="#FBBF24" font-weight="900">KES ${potentialWin.toLocaleString()}</tspan></text>
        <rect x="826" y="416" width="302" height="44" rx="12" fill="#10B981" />
        <text x="977" y="444" text-anchor="middle" fill="#04130D" font-size="18" font-weight="900" font-family="DejaVu Sans, Arial, sans-serif">Tap Link to Load &amp; Place Bet</text>
        ${watermark}
      </svg>
    `);

    type SharpCompositeLayer = Parameters<ReturnType<typeof sharp>['composite']>[0][number];
    const layers: SharpCompositeLayer[] = [{ input: svg, top: 0, left: 0 }];
    if (badgeLogoBuf) {
      layers.push({ input: badgeLogoBuf, top: 42, left: 52 });
    }
    return await sharp({
      create: { width: 1200, height: 630, channels: 3, background: { r: 11, g: 17, b: 27 } },
    })
      .composite(layers)
      .jpeg({ quality: 86, mozjpeg: true })
      .toBuffer();
  }

  async function renderMatchOg(params: {
    siteName: string;
    hostLabel: string;
    match: any;
  }): Promise<Buffer> {
    const badgeLogoBuf = await loadRoundedBrandBadge();
    const m = params.match;
    const isLive = Boolean(m?.isLive);
    const home = cleanSvgText(m?.homeTeam || 'Home Team', 26);
    const away = cleanSvgText(m?.awayTeam || 'Away Team', 26);
    const league = cleanSvgText(`${m?.country ? `${m.country} • ` : ''}${m?.league || 'Matchday'}`, 48);
    const statusLabel = cleanSvgText(
      isLive ? `LIVE ${m?.liveMinute || ''} • SCORE ${m?.homeScore ?? 0}:${m?.awayScore ?? 0}` : `KICKOFF ${m?.startTimeLabel || m?.kickoff || 'TODAY'}`,
      36
    );
    const odds1x2: Array<{ shortLabel?: string; odds?: number }> = Array.isArray(m?.markets?.['1X2'])
      ? m.markets['1X2']
      : [];
    const o1 = odds1x2[0]?.odds ? Number(odds1x2[0].odds).toFixed(2) : '2.10';
    const ox = odds1x2[1]?.odds ? Number(odds1x2[1].odds).toFixed(2) : '3.30';
    const o2 = odds1x2[2]?.odds ? Number(odds1x2[2].odds).toFixed(2) : '3.40';
    const watermark = buildWatermarkOverlaySvg({
      siteName: params.siteName,
      hostLabel: params.hostLabel,
      badgeLabel: isLive ? 'LIVE IN-PLAY' : 'MATCH ODDS',
      hasBrandLogo: Boolean(badgeLogoBuf),
      accentColor: isLive ? '#EF4444' : '#10B981',
    });

    const svg = Buffer.from(`
      <svg width="1200" height="630" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="pitch" cx="50%" cy="45%" r="65%">
            <stop offset="0%" stop-color="#10B981" stop-opacity="0.18" />
            <stop offset="100%" stop-color="#0B111B" stop-opacity="0" />
          </radialGradient>
        </defs>
        <rect x="0" y="0" width="1200" height="630" fill="#0B111B" />
        <rect x="0" y="0" width="1200" height="630" fill="url(#pitch)" />
        <rect x="44" y="142" width="1112" height="390" rx="26" fill="#111A2A" stroke="#1E293B" stroke-width="2" />
        <text x="600" y="192" text-anchor="middle" fill="#94A3B8" font-size="20" font-weight="700" font-family="DejaVu Sans, Arial, sans-serif">${league}</text>
        <rect x="430" y="212" width="340" height="36" rx="18" fill="${isLive ? '#EF4444' : '#10B981'}" fill-opacity="0.18" />
        <text x="600" y="236" text-anchor="middle" fill="${isLive ? '#FCA5A5' : '#6EE7B7'}" font-size="16" font-weight="800" font-family="DejaVu Sans, Arial, sans-serif">${statusLabel}</text>
        <text x="340" y="328" text-anchor="middle" fill="#FFFFFF" font-size="38" font-weight="900" font-family="DejaVu Sans, Arial, sans-serif">${home}</text>
        <text x="600" y="330" text-anchor="middle" fill="${isLive ? '#FBBF24' : '#64748B'}" font-size="36" font-weight="900" font-family="DejaVu Sans Mono, Arial, sans-serif">${isLive ? `${m?.homeScore ?? 0} : ${m?.awayScore ?? 0}` : 'VS'}</text>
        <text x="860" y="328" text-anchor="middle" fill="#FFFFFF" font-size="38" font-weight="900" font-family="DejaVu Sans, Arial, sans-serif">${away}</text>
        <rect x="140" y="402" width="280" height="84" rx="16" fill="#172336" stroke="#334155" />
        <text x="280" y="434" text-anchor="middle" fill="#94A3B8" font-size="16" font-weight="700" font-family="DejaVu Sans, Arial, sans-serif">HOME (1)</text>
        <text x="280" y="470" text-anchor="middle" fill="#34D399" font-size="30" font-weight="900" font-family="DejaVu Sans Mono, Arial, sans-serif">${o1}</text>
        <rect x="460" y="402" width="280" height="84" rx="16" fill="#172336" stroke="#334155" />
        <text x="600" y="434" text-anchor="middle" fill="#94A3B8" font-size="16" font-weight="700" font-family="DejaVu Sans, Arial, sans-serif">DRAW (X)</text>
        <text x="600" y="470" text-anchor="middle" fill="#34D399" font-size="30" font-weight="900" font-family="DejaVu Sans Mono, Arial, sans-serif">${ox}</text>
        <rect x="780" y="402" width="280" height="84" rx="16" fill="#172336" stroke="#334155" />
        <text x="920" y="434" text-anchor="middle" fill="#94A3B8" font-size="16" font-weight="700" font-family="DejaVu Sans, Arial, sans-serif">AWAY (2)</text>
        <text x="920" y="470" text-anchor="middle" fill="#34D399" font-size="30" font-weight="900" font-family="DejaVu Sans Mono, Arial, sans-serif">${o2}</text>
        ${watermark}
      </svg>
    `);

    type SharpCompositeLayer = Parameters<ReturnType<typeof sharp>['composite']>[0][number];
    const layers: SharpCompositeLayer[] = [{ input: svg, top: 0, left: 0 }];
    if (badgeLogoBuf) {
      layers.push({ input: badgeLogoBuf, top: 42, left: 52 });
    }
    return await sharp({
      create: { width: 1200, height: 630, channels: 3, background: { r: 11, g: 17, b: 27 } },
    })
      .composite(layers)
      .jpeg({ quality: 86, mozjpeg: true })
      .toBuffer();
  }

  function pickHomeHeroVisual(): { url: string; centerLogoBackdrop: boolean } {
    const activeSlideImg = siteConfig.slides.find(
      (s) => s.active && s.imageUrl && inferMediaType(s.imageUrl, s.mediaType) === 'image'
    )?.imageUrl;
    if (activeSlideImg) return { url: activeSlideImg, centerLogoBackdrop: false };
    const activeAdvertImg = siteConfig.adverts.find(
      (a) => a.active && a.imageUrl && inferMediaType(a.imageUrl, a.mediaType) === 'image'
    )?.imageUrl;
    if (activeAdvertImg) return { url: activeAdvertImg, centerLogoBackdrop: false };
    if (siteConfig.megaJackpotBgUrl && siteConfig.megaJackpotBgType !== 'video') {
      return { url: siteConfig.megaJackpotBgUrl, centerLogoBackdrop: false };
    }
    if (siteConfig.appLogoUrl || siteConfig.logoUrl) {
      return {
        url: siteConfig.appLogoUrl || siteConfig.logoUrl,
        centerLogoBackdrop: true,
      };
    }
    return {
      url: DEFAULT_SERVER_LOGO_URL,
      centerLogoBackdrop: true,
    };
  }

  app.get('/api/og-image.jpg', async (req, res) => {
    await syncSiteConfigFromFirestore().catch(() => {});
    const hostLabel = resolveHostLabel(req);
    const siteName = siteConfig.siteName || 'SwariBet';
    const posterId = typeof req.query.poster === 'string' ? req.query.poster.trim() : '';
    const slipCode = typeof req.query.slip === 'string' ? req.query.slip.trim().toUpperCase() : '';
    const matchId = typeof req.query.match === 'string' ? req.query.match.trim() : '';
    const gameSlug = typeof req.query.game === 'string' ? req.query.game.trim() : '';
    const refCode = typeof req.query.ref === 'string' ? req.query.ref.trim().toUpperCase() : '';
    const kind = typeof req.query.kind === 'string' ? req.query.kind.trim().toLowerCase() : 'home';

    try {
      let jpegBuffer: Buffer | null = null;

      if (posterId) {
        const slide = siteConfig.slides.find((s) => s.id === posterId);
        const advert = siteConfig.adverts.find((a) => a.id === posterId);
        const flash = siteConfig.flashAdverts.find((f) => f.id === posterId);
        const found = slide || advert || flash;
        if (found) {
          const isImg = found.imageUrl && inferMediaType(found.imageUrl, found.mediaType) === 'image';
          const fallbackHero = pickHomeHeroVisual();
          jpegBuffer = await renderPhotoBannerOg({
            bgImageUrl: isImg ? found.imageUrl : fallbackHero.url,
            centerLogoBackdrop: !isImg && fallbackHero.centerLogoBackdrop,
            siteName,
            hostLabel,
            badgeLabel:
              ('badge' in found && found.badge) ||
              ('kicker' in found && found.kicker) ||
              'PROMO POSTER',
            title: found.title,
            subtitle:
              ('subtitle' in found && found.subtitle) ||
              ('message' in found && found.message) ||
              `Tap to claim on ${siteName}`,
            ctaLabel: found.ctaLabel || 'Open Promo',
            accentColor: '#F59E0B',
          });
        }
      }

      if (!jpegBuffer && slipCode) {
        let slip = sharedSlips.get(slipCode);
        if (!slip && /^SW[A-Z0-9]{4,8}$/.test(slipCode)) {
          const remoteSlip = await fetchFirestorePublicDoc(`sharedSlips/${slipCode}`).catch(() => null);
          if (remoteSlip && Array.isArray(remoteSlip.selections)) {
            slip = {
              code: slipCode,
              stake: Number(remoteSlip.stake) || 100,
              selections: remoteSlip.selections as SharedSlipRecord['selections'],
              createdAt: Date.now(),
            };
            sharedSlips.set(slipCode, slip);
          }
        }
        if (slip && slip.selections.length > 0) {
          jpegBuffer = await renderSlipOg({ siteName, hostLabel, slip });
        }
      }

      if (!jpegBuffer && matchId) {
        let foundMatch: any = fixtureByIdIndex.get(matchId)?.item;
        if (!foundMatch) {
          const cached = cache.get('sportscore_all_matches_v4') as CachedEntry<{ matches: any[] }> | undefined;
          foundMatch = cached?.data?.matches?.find((m) => m.id === matchId);
        }
        if (!foundMatch) {
          const resolved = await resolveFixtureById(matchId).catch(() => null);
          if (resolved?.ok && resolved.match) {
            foundMatch = resolved.match;
          }
        }
        if (foundMatch) {
          jpegBuffer = await renderMatchOg({ siteName, hostLabel, match: foundMatch });
        }
      }

      if (!jpegBuffer && gameSlug) {
        const game = resolveCasinoGameForShare(gameSlug);
        const gameImg =
          (game && siteConfig.casinoGameImages?.[game.id]) ||
          siteConfig.casinoGameImages?.[gameSlug] ||
          game?.imageUrl ||
          '/src/assets/images/game_aviator_plane_1797438525048.jpg';
        jpegBuffer = await renderPhotoBannerOg({
          bgImageUrl: gameImg,
          siteName,
          hostLabel,
          badgeLabel: game ? `${game.provider.toUpperCase()} • ${game.rtp}` : 'CASINO GAME',
          title: game ? `${game.title} — Instant Play` : `${gameSlug.replace(/-/g, ' ').toUpperCase()}`,
          subtitle: game?.tagline || `Play live multipliers & instant payouts on ${siteName}`,
          ctaLabel: `Play ${game?.title || 'Now'}`,
          accentColor: '#10B981',
        });
      }

      if (!jpegBuffer && kind === 'jackpot') {
        const jpBg =
          (siteConfig.megaJackpotBgType === 'image' && siteConfig.megaJackpotBgUrl) ||
          '/src/assets/images/casino_wolf_gold_1797534809009.jpg';
        jpegBuffer = await renderPhotoBannerOg({
          bgImageUrl: jpBg,
          siteName,
          hostLabel,
          badgeLabel: 'MEGA JACKPOT',
          title: `Win Up to KES ${Number(siteConfig.megaJackpotPrize || 50_000_000).toLocaleString('en-KE')}`,
          subtitle: `Predict 13 Mega Jackpot or 9 Daily Jackpot games with instant M-Pesa payouts`,
          ctaLabel: 'Play Jackpot',
          accentColor: '#F59E0B',
        });
      }

      if (!jpegBuffer && refCode) {
        const hero = pickHomeHeroVisual();
        jpegBuffer = await renderPhotoBannerOg({
          bgImageUrl: hero.url,
          centerLogoBackdrop: hero.centerLogoBackdrop,
          siteName,
          hostLabel,
          badgeLabel: `INVITE • ${refCode}`,
          title: `Claim KES 10 Referral Bonus`,
          subtitle: `Join ${siteName} today with invite code ${refCode} and get instant KES 10 each`,
          ctaLabel: 'Claim KES 10 Bonus',
          accentColor: '#10B981',
        });
      }

      if (!jpegBuffer) {
        const hero = pickHomeHeroVisual();
        const isLive = kind === 'live';
        const isVirtuals = kind === 'virtuals';
        const isCasino = kind === 'casino';
        const bgUrl =
          isVirtuals && siteConfig.virtualsBgType !== 'video' && siteConfig.virtualsBgUrl
            ? siteConfig.virtualsBgUrl
            : isCasino && siteConfig.casinoBgType !== 'video' && siteConfig.casinoBgUrl
              ? siteConfig.casinoBgUrl
              : hero.url;
        jpegBuffer = await renderPhotoBannerOg({
          bgImageUrl: bgUrl,
          centerLogoBackdrop: bgUrl === hero.url && hero.centerLogoBackdrop,
          siteName,
          hostLabel,
          badgeLabel: isLive
            ? 'LIVE IN-PLAY ODDS'
            : isVirtuals
              ? '24/7 VIRTUALS'
              : isCasino
                ? 'CRASH & CASINO'
                : 'SPORTS & CASINO',
          title: `${siteName} — Sports, Live Odds & Aviator`,
          subtitle: `Fast M-PESA & global deposits, instant payouts, Mega Jackpots and live in-play betting`,
          ctaLabel: `Open ${hostLabel}`,
          accentColor: '#10B981',
        });
      }

      res.setHeader('Content-Type', 'image/jpeg');
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
      res.status(200).send(jpegBuffer);
    } catch {
      const fallback = await sharp({
        create: { width: 1200, height: 630, channels: 3, background: { r: 11, g: 17, b: 27 } },
      })
        .jpeg({ quality: 80 })
        .toBuffer();
      res.setHeader('Content-Type', 'image/jpeg');
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.status(200).send(fallback);
    }
  });

  async function injectDynamicMetaTags(html: string, req: express.Request): Promise<string> {
    await syncSiteConfigFromFirestore(true).catch(() => {});
    const origin = resolveCanonicalOrigin(req);
    const hostLabel = resolveHostLabel(req);
    const siteName = siteConfig.siteName || 'SWARIBET';
    const ogVersion = siteConfig.updatedAtIso ? Date.parse(siteConfig.updatedAtIso) || Date.now() : Date.now();

    let title = `${siteName} (Swari Bet) — Kenya Sports Betting, Live Scores, Casino & Aviator`;
    let description =
      'SWARIBET (SWARI BET) — Kenya sports betting, football odds, live scores, Aviator crash game, jackpots and casino games with M-Pesa deposits.';
    let ogParams = `kind=home`;

    const posterId = typeof req.query.poster === 'string' ? req.query.poster.trim() : '';
    const slipCode =
      typeof req.query.slip === 'string' ? req.query.slip.trim().toUpperCase() : '';
    const refCode =
      typeof req.query.ref === 'string' ? req.query.ref.trim().toUpperCase() : '';
    const reqPath = req.path || '/';

    if (posterId) {
      const slide = siteConfig.slides.find((s) => s.id === posterId);
      const advert = siteConfig.adverts.find((a) => a.id === posterId);
      const flash = siteConfig.flashAdverts.find((f) => f.id === posterId);
      const found = slide || advert || flash;
      if (found) {
        title = `${found.title} — ${siteName}`;
        description =
          ('subtitle' in found && found.subtitle) ||
          ('message' in found && found.message) ||
          description;
      }
      ogParams = `poster=${encodeURIComponent(posterId)}`;
    } else if (slipCode) {
      let slip = sharedSlips.get(slipCode);
      if (!slip && /^SW[A-Z0-9]{4,8}$/.test(slipCode)) {
        const remoteSlip = await fetchFirestorePublicDoc(`sharedSlips/${slipCode}`).catch(() => null);
        if (remoteSlip && Array.isArray(remoteSlip.selections)) {
          const loadedSlip: SharedSlipRecord = {
            code: slipCode,
            stake: Number(remoteSlip.stake) || 100,
            selections: remoteSlip.selections as SharedSlipRecord['selections'],
            createdAt: Date.now(),
          };
          slip = loadedSlip;
          sharedSlips.set(slipCode, loadedSlip);
        }
      }
      if (slip && slip.selections.length > 0) {
        const totalOdds = slip.selections.reduce((acc, s) => acc * (s.odds || 1), 1).toFixed(2);
        const legPreview = slip.selections
          .slice(0, 2)
          .map((s) => `${s.matchLabel} (${s.pickLabel})`)
          .join(' · ');
        title = `${siteName} Shared Bet Slip ${slip.code} — ${slip.selections.length} Games @ ${totalOdds}x`;
        description = `Stake KES ${slip.stake.toLocaleString()} · Tap to load and place: ${legPreview}`;
      }
      ogParams = `slip=${encodeURIComponent(slipCode)}`;
    } else if (refCode) {
      title = `Claim KES 10 Bonus on ${siteName}`;
      description = `Join ${siteName} on swaribet.shop using invite code ${refCode}.`;
      ogParams = `ref=${encodeURIComponent(refCode)}`;
    } else if (reqPath.startsWith('/match/')) {
      const matchId = decodeURIComponent(reqPath.slice('/match/'.length)).trim();
      try {
        let foundMatch: any = fixtureByIdIndex.get(matchId)?.item;
        if (!foundMatch) {
          const resolved = await resolveFixtureById(matchId).catch(() => null);
          if (resolved?.ok && resolved.match) foundMatch = resolved.match;
        }
        if (foundMatch) {
          const scoreLabel =
            foundMatch.isLive || foundMatch.isFinished
              ? ` (${foundMatch.homeScore ?? 0}-${foundMatch.awayScore ?? 0})`
              : '';
          const statusLabel = foundMatch.isFinished
            ? `Final ${foundMatch.homeScore ?? 0}-${foundMatch.awayScore ?? 0} (${foundMatch.statusText || foundMatch.liveMinute || 'FT'})`
            : foundMatch.isLive
            ? `LIVE ${foundMatch.liveMinute || ''}`
            : `Kickoff ${foundMatch.startTimeLabel || foundMatch.kickoff}`;
          title = `${foundMatch.homeTeam} vs ${foundMatch.awayTeam}${scoreLabel} — ${foundMatch.league} | ${siteName}`;
          description = `${foundMatch.homeTeam} vs ${foundMatch.awayTeam} in ${foundMatch.league} · ${statusLabel} · Match stats, lineups and markets on ${siteName}.`;
        }
      } catch {
        // Ignore match cache miss
      }
      ogParams = `match=${encodeURIComponent(matchId)}`;
    } else if (reqPath === '/aviator' || reqPath.startsWith('/casino/play/')) {
      const slug = reqPath === '/aviator' ? 'aviator' : reqPath.split('/').filter(Boolean).pop() || 'aviator';
      const game = resolveCasinoGameForShare(slug);
      const pretty = game?.title || slug.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
      title =
        slug === 'aviator'
          ? `SWARIBET Aviator — Play Crash Game & Instant Cashout | Swari Bet`
          : `${pretty} — Play at ${siteName} Casino Kenya`;
      description = game?.tagline || `Play ${pretty} on ${siteName} with instant M-Pesa payouts and live multipliers.`;
      ogParams = `game=${encodeURIComponent(slug)}`;
    } else if (reqPath === '/sports') {
      title = `SWARIBET Sports Betting — Football Odds & Fixtures Kenya`;
      description = `Bet on football, basketball, tennis, rugby and live matches on ${siteName} Kenya Sports Betting.`;
      ogParams = `kind=home`;
    } else if (reqPath === '/jackpot' || reqPath === '/jackpots') {
      title = `${siteName} Mega Jackpot — Win Up to KES ${Number(siteConfig.megaJackpotPrize || 50_000_000).toLocaleString('en-KE')}`;
      description = `Predict all 13 weekend fixtures for KES ${Number(siteConfig.megaJackpotStake || 99).toLocaleString('en-KE')} or 9 Daily Jackpot games for KES ${Number(siteConfig.dailyJackpotStake || 50).toLocaleString('en-KE')} on ${siteName}.`;
      ogParams = `kind=jackpot`;
    } else if (reqPath === '/live') {
      title = `SWARIBET Live Scores & In-Play Betting Odds | Swari Bet`;
      description = `Follow SWARIBET Live Scores, real-time football match trackers, and in-play odds across Soccer, Basketball, Tennis & Cricket.`;
      ogParams = `kind=live`;
    } else if (reqPath === '/login') {
      title = `SWARIBET Login — Sign In to Your Swari Bet Account`;
      description = `Log in to your ${siteName} account to bet live, play Aviator, manage your wallet, and withdraw via M-Pesa.`;
      ogParams = `kind=home`;
    } else if (reqPath === '/register') {
      title = `Register on SWARIBET — Create Your Swari Bet Kenya Account`;
      description = `Create your ${siteName} account for Kenya sports betting, football odds, Aviator crash games, jackpots, and M-Pesa payouts.`;
      ogParams = `kind=home`;
    } else if (reqPath === '/virtual' || reqPath === '/virtuals') {
      title = `${siteName} Virtual Sports — Instant Virtual Football`;
      description = `Play 24/7 Virtual Football & League matches with instant settlements on ${siteName}.`;
      ogParams = `kind=virtuals`;
    } else if (reqPath === '/casino') {
      title = `SWARIBET Casino — Slots, Aviator, Crash & Table Games`;
      description = `Play Aviator, JetX, Spaceman, Fruit Slots, Roulette & Blackjack on ${siteName} with instant M-Pesa payouts.`;
      ogParams = `kind=casino`;
    } else if (reqPath === '/sitemap' || reqPath === '/site-map') {
      title = `${siteName} Sitemap — Sports Betting, Football, Live Scores & Casino`;
      description = `Browse all ${siteName} public pages on ${hostLabel} including live scores, football leagues, Aviator, jackpots, and casino games.`;
      ogParams = `kind=home`;
    }

    const absImage = `${origin}/api/og-image.jpg?${ogParams}&v=${ogVersion}`;
    const cleanPath = reqPath.startsWith('/') ? reqPath : `/${reqPath}`;
    const absCanonical = `${origin}${cleanPath}`;
    const absUrl = absCanonical;
    const isPrivateRoute =
      /^\/(admin|mybets|profile|messages)(?:\/|$)/i.test(cleanPath) || Boolean(slipCode);
    const robotsValue = isPrivateRoute
      ? 'noindex, nofollow'
      : 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';
    const safeTitle = escapeHtmlAttr(title);
    const safeDesc = escapeHtmlAttr(description);
    const safeImg = escapeHtmlAttr(absImage);
    const safeSiteName = escapeHtmlAttr(siteName);
    const safeCanonical = escapeHtmlAttr(absCanonical);
    const safeUrl = escapeHtmlAttr(absUrl);
    const canonicalBrandLogoUrl = `${origin}${DEFAULT_SERVER_LOGO_URL}`;
    const rawSiteLogo = siteConfig.logoUrl || siteConfig.appLogoUrl || DEFAULT_SERVER_LOGO_URL;
    const orgLogoUrl = /^https?:\/\//i.test(rawSiteLogo)
      ? rawSiteLogo
      : `${origin}${rawSiteLogo.startsWith('/') ? rawSiteLogo : `/${rawSiteLogo}`}`;
    const safeOrgLogo = escapeHtmlAttr(canonicalBrandLogoUrl);

    const dynamicJsonLd = JSON.stringify({
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'WebSite',
          '@id': `${origin}/#website`,
          url: `${origin}/`,
          name: siteName,
          alternateName: ['SWARI BET', 'SWARI', 'SwariBet', 'Swari Bet', 'SWARIBET Kenya'],
          description,
          inLanguage: 'en',
          image: [
            canonicalBrandLogoUrl,
            orgLogoUrl,
            `${origin}/favicon-192x192.png`,
            `${origin}/logo-512x512.png`,
          ],
          potentialAction: {
            '@type': 'SearchAction',
            target: `${origin}/?q={search_term_string}`,
            'query-input': 'required name=search_term_string',
          },
        },
        {
          '@type': 'Organization',
          '@id': `${origin}/#organization`,
          name: siteName,
          alternateName: ['SWARI BET', 'SWARI', 'SwariBet', 'Swari Bet'],
          url: `${origin}/`,
          logo: {
            '@type': 'ImageObject',
            url: `${origin}/favicon-192x192.png`,
            width: 192,
            height: 192,
          },
          image: [
            canonicalBrandLogoUrl,
            `${origin}/logo-512x512.png`,
          ],
          areaServed: 'Kenya',
          description: `${siteName} Kenya sports betting platform offering football odds, live scores, Aviator crash game, jackpots and casino games.`,
        },
        {
          '@type': 'BreadcrumbList',
          '@id': `${origin}/#breadcrumbs`,
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'SWARIBET Home', item: `${origin}/` },
            ...(cleanPath !== '/'
              ? [{ '@type': 'ListItem', position: 2, name: title, item: absCanonical }]
              : []),
          ],
        },
        {
          '@type': 'WebApplication',
          '@id': `${origin}/#webapp`,
          name: siteName,
          alternateName: ['SWARI BET', 'SWARI', 'SwariBet'],
          url: absCanonical,
          applicationCategory: 'SportsApplication',
          operatingSystem: 'All',
          browserRequirements: 'Requires JavaScript',
          description,
        },
        {
          '@type': 'FAQPage',
          mainEntity: [
            {
              '@type': 'Question',
              name: 'What sports and games are available on SWARIBET (SWARI BET)?',
              acceptedAnswer: {
                '@type': 'Answer',
                text: 'SWARIBET offers live and pre-match betting across football, basketball, tennis, rugby, cricket, and 10+ sports alongside Live Scores, SWARIBET Aviator, Daily and Mega Jackpots, virtual sports, slots, and live casino tables.',
              },
            },
            {
              '@type': 'Question',
              name: 'How do deposits and withdrawals work on SWARIBET Kenya?',
              acceptedAnswer: {
                '@type': 'Answer',
                text: 'Sign in to SWARIBET Login and open your wallet to deposit or withdraw via M-Pesa, Airtel Money, or supported mobile money channels. Verified deposits update your balance automatically.',
              },
            },
            {
              '@type': 'Question',
              name: 'Where can I check SWARIBET Live Scores and play SWARIBET Aviator?',
              acceptedAnswer: {
                '@type': 'Answer',
                text: 'Open https://swaribet.shop/live for real-time SWARIBET Live Scores and in-play football odds, or visit https://swaribet.shop/aviator for live crash rounds and instant cashout.',
              },
            },
          ],
        },
      ],
    }).replace(/</g, '\\u003c');

    let out = html
      .replace(
        /<meta\s+name="apple-mobile-web-app-title"\s+content="[^"]*"\s*\/>/i,
        `<meta name="apple-mobile-web-app-title" content="${safeSiteName}" />`
      )
      .replace(
        /<meta\s+name="application-name"\s+content="[^"]*"\s*\/>/i,
        `<meta name="application-name" content="${safeSiteName}" />`
      )
      .replace(
        /<meta\s+name="robots"\s+content="[^"]*"\s*\/>/i,
        `<meta name="robots" content="${robotsValue}" />`
      )
      .replace(
        /<meta\s+name="googlebot"\s+content="[^"]*"\s*\/>/i,
        `<meta name="googlebot" content="${robotsValue}" />`
      )
      .replace(
        /<meta\s+property="og:logo"\s+content="[^"]*"\s*\/>/i,
        `<meta property="og:logo" content="${safeOrgLogo}" />`
      )
      .replace(
        /<!--\s*swaribet-canonical\s*-->|<link\s+rel="canonical"\s+href="[^"]*"\s*\/>/i,
        `<link rel="canonical" href="${safeCanonical}" />`
      )
      .replace(
        /<link\s+rel="manifest"\s+href="\/manifest\.webmanifest[^"]*"\s*\/>/i,
        `<link rel="manifest" href="/manifest.webmanifest?v=${ogVersion}" />`
      )
      .replace(
        /<script\s+id="swaribet-jsonld"\s+type="application\/ld\+json">[\s\S]*?<\/script>/i,
        `<script id="swaribet-jsonld" type="application/ld+json">${dynamicJsonLd}</script>`
      );

    return out
      .replace(/<title>[^<]*<\/title>/i, `<title>${safeTitle}</title>`)
      .replace(
        /<meta\s+name="description"\s+content="[^"]*"\s*\/>/i,
        `<meta name="description" content="${safeDesc}" />`
      )
      .replace(
        /<meta\s+property="og:site_name"\s+content="[^"]*"\s*\/>/i,
        `<meta property="og:site_name" content="${safeSiteName}" />`
      )
      .replace(
        /<meta\s+property="og:title"\s+content="[^"]*"\s*\/>/i,
        `<meta property="og:title" content="${safeTitle}" />`
      )
      .replace(
        /<meta\s+property="og:description"\s+content="[^"]*"\s*\/>/i,
        `<meta property="og:description" content="${safeDesc}" />`
      )
      .replace(
        /<meta\s+property="og:url"\s+content="[^"]*"\s*\/>/i,
        `<meta property="og:url" content="${safeUrl}" />`
      )
      .replace(
        /<meta\s+property="og:image"\s+content="[^"]*"\s*\/>/i,
        `<meta property="og:image" content="${safeImg}" />`
      )
      .replace(
        /<meta\s+property="og:image:secure_url"\s+content="[^"]*"\s*\/>/i,
        `<meta property="og:image:secure_url" content="${safeImg}" />`
      )
      .replace(
        /<meta\s+property="og:image:alt"\s+content="[^"]*"\s*\/>/i,
        `<meta property="og:image:alt" content="${safeTitle}" />`
      )
      .replace(
        /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/>/i,
        `<meta name="twitter:title" content="${safeTitle}" />`
      )
      .replace(
        /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/>/i,
        `<meta name="twitter:description" content="${safeDesc}" />`
      )
      .replace(
        /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/>/i,
        `<meta name="twitter:image" content="${safeImg}" />`
      );
  }

  // Dedicated Google-compliant binary ICO route with explicit Content-Type & public cache headers
  app.get('/favicon.ico', (_req, res) => {
    const icoPath = path.resolve(__dirname, 'public', 'favicon.ico');
    if (fs.existsSync(icoPath)) {
      res.setHeader('Content-Type', 'image/x-icon');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.sendFile(icoPath);
      return;
    }
    res.status(404).end();
  });

  // Google AdSense ads.txt verification file
  app.get('/ads.txt', (_req, res) => {
    res
      .status(200)
      .set({
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'public, max-age=3600',
      })
      .send('google.com, pub-7581108995297209, DIRECT, f08c47fec0942fa0\n');
  });

  const SITEMAP_SPORTS_GALLERY = [
    { path: '/images/ai/swari_3d_football_live.jpg', title: 'SwariBet Live Sportsbook — Global Football & In-Play Odds', caption: 'Real-time odds across 13 worldwide sports on www.swaribet.shop & swari.shop' },
    { path: '/images/ai/auth_stadium_athlete_1797940756376.jpg', title: 'SwariBet Worldwide Stadium Matchday', caption: 'International soccer, basketball, tennis & championship odds' },
    { path: '/images/ai/stadium_banner_turf_1797940759122.jpg', title: 'SwariBet Floodlit Pitch — Global Sports Betting', caption: 'Live match centers, fast cashout, and instant payouts' },
    { path: '/images/ai/swari_3d_mega_jackpot.jpg', title: 'SwariBet Mega Jackpot & Daily Jackpot Pools', caption: 'Predict 13 Mega Jackpot or 9 Daily Jackpot fixtures' },
    { path: '/images/ai/slide_virtual_football_3d_1797796340366.jpg', title: 'SwariBet 3D Virtual Football Leagues', caption: 'Non-stop 24/7 virtual sports action and instant results' },
    { path: '/images/ai/casino_footballx_match_1797534789865.jpg', title: 'Football X & Global Soccer Betting', caption: 'Soccer crash multipliers and worldwide football markets' },
    { path: '/images/ai/casino_cricketx_sixer_1797534790204.jpg', title: 'International Cricket & T20 Odds', caption: 'Live IPL, ICC World Cup, and Test cricket markets' },
    { path: '/images/ai/casino_virtual_worldcup_1797534848771.jpg', title: 'Virtual World Cup & Championship Odds', caption: 'Instant virtual tournaments available globally' },
    { path: '/images/ai/casino_turbo_league_1797534850523.jpg', title: 'Turbo League Fast Football Matches', caption: 'Rapid league betting with instant payouts' },
    { path: '/images/ai/realistic_balloon_stadium_1797449869000.jpg', title: 'SwariBet Stadium & Live Arena Games', caption: 'Play sports and instant arena games worldwide' },
  ];

  const SITEMAP_CASINO_GALLERY = [
    { path: '/images/ai/swari_3d_spins_tournament.jpg', title: 'SwariBet Daily Spins Frenzy Casino Tournament', caption: 'Worldwide slot leaderboards, multipliers, and instant payouts' },
    { path: '/images/ai/swari_3d_aviator_crash.jpg', title: 'Aviator Crash Game — Up to 30,000x Multiplier', caption: 'Live chat, rain free bets, and dual cashout on www.swaribet.shop & swari.shop' },
    { path: '/images/ai/swari_3d_casino_vip.jpg', title: 'SwariBet VIP Live Casino — Roulette & Blackjack', caption: 'High-limit VIP casino studios open worldwide 24/7' },
    { path: '/images/ai/aviator_spribe_hero_1797762729836.jpg', title: 'Official Aviator Spribe Crash Arena', caption: 'Real-time provably fair crash game on SwariBet' },
    { path: '/images/ai/gates_olympus_throne_1797762731362.jpg', title: 'Gates of Olympus 1000 Slot', caption: 'Tumbling reels and 500x multiplier bombs on SwariBet Casino' },
    { path: '/images/ai/sweet_bonanza_realm_1797762731755.jpg', title: 'Sweet Bonanza Global Slots', caption: 'Cascading sugar wins and free spin multipliers' },
    { path: '/images/ai/roulette_vip_studio_1797762734144.jpg', title: 'Lightning & VIP Roulette Studio', caption: 'European & Lightning roulette tables with 500x multipliers' },
    { path: '/images/ai/spaceman_orbit_stage_1797762732560.jpg', title: 'Spaceman Crash Casino', caption: '50% cashout and orbital multiplier thrills on SwariBet' },
    { path: '/images/ai/jetx_smartsoft_stage_1797762730120.jpg', title: 'JetX Supersonic Crash Game', caption: 'Launch and eject before explosion for instant winnings' },
  ];

  function resolveAbsoluteAssetUrl(baseHost: string, rawPath?: string): string {
    const clean = String(rawPath || '').trim();
    if (!clean) return `${baseHost}${DEFAULT_SERVER_LOGO_URL}`;
    if (/^https?:\/\//i.test(clean)) return clean;
    if (clean.startsWith('data:')) return `${baseHost}${DEFAULT_SERVER_LOGO_URL}`;
    return `${baseHost}${clean.startsWith('/') ? clean : `/${clean}`}`;
  }

  function escapeXml(s: string): string {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function escapeHtml(s: string): string {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  type SitemapImageItem = { loc: string; title: string; caption?: string };
  type SitemapEntry = {
    loc: string;
    pathSuffix: string;
    changefreq: string;
    priority: string;
    images: SitemapImageItem[];
    alternates?: Array<{ hreflang: string; href: string }>;
    label?: string;
    group?: 'core' | 'sports' | 'leagues' | 'countries' | 'casino' | 'matches' | 'promos';
  };

  function getSitemapDomains(_reqOrigin?: string): string[] {
    return [CANONICAL_SITE_ORIGIN];
  }

  function buildLogoImageItem(host: string, contextTitle?: string): SitemapImageItem {
    const siteName = siteConfig.siteName || 'SwariBet';
    return {
      loc: resolveAbsoluteAssetUrl(host, DEFAULT_SERVER_LOGO_URL),
      title: contextTitle ? `${siteName} Official Logo — ${contextTitle}` : `${siteName} Official Logo`,
      caption: `${siteName} (${host.replace(/^https?:\/\//, '')}) — Play • Bet • Win Big!`,
    };
  }

  function buildPathCatalogForHost(
    host: string,
    filterSection?: 'all' | 'sports' | 'casino'
  ): SitemapEntry[] {
    const siteName = siteConfig.siteName || 'SwariBet';
    const hostShort = host.replace(/^https?:\/\//, '');
    const entries: SitemapEntry[] = [];
    const seen = new Set<string>();

    const addEntry = (
      pathSuffix: string,
      changefreq: string,
      priority: string,
      extraImages: SitemapImageItem[],
      label: string,
      group: SitemapEntry['group']
    ) => {
      const normalizedSuffix = pathSuffix.startsWith('/') ? pathSuffix : `/${pathSuffix}`;
      const loc = `${host}${normalizedSuffix}`;
      if (seen.has(loc)) return;
      seen.add(loc);
      const dedupImgs: SitemapImageItem[] = [];
      const seenImg = new Set<string>();
      const allImgs = [
        buildLogoImageItem(host, label),
        ...extraImages,
      ];
      for (const im of allImgs) {
        if (!im.loc || seenImg.has(im.loc)) continue;
        seenImg.add(im.loc);
        dedupImgs.push(im);
      }
      entries.push({
        loc,
        pathSuffix: normalizedSuffix,
        changefreq,
        priority,
        images: dedupImgs,
        label,
        group,
      });
    };

    const sportBanner = (idx: number): SitemapImageItem => {
      const item = SITEMAP_SPORTS_GALLERY[idx % SITEMAP_SPORTS_GALLERY.length];
      return {
        loc: resolveAbsoluteAssetUrl(host, item.path),
        title: item.title,
        caption: item.caption,
      };
    };

    const casinoBanner = (idx: number): SitemapImageItem => {
      const item = SITEMAP_CASINO_GALLERY[idx % SITEMAP_CASINO_GALLERY.length];
      return {
        loc: resolveAbsoluteAssetUrl(host, item.path),
        title: item.title,
        caption: item.caption,
      };
    };

    const includeSports = !filterSection || filterSection === 'all' || filterSection === 'sports';
    const includeCasino = !filterSection || filterSection === 'all' || filterSection === 'casino';

    // Home & Core Pages (strictly same-origin, excluding /sitemap, /login, and /register)
    if (!filterSection || filterSection === 'all') {
      addEntry(
        '/',
        'hourly',
        '1.0',
        [
          { loc: resolveAbsoluteAssetUrl(host, '/logo-512x512.png'), title: `${siteName} Icon Badge — ${hostShort}` },
          ...SITEMAP_SPORTS_GALLERY.slice(0, 4).map((g) => ({
            loc: resolveAbsoluteAssetUrl(host, g.path),
            title: g.title,
            caption: g.caption,
          })),
          ...SITEMAP_CASINO_GALLERY.slice(0, 4).map((g) => ({
            loc: resolveAbsoluteAssetUrl(host, g.path),
            title: g.title,
            caption: g.caption,
          })),
          { loc: `${host}/api/og-image.jpg?kind=home`, title: `${siteName} Official Worldwide Card (${hostShort})` },
        ],
        `${siteName} Home (${hostShort})`,
        'core'
      );
    }

    if (includeSports) {
      addEntry('/live', 'always', '0.96', [sportBanner(0), sportBanner(1), sportBanner(2), { loc: `${host}/api/og-image.jpg?kind=live`, title: `${siteName} Live Betting` }], 'Live In-Play Betting', 'sports');
      addEntry('/sports', 'hourly', '0.94', [sportBanner(0), sportBanner(1), sportBanner(5), sportBanner(6)], 'Global Sportsbook', 'sports');
      addEntry('/jackpot', 'daily', '0.93', [sportBanner(3), { loc: resolveAbsoluteAssetUrl(host, siteConfig.megaJackpotBgUrl || '/images/ai/swari_3d_mega_jackpot.jpg'), title: `${siteName} Mega Jackpot` }, { loc: `${host}/api/og-image.jpg?kind=jackpot`, title: `${siteName} Mega Jackpot Card` }], 'Mega Jackpot', 'sports');
      addEntry('/jackpots', 'daily', '0.91', [sportBanner(3), sportBanner(1)], 'Daily & Mega Jackpots', 'sports');
      addEntry('/virtuals', 'hourly', '0.89', [sportBanner(4), sportBanner(7), sportBanner(8), { loc: `${host}/api/og-image.jpg?kind=virtuals`, title: `${siteName} 3D Virtuals` }], '3D Virtual Sports', 'sports');

      // All 13+ sports categories
      SPORTS_CATEGORIES.filter((s) => s.id !== 'all').forEach((sport, idx) => {
        addEntry(
          `/?sport=${encodeURIComponent(sport.id)}`,
          'hourly',
          sport.id === 'football' ? '0.93' : '0.86',
          [sportBanner(idx), sportBanner(idx + 1)],
          `${sport.label} Betting`,
          'sports'
        );
      });

      // Popular Global Leagues
      POPULAR_LEAGUES.forEach((league, idx) => {
        addEntry(
          `/?sport=${encodeURIComponent(league.sport)}&league=${encodeURIComponent(league.name)}`,
          'hourly',
          '0.84',
          [sportBanner(idx), sportBanner(idx + 2)],
          `${league.name} (${league.country})`,
          'leagues'
        );
      });

      // Worldwide Country Hubs
      COUNTRY_OPTIONS.forEach((country, idx) => {
        addEntry(
          `/?country=${encodeURIComponent(country.code)}`,
          'daily',
          country.code === 'KE' || country.code === 'GLOBAL' || country.code === 'GB' || country.code === 'US' ? '0.86' : '0.80',
          [sportBanner(idx), casinoBanner(idx)],
          `${siteName} ${country.name} (${country.currency})`,
          'countries'
        );
      });

      // Cached Live & Prematch Fixtures
      const cachedMatches = cache.get('sportscore_all_matches_v4') as
        | CachedEntry<{ matches: Array<{ id?: string; homeTeam?: string; awayTeam?: string; league?: string; sport?: string }> }>
        | undefined;
      (cachedMatches?.data?.matches || []).slice(0, 80).forEach((m, idx) => {
        if (!m.id) return;
        const matchLabel = m.homeTeam && m.awayTeam ? `${m.homeTeam} vs ${m.awayTeam}` : `Match ${m.id}`;
        addEntry(
          `/match/${encodeURIComponent(m.id)}`,
          'hourly',
          '0.74',
          [
            { loc: `${host}/api/og-image.jpg?match=${encodeURIComponent(m.id)}`, title: `${matchLabel} Live Odds on ${siteName}` },
            sportBanner(idx),
          ],
          matchLabel,
          'matches'
        );
      });
    }

    if (includeCasino) {
      addEntry(
        '/casino',
        'daily',
        '0.95',
        [
          ...SITEMAP_CASINO_GALLERY.slice(0, 5).map((g) => ({
            loc: resolveAbsoluteAssetUrl(host, g.path),
            title: g.title,
            caption: g.caption,
          })),
          { loc: `${host}/api/og-image.jpg?kind=casino`, title: `${siteName} Casino Lobby` },
        ],
        `${siteName} Casino Lobby`,
        'casino'
      );
      addEntry(
        '/aviator',
        'daily',
        '0.96',
        [
          casinoBanner(1),
          casinoBanner(3),
          { loc: `${host}/api/og-image.jpg?game=aviator`, title: `${siteName} Aviator Crash Game` },
        ],
        'Aviator Crash Game',
        'casino'
      );

      const casinoCategories = [
        { key: 'Spins Tournament', label: 'Spins Tournament', imgIdx: 0, priority: '0.92' },
        { key: 'crash', label: 'Crash Games', imgIdx: 1, priority: '0.90' },
        { key: 'slots', label: '3D Video Slots', imgIdx: 4, priority: '0.88' },
        { key: 'table', label: 'VIP Table Games (Roulette & Blackjack)', imgIdx: 2, priority: '0.86' },
        { key: 'instant', label: 'Instant Win Games', imgIdx: 7, priority: '0.85' },
        { key: 'virtual', label: 'Virtual Casino Games', imgIdx: 8, priority: '0.85' },
      ];
      casinoCategories.forEach((cat) => {
        addEntry(
          `/casino?category=${encodeURIComponent(cat.key)}`,
          'daily',
          cat.priority,
          [casinoBanner(cat.imgIdx), casinoBanner(cat.imgIdx + 1)],
          cat.label,
          'casino'
        );
      });

      CASINO_GAMES.forEach((game, idx) => {
        const slug = game.slug || game.id;
        const customImg = siteConfig.casinoGameImages?.[game.id] || game.imageUrl;
        const gameImages: SitemapImageItem[] = [
          {
            loc: resolveAbsoluteAssetUrl(host, customImg),
            title: `${game.title} (${game.provider}) — Play on ${siteName}`,
            caption: game.tagline || `${game.title} casino game on ${hostShort}`,
          },
          casinoBanner(idx),
        ];
        addEntry(
          `/casino/play/${encodeURIComponent(slug)}`,
          'weekly',
          '0.82',
          gameImages,
          `${game.title} — ${game.provider}`,
          'casino'
        );
      });
    }

    // Active Admin Promo Slides & Adverts
    if (!filterSection || filterSection === 'all') {
      (siteConfig.slides || [])
        .filter((s) => s.active)
        .slice(0, 12)
        .forEach((slide, idx) => {
          addEntry(
            `/?poster=${encodeURIComponent(slide.id)}`,
            'daily',
            '0.78',
            [
              {
                loc: resolveAbsoluteAssetUrl(host, slide.imageUrl || '/images/ai/swari_3d_spins_tournament.jpg'),
                title: slide.title || `${siteName} Promo`,
                caption: slide.subtitle || `${siteName} Worldwide Promotion`,
              },
              { loc: `${host}/api/og-image.jpg?poster=${encodeURIComponent(slide.id)}`, title: slide.title || `${siteName} Promo Banner` },
            ],
            slide.title || `Promo ${idx + 1}`,
            'promos'
          );
        });
    }

    return entries;
  }

  function renderXmlUrlset(entries: SitemapEntry[]): string {
    const today = new Date().toISOString().slice(0, 10);
    const body = entries
      .map((u) => {
        const xhtmlXml = (u.alternates || [])
          .map(
            (alt) =>
              `\n    <xhtml:link rel="alternate" hreflang="${escapeXml(alt.hreflang)}" href="${escapeXml(alt.href)}" />`
          )
          .join('');
        const imgXml = u.images
          .map(
            (img) =>
              `\n    <image:image>\n      <image:loc>${escapeXml(img.loc)}</image:loc>\n      <image:title>${escapeXml(img.title)}</image:title>${
                img.caption ? `\n      <image:caption>${escapeXml(img.caption)}</image:caption>` : ''
              }\n    </image:image>`
          )
          .join('');
        return `  <url>\n    <loc>${escapeXml(u.loc)}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>${xhtmlXml}${imgXml}\n  </url>`;
      })
      .join('\n');

    return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${body}\n</urlset>\n`;
  }

  // Canonical robots.txt for search engine crawlers under https://swaribet.shop
  app.get('/robots.txt', (_req, res) => {
    const origin = CANONICAL_SITE_ORIGIN;
    res
      .status(200)
      .set({
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'public, max-age=300',
      })
      .send(
        [
          'User-agent: *',
          'Allow: /',
          'Allow: /swaribet-logo.png',
          'Allow: /favicon.ico',
          'Allow: /favicon-48x48.png',
          'Allow: /favicon-96x96.png',
          'Allow: /favicon-144x144.png',
          'Allow: /favicon-192x192.png',
          'Allow: /apple-touch-icon.png',
          'Allow: /logo-512x512.png',
          'Allow: /manifest.webmanifest',
          'Allow: /sitemap.xml',
          'Allow: /api/app-icon.png',
          'Allow: /api/og-image.jpg',
          'Allow: /api/ai-post-cover/',
          'Allow: /images/',
          'Disallow: /api/',
          'Disallow: /admin',
          'Disallow: /admin/',
          'Disallow: /mybets',
          'Disallow: /mybets/',
          'Disallow: /profile',
          'Disallow: /profile/',
          'Disallow: /messages',
          'Disallow: /messages/',
          'Disallow: /private/',
          'Disallow: /*?slip=',
          'Disallow: /*&slip=',
          '',
          `Sitemap: ${origin}/sitemap.xml`,
          '',
        ].join('\n')
      );
  });

  // Canonical sitemap.xml strictly under https://swaribet.shop
  app.get('/sitemap.xml', async (_req, res) => {
    await syncSiteConfigFromFirestore().catch(() => {});
    const host = CANONICAL_SITE_ORIGIN;
    const baseEntries = buildPathCatalogForHost(host, 'all');
    const seenLocs = new Set(baseEntries.map((e) => e.loc));
    const authCandidates: SitemapEntry[] = [
      {
        loc: `${host}/login`,
        pathSuffix: '/login',
        changefreq: 'weekly',
        priority: '0.75',
        images: [buildLogoImageItem(host, 'SWARIBET Login')],
        label: 'SWARIBET Login',
        group: 'core',
      },
      {
        loc: `${host}/register`,
        pathSuffix: '/register',
        changefreq: 'weekly',
        priority: '0.75',
        images: [buildLogoImageItem(host, 'SWARIBET Register')],
        label: 'Create Account',
        group: 'core',
      },
      {
        loc: `${host}/sitemap`,
        pathSuffix: '/sitemap',
        changefreq: 'daily',
        priority: '0.70',
        images: [buildLogoImageItem(host, 'SWARIBET Sitemap')],
        label: 'SWARIBET Directory',
        group: 'core',
      },
    ];
    const authEntries = authCandidates.filter((e) => !seenLocs.has(e.loc));

    const allEntries = [...baseEntries, ...authEntries];
    res
      .status(200)
      .set({
        'Content-Type': 'application/xml; charset=utf-8',
        'Cache-Control': 'public, max-age=300',
      })
      .send(renderXmlUrlset(allEntries));
  });

  // Canonical Sitemap Index
  app.get('/sitemap-index.xml', (_req, res) => {
    const origin = CANONICAL_SITE_ORIGIN;
    const today = new Date().toISOString().slice(0, 10);
    const sitemaps = [
      `${origin}/sitemap.xml`,
      `${origin}/sitemap-sports.xml`,
      `${origin}/sitemap-casino.xml`,
    ];
    const body = sitemaps
      .map(
        (loc) =>
          `  <sitemap>\n    <loc>${escapeXml(loc)}</loc>\n    <lastmod>${today}</lastmod>\n  </sitemap>`
      )
      .join('\n');
    res
      .status(200)
      .set({
        'Content-Type': 'application/xml; charset=utf-8',
        'Cache-Control': 'public, max-age=300',
      })
      .send(
        `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</sitemapindex>\n`
      );
  });

  // Permanent 301 redirect for any legacy per-domain sitemap aliases to unified /sitemap.xml
  app.get(
    ['/sitemap-www.swaribet.shop.xml', '/sitemap-swari.shop.xml', '/sitemap-swaribet.shop.xml'],
    (_req, res) => {
      res.redirect(301, `${CANONICAL_SITE_ORIGIN}/sitemap.xml`);
    }
  );

  app.get('/sitemap-sports.xml', async (_req, res) => {
    await syncSiteConfigFromFirestore().catch(() => {});
    const entries = buildPathCatalogForHost(CANONICAL_SITE_ORIGIN, 'sports');
    res
      .status(200)
      .set({ 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=300' })
      .send(renderXmlUrlset(entries));
  });

  app.get('/sitemap-casino.xml', async (_req, res) => {
    await syncSiteConfigFromFirestore().catch(() => {});
    const entries = buildPathCatalogForHost(CANONICAL_SITE_ORIGIN, 'casino');
    res
      .status(200)
      .set({ 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=300' })
      .send(renderXmlUrlset(entries));
  });

  // Visual HTML Canonical Sitemap Directory (/sitemap and /site-map)
  app.get(['/sitemap', '/site-map'], async (_req, res) => {
    await syncSiteConfigFromFirestore().catch(() => {});
    const origin = CANONICAL_SITE_ORIGIN;
    const siteName = siteConfig.siteName || 'SWARIBET';
    const logoUrl = resolveAbsoluteAssetUrl(origin, DEFAULT_SERVER_LOGO_URL);
    const currentHostEntries = buildPathCatalogForHost(origin, 'all');

    const renderLinkGrid = (items: SitemapEntry[], badgeLabel: string) =>
      items
        .map(
          (item) =>
            `<a href="${escapeHtml(item.loc)}" class="card-link">
              <div class="card-top">
                <span class="badge">${escapeHtml(badgeLabel)}</span>
                <span class="freq">${escapeHtml(item.changefreq)}</span>
              </div>
              <div class="card-title">${escapeHtml(item.label || item.pathSuffix)}</div>
              <div class="card-url">${escapeHtml(item.loc)}</div>
            </a>`
        )
        .join('');

    const htmlPage = `<!doctype html>
<html lang="en" class="dark">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(siteName)} Worldwide Sitemap | Sports, Casino &amp; Jackpots</title>
  <meta name="description" content="Official directory for ${escapeHtml(siteName)} featuring all 13 global sports, leagues, countries, Aviator, and casino games." />
  <link rel="icon" href="/favicon.ico" sizes="any" />
  <link rel="canonical" href="${escapeHtml(origin)}/sitemap" />
  <meta property="og:title" content="${escapeHtml(siteName)} Worldwide Sitemap" />
  <meta property="og:logo" content="${escapeHtml(logoUrl)}" />
  <meta property="og:image" content="${escapeHtml(logoUrl)}" />
  <style>
    :root { color-scheme: dark; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: 'Plus Jakarta Sans', system-ui, -apple-system, 'Segoe UI', sans-serif; background: #071426; color: #FFFFFF; line-height: 1.5; }
    .wrap { max-width: 1240px; margin: 0 auto; padding: 24px 16px 56px; }
    .hero { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 20px; background: linear-gradient(135deg, #101F33 0%, #14243A 60%, #071426 100%); border: 1px solid #30445F; border-radius: 20px; padding: 24px; margin-bottom: 28px; }
    .hero-brand { display: flex; align-items: center; gap: 18px; flex-wrap: wrap; }
    .hero-brand img { width: 104px; height: auto; border-radius: 14px; border: 1px solid rgba(163,245,0,0.4); background: #071426; }
    h1 { margin: 0 0 6px; font-size: clamp(1.35rem, 2.5vw, 2rem); color: #FFFFFF; }
    .sub { margin: 0; color: #AAB6C8; font-size: 0.92rem; max-width: 680px; }
    .xml-links { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; }
    .xml-pill { display: inline-block; padding: 7px 12px; border-radius: 10px; background: rgba(163,245,0,0.12); border: 1px solid rgba(163,245,0,0.38); color: #A3F500; font-size: 0.78rem; font-weight: 700; text-decoration: none; }
    .xml-pill:hover { background: #A3F500; color: #071426; }
    .section-title { display: flex; align-items: center; justify-content: space-between; margin: 28px 0 14px; font-size: 1.1rem; font-weight: 800; color: #FFFFFF; padding-bottom: 8px; border-bottom: 1px solid #30445F; }
    .gallery { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 14px; margin-bottom: 24px; }
    .gallery-card { background: #101F33; border: 1px solid #30445F; border-radius: 14px; overflow: hidden; text-decoration: none; color: inherit; transition: border-color 0.2s; }
    .gallery-card:hover { border-color: #A3F500; }
    .gallery-card img { width: 100%; height: 132px; object-fit: cover; display: block; background: #071426; }
    .gallery-cap { padding: 10px 12px; font-size: 0.8rem; font-weight: 700; color: #FFFFFF; }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(270px, 1fr)); gap: 10px; }
    .card-link { display: block; background: #101F33; border: 1px solid #30445F; border-radius: 12px; padding: 12px 14px; text-decoration: none; transition: border-color 0.18s, transform 0.18s; }
    .card-link:hover { border-color: #A3F500; transform: translateY(-1px); }
    .card-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 5px; }
    .badge { font-size: 0.68rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.04em; color: #FFB020; background: rgba(255,176,32,0.14); padding: 2px 7px; border-radius: 6px; }
    .freq { font-size: 0.68rem; color: #64748B; font-family: ui-monospace, monospace; }
    .card-title { font-size: 0.88rem; font-weight: 700; color: #FFFFFF; margin-bottom: 3px; }
    .card-url { font-size: 0.72rem; color: #00B8FF; word-break: break-all; font-family: ui-monospace, monospace; }
    .stats { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 10px; }
    .stat { background: #14243A; border: 1px solid #30445F; border-radius: 10px; padding: 8px 14px; font-size: 0.8rem; color: #AAB6C8; }
    .stat strong { color: #A3F500; }
  </style>
</head>
<body>
  <div class="wrap">
    <header class="hero">
      <div class="hero-brand">
        <a href="/"><img src="${escapeHtml(logoUrl)}" alt="${escapeHtml(siteName)} Official Logo" /></a>
        <div>
          <h1>${escapeHtml(siteName)} Directory</h1>
          <p class="sub">Complete sportsbook, casino, virtuals, and jackpot directory — live sports, global leagues, country hubs, Aviator crash, jackpots, and VIP casino games.</p>
          <div class="xml-links">
            <a class="xml-pill" href="/">Home</a>
            <a class="xml-pill" href="/sitemap.xml">sitemap.xml</a>
            <a class="xml-pill" href="/sitemap-index.xml">sitemap-index.xml</a>
            <a class="xml-pill" href="/sitemap-sports.xml">sitemap-sports.xml</a>
            <a class="xml-pill" href="/sitemap-casino.xml">sitemap-casino.xml</a>
          </div>
          <div class="stats">
            <div class="stat"><strong>${currentHostEntries.length}</strong> Indexed Pages</div>
            <div class="stat"><strong>${CASINO_GAMES.length}</strong> Casino Games</div>
            <div class="stat"><strong>${COUNTRY_OPTIONS.length}</strong> Country Hubs</div>
          </div>
        </div>
      </div>
    </header>

    <h2 class="section-title">Worldwide Sports &amp; Jackpot Showcase</h2>
    <div class="gallery">
      ${SITEMAP_SPORTS_GALLERY.slice(0, 8)
        .map(
          (g) =>
            `<a class="gallery-card" href="/sports">
              <img src="${escapeHtml(g.path)}" alt="${escapeHtml(g.title)}" loading="lazy" />
              <div class="gallery-cap">${escapeHtml(g.title)}</div>
            </a>`
        )
        .join('')}
    </div>

    <h2 class="section-title">Casino, Aviator &amp; Slots Showcase</h2>
    <div class="gallery">
      ${SITEMAP_CASINO_GALLERY.slice(0, 8)
        .map(
          (g) =>
            `<a class="gallery-card" href="/casino">
              <img src="${escapeHtml(g.path)}" alt="${escapeHtml(g.title)}" loading="lazy" />
              <div class="gallery-cap">${escapeHtml(g.title)}</div>
            </a>`
        )
        .join('')}
    </div>

    <h2 class="section-title">Directory Links (${currentHostEntries.length})</h2>
    <div class="grid">
      ${renderLinkGrid(currentHostEntries, origin.replace(/^https?:\/\//, ''))}
    </div>
  </div>
</body>
</html>`;

    res
      .status(200)
      .set({
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'public, max-age=1800',
      })
      .send(htmlPage);
  });

  app.all(['/api', '/api/*'], (req, res) => {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('Cache-Control', 'no-store');
    res.status(404).json({
      ok: false,
      code: 'not_found',
      error: `API route not found: ${req.method} ${req.path}`,
    });
  });

  app.use((err: unknown, req: express.Request, res: express.Response, _next: express.NextFunction) => {
    const status =
      typeof (err as { status?: number })?.status === 'number'
        ? (err as { status: number }).status
        : 500;
    if (!res.headersSent) {
      if (req.path === '/api' || req.path.startsWith('/api/') || req.path === '/health') {
        res.setHeader('Cache-Control', 'no-store');
      }
      res.status(status).json({
        ok: false,
        error: err instanceof Error ? err.message.slice(0, 140) : 'Internal server error.',
      });
    }
  });

  process.on('unhandledRejection', (reason) => {
    console.warn('SwariBet unhandledRejection:', reason instanceof Error ? reason.message : String(reason));
  });
  process.on('uncaughtException', (err) => {
    console.warn('SwariBet uncaughtException:', err instanceof Error ? err.message : String(err));
  });

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distPath, {
        index: false,
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.html') || filePath.endsWith('sw.js') || filePath.endsWith('registerSW.js') || filePath.endsWith('.webmanifest')) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
            res.setHeader('Pragma', 'no-cache');
            res.setHeader('Expires', '0');
          }
        },
      })
    );
    app.all(['/api', '/api/*'], (req, res) => {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
      res.setHeader('Cache-Control', 'no-store');
      res.status(404).json({
        ok: false,
        code: 'not_found',
        error: `API route not found: ${req.method} ${req.path}`,
      });
    });
    app.get('*', async (req, res) => {
      const distIndexPath = path.join(distPath, 'index.html');
      if (!fs.existsSync(distIndexPath)) {
        res.status(200).json({
          status: 'ok',
          ok: true,
          service: 'SWARIBET API',
          frontendUrl: 'https://swaribet.shop',
        });
        return;
      }
      const isPrivateSsr =
        /^\/(admin|mybets|profile|messages)(?:\/|$)/i.test(req.path || '') ||
        Boolean(req.query.slip);
      res.set({
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
        Pragma: 'no-cache',
        Expires: '0',
        ...(isPrivateSsr ? { 'X-Robots-Tag': 'noindex, nofollow' } : {}),
      });
      try {
        const rawHtml = fs.readFileSync(distIndexPath, 'utf8');
        const injected = await injectDynamicMetaTags(rawHtml, req);
        res.status(200).end(injected);
      } catch {
        res.sendFile(distIndexPath);
      }
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: { server: httpServer },
      },
      appType: 'custom',
    });
    app.use(vite.middlewares);
    app.all('/api/*', (req, res) => {
      res.status(404).json({ ok: false, error: `API route not found: ${req.method} ${req.path}` });
    });
    app.get('*', async (req, res, next) => {
      const url = req.originalUrl;
      if (url.startsWith('/api/')) {
        next();
        return;
      }
      try {
        const templatePath = path.resolve(__dirname, 'index.html');
        let template = fs.readFileSync(templatePath, 'utf8');
        template = await vite.transformIndexHtml(url, template);
        const injected = await injectDynamicMetaTags(template, req);
        const isPrivateSsr =
          /^\/(admin|mybets|profile|messages)(?:\/|$)/i.test(req.path || '') ||
          Boolean(req.query.slip);
        res
          .status(200)
          .set({
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
            Pragma: 'no-cache',
            Expires: '0',
            ...(isPrivateSsr ? { 'X-Robots-Tag': 'noindex, nofollow' } : {}),
          })
          .end(injected);
      } catch (e) {
        vite.ssrFixStacktrace(e as Error);
        next(e);
      }
    });
  }

  const port = Number(process.env.PORT || 3000);
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`SwariBet server running on http://0.0.0.0:${port}`);
    // Pre-warm sportsbook feed, permanent Firestore admin configs/credentials & Firebase signing certs immediately
    void hydratePermanentAdminConfigsFromFirestore().catch(() => {});
    void syncSiteConfigFromFirestore(true).catch(() => {});
    void getLiveSportsbookMatches().catch(() => {});
    void getGooglePublicCerts().catch(() => {});
    const refreshTimer = setInterval(() => {
      void triggerSportsbookRefresh().catch(() => {});
    }, 85_000);
    refreshTimer.unref?.();

    let lastBroadcastPayIso = '';
    const realtimeWatcherTimer = setInterval(() => {
      if (realtimeSseClients.size === 0) return;
      void syncSiteConfigFromFirestore(true).catch(() => {});
      void getRemotePaymentPublicConfig()
        .then((remotePay) => {
          const iso = typeof remotePay?.updatedAtIso === 'string' ? remotePay.updatedAtIso : '';
          if (iso && iso !== lastBroadcastPayIso) {
            if (lastBroadcastPayIso !== '') {
              broadcastRealtimeEvent('paymentConfig', { updatedAtIso: iso });
            }
            lastBroadcastPayIso = iso;
          }
        })
        .catch(() => {});
    }, 15_000);
    realtimeWatcherTimer.unref?.();

    // Autonomous Daily AI Auto-Post + Push + Periodic Text-Only Popups + New-Clients Push + Gmail Scheduler (EAT)
    const runScheduledAiCheck = async () => {
      if (!aiAutomationState.enabled) return;

      // 24/7 periodic AI text-only Sports & Casino popups (no image clutter)
      if (
        aiAutomationState.autoTextPopupsEnabled &&
        (aiAutomationState.sportsTextAlertsEnabled || aiAutomationState.casinoTextAlertsEnabled) &&
        !aiTextPopupsInFlight
      ) {
        const intervalMs = Math.max(15, aiAutomationState.autoPopupIntervalMinutes || 180) * 60_000;
        if (Date.now() - (aiAutomationState.lastAutoPopupAtMs || 0) >= intervalMs) {
          const { key: apiKey } = await resolveGeminiApiKey().catch(() => ({ key: '' }));
          if (getFreeAiStatus(Boolean(apiKey)).anyConfigured) {
            aiAutomationState.lastAutoPopupAtMs = Date.now();
            persistAiAutomationSync();
            const scope: 'both' | 'sports' | 'casino' =
              aiAutomationState.sportsTextAlertsEnabled && aiAutomationState.casinoTextAlertsEnabled
                ? 'both'
                : aiAutomationState.sportsTextAlertsEnabled
                ? 'sports'
                : 'casino';
            await runAiTextOnlyPopups({
              scope,
              actorEmail: 'system:ai-text-popups',
              sendWebPush: true,
            }).catch(() => {});
          }
        }
      }

      if (aiAutoPostInFlight) return;
      const { dateKey, hour } = getNairobiDateAndHour();
      if (hour < aiAutomationState.dailyScheduleHourEat) return;

      if (aiAutomationState.dailyAutoPostEnabled && aiAutomationState.lastDailyRunEatDate !== dateKey) {
        aiAutomationState.lastDailyRunEatDate = dateKey;
        persistAiAutomationSync();
        await runAiAutoPostAndPublish({
          mode: 'daily',
          actorEmail: 'system:ai-daily-scheduler',
          publishAdvert: true,
        }).catch(() => {});
      }

      if (aiAutomationState.dailyNewClientsPushEnabled && aiAutomationState.lastNewClientRunEatDate !== dateKey) {
        aiAutomationState.lastNewClientRunEatDate = dateKey;
        persistAiAutomationSync();
        await runAiAutoPostAndPublish({
          mode: 'new_clients',
          actorEmail: 'system:ai-new-client-scheduler',
          publishAdvert: false,
        }).catch(() => {});
      }
    };
    const aiSchedulerBootTimer = setTimeout(() => {
      void runScheduledAiCheck();
    }, 12_000);
    aiSchedulerBootTimer.unref?.();
    const aiSchedulerTimer = setInterval(() => {
      void runScheduledAiCheck();
    }, 5 * 60_000);
    aiSchedulerTimer.unref?.();
  });
}

startServer();
