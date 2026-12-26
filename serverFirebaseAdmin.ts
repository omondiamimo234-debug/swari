import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { Pool } from 'pg';
import type { Firestore, FieldValue as FieldValueType } from 'firebase-admin/firestore';
import { getEffectiveNeonConfig } from './serverFreeExternalDb';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PRIVATE_DIR = path.resolve(__dirname, 'private');
const SERVICE_ACCOUNT_FILENAME = 'firebase-service-account.json';
const SERVICE_ACCOUNT_PATH = path.resolve(PRIVATE_DIR, SERVICE_ACCOUNT_FILENAME);
const FIREBASE_ENV_FILENAME = 'firebase-env.json';
const FIREBASE_ENV_PATH = path.resolve(PRIVATE_DIR, FIREBASE_ENV_FILENAME);
const APPLET_CONFIG_PATH = path.resolve(__dirname, 'firebase-applet-config.json');
const HTACCESS_PATH = path.resolve(PRIVATE_DIR, '.htaccess');
const MAX_SERVICE_ACCOUNT_BYTES = 32 * 1024;

export interface StoredFirebaseEnv {
  apiKey?: string;
  authDomain?: string;
  projectId?: string;
  databaseUrl?: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId?: string;
  measurementId?: string;
  databaseId?: string;
  secondaryProjectId?: string;
  secondaryDatabaseId?: string;
  vapidKey?: string;
  viteVapidKey?: string;
  updatedBy?: string;
  updatedAtIso?: string;
}

export interface PublicFirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  databaseURL: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  measurementId: string;
  firestoreDatabaseId: string;
  vapidPublicKey: string;
  updatedAtIso: string;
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

// Neon PostgreSQL persistence cache for Firebase config & encrypted server-only credentials
let neonPool: Pool | null = null;
let neonPoolConn = '';
let neonPoolDisabledUntil = 0;
let neonSchemaReadyFor = '';
let neonCachedEnv: StoredFirebaseEnv | null = null;
let neonStorageActive = false;
let hydratedPrimarySa: { data: ParsedServiceAccount; updatedAtIso: string; storageLabel: string } | null = null;
let hydratedSecondarySa: { data: ParsedServiceAccount; updatedAtIso: string; storageLabel: string } | null = null;

function resolveNeonEndpoint(): { connString: string; httpSqlUrl: string; host: string } | null {
  const eff = getEffectiveNeonConfig();
  if (eff.configured && eff.connString && eff.httpSqlUrl) {
    return { connString: eff.connString, httpSqlUrl: eff.httpSqlUrl, host: eff.host };
  }
  const raw = String(process.env.NEON_DATABASE_URL || process.env.DATABASE_URL || '').trim();
  if (!raw) return null;
  try {
    const normalized = raw.startsWith('postgres://') ? `postgresql://${raw.slice('postgres://'.length)}` : raw;
    const parsed = new URL(normalized);
    if (parsed.protocol !== 'postgresql:' || !parsed.hostname) return null;
    return {
      connString: normalized,
      httpSqlUrl: `https://${parsed.hostname}/sql`,
      host: parsed.hostname,
    };
  } catch {
    return null;
  }
}

function getNeonPool(connString: string): Pool | null {
  if (!connString || Date.now() < neonPoolDisabledUntil) return null;
  if (neonPool && neonPoolConn === connString) return neonPool;
  if (neonPool) {
    void neonPool.end().catch(() => {});
  }
  neonPool = new Pool({
    connectionString: connString,
    ssl: { rejectUnauthorized: false },
    max: 4,
    idleTimeoutMillis: 20_000,
    connectionTimeoutMillis: 6_000,
  });
  neonPoolConn = connString;
  return neonPool;
}

async function execNeonFirebaseSql(
  sql: string,
  params: unknown[] = []
): Promise<{ usedDb: boolean; rows: Array<Record<string, unknown>>; error?: string }> {
  const ep = resolveNeonEndpoint();
  if (!ep) {
    return { usedDb: false, rows: [] };
  }

  // 1. Prefer pg.Pool
  const pool = getNeonPool(ep.connString);
  if (pool) {
    try {
      const res = await pool.query(sql, params);
      return { usedDb: true, rows: (res.rows || []) as Array<Record<string, unknown>> };
    } catch (pgErr) {
      // Disable pg Pool briefly and try Neon Serverless HTTP /sql fallback before failing
      neonPoolDisabledUntil = Date.now() + 60_000;
      const httpRes = await execNeonHttpSql(ep.httpSqlUrl, ep.connString, sql, params);
      if (httpRes.usedDb) return httpRes;
      return {
        usedDb: false,
        rows: [],
        error: pgErr instanceof Error ? pgErr.message : String(pgErr),
      };
    }
  }

  // 2. Neon Serverless HTTP /sql
  return execNeonHttpSql(ep.httpSqlUrl, ep.connString, sql, params);
}

