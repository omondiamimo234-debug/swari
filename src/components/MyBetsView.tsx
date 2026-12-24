import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Receipt,
  RefreshCw,
  Search,
  Trophy,
  Tv,
  XCircle,
} from 'lucide-react';
import {
  BetEvaluationResult,
  FootballHubData,
  FootballStandingsResponse,
  MatchItem,
  PlacedBet,
  SportId,
  WalletTransaction,
} from '../types/sportsbook';
import { buildApiUrl } from '../utils/apiConfig';
import { formatNairobiKickoff, getLocalTicketMeta } from '../utils/betMetadata';
import { safeParseJson } from '../utils/safeFetch';
import { TeamCrest } from './TeamCrest';

interface MyBetsViewProps {
  placedBets: PlacedBet[];
  evaluations?: Record<string, BetEvaluationResult>;
  evaluatingBets?: boolean;
  matches?: MatchItem[];
  footballHub?: FootballHubData | null;
  transactions?: WalletTransaction[];
  initialViewMode?: 'tickets' | 'livescores';
  onCashOutBet: (betId: string) => void;
  onRefreshResults?: () => void;
  onRefreshFeed?: () => void;
  onOpenMatch?: (match: MatchItem) => void;
  onBrowseSports: () => void;
}

function formatCountdown(targetMs: number, nowMs: number): string {
  const diff = Math.max(0, targetMs - nowMs);
  if (diff <= 0) return 'Awaiting final whistle grading...';
  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return days > 0
    ? `${days}d ${pad(hours)}h ${pad(mins)}m ${pad(secs)}s`
    : `${pad(hours)}:${pad(mins)}:${pad(secs)}`;
}

