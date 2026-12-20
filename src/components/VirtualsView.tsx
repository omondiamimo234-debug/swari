import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Play, Receipt, Timer, Trophy, Wallet } from 'lucide-react';
import { BetSelection, MatchItem, OddsOption } from '../types/sportsbook';
import { SLIDESHOW_AI_ART } from '../data/featuredSlides';
import { TeamCrest } from './TeamCrest';
import { VirtualStadium3D } from './games/three/VirtualStadium3D';

interface VirtualsViewProps {
  selections: BetSelection[];
  onToggleSelection: (match: MatchItem, option: OddsOption) => void;
  balance?: number;
  isLoggedIn?: boolean;
  onPlaceBet?: (
    stake: number,
    bonusAmount: number,
    potentialWin: number,
    overrideSelections?: BetSelection[]
  ) => string | null;
  onOpenBetSlip?: () => void;
  onOpenWallet?: () => void;
  onLogin?: () => void;
  onClearSlip?: () => void;
  heroBgUrl?: string;
  heroBgType?: 'image' | 'video';
}

const VIRTUAL_LEAGUES = [
  {
    id: 'kiron-league',
    label: 'Kiron Virtual League',
    provider: 'Kiron',
    homeTeam: 'Nairobi City V',
    awayTeam: 'Mombasa Stars V',
    homeColor: '#10b981',
    awayColor: '#e11d48',
  },
  {
    id: 'world-cup',
    label: 'Virtual World Cup',
    provider: 'Kiron',
    homeTeam: 'Kenya Stars V',
    awayTeam: 'Morocco Atlas V',
    homeColor: '#16a34a',
    awayColor: '#dc2626',
  },
  {
    id: 'pascal-turbo',
    label: 'Turbo League',
    provider: 'Pascal',
    homeTeam: 'Kisumu Lakers V',
    awayTeam: 'Eldoret Eagles V',
    homeColor: '#2563eb',
    awayColor: '#f59e0b',
  },
];

const HOME_PLAYERS = ['M. Olunga #9', 'V. Wanyama #12', 'B. Omala #11', 'J. Okumu #5', 'E. Omondi #7'];
const AWAY_PLAYERS = ['M. Kagere #14', 'A. Mwendwa #10', 'H. Juma #8', 'S. Abuya #6', 'D. Ochieng #4'];

