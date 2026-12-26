import { MatchItem, OddsOption } from '../types/sportsbook';

export type OddsDirection = 'up' | 'down';
export type OddsTrendMap = Record<string, Record<string, OddsDirection>>;

export function parseLiveMinuteNumber(liveMinute?: string): number | null {
  if (!liveMinute) return null;
  const cleaned = liveMinute.trim().toUpperCase();
  if (!cleaned) return null;
  // Extract first minute token like "39'" or "45+2'" or "2H 41'"
  const match = cleaned.match(/(\d{1,3})\s*(?:\+\s*\d+)?\s*'?/);
  if (!match) return null;
  const val = Number(match[1]);
  return Number.isFinite(val) ? val : null;
}

const CLOSED_STATUS_SET = new Set([
  'finished',
  'postponed',
  'cancelled',
  'abandoned',
  'suspended',
]);

export function getMatchBetLock(match: MatchItem): { locked: boolean; reason?: string } {
  const st = String(match.status || '').toLowerCase();
  if (match.isFinished || st === 'finished') {
    return { locked: true, reason: `Match finished (${match.statusText || match.liveMinute || 'FT'})` };
  }
  if (st === 'postponed') {
    return { locked: true, reason: 'Match postponed' };
  }
  if (st === 'cancelled') {
    return { locked: true, reason: 'Match cancelled' };
  }
  if (st === 'abandoned') {
    return { locked: true, reason: 'Match abandoned' };
  }
  if (st === 'suspended') {
    return { locked: true, reason: 'Match suspended' };
  }

  const rawText = `${match.statusText || ''} ${match.liveMinute || ''}`.trim().toUpperCase();
  if (
    rawText === 'FT' ||
    rawText === 'AET' ||
    rawText === 'AP' ||
    rawText === 'PEN' ||
    /\b(FT|AET|ENDED|FINAL|FINISHED|POSTP|POSTPONED|CANC|CANCELLED|CANCELED|ABAND|ABANDONED|SUSP|SUSPENDED|AWARDED|WALKOVER)\b/.test(
      rawText
    )
  ) {
    return { locked: true, reason: `Market closed (${match.statusText || match.liveMinute || st || 'Closed'})` };
  }

  if (CLOSED_STATUS_SET.has(st)) {
    return { locked: true, reason: `Market closed (${st})` };
  }

  return { locked: false };
}

export function getMatchStatusBadge(match: MatchItem): {
  label: string;
  tone: 'live' | 'finished' | 'closed' | 'scheduled';
} {
  const st = String(match.status || '').toLowerCase();
  if (match.isFinished || st === 'finished') {
    return { label: `Finished · ${match.statusText || match.liveMinute || 'FT'}`, tone: 'finished' };
  }
  if (st === 'postponed') return { label: 'Postponed', tone: 'closed' };
  if (st === 'cancelled') return { label: 'Cancelled', tone: 'closed' };
  if (st === 'abandoned') return { label: 'Abandoned', tone: 'closed' };
  if (st === 'suspended') return { label: 'Suspended', tone: 'closed' };
  if (st === 'half_time') return { label: 'Half Time', tone: 'live' };
  if (st === 'first_half') return { label: `1st Half · ${match.liveMinute || 'LIVE'}`, tone: 'live' };
  if (st === 'second_half') return { label: `2nd Half · ${match.liveMinute || 'LIVE'}`, tone: 'live' };
  if (st === 'extra_time') return { label: `Extra Time · ${match.liveMinute || 'ET'}`, tone: 'live' };
  if (st === 'penalties') return { label: 'Penalties', tone: 'live' };
  if (match.isLive || st === 'live') {
    return { label: `LIVE · ${match.liveMinute || match.livePeriod || 'In Play'}`, tone: 'live' };
  }
  if (st === 'not_started') return { label: 'Not Started', tone: 'scheduled' };
  return { label: 'Scheduled', tone: 'scheduled' };
}

function clampOdd(n: number): number {
  return Math.max(1.03, Math.min(45, Number(n.toFixed(2))));
}

export function tickLiveMatchOdds(matches: MatchItem[]): {
  nextMatches: MatchItem[];
  trends: OddsTrendMap;
} {
  const trends: OddsTrendMap = {};
  let anyChanged = false;

  const nextMatches = matches.map((m) => {
    if (!m.isLive || getMatchBetLock(m).locked) return m;
    // Update roughly 55% of unlocked live games each tick so odds shift like Betika
    if (Math.random() > 0.55) return m;

    anyChanged = true;
    const matchTrend: Record<string, OddsDirection> = {};
    const swing = (Math.random() > 0.5 ? 1 : -1) * (0.015 + Math.random() * 0.035);

    const adjustGroup = (
      opts: OddsOption[],
      deltas: number[]
    ): OddsOption[] =>
      opts.map((opt, idx) => {
        const d = deltas[idx] ?? 0;
        if (Math.abs(d) < 0.005) return opt;
        const nextOdds = clampOdd(opt.odds * (1 + d));
        if (nextOdds > opt.odds) matchTrend[opt.id] = 'up';
        else if (nextOdds < opt.odds) matchTrend[opt.id] = 'down';
        return nextOdds === opt.odds ? opt : { ...opt, odds: nextOdds };
      });

    const nextMarkets = {
      '1X2': adjustGroup(m.markets['1X2'], [swing, -swing * 0.35, -swing]),
      DC: adjustGroup(m.markets.DC, [swing * 0.55, -swing * 0.2, -swing * 0.55]),
      OU25: adjustGroup(m.markets.OU25, [-swing * 0.7, swing * 0.7]),
      BTTS: adjustGroup(m.markets.BTTS, [swing * 0.65, -swing * 0.65]),
    };

    if (Object.keys(matchTrend).length > 0) {
      trends[m.id] = matchTrend;
    }

    return {
      ...m,
      markets: nextMarkets,
    };
  });

  return {
    nextMatches: anyChanged ? nextMatches : matches,
    trends,
  };
}

function normalizeLeagueToken(name?: string): string {
  return String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

export function isMatchOutdated(match: Pick<MatchItem, 'isLive' | 'isFinished' | 'startTimeMs'>, nowMs = Date.now()): boolean {
  if (match.isFinished) return true;
  if (match.isLive) return false;
  if (typeof match.startTimeMs === 'number' && Number.isFinite(match.startTimeMs)) {
    return match.startTimeMs < nowMs;
  }
  return false;
}

export function getLeaguePriorityRank(league?: string, country?: string, boosted?: boolean): number {
  const lg = normalizeLeagueToken(league);
  const ct = normalizeLeagueToken(country);
  const isEngland = ct === 'england' || ct === 'uk' || lg.startsWith('english') || lg.startsWith('efl');

  // 1. Premier League (England)
  if (
    lg === 'englishpremierleague' ||
    (lg === 'premierleague' && (!ct || ct === 'england'))
  ) {
    return 1;
  }
  // 2. EFL Championship
  if (
    lg === 'eflchampionship' ||
    lg === 'englishfootballleaguechampionship' ||
    lg === 'englishchampionship' ||
    (lg === 'championship' && (!ct || isEngland))
  ) {
    return 2;
  }
  // 3. EFL League One
  if (
    lg === 'eflleagueone' ||
    lg === 'englishfootballleagueone' ||
    lg === 'englishleagueone' ||
    (lg === 'leagueone' && (!ct || isEngland))
  ) {
    return 3;
  }
  // 4. EFL League Two
  if (
    lg === 'eflleaguetwo' ||
    lg === 'englishfootballleaguetwo' ||
    lg === 'englishleaguetwo' ||
    (lg === 'leaguetwo' && (!ct || isEngland))
  ) {
    return 4;
  }
  // 5. National League (England top tier non-league, excluding North & South)
  if (
    (lg === 'englishnationalleague' || (lg === 'nationalleague' && (!ct || isEngland))) &&
    !lg.includes('north') &&
    !lg.includes('south')
  ) {
    return 5;
  }
  // 6. National League North & South
  if (
    lg.includes('nationalleaguenorth') ||
    lg.includes('nationalleaguesouth') ||
    (lg.includes('nationalleague') && (lg.includes('north') || lg.includes('south')))
  ) {
    return 6;
  }

  // Top European & Global Highlights
  if (lg.includes('championsleague') && !lg.includes('women') && !lg.includes('youth')) return 7;
  if (lg.includes('europaleague') || lg.includes('conferenceleague')) return 8;
  if (lg === 'laliga' || lg === 'spanishlaliga' || (lg.includes('laliga') && !lg.includes('2') && !lg.includes('women'))) return 9;
  if (lg === 'seriea' || lg === 'italianseriea') return 10;
  if (lg === 'bundesliga' || lg === 'germanbundesliga') return 11;
  if (lg === 'ligue1' || lg === 'frenchligue1' || lg.includes('coupedefrance')) return 12;
  if (lg.includes('fkfpremier') || (lg.includes('premierleague') && ct === 'kenya')) return 13;
  if (lg.includes('eredivisie') || lg.includes('primeiraliga') || lg.includes('belgianproleague') || lg === 'laliga2' || lg.includes('segundadivision')) return 14;
  if (lg.includes('cafchampions') || lg.includes('cafconfederation') || lg.includes('superleague')) return 15;
  if (lg === 'nba' || lg.includes('euroleague') || lg.includes('atp') || lg.includes('ipl')) return 16;

  return boosted ? 40 : 100;
}

export function matchesSelectedLeague(
  matchLeague: string,
  selectedLeague: string | null | undefined,
  country?: string
): boolean {
  if (!selectedLeague) return true;
  const target = normalizeLeagueToken(selectedLeague);
  const actual = normalizeLeagueToken(matchLeague);
  const actualCountry = normalizeLeagueToken(country);

  if (!target) return true;
  if (actual === target) return true;

  if (target === 'premierleague') {
    return (
      actual === 'premierleague' ||
      actual === 'englishpremierleague' ||
      (actual.includes('premierleague') && (!actualCountry || actualCountry.includes('england')))
    );
  }

  if (target === 'eflchampionship' || target === 'championship') {
    return (
      actual === 'eflchampionship' ||
      actual === 'englishfootballleaguechampionship' ||
      actual === 'englishchampionship' ||
      (actual === 'championship' && (!actualCountry || actualCountry.includes('england')))
    );
  }

  if (target === 'eflleagueone' || target === 'leagueone') {
    return (
      actual === 'eflleagueone' ||
      actual === 'englishfootballleagueone' ||
      actual === 'englishleagueone' ||
      (actual === 'leagueone' && (!actualCountry || actualCountry.includes('england')))
    );
  }

  if (target === 'eflleaguetwo' || target === 'leaguetwo') {
    return (
      actual === 'eflleaguetwo' ||
      actual === 'englishfootballleaguetwo' ||
      actual === 'englishleaguetwo' ||
      (actual === 'leaguetwo' && (!actualCountry || actualCountry.includes('england')))
    );
  }

  if (target === 'nationalleague') {
    return (
      (actual === 'nationalleague' || actual === 'englishnationalleague') &&
      !actual.includes('north') &&
      !actual.includes('south')
    );
  }

  if (target === 'nationalleaguenorthsouth') {
    return (
      actual.includes('nationalleaguenorth') ||
      actual.includes('nationalleaguesouth') ||
      (actual.includes('nationalleague') && (actual.includes('north') || actual.includes('south')))
    );
  }

  if (target === 'laliga') {
    return (
      actual === 'laliga' ||
      actual === 'spanishlaliga' ||
      (actual.includes('laliga') && !actual.includes('2')) ||
      (actual.includes('primera') && actualCountry.includes('spain') && !actual.includes('rfef'))
    );
  }

  if (target === 'seriea') {
    return actual === 'seriea' || actual === 'italianseriea';
  }

  if (target === 'bundesliga') {
    return actual === 'bundesliga' || actual === 'germanbundesliga';
  }

  if (target === 'ligue1') {
    return actual === 'ligue1' || actual === 'frenchligue1';
  }

  if (target === 'uefa' || target === 'uefachampionsleague' || target === 'championsleague') {
    if (target === 'uefa') {
      return (
        actual.includes('uefa') ||
        actual.includes('championsleague') ||
        actual.includes('europaleague') ||
        actual.includes('conferenceleague')
      );
    }
    return actual.includes(target);
  }

  return actual.includes(target) || target.includes(actual);
}
