import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  BarChart3,
  Check,
  Clock,
  Flame,
  Lock,
  MapPin,
  Share2,
  TrendingDown,
  TrendingUp,
  Users,
} from 'lucide-react';
import { BetSelection, FootballMatchDetails, MatchItem, OddsOption } from '../types/sportsbook';
import { buildAllMatchMarkets, countAllExtraMarkets } from '../utils/expandedMarkets';
import { getMatchBetLock, OddsTrendMap } from '../utils/matchRules';
import { safeParseJson } from '../utils/safeFetch';
import { TeamCrest } from './TeamCrest';

const VirtualStadium3D = lazy(() =>
  import('./games/three/VirtualStadium3D').then((m) => ({ default: m.VirtualStadium3D }))
);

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
  selections: BetSelection[];
  oddsTrends?: OddsTrendMap;
  onToggleSelection: (match: MatchItem, option: OddsOption) => void;
  onBack: () => void;
}

export const MatchDetailView: React.FC<MatchDetailViewProps> = ({
  match,
  selections,
  oddsTrends = {},
  onToggleSelection,
  onBack,
}) => {
  const [centerView, setCenterView] = useState<'markets' | 'stats' | 'h2h'>(
    match.isFinished ? 'stats' : 'markets'
  );
  const [activeTab, setActiveTab] = useState<'all' | 'main' | 'goals' | 'halves' | 'handicaps'>('all');
  const [ballPos, setBallPos] = useState({ x: 58, y: 46, zone: 'Midfield Control' });
  const [copiedMatch, setCopiedMatch] = useState(false);
  const [matchDetails, setMatchDetails] = useState<FootballMatchDetails | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);

  useEffect(() => {
    setCenterView(match.isFinished ? 'stats' : 'markets');
  }, [match.id, match.isFinished]);

  useEffect(() => {
    if (!match.detailPath) {
      setMatchDetails(null);
      return;
    }
    let cancelled = false;
    setDetailsLoading(true);
    fetch(`/api/sportsbook/match-details?path=${encodeURIComponent(match.detailPath)}`)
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
  }, [match.detailPath]);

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

  const lock = getMatchBetLock(match);
  const matchTrends = oddsTrends[match.id] || {};
  const allSections = buildAllMatchMarkets(match);
  const visibleSections =
    activeTab === 'all' ? allSections : allSections.filter((s) => s.tab === activeTab);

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
        className={`min-h-[46px] px-3 py-2 rounded-lg border text-xs flex items-center justify-between gap-2 transition-colors ${
          lock.locked
            ? 'bg-slate-100 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-600 cursor-not-allowed'
            : active
            ? 'bg-emerald-600 border-emerald-500 text-white font-semibold cursor-pointer'
            : 'bg-slate-50 dark:bg-slate-900/80 border-slate-200 dark:border-slate-700/80 text-slate-800 dark:text-slate-100 hover:border-emerald-500/60 cursor-pointer'
        }`}
      >
        <span className="truncate text-left">{opt.label}</span>
        <span className="inline-flex items-center gap-1 font-mono font-bold tabular-nums shrink-0">
          {dir === 'up' && !lock.locked && (
            <TrendingUp className="w-3 h-3 text-emerald-500" aria-label="Odds up" />
          )}
          {dir === 'down' && !lock.locked && (
            <TrendingDown className="w-3 h-3 text-rose-500" aria-label="Odds down" />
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

  return (
    <div className="flex flex-col gap-5 min-w-0">
      {/* Top Match Hero Card */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121A27] overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 flex-wrap">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer min-h-[40px]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Matches</span>
          </button>

          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 flex-wrap">
            {match.isFinished ? (
              <span className="font-mono font-bold text-slate-700 dark:text-slate-200">
                {match.liveMinute || 'FT'}
              </span>
            ) : match.isLive ? (
              <span className="inline-flex items-center gap-1.5 font-mono font-bold text-rose-500">
                LIVE {match.liveMinute}
              </span>
            ) : (
              <span className="font-mono font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                Starts {match.startTimeLabel || match.kickoff}
              </span>
            )}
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
                <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                  <MapPin className="w-3.5 h-3.5" />
                  <span>{resolvedVenue}</span>
                </span>
              </>
            )}
            {match.boosted && !match.isFinished && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-amber-500 font-semibold">
                  <Flame className="w-3.5 h-3.5" /> Boosted
                </span>
              </>
            )}
            <button
              type="button"
              onClick={() => void handleShareMatch()}
              className="ml-1 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:border-amber-500/60 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              {copiedMatch ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Share2 className="w-3.5 h-3.5" />}
              <span>{copiedMatch ? 'Copied' : 'Share'}</span>
            </button>
          </div>
        </div>

        {/* Scoreboard */}
        <div className="p-4 sm:p-6 bg-gradient-to-br from-slate-950 via-[#0E1726] to-[#08121E] text-white">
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
                    <div className="px-4 py-2 rounded-xl bg-slate-900/90 border border-slate-700 font-mono text-2xl sm:text-3xl font-extrabold text-emerald-400 tabular-nums">
                      {match.homeScore ?? 0} - {match.awayScore ?? 0}
                    </div>
                    <span
                      className={`text-[11px] font-mono mt-1.5 tabular-nums ${
                        match.isFinished ? 'text-slate-400' : 'text-rose-400'
                      }`}
                    >
                      {match.liveMinute || (match.isFinished ? 'Full Time' : 'In Play')}
                      {match.endTimeLabel && !match.isFinished ? ` · Ends ${match.endTimeLabel}` : ''}
                    </span>
                  </>
                ) : (
                  <>
                    <div className="px-4 py-2 rounded-xl bg-slate-900/80 border border-slate-800 font-mono text-base font-bold text-slate-200">
                      VS
                    </div>
                    <span className="text-[11px] font-mono text-slate-400 mt-1.5 tabular-nums">
                      {match.startTimeLabel || match.kickoff}
                    </span>
                    {match.endTimeLabel && (
                      <span className="text-[10px] font-mono text-slate-500 mt-0.5 tabular-nums">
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
                        <div className="h-56 sm:h-64 rounded-xl border border-emerald-500/30 bg-[#071A12] flex items-center justify-center text-xs font-mono text-emerald-300">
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

      {/* Match Center Mode Switcher (Markets | Stats & Timeline | H2H & Lineups) */}
      {match.detailPath && (
        <div className="flex items-center gap-1.5 p-1 rounded-xl bg-slate-200/80 dark:bg-[#121A27] border border-slate-200 dark:border-slate-800 w-fit max-w-full overflow-x-auto no-scrollbar">
          {!match.isFinished && (
            <button
              type="button"
              onClick={() => setCenterView('markets')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer min-h-[38px] transition-colors ${
                centerView === 'markets'
                  ? 'bg-amber-500 text-slate-950 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <span>Betting Markets</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setCenterView('stats')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer min-h-[38px] transition-colors ${
              centerView === 'stats'
                ? 'bg-amber-500 text-slate-950 shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>Stats &amp; Timeline</span>
          </button>
          <button
            type="button"
            onClick={() => setCenterView('h2h')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer min-h-[38px] transition-colors ${
              centerView === 'h2h'
                ? 'bg-amber-500 text-slate-950 shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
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
          className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 flex items-center gap-3 text-xs font-semibold text-rose-600 dark:text-rose-400"
        >
          <Lock className="w-4 h-4 shrink-0" />
          <span>
            Betting is closed for this fixture ({lock.reason}). You can review full match intelligence below.
          </span>
        </div>
      )}

      {centerView === 'stats' && match.detailPath && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Match Statistics Card */}
          <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121A27] p-4 flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2.5">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Match Statistics
              </h2>
              <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                {match.homeTeam} vs {match.awayTeam}
              </span>
            </div>

            {detailsLoading && !matchDetails ? (
              <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                Loading live match statistics...
              </div>
            ) : !matchDetails ? (
              <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                Match statistics will appear once coverage starts.
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                {matchDetails.summary.homePossession && matchDetails.summary.awayPossession && (
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between text-xs font-mono font-bold tabular-nums">
                      <span className="text-emerald-500">{matchDetails.summary.homePossession}</span>
                      <span className="font-sans font-semibold text-slate-500 dark:text-slate-400">
                        Possession
                      </span>
                      <span className="text-sky-500">{matchDetails.summary.awayPossession}</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden flex">
                      <div
                        style={{ width: matchDetails.summary.homePossession }}
                        className="bg-emerald-500 h-full"
                      />
                      <div
                        style={{ width: matchDetails.summary.awayPossession }}
                        className="bg-sky-500 h-full"
                      />
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2 text-center py-2.5 border-y border-slate-100 dark:border-slate-800 text-xs">
                  <div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">Corners</div>
                    <div className="font-mono font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">
                      {matchDetails.summary.homeCorners ?? '0'} - {matchDetails.summary.awayCorners ?? '0'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">Yellow Cards</div>
                    <div className="font-mono font-bold tabular-nums text-amber-500 mt-0.5">
                      {matchDetails.summary.homeYellow ?? '0'} - {matchDetails.summary.awayYellow ?? '0'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">Red Cards</div>
                    <div className="font-mono font-bold tabular-nums text-rose-500 mt-0.5">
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
                          <span className="font-sans font-medium text-slate-500 dark:text-slate-400">
                            {st.label}
                          </span>
                          <span className="font-bold text-slate-900 dark:text-white">{st.away}</span>
                        </div>
                        <div className="grid grid-cols-2 gap-1 h-1.5">
                          <div className="bg-slate-100 dark:bg-slate-800 rounded-l-full overflow-hidden flex justify-end">
                            <div
                              style={{ width: `${st.homePct}%` }}
                              className="bg-emerald-500 h-full"
                            />
                          </div>
                          <div className="bg-slate-100 dark:bg-slate-800 rounded-r-full overflow-hidden flex justify-start">
                            <div
                              style={{ width: `${st.awayPct}%` }}
                              className="bg-amber-500 h-full"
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
          <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121A27] p-4 flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2.5">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-amber-500" />
                <span>Match Timeline</span>
              </h2>
              <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                {matchDetails?.timeline.length || 0} events
              </span>
            </div>

            {detailsLoading && !matchDetails ? (
              <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                Loading match events...
              </div>
            ) : !matchDetails || matchDetails.timeline.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                No match timeline events recorded yet.
              </div>
            ) : (
              <div className="flex flex-col divide-y divide-slate-100 dark:divide-slate-800/80">
                {matchDetails.timeline.map((ev, idx) => (
                  <div
                    key={`${ev.minute}-${idx}`}
                    className="py-2.5 grid grid-cols-12 items-center gap-2 text-xs"
                  >
                    <div className="col-span-5 text-right pr-2 truncate font-medium text-slate-800 dark:text-slate-100">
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
                            ? 'bg-emerald-500/20 text-emerald-500'
                            : ev.type === 'red'
                            ? 'bg-rose-500/20 text-rose-500'
                            : ev.type === 'yellow'
                            ? 'bg-amber-500/20 text-amber-500'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {ev.minute}
                      </span>
                    </div>
                    <div className="col-span-5 text-left pl-2 truncate font-medium text-slate-800 dark:text-slate-100">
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
        </div>
      )}

      {centerView === 'h2h' && match.detailPath && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Head-to-Head History */}
          <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121A27] p-4 flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2.5">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Head to Head
              </h2>
              {matchDetails?.h2h && (
                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  {matchDetails.h2h.totalMeetings} meetings
                </span>
              )}
            </div>

            {detailsLoading && !matchDetails ? (
              <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                Loading head-to-head record...
              </div>
            ) : !matchDetails?.h2h ? (
              <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                No previous head-to-head meetings recorded.
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                <div className="grid grid-cols-3 gap-2 text-center py-2.5 rounded-lg bg-slate-50 dark:bg-[#0D1420] border border-slate-200 dark:border-slate-800">
                  <div>
                    <div className="font-mono text-lg font-extrabold text-emerald-500 tabular-nums">
                      {matchDetails.h2h.homeWins}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate px-1">
                      {matchDetails.h2h.homeName || match.homeTeam} wins
                    </div>
                  </div>
                  <div>
                    <div className="font-mono text-lg font-extrabold text-slate-500 dark:text-slate-300 tabular-nums">
                      {matchDetails.h2h.draws}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">Draws</div>
                  </div>
                  <div>
                    <div className="font-mono text-lg font-extrabold text-amber-500 tabular-nums">
                      {matchDetails.h2h.awayWins}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate px-1">
                      {matchDetails.h2h.awayName || match.awayTeam} wins
                    </div>
                  </div>
                </div>

                <div className="flex flex-col divide-y divide-slate-100 dark:divide-slate-800/80">
                  {matchDetails.h2h.recentMeetings.map((rm, idx) => (
                    <div
                      key={`${rm.date}-${idx}`}
                      className="py-2.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="font-mono text-[11px] text-slate-400 shrink-0 w-20">
                        {rm.date}
                      </span>
                      <span className="flex-1 text-right font-medium text-slate-800 dark:text-slate-200 truncate">
                        {rm.home}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono font-bold tabular-nums text-slate-900 dark:text-white shrink-0">
                        {rm.score}
                      </span>
                      <span className="flex-1 text-left font-medium text-slate-800 dark:text-slate-200 truncate">
                        {rm.away}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Lineups Card */}
          <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121A27] p-4 flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2.5">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Team Lineups
              </h2>
              <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                Starting XI
              </span>
            </div>

            {detailsLoading && !matchDetails ? (
              <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                Checking team sheets...
              </div>
            ) : !matchDetails?.lineups?.available ? (
              <div className="py-8 px-4 text-center text-xs text-slate-500 dark:text-slate-400">
                {matchDetails?.lineups?.statusMessage ||
                  'Official team sheets are typically announced 60 minutes before kick-off.'}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <div className="font-bold text-slate-900 dark:text-white mb-2">
                    {match.homeTeam}
                  </div>
                  <ul className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {matchDetails.lineups.homePlayers.map((p, idx) => (
                      <li key={`hl-${idx}`} className="py-1.5 flex items-center gap-2">
                        {p.number && (
                          <span className="w-5 font-mono text-[11px] font-bold text-slate-400 tabular-nums">
                            {p.number}
                          </span>
                        )}
                        <span className="text-slate-800 dark:text-slate-200 truncate">{p.name}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <div className="font-bold text-slate-900 dark:text-white mb-2">
                    {match.awayTeam}
                  </div>
                  <ul className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {matchDetails.lineups.awayPlayers.map((p, idx) => (
                      <li key={`al-${idx}`} className="py-1.5 flex items-center gap-2">
                        {p.number && (
                          <span className="w-5 font-mono text-[11px] font-bold text-slate-400 tabular-nums">
                            {p.number}
                          </span>
                        )}
                        <span className="text-slate-800 dark:text-slate-200 truncate">{p.name}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Primary Featured Markets */}
      {centerView === 'markets' && (
      <>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121A27] p-4 flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            Featured Markets
          </h2>
          {resolvedVenue && (
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Venue: {resolvedVenue}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="flex flex-col gap-2">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Full Time Result (1X2)
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {match.markets['1X2'].map(renderOddsBtn)}
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Double Chance
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {match.markets.DC.map(renderOddsBtn)}
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Over / Under 2.5 Goals
            </span>
            <div className="grid grid-cols-2 gap-2">
              {match.markets.OU25.map(renderOddsBtn)}
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Both Teams To Score (GG / NG)
            </span>
            <div className="grid grid-cols-2 gap-2">
              {match.markets.BTTS.map(renderOddsBtn)}
            </div>
          </div>
        </div>
      </div>

      {/* All Expanded Markets */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121A27] p-4 flex flex-col gap-4">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {(
            [
              { id: 'all', label: `All Markets (${countAllExtraMarkets(match)})` },
              { id: 'main', label: 'Main' },
              { id: 'goals', label: 'Goals & Totals' },
              { id: 'halves', label: 'Halves & Score' },
              { id: 'handicaps', label: 'Handicaps' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors min-h-[40px] ${
                activeTab === tab.id
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visibleSections.map((sec) => (
            <div
              key={sec.id}
              className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0D1420] p-3.5 flex flex-col gap-2.5"
            >
              <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                {sec.title}
              </span>
              <div
                className={`grid gap-2 ${
                  sec.columns === 3 ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-1 sm:grid-cols-2'
                }`}
              >
                {sec.options.map(renderOddsBtn)}
              </div>
            </div>
          ))}
        </div>
      </div>
      </>
      )}
    </div>
  );
};
