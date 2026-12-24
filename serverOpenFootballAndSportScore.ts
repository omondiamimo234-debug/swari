/**
 * SportScore API & OpenFootball Public-Domain Datasets Integration
 *
 * 1. SportScore (https://sportscore.com)
 *    - Live scores, historical fixtures, standings, player statistics (top scorers), and match details.
 *    - Free tier (~10,000 requests / 24 hours per IP) with attribution requirements.
 *    - Enforces in-flight deduplication, multi-tier caching, and a rolling 24h request budget guard.
 *
 * 2. OpenFootball (https://github.com/openfootball/football.json)
 *    - Public-domain (CC0-1.0) seasonal & historical football fixture datasets.
 *    - Zero API key required. Not a live-score feed (schedules + historical match results + league tables).
 */

export interface OpenFootballLeagueMeta {
  code: string;
  league: string;
  country: string;
  popular: boolean;
}

export const OPENFOOTBALL_LEAGUES: OpenFootballLeagueMeta[] = [
  { code: 'en.1', league: 'Premier League', country: 'England', popular: true },
  { code: 'en.2', league: 'Championship', country: 'England', popular: true },
  { code: 'es.1', league: 'La Liga', country: 'Spain', popular: true },
  { code: 'it.1', league: 'Serie A', country: 'Italy', popular: true },
  { code: 'de.1', league: 'Bundesliga', country: 'Germany', popular: true },
  { code: 'fr.1', league: 'Ligue 1', country: 'France', popular: true },
  { code: 'nl.1', league: 'Eredivisie', country: 'Netherlands', popular: true },
  { code: 'pt.1', league: 'Primeira Liga', country: 'Portugal', popular: true },
  { code: 'sco.1', league: 'Scottish Premiership', country: 'Scotland', popular: false },
  { code: 'tr.1', league: 'Super Lig', country: 'Turkey', popular: true },
  { code: 'be.1', league: 'Pro League', country: 'Belgium', popular: false },
  { code: 'uefa.cl', league: 'UEFA Champions League', country: 'Europe', popular: true },
  { code: 'br.1', league: 'Brasileirao Serie A', country: 'Brazil', popular: true },
];

export const SPORTSCORE_ATTRIBUTION = {
  provider: 'SportScore',
  url: 'https://sportscore.com',
  text: 'Live scores, historical fixtures, standings & player stats powered by SportScore',
  dailyIpLimit: 10000,
};

export const OPENFOOTBALL_ATTRIBUTION = {
  provider: 'OpenFootball',
  url: 'https://github.com/openfootball/football.json',
  license: 'Public Domain (CC0-1.0)',
  text: 'Seasonal & historical fixture datasets via OpenFootball (Public Domain)',
};

export interface SportScoreApiMatchRaw {
  home?: string;
  away?: string;
  home_logo?: string;
  away_logo?: string;
  home_score?: string | number | null;
  away_score?: string | number | null;
  status?: string;
  status_text?: string;
  coverage_mlive?: boolean;
  live_minute?: string | number | null;
  time?: string;
  competition?: string;
  competition_logo?: string;
  url?: string;
  home_slug?: string;
  away_slug?: string;
  competition_slug?: string;
  competition_popular?: boolean;
  country?: string;
  country_logo?: string;
}

export interface OpenFootballRawMatch {
  round?: string;
  date?: string;
  time?: string;
  team1?: string;
  team2?: string;
  score?: {
    ht?: [number, number];
    ft?: [number, number];
    et?: [number, number];
    p?: [number, number];
  };
}

export interface OpenFootballDatasetResponse {
  season: string;
  leagueCode: string;
  leagueName: string;
  country: string;
  popular: boolean;
  matches: OpenFootballNormalizedMatch[];
}

