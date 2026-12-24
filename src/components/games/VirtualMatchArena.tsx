import React, { useEffect, useRef, useState } from 'react';
import { Gift, Play, Trophy, Volume2, VolumeX } from 'lucide-react';
import { CasinoGame, CasinoWalletMode } from '../../types/sportsbook';
import { casinoAudio, isCasinoMuted, setCasinoMuted } from '../../utils/casinoAudio';
import { logRealCasinoHistory, requestCasinoOutcome } from '../../utils/casinoControlClient';
import { readActiveGameState, writeActiveGameState } from '../../utils/walletPersistence';
import { VirtualStadium3D } from './three/VirtualStadium3D';

interface PersistedPickBoxState {
  mode?: 'pickabox' | 'match';
  stake: number;
  boxPrizes: number[];
  boxPlaying: boolean;
  serverBoxMult?: number | null;
  fixtureIdx?: number;
  pick?: '1' | 'X' | '2' | 'O25';
  finalHomeGoals?: number;
  finalAwayGoals?: number;
}

interface VirtualMatchArenaProps {
  game: CasinoGame;
  userId?: string | null;
  customImageUrl?: string;
  walletMode?: CasinoWalletMode;
  balance: number;
  isLoggedIn: boolean;
  isPaused?: boolean;
  onWalletDelta: (delta: number, label: string) => boolean;
  onInPlayStakeChange?: (stake: number) => void;
  onOpenWallet: () => void;
  onLogin: () => void;
}

const MATCHUPS = [
  {
    home: 'Nairobi City V',
    away: 'Mombasa Stars V',
    homeColor: '#10b981',
    awayColor: '#e11d48',
    o1: 2.1,
    ox: 3.1,
    o2: 2.9,
  },
  {
    home: 'Kisumu Lakers V',
    away: 'Eldoret Eagles V',
    homeColor: '#2563eb',
    awayColor: '#f59e0b',
    o1: 2.2,
    ox: 3.05,
    o2: 2.8,
  },
  {
    home: 'Gor Warriors V',
    away: 'Leopards Utd V',
    homeColor: '#16a34a',
    awayColor: '#2563eb',
    o1: 2.05,
    ox: 3.1,
    o2: 2.95,
  },
  {
    home: 'Harambee Stars V',
    away: 'Atlas Lions V',
    homeColor: '#dc2626',
    awayColor: '#059669',
    o1: 2.25,
    ox: 3.0,
    o2: 2.75,
  },
];

const MATCH_HOME_PLAYERS = ['M. Olunga #9', 'V. Wanyama #12', 'B. Omala #11', 'J. Okumu #5'];
const MATCH_AWAY_PLAYERS = ['M. Kagere #14', 'A. Mwendwa #10', 'H. Juma #8', 'S. Abuya #6'];

