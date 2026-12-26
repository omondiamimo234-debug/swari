import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowUpDown,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  Lock,
  Moon,
  RefreshCw,
  Search,
  SearchX,
  Share2,
  Sun,
  TrendingDown,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import { CASINO_GAMES, JACKPOT_POOLS, SPORTS_CATEGORIES } from '../data/sportsbookData';
import {
  FeaturedGameSlide,
  MOST_PLAYED_GAME_SLIDES,
  SLIDESHOW_AI_ART,
} from '../data/featuredSlides';
import type { SupportTopic } from './SupportModal';
import {
  AdminAdvertPoster,
  AdminSlidePoster,
  BetSelection,
  CasinoGame,
  FootballHubData,
  FootballResultItem,
  FootballStandingsResponse,
  JackpotPool,
  MarketGroup,
  MatchItem,
  NavSection,
  OddsOption,
  SportId,
} from '../types/sportsbook';
import { buildApiUrl } from '../utils/apiConfig';
import { safeParseJson } from '../utils/safeFetch';
import { countAllExtraMarkets } from '../utils/expandedMarkets';

const VirtualStadium3D = lazy(() =>
  import('./games/three/VirtualStadium3D').then((m) => ({ default: m.VirtualStadium3D }))
);

function parseLiveMinuteNum(liveMinute?: string): number {
  if (!liveMinute) return 45;
  const match = String(liveMinute).match(/\d+/);
  if (!match) return 45;
  return Math.max(1, Math.min(120, Number.parseInt(match[0], 10) || 45));
}

function getTeamKitColor(teamName: string, fallbackHex: string): string {
  const t = teamName.toLowerCase();
  if (/(real madrid|tottenham|spurs|leeds|seville|sevilla|fulham|valencia)/.test(t)) return '#f8fafc';
  if (/(arsenal|liverpool|manchester united|man utd|bayern|benfica|ajax|atlético|atletico|roma|milan|al ahly|simba|morocco)/.test(t)) return '#e11d48';
  if (/(chelsea|manchester city|man city|everton|inter|napoli|psg|paris|porto|leicester|lazio|marseille|leopards|blue)/.test(t)) return '#2563eb';
  if (/(dortmund|villarreal|yellow|watford|wolves|young africans|yanga|al nassr)/.test(t)) return '#f59e0b';
  if (/(sporting|celtic|betis|green|gor mahia|kenya|nigeria|palmeiras|wolfsburg)/.test(t)) return '#10b981';
  if (/(barcelona|aston villa|west ham|burnley|fiorentina)/.test(t)) return '#7c3aed';
  let hash = 0;
  for (let i = 0; i < t.length; i += 1) hash = (hash * 31 + t.charCodeAt(i)) | 0;
  const palette = ['#10b981', '#e11d48', '#2563eb', '#f59e0b', '#06b6d4', '#8b5cf6'];
  return palette[Math.abs(hash) % palette.length] || fallbackHex;
}
import {
  getLeaguePriorityRank,
  getMatchBetLock,
  isMatchOutdated,
  matchesSelectedLeague,
  OddsTrendMap,
} from '../utils/matchRules';
import { CasinoGameArtwork } from './games/CasinoGameArtwork';
import { TeamCrest } from './TeamCrest';

interface SportsViewProps {
  matches: MatchItem[];
  availableLeagues?: string[];
  liveCount?: number;
  sportCounts?: Record<string, number>;
  liveOnly?: boolean;
  isLoadingFeed?: boolean;
  lastUpdated?: string | null;
  onRefreshFeed?: () => void;
  selectedSport: SportId;
  selectedLeague: string | null;
  searchQuery: string;
  onSearchChange?: (q: string) => void;
  onSelectLeague?: (league: string | null, sport?: SportId) => void;
  oddsTrends?: OddsTrendMap;
  onSelectSport: (sport: SportId) => void;
  onClearFilters: () => void;
  onToggleSelection: (match: MatchItem, option: OddsOption) => void;
  onOpenMatch: (match: MatchItem) => void;
  onOpenCasinoGame?: (game: CasinoGame) => void;
  selections: BetSelection[];
  onNavigate: (section: NavSection) => void;
  adminSlides?: AdminSlidePoster[];
  adminAdverts?: AdminAdvertPoster[];
  megaJackpotBgUrl?: string;
  megaJackpotBgType?: 'image' | 'video';
  dailyJackpotBgUrl?: string;
  dailyJackpotBgType?: 'image' | 'video';
  jackpotPools?: JackpotPool[];
  footballHub?: FootballHubData | null;
  casinoGameImages?: Record<string, string>;
  darkMode?: boolean;
  onToggleTheme?: () => void;
  onOpenSupport?: (topic: SupportTopic) => void;
}

const MARKET_TABS: { id: MarketGroup; label: string; shortLabel: string }[] = [
  { id: '1X2', label: '1×2 / Winner', shortLabel: '1×2' },
  { id: 'DC', label: 'Double Chance', shortLabel: 'DC' },
  { id: 'OU25', label: 'Over / Under 2.5', shortLabel: 'O/U 2.5' },
  { id: 'BTTS', label: 'Both Teams', shortLabel: 'GG/NG' },
  { id: 'HT1X2', label: 'Half-time Result', shortLabel: 'HT 1×2' },
  { id: 'DNB', label: 'Draw No Bet', shortLabel: 'DNB' },
];

const PINNED_LEAGUE_TABS = [
  'Premier League',
  'EFL Championship',
  'EFL League One',
  'EFL League Two',
  'National League',
  'National League North & South',
  'LaLiga',
  'Serie A',
  'Bundesliga',
  'Ligue 1',
  'UEFA',
];

const FEATURED_LEAGUE_NAMES = [
  'Eredivisie',
  'Primeira Liga',
  'Coppa Italia',
  'Coupe de France',
  'Copa del Rey',
  'FA Cup',
];

function isVideoMedia(url?: string, mediaType?: 'image' | 'video'): boolean {
  if (mediaType === 'video') return true;
  if (!url) return false;
  return url.includes('/adaptive_video') || /\.(mp4|webm|mov|m3u8)(\?|$)/i.test(url);
}

function roundOdd(val: number): number {
  return Math.max(1.05, Number(val.toFixed(2)));
}

function getOptionsForMarket(match: MatchItem, group: MarketGroup): OddsOption[] {
  if (group === '1X2' || group === 'DC' || group === 'OU25' || group === 'BTTS') {
    return match.markets[group];
  }
  const base1x2 = match.markets['1X2'];
  const o1 = base1x2[0]?.odds || 2.1;
  const oX = base1x2[1]?.odds || 3.3;
  const o2 = base1x2[2]?.odds || 3.2;

  if (group === 'HT1X2') {
    if (base1x2.length < 3) {
      return [
        { id: 'ht-1', label: 'HT Home', shortLabel: 'HT 1', odds: roundOdd(o1 * 1.18), market: 'Half-time Result' },
        { id: 'ht-2', label: 'HT Away', shortLabel: 'HT 2', odds: roundOdd(o2 * 1.18), market: 'Half-time Result' },
      ];
    }
    return [
      { id: 'ht-1', label: 'HT 1', shortLabel: '1', odds: roundOdd(Math.max(1.35, o1 * 1.24)), market: 'Half-time Result' },
      { id: 'ht-x', label: 'HT X', shortLabel: 'X', odds: roundOdd(Math.max(1.8, oX * 0.68)), market: 'Half-time Result' },
      { id: 'ht-2', label: 'HT 2', shortLabel: '2', odds: roundOdd(Math.max(1.35, o2 * 1.24)), market: 'Half-time Result' },
    ];
  }

  // Draw No Bet
  return [
    { id: 'dnb-1', label: `${match.homeTeam} DNB`, shortLabel: '1', odds: roundOdd(Math.max(1.12, o1 * 0.74)), market: 'Draw No Bet' },
    { id: 'dnb-2', label: `${match.awayTeam} DNB`, shortLabel: '2', odds: roundOdd(Math.max(1.12, o2 * 0.74)), market: 'Draw No Bet' },
  ];
}

function formatDayTab(offset: number, nowMs: number) {
  const dt = new Date(nowMs + offset * 86_400_000);
  const key = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Nairobi' }).format(dt);
  const monthDay = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'Africa/Nairobi',
  }).format(dt);
  const weekday = new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    timeZone: 'Africa/Nairobi',
  }).format(dt);

  const label = offset === 0 ? 'Today' : offset === 1 ? 'Tomorrow' : weekday;
  return { id: key, label, sub: monthDay };
}

function splitCountdown(targetMs: number, nowMs: number) {
  const diff = Math.max(0, targetMs - nowMs);
  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    days: pad(days),
    hours: pad(hours),
    mins: pad(mins),
    secs: pad(secs),
    hasDays: days > 0,
  };
}

function formatEatKickoff(match: MatchItem): string {
  const ms = match.startTimeMs;
  if (typeof ms === 'number' && Number.isFinite(ms) && ms > 0) {
    const parts = new Intl.DateTimeFormat('en-GB', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: 'Africa/Nairobi',
    }).formatToParts(new Date(ms));
    const get = (t: string) => parts.find((p) => p.type === t)?.value || '';
    return `${get('day')}/${get('month')}, ${get('hour')}:${get('minute')}`;
  }
  return match.startTimeLabel || match.kickoff || 'Soon';
}

function formatEatNowClock(nowMs: number): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Africa/Nairobi',
  }).formatToParts(new Date(nowMs));
  const get = (t: string) => parts.find((p) => p.type === t)?.value || '';
  return `${get('day')}/${get('month')}, ${get('hour')}:${get('minute')} EAT`;
}

function formatTopPickTime(match: MatchItem): { top: string; bottom: string } {
  if (match.isLive) {
    return {
      top: `${match.homeScore ?? 0}:${match.awayScore ?? 0}`,
      bottom: match.liveMinute || 'LIVE',
    };
  }
  const ms = match.startTimeMs;
  if (!ms) {
    return { top: match.kickoff || 'Soon', bottom: 'Upcoming' };
  }
  const timeStr = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Africa/Nairobi',
  }).format(new Date(ms));
  const dateStr = new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: '2-digit',
    timeZone: 'Africa/Nairobi',
  }).format(new Date(ms));
  return { top: timeStr, bottom: dateStr };
}

function buildFinishedMatchItem(r: FootballResultItem): MatchItem {
  return {
    id: r.id,
    sport: 'football',
    league: r.league,
    country: r.country,
    leagueLogo: r.leagueLogo,
    countryLogo: r.countryLogo,
    detailPath: r.detailPath,
    homeTeam: r.homeTeam,
    awayTeam: r.awayTeam,
    homeLogo: r.homeLogo,
    awayLogo: r.awayLogo,
    kickoff: r.statusText || 'FT',
    startTimeMs: r.startTimeMs,
    startTimeLabel: r.startTimeLabel,
    isLive: false,
    isFinished: true,
    status: 'finished',
    statusText: r.statusText || 'FT',
    liveMinute: r.statusText || 'FT',
    homeScore: r.homeScore,
    awayScore: r.awayScore,
    marketCount: 0,
    source: 'sportscore',
    markets: {
      '1X2': [
        { id: `${r.id}-1`, label: 'Home Win (1)', shortLabel: '1', odds: 1.9, market: '1X2' },
        { id: `${r.id}-X`, label: 'Draw (X)', shortLabel: 'X', odds: 3.3, market: '1X2' },
        { id: `${r.id}-2`, label: 'Away Win (2)', shortLabel: '2', odds: 3.5, market: '1X2' },
      ],
      DC: [
        { id: `${r.id}-1X`, label: 'Home or Draw (1X)', shortLabel: '1X', odds: 1.28, market: 'DC' },
        { id: `${r.id}-12`, label: 'Home or Away (12)', shortLabel: '12', odds: 1.32, market: 'DC' },
        { id: `${r.id}-X2`, label: 'Draw or Away (X2)', shortLabel: 'X2', odds: 1.65, market: 'DC' },
      ],
      OU25: [
        { id: `${r.id}-O25`, label: 'Over 2.5 Goals', shortLabel: 'Ov 2.5', odds: 1.85, market: 'OU25' },
        { id: `${r.id}-U25`, label: 'Under 2.5 Goals', shortLabel: 'Un 2.5', odds: 1.9, market: 'OU25' },
      ],
      BTTS: [
        { id: `${r.id}-GG`, label: 'Both Teams Score (GG)', shortLabel: 'GG', odds: 1.78, market: 'BTTS' },
        { id: `${r.id}-NG`, label: 'No Goal-Goal (NG)', shortLabel: 'NG', odds: 1.95, market: 'BTTS' },
      ],
    },
  };
}