export interface OpenFootballNormalizedMatch {
  id: string;
  season: string;
  leagueCode: string;
  league: string;
  country: string;
  round: string;
  date: string;
  time?: string;
  homeTeam: string;
  awayTeam: string;
  startTimeMs: number;
  isFinished: boolean;
  homeScore?: number;
  awayScore?: number;
  htScore?: [number, number];
  popular: boolean;
}

export interface OpenFootballStandingRow {
  position: number;
  team: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  gd: string;
  points: number;
  form: string[];
}

const SPORTSCORE_SAFE_DAILY_BUDGET = 9200; // Stay safely under ~10,000 req / 24h per IP limit
const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const sportScoreRequestTimestamps: number[] = [];

const responseCache = new Map<string, { expiresAt: number; data: unknown }>();
const inFlightRequests = new Map<string, Promise<unknown>>();

function recordAndCheckSportScoreBudget(): { allowed: boolean; count24h: number } {
  const cutoff = Date.now() - ONE_DAY_MS;
  while (sportScoreRequestTimestamps.length > 0 && sportScoreRequestTimestamps[0] < cutoff) {
    sportScoreRequestTimestamps.shift();
  }
  if (sportScoreRequestTimestamps.length >= SPORTSCORE_SAFE_DAILY_BUDGET) {
    return { allowed: false, count24h: sportScoreRequestTimestamps.length };
  }
  sportScoreRequestTimestamps.push(Date.now());
  return { allowed: true, count24h: sportScoreRequestTimestamps.length };
}

export function getSportScoreQuotaStatus() {
  const cutoff = Date.now() - ONE_DAY_MS;
  while (sportScoreRequestTimestamps.length > 0 && sportScoreRequestTimestamps[0] < cutoff) {
    sportScoreRequestTimestamps.shift();
  }
  return {
    used24h: sportScoreRequestTimestamps.length,
    softBudget24h: SPORTSCORE_SAFE_DAILY_BUDGET,
    estimatedLimit24h: 10000,
    remaining24h: Math.max(0, SPORTSCORE_SAFE_DAILY_BUDGET - sportScoreRequestTimestamps.length),
  };
}

export function buildSportScoreApiUrl(
  pathOrEndpoint: string,
  query?: Record<string, string | number | undefined>,
  baseUrl = 'https://sportscore.com'
): string {
  const parsedBase = new URL(baseUrl);
  const cleanPath = pathOrEndpoint.startsWith('/') ? pathOrEndpoint : `/${pathOrEndpoint}`;
  const url = new URL(cleanPath, parsedBase.origin);
  if (query) {
    for (const [key, val] of Object.entries(query)) {
      if (val !== undefined && val !== null && String(val) !== '') {
        url.searchParams.set(key, String(val));
      }
    }
  }
  return url.toString();
}

export async function fetchSportScoreCachedJson<T>(
  url: string,
  ttlMs: number,
  apiKey?: string,
  apiKeyHeader = 'X-Api-Key'
): Promise<T | null> {
  const cacheKey = `json:${url}`;
  const now = Date.now();
  const hit = responseCache.get(cacheKey);
  if (hit && hit.expiresAt > now) {
    return hit.data as T;
  }

  const existing = inFlightRequests.get(cacheKey);
  if (existing) {
    return existing as Promise<T | null>;
  }

  const budget = recordAndCheckSportScoreBudget();
  if (!budget.allowed) {
    console.warn(`[SportScore] Daily IP soft budget reached (${budget.count24h}/${SPORTSCORE_SAFE_DAILY_BUDGET}); serving fallback/cache.`);
    return hit ? (hit.data as T) : null;
  }

  const work = (async (): Promise<T | null> => {
    try {
      const headers: Record<string, string> = {
        Accept: 'application/json',
        'User-Agent': 'Mozilla/5.0 (compatible; SwariBetBot/1.0; +https://swaribet.shop)',
      };
      if (apiKey && apiKey.trim()) {
        if (apiKeyHeader.toLowerCase() === 'authorization' && !apiKey.toLowerCase().startsWith('bearer ')) {
          headers[apiKeyHeader] = `Bearer ${apiKey.trim()}`;
        } else {
          headers[apiKeyHeader] = apiKey.trim();
        }
      }
      const res = await fetch(url, {
        headers,
        signal: AbortSignal.timeout(7500),
      });
      if (!res.ok) {
        if (res.status === 429) {
          console.warn(`[SportScore] Rate-limited (HTTP 429) for ${url}`);
        }
        return hit ? (hit.data as T) : null;
      }
      const json = (await res.json()) as T;
      responseCache.set(cacheKey, { expiresAt: Date.now() + ttlMs, data: json });
      return json;
    } catch {
      return hit ? (hit.data as T) : null;
    } finally {
      inFlightRequests.delete(cacheKey);
    }
  })();

  inFlightRequests.set(cacheKey, work);
  return work;
}

