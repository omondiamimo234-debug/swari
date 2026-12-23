import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type { Firestore, FieldValue as FieldValueType } from 'firebase-admin/firestore';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PRIVATE_DIR = path.resolve(__dirname, 'private');
const SERVICE_ACCOUNT_FILENAME = 'firebase-service-account.json';
const SERVICE_ACCOUNT_PATH = path.resolve(PRIVATE_DIR, SERVICE_ACCOUNT_FILENAME);
const FIREBASE_ENV_FILENAME = 'firebase-env.json';
const FIREBASE_ENV_PATH = path.resolve(PRIVATE_DIR, FIREBASE_ENV_FILENAME);
const HTACCESS_PATH = path.resolve(PRIVATE_DIR, '.htaccess');
const MAX_SERVICE_ACCOUNT_BYTES = 32 * 1024;

export interface StoredFirebaseEnv {
  projectId?: string;
  databaseId?: string;
  secondaryProjectId?: string;
  secondaryDatabaseId?: string;
  vapidKey?: string;
  viteVapidKey?: string;
  updatedAtIso?: string;
}

export interface DualDbConfig {
  projectId: string;
  primaryDatabaseId: string;
  secondaryProjectId: string;
  secondaryDatabaseId: string;
}

export interface DbHealthStatus {
  projectId?: string;
  databaseId: string;
  configured: boolean;
  status: 'ok' | 'permission_denied' | 'not_configured' | 'error';
  message?: string;
}

export interface DbDiagnosticResult {
  role: 'primary' | 'secondary' | 'service_account';
  appName: string;
  projectId: string;
  databaseId: string;
  collectionPath: string;
  sdk: 'firebase-admin';
  credentialSource: 'service_account' | 'adc' | 'none';
  configured: boolean;
  status:
    | 'ok'
    | 'permission_denied'
    | 'unauthenticated'
    | 'not_found'
    | 'unavailable'
    | 'deadline_exceeded'
    | 'not_configured'
    | 'error';
  docExists?: boolean;
  code?: string | number | null;
  details?: string;
  message?: string;
  latencyMs: number;
}

export interface ServiceAccountMetadata {
  configured: boolean;
  activeSource: 'service_account' | 'adc' | 'none';
  projectId: string;
  clientEmail: string;
  privateKeyId: string;
  storageLabel: string;
  updatedAtIso: string;
}

interface ParsedServiceAccount {
  type: string;
  project_id: string;
  private_key_id?: string;
  private_key: string;
  client_email: string;
  client_id?: string;
  auth_uri?: string;
  token_uri?: string;
  auth_provider_x509_cert_url?: string;
  client_x509_cert_url?: string;
  universe_domain?: string;
}

let configSet = false;
let sdkLoaded = false;
let sdkInitPromise: Promise<void> | null = null;
let fieldValueRef: typeof FieldValueType | null = null;
let activeAuthSource: 'service_account' | 'adc' | 'none' = 'none';
let currentConfig: DualDbConfig = {
  projectId: '',
  primaryDatabaseId: '',
  secondaryProjectId: '',
  secondaryDatabaseId: '',
};
let primaryDb: Firestore | null = null;
let secondaryDb: Firestore | null = null;
let serviceAccountDb: Firestore | null = null;
let primaryAppName = '';
let secondaryAppName = '';
let serviceAccountAppName = '';
let serviceAccountProjectId = '';

function isPathInsidePrivateDir(targetPath: string): boolean {
  const resolved = path.resolve(targetPath);
  return resolved.startsWith(PRIVATE_DIR + path.sep);
}

function ensurePrivateDirectoryProtected(): void {
  if (!fs.existsSync(PRIVATE_DIR)) {
    fs.mkdirSync(PRIVATE_DIR, { recursive: true, mode: 0o700 });
  }
  try {
    fs.chmodSync(PRIVATE_DIR, 0o700);
  } catch {
    // Non-fatal on filesystems without POSIX chmod
  }
  if (isPathInsidePrivateDir(HTACCESS_PATH) && !fs.existsSync(HTACCESS_PATH)) {
    const htaccess = [
      '# Block direct HTTP access to private server credentials',
      '<IfModule mod_authz_core.c>',
      '  Require all denied',
      '</IfModule>',
      '<IfModule !mod_authz_core.c>',
      '  Order allow,deny',
      '  Deny from all',
      '</IfModule>',
      '',
    ].join('\n');
    try {
      fs.writeFileSync(HTACCESS_PATH, htaccess, { mode: 0o600 });
    } catch {
      // Non-fatal
    }
  }
}

