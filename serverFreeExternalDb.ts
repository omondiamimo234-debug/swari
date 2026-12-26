import fs from 'node:fs';
import path from 'node:path';
import { MongoClient } from 'mongodb';
import { Pool } from 'pg';

export type FreeExternalDbProvider = 'turso' | 'neon' | 'mongodb';

export interface FreeExternalDbConfig {
  tursoUrl?: string;
  tursoAuthToken?: string;
  neonDatabaseUrl?: string;
  mongoUri?: string;
  updatedAtIso?: string;
}

export interface FreeExternalDbStatus {
  turso: { configured: boolean; host: string; tokenSet: boolean };
  neon: { configured: boolean; host: string };
  mongodb: { configured: boolean; host: string; dbName: string; uriSet: boolean };
  activeCount: number;
  updatedAtIso: string;
}

const PRIVATE_DIR = path.resolve(process.cwd(), 'private');
const CONFIG_FILE = path.join(PRIVATE_DIR, 'free-db-config.json');
const REQUEST_TIMEOUT_MS = 10_000;

let cachedConfig: FreeExternalDbConfig | null = null;
let tursoSchemaReadyFor = '';
let neonSchemaReadyFor = '';
let cachedMongoClient: MongoClient | null = null;
let cachedMongoUriKey = '';
let cachedHealthNeonPool: Pool | null = null;
let cachedHealthNeonConn = '';
let cachedNeonHealthProbe: {
  connKey: string;
  checkedAtMs: number;
  result: {
    configured: boolean;
    connected: boolean;
    mode: 'pg' | 'http' | 'none';
    latencyMs?: number;
    error?: string;
  };
} | null = null;

function ensurePrivateDir(): void {
  if (!fs.existsSync(PRIVATE_DIR)) {
    fs.mkdirSync(PRIVATE_DIR, { recursive: true, mode: 0o700 });
  }
}

function readStoredConfig(): FreeExternalDbConfig {
  if (cachedConfig) return cachedConfig;
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      const raw = fs.readFileSync(CONFIG_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        cachedConfig = {
          tursoUrl: typeof parsed.tursoUrl === 'string' ? parsed.tursoUrl : undefined,
          tursoAuthToken: typeof parsed.tursoAuthToken === 'string' ? parsed.tursoAuthToken : undefined,
          neonDatabaseUrl: typeof parsed.neonDatabaseUrl === 'string' ? parsed.neonDatabaseUrl : undefined,
          mongoUri: typeof parsed.mongoUri === 'string' ? parsed.mongoUri : undefined,
          updatedAtIso: typeof parsed.updatedAtIso === 'string' ? parsed.updatedAtIso : undefined,
        };
        return cachedConfig;
      }
    }
  } catch {
    // Non-fatal fallback to env vars
  }
  cachedConfig = {};
  return cachedConfig;
}

function isDisallowedHost(hostname: string): boolean {
  const lower = hostname.trim().toLowerCase();
  return (
    !lower ||
    lower === 'localhost' ||
    lower === '127.0.0.1' ||
    lower === '::1' ||
    lower === '0.0.0.0' ||
    lower.endsWith('.local') ||
    lower.startsWith('10.') ||
    lower.startsWith('192.168.') ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(lower) ||
    lower.startsWith('169.254.')
  );
}

function normalizeTursoHttpBase(rawUrl: string): string {
  const clean = rawUrl.trim().replace(/\/+$/, '');
  if (!clean) return '';
  const asHttps = clean.startsWith('libsql://')
    ? `https://${clean.slice('libsql://'.length)}`
    : clean;
  try {
    const u = new URL(asHttps);
    if (u.protocol !== 'https:' || isDisallowedHost(u.hostname)) return '';
    return `${u.protocol}//${u.host}`;
  } catch {
    return '';
  }
}

function parseNeonEndpoint(rawConn: string): { httpSqlUrl: string; connString: string; host: string } | null {
  const clean = rawConn.trim();
  if (!clean) return null;
  try {
    const normalized = clean.startsWith('postgres://')
      ? `postgresql://${clean.slice('postgres://'.length)}`
      : clean;
    const u = new URL(normalized);
    if (
      (u.protocol !== 'postgresql:' && u.protocol !== 'https:') ||
      isDisallowedHost(u.hostname)
    ) {
      return null;
    }
    const httpSqlUrl = `https://${u.hostname}/sql`;
    return {
      httpSqlUrl,
      connString: normalized.startsWith('https://') ? '' : normalized,
      host: u.hostname,
    };
  } catch {
    return null;
  }
}

