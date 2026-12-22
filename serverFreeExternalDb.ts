import fs from 'node:fs';
import path from 'node:path';

export type FreeExternalDbProvider = 'turso' | 'neon' | 'supabase' | 'upstash';

export interface FreeExternalDbConfig {
  tursoUrl?: string;
  tursoAuthToken?: string;
  neonDatabaseUrl?: string;
  supabaseUrl?: string;
  supabaseKey?: string;
  upstashUrl?: string;
  upstashToken?: string;
  updatedAtIso?: string;
}

export interface FreeExternalDbStatus {
  turso: { configured: boolean; host: string; tokenSet: boolean };
  neon: { configured: boolean; host: string };
  supabase: { configured: boolean; host: string; keySet: boolean };
  upstash: { configured: boolean; host: string; tokenSet: boolean };
  activeCount: number;
  updatedAtIso: string;
}

const PRIVATE_DIR = path.resolve(process.cwd(), 'private');
const CONFIG_FILE = path.join(PRIVATE_DIR, 'free-db-config.json');
const REQUEST_TIMEOUT_MS = 10_000;

let cachedConfig: FreeExternalDbConfig | null = null;
let tursoSchemaReadyFor = '';
let neonSchemaReadyFor = '';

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
          supabaseUrl: typeof parsed.supabaseUrl === 'string' ? parsed.supabaseUrl : undefined,
          supabaseKey: typeof parsed.supabaseKey === 'string' ? parsed.supabaseKey : undefined,
          upstashUrl: typeof parsed.upstashUrl === 'string' ? parsed.upstashUrl : undefined,
          upstashToken: typeof parsed.upstashToken === 'string' ? parsed.upstashToken : undefined,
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

function normalizeHttpsBase(rawUrl: string): string {
  const clean = rawUrl.trim().replace(/\/+$/, '');
  if (!clean) return '';
  try {
    const u = new URL(clean);
    if (u.protocol !== 'https:' || isDisallowedHost(u.hostname)) return '';
    return `${u.protocol}//${u.host}`;
  } catch {
    return '';
  }
}

function resolveEffective() {
  const s = readStoredConfig();
  const tursoUrlRaw = (s.tursoUrl || process.env.TURSO_DATABASE_URL || '').trim();
  const tursoToken = (s.tursoAuthToken || process.env.TURSO_AUTH_TOKEN || '').trim();
  const neonRaw = (s.neonDatabaseUrl || process.env.NEON_DATABASE_URL || '').trim();
  const supabaseRaw = (s.supabaseUrl || process.env.SUPABASE_URL || '').trim();
  const supabaseKey = (
    s.supabaseKey ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    ''
  ).trim();
  const upstashRaw = (s.upstashUrl || process.env.UPSTASH_REDIS_REST_URL || '').trim();
  const upstashToken = (s.upstashToken || process.env.UPSTASH_REDIS_REST_TOKEN || '').trim();

  const tursoBase = normalizeTursoHttpBase(tursoUrlRaw);
  const neon = parseNeonEndpoint(neonRaw);
  const supabaseBase = normalizeHttpsBase(supabaseRaw);
  const upstashBase = normalizeHttpsBase(upstashRaw);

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
    supabase: {
      baseUrl: supabaseBase,
      key: supabaseKey,
      configured: Boolean(supabaseBase && supabaseKey),
    },
    upstash: {
      baseUrl: upstashBase,
      token: upstashToken,
      configured: Boolean(upstashBase && upstashToken),
    },
    updatedAtIso: s.updatedAtIso || '',
  };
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
  const activeCount = [
    eff.turso.configured,
    eff.neon.configured,
    eff.supabase.configured,
    eff.upstash.configured,
  ].filter(Boolean).length;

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
    supabase: {
      configured: eff.supabase.configured,
      host: safeHostOf(eff.supabase.baseUrl),
      keySet: Boolean(eff.supabase.key),
    },
    upstash: {
      configured: eff.upstash.configured,
      host: safeHostOf(eff.upstash.baseUrl),
      tokenSet: Boolean(eff.upstash.token),
    },
    activeCount,
    updatedAtIso: eff.updatedAtIso,
  };
}

