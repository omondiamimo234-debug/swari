import React, { useEffect, useRef, useState } from 'react';
import { Gift, Play, Timer, Trophy, Volume2, VolumeX } from 'lucide-react';
import { CasinoGame } from '../../types/sportsbook';
import { casinoAudio, isCasinoMuted, setCasinoMuted } from '../../utils/casinoAudio';
import { requestCasinoOutcome } from '../../utils/casinoControlClient';
import { readActiveGameState, writeActiveGameState } from '../../utils/walletPersistence';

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
  balance: number;
  isLoggedIn: boolean;
  isPaused?: boolean;
  onWalletDelta: (delta: number, label: string) => boolean;
  onInPlayStakeChange?: (stake: number) => void;
  onOpenWallet: () => void;
  onLogin: () => void;
}

const MATCHUPS = [
  { home: 'Nairobi City V', away: 'Mombasa Stars V', o1: 2.1, ox: 3.1, o2: 2.9 },
  { home: 'Kisumu Lakers V', away: 'Eldoret Eagles V', o1: 2.2, ox: 3.05, o2: 2.8 },
  { home: 'Gor Warriors V', away: 'Leopards Utd V', o1: 2.05, ox: 3.1, o2: 2.95 },
  { home: 'Harambee Stars V', away: 'Atlas Lions V', o1: 2.25, ox: 3.0, o2: 2.75 },
];

