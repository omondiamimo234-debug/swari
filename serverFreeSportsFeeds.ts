/**
 * Free-Forever Worldwide Real Sports Feeds Aggregator
 * Sources (100% free forever, zero paid API keys, zero credit card):
 *  1. ESPN Public Scoreboard API (site.api.espn.com) — Football (worldwide all leagues), Basketball (NBA/WNBA/NCAA), Tennis (ATP/WTA) + real bookmaker odds
 *  2. OpenLigaDB Public API (api.openligadb.de) — Bundesliga 1, Bundesliga 2, DFB Pokal
 *  3. TheSportsDB Public Free API (thesportsdb.com/api/v1/json/123) — Worldwide football, NBA & cricket fixtures
 */

export type FreeFeedSportId = 'football' | 'basketball' | 'tennis' | 'cricket';

export interface FreeFeedOdds {
  o1: number;
  ox?: number;
  o2: number;
  over?: number;
  under?: number;
  provider?: string;
}

export interface FreeFeedNormalizedMatch {
  id: string;
  sport: FreeFeedSportId;
  source: 'espn' | 'openligadb' | 'thesportsdb';
  league: string;
  country: string;
  leagueLogo?: string;
  homeTeam: string;
  awayTeam: string;
  homeLogo?: string;
  awayLogo?: string;
  startTimeMs: number;
  isLive: boolean;
  isFinished: boolean;
  liveMinute?: string;
  statusText?: string;
  homeScore?: number;
  awayScore?: number;
  realOdds?: FreeFeedOdds;
  popular?: boolean;
}

export interface FreeFeedBatchResult {
  activeMatches: FreeFeedNormalizedMatch[];
  finishedFootball: FreeFeedNormalizedMatch[];
  sourceCounts: {
    espn: number;
    openligadb: number;
    thesportsdb: number;
  };
}

const ESPN_LEAGUE_LABELS: Record<string, { league: string; country: string; popular: boolean }> = {
  'eng.1': { league: 'Premier League', country: 'England', popular: true },
  'eng.2': { league: 'Championship', country: 'England', popular: true },
  'eng.fa': { league: 'FA Cup', country: 'England', popular: true },
  'eng.league_cup': { league: 'EFL Cup', country: 'England', popular: true },
  'esp.1': { league: 'La Liga', country: 'Spain', popular: true },
  'esp.copa_del_rey': { league: 'Copa del Rey', country: 'Spain', popular: true },
  'ita.1': { league: 'Serie A', country: 'Italy', popular: true },
  'ita.coppa_italia': { league: 'Coppa Italia', country: 'Italy', popular: true },
  'ger.1': { league: 'Bundesliga', country: 'Germany', popular: true },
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
  'usa.1': { league: 'MLS', country: 'USA', popular: true },
  'mex.1': { league: 'Liga MX', country: 'Mexico', popular: false },
  'bra.1': { league: 'Brasileirao Serie A', country: 'Brazil', popular: true },
  'arg.1': { league: 'Liga Profesional', country: 'Argentina', popular: false },
  'sau.1': { league: 'Saudi Pro League', country: 'Saudi Arabia', popular: true },
  'rsa.1': { league: 'South Africa PSL', country: 'South Africa', popular: true },
  'ken.1': { league: 'FKF Premier League', country: 'Kenya', popular: true },
  'uga.1': { league: 'Uganda Premier League', country: 'Uganda', popular: false },
  'tan.1': { league: 'Tanzania Ligi Kuu', country: 'Tanzania', popular: false },
  'conmebol.libertadores': { league: 'Copa Libertadores', country: 'South America', popular: true },
};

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
    sport === 'football'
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

function inferEspnSoccerLeague(ev: any): { league: string; country: string; popular: boolean } {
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
        'User-Agent': 'SwariBet-Sportsbook/1.0',
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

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
      ? inferEspnSoccerLeague(ev)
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

async function fetchEspnWorldwideFeeds(): Promise<{
  active: FreeFeedNormalizedMatch[];
  finishedFootball: FreeFeedNormalizedMatch[];
}> {
  const active: FreeFeedNormalizedMatch[] = [];
  const finishedFootball: FreeFeedNormalizedMatch[] = [];
  const now = Date.now();

  const soccerDates = [0, 1, 2, 3].map((offset) => formatYyyymmddNairobi(offset));
  const todayStr = soccerDates[0];
  const tomorrowStr = soccerDates[1];

  const requests: Array<{
    url: string;
    sport: FreeFeedSportId;
    league: string;
    country: string;
    popular: boolean;
  }> = [
    ...soccerDates.map((d) => ({
      url: `https://site.api.espn.com/apis/site/v2/sports/soccer/all/scoreboard?dates=${d}`,
      sport: 'football' as const,
      league: 'International Football',
      country: 'International',
      popular: false,
    })),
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
      url: `https://site.api.espn.com/apis/site/v2/sports/basketball/mens-college-basketball/scoreboard?dates=${todayStr}`,
      sport: 'basketball',
      league: 'NCAA Basketball',
      country: 'USA',
      popular: false,
    },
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
  ];

  const payloads = await Promise.all(requests.map((r) => safeFetchJson(r.url, 5500)));

  payloads.forEach((json, idx) => {
    if (!json || !Array.isArray(json.events)) return;
    const reqMeta = requests[idx];

    for (const ev of json.events) {
      // Tennis events often nest individual singles matches under groupings[].competitions[]
      if (reqMeta.sport === 'tennis' && Array.isArray(ev?.groupings)) {
        const tournamentName = String(ev?.name || reqMeta.league).trim();
        for (const group of ev.groupings) {
          const comps = Array.isArray(group?.competitions) ? group.competitions : [];
          for (const comp of comps.slice(0, 20)) {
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
            if (!mapped) continue;
            if (!mapped.isFinished && (mapped.isLive || mapped.startTimeMs >= now)) {
              active.push(mapped);
            }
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
      if (!mapped) continue;

      if (mapped.isFinished) {
        if (mapped.sport === 'football' && mapped.homeScore !== undefined && mapped.awayScore !== undefined) {
          finishedFootball.push(mapped);
        }
      } else if (mapped.isLive || (mapped.startTimeMs >= now && mapped.startTimeMs <= now + 7 * 86_400_000)) {
        active.push(mapped);
      }
    }
  });

  return { active, finishedFootball };
}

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
      } else if (isLive || (startTimeMs >= now && startTimeMs <= now + 7 * 86_400_000)) {
        active.push(rec);
      }
    }
  });

  return { active, finishedFootball };
}

