import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  getPrimaryAdminApp,
  getPrimaryAdminDb,
  getPrimaryCredentialSource,
  getPrimaryProjectInfo,
} from './serverFirebaseAdmin';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const PUSH_PROJECT_ID = 'gen-lang-client-0944318272';
export const PUSH_SENDER_ID = '1007381340996';
export const PUSH_DOMAIN = 'https://swaribet.shop';

export type PushCategory = 'welcome' | 'deposits' | 'bets' | 'account' | 'announcements';

export const ALL_PUSH_CATEGORIES: PushCategory[] = [
  'welcome',
  'deposits',
  'bets',
  'account',
  'announcements',
];

export type PushPreferences = Record<PushCategory, boolean>;

export interface PushSettings {
  vapidPublicKey: string;
  categories: PushPreferences;
  updatedAtIso: string;
}

export interface PushDeviceRecord {
  tokenHash: string;
  tokenSuffix: string;
  uid: string;
  token: string;
  email?: string;
  displayName?: string;
  platform: string;
  deviceLabel: string;
  userAgent: string;
  enabled: boolean;
  preferences: PushPreferences;
  createdAtIso: string;
  updatedAtIso: string;
  lastSeenIso: string;
  invalidCount: number;
}

export interface PushDeliveryErrorRecord {
  id: string;
  eventId: string;
  category: PushCategory;
  uid: string;
  tokenHash: string;
  tokenSuffix: string;
  code: string;
  message: string;
  pruned: boolean;
  createdAtIso: string;
}

export interface PushHistoryRecord {
  eventId: string;
  category: PushCategory;
  title: string;
  body: string;
  url: string;
  targetType: 'all' | 'selected' | 'single' | 'test';
  targetUids: string[];
  attemptedCount: number;
  sentCount: number;
  failureCount: number;
  skippedCount: number;
  prunedTokensCount: number;
  status: 'sent' | 'partial' | 'failed' | 'skipped' | 'duplicate';
  note?: string;
  errors: Array<{
    uid: string;
    tokenSuffix: string;
    code: string;
    message: string;
    pruned: boolean;
  }>;
  createdBy: string;
  createdAtIso: string;
}

interface LocalPushStore {
  settings: PushSettings;
  devices: Record<string, PushDeviceRecord>;
  history: PushHistoryRecord[];
  errors: PushDeliveryErrorRecord[];
  idempotency: Record<string, { eventId: string; createdAtIso: string; status: string }>;
}

const DATA_DIR = path.resolve(__dirname, '.data');
const STORE_PATH = path.resolve(DATA_DIR, 'push_store.json');
const MAX_HISTORY_ITEMS = 120;
const MAX_ERROR_ITEMS = 150;
const MAX_FCM_MULTICAST_BATCH = 500;
const NEW_USER_WELCOME_WINDOW_MS = 24 * 60 * 60 * 1000;

const DEFAULT_PREFERENCES: PushPreferences = {
  welcome: true,
  deposits: true,
  bets: true,
  account: true,
  announcements: true,
};

let localStore: LocalPushStore = {
  settings: {
    vapidPublicKey: String(process.env.FIREBASE_VAPID_KEY || process.env.VITE_FIREBASE_VAPID_KEY || '').trim(),
    categories: { ...DEFAULT_PREFERENCES },
    updatedAtIso: new Date().toISOString(),
  },
  devices: {},
  history: [],
  errors: [],
  idempotency: {},
};

let storeLoaded = false;

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  }
}

