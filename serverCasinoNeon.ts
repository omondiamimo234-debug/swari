import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Pool } from 'pg';
import { getEffectiveNeonConfig } from './serverFreeExternalDb';
import type {
  CasinoDemoWalletState,
  CasinoEngine,
  CasinoHistoryItem,
  CasinoHouseMode,
} from './src/types/sportsbook';

export const DEMO_STARTING_BALANCE = 10000;

interface LocalDemoStore {
  wallets: Record<string, CasinoDemoWalletState>;
  history: CasinoHistoryItem[];
  gameSettings: Record<
    string,
    {
      enabled: boolean;
      mode: CasinoHouseMode;
      winRatePct: number;
      maxMultiplierCap: number;
      updatedAtIso: string;
    }
  >;
}

const DATA_DIR = path.resolve(process.cwd(), 'private');
const LOCAL_STORE_FILE = path.join(DATA_DIR, 'casino_demo_store.json');

let pool: Pool | null = null;
let poolConnString = '';
let schemaInitializedFor = '';
let localStoreCache: LocalDemoStore | null = null;

function resolveNeonConnString(): string {
  const eff = getEffectiveNeonConfig();
  if (eff.configured && eff.connString) {
    return eff.connString;
  }
  const envUrl = (process.env.NEON_DATABASE_URL || process.env.DATABASE_URL || '').trim();
  if (envUrl.startsWith('postgres://') || envUrl.startsWith('postgresql://')) {
    return envUrl.startsWith('postgres://')
      ? `postgresql://${envUrl.slice('postgres://'.length)}`
      : envUrl;
  }
  return '';
}

function getNeonPool(): Pool | null {
  const conn = resolveNeonConnString();
  if (!conn) return null;
  if (pool && poolConnString === conn) return pool;
  if (pool) {
    void pool.end().catch(() => {});
  }
  pool = new Pool({
    connectionString: conn,
    ssl: { rejectUnauthorized: false },
    max: 6,
    idleTimeoutMillis: 20_000,
    connectionTimeoutMillis: 6_000,
  });
  poolConnString = conn;
  schemaInitializedFor = '';
  return pool;
}

