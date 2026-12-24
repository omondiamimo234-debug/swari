import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Sparkles, Shuffle, Trash2, Play, Volume2, VolumeX, ShieldCheck } from 'lucide-react';
import { CasinoGame, CasinoWalletMode } from '../../types/sportsbook';
import { casinoAudio, isCasinoMuted, setCasinoMuted } from '../../utils/casinoAudio';
import {
  logRealCasinoHistory,
  playAuthoritativeCasinoRound,
  requestCasinoOutcome,
} from '../../utils/casinoControlClient';

// Paytable ported from charliegdev/keno-server (MIT) + 1-4 spot support
const KENO_PAYTABLE: Record<number, number[]> = {
  1: [0, 3.6],
  2: [0, 1.2, 5.5],
  3: [0, 0, 2.6, 22],
  4: [0, 0, 1.6, 6, 45],
  5: [0, 0, 1, 2, 15, 75],
  6: [0, 0, 0, 2, 6, 77, 150],
  7: [0, 0, 0, 1, 3, 14, 300, 1000],
  8: [0, 0, 0, 1, 2, 5, 77, 200, 1000],
  9: [0, 0, 0, 0, 1, 6, 50, 166, 500, 1000],
  10: [0, 0, 0, 0, 1, 5, 10, 90, 275, 500, 1000],
};

interface KenoArenaProps {
  game: CasinoGame;
  walletMode: CasinoWalletMode;
  balance: number;
  isLoggedIn: boolean;
  isPaused?: boolean;
  onWalletDelta: (delta: number, label: string) => boolean;
  onOpenWallet: () => void;
  onLogin: () => void;
}

