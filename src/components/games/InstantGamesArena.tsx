import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bomb,
  CircleDot,
  Dices,
  Gem,
  Play,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CasinoGame } from '../../types/sportsbook';
import { casinoAudio, isCasinoMuted, setCasinoMuted } from '../../utils/casinoAudio';
import { requestCasinoOutcome } from '../../utils/casinoControlClient';
import { readActiveGameState, writeActiveGameState } from '../../utils/walletPersistence';
import { InstantHero3D } from './three/InstantHero3D';

interface PersistedMinesState {
  stake: number;
  minesCount: number;
  minePositions: number[];
  revealedTiles: number[];
  minesActive: boolean;
  safeClicksAllowed?: number | null;
}

interface InstantGamesArenaProps {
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

// ================================
// MINES SUB-ENGINE
// ================================
function calcMinesMultiplier(minesCount: number, safeClicks: number): number {
  if (safeClicks <= 0) return 1.0;
  let prob = 1;
  for (let i = 0; i < safeClicks; i++) {
    prob *= (25 - minesCount - i) / (25 - i);
  }
  return Number(Math.max(1.02, 0.91 / prob).toFixed(2));
}

// ================================
// PLINKO SUB-ENGINE
// ================================
const PLINKO_ROWS = 10;
const PLINKO_BUCKETS: Record<'low' | 'medium' | 'high', number[]> = {
  low: [5.5, 2.0, 1.3, 1.1, 1.0, 0.3, 1.0, 1.1, 1.3, 2.0, 5.5],
  medium: [14, 4.0, 1.7, 1.1, 0.8, 0.2, 0.8, 1.1, 1.7, 4.0, 14],
  high: [48, 7.5, 2.2, 1.1, 0.4, 0.1, 0.4, 1.1, 2.2, 7.5, 48],
};

// ================================
// MEGA WHEEL SUB-ENGINE
// ================================
const WHEEL_SEGMENTS = [
  { val: 1.1, color: '#334155', text: '#F8FAFC' },
  { val: 2, color: '#0284C7', text: '#FFFFFF' },
  { val: 1.1, color: '#334155', text: '#F8FAFC' },
  { val: 4, color: '#059669', text: '#FFFFFF' },
  { val: 1.1, color: '#334155', text: '#F8FAFC' },
  { val: 2, color: '#0284C7', text: '#FFFFFF' },
  { val: 8, color: '#7C3AED', text: '#FFFFFF' },
  { val: 1.1, color: '#334155', text: '#F8FAFC' },
  { val: 2, color: '#0284C7', text: '#FFFFFF' },
  { val: 4, color: '#059669', text: '#FFFFFF' },
  { val: 1.1, color: '#334155', text: '#F8FAFC' },
  { val: 12, color: '#DB2777', text: '#FFFFFF' },
  { val: 1.1, color: '#334155', text: '#F8FAFC' },
  { val: 2, color: '#0284C7', text: '#FFFFFF' },
  { val: 1.1, color: '#334155', text: '#F8FAFC' },
  { val: 4, color: '#059669', text: '#FFFFFF' },
  { val: 2, color: '#0284C7', text: '#FFFFFF' },
  { val: 8, color: '#7C3AED', text: '#FFFFFF' },
  { val: 1.1, color: '#334155', text: '#F8FAFC' },
  { val: 2, color: '#0284C7', text: '#FFFFFF' },
  { val: 4, color: '#059669', text: '#FFFFFF' },
  { val: 1.1, color: '#334155', text: '#F8FAFC' },
  { val: 20, color: '#F59E0B', text: '#0F172A' },
  { val: 2, color: '#0284C7', text: '#FFFFFF' },
];

export const InstantGamesArena: React.FC<InstantGamesArenaProps> = ({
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
  const savedMines =
    game.engine === 'mines'
      ? readActiveGameState<PersistedMinesState>(userId, game.id)
      : null;

  const [stake, setStake] = useState<number>(() =>
    savedMines?.minesActive ? savedMines.stake : Math.max(game.minBet, 50)
  );
  const [muted, setMuted] = useState<boolean>(() => isCasinoMuted());
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err' | 'info'; text: string } | null>(
    () =>
      savedMines?.minesActive
        ? {
            type: 'info',
            text: `Resumed active Mines round (KSh ${savedMines.stake.toLocaleString()} staked). Reveal tiles or Cash Out.`,
          }
        : null
  );

  // Mines State
  const [minesCount, setMinesCount] = useState<number>(() =>
    savedMines?.minesActive ? savedMines.minesCount : 3
  );
  const [minesActive, setMinesActive] = useState<boolean>(() =>
    Boolean(savedMines?.minesActive)
  );
  const [minesEnded, setMinesEnded] = useState<'won' | 'lost' | null>(null);
  const [minePositions, setMinePositions] = useState<Set<number>>(() =>
    savedMines?.minesActive ? new Set(savedMines.minePositions || []) : new Set()
  );
  const [revealedTiles, setRevealedTiles] = useState<Set<number>>(() =>
    savedMines?.minesActive ? new Set(savedMines.revealedTiles || []) : new Set()
  );

  // Plinko State
  const [plinkoRisk, setPlinkoRisk] = useState<'low' | 'medium' | 'high'>('medium');
  const [droppingBall, setDroppingBall] = useState<{
    row: number;
    colOffset: number;
    active: boolean;
    hitBucket: number | null;
  }>({ row: 0, colOffset: 0, active: false, hitBucket: null });
  const [plinkoHistory, setPlinkoHistory] = useState<number[]>([]);

  // Mega Wheel State
  const [wheelBets, setWheelBets] = useState<Record<number, number>>({ 1.1: 50 });
  const [wheelChip, setWheelChip] = useState<number>(50);
  const [wheelAngle, setWheelAngle] = useState<number>(0);
  const [wheelSpinning, setWheelSpinning] = useState<boolean>(false);
  const [wheelResult, setWheelResult] = useState<number | null>(null);

  // Dice / Limbo State
  const isLimbo = game.themeKey === 'limbo';
  const [diceTarget, setDiceTarget] = useState<number>(50);
  const [diceMode, setDiceMode] = useState<'over' | 'under'>('over');
  const [limboTarget, setLimboTarget] = useState<number>(2.0);
  const [diceRollValue, setDiceRollValue] = useState<number | null>(null);
  const [diceRolling, setDiceRolling] = useState<boolean>(false);

  const timersRef = useRef<number[]>([]);
  const rafRef = useRef<number | null>(null);
  const wheelAngleRef = useRef(0);
  const roundLockRef = useRef(false);
  const minesSafeClicksAllowedRef = useRef<number | null>(
    typeof savedMines?.safeClicksAllowed === 'number' ? savedMines.safeClicksAllowed : null
  );

  useEffect(() => {
    timersRef.current.forEach((t) => window.clearTimeout(t));
    timersRef.current = [];
    if (rafRef.current) window.cancelAnimationFrame(rafRef.current);

    if (game.engine === 'mines') {
      const restored = readActiveGameState<PersistedMinesState>(userId, game.id);
      if (restored?.minesActive) {
        setStake(restored.stake);
        setMinesCount(restored.minesCount);
        setMinePositions(new Set(restored.minePositions || []));
        setRevealedTiles(new Set(restored.revealedTiles || []));
        minesSafeClicksAllowedRef.current =
          typeof restored.safeClicksAllowed === 'number' ? restored.safeClicksAllowed : null;
        setMinesActive(true);
        setMinesEnded(null);
        setStatusMsg({
          type: 'info',
          text: `Resumed active Mines round (KSh ${restored.stake.toLocaleString()} staked). Reveal tiles or Cash Out.`,
        });
      } else {
        setMinesActive(false);
        setMinesEnded(null);
        setRevealedTiles(new Set());
        setMinePositions(new Set());
        setStatusMsg(null);
      }
    } else {
      setStatusMsg(null);
      setMinesActive(false);
      setMinesEnded(null);
      setRevealedTiles(new Set());
      setMinePositions(new Set());
    }
    setDiceRollValue(null);
    setWheelResult(null);
    return () => {
      timersRef.current.forEach((t) => window.clearTimeout(t));
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
    };
  }, [game.id, game.engine, userId]);

  // Persist active Mines board so money & gems survive browser refresh until player finishes
  useEffect(() => {
    if (game.engine !== 'mines') {
      onInPlayStakeChange?.(0);
      return;
    }
    if (minesActive) {
      writeActiveGameState<PersistedMinesState>(userId, game.id, {
        stake,
        minesCount,
        minePositions: Array.from(minePositions),
        revealedTiles: Array.from(revealedTiles),
        minesActive: true,
        safeClicksAllowed: minesSafeClicksAllowedRef.current,
      });
      onInPlayStakeChange?.(stake);
    } else {
      writeActiveGameState(userId, game.id, null);
      onInPlayStakeChange?.(0);
    }
  }, [
    game.engine,
    game.id,
    userId,
    minesActive,
    stake,
    minesCount,
    minePositions,
    revealedTiles,
    onInPlayStakeChange,
  ]);

  const checkAndDebit = (amt: number, label: string): boolean => {
    if (!isLoggedIn) {
      setStatusMsg({ type: 'err', text: 'Sign in and deposit via M-Pesa to play real KES games.' });
      onLogin();
      return false;
    }
    if (balance < amt || balance <= 0) {
      setStatusMsg({
        type: 'err',
        text: `Insufficient balance (KSh ${balance.toLocaleString('en-KE')}). Deposit via M-Pesa.`,
      });
      return false;
    }
    const ok = onWalletDelta(-amt, label);
    if (!ok) {
      setStatusMsg({ type: 'err', text: 'Insufficient wallet balance. Deposit via M-Pesa.' });
      return false;
    }
    return true;
  };

  // ================= MINES HANDLERS =================
  const currentMinesMult = useMemo(
    () => calcMinesMultiplier(minesCount, revealedTiles.size),
    [minesCount, revealedTiles.size]
  );

  const startMinesRound = async () => {
    if (minesActive || roundLockRef.current) return;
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
        text: `Insufficient balance (KSh ${balance.toLocaleString('en-KE')}). Deposit via M-Pesa.`,
      });
      return;
    }

    roundLockRef.current = true;
    const serverRes = await requestCasinoOutcome(game.id, { stake, minesCount });
    roundLockRef.current = false;
    if (!serverRes.ok) {
      setStatusMsg({ type: 'err', text: serverRes.error || `${game.title} could not start.` });
      return;
    }
    if (!checkAndDebit(stake, `${game.title} (${minesCount} mines)`)) return;

    const allowedRaw = Number(serverRes.outcome?.safeClicksAllowed);
    minesSafeClicksAllowedRef.current = Number.isFinite(allowedRaw)
      ? Math.max(0, Math.min(25 - minesCount, Math.round(allowedRaw)))
      : null;

    const bombs = new Set<number>();
    while (bombs.size < minesCount) {
      bombs.add(Math.floor(Math.random() * 25));
    }
    setMinePositions(bombs);
    setRevealedTiles(new Set());
    setMinesActive(true);
    setMinesEnded(null);
    setStatusMsg(null);
    casinoAudio.click();
  };

  const clickMineTile = (idx: number) => {
    if (!minesActive || revealedTiles.has(idx)) return;
    const allowed = minesSafeClicksAllowedRef.current;
    let isBombHit = minePositions.has(idx);
    const updatedBombs = new Set(minePositions);

    if (allowed !== null) {
      if (revealedTiles.size < allowed) {
        // Guaranteed safe click up to server-issued allowance
        if (updatedBombs.has(idx)) {
          updatedBombs.delete(idx);
          const candidates = Array.from({ length: 25 }, (_, i) => i).filter(
            (i) => i !== idx && !revealedTiles.has(i) && !updatedBombs.has(i)
          );
          if (candidates.length > 0) {
            updatedBombs.add(candidates[Math.floor(Math.random() * candidates.length)]);
          }
          setMinePositions(updatedBombs);
        }
        isBombHit = false;
      } else {
        // Force mine hit on the click right after allowed safe clicks
        if (!updatedBombs.has(idx)) {
          const existingBombs = Array.from(updatedBombs).filter((b) => !revealedTiles.has(b));
          if (existingBombs.length > 0) {
            updatedBombs.delete(existingBombs[0]);
          }
          updatedBombs.add(idx);
          setMinePositions(updatedBombs);
        }
        isBombHit = true;
      }
    }

    if (isBombHit) {
      const next = new Set(revealedTiles);
      next.add(idx);
      setRevealedTiles(next);
      setMinesActive(false);
      setMinesEnded('lost');
      minesSafeClicksAllowedRef.current = null;
      casinoAudio.crash();
      setStatusMsg({ type: 'info', text: 'Boom! Hit a mine. Adjust mines or start a new grid.' });
    } else {
      const next = new Set(revealedTiles);
      next.add(idx);
      setRevealedTiles(next);
      casinoAudio.gemSafe(next.size);
      if (next.size >= 25 - minesCount) {
        const mult = calcMinesMultiplier(minesCount, next.size);
        const win = Math.round(stake * mult);
        onWalletDelta(win, `${game.title} Full Clear (${mult}x)`);
        setMinesActive(false);
        setMinesEnded('won');
        minesSafeClicksAllowedRef.current = null;
        casinoAudio.win(true);
        setStatusMsg({ type: 'ok', text: `Board cleared! Won KSh ${win.toLocaleString()}!` });
      }
    }
  };

  const cashOutMines = () => {
    if (!minesActive || revealedTiles.size === 0) return;
    const payout = Math.round(stake * currentMinesMult);
    onWalletDelta(payout, `${game.title} Cashout (${currentMinesMult}x)`);
    setMinesActive(false);
    setMinesEnded('won');
    minesSafeClicksAllowedRef.current = null;
    casinoAudio.win(currentMinesMult >= 3);
    setStatusMsg({
      type: 'ok',
      text: `Cashed out ${revealedTiles.size} gems at ${currentMinesMult}x · KSh ${payout.toLocaleString()}!`,
    });
  };

  // ================= PLINKO HANDLERS =================
  const dropPlinkoBall = async () => {
    if (droppingBall.active || roundLockRef.current) return;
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
        text: `Insufficient balance (KSh ${balance.toLocaleString('en-KE')}). Deposit via M-Pesa.`,
      });
      return;
    }

    roundLockRef.current = true;
    const serverRes = await requestCasinoOutcome(game.id, { stake, risk: plinkoRisk });
    roundLockRef.current = false;
    if (!serverRes.ok) {
      setStatusMsg({ type: 'err', text: serverRes.error || `${game.title} could not drop ball.` });
      return;
    }
    if (!checkAndDebit(stake, `${game.title} Drop`)) return;

    const rawBucket = Number(serverRes.outcome?.bucketIndex);
    const targetBucket =
      Number.isInteger(rawBucket) && rawBucket >= 0 && rawBucket <= PLINKO_ROWS
        ? rawBucket
        : Math.floor(Math.random() * (PLINKO_ROWS + 1));
    // Build shuffled right/left step path summing strictly to targetBucket
    const pathMoves = Array.from({ length: PLINKO_ROWS }, (_, i) => (i < targetBucket ? 1 : 0));
    for (let i = pathMoves.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = pathMoves[i];
      pathMoves[i] = pathMoves[j];
      pathMoves[j] = tmp;
    }

    setStatusMsg(null);
    let step = 0;
    let rightMoves = 0;
    setDroppingBall({ row: 0, colOffset: 0, active: true, hitBucket: null });

    const tick = () => {
      if (step >= PLINKO_ROWS) {
        const bucketIdx = rightMoves;
        const mult = PLINKO_BUCKETS[plinkoRisk][bucketIdx] ?? 1;
        const win = Math.round(stake * mult);
        setDroppingBall({ row: PLINKO_ROWS, colOffset: rightMoves, active: false, hitBucket: bucketIdx });
        setPlinkoHistory((prev) => [mult, ...prev.slice(0, 9)]);

        if (win > 0) {
          onWalletDelta(win, `${game.title} (${mult}x)`);
          if (mult >= 2) casinoAudio.win(mult >= 10);
          setStatusMsg({
            type: mult >= 1 ? 'ok' : 'info',
            text: `Landed on ${mult}x bucket · Credited KSh ${win.toLocaleString()}`,
          });
        }
        return;
      }

      rightMoves += pathMoves[step] ?? 0;
      step += 1;
      casinoAudio.pegBounce();
      setDroppingBall({ row: step, colOffset: rightMoves, active: true, hitBucket: null });
      const tid = window.setTimeout(tick, 135);
      timersRef.current.push(tid);
    };

    const tid = window.setTimeout(tick, 110);
    timersRef.current.push(tid);
  };

  // ================= MEGA WHEEL HANDLERS =================
  const totalWheelBet = Object.values(wheelBets).reduce((s, v) => s + v, 0);

  const toggleWheelWedgeBet = (val: number) => {
    if (wheelSpinning) return;
    casinoAudio.chip();
    setWheelBets((prev) => ({
      ...prev,
      [val]: (prev[val] || 0) + wheelChip,
    }));
  };

  const spinMegaWheel = async () => {
    if (wheelSpinning || roundLockRef.current) return;
    if (isPaused) {
      setStatusMsg({ type: 'err', text: `${game.title} is temporarily paused by Admin.` });
      return;
    }
    if (totalWheelBet <= 0) {
      setStatusMsg({ type: 'info', text: 'Select multiplier wedges below to place chips.' });
      return;
    }
    if (!isLoggedIn) {
      setStatusMsg({ type: 'err', text: 'Sign in and deposit via M-Pesa to play real KES games.' });
      onLogin();
      return;
    }
    if (balance < totalWheelBet || balance <= 0) {
      setStatusMsg({
        type: 'err',
        text: `Insufficient balance (KSh ${balance.toLocaleString('en-KE')}). Deposit via M-Pesa.`,
      });
      return;
    }
    roundLockRef.current = true;
    const serverRes = await requestCasinoOutcome(game.id, { totalWheelBet, bets: wheelBets });
    roundLockRef.current = false;
    if (!serverRes.ok) {
      setStatusMsg({ type: 'err', text: serverRes.error || `${game.title} could not spin.` });
      return;
    }

    const snapshot = { ...wheelBets };
    if (!checkAndDebit(totalWheelBet, `${game.title} Spin`)) return;

    setWheelSpinning(true);
    setWheelResult(null);
    setStatusMsg(null);
    casinoAudio.click();

    const rawSeg = Number(serverRes.outcome?.segmentIndex);
    const segIdx =
      Number.isInteger(rawSeg) && rawSeg >= 0 && rawSeg < WHEEL_SEGMENTS.length
        ? rawSeg
        : Math.floor(Math.random() * WHEEL_SEGMENTS.length);
    const winningSeg = WHEEL_SEGMENTS[segIdx];
    const segAngle = 360 / WHEEL_SEGMENTS.length;
    const targetMod = (360 - segIdx * segAngle) % 360;

    const startA = wheelAngleRef.current;
    const currentMod = ((startA % 360) + 360) % 360;
    const deltaMod = (targetMod - currentMod + 360) % 360;
    const totalDelta = 1440 + deltaMod;
    const duration = 3400;
    const startTime = performance.now();
    let lastTick = 0;

    const animate = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      const ease = 1 - Math.pow(1 - t, 3);
      const cur = startA + totalDelta * ease;
      wheelAngleRef.current = cur;
      setWheelAngle(cur);

      const step = Math.floor(ease * 24);
      if (step > lastTick) {
        lastTick = step;
        casinoAudio.spinTick();
      }

      if (t < 1) {
        rafRef.current = window.requestAnimationFrame(animate);
      } else {
        setWheelSpinning(false);
        setWheelResult(winningSeg.val);
        const betOnHit = snapshot[winningSeg.val] || 0;
        if (betOnHit > 0) {
          const payout = Math.round(betOnHit * (winningSeg.val + 1));
          onWalletDelta(payout, `${game.title} ${winningSeg.val}x Hit`);
          casinoAudio.win(winningSeg.val >= 10);
          setStatusMsg({
            type: 'ok',
            text: `Wheel stopped on ${winningSeg.val}x! Won KSh ${payout.toLocaleString()}!`,
          });
        } else {
          casinoAudio.lose();
          setStatusMsg({
            type: 'info',
            text: `Wheel landed on ${winningSeg.val}x. Place bets and spin again!`,
          });
        }
      }
    };

    rafRef.current = window.requestAnimationFrame(animate);
  };

  // ================= DICE & LIMBO HANDLERS =================
  const diceWinChance = diceMode === 'over' ? 99 - diceTarget : diceTarget;
  const diceMultiplier = Number((91.0 / Math.max(2, diceWinChance)).toFixed(2));
  const limboChance = Number(Math.min(89, 90 / Math.max(1.05, limboTarget)).toFixed(2));

  const playDiceOrLimbo = async () => {
    if (diceRolling || roundLockRef.current) return;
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
        text: `Insufficient balance (KSh ${balance.toLocaleString('en-KE')}). Deposit via M-Pesa.`,
      });
      return;
    }

    roundLockRef.current = true;
    const serverRes = await requestCasinoOutcome(game.id, {
      stake,
      isLimbo,
      diceMode,
      diceTarget,
      limboTarget,
    });
    roundLockRef.current = false;
    if (!serverRes.ok) {
      setStatusMsg({ type: 'err', text: serverRes.error || `${game.title} round could not start.` });
      return;
    }

    if (!checkAndDebit(stake, `${game.title} Roll`)) return;

    setDiceRolling(true);
    setStatusMsg(null);
    casinoAudio.click();

    const tid = window.setTimeout(() => {
      setDiceRolling(false);
      if (isLimbo) {
        const srvCrash = Number(serverRes.outcome?.crashMultiplier);
        const rolled = Number.isFinite(srvCrash) && srvCrash >= 1
          ? Number(srvCrash.toFixed(2))
          : 1.05;
        setDiceRollValue(rolled);
        if (rolled >= limboTarget) {
          const win = Math.round(stake * limboTarget);
          onWalletDelta(win, `${game.title} (${limboTarget}x)`);
          casinoAudio.win(limboTarget >= 5);
          setStatusMsg({
            type: 'ok',
            text: `Struck ${rolled.toFixed(2)}x (>= ${limboTarget}x)! Won KSh ${win.toLocaleString()}!`,
          });
        } else {
          casinoAudio.lose();
          setStatusMsg({
            type: 'info',
            text: `Rolled ${rolled.toFixed(2)}x (target ${limboTarget}x). Try again!`,
          });
        }
      } else {
        const srvRoll = Number(serverRes.outcome?.roll);
        const rolled = Number.isFinite(srvRoll)
          ? Number(srvRoll.toFixed(2))
          : Number((Math.random() * 100).toFixed(2));
        setDiceRollValue(rolled);
        const isWin = diceMode === 'over' ? rolled > diceTarget : rolled < diceTarget;
        if (isWin) {
          const win = Math.round(stake * diceMultiplier);
          onWalletDelta(win, `${game.title} (${diceMultiplier}x)`);
          casinoAudio.win(diceMultiplier >= 3);
          setStatusMsg({
            type: 'ok',
            text: `Rolled ${rolled.toFixed(2)}! Won KSh ${win.toLocaleString()} (${diceMultiplier}x)`,
          });
        } else {
          casinoAudio.lose();
          setStatusMsg({
            type: 'info',
            text: `Rolled ${rolled.toFixed(2)}. Target was ${diceMode} ${diceTarget}.`,
          });
        }
      }
    }, 260);
    timersRef.current.push(tid);
  };

  const toggleMute = () => {
    const next = !muted;
    setCasinoMuted(next);
    setMuted(next);
  };

  return (
    <div className="relative overflow-hidden rounded-2xl border border-slate-700/70 bg-gradient-to-br from-[#0F172A] via-[#0B111B] to-[#111827] p-4 sm:p-6 shadow-2xl">
      {/* Living Animated Casino Stage Backdrop */}
      {stageBg && (
        <img
          src={stageBg}
          alt=""
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-30 pointer-events-none animate-cinema-kenburns"
        />
      )}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none bg-gradient-to-br from-[#070B14]/90 via-[#0B111B]/80 to-[#090E1A]/92"
      />
      <div
        aria-hidden="true"
        style={{
          background: `radial-gradient(circle at 70% 25%, ${game.accentColor}26, transparent 62%)`,
        }}
        className="absolute inset-0 pointer-events-none"
      />

      <div className="relative z-10 flex flex-col gap-5">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2.5">
          {game.engine === 'mines' ? (
            <Gem className="w-5 h-5 text-emerald-400" />
          ) : game.engine === 'wheel' ? (
            <CircleDot className="w-5 h-5 text-amber-400" />
          ) : game.engine === 'plinko' ? (
            <Sparkles className="w-5 h-5 text-pink-400" />
          ) : (
            <Dices className="w-5 h-5 text-sky-400" />
          )}
          <div>
            <h2 className="text-lg sm:text-xl font-black text-white leading-none">{game.title}</h2>
            <div className="text-[11px] text-slate-400 mt-1">{game.tagline}</div>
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

      {/* ================= MINES UI ================= */}
      {game.engine === 'mines' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-5 flex flex-col gap-4 rounded-xl bg-slate-900/90 border border-slate-800 p-4">
            <div>
              <label className="text-xs font-bold text-slate-300">Bet Amount (KSh)</label>
              <div className="grid grid-cols-4 gap-1.5 mt-2">
                {[20, 50, 100, 500].map((v) => (
                  <button
                    key={v}
                    type="button"
                    disabled={minesActive}
                    onClick={() => setStake(v)}
                    className={`py-2 rounded-lg font-mono text-xs font-bold border cursor-pointer disabled:opacity-50 ${
                      stake === v
                        ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                        : 'bg-slate-950 border-slate-700 text-white'
                    }`}
                  >
                    {v}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-300">
                Mines on Grid: <span className="text-rose-400 font-mono">{minesCount}</span>
              </label>
              <div className="grid grid-cols-5 gap-1.5 mt-2">
                {[1, 3, 5, 10, 15].map((m) => (
                  <button
                    key={m}
                    type="button"
                    disabled={minesActive}
                    onClick={() => setMinesCount(m)}
                    className={`py-2 rounded-lg font-mono text-xs font-bold border cursor-pointer disabled:opacity-50 ${
                      minesCount === m
                        ? 'bg-rose-500 border-rose-400 text-white'
                        : 'bg-slate-950 border-slate-700 text-slate-300'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-lg bg-slate-950 border border-slate-800 p-3 flex items-center justify-between text-xs">
              <span className="text-slate-400">Current Multiplier</span>
              <span className="font-mono text-base font-black text-emerald-400">
                {currentMinesMult.toFixed(2)}x
              </span>
            </div>

            {minesActive ? (
              <button
                type="button"
                disabled={revealedTiles.size === 0}
                onClick={cashOutMines}
                className="w-full py-3 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-slate-950 text-sm font-black cursor-pointer"
              >
                {revealedTiles.size === 0
                  ? 'Pick a tile on the grid...'
                  : `Cash Out KSh ${Math.round(stake * currentMinesMult).toLocaleString()}`}
              </button>
            ) : (
              <button
                type="button"
                disabled={isPaused}
                onClick={() => void startMinesRound()}
                className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-sm font-black cursor-pointer"
              >
                Bet &amp; Start · KSh {stake}
              </button>
            )}
          </div>

          <div className="lg:col-span-7 flex flex-col items-center gap-3">
            <div className="w-full max-w-md rounded-xl border border-emerald-500/20 bg-[#080E1A]/85 overflow-hidden">
              <InstantHero3D
                mode="mines"
                active={minesActive}
                accentColor={game.accentColor}
                heightClass="h-28 sm:h-32"
              />
            </div>
            <div className="grid grid-cols-5 gap-2 sm:gap-2.5 w-full max-w-md">
              {Array.from({ length: 25 }, (_, i) => {
                const isRevealed = revealedTiles.has(i);
                const isBomb = minePositions.has(i);
                const showAll = minesEnded !== null;
                return (
                  <button
                    key={i}
                    type="button"
                    disabled={!minesActive || isRevealed}
                    onClick={() => clickMineTile(i)}
                    className={`aspect-square rounded-xl border-2 flex items-center justify-center transition-all duration-150 cursor-pointer shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_4px_10px_rgba(0,0,0,0.45)] ${
                      isRevealed && isBomb
                        ? 'bg-rose-600/35 border-rose-400 text-rose-300 scale-95 shadow-lg shadow-rose-500/30'
                        : isRevealed
                        ? 'bg-emerald-500/25 border-emerald-400 text-emerald-300 shadow-lg shadow-emerald-500/30'
                        : showAll && isBomb
                        ? 'bg-rose-950/60 border-rose-500/40 text-rose-400/75'
                        : showAll
                        ? 'bg-slate-900/70 border-slate-800 text-emerald-400/35'
                        : minesActive
                        ? 'bg-gradient-to-b from-slate-700 to-slate-800 hover:from-slate-600 hover:to-slate-700 border-slate-500/80 hover:border-emerald-400/70 hover:-translate-y-0.5'
                        : 'bg-slate-900/90 border-slate-800 opacity-75'
                    }`}
                  >
                    {(isRevealed || showAll) &&
                      (isBomb ? (
                        <Bomb className="w-6 h-6 drop-shadow-[0_0_8px_rgba(244,63,94,0.8)]" />
                      ) : (
                        <Gem className="w-6 h-6 drop-shadow-[0_0_10px_rgba(16,185,129,0.85)]" />
                      ))}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ================= PLINKO UI ================= */}
      {game.engine === 'plinko' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          <div className="lg:col-span-4 flex flex-col gap-4 rounded-xl bg-slate-900/90 border border-slate-800 p-4">
            <div>
              <label className="text-xs font-bold text-slate-300">Bet Amount (KSh)</label>
              <div className="grid grid-cols-4 gap-1.5 mt-2">
                {[20, 50, 100, 500].map((v) => (
                  <button
                    key={v}
                    type="button"
                    disabled={droppingBall.active}
                    onClick={() => setStake(v)}
                    className={`py-2 rounded-lg font-mono text-xs font-bold border cursor-pointer ${
                      stake === v
                        ? 'bg-pink-500 border-pink-400 text-white'
                        : 'bg-slate-950 border-slate-700 text-white'
                    }`}
                  >
                    {v}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-300">Volatility / Risk</label>
              <div className="grid grid-cols-3 gap-1.5 mt-2">
                {(['low', 'medium', 'high'] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    disabled={droppingBall.active}
                    onClick={() => setPlinkoRisk(r)}
                    className={`py-2 rounded-lg text-xs font-bold capitalize border cursor-pointer ${
                      plinkoRisk === r
                        ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                        : 'bg-slate-950 border-slate-700 text-slate-300'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              disabled={droppingBall.active || isPaused}
              onClick={() => void dropPlinkoBall()}
              className="w-full py-3 rounded-xl bg-pink-500 hover:bg-pink-400 disabled:opacity-60 text-white text-sm font-black cursor-pointer"
            >
              {droppingBall.active ? 'Ball Dropping...' : `Drop Ball · KSh ${stake}`}
            </button>

            {plinkoHistory.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {plinkoHistory.map((m, i) => (
                  <span
                    key={i}
                    className={`px-2 py-0.5 rounded font-mono text-[11px] font-bold ${
                      m >= 5
                        ? 'bg-amber-500 text-slate-950'
                        : m >= 1
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {m}x
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-8 flex flex-col items-center rounded-xl bg-slate-950/90 border border-pink-500/25 p-4 overflow-x-auto shadow-[inset_0_0_40px_rgba(236,72,153,0.12)]">
            <svg viewBox="0 0 360 250" className="w-full max-w-md">
              <defs>
                <radialGradient id="plinkoPegGrad" cx="35%" cy="30%" r="70%">
                  <stop offset="0%" stopColor="#FFFFFF" />
                  <stop offset="55%" stopColor="#CBD5E1" />
                  <stop offset="100%" stopColor="#475569" />
                </radialGradient>
                <radialGradient id="plinkoBallGrad" cx="35%" cy="30%" r="65%">
                  <stop offset="0%" stopColor="#FEF08A" />
                  <stop offset="45%" stopColor="#EC4899" />
                  <stop offset="100%" stopColor="#9D174D" />
                </radialGradient>
                <filter id="plinkoBallGlow" x="-60%" y="-60%" width="220%" height="220%">
                  <feGaussianBlur stdDeviation="3.5" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>
              {/* Pyramid Pegs */}
              {Array.from({ length: PLINKO_ROWS }, (_, row) => {
                const pinsInRow = row + 3;
                const y = 24 + row * 19;
                const startX = 180 - ((pinsInRow - 1) * 26) / 2;
                return Array.from({ length: pinsInRow }, (__, p) => (
                  <circle
                    key={`${row}-${p}`}
                    cx={startX + p * 26}
                    cy={y}
                    r="3.4"
                    fill="url(#plinkoPegGrad)"
                  />
                ));
              })}

              {/* Animated Glowing 3D Ball */}
              {(droppingBall.active || droppingBall.hitBucket !== null) && (
                <g filter="url(#plinkoBallGlow)">
                  <circle
                    cx={180 + (droppingBall.colOffset - droppingBall.row / 2) * 26}
                    cy={14 + droppingBall.row * 19}
                    r="11"
                    fill="rgba(236,72,153,0.28)"
                    className="transition-all duration-100"
                  />
                  <circle
                    cx={180 + (droppingBall.colOffset - droppingBall.row / 2) * 26}
                    cy={14 + droppingBall.row * 19}
                    r="7.5"
                    fill="url(#plinkoBallGrad)"
                    stroke="#FDE047"
                    strokeWidth="1.6"
                    className="transition-all duration-100"
                  />
                </g>
              )}

              {/* Multiplier Buckets */}
              {PLINKO_BUCKETS[plinkoRisk].map((mult, idx) => {
                const bx = 50 + idx * 26;
                const isHit = droppingBall.hitBucket === idx;
                const bg =
                  mult >= 10
                    ? '#E11D48'
                    : mult >= 2
                    ? '#F59E0B'
                    : mult >= 1
                    ? '#10B981'
                    : '#334155';
                return (
                  <g key={idx}>
                    <rect
                      x={bx - 11}
                      y={220}
                      width="22"
                      height="22"
                      rx="4"
                      fill={bg}
                      stroke={isHit ? '#FFFFFF' : 'none'}
                      strokeWidth="2"
                    />
                    <text
                      x={bx}
                      y={234}
                      textAnchor="middle"
                      fill="#FFFFFF"
                      fontSize="7.5"
                      fontWeight="bold"
                    >
                      {mult}x
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      )}

      {/* ================= MEGA WHEEL UI ================= */}
      {game.engine === 'wheel' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          <div className="lg:col-span-5 flex flex-col items-center">
            <div className="relative w-full max-w-[300px] rounded-2xl border border-amber-500/25 bg-[#090D18]/85 overflow-hidden">
              <InstantHero3D
                mode="wheel"
                active={wheelSpinning}
                wheelAngle={wheelAngle}
                accentColor={game.accentColor}
                heightClass="h-64 sm:h-72"
              />
              {wheelResult !== null && !wheelSpinning && (
                <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 px-3.5 py-1 rounded-full bg-[#090D16] border border-amber-400/70 font-mono text-sm font-black text-amber-300 shadow-lg animate-win-pop">
                  HIT {wheelResult}×
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-7 flex flex-col gap-4">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs text-slate-300 font-semibold">Chip (KSh):</span>
              {[20, 50, 100, 500].map((c) => (
                <button
                  key={c}
                  type="button"
                  disabled={wheelSpinning}
                  onClick={() => setWheelChip(c)}
                  className={`px-3 py-1.5 rounded-full font-mono text-xs font-black border cursor-pointer ${
                    wheelChip === c
                      ? 'bg-amber-400 border-amber-200 text-slate-950'
                      : 'bg-slate-900 border-slate-700 text-white'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {[1.1, 2, 4, 8, 12, 20].map((w) => (
                <button
                  key={w}
                  type="button"
                  disabled={wheelSpinning}
                  onClick={() => toggleWheelWedgeBet(w)}
                  className="rounded-xl border border-slate-700 bg-slate-900 hover:border-amber-400 p-3 text-center cursor-pointer"
                >
                  <div className="font-mono text-lg font-black text-amber-400">{w}x</div>
                  <div className="text-[11px] font-mono text-emerald-400 mt-1">
                    {wheelBets[w] ? `KSh ${wheelBets[w]}` : 'Tap to bet'}
                  </div>
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={wheelSpinning}
                onClick={() => setWheelBets({})}
                className="px-4 py-2.5 rounded-xl bg-slate-800 text-xs font-bold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Clear
              </button>
              <button
                type="button"
                disabled={wheelSpinning || isPaused}
                onClick={() => void spinMegaWheel()}
                className="flex-1 py-2.5 px-6 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-slate-950 text-sm font-black cursor-pointer"
              >
                {wheelSpinning ? 'Spinning Wheel...' : `Spin Wheel · KSh ${totalWheelBet}`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= DICE & LIMBO UI ================= */}
      {game.engine === 'dice' && (
        <div className="flex flex-col gap-5">
          <div className="rounded-xl bg-[#070B14]/90 border border-slate-800 p-4 sm:p-6 flex flex-col items-center gap-4">
            <div className="w-full max-w-md rounded-xl overflow-hidden bg-[#0A1020]/80 border border-white/10">
              <InstantHero3D
                mode={isLimbo ? 'limbo' : 'dice'}
                active={diceRolling}
                accentColor={game.accentColor}
                heightClass="h-44 sm:h-48"
              />
            </div>
            <div className="font-mono text-5xl font-black text-white tabular-nums drop-shadow-[0_4px_18px_rgba(56,189,248,0.35)]">
              {diceRollValue !== null
                ? isLimbo
                  ? `${diceRollValue.toFixed(2)}×`
                  : diceRollValue.toFixed(2)
                : isLimbo
                ? `${limboTarget.toFixed(2)}×`
                : '50.00'}
            </div>

            {isLimbo ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 w-full max-w-lg">
                {[1.1, 1.5, 2.0, 5.0].map((t) => (
                  <button
                    key={t}
                    type="button"
                    disabled={diceRolling}
                    onClick={() => setLimboTarget(t)}
                    className={`py-2 rounded-lg font-mono text-xs font-bold border cursor-pointer ${
                      limboTarget === t
                        ? 'bg-purple-500 border-purple-400 text-white'
                        : 'bg-slate-900 border-slate-700 text-slate-300'
                    }`}
                  >
                    Target {t.toFixed(1)}x
                  </button>
                ))}
                <div className="col-span-2 sm:col-span-4 flex items-center justify-between text-xs text-slate-400 px-1">
                  <span>Custom Target Multiplier:</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min="1.1"
                      max="1000"
                      step="0.1"
                      value={limboTarget}
                      onChange={(e) => setLimboTarget(Math.max(1.1, Number(e.target.value) || 1.1))}
                      className="w-24 px-2 py-1 rounded bg-slate-900 border border-slate-700 font-mono text-white text-right"
                    />
                    <span className="font-mono text-emerald-400">Win Chance: {limboChance}%</span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="w-full max-w-lg flex flex-col gap-3">
                <input
                  type="range"
                  min={5}
                  max={94}
                  value={diceTarget}
                  onChange={(e) => setDiceTarget(Number(e.target.value))}
                  className="w-full accent-sky-400 cursor-pointer"
                />
                <div className="flex items-center justify-between text-xs font-mono">
                  <button
                    type="button"
                    onClick={() => setDiceMode((m) => (m === 'over' ? 'under' : 'over'))}
                    className="px-3 py-1 rounded bg-sky-500/20 border border-sky-400/50 text-sky-300 font-bold cursor-pointer"
                  >
                    {diceMode === 'over' ? `Roll Over ${diceTarget}` : `Roll Under ${diceTarget}`}
                  </button>
                  <span className="text-slate-300">Chance: {diceWinChance}%</span>
                  <span className="text-emerald-400 font-bold">Multiplier: {diceMultiplier}x</span>
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-xs text-slate-300 font-semibold mr-1">Bet (KES):</span>
              {[10, 50, 100, 500, 1000].map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setStake(v)}
                  className={`px-3 py-1.5 rounded-lg font-mono text-xs font-bold border cursor-pointer ${
                    stake === v
                      ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                      : 'bg-slate-900 border-slate-700 text-white'
                  }`}
                >
                  {v}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={diceRolling || isPaused}
              onClick={() => void playDiceOrLimbo()}
              className="px-8 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-sm font-black inline-flex items-center gap-2 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              {isLimbo ? `Strike · KSh ${stake}` : `Roll Dice · KSh ${stake}`}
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