async function ensureNeonSchema(): Promise<Pool | null> {
  const activePool = getNeonPool();
  if (!activePool) return null;
  if (schemaInitializedFor === poolConnString) return activePool;

  try {
    await activePool.query(`
      CREATE TABLE IF NOT EXISTS casino_demo_wallets (
        player_key TEXT PRIMARY KEY,
        display_name TEXT NOT NULL DEFAULT 'Casino Guest',
        balance NUMERIC(14, 2) NOT NULL DEFAULT 10000.00,
        total_wagered NUMERIC(16, 2) NOT NULL DEFAULT 0.00,
        total_won NUMERIC(16, 2) NOT NULL DEFAULT 0.00,
        rounds_played INTEGER NOT NULL DEFAULT 0,
        refill_count INTEGER NOT NULL DEFAULT 0,
        last_refill_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS casino_game_history (
        id TEXT PRIMARY KEY,
        player_key TEXT NOT NULL,
        wallet_mode TEXT NOT NULL DEFAULT 'demo',
        game_id TEXT NOT NULL,
        game_title TEXT NOT NULL,
        engine TEXT NOT NULL,
        stake NUMERIC(14, 2) NOT NULL,
        multiplier NUMERIC(12, 4) NOT NULL DEFAULT 0,
        payout NUMERIC(14, 2) NOT NULL DEFAULT 0,
        net_profit NUMERIC(14, 2) NOT NULL DEFAULT 0,
        outcome_summary TEXT NOT NULL,
        rng_proof_hash TEXT NOT NULL,
        balance_after NUMERIC(14, 2),
        metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS idx_casino_game_history_player_created
        ON casino_game_history (player_key, created_at DESC);

      CREATE INDEX IF NOT EXISTS idx_casino_game_history_game_created
        ON casino_game_history (game_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS casino_game_settings (
        game_id TEXT PRIMARY KEY,
        enabled BOOLEAN NOT NULL DEFAULT TRUE,
        mode TEXT NOT NULL DEFAULT 'balanced',
        win_rate_pct INTEGER NOT NULL DEFAULT 44,
        max_multiplier_cap NUMERIC(14, 2) NOT NULL DEFAULT 30000.00,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
    schemaInitializedFor = poolConnString;
    return activePool;
  } catch (err) {
    console.warn(
      '[CasinoNeon] Neon schema initialization failed, using local durable fallback:',
      err instanceof Error ? err.message : String(err)
    );
    return null;
  }
}

function loadLocalStore(): LocalDemoStore {
  if (localStoreCache) return localStoreCache;
  try {
    if (fs.existsSync(LOCAL_STORE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(LOCAL_STORE_FILE, 'utf8')) as Partial<LocalDemoStore>;
      localStoreCache = {
        wallets: parsed.wallets && typeof parsed.wallets === 'object' ? parsed.wallets : {},
        history: Array.isArray(parsed.history) ? parsed.history.slice(0, 600) : [],
        gameSettings:
          parsed.gameSettings && typeof parsed.gameSettings === 'object' ? parsed.gameSettings : {},
      };
      return localStoreCache;
    }
  } catch {
    // fallback below
  }
  localStoreCache = { wallets: {}, history: [], gameSettings: {} };
  return localStoreCache;
}

function saveLocalStore(): void {
  if (!localStoreCache) return;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
    }
    fs.writeFileSync(LOCAL_STORE_FILE, JSON.stringify(localStoreCache, null, 2), 'utf8');
  } catch {
    // Non-fatal in read-only env
  }
}

export function normalizeDemoPlayerKey(raw: unknown): string {
  const clean = String(raw || '').trim();
  if (/^(uid|demo)_[a-zA-Z0-9_-]{6,72}$/.test(clean)) {
    return clean;
  }
  if (/^uid:[a-zA-Z0-9_-]{6,72}$/.test(clean)) {
    return clean;
  }
  return `demo_${crypto.createHash('sha256').update(clean || 'guest').digest('hex').slice(0, 20)}`;
}

function mapWalletRow(row: Record<string, unknown>, storageBackend: 'neon' | 'local'): CasinoDemoWalletState {
  return {
    playerKey: String(row.player_key),
    displayName: String(row.display_name || 'Casino Guest'),
    balance: Number(Number(row.balance || 0).toFixed(2)),
    totalWagered: Number(Number(row.total_wagered || 0).toFixed(2)),
    totalWon: Number(Number(row.total_won || 0).toFixed(2)),
    roundsPlayed: Number(row.rounds_played || 0),
    refillCount: Number(row.refill_count || 0),
    storageBackend,
    updatedAtIso: row.updated_at ? new Date(String(row.updated_at)).toISOString() : new Date().toISOString(),
  };
}

function mapHistoryRow(row: Record<string, unknown>): CasinoHistoryItem {
  return {
    id: String(row.id),
    playerKey: String(row.player_key),
    walletMode: row.wallet_mode === 'real' ? 'real' : 'demo',
    gameId: String(row.game_id),
    gameTitle: String(row.game_title),
    engine: String(row.engine) as CasinoEngine,
    stake: Number(Number(row.stake || 0).toFixed(2)),
    multiplier: Number(Number(row.multiplier || 0).toFixed(4)),
    payout: Number(Number(row.payout || 0).toFixed(2)),
    netProfit: Number(Number(row.net_profit || 0).toFixed(2)),
    outcomeSummary: String(row.outcome_summary || ''),
    rngProofHash: String(row.rng_proof_hash || ''),
    balanceAfter:
      row.balance_after === null || row.balance_after === undefined
        ? null
        : Number(Number(row.balance_after).toFixed(2)),
    createdAtIso: row.created_at ? new Date(String(row.created_at)).toISOString() : new Date().toISOString(),
  };
}

export async function getOrCreateDemoWallet(
  rawPlayerKey: string,
  displayName = 'Casino Guest'
): Promise<CasinoDemoWalletState> {
  const playerKey = normalizeDemoPlayerKey(rawPlayerKey);
  const safeName = String(displayName || 'Casino Guest').trim().slice(0, 60) || 'Casino Guest';
  const db = await ensureNeonSchema();

  if (db) {
    try {
      await db.query(
        `INSERT INTO casino_demo_wallets (player_key, display_name, balance)
         VALUES ($1, $2, $3)
         ON CONFLICT (player_key) DO UPDATE SET display_name = EXCLUDED.display_name`,
        [playerKey, safeName, DEMO_STARTING_BALANCE]
      );
      const res = await db.query(
        `SELECT * FROM casino_demo_wallets WHERE player_key = $1 LIMIT 1`,
        [playerKey]
      );
      if (res.rows[0]) {
        return mapWalletRow(res.rows[0], 'neon');
      }
    } catch (err) {
      console.warn('[CasinoNeon] getOrCreateDemoWallet Neon error:', err);
    }
  }

  const store = loadLocalStore();
  if (!store.wallets[playerKey]) {
    store.wallets[playerKey] = {
      playerKey,
      displayName: safeName,
      balance: DEMO_STARTING_BALANCE,
      totalWagered: 0,
      totalWon: 0,
      roundsPlayed: 0,
      refillCount: 0,
      storageBackend: 'local',
      updatedAtIso: new Date().toISOString(),
    };
    saveLocalStore();
  }
  return { ...store.wallets[playerKey], storageBackend: 'local' };
}

export async function refillDemoWallet(
  rawPlayerKey: string,
  displayName = 'Casino Guest'
): Promise<CasinoDemoWalletState> {
  const playerKey = normalizeDemoPlayerKey(rawPlayerKey);
  const safeName = String(displayName || 'Casino Guest').trim().slice(0, 60) || 'Casino Guest';
  const db = await ensureNeonSchema();

  if (db) {
    try {
      const res = await db.query(
        `INSERT INTO casino_demo_wallets (player_key, display_name, balance, refill_count, last_refill_at, updated_at)
         VALUES ($1, $2, $3, 1, NOW(), NOW())
         ON CONFLICT (player_key) DO UPDATE SET
           balance = GREATEST(casino_demo_wallets.balance, $3),
           refill_count = casino_demo_wallets.refill_count + 1,
           last_refill_at = NOW(),
           updated_at = NOW()
         RETURNING *`,
        [playerKey, safeName, DEMO_STARTING_BALANCE]
      );
      if (res.rows[0]) {
        return mapWalletRow(res.rows[0], 'neon');
      }
    } catch (err) {
      console.warn('[CasinoNeon] refillDemoWallet Neon error:', err);
    }
  }

  const store = loadLocalStore();
  const current = await getOrCreateDemoWallet(playerKey, safeName);
  const nextBalance = Math.max(current.balance, DEMO_STARTING_BALANCE);
  store.wallets[playerKey] = {
    ...current,
    balance: nextBalance,
    refillCount: current.refillCount + 1,
    storageBackend: 'local',
    updatedAtIso: new Date().toISOString(),
  };
  saveLocalStore();
  return store.wallets[playerKey];
}

export async function applyDemoRoundSettlement(params: {
  playerKey: string;
  displayName?: string;
  gameId: string;
  gameTitle: string;
  engine: CasinoEngine;
  stake: number;
  payout: number;
  multiplier: number;
  outcomeSummary: string;
  rngProofHash: string;
  metadata?: Record<string, unknown>;
  skipHistory?: boolean;
}): Promise<{ ok: true; wallet: CasinoDemoWalletState; historyItem?: CasinoHistoryItem } | { ok: false; error: string }> {
  const playerKey = normalizeDemoPlayerKey(params.playerKey);
  const safeName = String(params.displayName || 'Casino Guest').trim().slice(0, 60) || 'Casino Guest';
  const stake = Math.max(0, Math.round(Number(params.stake) * 100) / 100);
  const payout = Math.max(0, Math.round(Number(params.payout) * 100) / 100);
  const multiplier = Math.max(0, Math.round(Number(params.multiplier) * 10000) / 10000);
  const netProfit = Math.round((payout - stake) * 100) / 100;
  const histId = `ch_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;

  const db = await ensureNeonSchema();
  if (db) {
    const client = await db.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        `INSERT INTO casino_demo_wallets (player_key, display_name, balance)
         VALUES ($1, $2, $3)
         ON CONFLICT (player_key) DO NOTHING`,
        [playerKey, safeName, DEMO_STARTING_BALANCE]
      );
      const locked = await client.query(
        `SELECT * FROM casino_demo_wallets WHERE player_key = $1 FOR UPDATE`,
        [playerKey]
      );
      const row = locked.rows[0];
      const currentBal = Number(row?.balance ?? DEMO_STARTING_BALANCE);
      if (stake > currentBal + 0.001) {
        await client.query('ROLLBACK');
        return {
          ok: false,
          error: `Insufficient demo balance (${currentBal.toFixed(2)} DEMO). Tap Refill Demo Chips.`,
        };
      }
      const nextBal = Math.max(0, Math.round((currentBal - stake + payout) * 100) / 100);
      const updated = await client.query(
        `UPDATE casino_demo_wallets
         SET balance = $2,
             total_wagered = total_wagered + $3,
             total_won = total_won + $4,
             rounds_played = rounds_played + $5,
             updated_at = NOW()
         WHERE player_key = $1
         RETURNING *`,
        [playerKey, nextBal, stake, payout, params.skipHistory ? 0 : 1]
      );

      let historyItem: CasinoHistoryItem | undefined;
      if (!params.skipHistory) {
        const ins = await client.query(
          `INSERT INTO casino_game_history (
             id, player_key, wallet_mode, game_id, game_title, engine,
             stake, multiplier, payout, net_profit, outcome_summary,
             rng_proof_hash, balance_after, metadata_json
           )
           VALUES ($1, $2, 'demo', $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb)
           RETURNING *`,
          [
            histId,
            playerKey,
            params.gameId,
            params.gameTitle,
            params.engine,
            stake,
            multiplier,
            payout,
            netProfit,
            params.outcomeSummary.slice(0, 220),
            params.rngProofHash,
            nextBal,
            JSON.stringify(params.metadata || {}),
          ]
        );
        if (ins.rows[0]) historyItem = mapHistoryRow(ins.rows[0]);
      }

      await client.query('COMMIT');
      return {
        ok: true,
        wallet: mapWalletRow(updated.rows[0], 'neon'),
        historyItem,
      };
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      console.warn('[CasinoNeon] applyDemoRoundSettlement Neon error:', err);
    } finally {
      client.release();
    }
  }

  const store = loadLocalStore();
  const wallet = await getOrCreateDemoWallet(playerKey, safeName);
  if (stake > wallet.balance + 0.001) {
    return {
      ok: false,
      error: `Insufficient demo balance (${wallet.balance.toFixed(2)} DEMO). Tap Refill Demo Chips.`,
    };
  }
  const nextBal = Math.max(0, Math.round((wallet.balance - stake + payout) * 100) / 100);
  const updatedWallet: CasinoDemoWalletState = {
    ...wallet,
    balance: nextBal,
    totalWagered: Math.round((wallet.totalWagered + stake) * 100) / 100,
    totalWon: Math.round((wallet.totalWon + payout) * 100) / 100,
    roundsPlayed: wallet.roundsPlayed + (params.skipHistory ? 0 : 1),
    storageBackend: 'local',
    updatedAtIso: new Date().toISOString(),
  };
  store.wallets[playerKey] = updatedWallet;

  let historyItem: CasinoHistoryItem | undefined;
  if (!params.skipHistory) {
    historyItem = {
      id: histId,
      playerKey,
      walletMode: 'demo',
      gameId: params.gameId,
      gameTitle: params.gameTitle,
      engine: params.engine,
      stake,
      multiplier,
      payout,
      netProfit,
      outcomeSummary: params.outcomeSummary.slice(0, 220),
      rngProofHash: params.rngProofHash,
      balanceAfter: nextBal,
      createdAtIso: new Date().toISOString(),
    };
    store.history = [historyItem, ...store.history].slice(0, 600);
  }
  saveLocalStore();
  return { ok: true, wallet: updatedWallet, historyItem };
}