export function validateServiceAccountJson(
  rawInput: unknown
): { ok: true; data: ParsedServiceAccount } | { ok: false; error: string } {
  let obj: unknown = rawInput;
  if (typeof rawInput === 'string') {
    const trimmed = rawInput.trim();
    if (!trimmed) {
      return { ok: false, error: 'Paste your Firebase service-account JSON or choose a .json file.' };
    }
    if (Buffer.byteLength(trimmed, 'utf8') > MAX_SERVICE_ACCOUNT_BYTES) {
      return { ok: false, error: 'Service-account JSON file is too large (max 32 KB).' };
    }
    try {
      obj = JSON.parse(trimmed);
    } catch {
      return { ok: false, error: 'Invalid JSON syntax. Re-export the key from Firebase Console → Service accounts.' };
    }
  } else if (rawInput && typeof rawInput === 'object') {
    const serialized = JSON.stringify(rawInput);
    if (Buffer.byteLength(serialized, 'utf8') > MAX_SERVICE_ACCOUNT_BYTES) {
      return { ok: false, error: 'Service-account JSON file is too large (max 32 KB).' };
    }
  } else {
    return { ok: false, error: 'Provide a valid Firebase service-account JSON object.' };
  }

  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return { ok: false, error: 'Service-account JSON must be a JSON object.' };
  }
  const rec = obj as Record<string, unknown>;
  const type = String(rec.type || '').trim();
  const projectId = String(rec.project_id || '').trim();
  const clientEmail = String(rec.client_email || '').trim();
  const privateKey = String(rec.private_key || '').replace(/\\n/g, '\n').trim();
  const privateKeyId = String(rec.private_key_id || '').trim();

  if (type !== 'service_account') {
    return { ok: false, error: 'Expected "type": "service_account" in the JSON file.' };
  }
  if (!/^[a-z0-9][a-z0-9-]{4,62}$/.test(projectId)) {
    return { ok: false, error: 'Missing or invalid "project_id" in service-account JSON.' };
  }
  if (!clientEmail.includes('@') || !clientEmail.includes('.iam.gserviceaccount.com')) {
    return {
      ok: false,
      error: 'Missing or invalid "client_email" (expected a *.iam.gserviceaccount.com address).',
    };
  }
  if (
    !privateKey.includes('-----BEGIN PRIVATE KEY-----') ||
    !privateKey.includes('-----END PRIVATE KEY-----')
  ) {
    return { ok: false, error: 'Missing or invalid PEM "private_key" in service-account JSON.' };
  }

  const sanitized: ParsedServiceAccount = {
    type: 'service_account',
    project_id: projectId,
    private_key: privateKey.endsWith('\n') ? privateKey : `${privateKey}\n`,
    client_email: clientEmail,
    ...(privateKeyId ? { private_key_id: privateKeyId.slice(0, 128) } : {}),
    ...(rec.client_id ? { client_id: String(rec.client_id).slice(0, 64) } : {}),
    ...(rec.auth_uri ? { auth_uri: String(rec.auth_uri).slice(0, 200) } : {}),
    ...(rec.token_uri ? { token_uri: String(rec.token_uri).slice(0, 200) } : {}),
    ...(rec.auth_provider_x509_cert_url
      ? { auth_provider_x509_cert_url: String(rec.auth_provider_x509_cert_url).slice(0, 200) }
      : {}),
    ...(rec.client_x509_cert_url
      ? { client_x509_cert_url: String(rec.client_x509_cert_url).slice(0, 240) }
      : {}),
    ...(rec.universe_domain ? { universe_domain: String(rec.universe_domain).slice(0, 120) } : {}),
  };

  return { ok: true, data: sanitized };
}

function parseEnvServiceAccount(envValue: string | undefined): ParsedServiceAccount | null {
  const trimmed = String(envValue || '').trim();
  if (!trimmed) return null;
  const candidates = [trimmed];
  if (!trimmed.startsWith('{')) {
    try {
      const decoded = Buffer.from(trimmed, 'base64').toString('utf8').trim();
      if (decoded.startsWith('{')) candidates.push(decoded);
    } catch {
      // Not base64
    }
  }
  for (const candidate of candidates) {
    const validated = validateServiceAccountJson(candidate);
    if (validated.ok) return validated.data;
  }
  return null;
}

const SECONDARY_SERVICE_ACCOUNT_FILENAME = 'firebase-secondary-service-account.json';
const SECONDARY_SERVICE_ACCOUNT_PATH = path.resolve(PRIVATE_DIR, SECONDARY_SERVICE_ACCOUNT_FILENAME);

function readStoredServiceAccount(): {
  data: ParsedServiceAccount;
  updatedAtIso: string;
  storageLabel: string;
} | null {
  // 1. Uploaded file in server-only private/ folder
  try {
    if (isPathInsidePrivateDir(SERVICE_ACCOUNT_PATH) && fs.existsSync(SERVICE_ACCOUNT_PATH)) {
      const raw = fs.readFileSync(SERVICE_ACCOUNT_PATH, 'utf8');
      const validated = validateServiceAccountJson(raw);
      if (validated.ok) {
        const stats = fs.statSync(SERVICE_ACCOUNT_PATH);
        return {
          data: validated.data,
          updatedAtIso: stats.mtime.toISOString(),
          storageLabel: 'private/firebase-service-account.json',
        };
      }
    }
  } catch {
    // Fall through to env var
  }

  // 2. Server-only environment variable (raw JSON or base64) for deployed production hosts
  const envSa =
    parseEnvServiceAccount(process.env.FIREBASE_SERVICE_ACCOUNT_JSON) ||
    parseEnvServiceAccount(process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON);
  if (envSa) {
    return {
      data: envSa,
      updatedAtIso: '',
      storageLabel: process.env.FIREBASE_SERVICE_ACCOUNT_JSON
        ? 'env:FIREBASE_SERVICE_ACCOUNT_JSON'
        : 'env:GOOGLE_APPLICATION_CREDENTIALS_JSON',
    };
  }
  return null;
}

function readStoredSecondaryServiceAccount(): {
  data: ParsedServiceAccount;
  updatedAtIso: string;
  storageLabel: string;
} | null {
  try {
    if (
      isPathInsidePrivateDir(SECONDARY_SERVICE_ACCOUNT_PATH) &&
      fs.existsSync(SECONDARY_SERVICE_ACCOUNT_PATH)
    ) {
      const raw = fs.readFileSync(SECONDARY_SERVICE_ACCOUNT_PATH, 'utf8');
      const validated = validateServiceAccountJson(raw);
      if (validated.ok) {
        const stats = fs.statSync(SECONDARY_SERVICE_ACCOUNT_PATH);
        return {
          data: validated.data,
          updatedAtIso: stats.mtime.toISOString(),
          storageLabel: 'private/firebase-secondary-service-account.json',
        };
      }
    }
  } catch {
    // Fall through to env var
  }

  const envSa = parseEnvServiceAccount(process.env.FIREBASE_SECONDARY_SERVICE_ACCOUNT_JSON);
  if (envSa) {
    return {
      data: envSa,
      updatedAtIso: '',
      storageLabel: 'env:FIREBASE_SECONDARY_SERVICE_ACCOUNT_JSON',
    };
  }
  return null;
}

export function getSecondaryServiceAccountStatus(): ServiceAccountMetadata {
  const stored = readStoredSecondaryServiceAccount();
  if (stored) {
    return {
      configured: true,
      activeSource: 'service_account',
      projectId: stored.data.project_id,
      clientEmail: stored.data.client_email,
      privateKeyId: stored.data.private_key_id || '',
      storageLabel: stored.storageLabel,
      updatedAtIso: stored.updatedAtIso,
    };
  }
  return {
    configured: false,
    activeSource: secondaryDb ? 'adc' : 'none',
    projectId: currentConfig.secondaryProjectId || DEFAULT_SECONDARY_PROJECT_ID,
    clientEmail: '',
    privateKeyId: '',
    storageLabel: 'private/firebase-secondary-service-account.json',
    updatedAtIso: '',
  };
}

