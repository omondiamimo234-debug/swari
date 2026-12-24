import React, { useEffect, useMemo, useRef, useState } from 'react';
import { RotateCcw, Trash2, Undo2, Volume2, VolumeX, Zap } from 'lucide-react';
import { CasinoGame, CasinoWalletMode } from '../../types/sportsbook';
import { casinoAudio, isCasinoMuted, setCasinoMuted } from '../../utils/casinoAudio';
import { logRealCasinoHistory, requestCasinoOutcome } from '../../utils/casinoControlClient';
import { readActiveGameState, writeActiveGameState } from '../../utils/walletPersistence';
import { RouletteWheel3D } from './three/RouletteWheel3D';

interface PersistedRouletteSpin {
  bets: Record<string, number>;
  totalStake: number;
  drawn: number;
  strikes: Record<number, number>;
  startedAt: number;
}

interface RouletteArenaProps {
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

// Authentic European single-zero wheel order
const WHEEL_ORDER = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14,
  31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
];

const RED_NUMBERS = new Set([
  1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36,
]);

function getNumberColor(n: number): 'green' | 'red' | 'black' {
  if (n === 0) return 'green';
  return RED_NUMBERS.has(n) ? 'red' : 'black';
}

type BetTarget =
  | `num:${number}`
  | 'red'
  | 'black'
  | 'even'
  | 'odd'
  | 'low'
  | 'high'
  | 'dozen1'
  | 'dozen2'
  | 'dozen3';

interface PlacedChip {
  target: BetTarget;
  amount: number;
}

const CHIP_VALUES = [20, 50, 100, 500, 1000];

const ROULETTE_TABLE_SKINS: Record<
  string,
  { rail: string; felt: string; label: string; hasFrenchRacetrack: boolean }
> = {
  'french-vip-roulette': {
    rail: 'border-[#4A2511]',
    felt: 'radial-gradient(ellipse at 50% 45%, rgba(6,95,70,0.92) 0%, rgba(4,54,40,0.96) 75%, rgba(2,28,20,0.98) 100%)',
    label: 'MONTE CARLO FRENCH SALON · LA PARTAGE FELT',
    hasFrenchRacetrack: true,
  },
  'auto-turbo-roulette': {
    rail: 'border-[#1E293B]',
    felt: 'radial-gradient(ellipse at 50% 45%, rgba(15,35,62,0.92) 0%, rgba(7,20,38,0.97) 75%, rgba(4,10,20,0.99) 100%)',
    label: 'AUTO TURBO SLINGSHOT · 500× BOOSTED STRAIGHT-UP',
    hasFrenchRacetrack: false,
  },
  'lightning-roulette': {
    rail: 'border-[#451A03]',
    felt: 'radial-gradient(ellipse at 50% 45%, rgba(41,37,36,0.94) 0%, rgba(12,10,9,0.98) 80%)',
    label: 'HIGH-VOLTAGE STUDIO · UP TO 500× LIGHTNING NUMBERS',
    hasFrenchRacetrack: false,
  },
  'swari-roulette': {
    rail: 'border-[#3E2414]',
    felt: 'radial-gradient(ellipse at 50% 45%, rgba(10,92,58,0.9) 0%, rgba(6,48,32,0.96) 75%, rgba(3,24,16,0.98) 100%)',
    label: 'SWARIBET VIP EUROPEAN SINGLE ZERO',
    hasFrenchRacetrack: true,
  },
};

const FRENCH_CALL_BETS: { id: string; label: string; numbers: number[] }[] = [
  { id: 'voisins', label: 'Voisins du Zéro', numbers: [22, 18, 29, 7, 28, 12, 35, 3, 26, 0, 32, 15, 19, 4, 21, 2, 25] },
  { id: 'tiers', label: 'Tiers du Cylindre', numbers: [27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33] },
  { id: 'orphelins', label: 'Orphelins', numbers: [1, 20, 14, 31, 9, 17, 34, 6] },
  { id: 'zero', label: 'Jeu Zéro', numbers: [12, 35, 3, 26, 0, 32, 15] },
];