export const MyBetsView: React.FC<MyBetsViewProps> = ({
  placedBets,
  evaluations = {},
  evaluatingBets = false,
  matches = [],
  footballHub = null,
  transactions = [],
  initialViewMode = 'tickets',
  onCashOutBet,
  onRefreshResults,
  onRefreshFeed,
  onOpenMatch,
  onBrowseSports,
}) => {
  const [viewMode, setViewMode] = useState<'tickets' | 'livescores'>(initialViewMode);
  const [filter, setFilter] = useState<'placed' | 'complete' | 'lost'>('placed');
  const [ticketQuery, setTicketQuery] = useState('');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Livescores & Records sub-state
  const [recordsTab, setRecordsTab] = useState<'live' | 'results' | 'standings' | 'account'>('live');
  const [liveSportFilter, setLiveSportFilter] = useState<SportId>('all');
  const [scoreQuery, setScoreQuery] = useState('');
  const [selectedStandingsPath, setSelectedStandingsPath] = useState('');
  const [standingsData, setStandingsData] = useState<FootballStandingsResponse | null>(null);
  const [standingsLoading, setStandingsLoading] = useState(false);

  useEffect(() => {
    setViewMode(initialViewMode);
  }, [initialViewMode]);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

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
    if (viewMode !== 'livescores' || recordsTab !== 'standings') return;
    const activePath = selectedStandingsPath || standingsCompetitions[0]?.path || '';
    if (!activePath) return;
    if (!selectedStandingsPath) {
      setSelectedStandingsPath(activePath);
    }
    let cancelled = false;
    setStandingsLoading(true);
    fetch(buildApiUrl('/api/sportsbook/standings', { path: activePath }))
      .then((res) => safeParseJson<FootballStandingsResponse>(res))
      .then((json) => {
        if (!cancelled && json?.ok) {
          setStandingsData(json);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setStandingsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [viewMode, recordsTab, selectedStandingsPath, standingsCompetitions]);

  const liveMatches = useMemo(() => {
    const q = scoreQuery.trim().toLowerCase();
    return matches.filter((m) => {
      if (!m.isLive) return false;
      if (liveSportFilter !== 'all' && m.sport !== liveSportFilter) return false;
      if (q) {
        return `${m.homeTeam} ${m.awayTeam} ${m.league} ${m.country}`.toLowerCase().includes(q);
      }
      return true;
    });
  }, [matches, liveSportFilter, scoreQuery]);

  const recentResults = useMemo(() => {
    const q = scoreQuery.trim().toLowerCase();
    const list = footballHub?.recentResults || [];
    if (!q) return list;
    return list.filter((r) =>
      `${r.homeTeam} ${r.awayTeam} ${r.league} ${r.country}`.toLowerCase().includes(q)
    );
  }, [footballHub, scoreQuery]);

  const accountSummary = useMemo(() => {
    let totalStaked = 0;
    let totalReturned = 0;
    let won = 0;
    let lost = 0;
    let cashedOut = 0;
    let open = 0;
    for (const b of placedBets) {
      totalStaked += b.stake || 0;
      if (b.status === 'won') {
        won += 1;
        totalReturned += b.potentialWin || 0;
      } else if (b.status === 'cashed_out') {
        cashedOut += 1;
        totalReturned += b.cashoutValue ?? Math.round((b.stake || 0) * 0.92);
      } else if (b.status === 'lost') {
        lost += 1;
      } else {
        open += 1;
      }
    }
    return {
      totalBets: placedBets.length,
      won,
      lost,
      cashedOut,
      open,
      totalStaked,
      totalReturned,
    };
  }, [placedBets]);

  const filtered = useMemo(() => {
    return placedBets.filter((b) => {
      if (filter === 'placed' && b.status !== 'open') return false;
      if (filter === 'complete' && b.status !== 'won' && b.status !== 'cashed_out') return false;
      if (filter === 'lost' && b.status !== 'lost') return false;
      if (ticketQuery.trim()) {
        const q = ticketQuery.toLowerCase();
        const matchText = b.selections.map((s) => s.matchLabel.toLowerCase()).join(' ');
        if (!b.ticketCode.toLowerCase().includes(q) && !matchText.includes(q)) return false;
      }
      return true;
    });
  }, [placedBets, filter, ticketQuery]);

  const toggleExpand = (betId: string) => {
    setExpandedIds((prev) => ({ ...prev, [betId]: !prev[betId] }));
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Top Header + Mode Switcher (Tickets Follow-Up | Livescores & Records) */}
      <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-4 sm:p-5 flex flex-col gap-4 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
              {viewMode === 'tickets'
                ? 'My Bets & Ticket Follow-Up'
                : 'Livescores & Match Records'}
            </h1>
            <p className="text-xs text-slate-500 dark:text-[#AAB6C8]">
              {viewMode === 'tickets'
                ? 'Live leg progress, match start & end times, and real-time results'
                : 'Real-time in-play scoreboards, finished results, league standings, and bet records'}
            </p>
          </div>

          <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-[#14243A] border border-slate-200 dark:border-[#30445F] self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setViewMode('tickets')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                viewMode === 'tickets'
                  ? 'bg-[#A3F500] text-[#071426] shadow-sm'
                  : 'text-slate-600 dark:text-[#AAB6C8] hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Receipt className="w-3.5 h-3.5" />
              <span>My Tickets ({placedBets.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('livescores')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                viewMode === 'livescores'
                  ? 'bg-[#A3F500] text-[#071426] shadow-sm'
                  : 'text-slate-600 dark:text-[#AAB6C8] hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Tv className="w-3.5 h-3.5" />
              <span>Livescores &amp; Records</span>
              {liveMatches.length > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-[#EF4444] text-white font-mono text-[10px] leading-none">
                  {liveMatches.length}
                </span>
              )}
            </button>
          </div>
        </div>

        {viewMode === 'tickets' ? (
          <>
            <div className="flex items-center gap-2 w-full">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 dark:text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={ticketQuery}
                  onChange={(e) => setTicketQuery(e.target.value)}
                  placeholder="Search ticket code or team..."
                  className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#A3F500] min-h-[38px]"
                />
              </div>
              {onRefreshResults && (
                <button
                  type="button"
                  disabled={evaluatingBets}
                  onClick={onRefreshResults}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#14243A] text-xs font-semibold text-[#00B8FF] hover:border-[#00B8FF] cursor-pointer disabled:opacity-60 min-h-[38px] whitespace-nowrap"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${evaluatingBets ? 'animate-spin' : ''}`} />
                  <span className="hidden sm:inline">
                    {evaluatingBets ? 'Updating...' : 'Follow Up'}
                  </span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-2 border-t border-slate-100 dark:border-[#30445F]/70">
              {[
                { id: 'placed', label: `Placed (${placedBets.filter((b) => b.status === 'open').length})` },
                {
                  id: 'complete',
                  label: `Complete (${placedBets.filter((b) => b.status === 'won' || b.status === 'cashed_out').length})`,
                },
                { id: 'lost', label: `Lost (${placedBets.filter((b) => b.status === 'lost').length})` },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id as typeof filter)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer transition-colors min-h-[36px] ${
                    filter === tab.id
                      ? tab.id === 'lost'
                        ? 'bg-[#EF4444] text-white'
                        : 'bg-[#A3F500] text-[#071426]'
                      : 'bg-slate-100 dark:bg-[#14243A] text-slate-700 dark:text-[#AAB6C8] hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center gap-2 w-full">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 dark:text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={scoreQuery}
                  onChange={(e) => setScoreQuery(e.target.value)}
                  placeholder="Search team, country, or competition..."
                  className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#A3F500] min-h-[38px]"
                />
              </div>
              {onRefreshFeed && (
                <button
                  type="button"
                  onClick={onRefreshFeed}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#14243A] text-xs font-semibold text-[#00B8FF] hover:border-[#00B8FF] cursor-pointer min-h-[38px] whitespace-nowrap"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Refresh Scores</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-2 border-t border-slate-100 dark:border-[#30445F]/70">
              {[
                { id: 'live', label: `Live Scores (${matches.filter((m) => m.isLive).length})` },
                { id: 'results', label: `Recent Results (${footballHub?.recentResults?.length || 0})` },
                { id: 'standings', label: 'League Tables & Scorers' },
                { id: 'account', label: `My Records (${placedBets.length})` },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRecordsTab(tab.id as typeof recordsTab)}
                  className={`px-3 py-2 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer transition-colors min-h-[36px] ${
                    recordsTab === tab.id
                      ? 'bg-[#A3F500] text-[#071426]'
                      : 'bg-slate-100 dark:bg-[#14243A] text-slate-700 dark:text-[#AAB6C8] hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      {viewMode === 'livescores' ? (
        <div className="flex flex-col gap-4">
          {recordsTab === 'live' && (
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {(
                  [
                    { id: 'all', label: 'All Sports' },
                    { id: 'football', label: 'Football' },
                    { id: 'basketball', label: 'Basketball' },
                    { id: 'tennis', label: 'Tennis' },
                    { id: 'cricket', label: 'Cricket' },
                  ] as const
                ).map((sp) => (
                  <button
                    key={sp.id}
                    type="button"
                    onClick={() => setLiveSportFilter(sp.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer border transition-colors ${
                      liveSportFilter === sp.id
                        ? 'bg-[#A3F500] border-[#A3F500] text-[#071426] font-bold'
                        : 'bg-white dark:bg-[#101F33] border-slate-200 dark:border-[#30445F] text-slate-600 dark:text-[#AAB6C8] hover:border-[#A3F500]/50'
                    }`}
                  >
                    {sp.label}
                  </button>
                ))}
              </div>

              {liveMatches.length === 0 ? (
                <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] py-14 px-6 text-center flex flex-col items-center gap-2.5">
                  <Activity className="w-8 h-8 text-[#64748B]" />
                  <p className="text-sm font-semibold text-slate-800 dark:text-white">
                    No live matches matching your filter right now
                  </p>
                  <button
                    type="button"
                    onClick={() => setRecordsTab('results')}
                    className="sb-btn-lime px-4 py-2 rounded-lg text-xs cursor-pointer"
                  >
                    View Recent Final Scores
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {liveMatches.map((m) => (
                    <div
                      key={m.id}
                      onClick={() => onOpenMatch?.(m)}
                      className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] hover:border-[#A3F500]/60 p-4 flex flex-col gap-3 cursor-pointer transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-[#AAB6C8]">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {m.leagueLogo && (
                            <img
                              src={m.leagueLogo}
                              alt=""
                              referrerPolicy="no-referrer"
                              className="w-4 h-4 rounded-sm object-contain shrink-0"
                            />
                          )}
                          <span className="truncate font-medium">
                            {m.country} · {m.league}
                          </span>
                        </div>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#EF4444]/15 text-[#EF4444] font-mono font-bold shrink-0">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#EF4444] animate-pulse" />
                          {m.liveMinute || 'LIVE'}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-3">
                        <div className="flex-1 min-w-0 flex flex-col gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <TeamCrest name={m.homeTeam} logo={m.homeLogo} size="sm" />
                            <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                              {m.homeTeam}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 min-w-0">
                            <TeamCrest name={m.awayTeam} logo={m.awayLogo} size="sm" />
                            <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                              {m.awayTeam}
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-col items-center justify-center px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-[#14243A] border border-slate-200 dark:border-[#30445F] font-mono text-base font-black text-emerald-600 dark:text-[#A3F500] tabular-nums">
                          <span>{m.homeScore ?? 0}</span>
                          <span>{m.awayScore ?? 0}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {recordsTab === 'results' && (
            <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-[#30445F] bg-slate-50/70 dark:bg-[#14243A] flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800 dark:text-white">
                  Finished Football Match Results
                </span>
                <span className="text-[11px] font-mono text-[#64748B] dark:text-[#AAB6C8] tabular-nums">
                  {recentResults.length} fixtures
                </span>
              </div>
              {recentResults.length === 0 ? (
                <div className="p-10 text-center text-xs text-slate-500 dark:text-[#AAB6C8]">
                  No finished match results match your filter.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-[#30445F]/70">
                  {recentResults.slice(0, 60).map((r) => (
                    <div
                      key={r.id}
                      className="px-4 py-3 flex items-center justify-between gap-3 text-xs hover:bg-slate-50 dark:hover:bg-[#172A42]/60"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-[10px] text-[#64748B] dark:text-[#AAB6C8] truncate">
                          {r.country} · {r.league} · {r.startTimeLabel}
                        </div>
                        <div className="mt-1 flex items-center gap-2 font-semibold text-slate-900 dark:text-white truncate">
                          <span className="truncate">{r.homeTeam}</span>
                          <span className="text-[#64748B]">vs</span>
                          <span className="truncate">{r.awayTeam}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-[#14243A] border border-slate-200 dark:border-[#30445F] font-mono font-extrabold text-slate-900 dark:text-white tabular-nums">
                          {r.homeScore} - {r.awayScore}
                        </span>
                        <span className="text-[10px] font-mono uppercase text-[#22C55E] font-bold">
                          {r.statusText || 'FT'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <div className="px-4 py-2 border-t border-slate-200 dark:border-[#30445F] bg-slate-50/70 dark:bg-[#14243A]/70 text-[11px] text-slate-500 dark:text-[#AAB6C8] flex flex-wrap items-center justify-between gap-2">
                <span>
                  Scores powered by{' '}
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
                  </a>
                </span>
              </div>
            </div>
          )}

          {recordsTab === 'standings' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-2">
                    <Trophy className="w-4 h-4 text-[#FFB020]" />
                    <span className="text-sm font-bold text-slate-900 dark:text-white">
                      League Standings
                    </span>
                  </div>
                  <select
                    value={selectedStandingsPath}
                    onChange={(e) => setSelectedStandingsPath(e.target.value)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#071426] text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#A3F500]"
                  >
                    {standingsCompetitions.map((comp) => (
                      <option key={comp.path} value={comp.path}>
                        {comp.country ? `${comp.country} · ${comp.name}` : comp.name}
                      </option>
                    ))}
                  </select>
                </div>

                {standingsLoading ? (
                  <div className="py-10 text-center text-xs text-[#AAB6C8]">Loading league table...</div>
                ) : !standingsData || standingsData.standings.length === 0 ? (
                  <div className="py-10 text-center text-xs text-[#AAB6C8]">
                    Select a competition above to inspect its live standings table.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-[#30445F] text-slate-500 dark:text-[#AAB6C8]">
                          <th className="py-2 text-left font-semibold">#</th>
                          <th className="py-2 text-left font-semibold">Team</th>
                          <th className="py-2 text-right font-semibold">P</th>
                          <th className="py-2 text-right font-semibold">W</th>
                          <th className="py-2 text-right font-semibold">D</th>
                          <th className="py-2 text-right font-semibold">L</th>
                          <th className="py-2 text-right font-semibold">GD</th>
                          <th className="py-2 text-right font-semibold">Pts</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-[#30445F]/60">
                        {standingsData.standings.map((row) => (
                          <tr key={`${row.position}-${row.team}`}>
                            <td className="py-2 pr-2 font-mono text-[#64748B] tabular-nums">
                              {row.position}
                            </td>
                            <td className="py-2 pr-2 font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                              {row.teamLogo && (
                                <img
                                  src={row.teamLogo}
                                  alt=""
                                  referrerPolicy="no-referrer"
                                  className="w-4 h-4 object-contain shrink-0"
                                />
                              )}
                              <span className="truncate">{row.team}</span>
                            </td>
                            <td className="py-2 text-right font-mono tabular-nums text-slate-600 dark:text-[#AAB6C8]">
                              {row.played}
                            </td>
                            <td className="py-2 text-right font-mono tabular-nums text-[#22C55E]">
                              {row.won}
                            </td>
                            <td className="py-2 text-right font-mono tabular-nums text-[#64748B]">
                              {row.drawn}
                            </td>
                            <td className="py-2 text-right font-mono tabular-nums text-[#EF4444]">
                              {row.lost}
                            </td>
                            <td className="py-2 text-right font-mono tabular-nums text-[#AAB6C8]">
                              {row.gd}
                            </td>
                            <td className="py-2 text-right font-mono font-bold tabular-nums text-slate-900 dark:text-[#A3F500]">
                              {row.points}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                <div className="pt-2 border-t border-slate-100 dark:border-[#30445F]/70 text-[11px] text-slate-500 dark:text-[#AAB6C8]">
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
                      Standings &amp; player stats powered by{' '}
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
                </div>
              </div>

              <div className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-4 flex flex-col gap-3">
                <div className="flex items-center gap-2">
                  <Award className="w-4 h-4 text-[#A3F500]" />
                  <span className="text-sm font-bold text-slate-900 dark:text-white">Top Scorers</span>
                </div>
                {(standingsData?.topScorers?.length
                  ? standingsData.topScorers
                  : footballHub?.topScorers || []
                ).length === 0 ? (
                  <div className="py-8 text-center text-xs text-[#AAB6C8]">
                    No top scorers list published yet.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-[#30445F]/60">
                    {(standingsData?.topScorers?.length
                      ? standingsData.topScorers
                      : footballHub?.topScorers || []
                    )
                      .slice(0, 15)
                      .map((sc) => (
                        <div
                          key={`${sc.rank}-${sc.name}`}
                          className="py-2.5 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="w-5 text-center font-mono text-[#64748B] tabular-nums shrink-0">
                              {sc.rank}
                            </span>
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900 dark:text-white truncate">
                                {sc.name}
                              </div>
                              {sc.team && (
                                <div className="text-[10px] text-[#64748B] truncate">{sc.team}</div>
                              )}
                            </div>
                          </div>
                          <span className="px-2 py-0.5 rounded bg-[#A3F500]/15 text-[#A3F500] font-mono font-bold tabular-nums shrink-0">
                            {sc.goals} G
                          </span>
                        </div>
                      ))}
                  </div>
                )}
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
          )}

          {recordsTab === 'account' && (
            <div className="flex flex-col gap-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-3.5">
                  <div className="text-[11px] text-slate-500 dark:text-[#AAB6C8]">Total Bets</div>
                  <div className="font-mono text-lg font-extrabold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                    {accountSummary.totalBets}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-3.5">
                  <div className="text-[11px] text-slate-500 dark:text-[#AAB6C8]">Won / Cashed</div>
                  <div className="font-mono text-lg font-extrabold text-[#22C55E] mt-0.5 tabular-nums">
                    {accountSummary.won} / {accountSummary.cashedOut}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-3.5">
                  <div className="text-[11px] text-slate-500 dark:text-[#AAB6C8]">Total Staked</div>
                  <div className="font-mono text-lg font-extrabold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                    KES {(Number(accountSummary.totalStaked) || 0).toLocaleString()}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-3.5">
                  <div className="text-[11px] text-slate-500 dark:text-[#AAB6C8]">Total Returned</div>
                  <div className="font-mono text-lg font-extrabold text-[#FFB020] mt-0.5 tabular-nums">
                    KES {(Number(accountSummary.totalReturned) || 0).toLocaleString()}
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 dark:border-[#30445F] bg-slate-50/70 dark:bg-[#14243A] flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800 dark:text-white">
                    Wallet &amp; Transaction Records
                  </span>
                  <span className="text-[11px] font-mono text-[#64748B] dark:text-[#AAB6C8]">
                    {transactions.length} entries
                  </span>
                </div>
                {transactions.length === 0 ? (
                  <div className="p-8 text-center text-xs text-[#AAB6C8]">
                    Sign in and place bets or transact via M-Pesa to see full wallet records here.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-[#30445F]/60">
                    {transactions.slice(0, 40).map((tx) => (
                      <div
                        key={tx.id}
                        className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 dark:text-white truncate">
                            {tx.reference}
                          </div>
                          <div className="text-[10px] text-[#64748B] uppercase font-mono">
                            {tx.type} · {tx.timestamp} · {tx.status || 'completed'}
                          </div>
                        </div>
                        <span
                          className={`font-mono font-bold tabular-nums shrink-0 ${
                            tx.type === 'deposit' || tx.type === 'win'
                              ? 'text-[#22C55E]'
                              : 'text-[#EF4444]'
                          }`}
                        >
                          {tx.type === 'deposit' || tx.type === 'win' ? '+' : '-'}KSh{' '}
                          {(Number(tx.amount) || 0).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      ) : null}

      {viewMode === 'tickets' && (filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] py-16 px-6 text-center flex flex-col items-center gap-3">
          <Receipt className="w-8 h-8 text-[#64748B]" />
          <div>
            <p className="text-sm font-semibold text-slate-800 dark:text-white">
              {filter === 'placed'
                ? 'No active placed bets right now'
                : filter === 'complete'
                ? 'No completed winning tickets yet'
                : 'No lost tickets'}
            </p>
            <p className="text-xs text-slate-500 dark:text-[#AAB6C8] mt-1">
              {filter === 'placed'
                ? 'Place a sports multi-bet, virtual ticket, or jackpot slip to follow it here.'
                : filter === 'complete'
                ? 'Winning and cashed-out tickets will appear in this tab.'
                : 'Settled lost tickets stay hidden here away from your active bets.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onBrowseSports}
            className="sb-btn-lime px-4 py-2.5 rounded-lg text-xs cursor-pointer min-h-[40px]"
          >
            Browse Matches
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.map((bet) => {
            const ev = evaluations[bet.id];
            const localMeta = getLocalTicketMeta(bet.id);
            const isExpanded = expandedIds[bet.id] ?? bet.status === 'open';
            const wonCount = ev?.wonCount ?? (bet.status === 'won' ? bet.selections.length : 0);
            const lostCount = ev?.lostCount ?? 0;
            const totalCount = ev?.totalCount ?? bet.selections.length;
            const jpFinishMs = ev?.jackpotFinishTimeMs || localMeta?.jackpotFinishTimeMs;
            const jpFinishLabel =
              ev?.jackpotFinishLabel ||
              localMeta?.jackpotFinishLabel ||
              (jpFinishMs ? formatNairobiKickoff(jpFinishMs) : undefined);

            const canCashOut =
              bet.status === 'open' &&
              bet.type !== 'jackpot' &&
              lostCount === 0 &&
              (!ev || ev.legs.every((l) => l.legStatus === 'upcoming'));

            return (
              <div
                key={bet.id}
                className="rounded-xl border border-slate-200 dark:border-[#30445F] bg-white dark:bg-[#101F33] p-4 flex flex-col justify-between gap-3"
              >
                {/* Ticket Header */}
                <div className="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-[#30445F]/70 pb-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono font-bold text-sm text-slate-900 dark:text-white">
                        #{bet.ticketCode}
                      </span>
                      <span className="text-[#64748B]">·</span>
                      <span className="capitalize text-xs text-slate-500 dark:text-[#AAB6C8]">
                        {bet.type} · {bet.placedAt}
                      </span>
                    </div>
                    <div
                      className={`text-xs font-semibold mt-0.5 tabular-nums ${
                        bet.status === 'won'
                          ? 'text-[#22C55E]'
                          : bet.status === 'lost'
                          ? 'text-[#EF4444]'
                          : bet.status === 'cashed_out'
                          ? 'text-[#FFB020]'
                          : 'text-[#00B8FF]'
                      }`}
                    >
                      {bet.status === 'open'
                        ? `Open (${wonCount}/${totalCount})`
                        : bet.status === 'won'
                        ? `Won (${wonCount}/${totalCount})`
                        : bet.status === 'cashed_out'
                        ? 'Cashed Out'
                        : `Lost (${wonCount}W / ${lostCount}L / ${totalCount}T)`}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleExpand(bet.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50 dark:bg-[#14243A] text-xs font-semibold text-slate-700 dark:text-[#00B8FF] hover:border-[#00B8FF] cursor-pointer shrink-0"
                  >
                    <span>
                      {isExpanded ? 'Collapse' : bet.status === 'open' ? 'Follow Up' : 'Details'}
                    </span>
                    {isExpanded ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>

                {/* Summary Boxes */}
                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-lg bg-slate-50 dark:bg-[#14243A] border border-slate-200/70 dark:border-[#30445F] px-3 py-2">
                    <div className="text-[10px] text-slate-500 dark:text-[#AAB6C8]">Amount</div>
                    <div className="font-mono text-xs sm:text-sm font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">
                      KES {(Number(bet.stake) || 0).toLocaleString()}
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-50 dark:bg-[#14243A] border border-slate-200/70 dark:border-[#30445F] px-3 py-2">
                    <div className="text-[10px] text-slate-500 dark:text-[#AAB6C8]">
                      {bet.status === 'lost' ? 'Payout' : bet.status === 'won' ? 'Won' : 'Possible Payout'}
                    </div>
                    <div
                      className={`font-mono text-xs sm:text-sm font-bold tabular-nums mt-0.5 ${
                        bet.status === 'lost'
                          ? 'text-slate-400 dark:text-[#64748B]'
                          : 'text-[#22C55E]'
                      }`}
                    >
                      KES {bet.status === 'lost' ? '0' : (Number(bet.potentialWin) || 0).toLocaleString()}
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-50 dark:bg-[#14243A] border border-slate-200/70 dark:border-[#30445F] px-3 py-2">
                    <div className="text-[10px] text-slate-500 dark:text-[#AAB6C8]">Won/Lost/Total</div>
                    <div className="font-mono text-xs sm:text-sm font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">
                      {wonCount}/{lostCount}/{totalCount}
                    </div>
                  </div>
                </div>

                {/* Real Jackpot Finish Countdown Notice */}
                {bet.type === 'jackpot' && bet.status === 'open' && jpFinishMs && (
                  <div className="rounded-lg border border-[#FFB020]/30 bg-[#FFB020]/10 px-3 py-2 flex items-center justify-between gap-2 text-xs text-amber-700 dark:text-[#FFB020]">
                    <div className="flex items-center gap-2 min-w-0">
                      <Trophy className="w-4 h-4 shrink-0" />
                      <span className="truncate">
                        Jackpot settles after final fixture ends ({jpFinishLabel})
                      </span>
                    </div>
                    <span className="font-mono font-bold tabular-nums shrink-0">
                      {formatCountdown(jpFinishMs, nowMs)}
                    </span>
                  </div>
                )}

                {/* Rule Hint */}
                {bet.type !== 'jackpot' && bet.selections.length > 1 && (
                  <div className="text-[11px] text-slate-500 dark:text-[#AAB6C8]">
                    Accumulator rule: Pass all {totalCount} legs to win · 1 failed leg loses ticket.
                  </div>
                )}

                {/* Per-Match Follow-Up Events */}
                {isExpanded && (
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-[#AAB6C8]">
                      <span>Events (Odds {bet.totalOdds.toFixed(2)})</span>
                      <span className="text-[11px] font-normal text-[#64748B]">
                        Start &amp; End Times (EAT)
                      </span>
                    </div>

                    {bet.selections.map((s, idx) => {
                      const evLeg = ev?.legs[idx];
                      const metaLeg = localMeta?.legs[idx];
                      const startLabel = evLeg?.startTimeLabel || metaLeg?.startTimeLabel;
                      const endLabel = evLeg?.endTimeLabel || metaLeg?.endTimeLabel;
                      const legStatus =
                        evLeg?.legStatus ||
                        (bet.status === 'won' ? 'won' : bet.status === 'lost' ? 'lost' : 'upcoming');
                      const hasScore =
                        evLeg?.homeScore !== undefined && evLeg?.awayScore !== undefined;

                      return (
                        <div
                          key={idx}
                          className="rounded-lg border border-slate-200 dark:border-[#30445F] bg-slate-50/70 dark:bg-[#071426] p-3 flex flex-col gap-1.5 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-slate-900 dark:text-white truncate">
                              {s.matchLabel}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 font-semibold uppercase text-[11px] shrink-0 ${
                                legStatus === 'won'
                                  ? 'text-[#22C55E]'
                                  : legStatus === 'lost'
                                  ? 'text-[#EF4444]'
                                  : legStatus === 'live' || legStatus === 'awaiting_result'
                                  ? 'text-[#FFB020]'
                                  : 'text-slate-500 dark:text-[#AAB6C8]'
                              }`}
                            >
                              {legStatus === 'won' && <CheckCircle2 className="w-3.5 h-3.5" />}
                              {legStatus === 'lost' && <XCircle className="w-3.5 h-3.5" />}
                              <span>
                                {legStatus === 'live'
                                  ? `Live ${evLeg?.liveMinute || ''}`
                                  : legStatus === 'awaiting_result'
                                  ? 'Awaiting Result'
                                  : legStatus}
                              </span>
                            </span>
                          </div>

                          <div className="grid grid-cols-2 gap-2 text-[11px]">
                            <div>
                              <span className="text-[#64748B]">Type: </span>
                              <span className="text-slate-700 dark:text-white font-medium">
                                {s.marketLabel}
                              </span>
                            </div>
                            <div className="text-right font-mono tabular-nums text-[#64748B]">
                              {startLabel ? `Starts ${startLabel}` : 'Scheduled'}
                            </div>
                            <div>
                              <span className="text-[#64748B]">Pick: </span>
                              <span className="text-[#00B8FF] font-semibold">
                                {s.pickLabel} ({s.odds.toFixed(2)})
                              </span>
                            </div>
                            <div className="text-right font-mono tabular-nums text-slate-700 dark:text-white">
                              {hasScore
                                ? `Score ${evLeg?.homeScore} - ${evLeg?.awayScore}`
                                : legStatus === 'awaiting_result'
                                ? 'Waiting official FT'
                                : endLabel
                                ? `Ends ${endLabel}`
                                : 'Pending'}
                            </div>
                          </div>

                          {hasScore && endLabel && (
                            <div className="flex items-center gap-1 text-[10px] font-mono text-[#64748B] tabular-nums">
                              <Clock className="w-3 h-3" />
                              <span>Ended at {endLabel}</span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {bet.status === 'open' && (
                  <div className="flex items-center gap-2 pt-1">
                    {onRefreshResults && (
                      <button
                        type="button"
                        disabled={evaluatingBets}
                        onClick={onRefreshResults}
                        className="flex-1 py-2.5 rounded-lg bg-slate-100 dark:bg-[#14243A] border border-slate-200 dark:border-[#30445F] hover:border-[#00B8FF] text-slate-800 dark:text-[#00B8FF] text-xs font-semibold cursor-pointer min-h-[40px]"
                      >
                        {evaluatingBets ? 'Checking Results...' : 'Check Live Status'}
                      </button>
                    )}
                    {canCashOut && (
                      <button
                        type="button"
                        onClick={() => onCashOutBet(bet.id)}
                        className="flex-1 py-2.5 rounded-lg bg-[#FFB020]/15 border border-[#FFB020]/40 hover:bg-[#FFB020]/25 text-[#FFB020] text-xs font-bold font-mono tabular-nums cursor-pointer min-h-[40px]"
                      >
                        Cash Out KSh {Math.round((Number(bet.stake) || 0) * 0.92).toLocaleString()}
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
};