function parseMongoEndpoint(rawUri: string): {
  uri: string;
  host: string;
  dbName: string;
} | null {
  const clean = rawUri.trim();
  if (!clean) return null;
  if (/<username>|<password>/i.test(clean)) return null;
  if (!clean.startsWith('mongodb://') && !clean.startsWith('mongodb+srv://')) return null;
  try {
    const u = new URL(clean);
    if (!u.hostname || isDisallowedHost(u.hostname)) return null;
    // Allow hostname list in multi-host URIs; ensure primary host isn't disallowed
    const rawPath = (u.pathname || '').replace(/^\/+/, '').trim();
    const dbName =
      rawPath ||
      (u.hostname.endsWith('.firestore.goog')
        ? 'ai-studio-8ca8d73f-d019-4a23-bafc-1364be878146'
        : 'swaribet');
    return {
      uri: clean,
      host: u.hostname,
      dbName,
    };
  } catch {
    return null;
  }
}

async function resetCachedMongoClient(): Promise<void> {
  const old = cachedMongoClient;
  cachedMongoClient = null;
  cachedMongoUriKey = '';
  if (old) {
    await old.close().catch(() => {});
  }
}

async function getMongoClientAndDb(uri: string, dbName: string) {
  if (cachedMongoClient && cachedMongoUriKey === uri) {
    return cachedMongoClient.db(dbName);
  }
  await resetCachedMongoClient();
  const client = new MongoClient(uri, {
    serverSelectionTimeoutMS: 8_000,
    connectTimeoutMS: 8_000,
    socketTimeoutMS: REQUEST_TIMEOUT_MS,
    maxPoolSize: 5,
  });
  await client.connect();
  cachedMongoClient = client;
  cachedMongoUriKey = uri;
  return client.db(dbName);
}

function resolveEffective() {
  const s = readStoredConfig();
  const tursoUrlRaw = (s.tursoUrl || process.env.TURSO_DATABASE_URL || '').trim();
  const tursoToken = (s.tursoAuthToken || process.env.TURSO_AUTH_TOKEN || '').trim();
  const neonRaw = (
    s.neonDatabaseUrl ||
    process.env.NEON_DATABASE_URL ||
    process.env.DATABASE_URL ||
    ''
  ).trim();
  const mongoRaw = (
    s.mongoUri ||
    process.env.MONGODB_URI ||
    process.env.MONGO_URI ||
    process.env.FIRESTORE_MONGODB_URI ||
    ''
  ).trim();

  const tursoBase = normalizeTursoHttpBase(tursoUrlRaw);
  const neon = parseNeonEndpoint(neonRaw);
  const mongo = parseMongoEndpoint(mongoRaw);

  return {
    turso: {
      baseUrl: tursoBase,
      token: tursoToken,
      configured: Boolean(tursoBase && tursoToken),
    },
    neon: {
      httpSqlUrl: neon?.httpSqlUrl || '',
      connString: neon?.connString || '',
      host: neon?.host || '',
      configured: Boolean(neon?.httpSqlUrl && neon?.connString),
    },
    mongodb: {
      uri: mongo?.uri || '',
      host: mongo?.host || '',
      dbName: mongo?.dbName || '',
      configured: Boolean(mongo?.uri && mongo?.dbName),
    },
    updatedAtIso: s.updatedAtIso || '',
  };
}

export function getEffectiveNeonConfig(): {
  configured: boolean;
  connString: string;
  httpSqlUrl: string;
  host: string;
} {
  const eff = resolveEffective();
  return eff.neon;
}

