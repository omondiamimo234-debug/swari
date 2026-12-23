import crypto from 'node:crypto';
import { Pool, PoolClient } from 'pg';
import { getEffectiveNeonConfig } from './serverFreeExternalDb';
import { SasaPayMerchantBalance, parseSasaPayBalanceResponse } from './serverSasaPay';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type SasaPayEnvMode = 'sandbox' | 'production';

export interface SasaPayTokenCacheRecord {
  cacheKey: string;
  environment: SasaPayEnvMode;
  baseUrl: string;
  accessToken: string | null;
  tokenType: string;
  expiresInSec: number;
  issuedAtMs: number | null;
  expiresAtMs: number | null;
  refreshAfterMs: number | null;
  throttledUntilMs: number | null;
  consecutive429Count: number;
  lastAuthStatus: number | null;
  lastError: string | null;
  updatedAtMs: number;
}

export interface SasaPayBalanceCacheRecord {
  cacheKey: string;
  environment: SasaPayEnvMode;
  merchantCodeMasked: string;
  balance: SasaPayMerchantBalance;
  checkedAtMs: number;
  expiresAtMs: number;
  updatedAtMs: number;
}

export type SasaPayTokenFetchResult =
  | {
      ok: true;
      token: string;
      tokenType: string;
      expiresInSec: number;
      expiresAtMs: number;
      refreshAfterMs: number;
      cached: boolean;
      throttledDuringRefresh?: boolean;
      environment: SasaPayEnvMode;
      baseUrl: string;
    }
  | {
      ok: false;
      status: number;
      throttled: boolean;
      temporaryUnavailable: boolean;
      retryAfterSec: number;
      errorMessage: string;
      environment: SasaPayEnvMode;
      baseUrl: string;
    };

export type SasaPayMerchantBalanceResult =
  | {
      ok: true;
      environment: SasaPayEnvMode;
      merchantCodeMasked: string;
      balance: SasaPayMerchantBalance;
      fromCache: boolean;
      cooldownRemainingSec?: number;
    }
  | {
      ok: false;
      environment: SasaPayEnvMode;
      merchantCodeMasked: string;
      status: number;
      throttled: boolean;
      temporaryUnavailable: boolean;
      retryAfterSec: number;
      error: string;
      lastKnownBalance?: SasaPayMerchantBalance;
    };

export interface SasaPayCacheBackend {
  ensureReady(): Promise<void>;
  getTokenRecord(cacheKey: string): Promise<SasaPayTokenCacheRecord | null>;
  upsertTokenRecord(record: SasaPayTokenCacheRecord): Promise<void>;
  getBalanceRecord(cacheKey: string): Promise<SasaPayBalanceCacheRecord | null>;
  upsertBalanceRecord(record: SasaPayBalanceCacheRecord): Promise<void>;
  acquireDistributedLock(lockKey: string, ttlMs: number): Promise<(() => Promise<void>) | null>;
}

export interface SasaPayAuthServiceOptions {
  backend?: SasaPayCacheBackend;
  fetchFn?: typeof fetch;
  nowFn?: () => number;
  randomFn?: () => number;
  sleepFn?: (ms: number) => Promise<void>;
  refreshBufferMs?: number;
  hardExpirySafetyMs?: number;
  base429BackoffMs?: number;
  max429BackoffMs?: number;
  balanceCacheTtlMs?: number;
  manualRefreshCooldownMs?: number;
  lockTtlMs?: number;
  lockWaitMaxMs?: number;
}

// ---------------------------------------------------------------------------
// Constants & Helpers
// ---------------------------------------------------------------------------

export const DEFAULT_SASAPAY_REFRESH_BUFFER_MS = 5 * 60 * 1000; // 5 minutes before expiry
export const DEFAULT_SASAPAY_HARD_EXPIRY_SAFETY_MS = 10_000; // 10s safety window before hard expiration
export const DEFAULT_SASAPAY_429_BASE_BACKOFF_MS = 15_000;
export const DEFAULT_SASAPAY_429_MAX_BACKOFF_MS = 10 * 60 * 1000; // 10 min cap
export const DEFAULT_SASAPAY_BALANCE_CACHE_TTL_MS = 45_000; // 45s short cache
export const DEFAULT_SASAPAY_MANUAL_COOLDOWN_MS = 20_000; // 20s manual button cooldown
const MAX_RETRY_AFTER_CAP_MS = 15 * 60 * 1000;
const AUTH_TIMEOUT_MS = 12_000;
const BALANCE_TIMEOUT_MS = 10_000;

export function sanitizeSasaPayCredential(raw: string): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (
    (s.startsWith('"') && s.endsWith('"') && s.length >= 2) ||
    (s.startsWith("'") && s.endsWith("'") && s.length >= 2)
  ) {
    return s.slice(1, -1).trim();
  }
  return s;
}

export function resolveSasaPayApiV1Base(baseUrl: string): string {
  const clean = String(baseUrl || '').trim().replace(/\/+$/, '');
  if (!clean) return 'https://api.sasapay.app/api/v1';
  return clean.endsWith('/api/v1') ? clean : `${clean.replace(/\/api\/v[12]\/?$/, '')}/api/v1`;
}

export function resolveSasaPayEnvironment(baseUrl: string): SasaPayEnvMode {
  return String(baseUrl || '').toLowerCase().includes('sandbox.sasapay.app')
    ? 'sandbox'
    : 'production';
}

export function maskMerchantCode(code: string): string {
  const c = String(code || '').trim();
  if (!c) return '';
  if (c.length <= 4) return `${c.slice(0, 1)}•••`;
  return `${c.slice(0, 2)}•••${c.slice(-2)}`;
}

export function makeSasaPayTokenCacheKey(v1Base: string, clientId: string, clientSecret: string): string {
  const secretHash = crypto.createHash('sha256').update(clientSecret).digest('hex');
  return crypto.createHash('sha256').update(`${v1Base}::${clientId}::${secretHash}`).digest('hex');
}

export function makeSasaPayBalanceCacheKey(environment: SasaPayEnvMode, merchantCode: string): string {
  return crypto.createHash('sha256').update(`${environment}::${merchantCode}`).digest('hex');
}

function advisoryLockKey64(lockKey: string): string {
  const digest = crypto.createHash('sha256').update(lockKey).digest();
  return digest.readBigInt64BE(0).toString();
}

export function parseRetryAfterMs(
  retryAfterHeader: string | null | undefined,
  bodyMessage: string,
  nowMs: number
): number {
  const h = String(retryAfterHeader || '').trim();
  if (h) {
    if (/^\d+(\.\d+)?$/.test(h)) {
      const sec = Number(h);
      if (Number.isFinite(sec) && sec > 0) {
        return Math.min(MAX_RETRY_AFTER_CAP_MS, Math.ceil(sec * 1000));
      }
    }
    const parsedDate = Date.parse(h);
    if (Number.isFinite(parsedDate)) {
      const delta = parsedDate - nowMs;
      if (delta > 0) {
        return Math.min(MAX_RETRY_AFTER_CAP_MS, delta);
      }
    }
  }
  // DRF / SasaPay often returns "Request was throttled. Expected available in 45 seconds."
  const bodyMatch = String(bodyMessage || '').match(/(?:available|retry)\s+in\s+(\d+)\s*sec/i);
  if (bodyMatch) {
    const sec = Number(bodyMatch[1]);
    if (Number.isFinite(sec) && sec > 0) {
      return Math.min(MAX_RETRY_AFTER_CAP_MS, sec * 1000);
    }
  }
  return 0;
}