export function getServiceAccountStatus(): ServiceAccountMetadata {
  const stored = readStoredServiceAccount();
  if (stored) {
    return {
      configured: true,
      activeSource: 'service_account',
      projectId: stored.data.project_id,
      clientEmail: stored.data.client_email,
      privateKeyId: stored.data.private_key_id || '',
      storageLabel: stored.storageLabel,
      updatedAtIso: stored.updatedAtIso,
    };
  }
  return {
    configured: false,
    activeSource: primaryDb || secondaryDb ? 'adc' : 'none',
    projectId: currentConfig.projectId || '',
    clientEmail: '',
    privateKeyId: '',
    storageLabel: 'private/firebase-service-account.json',
    updatedAtIso: '',
  };
}

export async function saveServiceAccountJson(
  rawInput: unknown,
  target: 'primary' | 'secondary' = 'primary'
): Promise<{ ok: true; metadata: ServiceAccountMetadata } | { ok: false; error: string }> {
  const validated = validateServiceAccountJson(rawInput);
  if (!validated.ok) {
    return validated;
  }
  const destFilename =
    target === 'secondary' ? SECONDARY_SERVICE_ACCOUNT_FILENAME : SERVICE_ACCOUNT_FILENAME;
  const destPath =
    target === 'secondary' ? SECONDARY_SERVICE_ACCOUNT_PATH : SERVICE_ACCOUNT_PATH;

  if (!isPathInsidePrivateDir(destPath)) {
    return { ok: false, error: 'Invalid server credential path.' };
  }
  ensurePrivateDirectoryProtected();
  const tempPath = path.resolve(PRIVATE_DIR, `.${destFilename}.${process.pid}.tmp`);
  if (!isPathInsidePrivateDir(tempPath)) {
    return { ok: false, error: 'Invalid temporary credential path.' };
  }
  fs.writeFileSync(tempPath, JSON.stringify(validated.data, null, 2), { mode: 0o600 });
  fs.renameSync(tempPath, destPath);
  try {
    fs.chmodSync(destPath, 0o600);
  } catch {
    // Non-fatal
  }

  await reinitializeAdminSdk();
  return {
    ok: true,
    metadata: target === 'secondary' ? getSecondaryServiceAccountStatus() : getServiceAccountStatus(),
  };
}

export async function deleteServiceAccountJson(
  target: 'primary' | 'secondary' = 'primary'
): Promise<{ ok: true; metadata: ServiceAccountMetadata }> {
  const destPath =
    target === 'secondary' ? SECONDARY_SERVICE_ACCOUNT_PATH : SERVICE_ACCOUNT_PATH;
  if (isPathInsidePrivateDir(destPath) && fs.existsSync(destPath)) {
    fs.unlinkSync(destPath);
  }
  await reinitializeAdminSdk();
  return {
    ok: true,
    metadata: target === 'secondary' ? getSecondaryServiceAccountStatus() : getServiceAccountStatus(),
  };
}

function classifyFirestoreError(err: unknown): { status: 'permission_denied' | 'error'; message: string } {
  const rawCode = (err as { code?: string | number })?.code;
  const msg = err instanceof Error ? err.message : String(err || 'Unknown error');
  const lower = msg.toLowerCase();
  if (
    rawCode === 7 ||
    rawCode === '7' ||
    rawCode === 'permission-denied' ||
    lower.includes('permission_denied') ||
    lower.includes('permission denied') ||
    lower.includes('insufficient permissions') ||
    lower.includes('missing or insufficient permissions')
  ) {
    return {
      status: 'permission_denied',
      message:
        activeAuthSource === 'service_account'
          ? 'Uploaded service account lacks Cloud Datastore User IAM role on this project.'
          : 'Upload a service-account JSON for your project or grant roles/datastore.user in IAM.',
    };
  }
  if (lower.includes('timed out') || lower.includes('deadline_exceeded')) {
    return {
      status: 'error',
      message:
        'Firestore check timed out. On deployed hosting, set FIREBASE_SERVICE_ACCOUNT_JSON (and FIREBASE_SECONDARY_SERVICE_ACCOUNT_JSON for the 2nd DB) or upload the service-account JSON here.',
    };
  }
  return {
    status: 'error',
    message: msg.slice(0, 140),
  };
}

export const DEFAULT_PRIMARY_PROJECT_ID = 'gen-lang-client-0944318272';
export const DEFAULT_PRIMARY_DATABASE_ID = 'ai-studio-8ca8d73f-d019-4a23-bafc-1364be878146';
export const DEFAULT_SECONDARY_PROJECT_ID = '';
export const DEFAULT_SECONDARY_DATABASE_ID = '';

function readStoredFirebaseEnv(): StoredFirebaseEnv {
  try {
    if (!isPathInsidePrivateDir(FIREBASE_ENV_PATH) || !fs.existsSync(FIREBASE_ENV_PATH)) {
      return {};
    }
    const raw = JSON.parse(fs.readFileSync(FIREBASE_ENV_PATH, 'utf8')) as Record<string, unknown>;
    return {
      projectId: typeof raw.projectId === 'string' ? raw.projectId.trim() : undefined,
      databaseId: typeof raw.databaseId === 'string' ? raw.databaseId.trim() : undefined,
      secondaryProjectId:
        typeof raw.secondaryProjectId === 'string' ? raw.secondaryProjectId.trim() : undefined,
      secondaryDatabaseId:
        typeof raw.secondaryDatabaseId === 'string' ? raw.secondaryDatabaseId.trim() : undefined,
      vapidKey: typeof raw.vapidKey === 'string' ? raw.vapidKey.trim() : undefined,
      viteVapidKey: typeof raw.viteVapidKey === 'string' ? raw.viteVapidKey.trim() : undefined,
      updatedAtIso: typeof raw.updatedAtIso === 'string' ? raw.updatedAtIso : undefined,
    };
  } catch {
    return {};
  }
}

