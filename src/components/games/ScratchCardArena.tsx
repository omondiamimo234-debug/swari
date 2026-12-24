import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Crown,
  Diamond,
  Eye,
  Flame,
  Gem,
  ShieldCheck,
  Sparkles,
  Ticket,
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

interface ScratchCell {
  id: string;
  label: string;
  mult: number;
}

interface ScratchCardArenaProps {
  game: CasinoGame;
  walletMode: CasinoWalletMode;
  balance: number;
  isLoggedIn: boolean;
  isPaused?: boolean;
  onWalletDelta: (delta: number, label: string) => boolean;
  onOpenWallet: () => void;
  onLogin: () => void;
}

const DEFAULT_PREVIEW_CELLS: ScratchCell[] = [
  { id: 'crown', label: 'Royal Crown', mult: 100 },
  { id: 'diamond', label: 'Safari Diamond', mult: 25 },
  { id: 'seven', label: 'Golden 777', mult: 10 },
  { id: 'coin', label: 'Gold Coin', mult: 5 },
  { id: 'crown', label: 'Royal Crown', mult: 100 },
  { id: 'cherry', label: 'Lucky Cherry', mult: 2 },
  { id: 'star', label: 'Emerald Star', mult: 1.5 },
  { id: 'diamond', label: 'Safari Diamond', mult: 25 },
  { id: 'crown', label: 'Royal Crown', mult: 100 },
];

const renderScratchSymbolIcon = (id: string) => {
  switch (id) {
    case 'crown':
      return <Crown className="w-7 h-7 sm:w-8 sm:h-8 text-[#FFB020]" />;
    case 'diamond':
      return <Diamond className="w-7 h-7 sm:w-8 sm:h-8 text-[#00B8FF]" />;
    case 'seven':
      return <span className="font-mono text-2xl font-black text-[#A3F500]">777</span>;
    case 'coin':
      return <Gem className="w-7 h-7 sm:w-8 sm:h-8 text-[#FACC15]" />;
    case 'cherry':
      return <Flame className="w-7 h-7 sm:w-8 sm:h-8 text-[#FB7185]" />;
    default:
      return <Sparkles className="w-7 h-7 sm:w-8 sm:h-8 text-[#22C55E]" />;
  }
};

