import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Flame,
  Lock,
  MapPin,
  Search,
  Share2,
  Star,
  TrendingDown,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { BetSelection, FootballMatchDetails, MatchItem, OddsOption } from '../types/sportsbook';
import {
  buildAllMatchMarkets,
  countAllExtraMarkets,
  ExpandedMarketSection,
  ExpandedMarketTab,
  FOOTBALL_MARKET_TABS,
  sectionMatchesTab,
} from '../utils/expandedMarkets';
import { buildApiUrl } from '../utils/apiConfig';
import { getMatchBetLock, getMatchStatusBadge, OddsTrendMap } from '../utils/matchRules';
import { safeParseJson } from '../utils/safeFetch';
import { TeamCrest } from './TeamCrest';

const VirtualStadium3D = lazy(() =>
  import('./games/three/VirtualStadium3D').then((m) => ({ default: m.VirtualStadium3D }))
);

const FAV_MARKETS_KEY = 'swaribet_fav_markets_v1';

function readFavMarkets(): string[] {
  try {
    const raw = localStorage.getItem(FAV_MARKETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

function writeFavMarkets(ids: string[]): void {
  try {
    localStorage.setItem(FAV_MARKETS_KEY, JSON.stringify(ids.slice(0, 60)));
  } catch {
    // Ignore storage errors
  }
}

function parseLiveMinuteNum(liveMinute?: string): number {
  if (!liveMinute) return 45;
  const m = String(liveMinute).match(/\d+/);
  if (!m) return 45;
  return Math.max(1, Math.min(120, Number.parseInt(m[0], 10) || 45));
}

function getDetailTeamKitColor(teamName: string, fallbackHex: string): string {
  const t = teamName.toLowerCase();
  if (/(real madrid|tottenham|spurs|leeds|sevilla|fulham|valencia)/.test(t)) return '#f8fafc';
  if (/(arsenal|liverpool|manchester united|man utd|bayern|benfica|ajax|atletico|atlético|roma|milan|al ahly|simba|morocco)/.test(t)) return '#e11d48';
  if (/(chelsea|manchester city|man city|everton|inter|napoli|psg|paris|porto|leicester|lazio|marseille|leopards)/.test(t)) return '#2563eb';
  if (/(dortmund|villarreal|watford|wolves|yanga|al nassr)/.test(t)) return '#f59e0b';
  if (/(sporting|celtic|betis|gor mahia|kenya|nigeria|palmeiras|wolfsburg)/.test(t)) return '#10b981';
  if (/(barcelona|aston villa|west ham|burnley|fiorentina)/.test(t)) return '#7c3aed';
  let hash = 0;
  for (let i = 0; i < t.length; i += 1) hash = (hash * 31 + t.charCodeAt(i)) | 0;
  const palette = ['#10b981', '#e11d48', '#2563eb', '#f59e0b', '#06b6d4', '#8b5cf6'];
  return palette[Math.abs(hash) % palette.length] || fallbackHex;
}

interface MatchDetailViewProps {
  match: MatchItem;
  initialDetails?: FootballMatchDetails | null;
  selections: BetSelection[];
  oddsTrends?: OddsTrendMap;
  onToggleSelection: (match: MatchItem, option: OddsOption) => void;
  onBack: () => void;
}

export const MatchDetailView: React.FC<MatchDetailViewProps> = ({
  match,
  initialDetails = null,
  selections,
  oddsTrends = {},
  onToggleSelection,
  onBack,
}) => {
  const lock = getMatchBetLock(match);
  const statusBadge = getMatchStatusBadge(match);
  const hasMatchIntelligence = Boolean(
    match.detailPath || /^ls-[a-z0-9_]+-\d+$/i.test(match.id) || initialDetails
  );
  const [centerView, setCenterView] = useState<'markets' | 'stats' | 'h2h'>(
    lock.locked && hasMatchIntelligence ? 'stats' : 'markets'
  );
  const [activeTab, setActiveTab] = useState<'favourites' | 'all' | ExpandedMarketTab>('all');
  const [marketSearch, setMarketSearch] = useState('');
  const [favMarketIds, setFavMarketIds] = useState<string[]>(() => readFavMarkets());
  const [openOverrides, setOpenOverrides] = useState<Record<string, boolean>>({});
  const [ballPos, setBallPos] = useState({ x: 58, y: 46, zone: 'Midfield Control' });
  const [copiedMatch, setCopiedMatch] = useState(false);
  const [matchDetails, setMatchDetails] = useState<FootballMatchDetails | null>(initialDetails);
  const [detailsLoading, setDetailsLoading] = useState(false);

  useEffect(() => {
    setCenterView(lock.locked && hasMatchIntelligence ? 'stats' : 'markets');
    setOpenOverrides({});
    setMarketSearch('');
  }, [match.id, lock.locked, hasMatchIntelligence]);

  useEffect(() => {
    if (initialDetails) {
      setMatchDetails(initialDetails);
      return;
    }
    if (!hasMatchIntelligence) {
      setMatchDetails(null);
      return;
    }
    let cancelled = false;
    setDetailsLoading(true);
    const params: Record<string, string> = { matchId: match.id };
    if (match.detailPath) params.path = match.detailPath;
    fetch(buildApiUrl('/api/sportsbook/match-details', params))
      .then((res) => safeParseJson<FootballMatchDetails>(res))
      .then((json) => {
        if (!cancelled && json?.ok) {
          setMatchDetails(json);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setDetailsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [match.id, match.detailPath, hasMatchIntelligence, initialDetails]);

  const handleShareMatch = async () => {
    const shareUrl = `${window.location.origin}/match/${encodeURIComponent(match.id)}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${match.homeTeam} vs ${match.awayTeam} | SwariBet`,
          text: `${match.league} · ${match.startTimeLabel || match.kickoff}`,
          url: shareUrl,
        });
        return;
      } catch {
        // Fallback to clipboard
      }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(shareUrl).catch(() => {});
    }
    setCopiedMatch(true);
    window.setTimeout(() => setCopiedMatch(false), 2200);
  };

  const matchTrends = oddsTrends[match.id] || {};

  const lineupNames = useMemo(() => {
    if (!matchDetails?.lineups?.available) return undefined;
    const home = (matchDetails.lineups.homePlayers || [])
      .map((p) => (p.number ? `${p.name} #${p.number}` : p.name))
      .filter(Boolean);
    const away = (matchDetails.lineups.awayPlayers || [])
      .map((p) => (p.number ? `${p.name} #${p.number}` : p.name))
      .filter(Boolean);
    if (home.length === 0 && away.length === 0) return undefined;
    return { home, away };
  }, [matchDetails]);

  const allSections = useMemo(
    () => buildAllMatchMarkets(match, lineupNames),
    [match, lineupNames]
  );

  const totalOutcomes = useMemo(() => countAllExtraMarkets(match), [match]);

  const availableTabs = useMemo(() => {
    return FOOTBALL_MARKET_TABS.filter((tab) => {
      if (tab.id === 'all' || tab.id === 'favourites') return true;
      return allSections.some((sec) => sectionMatchesTab(sec, tab.id as ExpandedMarketTab));
    });
  }, [allSections]);

  const visibleSections = useMemo(() => {
    const q = marketSearch.trim().toLowerCase();
    let list: ExpandedMarketSection[] = allSections;
    if (activeTab === 'favourites') {
      list = allSections.filter((s) => favMarketIds.includes(s.id));
    } else if (activeTab !== 'all') {
      list = allSections.filter((s) => sectionMatchesTab(s, activeTab));
    }
    if (q) {
      list = list.filter(
        (s) =>
          s.title.toLowerCase().includes(q) ||
          s.options.some(
            (o) =>
              o.label.toLowerCase().includes(q) ||
              (o.shortLabel && o.shortLabel.toLowerCase().includes(q))
          )
      );
    }
    return list;
  }, [allSections, activeTab, favMarketIds, marketSearch]);

  const isSectionOpen = (sec: ExpandedMarketSection): boolean => {
    if (sec.id in openOverrides) return openOverrides[sec.id];
    if (marketSearch.trim().length > 0) return true;
    if (activeTab !== 'all') return true;
    return Boolean(sec.defaultOpen);
  };

  const toggleSection = (sec: ExpandedMarketSection) => {
    const currentlyOpen = isSectionOpen(sec);
    setOpenOverrides((prev) => ({ ...prev, [sec.id]: !currentlyOpen }));
  };

  const toggleFavouriteMarket = (secId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setFavMarketIds((prev) => {
      const next = prev.includes(secId)
        ? prev.filter((id) => id !== secId)
        : [...prev, secId];
      writeFavMarkets(next);
      return next;
    });
  };

  const allVisibleOpen =
    visibleSections.length > 0 && visibleSections.every((sec) => isSectionOpen(sec));

  const handleExpandCollapseAll = () => {
    const nextOpen = !allVisibleOpen;
    setOpenOverrides((prev) => {
      const updated = { ...prev };
      for (const sec of visibleSections) {
        updated[sec.id] = nextOpen;
      }
      return updated;
    });
  };

  const prevScoreRef = useRef<{ id: string; home: number; away: number } | null>(null);
  const [activePitchPlayer, setActivePitchPlayer] = useState<string>(match.homeTeam);

  useEffect(() => {
    if (!match.isLive) return;
    const hScore = match.homeScore ?? 0;
    const aScore = match.awayScore ?? 0;
    const prev = prevScoreRef.current;

    if (prev && prev.id === match.id) {
      if (hScore > prev.home) {
        setBallPos({ x: 94, y: 50, zone: `GOAL! ${match.homeTeam} scores (${hScore}-${aScore})!` });
        setActivePitchPlayer(match.homeTeam);
      } else if (aScore > prev.away) {
        setBallPos({ x: 6, y: 50, zone: `GOAL! ${match.awayTeam} scores (${hScore}-${aScore})!` });
        setActivePitchPlayer(match.awayTeam);
      }
    }
    prevScoreRef.current = { id: match.id, home: hScore, away: aScore };

    const homeRoster = (matchDetails?.lineups?.homePlayers || [])
      .map((p) => (p.number ? `${p.name} #${p.number}` : p.name))
      .filter(Boolean);
    const awayRoster = (matchDetails?.lineups?.awayPlayers || [])
      .map((p) => (p.number ? `${p.name} #${p.number}` : p.name))
      .filter(Boolean);
    const latestEv =
      matchDetails?.timeline && matchDetails.timeline.length > 0
        ? matchDetails.timeline[matchDetails.timeline.length - 1]
        : null;
    const rawPoss = Number.parseFloat(String(matchDetails?.summary?.homePossession || ''));
    const possBias = Number.isFinite(rawPoss) ? Math.max(-14, Math.min(14, (rawPoss - 50) * 0.45)) : 0;

    const id = window.setInterval(() => {
      const scoreBias = Math.max(-10, Math.min(10, (hScore - aScore) * 4));
      const nextX = Math.max(
        12,
        Math.min(88, 16 + Math.round(Math.random() * 68) + Math.round(possBias || scoreBias))
      );
      const nextY = 18 + Math.round(Math.random() * 64);
      const isHomeBall = nextX >= 50;
      const pickedPlayer = isHomeBall
        ? homeRoster.length > 0
          ? homeRoster[Math.floor(Math.random() * homeRoster.length)]
          : match.homeTeam
        : awayRoster.length > 0
        ? awayRoster[Math.floor(Math.random() * awayRoster.length)]
        : match.awayTeam;
      setActivePitchPlayer(pickedPlayer);

      const zone =
        nextX > 66
          ? `${pickedPlayer} leads ${match.homeTeam} dangerous attack`
          : nextX < 34
          ? `${pickedPlayer} drives ${match.awayTeam} counter attack`
          : latestEv?.label
          ? `Latest ${latestEv.minute || match.liveMinute || ''}: ${latestEv.label}`
          : `${pickedPlayer} controlling midfield possession`;
      setBallPos({ x: nextX, y: nextY, zone });
    }, 1500);
    return () => window.clearInterval(id);
  }, [match.id, match.isLive, match.homeTeam, match.awayTeam, match.homeScore, match.awayScore, match.liveMinute, matchDetails]);

  const isSelected = (optionId: string) =>
    selections.some((s) => s.id === `${match.id}:${optionId}`);

  const renderOddsBtn = (opt: OddsOption) => {
    const active = isSelected(opt.id);
    const dir = matchTrends[opt.id];
    return (
      <button
        key={opt.id}
        type="button"
        disabled={lock.locked}
        onClick={() => !lock.locked && onToggleSelection(match, opt)}
        className={`min-h-[44px] px-3 py-2 rounded-lg border text-xs flex items-center justify-between gap-2 transition-colors touch-manipulation ${
          lock.locked
            ? 'bg-slate-100 dark:bg-[#14243A]/40 border-slate-200 dark:border-[#30445F]/50 text-slate-400 dark:text-[#64748B] cursor-not-allowed'
            : active
            ? 'bg-[#A3F500] border-[#A3F500] text-[#071426] font-bold cursor-pointer'
            : 'bg-white dark:bg-[#172A42] border-slate-200 dark:border-[#30445F] text-slate-800 dark:text-white hover:border-[#A3F500]/70 cursor-pointer'
        }`}
      >
        <span className="truncate text-left">{opt.label}</span>
        <span className="inline-flex items-center gap-1 font-mono font-bold tabular-nums shrink-0">
          {dir === 'up' && !lock.locked && (
            <TrendingUp className={`w-3 h-3 ${active ? 'text-[#071426]' : 'text-[#22C55E]'}`} aria-label="Odds up" />
          )}
          {dir === 'down' && !lock.locked && (
            <TrendingDown className={`w-3 h-3 ${active ? 'text-[#071426]' : 'text-[#EF4444]'}`} aria-label="Odds down" />
          )}
          <span>{opt.odds.toFixed(2)}</span>
        </span>
      </button>
    );
  };

  const resolvedVenue = matchDetails?.venue
    ? matchDetails.venueCity
      ? `${matchDetails.venue}, ${matchDetails.venueCity}`
      : matchDetails.venue
    : match.venue;
  const resolvedReferee = matchDetails?.referee || match.referee;

  return (
    <div className="flex flex-col gap-5 min-w-0">
      {/* Top Match Hero Card */}
      <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-[#30445F] flex items-center justify-between gap-3 flex-wrap">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#14243A] hover:border-[#A3F500]/50 text-xs font-semibold text-slate-700 dark:text-white cursor-pointer min-h-[40px]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Matches</span>
          </button>

          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-[#AAB6C8] flex-wrap">
            <span
              className={`inline-flex items-center gap-1.5 font-mono font-bold tabular-nums ${
                statusBadge.tone === 'live'
                  ? 'text-[#EF4444]'
                  : statusBadge.tone === 'closed'
                  ? 'text-[#FFB020]'
                  : 'text-slate-700 dark:text-white'
              }`}
            >
              {statusBadge.tone === 'scheduled'
                ? `Starts ${match.startTimeLabel || match.kickoff}`
                : statusBadge.label}
            </span>
            {match.endTimeLabel && !match.isFinished && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">Ends {match.endTimeLabel}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5">
              {match.leagueLogo && (
                <img
                  src={match.leagueLogo}
                  alt=""
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).style.display = 'none';
                  }}
                  className="w-4 h-4 object-contain shrink-0"
                />
              )}
              <span>
                {match.country} · {match.league}
              </span>
            </span>
            {resolvedVenue && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-slate-500 dark:text-[#AAB6C8]">
                  <MapPin className="w-3.5 h-3.5" />
                  <span>{resolvedVenue}</span>
                </span>
              </>
            )}
            {resolvedReferee && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-slate-500 dark:text-[#AAB6C8]">
                  Ref: {resolvedReferee}
                </span>
              </>
            )}
            {match.boosted && !match.isFinished && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-[#FFB020] font-semibold">
                  <Flame className="w-3.5 h-3.5" /> Boosted
                </span>
              </>
            )}
            <button
              type="button"
              onClick={() => void handleShareMatch()}
              className="ml-1 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#14243A] hover:border-[#00B8FF] text-xs font-semibold text-slate-700 dark:text-[#00B8FF] cursor-pointer"
            >
              {copiedMatch ? <Check className="w-3.5 h-3.5 text-[#22C55E]" /> : <Share2 className="w-3.5 h-3.5" />}
              <span>{copiedMatch ? 'Copied' : 'Share'}</span>
            </button>
          </div>
        </div>

        {/* Scoreboard */}
        <div className="p-4 sm:p-6 bg-gradient-to-br from-[#071426] via-[#101F33] to-[#14243A] text-white">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
            <div className={`${match.isLive ? 'lg:col-span-6' : 'lg:col-span-12'} flex items-center justify-between gap-3 sm:gap-6`}>
              <div className="flex flex-col items-center text-center gap-2 flex-1 min-w-0">
                <TeamCrest name={match.homeTeam} logo={match.homeLogo} size="lg" />
                <span className="text-sm sm:text-base font-bold text-white leading-tight break-words">
                  {match.homeTeam}
                </span>
              </div>

              <div className="flex flex-col items-center shrink-0">
                {match.isLive || match.isFinished ? (
                  <>
                    <div className="px-4 py-2 rounded-xl bg-[#071426]/90 border border-[#30445F] font-mono text-2xl sm:text-3xl font-extrabold text-[#A3F500] tabular-nums">
                      {match.homeScore ?? 0} : {match.awayScore ?? 0}
                    </div>
                    <span
                      className={`text-[11px] font-mono mt-1.5 tabular-nums ${
                        match.isFinished ? 'text-[#AAB6C8]' : 'text-[#EF4444]'
                      }`}
                    >
                      {match.liveMinute || (match.isFinished ? 'Full Time' : 'In Play')}
                      {match.endTimeLabel && !match.isFinished ? ` · Ends ${match.endTimeLabel}` : ''}
                    </span>
                  </>
                ) : (
                  <>
                    <div className="px-4 py-2 rounded-xl bg-[#071426]/80 border border-[#30445F] font-mono text-base font-bold text-white">
                      VS
                    </div>
                    <span className="text-[11px] font-mono text-[#AAB6C8] mt-1.5 tabular-nums">
                      {match.startTimeLabel || match.kickoff}
                    </span>
                    {match.endTimeLabel && (
                      <span className="text-[10px] font-mono text-[#64748B] mt-0.5 tabular-nums">
                        Ends {match.endTimeLabel}
                      </span>
                    )}
                  </>
                )}
              </div>

              <div className="flex flex-col items-center text-center gap-2 flex-1 min-w-0">
                <TeamCrest name={match.awayTeam} logo={match.awayLogo} size="lg" />
                <span className="text-sm sm:text-base font-bold text-white leading-tight break-words">
                  {match.awayTeam}
                </span>
              </div>
            </div>

            {match.isLive && (
              <div className="lg:col-span-6">
                {(() => {
                  const homeKit = getDetailTeamKitColor(match.homeTeam, '#10b981');
                  let awayKit = getDetailTeamKitColor(match.awayTeam, '#e11d48');
                  if (awayKit === homeKit) {
                    awayKit = homeKit === '#e11d48' ? '#2563eb' : '#e11d48';
                  }
                  return (
                    <Suspense
                      fallback={
                        <div className="h-56 sm:h-64 rounded-xl border border-[#A3F500]/30 bg-[#071426] flex items-center justify-center text-xs font-mono text-[#A3F500]">
                          Loading Live 3D Stadium Tracker...
                        </div>
                      }
                    >
                      <VirtualStadium3D
                        ballX={ballPos.x}
                        ballY={ballPos.y}
                        homeTeam={match.homeTeam}
                        awayTeam={match.awayTeam}
                        homeScore={match.homeScore ?? 0}
                        awayScore={match.awayScore ?? 0}
                        homeColor={homeKit}
                        awayColor={awayKit}
                        minute={parseLiveMinuteNum(match.liveMinute)}
                        isPlaying={true}
                        eventText={ballPos.zone}
                        activePlayer={activePitchPlayer}
                        heightClass="h-56 sm:h-64"
                      />
                    </Suspense>
                  );
                })()}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Match Center Mode Switcher (Scoreboard / Markets | Statistics | H2H & Lineups) */}
      {hasMatchIntelligence && (
        <div className="flex items-center gap-1.5 p-1 rounded-xl bg-slate-200/80 dark:bg-[#101F33] border border-slate-200 dark:border-[#30445F] w-fit max-w-full overflow-x-auto no-scrollbar">
          {!lock.locked && (
            <button
              type="button"
              onClick={() => setCenterView('markets')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer min-h-[38px] transition-colors ${
                centerView === 'markets'
                  ? 'bg-[#A3F500] text-[#071426] shadow-sm'
                  : 'text-slate-600 dark:text-[#AAB6C8] hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <span>Scoreboard &amp; Markets</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setCenterView('stats')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer min-h-[38px] transition-colors ${
              centerView === 'stats'
                ? 'bg-[#A3F500] text-[#071426] shadow-sm'
                : 'text-slate-600 dark:text-[#AAB6C8] hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>Statistics</span>
          </button>
          <button
            type="button"
            onClick={() => setCenterView('h2h')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer min-h-[38px] transition-colors ${
              centerView === 'h2h'
                ? 'bg-[#A3F500] text-[#071426] shadow-sm'
                : 'text-slate-600 dark:text-[#AAB6C8] hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>H2H &amp; Lineups</span>
          </button>
        </div>
      )}

      {/* Betting Locked Banner */}
      {lock.locked && (
        <div
          role="status"
          className="rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 px-4 py-3 flex items-center gap-3 text-xs font-semibold text-[#EF4444]"
        >
          <Lock className="w-4 h-4 shrink-0" />
          <span>
            Betting is closed for this fixture ({lock.reason}). Markets are locked.
          </span>
        </div>
      )}

      {centerView === 'stats' && hasMatchIntelligence && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Match Statistics Card */}
          <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-4 flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-[#30445F] pb-2.5">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Match Statistics
              </h2>
              <span className="text-[11px] font-mono text-slate-500 dark:text-[#AAB6C8]">
                {match.homeTeam} vs {match.awayTeam}
              </span>
            </div>

            {detailsLoading && !matchDetails ? (
              <div className="py-8 text-center text-xs text-slate-500 dark:text-[#AAB6C8]">
                Loading live match statistics...
              </div>
            ) : !matchDetails ? (
              <div className="py-8 text-center text-xs text-slate-500 dark:text-[#AAB6C8]">
                Match statistics will appear once coverage starts.
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                {matchDetails.summary.homePossession && matchDetails.summary.awayPossession && (
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between text-xs font-mono font-bold tabular-nums">
                      <span className="text-[#A3F500]">{matchDetails.summary.homePossession}</span>
                      <span className="font-sans font-semibold text-slate-500 dark:text-[#AAB6C8]">
                        Possession
                      </span>
                      <span className="text-[#00B8FF]">{matchDetails.summary.awayPossession}</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-200 dark:bg-[#14243A] overflow-hidden flex">
                      <div
                        style={{ width: matchDetails.summary.homePossession }}
                        className="bg-[#A3F500] h-full"
                      />
                      <div
                        style={{ width: matchDetails.summary.awayPossession }}
                        className="bg-[#00B8FF] h-full"
                      />
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2 text-center py-2.5 border-y border-slate-100 dark:border-[#30445F] text-xs">
                  <div>
                    <div className="text-[11px] text-slate-500 dark:text-[#AAB6C8]">Corners</div>
                    <div className="font-mono font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">
                      {matchDetails.summary.homeCorners ?? '0'} - {matchDetails.summary.awayCorners ?? '0'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500 dark:text-[#AAB6C8]">Yellow Cards</div>
                    <div className="font-mono font-bold tabular-nums text-[#FFB020] mt-0.5">
                      {matchDetails.summary.homeYellow ?? '0'} - {matchDetails.summary.awayYellow ?? '0'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500 dark:text-[#AAB6C8]">Red Cards</div>
                    <div className="font-mono font-bold tabular-nums text-[#EF4444] mt-0.5">
                      {matchDetails.summary.homeRed ?? '0'} - {matchDetails.summary.awayRed ?? '0'}
                    </div>
                  </div>
                </div>

                {matchDetails.stats.length > 0 && (
                  <div className="flex flex-col gap-3">
                    {matchDetails.stats.map((st) => (
                      <div key={st.key} className="flex flex-col gap-1">
                        <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                          <span className="font-bold text-slate-900 dark:text-white">{st.home}</span>
                          <span className="font-sans font-medium text-slate-500 dark:text-[#AAB6C8]">
                            {st.label}
                          </span>
                          <span className="font-bold text-slate-900 dark:text-white">{st.away}</span>
                        </div>
                        <div className="grid grid-cols-2 gap-1 h-1.5">
                          <div className="bg-slate-100 dark:bg-[#14243A] rounded-l-full overflow-hidden flex justify-end">
                            <div
                              style={{ width: `${st.homePct}%` }}
                              className="bg-[#A3F500] h-full"
                            />
                          </div>
                          <div className="bg-slate-100 dark:bg-[#14243A] rounded-r-full overflow-hidden flex justify-start">
                            <div
                              style={{ width: `${st.awayPct}%` }}
                              className="bg-[#FFB020] h-full"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Match Timeline Card */}
          <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-4 flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-[#30445F] pb-2.5">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-[#FFB020]" />
                <span>Match Timeline</span>
              </h2>
              <span className="text-[11px] font-mono text-slate-500 dark:text-[#AAB6C8] tabular-nums">
                {matchDetails?.timeline.length || 0} events
              </span>
            </div>

            {detailsLoading && !matchDetails ? (
              <div className="py-8 text-center text-xs text-slate-500 dark:text-[#AAB6C8]">
                Loading match events...
              </div>
            ) : !matchDetails || matchDetails.timeline.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500 dark:text-[#AAB6C8]">
                No match timeline events recorded yet.
              </div>
            ) : (
              <div className="flex flex-col divide-y divide-slate-100 dark:divide-[#30445F]/70">
                {matchDetails.timeline.map((ev, idx) => (
                  <div
                    key={`${ev.minute}-${idx}`}
                    className="py-2.5 grid grid-cols-12 items-center gap-2 text-xs"
                  >
                    <div className="col-span-5 text-right pr-2 truncate font-medium text-slate-800 dark:text-white">
                      {ev.side === 'home' ? (
                        <span>
                          {ev.label}
                          {ev.scoreSnap ? ` (${ev.scoreSnap})` : ''}
                        </span>
                      ) : null}
                    </div>
                    <div className="col-span-2 flex justify-center">
                      <span
                        className={`px-2 py-0.5 rounded font-mono text-[11px] font-bold tabular-nums ${
                          ev.type === 'goal'
                            ? 'bg-[#22C55E]/20 text-[#22C55E]'
                            : ev.type === 'red'
                            ? 'bg-[#EF4444]/20 text-[#EF4444]'
                            : ev.type === 'yellow'
                            ? 'bg-[#FFB020]/20 text-[#FFB020]'
                            : 'bg-slate-100 dark:bg-[#14243A] text-slate-600 dark:text-[#AAB6C8]'
                        }`}
                      >
                        {ev.minute}
                      </span>
                    </div>
                    <div className="col-span-5 text-left pl-2 truncate font-medium text-slate-800 dark:text-white">
                      {ev.side === 'away' ? (
                        <span>
                          {ev.label}
                          {ev.scoreSnap ? ` (${ev.scoreSnap})` : ''}
                        </span>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          {matchDetails && (
            <div className="lg:col-span-12 text-[11px] text-slate-500 dark:text-[#AAB6C8] text-right">
              Match stats &amp; live timeline powered by{' '}
              {matchDetails.source === 'livescore' ? (
                <span className="text-[#00B8FF] font-semibold">LiveScore Match Feed</span>
              ) : (
                <a
                  href="https://sportscore.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#00B8FF] hover:underline font-semibold"
                >
                  SportScore
                </a>
              )}
            </div>
          )}
        </div>
      )}

      {centerView === 'h2h' && hasMatchIntelligence && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Head-to-Head History */}
          <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-4 flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-[#30445F] pb-2.5">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Head to Head
              </h2>
              {matchDetails?.h2h && (
                <span className="text-[11px] font-mono text-slate-500 dark:text-[#AAB6C8] tabular-nums">
                  {matchDetails.h2h.totalMeetings} meetings
                </span>
              )}
            </div>

            {detailsLoading && !matchDetails ? (
              <div className="py-8 text-center text-xs text-slate-500 dark:text-[#AAB6C8]">
                Loading head-to-head record...
              </div>
            ) : !matchDetails?.h2h ? (
              <div className="py-8 text-center text-xs text-slate-500 dark:text-[#AAB6C8]">
                No previous head-to-head meetings recorded.
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                <div className="grid grid-cols-3 gap-2 text-center py-2.5 rounded-lg bg-slate-50 dark:bg-[#071426] border border-slate-200 dark:border-[#30445F]">
                  <div>
                    <div className="font-mono text-lg font-extrabold text-[#22C55E] tabular-nums">
                      {matchDetails.h2h.homeWins}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-[#AAB6C8] truncate px-1">
                      {matchDetails.h2h.homeName || match.homeTeam} wins
                    </div>
                  </div>
                  <div>
                    <div className="font-mono text-lg font-extrabold text-slate-500 dark:text-[#AAB6C8] tabular-nums">
                      {matchDetails.h2h.draws}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-[#AAB6C8]">Draws</div>
                  </div>
                  <div>
                    <div className="font-mono text-lg font-extrabold text-[#FFB020] tabular-nums">
                      {matchDetails.h2h.awayWins}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-[#AAB6C8] truncate px-1">
                      {matchDetails.h2h.awayName || match.awayTeam} wins
                    </div>
                  </div>
                </div>

                <div className="flex flex-col divide-y divide-slate-100 dark:divide-[#30445F]/70">
                  {matchDetails.h2h.recentMeetings.map((rm, idx) => (
                    <div
                      key={`${rm.date}-${idx}`}
                      className="py-2.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="font-mono text-[11px] text-[#64748B] shrink-0 w-20">
                        {rm.date}
                      </span>
                      <span className="flex-1 text-right font-medium text-slate-800 dark:text-white truncate">
                        {rm.home}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-[#14243A] font-mono font-bold tabular-nums text-slate-900 dark:text-[#A3F500] shrink-0">
                        {rm.score}
                      </span>
                      <span className="flex-1 text-left font-medium text-slate-800 dark:text-white truncate">
                        {rm.away}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Lineups Card */}
          <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-4 flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-[#30445F] pb-2.5">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Team Lineups
              </h2>
              <span className="text-[11px] font-mono text-slate-500 dark:text-[#AAB6C8]">
                Starting XI
              </span>
            </div>

            {detailsLoading && !matchDetails ? (
              <div className="py-8 text-center text-xs text-slate-500 dark:text-[#AAB6C8]">
                Checking team sheets...
              </div>
            ) : !matchDetails?.lineups?.available ? (
              <div className="py-8 px-4 text-center text-xs text-slate-500 dark:text-[#AAB6C8]">
                {matchDetails?.lineups?.statusMessage ||
                  'Official team sheets are typically announced 60 minutes before kick-off.'}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <div className="font-bold text-slate-900 dark:text-white mb-2">
                    {match.homeTeam}
                  </div>
                  <ul className="divide-y divide-slate-100 dark:divide-[#30445F]/70">
                    {matchDetails.lineups.homePlayers.map((p, idx) => (
                      <li key={`hl-${idx}`} className="py-1.5 flex items-center gap-2">
                        {p.number && (
                          <span className="w-5 font-mono text-[11px] font-bold text-[#64748B] tabular-nums">
                            {p.number}
                          </span>
                        )}
                        <span className="text-slate-800 dark:text-white truncate">{p.name}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <div className="font-bold text-slate-900 dark:text-white mb-2">
                    {match.awayTeam}
                  </div>
                  <ul className="divide-y divide-slate-100 dark:divide-[#30445F]/70">
                    {matchDetails.lineups.awayPlayers.map((p, idx) => (
                      <li key={`al-${idx}`} className="py-1.5 flex items-center gap-2">
                        {p.number && (
                          <span className="w-5 font-mono text-[11px] font-bold text-[#64748B] tabular-nums">
                            {p.number}
                          </span>
                        )}
                        <span className="text-slate-800 dark:text-white truncate">{p.name}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </div>
          {matchDetails && (
            <div className="lg:col-span-12 text-[11px] text-slate-500 dark:text-[#AAB6C8] text-right">
              Head-to-head &amp; team lineups powered by{' '}
              {matchDetails.source === 'livescore' ? (
                <span className="text-[#00B8FF] font-semibold">LiveScore Match Feed</span>
              ) : (
                <a
                  href="https://sportscore.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#00B8FF] hover:underline font-semibold"
                >
                  SportScore
                </a>
              )}
            </div>
          )}
        </div>
      )}

      {/* Full Categorized Betting Markets (+N Accordion Suite) */}
      {centerView === 'markets' && (
        <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-3.5 sm:p-4 flex flex-col gap-3.5">
          {/* Category Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 border-b border-slate-200 dark:border-[#30445F]">
            {availableTabs.map((tab) => {
              const isActive = activeTab === tab.id;
              const label =
                tab.id === 'all'
                  ? `All Markets (${totalOutcomes})`
                  : tab.id === 'favourites'
                  ? `My Favourites${favMarketIds.length > 0 ? ` (${allSections.filter((s) => favMarketIds.includes(s.id)).length})` : ''}`
                  : tab.label;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3 py-2 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors min-h-[38px] inline-flex items-center gap-1.5 ${
                    isActive
                      ? 'bg-[#A3F500] text-[#071426]'
                      : 'bg-slate-100 dark:bg-[#14243A] text-slate-700 dark:text-[#AAB6C8] hover:text-white hover:bg-slate-200 dark:hover:bg-[#172A42]'
                  }`}
                >
                  {tab.id === 'favourites' && (
                    <Star
                      className={`w-3.5 h-3.5 ${
                        isActive
                          ? 'fill-[#071426] text-[#071426]'
                          : favMarketIds.length > 0
                          ? 'fill-[#FFB020] text-[#FFB020]'
                          : ''
                      }`}
                    />
                  )}
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {/* Search + Expand / Collapse All */}
          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="w-3.5 h-3.5 text-slate-400 dark:text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={marketSearch}
                onChange={(e) => setMarketSearch(e.target.value)}
                placeholder="Search markets (e.g. Corners, BTTS, Total, Handicap)..."
                className="w-full h-9 pl-8 pr-8 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-[#64748B] focus:outline-none focus:border-[#A3F500]"
              />
              {marketSearch && (
                <button
                  type="button"
                  onClick={() => setMarketSearch('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-slate-700 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={handleExpandCollapseAll}
              disabled={visibleSections.length === 0}
              className="h-9 px-3 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#14243A] hover:border-[#A3F500]/50 disabled:opacity-50 text-xs font-semibold text-slate-700 dark:text-white whitespace-nowrap cursor-pointer"
            >
              {allVisibleOpen ? 'Collapse All' : 'Expand All'}
            </button>
          </div>

          {/* Accordion Market List */}
          {visibleSections.length === 0 ? (
            <div className="py-10 px-4 text-center rounded-xl border border-dashed border-slate-200 dark:border-[#30445F] text-xs text-slate-500 dark:text-[#AAB6C8]">
              {activeTab === 'favourites'
                ? 'Tap the star icon next to any market to pin it to My Favourites.'
                : 'No markets matched your search.'}
            </div>
          ) : (
            <div className="flex flex-col divide-y divide-slate-200/80 dark:divide-[#30445F] rounded-xl border border-slate-200/80 dark:border-[#30445F] overflow-hidden bg-slate-50/60 dark:bg-[#071426]">
              {visibleSections.map((sec) => {
                const open = isSectionOpen(sec);
                const isFav = favMarketIds.includes(sec.id);
                const selectedInSection = sec.options.filter((o) => isSelected(o.id)).length;
                return (
                  <div key={sec.id} className="flex flex-col">
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => toggleSection(sec)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          toggleSection(sec);
                        }
                      }}
                      aria-expanded={open}
                      className="w-full px-3.5 py-3 flex items-center justify-between gap-2 bg-white dark:bg-[#101F33] hover:bg-slate-50 dark:hover:bg-[#172A42] transition-colors cursor-pointer select-none"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <button
                          type="button"
                          onClick={(e) => toggleFavouriteMarket(sec.id, e)}
                          aria-label={isFav ? `Remove ${sec.title} from favourites` : `Add ${sec.title} to favourites`}
                          className="p-1 rounded hover:bg-slate-100 dark:hover:bg-[#14243A] shrink-0 cursor-pointer"
                        >
                          <Star
                            className={`w-3.5 h-3.5 ${
                              isFav
                                ? 'fill-[#FFB020] text-[#FFB020]'
                                : 'text-[#64748B] hover:text-[#FFB020]'
                            }`}
                          />
                        </button>
                        <span className="text-xs sm:text-[13px] font-bold text-slate-900 dark:text-white truncate">
                          {sec.title}
                        </span>
                        {selectedInSection > 0 && (
                          <span className="px-1.5 py-0.5 rounded bg-[#A3F500]/15 text-[#A3F500] font-mono text-[10px] font-bold shrink-0">
                            {selectedInSection}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0 text-[#AAB6C8]">
                        <span className="font-mono text-[11px] tabular-nums">
                          {sec.options.length}
                        </span>
                        {open ? (
                          <ChevronUp className="w-4 h-4" />
                        ) : (
                          <ChevronDown className="w-4 h-4" />
                        )}
                      </div>
                    </div>

                    {open && (
                      <div
                        className={`px-3.5 py-3 grid gap-2 border-t border-slate-100 dark:border-[#30445F]/70 ${
                          sec.columns === 3
                            ? 'grid-cols-3'
                            : 'grid-cols-2'
                        }`}
                      >
                        {sec.options.map(renderOddsBtn)}
                      </div>
                    )}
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