export async function probeNeonDatabaseHealth(forceRefresh = false): Promise<{
  configured: boolean;
  connected: boolean;
  mode: 'pg' | 'http' | 'none';
  latencyMs?: number;
  error?: string;
}> {
  const eff = resolveEffective().neon;
  if (!eff.configured || !eff.connString) {
    return { configured: false, connected: false, mode: 'none' };
  }

  const now = Date.now();
  if (
    !forceRefresh &&
    cachedNeonHealthProbe &&
    cachedNeonHealthProbe.connKey === eff.connString &&
    now - cachedNeonHealthProbe.checkedAtMs < 5_000
  ) {
    return cachedNeonHealthProbe.result;
  }

  const started = Date.now();
  if (!cachedHealthNeonPool || cachedHealthNeonConn !== eff.connString) {
    if (cachedHealthNeonPool) {
      void cachedHealthNeonPool.end().catch(() => {});
    }
    cachedHealthNeonPool = new Pool({
      connectionString: eff.connString,
      ssl: { rejectUnauthorized: false },
      max: 2,
      idleTimeoutMillis: 20_000,
      connectionTimeoutMillis: 4_000,
      query_timeout: 4_000,
    });
    cachedHealthNeonConn = eff.connString;
  }

  try {
    await cachedHealthNeonPool.query('SELECT 1 AS ok');
    const result = {
      configured: true,
      connected: true,
      mode: 'pg' as const,
      latencyMs: Math.max(1, Date.now() - started),
    };
    cachedNeonHealthProbe = { connKey: eff.connString, checkedAtMs: Date.now(), result };
    return result;
  } catch {
    const httpProbe = await execNeonSql(eff.httpSqlUrl, eff.connString, 'SELECT 1 AS ok');
    if (httpProbe.ok) {
      const result = {
        configured: true,
        connected: true,
        mode: 'http' as const,
        latencyMs: Math.max(1, Date.now() - started),
      };
      cachedNeonHealthProbe = { connKey: eff.connString, checkedAtMs: Date.now(), result };
      return result;
    }
    const result = {
      configured: true,
      connected: false,
      mode: 'none' as const,
      latencyMs: Math.max(1, Date.now() - started),
      error: 'Unable to reach Neon PostgreSQL database.',
    };
    cachedNeonHealthProbe = { connKey: eff.connString, checkedAtMs: Date.now(), result };
    return result;
  }
}

function safeHostOf(urlStr: string): string {
  if (!urlStr) return '';
  try {
    return new URL(urlStr).hostname;
  } catch {
    return '';
  }
}

export function getFreeDbPublicStatus(): FreeExternalDbStatus {
  const eff = resolveEffective();
  const activeCount = [eff.turso.configured, eff.neon.configured, eff.mongodb.configured].filter(Boolean).length;

  return {
    turso: {
      configured: eff.turso.configured,
      host: safeHostOf(eff.turso.baseUrl),
      tokenSet: Boolean(eff.turso.token),
    },
    neon: {
      configured: eff.neon.configured,
      host: eff.neon.host,
    },
    mongodb: {
      configured: eff.mongodb.configured,
      host: eff.mongodb.host,
      dbName: eff.mongodb.dbName,
      uriSet: Boolean(eff.mongodb.uri),
    },
    activeCount,
    updatedAtIso: eff.updatedAtIso,
  };
}

export function saveFreeDbConfig(input: {
  tursoUrl?: string;
  tursoAuthToken?: string;
  neonDatabaseUrl?: string;
  mongoUri?: string;
}): { ok: boolean; status?: FreeExternalDbStatus; error?: string } {
  const current = readStoredConfig();
  const next: FreeExternalDbConfig = { ...current };

  if (typeof input.tursoUrl === 'string') {
    const t = input.tursoUrl.trim();
    if (!t) {
      delete next.tursoUrl;
    } else {
      if (!normalizeTursoHttpBase(t)) {
        return { ok: false, error: 'Turso URL must start with libsql:// or https:// and use a public host.' };
      }
      next.tursoUrl = t;
    }
  }
  if (typeof input.tursoAuthToken === 'string' && input.tursoAuthToken.trim()) {
    next.tursoAuthToken = input.tursoAuthToken.trim();
  }

  if (typeof input.neonDatabaseUrl === 'string') {
    const n = input.neonDatabaseUrl.trim();
    if (!n) {
      delete next.neonDatabaseUrl;
    } else {
      if (!parseNeonEndpoint(n)) {
        return { ok: false, error: 'Neon URL must be a valid postgres:// / postgresql:// connection string.' };
      }
      next.neonDatabaseUrl = n;
    }
  }

  if (typeof input.mongoUri === 'string') {
    const m = input.mongoUri.trim();
    if (!m) {
      delete next.mongoUri;
      void resetCachedMongoClient();
    } else {
      if (/<username>|<password>/i.test(m)) {
        return { ok: false, error: 'Replace <username> and <password> with your real MongoDB database credentials.' };
      }
      if (!parseMongoEndpoint(m)) {
        return { ok: false, error: 'MongoDB URI must start with mongodb:// or mongodb+srv:// and use a valid public host.' };
      }
      next.mongoUri = m;
      void resetCachedMongoClient();
    }
  }

  next.updatedAtIso = new Date().toISOString();
  try {
    ensurePrivateDir();
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(next, null, 2), { encoding: 'utf8', mode: 0o600 });
    try {
      fs.chmodSync(CONFIG_FILE, 0o600);
    } catch {
      // Non-fatal
    }
    cachedConfig = next;
    tursoSchemaReadyFor = '';
    neonSchemaReadyFor = '';
    return { ok: true, status: getFreeDbPublicStatus() };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Could not persist free DB config.',
    };
  }
}