export const VirtualMatchArena: React.FC<VirtualMatchArenaProps> = ({
  game,
  userId = null,
  customImageUrl,
  balance,
  isLoggedIn,
  isPaused = false,
  onWalletDelta,
  onInPlayStakeChange,
  onOpenWallet,
  onLogin,
}) => {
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
  const [commentary, setCommentary] = useState('Teams lined up at center circle');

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
    if (!isLoggedIn) {
      setStatusMsg({ type: 'err', text: 'Sign in and deposit via M-Pesa to play real KES games.' });
      onLogin();
      return false;
    }
    if (balance < stake || balance <= 0) {
      setStatusMsg({
        type: 'err',
        text: `Balance KSh ${balance.toLocaleString('en-KE')} is below stake KSh ${stake}. Deposit via M-Pesa.`,
      });
      return false;
    }
    const ok = onWalletDelta(-stake, label);
    if (!ok) {
      setStatusMsg({ type: 'err', text: 'Insufficient wallet balance. Deposit via M-Pesa.' });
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
    if (!isLoggedIn) {
      setStatusMsg({ type: 'err', text: 'Sign in and deposit via M-Pesa to play real KES games.' });
      onLogin();
      return;
    }
    if (balance < stake || balance <= 0) {
      setStatusMsg({
        type: 'err',
        text: `Balance KSh ${balance.toLocaleString('en-KE')} is below stake KSh ${stake}. Deposit via M-Pesa.`,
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
        text: `Vault #${idx + 1} held ${mult}x! Credited KSh ${win.toLocaleString()}!`,
      });
    } else {
      casinoAudio.lose();
      setStatusMsg({
        type: 'info',
        text: `Vault #${idx + 1} was empty (0x). Play again!`,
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
    if (!isLoggedIn) {
      setStatusMsg({ type: 'err', text: 'Sign in and deposit via M-Pesa to play real KES games.' });
      onLogin();
      return;
    }
    if (balance < stake || balance <= 0) {
      setStatusMsg({
        type: 'err',
        text: `Balance KSh ${balance.toLocaleString('en-KE')} is below stake KSh ${stake}. Deposit via M-Pesa.`,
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

      if (event) {
        if (event.team === 'home') {
          hGoals += 1;
          setBallPos({ x: 92, y: 50 });
          setCommentary(`GOAL! ${fixture.home} fires into the bottom corner (${min}')`);
          casinoAudio.gemSafe(3);
        } else {
          aGoals += 1;
          setBallPos({ x: 8, y: 50 });
          setCommentary(`GOAL! ${fixture.away} strikes on the break (${min}')`);
          casinoAudio.gemSafe(3);
        }
        setScore({ home: hGoals, away: aGoals });
      } else {
        setBallPos({ x, y });
        setCommentary(
          x > 58
            ? `${fixture.home} pressing inside the box...`
            : x < 42
            ? `${fixture.away} counter-attacking down the wing`
            : 'Midfield battle for possession'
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
            text: `Full Time ${hGoals}-${aGoals}! Won KSh ${payout.toLocaleString()}!`,
          });
        } else {
          casinoAudio.lose();
          setStatusMsg({
            type: 'info',
            text: `Full Time ${hGoals}-${aGoals} (${result1x2}). Try the next fixture!`,
          });
        }
        setFixtureIdx((i) => (i + 1) % MATCHUPS.length);
      }
    }, 260);
  };

  const toggleMute = () => {
    const next = !muted;
    setCasinoMuted(next);
    setMuted(next);
  };

  const currentFixture = MATCHUPS[fixtureIdx];

  return (
    <div className="relative overflow-hidden rounded-2xl border border-emerald-500/30 bg-gradient-to-br from-[#0B2A1E] via-[#0B111B] to-[#0F172A] p-4 sm:p-6 shadow-2xl">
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
        className="absolute inset-0 pointer-events-none bg-gradient-to-br from-[#071A12]/88 via-[#0A111D]/80 to-[#08101C]/92"
      />

      <div className="relative z-10 flex flex-col gap-5">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2.5">
          {isPickABox ? (
            <Gift className="w-5 h-5 text-amber-400" />
          ) : (
            <Trophy className="w-5 h-5 text-emerald-400" />
          )}
          <div>
            <h2 className="text-lg sm:text-xl font-black text-white leading-none">{game.title}</h2>
            <div className="text-[11px] text-slate-300 mt-1">{game.tagline}</div>
          </div>
        </div>
        <button
          type="button"
          onClick={toggleMute}
          aria-label={muted ? 'Unmute sounds' : 'Mute sounds'}
          className="p-2 rounded-lg bg-slate-900 border border-slate-700 text-white cursor-pointer"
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
                        ? 'bg-gradient-to-b from-emerald-500/40 to-emerald-950/90 border-emerald-400 text-emerald-200 scale-105 shadow-emerald-500/35 animate-win-pop'
                        : 'bg-gradient-to-b from-rose-500/30 to-rose-950/90 border-rose-400 text-rose-200'
                      : revealed
                      ? 'bg-slate-900/75 border-slate-700 text-slate-400 opacity-75'
                      : boxPlaying
                      ? 'bg-gradient-to-b from-amber-400/25 via-amber-700/30 to-slate-950 hover:from-amber-400/40 border-amber-400 text-amber-200 hover:-translate-y-1 shadow-amber-500/25'
                      : 'bg-gradient-to-b from-slate-800/90 to-slate-950 border-slate-700 text-slate-400'
                  }`}
                >
                  {boxPlaying && !revealed && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/2 bg-gradient-to-r from-transparent via-amber-200/30 to-transparent animate-cinema-sheen"
                    />
                  )}
                  {revealed ? (
                    <span className="font-mono text-lg sm:text-xl font-black drop-shadow">{mult}×</span>
                  ) : (
                    <>
                      <Gift className="w-7 h-7 sm:w-9 sm:h-9 drop-shadow-[0_4px_10px_rgba(245,158,11,0.5)]" />
                      <span className="text-[10px] font-bold tracking-wide">Vault {i + 1}</span>
                    </>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
            <div className="flex items-center gap-1.5 flex-wrap">
              {[20, 50, 100, 500].map((v) => (
                <button
                  key={v}
                  type="button"
                  disabled={boxPlaying}
                  onClick={() => setStake(v)}
                  className={`px-3 py-1.5 rounded-lg font-mono text-xs font-bold border cursor-pointer ${
                    stake === v
                      ? 'bg-amber-400 border-amber-300 text-slate-950'
                      : 'bg-slate-900 border-slate-700 text-white'
                  }`}
                >
                  KSh {v}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={boxPlaying || isPaused}
              onClick={() => void startPickABox()}
              className="px-7 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-slate-950 text-sm font-black cursor-pointer"
            >
              {boxPlaying ? 'Pick a Vault Above' : `Play Round · KSh ${stake}`}
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          {/* Animated 2D Pitch + Scoreboard */}
          <div className="rounded-xl bg-[#071A12] border border-emerald-500/30 p-4 flex flex-col gap-4">
            <div className="flex items-center justify-between text-xs text-emerald-200">
              <span className="font-bold">{currentFixture.home}</span>
              <span className="font-mono text-xl font-black text-white tabular-nums px-3 py-1 rounded bg-black/50">
                {score.home} - {score.away}
              </span>
              <span className="font-bold">{currentFixture.away}</span>
            </div>

            {/* 3D Broadcast-Tilted Stadium Pitch */}
            <div className="relative h-52 sm:h-56 rounded-xl border border-emerald-500/40 bg-gradient-to-b from-[#040E0A] via-[#062317] to-[#04130D] overflow-hidden shadow-[inset_0_0_40px_rgba(0,0,0,0.8)]">
              {/* Animated Stadium Floodlight Cones */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-6 left-[12%] w-28 h-48 bg-gradient-to-b from-emerald-100/25 via-emerald-300/5 to-transparent blur-md animate-floodlight-sweep"
              />
              <div
                aria-hidden="true"
                style={{ animationDelay: '-3s' }}
                className="pointer-events-none absolute -top-6 right-[12%] w-28 h-48 bg-gradient-to-b from-amber-100/25 via-emerald-200/5 to-transparent blur-md animate-floodlight-sweep"
              />

              {/* 3D Perspective Grass Turf */}
              <div
                style={{
                  transform: 'perspective(760px) rotateX(22deg) scale(0.96)',
                  transformOrigin: 'center 62%',
                }}
                className="relative w-full h-[84%] mt-1"
              >
                <div
                  className="absolute inset-0 rounded-md overflow-hidden border border-emerald-400/50 shadow-[0_14px_28px_rgba(0,0,0,0.75)]"
                  style={{
                    backgroundImage:
                      'repeating-linear-gradient(90deg, rgba(16,185,129,0.22) 0 10%, rgba(6,78,59,0.34) 10% 20%)',
                  }}
                >
                  <svg viewBox="0 0 200 100" preserveAspectRatio="none" className="relative w-full h-full">
                    <rect x="4" y="4" width="192" height="92" fill="none" stroke="rgba(236,253,245,0.7)" strokeWidth="1.2" />
                    <line x1="100" y1="4" x2="100" y2="96" stroke="rgba(236,253,245,0.7)" strokeWidth="1.2" />
                    <circle cx="100" cy="50" r="16" fill="none" stroke="rgba(236,253,245,0.7)" strokeWidth="1.2" />
                    <circle cx="100" cy="50" r="1.8" fill="#ECFDF5" />
                    <rect x="4" y="26" width="24" height="48" fill="none" stroke="rgba(236,253,245,0.7)" strokeWidth="1.2" />
                    <rect x="172" y="26" width="24" height="48" fill="none" stroke="rgba(236,253,245,0.7)" strokeWidth="1.2" />
                  </svg>
                  {/* Ball ground shadow + glowing 3D soccer ball */}
                  <div
                    style={{ left: `${ballPos.x}%`, top: `${ballPos.y}%` }}
                    className="absolute -translate-x-1/2 -translate-y-1/2 transition-all duration-200"
                  >
                    <div className="absolute -inset-2 rounded-full bg-emerald-300/35 blur-sm" />
                    <div className="relative w-4 h-4 rounded-full bg-gradient-to-br from-white via-slate-100 to-slate-400 border border-slate-900 shadow-[0_6px_10px_rgba(0,0,0,0.8)]" />
                  </div>
                </div>
              </div>

              <div className="absolute bottom-2 left-3 right-3 flex items-center justify-between text-[11px] font-mono text-emerald-200 bg-black/75 border border-emerald-500/25 px-2.5 py-1 rounded">
                <span className="truncate">{commentary}</span>
                <span className="inline-flex items-center gap-1 shrink-0 ml-2 text-amber-300 font-bold">
                  <Timer className="w-3 h-3" /> {minute}&apos;
                </span>
              </div>
            </div>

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
                  className={`py-2.5 px-2 rounded-lg font-mono text-xs font-bold border cursor-pointer disabled:opacity-60 ${
                    pick === opt.id
                      ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                      : 'bg-slate-900 border-slate-700 text-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 flex-wrap">
              {[20, 50, 100, 500].map((v) => (
                <button
                  key={v}
                  type="button"
                  disabled={matchRunning}
                  onClick={() => setStake(v)}
                  className={`px-3 py-1.5 rounded-lg font-mono text-xs font-bold border cursor-pointer ${
                    stake === v
                      ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                      : 'bg-slate-900 border-slate-700 text-white'
                  }`}
                >
                  KSh {v}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={matchRunning || isPaused}
              onClick={() => void kickoffMatch()}
              className="px-7 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 text-sm font-black inline-flex items-center gap-2 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              {matchRunning ? `Playing (${minute}')` : `Kickoff Match · KSh ${stake}`}
            </button>
          </div>
        </div>
      )}

      {statusMsg && (
        <div
          className={`px-3.5 py-2.5 rounded-lg text-xs font-bold flex flex-wrap items-center gap-2 ${
            statusMsg.type === 'err'
              ? 'bg-rose-500/20 border border-rose-400/40 text-rose-200'
              : statusMsg.type === 'ok'
              ? 'bg-emerald-500/25 border border-emerald-400/50 text-emerald-200'
              : 'bg-slate-800 border border-slate-700 text-slate-200'
          }`}
        >
          <span>{statusMsg.text}</span>
          {statusMsg.type === 'err' && (
            <button
              type="button"
              onClick={onOpenWallet}
              className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer"
            >
              Deposit M-Pesa
            </button>
          )}
        </div>
      )}
      </div>
    </div>
  );
};