async function execNeonHttpSql(
  httpSqlUrl: string,
  connString: string,
  query: string,
  params: unknown[] = []
): Promise<{ usedDb: boolean; rows: Array<Record<string, unknown>>; error?: string }> {
  try {
    const resp = await fetch(httpSqlUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Neon-Connection-String': connString,
      },
      body: JSON.stringify({ query, params }),
      signal: AbortSignal.timeout(8_000),
    });
    const json = (await resp.json().catch(() => ({}))) as {
      rows?: Array<Record<string, unknown>>;
      message?: string;
      error?: string;
    };
    if (!resp.ok) {
      return {
        usedDb: false,
        rows: [],
        error: json.message || json.error || `Neon HTTP ${resp.status}`,
      };
    }
    return { usedDb: true, rows: Array.isArray(json.rows) ? json.rows : [] };
  } catch (err) {
    return {
      usedDb: false,
      rows: [],
      error: err instanceof Error ? err.message : 'Neon HTTP SQL failed.',
    };
  }
}

async function ensureFirebaseNeonSchema(): Promise<{ ready: boolean; error?: string }> {
  const ep = resolveNeonEndpoint();
  if (!ep) return { ready: false };
  if (neonSchemaReadyFor === ep.connString) return { ready: true };

  const ddl1 = await execNeonFirebaseSql(`
    CREATE TABLE IF NOT EXISTS firebase_settings (
      config_key TEXT PRIMARY KEY DEFAULT 'primary',
      api_key TEXT NOT NULL DEFAULT '',
      auth_domain TEXT NOT NULL DEFAULT '',
      project_id TEXT NOT NULL DEFAULT '',
      database_url TEXT NOT NULL DEFAULT '',
      storage_bucket TEXT NOT NULL DEFAULT '',
      messaging_sender_id TEXT NOT NULL DEFAULT '',
      app_id TEXT NOT NULL DEFAULT '',
      measurement_id TEXT NOT NULL DEFAULT '',
      firestore_database_id TEXT NOT NULL DEFAULT '',
      vapid_public_key TEXT NOT NULL DEFAULT '',
      secondary_project_id TEXT NOT NULL DEFAULT '',
      secondary_database_id TEXT NOT NULL DEFAULT '',
      updated_by TEXT NOT NULL DEFAULT '',
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  if (!ddl1.usedDb) {
    return { ready: false, error: ddl1.error || 'Could not create firebase_settings table in Neon.' };
  }

  const ddl2 = await execNeonFirebaseSql(`
    CREATE TABLE IF NOT EXISTS firebase_server_credentials (
      cred_key TEXT PRIMARY KEY,
      project_id TEXT NOT NULL DEFAULT '',
      client_email TEXT NOT NULL DEFAULT '',
      private_key_id TEXT NOT NULL DEFAULT '',
      encrypted_json TEXT NOT NULL,
      updated_by TEXT NOT NULL DEFAULT '',
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  if (!ddl2.usedDb) {
    return { ready: false, error: ddl2.error || 'Could not create firebase_server_credentials table in Neon.' };
  }

  neonSchemaReadyFor = ep.connString;
  return { ready: true };
}

function deriveCredEncryptionKey(): Buffer | null {
  const ep = resolveNeonEndpoint();
  const secret = String(
    process.env.FIREBASE_CONFIG_ENCRYPTION_KEY ||
      process.env.CREDENTIAL_ENCRYPTION_KEY ||
      process.env.SASAPAY_WEBHOOK_SECRET ||
      ep?.connString ||
      ''
  ).trim();
  if (!secret) return null;
  return crypto.createHash('sha256').update(`swaribet_fb_cred_v1:${secret}`).digest();
}

function encryptServiceAccountForNeon(sa: ParsedServiceAccount): string | null {
  const key = deriveCredEncryptionKey();
  if (!key) return null;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plaintext = JSON.stringify(sa);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

function decryptServiceAccountFromNeon(payload: string): ParsedServiceAccount | null {
  const key = deriveCredEncryptionKey();
  if (!key || !payload) return null;
  try {
    const parts = payload.split(':');
    if (parts.length !== 4 || parts[0] !== 'v1') return null;
    const iv = Buffer.from(parts[1], 'hex');
    const tag = Buffer.from(parts[2], 'hex');
    const data = Buffer.from(parts[3], 'hex');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
    const validated = validateServiceAccountJson(decrypted);
    return validated.ok ? validated.data : null;
  } catch {
    return null;
  }
}

function readAppletDefaultWebConfig(): Partial<PublicFirebaseWebConfig> {
  try {
    if (fs.existsSync(APPLET_CONFIG_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(APPLET_CONFIG_PATH, 'utf8')) as Record<string, unknown>;
      return {
        apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey.trim() : '',
        authDomain: typeof parsed.authDomain === 'string' ? parsed.authDomain.trim() : '',
        projectId: typeof parsed.projectId === 'string' ? parsed.projectId.trim() : '',
        databaseURL: typeof parsed.databaseURL === 'string' ? parsed.databaseURL.trim() : '',
        storageBucket: typeof parsed.storageBucket === 'string' ? parsed.storageBucket.trim() : '',
        messagingSenderId: typeof parsed.messagingSenderId === 'string' ? parsed.messagingSenderId.trim() : '',
        appId: typeof parsed.appId === 'string' ? parsed.appId.trim() : '',
        measurementId: typeof parsed.measurementId === 'string' ? parsed.measurementId.trim() : '',
        firestoreDatabaseId:
          typeof parsed.firestoreDatabaseId === 'string' ? parsed.firestoreDatabaseId.trim() : '',
      };
    }
  } catch {
    // Ignore read error
  }
  return {};
}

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
          storageLabel: neonStorageActive
            ? 'neon:firebase_server_credentials + private/firebase-service-account.json'
            : 'private/firebase-service-account.json',
        };
      }
    }
  } catch {
    // Fall through to Neon/env
  }

  // 2. Hydrated encrypted credential from Neon PostgreSQL
  if (hydratedPrimarySa) {
    return hydratedPrimarySa;
  }

  // 3. Server-only environment variable (raw JSON or base64) for deployed production hosts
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
          storageLabel: neonStorageActive
            ? 'neon:firebase_server_credentials + private/firebase-secondary-service-account.json'
            : 'private/firebase-secondary-service-account.json',
        };
      }
    }
  } catch {
    // Fall through to Neon/env
  }

  if (hydratedSecondarySa) {
    return hydratedSecondarySa;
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
  target: 'primary' | 'secondary' = 'primary',
  actorEmail = ''
): Promise<{ ok: true; metadata: ServiceAccountMetadata } | { ok: false; error: string }> {
  const validated = validateServiceAccountJson(rawInput);
  if (!validated.ok) {
    return validated;
  }
  const destFilename =
    target === 'secondary' ? SECONDARY_SERVICE_ACCOUNT_FILENAME : SERVICE_ACCOUNT_FILENAME;
  const destPath =
    target === 'secondary' ? SECONDARY_SERVICE_ACCOUNT_PATH : SERVICE_ACCOUNT_PATH;
  const nowIso = new Date().toISOString();

  if (!isPathInsidePrivateDir(destPath)) {
    return { ok: false, error: 'Invalid server credential path.' };
  }

  // Persist encrypted credential to Neon PostgreSQL when configured
  let neonSaved = false;
  const ep = resolveNeonEndpoint();
  if (ep) {
    const schema = await ensureFirebaseNeonSchema();
    if (!schema.ready) {
      return { ok: false, error: schema.error || 'Neon PostgreSQL schema unavailable for service account.' };
    }
    const encrypted = encryptServiceAccountForNeon(validated.data);
    if (!encrypted) {
      return { ok: false, error: 'Server credential encryption key unavailable.' };
    }
    const credKey = target === 'secondary' ? 'secondary' : 'primary';
    const upRes = await execNeonFirebaseSql(
      `INSERT INTO firebase_server_credentials (
         cred_key, project_id, client_email, private_key_id, encrypted_json, updated_by, updated_at
       ) VALUES ($1, $2, $3, $4, $5, $6, NOW())
       ON CONFLICT (cred_key) DO UPDATE SET
         project_id = EXCLUDED.project_id,
         client_email = EXCLUDED.client_email,
         private_key_id = EXCLUDED.private_key_id,
         encrypted_json = EXCLUDED.encrypted_json,
         updated_by = EXCLUDED.updated_by,
         updated_at = NOW()`,
      [
        credKey,
        validated.data.project_id,
        validated.data.client_email,
        validated.data.private_key_id || '',
        encrypted,
        actorEmail.slice(0, 140),
      ]
    );
    if (!upRes.usedDb) {
      return { ok: false, error: upRes.error || 'Failed to save service account to Neon PostgreSQL.' };
    }
    neonSaved = true;
    neonStorageActive = true;
  }

  const hydratedEntry = {
    data: validated.data,
    updatedAtIso: nowIso,
    storageLabel: neonSaved
      ? `neon:firebase_server_credentials (${ep?.host || 'postgres'})`
      : `private/${destFilename}`,
  };
  if (target === 'secondary') {
    hydratedSecondarySa = hydratedEntry;
  } else {
    hydratedPrimarySa = hydratedEntry;
  }

  try {
    ensurePrivateDirectoryProtected();
    const tempPath = path.resolve(PRIVATE_DIR, `.${destFilename}.${process.pid}.tmp`);
    if (isPathInsidePrivateDir(tempPath)) {
      fs.writeFileSync(tempPath, JSON.stringify(validated.data, null, 2), { mode: 0o600 });
      fs.renameSync(tempPath, destPath);
      try {
        fs.chmodSync(destPath, 0o600);
      } catch {
        // Non-fatal
      }
    }
  } catch (diskErr) {
    if (!neonSaved) {
      return {
        ok: false,
        error: diskErr instanceof Error ? diskErr.message : 'Failed to write service-account file.',
      };
    }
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
  if (target === 'secondary') {
    hydratedSecondarySa = null;
  } else {
    hydratedPrimarySa = null;
  }
  try {
    if (isPathInsidePrivateDir(destPath) && fs.existsSync(destPath)) {
      fs.unlinkSync(destPath);
    }
  } catch {
    // Ignore local disk unlink error
  }
  if (resolveNeonEndpoint()) {
    const schema = await ensureFirebaseNeonSchema();
    if (schema.ready) {
      await execNeonFirebaseSql('DELETE FROM firebase_server_credentials WHERE cred_key = $1', [
        target === 'secondary' ? 'secondary' : 'primary',
      ]).catch(() => {});
    }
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

function readLocalStoredFirebaseEnv(): StoredFirebaseEnv {
  try {
    if (!isPathInsidePrivateDir(FIREBASE_ENV_PATH) || !fs.existsSync(FIREBASE_ENV_PATH)) {
      return {};
    }
    const raw = JSON.parse(fs.readFileSync(FIREBASE_ENV_PATH, 'utf8')) as Record<string, unknown>;
    const strOpt = (k: string): string | undefined =>
      typeof raw[k] === 'string' ? (raw[k] as string).trim() : undefined;
    return {
      apiKey: strOpt('apiKey'),
      authDomain: strOpt('authDomain'),
      projectId: strOpt('projectId'),
      databaseUrl: strOpt('databaseUrl'),
      storageBucket: strOpt('storageBucket'),
      messagingSenderId: strOpt('messagingSenderId'),
      appId: strOpt('appId'),
      measurementId: strOpt('measurementId'),
      databaseId: strOpt('databaseId'),
      secondaryProjectId: strOpt('secondaryProjectId'),
      secondaryDatabaseId: strOpt('secondaryDatabaseId'),
      vapidKey: strOpt('vapidKey'),
      viteVapidKey: strOpt('viteVapidKey'),
      updatedBy: strOpt('updatedBy'),
      updatedAtIso: strOpt('updatedAtIso'),
    };
  } catch {
    return {};
  }
}

function readStoredFirebaseEnv(): StoredFirebaseEnv {
  if (neonCachedEnv) {
    return neonCachedEnv;
  }
  return readLocalStoredFirebaseEnv();
}

export async function hydrateFirebaseEnvFromNeon(): Promise<{
  hydrated: boolean;
  storageBackend: 'neon' | 'local';
  error?: string;
}> {
  const ep = resolveNeonEndpoint();
  if (!ep) {
    neonStorageActive = false;
    return { hydrated: false, storageBackend: 'local' };
  }
  const schema = await ensureFirebaseNeonSchema();
  if (!schema.ready) {
    neonStorageActive = false;
    return { hydrated: false, storageBackend: 'local', error: schema.error };
  }
  neonStorageActive = true;

  try {
    const res = await execNeonFirebaseSql(
      `SELECT api_key, auth_domain, project_id, database_url, storage_bucket,
              messaging_sender_id, app_id, measurement_id, firestore_database_id,
              vapid_public_key, secondary_project_id, secondary_database_id,
              updated_by, updated_at
       FROM firebase_settings
       WHERE config_key = 'primary'
       LIMIT 1`
    );
    if (res.usedDb && res.rows[0]) {
      const row = res.rows[0];
      const updatedIso = row.updated_at ? new Date(String(row.updated_at)).toISOString() : new Date().toISOString();
      const loaded: StoredFirebaseEnv = {
        apiKey: String(row.api_key || '').trim(),
        authDomain: String(row.auth_domain || '').trim(),
        projectId: String(row.project_id || '').trim(),
        databaseUrl: String(row.database_url || '').trim(),
        storageBucket: String(row.storage_bucket || '').trim(),
        messagingSenderId: String(row.messaging_sender_id || '').trim(),
        appId: String(row.app_id || '').trim(),
        measurementId: String(row.measurement_id || '').trim(),
        databaseId: String(row.firestore_database_id || '').trim(),
        vapidKey: String(row.vapid_public_key || '').trim(),
        viteVapidKey: String(row.vapid_public_key || '').trim(),
        secondaryProjectId: String(row.secondary_project_id || '').trim(),
        secondaryDatabaseId: String(row.secondary_database_id || '').trim(),
        updatedBy: String(row.updated_by || '').trim(),
        updatedAtIso: updatedIso,
      };
      neonCachedEnv = loaded;
      if (loaded.vapidKey) {
        process.env.FIREBASE_VAPID_KEY = loaded.vapidKey;
        process.env.VITE_FIREBASE_VAPID_KEY = loaded.vapidKey;
      }
      if (loaded.projectId || loaded.databaseId || loaded.secondaryProjectId || loaded.secondaryDatabaseId) {
        currentConfig = {
          projectId: loaded.projectId || currentConfig.projectId || DEFAULT_PRIMARY_PROJECT_ID,
          primaryDatabaseId: loaded.databaseId || currentConfig.primaryDatabaseId || DEFAULT_PRIMARY_DATABASE_ID,
          secondaryProjectId:
            loaded.secondaryProjectId || currentConfig.secondaryProjectId || DEFAULT_SECONDARY_PROJECT_ID,
          secondaryDatabaseId:
            loaded.secondaryDatabaseId || currentConfig.secondaryDatabaseId || DEFAULT_SECONDARY_DATABASE_ID,
        };
      }
    }

    const credRes = await execNeonFirebaseSql(
      `SELECT cred_key, encrypted_json, updated_at
       FROM firebase_server_credentials
       WHERE cred_key IN ('primary', 'secondary')`
    );
    if (credRes.usedDb) {
      for (const row of credRes.rows) {
        const keyName = String(row.cred_key || '');
        const dec = decryptServiceAccountFromNeon(String(row.encrypted_json || ''));
        if (dec) {
          const item = {
            data: dec,
            updatedAtIso: row.updated_at ? new Date(String(row.updated_at)).toISOString() : '',
            storageLabel: `neon:firebase_server_credentials (${ep.host})`,
          };
          if (keyName === 'secondary') hydratedSecondarySa = item;
          else hydratedPrimarySa = item;
        }
      }
    }

    if (hydratedPrimarySa || hydratedSecondarySa || res.rows[0]) {
      await reinitializeAdminSdk();
    }
    return { hydrated: Boolean(res.rows[0] || hydratedPrimarySa), storageBackend: 'neon' };
  } catch (err) {
    return {
      hydrated: false,
      storageBackend: 'neon',
      error: err instanceof Error ? err.message : 'Failed to load Firebase settings from Neon.',
    };
  }
}

export function getFirebaseEnvStorageBackend(): {
  backend: 'neon' | 'local';
  host: string;
  label: string;
} {
  const ep = resolveNeonEndpoint();
  if (ep && (neonStorageActive || Boolean(ep.connString))) {
    return {
      backend: 'neon',
      host: ep.host,
      label: `Neon PostgreSQL (${ep.host})`,
    };
  }
  return {
    backend: 'local',
    host: 'local-disk',
    label: 'Server private/firebase-env.json',
  };
}

export function getPublicFirebaseWebConfig(vapidOverride?: string): PublicFirebaseWebConfig {
  const stored = readStoredFirebaseEnv();
  const appletDefaults = readAppletDefaultWebConfig();
  const hasExplicitSave = Boolean(stored.updatedAtIso);

  return {
    apiKey: stored.apiKey || process.env.FIREBASE_API_KEY || appletDefaults.apiKey || '',
    authDomain: stored.authDomain || process.env.FIREBASE_AUTH_DOMAIN || appletDefaults.authDomain || '',
    projectId:
      stored.projectId ||
      currentConfig.projectId ||
      process.env.FIREBASE_PROJECT_ID ||
      appletDefaults.projectId ||
      DEFAULT_PRIMARY_PROJECT_ID,
    databaseURL: hasExplicitSave
      ? stored.databaseUrl ?? ''
      : process.env.FIREBASE_DATABASE_URL || appletDefaults.databaseURL || '',
    storageBucket: hasExplicitSave
      ? stored.storageBucket ?? ''
      : process.env.FIREBASE_STORAGE_BUCKET || appletDefaults.storageBucket || '',
    messagingSenderId:
      stored.messagingSenderId ||
      process.env.FIREBASE_MESSAGING_SENDER_ID ||
      appletDefaults.messagingSenderId ||
      '',
    appId: stored.appId || process.env.FIREBASE_APP_ID || appletDefaults.appId || '',
    measurementId: hasExplicitSave
      ? stored.measurementId ?? ''
      : process.env.FIREBASE_MEASUREMENT_ID || appletDefaults.measurementId || '',
    firestoreDatabaseId:
      stored.databaseId ||
      currentConfig.primaryDatabaseId ||
      process.env.FIREBASE_DATABASE_ID ||
      appletDefaults.firestoreDatabaseId ||
      DEFAULT_PRIMARY_DATABASE_ID,
    vapidPublicKey:
      vapidOverride ??
      stored.vapidKey ??
      stored.viteVapidKey ??
      String(process.env.FIREBASE_VAPID_KEY || process.env.VITE_FIREBASE_VAPID_KEY || '').trim(),
    updatedAtIso: stored.updatedAtIso || '',
  };
}

export function getStoredFirebaseEnvStatus(): {
  FIREBASE_API_KEY: string;
  FIREBASE_AUTH_DOMAIN: string;
  FIREBASE_PROJECT_ID: string;
  FIREBASE_DATABASE_URL: string;
  FIREBASE_STORAGE_BUCKET: string;
  FIREBASE_MESSAGING_SENDER_ID: string;
  FIREBASE_APP_ID: string;
  FIREBASE_MEASUREMENT_ID: string;
  FIREBASE_DATABASE_ID: string;
  FIREBASE_SECONDARY_PROJECT_ID: string;
  FIREBASE_SECONDARY_DATABASE_ID: string;
  FIREBASE_VAPID_KEY: string;
  VITE_FIREBASE_VAPID_KEY: string;
  FIREBASE_SERVICE_ACCOUNT_JSON_SET: boolean;
  FIREBASE_SECONDARY_SERVICE_ACCOUNT_JSON_SET: boolean;
  storageBackend: 'neon' | 'local';
  storageLabel: string;
  updatedBy: string;
  updatedAtIso: string;
} {
  const stored = readStoredFirebaseEnv();
  const webCfg = getPublicFirebaseWebConfig();
  const primarySa = getServiceAccountStatus();
  const secondarySa = getSecondaryServiceAccountStatus();
  const storage = getFirebaseEnvStorageBackend();
  return {
    FIREBASE_API_KEY: webCfg.apiKey,
    FIREBASE_AUTH_DOMAIN: webCfg.authDomain,
    FIREBASE_PROJECT_ID: webCfg.projectId,
    FIREBASE_DATABASE_URL: webCfg.databaseURL,
    FIREBASE_STORAGE_BUCKET: webCfg.storageBucket,
    FIREBASE_MESSAGING_SENDER_ID: webCfg.messagingSenderId,
    FIREBASE_APP_ID: webCfg.appId,
    FIREBASE_MEASUREMENT_ID: webCfg.measurementId,
    FIREBASE_DATABASE_ID: webCfg.firestoreDatabaseId,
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
    storageBackend: storage.backend,
    storageLabel: storage.label,
    updatedBy: stored.updatedBy || '',
    updatedAtIso: stored.updatedAtIso || '',
  };
}

export async function getStoredFirebaseEnvStatusAsync() {
  if (!neonCachedEnv && resolveNeonEndpoint()) {
    await hydrateFirebaseEnvFromNeon().catch(() => {});
  }
  return getStoredFirebaseEnvStatus();
}

export async function saveFirebaseEnvSettings(input: {
  FIREBASE_API_KEY?: string;
  FIREBASE_AUTH_DOMAIN?: string;
  FIREBASE_PROJECT_ID?: string;
  FIREBASE_DATABASE_URL?: string;
  FIREBASE_STORAGE_BUCKET?: string;
  FIREBASE_MESSAGING_SENDER_ID?: string;
  FIREBASE_APP_ID?: string;
  FIREBASE_MEASUREMENT_ID?: string;
  FIREBASE_DATABASE_ID?: string;
  FIREBASE_SECONDARY_PROJECT_ID?: string;
  FIREBASE_SECONDARY_DATABASE_ID?: string;
  FIREBASE_VAPID_KEY?: string;
  VITE_FIREBASE_VAPID_KEY?: string;
  updatedBy?: string;
}): Promise<{ ok: true; env: ReturnType<typeof getStoredFirebaseEnvStatus> } | { ok: false; error: string }> {
  const prev = readStoredFirebaseEnv();
  const appletDefaults = readAppletDefaultWebConfig();
  const cleanVal = (v: string | undefined, fallback: string | undefined, maxLen = 220): string => {
    if (v === undefined) return String(fallback || '').trim();
    return String(v).trim().replace(/^["'`]+|["'`]+$/g, '').slice(0, maxLen);
  };

  const next: StoredFirebaseEnv = {
    apiKey: cleanVal(input.FIREBASE_API_KEY, prev.apiKey || appletDefaults.apiKey || '', 120),
    authDomain: cleanVal(
      input.FIREBASE_AUTH_DOMAIN,
      prev.authDomain || appletDefaults.authDomain || '',
      180
    )
      .replace(/^https?:\/\//i, '')
      .replace(/\/+$/, ''),
    projectId: cleanVal(
      input.FIREBASE_PROJECT_ID,
      prev.projectId || currentConfig.projectId || appletDefaults.projectId || '',
      140
    ),
    databaseUrl: cleanVal(
      input.FIREBASE_DATABASE_URL,
      prev.updatedAtIso ? prev.databaseUrl : appletDefaults.databaseURL || '',
      240
    ),
    storageBucket: cleanVal(
      input.FIREBASE_STORAGE_BUCKET,
      prev.updatedAtIso ? prev.storageBucket : appletDefaults.storageBucket || '',
      180
    )
      .replace(/^gs:\/\//i, '')
      .replace(/\/+$/, ''),
    messagingSenderId: cleanVal(
      input.FIREBASE_MESSAGING_SENDER_ID,
      prev.messagingSenderId || appletDefaults.messagingSenderId || '',
      40
    ),
    appId: cleanVal(input.FIREBASE_APP_ID, prev.appId || appletDefaults.appId || '', 140),
    measurementId: cleanVal(
      input.FIREBASE_MEASUREMENT_ID,
      prev.updatedAtIso ? prev.measurementId : appletDefaults.measurementId || '',
      40
    ),
    databaseId: cleanVal(
      input.FIREBASE_DATABASE_ID,
      prev.databaseId || currentConfig.primaryDatabaseId || appletDefaults.firestoreDatabaseId || '',
      140
    ),
    secondaryProjectId: cleanVal(input.FIREBASE_SECONDARY_PROJECT_ID, prev.secondaryProjectId, 140),
    secondaryDatabaseId: cleanVal(input.FIREBASE_SECONDARY_DATABASE_ID, prev.secondaryDatabaseId, 140),
    vapidKey: cleanVal(input.FIREBASE_VAPID_KEY, prev.vapidKey, 200),
    viteVapidKey: cleanVal(input.VITE_FIREBASE_VAPID_KEY, prev.viteVapidKey, 200),
    updatedBy: cleanVal(input.updatedBy, prev.updatedBy, 140),
    updatedAtIso: new Date().toISOString(),
  };

  // Strict server-side validation for all Firebase fields (Storage Bucket & Database URL are optional)
  if (next.projectId && !/^[a-z0-9][a-z0-9-]{3,64}$/.test(next.projectId)) {
    return {
      ok: false,
      error: 'Invalid FIREBASE_PROJECT_ID (expected lowercase letters, numbers, and hyphens, 4–64 chars).',
    };
  }
  if (next.apiKey && !/^[A-Za-z0-9_-]{20,120}$/.test(next.apiKey)) {
    return {
      ok: false,
      error: 'Invalid FIREBASE_API_KEY format.',
    };
  }
  if (next.authDomain && !/^[a-zA-Z0-9][a-zA-Z0-9.-]*\.[a-zA-Z]{2,}$/.test(next.authDomain)) {
    return {
      ok: false,
      error: 'Invalid FIREBASE_AUTH_DOMAIN (expected a hostname like your-project.firebaseapp.com).',
    };
  }
  if (next.databaseUrl) {
    try {
      const parsedDbUrl = new URL(next.databaseUrl);
      if (parsedDbUrl.protocol !== 'https:' || !parsedDbUrl.hostname) {
        return { ok: false, error: 'FIREBASE_DATABASE_URL must start with https://.' };
      }
      next.databaseUrl = parsedDbUrl.origin;
    } catch {
      return { ok: false, error: 'Invalid FIREBASE_DATABASE_URL format.' };
    }
  }
  if (next.storageBucket && !/^[a-z0-9][a-z0-9._-]{2,120}$/i.test(next.storageBucket)) {
    return {
      ok: false,
      error: 'Invalid FIREBASE_STORAGE_BUCKET format (leave blank if Firebase Storage is not used).',
    };
  }
  if (next.messagingSenderId && !/^\d{5,24}$/.test(next.messagingSenderId)) {
    return {
      ok: false,
      error: 'Invalid FIREBASE_MESSAGING_SENDER_ID (expected numeric sender ID).',
    };
  }
  if (next.appId && !/^\d+:\d+:(?:web|android|ios):[a-zA-Z0-9_-]+$/.test(next.appId)) {
    return {
      ok: false,
      error: 'Invalid FIREBASE_APP_ID format (expected e.g. 1:123456789:web:abcdef123456).',
    };
  }
  if (next.measurementId && !/^G-[A-Z0-9]+$/i.test(next.measurementId)) {
    return {
      ok: false,
      error: 'Invalid FIREBASE_MEASUREMENT_ID format (expected e.g. G-XXXXXXXXXX or blank).',
    };
  }
  if (next.databaseId && !/^(?:\(default\)|[a-z0-9][a-z0-9-]{2,64})$/.test(next.databaseId)) {
    return {
      ok: false,
      error: 'Invalid FIREBASE_DATABASE_ID (expected "(default)" or a valid Firestore database ID).',
    };
  }
  if (next.secondaryProjectId && !/^[a-z0-9][a-z0-9-]{3,64}$/.test(next.secondaryProjectId)) {
    return { ok: false, error: 'Invalid FIREBASE_SECONDARY_PROJECT_ID format.' };
  }

  // 1. Primary durable save: Neon PostgreSQL (when configured)
  let savedToNeon = false;
  const ep = resolveNeonEndpoint();
  if (ep) {
    const schema = await ensureFirebaseNeonSchema();
    if (!schema.ready) {
      return {
        ok: false,
        error: `Neon PostgreSQL initialization failed: ${schema.error || 'could not prepare firebase_settings table.'}`,
      };
    }
    const upsertRes = await execNeonFirebaseSql(
      `INSERT INTO firebase_settings (
         config_key, api_key, auth_domain, project_id, database_url, storage_bucket,
         messaging_sender_id, app_id, measurement_id, firestore_database_id,
         vapid_public_key, secondary_project_id, secondary_database_id, updated_by, updated_at
       ) VALUES (
         'primary', $1, $2, $3, $4, $5,
         $6, $7, $8, $9,
         $10, $11, $12, $13, NOW()
       )
       ON CONFLICT (config_key) DO UPDATE SET
         api_key = EXCLUDED.api_key,
         auth_domain = EXCLUDED.auth_domain,
         project_id = EXCLUDED.project_id,
         database_url = EXCLUDED.database_url,
         storage_bucket = EXCLUDED.storage_bucket,
         messaging_sender_id = EXCLUDED.messaging_sender_id,
         app_id = EXCLUDED.app_id,
         measurement_id = EXCLUDED.measurement_id,
         firestore_database_id = EXCLUDED.firestore_database_id,
         vapid_public_key = EXCLUDED.vapid_public_key,
         secondary_project_id = EXCLUDED.secondary_project_id,
         secondary_database_id = EXCLUDED.secondary_database_id,
         updated_by = EXCLUDED.updated_by,
         updated_at = NOW()`,
      [
        next.apiKey || '',
        next.authDomain || '',
        next.projectId || '',
        next.databaseUrl || '',
        next.storageBucket || '',
        next.messagingSenderId || '',
        next.appId || '',
        next.measurementId || '',
        next.databaseId || '',
        next.vapidKey || next.viteVapidKey || '',
        next.secondaryProjectId || '',
        next.secondaryDatabaseId || '',
        next.updatedBy || '',
      ]
    );
    if (!upsertRes.usedDb) {
      return {
        ok: false,
        error: `Neon PostgreSQL save failed: ${upsertRes.error || 'unknown database error.'}`,
      };
    }
    savedToNeon = true;
    neonStorageActive = true;
    neonCachedEnv = next;
  }

  // 2. Local server mirror (non-fatal if Neon already succeeded on read-only host)
  try {
    ensurePrivateDirectoryProtected();
    const tmpPath = path.resolve(PRIVATE_DIR, `.${FIREBASE_ENV_FILENAME}.${process.pid}.tmp`);
    if (!isPathInsidePrivateDir(tmpPath) || !isPathInsidePrivateDir(FIREBASE_ENV_PATH)) {
      if (!savedToNeon) {
        return { ok: false, error: 'Invalid server environment config path.' };
      }
    } else {
      fs.writeFileSync(tmpPath, JSON.stringify(next, null, 2), { mode: 0o600 });
      fs.renameSync(tmpPath, FIREBASE_ENV_PATH);
      try {
        fs.chmodSync(FIREBASE_ENV_PATH, 0o600);
      } catch {
        // Non-fatal
      }
    }
  } catch (diskErr) {
    if (!savedToNeon) {
      return {
        ok: false,
        error: `Failed to save Firebase settings on server disk: ${
          diskErr instanceof Error ? diskErr.message : String(diskErr)
        }`,
      };
    }
  }

  neonCachedEnv = next;
  if (next.vapidKey !== undefined) process.env.FIREBASE_VAPID_KEY = next.vapidKey;
  if (next.viteVapidKey !== undefined) process.env.VITE_FIREBASE_VAPID_KEY = next.viteVapidKey;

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

export async function testFirebaseConnectivity(): Promise<{
  ok: boolean;
  checkedAtIso: string;
  storageBackend: 'neon' | 'local';
  storageLabel: string;
  webConfig: {
    ok: boolean;
    missingRequired: string[];
    optionalUnused: string[];
    projectId: string;
    authDomain: string;
    firestoreDatabaseId: string;
  };
  authLookup: {
    ok: boolean;
    status: number;
    message: string;
  };
  neonPersistence: {
    configured: boolean;
    ok: boolean;
    hasSavedRow: boolean;
    message: string;
  };
  firestoreAdmin: DbDiagnosticResult;
}> {
  const checkedAtIso = new Date().toISOString();
  const webCfg = getPublicFirebaseWebConfig();
  const requiredFields: Array<[string, string]> = [
    ['FIREBASE_API_KEY', webCfg.apiKey],
    ['FIREBASE_AUTH_DOMAIN', webCfg.authDomain],
    ['FIREBASE_PROJECT_ID', webCfg.projectId],
    ['FIREBASE_MESSAGING_SENDER_ID', webCfg.messagingSenderId],
    ['FIREBASE_APP_ID', webCfg.appId],
  ];
  const missingRequired = requiredFields.filter(([, val]) => !val.trim()).map(([name]) => name);
  const optionalUnused: string[] = [];
  if (!webCfg.databaseURL) optionalUnused.push('FIREBASE_DATABASE_URL');
  if (!webCfg.storageBucket) optionalUnused.push('FIREBASE_STORAGE_BUCKET');

  // Verify Google Identity Toolkit API key reachability without creating/modifying users
  let authLookup: { ok: boolean; status: number; message: string } = {
    ok: false,
    status: 0,
    message: 'Missing FIREBASE_API_KEY.',
  };
  if (webCfg.apiKey) {
    try {
      const resp = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:createAuthUri?key=${encodeURIComponent(webCfg.apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            identifier: 'healthcheck@swaribet.invalid',
            continueUri: 'https://swaribet.gt.tc',
          }),
          signal: AbortSignal.timeout(8_000),
        }
      );
      const bodyJson = (await resp.json().catch(() => null)) as { error?: { message?: string } } | null;
      const errMsg = String(bodyJson?.error?.message || '');
      if (resp.ok || errMsg === 'INVALID_CONTINUE_URI' || errMsg === 'UNAUTHORIZED_DOMAIN') {
        authLookup = {
          ok: true,
          status: resp.status,
          message: `Firebase Identity API reachable with API key for project "${webCfg.projectId}".`,
        };
      } else {
        authLookup = {
          ok: false,
          status: resp.status,
          message: errMsg || `Firebase Auth API check returned HTTP ${resp.status}.`,
        };
      }
    } catch (err) {
      authLookup = {
        ok: false,
        status: 0,
        message: err instanceof Error ? err.message.slice(0, 140) : 'Auth API check failed.',
      };
    }
  }

  // Verify Neon persistence table
  const storage = getFirebaseEnvStorageBackend();
  const ep = resolveNeonEndpoint();
  let neonPersistence: {
    configured: boolean;
    ok: boolean;
    hasSavedRow: boolean;
    message: string;
  } = {
    configured: Boolean(ep),
    ok: !ep,
    hasSavedRow: false,
    message: ep
      ? 'Checking Neon PostgreSQL...'
      : 'NEON_DATABASE_URL not set on server; using local private/firebase-env.json fallback.',
  };
  if (ep) {
    const schema = await ensureFirebaseNeonSchema();
    if (!schema.ready) {
      neonPersistence = {
        configured: true,
        ok: false,
        hasSavedRow: false,
        message: schema.error || 'Could not reach Neon PostgreSQL.',
      };
    } else {
      const q = await execNeonFirebaseSql(
        `SELECT project_id, updated_at FROM firebase_settings WHERE config_key = 'primary' LIMIT 1`
      );
      const rowExists = Boolean(q.usedDb && q.rows[0]);
      neonPersistence = {
        configured: true,
        ok: q.usedDb,
        hasSavedRow: rowExists,
        message: q.usedDb
          ? rowExists
            ? `Neon PostgreSQL (${ep.host}) connected with saved Firebase settings.`
            : `Neon PostgreSQL (${ep.host}) connected (ready; click Save to persist row).`
          : q.error || 'Neon query failed.',
      };
    }
  }

  const diag = await diagnoseFirestoreConnections();
  const firestoreAdmin = diag.primary;
  const webConfigOk = missingRequired.length === 0;
  const overallOk =
    webConfigOk &&
    authLookup.ok &&
    (!neonPersistence.configured || neonPersistence.ok);

  return {
    ok: overallOk,
    checkedAtIso,
    storageBackend: storage.backend,
    storageLabel: storage.label,
    webConfig: {
      ok: webConfigOk,
      missingRequired,
      optionalUnused,
      projectId: webCfg.projectId,
      authDomain: webCfg.authDomain,
      firestoreDatabaseId: webCfg.firestoreDatabaseId,
    },
    authLookup,
    neonPersistence,
    firestoreAdmin,
  };
}
