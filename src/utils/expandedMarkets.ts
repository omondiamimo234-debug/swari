import { MatchItem, OddsOption } from '../types/sportsbook';

export type ExpandedMarketTab =
  | 'main'
  | 'first_half'
  | 'goals'
  | 'cards_corners'
  | 'combo'
  | 'player'
  | 'others';

export interface ExpandedMarketSection {
  id: string;
  title: string;
  tab: ExpandedMarketTab;
  tabs?: ExpandedMarketTab[];
  columns: 2 | 3;
  defaultOpen?: boolean;
  options: OddsOption[];
}

export interface MarketTabDefinition {
  id: 'favourites' | 'all' | ExpandedMarketTab;
  label: string;
}

export const FOOTBALL_MARKET_TABS: MarketTabDefinition[] = [
  { id: 'favourites', label: 'My Favourites' },
  { id: 'all', label: 'All Markets' },
  { id: 'main', label: 'Main' },
  { id: 'first_half', label: 'First Half' },
  { id: 'goals', label: 'Goals' },
  { id: 'cards_corners', label: 'Cards and Corners' },
  { id: 'combo', label: 'Combo' },
  { id: 'player', label: 'Player' },
  { id: 'others', label: 'Others' },
];

export function sectionMatchesTab(
  section: ExpandedMarketSection,
  tab: ExpandedMarketTab
): boolean {
  if (section.tab === tab) return true;
  return Array.isArray(section.tabs) && section.tabs.includes(tab);
}

function clamp(n: number): number {
  return Math.max(1.03, Math.min(45, Number(n.toFixed(2))));
}

export interface MatchLineupNames {
  home?: string[];
  away?: string[];
}