// ScratchCard canvas foil mechanic ported from sebastianwachter/ScratchCard (MIT)
export const ScratchCardArena: React.FC<ScratchCardArenaProps> = ({
  game,
  walletMode,
  balance,
  isLoggedIn,
  isPaused = false,
  onWalletDelta,
  onOpenWallet,
  onLogin,
}) => {
  const [stake, setStake] = useState<number>(Math.max(game.minBet, 50));
  const [cardPurchased, setCardPurchased] = useState<boolean>(false);
  const [revealed, setRevealed] = useState<boolean>(true);
  const [cells, setCells] = useState<ScratchCell[]>(DEFAULT_PREVIEW_CELLS);
  const [winningSym, setWinningSym] = useState<ScratchCell | null>(null);
  const [pendingSettlement, setPendingSettlement] = useState<{
    payout: number;
    mult: number;
    proof: string;
    mode: CasinoWalletMode;
  } | null>(null);
  const [scratchPct, setScratchPct] = useState<number>(0);
  const [muted, setMuted] = useState<boolean>(() => isCasinoMuted());
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err' | 'info'; text: string } | null>(
    null
  );

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pressingRef = useRef(false);
  const lastPtRef = useRef<{ x: number; y: number } | null>(null);
  const lockRef = useRef(false);

  const isRoyalCrown = game.id === 'royal-crown-scratch';

  const paintFoilOverlay = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.globalCompositeOperation = 'source-over';
    const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    if (isRoyalCrown) {
      grad.addColorStop(0, '#B45309');
      grad.addColorStop(0.32, '#FDE047');
      grad.addColorStop(0.62, '#D97706');
      grad.addColorStop(1, '#FACC15');
    } else {
      grad.addColorStop(0, '#047857');
      grad.addColorStop(0.32, '#E2E8F0');
      grad.addColorStop(0.65, '#94A3B8');
      grad.addColorStop(1, '#10B981');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle metallic cross-hatch sheen
    ctx.strokeStyle = isRoyalCrown ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.24)';
    ctx.lineWidth = 2;
    for (let x = -canvas.height; x < canvas.width + canvas.height; x += 24) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + canvas.height, canvas.height);
      ctx.stroke();
    }

    ctx.fillStyle = isRoyalCrown ? '#451A03' : '#062018';
    ctx.font = '900 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      isRoyalCrown ? 'ROYAL 24K GOLD FOIL · SCRATCH HERE' : 'SAFARI PLATINUM FOIL · SCRATCH HERE',
      canvas.width / 2,
      canvas.height / 2 - 6
    );
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillText('MATCH 3 SYMBOLS TO WIN UP TO 100×', canvas.width / 2, canvas.height / 2 + 20);
  }, [isRoyalCrown]);

  const finalizeReveal = useCallback(() => {
    if (revealed || !cardPurchased) return;
    setRevealed(true);
    setCardPurchased(false);
    setScratchPct(100);

    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }

    if (pendingSettlement) {
      const { payout, mult, mode, proof } = pendingSettlement;
      setPendingSettlement(null);
      if (payout > 0) {
        if (mode === 'real') {
          onWalletDelta(payout, `${game.title} (${mult}x)`);
          void logRealCasinoHistory({
            gameId: game.id,
            gameTitle: game.title,
            engine: 'scratch',
            stake,
            payout,
            multiplier: mult,
            outcomeSummary: `Matched 3× ${winningSym?.label || 'Prize'} (${mult}x)`,
            rngProofHash: proof,
          });
        }
        casinoAudio.win(mult >= 10);
        setStatusMsg({
          type: 'ok',
          text: `Matched 3× ${winningSym?.label || 'Symbol'} (${mult}x) · Won ${
            mode === 'demo' ? `${payout.toLocaleString()} DEMO` : `KSh ${payout.toLocaleString()}`
          }!`,
        });
      } else {
        if (mode === 'real') {
          void logRealCasinoHistory({
            gameId: game.id,
            gameTitle: game.title,
            engine: 'scratch',
            stake,
            payout: 0,
            multiplier: 0,
            outcomeSummary: 'No 3-of-a-kind match',
            rngProofHash: proof,
          });
        }
        casinoAudio.lose();
        setStatusMsg({
          type: 'info',
          text: 'No 3 matching symbols on this card. Buy another card to scratch!',
        });
      }
    }
  }, [revealed, cardPurchased, pendingSettlement, onWalletDelta, game.id, game.title, stake, winningSym]);

  const computeClearedRatio = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return 0;
    const ctx = canvas.getContext('2d');
    if (!ctx) return 0;
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let cleared = 0;
    let sampled = 0;
    for (let i = 3; i < data.length; i += 64) {
      sampled += 1;
      if (data[i] === 0) cleared += 1;
    }
    return sampled > 0 ? Math.round((cleared / sampled) * 100) : 0;
  }, []);

  const scratchAt = useCallback(
    (clientX: number, clientY: number, isMove: boolean) => {
      if (!cardPurchased || revealed) return;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const rect = canvas.getBoundingClientRect();
      const x = ((clientX - rect.left) / rect.width) * canvas.width;
      const y = ((clientY - rect.top) / rect.height) * canvas.height;

      ctx.globalCompositeOperation = 'destination-out';
      ctx.lineWidth = 44;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      if (isMove && lastPtRef.current) {
        ctx.moveTo(lastPtRef.current.x, lastPtRef.current.y);
        ctx.lineTo(x, y);
      } else {
        ctx.arc(x, y, 22, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.stroke();
      lastPtRef.current = { x, y };

      const pct = computeClearedRatio();
      setScratchPct(pct);
      if (pct >= 52) {
        finalizeReveal();
      }
    },
    [cardPurchased, revealed, computeClearedRatio, finalizeReveal]
  );

  useEffect(() => {
    if (cardPurchased && !revealed) {
      paintFoilOverlay();
    }
  }, [cardPurchased, revealed, paintFoilOverlay]);

  const buyScratchCard = async () => {
    if (lockRef.current || (cardPurchased && !revealed)) return;
    if (isPaused) {
      setStatusMsg({ type: 'err', text: `${game.title} is currently disabled by Admin.` });
      return;
    }
    if (walletMode === 'real' && !isLoggedIn) {
      setStatusMsg({ type: 'err', text: 'Sign in with M-Pesa wallet or switch to Demo Chips.' });
      onLogin();
      return;
    }
    if (balance < stake) {
      setStatusMsg({
        type: 'err',
        text:
          walletMode === 'demo'
            ? 'Insufficient Demo Chips. Tap Refill Demo Chips.'
            : `Insufficient balance (KSh ${balance.toLocaleString()}).`,
      });
      return;
    }

    lockRef.current = true;
    setStatusMsg(null);

    if (walletMode === 'demo') {
      const res = await playAuthoritativeCasinoRound<{
        outcome?: { cells?: ScratchCell[]; winningSymbol?: ScratchCell | null };
        payout?: number;
        multiplier?: number;
        rngProofHash?: string;
      }>({
        gameId: game.id,
        stake,
        walletMode: 'demo',
      });
      lockRef.current = false;
      if (!res.ok) {
        setStatusMsg({ type: 'err', text: res.error || 'Could not issue scratch card.' });
        return;
      }
      setCells((res.outcome?.cells as ScratchCell[]) || DEFAULT_PREVIEW_CELLS);
      setWinningSym(res.outcome?.winningSymbol || null);
      setPendingSettlement({
        payout: Number(res.payout || 0),
        mult: Number(res.multiplier || 0),
        proof: String(res.rngProofHash || ''),
        mode: 'demo',
      });
    } else {
      const srv = await requestCasinoOutcome(game.id, { stake });
      lockRef.current = false;
      if (!srv.ok) {
        setStatusMsg({ type: 'err', text: srv.error || 'Server RNG unavailable.' });
        return;
      }
      if (!onWalletDelta(-stake, `${game.title} Card`)) {
        setStatusMsg({ type: 'err', text: 'Insufficient Real KES balance.' });
        return;
      }
      const winSym = (srv.outcome?.winningSymbol as ScratchCell | null) || null;
      const mult = winSym ? Math.min(srv.maxMultiplierCap || 100, Number(winSym.mult || 0)) : 0;
      const payout = Math.round(stake * mult * 100) / 100;
      setCells((srv.outcome?.cells as ScratchCell[]) || DEFAULT_PREVIEW_CELLS);
      setWinningSym(winSym);
      setPendingSettlement({ payout, mult, proof: 'server-rng', mode: 'real' });
    }

    casinoAudio.click();
    setScratchPct(0);
    setRevealed(false);
    setCardPurchased(true);
  };

  return (
    <div
      className={`rounded-2xl border p-4 sm:p-6 shadow-2xl flex flex-col gap-5 ${
        isRoyalCrown
          ? 'border-amber-400/45 bg-gradient-to-br from-[#451A03] via-[#1C0F07] to-[#090D16]'
          : 'border-emerald-400/40 bg-gradient-to-br from-[#064E3B] via-[#071D17] to-[#06120F]'
      }`}
    >
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2.5">
          <Ticket className={`w-5 h-5 ${isRoyalCrown ? 'text-amber-300' : 'text-[#A3F500]'}`} />
          <div>
            <h2 className="text-lg sm:text-xl font-black text-white leading-none">{game.title}</h2>
            <p className="text-xs text-slate-300 mt-1">
              Touch or drag across the {isRoyalCrown ? '24K gold' : 'emerald platinum'} foil · Match any 3 symbols for Instant Wins
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            const next = !muted;
            setCasinoMuted(next);
            setMuted(next);
          }}
          aria-label={muted ? 'Unmute sounds' : 'Mute sounds'}
          className="min-w-[44px] min-h-[44px] rounded-xl bg-[#101F33] border border-[#30445F] text-white flex items-center justify-center cursor-pointer"
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
        <div className="lg:col-span-4 rounded-xl bg-[#101F33] border border-[#30445F] p-4 flex flex-col gap-4">
          <div>
            <div className="text-xs font-bold text-[#AAB6C8] mb-2">
              Card Price ({walletMode === 'demo' ? 'DEMO' : 'KSh'})
            </div>
            <div className="grid grid-cols-4 gap-2">
              {[20, 50, 100, 500].map((v) => (
                <button
                  key={v}
                  type="button"
                  disabled={cardPurchased && !revealed}
                  onClick={() => setStake(v)}
                  className={`min-h-[44px] rounded-lg font-mono text-xs font-black border cursor-pointer disabled:opacity-50 ${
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

          <div className="rounded-xl bg-[#071426] border border-[#30445F] p-3 text-xs flex flex-col gap-1.5">
            <div className="font-bold text-[#FFB020]">3-of-a-Kind Prize Tiers</div>
            <div className="grid grid-cols-2 gap-1 text-[11px] font-mono text-[#AAB6C8]">
              <span>Crown: 100×</span>
              <span>Diamond: 25×</span>
              <span>777: 10×</span>
              <span>Coin: 5×</span>
              <span>Cherry: 2×</span>
              <span>Star: 1.5×</span>
            </div>
          </div>

          {!revealed && cardPurchased ? (
            <button
              type="button"
              onClick={finalizeReveal}
              className="min-h-[48px] w-full rounded-xl sb-btn-amber text-sm font-black inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Eye className="w-4 h-4" />
              Quick Reveal ({scratchPct}% scratched)
            </button>
          ) : (
            <button
              type="button"
              disabled={isPaused}
              onClick={() => void buyScratchCard()}
              className="min-h-[48px] w-full rounded-xl sb-btn-lime text-sm font-black inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Ticket className="w-4 h-4" />
              Buy New Card · {stake}
            </button>
          )}
        </div>

        {/* 3x3 Prize Grid + HTML5 Canvas Foil */}
        <div className="lg:col-span-8 flex flex-col gap-3 items-center">
          <div className="relative w-full max-w-lg rounded-2xl border-2 border-[#FFB020]/50 bg-[#071426] p-3 sm:p-4 overflow-hidden select-none">
            <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
              {cells.map((cell, idx) => {
                const isWinnerCell = revealed && winningSym?.id === cell.id;
                return (
                  <div
                    key={idx}
                    className={`rounded-xl p-3 flex flex-col items-center justify-center min-h-[82px] sm:min-h-[96px] border ${
                      isWinnerCell
                        ? 'bg-[#A3F500]/15 border-[#A3F500] shadow-[0_0_15px_rgba(163,245,0,0.3)]'
                        : 'bg-[#101F33] border-[#30445F]'
                    }`}
                  >
                    {renderScratchSymbolIcon(cell.id)}
                    <span className="mt-1 font-mono text-xs font-black text-white">
                      {cell.mult}×
                    </span>
                  </div>
                );
              })}
            </div>

            {cardPurchased && !revealed && (
              <canvas
                ref={canvasRef}
                width={520}
                height={330}
                onMouseDown={(e) => {
                  pressingRef.current = true;
                  scratchAt(e.clientX, e.clientY, false);
                }}
                onMouseMove={(e) => {
                  if (pressingRef.current) scratchAt(e.clientX, e.clientY, true);
                }}
                onMouseUp={() => {
                  pressingRef.current = false;
                  lastPtRef.current = null;
                }}
                onMouseLeave={() => {
                  pressingRef.current = false;
                  lastPtRef.current = null;
                }}
                onTouchStart={(e) => {
                  const t = e.touches[0];
                  if (!t) return;
                  pressingRef.current = true;
                  scratchAt(t.clientX, t.clientY, false);
                }}
                onTouchMove={(e) => {
                  const t = e.touches[0];
                  if (!t || !pressingRef.current) return;
                  scratchAt(t.clientX, t.clientY, true);
                }}
                onTouchEnd={() => {
                  pressingRef.current = false;
                  lastPtRef.current = null;
                }}
                className="absolute inset-0 w-full h-full touch-none cursor-crosshair rounded-2xl"
              />
            )}
          </div>

          {statusMsg && (
            <div
              className={`w-full max-w-lg rounded-xl px-4 py-2.5 text-xs font-bold flex items-center justify-between gap-2 ${
                statusMsg.type === 'ok'
                  ? 'bg-[#22C55E]/20 border border-[#22C55E]/40 text-white'
                  : statusMsg.type === 'err'
                  ? 'bg-[#EF4444]/20 border border-[#EF4444]/40 text-white'
                  : 'bg-[#101F33] border border-[#30445F] text-[#AAB6C8]'
              }`}
            >
              <span>{statusMsg.text}</span>
              {statusMsg.type === 'err' && walletMode === 'real' && (
                <button
                  type="button"
                  onClick={onOpenWallet}
                  className="px-3 py-1 rounded-lg bg-[#A3F500] text-[#071426] font-extrabold text-[11px] cursor-pointer"
                >
                  Deposit
                </button>
              )}
            </div>
          )}

          <div className="text-[11px] text-[#64748B] flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#22C55E]" />
            <span>Every ticket grid is cryptographically generated server-side before scratching.</span>
          </div>
        </div>
      </div>
    </div>
  );
};