export function saveFreeDbConfig(input: {
  tursoUrl?: string;
  tursoAuthToken?: string;
  neonDatabaseUrl?: string;
  supabaseUrl?: string;
  supabaseKey?: string;
  upstashUrl?: string;
  upstashToken?: string;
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

  if (typeof input.supabaseUrl === 'string') {
    const s = input.supabaseUrl.trim();
    if (!s) {
      delete next.supabaseUrl;
    } else {
      if (!normalizeHttpsBase(s)) {
        return { ok: false, error: 'Supabase URL must start with https:// and use a public host.' };
      }
      next.supabaseUrl = s;
    }
  }
  if (typeof input.supabaseKey === 'string' && input.supabaseKey.trim()) {
    next.supabaseKey = input.supabaseKey.trim();
  }

  if (typeof input.upstashUrl === 'string') {
    const u = input.upstashUrl.trim();
    if (!u) {
      delete next.upstashUrl;
    } else {
      if (!normalizeHttpsBase(u)) {
        return { ok: false, error: 'Upstash REST URL must start with https:// and use a public host.' };
      }
      next.upstashUrl = u;
    }
  }
  if (typeof input.upstashToken === 'string' && input.upstashToken.trim()) {
    next.upstashToken = input.upstashToken.trim();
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
  } else if (provider === 'supabase') {
    delete current.supabaseUrl;
    delete current.supabaseKey;
  } else if (provider === 'upstash') {
    delete current.upstashUrl;
    delete current.upstashToken;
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

  if (provider === 'supabase') {
    if (!eff.supabase.configured) {
      return { ok: false, error: 'Enter Supabase Project URL and Service Role Key first.' };
    }
    try {
      const resp = await fetch(
        `${eff.supabase.baseUrl}/rest/v1/swaribet_records?select=doc_key&limit=1`,
        {
          headers: {
            apikey: eff.supabase.key,
            Authorization: `Bearer ${eff.supabase.key}`,
          },
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        }
      );
      if (resp.ok) {
        return {
          ok: true,
          message: `Supabase (500 MB Free) connected & swaribet_records table verified.`,
        };
      }
      const errJson = (await resp.json().catch(() => ({}))) as { message?: string; hint?: string };
      return {
        ok: false,
        error:
          errJson.message?.includes('swaribet_records')
            ? 'Supabase connected, but run once in Supabase SQL Editor: CREATE TABLE IF NOT EXISTS swaribet_records (doc_key text primary key, collection text, doc_id text, payload jsonb, updated_at timestamptz default now());'
            : errJson.message || `Supabase HTTP ${resp.status}`,
      };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Supabase probe failed.' };
    }
  }

  if (!eff.upstash.configured) {
    return { ok: false, error: 'Enter Upstash Redis REST URL and Token first.' };
  }
  try {
    const resp = await fetch(eff.upstash.baseUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${eff.upstash.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(['PING']),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    const json = (await resp.json().catch(() => ({}))) as { result?: string; error?: string };
    if (resp.ok && json.result) {
      return { ok: true, message: `Upstash Redis REST connected cleanly (${json.result}).` };
    }
    return { ok: false, error: json.error || `Upstash HTTP ${resp.status}` };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Upstash probe failed.' };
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
  if (
    !eff.turso.configured &&
    !eff.neon.configured &&
    !eff.supabase.configured &&
    !eff.upstash.configured
  ) {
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

  if (eff.supabase.configured) {
    tasks.push(
      (async () => {
        try {
          const resp = await fetch(
            `${eff.supabase.baseUrl}/rest/v1/swaribet_records?on_conflict=doc_key`,
            {
              method: 'POST',
              headers: {
                apikey: eff.supabase.key,
                Authorization: `Bearer ${eff.supabase.key}`,
                'Content-Type': 'application/json',
                Prefer: 'resolution=merge-duplicates,return=minimal',
              },
              body: JSON.stringify({
                doc_key: docKey,
                collection: cleanCol,
                doc_id: cleanId,
                payload: payload ?? {},
                updated_at: updatedAt,
              }),
              signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
            }
          );
          if (resp.ok) synced.push('supabase');
          else failed.push('supabase');
        } catch {
          failed.push('supabase');
        }
      })()
    );
  }

  if (eff.upstash.configured) {
    tasks.push(
      (async () => {
        try {
          const resp = await fetch(eff.upstash.baseUrl, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${eff.upstash.token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(['SET', `swaribet:${docKey}`, serialized]),
            signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
          });
          if (resp.ok) synced.push('upstash');
          else failed.push('upstash');
        } catch {
          failed.push('upstash');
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

  if (eff.supabase.configured) {
    try {
      const resp = await fetch(
        `${eff.supabase.baseUrl}/rest/v1/swaribet_records?doc_key=eq.${encodeURIComponent(docKey)}&select=payload&limit=1`,
        {
          headers: {
            apikey: eff.supabase.key,
            Authorization: `Bearer ${eff.supabase.key}`,
          },
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        }
      );
      if (resp.ok) {
        const rows = (await resp.json().catch(() => [])) as Array<{ payload?: T }>;
        if (rows[0]?.payload) return rows[0].payload;
      }
    } catch {
      // Continue
    }
  }

  if (eff.upstash.configured) {
    try {
      const resp = await fetch(eff.upstash.baseUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${eff.upstash.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(['GET', `swaribet:${docKey}`]),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (resp.ok) {
        const json = (await resp.json().catch(() => ({}))) as { result?: string | null };
        if (typeof json.result === 'string') {
          try {
            return JSON.parse(json.result) as T;
          } catch {
            // Ignore malformed JSON
          }
        }
      }
    } catch {
      // Ignore
    }
  }

  return null;
}
