import assert from 'node:assert/strict';
import {
  buildSportScoreApiUrl,
  computeStandingsFromOpenFootball,
  getSportScoreQuotaStatus,
  OPENFOOTBALL_ATTRIBUTION,
  OPENFOOTBALL_LEAGUES,
  OpenFootballNormalizedMatch,
  resolveOpenFootballSeasonsForDate,
  SPORTSCORE_ATTRIBUTION,
} from '../serverOpenFootballAndSportScore';

let passed = 0;

function runTest(name: string, fn: () => void) {
  try {
    fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (err) {
    console.error(`FAIL: ${name}`);
    throw err;
  }
}

runTest('resolveOpenFootballSeasonsForDate maps cross-year and calendar-year leagues accurately', () => {
  assert.deepEqual(resolveOpenFootballSeasonsForDate('2026-12-24'), ['2026-27', '2026']);
  assert.deepEqual(resolveOpenFootballSeasonsForDate('2026-08-16'), ['2026-27', '2026']);
  assert.deepEqual(resolveOpenFootballSeasonsForDate('2026-03-14'), ['2025-26', '2026']);
  assert.deepEqual(resolveOpenFootballSeasonsForDate('2025-02-01'), ['2024-25', '2025']);
  assert.ok(OPENFOOTBALL_LEAGUES.some((l) => l.code === 'en.1' && l.league === 'Premier League'));
});

runTest('buildSportScoreApiUrl constructs safe URLs with encoded parameters', () => {
  const url = buildSportScoreApiUrl('/api/v1/fixtures', {
    sport: 'football',
    date: '2026-12-24',
    limit: 500,
  });
  const parsed = new URL(url);
  assert.equal(parsed.origin, 'https://sportscore.com');
  assert.equal(parsed.pathname, '/api/v1/fixtures');
  assert.equal(parsed.searchParams.get('sport'), 'football');
  assert.equal(parsed.searchParams.get('date'), '2026-12-24');
  assert.equal(parsed.searchParams.get('limit'), '500');
});

runTest('computeStandingsFromOpenFootball calculates points, goal difference, tie-breakers, and form', () => {
  const sampleMatches: OpenFootballNormalizedMatch[] = [
    {
      id: 'm1',
      season: '2025-26',
      leagueCode: 'en.1',
      league: 'Premier League',
      country: 'England',
      round: 'Matchday 1',
      date: '2025-08-16',
      homeTeam: 'Arsenal',
      awayTeam: 'Everton',
      startTimeMs: Date.parse('2025-08-16T14:00:00Z'),
      isFinished: true,
      homeScore: 2,
      awayScore: 0,
      popular: true,
    },
    {
      id: 'm2',
      season: '2025-26',
      leagueCode: 'en.1',
      league: 'Premier League',
      country: 'England',
      round: 'Matchday 1',
      date: '2025-08-16',
      homeTeam: 'Liverpool',
      awayTeam: 'Chelsea',
      startTimeMs: Date.parse('2025-08-16T16:30:00Z'),
      isFinished: true,
      homeScore: 1,
      awayScore: 1,
      popular: true,
    },
    {
      id: 'm3',
      season: '2025-26',
      leagueCode: 'en.1',
      league: 'Premier League',
      country: 'England',
      round: 'Matchday 2',
      date: '2025-08-23',
      homeTeam: 'Chelsea',
      awayTeam: 'Arsenal',
      startTimeMs: Date.parse('2025-08-23T16:30:00Z'),
      isFinished: true,
      homeScore: 1,
      awayScore: 2,
      popular: true,
    },
    {
      id: 'm4-unplayed',
      season: '2025-26',
      leagueCode: 'en.1',
      league: 'Premier League',
      country: 'England',
      round: 'Matchday 3',
      date: '2025-08-30',
      homeTeam: 'Everton',
      awayTeam: 'Liverpool',
      startTimeMs: Date.parse('2025-08-30T14:00:00Z'),
      isFinished: false,
      popular: true,
    },
  ];

  const rows = computeStandingsFromOpenFootball(sampleMatches);
  assert.equal(rows.length, 4);

  assert.equal(rows[0].team, 'Arsenal');
  assert.equal(rows[0].position, 1);
  assert.equal(rows[0].played, 2);
  assert.equal(rows[0].won, 2);
  assert.equal(rows[0].points, 6);
  assert.equal(rows[0].gd, '+3');
  assert.deepEqual(rows[0].form, ['W', 'W']);

  assert.equal(rows[1].team, 'Liverpool');
  assert.equal(rows[1].points, 1);
  assert.equal(rows[1].gd, '0');

  assert.equal(rows[2].team, 'Chelsea');
  assert.equal(rows[2].points, 1);
  assert.equal(rows[2].gd, '-1');
  assert.deepEqual(rows[2].form, ['L', 'D']);

  assert.equal(rows[3].team, 'Everton');
  assert.equal(rows[3].points, 0);
  assert.equal(rows[3].gd, '-2');
});

runTest('Attribution metadata and rolling 24h SportScore quota status are properly structured', () => {
  assert.equal(SPORTSCORE_ATTRIBUTION.provider, 'SportScore');
  assert.equal(SPORTSCORE_ATTRIBUTION.url, 'https://sportscore.com');
  assert.equal(SPORTSCORE_ATTRIBUTION.dailyIpLimit, 10000);

  assert.equal(OPENFOOTBALL_ATTRIBUTION.provider, 'OpenFootball');
  assert.equal(OPENFOOTBALL_ATTRIBUTION.url, 'https://github.com/openfootball/football.json');

  const quota = getSportScoreQuotaStatus();
  assert.equal(quota.estimatedLimit24h, 10000);
  assert.ok(quota.softBudget24h < quota.estimatedLimit24h);
  assert.ok(quota.remaining24h >= 0 && quota.remaining24h <= quota.softBudget24h);
});

console.log(`All ${passed} sportscore-openfootball tests passed.`);
