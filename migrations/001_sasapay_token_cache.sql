-- Migration: 001_sasapay_token_cache.sql
-- Purpose: Shared Neon PostgreSQL token cache, rate-limit cooldown tracking,
--          distributed lock fallback, and short-lived merchant balance cache
--          for multi-instance Render deployments.

CREATE TABLE IF NOT EXISTS sasapay_oauth_tokens (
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
);

CREATE INDEX IF NOT EXISTS idx_sasapay_oauth_tokens_expires_at
  ON sasapay_oauth_tokens (expires_at);

CREATE INDEX IF NOT EXISTS idx_sasapay_oauth_tokens_throttled_until
  ON sasapay_oauth_tokens (throttled_until);

CREATE TABLE IF NOT EXISTS sasapay_merchant_balance_cache (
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
);

CREATE INDEX IF NOT EXISTS idx_sasapay_merchant_balance_cache_expires_at
  ON sasapay_merchant_balance_cache (expires_at);

CREATE TABLE IF NOT EXISTS sasapay_distributed_locks (
  lock_key TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  locked_until TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sasapay_distributed_locks_until
  ON sasapay_distributed_locks (locked_until);