export async function fetchSportScoreCachedHtml(
  pagePath: string,
  ttlMs: number,
  baseUrl = 'https://sportscore.com'
): Promise<string | null> {
  const safePath = pagePath.startsWith('/') ? pagePath : `/${pagePath}`;
  if (safePath.startsWith('//') || safePath.includes('..') || !/^\/[a-zA-Z0-9/_?&=.%-]+$/.test(safePath)) {
    return null;
  }
  const url = buildSportScoreApiUrl(safePath, undefined, baseUrl);
  const cacheKey = `html:${url}`;
  const now = Date.now();
  const hit = responseCache.get(cacheKey);
  if (hit && hit.expiresAt > now) {
    return hit.data as string;
  }

  const existing = inFlightRequests.get(cacheKey);
  if (existing) {
    return existing as Promise<string | null>;
  }

  const budget = recordAndCheckSportScoreBudget();
  if (!budget.allowed) {
    console.warn(`[SportScore] Daily IP soft budget reached (${budget.count24h}/${SPORTSCORE_SAFE_DAILY_BUDGET}); skipping HTML fetch.`);
    return hit ? (hit.data as string) : null;
  }

  const work = (async (): Promise<string | null> => {
    try {
      const res = await fetch(url, {
        headers: {
          Accept: 'text/html,application/xhtml+xml',
          'User-Agent': 'Mozilla/5.0 (compatible; SwariBetBot/1.0; +https://swaribet.shop)',
        },
        signal: AbortSignal.timeout(7500),
      });
      if (!res.ok) {
        return hit ? (hit.data as string) : null;
      }
      const html = await res.text();
      if (html && html.length > 200) {
        responseCache.set(cacheKey, { expiresAt: Date.now() + ttlMs, data: html });
      }
      return html;
    } catch {
      return hit ? (hit.data as string) : null;
    } finally {
      inFlightRequests.delete(cacheKey);
    }
  })();

  inFlightRequests.set(cacheKey, work);
  return work;
}

export async function fetchSportScoreFixturesByDate(params: {
  sport: string;
  date: string;
  limit?: number;
  status?: string;
  apiKey?: string;
  apiKeyHeader?: string;
}): Promise<SportScoreApiMatchRaw[]> {
  const sport = String(params.sport || 'football').trim().toLowerCase() || 'football';
  const date = String(params.date || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return [];

  const limit = Math.max(1, Math.min(500, Math.floor(Number(params.limit || 250))));
  const todayUtc = new Date().toISOString().slice(0, 10);
  const isHistorical = date < todayUtc;
  const ttlMs = params.status === 'live' ? 60_000 : isHistorical ? 6 * 3600_000 : 4 * 60_000;

  const url = buildSportScoreApiUrl('/api/v1/fixtures', {
    sport,
    date,
    limit,
    status: params.status,
  });

  const payload = await fetchSportScoreCachedJson<
    SportScoreApiMatchRaw[] | { matches?: SportScoreApiMatchRaw[]; data?: SportScoreApiMatchRaw[] }
  >(url, ttlMs, params.apiKey, params.apiKeyHeader);

  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.matches)) return payload.matches;
  if (Array.isArray(payload?.data)) return payload.data;
  return [];
}