const VIRTUAL_FIXTURES: MatchItem[] = [
  {
    id: 'vf-1',
    sport: 'virtuals',
    league: 'Kiron Virtual League',
    country: 'Virtual',
    homeTeam: 'Nairobi City V',
    awayTeam: 'Mombasa Stars V',
    kickoff: 'MD 14',
    isLive: true,
    liveMinute: "34'",
    homeScore: 1,
    awayScore: 0,
    marketCount: 18,
    markets: {
      '1X2': [
        { id: 'vf-1-1', label: 'Home Win (1)', shortLabel: '1', odds: 1.88, market: '1X2' },
        { id: 'vf-1-X', label: 'Draw (X)', shortLabel: 'X', odds: 3.35, market: '1X2' },
        { id: 'vf-1-2', label: 'Away Win (2)', shortLabel: '2', odds: 4.05, market: '1X2' },
      ],
      DC: [
        { id: 'vf-1-1X', label: '1X', shortLabel: '1X', odds: 1.22, market: 'DC' },
        { id: 'vf-1-12', label: '12', shortLabel: '12', odds: 1.30, market: 'DC' },
        { id: 'vf-1-X2', label: 'X2', shortLabel: 'X2', odds: 1.82, market: 'DC' },
      ],
      OU25: [
        { id: 'vf-1-O25', label: 'Over 2.5 Goals', shortLabel: 'Ov 2.5', odds: 1.75, market: 'OU25' },
        { id: 'vf-1-U25', label: 'Under 2.5 Goals', shortLabel: 'Un 2.5', odds: 1.98, market: 'OU25' },
      ],
      BTTS: [
        { id: 'vf-1-GG', label: 'GG', shortLabel: 'GG', odds: 1.72, market: 'BTTS' },
        { id: 'vf-1-NG', label: 'NG', shortLabel: 'NG', odds: 2.02, market: 'BTTS' },
      ],
    },
  },
  {
    id: 'vf-2',
    sport: 'virtuals',
    league: 'Kiron Virtual League',
    country: 'Virtual',
    homeTeam: 'Kisumu Lakers V',
    awayTeam: 'Eldoret Eagles V',
    kickoff: 'MD 14',
    isLive: true,
    liveMinute: "34'",
    homeScore: 1,
    awayScore: 1,
    marketCount: 18,
    markets: {
      '1X2': [
        { id: 'vf-2-1', label: 'Home Win (1)', shortLabel: '1', odds: 2.35, market: '1X2' },
        { id: 'vf-2-X', label: 'Draw (X)', shortLabel: 'X', odds: 3.15, market: '1X2' },
        { id: 'vf-2-2', label: 'Away Win (2)', shortLabel: '2', odds: 3.05, market: '1X2' },
      ],
      DC: [
        { id: 'vf-2-1X', label: '1X', shortLabel: '1X', odds: 1.34, market: 'DC' },
        { id: 'vf-2-12', label: '12', shortLabel: '12', odds: 1.32, market: 'DC' },
        { id: 'vf-2-X2', label: 'X2', shortLabel: 'X2', odds: 1.54, market: 'DC' },
      ],
      OU25: [
        { id: 'vf-2-O25', label: 'Over 2.5 Goals', shortLabel: 'Ov 2.5', odds: 1.62, market: 'OU25' },
        { id: 'vf-2-U25', label: 'Under 2.5 Goals', shortLabel: 'Un 2.5', odds: 2.20, market: 'OU25' },
      ],
      BTTS: [
        { id: 'vf-2-GG', label: 'GG', shortLabel: 'GG', odds: 1.60, market: 'BTTS' },
        { id: 'vf-2-NG', label: 'NG', shortLabel: 'NG', odds: 2.22, market: 'BTTS' },
      ],
    },
  },
  {
    id: 'vf-3',
    sport: 'virtuals',
    league: 'Kiron Virtual League',
    country: 'Virtual',
    homeTeam: 'Nakuru Athletic V',
    awayTeam: 'Thika United V',
    kickoff: 'Next 01:18',
    isLive: false,
    marketCount: 18,
    markets: {
      '1X2': [
        { id: 'vf-3-1', label: 'Home Win (1)', shortLabel: '1', odds: 2.05, market: '1X2' },
        { id: 'vf-3-X', label: 'Draw (X)', shortLabel: 'X', odds: 3.25, market: '1X2' },
        { id: 'vf-3-2', label: 'Away Win (2)', shortLabel: '2', odds: 3.55, market: '1X2' },
      ],
      DC: [
        { id: 'vf-3-1X', label: '1X', shortLabel: '1X', odds: 1.26, market: 'DC' },
        { id: 'vf-3-12', label: '12', shortLabel: '12', odds: 1.31, market: 'DC' },
        { id: 'vf-3-X2', label: 'X2', shortLabel: 'X2', odds: 1.68, market: 'DC' },
      ],
      OU25: [
        { id: 'vf-3-O25', label: 'Over 2.5 Goals', shortLabel: 'Ov 2.5', odds: 1.85, market: 'OU25' },
        { id: 'vf-3-U25', label: 'Under 2.5 Goals', shortLabel: 'Un 2.5', odds: 1.88, market: 'OU25' },
      ],
      BTTS: [
        { id: 'vf-3-GG', label: 'GG', shortLabel: 'GG', odds: 1.78, market: 'BTTS' },
        { id: 'vf-3-NG', label: 'NG', shortLabel: 'NG', odds: 1.96, market: 'BTTS' },
      ],
    },
  },
  {
    id: 'vf-4',
    sport: 'virtuals',
    league: 'Kiron Virtual League',
    country: 'Virtual',
    homeTeam: 'Machakos FC V',
    awayTeam: 'Nyeri Rangers V',
    kickoff: 'Next 01:18',
    isLive: false,
    marketCount: 18,
    markets: {
      '1X2': [
        { id: 'vf-4-1', label: 'Home Win (1)', shortLabel: '1', odds: 2.60, market: '1X2' },
        { id: 'vf-4-X', label: 'Draw (X)', shortLabel: 'X', odds: 3.10, market: '1X2' },
        { id: 'vf-4-2', label: 'Away Win (2)', shortLabel: '2', odds: 2.70, market: '1X2' },
      ],
      DC: [
        { id: 'vf-4-1X', label: '1X', shortLabel: '1X', odds: 1.42, market: 'DC' },
        { id: 'vf-4-12', label: '12', shortLabel: '12', odds: 1.33, market: 'DC' },
        { id: 'vf-4-X2', label: 'X2', shortLabel: 'X2', odds: 1.45, market: 'DC' },
      ],
      OU25: [
        { id: 'vf-4-O25', label: 'Over 2.5 Goals', shortLabel: 'Ov 2.5', odds: 1.92, market: 'OU25' },
        { id: 'vf-4-U25', label: 'Under 2.5 Goals', shortLabel: 'Un 2.5', odds: 1.82, market: 'OU25' },
      ],
      BTTS: [
        { id: 'vf-4-GG', label: 'GG', shortLabel: 'GG', odds: 1.84, market: 'BTTS' },
        { id: 'vf-4-NG', label: 'NG', shortLabel: 'NG', odds: 1.90, market: 'BTTS' },
      ],
    },
  },
];

