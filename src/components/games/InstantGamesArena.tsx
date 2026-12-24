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
import { CasinoGame, CasinoWalletMode } from '../../types/sportsbook';
import { casinoAudio, isCasinoMuted, setCasinoMuted } from '../../utils/casinoAudio';
import {
  logRealCasinoHistory,
  playAuthoritativeCasinoRound,
  requestCasinoOutcome,
} from '../../utils/casinoControlClient';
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
  walletMode?: CasinoWalletMode;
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

const WHEEL_OF_WEALTH_SEGMENTS = [
  { val: 1.1, color: '#1E293B', text: '#FDE68A' },
  { val: 2, color: '#065F46', text: '#FFFFFF' },
  { val: 1.1, color: '#1E293B', text: '#FDE68A' },
  { val: 4, color: '#B45309', text: '#FEF08A' },
  { val: 1.1, color: '#1E293B', text: '#FDE68A' },
  { val: 2, color: '#065F46', text: '#FFFFFF' },
  { val: 8, color: '#991B1B', text: '#FEF08A' },
  { val: 1.1, color: '#1E293B', text: '#FDE68A' },
  { val: 2, color: '#065F46', text: '#FFFFFF' },
  { val: 4, color: '#B45309', text: '#FEF08A' },
  { val: 1.1, color: '#1E293B', text: '#FDE68A' },
  { val: 12, color: '#78350F', text: '#FACC15' },
  { val: 1.1, color: '#1E293B', text: '#FDE68A' },
  { val: 2, color: '#065F46', text: '#FFFFFF' },
  { val: 1.1, color: '#1E293B', text: '#FDE68A' },
  { val: 4, color: '#B45309', text: '#FEF08A' },
  { val: 2, color: '#065F46', text: '#FFFFFF' },
  { val: 8, color: '#991B1B', text: '#FEF08A' },
  { val: 1.1, color: '#1E293B', text: '#FDE68A' },
  { val: 2, color: '#065F46', text: '#FFFFFF' },
  { val: 4, color: '#B45309', text: '#FEF08A' },
  { val: 1.1, color: '#1E293B', text: '#FDE68A' },
  { val: 20, color: '#FACC15', text: '#451A03' },
  { val: 2, color: '#065F46', text: '#FFFFFF' },
];