export function clearFreeDbProvider(provider: FreeExternalDbProvider): FreeExternalDbStatus {
  const current = { ...readStoredConfig() };
  if (provider === 'turso') {
    delete current.tursoUrl;
    delete current.tursoAuthToken;
    tursoSchemaReadyFor = '';
  } else if (provider === 'neon') {
    delete current.neonDatabaseUrl;
    neonSchemaReadyFor = '';
  } else if (provider === 'mongodb') {
    delete current.mongoUri;
    void resetCachedMongoClient();
  }
  current.updatedAtIso = new Date().toISOString();
  try {
    ensurePrivateDir();
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(current, null, 2), { encoding: 'utf8', mode: 0o600 });
    cachedConfig = current;
  } catch {
    // Non-fatal
  }
  return getFreeDbPublicStatus();
}

async function execTursoPipeline(
  baseUrl: string,
  token: string,
  statements: Array<{ sql: string; args?: Array<{ type: 'text'; value: string }> }>
): Promise<{ ok: boolean; rows?: unknown[][]; error?: string }> {
  try {
    const requests = [
      ...statements.map((stmt) => ({
        type: 'execute',
        stmt: {
          sql: stmt.sql,
          ...(stmt.args ? { args: stmt.args } : {}),
        },
      })),
      { type: 'close' },
    ];
    const resp = await fetch(`${baseUrl}/v2/pipeline`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ requests }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    const json = (await resp.json().catch(() => ({}))) as {
      results?: Array<{
        type?: string;
        error?: { message?: string };
        response?: { result?: { rows?: unknown[][] } };
      }>;
      error?: string;
      message?: string;
    };
    if (!resp.ok) {
      return { ok: false, error: json.error || json.message || `Turso HTTP ${resp.status}` };
    }
    const firstErr = json.results?.find((r) => r.type === 'error' || r.error);
    if (firstErr) {
      return { ok: false, error: firstErr.error?.message || 'Turso SQL error' };
    }
    const firstRows = json.results?.[0]?.response?.result?.rows;
    return { ok: true, rows: firstRows };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Turso request failed.' };
  }
}

async function ensureTursoSchema(baseUrl: string, token: string): Promise<boolean> {
  if (tursoSchemaReadyFor === baseUrl) return true;
  const res = await execTursoPipeline(baseUrl, token, [
    {
      sql: 'CREATE TABLE IF NOT EXISTS swaribet_records (doc_key TEXT PRIMARY KEY, collection TEXT NOT NULL, doc_id TEXT NOT NULL, payload TEXT NOT NULL, updated_at TEXT NOT NULL)',
    },
  ]);
  if (res.ok) {
    tursoSchemaReadyFor = baseUrl;
    return true;
  }
  return false;
}

