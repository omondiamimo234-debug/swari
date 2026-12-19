import { MatchItem, OddsOption } from '../types/sportsbook';

export interface ExpandedMarketSection {
  id: string;
  title: string;
  tab: 'main' | 'goals' | 'halves' | 'handicaps';
  columns: 2 | 3;
  options: OddsOption[];
}

function clamp(n: number): number {
  return Math.max(1.03, Math.min(45, Number(n.toFixed(2))));
}

export function buildAllMatchMarkets(match: MatchItem): ExpandedMarketSection[] {
  const o1 = match.markets['1X2'][0]?.odds ?? 2.1;
  const ox = match.markets['1X2'][1]?.odds ?? 3.3;
  const o2 = match.markets['1X2'][2]?.odds ?? 3.4;
  const ov25 = match.markets.OU25[0]?.odds ?? 1.85;
  const un25 = match.markets.OU25[1]?.odds ?? 1.9;
  const id = match.id;

  if (match.sport === 'basketball') {
    return [
      {
        id: 'dnb',
        title: 'Match Winner (Incl. OT)',
        tab: 'main',
        columns: 2,
        options: [
          { id: `${id}-ml-1`, label: `${match.homeTeam} ML`, shortLabel: 'Home ML', odds: clamp(o1 * 0.96), market: 'Moneyline' },
          { id: `${id}-ml-2`, label: `${match.awayTeam} ML`, shortLabel: 'Away ML', odds: clamp(o2 * 0.96), market: 'Moneyline' },
        ],
      },
      {
        id: 'hcp',
        title: 'Point Spread Handicap',
        tab: 'handicaps',
        columns: 2,
        options: [
          { id: `${id}-sp-h35`, label: `${match.homeTeam} -3.5`, shortLabel: 'Home -3.5', odds: clamp(o1 * 1.12), market: 'Spread' },
          { id: `${id}-sp-a35`, label: `${match.awayTeam} +3.5`, shortLabel: 'Away +3.5', odds: clamp(o2 * 0.82), market: 'Spread' },
          { id: `${id}-sp-h65`, label: `${match.homeTeam} -6.5`, shortLabel: 'Home -6.5', odds: clamp(o1 * 1.38), market: 'Spread' },
          { id: `${id}-sp-a65`, label: `${match.awayTeam} +6.5`, shortLabel: 'Away +6.5', odds: clamp(o2 * 0.68), market: 'Spread' },
        ],
      },
      {
        id: 'totals',
        title: 'Total Points Over / Under',
        tab: 'goals',
        columns: 2,
        options: [
          { id: `${id}-tp-o205`, label: 'Over 205.5 Pts', shortLabel: 'Ov 205.5', odds: clamp(ov25 * 0.92), market: 'Total Pts' },
          { id: `${id}-tp-u205`, label: 'Under 205.5 Pts', shortLabel: 'Un 205.5', odds: clamp(un25 * 1.05), market: 'Total Pts' },
          { id: `${id}-tp-o215`, label: 'Over 215.5 Pts', shortLabel: 'Ov 215.5', odds: ov25, market: 'Total Pts' },
          { id: `${id}-tp-u215`, label: 'Under 215.5 Pts', shortLabel: 'Un 215.5', odds: un25, market: 'Total Pts' },
          { id: `${id}-tp-o225`, label: 'Over 225.5 Pts', shortLabel: 'Ov 225.5', odds: clamp(ov25 * 1.24), market: 'Total Pts' },
          { id: `${id}-tp-u225`, label: 'Under 225.5 Pts', shortLabel: 'Un 225.5', odds: clamp(un25 * 0.8), market: 'Total Pts' },
        ],
      },
      {
        id: 'q1',
        title: '1st Quarter Winner',
        tab: 'halves',
        columns: 3,
        options: [
          { id: `${id}-q1-1`, label: 'Q1 Home', shortLabel: 'Q1 1', odds: clamp(o1 * 1.08), market: '1st Quarter' },
          { id: `${id}-q1-x`, label: 'Q1 Draw', shortLabel: 'Q1 X', odds: 9.5, market: '1st Quarter' },
          { id: `${id}-q1-2`, label: 'Q1 Away', shortLabel: 'Q1 2', odds: clamp(o2 * 1.05), market: '1st Quarter' },
        ],
      },
      {
        id: 'oe',
        title: 'Total Points Odd / Even',
        tab: 'handicaps',
        columns: 2,
        options: [
          { id: `${id}-oe-o`, label: 'Total Odd', shortLabel: 'Odd', odds: 1.9, market: 'Odd/Even' },
          { id: `${id}-oe-e`, label: 'Total Even', shortLabel: 'Even', odds: 1.9, market: 'Odd/Even' },
        ],
      },
    ];
  }

  if (match.sport === 'tennis' || match.sport === 'cricket') {
    const unit = match.sport === 'tennis' ? 'Games' : 'Runs';
    return [
      {
        id: 'winner',
        title: 'Head to Head Winner',
        tab: 'main',
        columns: 2,
        options: [
          { id: `${id}-h2h-1`, label: `${match.homeTeam} Win`, shortLabel: '1', odds: o1, market: 'Winner' },
          { id: `${id}-h2h-2`, label: `${match.awayTeam} Win`, shortLabel: '2', odds: o2, market: 'Winner' },
        ],
      },
      {
        id: 'totals',
        title: `Total ${unit} Over / Under`,
        tab: 'goals',
        columns: 2,
        options: [
          { id: `${id}-tu-o1`, label: `Over Line 1`, shortLabel: 'Over Low', odds: clamp(ov25 * 0.88), market: `Total ${unit}` },
          { id: `${id}-tu-u1`, label: `Under Line 1`, shortLabel: 'Under Low', odds: clamp(un25 * 1.08), market: `Total ${unit}` },
          { id: `${id}-tu-o2`, label: `Over Main Line`, shortLabel: 'Over Main', odds: ov25, market: `Total ${unit}` },
          { id: `${id}-tu-u2`, label: `Under Main Line`, shortLabel: 'Under Main', odds: un25, market: `Total ${unit}` },
        ],
      },
      {
        id: 's1',
        title: match.sport === 'tennis' ? '1st Set Winner' : 'Highest Opening Partnership',
        tab: 'halves',
        columns: 2,
        options: [
          { id: `${id}-s1-1`, label: `${match.homeTeam}`, shortLabel: 'Home', odds: clamp(o1 * 1.05), market: 'Period 1' },
          { id: `${id}-s1-2`, label: `${match.awayTeam}`, shortLabel: 'Away', odds: clamp(o2 * 1.04), market: 'Period 1' },
        ],
      },
      {
        id: 'hcp',
        title: `${unit} Handicap`,
        tab: 'handicaps',
        columns: 2,
        options: [
          { id: `${id}-hc-1`, label: `${match.homeTeam} -1.5`, shortLabel: 'Home -1.5', odds: clamp(o1 * 1.28), market: 'Handicap' },
          { id: `${id}-hc-2`, label: `${match.awayTeam} +1.5`, shortLabel: 'Away +1.5', odds: clamp(o2 * 0.78), market: 'Handicap' },
        ],
      },
    ];
  }

  // Full Football Market Suite
  const p1 = 1 / o1;
  const p2 = 1 / o2;
  const dnb1 = clamp((p1 + p2) / p1 * 0.96);
  const dnb2 = clamp((p1 + p2) / p2 * 0.96);

  return [
    {
      id: 'dc',
      title: 'Double Chance',
      tab: 'main',
      columns: 3,
      options: match.markets.DC,
    },
    {
      id: 'dnb',
      title: 'Draw No Bet',
      tab: 'main',
      columns: 2,
      options: [
        { id: `${id}-dnb-1`, label: `${match.homeTeam} (DNB)`, shortLabel: 'Home DNB', odds: dnb1, market: 'Draw No Bet' },
        { id: `${id}-dnb-2`, label: `${match.awayTeam} (DNB)`, shortLabel: 'Away DNB', odds: dnb2, market: 'Draw No Bet' },
      ],
    },
    {
      id: 'btts',
      title: 'Both Teams To Score',
      tab: 'main',
      columns: 2,
      options: match.markets.BTTS,
    },
    {
      id: 'totals',
      title: 'Total Match Goals (Over / Under)',
      tab: 'goals',
      columns: 2,
      options: [
        { id: `${id}-o05`, label: 'Over 0.5 Goals', shortLabel: 'Ov 0.5', odds: clamp(ov25 * 0.58), market: 'Total Goals' },
        { id: `${id}-u05`, label: 'Under 0.5 Goals', shortLabel: 'Un 0.5', odds: clamp(un25 * 4.8), market: 'Total Goals' },
        { id: `${id}-o15`, label: 'Over 1.5 Goals', shortLabel: 'Ov 1.5', odds: clamp(ov25 * 0.72), market: 'Total Goals' },
        { id: `${id}-u15`, label: 'Under 1.5 Goals', shortLabel: 'Un 1.5', odds: clamp(un25 * 1.78), market: 'Total Goals' },
        ...match.markets.OU25,
        { id: `${id}-o35`, label: 'Over 3.5 Goals', shortLabel: 'Ov 3.5', odds: clamp(ov25 * 1.72), market: 'Total Goals' },
        { id: `${id}-u35`, label: 'Under 3.5 Goals', shortLabel: 'Un 3.5', odds: clamp(un25 * 0.68), market: 'Total Goals' },
        { id: `${id}-o45`, label: 'Over 4.5 Goals', shortLabel: 'Ov 4.5', odds: clamp(ov25 * 3.1), market: 'Total Goals' },
        { id: `${id}-u45`, label: 'Under 4.5 Goals', shortLabel: 'Un 4.5', odds: clamp(un25 * 0.58), market: 'Total Goals' },
      ],
    },
    {
      id: 'team-goals',
      title: 'Home & Away Team Goals',
      tab: 'goals',
      columns: 2,
      options: [
        { id: `${id}-hg-o05`, label: `${match.homeTeam} Ov 0.5`, shortLabel: 'Home Ov 0.5', odds: clamp(1.16 + o1 * 0.08), market: 'Home Goals' },
        { id: `${id}-hg-u05`, label: `${match.homeTeam} Un 0.5`, shortLabel: 'Home Un 0.5', odds: clamp(3.4 + (3.5 - Math.min(3, o1)) * 0.4), market: 'Home Goals' },
        { id: `${id}-hg-o15`, label: `${match.homeTeam} Ov 1.5`, shortLabel: 'Home Ov 1.5', odds: clamp(o1 * 0.98), market: 'Home Goals' },
        { id: `${id}-hg-u15`, label: `${match.homeTeam} Un 1.5`, shortLabel: 'Home Un 1.5', odds: clamp(1.65 + (o1 > 2 ? 0.15 : 0)), market: 'Home Goals' },
        { id: `${id}-ag-o05`, label: `${match.awayTeam} Ov 0.5`, shortLabel: 'Away Ov 0.5', odds: clamp(1.22 + o2 * 0.08), market: 'Away Goals' },
        { id: `${id}-ag-u05`, label: `${match.awayTeam} Un 0.5`, shortLabel: 'Away Un 0.5', odds: clamp(2.9 + (3.5 - Math.min(3, o2)) * 0.35), market: 'Away Goals' },
        { id: `${id}-ag-o15`, label: `${match.awayTeam} Ov 1.5`, shortLabel: 'Away Ov 1.5', odds: clamp(o2 * 0.96), market: 'Away Goals' },
        { id: `${id}-ag-u15`, label: `${match.awayTeam} Un 1.5`, shortLabel: 'Away Un 1.5', odds: clamp(1.55 + (o2 > 2.2 ? 0.12 : 0)), market: 'Away Goals' },
      ],
    },
    {
      id: 'ht1x2',
      title: '1st Half 1X2 & Total Goals',
      tab: 'halves',
      columns: 3,
      options: [
        { id: `${id}-ht1`, label: '1st Half Home (1)', shortLabel: 'HT 1', odds: clamp(o1 * 1.24), market: '1st Half 1X2' },
        { id: `${id}-htx`, label: '1st Half Draw (X)', shortLabel: 'HT X', odds: clamp(ox * 0.64), market: '1st Half 1X2' },
        { id: `${id}-ht2`, label: '1st Half Away (2)', shortLabel: 'HT 2', odds: clamp(o2 * 1.22), market: '1st Half 1X2' },
        { id: `${id}-hto05`, label: '1st Half Ov 0.5', shortLabel: 'HT Ov 0.5', odds: clamp(ov25 * 0.74), market: '1st Half Goals' },
        { id: `${id}-htu05`, label: '1st Half Un 0.5', shortLabel: 'HT Un 0.5', odds: clamp(un25 * 1.48), market: '1st Half Goals' },
        { id: `${id}-hto15`, label: '1st Half Ov 1.5', shortLabel: 'HT Ov 1.5', odds: clamp(ov25 * 1.45), market: '1st Half Goals' },
      ],
    },
    {
      id: 'htft',
      title: 'Halftime / Fulltime',
      tab: 'halves',
      columns: 3,
      options: [
        { id: `${id}-htft-11`, label: 'HT/FT 1/1', shortLabel: '1 / 1', odds: clamp(o1 * 1.58), market: 'HT/FT' },
        { id: `${id}-htft-x1`, label: 'HT/FT X/1', shortLabel: 'X / 1', odds: clamp(o1 * 2.45), market: 'HT/FT' },
        { id: `${id}-htft-21`, label: 'HT/FT 2/1', shortLabel: '2 / 1', odds: clamp(o1 * 9.5), market: 'HT/FT' },
        { id: `${id}-htft-1x`, label: 'HT/FT 1/X', shortLabel: '1 / X', odds: clamp(ox * 4.2), market: 'HT/FT' },
        { id: `${id}-htft-xx`, label: 'HT/FT X/X', shortLabel: 'X / X', odds: clamp(ox * 1.55), market: 'HT/FT' },
        { id: `${id}-htft-2x`, label: 'HT/FT 2/X', shortLabel: '2 / X', odds: clamp(ox * 4.4), market: 'HT/FT' },
        { id: `${id}-htft-12`, label: 'HT/FT 1/2', shortLabel: '1 / 2', odds: clamp(o2 * 9.8), market: 'HT/FT' },
        { id: `${id}-htft-x2`, label: 'HT/FT X/2', shortLabel: 'X / 2', odds: clamp(o2 * 2.4), market: 'HT/FT' },
        { id: `${id}-htft-22`, label: 'HT/FT 2/2', shortLabel: '2 / 2', odds: clamp(o2 * 1.6), market: 'HT/FT' },
      ],
    },
    {
      id: 'cs',
      title: 'Correct Score',
      tab: 'halves',
      columns: 3,
      options: [
        { id: `${id}-cs-10`, label: 'Exact Score 1-0', shortLabel: '1 - 0', odds: clamp(o1 * 3.4), market: 'Correct Score' },
        { id: `${id}-cs-20`, label: 'Exact Score 2-0', shortLabel: '2 - 0', odds: clamp(o1 * 4.6), market: 'Correct Score' },
        { id: `${id}-cs-21`, label: 'Exact Score 2-1', shortLabel: '2 - 1', odds: clamp(o1 * 4.2), market: 'Correct Score' },
        { id: `${id}-cs-00`, label: 'Exact Score 0-0', shortLabel: '0 - 0', odds: clamp(ox * 2.8), market: 'Correct Score' },
        { id: `${id}-cs-11`, label: 'Exact Score 1-1', shortLabel: '1 - 1', odds: clamp(ox * 1.95), market: 'Correct Score' },
        { id: `${id}-cs-22`, label: 'Exact Score 2-2', shortLabel: '2 - 2', odds: clamp(ox * 4.1), market: 'Correct Score' },
        { id: `${id}-cs-01`, label: 'Exact Score 0-1', shortLabel: '0 - 1', odds: clamp(o2 * 3.4), market: 'Correct Score' },
        { id: `${id}-cs-02`, label: 'Exact Score 0-2', shortLabel: '0 - 2', odds: clamp(o2 * 4.8), market: 'Correct Score' },
        { id: `${id}-cs-12`, label: 'Exact Score 1-2', shortLabel: '1 - 2', odds: clamp(o2 * 4.2), market: 'Correct Score' },
      ],
    },
    {
      id: 'hcp',
      title: 'Asian Handicap',
      tab: 'handicaps',
      columns: 2,
      options: [
        { id: `${id}-ah-h05`, label: `${match.homeTeam} -0.5`, shortLabel: 'Home -0.5', odds: o1, market: 'Handicap' },
        { id: `${id}-ah-a05`, label: `${match.awayTeam} +0.5`, shortLabel: 'Away +0.5', odds: match.markets.DC[2]?.odds ?? 1.65, market: 'Handicap' },
        { id: `${id}-ah-h15`, label: `${match.homeTeam} -1.5`, shortLabel: 'Home -1.5', odds: clamp(o1 * 1.72), market: 'Handicap' },
        { id: `${id}-ah-a15`, label: `${match.awayTeam} +1.5`, shortLabel: 'Away +1.5', odds: clamp(1.24 + (o2 > 3 ? 0.14 : 0)), market: 'Handicap' },
      ],
    },
    {
      id: 'odd-even',
      title: 'Goals Odd / Even & 1X2 + GG',
      tab: 'handicaps',
      columns: 2,
      options: [
        { id: `${id}-oe-odd`, label: 'Total Goals Odd', shortLabel: 'Odd', odds: 1.92, market: 'Odd/Even' },
        { id: `${id}-oe-even`, label: 'Total Goals Even', shortLabel: 'Even', odds: 1.88, market: 'Odd/Even' },
        { id: `${id}-c-1gg`, label: 'Home Win & GG', shortLabel: '1 & GG', odds: clamp(o1 * 1.85), market: 'Combo' },
        { id: `${id}-c-2gg`, label: 'Away Win & GG', shortLabel: '2 & GG', odds: clamp(o2 * 1.88), market: 'Combo' },
      ],
    },
  ];
}

export function countAllExtraMarkets(match: MatchItem): number {
  return buildAllMatchMarkets(match).reduce((sum, sec) => sum + sec.options.length, 0);
}
