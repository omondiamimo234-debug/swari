/**
 * Free-Forever Worldwide Real Sports Feeds Aggregator
 * Sources:
 *  1. LiveScore Public API (prod-public-api.livescore.com) — Live + 3-day Football, Basketball, Ice Hockey, Cricket (EAT UTC+3)
 *  2. SportScore API (sportscore.com) — Live scores, historical fixtures, standings, player stats & match details (~10,000 req/24h per IP, with attribution)
 *  3. ESPN Public Scoreboard API (site.api.espn.com) — Worldwide sports + real bookmaker odds
 *  4. OpenLigaDB Public API (api.openligadb.de) — Bundesliga 1, 2, 3 & DFB Pokal
 *  5. TheSportsDB Public Free API (thesportsdb.com/api/v1/json/123) — Worldwide upcoming leagues & daily multi-sport events
 *  6. OpenFootball Public Domain Datasets (openfootball/football.json) — Seasonal & historical fixtures (zero API key, not a live-score feed)
 */
import {
  fetchOpenFootballFeedWindow,
  fetchSportScoreFixturesByDate,
  fetchSportScoreLiveBySport,
  type SportScoreApiMatchRaw,
} from './serverOpenFootballAndSportScore';

export type FreeFeedSportId =
  | 'football'
  | 'basketball'
  | 'tennis'
  | 'rugby'
  | 'cricket'
  | 'hockey'
  | 'handball'
  | 'table_tennis'
  | 'esoccer'
  | 'baseball'
  | 'american_football'
  | 'volleyball'
  | 'mma';

export interface FreeFeedOdds {
  o1: number;
  ox?: number;
  o2: number;
  over?: number;
  under?: number;
  provider?: string;
}

export type FreeFeedFixtureStatus =
  | 'scheduled'
  | 'not_started'
  | 'live'
  | 'first_half'
  | 'half_time'
  | 'second_half'
  | 'extra_time'
  | 'penalties'
  | 'finished'
  | 'postponed'
  | 'cancelled'
  | 'abandoned'
  | 'suspended';

export interface FreeFeedNormalizedMatch {
  id: string;
  sport: FreeFeedSportId;
  source: 'livescore' | 'sportscore' | 'espn' | 'openligadb' | 'thesportsdb' | 'openfootball';
  league: string;
  country: string;
  leagueLogo?: string;
  competitionSlug?: string;
  detailPath?: string;
  homeTeam: string;
  awayTeam: string;
  homeLogo?: string;
  awayLogo?: string;
  venue?: string;
  referee?: string;
  startTimeMs: number;
  isLive: boolean;
  isFinished: boolean;
  status?: FreeFeedFixtureStatus;
  liveMinute?: string;
  livePeriod?: string;
  liveStatsSyncedAtMs?: number;
  liveCorners?: number;
  liveYellows?: number;
  liveReds?: number;
  statusText?: string;
  homeScore?: number;
  awayScore?: number;
  realOdds?: FreeFeedOdds;
  popular?: boolean;
}

export interface FreeFeedBatchResult {
  activeMatches: FreeFeedNormalizedMatch[];
  finishedFootball: FreeFeedNormalizedMatch[];
  otherFixtures?: FreeFeedNormalizedMatch[];
  sourceCounts: {
    livescore: number;
    sportscore: number;
    espn: number;
    openligadb: number;
    thesportsdb: number;
    openfootball: number;
  };
}

const ESPN_LEAGUE_LABELS: Record<string, { league: string; country: string; popular: boolean }> = {
  'eng.1': { league: 'Premier League', country: 'England', popular: true },
  'eng.2': { league: 'Championship', country: 'England', popular: true },
  'eng.3': { league: 'League One', country: 'England', popular: false },
  'eng.fa': { league: 'FA Cup', country: 'England', popular: true },
  'eng.league_cup': { league: 'EFL Cup', country: 'England', popular: true },
  'esp.1': { league: 'La Liga', country: 'Spain', popular: true },
  'esp.2': { league: 'La Liga 2', country: 'Spain', popular: false },
  'esp.copa_del_rey': { league: 'Copa del Rey', country: 'Spain', popular: true },
  'ita.1': { league: 'Serie A', country: 'Italy', popular: true },
  'ita.2': { league: 'Serie B', country: 'Italy', popular: false },
  'ita.coppa_italia': { league: 'Coppa Italia', country: 'Italy', popular: true },
  'ger.1': { league: 'Bundesliga', country: 'Germany', popular: true },
  'ger.2': { league: '2. Bundesliga', country: 'Germany', popular: false },
  'ger.dfb_pokal': { league: 'DFB Pokal', country: 'Germany', popular: true },
  'fra.1': { league: 'Ligue 1', country: 'France', popular: true },
  'fra.coupe_de_france': { league: 'Coupe de France', country: 'France', popular: true },
  'uefa.champions': { league: 'UEFA Champions League', country: 'Europe', popular: true },
  'uefa.europa': { league: 'UEFA Europa League', country: 'Europe', popular: true },
  'uefa.europa.conf': { league: 'UEFA Conference League', country: 'Europe', popular: true },
  'uefa.nations': { league: 'UEFA Nations League', country: 'Europe', popular: true },
  'caf.champions': { league: 'CAF Champions League', country: 'Africa', popular: true },
  'caf.confed': { league: 'CAF Confederation Cup', country: 'Africa', popular: true },
  'caf.nations': { league: 'Africa Cup of Nations', country: 'Africa', popular: true },
  'fifa.world': { league: 'FIFA World Cup', country: 'International', popular: true },
  'ned.1': { league: 'Eredivisie', country: 'Netherlands', popular: true },
  'por.1': { league: 'Primeira Liga', country: 'Portugal', popular: true },
  'tur.1': { league: 'Super Lig', country: 'Turkey', popular: true },
  'bel.1': { league: 'Pro League', country: 'Belgium', popular: false },
  'sco.1': { league: 'Scottish Premiership', country: 'Scotland', popular: false },
  'aus.1': { league: 'A-League', country: 'Australia', popular: false },
  'ind.1': { league: 'Indian Super League', country: 'India', popular: false },
  'usa.1': { league: 'MLS', country: 'USA', popular: true },
  'mex.1': { league: 'Liga MX', country: 'Mexico', popular: false },
  'bra.1': { league: 'Brasileirao Serie A', country: 'Brazil', popular: true },
  'arg.1': { league: 'Liga Profesional', country: 'Argentina', popular: false },
  'rsa.1': { league: 'South Africa PSL', country: 'South Africa', popular: true },
  'ken.1': { league: 'FKF Premier League', country: 'Kenya', popular: true },
  'uga.1': { league: 'Uganda Premier League', country: 'Uganda', popular: false },
  'tan.1': { league: 'Tanzania Ligi Kuu', country: 'Tanzania', popular: false },
  'conmebol.libertadores': { league: 'Copa Libertadores', country: 'South America', popular: true },
};

const POPULAR_LIVESCORE_COMPETITIONS = new Set([
  'premier league',
  'la liga',
  'serie a',
  'bundesliga',
  'ligue 1',
  'champions league',
  'europa league',
  'conference league',
  'championship',
  'eredivisie',
  'primeira liga',
  'super lig',
  'nba',
  'euroleague',
  'nhl',
  'khl',
  'ipl',
  'big bash',
  'fkf premier league',
  'caf champions league',
  'a-league',
  'nbl',
]);