export function buildAllMatchMarkets(
  match: MatchItem,
  lineupNames?: MatchLineupNames
): ExpandedMarketSection[] {
  const o1 = match.markets['1X2'][0]?.odds ?? 2.09;
  const ox = match.markets['1X2'][1]?.odds ?? 3.9;
  const o2 = match.markets['1X2'][2]?.odds ?? 3.4;
  const ov25 = match.markets.OU25[0]?.odds ?? 1.58;
  const un25 = match.markets.OU25[1]?.odds ?? 2.47;
  const bttsYes = match.markets.BTTS[0]?.odds ?? 1.53;
  const bttsNo = match.markets.BTTS[1]?.odds ?? 2.6;
  const dc1X = match.markets.DC[0]?.odds ?? 1.35;
  const dc12 = match.markets.DC[1]?.odds ?? 1.29;
  const dcX2 = match.markets.DC[2]?.odds ?? 1.77;
  const id = match.id;
  const home = match.homeTeam;
  const away = match.awayTeam;

  if (match.sport === 'basketball') {
    return [
      {
        id: 'dnb',
        title: 'Match Winner (Incl. OT)',
        tab: 'main',
        columns: 2,
        defaultOpen: true,
        options: [
          { id: `${id}-ml-1`, label: `${home} ML`, shortLabel: 'Home ML', odds: clamp(o1 * 0.96), market: 'Moneyline' },
          { id: `${id}-ml-2`, label: `${away} ML`, shortLabel: 'Away ML', odds: clamp(o2 * 0.96), market: 'Moneyline' },
        ],
      },
      {
        id: 'wm-bball',
        title: 'Winning Margin Band',
        tab: 'main',
        columns: 2,
        defaultOpen: true,
        options: [
          { id: `${id}-wm-h15`, label: `${home} by 1-5 Pts`, shortLabel: 'Home 1-5', odds: clamp(o1 * 2.15), market: 'Winning Margin' },
          { id: `${id}-wm-a15`, label: `${away} by 1-5 Pts`, shortLabel: 'Away 1-5', odds: clamp(o2 * 2.15), market: 'Winning Margin' },
          { id: `${id}-wm-h610`, label: `${home} by 6-10 Pts`, shortLabel: 'Home 6-10', odds: clamp(o1 * 2.45), market: 'Winning Margin' },
          { id: `${id}-wm-a610`, label: `${away} by 6-10 Pts`, shortLabel: 'Away 6-10', odds: clamp(o2 * 2.45), market: 'Winning Margin' },
          { id: `${id}-wm-h11`, label: `${home} by 11+ Pts`, shortLabel: 'Home 11+', odds: clamp(o1 * 1.95), market: 'Winning Margin' },
          { id: `${id}-wm-a11`, label: `${away} by 11+ Pts`, shortLabel: 'Away 11+', odds: clamp(o2 * 2.05), market: 'Winning Margin' },
        ],
      },
      {
        id: 'hcp',
        title: 'Point Spread Handicap',
        tab: 'others',
        columns: 2,
        defaultOpen: true,
        options: [
          { id: `${id}-sp-h35`, label: `${home} -3.5`, shortLabel: 'Home -3.5', odds: clamp(o1 * 1.12), market: 'Spread' },
          { id: `${id}-sp-a35`, label: `${away} +3.5`, shortLabel: 'Away +3.5', odds: clamp(o2 * 0.82), market: 'Spread' },
          { id: `${id}-sp-h65`, label: `${home} -6.5`, shortLabel: 'Home -6.5', odds: clamp(o1 * 1.38), market: 'Spread' },
          { id: `${id}-sp-a65`, label: `${away} +6.5`, shortLabel: 'Away +6.5', odds: clamp(o2 * 0.68), market: 'Spread' },
          { id: `${id}-sp-h95`, label: `${home} -9.5`, shortLabel: 'Home -9.5', odds: clamp(o1 * 1.72), market: 'Spread' },
          { id: `${id}-sp-a95`, label: `${away} +9.5`, shortLabel: 'Away +9.5', odds: clamp(o2 * 0.56), market: 'Spread' },
        ],
      },
      {
        id: 'totals',
        title: 'Total Points Over / Under',
        tab: 'goals',
        columns: 2,
        defaultOpen: true,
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
        tab: 'first_half',
        columns: 3,
        defaultOpen: true,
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
        tab: 'others',
        columns: 2,
        options: [
          { id: `${id}-r20-1`, label: `${home} First to 20`, shortLabel: 'Home R20', odds: clamp(o1 * 0.96), market: 'Race to Pts' },
          { id: `${id}-r20-2`, label: `${away} First to 20`, shortLabel: 'Away R20', odds: clamp(o2 * 0.96), market: 'Race to Pts' },
          { id: `${id}-ot-y`, label: 'Overtime Yes', shortLabel: 'OT Yes', odds: 10.5, market: 'Overtime' },
          { id: `${id}-ot-n`, label: 'Overtime No', shortLabel: 'OT No', odds: 1.06, market: 'Overtime' },
          { id: `${id}-oe-o`, label: 'Total Odd', shortLabel: 'Odd', odds: 1.9, market: 'Odd/Even' },
          { id: `${id}-oe-e`, label: 'Total Even', shortLabel: 'Even', odds: 1.9, market: 'Odd/Even' },
        ],
      },
    ];
  }

  if (
    match.sport === 'hockey' ||
    match.sport === 'rugby' ||
    match.sport === 'american_football' ||
    match.sport === 'baseball'
  ) {
    const unit =
      match.sport === 'baseball' ? 'Runs' : match.sport === 'hockey' ? 'Goals' : 'Points';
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
        defaultOpen: true,
        options: [
          { id: `${id}-ml-1`, label: `${home} Win`, shortLabel: 'Home', odds: clamp(o1 * 0.95), market: 'Winner' },
          { id: `${id}-ml-2`, label: `${away} Win`, shortLabel: 'Away', odds: clamp(o2 * 0.95), market: 'Winner' },
        ],
      },
      {
        id: 'totals',
        title: `Total ${unit} Over / Under`,
        tab: 'goals',
        columns: 2,
        defaultOpen: true,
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
        tab: 'others',
        columns: 2,
        defaultOpen: true,
        options: [
          { id: `${id}-hc-h15`, label: `${home} -1.5`, shortLabel: 'Home -1.5', odds: clamp(o1 * 1.38), market: 'Handicap' },
          { id: `${id}-hc-a15`, label: `${away} +1.5`, shortLabel: 'Away +1.5', odds: clamp(o2 * 0.72), market: 'Handicap' },
          { id: `${id}-hc-h25`, label: `${home} -2.5`, shortLabel: 'Home -2.5', odds: clamp(o1 * 1.85), market: 'Handicap' },
          { id: `${id}-hc-a25`, label: `${away} +2.5`, shortLabel: 'Away +2.5', odds: clamp(o2 * 0.58), market: 'Handicap' },
        ],
      },
      {
        id: 'p1',
        title: '1st Period / Half Winner',
        tab: 'first_half',
        columns: 3,
        defaultOpen: true,
        options: [
          { id: `${id}-p1-1`, label: 'Period 1 Home', shortLabel: 'P1 1', odds: clamp(o1 * 1.18), market: 'Period 1' },
          { id: `${id}-p1-x`, label: 'Period 1 Draw', shortLabel: 'P1 X', odds: 3.15, market: 'Period 1' },
          { id: `${id}-p1-2`, label: 'Period 1 Away', shortLabel: 'P1 2', odds: clamp(o2 * 1.18), market: 'Period 1' },
        ],
      },
      {
        id: 'specials-oth',
        title: 'Odd / Even & Specials',
        tab: 'others',
        columns: 2,
        options: [
          { id: `${id}-oe-o`, label: `Total ${unit} Odd`, shortLabel: 'Odd', odds: 1.9, market: 'Odd/Even' },
          { id: `${id}-oe-e`, label: `Total ${unit} Even`, shortLabel: 'Even', odds: 1.9, market: 'Odd/Even' },
          { id: `${id}-fscore-1`, label: `${home} Scores First`, shortLabel: 'Home 1st', odds: clamp(o1 * 0.94), market: 'First Score' },
          { id: `${id}-fscore-2`, label: `${away} Scores First`, shortLabel: 'Away 1st', odds: clamp(o2 * 0.94), market: 'First Score' },
        ],
      },
    ];
  }

  if (
    match.sport === 'tennis' ||
    match.sport === 'cricket' ||
    match.sport === 'volleyball' ||
    match.sport === 'mma'
  ) {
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
        defaultOpen: true,
        options: [
          { id: `${id}-h2h-1`, label: `${home} Win`, shortLabel: '1', odds: o1, market: 'Winner' },
          { id: `${id}-h2h-2`, label: `${away} Win`, shortLabel: '2', odds: o2, market: 'Winner' },
        ],
      },
      {
        id: 'totals',
        title: `Total ${unit} Over / Under`,
        tab: 'goals',
        columns: 2,
        defaultOpen: true,
        options: [
          { id: `${id}-tu-o1`, label: 'Over Line Low', shortLabel: 'Over Low', odds: clamp(ov25 * 0.85), market: `Total ${unit}` },
          { id: `${id}-tu-u1`, label: 'Under Line Low', shortLabel: 'Under Low', odds: clamp(un25 * 1.12), market: `Total ${unit}` },
          { id: `${id}-tu-o2`, label: 'Over Main Line', shortLabel: 'Over Main', odds: ov25, market: `Total ${unit}` },
          { id: `${id}-tu-u2`, label: 'Under Main Line', shortLabel: 'Under Main', odds: un25, market: `Total ${unit}` },
          { id: `${id}-tu-o3`, label: 'Over High Line', shortLabel: 'Over High', odds: clamp(ov25 * 1.38), market: `Total ${unit}` },
          { id: `${id}-tu-u3`, label: 'Under High Line', shortLabel: 'Under High', odds: clamp(un25 * 0.72), market: `Total ${unit}` },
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
        tab: 'first_half',
        columns: 2,
        defaultOpen: true,
        options:
          match.sport === 'mma'
            ? [
                { id: `${id}-mv-ko`, label: 'KO / TKO / DQ', shortLabel: 'KO / TKO', odds: 2.1, market: 'Method' },
                { id: `${id}-mv-sub`, label: 'Submission', shortLabel: 'Submission', odds: 3.65, market: 'Method' },
                { id: `${id}-mv-dec`, label: 'Points / Decision', shortLabel: 'Decision', odds: 2.35, market: 'Method' },
                { id: `${id}-mv-dg`, label: 'Fight Goes Distance', shortLabel: 'Distance', odds: 2.25, market: 'Distance' },
              ]
            : [
                { id: `${id}-s1-1`, label: home, shortLabel: 'Home', odds: clamp(o1 * 1.05), market: 'Period 1' },
                { id: `${id}-s1-2`, label: away, shortLabel: 'Away', odds: clamp(o2 * 1.04), market: 'Period 1' },
              ],
      },
      {
        id: 'hcp',
        title: `${unit} Handicap`,
        tab: 'others',
        columns: 2,
        options: [
          { id: `${id}-hc-1`, label: `${home} -1.5`, shortLabel: 'Home -1.5', odds: clamp(o1 * 1.28), market: 'Handicap' },
          { id: `${id}-hc-2`, label: `${away} +1.5`, shortLabel: 'Away +1.5', odds: clamp(o2 * 0.78), market: 'Handicap' },
        ],
      },
    ];
  }

  // =========================================================================
  // FULL SWARIBET FOOTBALL PRO SUITE (All Markets Arranged by Category)
  // =========================================================================
  const p1 = 1 / o1;
  const p2 = 1 / o2;
  const dnb1 = clamp(((p1 + p2) / p1) * 0.96);
  const dnb2 = clamp(((p1 + p2) / p2) * 0.96);

  const liveCornersBase =
    typeof match.liveCorners === 'number' && match.liveCorners > 0 ? match.liveCorners : 0;
  const cornerMain = Math.max(8.5, Math.floor(liveCornersBase + 4.5) + 0.5);
  const liveCardsBase =
    (typeof match.liveYellows === 'number' ? match.liveYellows : 0) +
    (typeof match.liveReds === 'number' ? match.liveReds * 2 : 0);
  const cardMain = Math.max(3.5, Math.floor(liveCardsBase + 2.5) + 0.5);

  const homeScorers =
    lineupNames?.home && lineupNames.home.length >= 2
      ? lineupNames.home.slice(0, 4)
      : [`${home} Striker #9`, `${home} Forward #10`, `${home} Winger #7`, `${home} Midfielder #8`];
  const awayScorers =
    lineupNames?.away && lineupNames.away.length >= 2
      ? lineupNames.away.slice(0, 4)
      : [`${away} Striker #9`, `${away} Forward #10`, `${away} Winger #11`, `${away} Midfielder #8`];

  const scorerOddsBase = [clamp(o1 * 1.15), clamp(o1 * 1.38), clamp(o1 * 1.65), clamp(o1 * 2.15)];
  const awayScorerOddsBase = [clamp(o2 * 1.05), clamp(o2 * 1.25), clamp(o2 * 1.52), clamp(o2 * 1.95)];

  return [
    // ======================== EXPANDED DEFAULT TOP MARKETS ========================
    {
      id: '1x2',
      title: '1X2',
      tab: 'main',
      columns: 3,
      defaultOpen: true,
      options: match.markets['1X2'].map((opt, idx) => ({
        ...opt,
        label: idx === 0 ? '1' : idx === 1 ? 'X' : '2',
        shortLabel: idx === 0 ? '1' : idx === 1 ? 'X' : '2',
        market: '1X2',
      })),
    },
    {
      id: 'btts',
      title: 'Both Teams To Score (GG/NG)',
      tab: 'main',
      tabs: ['goals'],
      columns: 2,
      defaultOpen: true,
      options: [
        { ...match.markets.BTTS[0], label: 'Yes', shortLabel: 'GG', odds: bttsYes, market: 'Both Teams To Score' },
        { ...match.markets.BTTS[1], label: 'NO', shortLabel: 'NG', odds: bttsNo, market: 'Both Teams To Score' },
      ],
    },
    {
      id: 'dc',
      title: 'Double Chance',
      tab: 'main',
      columns: 3,
      defaultOpen: true,
      options: [
        { ...match.markets.DC[0], label: '1/X', shortLabel: '1X', odds: dc1X, market: 'Double Chance' },
        { ...match.markets.DC[2], label: 'X/2', shortLabel: 'X2', odds: dcX2, market: 'Double Chance' },
        { ...match.markets.DC[1], label: '1/2', shortLabel: '12', odds: dc12, market: 'Double Chance' },
      ],
    },
    {
      id: 'totals',
      title: 'Total',
      tab: 'main',
      tabs: ['goals'],
      columns: 2,
      defaultOpen: true,
      options: [
        { id: `${id}-o15`, label: 'Over 1.5', shortLabel: 'Ov 1.5', odds: clamp(ov25 * 0.75), market: 'Total' },
        { id: `${id}-u15`, label: 'Under 1.5', shortLabel: 'Un 1.5', odds: clamp(un25 * 2.11), market: 'Total' },
        { ...match.markets.OU25[0], label: 'Over 2.5', shortLabel: 'Ov 2.5', odds: ov25, market: 'Total' },
        { ...match.markets.OU25[1], label: 'Under 2.5', shortLabel: 'Un 2.5', odds: un25, market: 'Total' },
        { id: `${id}-o35`, label: 'Over 3.5', shortLabel: 'Ov 3.5', odds: clamp(ov25 * 1.51), market: 'Total' },
        { id: `${id}-u35`, label: 'Under 3.5', shortLabel: 'Un 3.5', odds: clamp(un25 * 0.65), market: 'Total' },
        { id: `${id}-o45`, label: 'Over 4.5', shortLabel: 'Ov 4.5', odds: clamp(ov25 * 2.66), market: 'Total' },
        { id: `${id}-u45`, label: 'Under 4.5', shortLabel: 'Un 4.5', odds: clamp(un25 * 0.51), market: 'Total' },
        { id: `${id}-o55`, label: 'Over 5.5', shortLabel: 'Ov 5.5', odds: clamp(ov25 * 4.94), market: 'Total' },
        { id: `${id}-u55`, label: 'Under 5.5', shortLabel: 'Un 5.5', odds: clamp(un25 * 0.45), market: 'Total' },
      ],
    },
    {
      id: 'dnb',
      title: 'Who Will Win? (If Draw, Money Back)',
      tab: 'main',
      columns: 2,
      defaultOpen: true,
      options: [
        { id: `${id}-dnb-1`, label: '1', shortLabel: `${home} DNB`, odds: dnb1, market: 'Draw No Bet' },
        { id: `${id}-dnb-2`, label: '2', shortLabel: `${away} DNB`, odds: dnb2, market: 'Draw No Bet' },
      ],
    },
    {
      id: 'ht-1x2',
      title: '1st Half - 1X2',
      tab: 'first_half',
      tabs: ['main'],
      columns: 3,
      defaultOpen: true,
      options: [
        { id: `${id}-ht-1`, label: '1', shortLabel: 'HT 1', odds: clamp(o1 * 1.24), market: '1st Half 1X2' },
        { id: `${id}-ht-x`, label: 'X', shortLabel: 'HT X', odds: clamp(ox * 0.64), market: '1st Half 1X2' },
        { id: `${id}-ht-2`, label: '2', shortLabel: 'HT 2', odds: clamp(o2 * 1.12), market: '1st Half 1X2' },
      ],
    },
    {
      id: 'ht-total',
      title: '1st Half - Total',
      tab: 'first_half',
      tabs: ['goals'],
      columns: 2,
      defaultOpen: true,
      options: [
        { id: `${id}-ht-o05`, label: 'Over 0.5', shortLabel: 'HT Ov 0.5', odds: clamp(ov25 * 0.82), market: '1st Half Total' },
        { id: `${id}-ht-u05`, label: 'Under 0.5', shortLabel: 'HT Un 0.5', odds: clamp(un25 * 1.48), market: '1st Half Total' },
        { id: `${id}-ht-o15`, label: 'Over 1.5', shortLabel: 'HT Ov 1.5', odds: clamp(ov25 * 1.44), market: '1st Half Total' },
        { id: `${id}-ht-u15`, label: 'Under 1.5', shortLabel: 'HT Un 1.5', odds: clamp(un25 * 0.66), market: '1st Half Total' },
        { id: `${id}-ht-o25`, label: 'Over 2.5', shortLabel: 'HT Ov 2.5', odds: clamp(ov25 * 3.16), market: '1st Half Total' },
        { id: `${id}-ht-u25`, label: 'Under 2.5', shortLabel: 'HT Un 2.5', odds: clamp(un25 * 0.48), market: '1st Half Total' },
      ],
    },
    {
      id: 'first-goal',
      title: '1st Goal',
      tab: 'main',
      tabs: ['goals'],
      columns: 3,
      defaultOpen: true,
      options: [
        { id: `${id}-fg-0`, label: 'None', shortLabel: 'No Goal', odds: clamp(ox * 4.87), market: '1st Goal' },
        { id: `${id}-fg-1`, label: '1', shortLabel: home, odds: clamp(o1 * 0.84), market: '1st Goal' },
        { id: `${id}-fg-2`, label: '2', shortLabel: away, odds: clamp(o2 * 0.67), market: '1st Goal' },
      ],
    },
    {
      id: '10min-1x2',
      title: '10 Minutes - 1X2 From 1st To 10th',
      tab: 'first_half',
      tabs: ['main'],
      columns: 3,
      defaultOpen: true,
      options: [
        { id: `${id}-10m-1`, label: '1', shortLabel: '1-10m 1', odds: clamp(o1 * 3.16), market: '10 Min 1X2' },
        { id: `${id}-10m-x`, label: 'X', shortLabel: '1-10m X', odds: 1.22, market: '10 Min 1X2' },
        { id: `${id}-10m-2`, label: '2', shortLabel: '1-10m 2', odds: clamp(o2 * 2.65), market: '10 Min 1X2' },
      ],
    },
    {
      id: 'multigoals',
      title: 'Multigoals',
      tab: 'goals',
      columns: 3,
      defaultOpen: true,
      options: [
        { id: `${id}-mg-12`, label: '1-2', shortLabel: '1-2 Goals', odds: clamp(un25 * 0.89), market: 'Multigoals' },
        { id: `${id}-mg-13`, label: '1-3', shortLabel: '1-3 Goals', odds: clamp(un25 * 0.6), market: 'Multigoals' },
        { id: `${id}-mg-14`, label: '1-4', shortLabel: '1-4 Goals', odds: 1.22, market: 'Multigoals' },
        { id: `${id}-mg-15`, label: '1-5', shortLabel: '1-5 Goals', odds: 1.11, market: 'Multigoals' },
        { id: `${id}-mg-16`, label: '1-6', shortLabel: '1-6 Goals', odds: 1.06, market: 'Multigoals' },
        { id: `${id}-mg-23`, label: '2-3', shortLabel: '2-3 Goals', odds: 1.82, market: 'Multigoals' },
        { id: `${id}-mg-24`, label: '2-4', shortLabel: '2-4 Goals', odds: 1.39, market: 'Multigoals' },
        { id: `${id}-mg-25`, label: '2-5', shortLabel: '2-5 Goals', odds: 1.24, market: 'Multigoals' },
        { id: `${id}-mg-26`, label: '2-6', shortLabel: '2-6 Goals', odds: 1.17, market: 'Multigoals' },
        { id: `${id}-mg-34`, label: '3-4', shortLabel: '3-4 Goals', odds: 1.94, market: 'Multigoals' },
        { id: `${id}-mg-35`, label: '3-5', shortLabel: '3-5 Goals', odds: 1.6, market: 'Multigoals' },
        { id: `${id}-mg-36`, label: '3-6', shortLabel: '3-6 Goals', odds: 1.46, market: 'Multigoals' },
        { id: `${id}-mg-45`, label: '4-5', shortLabel: '4-5 Goals', odds: 2.49, market: 'Multigoals' },
        { id: `${id}-mg-46`, label: '4-6', shortLabel: '4-6 Goals', odds: 2.12, market: 'Multigoals' },
        { id: `${id}-mg-56`, label: '5-6', shortLabel: '5-6 Goals', odds: 3.93, market: 'Multigoals' },
        { id: `${id}-mg-7p`, label: '7+', shortLabel: '7+ Goals', odds: clamp(ov25 * 9), market: 'Multigoals' },
        { id: `${id}-mg-0`, label: 'No Goal', shortLabel: 'No Goal', odds: clamp(un25 * 5.5), market: 'Multigoals' },
      ],
    },
    {
      id: 'home-total',
      title: `${home} Total`,
      tab: 'goals',
      columns: 2,
      defaultOpen: true,
      options: [
        { id: `${id}-htl-o05`, label: 'Over 0.5', shortLabel: `${home} Ov 0.5`, odds: clamp(1.06 + o1 * 0.05), market: `${home} Total` },
        { id: `${id}-htl-u05`, label: 'Under 0.5', shortLabel: `${home} Un 0.5`, odds: clamp(o1 * 2.49), market: `${home} Total` },
        { id: `${id}-htl-o15`, label: 'Over 1.5', shortLabel: `${home} Ov 1.5`, odds: clamp(o1 * 0.84), market: `${home} Total` },
        { id: `${id}-htl-u15`, label: 'Under 1.5', shortLabel: `${home} Un 1.5`, odds: clamp(1.75 + (3.2 - Math.min(2.8, o1)) * 0.26), market: `${home} Total` },
        { id: `${id}-htl-o25`, label: 'Over 2.5', shortLabel: `${home} Ov 2.5`, odds: clamp(o1 * 1.58), market: `${home} Total` },
        { id: `${id}-htl-u25`, label: 'Under 2.5', shortLabel: `${home} Un 2.5`, odds: clamp(1.22 + (3 - Math.min(2.6, o1)) * 0.11), market: `${home} Total` },
      ],
    },

    // ======================== COLLAPSIBLE FULL PRO MARKETS ========================
    {
      id: 'away-total',
      title: `${away} Total`,
      tab: 'goals',
      columns: 2,
      options: [
        { id: `${id}-atl-o05`, label: 'Over 0.5', shortLabel: `${away} Ov 0.5`, odds: clamp(1.12 + o2 * 0.06), market: `${away} Total` },
        { id: `${id}-atl-u05`, label: 'Under 0.5', shortLabel: `${away} Un 0.5`, odds: clamp(o2 * 1.25), market: `${away} Total` },
        { id: `${id}-atl-o15`, label: 'Over 1.5', shortLabel: `${away} Ov 1.5`, odds: clamp(o2 * 0.82), market: `${away} Total` },
        { id: `${id}-atl-u15`, label: 'Under 1.5', shortLabel: `${away} Un 1.5`, odds: clamp(1.52 + (o2 > 2.8 ? 0.18 : 0)), market: `${away} Total` },
        { id: `${id}-atl-o25`, label: 'Over 2.5', shortLabel: `${away} Ov 2.5`, odds: clamp(o2 * 1.72), market: `${away} Total` },
        { id: `${id}-atl-u25`, label: 'Under 2.5', shortLabel: `${away} Un 2.5`, odds: clamp(1.16 + (o2 > 3 ? 0.06 : 0)), market: `${away} Total` },
      ],
    },
    {
      id: 'home-multigoals',
      title: `${home} Multigoals`,
      tab: 'goals',
      columns: 3,
      options: [
        { id: `${id}-hmg-12`, label: '1-2', shortLabel: 'H 1-2', odds: 1.55, market: `${home} Multigoals` },
        { id: `${id}-hmg-13`, label: '1-3', shortLabel: 'H 1-3', odds: 1.25, market: `${home} Multigoals` },
        { id: `${id}-hmg-23`, label: '2-3', shortLabel: 'H 2-3', odds: clamp(o1 * 1.1), market: `${home} Multigoals` },
        { id: `${id}-hmg-24`, label: '2-4', shortLabel: 'H 2-4', odds: clamp(o1 * 0.94), market: `${home} Multigoals` },
        { id: `${id}-hmg-3p`, label: '3+', shortLabel: 'H 3+', odds: clamp(o1 * 1.65), market: `${home} Multigoals` },
        { id: `${id}-hmg-0`, label: 'No Goal', shortLabel: 'H 0', odds: clamp(o1 * 2.45), market: `${home} Multigoals` },
      ],
    },
    {
      id: 'away-multigoals',
      title: `${away} Multigoals`,
      tab: 'goals',
      columns: 3,
      options: [
        { id: `${id}-amg-12`, label: '1-2', shortLabel: 'A 1-2', odds: 1.62, market: `${away} Multigoals` },
        { id: `${id}-amg-13`, label: '1-3', shortLabel: 'A 1-3', odds: 1.38, market: `${away} Multigoals` },
        { id: `${id}-amg-23`, label: '2-3', shortLabel: 'A 2-3', odds: clamp(o2 * 1.02), market: `${away} Multigoals` },
        { id: `${id}-amg-24`, label: '2-4', shortLabel: 'A 2-4', odds: clamp(o2 * 0.88), market: `${away} Multigoals` },
        { id: `${id}-amg-3p`, label: '3+', shortLabel: 'A 3+', odds: clamp(o2 * 1.95), market: `${away} Multigoals` },
        { id: `${id}-amg-0`, label: 'No Goal', shortLabel: 'A 0', odds: clamp(o2 * 1.28), market: `${away} Multigoals` },
      ],
    },
    {
      id: 'handicap-1x2',
      title: 'Handicap (1X2)',
      tab: 'main',
      tabs: ['others'],
      columns: 3,
      options: [
        { id: `${id}-eh-m1-1`, label: `1 (-1)`, shortLabel: `${home} -1`, odds: clamp(o1 * 1.72), market: 'Handicap (1X2)' },
        { id: `${id}-eh-m1-x`, label: `X (-1)`, shortLabel: 'Draw -1', odds: clamp(ox * 1.02), market: 'Handicap (1X2)' },
        { id: `${id}-eh-m1-2`, label: `2 (+1)`, shortLabel: `${away} +1`, odds: dcX2, market: 'Handicap (1X2)' },
        { id: `${id}-eh-p1-1`, label: `1 (+1)`, shortLabel: `${home} +1`, odds: dc1X, market: 'Handicap (1X2)' },
        { id: `${id}-eh-p1-x`, label: `X (+1)`, shortLabel: 'Draw +1', odds: clamp(ox * 1.25), market: 'Handicap (1X2)' },
        { id: `${id}-eh-p1-2`, label: `2 (-1)`, shortLabel: `${away} -1`, odds: clamp(o2 * 1.95), market: 'Handicap (1X2)' },
      ],
    },
    {
      id: 'ht-dc',
      title: '1st Half - Double Chance',
      tab: 'first_half',
      columns: 3,
      options: [
        { id: `${id}-htdc-1x`, label: '1/X', shortLabel: 'HT 1X', odds: clamp(dc1X * 0.94), market: '1st Half DC' },
        { id: `${id}-htdc-x2`, label: 'X/2', shortLabel: 'HT X2', odds: clamp(dcX2 * 0.84), market: '1st Half DC' },
        { id: `${id}-htdc-12`, label: '1/2', shortLabel: 'HT 12', odds: clamp(dc12 * 1.18), market: '1st Half DC' },
      ],
    },
    {
      id: 'ht-hcp-1x2',
      title: '1st Half - Handicap (1X2)',
      tab: 'first_half',
      columns: 3,
      options: [
        { id: `${id}-hth-m1-1`, label: '1 (-1)', shortLabel: 'HT 1 (-1)', odds: clamp(o1 * 2.85), market: '1st Half Handicap' },
        { id: `${id}-hth-m1-x`, label: 'X (-1)', shortLabel: 'HT X (-1)', odds: clamp(ox * 0.95), market: '1st Half Handicap' },
        { id: `${id}-hth-m1-2`, label: '2 (+1)', shortLabel: 'HT 2 (+1)', odds: clamp(dcX2 * 0.84), market: '1st Half Handicap' },
      ],
    },
    {
      id: 'ht-home-total',
      title: `1st Half - ${home} Total`,
      tab: 'first_half',
      tabs: ['goals'],
      columns: 2,
      options: [
        { id: `${id}-htht-o05`, label: 'Over 0.5', shortLabel: `HT ${home} Ov 0.5`, odds: clamp(o1 * 0.88), market: `1st Half ${home} Total` },
        { id: `${id}-htht-u05`, label: 'Under 0.5', shortLabel: `HT ${home} Un 0.5`, odds: clamp(1.92 + (2.5 - Math.min(2.2, o1)) * 0.14), market: `1st Half ${home} Total` },
        { id: `${id}-htht-o15`, label: 'Over 1.5', shortLabel: `HT ${home} Ov 1.5`, odds: clamp(o1 * 2.4), market: `1st Half ${home} Total` },
        { id: `${id}-htht-u15`, label: 'Under 1.5', shortLabel: `HT ${home} Un 1.5`, odds: 1.18, market: `1st Half ${home} Total` },
      ],
    },
    {
      id: 'ht-away-total',
      title: `1st Half - ${away} Total`,
      tab: 'first_half',
      tabs: ['goals'],
      columns: 2,
      options: [
        { id: `${id}-htat-o05`, label: 'Over 0.5', shortLabel: `HT ${away} Ov 0.5`, odds: clamp(o2 * 0.68), market: `1st Half ${away} Total` },
        { id: `${id}-htat-u05`, label: 'Under 0.5', shortLabel: `HT ${away} Un 0.5`, odds: 1.62, market: `1st Half ${away} Total` },
        { id: `${id}-htat-o15`, label: 'Over 1.5', shortLabel: `HT ${away} Ov 1.5`, odds: clamp(o2 * 2.2), market: `1st Half ${away} Total` },
        { id: `${id}-htat-u15`, label: 'Under 1.5', shortLabel: `HT ${away} Un 1.5`, odds: 1.12, market: `1st Half ${away} Total` },
      ],
    },
    {
      id: 'ht-exact-goals',
      title: '1st Half - Exact Goals',
      tab: 'first_half',
      tabs: ['goals'],
      columns: 2,
      options: [
        { id: `${id}-hteg-0`, label: '0', shortLabel: 'HT 0', odds: clamp(un25 * 1.45), market: '1st Half Exact Goals' },
        { id: `${id}-hteg-1`, label: '1', shortLabel: 'HT 1', odds: 2.55, market: '1st Half Exact Goals' },
        { id: `${id}-hteg-2`, label: '2', shortLabel: 'HT 2', odds: 3.75, market: '1st Half Exact Goals' },
        { id: `${id}-hteg-3p`, label: '3+', shortLabel: 'HT 3+', odds: clamp(ov25 * 3.1), market: '1st Half Exact Goals' },
      ],
    },
    {
      id: 'ht-btts',
      title: '1st Half - Both Teams To Score',
      tab: 'first_half',
      tabs: ['goals'],
      columns: 2,
      options: [
        { id: `${id}-htbtts-y`, label: 'Yes', shortLabel: 'HT GG', odds: clamp(bttsYes * 2.35), market: '1st Half BTTS' },
        { id: `${id}-htbtts-n`, label: 'No', shortLabel: 'HT NG', odds: 1.24, market: '1st Half BTTS' },
      ],
    },
    {
      id: 'ht-1x2-btts',
      title: '1st Half - 1X2 & Both Teams To Score',
      tab: 'first_half',
      tabs: ['combo'],
      columns: 2,
      options: [
        { id: `${id}-ht1b-1y`, label: '1 & Yes', shortLabel: 'HT 1 & GG', odds: clamp(o1 * 5.2), market: '1st Half 1X2 & BTTS' },
        { id: `${id}-ht1b-1n`, label: '1 & No', shortLabel: 'HT 1 & NG', odds: clamp(o1 * 1.55), market: '1st Half 1X2 & BTTS' },
        { id: `${id}-ht1b-xy`, label: 'X & Yes', shortLabel: 'HT X & GG', odds: clamp(ox * 1.9), market: '1st Half 1X2 & BTTS' },
        { id: `${id}-ht1b-xn`, label: 'X & No', shortLabel: 'HT X & NG', odds: clamp(ox * 0.92), market: '1st Half 1X2 & BTTS' },
        { id: `${id}-ht1b-2y`, label: '2 & Yes', shortLabel: 'HT 2 & GG', odds: clamp(o2 * 4.8), market: '1st Half 1X2 & BTTS' },
        { id: `${id}-ht1b-2n`, label: '2 & No', shortLabel: 'HT 2 & NG', odds: clamp(o2 * 1.48), market: '1st Half 1X2 & BTTS' },
      ],
    },
    {
      id: 'ht-1x2-total',
      title: '1st Half - 1X2 & Total',
      tab: 'first_half',
      tabs: ['combo'],
      columns: 2,
      options: [
        { id: `${id}-ht1t-1o`, label: '1 & Over 1.5', shortLabel: 'HT 1 & Ov 1.5', odds: clamp(o1 * 2.45), market: '1st Half 1X2 & Total' },
        { id: `${id}-ht1t-1u`, label: '1 & Under 1.5', shortLabel: 'HT 1 & Un 1.5', odds: clamp(o1 * 1.95), market: '1st Half 1X2 & Total' },
        { id: `${id}-ht1t-xo`, label: 'X & Over 1.5', shortLabel: 'HT X & Ov 1.5', odds: clamp(ox * 1.85), market: '1st Half 1X2 & Total' },
        { id: `${id}-ht1t-xu`, label: 'X & Under 1.5', shortLabel: 'HT X & Un 1.5', odds: clamp(ox * 0.88), market: '1st Half 1X2 & Total' },
        { id: `${id}-ht1t-2o`, label: '2 & Over 1.5', shortLabel: 'HT 2 & Ov 1.5', odds: clamp(o2 * 2.35), market: '1st Half 1X2 & Total' },
        { id: `${id}-ht1t-2u`, label: '2 & Under 1.5', shortLabel: 'HT 2 & Un 1.5', odds: clamp(o2 * 1.85), market: '1st Half 1X2 & Total' },
      ],
    },
    {
      id: 'ht-corner-1x2',
      title: '1st Half - Corner 1X2',
      tab: 'first_half',
      tabs: ['cards_corners'],
      columns: 3,
      options: [
        { id: `${id}-htcn-1`, label: '1', shortLabel: 'HT Cn 1', odds: clamp(o1 * 0.88), market: '1st Half Corner 1X2' },
        { id: `${id}-htcn-x`, label: 'X', shortLabel: 'HT Cn X', odds: 4.5, market: '1st Half Corner 1X2' },
        { id: `${id}-htcn-2`, label: '2', shortLabel: 'HT Cn 2', odds: clamp(o2 * 0.78), market: '1st Half Corner 1X2' },
      ],
    },
    {
      id: 'ht-first-corner',
      title: '1st Half - 1st Corner',
      tab: 'first_half',
      tabs: ['cards_corners'],
      columns: 3,
      options: [
        { id: `${id}-htfc-1`, label: '1', shortLabel: `HT ${home}`, odds: 1.72, market: '1st Half 1st Corner' },
        { id: `${id}-htfc-0`, label: 'None', shortLabel: 'None', odds: 16.5, market: '1st Half 1st Corner' },
        { id: `${id}-htfc-2`, label: '2', shortLabel: `HT ${away}`, odds: 2.08, market: '1st Half 1st Corner' },
      ],
    },
    {
      id: 'ht-total-corners',
      title: '1st Half - Total Corners',
      tab: 'first_half',
      tabs: ['cards_corners'],
      columns: 2,
      options: [
        { id: `${id}-httc-o35`, label: 'Over 3.5', shortLabel: 'HT Cn Ov 3.5', odds: 1.48, market: '1st Half Total Corners' },
        { id: `${id}-httc-u35`, label: 'Under 3.5', shortLabel: 'HT Cn Un 3.5', odds: 2.48, market: '1st Half Total Corners' },
        { id: `${id}-httc-o45`, label: 'Over 4.5', shortLabel: 'HT Cn Ov 4.5', odds: 1.88, market: '1st Half Total Corners' },
        { id: `${id}-httc-u45`, label: 'Under 4.5', shortLabel: 'HT Cn Un 4.5', odds: 1.86, market: '1st Half Total Corners' },
        { id: `${id}-httc-o55`, label: 'Over 5.5', shortLabel: 'HT Cn Ov 5.5', odds: 2.65, market: '1st Half Total Corners' },
        { id: `${id}-httc-u55`, label: 'Under 5.5', shortLabel: 'HT Cn Un 5.5', odds: 1.42, market: '1st Half Total Corners' },
      ],
    },
    {
      id: 'ht-corner-range',
      title: '1st Half - Corner Range',
      tab: 'first_half',
      tabs: ['cards_corners'],
      columns: 3,
      options: [
        { id: `${id}-htcr-03`, label: '0-3', shortLabel: 'HT Cn 0-3', odds: 2.48, market: '1st Half Corner Range' },
        { id: `${id}-htcr-46`, label: '4-6', shortLabel: 'HT Cn 4-6', odds: 1.98, market: '1st Half Corner Range' },
        { id: `${id}-htcr-7p`, label: '7+', shortLabel: 'HT Cn 7+', odds: 4.1, market: '1st Half Corner Range' },
      ],
    },
    {
      id: 'ht-dc-btts',
      title: '1st Half - Double Chance & Both Teams To Score',
      tab: 'first_half',
      tabs: ['combo'],
      columns: 2,
      options: [
        { id: `${id}-htdb-1xy`, label: '1/X & Yes', shortLabel: 'HT 1X & GG', odds: clamp(bttsYes * 3.1), market: '1st Half DC & BTTS' },
        { id: `${id}-htdb-1xn`, label: '1/X & No', shortLabel: 'HT 1X & NG', odds: 1.52, market: '1st Half DC & BTTS' },
        { id: `${id}-htdb-x2y`, label: 'X/2 & Yes', shortLabel: 'HT X2 & GG', odds: clamp(bttsYes * 3.4), market: '1st Half DC & BTTS' },
        { id: `${id}-htdb-x2n`, label: 'X/2 & No', shortLabel: 'HT X2 & NG', odds: 1.72, market: '1st Half DC & BTTS' },
      ],
    },
    {
      id: 'ht-total-bookings',
      title: '1st Half - Total Bookings',
      tab: 'first_half',
      tabs: ['cards_corners'],
      columns: 2,
      options: [
        { id: `${id}-httb-o05`, label: 'Over 0.5', shortLabel: 'HT Cards Ov 0.5', odds: 1.32, market: '1st Half Bookings' },
        { id: `${id}-httb-u05`, label: 'Under 0.5', shortLabel: 'HT Cards Un 0.5', odds: 3.15, market: '1st Half Bookings' },
        { id: `${id}-httb-o15`, label: 'Over 1.5', shortLabel: 'HT Cards Ov 1.5', odds: 2.15, market: '1st Half Bookings' },
        { id: `${id}-httb-u15`, label: 'Under 1.5', shortLabel: 'HT Cards Un 1.5', odds: 1.64, market: '1st Half Bookings' },
      ],
    },
    {
      id: 'winning-margin',
      title: 'Winning Margin',
      tab: 'main',
      tabs: ['others'],
      columns: 2,
      options: [
        { id: `${id}-wm-h1`, label: `${home} by 1`, shortLabel: '1 by 1', odds: clamp(o1 * 1.95), market: 'Winning Margin' },
        { id: `${id}-wm-a1`, label: `${away} by 1`, shortLabel: '2 by 1', odds: clamp(o2 * 1.95), market: 'Winning Margin' },
        { id: `${id}-wm-h2`, label: `${home} by 2`, shortLabel: '1 by 2', odds: clamp(o1 * 3.1), market: 'Winning Margin' },
        { id: `${id}-wm-a2`, label: `${away} by 2`, shortLabel: '2 by 2', odds: clamp(o2 * 3.25), market: 'Winning Margin' },
        { id: `${id}-wm-h3`, label: `${home} by 3+`, shortLabel: '1 by 3+', odds: clamp(o1 * 4.4), market: 'Winning Margin' },
        { id: `${id}-wm-a3`, label: `${away} by 3+`, shortLabel: '2 by 3+', odds: clamp(o2 * 4.8), market: 'Winning Margin' },
        { id: `${id}-wm-sd`, label: 'Score Draw', shortLabel: 'Score Draw', odds: clamp(ox * 1.28), market: 'Winning Margin' },
        { id: `${id}-wm-00`, label: '0-0 Draw', shortLabel: '0-0 Draw', odds: clamp(ox * 3.45), market: 'Winning Margin' },
      ],
    },
    {
      id: 'exact-goals',
      title: 'Exact Goals',
      tab: 'goals',
      columns: 3,
      options: [
        { id: `${id}-eg-0`, label: '0', shortLabel: '0 Goals', odds: clamp(un25 * 5.5), market: 'Exact Goals' },
        { id: `${id}-eg-1`, label: '1', shortLabel: '1 Goal', odds: clamp(un25 * 2.55), market: 'Exact Goals' },
        { id: `${id}-eg-2`, label: '2', shortLabel: '2 Goals', odds: 3.65, market: 'Exact Goals' },
        { id: `${id}-eg-3`, label: '3', shortLabel: '3 Goals', odds: 3.8, market: 'Exact Goals' },
        { id: `${id}-eg-4`, label: '4', shortLabel: '4 Goals', odds: 5.1, market: 'Exact Goals' },
        { id: `${id}-eg-5p`, label: '5+', shortLabel: '5+ Goals', odds: clamp(ov25 * 2.65), market: 'Exact Goals' },
      ],
    },
    {
      id: 'home-exact-goals',
      title: `${home} Exact Goals`,
      tab: 'goals',
      columns: 2,
      options: [
        { id: `${id}-heg-0`, label: '0', shortLabel: `${home} 0`, odds: clamp(o1 * 2.48), market: `${home} Exact Goals` },
        { id: `${id}-heg-1`, label: '1', shortLabel: `${home} 1`, odds: 2.75, market: `${home} Exact Goals` },
        { id: `${id}-heg-2`, label: '2', shortLabel: `${home} 2`, odds: 3.45, market: `${home} Exact Goals` },
        { id: `${id}-heg-3p`, label: '3+', shortLabel: `${home} 3+`, odds: clamp(o1 * 1.6), market: `${home} Exact Goals` },
      ],
    },
    {
      id: 'away-exact-goals',
      title: `${away} Exact Goals`,
      tab: 'goals',
      columns: 2,
      options: [
        { id: `${id}-aeg-0`, label: '0', shortLabel: `${away} 0`, odds: clamp(o2 * 1.28), market: `${away} Exact Goals` },
        { id: `${id}-aeg-1`, label: '1', shortLabel: `${away} 1`, odds: 2.55, market: `${away} Exact Goals` },
        { id: `${id}-aeg-2`, label: '2', shortLabel: `${away} 2`, odds: 4.1, market: `${away} Exact Goals` },
        { id: `${id}-aeg-3p`, label: '3+', shortLabel: `${away} 3+`, odds: clamp(o2 * 2.1), market: `${away} Exact Goals` },
      ],
    },
    {
      id: 'home-clean-sheet',
      title: `${home} Clean Sheet`,
      tab: 'goals',
      columns: 2,
      options: [
        { id: `${id}-hcs-y`, label: 'Yes', shortLabel: `${home} CS Yes`, odds: clamp(2.35 + (o1 - 1.5) * 0.45), market: `${home} Clean Sheet` },
        { id: `${id}-hcs-n`, label: 'No', shortLabel: `${home} CS No`, odds: clamp(1.36 + (o2 > 3 ? 0.1 : 0)), market: `${home} Clean Sheet` },
      ],
    },
    {
      id: 'away-clean-sheet',
      title: `${away} Clean Sheet`,
      tab: 'goals',
      columns: 2,
      options: [
        { id: `${id}-acs-y`, label: 'Yes', shortLabel: `${away} CS Yes`, odds: clamp(2.65 + (o2 - 1.5) * 0.45), market: `${away} Clean Sheet` },
        { id: `${id}-acs-n`, label: 'No', shortLabel: `${away} CS No`, odds: 1.24, market: `${away} Clean Sheet` },
      ],
    },
    {
      id: 'home-wtn',
      title: `${home} Win To Nil`,
      tab: 'goals',
      tabs: ['main'],
      columns: 2,
      options: [
        { id: `${id}-hwtn-y`, label: 'Yes', shortLabel: `${home} WTN`, odds: clamp(o1 * 1.92), market: `${home} Win To Nil` },
        { id: `${id}-hwtn-n`, label: 'No', shortLabel: 'No', odds: clamp(1.22 + (o1 < 1.8 ? 0.1 : 0)), market: `${home} Win To Nil` },
      ],
    },
    {
      id: 'away-wtn',
      title: `${away} Win To Nil`,
      tab: 'goals',
      tabs: ['main'],
      columns: 2,
      options: [
        { id: `${id}-awtn-y`, label: 'Yes', shortLabel: `${away} WTN`, odds: clamp(o2 * 2.05), market: `${away} Win To Nil` },
        { id: `${id}-awtn-n`, label: 'No', shortLabel: 'No', odds: 1.14, market: `${away} Win To Nil` },
      ],
    },
    {
      id: '1x2-btts',
      title: '1X2 & Both Teams To Score',
      tab: 'combo',
      tabs: ['main'],
      columns: 2,
      options: [
        { id: `${id}-1b-1y`, label: '1 & Yes', shortLabel: '1 & GG', odds: clamp(o1 * 1.82), market: '1X2 & BTTS' },
        { id: `${id}-1b-1n`, label: '1 & No', shortLabel: '1 & NG', odds: clamp(o1 * 1.92), market: '1X2 & BTTS' },
        { id: `${id}-1b-xy`, label: 'X & Yes', shortLabel: 'X & GG', odds: clamp(ox * 1.28), market: '1X2 & BTTS' },
        { id: `${id}-1b-xn`, label: 'X & No', shortLabel: 'X & NG', odds: clamp(ox * 3.45), market: '1X2 & BTTS' },
        { id: `${id}-1b-2y`, label: '2 & Yes', shortLabel: '2 & GG', odds: clamp(o2 * 1.78), market: '1X2 & BTTS' },
        { id: `${id}-1b-2n`, label: '2 & No', shortLabel: '2 & NG', odds: clamp(o2 * 2.05), market: '1X2 & BTTS' },
      ],
    },
    {
      id: 'total-btts',
      title: 'Total & Both Teams To Score',
      tab: 'combo',
      columns: 2,
      options: [
        { id: `${id}-tb-o25y`, label: 'Over 2.5 & Yes', shortLabel: 'Ov 2.5 & GG', odds: clamp(ov25 * 1.22), market: 'Total & BTTS' },
        { id: `${id}-tb-o25n`, label: 'Over 2.5 & No', shortLabel: 'Ov 2.5 & NG', odds: clamp(ov25 * 4.5), market: 'Total & BTTS' },
        { id: `${id}-tb-u25y`, label: 'Under 2.5 & Yes', shortLabel: 'Un 2.5 & GG', odds: clamp(un25 * 2.7), market: 'Total & BTTS' },
        { id: `${id}-tb-u25n`, label: 'Under 2.5 & No', shortLabel: 'Un 2.5 & NG', odds: clamp(un25 * 1.38), market: 'Total & BTTS' },
      ],
    },
    {
      id: '1x2-total',
      title: '1X2 & Total',
      tab: 'combo',
      tabs: ['main'],
      columns: 2,
      options: [
        { id: `${id}-1t-1o25`, label: '1 & Over 2.5', shortLabel: '1 & Ov 2.5', odds: clamp(o1 * 1.48), market: '1X2 & Total' },
        { id: `${id}-1t-1u25`, label: '1 & Under 2.5', shortLabel: '1 & Un 2.5', odds: clamp(o1 * 2.65), market: '1X2 & Total' },
        { id: `${id}-1t-xo25`, label: 'X & Over 2.5', shortLabel: 'X & Ov 2.5', odds: clamp(ox * 2.45), market: '1X2 & Total' },
        { id: `${id}-1t-xu25`, label: 'X & Under 2.5', shortLabel: 'X & Un 2.5', odds: clamp(ox * 1.42), market: '1X2 & Total' },
        { id: `${id}-1t-2o25`, label: '2 & Over 2.5', shortLabel: '2 & Ov 2.5', odds: clamp(o2 * 1.52), market: '1X2 & Total' },
        { id: `${id}-1t-2u25`, label: '2 & Under 2.5', shortLabel: '2 & Un 2.5', odds: clamp(o2 * 2.7), market: '1X2 & Total' },
      ],
    },
    {
      id: 'anytime-goalscorer',
      title: 'Anytime Goalscorer',
      tab: 'player',
      columns: 2,
      options: [
        ...homeScorers.map((name, i) => ({
          id: `${id}-ag-h${i}`,
          label: name,
          shortLabel: name,
          odds: scorerOddsBase[i] ?? 2.8,
          market: 'Anytime Goalscorer',
        })),
        ...awayScorers.map((name, i) => ({
          id: `${id}-ag-a${i}`,
          label: name,
          shortLabel: name,
          odds: awayScorerOddsBase[i] ?? 3.4,
          market: 'Anytime Goalscorer',
        })),
      ],
    },
    {
      id: 'htft',
      title: 'Halftime/Fulltime',
      tab: 'main',
      tabs: ['first_half'],
      columns: 3,
      options: [
        { id: `${id}-htft-11`, label: '1/1', shortLabel: '1/1', odds: clamp(o1 * 1.58), market: 'Halftime/Fulltime' },
        { id: `${id}-htft-x1`, label: 'X/1', shortLabel: 'X/1', odds: clamp(o1 * 2.45), market: 'Halftime/Fulltime' },
        { id: `${id}-htft-21`, label: '2/1', shortLabel: '2/1', odds: clamp(o1 * 9.5), market: 'Halftime/Fulltime' },
        { id: `${id}-htft-1x`, label: '1/X', shortLabel: '1/X', odds: clamp(ox * 3.85), market: 'Halftime/Fulltime' },
        { id: `${id}-htft-xx`, label: 'X/X', shortLabel: 'X/X', odds: clamp(ox * 1.55), market: 'Halftime/Fulltime' },
        { id: `${id}-htft-2x`, label: '2/X', shortLabel: '2/X', odds: clamp(ox * 4.1), market: 'Halftime/Fulltime' },
        { id: `${id}-htft-12`, label: '1/2', shortLabel: '1/2', odds: clamp(o2 * 9.2), market: 'Halftime/Fulltime' },
        { id: `${id}-htft-x2`, label: 'X/2', shortLabel: 'X/2', odds: clamp(o2 * 2.4), market: 'Halftime/Fulltime' },
        { id: `${id}-htft-22`, label: '2/2', shortLabel: '2/2', odds: clamp(o2 * 1.6), market: 'Halftime/Fulltime' },
      ],
    },
    {
      id: 'home-win-both-halves',
      title: `${home} To Win Both Halves`,
      tab: 'others',
      columns: 2,
      options: [
        { id: `${id}-hwbh-y`, label: 'Yes', shortLabel: 'Yes', odds: clamp(o1 * 2.65), market: `${home} Win Both Halves` },
        { id: `${id}-hwbh-n`, label: 'No', shortLabel: 'No', odds: 1.12, market: `${home} Win Both Halves` },
      ],
    },
    {
      id: 'away-win-both-halves',
      title: `${away} To Win Both Halves`,
      tab: 'others',
      columns: 2,
      options: [
        { id: `${id}-awbh-y`, label: 'Yes', shortLabel: 'Yes', odds: clamp(o2 * 2.85), market: `${away} Win Both Halves` },
        { id: `${id}-awbh-n`, label: 'No', shortLabel: 'No', odds: 1.07, market: `${away} Win Both Halves` },
      ],
    },
    {
      id: 'home-win-either-half',
      title: `${home} To Win Either Half`,
      tab: 'others',
      columns: 2,
      options: [
        { id: `${id}-hweh-y`, label: 'Yes', shortLabel: 'Yes', odds: clamp(o1 * 0.72), market: `${home} Win Either Half` },
        { id: `${id}-hweh-n`, label: 'No', shortLabel: 'No', odds: clamp(2.15 + (2.5 - Math.min(2.2, o1)) * 0.25), market: `${home} Win Either Half` },
      ],
    },
    {
      id: 'away-win-either-half',
      title: `${away} To Win Either Half`,
      tab: 'others',
      columns: 2,
      options: [
        { id: `${id}-aweh-y`, label: 'Yes', shortLabel: 'Yes', odds: clamp(o2 * 0.62), market: `${away} Win Either Half` },
        { id: `${id}-aweh-n`, label: 'No', shortLabel: 'No', odds: 1.72, market: `${away} Win Either Half` },
      ],
    },
    {
      id: 'both-halves-btts',
      title: '1st/2nd Half Both Teams To Score',
      tab: 'goals',
      tabs: ['first_half'],
      columns: 2,
      options: [
        { id: `${id}-bhbtts-y`, label: 'Yes / Yes', shortLabel: 'GG/GG', odds: clamp(ov25 * 5.9), market: '1st/2nd Half BTTS' },
        { id: `${id}-bhbtts-yn`, label: 'Yes / No', shortLabel: 'GG/NG', odds: 4.8, market: '1st/2nd Half BTTS' },
        { id: `${id}-bhbtts-ny`, label: 'No / Yes', shortLabel: 'NG/GG', odds: 3.9, market: '1st/2nd Half BTTS' },
        { id: `${id}-bhbtts-nn`, label: 'No / No', shortLabel: 'NG/NG', odds: 1.56, market: '1st/2nd Half BTTS' },
      ],
    },
    {
      id: 'home-score-both-halves',
      title: `${home} To Score In Both Halves`,
      tab: 'goals',
      columns: 2,
      options: [
        { id: `${id}-hsbh-y`, label: 'Yes', shortLabel: 'Yes', odds: clamp(o1 * 1.48), market: `${home} Both Halves` },
        { id: `${id}-hsbh-n`, label: 'No', shortLabel: 'No', odds: 1.38, market: `${home} Both Halves` },
      ],
    },
    {
      id: 'away-score-both-halves',
      title: `${away} To Score In Both Halves`,
      tab: 'goals',
      columns: 2,
      options: [
        { id: `${id}-asbh-y`, label: 'Yes', shortLabel: 'Yes', odds: clamp(o2 * 1.28), market: `${away} Both Halves` },
        { id: `${id}-asbh-n`, label: 'No', shortLabel: 'No', odds: 1.22, market: `${away} Both Halves` },
      ],
    },
    {
      id: 'both-halves-o15',
      title: 'Both Halves Over 1.5',
      tab: 'goals',
      columns: 2,
      options: [
        { id: `${id}-bho15-y`, label: 'Yes', shortLabel: 'Yes', odds: clamp(ov25 * 2.85), market: 'Both Halves Over 1.5' },
        { id: `${id}-bho15-n`, label: 'No', shortLabel: 'No', odds: 1.18, market: 'Both Halves Over 1.5' },
      ],
    },
    {
      id: 'both-halves-u15',
      title: 'Both Halves Under 1.5',
      tab: 'goals',
      columns: 2,
      options: [
        { id: `${id}-bhu15-y`, label: 'Yes', shortLabel: 'Yes', odds: clamp(un25 * 1.14), market: 'Both Halves Under 1.5' },
        { id: `${id}-bhu15-n`, label: 'No', shortLabel: 'No', odds: 1.42, market: 'Both Halves Under 1.5' },
      ],
    },
    {
      id: 'ht-correct-score',
      title: '1st Half - Correct Score',
      tab: 'first_half',
      columns: 3,
      options: [
        { id: `${id}-htcs-00`, label: '0-0', shortLabel: 'HT 0-0', odds: clamp(un25 * 1.38), market: '1st Half Correct Score' },
        { id: `${id}-htcs-10`, label: '1-0', shortLabel: 'HT 1-0', odds: clamp(o1 * 2.05), market: '1st Half Correct Score' },
        { id: `${id}-htcs-01`, label: '0-1', shortLabel: 'HT 0-1', odds: clamp(o2 * 1.72), market: '1st Half Correct Score' },
        { id: `${id}-htcs-11`, label: '1-1', shortLabel: 'HT 1-1', odds: 7.4, market: '1st Half Correct Score' },
        { id: `${id}-htcs-20`, label: '2-0', shortLabel: 'HT 2-0', odds: clamp(o1 * 5.2), market: '1st Half Correct Score' },
        { id: `${id}-htcs-02`, label: '0-2', shortLabel: 'HT 0-2', odds: clamp(o2 * 4.9), market: '1st Half Correct Score' },
      ],
    },
    {
      id: 'booking-1x2',
      title: 'Booking 1X2',
      tab: 'cards_corners',
      columns: 3,
      options: [
        { id: `${id}-bk-1`, label: '1', shortLabel: home, odds: 2.38, market: 'Booking 1X2' },
        { id: `${id}-bk-x`, label: 'X', shortLabel: 'Equal', odds: 4.1, market: 'Booking 1X2' },
        { id: `${id}-bk-2`, label: '2', shortLabel: away, odds: 2.15, market: 'Booking 1X2' },
      ],
    },
    {
      id: 'first-booking',
      title: '1st Booking',
      tab: 'cards_corners',
      columns: 3,
      options: [
        { id: `${id}-fbk-1`, label: '1', shortLabel: home, odds: 1.92, market: '1st Booking' },
        { id: `${id}-fbk-0`, label: 'None', shortLabel: 'None', odds: 22.0, market: '1st Booking' },
        { id: `${id}-fbk-2`, label: '2', shortLabel: away, odds: 1.85, market: '1st Booking' },
      ],
    },
    {
      id: 'total-bookings',
      title: `Total Bookings (Yellow Card, Red Card)${liveCardsBase > 0 ? ` · Now ${liveCardsBase}` : ''}`,
      tab: 'cards_corners',
      columns: 2,
      options: [
        { id: `${id}-cd-o1`, label: `Over ${cardMain - 1}`, shortLabel: `Ov ${cardMain - 1} Cd`, odds: 1.48, market: 'Total Bookings' },
        { id: `${id}-cd-u1`, label: `Under ${cardMain - 1}`, shortLabel: `Un ${cardMain - 1} Cd`, odds: 2.48, market: 'Total Bookings' },
        { id: `${id}-cd-o2`, label: `Over ${cardMain}`, shortLabel: `Ov ${cardMain} Cd`, odds: 1.86, market: 'Total Bookings' },
        { id: `${id}-cd-u2`, label: `Under ${cardMain}`, shortLabel: `Un ${cardMain} Cd`, odds: 1.88, market: 'Total Bookings' },
        { id: `${id}-cd-o3`, label: `Over ${cardMain + 1}`, shortLabel: `Ov ${cardMain + 1} Cd`, odds: 2.55, market: 'Total Bookings' },
        { id: `${id}-cd-u3`, label: `Under ${cardMain + 1}`, shortLabel: `Un ${cardMain + 1} Cd`, odds: 1.46, market: 'Total Bookings' },
      ],
    },
    {
      id: 'red-card',
      title: 'Red Card',
      tab: 'cards_corners',
      columns: 2,
      options: [
        { id: `${id}-rc-y`, label: 'Yes', shortLabel: 'Red Card Yes', odds: 3.85, market: 'Red Card' },
        { id: `${id}-rc-n`, label: 'No', shortLabel: 'Red Card No', odds: 1.24, market: 'Red Card' },
      ],
    },
    {
      id: 'ht-booking-1x2',
      title: '1st Half - Booking 1X2',
      tab: 'cards_corners',
      tabs: ['first_half'],
      columns: 3,
      options: [
        { id: `${id}-htbk-1`, label: '1', shortLabel: `HT ${home}`, odds: 3.15, market: '1st Half Booking 1X2' },
        { id: `${id}-htbk-x`, label: 'X', shortLabel: 'HT Equal', odds: 2.02, market: '1st Half Booking 1X2' },
        { id: `${id}-htbk-2`, label: '2', shortLabel: `HT ${away}`, odds: 2.95, market: '1st Half Booking 1X2' },
      ],
    },
    {
      id: 'corner-1x2',
      title: 'Corner 1X2',
      tab: 'cards_corners',
      columns: 3,
      options: [
        { id: `${id}-cn1x2-1`, label: '1', shortLabel: home, odds: clamp(o1 * 0.8), market: 'Corner 1X2' },
        { id: `${id}-cn1x2-x`, label: 'X', shortLabel: 'Equal', odds: 7.2, market: 'Corner 1X2' },
        { id: `${id}-cn1x2-2`, label: '2', shortLabel: away, odds: clamp(o2 * 0.72), market: 'Corner 1X2' },
      ],
    },
    {
      id: 'first-corner',
      title: '1st Corner',
      tab: 'cards_corners',
      columns: 3,
      options: [
        { id: `${id}-fcn-1`, label: '1', shortLabel: home, odds: 1.72, market: '1st Corner' },
        { id: `${id}-fcn-0`, label: 'None', shortLabel: 'None', odds: 40.0, market: '1st Corner' },
        { id: `${id}-fcn-2`, label: '2', shortLabel: away, odds: 2.08, market: '1st Corner' },
      ],
    },
    {
      id: 'total-corners',
      title: `Total Corners${liveCornersBase > 0 ? ` · Now ${liveCornersBase}` : ''}`,
      tab: 'cards_corners',
      columns: 2,
      options: [
        { id: `${id}-cn-o1`, label: `Over ${cornerMain - 1}`, shortLabel: `Ov ${cornerMain - 1} Cn`, odds: 1.56, market: 'Total Corners' },
        { id: `${id}-cn-u1`, label: `Under ${cornerMain - 1}`, shortLabel: `Un ${cornerMain - 1} Cn`, odds: 2.35, market: 'Total Corners' },
        { id: `${id}-cn-o2`, label: `Over ${cornerMain}`, shortLabel: `Ov ${cornerMain} Cn`, odds: 1.88, market: 'Total Corners' },
        { id: `${id}-cn-u2`, label: `Under ${cornerMain}`, shortLabel: `Un ${cornerMain} Cn`, odds: 1.86, market: 'Total Corners' },
        { id: `${id}-cn-o3`, label: `Over ${cornerMain + 1}`, shortLabel: `Ov ${cornerMain + 1} Cn`, odds: 2.28, market: 'Total Corners' },
        { id: `${id}-cn-u3`, label: `Under ${cornerMain + 1}`, shortLabel: `Un ${cornerMain + 1} Cn`, odds: 1.58, market: 'Total Corners' },
      ],
    },
    {
      id: 'corner-range',
      title: 'Corner Range',
      tab: 'cards_corners',
      columns: 3,
      options: [
        { id: `${id}-cr-08`, label: '0-8', shortLabel: '0-8 Cn', odds: 2.62, market: 'Corner Range' },
        { id: `${id}-cr-911`, label: '9-11', shortLabel: '9-11 Cn', odds: 2.68, market: 'Corner Range' },
        { id: `${id}-cr-12p`, label: '12+', shortLabel: '12+ Cn', odds: 2.95, market: 'Corner Range' },
      ],
    },
    {
      id: 'first-goal-1x2',
      title: '1st Goal & 1X2',
      tab: 'combo',
      tabs: ['others'],
      columns: 2,
      options: [
        { id: `${id}-fg1-11`, label: `1st Goal ${home} & 1`, shortLabel: '1st 1 & Win', odds: clamp(o1 * 1.18), market: '1st Goal & 1X2' },
        { id: `${id}-fg1-1x`, label: `1st Goal ${home} & X`, shortLabel: '1st 1 & Draw', odds: 8.6, market: '1st Goal & 1X2' },
        { id: `${id}-fg1-12`, label: `1st Goal ${home} & 2`, shortLabel: '1st 1 & Lose', odds: clamp(o2 * 4.2), market: '1st Goal & 1X2' },
        { id: `${id}-fg1-22`, label: `1st Goal ${away} & 2`, shortLabel: '1st 2 & Win', odds: clamp(o2 * 1.2), market: '1st Goal & 1X2' },
      ],
    },
    {
      id: 'h2-1x2-btts',
      title: '2nd Half - 1X2 & Both Teams To Score',
      tab: 'combo',
      columns: 2,
      options: [
        { id: `${id}-h2b-1y`, label: '1 & Yes', shortLabel: '2H 1 & GG', odds: clamp(o1 * 4.2), market: '2nd Half 1X2 & BTTS' },
        { id: `${id}-h2b-1n`, label: '1 & No', shortLabel: '2H 1 & NG', odds: clamp(o1 * 1.6), market: '2nd Half 1X2 & BTTS' },
        { id: `${id}-h2b-xy`, label: 'X & Yes', shortLabel: '2H X & GG', odds: clamp(ox * 1.65), market: '2nd Half 1X2 & BTTS' },
        { id: `${id}-h2b-xn`, label: 'X & No', shortLabel: '2H X & NG', odds: clamp(ox * 1.05), market: '2nd Half 1X2 & BTTS' },
        { id: `${id}-h2b-2y`, label: '2 & Yes', shortLabel: '2H 2 & GG', odds: clamp(o2 * 4.1), market: '2nd Half 1X2 & BTTS' },
        { id: `${id}-h2b-2n`, label: '2 & No', shortLabel: '2H 2 & NG', odds: clamp(o2 * 1.55), market: '2nd Half 1X2 & BTTS' },
      ],
    },
    {
      id: 'h2-1x2-total',
      title: '2nd Half - 1X2 & Total',
      tab: 'combo',
      columns: 2,
      options: [
        { id: `${id}-h2t-1o`, label: '1 & Over 1.5', shortLabel: '2H 1 & Ov 1.5', odds: clamp(o1 * 2.1), market: '2nd Half 1X2 & Total' },
        { id: `${id}-h2t-1u`, label: '1 & Under 1.5', shortLabel: '2H 1 & Un 1.5', odds: clamp(o1 * 2.05), market: '2nd Half 1X2 & Total' },
        { id: `${id}-h2t-xo`, label: 'X & Over 1.5', shortLabel: '2H X & Ov 1.5', odds: clamp(ox * 1.62), market: '2nd Half 1X2 & Total' },
        { id: `${id}-h2t-xu`, label: 'X & Under 1.5', shortLabel: '2H X & Un 1.5', odds: clamp(ox * 1.02), market: '2nd Half 1X2 & Total' },
        { id: `${id}-h2t-2o`, label: '2 & Over 1.5', shortLabel: '2H 2 & Ov 1.5', odds: clamp(o2 * 2.05), market: '2nd Half 1X2 & Total' },
        { id: `${id}-h2t-2u`, label: '2 & Under 1.5', shortLabel: '2H 2 & Un 1.5', odds: clamp(o2 * 1.98), market: '2nd Half 1X2 & Total' },
      ],
    },
    {
      id: 'dc-btts',
      title: 'Double Chance & Both Teams To Score',
      tab: 'combo',
      columns: 2,
      options: [
        { id: `${id}-dcb-1xy`, label: '1/X & Yes', shortLabel: '1X & GG', odds: clamp(dc1X * 1.55), market: 'DC & BTTS' },
        { id: `${id}-dcb-1xn`, label: '1/X & No', shortLabel: '1X & NG', odds: clamp(dc1X * 2.12), market: 'DC & BTTS' },
        { id: `${id}-dcb-x2y`, label: 'X/2 & Yes', shortLabel: 'X2 & GG', odds: clamp(dcX2 * 1.52), market: 'DC & BTTS' },
        { id: `${id}-dcb-x2n`, label: 'X/2 & No', shortLabel: 'X2 & NG', odds: clamp(dcX2 * 2.28), market: 'DC & BTTS' },
        { id: `${id}-dcb-12y`, label: '1/2 & Yes', shortLabel: '12 & GG', odds: clamp(dc12 * 1.65), market: 'DC & BTTS' },
        { id: `${id}-dcb-12n`, label: '1/2 & No', shortLabel: '12 & NG', odds: clamp(dc12 * 2.38), market: 'DC & BTTS' },
      ],
    },
    {
      id: 'dc-total',
      title: 'Double Chance & Total',
      tab: 'combo',
      columns: 2,
      options: [
        { id: `${id}-dct-1xo25`, label: '1/X & Over 2.5', shortLabel: '1X & Ov 2.5', odds: clamp(dc1X * 1.68), market: 'DC & Total' },
        { id: `${id}-dct-1xu25`, label: '1/X & Under 2.5', shortLabel: '1X & Un 2.5', odds: clamp(dc1X * 2.25), market: 'DC & Total' },
        { id: `${id}-dct-x2o25`, label: 'X/2 & Over 2.5', shortLabel: 'X2 & Ov 2.5', odds: clamp(dcX2 * 1.72), market: 'DC & Total' },
        { id: `${id}-dct-x2u25`, label: 'X/2 & Under 2.5', shortLabel: 'X2 & Un 2.5', odds: clamp(dcX2 * 2.35), market: 'DC & Total' },
      ],
    },
    {
      id: 'ht-multigoals',
      title: '1st Half - Multigoals',
      tab: 'first_half',
      tabs: ['goals'],
      columns: 3,
      options: [
        { id: `${id}-htmg-12`, label: '1-2', shortLabel: 'HT 1-2', odds: 1.56, market: '1st Half Multigoals' },
        { id: `${id}-htmg-13`, label: '1-3', shortLabel: 'HT 1-3', odds: 1.38, market: '1st Half Multigoals' },
        { id: `${id}-htmg-23`, label: '2-3', shortLabel: 'HT 2-3', odds: 2.75, market: '1st Half Multigoals' },
      ],
    },
    {
      id: 'htft-total',
      title: 'Halftime/Fulltime & Total',
      tab: 'combo',
      columns: 2,
      options: [
        { id: `${id}-hft-11o`, label: '1/1 & Over 2.5', shortLabel: '1/1 & Ov 2.5', odds: clamp(o1 * 2.25), market: 'HT/FT & Total' },
        { id: `${id}-hft-11u`, label: '1/1 & Under 2.5', shortLabel: '1/1 & Un 2.5', odds: clamp(o1 * 4.4), market: 'HT/FT & Total' },
        { id: `${id}-hft-xxu`, label: 'X/X & Under 2.5', shortLabel: 'X/X & Un 2.5', odds: clamp(ox * 1.95), market: 'HT/FT & Total' },
        { id: `${id}-hft-22o`, label: '2/2 & Over 2.5', shortLabel: '2/2 & Ov 2.5', odds: clamp(o2 * 2.4), market: 'HT/FT & Total' },
      ],
    },
    {
      id: 'first-goalscorer',
      title: '1st Goalscorer',
      tab: 'player',
      columns: 2,
      options: [
        ...homeScorers.slice(0, 3).map((name, i) => ({
          id: `${id}-1gs-h${i}`,
          label: name,
          shortLabel: `1st: ${name}`,
          odds: clamp((scorerOddsBase[i] ?? 2.8) * 2.25),
          market: '1st Goalscorer',
        })),
        ...awayScorers.slice(0, 3).map((name, i) => ({
          id: `${id}-1gs-a${i}`,
          label: name,
          shortLabel: `1st: ${name}`,
          odds: clamp((awayScorerOddsBase[i] ?? 3.4) * 2.25),
          market: '1st Goalscorer',
        })),
      ],
    },
    {
      id: 'last-goalscorer',
      title: 'Last Goalscorer',
      tab: 'player',
      columns: 2,
      options: [
        ...homeScorers.slice(0, 3).map((name, i) => ({
          id: `${id}-lgs-h${i}`,
          label: name,
          shortLabel: `Last: ${name}`,
          odds: clamp((scorerOddsBase[i] ?? 2.8) * 2.25),
          market: 'Last Goalscorer',
        })),
        ...awayScorers.slice(0, 3).map((name, i) => ({
          id: `${id}-lgs-a${i}`,
          label: name,
          shortLabel: `Last: ${name}`,
          odds: clamp((awayScorerOddsBase[i] ?? 3.4) * 2.25),
          market: 'Last Goalscorer',
        })),
      ],
    },
    {
      id: 'correct-score',
      title: 'Correct Score',
      tab: 'main',
      tabs: ['goals'],
      columns: 3,
      options: [
        { id: `${id}-cs-10`, label: '1-0', shortLabel: '1-0', odds: clamp(o1 * 3.4), market: 'Correct Score' },
        { id: `${id}-cs-20`, label: '2-0', shortLabel: '2-0', odds: clamp(o1 * 4.6), market: 'Correct Score' },
        { id: `${id}-cs-21`, label: '2-1', shortLabel: '2-1', odds: clamp(o1 * 4.2), market: 'Correct Score' },
        { id: `${id}-cs-30`, label: '3-0', shortLabel: '3-0', odds: clamp(o1 * 7.8), market: 'Correct Score' },
        { id: `${id}-cs-31`, label: '3-1', shortLabel: '3-1', odds: clamp(o1 * 6.9), market: 'Correct Score' },
        { id: `${id}-cs-32`, label: '3-2', shortLabel: '3-2', odds: clamp(o1 * 9.8), market: 'Correct Score' },
        { id: `${id}-cs-00`, label: '0-0', shortLabel: '0-0', odds: clamp(ox * 3.45), market: 'Correct Score' },
        { id: `${id}-cs-11`, label: '1-1', shortLabel: '1-1', odds: clamp(ox * 1.95), market: 'Correct Score' },
        { id: `${id}-cs-22`, label: '2-2', shortLabel: '2-2', odds: clamp(ox * 3.95), market: 'Correct Score' },
        { id: `${id}-cs-01`, label: '0-1', shortLabel: '0-1', odds: clamp(o2 * 3.4), market: 'Correct Score' },
        { id: `${id}-cs-02`, label: '0-2', shortLabel: '0-2', odds: clamp(o2 * 4.8), market: 'Correct Score' },
        { id: `${id}-cs-12`, label: '1-2', shortLabel: '1-2', odds: clamp(o2 * 4.2), market: 'Correct Score' },
        { id: `${id}-cs-13`, label: '1-3', shortLabel: '1-3', odds: clamp(o2 * 7.2), market: 'Correct Score' },
        { id: `${id}-cs-23`, label: '2-3', shortLabel: '2-3', odds: clamp(o2 * 9.6), market: 'Correct Score' },
        { id: `${id}-cs-03`, label: '0-3', shortLabel: '0-3', odds: clamp(o2 * 10.5), market: 'Correct Score' },
      ],
    },
    {
      id: 'penalty-specials',
      title: 'Penalty & Match Specials',
      tab: 'others',
      columns: 2,
      options: [
        { id: `${id}-pk-y`, label: 'Penalty Awarded — Yes', shortLabel: 'Penalty Yes', odds: 2.85, market: 'Penalty' },
        { id: `${id}-pk-n`, label: 'Penalty Awarded — No', shortLabel: 'Penalty No', odds: 1.38, market: 'Penalty' },
        { id: `${id}-sp-wb`, label: 'Win From Behind — Yes', shortLabel: 'Comeback Yes', odds: 5.4, market: 'Specials' },
        { id: `${id}-sp-hsh1`, label: '1st Half Most Goals', shortLabel: '1H Most Goals', odds: 3.1, market: 'Highest Half' },
        { id: `${id}-sp-hsheq`, label: 'Equal Goals Both Halves', shortLabel: 'Equal Halves', odds: 3.4, market: 'Highest Half' },
        { id: `${id}-sp-hsh2`, label: '2nd Half Most Goals', shortLabel: '2H Most Goals', odds: 2.02, market: 'Highest Half' },
      ],
    },
  ];
}

export function countAllExtraMarkets(match: MatchItem): number {
  return buildAllMatchMarkets(match).reduce((sum, sec) => sum + sec.options.length, 0);
}
