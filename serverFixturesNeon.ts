import { Pool } from 'pg';
import { getEffectiveNeonConfig } from './serverFreeExternalDb';
import type { FootballMatchDetails, MatchItem } from './src/types/sportsbook';

export interface CachedNeonFixtureRecord {
  fixture: MatchItem;
  details: FootballMatchDetails | null;
  updatedAtMs: number;
}

let pool: Pool | null = null;
let poolConnString = '';
let schemaInitializedFor = '';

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
    max: 4,
    idleTimeoutMillis: 20_000,
    connectionTimeoutMillis: 6_000,
  });
  poolConnString = conn;
  schemaInitializedFor = '';
  return pool;
}

async function ensureFixturesSchema(): Promise<Pool | null> {
  const activePool = getNeonPool();
  if (!activePool) return null;
  if (schemaInitializedFor === poolConnString) return activePool;

  try {
    await activePool.query(`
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
    `);
    schemaInitializedFor = poolConnString;
    return activePool;
  } catch (err) {
    console.warn(
      '[FixturesNeon] Schema initialization failed, using in-memory fixture index:',
      err instanceof Error ? err.message : String(err)
    );
    return null;
  }
}

export async function getFixtureFromNeonById(
  fixtureId: string
): Promise<CachedNeonFixtureRecord | null> {
  const cleanId = String(fixtureId || '').trim();
  if (!cleanId) return null;
  const activePool = await ensureFixturesSchema();
  if (!activePool) return null;

  try {
    const res = await activePool.query<{
      payload_json: MatchItem;
      details_json: FootballMatchDetails | null;
      updated_at: Date;
    }>(
      `SELECT payload_json, details_json, updated_at
       FROM sports_fixtures
       WHERE id = $1
       LIMIT 1`,
      [cleanId]
    );
    const row = res.rows[0];
    if (!row || !row.payload_json || typeof row.payload_json !== 'object') {
      return null;
    }
    return {
      fixture: { ...row.payload_json, id: cleanId },
      details: row.details_json || null,
      updatedAtMs: row.updated_at ? new Date(row.updated_at).getTime() : Date.now(),
    };
  } catch (err) {
    console.warn(
      '[FixturesNeon] Lookup failed:',
      err instanceof Error ? err.message : String(err)
    );
    return null;
  }
}

export async function upsertSingleFixtureToNeon(
  fixture: MatchItem,
  details?: FootballMatchDetails | null
): Promise<void> {
  if (!fixture?.id) return;
  const activePool = await ensureFixturesSchema();
  if (!activePool) return;

  try {
    await activePool.query(
      `INSERT INTO sports_fixtures (
        id, sport, source, league, country, home_team, away_team,
        status, status_text, is_live, is_finished, start_time_ms,
        home_score, away_score, payload_json, details_json, updated_at
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7,
        $8, $9, $10, $11, $12,
        $13, $14, $15::jsonb, COALESCE($16::jsonb, NULL), NOW()
      )
      ON CONFLICT (id) DO UPDATE SET
        sport = EXCLUDED.sport,
        source = EXCLUDED.source,
        league = EXCLUDED.league,
        country = EXCLUDED.country,
        home_team = EXCLUDED.home_team,
        away_team = EXCLUDED.away_team,
        status = EXCLUDED.status,
        status_text = EXCLUDED.status_text,
        is_live = EXCLUDED.is_live,
        is_finished = EXCLUDED.is_finished,
        start_time_ms = EXCLUDED.start_time_ms,
        home_score = EXCLUDED.home_score,
        away_score = EXCLUDED.away_score,
        payload_json = EXCLUDED.payload_json,
        details_json = COALESCE(EXCLUDED.details_json, sports_fixtures.details_json),
        updated_at = NOW()`,
      [
        fixture.id,
        fixture.sport || 'football',
        fixture.source || 'livescore',
        fixture.league || '',
        fixture.country || '',
        fixture.homeTeam || '',
        fixture.awayTeam || '',
        fixture.status || (fixture.isFinished ? 'finished' : fixture.isLive ? 'live' : 'scheduled'),
        fixture.statusText || fixture.liveMinute || '',
        Boolean(fixture.isLive),
        Boolean(fixture.isFinished),
        Math.round(Number(fixture.startTimeMs) || 0),
        typeof fixture.homeScore === 'number' && Number.isFinite(fixture.homeScore) ? fixture.homeScore : null,
        typeof fixture.awayScore === 'number' && Number.isFinite(fixture.awayScore) ? fixture.awayScore : null,
        JSON.stringify(fixture),
        details ? JSON.stringify(details) : null,
      ]
    );
  } catch (err) {
    console.warn(
      '[FixturesNeon] Single upsert failed:',
      err instanceof Error ? err.message : String(err)
    );
  }
}