function safeHttpsLogo(raw?: unknown): string | undefined {
  const s = String(raw || '').trim();
  if (!s || s.length > 500) return undefined;
  try {
    const parsed = new URL(s);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function liveScoreTeamLogo(img?: unknown): string | undefined {
  const raw = String(img || '').trim().replace(/^\/+/, '');
  if (!raw || raw.includes('..') || raw.length > 200) return undefined;
  if (raw.startsWith('enet/')) {
    return safeHttpsLogo(`https://lsm-static-prod.livescore.com/medium/${raw}`);
  }
  return safeHttpsLogo(`https://storage.livescore.com/images/team/medium/${raw}`);
}

function parseLiveScoreEatTimestamp(esd: unknown): number {
  const str = String(esd || '').trim();
  if (!/^\d{14}$/.test(str)) return NaN;
  const y = str.slice(0, 4);
  const mo = str.slice(4, 6);
  const d = str.slice(6, 8);
  const h = str.slice(8, 10);
  const mi = str.slice(10, 12);
  const s = str.slice(12, 14);
  // LiveScore query param /3 returns timestamps in UTC+3 (Africa/Nairobi EAT)
  return Date.parse(`${y}-${mo}-${d}T${h}:${mi}:${s}+03:00`);
}

function parseLiveScoreUtcTimestamp(esd: unknown): number {
  const str = String(esd || '').trim();
  if (!/^\d{14}$/.test(str)) return NaN;
  const y = str.slice(0, 4);
  const mo = str.slice(4, 6);
  const d = str.slice(6, 8);
  const h = str.slice(8, 10);
  const mi = str.slice(10, 12);
  const s = str.slice(12, 14);
  // Single scoreboard endpoint without /3 returns timestamps in UTC
  return Date.parse(`${y}-${mo}-${d}T${h}:${mi}:${s}Z`);
}

const LIVESCORE_SPORT_TO_PATH: Record<string, string> = {
  football: 'soccer',
  soccer: 'soccer',
  basketball: 'basketball',
  hockey: 'hockey',
  cricket: 'cricket',
  tennis: 'tennis',
};

function classifyLiveScoreStatus(
  sport: FreeFeedSportId,
  epsRaw: string,
  epr: number,
  esid: number,
  isLiveFeedHint = false
): {
  status: FreeFeedFixtureStatus;
  isLive: boolean;
  isFinished: boolean;
  livePeriod?: string;
} {
  const epsUpper = String(epsRaw || '').trim().toUpperCase();

  if (epsUpper.includes('POSTP')) {
    return { status: 'postponed', isLive: false, isFinished: false };
  }
  if (epsUpper.includes('CANC')) {
    return { status: 'cancelled', isLive: false, isFinished: false };
  }
  if (epsUpper.includes('ABAND')) {
    return { status: 'abandoned', isLive: false, isFinished: false };
  }
  if (epsUpper.includes('SUSP') || epsUpper.includes('INTERR')) {
    return { status: 'suspended', isLive: false, isFinished: false };
  }

  const isFinished =
    epsUpper === 'FT' ||
    epsUpper === 'AET' ||
    epsUpper === 'AP' ||
    epsUpper === 'ENDED' ||
    epsUpper === 'FINAL' ||
    epsUpper.includes('FIN') ||
    epsUpper.includes('AWD') ||
    epr === 2;
  if (isFinished) {
    return { status: 'finished', isLive: false, isFinished: true };
  }

  const isLive =
    isLiveFeedHint ||
    epr === 1 ||
    /\d+'|HT|1Q|2Q|3Q|4Q|OT|ET|PEN|1P|2P|3P|BT|LIVE|INNINGS|DAY/i.test(epsRaw);

  if (isLive) {
    if (sport === 'football') {
      if (epsUpper === 'HT' || epsUpper === 'HALF TIME' || epsUpper === 'BT') {
        return { status: 'half_time', isLive: true, isFinished: false, livePeriod: 'Half time' };
      }
      if (epsUpper === 'PEN' || epsUpper.includes('PENAL')) {
        return { status: 'penalties', isLive: true, isFinished: false, livePeriod: 'Penalties' };
      }
      if (epsUpper === 'ET' || /\b(9[1-9]|1[0-2]\d)\b/.test(epsUpper)) {
        return { status: 'extra_time', isLive: true, isFinished: false, livePeriod: 'Extra time' };
      }
      if (esid === 2) {
        return { status: 'first_half', isLive: true, isFinished: false, livePeriod: '1st half' };
      }
      if (esid === 3 || esid === 4) {
        return { status: 'second_half', isLive: true, isFinished: false, livePeriod: '2nd half' };
      }
      const minMatch = epsRaw.match(/^(\d+)/);
      if (minMatch) {
        const m = Number(minMatch[1]);
        if (m > 90) {
          return { status: 'extra_time', isLive: true, isFinished: false, livePeriod: 'Extra time' };
        }
        return m > 45
          ? { status: 'second_half', isLive: true, isFinished: false, livePeriod: '2nd half' }
          : { status: 'first_half', isLive: true, isFinished: false, livePeriod: '1st half' };
      }
      return { status: 'live', isLive: true, isFinished: false, livePeriod: 'Live' };
    }
    return {
      status: 'live',
      isLive: true,
      isFinished: false,
      livePeriod: epsRaw || 'Live',
    };
  }

  if (epsUpper === 'NS' || epsUpper === 'NOT STARTED') {
    return { status: 'not_started', isLive: false, isFinished: false };
  }
  return { status: 'scheduled', isLive: false, isFinished: false };
}

function formatYyyymmddNairobi(dayOffset: number): string {
  const dt = new Date(Date.now() + dayOffset * 86_400_000);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Nairobi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(dt);
  return parts.replace(/-/g, '');
}

function formatIsoDateNairobi(dayOffset: number): string {
  const dt = new Date(Date.now() + dayOffset * 86_400_000);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Nairobi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(dt);
}

/**
 * Convert American moneyline string/number (e.g. "+650", -285, "EVEN") into decimal odds (e.g. 7.50, 1.35, 2.00)
 */
export function americanToDecimalOdds(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  const str = String(raw).trim().toUpperCase();
  if (!str || str === 'OFF' || str === 'N/A' || str === 'NL') return null;
  if (str === 'EVEN' || str === 'EV' || str === 'PK') return 2.0;
  const num = Number(str.replace(/^\+/, ''));
  if (!Number.isFinite(num) || num === 0) return null;
  const dec = num > 0 ? 1 + num / 100 : 1 + 100 / Math.abs(num);
  if (!Number.isFinite(dec) || dec < 1.02 || dec > 65) return null;
  return Number(dec.toFixed(2));
}

function extractEspnOdds(oddsObj: any, sport: FreeFeedSportId): FreeFeedOdds | undefined {
  if (!oddsObj || typeof oddsObj !== 'object') return undefined;
  const ml = oddsObj.moneyline || {};
  const o1 =
    americanToDecimalOdds(ml.home?.current?.odds) ??
    americanToDecimalOdds(ml.home?.close?.odds) ??
    americanToDecimalOdds(ml.home?.open?.odds) ??
    americanToDecimalOdds(oddsObj.homeTeamOdds?.moneyLine);
  const o2 =
    americanToDecimalOdds(ml.away?.current?.odds) ??
    americanToDecimalOdds(ml.away?.close?.odds) ??
    americanToDecimalOdds(ml.away?.open?.odds) ??
    americanToDecimalOdds(oddsObj.awayTeamOdds?.moneyLine);
  const ox =
    sport === 'football' || sport === 'rugby'
      ? americanToDecimalOdds(ml.draw?.current?.odds) ??
        americanToDecimalOdds(ml.draw?.close?.odds) ??
        americanToDecimalOdds(ml.draw?.open?.odds) ??
        americanToDecimalOdds(oddsObj.drawOdds?.moneyLine) ??
        undefined
      : undefined;

  if (!o1 || !o2) return undefined;
  const over =
    americanToDecimalOdds(oddsObj.total?.over?.current?.odds) ??
    americanToDecimalOdds(oddsObj.total?.over?.close?.odds) ??
    americanToDecimalOdds(oddsObj.overOdds) ??
    undefined;
  const under =
    americanToDecimalOdds(oddsObj.total?.under?.current?.odds) ??
    americanToDecimalOdds(oddsObj.total?.under?.close?.odds) ??
    americanToDecimalOdds(oddsObj.underOdds) ??
    undefined;

  return {
    o1,
    ox,
    o2,
    over,
    under,
    provider: typeof oddsObj.provider?.name === 'string' ? oddsObj.provider.name : 'ESPN',
  };
}

function humanizeSeasonSlug(slug?: string): string {
  const clean = String(slug || '')
    .replace(/^\d{4}(-\d{2,4})?-/, '')
    .replace(/[-_]+/g, ' ')
    .trim();
  if (!clean) return 'International Football';
  return clean.replace(/\b\w/g, (c) => c.toUpperCase());
}

function inferEspnSoccerLeague(
  ev: any,
  fallback?: { league: string; country: string; popular: boolean }
): { league: string; country: string; popular: boolean } {
  const comp = ev?.competitions?.[0];
  const odds0 = comp?.odds?.[0];
  const tagLeague =
    odds0?.moneyline?.home?.current?.link?.tracking?.tags?.league ||
    odds0?.moneyline?.away?.current?.link?.tracking?.tags?.league ||
    odds0?.moneyline?.draw?.current?.link?.tracking?.tags?.league ||
    ev?.league?.slug ||
    '';

  const slug = String(tagLeague || '').toLowerCase().trim();
  if (slug && ESPN_LEAGUE_LABELS[slug]) {
    return ESPN_LEAGUE_LABELS[slug];
  }

  if (fallback && fallback.league !== 'International Football') {
    return fallback;
  }

  const seasonSlug = String(ev?.season?.slug || '').toLowerCase();
  if (seasonSlug.includes('premier-league') || seasonSlug.includes('epl')) {
    return { league: 'Premier League', country: 'England', popular: true };
  }
  if (seasonSlug.includes('laliga') || seasonSlug.includes('la-liga')) {
    return { league: 'La Liga', country: 'Spain', popular: true };
  }
  if (seasonSlug.includes('serie-a')) {
    return { league: 'Serie A', country: 'Italy', popular: true };
  }
  if (seasonSlug.includes('bundesliga')) {
    return { league: 'Bundesliga', country: 'Germany', popular: true };
  }
  if (seasonSlug.includes('ligue-1')) {
    return { league: 'Ligue 1', country: 'France', popular: true };
  }
  if (seasonSlug.includes('champions-league')) {
    return { league: 'UEFA Champions League', country: 'Europe', popular: true };
  }
  if (seasonSlug.includes('europa')) {
    return { league: 'UEFA Europa League', country: 'Europe', popular: true };
  }
  if (seasonSlug.includes('coupe-de-france')) {
    return { league: 'Coupe de France', country: 'France', popular: true };
  }
  if (seasonSlug.includes('caf')) {
    return { league: 'CAF Competitions', country: 'Africa', popular: true };
  }

  return {
    league: humanizeSeasonSlug(ev?.season?.slug),
    country: 'International',
    popular: false,
  };
}

function parseOptionalInt(val: unknown): number | undefined {
  if (val === null || val === undefined || val === '') return undefined;
  const n = Number.parseInt(String(val).trim(), 10);
  return Number.isFinite(n) ? n : undefined;
}

async function safeFetchJson(url: string, timeoutMs = 5500): Promise<any | null> {
  try {
    const res = await fetch(url, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'Mozilla/5.0 (compatible; SwariBet/1.0)',
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

/* ===========================
   1. LiveScore Public API
   =========================== */
async function fetchLiveScoreFeeds(): Promise<{
  active: FreeFeedNormalizedMatch[];
  finishedFootball: FreeFeedNormalizedMatch[];
  otherFixtures: FreeFeedNormalizedMatch[];
}> {
  const active: FreeFeedNormalizedMatch[] = [];
  const finishedFootball: FreeFeedNormalizedMatch[] = [];
  const otherFixtures: FreeFeedNormalizedMatch[] = [];
  const now = Date.now();
  const seen = new Set<string>();

  const d0 = formatYyyymmddNairobi(0);
  const d1 = formatYyyymmddNairobi(1);
  const d2 = formatYyyymmddNairobi(2);

  const requests: Array<{ url: string; sport: FreeFeedSportId; isLiveFeed: boolean }> = [
    { url: 'https://prod-public-api.livescore.com/v1/api/app/live/soccer/3?locale=en&MD=1', sport: 'football', isLiveFeed: true },
    { url: 'https://prod-public-api.livescore.com/v1/api/app/live/basketball/3?locale=en&MD=1', sport: 'basketball', isLiveFeed: true },
    { url: 'https://prod-public-api.livescore.com/v1/api/app/live/hockey/3?locale=en&MD=1', sport: 'hockey', isLiveFeed: true },
    { url: 'https://prod-public-api.livescore.com/v1/api/app/live/cricket/3?locale=en&MD=1', sport: 'cricket', isLiveFeed: true },
    { url: 'https://prod-public-api.livescore.com/v1/api/app/live/tennis/3?locale=en&MD=1', sport: 'tennis', isLiveFeed: true },
    { url: `https://prod-public-api.livescore.com/v1/api/app/date/soccer/${d0}/3?locale=en&MD=1`, sport: 'football', isLiveFeed: false },
    { url: `https://prod-public-api.livescore.com/v1/api/app/date/soccer/${d1}/3?locale=en&MD=1`, sport: 'football', isLiveFeed: false },
    { url: `https://prod-public-api.livescore.com/v1/api/app/date/soccer/${d2}/3?locale=en&MD=1`, sport: 'football', isLiveFeed: false },
    { url: `https://prod-public-api.livescore.com/v1/api/app/date/basketball/${d0}/3?locale=en&MD=1`, sport: 'basketball', isLiveFeed: false },
    { url: `https://prod-public-api.livescore.com/v1/api/app/date/basketball/${d1}/3?locale=en&MD=1`, sport: 'basketball', isLiveFeed: false },
    { url: `https://prod-public-api.livescore.com/v1/api/app/date/hockey/${d0}/3?locale=en&MD=1`, sport: 'hockey', isLiveFeed: false },
    { url: `https://prod-public-api.livescore.com/v1/api/app/date/hockey/${d1}/3?locale=en&MD=1`, sport: 'hockey', isLiveFeed: false },
    { url: `https://prod-public-api.livescore.com/v1/api/app/date/cricket/${d0}/3?locale=en&MD=1`, sport: 'cricket', isLiveFeed: false },
    { url: `https://prod-public-api.livescore.com/v1/api/app/date/cricket/${d1}/3?locale=en&MD=1`, sport: 'cricket', isLiveFeed: false },
    { url: `https://prod-public-api.livescore.com/v1/api/app/date/tennis/${d0}/3?locale=en&MD=1`, sport: 'tennis', isLiveFeed: false },
    { url: `https://prod-public-api.livescore.com/v1/api/app/date/tennis/${d1}/3?locale=en&MD=1`, sport: 'tennis', isLiveFeed: false },
  ];

  const payloads = await Promise.all(requests.map((r) => safeFetchJson(r.url, 5500)));

  payloads.forEach((json, idx) => {
    const reqMeta = requests[idx];
    const stages = Array.isArray(json?.Stages) ? json.Stages : [];
    for (const st of stages) {
      const league = String(st?.Snm || reqMeta.sport.toUpperCase()).trim();
      const country = String(st?.Cnm || 'International').trim();
      const leagueLower = league.toLowerCase();
      const popular = Array.from(POPULAR_LIVESCORE_COMPETITIONS).some((k) => leagueLower.includes(k));
      const events = Array.isArray(st?.Events) ? st.Events : [];

      for (const ev of events) {
        const eid = String(ev?.Eid || '').trim();
        const homeTeam = String(ev?.T1?.[0]?.Nm || '').trim();
        const awayTeam = String(ev?.T2?.[0]?.Nm || '').trim();
        if (!homeTeam || !awayTeam) continue;

        const id = `ls-${reqMeta.sport}-${eid || `${homeTeam}-${awayTeam}`.replace(/[^a-zA-Z0-9_-]/g, '')}`;
        if (seen.has(id)) continue;

        const startTimeMs = parseLiveScoreEatTimestamp(ev?.Esd);
        if (!Number.isFinite(startTimeMs) || startTimeMs <= 0) continue;

        const epsRaw = String(ev?.Eps || '').trim();
        const epr = Number(ev?.Epr ?? -1);
        const esid = Number(ev?.Esid ?? 0);
        const classified = classifyLiveScoreStatus(
          reqMeta.sport,
          epsRaw,
          epr,
          esid,
          reqMeta.isLiveFeed
        );
        const { status, isLive, isFinished, livePeriod } = classified;
        const isClosedNonFinished =
          status === 'postponed' ||
          status === 'cancelled' ||
          status === 'abandoned' ||
          status === 'suspended';

        const homeScore = isLive || isFinished ? parseOptionalInt(ev?.Tr1) : undefined;
        const awayScore = isLive || isFinished ? parseOptionalInt(ev?.Tr2) : undefined;

        const maxLiveAgeMs = reqMeta.sport === 'cricket' ? 48 * 3600_000 : 4 * 3600_000;
        if (isLive && now - startTimeMs > maxLiveAgeMs) continue;

        const rec: FreeFeedNormalizedMatch = {
          id,
          sport: reqMeta.sport,
          source: 'livescore',
          league,
          country,
          homeTeam,
          awayTeam,
          homeLogo: liveScoreTeamLogo(ev?.T1?.[0]?.Img),
          awayLogo: liveScoreTeamLogo(ev?.T2?.[0]?.Img),
          startTimeMs,
          isLive,
          isFinished,
          status,
          liveMinute: isLive ? epsRaw || 'Live' : isFinished ? epsRaw || 'FT' : undefined,
          livePeriod,
          liveStatsSyncedAtMs: isLive ? now : undefined,
          statusText: epsRaw || (isFinished ? 'FT' : isClosedNonFinished ? status.toUpperCase() : undefined),
          homeScore,
          awayScore,
          popular,
        };

        if (isClosedNonFinished) {
          seen.add(id);
          otherFixtures.push(rec);
        } else if (isFinished) {
          seen.add(id);
          if (reqMeta.sport === 'football' && homeScore !== undefined && awayScore !== undefined) {
            finishedFootball.push(rec);
          } else {
            otherFixtures.push(rec);
          }
        } else if (isLive || (startTimeMs >= now && startTimeMs <= now + 7 * 86_400_000)) {
          seen.add(id);
          active.push(rec);
        } else {
          seen.add(id);
          otherFixtures.push(rec);
        }
      }
    }
  });

  // Fetch REAL live in-play stats (corners, yellow cards, red cards) for live soccer matches
  const liveSoccer = active.filter((m) => m.isLive && m.sport === 'football' && m.id.startsWith('ls-football-')).slice(0, 16);
  if (liveSoccer.length > 0) {
    await Promise.all(
      liveSoccer.map(async (m) => {
        const eid = m.id.replace('ls-football-', '');
        if (!/^\d+$/.test(eid)) return;
        const statJson = await safeFetchJson(
          `https://prod-public-api.livescore.com/v1/api/app/statistics/soccer/${eid}?locale=en`,
          3000
        );
        const rows = Array.isArray(statJson?.Stat) ? statJson.Stat : [];
        if (rows.length === 0) return;
        let corners = 0;
        let yellows = 0;
        let reds = 0;
        for (const r of rows) {
          corners += Number(r?.Cos || 0) || 0;
          yellows += Number(r?.Ycs || 0) || 0;
          reds += (Number(r?.Rcs || 0) || 0) + (Number(r?.YRcs || 0) || 0);
        }
        m.liveCorners = corners;
        m.liveYellows = yellows;
        m.liveReds = reds;
      })
    );
  }

  return { active, finishedFootball, otherFixtures };
}

export interface LiveScoreSingleFixtureResult {
  ok: boolean;
  notFound?: boolean;
  temporaryError?: boolean;
  error?: string;
  fixture?: FreeFeedNormalizedMatch;
  details?: {
    ok: boolean;
    path: string;
    venue?: string;
    venueCity?: string;
    referee?: string;
    competitionName?: string;
    source: string;
    attribution: { provider: string; url: string; text: string };
    summary: {
      homePossession?: string;
      awayPossession?: string;
      homeCorners?: string;
      awayCorners?: string;
      homeYellow?: string;
      awayYellow?: string;
      homeRed?: string;
      awayRed?: string;
    };
    stats: Array<{
      key: string;
      label: string;
      home: string;
      away: string;
      homePct: number;
      awayPct: number;
    }>;
    timeline: Array<{
      minute: string;
      side: 'home' | 'away';
      type: 'goal' | 'yellow' | 'red' | 'sub' | 'var' | 'miss' | 'event';
      label: string;
      scoreSnap?: string;
    }>;
    h2h: null;
    lineups: {
      available: boolean;
      statusMessage?: string;
      homePlayers: Array<{ number?: string; name: string; pos?: string }>;
      awayPlayers: Array<{ number?: string; name: string; pos?: string }>;
    };
  };
}

function buildLiveScoreTimeline(sb: any): Array<{
  minute: string;
  side: 'home' | 'away';
  type: 'goal' | 'yellow' | 'red' | 'sub' | 'var' | 'miss' | 'event';
  label: string;
  scoreSnap?: string;
}> {
  const incsObj = sb?.['Incs-s'];
  if (!incsObj || typeof incsObj !== 'object') return [];
  const items: Array<{
    sortKey: number;
    minute: string;
    side: 'home' | 'away';
    type: 'goal' | 'yellow' | 'red' | 'sub' | 'var' | 'miss' | 'event';
    label: string;
    scoreSnap?: string;
  }> = [];

  for (const halfKey of ['1', '2', '3', '4', '5']) {
    const arr = Array.isArray(incsObj[halfKey]) ? incsObj[halfKey] : [];
    for (const rawInc of arr) {
      const side: 'home' | 'away' = Number(rawInc?.Nm) === 2 ? 'away' : 'home';
      const minNum = Number(rawInc?.Min);
      const minEx = Number(rawInc?.MinEx || 0);
      const minStr = Number.isFinite(minNum)
        ? minEx > 0
          ? `${minNum}+${minEx}'`
          : `${minNum}'`
        : '';
      const scoreSnap =
        Array.isArray(rawInc?.Sc) && rawInc.Sc.length >= 2
          ? `${rawInc.Sc[0]} - ${rawInc.Sc[1]}`
          : undefined;

      const subIncs = Array.isArray(rawInc?.Incs) && rawInc.Incs.length > 0 ? rawInc.Incs : [rawInc];
      const primary = subIncs[0] || rawInc;
      const itCode = Number(primary?.IT ?? rawInc?.IT ?? 0);
      const playerName = String(primary?.Pn || rawInc?.Pn || '').trim();
      const assistPlayer =
        subIncs.length > 1 ? String(subIncs[1]?.Pn || '').trim() : '';

      let type: 'goal' | 'yellow' | 'red' | 'sub' | 'var' | 'miss' | 'event' = 'event';
      let prefix = 'Event';
      if (itCode === 36 || itCode === 37 || itCode === 38 || itCode === 39 || itCode === 41) {
        type = 'goal';
        prefix = itCode === 39 ? 'Own goal' : itCode === 37 ? 'Penalty goal' : 'Goal';
      } else if (itCode === 43) {
        type = 'yellow';
        prefix = 'Yellow card';
      } else if (itCode === 44 || itCode === 45) {
        type = 'red';
        prefix = 'Red card';
      } else if (itCode === 40 || itCode === 62 || itCode === 64 || itCode === 65) {
        type = 'sub';
        prefix = 'Substitution';
      } else if (itCode === 42) {
        type = 'miss';
        prefix = 'Missed penalty';
      }

      const label = playerName
        ? assistPlayer && type === 'goal'
          ? `${prefix}: ${playerName} (assist: ${assistPlayer})`
          : `${prefix}: ${playerName}`
        : prefix;

      items.push({
        sortKey: (Number.isFinite(minNum) ? minNum : 0) * 100 + (Number(rawInc?.Sor) || 0),
        minute: minStr || `${halfKey}H`,
        side,
        type,
        label,
        scoreSnap,
      });
    }
  }

  return items
    .sort((a, b) => a.sortKey - b.sortKey)
    .map(({ sortKey: _sk, ...rest }) => rest);
}

export async function fetchLiveScoreSingleFixture(
  rawId: string
): Promise<LiveScoreSingleFixtureResult> {
  const cleanId = String(rawId || '').trim();
  const match = /^ls-([a-z0-9_]+)-(\d+)$/i.exec(cleanId);
  if (!match) {
    return { ok: false, notFound: true, error: 'Unsupported LiveScore fixture ID format.' };
  }

  const rawSport = match[1].toLowerCase();
  const eid = match[2];
  const lsSport = LIVESCORE_SPORT_TO_PATH[rawSport];
  if (!lsSport) {
    return { ok: false, notFound: true, error: `Unsupported sport "${rawSport}".` };
  }
  const normalizedSport = (rawSport === 'soccer' ? 'football' : rawSport) as FreeFeedSportId;

  const base = 'https://prod-public-api.livescore.com/v1/api/app';
  const fetchWithStatus = async (url: string, timeoutMs = 5500) => {
    try {
      const res = await fetch(url, {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'Mozilla/5.0 (compatible; SwariBet/1.0)',
        },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (res.status === 404 || res.status === 204) {
        return { status: res.status, json: null, temporaryError: false };
      }
      if (!res.ok) {
        return { status: res.status, json: null, temporaryError: res.status >= 500 || res.status === 429 };
      }
      const json = await res.json();
      return { status: res.status, json, temporaryError: false };
    } catch {
      return { status: 0, json: null, temporaryError: true };
    }
  };

  const [sbRes, infoRes, statRes, luRes] = await Promise.all([
    fetchWithStatus(`${base}/scoreboard/${lsSport}/${eid}?locale=en`, 6000),
    fetchWithStatus(`${base}/info/${lsSport}/${eid}?locale=en`, 4500),
    fetchWithStatus(`${base}/statistics/${lsSport}/${eid}?locale=en`, 4500),
    fetchWithStatus(`${base}/lineups/${lsSport}/${eid}?locale=en`, 4500),
  ]);

  if (!sbRes.json) {
    if (sbRes.temporaryError) {
      return {
        ok: false,
        temporaryError: true,
        error: 'Temporary sports data provider connection issue. Please try again.',
      };
    }
    return {
      ok: false,
      notFound: true,
      error: 'Fixture not found at provider.',
    };
  }

  const sb = sbRes.json;
  const returnedEid = String(sb?.Eid || '').trim();
  if (returnedEid && returnedEid !== eid) {
    return {
      ok: false,
      notFound: true,
      error: 'Provider fixture ID mismatch.',
    };
  }

  const homeTeam = String(sb?.T1?.[0]?.Nm || '').trim();
  const awayTeam = String(sb?.T2?.[0]?.Nm || '').trim();
  if (!homeTeam || !awayTeam) {
    return { ok: false, notFound: true, error: 'Fixture teams unavailable.' };
  }

  const startTimeMs = parseLiveScoreUtcTimestamp(sb?.Esd) || Date.now();
  const epsRaw = String(sb?.Eps || '').trim();
  const epr = Number(sb?.Epr ?? -1);
  const esid = Number(sb?.Esid ?? 0);
  const classified = classifyLiveScoreStatus(normalizedSport, epsRaw, epr, esid, false);
  const { status, isLive, isFinished, livePeriod } = classified;

  const homeScore = isLive || isFinished ? parseOptionalInt(sb?.Tr1) : undefined;
  const awayScore = isLive || isFinished ? parseOptionalInt(sb?.Tr2) : undefined;
  const league = String(sb?.Stg?.Snm || sb?.Stg?.CompN || normalizedSport.toUpperCase()).trim();
  const country = String(sb?.Stg?.Cnm || sb?.Stg?.CompD || 'International').trim();
  const leagueLower = league.toLowerCase();
  const popular = Array.from(POPULAR_LIVESCORE_COMPETITIONS).some((k) => leagueLower.includes(k));

  const info = infoRes.json || {};
  const venue = typeof info?.Vnm === 'string' && info.Vnm.trim() ? info.Vnm.trim() : undefined;
  const venueCity = typeof info?.Vcy === 'string' && info.Vcy.trim() ? info.Vcy.trim() : undefined;
  const referee =
    Array.isArray(info?.Refs) && info.Refs[0]?.Nm
      ? String(info.Refs[0].Nm).trim()
      : undefined;

  const statRows: any[] = Array.isArray(statRes.json?.Stat) ? statRes.json.Stat : [];
  const hStat = statRows.find((r) => Number(r?.Tnb) === 1) || statRows[0];
  const aStat = statRows.find((r) => Number(r?.Tnb) === 2) || statRows[1];

  const stats: Array<{
    key: string;
    label: string;
    home: string;
    away: string;
    homePct: number;
    awayPct: number;
  }> = [];

  if (hStat && aStat) {
    const pushStat = (key: string, label: string, hv: unknown, av: unknown, isPct = false) => {
      if (hv === undefined && av === undefined) return;
      const hn = Number(hv ?? 0) || 0;
      const an = Number(av ?? 0) || 0;
      if (hn === 0 && an === 0 && isPct) return;
      const tot = hn + an;
      stats.push({
        key,
        label,
        home: isPct ? `${hn}%` : String(hn),
        away: isPct ? `${an}%` : String(an),
        homePct: tot > 0 ? Math.round((hn / tot) * 100) : 50,
        awayPct: tot > 0 ? Math.round((an / tot) * 100) : 50,
      });
    };
    pushStat('possession', 'Possession', hStat.Pss, aStat.Pss, true);
    pushStat('shots_on_target', 'Shots on Target', hStat.Shon, aStat.Shon);
    pushStat('shots_off_target', 'Shots off Target', hStat.Shof, aStat.Shof);
    pushStat('shots_blocked', 'Shots Blocked', hStat.Shbl, aStat.Shbl);
    pushStat('corners', 'Corners', hStat.Cos, aStat.Cos);
    pushStat('fouls', 'Fouls', hStat.Fls, aStat.Fls);
    pushStat('offsides', 'Offsides', hStat.Ofs, aStat.Ofs);
    pushStat('yellow_cards', 'Yellow Cards', hStat.Ycs, aStat.Ycs);
    pushStat('red_cards', 'Red Cards', Number(hStat.Rcs || 0) + Number(hStat.YRcs || 0), Number(aStat.Rcs || 0) + Number(aStat.YRcs || 0));
    pushStat('saves', 'Goalkeeper Saves', hStat.Gks, aStat.Gks);
  }

  const luList: any[] = Array.isArray(luRes.json?.Lu) ? luRes.json.Lu : [];
  const luHome = luList.find((x) => Number(x?.Tnb) === 1) || luList[0];
  const luAway = luList.find((x) => Number(x?.Tnb) === 2) || luList[1];
  const mapPlayers = (teamLu: any): Array<{ number?: string; name: string; pos?: string }> => {
    const ps = Array.isArray(teamLu?.Ps) ? teamLu.Ps : [];
    const starters = ps.filter((p: any) => Number(p?.Pos) !== 5);
    const ordered = starters.length > 0 ? starters : ps;
    return ordered
      .map((p: any) => ({
        number: p?.Snu !== undefined && p?.Snu !== null ? String(p.Snu) : undefined,
        name: String(p?.Snm || `${p?.Fn || ''} ${p?.Ln || ''}`.trim()).trim(),
        pos: typeof p?.Pon === 'string' ? p.Pon : undefined,
      }))
      .filter((p: { name: string }) => Boolean(p.name))
      .slice(0, 18);
  };
  const homePlayers = mapPlayers(luHome);
  const awayPlayers = mapPlayers(luAway);

  const timeline = buildLiveScoreTimeline(sb);

  const fixture: FreeFeedNormalizedMatch = {
    id: cleanId,
    sport: normalizedSport,
    source: 'livescore',
    league,
    country,
    homeTeam,
    awayTeam,
    homeLogo: liveScoreTeamLogo(sb?.T1?.[0]?.Img),
    awayLogo: liveScoreTeamLogo(sb?.T2?.[0]?.Img),
    venue,
    referee,
    startTimeMs,
    isLive,
    isFinished,
    status,
    liveMinute: isLive ? epsRaw || 'Live' : isFinished ? epsRaw || 'FT' : undefined,
    livePeriod,
    liveStatsSyncedAtMs: isLive ? Date.now() : undefined,
    liveCorners: hStat && aStat ? (Number(hStat.Cos || 0) + Number(aStat.Cos || 0)) : undefined,
    liveYellows: hStat && aStat ? (Number(hStat.Ycs || 0) + Number(aStat.Ycs || 0)) : undefined,
    liveReds:
      hStat && aStat
        ? Number(hStat.Rcs || 0) + Number(hStat.YRcs || 0) + Number(aStat.Rcs || 0) + Number(aStat.YRcs || 0)
        : undefined,
    statusText: epsRaw || (isFinished ? 'FT' : status === 'scheduled' ? undefined : status.toUpperCase()),
    homeScore,
    awayScore,
    popular,
  };

  return {
    ok: true,
    fixture,
    details: {
      ok: true,
      path: `/match/${encodeURIComponent(cleanId)}`,
      venue,
      venueCity,
      referee,
      competitionName: league,
      source: 'livescore',
      attribution: {
        provider: 'LiveScore',
        url: 'https://www.livescore.com',
        text: 'Live scores & match intelligence via LiveScore',
      },
      summary: {
        homePossession: hStat?.Pss !== undefined ? `${hStat.Pss}%` : undefined,
        awayPossession: aStat?.Pss !== undefined ? `${aStat.Pss}%` : undefined,
        homeCorners: hStat?.Cos !== undefined ? String(hStat.Cos) : undefined,
        awayCorners: aStat?.Cos !== undefined ? String(aStat.Cos) : undefined,
        homeYellow: hStat?.Ycs !== undefined ? String(hStat.Ycs) : undefined,
        awayYellow: aStat?.Ycs !== undefined ? String(aStat.Ycs) : undefined,
        homeRed:
          hStat !== undefined
            ? String(Number(hStat.Rcs || 0) + Number(hStat.YRcs || 0))
            : undefined,
        awayRed:
          aStat !== undefined
            ? String(Number(aStat.Rcs || 0) + Number(aStat.YRcs || 0))
            : undefined,
      },
      stats,
      timeline,
      h2h: null,
      lineups: {
        available: homePlayers.length > 0 || awayPlayers.length > 0,
        statusMessage:
          homePlayers.length === 0 && awayPlayers.length === 0
            ? 'Lineups are not published for this competition.'
            : undefined,
        homePlayers,
        awayPlayers,
      },
    },
  };
}

/* ===========================
   2. ESPN Public Scoreboard API
   =========================== */
function mapEspnEvent(
  ev: any,
  sport: FreeFeedSportId,
  fallbackLeague: string,
  fallbackCountry: string,
  fallbackPopular: boolean
): FreeFeedNormalizedMatch | null {
  const comp = ev?.competitions?.[0];
  if (!comp || !Array.isArray(comp.competitors) || comp.competitors.length < 2) {
    return null;
  }

  const homeComp =
    comp.competitors.find((c: any) => c?.homeAway === 'home') || comp.competitors[0];
  const awayComp =
    comp.competitors.find((c: any) => c?.homeAway === 'away') || comp.competitors[1];

  const homeTeam = String(
    homeComp?.team?.displayName ||
      homeComp?.team?.shortDisplayName ||
      homeComp?.athlete?.displayName ||
      ''
  ).trim();
  const awayTeam = String(
    awayComp?.team?.displayName ||
      awayComp?.team?.shortDisplayName ||
      awayComp?.athlete?.displayName ||
      ''
  ).trim();

  if (!homeTeam || !awayTeam || homeTeam.toLowerCase() === 'tbd' || awayTeam.toLowerCase() === 'tbd') {
    return null;
  }

  const statusType = ev?.status?.type || comp?.status?.type || {};
  const state = String(statusType.state || '').toLowerCase();
  const statusName = String(statusType.name || '').toUpperCase();
  if (
    statusName.includes('POSTPONED') ||
    statusName.includes('CANCELED') ||
    statusName.includes('CANCELLED') ||
    statusName.includes('ABANDONED')
  ) {
    return null;
  }

  const isFinished = Boolean(statusType.completed) || state === 'post';
  const isLive = !isFinished && state === 'in';
  const startTimeMs = Date.parse(String(ev?.date || comp?.date || ''));
  if (!Number.isFinite(startTimeMs) || startTimeMs <= 0) return null;

  const leagueInfo =
    sport === 'football'
      ? inferEspnSoccerLeague(ev, {
          league: fallbackLeague,
          country: fallbackCountry,
          popular: fallbackPopular,
        })
      : { league: fallbackLeague, country: fallbackCountry, popular: fallbackPopular };

  const liveClock =
    String(ev?.status?.displayClock || statusType.shortDetail || statusType.detail || '').trim() ||
    undefined;

  const realOdds = extractEspnOdds(comp?.odds?.[0], sport);

  return {
    id: `espn-${sport}-${String(ev?.id || `${homeTeam}-${awayTeam}`).replace(/[^a-zA-Z0-9_-]/g, '')}`,
    sport,
    source: 'espn',
    league: leagueInfo.league,
    country: leagueInfo.country,
    homeTeam,
    awayTeam,
    homeLogo: safeHttpsLogo(homeComp?.team?.logo || homeComp?.athlete?.flag?.href),
    awayLogo: safeHttpsLogo(awayComp?.team?.logo || awayComp?.athlete?.flag?.href),
    startTimeMs,
    isLive,
    isFinished,
    liveMinute: isLive ? liveClock || 'Live' : isFinished ? 'FT' : undefined,
    statusText: String(statusType.shortDetail || statusType.description || '').trim() || undefined,
    homeScore: isLive || isFinished ? parseOptionalInt(homeComp?.score) : undefined,
    awayScore: isLive || isFinished ? parseOptionalInt(awayComp?.score) : undefined,
    realOdds,
    popular: leagueInfo.popular,
  };
}

async function fetchEspnWorldwideFeeds(): Promise<{
  active: FreeFeedNormalizedMatch[];
  finishedFootball: FreeFeedNormalizedMatch[];
}> {
  const active: FreeFeedNormalizedMatch[] = [];
  const finishedFootball: FreeFeedNormalizedMatch[] = [];
  const now = Date.now();
  const seen = new Set<string>();

  const soccerDates = [0, 1, 2, 3].map((offset) => formatYyyymmddNairobi(offset));
  const todayStr = soccerDates[0];
  const tomorrowStr = soccerDates[1];

  const espnTopSoccerSlugs = [
    'eng.1',
    'eng.2',
    'esp.1',
    'ita.1',
    'ger.1',
    'fra.1',
    'uefa.champions',
    'uefa.europa',
    'ned.1',
    'por.1',
    'tur.1',
    'bel.1',
    'sco.1',
    'aus.1',
    'bra.1',
    'arg.1',
    'usa.1',
  ];

  const requests: Array<{
    url: string;
    sport: FreeFeedSportId;
    league: string;
    country: string;
    popular: boolean;
  }> = [
    // Worldwide soccer across 4 days
    ...soccerDates.map((d) => ({
      url: `https://site.api.espn.com/apis/site/v2/sports/soccer/all/scoreboard?dates=${d}`,
      sport: 'football' as const,
      league: 'International Football',
      country: 'International',
      popular: false,
    })),
    // Top soccer leagues directly (ensures real bookmaker odds & full upcoming slate)
    ...espnTopSoccerSlugs.map((slug) => {
      const meta = ESPN_LEAGUE_LABELS[slug] || {
        league: slug.toUpperCase(),
        country: 'International',
        popular: false,
      };
      return {
        url: `https://site.api.espn.com/apis/site/v2/sports/soccer/${slug}/scoreboard`,
        sport: 'football' as const,
        league: meta.league,
        country: meta.country,
        popular: meta.popular,
      };
    }),
    // Basketball (NBA, NCAA Men, NCAA Women, WNBA)
    {
      url: `https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard?dates=${todayStr}`,
      sport: 'basketball',
      league: 'NBA',
      country: 'USA',
      popular: true,
    },
    {
      url: `https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard?dates=${tomorrowStr}`,
      sport: 'basketball',
      league: 'NBA',
      country: 'USA',
      popular: true,
    },
    {
      url: `https://site.api.espn.com/apis/site/v2/sports/basketball/mens-college-basketball/scoreboard?limit=150&dates=${todayStr}`,
      sport: 'basketball',
      league: 'NCAA Basketball',
      country: 'USA',
      popular: false,
    },
    {
      url: `https://site.api.espn.com/apis/site/v2/sports/basketball/womens-college-basketball/scoreboard?limit=150&dates=${todayStr}`,
      sport: 'basketball',
      league: 'NCAA Women',
      country: 'USA',
      popular: false,
    },
    {
      url: 'https://site.api.espn.com/apis/site/v2/sports/basketball/wnba/scoreboard',
      sport: 'basketball',
      league: 'WNBA',
      country: 'USA',
      popular: true,
    },
    // Tennis (ATP & WTA)
    {
      url: 'https://site.api.espn.com/apis/site/v2/sports/tennis/atp/scoreboard',
      sport: 'tennis',
      league: 'ATP Tour',
      country: 'International',
      popular: true,
    },
    {
      url: 'https://site.api.espn.com/apis/site/v2/sports/tennis/wta/scoreboard',
      sport: 'tennis',
      league: 'WTA Tour',
      country: 'International',
      popular: true,
    },
    // Rugby
    {
      url: 'https://site.api.espn.com/apis/site/v2/sports/rugby/289234/scoreboard',
      sport: 'rugby',
      league: 'International Rugby',
      country: 'International',
      popular: true,
    },
    {
      url: 'https://site.api.espn.com/apis/site/v2/sports/rugby/267979/scoreboard',
      sport: 'rugby',
      league: 'Gallagher Premiership',
      country: 'England',
      popular: true,
    },
    {
      url: 'https://site.api.espn.com/apis/site/v2/sports/rugby/270557/scoreboard',
      sport: 'rugby',
      league: 'United Rugby Championship',
      country: 'Europe',
      popular: true,
    },
    {
      url: 'https://site.api.espn.com/apis/site/v2/sports/rugby/270559/scoreboard',
      sport: 'rugby',
      league: 'Top 14',
      country: 'France',
      popular: false,
    },
    // Cricket
    {
      url: 'https://site.api.espn.com/apis/site/v2/sports/cricket/8037/scoreboard',
      sport: 'cricket',
      league: 'International Cricket',
      country: 'International',
      popular: true,
    },
    // Ice Hockey (NHL)
    {
      url: 'https://site.api.espn.com/apis/site/v2/sports/hockey/nhl/scoreboard',
      sport: 'hockey',
      league: 'NHL',
      country: 'USA / Canada',
      popular: true,
    },
    {
      url: `https://site.api.espn.com/apis/site/v2/sports/hockey/nhl/scoreboard?dates=${tomorrowStr}`,
      sport: 'hockey',
      league: 'NHL',
      country: 'USA / Canada',
      popular: true,
    },
    // Baseball (MLB)
    {
      url: 'https://site.api.espn.com/apis/site/v2/sports/baseball/mlb/scoreboard',
      sport: 'baseball',
      league: 'MLB',
      country: 'USA',
      popular: true,
    },
    // American Football (NFL + College Football)
    {
      url: 'https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard',
      sport: 'american_football',
      league: 'NFL',
      country: 'USA',
      popular: true,
    },
    {
      url: 'https://site.api.espn.com/apis/site/v2/sports/football/college-football/scoreboard?limit=150',
      sport: 'american_football',
      league: 'NCAA Football',
      country: 'USA',
      popular: false,
    },
    // Volleyball
    {
      url: 'https://site.api.espn.com/apis/site/v2/sports/volleyball/womens-college-volleyball/scoreboard',
      sport: 'volleyball',
      league: 'NCAA Volleyball',
      country: 'USA',
      popular: false,
    },
    // MMA / UFC
    {
      url: 'https://site.api.espn.com/apis/site/v2/sports/mma/ufc/scoreboard',
      sport: 'mma',
      league: 'UFC',
      country: 'International',
      popular: true,
    },
  ];

  const payloads = await Promise.all(requests.map((r) => safeFetchJson(r.url, 5500)));

  payloads.forEach((json, idx) => {
    if (!json || !Array.isArray(json.events)) return;
    const reqMeta = requests[idx];

    for (const ev of json.events) {
      // Tennis & MMA events often nest individual bouts/matches under groupings or competitions[]
      if (reqMeta.sport === 'tennis' && Array.isArray(ev?.groupings)) {
        const tournamentName = String(ev?.name || reqMeta.league).trim();
        for (const group of ev.groupings) {
          const comps = Array.isArray(group?.competitions) ? group.competitions : [];
          for (const comp of comps.slice(0, 24)) {
            const syntheticEv = {
              id: comp?.id || ev?.id,
              date: comp?.date || ev?.date,
              status: comp?.status || ev?.status,
              competitions: [comp],
            };
            const mapped = mapEspnEvent(
              syntheticEv,
              'tennis',
              tournamentName,
              'International',
              true
            );
            if (!mapped || seen.has(mapped.id)) continue;
            if (!mapped.isFinished && (mapped.isLive || mapped.startTimeMs >= now)) {
              seen.add(mapped.id);
              active.push(mapped);
            }
          }
        }
        continue;
      }

      if (reqMeta.sport === 'mma' && Array.isArray(ev?.competitions) && ev.competitions.length > 1) {
        const cardName = String(ev?.name || reqMeta.league).trim();
        for (const comp of ev.competitions.slice(0, 14)) {
          const syntheticEv = {
            id: comp?.id || ev?.id,
            date: comp?.date || ev?.date,
            status: comp?.status || ev?.status,
            competitions: [comp],
          };
          const mapped = mapEspnEvent(syntheticEv, 'mma', cardName, 'International', true);
          if (!mapped || seen.has(mapped.id)) continue;
          if (!mapped.isFinished && (mapped.isLive || mapped.startTimeMs >= now)) {
            seen.add(mapped.id);
            active.push(mapped);
          }
        }
        continue;
      }

      const mapped = mapEspnEvent(
        ev,
        reqMeta.sport,
        reqMeta.league,
        reqMeta.country,
        reqMeta.popular
      );
      if (!mapped || seen.has(mapped.id)) continue;

      if (mapped.isFinished) {
        if (mapped.sport === 'football' && mapped.homeScore !== undefined && mapped.awayScore !== undefined) {
          seen.add(mapped.id);
          finishedFootball.push(mapped);
        }
      } else if (mapped.isLive || (mapped.startTimeMs >= now && mapped.startTimeMs <= now + 10 * 86_400_000)) {
        seen.add(mapped.id);
        active.push(mapped);
      }
    }
  });

  return { active, finishedFootball };
}

/* ===========================
   3. OpenLigaDB (Germany)
   =========================== */
async function fetchOpenLigaDbFeeds(): Promise<{
  active: FreeFeedNormalizedMatch[];
  finishedFootball: FreeFeedNormalizedMatch[];
}> {
  const active: FreeFeedNormalizedMatch[] = [];
  const finishedFootball: FreeFeedNormalizedMatch[] = [];
  const now = Date.now();

  const leagues = [
    { slug: 'bl1', name: 'Bundesliga', popular: true },
    { slug: 'bl2', name: '2. Bundesliga', popular: false },
    { slug: 'bl3', name: '3. Liga', popular: false },
    { slug: 'dfb', name: 'DFB Pokal', popular: true },
  ];

  const payloads = await Promise.all(
    leagues.map((l) => safeFetchJson(`https://api.openligadb.de/getmatchdata/${l.slug}`, 4000))
  );

  payloads.forEach((rows, idx) => {
    if (!Array.isArray(rows)) return;
    const lg = leagues[idx];
    for (const m of rows) {
      const homeTeam = String(m?.team1?.teamName || m?.team1?.shortName || '').trim();
      const awayTeam = String(m?.team2?.teamName || m?.team2?.shortName || '').trim();
      if (!homeTeam || !awayTeam) continue;
      const startTimeMs = Date.parse(String(m?.matchDateTimeUTC || m?.matchDateTime || ''));
      if (!Number.isFinite(startTimeMs) || startTimeMs <= 0) continue;

      const isFinished = Boolean(m?.matchIsFinished);
      const isLive = !isFinished && startTimeMs <= now && now - startTimeMs <= 140 * 60_000;
      const finalRes = Array.isArray(m?.matchResults)
        ? m.matchResults.find((r: any) => r?.resultTypeID === 2) || m.matchResults[m.matchResults.length - 1]
        : null;
      const homeScore = finalRes ? parseOptionalInt(finalRes.pointsTeam1) : undefined;
      const awayScore = finalRes ? parseOptionalInt(finalRes.pointsTeam2) : undefined;

      const rec: FreeFeedNormalizedMatch = {
        id: `oldb-football-${String(m?.matchID || `${homeTeam}-${awayTeam}`).replace(/[^a-zA-Z0-9_-]/g, '')}`,
        sport: 'football',
        source: 'openligadb',
        league: lg.name,
        country: 'Germany',
        homeTeam,
        awayTeam,
        homeLogo: safeHttpsLogo(m?.team1?.teamIconUrl),
        awayLogo: safeHttpsLogo(m?.team2?.teamIconUrl),
        startTimeMs,
        isLive,
        isFinished,
        liveMinute: isLive ? `${Math.max(1, Math.min(90, Math.round((now - startTimeMs) / 60_000)))}'` : isFinished ? 'FT' : undefined,
        statusText: isFinished ? 'FT' : undefined,
        homeScore: isLive || isFinished ? homeScore : undefined,
        awayScore: isLive || isFinished ? awayScore : undefined,
        popular: lg.popular,
      };

      if (isFinished) {
        if (homeScore !== undefined && awayScore !== undefined && now - startTimeMs <= 3 * 86_400_000) {
          finishedFootball.push(rec);
        }
      } else if (isLive || (startTimeMs >= now && startTimeMs <= now + 10 * 86_400_000)) {
        active.push(rec);
      }
    }
  });

  return { active, finishedFootball };
}

/* ===========================
   4. TheSportsDB Public API
   =========================== */
async function fetchTheSportsDbFeeds(): Promise<FreeFeedNormalizedMatch[]> {
  const active: FreeFeedNormalizedMatch[] = [];
  const now = Date.now();
  const seen = new Set<string>();
  const todayIso = formatIsoDateNairobi(0);

  const leagues: Array<{ id: string; sport: FreeFeedSportId; league: string; country: string; popular: boolean }> = [
    { id: '4328', sport: 'football', league: 'Premier League', country: 'England', popular: true },
    { id: '4335', sport: 'football', league: 'La Liga', country: 'Spain', popular: true },
    { id: '4332', sport: 'football', league: 'Serie A', country: 'Italy', popular: true },
    { id: '4331', sport: 'football', league: 'Bundesliga', country: 'Germany', popular: true },
    { id: '4480', sport: 'football', league: 'UEFA Champions League', country: 'Europe', popular: true },
    { id: '4387', sport: 'basketball', league: 'NBA', country: 'USA', popular: true },
    { id: '4460', sport: 'cricket', league: 'International Cricket', country: 'International', popular: true },
  ];

  const daySports: Array<{ q: string; sport: FreeFeedSportId; fallbackLeague: string }> = [
    { q: 'Volleyball', sport: 'volleyball', fallbackLeague: 'International Volleyball' },
    { q: 'Ice Hockey', sport: 'hockey', fallbackLeague: 'International Ice Hockey' },
    { q: 'Handball', sport: 'handball', fallbackLeague: 'International Handball' },
    { q: 'Table Tennis', sport: 'table_tennis', fallbackLeague: 'International Table Tennis' },
    { q: 'ESports', sport: 'esoccer', fallbackLeague: 'eSoccer' },
    { q: 'Rugby', sport: 'rugby', fallbackLeague: 'International Rugby' },
    { q: 'Cricket', sport: 'cricket', fallbackLeague: 'International Cricket' },
  ];

  const urls = [
    ...leagues.map((l) => ({
      url: `https://www.thesportsdb.com/api/v1/json/123/eventsnextleague.php?id=${l.id}`,
      sport: l.sport,
      league: l.league,
      country: l.country,
      popular: l.popular,
    })),
    ...daySports.map((s) => ({
      url: `https://www.thesportsdb.com/api/v1/json/123/eventsday.php?d=${todayIso}&s=${encodeURIComponent(s.q)}`,
      sport: s.sport,
      league: s.fallbackLeague,
      country: 'International',
      popular: false,
    })),
  ];

  const payloads = await Promise.all(urls.map((u) => safeFetchJson(u.url, 4500)));

  payloads.forEach((json, idx) => {
    const events = Array.isArray(json?.events) ? json.events : [];
    const meta = urls[idx];
    for (const ev of events) {
      const homeTeam = String(ev?.strHomeTeam || '').trim();
      const awayTeam = String(ev?.strAwayTeam || '').trim();
      if (!homeTeam || !awayTeam) continue;

      const id = `tsdb-${meta.sport}-${String(ev?.idEvent || `${homeTeam}-${awayTeam}`).replace(/[^a-zA-Z0-9_-]/g, '')}`;
      if (seen.has(id)) continue;

      const isoRaw =
        ev?.strTimestamp ||
        (ev?.dateEvent && ev?.strTime ? `${ev.dateEvent}T${ev.strTime}Z` : ev?.dateEvent);
      const startTimeMs = Date.parse(String(isoRaw || ''));
      if (!Number.isFinite(startTimeMs) || startTimeMs < now || startTimeMs > now + 10 * 86_400_000) {
        continue;
      }

      seen.add(id);
      active.push({
        id,
        sport: meta.sport,
        source: 'thesportsdb',
        league: String(ev?.strLeague || meta.league).trim(),
        country: meta.country,
        homeTeam,
        awayTeam,
        homeLogo: safeHttpsLogo(ev?.strHomeTeamBadge),
        awayLogo: safeHttpsLogo(ev?.strAwayTeamBadge),
        startTimeMs,
        isLive: false,
        isFinished: false,
        popular: meta.popular,
      });
    }
  });

  return active;
}

/* ===========================
   5. SportScore Public API (~10k req/24h per IP, with attribution)
   =========================== */
function normalizeSportScoreRawMatch(
  ev: SportScoreApiMatchRaw,
  sport: FreeFeedSportId,
  nowMs: number
): FreeFeedNormalizedMatch | null {
  const homeTeam = String(ev?.home || '').trim();
  const awayTeam = String(ev?.away || '').trim();
  if (!homeTeam || !awayTeam) return null;

  const status = String(ev?.status || '').toLowerCase().trim();
  const statusText = String(ev?.status_text || '').trim();
  if (
    status === 'cancelled' ||
    status === 'canceled' ||
    status === 'postponed' ||
    status === 'delayed' ||
    status === 'abandoned' ||
    status === 'suspended'
  ) {
    return null;
  }

  const isFinished =
    status === 'finished' ||
    status === 'ended' ||
    status === 'ft' ||
    status === 'aet' ||
    status === 'pen';
  const isLive = !isFinished && status === 'live';

  let startTimeMs = ev?.time ? Date.parse(String(ev.time)) : NaN;
  if (!Number.isFinite(startTimeMs) || startTimeMs <= 0) {
    if (isLive) {
      const minNum = parseInt(String(ev?.live_minute || '25'), 10);
      const elapsed = Number.isFinite(minNum) && minNum > 0 ? minNum : 25;
      startTimeMs = nowMs - elapsed * 60_000;
    } else {
      return null;
    }
  }

  const maxLiveAgeMs = sport === 'cricket' ? 48 * 3600_000 : 4 * 3600_000;
  if (isLive && nowMs - startTimeMs > maxLiveAgeMs) return null;
  if (!isLive && !isFinished && (startTimeMs < nowMs || startTimeMs > nowMs + 7 * 86_400_000)) {
    return null;
  }

  const homeScore = isLive || isFinished ? parseOptionalInt(ev?.home_score) : undefined;
  const awayScore = isLive || isFinished ? parseOptionalInt(ev?.away_score) : undefined;
  const liveMinStr =
    ev?.live_minute !== null && ev?.live_minute !== undefined && String(ev.live_minute).trim() !== ''
      ? `${String(ev.live_minute).trim()}'`
      : undefined;

  const detailPath =
    typeof ev?.url === 'string' && /^\/[a-z]+\/match\/[a-z0-9\-_]+\/[a-z0-9]+\/?$/i.test(ev.url.trim())
      ? ev.url.trim()
      : undefined;

  const league = String(ev?.competition || sport.toUpperCase()).trim();
  const slugId = (ev?.url || `${sport}-${homeTeam}-${awayTeam}-${ev?.time || ''}`)
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 72);

  return {
    id: `sc-${sport}-${slugId}`,
    sport,
    source: 'sportscore',
    league,
    country: String(ev?.country || 'International').trim() || 'International',
    leagueLogo: safeHttpsLogo(ev?.competition_logo),
    competitionSlug: typeof ev?.competition_slug === 'string' ? ev.competition_slug.slice(0, 80) : undefined,
    detailPath,
    homeTeam,
    awayTeam,
    homeLogo: safeHttpsLogo(ev?.home_logo),
    awayLogo: safeHttpsLogo(ev?.away_logo),
    startTimeMs,
    isLive,
    isFinished,
    liveMinute: isLive ? liveMinStr || statusText || 'Live' : isFinished ? 'FT' : undefined,
    statusText: statusText || (isFinished ? 'FT' : undefined),
    homeScore,
    awayScore,
    popular: Boolean(ev?.competition_popular) || POPULAR_LIVESCORE_COMPETITIONS.has(league.toLowerCase()),
  };
}

async function fetchSportScoreFeeds(): Promise<{
  active: FreeFeedNormalizedMatch[];
  finishedFootball: FreeFeedNormalizedMatch[];
}> {
  const active: FreeFeedNormalizedMatch[] = [];
  const finishedFootball: FreeFeedNormalizedMatch[] = [];
  const now = Date.now();
  const seen = new Set<string>();
  const apiKey = String(process.env.SPORTSCORE_API_KEY || '').trim();
  const todayIso = formatIsoDateNairobi(0);
  const tomorrowIso = formatIsoDateNairobi(1);

  const liveSports: FreeFeedSportId[] = ['football', 'basketball', 'tennis', 'hockey', 'cricket'];
  const fixtureQueries: Array<{ sport: FreeFeedSportId; date: string; limit: number }> = [
    { sport: 'football', date: todayIso, limit: 250 },
    { sport: 'football', date: tomorrowIso, limit: 200 },
    { sport: 'basketball', date: todayIso, limit: 120 },
    { sport: 'hockey', date: todayIso, limit: 100 },
  ];

  const [liveBatches, fixtureBatches] = await Promise.all([
    Promise.all(
      liveSports.map(async (sport) => ({
        sport,
        rows: await fetchSportScoreLiveBySport({ sport, apiKey }).catch(() => []),
      }))
    ),
    Promise.all(
      fixtureQueries.map(async (q) => ({
        sport: q.sport,
        rows: await fetchSportScoreFixturesByDate({
          sport: q.sport,
          date: q.date,
          limit: q.limit,
          apiKey,
        }).catch(() => []),
      }))
    ),
  ]);

  for (const batch of [...liveBatches, ...fixtureBatches]) {
    for (const raw of batch.rows) {
      const mapped = normalizeSportScoreRawMatch(raw, batch.sport, now);
      if (!mapped || seen.has(mapped.id)) continue;
      seen.add(mapped.id);
      if (mapped.isFinished) {
        if (mapped.sport === 'football' && mapped.homeScore !== undefined && mapped.awayScore !== undefined) {
          finishedFootball.push(mapped);
        }
      } else {
        active.push(mapped);
      }
    }
  }

  return { active, finishedFootball };
}

/* ===========================
   6. OpenFootball Public Domain Datasets (non-live seasonal & historical fixtures)
   =========================== */
async function fetchOpenFootballFeeds(): Promise<{
  active: FreeFeedNormalizedMatch[];
  finishedFootball: FreeFeedNormalizedMatch[];
}> {
  const now = Date.now();
  const { upcoming, recentFinished } = await fetchOpenFootballFeedWindow(now);
  const active: FreeFeedNormalizedMatch[] = upcoming.map((m) => ({
    id: m.id,
    sport: 'football',
    source: 'openfootball',
    league: m.league,
    country: m.country,
    homeTeam: m.homeTeam,
    awayTeam: m.awayTeam,
    startTimeMs: m.startTimeMs,
    isLive: false,
    isFinished: false,
    statusText: m.round,
    popular: m.popular,
  }));

  const finishedFootball: FreeFeedNormalizedMatch[] = recentFinished
    .filter((m) => m.homeScore !== undefined && m.awayScore !== undefined)
    .map((m) => ({
      id: m.id,
      sport: 'football',
      source: 'openfootball',
      league: m.league,
      country: m.country,
      homeTeam: m.homeTeam,
      awayTeam: m.awayTeam,
      startTimeMs: m.startTimeMs,
      isLive: false,
      isFinished: true,
      liveMinute: 'FT',
      statusText: 'FT',
      homeScore: m.homeScore,
      awayScore: m.awayScore,
      popular: m.popular,
    }));

  return { active, finishedFootball };
}

let cachedFreeFeeds: { expiresAt: number; data: FreeFeedBatchResult } | null = null;

export async function fetchAllFreeForeverWorldwideFeeds(): Promise<FreeFeedBatchResult> {
  if (cachedFreeFeeds && cachedFreeFeeds.expiresAt > Date.now()) {
    return cachedFreeFeeds.data;
  }

  const [lsRes, scRes, espnRes, oldbRes, tsdbActive, ofRes] = await Promise.all([
    fetchLiveScoreFeeds().catch(() => ({ active: [], finishedFootball: [], otherFixtures: [] })),
    fetchSportScoreFeeds().catch(() => ({ active: [], finishedFootball: [] })),
    fetchEspnWorldwideFeeds().catch(() => ({ active: [], finishedFootball: [] })),
    fetchOpenLigaDbFeeds().catch(() => ({ active: [], finishedFootball: [] })),
    fetchTheSportsDbFeeds().catch(() => []),
    fetchOpenFootballFeeds().catch(() => ({ active: [], finishedFootball: [] })),
  ]);

  // Put LiveScore & SportScore first (live scores, detail paths & logos), then ESPN (real bookmaker odds enrich matching fixtures), then OpenLigaDB, TheSportsDB & OpenFootball
  const data: FreeFeedBatchResult = {
    activeMatches: [
      ...lsRes.active,
      ...scRes.active,
      ...espnRes.active,
      ...oldbRes.active,
      ...tsdbActive,
      ...ofRes.active,
    ],
    finishedFootball: [
      ...scRes.finishedFootball,
      ...lsRes.finishedFootball,
      ...espnRes.finishedFootball,
      ...oldbRes.finishedFootball,
      ...ofRes.finishedFootball,
    ],
    otherFixtures: lsRes.otherFixtures,
    sourceCounts: {
      livescore: lsRes.active.length,
      sportscore: scRes.active.length,
      espn: espnRes.active.length,
      openligadb: oldbRes.active.length,
      thesportsdb: tsdbActive.length,
      openfootball: ofRes.active.length,
    },
  };

  cachedFreeFeeds = {
    expiresAt: Date.now() + 75_000,
    data,
  };
  return data;
}