async function fetchTheSportsDbFeeds(): Promise<FreeFeedNormalizedMatch[]> {
  const active: FreeFeedNormalizedMatch[] = [];
  const now = Date.now();

  const leagues: Array<{ id: string; sport: FreeFeedSportId; league: string; country: string; popular: boolean }> = [
    { id: '4328', sport: 'football', league: 'Premier League', country: 'England', popular: true },
    { id: '4335', sport: 'football', league: 'La Liga', country: 'Spain', popular: true },
    { id: '4332', sport: 'football', league: 'Serie A', country: 'Italy', popular: true },
    { id: '4331', sport: 'football', league: 'Bundesliga', country: 'Germany', popular: true },
    { id: '4480', sport: 'football', league: 'UEFA Champions League', country: 'Europe', popular: true },
    { id: '4387', sport: 'basketball', league: 'NBA', country: 'USA', popular: true },
    { id: '4460', sport: 'cricket', league: 'International Cricket', country: 'International', popular: true },
  ];

  const payloads = await Promise.all(
    leagues.map((l) =>
      safeFetchJson(
        `https://www.thesportsdb.com/api/v1/json/123/eventsnextleague.php?id=${l.id}`,
        4500
      )
    )
  );

  payloads.forEach((json, idx) => {
    const events = Array.isArray(json?.events) ? json.events : [];
    const lg = leagues[idx];
    for (const ev of events) {
      const homeTeam = String(ev?.strHomeTeam || '').trim();
      const awayTeam = String(ev?.strAwayTeam || '').trim();
      if (!homeTeam || !awayTeam) continue;

      const isoRaw =
        ev?.strTimestamp ||
        (ev?.dateEvent && ev?.strTime ? `${ev.dateEvent}T${ev.strTime}Z` : ev?.dateEvent);
      const startTimeMs = Date.parse(String(isoRaw || ''));
      if (!Number.isFinite(startTimeMs) || startTimeMs < now || startTimeMs > now + 7 * 86_400_000) {
        continue;
      }

      active.push({
        id: `tsdb-${lg.sport}-${String(ev?.idEvent || `${homeTeam}-${awayTeam}`).replace(/[^a-zA-Z0-9_-]/g, '')}`,
        sport: lg.sport,
        source: 'thesportsdb',
        league: String(ev?.strLeague || lg.league).trim(),
        country: lg.country,
        homeTeam,
        awayTeam,
        homeLogo: safeHttpsLogo(ev?.strHomeTeamBadge),
        awayLogo: safeHttpsLogo(ev?.strAwayTeamBadge),
        startTimeMs,
        isLive: false,
        isFinished: false,
        popular: lg.popular,
      });
    }
  });

  return active;
}

let cachedFreeFeeds: { expiresAt: number; data: FreeFeedBatchResult } | null = null;

export async function fetchAllFreeForeverWorldwideFeeds(): Promise<FreeFeedBatchResult> {
  if (cachedFreeFeeds && cachedFreeFeeds.expiresAt > Date.now()) {
    return cachedFreeFeeds.data;
  }

  const [espnRes, oldbRes, tsdbActive] = await Promise.all([
    fetchEspnWorldwideFeeds().catch(() => ({ active: [], finishedFootball: [] })),
    fetchOpenLigaDbFeeds().catch(() => ({ active: [], finishedFootball: [] })),
    fetchTheSportsDbFeeds().catch(() => []),
  ]);

  const data: FreeFeedBatchResult = {
    activeMatches: [...espnRes.active, ...oldbRes.active, ...tsdbActive],
    finishedFootball: [...espnRes.finishedFootball, ...oldbRes.finishedFootball],
    sourceCounts: {
      espn: espnRes.active.length,
      openligadb: oldbRes.active.length,
      thesportsdb: tsdbActive.length,
    },
  };

  cachedFreeFeeds = {
    expiresAt: Date.now() + 75_000,
    data,
  };
  return data;
}