async function execNeonSql(
  httpSqlUrl: string,
  connString: string,
  query: string,
  params: unknown[] = []
): Promise<{ ok: boolean; rows?: Array<Record<string, unknown>>; error?: string }> {
  try {
    const resp = await fetch(httpSqlUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Neon-Connection-String': connString,
      },
      body: JSON.stringify({ query, params }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    const json = (await resp.json().catch(() => ({}))) as {
      rows?: Array<Record<string, unknown>>;
      message?: string;
      error?: string;
    };
    if (!resp.ok) {
      return { ok: false, error: json.message || json.error || `Neon HTTP ${resp.status}` };
    }
    return { ok: true, rows: Array.isArray(json.rows) ? json.rows : [] };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Neon HTTP SQL failed.' };
  }
}

async function ensureNeonSchema(httpSqlUrl: string, connString: string): Promise<boolean> {
  if (neonSchemaReadyFor === httpSqlUrl) return true;
  const res = await execNeonSql(
    httpSqlUrl,
    connString,
    `CREATE TABLE IF NOT EXISTS swaribet_records (
      doc_key TEXT PRIMARY KEY,
      collection TEXT NOT NULL,
      doc_id TEXT NOT NULL,
      payload JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`
  );
  if (res.ok) {
    neonSchemaReadyFor = httpSqlUrl;
    return true;
  }
  return false;
}

export async function testFreeDbProvider(
  provider: FreeExternalDbProvider
): Promise<{ ok: boolean; message?: string; error?: string }> {
  const eff = resolveEffective();
  if (provider === 'turso') {
    if (!eff.turso.configured) {
      return { ok: false, error: 'Enter Turso Database URL and Auth Token first.' };
    }
    const okSchema = await ensureTursoSchema(eff.turso.baseUrl, eff.turso.token);
    if (!okSchema) {
      return { ok: false, error: 'Turso rejected credentials or schema creation.' };
    }
    const probe = await execTursoPipeline(eff.turso.baseUrl, eff.turso.token, [
      { sql: 'SELECT 1 AS ok' },
    ]);
    return probe.ok
      ? { ok: true, message: `Turso (5 GB Free libSQL) connected cleanly at ${safeHostOf(eff.turso.baseUrl)}.` }
      : { ok: false, error: probe.error || 'Turso probe failed.' };
  }

  if (provider === 'neon') {
    if (!eff.neon.configured) {
      return { ok: false, error: 'Enter Neon Postgres connection string first.' };
    }
    const okSchema = await ensureNeonSchema(eff.neon.httpSqlUrl, eff.neon.connString);
    if (!okSchema) {
      return { ok: false, error: 'Neon Serverless HTTP connection or schema setup failed.' };
    }
    const probe = await execNeonSql(eff.neon.httpSqlUrl, eff.neon.connString, 'SELECT 1 AS ok');
    return probe.ok
      ? { ok: true, message: `Neon Postgres (1–20 GB Free) connected cleanly via HTTPS (${eff.neon.host}).` }
      : { ok: false, error: probe.error || 'Neon probe failed.' };
  }

  if (!eff.mongodb.configured) {
    return { ok: false, error: 'Enter your MongoDB / Firestore Mongo API connection URI first.' };
  }
  try {
    const db = await getMongoClientAndDb(eff.mongodb.uri, eff.mongodb.dbName);
    await db.command({ ping: 1 });
    await db.collection('swaribet_records').findOne({ doc_key: '__health_probe__' });
    return {
      ok: true,
      message: `MongoDB connected cleanly (${eff.mongodb.host} / ${eff.mongodb.dbName}).`,
    };
  } catch (err) {
    await resetCachedMongoClient();
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'MongoDB connection probe failed.',
    };
  }
}

