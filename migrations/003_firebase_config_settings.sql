-- Migration: 003_firebase_config_settings.sql
-- Purpose: Safe additive Neon PostgreSQL tables for SwariBet Firebase web/server
--          configuration persistence and encrypted server-only Admin credentials.
--          Preserves all existing tables and records.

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
);

CREATE TABLE IF NOT EXISTS firebase_server_credentials (
  cred_key TEXT PRIMARY KEY,
  project_id TEXT NOT NULL DEFAULT '',
  client_email TEXT NOT NULL DEFAULT '',
  private_key_id TEXT NOT NULL DEFAULT '',
  encrypted_json TEXT NOT NULL,
  updated_by TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_firebase_settings_updated_at
  ON firebase_settings (updated_at DESC);