export function isThrottledResponse(status: number, message: string): boolean {
  if (status === 429) return true;
  return /throttl|too many requests|rate\s*limit/i.test(String(message || ''));
}

export function computeRefreshTiming(
  issuedAtMs: number,
  rawExpiresInSec: unknown,
  preferredRefreshBufferMs: number
): { expiresInSec: number; expiresAtMs: number; refreshAfterMs: number } {
  const parsed = Number(rawExpiresInSec);
  const expiresInSec =
    Number.isFinite(parsed) && parsed >= 10 ? Math.floor(parsed) : 3600;
  const lifetimeMs = expiresInSec * 1000;
  const expiresAtMs = issuedAtMs + lifetimeMs;
  const effectiveBufferMs =
    lifetimeMs > preferredRefreshBufferMs + 15_000
      ? preferredRefreshBufferMs
      : Math.max(5_000, Math.floor(lifetimeMs * 0.25));
  const refreshAfterMs = Math.max(issuedAtMs + 5_000, expiresAtMs - effectiveBufferMs);
  return { expiresInSec, expiresAtMs, refreshAfterMs };
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ---------------------------------------------------------------------------
// In-Memory Backend (Local fallback + Multi-Instance Test Harness)
// ---------------------------------------------------------------------------

export class InMemorySasaPayCacheBackend implements SasaPayCacheBackend {
  public readonly tokens = new Map<string, SasaPayTokenCacheRecord>();
  public readonly balances = new Map<string, SasaPayBalanceCacheRecord>();
  private readonly locks = new Map<string, { ownerId: string; lockedUntilMs: number }>();
  private readonly nowFn: () => number;

  constructor(nowFn: () => number = () => Date.now()) {
    this.nowFn = nowFn;
  }

  async ensureReady(): Promise<void> {
    // No-op for memory backend
  }

  async getTokenRecord(cacheKey: string): Promise<SasaPayTokenCacheRecord | null> {
    const rec = this.tokens.get(cacheKey);
    return rec ? { ...rec } : null;
  }

  async upsertTokenRecord(record: SasaPayTokenCacheRecord): Promise<void> {
    this.tokens.set(record.cacheKey, { ...record });
  }

  async getBalanceRecord(cacheKey: string): Promise<SasaPayBalanceCacheRecord | null> {
    const rec = this.balances.get(cacheKey);
    return rec ? { ...rec, balance: { ...rec.balance, accounts: [...rec.balance.accounts] } } : null;
  }

  async upsertBalanceRecord(record: SasaPayBalanceCacheRecord): Promise<void> {
    this.balances.set(record.cacheKey, {
      ...record,
      balance: { ...record.balance, accounts: [...record.balance.accounts] },
    });
  }

  async acquireDistributedLock(lockKey: string, ttlMs: number): Promise<(() => Promise<void>) | null> {
    const now = this.nowFn();
    const existing = this.locks.get(lockKey);
    if (existing && existing.lockedUntilMs > now) {
      return null;
    }
    const ownerId = crypto.randomBytes(8).toString('hex');
    this.locks.set(lockKey, { ownerId, lockedUntilMs: now + ttlMs });
    return async () => {
      const cur = this.locks.get(lockKey);
      if (cur && cur.ownerId === ownerId) {
        this.locks.delete(lockKey);
      }
    };
  }
}

// ---------------------------------------------------------------------------
// Neon PostgreSQL Backend (pg Pool + Advisory Locks, HTTP /sql Fallback + Memory L1)
// ---------------------------------------------------------------------------

const DDL_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS sasapay_oauth_tokens (
    cache_key TEXT PRIMARY KEY,
    environment TEXT NOT NULL,
    base_url TEXT NOT NULL,
    access_token TEXT,
    token_type TEXT NOT NULL DEFAULT 'Bearer',
    expires_in_sec INTEGER NOT NULL DEFAULT 3600,
    issued_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ,
    refresh_after TIMESTAMPTZ,
    throttled_until TIMESTAMPTZ,
    consecutive_429_count INTEGER NOT NULL DEFAULT 0,
    last_auth_status INTEGER,
    last_error TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS sasapay_merchant_balance_cache (
    cache_key TEXT PRIMARY KEY,
    environment TEXT NOT NULL,
    merchant_code_masked TEXT NOT NULL,
    currency TEXT NOT NULL DEFAULT 'KES',
    org_account_balance NUMERIC(14, 2) NOT NULL,
    primary_payout_balance NUMERIC(14, 2) NOT NULL,
    primary_payout_label TEXT NOT NULL,
    accounts_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    checked_at TIMESTAMPTZ NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS sasapay_distributed_locks (
    lock_key TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL,
    locked_until TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
];

function toMs(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  if (val instanceof Date) return Number.isFinite(val.getTime()) ? val.getTime() : null;
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;
  const parsed = Date.parse(String(val));
  return Number.isFinite(parsed) ? parsed : null;
}

export class NeonPostgresSasaPayBackend implements SasaPayCacheBackend {
  private readonly l1 = new InMemorySasaPayCacheBackend();
  private pool: Pool | null = null;
  private poolConnString = '';
  private schemaReadyKey = '';
  private schemaPromise: Promise<void> | null = null;
  private poolDisabledUntil = 0;

  private getPool(connString: string): Pool | null {
    if (!connString || !connString.startsWith('postgresql://')) return null;
    if (Date.now() < this.poolDisabledUntil) return null;
    if (this.pool && this.poolConnString === connString) return this.pool;
    if (this.pool) {
      void this.pool.end().catch(() => {});
      this.pool = null;
    }
    this.poolConnString = connString;
    this.pool = new Pool({
      connectionString: connString,
      max: 5,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
      ssl: { rejectUnauthorized: false },
    });
    this.pool.on('error', () => {
      // Transient Neon serverless idle disconnect; pool creates fresh client automatically
    });
    return this.pool;
  }

  private async execNeonHttp(
    httpSqlUrl: string,
    connString: string,
    query: string,
    params: unknown[] = []
  ): Promise<Array<Record<string, unknown>> | null> {
    if (!httpSqlUrl || !connString) return null;
    try {
      const resp = await fetch(httpSqlUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Neon-Connection-String': connString,
        },
        body: JSON.stringify({ query, params }),
        signal: AbortSignal.timeout(6_000),
      });
      if (!resp.ok) return null;
      const json = (await resp.json().catch(() => ({}))) as { rows?: Array<Record<string, unknown>> };
      return Array.isArray(json.rows) ? json.rows : [];
    } catch {
      return null;
    }
  }

  private async runQuery(
    query: string,
    params: unknown[] = []
  ): Promise<{ usedDb: boolean; rows: Array<Record<string, unknown>> }> {
    const neon = getEffectiveNeonConfig();
    if (!neon.configured) {
      return { usedDb: false, rows: [] };
    }
    const pool = this.getPool(neon.connString);
    if (pool) {
      try {
        const result = await pool.query(query, params);
        return { usedDb: true, rows: (result.rows || []) as Array<Record<string, unknown>> };
      } catch {
        // Temporarily back off pg TCP for 60s and fall back to Neon Serverless HTTP /sql
        this.poolDisabledUntil = Date.now() + 60_000;
      }
    }
    const httpRows = await this.execNeonHttp(neon.httpSqlUrl, neon.connString, query, params);
    if (httpRows !== null) {
      return { usedDb: true, rows: httpRows };
    }
    return { usedDb: false, rows: [] };
  }

  async ensureReady(): Promise<void> {
    const neon = getEffectiveNeonConfig();
    if (!neon.configured) return;
    const key = `${neon.host}:${neon.connString.length}`;
    if (this.schemaReadyKey === key) return;
    if (this.schemaPromise) return this.schemaPromise;
    this.schemaPromise = (async () => {
      try {
        for (const ddl of DDL_STATEMENTS) {
          const r = await this.runQuery(ddl);
          if (!r.usedDb) return;
        }
        this.schemaReadyKey = key;
      } finally {
        this.schemaPromise = null;
      }
    })();
    return this.schemaPromise;
  }

  async getTokenRecord(cacheKey: string): Promise<SasaPayTokenCacheRecord | null> {
    await this.ensureReady();
    const l1Rec = await this.l1.getTokenRecord(cacheKey);
    const db = await this.runQuery(
      `SELECT cache_key, environment, base_url, access_token, token_type, expires_in_sec,
              issued_at, expires_at, refresh_after, throttled_until,
              consecutive_429_count, last_auth_status, last_error, updated_at
       FROM sasapay_oauth_tokens
       WHERE cache_key = $1
       LIMIT 1`,
      [cacheKey]
    );
    if (!db.usedDb) return l1Rec;
    const row = db.rows[0];
    if (!row) return l1Rec;
    const remote: SasaPayTokenCacheRecord = {
      cacheKey: String(row.cache_key || cacheKey),
      environment: String(row.environment) === 'sandbox' ? 'sandbox' : 'production',
      baseUrl: String(row.base_url || ''),
      accessToken: typeof row.access_token === 'string' && row.access_token ? row.access_token : null,
      tokenType: String(row.token_type || 'Bearer'),
      expiresInSec: Number(row.expires_in_sec) || 3600,
      issuedAtMs: toMs(row.issued_at),
      expiresAtMs: toMs(row.expires_at),
      refreshAfterMs: toMs(row.refresh_after),
      throttledUntilMs: toMs(row.throttled_until),
      consecutive429Count: Number(row.consecutive_429_count) || 0,
      lastAuthStatus: row.last_auth_status !== null && row.last_auth_status !== undefined ? Number(row.last_auth_status) : null,
      lastError: typeof row.last_error === 'string' ? row.last_error : null,
      updatedAtMs: toMs(row.updated_at) || Date.now(),
    };
    if (!l1Rec || remote.updatedAtMs >= l1Rec.updatedAtMs) {
      await this.l1.upsertTokenRecord(remote);
      return remote;
    }
    return l1Rec;
  }

  async upsertTokenRecord(record: SasaPayTokenCacheRecord): Promise<void> {
    await this.l1.upsertTokenRecord(record);
    await this.ensureReady();
    await this.runQuery(
      `INSERT INTO sasapay_oauth_tokens (
         cache_key, environment, base_url, access_token, token_type, expires_in_sec,
         issued_at, expires_at, refresh_after, throttled_until,
         consecutive_429_count, last_auth_status, last_error, updated_at
       ) VALUES (
         $1, $2, $3, $4, $5, $6,
         $7::timestamptz, $8::timestamptz, $9::timestamptz, $10::timestamptz,
         $11, $12, $13, TO_TIMESTAMP($14 / 1000.0)
       )
       ON CONFLICT (cache_key) DO UPDATE SET
         environment = EXCLUDED.environment,
         base_url = EXCLUDED.base_url,
         access_token = COALESCE(EXCLUDED.access_token, sasapay_oauth_tokens.access_token),
         token_type = EXCLUDED.token_type,
         expires_in_sec = EXCLUDED.expires_in_sec,
         issued_at = COALESCE(EXCLUDED.issued_at, sasapay_oauth_tokens.issued_at),
         expires_at = COALESCE(EXCLUDED.expires_at, sasapay_oauth_tokens.expires_at),
         refresh_after = COALESCE(EXCLUDED.refresh_after, sasapay_oauth_tokens.refresh_after),
         throttled_until = EXCLUDED.throttled_until,
         consecutive_429_count = EXCLUDED.consecutive_429_count,
         last_auth_status = EXCLUDED.last_auth_status,
         last_error = EXCLUDED.last_error,
         updated_at = EXCLUDED.updated_at`,
      [
        record.cacheKey,
        record.environment,
        record.baseUrl,
        record.accessToken,
        record.tokenType || 'Bearer',
        record.expiresInSec,
        record.issuedAtMs ? new Date(record.issuedAtMs).toISOString() : null,
        record.expiresAtMs ? new Date(record.expiresAtMs).toISOString() : null,
        record.refreshAfterMs ? new Date(record.refreshAfterMs).toISOString() : null,
        record.throttledUntilMs ? new Date(record.throttledUntilMs).toISOString() : null,
        record.consecutive429Count,
        record.lastAuthStatus,
        record.lastError ? record.lastError.slice(0, 400) : null,
        record.updatedAtMs,
      ]
    );
  }

  async getBalanceRecord(cacheKey: string): Promise<SasaPayBalanceCacheRecord | null> {
    await this.ensureReady();
    const l1Rec = await this.l1.getBalanceRecord(cacheKey);
    const db = await this.runQuery(
      `SELECT cache_key, environment, merchant_code_masked, currency,
              org_account_balance, primary_payout_balance, primary_payout_label,
              accounts_json, checked_at, expires_at, updated_at
       FROM sasapay_merchant_balance_cache
       WHERE cache_key = $1
       LIMIT 1`,
      [cacheKey]
    );
    if (!db.usedDb) return l1Rec;
    const row = db.rows[0];
    if (!row) return l1Rec;
    let accounts: Array<{ label: string; balance: number }> = [];
    if (Array.isArray(row.accounts_json)) {
      accounts = row.accounts_json as Array<{ label: string; balance: number }>;
    } else if (typeof row.accounts_json === 'string') {
      try {
        const parsed = JSON.parse(row.accounts_json);
        if (Array.isArray(parsed)) accounts = parsed;
      } catch {
        accounts = [];
      }
    }
    const checkedAtMs = toMs(row.checked_at) || Date.now();
    const expiresAtMs = toMs(row.expires_at) || checkedAtMs;
    const updatedAtMs = toMs(row.updated_at) || checkedAtMs;
    const remote: SasaPayBalanceCacheRecord = {
      cacheKey: String(row.cache_key || cacheKey),
      environment: String(row.environment) === 'sandbox' ? 'sandbox' : 'production',
      merchantCodeMasked: String(row.merchant_code_masked || ''),
      checkedAtMs,
      expiresAtMs,
      updatedAtMs,
      balance: {
        ok: true,
        currency: String(row.currency || 'KES'),
        orgAccountBalance: Number(row.org_account_balance) || 0,
        primaryPayoutBalance: Number(row.primary_payout_balance) || 0,
        primaryPayoutLabel: String(row.primary_payout_label || 'Merchant Balance'),
        accounts,
        checkedAtIso: new Date(checkedAtMs).toISOString(),
      },
    };
    if (!l1Rec || remote.updatedAtMs >= l1Rec.updatedAtMs) {
      await this.l1.upsertBalanceRecord(remote);
      return remote;
    }
    return l1Rec;
  }

  async upsertBalanceRecord(record: SasaPayBalanceCacheRecord): Promise<void> {
    await this.l1.upsertBalanceRecord(record);
    await this.ensureReady();
    await this.runQuery(
      `INSERT INTO sasapay_merchant_balance_cache (
         cache_key, environment, merchant_code_masked, currency,
         org_account_balance, primary_payout_balance, primary_payout_label,
         accounts_json, checked_at, expires_at, updated_at
       ) VALUES (
         $1, $2, $3, $4,
         $5, $6, $7,
         $8::jsonb, $9::timestamptz, $10::timestamptz, TO_TIMESTAMP($11 / 1000.0)
       )
       ON CONFLICT (cache_key) DO UPDATE SET
         environment = EXCLUDED.environment,
         merchant_code_masked = EXCLUDED.merchant_code_masked,
         currency = EXCLUDED.currency,
         org_account_balance = EXCLUDED.org_account_balance,
         primary_payout_balance = EXCLUDED.primary_payout_balance,
         primary_payout_label = EXCLUDED.primary_payout_label,
         accounts_json = EXCLUDED.accounts_json,
         checked_at = EXCLUDED.checked_at,
         expires_at = EXCLUDED.expires_at,
         updated_at = EXCLUDED.updated_at`,
      [
        record.cacheKey,
        record.environment,
        record.merchantCodeMasked,
        record.balance.currency || 'KES',
        record.balance.orgAccountBalance,
        record.balance.primaryPayoutBalance,
        record.balance.primaryPayoutLabel,
        JSON.stringify(record.balance.accounts || []),
        new Date(record.checkedAtMs).toISOString(),
        new Date(record.expiresAtMs).toISOString(),
        record.updatedAtMs,
      ]
    );
  }

  async acquireDistributedLock(lockKey: string, ttlMs: number): Promise<(() => Promise<void>) | null> {
    const neon = getEffectiveNeonConfig();
    if (!neon.configured) {
      return this.l1.acquireDistributedLock(lockKey, ttlMs);
    }
    await this.ensureReady();

    // 1. Prefer real PostgreSQL session-level advisory lock via pg Pool
    const pool = this.getPool(neon.connString);
    if (pool) {
      let client: PoolClient | null = null;
      try {
        client = await pool.connect();
        const lockId = advisoryLockKey64(lockKey);
        const res = await client.query<{ acquired: boolean }>(
          'SELECT pg_try_advisory_lock($1::bigint) AS acquired',
          [lockId]
        );
        if (res.rows[0]?.acquired) {
          const heldClient = client;
          return async () => {
            try {
              await heldClient.query('SELECT pg_advisory_unlock($1::bigint)', [lockId]);
            } catch {
              // Ignore unlock errors on closed socket
            } finally {
              heldClient.release();
            }
          };
        }
        client.release();
        return null;
      } catch {
        if (client) {
          try {
            client.release(true);
          } catch {
            // Ignore
          }
        }
        this.poolDisabledUntil = Date.now() + 60_000;
      }
    }

    // 2. Fallback: Atomic lease row in sasapay_distributed_locks over Neon HTTP /sql
    const ownerId = crypto.randomBytes(10).toString('hex');
    const lockedUntilIso = new Date(Date.now() + ttlMs).toISOString();
    const res = await this.runQuery(
      `INSERT INTO sasapay_distributed_locks (lock_key, owner_id, locked_until, updated_at)
       VALUES ($1, $2, $3::timestamptz, NOW())
       ON CONFLICT (lock_key) DO UPDATE SET
         owner_id = EXCLUDED.owner_id,
         locked_until = EXCLUDED.locked_until,
         updated_at = NOW()
       WHERE sasapay_distributed_locks.locked_until < NOW()
       RETURNING owner_id`,
      [lockKey, ownerId, lockedUntilIso]
    );
    if (!res.usedDb) {
      return this.l1.acquireDistributedLock(lockKey, ttlMs);
    }
    if (res.rows[0]?.owner_id === ownerId) {
      return async () => {
        await this.runQuery(
          'DELETE FROM sasapay_distributed_locks WHERE lock_key = $1 AND owner_id = $2',
          [lockKey, ownerId]
        ).catch(() => {});
      };
    }
    return null;
  }
}

// ---------------------------------------------------------------------------
// Centralized SasaPay Auth + Balance Service
// ---------------------------------------------------------------------------

export class SasaPayAuthService {
  private readonly backend: SasaPayCacheBackend;
  private readonly fetchFn: typeof fetch;
  private readonly nowFn: () => number;
  private readonly randomFn: () => number;
  private readonly sleepFn: (ms: number) => Promise<void>;
  private readonly refreshBufferMs: number;
  private readonly hardExpirySafetyMs: number;
  private readonly base429BackoffMs: number;
  private readonly max429BackoffMs: number;
  private readonly balanceCacheTtlMs: number;
  private readonly manualRefreshCooldownMs: number;
  private readonly lockTtlMs: number;
  private readonly lockWaitMaxMs: number;

  private readonly inFlightAuth = new Map<string, Promise<SasaPayTokenFetchResult>>();
  private readonly inFlightBalance = new Map<string, Promise<SasaPayMerchantBalanceResult>>();
  private readonly balanceThrottleUntil = new Map<string, number>();

  constructor(options: SasaPayAuthServiceOptions = {}) {
    this.backend = options.backend ?? new NeonPostgresSasaPayBackend();
    this.fetchFn = options.fetchFn ?? fetch;
    this.nowFn = options.nowFn ?? (() => Date.now());
    this.randomFn = options.randomFn ?? (() => Math.random());
    this.sleepFn = options.sleepFn ?? defaultSleep;
    this.refreshBufferMs = options.refreshBufferMs ?? DEFAULT_SASAPAY_REFRESH_BUFFER_MS;
    this.hardExpirySafetyMs = options.hardExpirySafetyMs ?? DEFAULT_SASAPAY_HARD_EXPIRY_SAFETY_MS;
    this.base429BackoffMs = options.base429BackoffMs ?? DEFAULT_SASAPAY_429_BASE_BACKOFF_MS;
    this.max429BackoffMs = options.max429BackoffMs ?? DEFAULT_SASAPAY_429_MAX_BACKOFF_MS;
    this.balanceCacheTtlMs = options.balanceCacheTtlMs ?? DEFAULT_SASAPAY_BALANCE_CACHE_TTL_MS;
    this.manualRefreshCooldownMs = options.manualRefreshCooldownMs ?? DEFAULT_SASAPAY_MANUAL_COOLDOWN_MS;
    this.lockTtlMs = options.lockTtlMs ?? 15_000;
    this.lockWaitMaxMs = options.lockWaitMaxMs ?? 12_000;
  }

  private isRecordUsableBeforeHardExpiry(rec: SasaPayTokenCacheRecord | null, now: number): boolean {
    return Boolean(
      rec &&
        rec.accessToken &&
        rec.expiresAtMs &&
        rec.expiresAtMs > now + this.hardExpirySafetyMs
    );
  }

  private isRecordFreshBeforeRefreshWindow(rec: SasaPayTokenCacheRecord | null, now: number): boolean {
    if (!this.isRecordUsableBeforeHardExpiry(rec, now)) return false;
    const refreshAfter = rec!.refreshAfterMs ?? (rec!.expiresAtMs! - this.refreshBufferMs);
    return now < refreshAfter;
  }

  private buildOkFromRecord(
    rec: SasaPayTokenCacheRecord,
    cached: boolean,
    throttledDuringRefresh = false
  ): SasaPayTokenFetchResult {
    return {
      ok: true,
      token: rec.accessToken!,
      tokenType: rec.tokenType || 'Bearer',
      expiresInSec: rec.expiresInSec,
      expiresAtMs: rec.expiresAtMs || this.nowFn() + 3600_000,
      refreshAfterMs: rec.refreshAfterMs || this.nowFn() + 3300_000,
      cached,
      ...(throttledDuringRefresh ? { throttledDuringRefresh: true } : {}),
      environment: rec.environment,
      baseUrl: rec.baseUrl,
    };
  }

  async getAccessToken(params: {
    baseUrl: string;
    clientId: string;
    clientSecret: string;
    forceRefresh?: boolean;
  }): Promise<SasaPayTokenFetchResult> {
    const cleanId = sanitizeSasaPayCredential(params.clientId);
    const cleanSecret = sanitizeSasaPayCredential(params.clientSecret);
    const v1Base = resolveSasaPayApiV1Base(params.baseUrl);
    const environment = resolveSasaPayEnvironment(v1Base);

    if (!cleanId || !cleanSecret) {
      return {
        ok: false,
        status: 400,
        throttled: false,
        temporaryUnavailable: false,
        retryAfterSec: 0,
        errorMessage: 'SasaPay Client ID and Client Secret are required.',
        environment,
        baseUrl: v1Base,
      };
    }

    const cacheKey = makeSasaPayTokenCacheKey(v1Base, cleanId, cleanSecret);
    const forceRefresh = Boolean(params.forceRefresh);
    const now = this.nowFn();

    // Fast path: check shared token cache BEFORE acquiring locks
    const existing = await this.backend.getTokenRecord(cacheKey);
    if (!forceRefresh && this.isRecordFreshBeforeRefreshWindow(existing, now)) {
      return this.buildOkFromRecord(existing!, true);
    }

    // If inside the 5-min pre-expiry window OR forceRefresh requested while currently throttled,
    // never hammer SasaPay during cooldown. Reuse valid token if still unexpired.
    if (existing?.throttledUntilMs && existing.throttledUntilMs > now) {
      if (!forceRefresh && this.isRecordUsableBeforeHardExpiry(existing, now)) {
        return this.buildOkFromRecord(existing, true, true);
      }
      const retryAfterSec = Math.max(1, Math.ceil((existing.throttledUntilMs - now) / 1000));
      return {
        ok: false,
        status: 429,
        throttled: true,
        temporaryUnavailable: true,
        retryAfterSec,
        errorMessage: `SasaPay authentication temporarily throttled. Retry in ${retryAfterSec}s.`,
        environment,
        baseUrl: v1Base,
      };
    }

    // Single-flight coalescing within this Render instance
    const inFlightKey = `${cacheKey}::${forceRefresh ? 'force' : 'normal'}`;
    const existingFlight = this.inFlightAuth.get(inFlightKey) ?? (!forceRefresh ? undefined : this.inFlightAuth.get(`${cacheKey}::normal`));
    if (existingFlight) {
      return existingFlight;
    }

    const promise = this.refreshWithDistributedLock({
      cacheKey,
      v1Base,
      environment,
      cleanId,
      cleanSecret,
      forceRefresh,
    }).finally(() => {
      if (this.inFlightAuth.get(inFlightKey) === promise) {
        this.inFlightAuth.delete(inFlightKey);
      }
    });

    this.inFlightAuth.set(inFlightKey, promise);
    return promise;
  }

  private async refreshWithDistributedLock(input: {
    cacheKey: string;
    v1Base: string;
    environment: SasaPayEnvMode;
    cleanId: string;
    cleanSecret: string;
    forceRefresh: boolean;
  }): Promise<SasaPayTokenFetchResult> {
    const lockKey = `sasapay_auth:${input.cacheKey}`;
    const deadline = this.nowFn() + this.lockWaitMaxMs;
    let releaseLock: (() => Promise<void>) | null = null;

    while (!releaseLock) {
      releaseLock = await this.backend.acquireDistributedLock(lockKey, this.lockTtlMs);
      if (releaseLock) break;

      const now = this.nowFn();
      const latest = await this.backend.getTokenRecord(input.cacheKey);
      // Another Render instance already finished refreshing!
      if (this.isRecordFreshBeforeRefreshWindow(latest, now)) {
        return this.buildOkFromRecord(latest!, true);
      }
      if (latest?.throttledUntilMs && latest.throttledUntilMs > now) {
        if (!input.forceRefresh && this.isRecordUsableBeforeHardExpiry(latest, now)) {
          return this.buildOkFromRecord(latest, true, true);
        }
        const retryAfterSec = Math.max(1, Math.ceil((latest.throttledUntilMs - now) / 1000));
        return {
          ok: false,
          status: 429,
          throttled: true,
          temporaryUnavailable: true,
          retryAfterSec,
          errorMessage: `SasaPay authentication temporarily throttled. Retry in ${retryAfterSec}s.`,
          environment: input.environment,
          baseUrl: input.v1Base,
        };
      }
      if (now >= deadline) {
        if (this.isRecordUsableBeforeHardExpiry(latest, now)) {
          return this.buildOkFromRecord(latest!, true);
        }
        return {
          ok: false,
          status: 503,
          throttled: false,
          temporaryUnavailable: true,
          retryAfterSec: 5,
          errorMessage: 'SasaPay authentication lock timed out while another server instance was authenticating. Please retry shortly.',
          environment: input.environment,
          baseUrl: input.v1Base,
        };
      }
      await this.sleepFn(150 + Math.floor(this.randomFn() * 100));
    }

    try {
      // Double-checked locking after acquiring advisory lock
      const now = this.nowFn();
      const latest = await this.backend.getTokenRecord(input.cacheKey);
      if (!input.forceRefresh && this.isRecordFreshBeforeRefreshWindow(latest, now)) {
        return this.buildOkFromRecord(latest!, true);
      }
      // Even on forceRefresh, if another instance obtained a token within the last 10 seconds, reuse it!
      if (
        input.forceRefresh &&
        latest?.accessToken &&
        latest.issuedAtMs &&
        now - latest.issuedAtMs < 10_000 &&
        this.isRecordUsableBeforeHardExpiry(latest, now)
      ) {
        return this.buildOkFromRecord(latest, true);
      }
      if (latest?.throttledUntilMs && latest.throttledUntilMs > now) {
        if (!input.forceRefresh && this.isRecordUsableBeforeHardExpiry(latest, now)) {
          return this.buildOkFromRecord(latest, true, true);
        }
        const retryAfterSec = Math.max(1, Math.ceil((latest.throttledUntilMs - now) / 1000));
        return {
          ok: false,
          status: 429,
          throttled: true,
          temporaryUnavailable: true,
          retryAfterSec,
          errorMessage: `SasaPay authentication temporarily throttled. Retry in ${retryAfterSec}s.`,
          environment: input.environment,
          baseUrl: input.v1Base,
        };
      }

      const authUrl = `${input.v1Base}/auth/token/?grant_type=client_credentials`;
      const basic = Buffer.from(`${input.cleanId}:${input.cleanSecret}`).toString('base64');

      try {
        const response = await this.fetchFn(authUrl, {
          method: 'GET',
          headers: {
            Authorization: `Basic ${basic}`,
            Accept: 'application/json',
          },
          signal: AbortSignal.timeout(AUTH_TIMEOUT_MS),
        });

        const data = (await response.json().catch(() => ({}))) as {
          access_token?: string;
          accessToken?: string;
          token?: string;
          token_type?: string;
          expires_in?: number | string;
          detail?: string;
          message?: string;
          errorMessage?: string;
        };

        const token = String(data.access_token || data.accessToken || data.token || '').trim();
        const issuedAtMs = this.nowFn();

        if (response.ok && token) {
          const timing = computeRefreshTiming(issuedAtMs, data.expires_in, this.refreshBufferMs);
          const nextRecord: SasaPayTokenCacheRecord = {
            cacheKey: input.cacheKey,
            environment: input.environment,
            baseUrl: input.v1Base,
            accessToken: token,
            tokenType: String(data.token_type || 'Bearer'),
            expiresInSec: timing.expiresInSec,
            issuedAtMs,
            expiresAtMs: timing.expiresAtMs,
            refreshAfterMs: timing.refreshAfterMs,
            throttledUntilMs: null,
            consecutive429Count: 0,
            lastAuthStatus: response.status,
            lastError: null,
            updatedAtMs: issuedAtMs,
          };
          await this.backend.upsertTokenRecord(nextRecord);
          return this.buildOkFromRecord(nextRecord, false);
        }

        const msg = String(
          data.detail || data.message || data.errorMessage || `HTTP ${response.status}`
        ).trim();

        // Check HTTP 429 or explicit rate-limit payload
        if (isThrottledResponse(response.status, msg)) {
          const retryAfterMs = parseRetryAfterMs(
            response.headers?.get?.('retry-after'),
            msg,
            issuedAtMs
          );
          const next429Count = (latest?.consecutive429Count || 0) + 1;
          const expBackoff = Math.min(
            this.max429BackoffMs,
            this.base429BackoffMs * Math.pow(2, Math.min(next429Count - 1, 4))
          );
          const jitter = Math.floor(this.randomFn() * Math.min(10_000, expBackoff * 0.25));
          const cooldownMs = Math.min(MAX_RETRY_AFTER_CAP_MS, Math.max(retryAfterMs, expBackoff + jitter));
          const throttledUntilMs = issuedAtMs + cooldownMs;
          const retryAfterSec = Math.max(1, Math.ceil(cooldownMs / 1000));
          const errMessage = `SasaPay authentication temporarily throttled (${msg}). Retry in ${retryAfterSec}s.`;

          // Preserve any still-valid accessToken! Never overwrite an unexpired valid token on failure.
          await this.backend.upsertTokenRecord({
            cacheKey: input.cacheKey,
            environment: input.environment,
            baseUrl: input.v1Base,
            accessToken: this.isRecordUsableBeforeHardExpiry(latest, issuedAtMs) ? latest!.accessToken : latest?.accessToken ?? null,
            tokenType: latest?.tokenType || 'Bearer',
            expiresInSec: latest?.expiresInSec || 3600,
            issuedAtMs: latest?.issuedAtMs ?? null,
            expiresAtMs: latest?.expiresAtMs ?? null,
            refreshAfterMs: latest?.refreshAfterMs ?? null,
            throttledUntilMs,
            consecutive429Count: next429Count,
            lastAuthStatus: 429,
            lastError: errMessage,
            updatedAtMs: issuedAtMs,
          });

          if (!input.forceRefresh && this.isRecordUsableBeforeHardExpiry(latest, issuedAtMs)) {
            return this.buildOkFromRecord(latest!, true, true);
          }

          return {
            ok: false,
            status: 429,
            throttled: true,
            temporaryUnavailable: true,
            retryAfterSec,
            errorMessage: errMessage,
            environment: input.environment,
            baseUrl: input.v1Base,
          };
        }

        // Preserve any valid unexpired token if SasaPay suffered a temporary error
        const preserveValid = !input.forceRefresh && this.isRecordUsableBeforeHardExpiry(latest, issuedAtMs);
        const outStatus =
          response.status === 502 || response.status === 503 || response.status === 504
            ? 503
            : response.status || 502;
        const outError =
          response.status === 401 || response.status === 403
            ? `SasaPay rejected Client ID/Secret (${msg}). Verify keys match your selected ${input.environment.toUpperCase()} mode.`
            : outStatus === 503
            ? `SasaPay authentication service temporarily unavailable (HTTP ${response.status} at ${input.v1Base}).`
            : `SasaPay authentication failed (${msg}).`;

        await this.backend.upsertTokenRecord({
          cacheKey: input.cacheKey,
          environment: input.environment,
          baseUrl: input.v1Base,
          accessToken: this.isRecordUsableBeforeHardExpiry(latest, issuedAtMs) ? latest!.accessToken : null,
          tokenType: latest?.tokenType || 'Bearer',
          expiresInSec: latest?.expiresInSec || 3600,
          issuedAtMs: latest?.issuedAtMs ?? null,
          expiresAtMs: latest?.expiresAtMs ?? null,
          refreshAfterMs: latest?.refreshAfterMs ?? null,
          throttledUntilMs: latest?.throttledUntilMs ?? null,
          consecutive429Count: latest?.consecutive429Count || 0,
          lastAuthStatus: response.status || 502,
          lastError: outError,
          updatedAtMs: issuedAtMs,
        });

        if (preserveValid) {
          return this.buildOkFromRecord(latest!, true);
        }

        return {
          ok: false,
          status: outStatus,
          throttled: false,
          temporaryUnavailable: outStatus >= 500,
          retryAfterSec: 0,
          errorMessage: outError,
          environment: input.environment,
          baseUrl: input.v1Base,
        };
      } catch (err) {
        const nowErr = this.nowFn();
        const errMessage =
          err instanceof Error
            ? `SasaPay network error: ${err.message}`
            : 'SasaPay authentication timed out.';

        // Never overwrite an existing unexpired valid token on network timeout/downtime!
        if (!input.forceRefresh && this.isRecordUsableBeforeHardExpiry(latest, nowErr)) {
          return this.buildOkFromRecord(latest!, true);
        }
        await this.backend.upsertTokenRecord({
          cacheKey: input.cacheKey,
          environment: input.environment,
          baseUrl: input.v1Base,
          accessToken: this.isRecordUsableBeforeHardExpiry(latest, nowErr) ? latest!.accessToken : null,
          tokenType: latest?.tokenType || 'Bearer',
          expiresInSec: latest?.expiresInSec || 3600,
          issuedAtMs: latest?.issuedAtMs ?? null,
          expiresAtMs: latest?.expiresAtMs ?? null,
          refreshAfterMs: latest?.refreshAfterMs ?? null,
          throttledUntilMs: latest?.throttledUntilMs ?? null,
          consecutive429Count: latest?.consecutive429Count || 0,
          lastAuthStatus: 503,
          lastError: errMessage,
          updatedAtMs: nowErr,
        });
        return {
          ok: false,
          status: 503,
          throttled: false,
          temporaryUnavailable: true,
          retryAfterSec: 10,
          errorMessage: errMessage,
          environment: input.environment,
          baseUrl: input.v1Base,
        };
      }
    } finally {
      await releaseLock().catch(() => {});
    }
  }

  /**
   * Throws on failure so operational callers (B2C / C2B / status query) can handle errors uniformly,
   * while strictly reusing valid cached tokens unless `forceRefresh` is requested.
   */
  async requireAccessToken(params: {
    baseUrl: string;
    clientId: string;
    clientSecret: string;
    forceRefresh?: boolean;
  }): Promise<string> {
    const res = await this.getAccessToken(params);
    if (!res.ok) {
      const err = new Error(res.errorMessage) as Error & {
        status?: number;
        throttled?: boolean;
        retryAfterSec?: number;
      };
      err.status = res.status;
      err.throttled = res.throttled;
      err.retryAfterSec = res.retryAfterSec;
      throw err;
    }
    return res.token;
  }

  async getMerchantBalance(params: {
    baseUrl: string;
    clientId: string;
    clientSecret: string;
    merchantCode: string;
    forceRefresh?: boolean;
  }): Promise<SasaPayMerchantBalanceResult> {
    const cleanId = sanitizeSasaPayCredential(params.clientId);
    const cleanSecret = sanitizeSasaPayCredential(params.clientSecret);
    const cleanMerchantCode = sanitizeSasaPayCredential(params.merchantCode);
    const v1Base = resolveSasaPayApiV1Base(params.baseUrl);
    const environment = resolveSasaPayEnvironment(v1Base);
    const merchantCodeMasked = maskMerchantCode(cleanMerchantCode);

    if (!cleanId || !cleanSecret || !cleanMerchantCode) {
      return {
        ok: false,
        environment,
        merchantCodeMasked,
        status: 400,
        throttled: false,
        temporaryUnavailable: false,
        retryAfterSec: 0,
        error: 'SasaPay Client ID, Client Secret, and Merchant Code are required to check merchant balance.',
      };
    }

    const balCacheKey = makeSasaPayBalanceCacheKey(environment, cleanMerchantCode);
    const now = this.nowFn();
    const cachedBal = await this.backend.getBalanceRecord(balCacheKey);

    // 1. Fresh cache hit (within balanceCacheTtlMs) on normal dashboard loads
    if (!params.forceRefresh && cachedBal && now < cachedBal.expiresAtMs) {
      return {
        ok: true,
        environment,
        merchantCodeMasked: cachedBal.merchantCodeMasked || merchantCodeMasked,
        balance: cachedBal.balance,
        fromCache: true,
      };
    }

    // 2. Manual refresh cooldown protection so rapid clicks don't spam SasaPay
    if (
      params.forceRefresh &&
      cachedBal &&
      now - cachedBal.checkedAtMs < this.manualRefreshCooldownMs
    ) {
      const remainingSec = Math.max(
        1,
        Math.ceil((this.manualRefreshCooldownMs - (now - cachedBal.checkedAtMs)) / 1000)
      );
      return {
        ok: true,
        environment,
        merchantCodeMasked: cachedBal.merchantCodeMasked || merchantCodeMasked,
        balance: cachedBal.balance,
        fromCache: true,
        cooldownRemainingSec: remainingSec,
      };
    }

    // 3. Shared balance endpoint throttle guard
    const balThrottleUntil = this.balanceThrottleUntil.get(balCacheKey) || 0;
    if (balThrottleUntil > now) {
      const retryAfterSec = Math.max(1, Math.ceil((balThrottleUntil - now) / 1000));
      return {
        ok: false,
        environment,
        merchantCodeMasked,
        status: 429,
        throttled: true,
        temporaryUnavailable: true,
        retryAfterSec,
        error: `SasaPay balance API temporarily throttled. Retry in ${retryAfterSec}s.`,
        ...(cachedBal ? { lastKnownBalance: cachedBal.balance } : {}),
      };
    }

    // 4. Coalesce simultaneous balance calls
    const existingFlight = this.inFlightBalance.get(balCacheKey);
    if (existingFlight) {
      return existingFlight;
    }

    const promise = this.fetchBalanceUpstream({
      balCacheKey,
      v1Base,
      environment,
      cleanId,
      cleanSecret,
      cleanMerchantCode,
      merchantCodeMasked,
      lastKnownRecord: cachedBal,
    }).finally(() => {
      if (this.inFlightBalance.get(balCacheKey) === promise) {
        this.inFlightBalance.delete(balCacheKey);
      }
    });

    this.inFlightBalance.set(balCacheKey, promise);
    return promise;
  }

  private async fetchBalanceUpstream(input: {
    balCacheKey: string;
    v1Base: string;
    environment: SasaPayEnvMode;
    cleanId: string;
    cleanSecret: string;
    cleanMerchantCode: string;
    merchantCodeMasked: string;
    lastKnownRecord: SasaPayBalanceCacheRecord | null;
  }): Promise<SasaPayMerchantBalanceResult> {
    const tokenKey = makeSasaPayTokenCacheKey(input.v1Base, input.cleanId, input.cleanSecret);
    const tokRes = await this.getAccessToken({
      baseUrl: input.v1Base,
      clientId: input.cleanId,
      clientSecret: input.cleanSecret,
      forceRefresh: false,
    });

    if (!tokRes.ok) {
      return {
        ok: false,
        environment: input.environment,
        merchantCodeMasked: input.merchantCodeMasked,
        status: tokRes.status,
        throttled: tokRes.throttled,
        temporaryUnavailable: tokRes.temporaryUnavailable,
        retryAfterSec: tokRes.retryAfterSec,
        error: tokRes.errorMessage,
        ...(input.lastKnownRecord ? { lastKnownBalance: input.lastKnownRecord.balance } : {}),
      };
    }

    // Defensive safety check: NEVER send Client Secret as Bearer token
    if (tokRes.token === input.cleanSecret) {
      return {
        ok: false,
        environment: input.environment,
        merchantCodeMasked: input.merchantCodeMasked,
        status: 500,
        throttled: false,
        temporaryUnavailable: false,
        retryAfterSec: 0,
        error: 'Invalid SasaPay token configuration detected (Client Secret cannot be used as Bearer token).',
        ...(input.lastKnownRecord ? { lastKnownBalance: input.lastKnownRecord.balance } : {}),
      };
    }

    const v2Base = input.v1Base.replace(/\/api\/v1$/, '/api/v2');
    const queryCandidates = [
      `${input.v1Base}/payments/check-balance/?MerchantCode=${encodeURIComponent(input.cleanMerchantCode)}`,
      `${v2Base}/waas/merchant-balances/?merchantCode=${encodeURIComponent(input.cleanMerchantCode)}`,
    ];

    let activeToken = tokRes.token;
    let didTokenRefreshOn401 = false;
    let lastStatus = 502;
    let lastError = 'Could not read SasaPay merchant balance.';
    let temporaryUnavailable = false;
    let throttled = false;
    let retryAfterSec = 0;

    try {
      for (const url of queryCandidates) {
        let resp = await this.fetchFn(url, {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${activeToken}`,
            Accept: 'application/json',
          },
          signal: AbortSignal.timeout(BALANCE_TIMEOUT_MS),
        });

        // At most ONE token refresh per balance flow if upstream returned 401 on a non-brand-new token
        if (resp.status === 401 && !didTokenRefreshOn401) {
          didTokenRefreshOn401 = true;
          const tokenRecord = await this.backend.getTokenRecord(tokenKey);
          const nowCheck = this.nowFn();
          const tokenAgeMs = tokenRecord?.issuedAtMs ? nowCheck - tokenRecord.issuedAtMs : 999_999;
          if (tokenAgeMs >= 5_000 && !(tokenRecord?.throttledUntilMs && tokenRecord.throttledUntilMs > nowCheck)) {
            const refreshed = await this.getAccessToken({
              baseUrl: input.v1Base,
              clientId: input.cleanId,
              clientSecret: input.cleanSecret,
              forceRefresh: true,
            });
            if (refreshed.ok && refreshed.token !== input.cleanSecret) {
              activeToken = refreshed.token;
              resp = await this.fetchFn(url, {
                method: 'GET',
                headers: {
                  Authorization: `Bearer ${activeToken}`,
                  Accept: 'application/json',
                },
                signal: AbortSignal.timeout(BALANCE_TIMEOUT_MS),
              });
            } else if (!refreshed.ok && refreshed.throttled) {
              return {
                ok: false,
                environment: input.environment,
                merchantCodeMasked: input.merchantCodeMasked,
                status: 429,
                throttled: true,
                temporaryUnavailable: true,
                retryAfterSec: refreshed.retryAfterSec,
                error: refreshed.errorMessage,
                ...(input.lastKnownRecord ? { lastKnownBalance: input.lastKnownRecord.balance } : {}),
              };
            }
          }
        }

        lastStatus = resp.status;
        const json = (await resp.json().catch(() => null)) as Record<string, unknown> | null;

        if (resp.ok && json) {
          const parsed = parseSasaPayBalanceResponse(json);
          if (parsed) {
            const checkedAtMs = this.nowFn();
            parsed.checkedAtIso = new Date(checkedAtMs).toISOString();
            const balRecord: SasaPayBalanceCacheRecord = {
              cacheKey: input.balCacheKey,
              environment: input.environment,
              merchantCodeMasked: input.merchantCodeMasked,
              balance: parsed,
              checkedAtMs,
              expiresAtMs: checkedAtMs + this.balanceCacheTtlMs,
              updatedAtMs: checkedAtMs,
            };
            await this.backend.upsertBalanceRecord(balRecord);
            this.balanceThrottleUntil.delete(input.balCacheKey);
            return {
              ok: true,
              environment: input.environment,
              merchantCodeMasked: input.merchantCodeMasked,
              balance: parsed,
              fromCache: false,
            };
          }
          lastError = String(
            json.detail || json.message || json.ResponseDescription || 'Unexpected SasaPay balance response format.'
          );
          continue;
        }

        const rawMsg = json
          ? String(json.detail || json.message || json.ResponseDescription || `SasaPay balance check HTTP ${resp.status}.`)
          : `SasaPay balance check returned HTTP ${resp.status}.`;
        lastError = rawMsg;

        if (isThrottledResponse(resp.status, rawMsg)) {
          const nowThrottle = this.nowFn();
          const retryMs = Math.max(
            20_000,
            parseRetryAfterMs(resp.headers?.get?.('retry-after'), rawMsg, nowThrottle)
          );
          this.balanceThrottleUntil.set(input.balCacheKey, nowThrottle + retryMs);
          lastStatus = 429;
          throttled = true;
          temporaryUnavailable = true;
          retryAfterSec = Math.max(1, Math.ceil(retryMs / 1000));
          break;
        }

        if (resp.status >= 500) {
          temporaryUnavailable = true;
        }
        if (resp.status !== 404 && resp.status !== 405) {
          break;
        }
      }

      return {
        ok: false,
        environment: input.environment,
        merchantCodeMasked: input.merchantCodeMasked,
        status: lastStatus || 502,
        throttled,
        temporaryUnavailable,
        retryAfterSec,
        error: lastError,
        ...(input.lastKnownRecord ? { lastKnownBalance: input.lastKnownRecord.balance } : {}),
      };
    } catch (err) {
      return {
        ok: false,
        environment: input.environment,
        merchantCodeMasked: input.merchantCodeMasked,
        status: 503,
        throttled: false,
        temporaryUnavailable: true,
        retryAfterSec: 15,
        error: err instanceof Error ? `SasaPay merchant balance error: ${err.message}` : 'SasaPay merchant balance check timed out.',
        ...(input.lastKnownRecord ? { lastKnownBalance: input.lastKnownRecord.balance } : {}),
      };
    }
  }
}

export const sharedSasaPayAuthService = new SasaPayAuthService();