export async function recordCasinoHistoryEntry(params: {
  playerKey: string;
  walletMode: 'demo' | 'real';
  gameId: string;
  gameTitle: string;
  engine: CasinoEngine;
  stake: number;
  payout: number;
  multiplier: number;
  outcomeSummary: string;
  rngProofHash: string;
  balanceAfter?: number | null;
  metadata?: Record<string, unknown>;
}): Promise<CasinoHistoryItem> {
  const playerKey = normalizeDemoPlayerKey(params.playerKey);
  const stake = Math.max(0, Math.round(Number(params.stake) * 100) / 100);
  const payout = Math.max(0, Math.round(Number(params.payout) * 100) / 100);
  const multiplier = Math.max(0, Math.round(Number(params.multiplier) * 10000) / 10000);
  const netProfit = Math.round((payout - stake) * 100) / 100;
  const histId = `ch_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
  const db = await ensureNeonSchema();

  if (db) {
    try {
      const ins = await db.query(
        `INSERT INTO casino_game_history (
           id, player_key, wallet_mode, game_id, game_title, engine,
           stake, multiplier, payout, net_profit, outcome_summary,
           rng_proof_hash, balance_after, metadata_json
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14::jsonb)
         RETURNING *`,
        [
          histId,
          playerKey,
          params.walletMode,
          params.gameId,
          params.gameTitle,
          params.engine,
          stake,
          multiplier,
          payout,
          netProfit,
          params.outcomeSummary.slice(0, 220),
          params.rngProofHash,
          typeof params.balanceAfter === 'number' ? params.balanceAfter : null,
          JSON.stringify(params.metadata || {}),
        ]
      );
      if (ins.rows[0]) {
        return mapHistoryRow(ins.rows[0]);
      }
    } catch (err) {
      console.warn('[CasinoNeon] recordCasinoHistoryEntry Neon error:', err);
    }
  }

  const store = loadLocalStore();
  const item: CasinoHistoryItem = {
    id: histId,
    playerKey,
    walletMode: params.walletMode,
    gameId: params.gameId,
    gameTitle: params.gameTitle,
    engine: params.engine,
    stake,
    multiplier,
    payout,
    netProfit,
    outcomeSummary: params.outcomeSummary.slice(0, 220),
    rngProofHash: params.rngProofHash,
    balanceAfter: typeof params.balanceAfter === 'number' ? params.balanceAfter : null,
    createdAtIso: new Date().toISOString(),
  };
  store.history = [item, ...store.history].slice(0, 600);
  saveLocalStore();
  return item;
}

export async function getPlayerCasinoHistory(
  rawPlayerKey: string,
  limit = 25
): Promise<CasinoHistoryItem[]> {
  const playerKey = normalizeDemoPlayerKey(rawPlayerKey);
  const safeLimit = Math.max(1, Math.min(100, Math.round(limit)));
  const db = await ensureNeonSchema();

  if (db) {
    try {
      const res = await db.query(
        `SELECT * FROM casino_game_history
         WHERE player_key = $1
         ORDER BY created_at DESC
         LIMIT $2`,
        [playerKey, safeLimit]
      );
      return res.rows.map(mapHistoryRow);
    } catch (err) {
      console.warn('[CasinoNeon] getPlayerCasinoHistory Neon error:', err);
    }
  }

  const store = loadLocalStore();
  return store.history.filter((h) => h.playerKey === playerKey).slice(0, safeLimit);
}

export async function syncCasinoGameSettingsToNeon(
  entries: Array<{
    gameId: string;
    enabled: boolean;
    mode: CasinoHouseMode;
    winRatePct: number;
    maxMultiplierCap: number;
  }>
): Promise<void> {
  if (!entries.length) return;
  const store = loadLocalStore();
  const nowIso = new Date().toISOString();
  for (const e of entries) {
    store.gameSettings[e.gameId] = {
      enabled: e.enabled,
      mode: e.mode,
      winRatePct: e.winRatePct,
      maxMultiplierCap: e.maxMultiplierCap,
      updatedAtIso: nowIso,
    };
  }
  saveLocalStore();

  const db = await ensureNeonSchema();
  if (!db) return;
  try {
    for (const e of entries) {
      await db.query(
        `INSERT INTO casino_game_settings (game_id, enabled, mode, win_rate_pct, max_multiplier_cap, updated_at)
         VALUES ($1, $2, $3, $4, $5, NOW())
         ON CONFLICT (game_id) DO UPDATE SET
           enabled = EXCLUDED.enabled,
           mode = EXCLUDED.mode,
           win_rate_pct = EXCLUDED.win_rate_pct,
           max_multiplier_cap = EXCLUDED.max_multiplier_cap,
           updated_at = NOW()`,
        [e.gameId, e.enabled, e.mode, e.winRatePct, e.maxMultiplierCap]
      );
    }
  } catch (err) {
    console.warn('[CasinoNeon] syncCasinoGameSettingsToNeon error:', err);
  }
}

export async function loadCasinoGameSettingsFromNeon(): Promise<
  Array<{
    gameId: string;
    enabled: boolean;
    mode: CasinoHouseMode;
    winRatePct: number;
    maxMultiplierCap: number;
  }>
> {
  const db = await ensureNeonSchema();
  if (db) {
    try {
      const res = await db.query(`SELECT * FROM casino_game_settings`);
      return res.rows.map((r) => ({
        gameId: String(r.game_id),
        enabled: Boolean(r.enabled),
        mode: (r.mode === 'house_favor' || r.mode === 'player_boost' ? r.mode : 'balanced') as CasinoHouseMode,
        winRatePct: Number(r.win_rate_pct || 44),
        maxMultiplierCap: Number(r.max_multiplier_cap || 30000),
      }));
    } catch (err) {
      console.warn('[CasinoNeon] loadCasinoGameSettingsFromNeon error:', err);
    }
  }

  const store = loadLocalStore();
  return Object.entries(store.gameSettings).map(([gameId, s]) => ({
    gameId,
    enabled: s.enabled,
    mode: s.mode,
    winRatePct: s.winRatePct,
    maxMultiplierCap: s.maxMultiplierCap,
  }));
}