export const VirtualMatchArena: React.FC<VirtualMatchArenaProps> = ({
  game,
  userId = null,
  customImageUrl,
  walletMode = 'real',
  balance,
  isLoggedIn,
  isPaused = false,
  onWalletDelta,
  onInPlayStakeChange,
  onOpenWallet,
  onLogin,
}) => {
  const unitLabel = walletMode === 'demo' ? 'DEMO' : 'KSh';
  const stageBg = (customImageUrl || '').trim() || game.imageUrl;
  const isPickABox = game.themeKey === 'pickabox';
  const savedBox = isPickABox
    ? readActiveGameState<PersistedPickBoxState>(userId, game.id)
    : null;

  const [stake, setStake] = useState<number>(() =>
    savedBox?.boxPlaying ? savedBox.stake : Math.max(game.minBet, 50)
  );
  const [muted, setMuted] = useState<boolean>(() => isCasinoMuted());
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err' | 'info'; text: string } | null>(
    () =>
      savedBox?.boxPlaying
        ? {
            type: 'info',
            text: `Resumed Pick-A-Box round (KSh ${savedBox.stake.toLocaleString()} staked). Choose 1 of the 5 Vaults!`,
          }
        : null
  );

  // Pick-A-Box state
  const [boxPlaying, setBoxPlaying] = useState(() => Boolean(savedBox?.boxPlaying));
  const [boxPrizes, setBoxPrizes] = useState<number[]>(() =>
    savedBox?.boxPlaying ? savedBox.boxPrizes || [] : []
  );
  const [pickedIdx, setPickedIdx] = useState<number | null>(null);

  // Virtual Match state
  const [fixtureIdx, setFixtureIdx] = useState(0);
  const [pick, setPick] = useState<'1' | 'X' | '2' | 'O25'>('1');
  const [matchRunning, setMatchRunning] = useState(false);
  const [minute, setMinute] = useState(0);
  const [score, setScore] = useState({ home: 0, away: 0 });
  const [ballPos, setBallPos] = useState({ x: 50, y: 50 });
  const [activePlayer, setActivePlayer] = useState('M. Olunga #9');
  const [commentary, setCommentary] = useState('Players warming up in 3D stadium — Kickoff when ready');

  const timerRef = useRef<number | null>(null);
  const actionLockRef = useRef(false);
  const serverBoxMultRef = useRef<number | null>(
    typeof savedBox?.serverBoxMult === 'number' ? savedBox.serverBoxMult : null
  );

  useEffect(() => {
    if (timerRef.current) window.clearInterval(timerRef.current);
    setMatchRunning(false);
    if (isPickABox) {
      const restored = readActiveGameState<PersistedPickBoxState>(userId, game.id);
      if (restored?.boxPlaying) {
        setStake(restored.stake);
        setBoxPrizes(restored.boxPrizes || []);
        setBoxPlaying(true);
        setPickedIdx(null);
        setStatusMsg({
          type: 'info',
          text: `Resumed Pick-A-Box round (KSh ${restored.stake.toLocaleString()} staked). Choose 1 of the 5 Vaults!`,
        });
      } else {
        setBoxPlaying(false);
        setBoxPrizes([]);
        setPickedIdx(null);
        setStatusMsg(null);
      }
    } else {
      setBoxPlaying(false);
      setBoxPrizes([]);
      setPickedIdx(null);
      const savedMatch = readActiveGameState<PersistedPickBoxState>(userId, game.id);
      if (savedMatch?.mode === 'match' && typeof savedMatch.finalHomeGoals === 'number') {
        writeActiveGameState(userId, game.id, null);
        onInPlayStakeChange?.(0);
        const fIdx = savedMatch.fixtureIdx ?? 0;
        const fixture = MATCHUPS[fIdx] || MATCHUPS[0];
        const hGoals = savedMatch.finalHomeGoals;
        const aGoals = savedMatch.finalAwayGoals ?? 0;
        const mPick = savedMatch.pick || '1';
        const mStake = savedMatch.stake || stake;
        setFixtureIdx(fIdx);
        setPick(mPick);
        setScore({ home: hGoals, away: aGoals });
        setMinute(90);
        const timer = window.setTimeout(() => {
          const result1x2: '1' | 'X' | '2' =
            hGoals > aGoals ? '1' : aGoals > hGoals ? '2' : 'X';
          const won =
            (mPick === 'O25' && hGoals + aGoals >= 3) ||
            (mPick !== 'O25' && mPick === result1x2);
          if (won) {
            const mult =
              mPick === '1'
                ? fixture.o1
                : mPick === 'X'
                ? fixture.ox
                : mPick === '2'
                ? fixture.o2
                : 1.85;
            const payout = Math.round(mStake * mult);
            onWalletDelta(payout, `${game.title} FT ${hGoals}-${aGoals}`);
            casinoAudio.win();
            setStatusMsg({
              type: 'ok',
              text: `Resumed Match FT ${hGoals}-${aGoals}! Won KSh ${payout.toLocaleString()}!`,
            });
          } else {
            setStatusMsg({
              type: 'info',
              text: `Resumed Match FT ${hGoals}-${aGoals} (${result1x2}). Try the next fixture!`,
            });
          }
        }, 260);
        return () => window.clearTimeout(timer);
      }
      setStatusMsg(null);
    }
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, [game.id, isPickABox, userId]);

  useEffect(() => {
    if (isPickABox && boxPlaying) {
      writeActiveGameState<PersistedPickBoxState>(userId, game.id, {
        mode: 'pickabox',
        stake,
        boxPrizes,
        boxPlaying: true,
        serverBoxMult: serverBoxMultRef.current,
      });
      onInPlayStakeChange?.(stake);
    } else if (isPickABox) {
      writeActiveGameState(userId, game.id, null);
      onInPlayStakeChange?.(0);
    } else {
      onInPlayStakeChange?.(matchRunning ? stake : 0);
    }
  }, [isPickABox, boxPlaying, boxPrizes, matchRunning, stake, userId, game.id, onInPlayStakeChange]);

  const debitStake = (label: string): boolean => {
    if (walletMode === 'real' && !isLoggedIn) {
      setStatusMsg({ type: 'err', text: 'Sign in and deposit via M-Pesa to play real KES games.' });
      onLogin();
      return false;
    }
    if (balance < stake || balance <= 0) {
      setStatusMsg({
        type: 'err',
        text:
          walletMode === 'demo'
            ? `Insufficient Demo Chips (${balance.toLocaleString()} DEMO). Tap Refill Demo Chips.`
            : `Balance KSh ${balance.toLocaleString('en-KE')} is below stake KSh ${stake}. Deposit via M-Pesa.`,
      });
      return false;
    }
    const ok = onWalletDelta(-stake, label);
    if (!ok) {
      setStatusMsg({
        type: 'err',
        text:
          walletMode === 'demo'
            ? 'Insufficient Demo Chips. Tap Refill Demo Chips.'
            : 'Insufficient wallet balance. Deposit via M-Pesa.',
      });
      return false;
    }
    return true;
  };

  // Pick A Box handlers
  const startPickABox = async () => {
    if (boxPlaying || actionLockRef.current) return;
    if (isPaused) {
      setStatusMsg({ type: 'err', text: `${game.title} is temporarily paused by Admin.` });
      return;
    }
    if (walletMode === 'real' && !isLoggedIn) {
      setStatusMsg({ type: 'err', text: 'Sign in and deposit via M-Pesa to play real KES games.' });
      onLogin();
      return;
    }
    if (balance < stake || balance <= 0) {
      setStatusMsg({
        type: 'err',
        text:
          walletMode === 'demo'
            ? `Insufficient Demo Chips (${balance.toLocaleString()} DEMO). Tap Refill Demo Chips.`
            : `Balance KSh ${balance.toLocaleString('en-KE')} is below stake KSh ${stake}. Deposit via M-Pesa.`,
      });
      return;
    }

    actionLockRef.current = true;
    const serverRes = await requestCasinoOutcome(game.id, { stake, mode: 'pickabox' });
    actionLockRef.current = false;
    if (!serverRes.ok) {
      setStatusMsg({ type: 'err', text: serverRes.error || `${game.title} could not start.` });
      return;
    }

    if (!debitStake(`${game.title} Entry`)) return;

    const srvMult = Number(serverRes.outcome?.boxMult);
    serverBoxMultRef.current = Number.isFinite(srvMult) ? Math.max(0, srvMult) : null;

    const prizePool = [0, 0, 1.1, 1.3, 2.1];
    const shuffled = [...prizePool].sort(() => Math.random() - 0.5);
    setBoxPrizes(shuffled);
    setPickedIdx(null);
    setBoxPlaying(true);
    setStatusMsg({ type: 'info', text: 'Choose 1 of the 5 Mystery Vaults!' });
    casinoAudio.click();
  };

  const openBox = (idx: number) => {
    if (!boxPlaying || pickedIdx !== null) return;
    let mult = boxPrizes[idx] ?? 0;
    if (serverBoxMultRef.current !== null) {
      mult = serverBoxMultRef.current;
      const nextPrizes = [...boxPrizes];
      nextPrizes[idx] = mult;
      setBoxPrizes(nextPrizes);
      serverBoxMultRef.current = null;
    }
    setPickedIdx(idx);
    setBoxPlaying(false);
    const win = Math.round(stake * mult);
    if (win > 0) {
      onWalletDelta(win, `${game.title} (${mult}x)`);
      casinoAudio.win(mult >= 3);
      setStatusMsg({
        type: 'ok',
        text: `Vault #${idx + 1} held ${mult}x! Credited ${unitLabel} ${win.toLocaleString()}!`,
      });
    } else {
      casinoAudio.lose();
      setStatusMsg({
        type: 'info',
        text: `Vault #${idx + 1} was empty (0x). Play again!`,
      });
    }
    if (walletMode === 'real') {
      void logRealCasinoHistory({
        gameId: game.id,
        gameTitle: game.title,
        engine: game.engine,
        stake,
        payout: win,
        multiplier: mult,
        outcomeSummary: `Pick-A-Box Vault #${idx + 1} (${mult}x)`,
      });
    }
  };

  // Virtual Match Simulator
  const kickoffMatch = async () => {
    if (matchRunning || actionLockRef.current) return;
    if (isPaused) {
      setStatusMsg({ type: 'err', text: `${game.title} is temporarily paused by Admin.` });
      return;
    }
    if (walletMode === 'real' && !isLoggedIn) {
      setStatusMsg({ type: 'err', text: 'Sign in and deposit via M-Pesa to play real KES games.' });
      onLogin();
      return;
    }
    if (balance < stake || balance <= 0) {
      setStatusMsg({
        type: 'err',
        text:
          walletMode === 'demo'
            ? `Insufficient Demo Chips (${balance.toLocaleString()} DEMO). Tap Refill Demo Chips.`
            : `Balance KSh ${balance.toLocaleString('en-KE')} is below stake KSh ${stake}. Deposit via M-Pesa.`,
      });
      return;
    }

    actionLockRef.current = true;
    const serverRes = await requestCasinoOutcome(game.id, { stake, mode: 'match', pick });
    actionLockRef.current = false;
    if (!serverRes.ok) {
      setStatusMsg({ type: 'err', text: serverRes.error || `${game.title} could not kickoff.` });
      return;
    }

    const fixture = MATCHUPS[fixtureIdx];
    if (!debitStake(`${game.title}: ${fixture.home} vs ${fixture.away}`)) return;

    setMatchRunning(true);
    setStatusMsg(null);
    setMinute(0);
    setScore({ home: 0, away: 0 });
    setCommentary('Kickoff! High tempo from the whistle');
    casinoAudio.click();

    let hGoalsPlanned =
      typeof serverRes.outcome?.homeGoals === 'number'
        ? Math.max(0, Math.min(7, Math.round(serverRes.outcome.homeGoals)))
        : 0;
    let aGoalsPlanned =
      typeof serverRes.outcome?.awayGoals === 'number'
        ? Math.max(0, Math.min(7, Math.round(serverRes.outcome.awayGoals)))
        : 0;
    if (
      typeof serverRes.outcome?.homeGoals !== 'number' &&
      typeof serverRes.outcome?.awayGoals !== 'number'
    ) {
      for (let m = 6; m <= 90; m += 6) {
        if (Math.random() < 0.14) {
          if (Math.random() < 0.54) hGoalsPlanned += 1;
          else aGoalsPlanned += 1;
        }
      }
    }

    const minuteSlots = [12, 24, 36, 48, 54, 60, 66, 72, 78, 84, 90].sort(
      () => Math.random() - 0.5
    );
    const goalEvents: Array<{ min: number; team: 'home' | 'away' }> = [];
    for (let i = 0; i < hGoalsPlanned && minuteSlots.length > 0; i += 1) {
      goalEvents.push({ min: minuteSlots.pop()!, team: 'home' });
    }
    for (let i = 0; i < aGoalsPlanned && minuteSlots.length > 0; i += 1) {
      goalEvents.push({ min: minuteSlots.pop()!, team: 'away' });
    }
    goalEvents.sort((a, b) => a.min - b.min);

    writeActiveGameState<PersistedPickBoxState>(userId, game.id, {
      mode: 'match',
      stake,
      boxPrizes: [],
      boxPlaying: false,
      fixtureIdx,
      pick,
      finalHomeGoals: hGoalsPlanned,
      finalAwayGoals: aGoalsPlanned,
    });
    onInPlayStakeChange?.(stake);

    let min = 0;
    let hGoals = 0;
    let aGoals = 0;

    if (timerRef.current) window.clearInterval(timerRef.current);
    timerRef.current = window.setInterval(() => {
      min += 6;
      const x = 18 + Math.round(Math.random() * 64);
      const y = 20 + Math.round(Math.random() * 60);
      const event = goalEvents.find((ev) => ev.min === min);

      const homeActor = MATCH_HOME_PLAYERS[Math.floor(Math.random() * MATCH_HOME_PLAYERS.length)];
      const awayActor = MATCH_AWAY_PLAYERS[Math.floor(Math.random() * MATCH_AWAY_PLAYERS.length)];

      if (event) {
        if (event.team === 'home') {
          hGoals += 1;
          setBallPos({ x: 94, y: 50 });
          setActivePlayer(homeActor);
          setCommentary(`GOAL! ${homeActor} fires ${fixture.home} ahead into the bottom corner (${min}')`);
          casinoAudio.gemSafe(3);
        } else {
          aGoals += 1;
          setBallPos({ x: 6, y: 50 });
          setActivePlayer(awayActor);
          setCommentary(`GOAL! ${awayActor} finishes on the break for ${fixture.away} (${min}')`);
          casinoAudio.gemSafe(3);
        }
        setScore({ home: hGoals, away: aGoals });
      } else {
        setBallPos({ x, y });
        const actor = x >= 50 ? homeActor : awayActor;
        setActivePlayer(actor);
        setCommentary(
          x > 58
            ? `${actor} drives ${fixture.home} into the penalty area...`
            : x < 42
            ? `${actor} leads a rapid ${fixture.away} wing counter`
            : `${actor} sprays a sharp pass across midfield`
        );
      }

      setMinute(Math.min(90, min));

      if (min >= 90) {
        if (timerRef.current) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
        writeActiveGameState(userId, game.id, null);
        onInPlayStakeChange?.(0);
        setMatchRunning(false);
        const result1x2: '1' | 'X' | '2' =
          hGoals > aGoals ? '1' : aGoals > hGoals ? '2' : 'X';
        const isOver25 = hGoals + aGoals >= 3;
        const won =
          (pick === 'O25' && isOver25) ||
          (pick !== 'O25' && pick === result1x2);

        if (won) {
          const mult =
            pick === '1'
              ? fixture.o1
              : pick === 'X'
              ? fixture.ox
              : pick === '2'
              ? fixture.o2
              : 1.85;
          const payout = Math.round(stake * mult);
          onWalletDelta(payout, `${game.title} FT ${hGoals}-${aGoals}`);
          casinoAudio.win();
          setStatusMsg({
            type: 'ok',
            text: `Full Time ${hGoals}-${aGoals}! Won ${unitLabel} ${payout.toLocaleString()}!`,
          });
          if (walletMode === 'real') {
            void logRealCasinoHistory({
              gameId: game.id,
              gameTitle: game.title,
              engine: game.engine,
              stake,
              payout,
              multiplier: mult,
              outcomeSummary: `Virtual FT ${hGoals}-${aGoals} (${pick})`,
            });
          }
        } else {
          casinoAudio.lose();
          setStatusMsg({
            type: 'info',
            text: `Full Time ${hGoals}-${aGoals} (${result1x2}). Try the next fixture!`,
          });
          if (walletMode === 'real') {
            void logRealCasinoHistory({
              gameId: game.id,
              gameTitle: game.title,
              engine: game.engine,
              stake,
              payout: 0,
              multiplier: 0,
              outcomeSummary: `Virtual FT ${hGoals}-${aGoals} (${result1x2})`,
            });
          }
        }
        setFixtureIdx((i) => (i + 1) % MATCHUPS.length);
      }
    }, 420);
  };

  const toggleMute = () => {
    const next = !muted;
    setCasinoMuted(next);
    setMuted(next);
  };

  const currentFixture = MATCHUPS[fixtureIdx];

  return (
    <div className="relative overflow-hidden rounded-2xl border border-[#30445F] bg-gradient-to-br from-[#14243A] via-[#071426] to-[#101F33] p-4 sm:p-6 shadow-2xl">
      {/* Living Animated Stadium / Vault Studio Backdrop */}
      {stageBg && (
        <img
          src={stageBg}
          alt=""
          referrerPolicy="no-referrer"
          className={`absolute inset-0 w-full h-full object-cover opacity-35 pointer-events-none ${
            matchRunning ? 'animate-cinema-flight' : 'animate-cinema-kenburns'
          }`}
        />
      )}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none bg-gradient-to-br from-[#071426]/90 via-[#071426]/80 to-[#071426]/94"
      />

      <div className="relative z-10 flex flex-col gap-5">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2.5">
          {isPickABox ? (
            <Gift className="w-5 h-5 text-[#FFB020]" />
          ) : (
            <Trophy className="w-5 h-5 text-[#A3F500]" />
          )}
          <div>
            <h2 className="text-lg sm:text-xl font-black text-white leading-none">{game.title}</h2>
            <div className="text-[11px] text-[#AAB6C8] mt-1">{game.tagline}</div>
          </div>
        </div>
        <button
          type="button"
          onClick={toggleMute}
          aria-label={muted ? 'Unmute sounds' : 'Mute sounds'}
          className="p-2 rounded-lg bg-[#101F33] border border-[#30445F] text-white cursor-pointer"
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>
      </div>

      {isPickABox ? (
        <div className="flex flex-col gap-5">
          <div className="grid grid-cols-5 gap-2.5 sm:gap-4 max-w-2xl mx-auto w-full py-4">
            {Array.from({ length: 5 }, (_, i) => {
              const revealed = pickedIdx !== null;
              const isMine = pickedIdx === i;
              const mult = boxPrizes[i] ?? 0;
              return (
                <button
                  key={i}
                  type="button"
                  disabled={!boxPlaying}
                  onClick={() => openBox(i)}
                  className={`relative overflow-hidden aspect-square rounded-2xl border-2 flex flex-col items-center justify-center gap-1 transition-all duration-200 cursor-pointer shadow-[inset_0_2px_0_rgba(255,255,255,0.22),0_10px_22px_rgba(0,0,0,0.5)] ${
                      isMine
                      ? mult > 0
                        ? 'bg-gradient-to-b from-[#22C55E]/35 to-[#071426] border-[#22C55E] text-[#A3F500] scale-105 animate-win-pop'
                        : 'bg-gradient-to-b from-[#EF4444]/30 to-[#071426] border-[#EF4444] text-[#EF4444]'
                      : revealed
                      ? 'bg-[#101F33]/80 border-[#30445F] text-[#AAB6C8] opacity-75'
                      : boxPlaying
                      ? 'bg-gradient-to-b from-[#FFB020]/25 via-[#172A42] to-[#071426] hover:from-[#FFB020]/40 border-[#FFB020] text-[#FFB020] hover:-translate-y-1'
                      : 'bg-gradient-to-b from-[#14243A] to-[#071426] border-[#30445F] text-[#AAB6C8]'
                  }`}
                >
                  {boxPlaying && !revealed && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/2 bg-gradient-to-r from-transparent via-[#FFB020]/30 to-transparent animate-cinema-sheen"
                    />
                  )}
                  {revealed ? (
                    <span className="font-mono text-lg sm:text-xl font-black drop-shadow">{mult}×</span>
                  ) : (
                    <>
                      <Gift className="w-7 h-7 sm:w-9 sm:h-9 drop-shadow-[0_4px_10px_rgba(255,176,32,0.5)]" />
                      <span className="text-[10px] font-bold tracking-wide">Vault {i + 1}</span>
                    </>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#30445F]">
            <div className="flex items-center gap-1.5 flex-wrap">
              {[20, 50, 100, 500].map((v) => (
                <button
                  key={v}
                  type="button"
                  disabled={boxPlaying}
                  onClick={() => setStake(v)}
                  className={`px-3 py-1.5 min-h-[44px] rounded-lg font-mono text-xs font-bold border cursor-pointer ${
                    stake === v
                      ? 'bg-[#A3F500] border-[#A3F500] text-[#071426]'
                      : 'bg-[#071426] border-[#30445F] text-white'
                  }`}
                >
                  {unitLabel} {v}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={boxPlaying || isPaused}
              onClick={() => void startPickABox()}
              className="px-7 py-2.5 min-h-[44px] rounded-xl sb-btn-amber disabled:opacity-60 text-sm font-black cursor-pointer"
            >
              {boxPlaying ? 'Pick a Vault Above' : `Play Round · ${unitLabel} ${stake}`}
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          {/* Real 3D Broadcast Stadium with 15 Articulated Human Players */}
          <div className="rounded-xl bg-[#071426] border border-[#30445F] p-3 sm:p-4 flex flex-col gap-4">
            <VirtualStadium3D
              ballX={ballPos.x}
              ballY={ballPos.y}
              homeTeam={currentFixture.home}
              awayTeam={currentFixture.away}
              homeScore={score.home}
              awayScore={score.away}
              homeColor={currentFixture.homeColor}
              awayColor={currentFixture.awayColor}
              minute={minute}
              isPlaying={matchRunning}
              eventText={commentary}
              activePlayer={activePlayer}
              heightClass="h-64 sm:h-72 lg:h-80"
            />

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(
                [
                  { id: '1', label: `Home (1) · ${currentFixture.o1.toFixed(2)}` },
                  { id: 'X', label: `Draw (X) · ${currentFixture.ox.toFixed(2)}` },
                  { id: '2', label: `Away (2) · ${currentFixture.o2.toFixed(2)}` },
                  { id: 'O25', label: 'Over 2.5 · 1.85' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  disabled={matchRunning}
                  onClick={() => setPick(opt.id)}
                  className={`py-2.5 px-2 min-h-[44px] rounded-lg font-mono text-xs font-bold border cursor-pointer disabled:opacity-60 ${
                    pick === opt.id
                      ? 'bg-[#A3F500] border-[#A3F500] text-[#071426]'
                      : 'bg-[#101F33] border-[#30445F] text-[#AAB6C8] hover:border-[#A3F500]/50'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              {[20, 50, 100, 500].map((v) => (
                <button
                  key={v}
                  type="button"
                  disabled={matchRunning}
                  onClick={() => setStake(v)}
                  className={`px-3 py-2 min-h-[44px] rounded-lg font-mono text-xs font-bold border cursor-pointer ${
                    stake === v
                      ? 'bg-[#A3F500] border-[#A3F500] text-[#071426]'
                      : 'bg-[#071426] border-[#30445F] text-white'
                  }`}
                >
                  {unitLabel} {v}
                </button>
              ))}
              <input
                type="number"
                min={game.minBet}
                step={10}
                disabled={matchRunning}
                value={stake}
                onChange={(e) => setStake(Math.max(game.minBet, Number(e.target.value) || game.minBet))}
                aria-label="Stake amount"
                className="w-24 min-h-[44px] px-2.5 rounded-lg bg-[#071426] border border-[#30445F] font-mono text-xs font-bold text-white text-right"
              />
            </div>
            <button
              type="button"
              disabled={matchRunning || isPaused}
              onClick={() => void kickoffMatch()}
              className="w-full sm:w-auto min-h-[48px] px-7 py-3 rounded-xl sb-btn-lime disabled:opacity-60 text-sm font-black inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              {matchRunning
                ? `Match Live (${minute}')`
                : `Place Bet & Kickoff · ${unitLabel} ${stake.toLocaleString('en-KE')}`}
            </button>
          </div>
        </div>
      )}

      {statusMsg && (
        <div
          className={`px-3.5 py-2.5 rounded-lg text-xs font-bold flex flex-wrap items-center gap-2 ${
            statusMsg.type === 'err'
              ? 'bg-[#EF4444]/20 border border-[#EF4444]/40 text-white'
              : statusMsg.type === 'ok'
              ? 'bg-[#22C55E]/20 border border-[#22C55E]/45 text-white'
              : 'bg-[#14243A] border border-[#30445F] text-[#AAB6C8]'
          }`}
        >
          <span>{statusMsg.text}</span>
          {statusMsg.type === 'err' && (
            <button
              type="button"
              onClick={onOpenWallet}
              className="px-2.5 py-1 rounded bg-[#A3F500] hover:bg-[#B7FF2E] text-[#071426] text-[11px] font-extrabold cursor-pointer"
            >
              {walletMode === 'demo' ? 'Refill Demo Chips' : 'Deposit M-Pesa'}
            </button>
          )}
        </div>
      )}
      </div>
    </div>
  );
};