export async function fetchSportScoreLiveBySport(params: {
  sport: string;
  apiKey?: string;
  apiKeyHeader?: string;
}): Promise<SportScoreApiMatchRaw[]> {
  const sport = String(params.sport || 'football').trim().toLowerCase() || 'football';
  const url = buildSportScoreApiUrl(`/api/v1/${encodeURIComponent(sport)}/live`);
  const payload = await fetchSportScoreCachedJson<
    SportScoreApiMatchRaw[] | { matches?: SportScoreApiMatchRaw[]; data?: SportScoreApiMatchRaw[] }
  >(url, 60_000, params.apiKey, params.apiKeyHeader);

  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.matches)) return payload.matches;
  if (Array.isArray(payload?.data)) return payload.data;
  return [];
}

export function resolveOpenFootballSeasonsForDate(dateIso: string): string[] {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateIso.trim());
  if (!m) {
    return ['2026-27', '2025-26'];
  }
  const year = Number(m[1]);
  const month = Number(m[2]);
  if (month >= 7) {
    const nextTwo = String((year + 1) % 100).padStart(2, '0');
    return [`${year}-${nextTwo}`, `${year}`];
  }
  const prevYear = year - 1;
  const currTwo = String(year % 100).padStart(2, '0');
  return [`${prevYear}-${currTwo}`, `${year}`];
}

function parseOpenFootballKickoffMs(dateStr: string, timeStr?: string): number {
  const cleanDate = String(dateStr || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) return NaN;
  const cleanTime = /^\d{2}:\d{2}$/.test(String(timeStr || '').trim())
    ? `${String(timeStr).trim()}:00`
    : '15:00:00';
  // OpenFootball league kickoff times are local European matchday evening/afternoon times (approx UTC+1)
  return Date.parse(`${cleanDate}T${cleanTime}+01:00`);
}