function loadLocalStore(): LocalPushStore {
  if (storeLoaded) return localStore;
  storeLoaded = true;
  try {
    if (fs.existsSync(STORE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8')) as Partial<LocalPushStore>;
      const envVapid = String(process.env.FIREBASE_VAPID_KEY || process.env.VITE_FIREBASE_VAPID_KEY || '').trim();
      localStore = {
        settings: {
          vapidPublicKey: String(parsed.settings?.vapidPublicKey || envVapid || '').trim(),
          categories: normalizePreferences(parsed.settings?.categories),
          updatedAtIso: String(parsed.settings?.updatedAtIso || new Date().toISOString()),
        },
        devices: parsed.devices && typeof parsed.devices === 'object' ? parsed.devices : {},
        history: Array.isArray(parsed.history) ? parsed.history.slice(0, MAX_HISTORY_ITEMS) : [],
        errors: Array.isArray(parsed.errors) ? parsed.errors.slice(0, MAX_ERROR_ITEMS) : [],
        idempotency:
          parsed.idempotency && typeof parsed.idempotency === 'object' ? parsed.idempotency : {},
      };
    }
  } catch {
    // Keep defaults if file is missing or unreadable
  }
  return localStore;
}

function persistLocalStore(): void {
  try {
    ensureDataDir();
    const tmpPath = `${STORE_PATH}.${process.pid}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(localStore, null, 2), { mode: 0o600 });
    fs.renameSync(tmpPath, STORE_PATH);
  } catch {
    // Non-fatal
  }
}

export function hashPushToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function maskTokenSuffix(token: string): string {
  const clean = String(token || '').trim();
  if (clean.length <= 6) return '••••••';
  return `…${clean.slice(-6)}`;
}

export function isValidFcmTokenFormat(token: string): boolean {
  const clean = String(token || '').trim();
  return clean.length >= 60 && clean.length <= 4096 && !/\s/.test(clean);
}

export function normalizeVapidPublicKey(raw: string): string {
  let clean = String(raw || '').trim();
  if (!clean) return '';

  // Support pasting a JSON snippet like {"publicKey": "B..."} or {"vapidPublicKey": "B..."}
  if (clean.startsWith('{') && clean.endsWith('}')) {
    try {
      const parsed = JSON.parse(clean) as Record<string, unknown>;
      const extracted =
        parsed.vapidPublicKey || parsed.publicKey || parsed.keyPair || parsed.vapidKey || '';
      if (typeof extracted === 'string') {
        clean = extracted.trim();
      }
    } catch {
      // Keep original text for validation error below
    }
  }

  // Strip common pasted prefixes such as "Key pair: ...", "VAPID_PUBLIC_KEY=..."
  clean = clean
    .replace(/^(?:firebase_)?(?:vite_)?vapid(?:_public)?_key\s*[:=]\s*/i, '')
    .replace(/^(?:web\s*push\s*)?(?:certificate\s*)?(?:key\s*pair|public\s*key)\s*[:=]\s*/i, '')
    .trim();

  // Strip surrounding single/double quotes or backticks
  clean = clean.replace(/^["'`]+|["'`]+$/g, '').trim();

  // Remove internal spaces/newlines/tabs from copy-paste line wrapping
  clean = clean.replace(/\s+/g, '');

  // Convert standard base64 (+, /, =) to URL-safe unpadded base64url (-, _)
  clean = clean.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');

  return clean;
}

function getVapidValidationError(raw: string): string | null {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null; // Empty allowed to clear
  if (/BEGIN\s+(?:EC\s+)?PRIVATE\s+KEY|private_key/i.test(trimmed)) {
    return 'That looks like a private key. Paste only the public Web Push certificate Key pair from Firebase Console → Project Settings → Cloud Messaging.';
  }
  const normalized = normalizeVapidPublicKey(trimmed);
  if (!/^[A-Za-z0-9_-]+$/.test(normalized)) {
    return 'Invalid VAPID public key characters. Copy the Key pair string from Firebase Console → Project Settings → Cloud Messaging → Web Push certificates.';
  }
  try {
    const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
    const decoded = Buffer.from(padded.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
    // Standard uncompressed P-256 VAPID public key is 65 bytes starting with 0x04
    if (decoded.length === 65 && decoded[0] === 0x04) {
      return null;
    }
    if (decoded.length === 32) {
      return 'That looks like a 32-byte private key instead of the 65-byte public Key pair. Copy the Key pair column from Firebase Console → Cloud Messaging → Web Push certificates.';
    }
  } catch {
    // Fall through to length check below
  }
  if (normalized.length >= 70 && normalized.length <= 130) {
    return null;
  }
  return `Invalid VAPID public key length (${normalized.length} chars; expected ~87 chars starting with "B"). Copy the full Key pair from Firebase Console → Project Settings → Cloud Messaging → Web Push certificates.`;
}

export function isValidVapidPublicKey(key: string): boolean {
  return getVapidValidationError(key) === null;
}

export function normalizeCategory(raw: unknown): PushCategory {
  const val = String(raw || '').toLowerCase().trim();
  if (
    val === 'welcome' ||
    val === 'deposits' ||
    val === 'bets' ||
    val === 'account' ||
    val === 'announcements'
  ) {
    return val;
  }
  return 'announcements';
}

export function normalizePreferences(raw: unknown): PushPreferences {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    welcome: src.welcome !== false,
    deposits: src.deposits !== false,
    bets: src.bets !== false,
    account: src.account !== false,
    announcements: src.announcements !== false,
  };
}

export function sanitizeEventId(raw: string): string {
  const clean = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9._:-]/g, '_')
    .slice(0, 120);
  return clean || `evt_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
}

export function sanitizePushUrl(rawUrl: unknown): string {
  const val = String(rawUrl || '/').trim();
  if (!val) return '/';
  if (val.startsWith('/') && !val.startsWith('//')) {
    return val.slice(0, 220);
  }
  try {
    const parsed = new URL(val);
    const appUrl = String(process.env.APP_URL || '').trim();
    const allowedOrigins = new Set<string>([PUSH_DOMAIN, 'https://www.swaribet.shop']);
    if (appUrl) {
      try {
        allowedOrigins.add(new URL(appUrl).origin);
      } catch {
        // Ignore invalid APP_URL
      }
    }
    if (allowedOrigins.has(parsed.origin)) {
      return `${parsed.pathname}${parsed.search}${parsed.hash}`.slice(0, 220) || '/';
    }
  } catch {
    // Fallback below
  }
  return '/';
}

function detectPlatform(userAgent: string): string {
  const ua = userAgent.toLowerCase();
  if (ua.includes('android')) return 'Android';
  if (ua.includes('iphone') || ua.includes('ipad') || ua.includes('ipod')) return 'iOS';
  if (ua.includes('windows')) return 'Windows';
  if (ua.includes('mac os') || ua.includes('macintosh')) return 'macOS';
  if (ua.includes('linux')) return 'Linux';
  return 'Web';
}

function isInvalidTokenErrorCode(code: string): boolean {
  const normalized = String(code || '').toLowerCase();
  return (
    normalized.includes('registration-token-not-registered') ||
    normalized.includes('invalid-registration-token') ||
    normalized.includes('mismatched-credential') ||
    normalized === 'unregistered' ||
    normalized === 'messaging/invalid-argument'
  );
}

function sanitizeErrorMessage(raw: string): string {
  return String(raw || 'Unknown FCM delivery error')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
    .replace(/private_key[^\n]*/gi, '[REDACTED]')
    .slice(0, 240);
}

let activeIconResolver: () => string = () => `${PUSH_DOMAIN}/api/app-icon.png?size=192`;

export function setPushIconResolver(fn: () => string): void {
  activeIconResolver = fn;
}

function resolveNotificationIcon(): string {
  try {
    const resolved = String(activeIconResolver() || '').trim();
    if (resolved.startsWith('https://') || resolved.startsWith('http://')) {
      return resolved;
    }
    if (resolved.startsWith('/')) {
      return `${PUSH_DOMAIN}${resolved}`;
    }
  } catch {
    // Fallback below
  }
  return `${PUSH_DOMAIN}/api/app-icon.png?size=192`;
}

function resolveAbsoluteClickUrl(safeRelativeUrl: string): string {
  if (safeRelativeUrl.startsWith('https://') || safeRelativeUrl.startsWith('http://')) {
    return safeRelativeUrl;
  }
  return `${PUSH_DOMAIN}${safeRelativeUrl.startsWith('/') ? '' : '/'}${safeRelativeUrl}`;
}

export async function getPushConfig(): Promise<PushSettings> {
  loadLocalStore();
  try {
    const db = await getPrimaryAdminDb();
    if (db) {
      const snap = await db.collection('pushConfig').doc('settings').get();
      if (snap.exists) {
        const data = snap.data() as Partial<PushSettings>;
        const envVapid = normalizeVapidPublicKey(
          String(process.env.FIREBASE_VAPID_KEY || process.env.VITE_FIREBASE_VAPID_KEY || '')
        );
        localStore.settings = {
          vapidPublicKey: normalizeVapidPublicKey(
            String(data.vapidPublicKey ?? localStore.settings.vapidPublicKey ?? envVapid)
          ),
          categories: normalizePreferences(data.categories ?? localStore.settings.categories),
          updatedAtIso: String(data.updatedAtIso || localStore.settings.updatedAtIso),
        };
        persistLocalStore();
      }
    }
  } catch {
    // Fallback to local mirror if Firestore is temporarily unreachable
  }
  return localStore.settings;
}

export async function savePushConfig(input: {
  vapidPublicKey?: string;
  categories?: Partial<PushPreferences>;
}): Promise<{ ok: true; settings: PushSettings } | { ok: false; error: string }> {
  const current = await getPushConfig();
  const rawNextVapid =
    input.vapidPublicKey !== undefined ? String(input.vapidPublicKey) : current.vapidPublicKey;

  const vapidErr = getVapidValidationError(rawNextVapid);
  if (vapidErr) {
    return {
      ok: false,
      error: vapidErr,
    };
  }
  const nextVapid = normalizeVapidPublicKey(rawNextVapid);

  const nextSettings: PushSettings = {
    vapidPublicKey: nextVapid,
    categories: input.categories
      ? normalizePreferences({ ...current.categories, ...input.categories })
      : current.categories,
    updatedAtIso: new Date().toISOString(),
  };

  localStore.settings = nextSettings;
  persistLocalStore();

  try {
    const db = await getPrimaryAdminDb();
    if (db) {
      await db.collection('pushConfig').doc('settings').set(nextSettings, { merge: true });
    }
  } catch {
    // Local mirror preserved
  }
  return { ok: true, settings: nextSettings };
}

async function claimIdempotencyKey(eventId: string, category: PushCategory): Promise<boolean> {
  loadLocalStore();
  if (localStore.idempotency[eventId]) {
    return false;
  }
  const nowIso = new Date().toISOString();

  try {
    const db = await getPrimaryAdminDb();
    if (db) {
      try {
        await db.collection('pushIdempotency').doc(eventId).create({
          eventId,
          category,
          status: 'claimed',
          createdAtIso: nowIso,
        });
      } catch (err) {
        const code = (err as { code?: string | number })?.code;
        const msg = String((err as Error)?.message || '').toLowerCase();
        if (code === 6 || code === '6' || code === 'already-exists' || msg.includes('already exists')) {
          localStore.idempotency[eventId] = { eventId, createdAtIso: nowIso, status: 'duplicate' };
          persistLocalStore();
          return false;
        }
        // Other transient Firestore failure falls through to local store guard
      }
    }
  } catch {
    // Continue with local store guard
  }

  localStore.idempotency[eventId] = { eventId, createdAtIso: nowIso, status: 'claimed' };
  persistLocalStore();
  return true;
}

async function updateIdempotencyStatus(eventId: string, status: string): Promise<void> {
  const existing = localStore.idempotency[eventId];
  if (existing) {
    existing.status = status;
    persistLocalStore();
  }
  try {
    const db = await getPrimaryAdminDb();
    if (db) {
      await db.collection('pushIdempotency').doc(eventId).set(
        { status, updatedAtIso: new Date().toISOString() },
        { merge: true }
      );
    }
  } catch {
    // Non-fatal
  }
}

async function recordPushHistory(entry: PushHistoryRecord): Promise<void> {
  loadLocalStore();
  localStore.history = [
    entry,
    ...localStore.history.filter((h) => h.eventId !== entry.eventId),
  ].slice(0, MAX_HISTORY_ITEMS);
  persistLocalStore();
  try {
    const db = await getPrimaryAdminDb();
    if (db) {
      await db.collection('pushHistory').doc(entry.eventId).set(entry, { merge: true });
    }
  } catch {
    // Local mirror already updated
  }
}

async function recordPushError(errEntry: PushDeliveryErrorRecord): Promise<void> {
  loadLocalStore();
  localStore.errors = [errEntry, ...localStore.errors].slice(0, MAX_ERROR_ITEMS);
  persistLocalStore();
  try {
    const db = await getPrimaryAdminDb();
    if (db) {
      await db.collection('pushErrors').doc(errEntry.id).set(errEntry);
    }
  } catch {
    // Local mirror already updated
  }
}

async function deleteDeviceByHash(tokenHash: string): Promise<void> {
  loadLocalStore();
  delete localStore.devices[tokenHash];
  persistLocalStore();
  try {
    const db = await getPrimaryAdminDb();
    if (db) {
      await db.collection('pushDevices').doc(tokenHash).delete();
    }
  } catch {
    // Non-fatal
  }
}

async function loadAllDevices(): Promise<PushDeviceRecord[]> {
  loadLocalStore();
  const byHash = new Map<string, PushDeviceRecord>();
  for (const rec of Object.values(localStore.devices)) {
    byHash.set(rec.tokenHash, rec);
  }
  try {
    const db = await getPrimaryAdminDb();
    if (db) {
      const snap = await db.collection('pushDevices').limit(1000).get();
      for (const docSnap of snap.docs) {
        const rec = docSnap.data() as PushDeviceRecord;
        if (rec && rec.tokenHash && rec.token && rec.uid) {
          byHash.set(rec.tokenHash, rec);
          localStore.devices[rec.tokenHash] = rec;
        }
      }
      persistLocalStore();
    }
  } catch {
    // Use local mirror
  }
  return Array.from(byHash.values());
}

export async function listRegisteredPushDevices(): Promise<PushDeviceRecord[]> {
  return loadAllDevices();
}

export async function registerDeviceToken(params: {
  uid: string;
  email?: string;
  displayName?: string;
  token: string;
  userAgent?: string;
  deviceLabel?: string;
  preferences?: Partial<PushPreferences>;
}): Promise<{
  ok: true;
  tokenHash: string;
  tokenSuffix: string;
  isNewDevice: boolean;
  deviceLabel: string;
  platform: string;
  preferences: PushPreferences;
  welcomeTriggered: boolean;
  welcomeStatus?: string;
} | { ok: false; error: string }> {
  const token = String(params.token || '').trim();
  if (!isValidFcmTokenFormat(token)) {
    return { ok: false, error: 'Invalid FCM registration token format.' };
  }
  const uid = String(params.uid || '').trim();
  if (!uid) {
    return { ok: false, error: 'Authentication required to register a push device.' };
  }

  loadLocalStore();
  const tokenHash = hashPushToken(token);
  const existing = localStore.devices[tokenHash];
  const isNewDevice = !existing || existing.uid !== uid;
  const nowIso = new Date().toISOString();
  const ua = String(params.userAgent || '').slice(0, 260);
  const platform = detectPlatform(ua);
  const label = String(params.deviceLabel || `${platform} Browser`).trim().slice(0, 64);

  const preferences = normalizePreferences(
    params.preferences
      ? { ...(existing?.preferences || DEFAULT_PREFERENCES), ...params.preferences }
      : existing?.preferences || DEFAULT_PREFERENCES
  );

  const record: PushDeviceRecord = {
    tokenHash,
    tokenSuffix: maskTokenSuffix(token),
    uid,
    token,
    email: String(params.email || existing?.email || '').slice(0, 140),
    displayName: String(params.displayName || existing?.displayName || '').slice(0, 100),
    platform,
    deviceLabel: label,
    userAgent: ua,
    enabled: true,
    preferences,
    createdAtIso: existing?.uid === uid && existing.createdAtIso ? existing.createdAtIso : nowIso,
    updatedAtIso: nowIso,
    lastSeenIso: nowIso,
    invalidCount: 0,
  };

  localStore.devices[tokenHash] = record;
  persistLocalStore();

  try {
    const db = await getPrimaryAdminDb();
    if (db) {
      await db.collection('pushDevices').doc(tokenHash).set(record, { merge: true });
    }
  } catch {
    // Local mirror retained
  }

  // Trusted server-side new account welcome check using Firebase Admin Auth metadata
  let welcomeTriggered = false;
  let welcomeStatus: string | undefined;
  try {
    const app = await getPrimaryAdminApp();
    if (app && preferences.welcome) {
      const { getAuth } = await import('firebase-admin/auth');
      const userRecord = await getAuth(app).getUser(uid);
      const createdMs = userRecord.metadata?.creationTime
        ? Date.parse(userRecord.metadata.creationTime)
        : 0;
      if (createdMs > 0 && Date.now() - createdMs <= NEW_USER_WELCOME_WINDOW_MS) {
        const welcomeRes = await sendPushNotification({
          eventId: `welcome_${uid}`,
          category: 'welcome',
          title: 'Welcome to SwariBet!',
          body: `Your account is ready${params.displayName ? `, ${params.displayName.split(' ')[0]}` : ''}. Turn on match & deposit alerts right here anytime.`,
          url: '/profile',
          targetType: 'single',
          targetUids: [uid],
          createdBy: 'system:auth-onCreate-check',
        });
        if (welcomeRes.status !== 'duplicate') {
          welcomeTriggered = welcomeRes.sentCount > 0;
          welcomeStatus = welcomeRes.status;
        }
      }
    }
  } catch {
    // Do not fail token registration if welcome lookup cannot run
  }

  return {
    ok: true,
    tokenHash,
    tokenSuffix: record.tokenSuffix,
    isNewDevice,
    deviceLabel: record.deviceLabel,
    platform: record.platform,
    preferences: record.preferences,
    welcomeTriggered,
    welcomeStatus,
  };
}

export async function unregisterDeviceToken(params: {
  uid: string;
  token?: string;
  tokenHash?: string;
}): Promise<{ ok: boolean; removed: boolean; error?: string }> {
  const uid = String(params.uid || '').trim();
  const targetHash = params.tokenHash
    ? String(params.tokenHash).trim()
    : params.token
    ? hashPushToken(String(params.token).trim())
    : '';

  if (!uid || !targetHash) {
    return { ok: false, removed: false, error: 'Missing device identifier.' };
  }

  const devices = await loadAllDevices();
  const target = devices.find((d) => d.tokenHash === targetHash);
  if (!target) {
    return { ok: true, removed: false };
  }
  if (target.uid !== uid) {
    return { ok: false, removed: false, error: 'Forbidden: cannot remove another user device.' };
  }
  await deleteDeviceByHash(targetHash);
  return { ok: true, removed: true };
}

export async function updateDevicePreferences(params: {
  uid: string;
  tokenHash?: string;
  token?: string;
  enabled?: boolean;
  preferences?: Partial<PushPreferences>;
}): Promise<{ ok: true; updatedCount: number; preferences: PushPreferences } | { ok: false; error: string }> {
  const uid = String(params.uid || '').trim();
  if (!uid) return { ok: false, error: 'Authentication required.' };

  const targetHash = params.tokenHash
    ? String(params.tokenHash).trim()
    : params.token
    ? hashPushToken(String(params.token).trim())
    : '';

  const devices = await loadAllDevices();
  const mine = targetHash
    ? devices.filter((d) => d.uid === uid && d.tokenHash === targetHash)
    : devices.filter((d) => d.uid === uid);

  if (mine.length === 0) {
    return {
      ok: true,
      updatedCount: 0,
      preferences: normalizePreferences(params.preferences),
    };
  }

  const db = await getPrimaryAdminDb().catch(() => null);
  const nowIso = new Date().toISOString();
  let lastPrefs: PushPreferences = mine[0].preferences;

  for (const dev of mine) {
    const nextPrefs = params.preferences
      ? normalizePreferences({ ...dev.preferences, ...params.preferences })
      : dev.preferences;
    const updated: PushDeviceRecord = {
      ...dev,
      enabled: params.enabled !== undefined ? Boolean(params.enabled) : dev.enabled,
      preferences: nextPrefs,
      updatedAtIso: nowIso,
    };
    localStore.devices[dev.tokenHash] = updated;
    lastPrefs = nextPrefs;
    if (db) {
      try {
        await db.collection('pushDevices').doc(dev.tokenHash).set(updated, { merge: true });
      } catch {
        // Local mirror kept
      }
    }
  }
  persistLocalStore();

  return { ok: true, updatedCount: mine.length, preferences: lastPrefs };
}

export async function listMyPushDevices(uid: string): Promise<{
  devices: Array<{
    tokenHash: string;
    tokenSuffix: string;
    platform: string;
    deviceLabel: string;
    enabled: boolean;
    preferences: PushPreferences;
    updatedAtIso: string;
    lastSeenIso: string;
  }>;
  preferences: PushPreferences;
}> {
  const devices = await loadAllDevices();
  const mine = devices
    .filter((d) => d.uid === uid)
    .sort((a, b) => Date.parse(b.updatedAtIso || '') - Date.parse(a.updatedAtIso || ''));

  return {
    devices: mine.map((d) => ({
      tokenHash: d.tokenHash,
      tokenSuffix: d.tokenSuffix,
      platform: d.platform,
      deviceLabel: d.deviceLabel,
      enabled: d.enabled,
      preferences: normalizePreferences(d.preferences),
      updatedAtIso: d.updatedAtIso,
      lastSeenIso: d.lastSeenIso,
    })),
    preferences: mine[0] ? normalizePreferences(mine[0].preferences) : { ...DEFAULT_PREFERENCES },
  };
}

export async function sendPushNotification(params: {
  eventId?: string;
  category: PushCategory;
  title: string;
  body: string;
  url?: string;
  targetType: 'all' | 'selected' | 'single' | 'test';
  targetUids?: string[];
  createdBy: string;
  skipPreferenceCheckForTest?: boolean;
  skipIdempotency?: boolean;
  textOnly?: boolean;
}): Promise<PushHistoryRecord> {
  const settings = await getPushConfig();
  const category = normalizeCategory(params.category);
  const title = String(params.title || '').trim().slice(0, 90);
  const body = String(params.body || '').trim().slice(0, 260);
  const safeUrl = sanitizePushUrl(params.url);
  const eventId = sanitizeEventId(
    params.eventId || `${category}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`
  );
  const targetUids = Array.from(
    new Set((params.targetUids || []).map((u) => String(u || '').trim()).filter(Boolean))
  );
  const createdAtIso = new Date().toISOString();

  if (!title || !body) {
    const failedRec: PushHistoryRecord = {
      eventId,
      category,
      title,
      body,
      url: safeUrl,
      targetType: params.targetType,
      targetUids,
      attemptedCount: 0,
      sentCount: 0,
      failureCount: 0,
      skippedCount: 0,
      prunedTokensCount: 0,
      status: 'failed',
      note: 'Notification title and message are required.',
      errors: [],
      createdBy: params.createdBy,
      createdAtIso,
    };
    return failedRec;
  }

  // Enforce idempotency unless explicitly bypassed for an ad-hoc manual test
  if (!params.skipIdempotency) {
    const claimed = await claimIdempotencyKey(eventId, category);
    if (!claimed) {
      return {
        eventId,
        category,
        title,
        body,
        url: safeUrl,
        targetType: params.targetType,
        targetUids,
        attemptedCount: 0,
        sentCount: 0,
        failureCount: 0,
        skippedCount: 0,
        prunedTokensCount: 0,
        status: 'duplicate',
        note: `Duplicate event ignored (idempotency key "${eventId}" already processed).`,
        errors: [],
        createdBy: params.createdBy,
        createdAtIso,
      };
    }
  }

  // Global category kill switch (never bypassed except explicit manual test)
  if (params.targetType !== 'test' && !settings.categories[category]) {
    const rec: PushHistoryRecord = {
      eventId,
      category,
      title,
      body,
      url: safeUrl,
      targetType: params.targetType,
      targetUids,
      attemptedCount: 0,
      sentCount: 0,
      failureCount: 0,
      skippedCount: 0,
      prunedTokensCount: 0,
      status: 'skipped',
      note: `Category "${category}" is disabled in Admin Push Settings.`,
      errors: [],
      createdBy: params.createdBy,
      createdAtIso,
    };
    await updateIdempotencyStatus(eventId, 'skipped');
    await recordPushHistory(rec);
    return rec;
  }

  const allDevices = await loadAllDevices();
  let candidateDevices = allDevices.filter((d) => d.enabled === true && isValidFcmTokenFormat(d.token));

  if (params.targetType === 'selected' || params.targetType === 'single' || params.targetType === 'test') {
    const uidSet = new Set(targetUids);
    candidateDevices = candidateDevices.filter((d) => uidSet.has(d.uid));
  }

  const beforePrefCount = candidateDevices.length;
  const eligibleDevices = params.skipPreferenceCheckForTest
    ? candidateDevices
    : candidateDevices.filter((d) => normalizePreferences(d.preferences)[category] !== false);
  const skippedCount = Math.max(0, beforePrefCount - eligibleDevices.length);

  if (eligibleDevices.length === 0) {
    const rec: PushHistoryRecord = {
      eventId,
      category,
      title,
      body,
      url: safeUrl,
      targetType: params.targetType,
      targetUids,
      attemptedCount: 0,
      sentCount: 0,
      failureCount: 0,
      skippedCount,
      prunedTokensCount: 0,
      status: 'skipped',
      note:
        targetUids.length > 0
          ? 'No opted-in registered FCM devices found for the selected user(s).'
          : 'No opted-in registered FCM devices found for this category.',
      errors: [],
      createdBy: params.createdBy,
      createdAtIso,
    };
    await updateIdempotencyStatus(eventId, 'skipped');
    await recordPushHistory(rec);
    return rec;
  }

  const adminApp = await getPrimaryAdminApp();
  if (!adminApp) {
    const rec: PushHistoryRecord = {
      eventId,
      category,
      title,
      body,
      url: safeUrl,
      targetType: params.targetType,
      targetUids,
      attemptedCount: eligibleDevices.length,
      sentCount: 0,
      failureCount: eligibleDevices.length,
      skippedCount,
      prunedTokensCount: 0,
      status: 'failed',
      note: 'Firebase Admin SDK is not initialized for project swaribet. Upload a valid service-account JSON.',
      errors: [
        {
          uid: '',
          tokenSuffix: '',
          code: 'admin-sdk-uninitialized',
          message: 'Primary Firebase Admin app unavailable.',
          pruned: false,
        },
      ],
      createdBy: params.createdBy,
      createdAtIso,
    };
    await updateIdempotencyStatus(eventId, 'failed');
    await recordPushHistory(rec);
    return rec;
  }

  const { getMessaging } = await import('firebase-admin/messaging');
  const messaging = getMessaging(adminApp);
  const isTextOnly = Boolean(params.textOnly);
  const iconUrl = isTextOnly ? '' : resolveNotificationIcon();
  const absLink = resolveAbsoluteClickUrl(safeUrl);
  const requireInteraction = true;

  let sentCount = 0;
  let failureCount = 0;
  let prunedTokensCount = 0;
  const collectedErrors: PushHistoryRecord['errors'] = [];

  for (let i = 0; i < eligibleDevices.length; i += MAX_FCM_MULTICAST_BATCH) {
    const chunk = eligibleDevices.slice(i, i + MAX_FCM_MULTICAST_BATCH);
    const tokens = chunk.map((d) => d.token);

    try {
      const badgeUrl = isTextOnly
        ? ''
        : (() => {
            try {
              return `${new URL(iconUrl).origin}/api/app-badge.png?size=96`;
            } catch {
              return 'https://swaribet.shop/api/app-badge.png?size=96';
            }
          })();
      const response = await messaging.sendEachForMulticast({
        tokens,
        notification: {
          title,
          body,
        },
        data: {
          eventId,
          category,
          title,
          body,
          url: safeUrl,
          ...(isTextOnly ? { textOnly: 'true' } : { icon: iconUrl, badge: badgeUrl }),
          tag: eventId,
          requireInteraction: 'true',
          urgency: 'high',
        },
        android: {
          priority: 'high',
          ttl: 86400 * 1000,
          notification: {
            title,
            body,
            ...(isTextOnly ? {} : { icon: iconUrl }),
            sound: 'default',
            priority: 'max',
            visibility: 'public',
            defaultVibrateTimings: false,
            vibrateTimingsMillis: [300, 120, 300, 120, 450],
          },
        },
        webpush: {
          headers: {
            Urgency: 'high',
            TTL: '86400',
          },
          notification: {
            title,
            body,
            ...(isTextOnly ? {} : { icon: iconUrl, badge: badgeUrl }),
            tag: eventId,
            renotify: true,
            requireInteraction,
            silent: false,
            vibrate: [300, 120, 300, 120, 450],
            data: {
              url: safeUrl,
              eventId,
              category,
              ...(isTextOnly ? { textOnly: true } : {}),
            },
          },
          fcmOptions: {
            link: absLink,
          },
        },
      });

      sentCount += response.successCount;
      failureCount += response.failureCount;

      for (let idx = 0; idx < response.responses.length; idx += 1) {
        const resItem = response.responses[idx];
        if (!resItem.success) {
          const dev = chunk[idx];
          const errCode = String(resItem.error?.code || 'unknown');
          const errMsg = sanitizeErrorMessage(resItem.error?.message || 'FCM send failed');
          const shouldPrune = isInvalidTokenErrorCode(errCode);
          if (shouldPrune) {
            prunedTokensCount += 1;
            await deleteDeviceByHash(dev.tokenHash);
          }
          const summaryErr = {
            uid: dev.uid,
            tokenSuffix: dev.tokenSuffix,
            code: errCode,
            message: errMsg,
            pruned: shouldPrune,
          };
          collectedErrors.push(summaryErr);
          await recordPushError({
            id: `err_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
            eventId,
            category,
            uid: dev.uid,
            tokenHash: dev.tokenHash,
            tokenSuffix: dev.tokenSuffix,
            code: errCode,
            message: errMsg,
            pruned: shouldPrune,
            createdAtIso: new Date().toISOString(),
          });
        }
      }
    } catch (batchErr) {
      const errCode = String((batchErr as { code?: string })?.code || 'fcm-batch-error');
      const errMsg = sanitizeErrorMessage(
        batchErr instanceof Error ? batchErr.message : String(batchErr)
      );
      failureCount += chunk.length;
      collectedErrors.push({
        uid: '',
        tokenSuffix: '',
        code: errCode,
        message: errMsg,
        pruned: false,
      });
      await recordPushError({
        id: `err_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        eventId,
        category,
        uid: '',
        tokenHash: '',
        tokenSuffix: '',
        code: errCode,
        message: errMsg,
        pruned: false,
        createdAtIso: new Date().toISOString(),
      });
    }
  }

  const finalStatus: PushHistoryRecord['status'] =
    sentCount > 0 && failureCount === 0
      ? 'sent'
      : sentCount > 0 && failureCount > 0
      ? 'partial'
      : 'failed';

  const record: PushHistoryRecord = {
    eventId,
    category,
    title,
    body,
    url: safeUrl,
    targetType: params.targetType,
    targetUids,
    attemptedCount: eligibleDevices.length,
    sentCount,
    failureCount,
    skippedCount,
    prunedTokensCount,
    status: finalStatus,
    note:
      finalStatus === 'sent'
        ? `Delivered via FCM HTTP v1 to ${sentCount} device(s).`
        : finalStatus === 'partial'
        ? `Delivered to ${sentCount} device(s); ${failureCount} failed${prunedTokensCount > 0 ? ` (${prunedTokensCount} expired token(s) removed)` : ''}.`
        : `All ${failureCount} delivery attempt(s) failed${prunedTokensCount > 0 ? ` (${prunedTokensCount} expired token(s) removed)` : ''}.`,
    errors: collectedErrors.slice(0, 25),
    createdBy: params.createdBy,
    createdAtIso,
  };

  await updateIdempotencyStatus(eventId, finalStatus);
  await recordPushHistory(record);
  return record;
}

export async function sendVerifiedDepositNotification(params: {
  uid: string;
  reference: string;
  amount: number;
  currency: string;
  receiptNumber?: string;
}): Promise<PushHistoryRecord | null> {
  if (!params.uid || !params.reference || !(params.amount > 0)) return null;
  const displayRef = params.receiptNumber || params.reference;
  const formattedAmt = Number(params.amount).toLocaleString('en-KE', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
  return sendPushNotification({
    eventId: `deposit_${params.reference}`,
    category: 'deposits',
    title: 'Deposit Successful!',
    body: `${params.currency || 'KES'} ${formattedAmt} has been credited to your SwariBet wallet (Ref: ${displayRef}).`,
    url: '/profile',
    targetType: 'single',
    targetUids: [params.uid],
    createdBy: 'system:verified-deposit',
  });
}

export async function sendVerifiedBetStatusNotification(params: {
  uid: string;
  betId: string;
}): Promise<{ ok: boolean; record?: PushHistoryRecord; error?: string }> {
  const uid = String(params.uid || '').trim();
  const betId = String(params.betId || '').trim();
  if (!uid || !betId) {
    return { ok: false, error: 'Missing bet identifier.' };
  }

  const db = await getPrimaryAdminDb();
  if (!db) {
    return { ok: false, error: 'Primary Firestore unavailable for bet verification.' };
  }

  try {
    const betSnap = await db.collection('users').doc(uid).collection('bets').doc(betId).get();
    if (!betSnap.exists) {
      return { ok: false, error: 'Bet record not found.' };
    }
    const betData = betSnap.data() as {
      status?: string;
      ticketCode?: string;
      potentialWin?: number;
      cashoutValue?: number;
      stake?: number;
    };
    const status = String(betData.status || '').toLowerCase();
    if (status !== 'won' && status !== 'lost' && status !== 'cashed_out') {
      return { ok: false, error: 'Bet is not settled yet; notification withheld.' };
    }

    const ticket = String(betData.ticketCode || betId.slice(0, 8)).slice(0, 28);
    let title = 'Bet Status Updated';
    let body = `Your ticket ${ticket} status changed to ${status.replace('_', ' ')}.`;
    if (status === 'won') {
      const winAmt = Number(betData.potentialWin || 0).toLocaleString('en-KE', {
        maximumFractionDigits: 2,
      });
      title = `You Won! Ticket ${ticket}`;
      body = `Congratulations! Ticket ${ticket} won KES ${winAmt} and is credited to your wallet.`;
    } else if (status === 'cashed_out') {
      const cashAmt = Number(betData.cashoutValue || 0).toLocaleString('en-KE', {
        maximumFractionDigits: 2,
      });
      title = `Cash Out Confirmed — ${ticket}`;
      body = `Ticket ${ticket} was cashed out for KES ${cashAmt}.`;
    } else if (status === 'lost') {
      title = `Ticket Settled — ${ticket}`;
      body = `Ticket ${ticket} has settled. View your bet slip history in My Bets.`;
    }

    const record = await sendPushNotification({
      eventId: `bet_${betId}_${status}`,
      category: 'bets',
      title,
      body,
      url: '/mybets',
      targetType: 'single',
      targetUids: [uid],
      createdBy: 'system:verified-bet-status',
    });
    return { ok: true, record };
  } catch (err) {
    return {
      ok: false,
      error: sanitizeErrorMessage(err instanceof Error ? err.message : String(err)),
    };
  }
}

export async function sendVerifiedAccountUpdateNotification(params: {
  uid: string;
  eventId: string;
  title: string;
  body: string;
  url?: string;
}): Promise<PushHistoryRecord> {
  return sendPushNotification({
    eventId: params.eventId,
    category: 'account',
    title: params.title,
    body: params.body,
    url: params.url || '/profile',
    targetType: 'single',
    targetUids: [params.uid],
    createdBy: 'system:account-update',
  });
}

export async function getAdminPushOverview(): Promise<{
  projectInfo: {
    projectId: string;
    senderId: string;
    domain: string;
    databaseId: string;
    appName: string;
    credentialSource: 'service_account' | 'adc' | 'none';
  };
  settings: PushSettings;
  vapidConfigured: boolean;
  stats: {
    totalDevices: number;
    activeDevices: number;
    optedInUsers: number;
    totalSent: number;
    totalFailures: number;
    prunedTokens: number;
    byPlatform: Record<string, number>;
    byCategoryOptIn: Record<PushCategory, number>;
  };
  users: Array<{
    uid: string;
    email: string;
    displayName: string;
    deviceCount: number;
    activeDeviceCount: number;
    platforms: string[];
    tokenSuffixes: string[];
    lastSeenIso: string;
    preferences: PushPreferences;
  }>;
  history: PushHistoryRecord[];
  errors: PushDeliveryErrorRecord[];
}> {
  const [settings, devices] = await Promise.all([getPushConfig(), loadAllDevices()]);

  // Refresh history & errors from Primary Firestore when available
  let history = localStore.history;
  let errors = localStore.errors;
  try {
    const db = await getPrimaryAdminDb();
    if (db) {
      const [histSnap, errSnap] = await Promise.all([
        db.collection('pushHistory').orderBy('createdAtIso', 'desc').limit(50).get(),
        db.collection('pushErrors').orderBy('createdAtIso', 'desc').limit(60).get(),
      ]);
      if (!histSnap.empty) {
        history = histSnap.docs.map((d) => d.data() as PushHistoryRecord);
      }
      if (!errSnap.empty) {
        errors = errSnap.docs.map((d) => d.data() as PushDeliveryErrorRecord);
      }
    }
  } catch {
    // Use local mirror
  }

  const byPlatform: Record<string, number> = {};
  const catCounts: Record<PushCategory, number> = {
    welcome: 0,
    deposits: 0,
    bets: 0,
    account: 0,
    announcements: 0,
  };

  const userMap = new Map<
    string,
    {
      uid: string;
      email: string;
      displayName: string;
      deviceCount: number;
      activeDeviceCount: number;
      platforms: Set<string>;
      tokenSuffixes: string[];
      lastSeenIso: string;
      preferences: PushPreferences;
    }
  >();

  let activeDevices = 0;
  for (const dev of devices) {
    if (dev.enabled) {
      activeDevices += 1;
      byPlatform[dev.platform] = (byPlatform[dev.platform] || 0) + 1;
      const prefs = normalizePreferences(dev.preferences);
      for (const cat of ALL_PUSH_CATEGORIES) {
        if (prefs[cat]) catCounts[cat] += 1;
      }
    }
    const existing = userMap.get(dev.uid);
    if (!existing) {
      userMap.set(dev.uid, {
        uid: dev.uid,
        email: dev.email || '',
        displayName: dev.displayName || '',
        deviceCount: 1,
        activeDeviceCount: dev.enabled ? 1 : 0,
        platforms: new Set([dev.platform]),
        tokenSuffixes: [dev.tokenSuffix],
        lastSeenIso: dev.lastSeenIso,
        preferences: normalizePreferences(dev.preferences),
      });
    } else {
      existing.deviceCount += 1;
      if (dev.enabled) existing.activeDeviceCount += 1;
      existing.platforms.add(dev.platform);
      if (existing.tokenSuffixes.length < 5) existing.tokenSuffixes.push(dev.tokenSuffix);
      if (Date.parse(dev.lastSeenIso || '') > Date.parse(existing.lastSeenIso || '')) {
        existing.lastSeenIso = dev.lastSeenIso;
      }
      if (!existing.email && dev.email) existing.email = dev.email;
      if (!existing.displayName && dev.displayName) existing.displayName = dev.displayName;
    }
  }

  let totalSent = 0;
  let totalFailures = 0;
  let prunedTokens = 0;
  for (const h of history) {
    totalSent += Number(h.sentCount || 0);
    totalFailures += Number(h.failureCount || 0);
    prunedTokens += Number(h.prunedTokensCount || 0);
  }

  const pInfo = getPrimaryProjectInfo();

  return {
    projectInfo: {
      projectId: pInfo.projectId || PUSH_PROJECT_ID,
      senderId: PUSH_SENDER_ID,
      domain: PUSH_DOMAIN,
      databaseId: pInfo.databaseId,
      appName: pInfo.appName,
      credentialSource: getPrimaryCredentialSource(),
    },
    settings,
    vapidConfigured: Boolean(settings.vapidPublicKey),
    stats: {
      totalDevices: devices.length,
      activeDevices,
      optedInUsers: Array.from(userMap.values()).filter((u) => u.activeDeviceCount > 0).length,
      totalSent,
      totalFailures,
      prunedTokens,
      byPlatform,
      byCategoryOptIn: catCounts,
    },
    users: Array.from(userMap.values())
      .map((u) => ({
        uid: u.uid,
        email: u.email,
        displayName: u.displayName,
        deviceCount: u.deviceCount,
        activeDeviceCount: u.activeDeviceCount,
        platforms: Array.from(u.platforms),
        tokenSuffixes: u.tokenSuffixes,
        lastSeenIso: u.lastSeenIso,
        preferences: u.preferences,
      }))
      .sort((a, b) => Date.parse(b.lastSeenIso || '') - Date.parse(a.lastSeenIso || '')),
    history: history.slice(0, 50),
    errors: errors.slice(0, 60),
  };
}