export const InstantGamesArena: React.FC<InstantGamesArenaProps> = ({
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
  const isGoldPlinko = game.id === 'golden-plinko-turbo';
  const isTurboMines = game.id === 'turbo-mines-25';
  const isWheelOfWealth = game.id === 'wheel-of-wealth';
  const isHighRollerLimbo = game.id === 'high-roller-limbo';
  const activeWheelSegments = isWheelOfWealth ? WHEEL_OF_WEALTH_SEGMENTS : WHEEL_SEGMENTS;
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
            text: `Resumed active Mines round (${unitLabel} ${savedMines.stake.toLocaleString()} staked). Reveal tiles or Cash Out.`,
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
  const isLimbo = game.engine === 'limbo' || game.themeKey === 'limbo';
  const [diceTarget, setDiceTarget] = useState<number>(50);
  const [diceMode, setDiceMode] = useState<'over' | 'under'>('over');
  const [limboTarget, setLimboTarget] = useState<number>(2.0);
  const [diceRollValue, setDiceRollValue] = useState<number | null>(null);
  const [diceRolling, setDiceRolling] = useState<boolean>(false);

  const plinkoCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const winwheelCanvasRef = useRef<HTMLCanvasElement | null>(null);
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

  // HTML5 Canvas Plinko renderer (gamelabz/html5-game-plinko MIT physics feel)
  useEffect(() => {
    if (game.engine !== 'plinko') return;
    const canvas = plinkoCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);

    const bg = ctx.createLinearGradient(0, 0, 0, H);
    if (isGoldPlinko) {
      bg.addColorStop(0, '#022C22');
      bg.addColorStop(1, '#064E3B');
    } else {
      bg.addColorStop(0, '#071426');
      bg.addColorStop(1, '#101F33');
    }
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Draw 10-row peg pyramid
    for (let row = 0; row < PLINKO_ROWS; row += 1) {
      const pinsInRow = row + 3;
      const y = 28 + row * 22;
      const startX = W / 2 - ((pinsInRow - 1) * 30) / 2;
      for (let p = 0; p < pinsInRow; p += 1) {
        const px = startX + p * 30;
        const pegGrad = ctx.createRadialGradient(px - 1, y - 1, 1, px, y, 4.5);
        pegGrad.addColorStop(0, isGoldPlinko ? '#FEF08A' : '#FFFFFF');
        pegGrad.addColorStop(1, isGoldPlinko ? '#B45309' : '#475569');
        ctx.fillStyle = pegGrad;
        ctx.beginPath();
        ctx.arc(px, y, 4.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Draw multiplier pockets
    const buckets = PLINKO_BUCKETS[plinkoRisk];
    const startBx = W / 2 - ((buckets.length - 1) * 30) / 2;
    buckets.forEach((mult, idx) => {
      const bx = startBx + idx * 30;
      const isHit = droppingBall.hitBucket === idx;
      ctx.fillStyle =
        mult >= 10 ? '#E11D48' : mult >= 2 ? '#FFB020' : mult >= 1 ? '#22C55E' : '#334155';
      ctx.strokeStyle = isHit ? '#A3F500' : 'rgba(255,255,255,0.2)';
      ctx.lineWidth = isHit ? 2.5 : 1;
      ctx.beginPath();
      ctx.roundRect(bx - 13, H - 34, 26, 24, 5);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 9.5px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${mult}x`, bx, H - 22);
    });

    // Draw animated glowing Plinko chip
    if (droppingBall.active || droppingBall.hitBucket !== null) {
      const ballX = W / 2 + (droppingBall.colOffset - droppingBall.row / 2) * 30;
      const ballY = 14 + droppingBall.row * 22;
      ctx.save();
      ctx.shadowColor = isGoldPlinko ? '#FACC15' : '#EC4899';
      ctx.shadowBlur = 16;
      const ballGrad = ctx.createRadialGradient(ballX - 2, ballY - 2, 1, ballX, ballY, 9);
      if (isGoldPlinko) {
        ballGrad.addColorStop(0, '#FFFFFF');
        ballGrad.addColorStop(0.55, '#FACC15');
        ballGrad.addColorStop(1, '#B45309');
      } else {
        ballGrad.addColorStop(0, '#FEF08A');
        ballGrad.addColorStop(0.6, '#EC4899');
        ballGrad.addColorStop(1, '#9D174D');
      }
      ctx.fillStyle = ballGrad;
      ctx.beginPath();
      ctx.arc(ballX, ballY, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FDE047';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();
    }
  }, [game.engine, plinkoRisk, droppingBall, isGoldPlinko]);

  // HTML5 Canvas Winwheel renderer (zarocknz/javascript-winwheel MIT physics wheel)
  useEffect(() => {
    if (game.engine !== 'wheel') return;
    const canvas = winwheelCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const size = canvas.width;
    const cx = size / 2;
    const cy = size / 2;
    const r = size / 2 - 14;
    ctx.clearRect(0, 0, size, size);

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(((wheelAngle - 90) * Math.PI) / 180);

    const n = activeWheelSegments.length;
    const arc = (Math.PI * 2) / n;
    for (let i = 0; i < n; i += 1) {
      const seg = activeWheelSegments[i];
      const start = i * arc - arc / 2;
      const end = start + arc;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, r, start, end);
      ctx.closePath();
      ctx.fillStyle = seg.color;
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.save();
      ctx.rotate(i * arc);
      ctx.fillStyle = seg.text;
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${seg.val}x`, r - 12, 0);
      ctx.restore();
    }
    ctx.restore();

    // Outer metallic/mahogany rim + stud pegs
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = isWheelOfWealth ? '#78350F' : '#FFB020';
    ctx.lineWidth = isWheelOfWealth ? 8 : 5;
    ctx.stroke();

    if (isWheelOfWealth) {
      for (let i = 0; i < 24; i += 1) {
        const a = ((i * 15 + wheelAngle) * Math.PI) / 180;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 2.3, 0, Math.PI * 2);
        ctx.fillStyle = '#FEF08A';
        ctx.fill();
      }
    }

    ctx.beginPath();
    ctx.arc(cx, cy, 24, 0, Math.PI * 2);
    ctx.fillStyle = '#071426';
    ctx.fill();
    ctx.strokeStyle = isWheelOfWealth ? '#FACC15' : '#A3F500';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Top pointer pin
    ctx.fillStyle = isWheelOfWealth ? '#FACC15' : '#A3F500';
    ctx.beginPath();
    ctx.moveTo(cx - 10, 4);
    ctx.lineTo(cx + 10, 4);
    ctx.lineTo(cx, 22);
    ctx.closePath();
    ctx.fill();
  }, [game.engine, wheelAngle, activeWheelSegments, isWheelOfWealth]);

  const checkAndDebit = (amt: number, label: string): boolean => {
    if (walletMode === 'real' && !isLoggedIn) {
      setStatusMsg({ type: 'err', text: 'Sign in and deposit via M-Pesa to play real KES games.' });
      onLogin();
      return false;
    }
    if (balance < amt || balance <= 0) {
      setStatusMsg({
        type: 'err',
        text:
          walletMode === 'demo'
            ? `Insufficient Demo Chips (${balance.toLocaleString()} DEMO). Tap Refill Demo Chips.`
            : `Insufficient balance (KSh ${balance.toLocaleString('en-KE')}). Deposit via M-Pesa.`,
      });
      return false;
    }
    const ok = onWalletDelta(-amt, label);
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
            : `Insufficient balance (KSh ${balance.toLocaleString('en-KE')}). Deposit via M-Pesa.`,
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
      if (walletMode === 'real') {
        void logRealCasinoHistory({
          gameId: game.id,
          gameTitle: game.title,
          engine: game.engine,
          stake,
          payout: 0,
          multiplier: 0,
          outcomeSummary: `Mines Hit Bomb (${minesCount} mines, ${next.size - 1} gems)`,
        });
      }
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
        setStatusMsg({ type: 'ok', text: `Board cleared! Won ${unitLabel} ${win.toLocaleString()}!` });
        if (walletMode === 'real') {
          void logRealCasinoHistory({
            gameId: game.id,
            gameTitle: game.title,
            engine: game.engine,
            stake,
            payout: win,
            multiplier: mult,
            outcomeSummary: `Mines Full Clear (${next.size} gems · ${mult}x)`,
          });
        }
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
      text: `Cashed out ${revealedTiles.size} gems at ${currentMinesMult}x · ${unitLabel} ${payout.toLocaleString()}!`,
    });
    if (walletMode === 'real') {
      void logRealCasinoHistory({
        gameId: game.id,
        gameTitle: game.title,
        engine: game.engine,
        stake,
        payout,
        multiplier: currentMinesMult,
        outcomeSummary: `Mines Cashout (${revealedTiles.size} gems · ${currentMinesMult}x)`,
      });
    }
  };

  // ================= PLINKO HANDLERS =================
  const dropPlinkoBall = async () => {
    if (droppingBall.active || roundLockRef.current) return;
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
            : `Insufficient balance (KSh ${balance.toLocaleString('en-KE')}). Deposit via M-Pesa.`,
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
            text: `Landed on ${mult}x bucket · Credited ${unitLabel} ${win.toLocaleString()}`,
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
            outcomeSummary: `Plinko ${plinkoRisk.toUpperCase()} bucket ${mult}x`,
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
    if (walletMode === 'real' && !isLoggedIn) {
      setStatusMsg({ type: 'err', text: 'Sign in and deposit via M-Pesa to play real KES games.' });
      onLogin();
      return;
    }
    if (balance < totalWheelBet || balance <= 0) {
      setStatusMsg({
        type: 'err',
        text:
          walletMode === 'demo'
            ? `Insufficient Demo Chips (${balance.toLocaleString()} DEMO). Tap Refill Demo Chips.`
            : `Insufficient balance (KSh ${balance.toLocaleString('en-KE')}). Deposit via M-Pesa.`,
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
      Number.isInteger(rawSeg) && rawSeg >= 0 && rawSeg < activeWheelSegments.length
        ? rawSeg
        : Math.floor(Math.random() * activeWheelSegments.length);
    const winningSeg = activeWheelSegments[segIdx];
    const segAngle = 360 / activeWheelSegments.length;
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
        const wheelPayout = betOnHit > 0 ? Math.round(betOnHit * (winningSeg.val + 1)) : 0;
        if (wheelPayout > 0) {
          onWalletDelta(wheelPayout, `${game.title} ${winningSeg.val}x Hit`);
          casinoAudio.win(winningSeg.val >= 10);
          setStatusMsg({
            type: 'ok',
            text: `Wheel stopped on ${winningSeg.val}x! Won ${unitLabel} ${wheelPayout.toLocaleString()}!`,
          });
        } else {
          casinoAudio.lose();
          setStatusMsg({
            type: 'info',
            text: `Wheel landed on ${winningSeg.val}x. Place bets and spin again!`,
          });
        }
        if (walletMode === 'real') {
          void logRealCasinoHistory({
            gameId: game.id,
            gameTitle: game.title,
            engine: game.engine,
            stake: totalWheelBet,
            payout: wheelPayout,
            multiplier: wheelPayout > 0 ? Number((wheelPayout / Math.max(1, totalWheelBet)).toFixed(2)) : 0,
            outcomeSummary: `Wheel Stopped on ${winningSeg.val}x`,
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
            : `Insufficient balance (KSh ${balance.toLocaleString('en-KE')}). Deposit via M-Pesa.`,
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
            text: `Struck ${rolled.toFixed(2)}x (>= ${limboTarget}x)! Won ${unitLabel} ${win.toLocaleString()}!`,
          });
          if (walletMode === 'real') {
            void logRealCasinoHistory({
              gameId: game.id,
              gameTitle: game.title,
              engine: game.engine,
              stake,
              payout: win,
              multiplier: limboTarget,
              outcomeSummary: `Limbo ${rolled.toFixed(2)}x >= ${limboTarget}x`,
            });
          }
        } else {
          casinoAudio.lose();
          setStatusMsg({
            type: 'info',
            text: `Rolled ${rolled.toFixed(2)}x (target ${limboTarget}x). Try again!`,
          });
          if (walletMode === 'real') {
            void logRealCasinoHistory({
              gameId: game.id,
              gameTitle: game.title,
              engine: game.engine,
              stake,
              payout: 0,
              multiplier: 0,
              outcomeSummary: `Limbo ${rolled.toFixed(2)}x (target ${limboTarget}x)`,
            });
          }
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
            text: `Rolled ${rolled.toFixed(2)}! Won ${unitLabel} ${win.toLocaleString()} (${diceMultiplier}x)`,
          });
          if (walletMode === 'real') {
            void logRealCasinoHistory({
              gameId: game.id,
              gameTitle: game.title,
              engine: game.engine,
              stake,
              payout: win,
              multiplier: diceMultiplier,
              outcomeSummary: `Dice ${rolled.toFixed(2)} (${diceMode} ${diceTarget})`,
            });
          }
        } else {
          casinoAudio.lose();
          setStatusMsg({
            type: 'info',
            text: `Rolled ${rolled.toFixed(2)}. Target was ${diceMode} ${diceTarget}.`,
          });
          if (walletMode === 'real') {
            void logRealCasinoHistory({
              gameId: game.id,
              gameTitle: game.title,
              engine: game.engine,
              stake,
              payout: 0,
              multiplier: 0,
              outcomeSummary: `Dice ${rolled.toFixed(2)} (${diceMode} ${diceTarget})`,
            });
          }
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
    <div
      className={`relative overflow-hidden rounded-2xl border p-4 sm:p-6 shadow-2xl ${
        isTurboMines
          ? 'border-rose-500/40 bg-gradient-to-br from-[#1F1218] via-[#0F172A] to-[#111827]'
          : isGoldPlinko
          ? 'border-amber-400/45 bg-gradient-to-br from-[#064E3B] via-[#071D17] to-[#090D16]'
          : isWheelOfWealth
          ? 'border-amber-400/45 bg-gradient-to-br from-[#451A03] via-[#1C1208] to-[#090D16]'
          : isHighRollerLimbo
          ? 'border-amber-400/40 bg-gradient-to-br from-[#1E1B4B] via-[#0F172A] to-[#312E81]'
          : 'border-[#30445F] bg-gradient-to-br from-[#14243A] via-[#071426] to-[#101F33]'
      }`}
    >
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
        className="absolute inset-0 pointer-events-none bg-gradient-to-br from-[#071426]/92 via-[#071426]/82 to-[#071426]/94"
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
            <Gem className="w-5 h-5 text-[#A3F500]" />
          ) : game.engine === 'wheel' ? (
            <CircleDot className="w-5 h-5 text-[#FFB020]" />
          ) : game.engine === 'plinko' ? (
            <Sparkles className="w-5 h-5 text-[#A3F500]" />
          ) : (
            <Dices className="w-5 h-5 text-[#00B8FF]" />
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

      {/* ================= MINES UI ================= */}
      {game.engine === 'mines' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-5 flex flex-col gap-4 rounded-xl bg-[#101F33]/92 border border-[#30445F] p-4">
            <div>
              <label className="text-xs font-bold text-[#AAB6C8]">Bet Amount ({unitLabel})</label>
              <div className="grid grid-cols-4 gap-1.5 mt-2">
                {[20, 50, 100, 500].map((v) => (
                  <button
                    key={v}
                    type="button"
                    disabled={minesActive}
                    onClick={() => setStake(v)}
                    className={`py-2 min-h-[44px] rounded-lg font-mono text-xs font-bold border cursor-pointer disabled:opacity-50 ${
                      stake === v
                        ? 'bg-[#A3F500] border-[#A3F500] text-[#071426]'
                        : 'bg-[#071426] border-[#30445F] text-white'
                    }`}
                  >
                    {v}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-[#AAB6C8]">
                Mines on Grid: <span className="text-[#EF4444] font-mono">{minesCount}</span>
              </label>
              <div className="grid grid-cols-5 gap-1.5 mt-2">
                {[1, 3, 5, 10, 15].map((m) => (
                  <button
                    key={m}
                    type="button"
                    disabled={minesActive}
                    onClick={() => setMinesCount(m)}
                    className={`py-2 min-h-[44px] rounded-lg font-mono text-xs font-bold border cursor-pointer disabled:opacity-50 ${
                      minesCount === m
                        ? 'bg-[#EF4444] border-[#EF4444] text-white'
                        : 'bg-[#071426] border-[#30445F] text-[#AAB6C8]'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-lg bg-[#071426] border border-[#30445F] p-3 flex items-center justify-between text-xs">
              <span className="text-[#AAB6C8]">Current Multiplier</span>
              <span className="font-mono text-base font-black text-[#A3F500]">
                {currentMinesMult.toFixed(2)}x
              </span>
            </div>

            {minesActive ? (
              <button
                type="button"
                disabled={revealedTiles.size === 0}
                onClick={cashOutMines}
                className="w-full py-3 min-h-[44px] rounded-xl sb-btn-amber disabled:opacity-40 text-sm font-black cursor-pointer"
              >
                {revealedTiles.size === 0
                  ? 'Pick a tile on the grid...'
                  : `Cash Out ${unitLabel} ${Math.round(stake * currentMinesMult).toLocaleString()}`}
              </button>
            ) : (
              <button
                type="button"
                disabled={isPaused}
                onClick={() => void startMinesRound()}
                className="w-full py-3 min-h-[44px] rounded-xl sb-btn-lime disabled:opacity-50 text-sm font-black cursor-pointer"
              >
                Bet &amp; Start · {unitLabel} {stake}
              </button>
            )}
          </div>

          <div className="lg:col-span-7 flex flex-col items-center gap-3">
            <div className="w-full max-w-md rounded-xl border border-[#30445F] bg-[#071426]/90 overflow-hidden">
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
                    className={`aspect-square rounded-xl border-2 flex items-center justify-center transition-all duration-150 cursor-pointer shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_4px_10px_rgba(0,0,0,0.45)] ${
                      isRevealed && isBomb
                        ? 'bg-[#EF4444]/30 border-[#EF4444] text-[#EF4444] scale-95'
                        : isRevealed
                        ? 'bg-[#A3F500]/20 border-[#A3F500] text-[#A3F500]'
                        : showAll && isBomb
                        ? 'bg-[#EF4444]/15 border-[#EF4444]/40 text-[#EF4444]/75'
                        : showAll
                        ? 'bg-[#101F33]/75 border-[#30445F] text-[#A3F500]/40'
                        : minesActive
                        ? isTurboMines
                          ? 'bg-gradient-to-b from-[#331824] to-[#1A0D14] hover:from-[#4C1D31] hover:to-[#27101A] border-rose-500/45 hover:border-amber-400 hover:-translate-y-0.5'
                          : 'bg-gradient-to-b from-[#172A42] to-[#101F33] hover:from-[#1E3552] hover:to-[#14243A] border-[#30445F] hover:border-[#A3F500]/70 hover:-translate-y-0.5'
                        : 'bg-[#101F33]/90 border-[#30445F] opacity-75'
                    }`}
                  >
                    {(isRevealed || showAll) &&
                      (isBomb ? (
                        <Bomb className="w-6 h-6 drop-shadow-[0_0_8px_rgba(239,68,68,0.8)]" />
                      ) : (
                        <Gem className="w-6 h-6 drop-shadow-[0_0_10px_rgba(163,245,0,0.75)]" />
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
          <div className="lg:col-span-4 flex flex-col gap-4 rounded-xl bg-[#101F33]/92 border border-[#30445F] p-4">
            <div>
              <label className="text-xs font-bold text-[#AAB6C8]">Bet Amount ({unitLabel})</label>
              <div className="grid grid-cols-4 gap-1.5 mt-2">
                {[20, 50, 100, 500].map((v) => (
                  <button
                    key={v}
                    type="button"
                    disabled={droppingBall.active}
                    onClick={() => setStake(v)}
                    className={`py-2 min-h-[44px] rounded-lg font-mono text-xs font-bold border cursor-pointer ${
                      stake === v
                        ? 'bg-[#A3F500] border-[#A3F500] text-[#071426]'
                        : 'bg-[#071426] border-[#30445F] text-white'
                    }`}
                  >
                    {v}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-[#AAB6C8]">Volatility / Risk</label>
              <div className="grid grid-cols-3 gap-1.5 mt-2">
                {(['low', 'medium', 'high'] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    disabled={droppingBall.active}
                    onClick={() => setPlinkoRisk(r)}
                    className={`py-2 min-h-[44px] rounded-lg text-xs font-bold capitalize border cursor-pointer ${
                      plinkoRisk === r
                        ? 'bg-[#00B8FF] border-[#00B8FF] text-[#071426]'
                        : 'bg-[#071426] border-[#30445F] text-[#AAB6C8]'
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
              className="w-full py-3 min-h-[44px] rounded-xl sb-btn-lime disabled:opacity-60 text-sm font-black cursor-pointer"
            >
              {droppingBall.active ? 'Ball Dropping...' : `Drop Ball · ${unitLabel} ${stake}`}
            </button>

            {plinkoHistory.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {plinkoHistory.map((m, i) => (
                  <span
                    key={i}
                    className={`px-2 py-0.5 rounded font-mono text-[11px] font-bold ${
                      m >= 5
                        ? 'bg-[#FFB020] text-[#071426]'
                        : m >= 1
                        ? 'bg-[#22C55E]/20 text-[#22C55E]'
                        : 'bg-[#14243A] text-[#AAB6C8]'
                    }`}
                  >
                    {m}x
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-8 flex flex-col items-center rounded-xl bg-[#071426]/92 border border-[#30445F] p-3 sm:p-4 overflow-x-auto shadow-[inset_0_0_40px_rgba(0,184,255,0.08)]">
            <canvas
              ref={plinkoCanvasRef}
              width={420}
              height={292}
              className="w-full max-w-md rounded-xl"
            />
          </div>
        </div>
      )}

      {/* ================= MEGA WHEEL UI (HTML5 Winwheel Canvas) ================= */}
      {game.engine === 'wheel' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          <div className="lg:col-span-5 flex flex-col items-center">
            <div className="relative w-full max-w-[300px] rounded-2xl border border-[#30445F] bg-[#071426]/90 p-2 flex items-center justify-center">
              <canvas
                ref={winwheelCanvasRef}
                width={280}
                height={280}
                className="w-full max-w-[280px] aspect-square"
              />
              {wheelResult !== null && !wheelSpinning && (
                <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 px-3.5 py-1 rounded-full bg-[#071426] border border-[#FFB020] font-mono text-sm font-black text-[#FFB020] shadow-lg animate-win-pop">
                  HIT {wheelResult}×
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-7 flex flex-col gap-4">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs text-[#AAB6C8] font-semibold">Chip ({unitLabel}):</span>
              {[20, 50, 100, 500].map((c) => (
                <button
                  key={c}
                  type="button"
                  disabled={wheelSpinning}
                  onClick={() => setWheelChip(c)}
                  className={`px-3 py-1.5 min-h-[44px] rounded-full font-mono text-xs font-black border cursor-pointer ${
                    wheelChip === c
                      ? 'bg-[#A3F500] border-[#A3F500] text-[#071426]'
                      : 'bg-[#071426] border-[#30445F] text-white'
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
                  className="rounded-xl border border-[#30445F] bg-[#101F33] hover:border-[#A3F500] p-3 text-center cursor-pointer"
                >
                  <div className="font-mono text-lg font-black text-[#FFB020]">{w}x</div>
                  <div className="text-[11px] font-mono text-[#A3F500] mt-1">
                    {wheelBets[w] ? `${unitLabel} ${wheelBets[w]}` : 'Tap to bet'}
                  </div>
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={wheelSpinning}
                onClick={() => setWheelBets({})}
                className="px-4 py-2.5 min-h-[44px] rounded-xl bg-[#14243A] border border-[#30445F] text-xs font-bold text-[#AAB6C8] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Clear
              </button>
              <button
                type="button"
                disabled={wheelSpinning || isPaused}
                onClick={() => void spinMegaWheel()}
                className="flex-1 py-2.5 px-6 min-h-[44px] rounded-xl sb-btn-amber disabled:opacity-60 text-sm font-black cursor-pointer"
              >
                {wheelSpinning ? 'Spinning Wheel...' : `Spin Wheel · ${unitLabel} ${totalWheelBet}`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= DICE & LIMBO UI ================= */}
      {(game.engine === 'dice' || game.engine === 'limbo') && (
        <div className="flex flex-col gap-5">
          <div className="rounded-xl bg-[#071426]/92 border border-[#30445F] p-4 sm:p-6 flex flex-col items-center gap-4">
            <div className="w-full max-w-md rounded-xl overflow-hidden bg-[#101F33]/85 border border-[#30445F]">
              <InstantHero3D
                mode={isLimbo ? 'limbo' : 'dice'}
                active={diceRolling}
                accentColor={game.accentColor}
                heightClass="h-44 sm:h-48"
              />
            </div>
            <div className="font-mono text-5xl font-black text-white tabular-nums drop-shadow-[0_4px_18px_rgba(0,184,255,0.35)]">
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
                        ? 'bg-[#00B8FF] border-[#00B8FF] text-[#071426]'
                        : 'bg-[#101F33] border-[#30445F] text-[#AAB6C8]'
                    }`}
                  >
                    Target {t.toFixed(1)}x
                  </button>
                ))}
                <div className="col-span-2 sm:col-span-4 flex items-center justify-between text-xs text-[#AAB6C8] px-1">
                  <span>Custom Target Multiplier:</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min="1.1"
                      max="1000"
                      step="0.1"
                      value={limboTarget}
                      onChange={(e) => setLimboTarget(Math.max(1.1, Number(e.target.value) || 1.1))}
                      className="w-24 px-2 py-1 rounded bg-[#101F33] border border-[#30445F] font-mono text-white text-right"
                    />
                    <span className="font-mono text-[#A3F500]">Win Chance: {limboChance}%</span>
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
                  className="w-full accent-[#A3F500] cursor-pointer"
                />
                <div className="flex items-center justify-between text-xs font-mono">
                  <button
                    type="button"
                    onClick={() => setDiceMode((m) => (m === 'over' ? 'under' : 'over'))}
                    className="px-3 py-1 rounded bg-[#00B8FF]/20 border border-[#00B8FF]/50 text-[#00B8FF] font-bold cursor-pointer"
                  >
                    {diceMode === 'over' ? `Roll Over ${diceTarget}` : `Roll Under ${diceTarget}`}
                  </button>
                  <span className="text-[#AAB6C8]">Chance: {diceWinChance}%</span>
                  <span className="text-[#A3F500] font-bold">Multiplier: {diceMultiplier}x</span>
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-xs text-[#AAB6C8] font-semibold mr-1">Bet ({unitLabel}):</span>
              {[10, 50, 100, 500, 1000].map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setStake(v)}
                  className={`px-3 py-1.5 min-h-[44px] rounded-lg font-mono text-xs font-bold border cursor-pointer ${
                    stake === v
                      ? 'bg-[#A3F500] border-[#A3F500] text-[#071426]'
                      : 'bg-[#071426] border-[#30445F] text-white'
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
              className="px-8 py-2.5 min-h-[44px] rounded-xl sb-btn-lime disabled:opacity-50 text-sm font-black inline-flex items-center gap-2 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              {isLimbo ? `Strike · ${unitLabel} ${stake}` : `Roll Dice · ${unitLabel} ${stake}`}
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
