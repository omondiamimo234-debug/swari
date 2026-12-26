-- Migration: 004_sports_fixtures_cache.sql
-- Purpose: Safe additive Neon PostgreSQL cache table for sportsbook fixtures
--          (upcoming, live, finished, postponed, cancelled, abandoned, suspended)
--          so direct /match/:id lookups remain durable across rollovers/restarts.
--          Preserves all existing tables and records.

CREATE TABLE IF NOT EXISTS sports_fixtures (
  id TEXT PRIMARY KEY,
  sport TEXT NOT NULL DEFAULT 'football',
  source TEXT NOT NULL DEFAULT 'livescore',
  league TEXT NOT NULL DEFAULT '',
  country TEXT NOT NULL DEFAULT '',
  home_team TEXT NOT NULL DEFAULT '',
  away_team TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'scheduled',
  status_text TEXT NOT NULL DEFAULT '',
  is_live BOOLEAN NOT NULL DEFAULT FALSE,
  is_finished BOOLEAN NOT NULL DEFAULT FALSE,
  start_time_ms BIGINT NOT NULL DEFAULT 0,
  home_score INTEGER,
  away_score INTEGER,
  payload_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  details_json JSONB,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sports_fixtures_sport_start
  ON sports_fixtures (sport, start_time_ms DESC);

CREATE INDEX IF NOT EXISTS idx_sports_fixtures_updated_at
  ON sports_fixtures (updated_at DESC);