export async function fetchOpenFootballSeasonDataset(
  season: string,
  leagueCode: string
): Promise<OpenFootballDatasetResponse | null> {
  const cleanSeason = String(season || '').trim();
  const cleanLeague = String(leagueCode || '').trim().toLowerCase();
  if (!/^\d{4}(-\d{2})?$/.test(cleanSeason) || !/^[a-z]{2,4}(\.[a-z0-9]+)?$/.test(cleanLeague)) {
    return null;
  }

  const meta = OPENFOOTBALL_LEAGUES.find((l) => l.code === cleanLeague) || {
    code: cleanLeague,
    league: cleanLeague.toUpperCase(),
    country: 'International',
    popular: false,
  };

  const url = `https://raw.githubusercontent.com/openfootball/football.json/master/${encodeURIComponent(cleanSeason)}/${encodeURIComponent(cleanLeague)}.json`;
  const cacheKey = `openfootball:${cleanSeason}:${cleanLeague}`;
  const now = Date.now();
  const hit = responseCache.get(cacheKey);
  if (hit && hit.expiresAt > now) {
    return hit.data as OpenFootballDatasetResponse | null;
  }

  const existing = inFlightRequests.get(cacheKey);
  if (existing) {
    return existing as Promise<OpenFootballDatasetResponse | null>;
  }

  const work = (async (): Promise<OpenFootballDatasetResponse | null> => {
    try {
      const res = await fetch(url, {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'SwariBetBot/1.0 (+https://swaribet.shop)',
        },
        signal: AbortSignal.timeout(7000),
      });
      if (!res.ok) {
        responseCache.set(cacheKey, { expiresAt: Date.now() + 60 * 60_000, data: null });
        return null;
      }
      const raw = (await res.json()) as {
        name?: string;
        matches?: OpenFootballRawMatch[];
      };
      const rawMatches = Array.isArray(raw?.matches) ? raw.matches : [];
      const normalized: OpenFootballNormalizedMatch[] = [];

      for (const item of rawMatches) {
        const homeTeam = String(item?.team1 || '').trim();
        const awayTeam = String(item?.team2 || '').trim();
        const date = String(item?.date || '').trim();
        if (!homeTeam || !awayTeam || !/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;

        const startTimeMs = parseOpenFootballKickoffMs(date, item.time);
        if (!Number.isFinite(startTimeMs) || startTimeMs <= 0) continue;

        const ft = Array.isArray(item?.score?.ft) && item.score.ft.length === 2 ? item.score.ft : undefined;
        const isFinished = Boolean(ft && Number.isFinite(ft[0]) && Number.isFinite(ft[1]));
        const safeSlug = `${cleanSeason}-${cleanLeague}-${date}-${homeTeam}-${awayTeam}`
          .toLowerCase()
          .replace(/[^a-z0-9-]+/g, '-')
          .replace(/-+/g, '-')
          .slice(0, 76);

        normalized.push({
          id: `of-${safeSlug}`,
          season: cleanSeason,
          leagueCode: cleanLeague,
          league: meta.league,
          country: meta.country,
          round: String(item.round || 'Matchday').trim(),
          date,
          time: typeof item.time === 'string' ? item.time.trim() : undefined,
          homeTeam,
          awayTeam,
          startTimeMs,
          isFinished,
          homeScore: isFinished ? Number(ft![0]) : undefined,
          awayScore: isFinished ? Number(ft![1]) : undefined,
          htScore:
            Array.isArray(item?.score?.ht) && item.score.ht.length === 2
              ? [Number(item.score.ht[0]), Number(item.score.ht[1])]
              : undefined,
          popular: meta.popular,
        });
      }

      const dataset: OpenFootballDatasetResponse = {
        season: cleanSeason,
        leagueCode: cleanLeague,
        leagueName: String(raw?.name || meta.league).trim(),
        country: meta.country,
        popular: meta.popular,
        matches: normalized,
      };
      // Cache public-domain OpenFootball datasets for 6 hours
      responseCache.set(cacheKey, { expiresAt: Date.now() + 6 * 3600_000, data: dataset });
      return dataset;
    } catch {
      return hit ? (hit.data as OpenFootballDatasetResponse | null) : null;
    } finally {
      inFlightRequests.delete(cacheKey);
    }
  })();

  inFlightRequests.set(cacheKey, work);
  return work;
}

export async function fetchOpenFootballFixturesForDate(
  dateIso: string,
  leagueCodes?: string[]
): Promise<OpenFootballNormalizedMatch[]> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateIso.trim())) return [];
  const seasons = resolveOpenFootballSeasonsForDate(dateIso);
  const targetLeagues = leagueCodes?.length
    ? OPENFOOTBALL_LEAGUES.filter((l) => leagueCodes.includes(l.code))
    : OPENFOOTBALL_LEAGUES.slice(0, 10);

  const fetches: Promise<OpenFootballDatasetResponse | null>[] = [];
  for (const season of seasons) {
    for (const lg of targetLeagues) {
      fetches.push(fetchOpenFootballSeasonDataset(season, lg.code));
    }
  }

  const datasets = await Promise.all(fetches);
  const out: OpenFootballNormalizedMatch[] = [];
  const seen = new Set<string>();
  for (const ds of datasets) {
    if (!ds) continue;
    for (const m of ds.matches) {
      if (m.date === dateIso && !seen.has(m.id)) {
        seen.add(m.id);
        out.push(m);
      }
    }
  }
  return out.sort((a, b) => a.startTimeMs - b.startTimeMs);
}