export async function upsertFixturesToNeon(fixtures: MatchItem[]): Promise<void> {
  if (!Array.isArray(fixtures) || fixtures.length === 0) return;
  const activePool = await ensureFixturesSchema();
  if (!activePool) return;

  const batch = fixtures.slice(0, 250);
  try {
    const ids: string[] = [];
    const sports: string[] = [];
    const sources: string[] = [];
    const leagues: string[] = [];
    const countries: string[] = [];
    const homeTeams: string[] = [];
    const awayTeams: string[] = [];
    const statuses: string[] = [];
    const statusTexts: string[] = [];
    const isLives: boolean[] = [];
    const isFinisheds: boolean[] = [];
    const startTimes: number[] = [];
    const homeScores: Array<number | null> = [];
    const awayScores: Array<number | null> = [];
    const payloads: string[] = [];

    for (const f of batch) {
      if (!f?.id) continue;
      ids.push(String(f.id));
      sports.push(String(f.sport || 'football'));
      sources.push(String(f.source || 'livescore'));
      leagues.push(String(f.league || ''));
      countries.push(String(f.country || ''));
      homeTeams.push(String(f.homeTeam || ''));
      awayTeams.push(String(f.awayTeam || ''));
      statuses.push(
        String(f.status || (f.isFinished ? 'finished' : f.isLive ? 'live' : 'scheduled'))
      );
      statusTexts.push(String(f.statusText || f.liveMinute || ''));
      isLives.push(Boolean(f.isLive));
      isFinisheds.push(Boolean(f.isFinished));
      startTimes.push(Math.round(Number(f.startTimeMs) || 0));
      homeScores.push(
        typeof f.homeScore === 'number' && Number.isFinite(f.homeScore) ? f.homeScore : null
      );
      awayScores.push(
        typeof f.awayScore === 'number' && Number.isFinite(f.awayScore) ? f.awayScore : null
      );
      payloads.push(JSON.stringify(f));
    }

    if (ids.length === 0) return;

    await activePool.query(
      `INSERT INTO sports_fixtures (
        id, sport, source, league, country, home_team, away_team,
        status, status_text, is_live, is_finished, start_time_ms,
        home_score, away_score, payload_json, updated_at
      )
      SELECT * FROM UNNEST(
        $1::text[], $2::text[], $3::text[], $4::text[], $5::text[], $6::text[], $7::text[],
        $8::text[], $9::text[], $10::boolean[], $11::boolean[], $12::bigint[],
        $13::integer[], $14::integer[], $15::jsonb[],
        ARRAY_FILL(NOW(), ARRAY[CARDINALITY($1::text[])])
      )
      ON CONFLICT (id) DO UPDATE SET
        sport = EXCLUDED.sport,
        source = EXCLUDED.source,
        league = EXCLUDED.league,
        country = EXCLUDED.country,
        home_team = EXCLUDED.home_team,
        away_team = EXCLUDED.away_team,
        status = EXCLUDED.status,
        status_text = EXCLUDED.status_text,
        is_live = EXCLUDED.is_live,
        is_finished = EXCLUDED.is_finished,
        start_time_ms = EXCLUDED.start_time_ms,
        home_score = EXCLUDED.home_score,
        away_score = EXCLUDED.away_score,
        payload_json = EXCLUDED.payload_json,
        updated_at = NOW()`,
      [
        ids,
        sports,
        sources,
        leagues,
        countries,
        homeTeams,
        awayTeams,
        statuses,
        statusTexts,
        isLives,
        isFinisheds,
        startTimes,
        homeScores,
        awayScores,
        payloads,
      ]
    );
  } catch (err) {
    console.warn(
      '[FixturesNeon] Batch upsert failed:',
      err instanceof Error ? err.message : String(err)
    );
  }
}