export function getStoredFirebaseEnvStatus(): {
  FIREBASE_PROJECT_ID: string;
  FIREBASE_DATABASE_ID: string;
  FIREBASE_SECONDARY_PROJECT_ID: string;
  FIREBASE_SECONDARY_DATABASE_ID: string;
  FIREBASE_VAPID_KEY: string;
  VITE_FIREBASE_VAPID_KEY: string;
  FIREBASE_SERVICE_ACCOUNT_JSON_SET: boolean;
  FIREBASE_SECONDARY_SERVICE_ACCOUNT_JSON_SET: boolean;
  updatedAtIso: string;
} {
  const stored = readStoredFirebaseEnv();
  const primarySa = getServiceAccountStatus();
  const secondarySa = getSecondaryServiceAccountStatus();
  return {
    FIREBASE_PROJECT_ID:
      stored.projectId || currentConfig.projectId || process.env.FIREBASE_PROJECT_ID || DEFAULT_PRIMARY_PROJECT_ID,
    FIREBASE_DATABASE_ID:
      stored.databaseId ||
      currentConfig.primaryDatabaseId ||
      process.env.FIREBASE_DATABASE_ID ||
      DEFAULT_PRIMARY_DATABASE_ID,
    FIREBASE_SECONDARY_PROJECT_ID:
      stored.secondaryProjectId ||
      currentConfig.secondaryProjectId ||
      process.env.FIREBASE_SECONDARY_PROJECT_ID ||
      DEFAULT_SECONDARY_PROJECT_ID,
    FIREBASE_SECONDARY_DATABASE_ID:
      stored.secondaryDatabaseId ||
      currentConfig.secondaryDatabaseId ||
      process.env.FIREBASE_SECONDARY_DATABASE_ID ||
      DEFAULT_SECONDARY_DATABASE_ID,
    FIREBASE_VAPID_KEY: stored.vapidKey || String(process.env.FIREBASE_VAPID_KEY || '').trim(),
    VITE_FIREBASE_VAPID_KEY:
      stored.viteVapidKey || String(process.env.VITE_FIREBASE_VAPID_KEY || '').trim(),
    FIREBASE_SERVICE_ACCOUNT_JSON_SET: primarySa.configured,
    FIREBASE_SECONDARY_SERVICE_ACCOUNT_JSON_SET: secondarySa.configured,
    updatedAtIso: stored.updatedAtIso || '',
  };
}