export const SportsView: React.FC<SportsViewProps> = ({
  matches,
  availableLeagues,
  liveCount = 0,
  sportCounts,
  liveOnly = false,
  isLoadingFeed = false,
  lastUpdated,
  onRefreshFeed,
  selectedSport,
  selectedLeague,
  searchQuery,
  onSearchChange,
  onSelectLeague,
  oddsTrends = {},
  onSelectSport,
  onClearFilters,
  onToggleSelection,
  onOpenMatch,
  onOpenCasinoGame,
  selections,
  onNavigate,
  adminSlides = [],
  adminAdverts = [],
  megaJackpotBgUrl = '',
  megaJackpotBgType = 'image',
  dailyJackpotBgUrl = '',
  dailyJackpotBgType = 'image',
  jackpotPools,
  footballHub,
  casinoGameImages,
  darkMode = true,
  onToggleTheme,
  onOpenSupport,
}) => {
  const [marketGroup, setMarketGroup] = useState<MarketGroup>('1X2');
  const [boardTab, setBoardTab] = useState<'highlights' | 'upcoming' | 'results' | 'standings'>('highlights');
  const [sortMode, setSortMode] = useState<'top_leagues' | 'start_time'>('top_leagues');
  const [selectedDateKey, setSelectedDateKey] = useState<string>('all');
  const [gamesTab, setGamesTab] = useState<'crash' | 'casino'>('crash');
  const [heroIndex, setHeroIndex] = useState(0);
  const [heroImgFailed, setHeroImgFailed] = useState<Record<string, boolean>>({});
  const [featuredLiveId, setFeaturedLiveId] = useState<string | null>(null);
  const [copiedShareKey, setCopiedShareKey] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [selectedStandingsPath, setSelectedStandingsPath] = useState<string>('');
  const [standingsData, setStandingsData] = useState<FootballStandingsResponse | null>(null);
  const [standingsLoading, setStandingsLoading] = useState(false);
  const [standingsError, setStandingsError] = useState<string | null>(null);
  const [ballPos, setBallPos] = useState<{ x: number; y: number; zone: string }>({
    x: 62,
    y: 48,
    zone: 'Attacking Third',
  });

  const handleShareUrl = async (relativeUrl: string, title: string, key: string) => {
    const shareUrl = `${window.location.origin}${relativeUrl}`;
    if (navigator.share) {
      try {
        await navigator.share({ title, url: shareUrl });
        return;
      } catch {
        // Fallback to clipboard copy
      }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(shareUrl).catch(() => {});
    }
    setCopiedShareKey(key);
    window.setTimeout(() => setCopiedShareKey((prev) => (prev === key ? null : prev)), 2200);
  };

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const pools = jackpotPools && jackpotPools.length > 0 ? jackpotPools : JACKPOT_POOLS;
  const dailyPool = pools.find((p) => p.id.includes('daily')) || pools[1] || pools[0];
  const megaPool = pools.find((p) => p.id.includes('mega')) || pools[0];

  type HeroSlideItem =
    | { kind: 'game'; id: string; slide: FeaturedGameSlide }
    | { kind: 'jackpot'; id: string; pool: JackpotPool; accent: 'amber' | 'emerald' }
    | { kind: 'admin'; id: string; slide: AdminSlidePoster };

  const heroSlides = useMemo<HeroSlideItem[]>(() => {
    const items: HeroSlideItem[] = [];
    // Active Admin custom slides appear first if published
    for (const s of adminSlides) {
      if (s.active) {
        items.push({ kind: 'admin', id: s.id, slide: s });
      }
    }
    // Lead with the #1 & #2 Most-Played Games (Aviator & JetX) with AI artwork & real game links
    if (MOST_PLAYED_GAME_SLIDES[0]) {
      items.push({ kind: 'game', id: MOST_PLAYED_GAME_SLIDES[0].id, slide: MOST_PLAYED_GAME_SLIDES[0] });
    }
    if (MOST_PLAYED_GAME_SLIDES[1]) {
      items.push({ kind: 'game', id: MOST_PLAYED_GAME_SLIDES[1].id, slide: MOST_PLAYED_GAME_SLIDES[1] });
    }
    if (dailyPool) {
      items.push({ kind: 'jackpot', id: `jp-${dailyPool.id}`, pool: dailyPool, accent: 'amber' });
    }
    // Avionix & 3D Virtual Football slides
    if (MOST_PLAYED_GAME_SLIDES[2]) {
      items.push({ kind: 'game', id: MOST_PLAYED_GAME_SLIDES[2].id, slide: MOST_PLAYED_GAME_SLIDES[2] });
    }
    if (MOST_PLAYED_GAME_SLIDES[3]) {
      items.push({ kind: 'game', id: MOST_PLAYED_GAME_SLIDES[3].id, slide: MOST_PLAYED_GAME_SLIDES[3] });
    }
    if (megaPool && megaPool.id !== dailyPool?.id) {
      items.push({ kind: 'jackpot', id: `jp-${megaPool.id}`, pool: megaPool, accent: 'emerald' });
    }
    // Spaceman slide
    if (MOST_PLAYED_GAME_SLIDES[4]) {
      items.push({ kind: 'game', id: MOST_PLAYED_GAME_SLIDES[4].id, slide: MOST_PLAYED_GAME_SLIDES[4] });
    }
    return items;
  }, [dailyPool, megaPool, adminSlides]);

  useEffect(() => {
    if (heroSlides.length <= 1) return;
    const id = window.setInterval(() => {
      setHeroIndex((idx) => (idx + 1) % heroSlides.length);
    }, 5500);
    return () => window.clearInterval(id);
  }, [heroSlides.length]);

  useEffect(() => {
    if (heroIndex >= heroSlides.length) {
      setHeroIndex(0);
    }
  }, [heroSlides.length, heroIndex]);

  const dayTabs = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => formatDayTab(i, nowMs));
  }, [Math.floor(nowMs / 3600_000)]);

  const leagueLogoMap = useMemo(() => {
    const logos = new Map<string, string>();
    if (footballHub) {
      for (const item of [...footballHub.topLeagues, ...footballHub.topCompetitions]) {
        if (item.logo) logos.set(item.name.toLowerCase(), item.logo);
      }
    }
    for (const m of matches) {
      if (m.leagueLogo && !logos.has(m.league.toLowerCase())) {
        logos.set(m.league.toLowerCase(), m.leagueLogo);
      }
    }
    // Map pinned tabs cleanly to matched competition logos
    const laLigaLogo = logos.get('laliga') || logos.get('la liga');
    if (laLigaLogo) logos.set('laliga', laLigaLogo);
    const uefaLogo =
      logos.get('uefa') ||
      logos.get('uefa champions league') ||
      logos.get('champions league') ||
      logos.get('uefa europa league');
    if (uefaLogo) logos.set('uefa', uefaLogo);
    return logos;
  }, [matches, footballHub]);

  const leaguePills = useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of matches) {
      counts.set(m.league, (counts.get(m.league) || 0) + 1);
    }
    for (const name of availableLeagues || []) {
      if (name && !counts.has(name)) {
        counts.set(name, 1);
      }
    }

    const ordered: string[] = [...PINNED_LEAGUE_TABS];
    const coveredByPinned = (leagueName: string) =>
      PINNED_LEAGUE_TABS.some((pin) => matchesSelectedLeague(leagueName, pin));

    for (const name of FEATURED_LEAGUE_NAMES) {
      const found = Array.from(counts.keys()).find(
        (k) =>
          !coveredByPinned(k) &&
          k.toLowerCase().replace(/\s+/g, '') === name.toLowerCase().replace(/\s+/g, '')
      );
      if (found && !ordered.includes(found)) ordered.push(found);
    }
    const remaining = Array.from(counts.entries())
      .filter(([name]) => !ordered.includes(name) && !coveredByPinned(name))
      .sort((a, b) => b[1] - a[1])
      .map(([name]) => name)
      .slice(0, 6);
    return [...ordered, ...remaining];
  }, [matches, availableLeagues]);

  const showFootballHubTabs =
    !liveOnly && (selectedSport === 'all' || selectedSport === 'football') && Boolean(footballHub);

  const effectiveBoardTab =
    !showFootballHubTabs && (boardTab === 'results' || boardTab === 'standings')
      ? 'highlights'
      : boardTab;

  const standingsCompetitions = useMemo(() => {
    if (!footballHub) return [];
    const seen = new Set<string>();
    return [...footballHub.topLeagues, ...footballHub.topCompetitions].filter((item) => {
      if (seen.has(item.path)) return false;
      seen.add(item.path);
      return true;
    });
  }, [footballHub]);

  useEffect(() => {
    if (effectiveBoardTab !== 'standings') return;
    const activePath = selectedStandingsPath || standingsCompetitions[0]?.path || '';
    if (!activePath) return;
    if (!selectedStandingsPath) {
      setSelectedStandingsPath(activePath);
    }
    let cancelled = false;
    setStandingsLoading(true);
    setStandingsError(null);
    fetch(buildApiUrl('/api/sportsbook/standings', { path: activePath }))
      .then((res) => safeParseJson<FootballStandingsResponse>(res))
      .then((json) => {
        if (cancelled) return;
        if (json?.ok) {
          setStandingsData(json);
        } else {
          setStandingsError('Standings table unavailable for this competition right now.');
        }
      })
      .catch(() => {
        if (!cancelled) setStandingsError('Unable to load standings table.');
      })
      .finally(() => {
        if (!cancelled) setStandingsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [effectiveBoardTab, selectedStandingsPath, standingsCompetitions]);

  const filteredRecentResults = useMemo(() => {
    const list = footballHub?.recentResults || [];
    const q = searchQuery.trim().toLowerCase();
    return list.filter((r) => {
      if (selectedLeague && !matchesSelectedLeague(r.league, selectedLeague, r.country)) {
        return false;
      }
      if (q) {
        return (
          r.homeTeam.toLowerCase().includes(q) ||
          r.awayTeam.toLowerCase().includes(q) ||
          r.league.toLowerCase().includes(q) ||
          r.country.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [footballHub, selectedLeague, searchQuery]);

  const todayEatKey = dayTabs[0]?.id || '';
  const eatNowClock = useMemo(() => formatEatNowClock(nowMs), [Math.floor(nowMs / 30_000)]);

  const topPicksMatches = useMemo(() => {
    if (liveOnly) return [];
    const fmtDay = (ms: number) =>
      new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Nairobi' }).format(new Date(ms));

    return matches
      .filter((m) => !m.isLive && !isMatchOutdated(m, nowMs))
      .sort((a, b) => {
        const aToday = typeof a.startTimeMs === 'number' && fmtDay(a.startTimeMs) === todayEatKey ? 0 : 1;
        const bToday = typeof b.startTimeMs === 'number' && fmtDay(b.startTimeMs) === todayEatKey ? 0 : 1;
        if (aToday !== bToday) return aToday - bToday;
        const aRank = getLeaguePriorityRank(a.league, a.country, a.boosted);
        const bRank = getLeaguePriorityRank(b.league, b.country, b.boosted);
        if (aRank !== bRank) return aRank - bRank;
        return (a.startTimeMs || 0) - (b.startTimeMs || 0);
      })
      .slice(0, 10);
  }, [matches, liveOnly, todayEatKey, Math.floor(nowMs / 60_000)]);

  const carouselGames = useMemo(() => {
    const sortLiveFirst = (arr: CasinoGame[]) =>
      [...arr].sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)));
    if (gamesTab === 'crash') {
      return sortLiveFirst(CASINO_GAMES.filter((g) => g.category === 'crash'));
    }
    return sortLiveFirst(CASINO_GAMES.filter((g) => g.category !== 'crash'));
  }, [gamesTab]);

  const filteredBoardMatches = useMemo(() => {
    const fmtDay = (ms: number) =>
      new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Nairobi' }).format(new Date(ms));

    const list = matches.filter((m) => {
      if (liveOnly && !m.isLive) return false;
      // Hide playing live games on home dashboard until clicking Live
      if (!liveOnly && m.isLive) return false;
      // Drop any past-kickoff or outdated games immediately in real time
      if (!liveOnly && isMatchOutdated(m, nowMs)) return false;
      if (!liveOnly && selectedDateKey !== 'all') {
        if (typeof m.startTimeMs === 'number') {
          if (fmtDay(m.startTimeMs) !== selectedDateKey) return false;
        } else if (selectedDateKey !== todayEatKey) {
          return false;
        }
      }
      return true;
    });

    if (liveOnly) {
      return [...list].sort((a, b) => {
        const aRank = getLeaguePriorityRank(a.league, a.country, a.boosted);
        const bRank = getLeaguePriorityRank(b.league, b.country, b.boosted);
        if (aRank !== bRank) return aRank - bRank;
        return (a.startTimeMs || 0) - (b.startTimeMs || 0);
      });
    }

    if (sortMode === 'start_time' || boardTab === 'upcoming') {
      return [...list].sort((a, b) => (a.startTimeMs || 0) - (b.startTimeMs || 0));
    }

    return [...list].sort((a, b) => {
      const aToday = typeof a.startTimeMs === 'number' && fmtDay(a.startTimeMs) === todayEatKey ? 0 : 1;
      const bToday = typeof b.startTimeMs === 'number' && fmtDay(b.startTimeMs) === todayEatKey ? 0 : 1;
      if (aToday !== bToday) return aToday - bToday;
      const aRank = getLeaguePriorityRank(a.league, a.country, a.boosted);
      const bRank = getLeaguePriorityRank(b.league, b.country, b.boosted);
      if (aRank !== bRank) return aRank - bRank;
      return (a.startTimeMs || 0) - (b.startTimeMs || 0);
    });
  }, [matches, liveOnly, boardTab, sortMode, selectedDateKey, todayEatKey, Math.floor(nowMs / 60_000)]);

  const liveMatches = matches.filter((m) => m.isLive);
  const spotlightLive =
    liveMatches.find((m) => m.id === featuredLiveId) || liveMatches[0] || null;
  const prevSpotlightScoreRef = useRef<{ id: string; home: number; away: number } | null>(null);

  useEffect(() => {
    if (!liveOnly || !spotlightLive) return;
    const hScore = spotlightLive.homeScore ?? 0;
    const aScore = spotlightLive.awayScore ?? 0;
    const prev = prevSpotlightScoreRef.current;

    // Trigger real GOAL animation on the 3D pitch whenever the live score changes!
    if (prev && prev.id === spotlightLive.id) {
      if (hScore > prev.home) {
        setBallPos({
          x: 94,
          y: 50,
          zone: `GOAL! ${spotlightLive.homeTeam} scores (${hScore}-${aScore})!`,
        });
      } else if (aScore > prev.away) {
        setBallPos({
          x: 6,
          y: 50,
          zone: `GOAL! ${spotlightLive.awayTeam} scores (${hScore}-${aScore})!`,
        });
      }
    }
    prevSpotlightScoreRef.current = { id: spotlightLive.id, home: hScore, away: aScore };

    const id = window.setInterval(() => {
      // Bias attack momentum subtly toward the team currently pushing/leading while tracking live play
      const scoreBias = Math.max(-10, Math.min(10, (hScore - aScore) * 4));
      const nextX = Math.max(12, Math.min(88, 18 + Math.round(Math.random() * 64) + scoreBias));
      const nextY = 18 + Math.round(Math.random() * 64);
      const zone =
        nextX > 66
          ? `${spotlightLive.homeTeam} Dangerous Attack · ${spotlightLive.liveMinute || 'LIVE'}`
          : nextX < 34
          ? `${spotlightLive.awayTeam} Counter Attack · ${spotlightLive.liveMinute || 'LIVE'}`
          : `Midfield Build-Up · ${spotlightLive.homeTeam} vs ${spotlightLive.awayTeam}`;
      setBallPos({ x: nextX, y: nextY, zone });
    }, 1500);
    return () => window.clearInterval(id);
  }, [liveOnly, spotlightLive?.id, spotlightLive?.homeScore, spotlightLive?.awayScore, spotlightLive?.liveMinute, spotlightLive?.homeTeam, spotlightLive?.awayTeam]);

  const isSelected = (matchId: string, optionId: string) =>
    selections.some((s) => s.id === `${matchId}:${optionId}`);

  const columnHeaders =
    marketGroup === '1X2' || marketGroup === 'HT1X2'
      ? ['1', 'X', '2']
      : marketGroup === 'DC'
      ? ['1X', '12', 'X2']
      : marketGroup === 'OU25'
      ? ['Over 2.5', 'Under 2.5']
      : marketGroup === 'DNB'
      ? ['1 (DNB)', '2 (DNB)']
      : ['GG', 'NG'];

  const activeSlide = heroSlides[heroIndex];
  const activeAdverts = useMemo(
    () => adminAdverts.filter((a) => a.active),
    [adminAdverts]
  );
  const [advertSlideIdx, setAdvertSlideIdx] = useState(0);
  const [advertPaused, setAdvertPaused] = useState(false);

  useEffect(() => {
    if (advertSlideIdx >= activeAdverts.length) {
      setAdvertSlideIdx(0);
    }
  }, [activeAdverts.length, advertSlideIdx]);

  useEffect(() => {
    if (activeAdverts.length <= 1 || advertPaused) return;
    const timer = window.setInterval(() => {
      setAdvertSlideIdx((prev) => (prev + 1) % activeAdverts.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [activeAdverts.length, advertPaused]);

  const activeAdvert = activeAdverts[advertSlideIdx] || activeAdverts[0];

  const openFeaturedGameSlide = (slide: FeaturedGameSlide) => {
    if (slide.gameId) {
      const matched = CASINO_GAMES.find((g) => g.id === slide.gameId);
      if (matched && onOpenCasinoGame) {
        onOpenCasinoGame(matched);
        return;
      }
    }
    if (slide.section) {
      onNavigate(slide.section);
      return;
    }
    onNavigate('casino');
  };

  const navigateTarget = (rawTarget: string) => {
    const t = (rawTarget || 'sports').trim();
    if (t.startsWith('http://') || t.startsWith('https://')) {
      window.location.assign(t);
      return;
    }
    if (t === 'support' || t.startsWith('support:') || t === '/support') {
      const topicRaw = t.includes(':') ? t.split(':')[1] : 'chat';
      const allowedTopics: SupportTopic[] = ['chat', 'help', 'faqs', 'contact', 'about', 'terms', 'privacy', 'responsible', 'download_app'];
      const topic = allowedTopics.includes(topicRaw as SupportTopic) ? (topicRaw as SupportTopic) : 'chat';
      if (onOpenSupport) {
        onOpenSupport(topic);
        return;
      }
    }
    if (t.startsWith('/casino/play/') || t.startsWith('game:')) {
      const matched = t.startsWith('game:')
        ? CASINO_GAMES.find((g) => g.id === t.slice('game:'.length))
        : CASINO_GAMES.find((g) => g.playPath === t);
      if (matched && onOpenCasinoGame) {
        onOpenCasinoGame(matched);
        return;
      }
    }
    if (t === '/virtual' || t === '/virtuals') {
      onNavigate('virtual');
      return;
    }
    if (t === '/jackpot' || t === '/jackpots') {
      onNavigate('jackpots');
      return;
    }
    if (t === '/aviator') {
      const av = CASINO_GAMES.find((g) => g.id === 'aviator');
      if (av && onOpenCasinoGame) {
        onOpenCasinoGame(av);
        return;
      }
      onNavigate('aviator');
      return;
    }
    const cleanSec = t.replace(/^\/+/, '');
    const valid: NavSection[] = ['sports', 'live', 'jackpots', 'casino', 'virtual', 'aviator', 'mybets', 'profile'];
    onNavigate(valid.includes(cleanSec as NavSection) ? (cleanSec as NavSection) : 'sports');
  };

  return (
    <div className="flex flex-col gap-4 sm:gap-5 min-w-0">
      <h1 className="sr-only">
        {liveOnly
          ? 'SwariBet Live Betting Games — Real-Time In-Play Sports Odds'
          : 'SwariBet — Sports Betting Games, Live Odds, Jackpots & Aviator'}
      </h1>
      {/* Top Horizontal Sports & Games Filter Bar (Phone & Laptop — Live & Pre-Match) */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
        {!liveOnly && (
          <button
            type="button"
            onClick={() => onNavigate('live')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full border border-[#EF4444]/40 bg-[#EF4444]/10 text-[#EF4444] text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer min-h-[38px]"
          >
            <span className="w-2 h-2 rounded-full bg-[#EF4444] animate-pulse" />
            <span>Live</span>
            <span className="px-1.5 py-0.5 rounded bg-[#EF4444] text-white font-mono text-[10px] leading-none tabular-nums">
              {liveCount || liveMatches.length}
            </span>
          </button>
        )}

        {SPORTS_CATEGORIES.map((cat) => {
          const active = selectedSport === cat.id;
          const cnt = sportCounts?.[cat.id] ?? 0;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => onSelectSport(cat.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer min-h-[38px] ${
                active
                  ? 'bg-[#A3F500] text-[#071426] font-extrabold shadow-[0_2px_10px_rgba(163,245,0,0.28)]'
                  : 'bg-white dark:bg-[#14243A] border border-slate-200 dark:border-[#30445F] text-slate-700 dark:text-slate-200 hover:border-[#A3F500]/60'
              }`}
            >
              <span>{cat.label}</span>
              {sportCounts && (liveOnly || cnt > 0) && (
                <span
                  className={`font-mono text-[10px] tabular-nums ${
                    active ? 'text-[#071426]/80 font-extrabold' : 'text-[#A3F500] font-bold'
                  }`}
                >
                  {cnt}
                </span>
              )}
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => onNavigate('virtual')}
          className="px-3.5 py-2 rounded-full bg-white dark:bg-[#14243A] border border-slate-200 dark:border-[#30445F] text-slate-700 dark:text-slate-200 hover:border-[#A3F500]/60 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer min-h-[38px]"
        >
          Virtuals
        </button>

        {!liveOnly && (
          <button
            type="button"
            onClick={() => onNavigate('aviator')}
            className="px-3.5 py-2 rounded-full bg-white dark:bg-[#14243A] border border-slate-200 dark:border-[#30445F] text-slate-700 dark:text-slate-200 hover:border-[#A3F500]/60 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer min-h-[38px]"
          >
            Aviator
          </button>
        )}

        {!liveOnly && onToggleTheme && (
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={darkMode ? 'Light mode' : 'Dark mode'}
            className="ml-auto inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-white dark:bg-[#14243A] border border-slate-200 dark:border-[#30445F] text-slate-700 dark:text-slate-200 hover:border-[#A3F500]/50 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer min-h-[38px]"
          >
            {darkMode ? <Sun className="w-3.5 h-3.5 text-[#FFB020]" /> : <Moon className="w-3.5 h-3.5" />}
            <span>{darkMode ? 'Light mode' : 'Dark mode'}</span>
          </button>
        )}
      </div>

      {/* Live In-Play Animated Pitch Radar (exclusively on /live) */}
      {liveOnly && spotlightLive && (
        <section
          aria-label="Live Match Center"
          className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-[#071426] overflow-hidden shadow-lg"
        >
          <div className="p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
            <div className="lg:col-span-5 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#EF4444]">
                  <Activity className="w-4 h-4" />
                  <span>Live Match Tracker · {spotlightLive.league}</span>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenMatch(spotlightLive)}
                  className="text-xs font-semibold text-[#00B8FF] hover:underline cursor-pointer whitespace-nowrap"
                >
                  Open Markets
                </button>
              </div>

              <div className="flex items-center justify-between gap-3 py-2 border-y border-[#30445F]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <TeamCrest
                    name={spotlightLive.homeTeam}
                    logo={spotlightLive.homeLogo}
                    size="lg"
                  />
                  <span className="text-sm font-bold text-white truncate">
                    {spotlightLive.homeTeam}
                  </span>
                </div>
                <div className="px-3 py-1 rounded-lg bg-[#14243A] border border-[#30445F] font-mono text-lg font-extrabold text-[#A3F500] tabular-nums shrink-0">
                  {spotlightLive.homeScore ?? 0} - {spotlightLive.awayScore ?? 0}
                </div>
                <div className="flex items-center gap-2.5 min-w-0 justify-end">
                  <span className="text-sm font-bold text-white truncate text-right">
                    {spotlightLive.awayTeam}
                  </span>
                  <TeamCrest
                    name={spotlightLive.awayTeam}
                    logo={spotlightLive.awayLogo}
                    size="lg"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between text-xs text-[#AAB6C8]">
                <span className="font-mono text-[#EF4444] font-semibold">
                  Clock: {spotlightLive.liveMinute || "12'"}
                </span>
                <span className="truncate">{ballPos.zone}</span>
              </div>

              {liveMatches.length > 1 && (
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-1">
                  {liveMatches.slice(0, 5).map((lm) => (
                    <button
                      key={lm.id}
                      type="button"
                      onClick={() => setFeaturedLiveId(lm.id)}
                      className={`px-2.5 py-1.5 rounded-md text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
                        lm.id === spotlightLive.id
                          ? 'bg-[#A3F500] text-[#071426] font-bold'
                          : 'bg-[#14243A] text-slate-200 border border-[#30445F] hover:border-[#A3F500]/50'
                      }`}
                    >
                      {lm.homeTeam} vs {lm.awayTeam}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-7">
              {(() => {
                const homeKit = getTeamKitColor(spotlightLive.homeTeam, '#10b981');
                let awayKit = getTeamKitColor(spotlightLive.awayTeam, '#e11d48');
                if (awayKit === homeKit) {
                  awayKit = homeKit === '#e11d48' ? '#2563eb' : '#e11d48';
                }
                const activeSide = ballPos.x >= 50 ? spotlightLive.homeTeam : spotlightLive.awayTeam;
                return (
                  <Suspense
                    fallback={
                      <div className="h-60 sm:h-64 rounded-xl border border-emerald-500/30 bg-[#071A12] flex items-center justify-center text-xs font-mono text-emerald-300">
                        Loading Live 3D Match Tracker...
                      </div>
                    }
                  >
                    <VirtualStadium3D
                      ballX={ballPos.x}
                      ballY={ballPos.y}
                      homeTeam={spotlightLive.homeTeam}
                      awayTeam={spotlightLive.awayTeam}
                      homeScore={spotlightLive.homeScore ?? 0}
                      awayScore={spotlightLive.awayScore ?? 0}
                      homeColor={homeKit}
                      awayColor={awayKit}
                      minute={parseLiveMinuteNum(spotlightLive.liveMinute)}
                      isPlaying={true}
                      eventText={ballPos.zone}
                      activePlayer={activeSide}
                      heightClass="h-60 sm:h-64 lg:h-72"
                    />
                  </Suspense>
                );
              })()}
            </div>
          </div>
        </section>
      )}

      {/* Hero Slideshow: Most-Played Games + Live Jackpots + Admin Posters */}
      {!liveOnly && activeSlide && (
        <section
          aria-label="Most Played Games, Jackpots and Featured Promotions"
          className="relative overflow-hidden rounded-2xl border border-slate-200 dark:border-[#30445F] bg-[#101F33] min-h-[220px] sm:min-h-[268px] shadow-xl"
        >
          {activeSlide.kind === 'game' ? (
            <div className="relative min-h-[220px] sm:min-h-[268px] flex items-end bg-[#071426]">
              {!heroImgFailed[activeSlide.id] ? (
                <img
                  key={activeSlide.slide.imageUrl}
                  src={activeSlide.slide.imageUrl}
                  alt={activeSlide.slide.title}
                  loading="eager"
                  decoding="async"
                  fetchPriority="high"
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setHeroImgFailed((prev) => ({ ...prev, [activeSlide.id]: true }))
                  }
                  className="absolute inset-0 w-full h-full object-cover object-center animate-cinema-kenburns"
                />
              ) : (
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-br from-[#14243A] via-[#101F33] to-[#071426]"
                />
              )}
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-r from-[#071426]/95 via-[#071426]/70 to-[#071426]/20"
              />
              <div
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#071426]/95 to-transparent"
              />
              <div className="relative z-10 w-full p-4 sm:p-6 flex flex-col justify-between gap-4">
                <div className="max-w-xl">
                  <div className="text-[11px] font-bold tracking-wide text-[#FFB020]">
                    {activeSlide.slide.kicker}
                  </div>
                  <h2 className="text-xl sm:text-3xl font-extrabold text-white mt-1 leading-tight tracking-tight [text-wrap:balance]">
                    {activeSlide.slide.title}
                  </h2>
                  <p className="text-xs sm:text-sm text-[#AAB6C8] mt-1.5 line-clamp-2 max-w-lg">
                    {activeSlide.slide.subtitle}
                  </p>
                  <div className="mt-2 text-[11px] font-medium text-[#A3F500]">
                    {activeSlide.slide.meta}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {heroSlides.map((sl, idx) => (
                      <button
                        key={sl.id}
                        type="button"
                        aria-label={`Slide ${idx + 1}`}
                        onClick={() => setHeroIndex(idx)}
                        className={`h-1.5 rounded-full transition-all cursor-pointer ${
                          idx === heroIndex ? 'w-7 bg-[#A3F500]' : 'w-2 bg-white/35 hover:bg-white/60'
                        }`}
                      />
                    ))}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void handleShareUrl(
                          activeSlide.slide.href,
                          `${activeSlide.slide.title} — SwariBet`,
                          `slide-${activeSlide.id}`
                        )
                      }
                      aria-label={`Copy real link for ${activeSlide.slide.title}`}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#14243A]/90 hover:bg-[#172A42] border border-[#30445F] text-white text-xs font-semibold cursor-pointer min-h-[38px] whitespace-nowrap shrink-0"
                    >
                      {copiedShareKey === `slide-${activeSlide.id}` ? (
                        <Check className="w-3.5 h-3.5 text-[#22C55E]" />
                      ) : (
                        <Share2 className="w-3.5 h-3.5 text-[#00B8FF]" />
                      )}
                      <span>{copiedShareKey === `slide-${activeSlide.id}` ? 'Link Copied' : 'Share Link'}</span>
                    </button>
                    <a
                      href={activeSlide.slide.href}
                      onClick={(e) => {
                        e.preventDefault();
                        openFeaturedGameSlide(activeSlide.slide);
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg sb-btn-lime text-xs sm:text-sm min-h-[38px] whitespace-nowrap shrink-0"
                    >
                      <span>{activeSlide.slide.ctaLabel}</span>
                      <ChevronRight className="w-4 h-4" />
                    </a>
                  </div>
                </div>
              </div>
            </div>
          ) : activeSlide.kind === 'jackpot' ? (
            (() => {
              const pool = activeSlide.pool;
              const targetMs = pool.closesAtMs || nowMs + 12 * 3600_000;
              const cd = splitCountdown(targetMs, nowMs);
              const isAmber = activeSlide.accent === 'amber';
              const isDailyPool = pool.id.includes('daily') || isAmber;
              const customJpBg = (isDailyPool ? dailyJackpotBgUrl : megaJackpotBgUrl).trim();
              const jpBgUrl = customJpBg || SLIDESHOW_AI_ART.jackpotVip;
              const jpBgType = customJpBg ? (isDailyPool ? dailyJackpotBgType : megaJackpotBgType) : 'image';
              const jpBgIsVideo = Boolean(jpBgUrl && isVideoMedia(jpBgUrl, jpBgType));

              return (
                <div
                  className="relative overflow-hidden p-4 sm:p-6 min-h-[220px] sm:min-h-[268px] flex flex-col justify-between bg-gradient-to-br from-[#14243A] via-[#101F33] to-[#071426]"
                >
                  {jpBgUrl && (
                    <>
                      {jpBgIsVideo ? (
                        <video
                          key={jpBgUrl}
                          src={jpBgUrl}
                          autoPlay
                          muted
                          loop
                          playsInline
                          className="absolute inset-0 w-full h-full object-cover opacity-85"
                        />
                      ) : (
                        <img
                          src={jpBgUrl}
                          alt={`${pool.title} background`}
                          loading="eager"
                          decoding="async"
                          fetchPriority="high"
                          referrerPolicy="no-referrer"
                          className="absolute inset-0 w-full h-full object-cover opacity-85"
                        />
                      )}
                      <div
                        aria-hidden="true"
                        className="absolute inset-0 bg-gradient-to-r from-[#071426]/95 via-[#071426]/70 to-[#071426]/35"
                      />
                    </>
                  )}

                  <div className="relative z-10 flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#FFB020]">
                        <Trophy className="w-3.5 h-3.5" />
                        <span>{pool.title}</span>
                      </div>
                      <div className="mt-1.5 flex items-baseline gap-1.5 text-white">
                        <span className="text-xs font-bold text-[#AAB6C8]">KES</span>
                        <span className="text-2xl sm:text-4xl font-black font-mono tabular-nums tracking-tight text-[#A3F500]">
                          {pool.prizeAmount.toLocaleString('en-KE')}
                        </span>
                      </div>
                      <p className="text-xs text-[#AAB6C8] mt-1.5">
                        {pool.fixtures.length} games · KES {pool.stakePerTicket} · {pool.bonusesNote}
                      </p>
                    </div>

                    <div className="shrink-0 text-right">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-[#AAB6C8] mb-1">
                        Closes in
                      </div>
                      <div className="flex items-center gap-1 font-mono tabular-nums">
                        {cd.hasDays && (
                          <div className="px-2 py-1 rounded-lg bg-[#071426]/80 border border-[#30445F] text-center">
                            <div className="text-sm sm:text-base font-black text-white leading-none">{cd.days}</div>
                            <div className="text-[9px] text-[#AAB6C8]">D</div>
                          </div>
                        )}
                        <div className="px-2 py-1 rounded-lg bg-[#071426]/80 border border-[#30445F] text-center">
                          <div className="text-sm sm:text-base font-black text-white leading-none">{cd.hours}</div>
                          <div className="text-[9px] text-[#AAB6C8]">H</div>
                        </div>
                        <div className="px-2 py-1 rounded-lg bg-[#071426]/80 border border-[#30445F] text-center">
                          <div className="text-sm sm:text-base font-black text-white leading-none">{cd.mins}</div>
                          <div className="text-[9px] text-[#AAB6C8]">M</div>
                        </div>
                        <div className="px-2 py-1 rounded-lg bg-[#071426]/80 border border-[#30445F] text-center">
                          <div className="text-sm sm:text-base font-black text-white leading-none">{cd.secs}</div>
                          <div className="text-[9px] text-[#AAB6C8]">S</div>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="relative z-10 mt-4 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-1.5">
                      {heroSlides.map((sl, idx) => (
                        <button
                          key={sl.id}
                          type="button"
                          aria-label={`Slide ${idx + 1}`}
                          onClick={() => setHeroIndex(idx)}
                          className={`h-1.5 rounded-full transition-all cursor-pointer ${
                            idx === heroIndex ? 'w-6 bg-[#A3F500]' : 'w-2 bg-white/30 hover:bg-white/50'
                          }`}
                        />
                      ))}
                    </div>

                    <a
                      href="/jackpot"
                      onClick={(e) => {
                        e.preventDefault();
                        onNavigate('jackpots');
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg sb-btn-lime text-xs min-h-[38px] whitespace-nowrap shrink-0"
                    >
                      <span>Play · KES {pool.stakePerTicket}</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              );
            })()
          ) : (
            <div className="relative aspect-[16/6] min-h-[175px] max-h-[275px] flex items-end bg-[#071426] rounded-2xl overflow-hidden border border-[#30445F]">
              {!heroImgFailed[activeSlide.id] && activeSlide.slide.imageUrl ? (
                isVideoMedia(activeSlide.slide.imageUrl, activeSlide.slide.mediaType) ? (
                  <video
                    src={activeSlide.slide.imageUrl}
                    autoPlay
                    muted
                    loop
                    playsInline
                    onError={() =>
                      setHeroImgFailed((prev) => ({ ...prev, [activeSlide.id]: true }))
                    }
                    className="absolute inset-0 w-full h-full object-cover object-center"
                  />
                ) : (
                  <img
                    src={activeSlide.slide.imageUrl}
                    alt={activeSlide.slide.title}
                    referrerPolicy="no-referrer"
                    onError={() =>
                      setHeroImgFailed((prev) => ({ ...prev, [activeSlide.id]: true }))
                    }
                    className="absolute inset-0 w-full h-full object-cover object-center"
                  />
                )
              ) : (
                <img
                  src="/images/ai/swari_3d_football_live.jpg"
                  alt={activeSlide.slide.title}
                  className="absolute inset-0 w-full h-full object-cover object-center"
                />
              )}
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-r from-[#071426]/90 via-[#071426]/45 to-transparent"
              />
              <div
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#071426]/90 to-transparent"
              />

              <div className="relative z-10 w-full p-4 sm:p-6 flex flex-col justify-between gap-3">
                <div className="max-w-lg">
                  {activeSlide.slide.kicker && (
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#FFB020] drop-shadow">
                      {activeSlide.slide.kicker}
                    </div>
                  )}
                  <h2 className="text-lg sm:text-2xl font-extrabold text-white mt-0.5 leading-tight drop-shadow">
                    {activeSlide.slide.title}
                  </h2>
                  {activeSlide.slide.subtitle && (
                    <p className="text-xs sm:text-sm text-[#AAB6C8] mt-1 line-clamp-2 drop-shadow-sm">
                      {activeSlide.slide.subtitle}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-1.5">
                    {heroSlides.map((sl, idx) => (
                      <button
                        key={sl.id}
                        type="button"
                        aria-label={`Slide ${idx + 1}`}
                        onClick={() => setHeroIndex(idx)}
                        className={`h-1.5 rounded-full transition-all cursor-pointer ${
                          idx === heroIndex ? 'w-7 bg-[#A3F500]' : 'w-2 bg-white/40 hover:bg-white/70'
                        }`}
                      />
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void handleShareUrl(
                          `/?poster=${encodeURIComponent(activeSlide.slide.id)}`,
                          activeSlide.slide.title,
                          `slide-${activeSlide.slide.id}`
                        )
                      }
                      aria-label="Share poster"
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-full bg-[#14243A]/90 hover:bg-[#172A42] border border-[#30445F] text-white text-xs font-semibold cursor-pointer min-h-[38px]"
                    >
                      {copiedShareKey === `slide-${activeSlide.slide.id}` ? (
                        <Check className="w-3.5 h-3.5 text-[#22C55E]" />
                      ) : (
                        <Share2 className="w-3.5 h-3.5 text-[#00B8FF]" />
                      )}
                      <span>{copiedShareKey === `slide-${activeSlide.slide.id}` ? 'Copied' : 'Share'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => navigateTarget(activeSlide.slide.target)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full sb-btn-lime text-xs min-h-[38px]"
                    >
                      <span>{activeSlide.slide.ctaLabel || 'Play Now'}</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {heroSlides.length > 1 && (
            <div className="hidden sm:flex items-center gap-1.5 absolute top-3 right-3 z-20">
              <button
                type="button"
                aria-label="Previous slide"
                onClick={() => setHeroIndex((i) => (i - 1 + heroSlides.length) % heroSlides.length)}
                className="w-8 h-8 rounded-full bg-black/45 hover:bg-black/70 text-white flex items-center justify-center cursor-pointer border border-white/10"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Next slide"
                onClick={() => setHeroIndex((i) => (i + 1) % heroSlides.length)}
                className="w-8 h-8 rounded-full bg-black/45 hover:bg-black/70 text-white flex items-center justify-center cursor-pointer border border-white/10"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </section>
      )}

      {/* Top Picks Horizontal Card Carousel (Coming up) */}
      {!liveOnly && topPicksMatches.length > 0 && (
        <section aria-label="Top picks" className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between px-0.5">
            <div className="flex items-center gap-2">
              <Flame className="w-4 h-4 text-[#FFB020]" />
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                Top picks
              </h2>
              <span className="px-2 py-0.5 rounded-full bg-slate-200 dark:bg-[#14243A] border border-transparent dark:border-[#30445F] text-[11px] font-semibold text-slate-600 dark:text-[#AAB6C8]">
                Coming up
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                onClearFilters();
                document.getElementById('match-odds-board')?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="text-xs font-bold text-[#00B8FF] hover:underline cursor-pointer"
            >
              All matches
            </button>
          </div>

          <div className="flex items-stretch gap-3 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-1">
            {topPicksMatches.map((m) => {
              const lock = getMatchBetLock(m);
              const opts = getOptionsForMarket(m, '1X2');
              const extra = countAllExtraMarkets(m);
              const clock = formatTopPickTime(m);

              return (
                <div
                  key={`pick-${m.id}`}
                  className="snap-start w-[275px] sm:w-[300px] shrink-0 rounded-2xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-3.5 flex flex-col justify-between gap-3 shadow-sm"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="inline-flex items-center gap-1.5 font-bold uppercase tracking-wide text-slate-600 dark:text-[#AAB6C8] truncate">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          m.isLive ? 'bg-[#EF4444] animate-pulse' : 'bg-[#00B8FF]'
                        }`}
                      />
                      <span className="truncate">{m.league}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenMatch(m)}
                      className="font-mono font-semibold text-slate-500 dark:text-[#FFB020] hover:underline inline-flex items-center gap-0.5 shrink-0 cursor-pointer"
                    >
                      <span>+{extra}</span>
                      <ChevronRight className="w-3 h-3" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenMatch(m)}
                    className="grid grid-cols-3 items-center gap-2 text-center cursor-pointer"
                  >
                    <div className="flex flex-col items-center gap-1.5 min-w-0">
                      <TeamCrest name={m.homeTeam} logo={m.homeLogo} size="md" />
                      <span className="text-xs font-semibold text-slate-900 dark:text-white truncate w-full">
                        {m.homeTeam}
                      </span>
                    </div>
                    <div className="flex flex-col items-center justify-center">
                      <span
                        className={`font-mono text-sm sm:text-base font-extrabold tabular-nums ${
                          m.isLive ? 'text-[#EF4444]' : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {clock.top}
                      </span>
                      <span className="font-mono text-[10px] font-semibold text-[#AAB6C8] uppercase mt-0.5">
                        {clock.bottom}
                      </span>
                    </div>
                    <div className="flex flex-col items-center gap-1.5 min-w-0">
                      <TeamCrest name={m.awayTeam} logo={m.awayLogo} size="md" />
                      <span className="text-xs font-semibold text-slate-900 dark:text-white truncate w-full">
                        {m.awayTeam}
                      </span>
                    </div>
                  </button>

                  <div
                    className={`grid gap-1.5 ${
                      opts.length === 3 ? 'grid-cols-3' : 'grid-cols-2'
                    }`}
                  >
                    {opts.map((opt) => {
                      const active = isSelected(m.id, opt.id);
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={lock.locked}
                          onClick={() => !lock.locked && onToggleSelection(m, opt)}
                          className={`min-h-[38px] px-2 rounded-lg border flex items-center justify-between text-xs transition-colors ${
                            lock.locked
                              ? 'bg-slate-100 dark:bg-[#071426]/60 border-slate-200 dark:border-[#30445F] text-slate-400 cursor-not-allowed'
                              : active
                              ? 'bg-[#A3F500] border-[#A3F500] text-[#071426] font-extrabold shadow-[0_2px_10px_rgba(163,245,0,0.28)] cursor-pointer'
                              : 'bg-slate-50 dark:bg-[#172A42] border-slate-200 dark:border-[#30445F] text-slate-800 dark:text-white hover:border-[#A3F500]/70 cursor-pointer'
                          }`}
                        >
                          <span className={active ? 'text-[#071426]/80 font-bold' : 'text-[#AAB6C8]'}>
                            {opt.shortLabel}
                          </span>
                          <span className="font-mono font-bold tabular-nums">
                            {lock.locked ? '—' : opt.odds.toFixed(2)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Games Horizontal Carousel (Crash | Casino Switcher) */}
      {!liveOnly && (
        <section
          aria-label="Instant Crash and Casino Games"
          className="rounded-2xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-3.5 sm:p-4 flex flex-col gap-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                Games
              </h2>
              <div className="inline-flex items-center rounded-full p-0.5 bg-slate-100 dark:bg-[#071426] border border-slate-200 dark:border-[#30445F]">
                <button
                  type="button"
                  onClick={() => setGamesTab('crash')}
                  className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                    gamesTab === 'crash'
                      ? 'bg-[#A3F500] text-[#071426]'
                      : 'text-slate-600 dark:text-[#AAB6C8]'
                  }`}
                >
                  <Flame className="w-3 h-3" />
                  <span>Crash</span>
                </button>
                <button
                  type="button"
                  onClick={() => setGamesTab('casino')}
                  className={`px-3 py-1 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                    gamesTab === 'casino'
                      ? 'bg-[#A3F500] text-[#071426]'
                      : 'text-slate-600 dark:text-[#AAB6C8]'
                  }`}
                >
                  Casino
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('casino')}
              className="text-xs font-bold text-[#00B8FF] hover:underline cursor-pointer shrink-0"
            >
              View all
            </button>
          </div>

          <div className="flex items-start gap-2.5 overflow-x-auto no-scrollbar pb-1">
            {carouselGames.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() =>
                  onOpenCasinoGame
                    ? onOpenCasinoGame(g)
                    : onNavigate(g.isFlagshipAviator ? 'aviator' : 'casino')
                }
                className="w-[100px] sm:w-[116px] shrink-0 flex flex-col gap-1.5 text-left group cursor-pointer"
              >
                <div className="relative w-full aspect-square rounded-xl overflow-hidden border border-slate-200 dark:border-[#30445F] group-hover:border-[#A3F500] transition-colors">
                  <CasinoGameArtwork game={g} customImageUrl={casinoGameImages?.[g.id]} />
                  <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-[#071426]/85 border border-[#22C55E]/60 text-[#22C55E] text-[9px] font-black uppercase inline-flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#22C55E] animate-pulse" />
                    LIVE
                  </span>
                </div>
                <span className="text-[11px] sm:text-xs font-semibold text-slate-700 dark:text-slate-200 truncate w-full group-hover:text-[#A3F500]">
                  {g.title}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Admin Advert Posters 1-by-1 Compact Slideshow */}
      {!liveOnly && activeAdvert && (
        <section
          aria-label="Promotional Adverts"
          onMouseEnter={() => setAdvertPaused(true)}
          onMouseLeave={() => setAdvertPaused(false)}
          className="relative"
        >
          <div
            key={activeAdvert.id}
            role="button"
            tabIndex={0}
            onClick={() => navigateTarget(activeAdvert.target)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                navigateTarget(activeAdvert.target);
              }
            }}
            className="relative overflow-hidden rounded-2xl border border-slate-200 dark:border-[#30445F] bg-[#071426] h-[135px] sm:h-[175px] text-left flex items-end p-3.5 sm:p-4 group cursor-pointer"
          >
            {isVideoMedia(activeAdvert.imageUrl, activeAdvert.mediaType) ? (
              <video
                src={activeAdvert.imageUrl}
                autoPlay
                muted
                loop
                playsInline
                className="absolute inset-0 w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-300"
              />
            ) : (
              <img
                src={activeAdvert.imageUrl}
                alt={activeAdvert.title}
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-300"
              />
            )}
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-r from-[#071426]/90 via-[#071426]/50 to-transparent"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-[#071426]/85 via-transparent to-transparent"
            />

            <button
              type="button"
              aria-label={`Share ${activeAdvert.title}`}
              onClick={(e) => {
                e.stopPropagation();
                void handleShareUrl(
                  `/?poster=${encodeURIComponent(activeAdvert.id)}`,
                  activeAdvert.title,
                  `adv-${activeAdvert.id}`
                );
              }}
              className="absolute top-2.5 right-2.5 z-20 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#14243A]/85 hover:bg-[#172A42] border border-[#30445F] text-[11px] font-semibold text-white cursor-pointer backdrop-blur-sm"
            >
              {copiedShareKey === `adv-${activeAdvert.id}` ? (
                <Check className="w-3 h-3 text-[#22C55E]" />
              ) : (
                <Share2 className="w-3 h-3 text-[#00B8FF]" />
              )}
              <span>{copiedShareKey === `adv-${activeAdvert.id}` ? 'Copied' : 'Share'}</span>
            </button>

            {activeAdverts.length > 1 && (
              <>
                <button
                  type="button"
                  aria-label="Previous poster"
                  onClick={(e) => {
                    e.stopPropagation();
                    setAdvertSlideIdx((prev) => (prev - 1 + activeAdverts.length) % activeAdverts.length);
                  }}
                  className="hidden sm:flex absolute left-2 top-1/2 -translate-y-1/2 z-20 w-7 h-7 rounded-full bg-[#14243A]/85 hover:bg-[#172A42] border border-[#30445F] text-white items-center justify-center cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label="Next poster"
                  onClick={(e) => {
                    e.stopPropagation();
                    setAdvertSlideIdx((prev) => (prev + 1) % activeAdverts.length);
                  }}
                  className="hidden sm:flex absolute right-2 top-1/2 -translate-y-1/2 z-20 w-7 h-7 rounded-full bg-[#14243A]/85 hover:bg-[#172A42] border border-[#30445F] text-white items-center justify-center cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </>
            )}

            <div className="relative z-10 flex items-end justify-between gap-3 w-full">
              <div className="min-w-0 max-w-[75%]">
                <span className="inline-block px-2 py-0.5 rounded bg-[#FFB020] text-[#071426] text-[10px] font-black uppercase">
                  {activeAdvert.badge || 'Promo'}
                </span>
                <h3 className="text-sm sm:text-base font-extrabold text-white mt-1 truncate drop-shadow">
                  {activeAdvert.title}
                </h3>
                {activeAdvert.subtitle && (
                  <p className="text-xs text-[#AAB6C8] truncate">{activeAdvert.subtitle}</p>
                )}
              </div>
              <span className="px-3 py-1.5 rounded-full bg-[#A3F500] text-[#071426] text-xs font-extrabold shrink-0 shadow">
                {activeAdvert.ctaLabel || 'Open'}
              </span>
            </div>

            {activeAdverts.length > 1 && (
              <div className="absolute bottom-2 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5">
                {activeAdverts.map((adv, idx) => (
                  <button
                    key={adv.id}
                    type="button"
                    aria-label={`Show poster ${idx + 1}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setAdvertSlideIdx(idx);
                    }}
                    className={`h-1.5 rounded-full transition-all cursor-pointer ${
                      idx === advertSlideIdx
                        ? 'w-5 bg-[#A3F500]'
                        : 'w-1.5 bg-white/45 hover:bg-white/75'
                    }`}
                  />
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* SPORTSBOOK HEADER: Betika-Style Highlights & Upcoming + English League Pyramid + EAT Time */}
      <div
        id="match-odds-board"
        className="flex flex-col gap-3 pt-1"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center justify-between sm:justify-start gap-3">
            <div>
              <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[#A3F500]">
                <span>{liveOnly ? 'In-Play Center' : 'Highlights'}</span>
                <span className="text-[#AAB6C8] font-mono normal-case inline-flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  {eatNowClock}
                </span>
              </div>
              <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                {liveOnly ? 'Live Matches' : selectedLeague || 'Top Matches'}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {onSearchChange && (
              <div className="relative flex-1 sm:w-64">
                <Search className="w-4 h-4 text-[#AAB6C8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder="Search team or league"
                  aria-label="Search teams"
                  className="w-full pl-9 pr-3 min-h-[40px] rounded-xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] text-xs text-slate-900 dark:text-white placeholder:text-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#A3F500]"
                />
              </div>
            )}

            {onRefreshFeed && (
              <button
                type="button"
                onClick={onRefreshFeed}
                disabled={isLoadingFeed}
                aria-label="Sync odds"
                className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#14243A] text-xs font-semibold text-slate-700 dark:text-white hover:border-[#00B8FF]/60 hover:text-[#00B8FF] cursor-pointer disabled:opacity-60 shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoadingFeed ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">Sync</span>
              </button>
            )}
          </div>
        </div>

        {/* League Pyramid Strip (Premier League → EFL Championship → League One → League Two → National League → North & South → Top Europe) */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
          <button
            type="button"
            onClick={() => onSelectLeague?.(null)}
            className={`px-3 py-2 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors min-h-[36px] ${
              !selectedLeague
                ? 'bg-[#A3F500] text-[#071426] font-extrabold shadow-[0_2px_10px_rgba(163,245,0,0.25)]'
                : 'bg-white dark:bg-[#14243A] border border-slate-200 dark:border-[#30445F] text-slate-700 dark:text-slate-200 hover:border-[#A3F500]/50'
            }`}
          >
            All Leagues
          </button>
          {leaguePills.map((lg) => {
            const active =
              Boolean(selectedLeague) &&
              (selectedLeague === lg ||
                selectedLeague?.toLowerCase().replace(/[^a-z0-9]/g, '') ===
                  lg.toLowerCase().replace(/[^a-z0-9]/g, ''));
            const logo = leagueLogoMap.get(lg.toLowerCase());
            return (
              <button
                key={lg}
                type="button"
                onClick={() => onSelectLeague?.(active ? null : lg)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors min-h-[36px] ${
                  active
                    ? 'bg-[#A3F500] text-[#071426] font-extrabold shadow-[0_2px_10px_rgba(163,245,0,0.25)]'
                    : 'bg-white dark:bg-[#14243A] border border-slate-200 dark:border-[#30445F] text-slate-700 dark:text-slate-200 hover:border-[#A3F500]/50'
                }`}
              >
                {logo && (
                  <img
                    src={logo}
                    alt=""
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).style.display = 'none';
                    }}
                    className="w-4 h-4 rounded-sm object-contain shrink-0"
                  />
                )}
                <span>{lg}</span>
              </button>
            );
          })}
        </div>

        {/* SwariBet Primary Tabs (Highlights | Upcoming | Results | Tables & Scorers) */}
        {!liveOnly && (
          <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-[#30445F]">
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
              <button
                type="button"
                onClick={() => {
                  setBoardTab('highlights');
                  setSortMode('top_leagues');
                }}
                className={`relative px-3.5 py-2.5 text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer transition-colors ${
                  effectiveBoardTab === 'highlights'
                    ? 'text-emerald-700 dark:text-[#A3F500]'
                    : 'text-slate-500 dark:text-[#AAB6C8] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Highlights
                {effectiveBoardTab === 'highlights' && (
                  <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-0.5 bg-[#A3F500] rounded-full" />
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setBoardTab('upcoming');
                  setSortMode('start_time');
                }}
                className={`relative px-3.5 py-2.5 text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer transition-colors ${
                  effectiveBoardTab === 'upcoming'
                    ? 'text-emerald-700 dark:text-[#A3F500]'
                    : 'text-slate-500 dark:text-[#AAB6C8] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Upcoming
                {effectiveBoardTab === 'upcoming' && (
                  <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-0.5 bg-[#A3F500] rounded-full" />
                )}
              </button>
              {showFootballHubTabs && (
                <>
                  <button
                    type="button"
                    onClick={() => setBoardTab('results')}
                    className={`relative px-3.5 py-2.5 text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer transition-colors ${
                      effectiveBoardTab === 'results'
                        ? 'text-emerald-700 dark:text-[#A3F500]'
                        : 'text-slate-500 dark:text-[#AAB6C8] hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Results
                    {effectiveBoardTab === 'results' && (
                      <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-0.5 bg-[#A3F500] rounded-full" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setBoardTab('standings')}
                    className={`relative px-3.5 py-2.5 text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer transition-colors ${
                      effectiveBoardTab === 'standings'
                        ? 'text-emerald-700 dark:text-[#A3F500]'
                        : 'text-slate-500 dark:text-[#AAB6C8] hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Tables &amp; Scorers
                    {effectiveBoardTab === 'standings' && (
                      <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-0.5 bg-[#A3F500] rounded-full" />
                    )}
                  </button>
                </>
              )}
            </div>

            <div className="hidden sm:flex items-center gap-1.5 text-[11px] text-[#AAB6C8] shrink-0 pb-1">
              <span className="font-mono tabular-nums font-semibold text-slate-600 dark:text-white">
                {filteredBoardMatches.length} games
              </span>
              {lastUpdated && <span className="font-mono">· {lastUpdated}</span>}
            </div>
          </div>
        )}

        {/* Compact Filter Strip: Day | Sort (Top leagues / Start time) | Market (1x2, DC, O/U 2.5...) */}
        {(effectiveBoardTab === 'highlights' || effectiveBoardTab === 'upcoming') && (
          <div className="flex flex-col gap-2">
            <div className="grid grid-cols-3 gap-2">
              {!liveOnly ? (
                <label className="relative flex items-center rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#14243A] px-2.5 min-h-[38px] text-xs font-semibold text-slate-700 dark:text-white">
                  <CalendarDays className="w-3.5 h-3.5 text-[#A3F500] shrink-0 mr-1.5" />
                  <select
                    aria-label="Filter by day"
                    value={selectedDateKey}
                    onChange={(e) => setSelectedDateKey(e.target.value)}
                    className="w-full bg-transparent text-xs font-semibold text-slate-800 dark:text-white focus:outline-none cursor-pointer truncate"
                  >
                    <option value="all" className="bg-white dark:bg-[#101F33]">All Days</option>
                    {dayTabs.map((d) => (
                      <option key={d.id} value={d.id} className="bg-white dark:bg-[#101F33]">
                        {d.label} ({d.sub})
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <div className="flex items-center gap-1.5 rounded-lg border border-[#EF4444]/30 bg-[#EF4444]/10 px-2.5 min-h-[38px] text-xs font-bold text-[#EF4444]">
                  <span className="w-2 h-2 rounded-full bg-[#EF4444] animate-pulse" />
                  <span>Live Now</span>
                </div>
              )}

              <label className="relative flex items-center rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#14243A] px-2.5 min-h-[38px] text-xs font-semibold text-slate-700 dark:text-white">
                <ArrowUpDown className="w-3.5 h-3.5 text-[#A3F500] shrink-0 mr-1.5" />
                <select
                  aria-label="Sort matches"
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as 'top_leagues' | 'start_time')}
                  className="w-full bg-transparent text-xs font-semibold text-slate-800 dark:text-white focus:outline-none cursor-pointer truncate"
                >
                  <option value="top_leagues" className="bg-white dark:bg-[#101F33]">Top leagues</option>
                  <option value="start_time" className="bg-white dark:bg-[#101F33]">Start time</option>
                </select>
              </label>

              <label className="relative flex items-center rounded-lg border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#14243A] px-2.5 min-h-[38px] text-xs font-semibold text-slate-700 dark:text-white">
                <select
                  aria-label="Select betting market"
                  value={marketGroup}
                  onChange={(e) => setMarketGroup(e.target.value as MarketGroup)}
                  className="w-full bg-transparent text-xs font-semibold text-slate-800 dark:text-white focus:outline-none cursor-pointer truncate"
                >
                  {MARKET_TABS.map((m) => (
                    <option key={m.id} value={m.id} className="bg-white dark:bg-[#101F33]">
                      {m.shortLabel} · {m.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {/* Quick Day Scroller + Market Shortcuts */}
            {!liveOnly && (
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                <button
                  type="button"
                  onClick={() => setSelectedDateKey(todayEatKey)}
                  className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer min-h-[32px] ${
                    selectedDateKey === todayEatKey
                      ? 'border-[#A3F500] bg-[#A3F500]/15 text-[#A3F500]'
                      : 'border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#14243A] text-slate-600 dark:text-[#AAB6C8]'
                  }`}
                >
                  Today · {dayTabs[0]?.sub}
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedDateKey(dayTabs[1]?.id || 'all')}
                  className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer min-h-[32px] ${
                    selectedDateKey === dayTabs[1]?.id
                      ? 'border-[#A3F500] bg-[#A3F500]/15 text-[#A3F500]'
                      : 'border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#14243A] text-slate-600 dark:text-[#AAB6C8]'
                  }`}
                >
                  Tomorrow · {dayTabs[1]?.sub}
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedDateKey('all')}
                  className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer min-h-[32px] ${
                    selectedDateKey === 'all'
                      ? 'border-[#A3F500] bg-[#A3F500]/15 text-[#A3F500]'
                      : 'border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#14243A] text-slate-600 dark:text-[#AAB6C8]'
                  }`}
                >
                  All Upcoming
                </button>
                <span className="h-4 w-px bg-slate-200 dark:bg-[#30445F] mx-0.5 shrink-0" />
                {MARKET_TABS.map((m) => {
                  const active = marketGroup === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setMarketGroup(m.id)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer min-h-[32px] transition-colors ${
                        active
                          ? 'bg-[#A3F500] text-[#071426] font-extrabold'
                          : 'bg-slate-100 dark:bg-[#14243A] text-slate-600 dark:text-[#AAB6C8] hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {m.shortLabel}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Football Finished Results View */}
      {effectiveBoardTab === 'results' ? (
        <div className="rounded-2xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-[#30445F] flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-[#AAB6C8]">
            <span className="font-bold text-slate-900 dark:text-white">Recent Football Results</span>
            <span className="tabular-nums font-mono">{filteredRecentResults.length} finished</span>
          </div>
          {filteredRecentResults.length === 0 ? (
            <div className="py-12 px-6 text-center text-xs text-slate-500 dark:text-[#AAB6C8]">
              No finished results matching this filter yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-[#30445F]/70">
              {filteredRecentResults.map((res) => (
                <button
                  key={res.id}
                  type="button"
                  onClick={() => onOpenMatch(buildFinishedMatchItem(res))}
                  className="w-full text-left px-3.5 sm:px-4 py-3 hover:bg-slate-50/80 dark:hover:bg-[#172A42]/60 transition-colors cursor-pointer flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1 flex flex-col gap-1.5">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-[#AAB6C8] truncate">
                      {res.leagueLogo && (
                        <img
                          src={res.leagueLogo}
                          alt=""
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            (e.currentTarget as HTMLImageElement).style.display = 'none';
                          }}
                          className="w-3.5 h-3.5 object-contain shrink-0"
                        />
                      )}
                      <span className="truncate font-medium">
                        {res.country} · {res.league}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono shrink-0">{res.startTimeLabel}</span>
                    </div>
                    <div className="grid grid-cols-1 gap-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <TeamCrest name={res.homeTeam} logo={res.homeLogo} size="sm" />
                          <span className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {res.homeTeam}
                          </span>
                        </div>
                        <span className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                          {res.homeScore}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <TeamCrest name={res.awayTeam} logo={res.awayLogo} size="sm" />
                          <span className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {res.awayTeam}
                          </span>
                        </div>
                        <span className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                          {res.awayScore}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="shrink-0 flex flex-col items-end gap-1 pl-2 border-l border-slate-100 dark:border-[#30445F]">
                    <span className="font-mono text-[11px] font-bold text-slate-500 dark:text-[#AAB6C8]">
                      {res.statusText}
                    </span>
                    <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#00B8FF]">
                      <span>Match Center</span>
                      <ChevronRight className="w-3 h-3" />
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
          <div className="px-4 py-2 border-t border-slate-200 dark:border-[#30445F] bg-slate-50/70 dark:bg-[#14243A]/70 text-[11px] text-slate-500 dark:text-[#AAB6C8] flex flex-wrap items-center justify-between gap-2">
            <span>
              Live scores &amp; results via{' '}
              <a
                href="https://sportscore.com"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#00B8FF] hover:underline font-semibold"
              >
                SportScore
              </a>
            </span>
            <span>
              Seasonal fixtures via{' '}
              <a
                href="https://github.com/openfootball/football.json"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#00B8FF] hover:underline font-semibold"
              >
                OpenFootball
              </a>{' '}
              (Public Domain)
            </span>
          </div>
        </div>
      ) : effectiveBoardTab === 'standings' ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          <div className="xl:col-span-8 rounded-2xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] overflow-hidden flex flex-col">
            <div className="p-3 sm:p-4 border-b border-slate-200 dark:border-[#30445F] flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {standingsData?.competitionName || 'League Standings'}
                </h3>
                <span className="text-[11px] font-mono text-slate-500 dark:text-[#A3F500]">
                  Live Table
                </span>
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {standingsCompetitions.map((comp) => {
                  const active = (selectedStandingsPath || standingsCompetitions[0]?.path) === comp.path;
                  return (
                    <button
                      key={comp.path}
                      type="button"
                      onClick={() => setSelectedStandingsPath(comp.path)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer min-h-[36px] border transition-colors ${
                        active
                          ? 'bg-[#A3F500] border-[#A3F500] text-[#071426] font-extrabold'
                          : 'bg-slate-50 dark:bg-[#14243A] border-slate-200 dark:border-[#30445F] text-slate-700 dark:text-slate-200 hover:border-[#A3F500]/50'
                      }`}
                    >
                      {comp.logo && (
                        <img
                          src={comp.logo}
                          alt=""
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            (e.currentTarget as HTMLImageElement).style.display = 'none';
                          }}
                          className="w-4 h-4 object-contain shrink-0"
                        />
                      )}
                      <span>{comp.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {standingsLoading ? (
              <div className="p-8 text-center text-xs text-slate-500 dark:text-[#AAB6C8]">
                Loading competition standings...
              </div>
            ) : standingsError || !standingsData || standingsData.standings.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 dark:text-[#AAB6C8]">
                {standingsError || 'Standings table unavailable for knockout stages.'}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-[#30445F] text-[11px] font-semibold text-slate-500 dark:text-[#AAB6C8] bg-slate-50/70 dark:bg-[#14243A]">
                      <th className="py-2.5 px-3 w-8">#</th>
                      <th className="py-2.5 px-2">Team</th>
                      <th className="py-2.5 px-2 text-center font-mono">P</th>
                      <th className="py-2.5 px-2 text-center font-mono">W</th>
                      <th className="py-2.5 px-2 text-center font-mono">D</th>
                      <th className="py-2.5 px-2 text-center font-mono">L</th>
                      <th className="py-2.5 px-2 text-center font-mono">GD</th>
                      <th className="py-2.5 px-3 text-right font-mono">Pts</th>
                      <th className="py-2.5 px-3 hidden sm:table-cell text-right">Form</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-[#30445F]/70">
                    {standingsData.standings.map((row) => (
                      <tr
                        key={`${row.position}-${row.team}`}
                        className="hover:bg-slate-50/80 dark:hover:bg-[#172A42]/50"
                      >
                        <td className="py-2.5 px-3 font-mono tabular-nums font-bold text-slate-500 dark:text-[#AAB6C8]">
                          {row.position}
                        </td>
                        <td className="py-2.5 px-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <TeamCrest name={row.team} logo={row.teamLogo} size="sm" />
                            <span className="font-semibold text-slate-900 dark:text-white truncate">
                              {row.team}
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 px-2 text-center font-mono tabular-nums text-slate-600 dark:text-[#AAB6C8]">
                          {row.played}
                        </td>
                        <td className="py-2.5 px-2 text-center font-mono tabular-nums text-slate-600 dark:text-[#22C55E]">
                          {row.won}
                        </td>
                        <td className="py-2.5 px-2 text-center font-mono tabular-nums text-slate-600 dark:text-[#AAB6C8]">
                          {row.drawn}
                        </td>
                        <td className="py-2.5 px-2 text-center font-mono tabular-nums text-slate-600 dark:text-[#EF4444]">
                          {row.lost}
                        </td>
                        <td className="py-2.5 px-2 text-center font-mono tabular-nums text-slate-600 dark:text-[#AAB6C8]">
                          {row.gd}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-extrabold text-slate-900 dark:text-white">
                          {row.points}
                        </td>
                        <td className="py-2.5 px-3 hidden sm:table-cell">
                          <div className="flex items-center justify-end gap-1 font-mono text-[10px] font-bold">
                            {row.form.slice(0, 5).map((f, idx) => (
                              <span
                                key={`${row.team}-f-${idx}`}
                                className={`w-4 h-4 rounded flex items-center justify-center ${
                                  f === 'W'
                                    ? 'bg-[#22C55E]/20 text-[#22C55E]'
                                    : f === 'D'
                                    ? 'bg-[#FFB020]/20 text-[#FFB020]'
                                    : 'bg-[#EF4444]/20 text-[#EF4444]'
                                }`}
                              >
                                {f}
                              </span>
                            ))}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div className="px-4 py-2 border-t border-slate-200 dark:border-[#30445F] bg-slate-50/70 dark:bg-[#14243A]/70 text-[11px] text-slate-500 dark:text-[#AAB6C8] flex flex-wrap items-center justify-between gap-2">
              {standingsData?.source === 'openfootball' ? (
                <span>
                  Computed from{' '}
                  <a
                    href="https://github.com/openfootball/football.json"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#00B8FF] hover:underline font-semibold"
                  >
                    OpenFootball
                  </a>{' '}
                  public-domain dataset (non-live seasonal records)
                </span>
              ) : (
                <span>
                  Standings &amp; player stats via{' '}
                  <a
                    href="https://sportscore.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#00B8FF] hover:underline font-semibold"
                  >
                    SportScore
                  </a>
                </span>
              )}
              <span>Updated automatically</span>
            </div>
          </div>

          <div className="xl:col-span-4 rounded-2xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-4 flex flex-col gap-3 self-start">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-[#30445F] pb-2.5">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {standingsData?.topScorers?.length ? 'Competition Top Scorers' : 'Golden Shoe Leaders'}
              </h3>
              <span className="text-[11px] font-mono text-slate-500 dark:text-[#AAB6C8]">Goals</span>
            </div>
            <div className="flex flex-col divide-y divide-slate-100 dark:divide-[#30445F]/70">
              {(standingsData?.topScorers && standingsData.topScorers.length > 0
                ? standingsData.topScorers
                : footballHub?.topScorers || []
              ).map((sc) => (
                <div
                  key={`${sc.rank}-${sc.name}`}
                  className="py-2.5 flex items-center justify-between gap-2.5 text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-5 font-mono font-bold tabular-nums text-[#AAB6C8]">
                      {sc.rank}
                    </span>
                    {sc.playerLogo && (
                      <img
                        src={sc.playerLogo}
                        alt={sc.name}
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).style.display = 'none';
                        }}
                        className="w-6 h-6 rounded-full object-cover shrink-0 border border-slate-200 dark:border-[#30445F]"
                      />
                    )}
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 dark:text-white truncate">
                        {sc.name}
                      </div>
                      {sc.team && (
                        <div className="text-[11px] text-slate-500 dark:text-[#AAB6C8] truncate">
                          {sc.team}
                        </div>
                      )}
                    </div>
                  </div>
                  <span className="font-mono font-extrabold tabular-nums text-[#FFB020] shrink-0">
                    {sc.goals}
                  </span>
                </div>
              ))}
            </div>
            <div className="pt-2 border-t border-slate-100 dark:border-[#30445F]/70 text-[10px] text-slate-500 dark:text-[#AAB6C8]">
              Player statistics powered by{' '}
              <a
                href="https://sportscore.com"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#00B8FF] hover:underline font-semibold"
              >
                SportScore
              </a>
            </div>
          </div>
        </div>
      ) : (
      /* Midnight Lime Match Odds Board */
      <div className="rounded-2xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] overflow-hidden shadow-lg">
        <div className="grid grid-cols-12 items-center gap-2 sm:gap-3 px-3 sm:px-4 py-2 border-b border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#14243A] text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-[#AAB6C8]">
          <div className="col-span-5 sm:col-span-6">{liveOnly ? 'Teams' : 'Match'}</div>
          <div
            className={`col-span-7 sm:col-span-6 grid gap-1.5 sm:gap-2 text-center ${
              columnHeaders.length === 3 ? 'grid-cols-3' : 'grid-cols-2'
            }`}
          >
            {columnHeaders.map((h) => (
              <span key={h}>{h}</span>
            ))}
          </div>
        </div>

        {isLoadingFeed && filteredBoardMatches.length === 0 ? (
          <div className="divide-y divide-slate-100 dark:divide-[#30445F]/70">
            {[1, 2, 3, 4, 5].map((row) => (
              <div key={row} className="px-4 py-4 flex items-center justify-between gap-4 animate-pulse">
                <div className="space-y-2 flex-1">
                  <div className="h-3 w-40 rounded bg-slate-200 dark:bg-[#172A42]" />
                  <div className="h-4 w-56 rounded bg-slate-200 dark:bg-[#172A42]" />
                </div>
                <div className="grid grid-cols-3 gap-2 w-48">
                  <div className="h-11 rounded-lg bg-slate-200 dark:bg-[#172A42]" />
                  <div className="h-11 rounded-lg bg-slate-200 dark:bg-[#172A42]" />
                  <div className="h-11 rounded-lg bg-slate-200 dark:bg-[#172A42]" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredBoardMatches.length === 0 ? (
          <div className="py-14 px-6 flex flex-col items-center justify-center text-center gap-3">
            <SearchX className="w-8 h-8 text-[#64748B]" />
            <div>
              <p className="text-sm font-semibold text-slate-800 dark:text-white">
                {liveOnly
                  ? 'No active live matches matching your filter right now'
                  : 'No upcoming matches found for this date or league filter'}
              </p>
              <p className="text-xs text-slate-500 dark:text-[#AAB6C8] mt-1">
                Try switching to All Days or clearing your league filter.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setSelectedDateKey('all');
                setBoardTab('highlights');
                setSortMode('top_leagues');
                onClearFilters();
              }}
              className="px-4 py-2 rounded-lg sb-btn-lime text-xs"
            >
              Show All Upcoming Matches
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-[#30445F]/70">
            {filteredBoardMatches.map((match, matchIdx) => {
              const currentOptions = getOptionsForMarket(match, marketGroup);
              const lock = getMatchBetLock(match);
              const matchTrends = oddsTrends[match.id] || {};
              const extraCount = countAllExtraMarkets(match);
              const eatTimeLabel = formatEatKickoff(match);

              // Compute smooth live MM:SS' clock from real server-synced liveMinute
              const rawLiveMin = String(match.liveMinute || '').trim();
              const parsedMin = rawLiveMin.match(/^(\d{1,3})(\+\d+)?'?$/);
              let liveClockDisplay = rawLiveMin || 'Live';
              if (match.isLive && parsedMin && match.sport === 'football' && rawLiveMin.toUpperCase() !== 'HT') {
                const baseMin = Number(parsedMin[1]) || 0;
                const extraStr = parsedMin[2] || '';
                const elapsedSec = match.liveStatsSyncedAtMs
                  ? Math.max(0, Math.min(59, Math.floor((nowMs - match.liveStatsSyncedAtMs) / 1000) % 60))
                  : Math.floor((nowMs / 1000) % 60);
                const ss = String(elapsedSec).padStart(2, '0');
                liveClockDisplay = `${baseMin}${extraStr}:${ss}'`;
              }
              const livePeriodLabel = match.isLive
                ? match.livePeriod ||
                  (match.sport === 'football'
                    ? rawLiveMin.toUpperCase() === 'HT'
                      ? 'Half time'
                      : parsedMin && Number(parsedMin[1]) > 45
                      ? '2nd half'
                      : '1st half'
                    : '')
                : '';

              const liveStatParts: string[] = [];
              if (match.isLive && typeof match.liveCorners === 'number' && match.liveCorners > 0) {
                liveStatParts.push(`${match.liveCorners} ${match.liveCorners === 1 ? 'corner' : 'corners'}`);
              }
              if (match.isLive && typeof match.liveYellows === 'number' && match.liveYellows > 0) {
                liveStatParts.push(`${match.liveYellows} ${match.liveYellows === 1 ? 'yellow' : 'yellows'}`);
              }
              if (match.isLive && typeof match.liveReds === 'number' && match.liveReds > 0) {
                liveStatParts.push(`${match.liveReds} ${match.liveReds === 1 ? 'red' : 'reds'}`);
              }

              return (
                <div
                  key={`${match.id}-${match.league || ''}-${match.startTimeMs || matchIdx}`}
                  className="transition-colors hover:bg-slate-50/80 dark:hover:bg-[#172A42]/40 px-3 sm:px-4 py-3"
                >
                  {/* Top Meta Line: Left = Country • League, Right = Period + Live Clock (or EAT Kickoff) */}
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-[#AAB6C8] mb-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {match.leagueLogo && (
                        <img
                          src={match.leagueLogo}
                          alt=""
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            (e.currentTarget as HTMLImageElement).style.display = 'none';
                          }}
                          className="w-3.5 h-3.5 object-contain shrink-0"
                        />
                      )}
                      <span className="truncate font-medium">
                        {match.country &&
                        !match.league.toLowerCase().includes(match.country.toLowerCase())
                          ? `${match.country} • ${match.league}`
                          : match.league}
                      </span>
                      {match.boosted && (
                        <span className="hidden md:inline-flex items-center gap-0.5 text-[#FFB020] font-semibold shrink-0">
                          <Flame className="w-3 h-3" /> Hot
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {lock.locked && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#EF4444]">
                          <Lock className="w-3 h-3" />
                          Locked
                        </span>
                      )}
                      {match.isLive ? (
                        <span className="inline-flex items-center gap-2 shrink-0">
                          {livePeriodLabel && livePeriodLabel !== liveClockDisplay && (
                            <span className="text-[11px] font-semibold text-slate-500 dark:text-[#AAB6C8]">
                              {livePeriodLabel}
                            </span>
                          )}
                          <span className="font-mono font-extrabold text-[#A3F500] tabular-nums">
                            {liveClockDisplay}
                          </span>
                        </span>
                      ) : (
                        <span className="font-mono font-semibold text-slate-600 dark:text-[#AAB6C8] tabular-nums">
                          {eatTimeLabel}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Middle Row: Stacked Teams Left + Crisp 1 | X | 2 Odds Right */}
                  <div className="grid grid-cols-12 items-center gap-2 sm:gap-3">
                    <button
                      type="button"
                      onClick={() => onOpenMatch(match)}
                      className="col-span-5 sm:col-span-6 min-w-0 text-left cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A3F500] rounded-lg"
                    >
                      <div className="flex items-center gap-2">
                        {match.isLive && (
                          <div className="flex flex-col gap-1.5 items-center justify-center font-mono tabular-nums text-[13px] sm:text-sm font-black text-[#A3F500] shrink-0 min-w-[18px]">
                            <span>{match.homeScore ?? 0}</span>
                            <span>{match.awayScore ?? 0}</span>
                          </div>
                        )}
                        <div className="flex flex-col gap-1.5 text-[13px] sm:text-sm font-bold text-slate-900 dark:text-white group-hover:text-[#A3F500] transition-colors min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                            <TeamCrest name={match.homeTeam} logo={match.homeLogo} size="sm" />
                            <span className="truncate">{match.homeTeam}</span>
                          </div>
                          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                            <TeamCrest name={match.awayTeam} logo={match.awayLogo} size="sm" />
                            <span className="truncate">{match.awayTeam}</span>
                          </div>
                        </div>
                      </div>
                    </button>

                    <div
                      className={`col-span-7 sm:col-span-6 grid gap-1.5 sm:gap-2 ${
                        currentOptions.length === 3 ? 'grid-cols-3' : 'grid-cols-2'
                      }`}
                    >
                      {currentOptions.map((opt) => {
                        const active = isSelected(match.id, opt.id);
                        const dir = matchTrends[opt.id];
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            disabled={lock.locked}
                            onClick={() => !lock.locked && onToggleSelection(match, opt)}
                            className={`min-h-[44px] px-1.5 sm:px-2.5 rounded-lg border text-xs flex flex-col items-center justify-center transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A3F500] ${
                              lock.locked
                                ? 'bg-slate-100 dark:bg-[#071426]/60 border-slate-200 dark:border-[#30445F] text-slate-400 dark:text-[#64748B] cursor-not-allowed opacity-65'
                                : active
                                ? 'bg-[#A3F500] border-[#A3F500] text-[#071426] font-extrabold shadow-[0_2px_10px_rgba(163,245,0,0.28)] cursor-pointer'
                                : 'bg-slate-100/90 dark:bg-[#172A42] border-slate-200/90 dark:border-[#30445F] text-slate-900 dark:text-white hover:border-[#A3F500]/70 cursor-pointer'
                            }`}
                          >
                            <span
                              className={`hidden sm:inline text-[10px] leading-none mb-1 ${
                                active
                                  ? 'text-[#071426]/80 font-bold'
                                  : 'text-slate-500 dark:text-[#AAB6C8]'
                              }`}
                            >
                              {opt.shortLabel}
                            </span>
                            <span className="inline-flex items-center gap-0.5 font-mono font-extrabold tabular-nums text-xs sm:text-[13px] leading-none">
                              {dir === 'up' && !lock.locked && (
                                <TrendingUp className={`w-2.5 h-2.5 ${active ? 'text-[#071426]' : 'text-[#22C55E]'}`} />
                              )}
                              {dir === 'down' && !lock.locked && (
                                <TrendingDown className={`w-2.5 h-2.5 ${active ? 'text-[#071426]' : 'text-[#EF4444]'}`} />
                              )}
                              <span>{lock.locked ? '—' : opt.odds.toFixed(2)}</span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Bottom Micro-Row (Real Live Stats: Corners / Yellows / Reds + "+N Markets" & Share) */}
                  <div className="mt-2 flex items-center justify-between gap-2 text-[11px]">
                    <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
                      {liveStatParts.length > 0 && (
                        <span className="text-slate-500 dark:text-[#AAB6C8] font-medium truncate">
                          {liveStatParts.join(' • ')}
                        </span>
                      )}
                      <button
                        type="button"
                        aria-label={`Share ${match.homeTeam} vs ${match.awayTeam}`}
                        onClick={() =>
                          void handleShareUrl(
                            `/match/${encodeURIComponent(match.id)}`,
                            `${match.homeTeam} vs ${match.awayTeam} | SwariBet`,
                            `match-${match.id}`
                          )
                        }
                        className="inline-flex items-center gap-1 text-[#AAB6C8] hover:text-[#00B8FF] cursor-pointer shrink-0"
                      >
                        {copiedShareKey === `match-${match.id}` ? (
                          <>
                            <Check className="w-3 h-3 text-[#22C55E]" />
                            <span className="text-[#22C55E] font-semibold">Link copied</span>
                          </>
                        ) : (
                          <>
                            <Share2 className="w-3 h-3" />
                            <span className="hidden sm:inline">Share</span>
                          </>
                        )}
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenMatch(match)}
                      className="inline-flex items-center gap-0.5 font-mono font-extrabold text-[#FFB020] hover:underline cursor-pointer shrink-0"
                    >
                      <span>+{extraCount} Markets</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
      )}
    </div>
  );
};