export async function mirrorRecordToFreeDbs(
  collection: string,
  docId: string,
  payload: unknown
): Promise<{ synced: FreeExternalDbProvider[]; failed: FreeExternalDbProvider[] }> {
  const eff = resolveEffective();
  const synced: FreeExternalDbProvider[] = [];
  const failed: FreeExternalDbProvider[] = [];
  if (!eff.turso.configured && !eff.neon.configured && !eff.mongodb.configured) {
    return { synced, failed };
  }

  const cleanCol = String(collection || 'default').slice(0, 64);
  const cleanId = String(docId || 'default').slice(0, 140);
  const docKey = `${cleanCol}:${cleanId}`;
  const updatedAt = new Date().toISOString();
  const serialized = JSON.stringify(payload ?? {});

  const tasks: Array<Promise<void>> = [];

  if (eff.turso.configured) {
    tasks.push(
      (async () => {
        const schemaOk = await ensureTursoSchema(eff.turso.baseUrl, eff.turso.token);
        if (!schemaOk) {
          failed.push('turso');
          return;
        }
        const res = await execTursoPipeline(eff.turso.baseUrl, eff.turso.token, [
          {
            sql: `INSERT INTO swaribet_records (doc_key, collection, doc_id, payload, updated_at)
                  VALUES (?, ?, ?, ?, ?)
                  ON CONFLICT(doc_key) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at`,
            args: [
              { type: 'text', value: docKey },
              { type: 'text', value: cleanCol },
              { type: 'text', value: cleanId },
              { type: 'text', value: serialized },
              { type: 'text', value: updatedAt },
            ],
          },
        ]);
        if (res.ok) synced.push('turso');
        else failed.push('turso');
      })()
    );
  }

  if (eff.neon.configured) {
    tasks.push(
      (async () => {
        const schemaOk = await ensureNeonSchema(eff.neon.httpSqlUrl, eff.neon.connString);
        if (!schemaOk) {
          failed.push('neon');
          return;
        }
        const res = await execNeonSql(
          eff.neon.httpSqlUrl,
          eff.neon.connString,
          `INSERT INTO swaribet_records (doc_key, collection, doc_id, payload, updated_at)
           VALUES ($1, $2, $3, $4::jsonb, $5::timestamptz)
           ON CONFLICT (doc_key) DO UPDATE SET payload = EXCLUDED.payload, updated_at = EXCLUDED.updated_at`,
          [docKey, cleanCol, cleanId, serialized, updatedAt]
        );
        if (res.ok) synced.push('neon');
        else failed.push('neon');
      })()
    );
  }

  if (eff.mongodb.configured) {
    tasks.push(
      (async () => {
        try {
          const db = await getMongoClientAndDb(eff.mongodb.uri, eff.mongodb.dbName);
          await db.collection('swaribet_records').updateOne(
            { doc_key: docKey },
            {
              $set: {
                doc_key: docKey,
                collection: cleanCol,
                doc_id: cleanId,
                payload: payload ?? {},
                updated_at: updatedAt,
              },
            },
            { upsert: true }
          );
          synced.push('mongodb');
        } catch {
          await resetCachedMongoClient();
          failed.push('mongodb');
        }
      })()
    );
  }

  await Promise.allSettled(tasks);
  return { synced, failed };
}

export async function readRecordFromFreeDbs<T = Record<string, unknown>>(
  collection: string,
  docId: string
): Promise<T | null> {
  const eff = resolveEffective();
  const docKey = `${String(collection || 'default').slice(0, 64)}:${String(docId || 'default').slice(0, 140)}`;

  if (eff.turso.configured) {
    const res = await execTursoPipeline(eff.turso.baseUrl, eff.turso.token, [
      {
        sql: 'SELECT payload FROM swaribet_records WHERE doc_key = ? LIMIT 1',
        args: [{ type: 'text', value: docKey }],
      },
    ]);
    const cell = (res.rows?.[0]?.[0] as { value?: string } | undefined)?.value;
    if (res.ok && typeof cell === 'string') {
      try {
        return JSON.parse(cell) as T;
      } catch {
        // Continue to next free DB
      }
    }
  }

  if (eff.neon.configured) {
    const res = await execNeonSql(
      eff.neon.httpSqlUrl,
      eff.neon.connString,
      'SELECT payload FROM swaribet_records WHERE doc_key = $1 LIMIT 1',
      [docKey]
    );
    const raw = res.rows?.[0]?.payload;
    if (res.ok && raw) {
      if (typeof raw === 'string') {
        try {
          return JSON.parse(raw) as T;
        } catch {
          // Continue
        }
      } else if (typeof raw === 'object') {
        return raw as T;
      }
    }
  }

  if (eff.mongodb.configured) {
    try {
      const db = await getMongoClientAndDb(eff.mongodb.uri, eff.mongodb.dbName);
      const doc = await db.collection('swaribet_records').findOne<{ payload?: T }>({ doc_key: docKey });
      if (doc?.payload) return doc.payload;
    } catch {
      await resetCachedMongoClient();
      // Ignore
    }
  }

  return null;
}