export async function saveFirebaseEnvSettings(input: {
  FIREBASE_PROJECT_ID?: string;
  FIREBASE_DATABASE_ID?: string;
  FIREBASE_SECONDARY_PROJECT_ID?: string;
  FIREBASE_SECONDARY_DATABASE_ID?: string;
  FIREBASE_VAPID_KEY?: string;
  VITE_FIREBASE_VAPID_KEY?: string;
}): Promise<{ ok: true; env: ReturnType<typeof getStoredFirebaseEnvStatus> } | { ok: false; error: string }> {
  const prev = readStoredFirebaseEnv();
  const cleanId = (v: string | undefined, fallback: string | undefined): string => {
    if (v === undefined) return String(fallback || '').trim();
    return String(v).trim().replace(/^["'`]+|["'`]+$/g, '').slice(0, 140);
  };
  const next: StoredFirebaseEnv = {
    projectId: cleanId(input.FIREBASE_PROJECT_ID, prev.projectId),
    databaseId: cleanId(input.FIREBASE_DATABASE_ID, prev.databaseId),
    secondaryProjectId: cleanId(input.FIREBASE_SECONDARY_PROJECT_ID, prev.secondaryProjectId),
    secondaryDatabaseId: cleanId(input.FIREBASE_SECONDARY_DATABASE_ID, prev.secondaryDatabaseId),
    vapidKey: cleanId(input.FIREBASE_VAPID_KEY, prev.vapidKey),
    viteVapidKey: cleanId(input.VITE_FIREBASE_VAPID_KEY, prev.viteVapidKey),
    updatedAtIso: new Date().toISOString(),
  };

  if (next.projectId && !/^[a-z0-9][a-z0-9-]{3,64}$/.test(next.projectId)) {
    return { ok: false, error: 'Invalid FIREBASE_PROJECT_ID format.' };
  }
  if (next.secondaryProjectId && !/^[a-z0-9][a-z0-9-]{3,64}$/.test(next.secondaryProjectId)) {
    return { ok: false, error: 'Invalid FIREBASE_SECONDARY_PROJECT_ID format.' };
  }

  ensurePrivateDirectoryProtected();
  const tmpPath = path.resolve(PRIVATE_DIR, `.${FIREBASE_ENV_FILENAME}.${process.pid}.tmp`);
  if (!isPathInsidePrivateDir(tmpPath) || !isPathInsidePrivateDir(FIREBASE_ENV_PATH)) {
    return { ok: false, error: 'Invalid server environment config path.' };
  }
  fs.writeFileSync(tmpPath, JSON.stringify(next, null, 2), { mode: 0o600 });
  fs.renameSync(tmpPath, FIREBASE_ENV_PATH);
  try {
    fs.chmodSync(FIREBASE_ENV_PATH, 0o600);
  } catch {
    // Non-fatal
  }

  currentConfig = {
    projectId: next.projectId || currentConfig.projectId || DEFAULT_PRIMARY_PROJECT_ID,
    primaryDatabaseId: next.databaseId || currentConfig.primaryDatabaseId || DEFAULT_PRIMARY_DATABASE_ID,
    secondaryProjectId:
      next.secondaryProjectId || currentConfig.secondaryProjectId || DEFAULT_SECONDARY_PROJECT_ID,
    secondaryDatabaseId:
      next.secondaryDatabaseId || currentConfig.secondaryDatabaseId || DEFAULT_SECONDARY_DATABASE_ID,
  };
  await reinitializeAdminSdk();
  return { ok: true, env: getStoredFirebaseEnvStatus() };
}

export function initDualFirebaseAdmin(cfg: {
  projectId: string;
  primaryDatabaseId: string;
  secondaryProjectId?: string;
  secondaryDatabaseId?: string;
}): void {
  if (configSet) return;
  const storedEnv = readStoredFirebaseEnv();
  const projectId = String(storedEnv.projectId || cfg.projectId || DEFAULT_PRIMARY_PROJECT_ID).trim();
  const primaryDatabaseId = String(
    storedEnv.databaseId || cfg.primaryDatabaseId || DEFAULT_PRIMARY_DATABASE_ID
  ).trim();
  const envSecondaryDb = String(process.env.FIREBASE_SECONDARY_DATABASE_ID || '').trim();
  const envSecondaryProject = String(process.env.FIREBASE_SECONDARY_PROJECT_ID || '').trim();
  const cfgSecondaryDb = String(cfg.secondaryDatabaseId || '').trim();
  const cfgSecondaryProject = String(cfg.secondaryProjectId || '').trim();

  const secondaryDatabaseId =
    storedEnv.secondaryDatabaseId || cfgSecondaryDb || envSecondaryDb || DEFAULT_SECONDARY_DATABASE_ID;
  const secondaryProjectId =
    storedEnv.secondaryProjectId ||
    cfgSecondaryProject ||
    envSecondaryProject ||
    (secondaryDatabaseId === DEFAULT_SECONDARY_DATABASE_ID ? DEFAULT_SECONDARY_PROJECT_ID : projectId);

  currentConfig = { projectId, primaryDatabaseId, secondaryProjectId, secondaryDatabaseId };
  configSet = true;
}

async function reinitializeAdminSdk(): Promise<void> {
  sdkLoaded = false;
  sdkInitPromise = null;
  primaryDb = null;
  secondaryDb = null;
  serviceAccountDb = null;
  primaryAppName = '';
  secondaryAppName = '';
  serviceAccountAppName = '';
  serviceAccountProjectId = '';
  activeAuthSource = 'none';

  try {
    const { deleteApp, getApps } = await import('firebase-admin/app');
    const existing = getApps().filter((a) =>
      a.name === 'uploaded-sa-db' ||
      a.name === 'uploaded-secondary-sa-db' ||
      a.name === 'primary-db' ||
      a.name === 'secondary-db' ||
      a.name === 'sa-primary-db' ||
      a.name === 'sa-secondary-db'
    );
    await Promise.allSettled(existing.map((a) => deleteApp(a)));
  } catch {
    // Safe ignore
  }
  await ensureAdminSdkInitialized();
}

async function ensureAdminSdkInitialized(): Promise<void> {
  if (sdkLoaded) return;
  if (sdkInitPromise) return sdkInitPromise;

  sdkInitPromise = (async () => {
    const { projectId, primaryDatabaseId, secondaryProjectId, secondaryDatabaseId } = currentConfig;
    const storedSa = readStoredServiceAccount();
    const storedSecondarySa = readStoredSecondaryServiceAccount();

    try {
      const [{ cert, getApp, getApps, initializeApp }, { FieldValue, getFirestore }] =
        await Promise.all([
          import('firebase-admin/app'),
          import('firebase-admin/firestore'),
        ]);
      fieldValueRef = FieldValue;

      if (storedSa) {
        const saData = storedSa.data;
        const saName = 'uploaded-sa-db';
        const saApp = getApps().some((a) => a.name === saName)
          ? getApp(saName)
          : initializeApp(
              {
                credential: cert(saData as unknown as Record<string, string>),
                projectId: saData.project_id,
              },
              saName
            );
        serviceAccountProjectId = saData.project_id;
        activeAuthSource = 'service_account';

        // Connect service account to matching configured database (primary, secondary, or default)
        if (saData.project_id === projectId) {
          primaryDb =
            primaryDatabaseId && primaryDatabaseId !== '(default)'
              ? getFirestore(saApp, primaryDatabaseId)
              : getFirestore(saApp);
          primaryAppName = saName;
          serviceAccountDb = primaryDb;
          serviceAccountAppName = saName;
        } else if (saData.project_id === secondaryProjectId) {
          secondaryDb =
            secondaryDatabaseId && secondaryDatabaseId !== '(default)'
              ? getFirestore(saApp, secondaryDatabaseId)
              : getFirestore(saApp);
          secondaryAppName = saName;
          serviceAccountDb = secondaryDb;
          serviceAccountAppName = saName;
        } else {
          serviceAccountDb = getFirestore(saApp);
          serviceAccountAppName = saName;
        }
      }

      if (storedSecondarySa && !secondaryDb) {
        const secData = storedSecondarySa.data;
        const secSaName = 'uploaded-secondary-sa-db';
        const secSaApp = getApps().some((a) => a.name === secSaName)
          ? getApp(secSaName)
          : initializeApp(
              {
                credential: cert(secData as unknown as Record<string, string>),
                projectId: secData.project_id,
              },
              secSaName
            );
        secondaryDb =
          secondaryDatabaseId && secondaryDatabaseId !== '(default)'
            ? getFirestore(secSaApp, secondaryDatabaseId)
            : getFirestore(secSaApp);
        secondaryAppName = secSaName;
      }

      // Initialize isolated named ADC apps ONLY when a real ADC credential source is likely present
      // (GCP Cloud Run / AI Studio metadata runtime or GOOGLE_APPLICATION_CREDENTIALS file).
      // On hosts like Render without FIREBASE_SERVICE_ACCOUNT_JSON, skip ADC to avoid throwing
      // "Could not load the default credentials." on every Firestore operation.
      const adcRuntimeAvailable = Boolean(
        process.env.GOOGLE_APPLICATION_CREDENTIALS ||
          process.env.K_SERVICE ||
          process.env.GOOGLE_CLOUD_PROJECT ||
          process.env.GCLOUD_PROJECT ||
          process.env.GAE_APPLICATION
      );

      if (adcRuntimeAvailable && projectId && projectId !== 'remixed-project-id') {
        const primaryAdcName = 'primary-db';
        const primaryApp = getApps().some((a) => a.name === primaryAdcName)
          ? getApp(primaryAdcName)
          : initializeApp({ projectId }, primaryAdcName);
        if (!primaryDb) {
          primaryDb =
            primaryDatabaseId && primaryDatabaseId !== '(default)'
              ? getFirestore(primaryApp, primaryDatabaseId)
              : getFirestore(primaryApp);
          primaryAppName = primaryAdcName;
          if (activeAuthSource === 'none') activeAuthSource = 'adc';
        }
        if (
          !secondaryDb &&
          secondaryDatabaseId &&
          (secondaryProjectId !== projectId || secondaryDatabaseId !== primaryDatabaseId)
        ) {
          const secondaryAdcName =
            secondaryProjectId && secondaryProjectId !== projectId ? 'secondary-db' : primaryAdcName;
          const secApp =
            secondaryAdcName === 'secondary-db'
              ? getApps().some((a) => a.name === 'secondary-db')
                ? getApp('secondary-db')
                : initializeApp({ projectId: secondaryProjectId }, 'secondary-db')
              : primaryApp;
          secondaryDb =
            secondaryDatabaseId === '(default)'
              ? getFirestore(secApp)
              : getFirestore(secApp, secondaryDatabaseId);
          secondaryAppName = secondaryAdcName;
        }
      }
    } catch {
      if (!serviceAccountDb) {
        primaryDb = null;
        secondaryDb = null;
        primaryAppName = '';
        secondaryAppName = '';
        activeAuthSource = 'none';
      }
    } finally {
      sdkLoaded = true;
    }
  })();

  return sdkInitPromise;
}

export function getAdminDbEntries(): Array<{ label: 'primary' | 'secondary' | 'service_account'; databaseId: string; db: Firestore }> {
  const list: Array<{ label: 'primary' | 'secondary' | 'service_account'; databaseId: string; db: Firestore }> = [];
  if (primaryDb) {
    list.push({
      label: 'primary',
      databaseId: currentConfig.primaryDatabaseId || '(default)',
      db: primaryDb,
    });
  }
  if (secondaryDb) {
    list.push({
      label: 'secondary',
      databaseId: currentConfig.secondaryDatabaseId || '(default)',
      db: secondaryDb,
    });
  }
  if (serviceAccountDb && serviceAccountDb !== primaryDb && serviceAccountDb !== secondaryDb) {
    list.push({
      label: 'service_account',
      databaseId: '(default)',
      db: serviceAccountDb,
    });
  }
  return list;
}

export async function ensurePrimaryAdminReady(): Promise<void> {
  await ensureAdminSdkInitialized();
}

export async function getPrimaryAdminApp(): Promise<import('firebase-admin/app').App | null> {
  await ensureAdminSdkInitialized();
  if (!primaryAppName) return null;
  try {
    const { getApp, getApps } = await import('firebase-admin/app');
    if (getApps().some((a) => a.name === primaryAppName)) {
      return getApp(primaryAppName);
    }
    return null;
  } catch {
    return null;
  }
}

export async function getPrimaryAdminDb(): Promise<Firestore | null> {
  await ensureAdminSdkInitialized();
  return primaryDb;
}

export function getPrimaryCredentialSource(): 'service_account' | 'adc' | 'none' {
  const saMeta = getServiceAccountStatus();
  if (saMeta.configured && serviceAccountProjectId && saMeta.projectId === currentConfig.projectId) {
    return 'service_account';
  }
  return primaryDb ? 'adc' : 'none';
}

export function getPrimaryProjectInfo(): {
  projectId: string;
  databaseId: string;
  appName: string;
  credentialSource: 'service_account' | 'adc' | 'none';
} {
  return {
    projectId: currentConfig.projectId || DEFAULT_PRIMARY_PROJECT_ID,
    databaseId: currentConfig.primaryDatabaseId || DEFAULT_PRIMARY_DATABASE_ID,
    appName: primaryAppName || 'uninitialized',
    credentialSource: getPrimaryCredentialSource(),
  };
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  return new Promise<T>((resolve, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} timed out`)), ms);
    promise.then(
      (val) => {
        if (timer) clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        if (timer) clearTimeout(timer);
        reject(err);
      }
    );
  });
}

export async function checkAdminDatabaseAccess(): Promise<{
  projectId: string;
  primary: DbHealthStatus;
  secondary: DbHealthStatus;
  serviceAccount: ServiceAccountMetadata;
  serviceAccountDbStatus?: DbHealthStatus;
}> {
  await ensureAdminSdkInitialized();

  const probe = async (
    db: Firestore | null,
    targetProjectId: string,
    databaseId: string
  ): Promise<DbHealthStatus> => {
    if (!db) {
      return {
        projectId: targetProjectId,
        databaseId,
        configured: false,
        status: 'not_configured',
      };
    }
    try {
      await withTimeout(db.collection('siteConfig').doc('public').get(), 10000, 'Firestore check');
      return {
        projectId: targetProjectId,
        databaseId: databaseId || '(default)',
        configured: true,
        status: 'ok',
      };
    } catch (err) {
      const classified = classifyFirestoreError(err);
      return {
        projectId: targetProjectId,
        databaseId: databaseId || '(default)',
        configured: true,
        status: classified.status,
        message: classified.message,
      };
    }
  };

  const [primary, secondary, saProbe] = await Promise.all([
    probe(primaryDb, currentConfig.projectId, currentConfig.primaryDatabaseId || '(default)'),
    probe(
      secondaryDb,
      currentConfig.secondaryProjectId || currentConfig.projectId,
      currentConfig.secondaryDatabaseId
    ),
    serviceAccountDb && serviceAccountDb !== primaryDb && serviceAccountDb !== secondaryDb
      ? probe(serviceAccountDb, serviceAccountProjectId, '(default)')
      : Promise.resolve(undefined),
  ]);

  return {
    projectId: currentConfig.projectId,
    primary,
    secondary,
    serviceAccount: getServiceAccountStatus(),
    ...(saProbe ? { serviceAccountDbStatus: saProbe } : {}),
  };
}

function classifyDiagnosticError(err: unknown): {
  status: DbDiagnosticResult['status'];
  code: string | number | null;
  details: string;
  message: string;
} {
  const errObj = err as { code?: string | number; details?: unknown; message?: string };
  const rawCode = errObj?.code ?? null;
  const message = err instanceof Error ? err.message : String(err || 'Unknown error');
  const details = typeof errObj?.details === 'string' ? errObj.details : '';
  const lower = `${String(rawCode ?? '')} ${details} ${message}`.toLowerCase();

  if (
    rawCode === 7 ||
    rawCode === '7' ||
    rawCode === 'permission-denied' ||
    lower.includes('permission_denied') ||
    lower.includes('permission denied') ||
    lower.includes('insufficient permissions')
  ) {
    return { status: 'permission_denied', code: rawCode, details, message: message.slice(0, 320) };
  }
  if (
    rawCode === 16 ||
    rawCode === '16' ||
    rawCode === 'unauthenticated' ||
    lower.includes('unauthenticated') ||
    lower.includes('could not load the default credentials')
  ) {
    return { status: 'unauthenticated', code: rawCode, details, message: message.slice(0, 320) };
  }
  if (rawCode === 5 || rawCode === '5' || rawCode === 'not-found' || lower.includes('not_found')) {
    return { status: 'not_found', code: rawCode, details, message: message.slice(0, 320) };
  }
  if (
    rawCode === 14 ||
    rawCode === '14' ||
    rawCode === 'unavailable' ||
    lower.includes('unavailable')
  ) {
    return { status: 'unavailable', code: rawCode, details, message: message.slice(0, 320) };
  }
  if (
    rawCode === 4 ||
    rawCode === '4' ||
    rawCode === 'deadline-exceeded' ||
    lower.includes('deadline_exceeded') ||
    lower.includes('timed out')
  ) {
    return { status: 'deadline_exceeded', code: rawCode, details, message: message.slice(0, 320) };
  }
  return { status: 'error', code: rawCode, details, message: message.slice(0, 320) };
}

/**
 * Strictly read-only diagnostic probe for Primary & Secondary Firestore databases.
 * Performs ZERO writes and preserves raw gRPC/HTTP error codes and messages.
 */
export async function diagnoseFirestoreConnections(): Promise<{
  checkedAtIso: string;
  readOnly: true;
  credentialSource: 'service_account' | 'adc' | 'none';
  serviceAccount: ServiceAccountMetadata;
  primary: DbDiagnosticResult;
  secondary: DbDiagnosticResult;
  serviceAccountDb?: DbDiagnosticResult;
}> {
  await ensureAdminSdkInitialized();
  const saMeta = getServiceAccountStatus();
  const secSaMeta = getSecondaryServiceAccountStatus();

  const resolveCredSourceForTarget = (
    role: 'primary' | 'secondary' | 'service_account',
    targetProjectId: string
  ): 'service_account' | 'adc' | 'none' => {
    if (role === 'service_account') return 'service_account';
    if (role === 'secondary' && (secondaryAppName === 'uploaded-secondary-sa-db' || secSaMeta.configured)) {
      return 'service_account';
    }
    if (saMeta.configured && serviceAccountProjectId && saMeta.projectId === targetProjectId) {
      return 'service_account';
    }
    return primaryDb || secondaryDb ? 'adc' : 'none';
  };

  const runReadOnlyProbe = async (
    role: 'primary' | 'secondary' | 'service_account',
    appName: string,
    db: Firestore | null,
    targetProjectId: string,
    databaseId: string
  ): Promise<DbDiagnosticResult> => {
    const cleanDbId = databaseId || '(default)';
    const collectionPath = 'siteConfig/public';
    const credentialSource = resolveCredSourceForTarget(role, targetProjectId);

    if (!db) {
      return {
        role,
        appName: appName || 'uninitialized',
        projectId: targetProjectId,
        databaseId: cleanDbId,
        collectionPath,
        sdk: 'firebase-admin',
        credentialSource: 'none',
        configured: false,
        status: 'not_configured',
        code: null,
        details: '',
        message: 'Database credentials not configured. On Render, set FIREBASE_SERVICE_ACCOUNT_JSON (raw JSON or base64) or upload a service-account JSON in Admin Studio.',
        latencyMs: 0,
      };
    }

    const startedAt = Date.now();
    try {
      const snap = await withTimeout(
        db.collection('siteConfig').doc('public').get(),
        10000,
        'Firestore read-only probe'
      );
      return {
        role,
        appName: appName || 'unknown',
        projectId: targetProjectId,
        databaseId: cleanDbId,
        collectionPath,
        sdk: 'firebase-admin',
        credentialSource,
        configured: true,
        status: 'ok',
        docExists: snap.exists,
        code: 0,
        details: '',
        message: snap.exists ? 'Read succeeded (document exists).' : 'Read succeeded (document not yet created).',
        latencyMs: Date.now() - startedAt,
      };
    } catch (err) {
      const classified = classifyDiagnosticError(err);
      return {
        role,
        appName: appName || 'unknown',
        projectId: targetProjectId,
        databaseId: cleanDbId,
        collectionPath,
        sdk: 'firebase-admin',
        credentialSource,
        configured: true,
        status: classified.status,
        code: classified.code,
        details: classified.details,
        message: classified.message,
        latencyMs: Date.now() - startedAt,
      };
    }
  };

  const [primary, secondary, serviceAccountDbResult] = await Promise.all([
    runReadOnlyProbe(
      'primary',
      primaryAppName,
      primaryDb,
      currentConfig.projectId,
      currentConfig.primaryDatabaseId || '(default)'
    ),
    runReadOnlyProbe(
      'secondary',
      secondaryAppName,
      secondaryDb,
      currentConfig.secondaryProjectId || currentConfig.projectId,
      currentConfig.secondaryDatabaseId || '(default)'
    ),
    serviceAccountDb && serviceAccountDb !== primaryDb && serviceAccountDb !== secondaryDb
      ? runReadOnlyProbe(
          'service_account',
          serviceAccountAppName,
          serviceAccountDb,
          serviceAccountProjectId,
          '(default)'
        )
      : Promise.resolve(undefined),
  ]);

  return {
    checkedAtIso: new Date().toISOString(),
    readOnly: true,
    credentialSource: activeAuthSource,
    serviceAccount: saMeta,
    primary,
    secondary,
    ...(serviceAccountDbResult ? { serviceAccountDb: serviceAccountDbResult } : {}),
  };
}

export async function mirrorAdminDocSet(
  collectionPath: string,
  docId: string,
  data: Record<string, unknown>
): Promise<{ mirroredCount: number; lastError?: string }> {
  await ensureAdminSdkInitialized();
  const targets = getAdminDbEntries();
  if (targets.length === 0 || !fieldValueRef) {
    return { mirroredCount: 0, lastError: 'Server Firestore client not initialized.' };
  }

  const payload = {
    ...data,
    updatedAt: fieldValueRef.serverTimestamp(),
  };

  const results = await Promise.allSettled(
    targets.map((t) =>
      withTimeout(
        t.db.collection(collectionPath).doc(docId).set(payload, { merge: true }),
        5000,
        'Firestore mirror'
      )
    )
  );

  let mirroredCount = 0;
  let lastError: string | undefined;
  for (const r of results) {
    if (r.status === 'fulfilled') {
      mirroredCount += 1;
    } else if (!lastError) {
      const msg = r.reason instanceof Error ? r.reason.message : String(r.reason || 'Mirror failed');
      lastError = msg.slice(0, 140);
    }
  }
  return mirroredCount > 0 ? { mirroredCount } : { mirroredCount, lastError };
}

export async function mirrorAdminDocDelete(
  collectionPath: string,
  docId: string
): Promise<{ deletedCount: number }> {
  await ensureAdminSdkInitialized();
  const targets = getAdminDbEntries();
  if (targets.length === 0) return { deletedCount: 0 };

  const results = await Promise.allSettled(
    targets.map((t) =>
      withTimeout(
        t.db.collection(collectionPath).doc(docId).delete(),
        5000,
        'Firestore delete mirror'
      )
    )
  );

  let deletedCount = 0;
  for (const r of results) {
    if (r.status === 'fulfilled') deletedCount += 1;
  }
  return { deletedCount };
}

export async function readAdminDoc<T = Record<string, unknown>>(
  collectionPath: string,
  docId: string
): Promise<T | null> {
  await ensureAdminSdkInitialized();
  const targets = getAdminDbEntries();
  for (const t of targets) {
    try {
      const snap = await withTimeout(
        t.db.collection(collectionPath).doc(docId).get(),
        3000,
        'Firestore read'
      );
      if (snap.exists) {
        return snap.data() as T;
      }
    } catch {
      // Try next database if available
    }
  }
  return null;
}

export interface ServerDepositCreditParams {
  uid: string;
  reference: string;
  receiptNumber?: string;
  amount: number;
  currency: string;
  countryCode?: string;
  phone?: string;
  providerMode: string;
  checkoutRequestId?: string;
  /** When true, writes only the transaction receipt and paymentLedger doc without modifying users/{uid}.balance. */
  recordTransactionOnly?: boolean;
  /** When provided, sets users/{uid}.balance to this exact authoritative balance instead of adding params.amount. */
  authoritativeBalance?: number;
}

export async function creditDepositTransactionAdmin(
  params: ServerDepositCreditParams
): Promise<{ creditedCount: number; lastError?: string }> {
  await ensureAdminSdkInitialized();
  const targets = getAdminDbEntries();
  if (targets.length === 0 || !fieldValueRef || !params.uid || !params.reference || !(params.amount > 0)) {
    return {
      creditedCount: 0,
      lastError:
        targets.length === 0
          ? 'Firestore Admin credentials not configured on server (set FIREBASE_SERVICE_ACCOUNT_JSON).'
          : 'Missing required deposit credit parameters.',
    };
  }

  const FieldValue = fieldValueRef;
  const safeRef = params.reference.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 60);
  const txId = `tx_dep_${safeRef}`;
  const nowLabel = new Date().toLocaleTimeString('en-KE', {
    timeZone: 'Africa/Nairobi',
    hour: '2-digit',
    minute: '2-digit',
  });
  const displayRef = (params.receiptNumber
    ? `Deposit ${params.receiptNumber}${params.phone ? ` (${params.phone})` : ''}`
    : `Deposit ${params.reference}${params.phone ? ` (${params.phone})` : ''}`
  ).slice(0, 140);

  const results = await Promise.allSettled(
    targets.map(async ({ db }) => {
      const userRef = db.collection('users').doc(params.uid);
      const txRef = userRef.collection('transactions').doc(txId);
      const ledgerRef = db.collection('paymentLedger').doc(safeRef);

      await withTimeout(
        db.runTransaction(async (tx) => {
          const [userSnap, existingTxSnap] = await Promise.all([tx.get(userRef), tx.get(txRef)]);
          if (existingTxSnap.exists) return;

          if (userSnap.exists && !params.recordTransactionOnly) {
            if (typeof params.authoritativeBalance === 'number' && Number.isFinite(params.authoritativeBalance)) {
              const exactBal = Math.max(0, Math.min(50_000_000, Number(params.authoritativeBalance.toFixed(2))));
              tx.update(userRef, {
                balance: exactBal,
                updatedAt: FieldValue.serverTimestamp(),
              });
            } else {
              const curBal = Number(userSnap.data()?.balance || 0);
              const nextBal = Math.min(50_000_000, Number((curBal + params.amount).toFixed(2)));
              tx.update(userRef, {
                balance: nextBal,
                updatedAt: FieldValue.serverTimestamp(),
              });
            }
          }

          tx.set(txRef, {
            id: txId,
            userId: params.uid,
            type: 'deposit',
            amount: Number(params.amount.toFixed(2)),
            currency: params.currency || 'KES',
            countryCode: params.countryCode || 'KE',
            reference: displayRef,
            phone: params.phone || '',
            providerMode: params.providerMode,
            ...(params.checkoutRequestId ? { checkoutRequestId: params.checkoutRequestId } : {}),
            status: 'completed',
            timestamp: nowLabel,
            createdAt: FieldValue.serverTimestamp(),
          });

          tx.set(
            ledgerRef,
            {
              reference: params.reference,
              receiptNumber: params.receiptNumber || '',
              userId: params.uid,
              type: 'deposit',
              amount: Number(params.amount.toFixed(2)),
              currency: params.currency || 'KES',
              countryCode: params.countryCode || 'KE',
              phone: params.phone || '',
              providerMode: params.providerMode,
              status: 'completed',
              updatedAt: FieldValue.serverTimestamp(),
            },
            { merge: true }
          );
        }),
        5000,
        'Firestore deposit credit'
      );
    })
  );

  let creditedCount = 0;
  let lastError: string | undefined;
  for (const r of results) {
    if (r.status === 'fulfilled') creditedCount += 1;
    else {
      lastError = r.reason instanceof Error ? r.reason.message : String(r.reason || 'Firestore write failed');
    }
  }
  return { creditedCount, ...(creditedCount === 0 && lastError ? { lastError } : {}) };
}