export const RouletteArena: React.FC<RouletteArenaProps> = ({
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
  const isLightning = game.themeKey === 'lightning' || game.themeKey === 'turbo-roulette';
  const stageBg = (customImageUrl || '').trim() || game.imageUrl;
  const tableSkin = ROULETTE_TABLE_SKINS[game.id] || ROULETTE_TABLE_SKINS['swari-roulette'];

  const [selectedChip, setSelectedChip] = useState<number>(50);
  const [bets, setBets] = useState<Record<string, number>>({});
  const [historyStack, setHistoryStack] = useState<PlacedChip[]>([]);
  const [lastRoundBets, setLastRoundBets] = useState<Record<string, number> | null>(null);
  const [spinning, setSpinning] = useState(false);
  const [wheelAngle, setWheelAngle] = useState(0);
  const [ballAngle, setBallAngle] = useState(0);
  const [ballRadius, setBallRadius] = useState(118);
  const [winningNumber, setWinningNumber] = useState<number | null>(null);
  const [lightningStrikes, setLightningStrikes] = useState<Record<number, number>>({});
  const [recentNumbers, setRecentNumbers] = useState<number[]>([17, 0, 32, 8, 21, 5, 36, 14]);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err' | 'info'; text: string } | null>(null);
  const [muted, setMuted] = useState<boolean>(() => isCasinoMuted());

  const rafRef = useRef<number | null>(null);
  const wheelAngleRef = useRef(0);

  useEffect(() => {
    const saved = readActiveGameState<PersistedRouletteSpin>(userId, game.id);
    if (saved && saved.totalStake > 0 && saved.bets) {
      writeActiveGameState(userId, game.id, null);
      onInPlayStakeChange?.(0);
      const timer = window.setTimeout(() => {
        setWinningNumber(saved.drawn);
        setRecentNumbers((prev) => [saved.drawn, ...prev.slice(0, 11)]);
        const payout = evaluateWin(saved.drawn, saved.bets, saved.strikes || {});
        if (payout > 0) {
          onWalletDelta(payout, `${game.title} Win (#${saved.drawn})`);
          casinoAudio.win(payout >= saved.totalStake * 5);
          setStatusMsg({
            type: 'ok',
            text: `Resumed spin settled on ${saved.drawn} (${getNumberColor(saved.drawn).toUpperCase()}) · Won ${unitLabel} ${payout.toLocaleString()}!`,
          });
        } else {
          setStatusMsg({
            type: 'info',
            text: `Resumed spin settled on ${saved.drawn} (${getNumberColor(saved.drawn).toUpperCase()}).`,
          });
        }
      }, 260);
      return () => window.clearTimeout(timer);
    }
    return () => {
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
    };
  }, [game.id, userId]);

  const totalStake = useMemo(
    () => Object.values(bets).reduce((sum, v) => sum + v, 0),
    [bets]
  );

  const addBet = (target: BetTarget) => {
    if (spinning) return;
    casinoAudio.chip();
    setBets((prev) => ({
      ...prev,
      [target]: (prev[target] || 0) + selectedChip,
    }));
    setHistoryStack((prev) => [...prev, { target, amount: selectedChip }]);
    setStatusMsg(null);
  };

  const addFrenchCallBet = (numbers: number[]) => {
    if (spinning) return;
    casinoAudio.chip();
    setBets((prev) => {
      const next = { ...prev };
      for (const n of numbers) {
        const key: BetTarget = `num:${n}`;
        next[key] = (next[key] || 0) + selectedChip;
      }
      return next;
    });
    setHistoryStack((prev) => [
      ...prev,
      ...numbers.map((n) => ({ target: `num:${n}` as BetTarget, amount: selectedChip })),
    ]);
    setStatusMsg(null);
  };

  const undoBet = () => {
    if (spinning || historyStack.length === 0) return;
    const last = historyStack[historyStack.length - 1];
    setHistoryStack((prev) => prev.slice(0, -1));
    setBets((prev) => {
      const next = { ...prev };
      const rem = (next[last.target] || 0) - last.amount;
      if (rem <= 0) delete next[last.target];
      else next[last.target] = rem;
      return next;
    });
  };

  const clearBets = () => {
    if (spinning) return;
    setBets({});
    setHistoryStack([]);
    setStatusMsg(null);
  };

  const rebet = () => {
    if (spinning || !lastRoundBets) return;
    casinoAudio.chip();
    setBets({ ...lastRoundBets });
    setHistoryStack([]);
  };

  const doubleBets = () => {
    if (spinning || totalStake === 0) return;
    casinoAudio.chip();
    setBets((prev) => {
      const next: Record<string, number> = {};
      for (const [k, v] of Object.entries(prev)) {
        next[k] = v * 2;
      }
      return next;
    });
  };

  const evaluateWin = (
    drawn: number,
    activeBets: Record<string, number>,
    strikes: Record<number, number>
  ): number => {
    let totalReturn = 0;
    const color = getNumberColor(drawn);

    for (const [target, amt] of Object.entries(activeBets)) {
      if (amt <= 0) continue;
      if (target.startsWith('num:')) {
        const num = Number(target.split(':')[1]);
        if (num === drawn) {
          if (isLightning && strikes[num]) {
            totalReturn += amt * strikes[num];
          } else {
            totalReturn += amt * (isLightning ? 30 : 36);
          }
        }
      } else if (target === 'red' && color === 'red') {
        totalReturn += amt * 2;
      } else if (target === 'black' && color === 'black') {
        totalReturn += amt * 2;
      } else if (target === 'even' && drawn !== 0 && drawn % 2 === 0) {
        totalReturn += amt * 2;
      } else if (target === 'odd' && drawn !== 0 && drawn % 2 === 1) {
        totalReturn += amt * 2;
      } else if (target === 'low' && drawn >= 1 && drawn <= 18) {
        totalReturn += amt * 2;
      } else if (target === 'high' && drawn >= 19 && drawn <= 36) {
        totalReturn += amt * 2;
      } else if (target === 'dozen1' && drawn >= 1 && drawn <= 12) {
        totalReturn += amt * 3;
      } else if (target === 'dozen2' && drawn >= 13 && drawn <= 24) {
        totalReturn += amt * 3;
      } else if (target === 'dozen3' && drawn >= 25 && drawn <= 36) {
        totalReturn += amt * 3;
      }
    }
    return Math.round(totalReturn);
  };

  const spinLockRef = useRef(false);

  const handleSpin = async () => {
    if (spinning || spinLockRef.current) return;
    if (isPaused) {
      setStatusMsg({ type: 'err', text: `${game.title} is temporarily paused by Admin.` });
      return;
    }
    if (totalStake <= 0) {
      setStatusMsg({ type: 'info', text: 'Tap numbers or Red/Black on the felt to place chips.' });
      return;
    }
    if (walletMode === 'real' && !isLoggedIn) {
      setStatusMsg({ type: 'err', text: 'Sign in and deposit via M-Pesa to play real KES Roulette.' });
      onLogin();
      return;
    }
    if (balance < totalStake || balance <= 0) {
      setStatusMsg({
        type: 'err',
        text:
          walletMode === 'demo'
            ? `Insufficient Demo Chips (${balance.toLocaleString()} DEMO). Tap Refill Demo Chips.`
            : `Insufficient wallet balance (KSh ${balance.toLocaleString('en-KE')}). Deposit via M-Pesa.`,
      });
      return;
    }

    spinLockRef.current = true;
    const serverRes = await requestCasinoOutcome(game.id, { totalStake });
    spinLockRef.current = false;
    if (!serverRes.ok) {
      setStatusMsg({
        type: 'err',
        text: serverRes.error || `${game.title} could not spin right now.`,
      });
      return;
    }

    const activeSnapshot = { ...bets };
    const debited = onWalletDelta(-totalStake, `${game.title} Spin`);
    if (!debited) {
      setStatusMsg({
        type: 'err',
        text:
          walletMode === 'demo'
            ? 'Insufficient Demo Chips. Tap Refill Demo Chips.'
            : 'Insufficient wallet balance. Deposit via M-Pesa.',
      });
      return;
    }

    setLastRoundBets(activeSnapshot);
    setSpinning(true);
    setWinningNumber(null);
    setStatusMsg(null);
    casinoAudio.click();

    // Pick lightning numbers if Lightning Roulette
    const nextStrikes: Record<number, number> = {};
    if (isLightning) {
      const mults = [50, 100, 150, 200, 500];
      const count = 2 + Math.floor(Math.random() * 3);
      while (Object.keys(nextStrikes).length < count) {
        const n = Math.floor(Math.random() * 37);
        if (!nextStrikes[n]) {
          nextStrikes[n] = mults[Math.floor(Math.random() * mults.length)];
        }
      }
    }
    setLightningStrikes(nextStrikes);

    const serverNumber = Number(serverRes.outcome?.number);
    const validNumber =
      Number.isInteger(serverNumber) && serverNumber >= 0 && serverNumber <= 36
        ? serverNumber
        : WHEEL_ORDER[Math.floor(Math.random() * WHEEL_ORDER.length)];
    const drawnIndex = Math.max(0, WHEEL_ORDER.indexOf(validNumber));
    const drawn = WHEEL_ORDER[drawnIndex];
    const pocketDeg = (drawnIndex / WHEEL_ORDER.length) * 360;

    writeActiveGameState<PersistedRouletteSpin>(userId, game.id, {
      bets: activeSnapshot,
      totalStake,
      drawn,
      strikes: nextStrikes,
      startedAt: Date.now(),
    });
    onInPlayStakeChange?.(totalStake);

    const startWheel = wheelAngleRef.current;
    const wheelDelta = 720 + Math.random() * 360;
    const endWheel = startWheel + wheelDelta;

    // Land ball exactly at pocket center on screen coordinates: endWheel + pocketDeg (mod 360)
    const targetScreenDeg = (endWheel + pocketDeg) % 360;
    const startBall = targetScreenDeg - 1440; // Counter-spins 4 full turns
    const endBall = targetScreenDeg;

    const duration = 3600;
    const startTime = performance.now();
    let lastTickStep = 0;

    const animate = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      // Cubic ease-out
      const ease = 1 - Math.pow(1 - t, 3);
      const curWheel = startWheel + wheelDelta * ease;
      const curBall = startBall + (endBall - startBall) * ease;
      const curRadius = 122 - ease * 34;

      wheelAngleRef.current = curWheel;
      setWheelAngle(curWheel);
      setBallAngle(curBall);
      setBallRadius(curRadius);

      const tickStep = Math.floor(ease * 22);
      if (tickStep > lastTickStep) {
        lastTickStep = tickStep;
        casinoAudio.spinTick();
      }

      if (t < 1) {
        rafRef.current = window.requestAnimationFrame(animate);
      } else {
        writeActiveGameState(userId, game.id, null);
        onInPlayStakeChange?.(0);
        setSpinning(false);
        setWinningNumber(drawn);
        setRecentNumbers((prev) => [drawn, ...prev.slice(0, 11)]);

        const payout = evaluateWin(drawn, activeSnapshot, nextStrikes);
        if (payout > 0) {
          onWalletDelta(payout, `${game.title} Win (#${drawn})`);
          casinoAudio.win(payout >= totalStake * 5);
          setStatusMsg({
            type: 'ok',
            text: `Ball landed on ${drawn} (${getNumberColor(drawn).toUpperCase()}) · Won ${unitLabel} ${payout.toLocaleString()}!`,
          });
        } else {
          casinoAudio.lose();
          setStatusMsg({
            type: 'info',
            text: `Result: ${drawn} (${getNumberColor(drawn).toUpperCase()}) · Place your next spin.`,
          });
        }
        if (walletMode === 'real') {
          void logRealCasinoHistory({
            gameId: game.id,
            gameTitle: game.title,
            engine: game.engine,
            stake: totalStake,
            payout,
            multiplier: payout > 0 ? Number((payout / Math.max(1, totalStake)).toFixed(2)) : 0,
            outcomeSummary: `Roulette #${drawn} (${getNumberColor(drawn).toUpperCase()})`,
          });
        }
      }
    };

    rafRef.current = window.requestAnimationFrame(animate);
  };

  // Felt rows: top row 3,6,9..36; mid row 2,5,8..35; bot row 1,4,7..34
  const feltRows = [
    Array.from({ length: 12 }, (_, i) => (i + 1) * 3),
    Array.from({ length: 12 }, (_, i) => (i + 1) * 3 - 1),
    Array.from({ length: 12 }, (_, i) => (i + 1) * 3 - 2),
  ];

  const toggleMute = () => {
    const next = !muted;
    setCasinoMuted(next);
    setMuted(next);
  };

  return (
    <div className="relative overflow-hidden rounded-2xl border border-[#30445F] bg-gradient-to-br from-[#14243A] via-[#071426] to-[#101F33] p-4 sm:p-6 shadow-2xl flex flex-col gap-5">
      {stageBg && (
        <>
          <img
            src={stageBg}
            alt=""
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-25 animate-cinema-kenburns pointer-events-none"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-br from-[#071426]/90 via-[#071426]/82 to-[#071426]/94 pointer-events-none"
          />
        </>
      )}
      <div className="relative z-10 flex flex-col gap-5">
      {/* Header Strip */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2.5">
          {isLightning && <Zap className="w-5 h-5 text-[#FFB020] fill-current" />}
          <div>
            <h2 className="text-lg sm:text-xl font-black text-white leading-none">{game.title}</h2>
            <div className="text-[11px] text-[#AAB6C8] mt-1">
              {isLightning
                ? 'Lightning Straight-Up up to 500x · European Single Zero'
                : 'European Single Zero · Straight-Up 35:1 · Outside 1:1 / 2:1'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          {recentNumbers.map((num, idx) => {
            const c = getNumberColor(num);
            return (
              <span
                key={`${num}-${idx}`}
                className={`w-7 h-7 rounded-md font-mono text-xs font-bold flex items-center justify-center shrink-0 border ${
                  idx === 0 ? 'ring-2 ring-amber-400' : ''
                } ${
                  c === 'green'
                    ? 'bg-emerald-600 border-emerald-400 text-white'
                    : c === 'red'
                    ? 'bg-rose-600 border-rose-400 text-white'
                    : 'bg-slate-900 border-slate-600 text-white'
                }`}
              >
                {num}
              </span>
            );
          })}
          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? 'Unmute sounds' : 'Mute sounds'}
            className="p-2 rounded-lg bg-black/35 border border-white/15 text-white cursor-pointer ml-1 shrink-0"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Wheel + Betting Table */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-center">
        {/* Real 3D Three.js European / Lightning Roulette Wheel */}
        <div className="xl:col-span-5 flex flex-col items-center justify-center gap-3">
          <div className="relative w-full max-w-[340px]">
            <RouletteWheel3D
              wheelAngle={wheelAngle}
              ballAngle={ballAngle}
              ballRadius={ballRadius}
              spinning={spinning}
              isLightning={isLightning}
            />

            {winningNumber !== null && !spinning && (
              <div className="absolute top-2 right-2 flex items-center justify-center pointer-events-none">
                <div
                  className={`w-14 h-14 rounded-full border-2 border-amber-300 shadow-xl flex flex-col items-center justify-center animate-win-pop ${
                    getNumberColor(winningNumber) === 'green'
                      ? 'bg-emerald-600'
                      : getNumberColor(winningNumber) === 'red'
                      ? 'bg-rose-600'
                      : 'bg-slate-900'
                  }`}
                >
                  <span className="font-mono text-lg font-black text-white leading-none">
                    {winningNumber}
                  </span>
                  <span className="text-[8px] font-bold uppercase text-white/90">
                    {getNumberColor(winningNumber)}
                  </span>
                </div>
              </div>
            )}
          </div>

          {isLightning && Object.keys(lightningStrikes).length > 0 && (
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {Object.entries(lightningStrikes).map(([num, mult]) => (
                <span
                  key={num}
                  className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400 text-amber-200 font-mono text-[11px] font-bold"
                >
                  ⚡ #{num}: {mult}x
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Realistic Mahogany & Leather Roulette Felt Table */}
        <div className="xl:col-span-7 flex flex-col gap-3">
          <div
            className={`rounded-[22px] border-[8px] ${tableSkin.rail} shadow-[0_18px_40px_rgba(0,0,0,0.65),inset_0_0_0_1px_rgba(255,215,128,0.22)] overflow-hidden`}
          >
            <div
              style={{ background: tableSkin.felt }}
              className="p-3 sm:p-4 shadow-[inset_0_0_40px_rgba(0,0,0,0.65)]"
            >
              <div className="flex items-center justify-between gap-2 mb-2.5 flex-wrap">
                <span className="text-[10px] font-black tracking-[0.14em] text-amber-200/90 uppercase">
                  {tableSkin.label}
                </span>
                {tableSkin.hasFrenchRacetrack && (
                  <div className="flex items-center gap-1 flex-wrap">
                    {FRENCH_CALL_BETS.map((call) => (
                      <button
                        key={call.id}
                        type="button"
                        disabled={spinning}
                        onClick={() => addFrenchCallBet(call.numbers)}
                        className="px-2 py-1 rounded bg-black/40 hover:bg-amber-400/20 border border-amber-300/35 text-[10px] font-bold text-amber-200 cursor-pointer disabled:opacity-50"
                      >
                        {call.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="overflow-x-auto pb-1">
                <div className="min-w-[500px] grid grid-cols-[44px_1fr] gap-1">
                  {/* Zero */}
                  <button
                    type="button"
                    onClick={() => addBet('num:0')}
                    className="relative rounded-l-xl bg-emerald-700 hover:bg-emerald-600 border border-emerald-300/50 text-white font-mono font-black text-base flex items-center justify-center cursor-pointer shadow-inner"
                  >
                    0
                    {bets['num:0'] ? (
                      <span className="absolute bottom-1 right-1 w-6 h-6 rounded-full border-2 border-dashed border-amber-200 bg-amber-500 text-slate-950 text-[8px] font-black flex items-center justify-center shadow-md animate-chip-place">
                        {bets['num:0']}
                      </span>
                    ) : null}
                  </button>

                  {/* 1 - 36 Grid */}
                  <div className="grid grid-rows-3 gap-1">
                    {feltRows.map((row, rIdx) => (
                      <div key={rIdx} className="grid grid-cols-12 gap-1">
                        {row.map((num) => {
                          const col = getNumberColor(num);
                          const betAmt = bets[`num:${num}`];
                          const struck = lightningStrikes[num];
                          const isWinner = winningNumber === num && !spinning;
                          return (
                            <button
                              key={num}
                              type="button"
                              onClick={() => addBet(`num:${num}`)}
                              className={`relative h-11 rounded border font-mono text-xs font-bold flex items-center justify-center cursor-pointer transition-transform ${
                                isWinner ? 'ring-2 ring-amber-300 scale-105 z-10' : ''
                              } ${
                                col === 'red'
                                  ? 'bg-rose-700 hover:bg-rose-600 border-amber-200/35 text-white'
                                  : 'bg-slate-900 hover:bg-slate-800 border-amber-200/30 text-white'
                              } ${struck ? 'ring-1 ring-amber-400' : ''}`}
                            >
                              {num}
                              {betAmt ? (
                                <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full border border-dashed border-white bg-amber-400 text-slate-950 text-[7.5px] font-black shadow flex items-center justify-center animate-chip-place">
                                  {betAmt}
                                </span>
                              ) : null}
                            </button>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Dozens */}
                <div className="min-w-[500px] pl-[48px] grid grid-cols-3 gap-1 mt-1">
                  {(
                    [
                      { id: 'dozen1', label: '1st 12 (2:1)' },
                      { id: 'dozen2', label: '2nd 12 (2:1)' },
                      { id: 'dozen3', label: '3rd 12 (2:1)' },
                    ] as const
                  ).map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => addBet(d.id)}
                      className="relative py-2 rounded bg-black/35 hover:bg-black/50 border border-amber-200/30 text-xs font-bold text-amber-100 cursor-pointer"
                    >
                      {d.label}
                      {bets[d.id] ? (
                        <span className="ml-1.5 inline-flex px-1.5 py-0.5 rounded-full border border-dashed border-white bg-amber-400 text-slate-950 font-mono text-[9px] font-black animate-chip-place">
                          {bets[d.id]}
                        </span>
                      ) : null}
                    </button>
                  ))}
                </div>

                {/* Outside Even-Money Bets */}
                <div className="min-w-[500px] pl-[48px] grid grid-cols-6 gap-1 mt-1">
                  {(
                    [
                      { id: 'low', label: '1-18', cls: 'bg-black/35 border-amber-200/30' },
                      { id: 'even', label: 'EVEN', cls: 'bg-black/35 border-amber-200/30' },
                      { id: 'red', label: 'RED', cls: 'bg-rose-700 border-amber-200/40' },
                      { id: 'black', label: 'BLACK', cls: 'bg-slate-900 border-amber-200/35' },
                      { id: 'odd', label: 'ODD', cls: 'bg-black/35 border-amber-200/30' },
                      { id: 'high', label: '19-36', cls: 'bg-black/35 border-amber-200/30' },
                    ] as const
                  ).map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => addBet(b.id)}
                      className={`relative py-2.5 rounded border text-xs font-bold text-white cursor-pointer hover:brightness-110 ${b.cls}`}
                    >
                      {b.label}
                      {bets[b.id] ? (
                        <span className="absolute -top-1.5 right-1 px-1 rounded-full border border-dashed border-white bg-amber-400 text-slate-950 font-mono text-[9px] font-black animate-chip-place">
                          {bets[b.id]}
                        </span>
                      ) : null}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {statusMsg && (
            <div
              className={`px-3.5 py-2 rounded-lg text-xs font-bold flex flex-wrap items-center gap-2 ${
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

          {/* Chip Rack & Action Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#30445F]">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-xs text-[#AAB6C8] font-semibold mr-1">Chip:</span>
              {CHIP_VALUES.map((val) => (
                <button
                  key={val}
                  type="button"
                  disabled={spinning}
                  onClick={() => setSelectedChip(val)}
                  className={`w-10 h-10 rounded-full font-mono text-[11px] font-black border-2 border-dashed flex items-center justify-center cursor-pointer transition-transform ${
                    selectedChip === val
                      ? 'bg-[#A3F500] border-[#071426] text-[#071426] scale-110 shadow-lg'
                      : 'bg-[#071426] border-[#30445F] text-white hover:border-[#A3F500]'
                  }`}
                >
                  {val}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={spinning || historyStack.length === 0}
                onClick={undoBet}
                title="Undo last chip"
                className="p-2.5 rounded-lg bg-[#14243A] border border-[#30445F] text-[#AAB6C8] disabled:opacity-40 cursor-pointer"
              >
                <Undo2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={spinning || totalStake === 0}
                onClick={clearBets}
                title="Clear table"
                className="p-2.5 rounded-lg bg-[#14243A] border border-[#30445F] text-[#AAB6C8] disabled:opacity-40 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
              {lastRoundBets && (
                <button
                  type="button"
                  disabled={spinning}
                  onClick={rebet}
                  className="px-3 py-2 rounded-lg bg-[#14243A] border border-[#30445F] text-xs font-bold text-[#AAB6C8] inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Rebet
                </button>
              )}
              <button
                type="button"
                disabled={spinning || totalStake === 0}
                onClick={doubleBets}
                className="px-3 py-2 rounded-lg bg-[#14243A] border border-[#30445F] text-xs font-bold text-[#AAB6C8] disabled:opacity-40 cursor-pointer"
              >
                2x
              </button>
              <button
                type="button"
                disabled={spinning || isPaused}
                onClick={() => void handleSpin()}
                className="px-6 py-2.5 min-h-[44px] rounded-xl sb-btn-lime disabled:opacity-60 text-sm font-black cursor-pointer"
              >
                {spinning ? 'Spinning...' : `Spin · ${unitLabel} ${totalStake.toLocaleString()}`}
              </button>
            </div>
          </div>
        </div>
      </div>
      </div>
    </div>
  );
};