export const KenoArena: React.FC<KenoArenaProps> = ({
  game,
  walletMode,
  balance,
  isLoggedIn,
  isPaused = false,
  onWalletDelta,
  onOpenWallet,
  onLogin,
}) => {
  const [selectedSpots, setSelectedSpots] = useState<number[]>([7, 14, 21, 35, 42, 58, 72]);
  const [drawnBalls, setDrawnBalls] = useState<number[]>([]);
  const [revealedCount, setRevealedCount] = useState<number>(0);
  const [stake, setStake] = useState<number>(Math.max(game.minBet, 50));
  const [drawing, setDrawing] = useState<boolean>(false);
  const [muted, setMuted] = useState<boolean>(() => isCasinoMuted());
  const [proofHash, setProofHash] = useState<string>('');
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err' | 'info'; text: string } | null>(
    null
  );

  const timersRef = useRef<number[]>([]);
  const submitLockRef = useRef(false);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((t) => window.clearTimeout(t));
      timersRef.current = [];
    };
  }, [game.id]);

  const visibleDrawn = useMemo(() => drawnBalls.slice(0, revealedCount), [drawnBalls, revealedCount]);
  const visibleSet = useMemo(() => new Set(visibleDrawn), [visibleDrawn]);
  const selectedSet = useMemo(() => new Set(selectedSpots), [selectedSpots]);

  const payRow = useMemo(() => KENO_PAYTABLE[selectedSpots.length] || [], [selectedSpots.length]);
  const matchedSoFar = useMemo(
    () => selectedSpots.filter((n) => visibleSet.has(n)).length,
    [selectedSpots, visibleSet]
  );

  const toggleSpot = (n: number) => {
    if (drawing) return;
    casinoAudio.click();
    setSelectedSpots((prev) => {
      if (prev.includes(n)) return prev.filter((x) => x !== n);
      if (prev.length >= 10) {
        setStatusMsg({ type: 'info', text: 'Maximum 10 Keno spots can be selected per ticket.' });
        return prev;
      }
      return [...prev, n].sort((a, b) => a - b);
    });
  };

  const quickPick = (count = 7) => {
    if (drawing) return;
    casinoAudio.chip();
    const picks: number[] = [];
    while (picks.length < count) {
      const n = Math.floor(Math.random() * 80) + 1;
      if (!picks.includes(n)) picks.push(n);
    }
    setSelectedSpots(picks.sort((a, b) => a - b));
    setDrawnBalls([]);
    setRevealedCount(0);
    setStatusMsg(null);
  };

  const playKeno = async () => {
    if (drawing || submitLockRef.current) return;
    if (isPaused) {
      setStatusMsg({ type: 'err', text: `${game.title} is currently disabled by Admin.` });
      return;
    }
    if (selectedSpots.length < 1 || selectedSpots.length > 10) {
      setStatusMsg({ type: 'info', text: 'Select 1 to 10 lucky numbers before drawing.' });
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
            ? 'Insufficient Demo Chips. Tap Refill Demo Chips in the toolbar.'
            : `Insufficient balance (KSh ${balance.toLocaleString()}). Deposit via M-Pesa.`,
      });
      return;
    }

    submitLockRef.current = true;
    setDrawing(true);
    setStatusMsg(null);
    setDrawnBalls([]);
    setRevealedCount(0);

    let drawn: number[] = [];
    let finalPayout = 0;
    let finalMult = 0;
    let rngHash = '';

    if (walletMode === 'demo') {
      const res = await playAuthoritativeCasinoRound<{
        outcome?: { drawn?: number[] };
        payout?: number;
        multiplier?: number;
        rngProofHash?: string;
      }>({
        gameId: game.id,
        stake,
        walletMode: 'demo',
        betParams: { spots: selectedSpots },
      });
      submitLockRef.current = false;
      if (!res.ok) {
        setDrawing(false);
        setStatusMsg({ type: 'err', text: res.error || 'Could not draw Keno balls.' });
        return;
      }
      drawn = Array.isArray(res.outcome?.drawn) ? res.outcome!.drawn : [];
      finalPayout = Number(res.payout || 0);
      finalMult = Number(res.multiplier || 0);
      rngHash = String(res.rngProofHash || '');
    } else {
      const srv = await requestCasinoOutcome(game.id, { stake, spots: selectedSpots });
      submitLockRef.current = false;
      if (!srv.ok) {
        setDrawing(false);
        setStatusMsg({ type: 'err', text: srv.error || 'Server RNG unavailable.' });
        return;
      }
      if (!onWalletDelta(-stake, `${game.title} Ticket`)) {
        setDrawing(false);
        setStatusMsg({ type: 'err', text: 'Insufficient Real KES balance.' });
        return;
      }
      drawn = Array.isArray(srv.outcome?.drawn) ? (srv.outcome!.drawn as number[]) : [];
      const hits = selectedSpots.filter((s) => drawn.includes(s)).length;
      finalMult = Math.min(
        srv.maxMultiplierCap || 1000,
        Number((KENO_PAYTABLE[selectedSpots.length] || [])[hits] || 0)
      );
      finalPayout = Math.round(stake * finalMult * 100) / 100;
    }

    setDrawnBalls(drawn);
    if (rngHash) setProofHash(rngHash);

    timersRef.current.forEach((t) => window.clearTimeout(t));
    timersRef.current = [];

    for (let i = 1; i <= drawn.length; i += 1) {
      const tid = window.setTimeout(() => {
        setRevealedCount(i);
        const ball = drawn[i - 1];
        if (selectedSet.has(ball)) {
          casinoAudio.gemSafe(i);
        } else {
          casinoAudio.spinTick();
        }
        if (i === drawn.length) {
          setDrawing(false);
          const hitCount = selectedSpots.filter((s) => drawn.includes(s)).length;
          if (finalPayout > 0) {
            if (walletMode === 'real') {
              onWalletDelta(finalPayout, `${game.title} ${hitCount}/${selectedSpots.length} (${finalMult}x)`);
              void logRealCasinoHistory({
                gameId: game.id,
                gameTitle: game.title,
                engine: 'keno',
                stake,
                payout: finalPayout,
                multiplier: finalMult,
                outcomeSummary: `Matched ${hitCount}/${selectedSpots.length} numbers (${finalMult}x)`,
                rngProofHash: rngHash || 'server-rng',
              });
            }
            casinoAudio.win(finalMult >= 10);
            setStatusMsg({
              type: 'ok',
              text: `Matched ${hitCount}/${selectedSpots.length} numbers (${finalMult}x) · Won ${
                walletMode === 'demo' ? `${finalPayout.toLocaleString()} DEMO` : `KSh ${finalPayout.toLocaleString()}`
              }!`,
            });
          } else {
            if (walletMode === 'real') {
              void logRealCasinoHistory({
                gameId: game.id,
                gameTitle: game.title,
                engine: 'keno',
                stake,
                payout: 0,
                multiplier: 0,
                outcomeSummary: `Matched ${hitCount}/${selectedSpots.length} numbers (0x)`,
                rngProofHash: rngHash || 'server-rng',
              });
            }
            casinoAudio.lose();
            setStatusMsg({
              type: 'info',
              text: `Matched ${hitCount}/${selectedSpots.length}. Draw again or adjust numbers!`,
            });
          }
        }
      }, i * 55);
      timersRef.current.push(tid);
    }
  };

  const toggleMute = () => {
    const next = !muted;
    setCasinoMuted(next);
    setMuted(next);
  };

  const isClubVip = game.id === 'club-keno-vip';

  return (
    <div
      className={`rounded-2xl border p-4 sm:p-6 shadow-2xl flex flex-col gap-5 ${
        isClubVip
          ? 'border-amber-400/40 bg-gradient-to-br from-[#064E3B] via-[#04231A] to-[#06120E]'
          : 'border-sky-400/40 bg-gradient-to-br from-[#0C4A6E] via-[#071426] to-[#101F33]'
      }`}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2.5">
          <Sparkles className={`w-5 h-5 ${isClubVip ? 'text-amber-300' : 'text-[#00B8FF]'}`} />
          <div>
            <h2 className="text-lg sm:text-xl font-black text-white leading-none">{game.title}</h2>
            <p className="text-xs text-slate-300 mt-1">
              20 balls drawn from 1–80 · Pick 1–10 spots · Instant CSPRNG Payouts
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {proofHash && (
            <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-mono text-[#22C55E]">
              <ShieldCheck className="w-3.5 h-3.5" /> RNG #{proofHash.slice(0, 8)}
            </span>
          )}
          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? 'Unmute sounds' : 'Mute sounds'}
            className="min-w-[44px] min-h-[44px] rounded-xl bg-black/40 border border-white/15 text-white flex items-center justify-center cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Main Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Controls */}
        <div className="lg:col-span-4 rounded-xl bg-[#101F33] border border-[#30445F] p-4 flex flex-col gap-4">
          <div>
            <div className="text-xs font-bold text-[#AAB6C8] mb-2">
              Stake ({walletMode === 'demo' ? 'DEMO Chips' : 'KSh'})
            </div>
            <div className="grid grid-cols-4 gap-2">
              {[10, 50, 100, 500].map((v) => (
                <button
                  key={v}
                  type="button"
                  disabled={drawing}
                  onClick={() => setStake(v)}
                  className={`min-h-[44px] rounded-lg font-mono text-xs font-black border cursor-pointer disabled:opacity-50 ${
                    stake === v
                      ? 'bg-[#A3F500] border-[#A3F500] text-[#071426]'
                      : 'bg-[#071426] border-[#30445F] text-white hover:border-[#A3F500]/50'
                  }`}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={drawing}
              onClick={() => quickPick(7)}
              className="min-h-[44px] rounded-xl bg-[#14243A] hover:bg-[#1A2F4A] border border-[#30445F] text-xs font-bold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Shuffle className="w-3.5 h-3.5 text-[#00B8FF]" />
              Quick Pick (7)
            </button>
            <button
              type="button"
              disabled={drawing}
              onClick={() => {
                setSelectedSpots([]);
                setDrawnBalls([]);
                setRevealedCount(0);
                setStatusMsg(null);
              }}
              className="min-h-[44px] rounded-xl bg-[#14243A] hover:bg-[#1A2F4A] border border-[#30445F] text-xs font-bold text-[#AAB6C8] inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear Board
            </button>
          </div>

          {/* Payout Scale */}
          <div className="rounded-xl bg-[#071426] border border-[#30445F] p-3">
            <div className="flex items-center justify-between text-[11px] text-[#AAB6C8] mb-2">
              <span>Paytable ({selectedSpots.length} picks)</span>
              <span className="font-mono font-bold text-[#A3F500]">
                Hits: {matchedSoFar}/{selectedSpots.length}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {payRow.map((mult, hits) =>
                mult > 0 ? (
                  <div
                    key={hits}
                    className={`px-2 py-1 rounded text-[11px] font-mono font-bold border ${
                      matchedSoFar === hits && visibleDrawn.length > 0
                        ? 'bg-[#A3F500] text-[#071426] border-[#A3F500]'
                        : 'bg-[#101F33] text-[#AAB6C8] border-[#30445F]'
                    }`}
                  >
                    {hits}× → {mult}x
                  </div>
                ) : null
              )}
            </div>
          </div>

          <button
            type="button"
            disabled={drawing || isPaused || selectedSpots.length === 0}
            onClick={() => void playKeno()}
            className="min-h-[48px] w-full rounded-xl sb-btn-lime text-sm font-black inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <Play className="w-4 h-4 fill-current" />
            {drawing
              ? `Drawing (${revealedCount}/20)...`
              : `Bet ${stake} · Draw 20 Balls`}
          </button>
        </div>

        {/* Live Glass Ball Chute + 80-Number Grid */}
        <div
          className={`lg:col-span-8 rounded-2xl border-[6px] p-3 sm:p-4 flex flex-col gap-3 shadow-inner ${
            isClubVip
              ? 'border-[#5C3A21] bg-[radial-gradient(ellipse_at_center,#064E3B_0%,#032B20_75%,#021A14_100%)]'
              : 'border-[#30445F] bg-[#071426]'
          }`}
        >
          {/* Animated Glass Lottery Ball Chute */}
          <div className="rounded-xl border border-white/15 bg-black/45 px-3 py-2 flex items-center gap-2 overflow-x-auto no-scrollbar min-h-[52px]">
            <span className="text-[10px] font-mono uppercase tracking-wider text-amber-200/80 shrink-0">
              Ball Chute ({visibleDrawn.length}/20):
            </span>
            {visibleDrawn.length === 0 ? (
              <span className="text-[11px] text-slate-400">
                Select lucky spots below and tap Draw 20 Balls
              </span>
            ) : (
              visibleDrawn.map((ball, idx) => {
                const isHitBall = selectedSet.has(ball);
                return (
                  <span
                    key={`${ball}-${idx}`}
                    className={`w-8 h-8 rounded-full shrink-0 font-mono text-xs font-black flex items-center justify-center shadow-lg border animate-chip-place ${
                      isHitBall
                        ? 'border-lime-200 bg-[radial-gradient(circle_at_30%_30%,#ECFCCB,#A3F500_45%,#3F6212)] text-[#071426]'
                        : 'border-amber-100 bg-[radial-gradient(circle_at_30%_30%,#FFFFFF,#FDE68A_45%,#B45309)] text-slate-950'
                    }`}
                  >
                    {ball}
                  </span>
                );
              })
            )}
          </div>

          <div className="grid grid-cols-8 sm:grid-cols-10 gap-1.5 sm:gap-2">
            {Array.from({ length: 80 }, (_, idx) => {
              const num = idx + 1;
              const isSelected = selectedSet.has(num);
              const isDrawn = visibleSet.has(num);
              const isHit = isSelected && isDrawn;
              return (
                <button
                  key={num}
                  type="button"
                  disabled={drawing}
                  onClick={() => toggleSpot(num)}
                  className={`min-h-[40px] sm:min-h-[44px] rounded-lg font-mono text-xs sm:text-sm font-extrabold border transition-transform active:scale-95 cursor-pointer ${
                    isHit
                      ? 'bg-[#A3F500] border-[#A3F500] text-[#071426] shadow-[0_0_14px_rgba(163,245,0,0.6)] scale-105'
                      : isDrawn
                      ? 'bg-[#FFB020]/30 border-[#FFB020] text-[#FEF08A]'
                      : isSelected
                      ? 'bg-[#00B8FF] border-[#00B8FF] text-[#071426]'
                      : 'bg-black/40 border-white/15 text-slate-200 hover:border-[#00B8FF]/60 hover:text-white'
                  }`}
                >
                  {num}
                </button>
              );
            })}
          </div>

          {statusMsg && (
            <div
              className={`rounded-xl px-4 py-2.5 text-xs font-bold flex items-center justify-between gap-2 ${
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
        </div>
      </div>
    </div>
  );
};