export async function fetchOpenFootballFeedWindow(nowMs = Date.now()): Promise<{
  upcoming: OpenFootballNormalizedMatch[];
  recentFinished: OpenFootballNormalizedMatch[];
}> {
  const todayUtc = new Date(nowMs).toISOString().slice(0, 10);
  const seasons = resolveOpenFootballSeasonsForDate(todayUtc);
  const primarySeason = seasons[0];
  const coreLeagues = ['en.1', 'en.2', 'es.1', 'it.1', 'de.1', 'fr.1', 'nl.1', 'pt.1', 'br.1'];

  const datasets = await Promise.all(
    coreLeagues.flatMap((code) =>
      seasons.map((season) =>
        season === primarySeason || code === 'br.1'
          ? fetchOpenFootballSeasonDataset(season, code)
          : Promise.resolve(null)
      )
    )
  );

  const upcoming: OpenFootballNormalizedMatch[] = [];
  const recentFinished: OpenFootballNormalizedMatch[] = [];
  const maxUpcomingMs = nowMs + 10 * 86_400_000;
  const minRecentFinishedMs = nowMs - 4 * 86_400_000;

  for (const ds of datasets) {
    if (!ds) continue;
    for (const m of ds.matches) {
      if (m.isFinished) {
        if (m.startTimeMs >= minRecentFinishedMs && m.startTimeMs <= nowMs) {
          recentFinished.push(m);
        }
      } else if (m.startTimeMs >= nowMs && m.startTimeMs <= maxUpcomingMs) {
        upcoming.push(m);
      }
    }
  }

  return { upcoming, recentFinished };
}

export function computeStandingsFromOpenFootball(
  matches: OpenFootballNormalizedMatch[]
): OpenFootballStandingRow[] {
  const table = new Map<
    string,
    {
      team: string;
      played: number;
      won: number;
      drawn: number;
      lost: number;
      gf: number;
      ga: number;
      points: number;
      form: string[];
    }
  >();

  const ensureTeam = (name: string) => {
    let row = table.get(name);
    if (!row) {
      row = { team: name, played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, points: 0, form: [] };
      table.set(name, row);
    }
    return row;
  };

  const finishedSorted = matches
    .filter((m) => m.isFinished && m.homeScore !== undefined && m.awayScore !== undefined)
    .sort((a, b) => a.startTimeMs - b.startTimeMs);

  for (const m of finishedSorted) {
    const h = ensureTeam(m.homeTeam);
    const a = ensureTeam(m.awayTeam);
    const hs = m.homeScore!;
    const as = m.awayScore!;

    h.played += 1;
    a.played += 1;
    h.gf += hs;
    h.ga += as;
    a.gf += as;
    a.ga += hs;

    if (hs > as) {
      h.won += 1;
      h.points += 3;
      h.form.push('W');
      a.lost += 1;
      a.form.push('L');
    } else if (hs < as) {
      a.won += 1;
      a.points += 3;
      a.form.push('W');
      h.lost += 1;
      h.form.push('L');
    } else {
      h.drawn += 1;
      a.drawn += 1;
      h.points += 1;
      a.points += 1;
      h.form.push('D');
      a.form.push('D');
    }
  }

  return Array.from(table.values())
    .sort((x, y) => {
      if (y.points !== x.points) return y.points - x.points;
      const gdY = y.gf - y.ga;
      const gdX = x.gf - x.ga;
      if (gdY !== gdX) return gdY - gdX;
      if (y.gf !== x.gf) return y.gf - x.gf;
      return x.team.localeCompare(y.team);
    })
    .map((row, idx) => {
      const gdNum = row.gf - row.ga;
      return {
        position: idx + 1,
        team: row.team,
        played: row.played,
        won: row.won,
        drawn: row.drawn,
        lost: row.lost,
        gf: row.gf,
        ga: row.ga,
        gd: gdNum > 0 ? `+${gdNum}` : String(gdNum),
        points: row.points,
        form: row.form.slice(-5).reverse(),
      };
    });
}