export const VirtualsView: React.FC<VirtualsViewProps> = ({
  selections,
  onToggleSelection,
  balance = 0,
  isLoggedIn = false,
  onPlaceBet,
  onOpenBetSlip,
  onOpenWallet,
  onLogin,
  onClearSlip,
  heroBgUrl,
  heroBgType,
}) => {
  const [leagueId, setLeagueId] = useState(VIRTUAL_LEAGUES[0].id);
  const activeLeague = VIRTUAL_LEAGUES.find((l) => l.id === leagueId) || VIRTUAL_LEAGUES[0];
  const [matchMinute, setMatchMinute] = useState(34);
  const [score, setScore] = useState({ home: 1, away: 0 });
  const [stake, setStake] = useState(50);
  const [betFeedback, setBetFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [ball, setBall] = useState({
    x: 64,
    y: 46,
    player: 'M. Olunga #9',
    eventText: 'M. Olunga #9 drives down the right flank past the full-back',
  });

  // Featured live fixture synced to the selected virtual league
  const featuredLiveMatch: MatchItem = useMemo(
    () => ({
      ...VIRTUAL_FIXTURES[0],
      id: `vf-live-${activeLeague.id}`,
      league: activeLeague.label,
      homeTeam: activeLeague.homeTeam,
      awayTeam: activeLeague.awayTeam,
      liveMinute: `${matchMinute}'`,
      homeScore: score.home,
      awayScore: score.away,
      markets: {
        ...VIRTUAL_FIXTURES[0].markets,
        '1X2': [
          { id: `vf-live-${activeLeague.id}-1`, label: `${activeLeague.homeTeam} (1)`, shortLabel: '1', odds: 1.88, market: '1X2' },
          { id: `vf-live-${activeLeague.id}-X`, label: 'Draw (X)', shortLabel: 'X', odds: 3.35, market: '1X2' },
          { id: `vf-live-${activeLeague.id}-2`, label: `${activeLeague.awayTeam} (2)`, shortLabel: '2', odds: 4.05, market: '1X2' },
        ],
      },
    }),
    [activeLeague, matchMinute, score.away, score.home]
  );

  // Real-time animated 3D virtual match loop with named player commentary
  useEffect(() => {
    const timer = window.setInterval(() => {
      setMatchMinute((prev) => {
        if (prev >= 90) {
          setScore({ home: 0, away: 0 });
          return 1;
        }
        return prev + 1;
      });

      const x = 14 + Math.round(Math.random() * 72);
      const y = 18 + Math.round(Math.random() * 64);
      const homeActor = HOME_PLAYERS[Math.floor(Math.random() * HOME_PLAYERS.length)];
      const awayActor = AWAY_PLAYERS[Math.floor(Math.random() * AWAY_PLAYERS.length)];
      const isGoal = x > 80 || x < 20;

      if (isGoal && Math.random() > 0.7) {
        if (x > 80) {
          setScore((s) => ({ ...s, home: s.home + 1 }));
          setBall({
            x: 94,
            y: 48,
            player: homeActor,
            eventText: `GOAL! ${homeActor} rifles a clinical finish into the bottom corner!`,
          });
        } else {
          setScore((s) => ({ ...s, away: s.away + 1 }));
          setBall({
            x: 6,
            y: 52,
            player: awayActor,
            eventText: `GOAL! ${awayActor} curls it past the diving goalkeeper on the break!`,
          });
        }
      } else if (x > 62) {
        setBall({
          x,
          y,
          player: homeActor,
          eventText: `${homeActor} threads a through-ball into the 18-yard box`,
        });
      } else if (x < 38) {
        setBall({
          x,
          y,
          player: awayActor,
          eventText: `${awayActor} bursts forward on a rapid counter-attack`,
        });
      } else {
        const actor = Math.random() > 0.5 ? homeActor : awayActor;
        setBall({
          x,
          y,
          player: actor,
          eventText: `${actor} switches play across midfield with a crisp lofted pass`,
        });
      }
    }, 1250);
    return () => window.clearInterval(timer);
  }, []);

  const isSelected = (matchId: string, optionId: string) =>
    selections.some((s) => s.id === `${matchId}:${optionId}`);

  const totalOdds = useMemo(
    () =>
      selections.length > 0
        ? Number(selections.reduce((acc, s) => acc * s.odds, 1).toFixed(2))
        : 0,
    [selections]
  );

  const potentialWin = useMemo(
    () => Math.round(Math.max(0, stake) * totalOdds),
    [stake, totalOdds]
  );

  const handleQuickPlaceBet = () => {
    setBetFeedback(null);
    if (selections.length === 0) {
      // Auto-select Home Win on the live 3D virtual match so phone users can bet in 1 tap
      onToggleSelection(featuredLiveMatch, featuredLiveMatch.markets['1X2'][0]);
      setBetFeedback({
        type: 'ok',
        text: `Selected ${featuredLiveMatch.homeTeam} (1) @ ${featuredLiveMatch.markets['1X2'][0].odds.toFixed(2)}. Tap Place Bet again to confirm!`,
      });
      return;
    }
    if (!isLoggedIn) {
      setBetFeedback({ type: 'err', text: 'Sign in first to place your Virtual Football bet.' });
      onLogin?.();
      return;
    }
    if (stake < 10) {
      setBetFeedback({ type: 'err', text: 'Minimum stake is KSh 10.' });
      return;
    }
    if (balance < stake) {
      setBetFeedback({
        type: 'err',
        text: `Balance KSh ${balance.toLocaleString('en-KE')} is below stake KSh ${stake}. Deposit via M-Pesa.`,
      });
      return;
    }
    if (!onPlaceBet) {
      onOpenBetSlip?.();
      return;
    }
    const err = onPlaceBet(stake, 0, potentialWin, selections);
    if (err) {
      setBetFeedback({ type: 'err', text: err });
      return;
    }
    setBetFeedback({
      type: 'ok',
      text: `Bet placed! Stake KSh ${stake.toLocaleString('en-KE')} · Potential Win KSh ${potentialWin.toLocaleString('en-KE')}.`,
    });
  };

  const isBgVideo =
    heroBgType === 'video' ||
    Boolean(
      heroBgUrl &&
        (heroBgUrl.includes('/adaptive_video') || /\.(mp4|webm|mov|m3u8)(\?|$)/i.test(heroBgUrl))
    );

  return (
    <div className="flex flex-col gap-5 pb-36 xl:pb-6">
      {/* Virtual League Header & Animated Pitch */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-[#0B111B] overflow-hidden">
        <div className="relative p-5 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4 overflow-hidden">
          {heroBgUrl ? (
            isBgVideo ? (
              <video
                src={heroBgUrl}
                autoPlay
                muted
                loop
                playsInline
                className="absolute inset-0 w-full h-full object-cover opacity-55"
              />
            ) : (
              <img
                src={heroBgUrl}
                alt="SwariBet Virtual Pitch"
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover opacity-60"
              />
            )
          ) : (
            <img
              src={SLIDESHOW_AI_ART.virtualFootball}
              alt="SwariBet 3D Virtual Football Stadium"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover opacity-60 animate-cinema-kenburns"
            />
          )}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#0B111B]/90 via-[#0B111B]/55 to-[#0B111B]/35 pointer-events-none"
          />
          <div className="relative z-10">
            <div className="text-xs font-semibold text-emerald-400">
              SwariBet Virtual Sports · Kiron &amp; Pascal
            </div>
            <h1 className="text-2xl font-bold text-white tracking-tight mt-0.5">
              Virtual Football Matchday
            </h1>
          </div>
          <div className="relative z-10 flex items-center gap-1.5 flex-wrap">
            {VIRTUAL_LEAGUES.map((lg) => (
              <button
                key={lg.id}
                type="button"
                onClick={() => setLeagueId(lg.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  leagueId === lg.id
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-900/90 text-slate-300 border border-slate-700 hover:border-slate-500'
                }`}
              >
                {lg.label}
              </button>
            ))}
          </div>
        </div>

        {/* Live 3D Broadcast Stadium Simulation with Real Animated Players */}
        <div className="p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          <div className="lg:col-span-4 flex flex-col gap-3">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5 text-rose-400 font-mono font-semibold">
                <Play className="w-3.5 h-3.5 fill-current" />
                LIVE 3D · {matchMinute}&apos;
              </span>
              <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                <Timer className="w-3.5 h-3.5" />
                {activeLeague.label}
              </span>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <TeamCrest name={activeLeague.homeTeam} size="md" />
                <span className="text-sm font-bold text-white truncate">
                  {activeLeague.homeTeam}
                </span>
              </div>
              <div className="px-3 py-1 rounded-lg bg-[#0B111B] border border-slate-700 font-mono text-lg font-extrabold text-emerald-400 tabular-nums shrink-0">
                {score.home} - {score.away}
              </div>
              <div className="flex items-center gap-2 min-w-0 justify-end">
                <span className="text-sm font-bold text-white truncate text-right">
                  {activeLeague.awayTeam}
                </span>
                <TeamCrest name={activeLeague.awayTeam} size="md" />
              </div>
            </div>

            <div className="rounded-lg border border-slate-800 bg-[#0D1524] px-3 py-2.5 flex flex-col gap-1">
              <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                <span>ON THE BALL</span>
                <span className="text-emerald-400 font-bold">{ball.player}</span>
              </div>
              <div className="text-xs text-emerald-200 font-medium leading-snug">
                {ball.eventText}
              </div>
            </div>

            {/* Instant 1X2 Quick Pick directly on the live 3D match */}
            <div className="grid grid-cols-3 gap-2">
              {featuredLiveMatch.markets['1X2'].map((opt) => {
                const active = isSelected(featuredLiveMatch.id, opt.id);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setBetFeedback(null);
                      onToggleSelection(featuredLiveMatch, opt);
                    }}
                    className={`min-h-[44px] rounded-lg border text-xs flex flex-col items-center justify-center transition-colors cursor-pointer ${
                      active
                        ? 'bg-emerald-500 border-emerald-400 text-slate-950 font-extrabold shadow-md shadow-emerald-500/25'
                        : 'bg-slate-900 border-slate-700 text-slate-100 hover:border-emerald-500/60'
                    }`}
                  >
                    <span className="text-[10px] opacity-85">{opt.shortLabel}</span>
                    <span className="font-mono font-bold tabular-nums">{opt.odds.toFixed(2)}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Real 3D Broadcast Stadium with 15 Articulated Human Players & Cheering Crowd */}
          <div className="lg:col-span-8">
            <VirtualStadium3D
              ballX={ball.x}
              ballY={ball.y}
              homeTeam={activeLeague.homeTeam}
              awayTeam={activeLeague.awayTeam}
              homeScore={score.home}
              awayScore={score.away}
              homeColor={activeLeague.homeColor}
              awayColor={activeLeague.awayColor}
              minute={matchMinute}
              isPlaying={true}
              eventText={ball.eventText}
              activePlayer={ball.player}
              heightClass="h-60 sm:h-72 lg:h-80"
            />
          </div>
        </div>
      </div>

      {/* Inline Mobile / Quick Virtual Place Bet Panel */}
      <div className="rounded-xl border border-emerald-500/30 bg-white dark:bg-[#121A27] p-4 flex flex-col gap-3 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-extrabold text-slate-900 dark:text-white">
            <Receipt className="w-4 h-4 text-emerald-500" />
            <span>
              {selections.length > 0
                ? `Virtual Bet Ticket (${selections.length} pick${selections.length > 1 ? 's' : ''} · ${totalOdds.toFixed(2)}x)`
                : 'Quick Virtual Bet — Tap any odd below or hit Place Bet'}
            </span>
          </div>
          {selections.length > 0 && onClearSlip && (
            <button
              type="button"
              onClick={() => {
                setBetFeedback(null);
                onClearSlip();
              }}
              className="text-[11px] font-bold text-slate-500 hover:text-rose-500 cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {[20, 50, 100, 500].map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => {
                setBetFeedback(null);
                setStake(v);
              }}
              className={`px-3 py-1.5 rounded-lg font-mono text-xs font-bold border cursor-pointer ${
                stake === v
                  ? 'bg-emerald-600 border-emerald-500 text-white'
                  : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100'
              }`}
            >
              KSh {v}
            </button>
          ))}
          <div className="flex items-center gap-1.5 ml-auto">
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Stake</span>
            <input
              type="number"
              min={10}
              step={10}
              value={stake}
              onChange={(e) => {
                setBetFeedback(null);
                setStake(Math.max(10, Number(e.target.value) || 10));
              }}
              aria-label="Virtual bet stake in KSh"
              className="w-24 min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 font-mono text-xs font-bold text-slate-900 dark:text-white text-right"
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
          <button
            type="button"
            onClick={handleQuickPlaceBet}
            className="flex-1 min-h-[46px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-md shadow-emerald-600/20 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              {selections.length > 0
                ? `Place Bet · KSh ${stake.toLocaleString('en-KE')} (Win KSh ${potentialWin.toLocaleString('en-KE')})`
                : `Quick Bet ${activeLeague.homeTeam} · KSh ${stake.toLocaleString('en-KE')}`}
            </span>
          </button>
          {onOpenBetSlip && (
            <button
              type="button"
              onClick={onOpenBetSlip}
              className="min-h-[46px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:border-emerald-500 text-slate-800 dark:text-slate-100 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Receipt className="w-4 h-4 text-amber-500" />
              <span>Bet Slip ({selections.length})</span>
            </button>
          )}
        </div>

        {betFeedback && (
          <div
            className={`px-3 py-2 rounded-lg text-xs font-semibold flex flex-wrap items-center justify-between gap-2 ${
              betFeedback.type === 'ok'
                ? 'bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                : 'bg-rose-500/15 border border-rose-500/30 text-rose-700 dark:text-rose-300'
            }`}
          >
            <span>{betFeedback.text}</span>
            {betFeedback.type === 'err' && isLoggedIn && onOpenWallet && (
              <button
                type="button"
                onClick={onOpenWallet}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer"
              >
                <Wallet className="w-3 h-3" />
                Deposit M-Pesa
              </button>
            )}
          </div>
        )}
      </div>

      {/* Virtual Fixtures Odds Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121A27] overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
            <Trophy className="w-4 h-4 text-emerald-500" />
            <span>Virtual Matchday Coupons (Tap odds then Place Bet)</span>
          </div>
          <span className="text-xs font-mono text-slate-500">Instant Results</span>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
          {VIRTUAL_FIXTURES.map((match) => (
            <div
              key={match.id}
              className="grid grid-cols-1 sm:grid-cols-12 items-center gap-3 px-4 py-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/25"
            >
              <div className="sm:col-span-6 min-w-0">
                <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mb-1">
                  {match.isLive ? `LIVE ${match.liveMinute}` : match.kickoff} · {match.league}
                </div>
                <div className="flex flex-col gap-1 text-sm font-semibold text-slate-900 dark:text-white">
                  <div className="flex items-center gap-2">
                    <TeamCrest name={match.homeTeam} size="sm" />
                    <span className="truncate">{match.homeTeam}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <TeamCrest name={match.awayTeam} size="sm" />
                    <span className="truncate">{match.awayTeam}</span>
                  </div>
                </div>
              </div>

              <div className="sm:col-span-6 grid grid-cols-3 gap-2">
                {match.markets['1X2'].map((opt) => {
                  const active = isSelected(match.id, opt.id);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setBetFeedback(null);
                        onToggleSelection(match, opt);
                      }}
                      className={`h-11 rounded-lg border text-xs flex flex-col items-center justify-center transition-colors cursor-pointer ${
                        active
                          ? 'bg-emerald-600 border-emerald-500 text-white font-semibold'
                          : 'bg-slate-50 dark:bg-slate-900/80 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:border-emerald-500/60'
                      }`}
                    >
                      <span className="text-[10px] opacity-80">{opt.shortLabel}</span>
                      <span className="font-mono font-bold tabular-nums">
                        {opt.odds.toFixed(2)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Always-Visible Mobile Sticky Place Bet Bar (above bottom nav) */}
      <div className="xl:hidden fixed left-3 right-3 bottom-[72px] z-30">
        <div className="rounded-2xl border border-emerald-500/40 bg-[#0B111B]/95 backdrop-blur-md px-3 py-2.5 shadow-2xl flex items-center gap-2.5">
          <div className="min-w-0 flex-1">
            <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 truncate">
              {selections.length > 0
                ? `${selections.length} Pick${selections.length > 1 ? 's' : ''} · ${totalOdds.toFixed(2)}x Odds`
                : 'Virtual Football'}
            </div>
            <div className="text-xs font-mono font-extrabold text-white truncate">
              {selections.length > 0
                ? `Win KSh ${potentialWin.toLocaleString('en-KE')}`
                : `Stake KSh ${stake.toLocaleString('en-KE')}`}
            </div>
          </div>
          {onOpenBetSlip && selections.length > 0 && (
            <button
              type="button"
              onClick={onOpenBetSlip}
              className="min-h-[42px] px-3 rounded-xl border border-slate-700 bg-slate-900 text-slate-100 text-xs font-bold cursor-pointer shrink-0"
            >
              Slip
            </button>
          )}
          <button
            type="button"
            onClick={handleQuickPlaceBet}
            className="min-h-[42px] px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black inline-flex items-center gap-1.5 shadow-lg shadow-emerald-500/25 cursor-pointer shrink-0"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Place Bet · KSh {stake}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
