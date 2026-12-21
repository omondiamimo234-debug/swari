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
        id: 'wm-bball',
        title: 'Winning Margin Band',
        tab: 'main',
        columns: 2,
        options: [
          { id: `${id}-wm-h15`, label: `${match.homeTeam} by 1-5 Pts`, shortLabel: 'Home 1-5', odds: clamp(o1 * 2.15), market: 'Winning Margin' },
          { id: `${id}-wm-a15`, label: `${match.awayTeam} by 1-5 Pts`, shortLabel: 'Away 1-5', odds: clamp(o2 * 2.15), market: 'Winning Margin' },
          { id: `${id}-wm-h610`, label: `${match.homeTeam} by 6-10 Pts`, shortLabel: 'Home 6-10', odds: clamp(o1 * 2.45), market: 'Winning Margin' },
          { id: `${id}-wm-a610`, label: `${match.awayTeam} by 6-10 Pts`, shortLabel: 'Away 6-10', odds: clamp(o2 * 2.45), market: 'Winning Margin' },
          { id: `${id}-wm-h11`, label: `${match.homeTeam} by 11+ Pts`, shortLabel: 'Home 11+', odds: clamp(o1 * 1.95), market: 'Winning Margin' },
          { id: `${id}-wm-a11`, label: `${match.awayTeam} by 11+ Pts`, shortLabel: 'Away 11+', odds: clamp(o2 * 2.05), market: 'Winning Margin' },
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
          { id: `${id}-sp-h95`, label: `${match.homeTeam} -9.5`, shortLabel: 'Home -9.5', odds: clamp(o1 * 1.72), market: 'Spread' },
          { id: `${id}-sp-a95`, label: `${match.awayTeam} +9.5`, shortLabel: 'Away +9.5', odds: clamp(o2 * 0.56), market: 'Spread' },
        ],
      },
      {
        id: 'totals',
        title: 'Total Points Over / Under',
        tab: 'goals',
        columns: 2,
        options: [
          { id: `${id}-tp-o195`, label: 'Over 195.5 Pts', shortLabel: 'Ov 195.5', odds: clamp(ov25 * 0.78), market: 'Total Pts' },
          { id: `${id}-tp-u195`, label: 'Under 195.5 Pts', shortLabel: 'Un 195.5', odds: clamp(un25 * 1.25), market: 'Total Pts' },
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
        title: '1st Half & Quarter Winners',
        tab: 'halves',
        columns: 3,
        options: [
          { id: `${id}-q1-1`, label: 'Q1 Home', shortLabel: 'Q1 1', odds: clamp(o1 * 1.08), market: '1st Quarter' },
          { id: `${id}-q1-x`, label: 'Q1 Draw', shortLabel: 'Q1 X', odds: 9.5, market: '1st Quarter' },
          { id: `${id}-q1-2`, label: 'Q1 Away', shortLabel: 'Q1 2', odds: clamp(o2 * 1.05), market: '1st Quarter' },
          { id: `${id}-h1-1`, label: '1st Half Home', shortLabel: '1H 1', odds: clamp(o1 * 1.02), market: '1st Half' },
          { id: `${id}-h1-x`, label: '1st Half Draw', shortLabel: '1H X', odds: 12.5, market: '1st Half' },
          { id: `${id}-h1-2`, label: '1st Half Away', shortLabel: '1H 2', odds: clamp(o2 * 1.02), market: '1st Half' },
        ],
      },
      {
        id: 'race-bball',
        title: 'Race to 20 / 40 Pts & Odd/Even',
        tab: 'handicaps',
        columns: 2,
        options: [
          { id: `${id}-r20-1`, label: `${match.homeTeam} First to 20`, shortLabel: 'Home R20', odds: clamp(o1 * 0.96), market: 'Race to Pts' },
          { id: `${id}-r20-2`, label: `${match.awayTeam} First to 20`, shortLabel: 'Away R20', odds: clamp(o2 * 0.96), market: 'Race to Pts' },
          { id: `${id}-ot-y`, label: 'Overtime Yes', shortLabel: 'OT Yes', odds: 10.5, market: 'Overtime' },
          { id: `${id}-ot-n`, label: 'Overtime No', shortLabel: 'OT No', odds: 1.06, market: 'Overtime' },
          { id: `${id}-oe-o`, label: 'Total Odd', shortLabel: 'Odd', odds: 1.9, market: 'Odd/Even' },
          { id: `${id}-oe-e`, label: 'Total Even', shortLabel: 'Even', odds: 1.9, market: 'Odd/Even' },
        ],
      },
    ];
  }

  if (match.sport === 'hockey' || match.sport === 'rugby' || match.sport === 'american_football' || match.sport === 'baseball') {
    const unit =
      match.sport === 'baseball'
        ? 'Runs'
        : match.sport === 'hockey'
        ? 'Goals'
        : 'Points';
    const mainLine =
      match.sport === 'hockey'
        ? '5.5'
        : match.sport === 'baseball'
        ? '8.5'
        : match.sport === 'american_football'
        ? '44.5'
        : '42.5';
    return [
      {
        id: 'winner',
        title: 'Moneyline / Match Winner',
        tab: 'main',
        columns: 2,
        options: [
          { id: `${id}-ml-1`, label: `${match.homeTeam} Win`, shortLabel: 'Home', odds: clamp(o1 * 0.95), market: 'Winner' },
          { id: `${id}-ml-2`, label: `${match.awayTeam} Win`, shortLabel: 'Away', odds: clamp(o2 * 0.95), market: 'Winner' },
        ],
      },
      {
        id: 'totals',
        title: `Total ${unit} Over / Under`,
        tab: 'goals',
        columns: 2,
        options: [
          { id: `${id}-tl-o1`, label: `Over ${Number(mainLine) - 1} ${unit}`, shortLabel: `Ov ${Number(mainLine) - 1}`, odds: clamp(ov25 * 0.8), market: `Total ${unit}` },
          { id: `${id}-tl-u1`, label: `Under ${Number(mainLine) - 1} ${unit}`, shortLabel: `Un ${Number(mainLine) - 1}`, odds: clamp(un25 * 1.24), market: `Total ${unit}` },
          { id: `${id}-tl-o2`, label: `Over ${mainLine} ${unit}`, shortLabel: `Ov ${mainLine}`, odds: ov25, market: `Total ${unit}` },
          { id: `${id}-tl-u2`, label: `Under ${mainLine} ${unit}`, shortLabel: `Un ${mainLine}`, odds: un25, market: `Total ${unit}` },
          { id: `${id}-tl-o3`, label: `Over ${Number(mainLine) + 1} ${unit}`, shortLabel: `Ov ${Number(mainLine) + 1}`, odds: clamp(ov25 * 1.32), market: `Total ${unit}` },
          { id: `${id}-tl-u3`, label: `Under ${Number(mainLine) + 1} ${unit}`, shortLabel: `Un ${Number(mainLine) + 1}`, odds: clamp(un25 * 0.74), market: `Total ${unit}` },
        ],
      },
      {
        id: 'hcp',
        title: `${unit} Handicap Spread`,
        tab: 'handicaps',
        columns: 2,
        options: [
          { id: `${id}-hc-h15`, label: `${match.homeTeam} -1.5`, shortLabel: 'Home -1.5', odds: clamp(o1 * 1.38), market: 'Handicap' },
          { id: `${id}-hc-a15`, label: `${match.awayTeam} +1.5`, shortLabel: 'Away +1.5', odds: clamp(o2 * 0.72), market: 'Handicap' },
          { id: `${id}-hc-h25`, label: `${match.homeTeam} -2.5`, shortLabel: 'Home -2.5', odds: clamp(o1 * 1.85), market: 'Handicap' },
          { id: `${id}-hc-a25`, label: `${match.awayTeam} +2.5`, shortLabel: 'Away +2.5', odds: clamp(o2 * 0.58), market: 'Handicap' },
        ],
      },
      {
        id: 'p1',
        title: '1st Period / Half Winner',
        tab: 'halves',
        columns: 3,
        options: [
          { id: `${id}-p1-1`, label: 'Period 1 Home', shortLabel: 'P1 1', odds: clamp(o1 * 1.18), market: 'Period 1' },
          { id: `${id}-p1-x`, label: 'Period 1 Draw', shortLabel: 'P1 X', odds: 3.15, market: 'Period 1' },
          { id: `${id}-p1-2`, label: 'Period 1 Away', shortLabel: 'P1 2', odds: clamp(o2 * 1.18), market: 'Period 1' },
        ],
      },
      {
        id: 'specials-oth',
        title: 'Odd / Even & Specials',
        tab: 'handicaps',
        columns: 2,
        options: [
          { id: `${id}-oe-o`, label: `Total ${unit} Odd`, shortLabel: 'Odd', odds: 1.9, market: 'Odd/Even' },
          { id: `${id}-oe-e`, label: `Total ${unit} Even`, shortLabel: 'Even', odds: 1.9, market: 'Odd/Even' },
          { id: `${id}-fscore-1`, label: `${match.homeTeam} Scores First`, shortLabel: 'Home 1st', odds: clamp(o1 * 0.94), market: 'First Score' },
          { id: `${id}-fscore-2`, label: `${match.awayTeam} Scores First`, shortLabel: 'Away 1st', odds: clamp(o2 * 0.94), market: 'First Score' },
        ],
      },
    ];
  }

  if (match.sport === 'tennis' || match.sport === 'cricket' || match.sport === 'volleyball' || match.sport === 'mma') {
    const unit =
      match.sport === 'tennis'
        ? 'Games'
        : match.sport === 'cricket'
        ? 'Runs'
        : match.sport === 'volleyball'
        ? 'Sets'
        : 'Rounds';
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
          { id: `${id}-tu-o1`, label: `Over Line Low`, shortLabel: 'Over Low', odds: clamp(ov25 * 0.85), market: `Total ${unit}` },
          { id: `${id}-tu-u1`, label: `Under Line Low`, shortLabel: 'Under Low', odds: clamp(un25 * 1.12), market: `Total ${unit}` },
          { id: `${id}-tu-o2`, label: `Over Main Line`, shortLabel: 'Over Main', odds: ov25, market: `Total ${unit}` },
          { id: `${id}-tu-u2`, label: `Under Main Line`, shortLabel: 'Under Main', odds: un25, market: `Total ${unit}` },
          { id: `${id}-tu-o3`, label: `Over High Line`, shortLabel: 'Over High', odds: clamp(ov25 * 1.38), market: `Total ${unit}` },
          { id: `${id}-tu-u3`, label: `Under High Line`, shortLabel: 'Under High', odds: clamp(un25 * 0.72), market: `Total ${unit}` },
        ],
      },
      {
        id: 's1',
        title:
          match.sport === 'tennis'
            ? '1st Set Winner'
            : match.sport === 'cricket'
            ? 'Highest Opening Partnership'
            : match.sport === 'mma'
            ? 'Method of Victory'
            : '1st Set Winner',
        tab: 'halves',
        columns: 2,
        options:
          match.sport === 'mma'
            ? [
                { id: `${id}-mv-ko`, label: 'KO / TKO / DQ', shortLabel: 'KO / TKO', odds: 2.1, market: 'Method' },
                { id: `${id}-mv-sub`, label: 'Submission', shortLabel: 'Submission', odds: 3.65, market: 'Method' },
                { id: `${id}-mv-dec`, label: 'Points / Decision', shortLabel: 'Decision', odds: 2.35, market: 'Method' },
                { id: `${id}-mv-dg`, label: 'Fight Goes Distance', shortLabel: 'Distance', odds: 2.25, market: 'Distance' },
              ]
            : [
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

  // =========================================================================
  // FULL SWARIBET FOOTBALL PRO SUITE (125+ Selectable Betting Markets)
  // =========================================================================
  const p1 = 1 / o1;
  const p2 = 1 / o2;
  const dnb1 = clamp(((p1 + p2) / p1) * 0.96);
  const dnb2 = clamp(((p1 + p2) / p2) * 0.96);

  // Anchor corners line to real live corners when available so in-play markets stay realistic
  const liveCornersBase = typeof match.liveCorners === 'number' && match.liveCorners > 0 ? match.liveCorners : 0;
  const cornerMain = Math.max(8.5, Math.floor(liveCornersBase + 4.5) + 0.5);
  const liveCardsBase =
    (typeof match.liveYellows === 'number' ? match.liveYellows : 0) +
    (typeof match.liveReds === 'number' ? match.liveReds * 2 : 0);
  const cardMain = Math.max(3.5, Math.floor(liveCardsBase + 2.5) + 0.5);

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
      title: 'Both Teams To Score (GG / NG)',
      tab: 'main',
      columns: 2,
      options: match.markets.BTTS,
    },
    {
      id: 'next-goal',
      title: match.isLive ? 'Next Team To Score' : 'First Team To Score',
      tab: 'main',
      columns: 3,
      options: [
        { id: `${id}-ng-1`, label: `${match.homeTeam}`, shortLabel: 'Home', odds: clamp(o1 * 0.88), market: 'Next Goal' },
        { id: `${id}-ng-0`, label: 'No Further Goal', shortLabel: 'None', odds: clamp(ox * 2.15), market: 'Next Goal' },
        { id: `${id}-ng-2`, label: `${match.awayTeam}`, shortLabel: 'Away', odds: clamp(o2 * 0.88), market: 'Next Goal' },
      ],
    },
    {
      id: 'win-margin',
      title: 'Winning Margin',
      tab: 'main',
      columns: 2,
      options: [
        { id: `${id}-wm-h1`, label: `${match.homeTeam} by 1 Goal`, shortLabel: 'Home +1', odds: clamp(o1 * 1.95), market: 'Winning Margin' },
        { id: `${id}-wm-a1`, label: `${match.awayTeam} by 1 Goal`, shortLabel: 'Away +1', odds: clamp(o2 * 1.95), market: 'Winning Margin' },
        { id: `${id}-wm-h2`, label: `${match.homeTeam} by 2 Goals`, shortLabel: 'Home +2', odds: clamp(o1 * 3.1), market: 'Winning Margin' },
        { id: `${id}-wm-a2`, label: `${match.awayTeam} by 2 Goals`, shortLabel: 'Away +2', odds: clamp(o2 * 3.25), market: 'Winning Margin' },
        { id: `${id}-wm-h3`, label: `${match.homeTeam} by 3+ Goals`, shortLabel: 'Home 3+', odds: clamp(o1 * 4.4), market: 'Winning Margin' },
        { id: `${id}-wm-a3`, label: `${match.awayTeam} by 3+ Goals`, shortLabel: 'Away 3+', odds: clamp(o2 * 4.8), market: 'Winning Margin' },
        { id: `${id}-wm-sd`, label: 'Score Draw (1-1, 2-2...)', shortLabel: 'Score Draw', odds: clamp(ox * 1.28), market: 'Winning Margin' },
        { id: `${id}-wm-00`, label: 'Goalless Draw (0-0)', shortLabel: '0-0 Draw', odds: clamp(ox * 2.85), market: 'Winning Margin' },
      ],
    },
    {
      id: 'wtn-cs',
      title: 'Win To Nil & Clean Sheet',
      tab: 'main',
      columns: 2,
      options: [
        { id: `${id}-wtn-1`, label: `${match.homeTeam} Win To Nil`, shortLabel: 'Home WTN', odds: clamp(o1 * 1.85), market: 'Win to Nil' },
        { id: `${id}-wtn-2`, label: `${match.awayTeam} Win To Nil`, shortLabel: 'Away WTN', odds: clamp(o2 * 1.95), market: 'Win to Nil' },
        { id: `${id}-cs-hy`, label: `${match.homeTeam} Clean Sheet Yes`, shortLabel: 'Home CS Yes', odds: clamp(2.25 + (o1 - 1.5) * 0.45), market: 'Clean Sheet' },
        { id: `${id}-cs-hn`, label: `${match.homeTeam} Clean Sheet No`, shortLabel: 'Home CS No', odds: clamp(1.38 + (o2 > 3 ? 0.14 : 0)), market: 'Clean Sheet' },
        { id: `${id}-cs-ay`, label: `${match.awayTeam} Clean Sheet Yes`, shortLabel: 'Away CS Yes', odds: clamp(2.45 + (o2 - 1.5) * 0.42), market: 'Clean Sheet' },
        { id: `${id}-cs-an`, label: `${match.awayTeam} Clean Sheet No`, shortLabel: 'Away CS No', odds: clamp(1.32 + (o1 > 3 ? 0.14 : 0)), market: 'Clean Sheet' },
      ],
    },
    {
      id: 'combos-pro',
      title: 'Combo Specials (1X2 + Goals / GG)',
      tab: 'main',
      columns: 2,
      options: [
        { id: `${id}-c-1gg`, label: 'Home Win & GG', shortLabel: '1 & GG', odds: clamp(o1 * 1.85), market: 'Combo' },
        { id: `${id}-c-2gg`, label: 'Away Win & GG', shortLabel: '2 & GG', odds: clamp(o2 * 1.88), market: 'Combo' },
        { id: `${id}-c-xgg`, label: 'Draw & GG', shortLabel: 'X & GG', odds: clamp(ox * 1.32), market: 'Combo' },
        { id: `${id}-c-1o25`, label: 'Home Win & Ov 2.5', shortLabel: '1 & Ov 2.5', odds: clamp(o1 * 1.48), market: 'Combo' },
        { id: `${id}-c-2o25`, label: 'Away Win & Ov 2.5', shortLabel: '2 & Ov 2.5', odds: clamp(o2 * 1.52), market: 'Combo' },
        { id: `${id}-c-1u35`, label: 'Home Win & Un 3.5', shortLabel: '1 & Un 3.5', odds: clamp(o1 * 1.38), market: 'Combo' },
        { id: `${id}-c-2u35`, label: 'Away Win & Un 3.5', shortLabel: '2 & Un 3.5', odds: clamp(o2 * 1.42), market: 'Combo' },
        { id: `${id}-c-1xo15`, label: '1X & Ov 1.5 Goals', shortLabel: '1X & Ov 1.5', odds: clamp((match.markets.DC[0]?.odds ?? 1.32) * 1.24), market: 'Combo' },
        { id: `${id}-c-x2o15`, label: 'X2 & Ov 1.5 Goals', shortLabel: 'X2 & Ov 1.5', odds: clamp((match.markets.DC[2]?.odds ?? 1.55) * 1.24), market: 'Combo' },
      ],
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
        { id: `${id}-o55`, label: 'Over 5.5 Goals', shortLabel: 'Ov 5.5', odds: clamp(ov25 * 5.2), market: 'Total Goals' },
        { id: `${id}-u55`, label: 'Under 5.5 Goals', shortLabel: 'Un 5.5', odds: clamp(un25 * 0.52), market: 'Total Goals' },
      ],
    },
    {
      id: 'goal-bands',
      title: 'Exact Total Goals Band',
      tab: 'goals',
      columns: 2,
      options: [
        { id: `${id}-gb-01`, label: '0 - 1 Total Goals', shortLabel: '0-1 Goals', odds: clamp(un25 * 1.68), market: 'Goals Band' },
        { id: `${id}-gb-23`, label: '2 - 3 Total Goals', shortLabel: '2-3 Goals', odds: 1.95, market: 'Goals Band' },
        { id: `${id}-gb-45`, label: '4 - 5 Total Goals', shortLabel: '4-5 Goals', odds: clamp(ov25 * 2.15), market: 'Goals Band' },
        { id: `${id}-gb-6p`, label: '6+ Total Goals', shortLabel: '6+ Goals', odds: clamp(ov25 * 5.5), market: 'Goals Band' },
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
      id: 'both-halves',
      title: 'Both Halves Scoring Specials',
      tab: 'goals',
      columns: 2,
      options: [
        { id: `${id}-bh-gy`, label: 'Goal In Both Halves — Yes', shortLabel: 'Goal BH Yes', odds: clamp(ov25 * 0.92), market: 'Both Halves' },
        { id: `${id}-bh-gn`, label: 'Goal In Both Halves — No', shortLabel: 'Goal BH No', odds: clamp(un25 * 1.1), market: 'Both Halves' },
        { id: `${id}-bh-h`, label: `${match.homeTeam} Scores Both Halves`, shortLabel: 'Home BH', odds: clamp(o1 * 1.65), market: 'Both Halves' },
        { id: `${id}-bh-a`, label: `${match.awayTeam} Scores Both Halves`, shortLabel: 'Away BH', odds: clamp(o2 * 1.72), market: 'Both Halves' },
        { id: `${id}-bh-btts`, label: 'GG In Both Halves — Yes', shortLabel: 'GG Both Halves', odds: clamp(ov25 * 6.2), market: 'Both Halves' },
        { id: `${id}-bh-o15`, label: 'Over 1.5 In Both Halves', shortLabel: 'Ov 1.5 BH', odds: clamp(ov25 * 3.15), market: 'Both Halves' },
      ],
    },
    {
      id: 'goal-timing',
      title: 'Time of First Goal & Odd / Even',
      tab: 'goals',
      columns: 3,
      options: [
        { id: `${id}-fg-115`, label: '1-15 Min', shortLabel: '1-15\'', odds: 3.1, market: 'Goal Time' },
        { id: `${id}-fg-1630`, label: '16-30 Min', shortLabel: '16-30\'', odds: 3.4, market: 'Goal Time' },
        { id: `${id}-fg-3145`, label: '31-45 Min', shortLabel: '31-45\'', odds: 4.1, market: 'Goal Time' },
        { id: `${id}-fg-4660`, label: '46-60 Min', shortLabel: '46-60\'', odds: 6.2, market: 'Goal Time' },
        { id: `${id}-fg-6175`, label: '61-75 Min', shortLabel: '61-75\'', odds: 8.5, market: 'Goal Time' },
        { id: `${id}-fg-7690`, label: '76-90 Min', shortLabel: '76-90\'', odds: 11.5, market: 'Goal Time' },
        { id: `${id}-oe-odd`, label: 'Total Goals Odd', shortLabel: 'Odd', odds: 1.92, market: 'Odd/Even' },
        { id: `${id}-oe-even`, label: 'Total Goals Even', shortLabel: 'Even', odds: 1.88, market: 'Odd/Even' },
        { id: `${id}-fg-no`, label: 'No Goal (0-0)', shortLabel: 'No Goal', odds: clamp(ox * 2.85), market: 'Goal Time' },
      ],
    },
    {
      id: 'ht1x2',
      title: '1st Half 1X2, Double Chance & Goals',
      tab: 'halves',
      columns: 3,
      options: [
        { id: `${id}-ht1`, label: '1st Half Home (1)', shortLabel: 'HT 1', odds: clamp(o1 * 1.24), market: '1st Half 1X2' },
        { id: `${id}-htx`, label: '1st Half Draw (X)', shortLabel: 'HT X', odds: clamp(ox * 0.64), market: '1st Half 1X2' },
        { id: `${id}-ht2`, label: '1st Half Away (2)', shortLabel: 'HT 2', odds: clamp(o2 * 1.22), market: '1st Half 1X2' },
        { id: `${id}-htdc-1x`, label: '1st Half 1X', shortLabel: 'HT 1X', odds: clamp((match.markets.DC[0]?.odds ?? 1.32) * 0.96), market: '1st Half DC' },
        { id: `${id}-htdc-12`, label: '1st Half 12', shortLabel: 'HT 12', odds: clamp((match.markets.DC[1]?.odds ?? 1.28) * 1.18), market: '1st Half DC' },
        { id: `${id}-htdc-x2`, label: '1st Half X2', shortLabel: 'HT X2', odds: clamp((match.markets.DC[2]?.odds ?? 1.55) * 0.96), market: '1st Half DC' },
        { id: `${id}-hto05`, label: '1st Half Ov 0.5', shortLabel: 'HT Ov 0.5', odds: clamp(ov25 * 0.74), market: '1st Half Goals' },
        { id: `${id}-htu05`, label: '1st Half Un 0.5', shortLabel: 'HT Un 0.5', odds: clamp(un25 * 1.48), market: '1st Half Goals' },
        { id: `${id}-hto15`, label: '1st Half Ov 1.5', shortLabel: 'HT Ov 1.5', odds: clamp(ov25 * 1.45), market: '1st Half Goals' },
      ],
    },
    {
      id: 'h2-markets',
      title: '2nd Half 1X2 & Total Goals',
      tab: 'halves',
      columns: 3,
      options: [
        { id: `${id}-h2-1`, label: '2nd Half Home (1)', shortLabel: '2H 1', odds: clamp(o1 * 1.18), market: '2nd Half 1X2' },
        { id: `${id}-h2-x`, label: '2nd Half Draw (X)', shortLabel: '2H X', odds: clamp(ox * 0.76), market: '2nd Half 1X2' },
        { id: `${id}-h2-2`, label: '2nd Half Away (2)', shortLabel: '2H 2', odds: clamp(o2 * 1.16), market: '2nd Half 1X2' },
        { id: `${id}-h2-o05`, label: '2nd Half Ov 0.5', shortLabel: '2H Ov 0.5', odds: clamp(ov25 * 0.68), market: '2nd Half Goals' },
        { id: `${id}-h2-o15`, label: '2nd Half Ov 1.5', shortLabel: '2H Ov 1.5', odds: clamp(ov25 * 1.12), market: '2nd Half Goals' },
        { id: `${id}-h2-gg`, label: '2nd Half GG Yes', shortLabel: '2H GG', odds: clamp(ov25 * 1.72), market: '2nd Half GG' },
      ],
    },
    {
      id: 'hsh',
      title: 'Highest Scoring Half',
      tab: 'halves',
      columns: 3,
      options: [
        { id: `${id}-hsh-1`, label: '1st Half Most Goals', shortLabel: '1st Half', odds: 3.1, market: 'High Half' },
        { id: `${id}-hsh-eq`, label: 'Tie / Equal Goals', shortLabel: 'Equal', odds: 3.4, market: 'High Half' },
        { id: `${id}-hsh-2`, label: '2nd Half Most Goals', shortLabel: '2nd Half', odds: 2.02, market: 'High Half' },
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
      title: 'Correct Score (Full Time)',
      tab: 'halves',
      columns: 3,
      options: [
        { id: `${id}-cs-10`, label: 'Exact Score 1-0', shortLabel: '1 - 0', odds: clamp(o1 * 3.4), market: 'Correct Score' },
        { id: `${id}-cs-20`, label: 'Exact Score 2-0', shortLabel: '2 - 0', odds: clamp(o1 * 4.6), market: 'Correct Score' },
        { id: `${id}-cs-21`, label: 'Exact Score 2-1', shortLabel: '2 - 1', odds: clamp(o1 * 4.2), market: 'Correct Score' },
        { id: `${id}-cs-30`, label: 'Exact Score 3-0', shortLabel: '3 - 0', odds: clamp(o1 * 7.8), market: 'Correct Score' },
        { id: `${id}-cs-31`, label: 'Exact Score 3-1', shortLabel: '3 - 1', odds: clamp(o1 * 6.9), market: 'Correct Score' },
        { id: `${id}-cs-00`, label: 'Exact Score 0-0', shortLabel: '0 - 0', odds: clamp(ox * 2.8), market: 'Correct Score' },
        { id: `${id}-cs-11`, label: 'Exact Score 1-1', shortLabel: '1 - 1', odds: clamp(ox * 1.95), market: 'Correct Score' },
        { id: `${id}-cs-22`, label: 'Exact Score 2-2', shortLabel: '2 - 2', odds: clamp(ox * 4.1), market: 'Correct Score' },
        { id: `${id}-cs-01`, label: 'Exact Score 0-1', shortLabel: '0 - 1', odds: clamp(o2 * 3.4), market: 'Correct Score' },
        { id: `${id}-cs-02`, label: 'Exact Score 0-2', shortLabel: '0 - 2', odds: clamp(o2 * 4.8), market: 'Correct Score' },
        { id: `${id}-cs-12`, label: 'Exact Score 1-2', shortLabel: '1 - 2', odds: clamp(o2 * 4.2), market: 'Correct Score' },
        { id: `${id}-cs-13`, label: 'Exact Score 1-3', shortLabel: '1 - 3', odds: clamp(o2 * 7.2), market: 'Correct Score' },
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
        { id: `${id}-ah-h10`, label: `${match.homeTeam} -1.0`, shortLabel: 'Home -1.0', odds: clamp(o1 * 1.38), market: 'Handicap' },
        { id: `${id}-ah-a10`, label: `${match.awayTeam} +1.0`, shortLabel: 'Away +1.0', odds: clamp(1.34 + (o2 > 3 ? 0.14 : 0)), market: 'Handicap' },
        { id: `${id}-ah-h15`, label: `${match.homeTeam} -1.5`, shortLabel: 'Home -1.5', odds: clamp(o1 * 1.72), market: 'Handicap' },
        { id: `${id}-ah-a15`, label: `${match.awayTeam} +1.5`, shortLabel: 'Away +1.5', odds: clamp(1.24 + (o2 > 3 ? 0.14 : 0)), market: 'Handicap' },
        { id: `${id}-ah-h25`, label: `${match.homeTeam} -2.5`, shortLabel: 'Home -2.5', odds: clamp(o1 * 2.65), market: 'Handicap' },
        { id: `${id}-ah-a25`, label: `${match.awayTeam} +2.5`, shortLabel: 'Away +2.5', odds: clamp(1.12 + (o2 > 3 ? 0.08 : 0)), market: 'Handicap' },
      ],
    },
    {
      id: 'corners-pro',
      title: `Total Corners & Race${liveCornersBase > 0 ? ` (Now: ${liveCornersBase})` : ''}`,
      tab: 'handicaps',
      columns: 2,
      options: [
        { id: `${id}-cn-o1`, label: `Over ${cornerMain - 1} Corners`, shortLabel: `Ov ${cornerMain - 1} Cn`, odds: 1.56, market: 'Corners' },
        { id: `${id}-cn-u1`, label: `Under ${cornerMain - 1} Corners`, shortLabel: `Un ${cornerMain - 1} Cn`, odds: 2.35, market: 'Corners' },
        { id: `${id}-cn-o2`, label: `Over ${cornerMain} Corners`, shortLabel: `Ov ${cornerMain} Cn`, odds: 1.88, market: 'Corners' },
        { id: `${id}-cn-u2`, label: `Under ${cornerMain} Corners`, shortLabel: `Un ${cornerMain} Cn`, odds: 1.86, market: 'Corners' },
        { id: `${id}-cn-o3`, label: `Over ${cornerMain + 1} Corners`, shortLabel: `Ov ${cornerMain + 1} Cn`, odds: 2.28, market: 'Corners' },
        { id: `${id}-cn-u3`, label: `Under ${cornerMain + 1} Corners`, shortLabel: `Un ${cornerMain + 1} Cn`, odds: 1.58, market: 'Corners' },
        { id: `${id}-cn-most1`, label: `${match.homeTeam} Most Corners`, shortLabel: 'Home Most', odds: clamp(o1 * 0.94), market: 'Corners' },
        { id: `${id}-cn-most2`, label: `${match.awayTeam} Most Corners`, shortLabel: 'Away Most', odds: clamp(o2 * 0.94), market: 'Corners' },
      ],
    },
    {
      id: 'cards-pro',
      title: `Bookings, Cards & Discipline${liveCardsBase > 0 ? ` (Now: ${liveCardsBase})` : ''}`,
      tab: 'handicaps',
      columns: 2,
      options: [
        { id: `${id}-cd-o1`, label: `Over ${cardMain - 1} Cards`, shortLabel: `Ov ${cardMain - 1} Cd`, odds: 1.48, market: 'Cards' },
        { id: `${id}-cd-u1`, label: `Under ${cardMain - 1} Cards`, shortLabel: `Un ${cardMain - 1} Cd`, odds: 2.48, market: 'Cards' },
        { id: `${id}-cd-o2`, label: `Over ${cardMain} Cards`, shortLabel: `Ov ${cardMain} Cd`, odds: 1.86, market: 'Cards' },
        { id: `${id}-cd-u2`, label: `Under ${cardMain} Cards`, shortLabel: `Un ${cardMain} Cd`, odds: 1.88, market: 'Cards' },
        { id: `${id}-rc-y`, label: 'Red Card Shown — Yes', shortLabel: 'Red Card Yes', odds: 3.85, market: 'Red Card' },
        { id: `${id}-rc-n`, label: 'Red Card Shown — No', shortLabel: 'Red Card No', odds: 1.24, market: 'Red Card' },
        { id: `${id}-pk-y`, label: 'Penalty Awarded — Yes', shortLabel: 'Penalty Yes', odds: 2.85, market: 'Penalty' },
        { id: `${id}-pk-n`, label: 'Penalty Awarded — No', shortLabel: 'Penalty No', odds: 1.38, market: 'Penalty' },
      ],
    },
    {
      id: 'specials-pro',
      title: 'Match Specials & Comebacks',
      tab: 'handicaps',
      columns: 2,
      options: [
        { id: `${id}-sp-wb`, label: 'Win From Behind — Yes', shortLabel: 'Comeback Yes', odds: 5.4, market: 'Specials' },
        { id: `${id}-sp-wb1`, label: `${match.homeTeam} Wins Both Halves`, shortLabel: 'Home WBH', odds: clamp(o1 * 2.55), market: 'Specials' },
        { id: `${id}-sp-wb2`, label: `${match.awayTeam} Wins Both Halves`, shortLabel: 'Away WBH', odds: clamp(o2 * 2.75), market: 'Specials' },
        { id: `${id}-sp-dh`, label: 'Draw In Either Half — Yes', shortLabel: 'Draw Either Half', odds: 1.44, market: 'Specials' },
        { id: `${id}-sp-sfw1`, label: `${match.homeTeam} Scores 1st & Wins`, shortLabel: 'Home 1st & Win', odds: clamp(o1 * 1.18), market: 'Specials' },
        { id: `${id}-sp-sfw2`, label: `${match.awayTeam} Scores 1st & Wins`, shortLabel: 'Away 1st & Win', odds: clamp(o2 * 1.22), market: 'Specials' },
      ],
    },
  ];
}

export function countAllExtraMarkets(match: MatchItem): number {
  return buildAllMatchMarkets(match).reduce((sum, sec) => sum + sec.options.length, 0);
}
