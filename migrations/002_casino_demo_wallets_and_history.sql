-- Migration: 002_casino_demo_wallets_and_history.sql
-- Purpose: Neon PostgreSQL tables for SwariBet casino demo player balances,
--          provably-fair game history, and admin per-game enable/disable settings.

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

CREATE INDEX IF NOT EXISTS idx_casino_game_settings_enabled
  ON casino_game_settings (enabled);
