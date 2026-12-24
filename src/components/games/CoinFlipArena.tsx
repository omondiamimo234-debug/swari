import React, { useEffect, useRef, useState } from 'react';
import { Coins, Play, ShieldCheck, Volume2, VolumeX } from 'lucide-react';
import { CasinoGame, CasinoWalletMode } from '../../types/sportsbook';
import { casinoAudio, isCasinoMuted, setCasinoMuted } from '../../utils/casinoAudio';
import { playAuthoritativeCasinoRound } from '../../utils/casinoControlClient';

interface CoinFlipArenaProps {
  game: CasinoGame;
  customImageUrl?: string;
  walletMode: CasinoWalletMode;
  balance: number;
  isLoggedIn: boolean;
  isPaused?: boolean;
  onWalletDelta: (delta: number, label: string) => boolean;
  onOpenWallet: () => void;
  onLogin: () => void;
}

export const CoinFlipArena: React.FC<CoinFlipArenaProps> = ({
  game,
  customImageUrl,
  walletMode,
  balance,
  isLoggedIn,
  isPaused = false,
  onWalletDelta,
  onOpenWallet,
  onLogin,
}) => {
  const unitLabel = walletMode === 'demo' ? 'DEMO' : 'KSh';
  const stageBg = (customImageUrl || '').trim() || game.imageUrl;

  const [stake, setStake] = useState<number>(Math.max(game.minBet, 50));
  const [choice, setChoice] = useState<'heads' | 'tails'>('heads');
  const [flipping, setFlipping] = useState(false);
  const [coinRotation, setCoinRotation] = useState(0);
  const [landedSide, setLandedSide] = useState<'heads' | 'tails'>('heads');
  const [streak, setStreak] = useState(0);
  const [proofHash, setProofHash] = useState<string | null>(null);
  const [historyDots, setHistoryDots] = useState<Array<{ side: 'heads' | 'tails'; won: boolean }>>([]);
  const [muted, setMuted] = useState<boolean>(() => isCasinoMuted());
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err' | 'info'; text: string } | null>(null);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((t) => window.clearTimeout(t));
    };
  }, []);

  const triggerFlip = async () => {
    if (flipping) return;
    if (isPaused) {
      setStatusMsg({ type: 'err', text: `${game.title} is currently disabled by Admin.` });
      return;
    }
    if (walletMode === 'real' && !isLoggedIn) {
      setStatusMsg({ type: 'err', text: 'Sign in and deposit via M-Pesa to play real KES Coin Flip.' });
      onLogin();
      return;
    }
    if (balance < stake || balance <= 0) {
      setStatusMsg({
        type: 'err',
        text:
          walletMode === 'demo'
            ? `Insufficient Demo Chips (${balance.toLocaleString()} DEMO). Tap Refill Demo Chips.`
            : `Balance KSh ${balance.toLocaleString('en-KE')} is below stake KSh ${stake}.`,
      });
      return;
    }

    if (walletMode === 'real') {
      const debited = onWalletDelta(-stake, `${game.title} Bet (${choice.toUpperCase()})`);
      if (!debited) {
        setStatusMsg({ type: 'err', text: 'Insufficient wallet balance.' });
        return;
      }
    }

    casinoAudio.click();
    setFlipping(true);
    setStatusMsg(null);

    const res = await playAuthoritativeCasinoRound<{
      payout?: number;
      multiplier?: number;
      rngProofHash?: string;
      outcome?: { side?: 'heads' | 'tails' };
    }>({
      gameId: game.id,
      stake,
      walletMode,
      betParams: { choice },
    });

    if (!res.ok) {
      setFlipping(false);
      if (walletMode === 'real') {
        onWalletDelta(stake, `${game.title} Refund`);
      }
      setStatusMsg({ type: 'err', text: res.error || 'Could not execute coin flip.' });
      return;
    }

    const side: 'heads' | 'tails' = res.outcome?.side === 'tails' ? 'tails' : 'heads';
    const payout = Number(res.payout || 0);
    const won = payout > 0;
    const baseSpins = 1440;
    const targetMod = side === 'heads' ? 0 : 180;
    setCoinRotation((prev) => {
      const aligned = prev - (prev % 360);
      return aligned + baseSpins + targetMod;
    });

    const tid = window.setTimeout(() => {
      setFlipping(false);
      setLandedSide(side);
      setProofHash(res.rngProofHash || null);
      setHistoryDots((prev) => [{ side, won }, ...prev.slice(0, 13)]);

      if (won) {
        if (walletMode === 'real') {
          onWalletDelta(payout, `${game.title} Win (${side.toUpperCase()} 1.94x)`);
        }
        setStreak((s) => s + 1);
        casinoAudio.win(true);
        setStatusMsg({
          type: 'ok',
          text: `Landed ${side.toUpperCase()}! Won ${unitLabel} ${payout.toLocaleString()} (1.94x)`,
        });
      } else {
        setStreak(0);
        casinoAudio.lose();
        setStatusMsg({
          type: 'info',
          text: `Landed ${side.toUpperCase()} while you backed ${choice.toUpperCase()}. Flip again!`,
        });
      }
    }, 950);
    timersRef.current.push(tid);
  };

  return (
    <div className="relative overflow-hidden rounded-2xl border border-[#30445F] bg-gradient-to-br from-[#14243A] via-[#071426] to-[#101F33] p-4 sm:p-6 shadow-2xl">
      {stageBg && (
        <img
          src={stageBg}
          alt=""
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-20 pointer-events-none"
        />
      )}
      <div className="relative z-10 flex flex-col gap-5">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2.5">
            <Coins className="w-5 h-5 text-[#FFB020]" />
            <div>
              <h2 className="text-lg sm:text-xl font-black text-white leading-none">{game.title}</h2>
              <div className="text-[11px] text-[#AAB6C8] mt-1">
                MIT Open-Source Flip Physics · 1.94x Instant Payout · {streak} Win Streak
              </div>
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
            className="p-2.5 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg bg-[#101F33] border border-[#30445F] text-white cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>

        {/* Coin Stage */}
        <div className="rounded-2xl border border-[#30445F] bg-[#071426]/90 p-6 sm:p-8 flex flex-col items-center gap-5">
          <div className="relative w-36 h-36 sm:w-44 sm:h-44 [perspective:900px]">
            <div
              style={{
                transform: `rotateY(${coinRotation}deg) scale(${flipping ? 1.12 : 1})`,
                transition: 'transform 950ms cubic-bezier(0.22, 1, 0.36, 1)',
                transformStyle: 'preserve-3d',
              }}
              className="w-full h-full relative"
            >
              {/* Heads Face */}
              <div
                style={{ backfaceVisibility: 'hidden' }}
                className="absolute inset-0 rounded-full border-4 border-[#FDE047] bg-gradient-to-br from-[#FDE047] via-[#F59E0B] to-[#B45309] shadow-[0_0_35px_rgba(255,176,32,0.45),inset_0_4px_12px_rgba(255,255,255,0.65)] flex flex-col items-center justify-center text-[#071426]"
              >
                <span className="text-4xl sm:text-5xl font-black tracking-tight">H</span>
                <span className="text-[11px] font-black tracking-widest uppercase mt-1">HEADS</span>
              </div>

              {/* Tails Face */}
              <div
                style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}
                className="absolute inset-0 rounded-full border-4 border-[#A3F500] bg-gradient-to-br from-[#1E3A5F] via-[#0F172A] to-[#071426] shadow-[0_0_35px_rgba(163,245,0,0.35),inset_0_4px_12px_rgba(163,245,0,0.35)] flex flex-col items-center justify-center text-[#A3F500]"
              >
                <span className="text-4xl sm:text-5xl font-black tracking-tight">T</span>
                <span className="text-[11px] font-black tracking-widest uppercase mt-1">TAILS</span>
              </div>
            </div>
          </div>

          <div className="text-xs font-mono text-[#AAB6C8]">
            Last Result:{' '}
            <span className="font-black text-white uppercase">{landedSide}</span>
          </div>

          {/* Side Picker */}
          <div className="grid grid-cols-2 gap-3 w-full max-w-md">
            <button
              type="button"
              disabled={flipping}
              onClick={() => {
                casinoAudio.chip();
                setChoice('heads');
              }}
              className={`py-3 min-h-[48px] rounded-xl font-black text-sm border transition-all cursor-pointer flex items-center justify-center gap-2 ${
                choice === 'heads'
                  ? 'bg-[#FFB020] border-[#FDE047] text-[#071426] shadow-lg shadow-[#FFB020]/30'
                  : 'bg-[#101F33] border-[#30445F] text-white hover:border-[#FFB020]'
              }`}
            >
              <span className="w-6 h-6 rounded-full bg-[#071426]/20 flex items-center justify-center font-mono text-xs font-black">
                H
              </span>
              HEADS (1.94x)
            </button>
            <button
              type="button"
              disabled={flipping}
              onClick={() => {
                casinoAudio.chip();
                setChoice('tails');
              }}
              className={`py-3 min-h-[48px] rounded-xl font-black text-sm border transition-all cursor-pointer flex items-center justify-center gap-2 ${
                choice === 'tails'
                  ? 'bg-[#A3F500] border-[#A3F500] text-[#071426] shadow-lg shadow-[#A3F500]/30'
                  : 'bg-[#101F33] border-[#30445F] text-white hover:border-[#A3F500]'
              }`}
            >
              <span className="w-6 h-6 rounded-full bg-[#071426]/20 flex items-center justify-center font-mono text-xs font-black">
                T
              </span>
              TAILS (1.94x)
            </button>
          </div>
        </div>

        {/* Stake & Flip Controls */}
        <div className="rounded-xl bg-[#101F33]/92 border border-[#30445F] p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-[#AAB6C8] font-semibold mr-1">Bet ({unitLabel}):</span>
            {[20, 50, 100, 250, 500, 1000].map((v) => (
              <button
                key={v}
                type="button"
                disabled={flipping}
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
            disabled={flipping || isPaused}
            onClick={() => void triggerFlip()}
            className="px-7 py-2.5 min-h-[44px] rounded-xl sb-btn-lime disabled:opacity-50 text-sm font-black inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            {flipping ? 'Flipping...' : `Flip Coin · ${unitLabel} ${stake}`}
          </button>
        </div>

        {historyDots.length > 0 && (
          <div className="flex items-center gap-1.5 flex-wrap text-xs">
            <span className="text-[#AAB6C8] font-semibold mr-1">Recent Flips:</span>
            {historyDots.map((d, idx) => (
              <span
                key={idx}
                className={`w-7 h-7 rounded-full font-mono text-[11px] font-black flex items-center justify-center border ${
                  d.side === 'heads'
                    ? 'bg-[#FFB020]/20 border-[#FFB020]/60 text-[#FFB020]'
                    : 'bg-[#A3F500]/15 border-[#A3F500]/60 text-[#A3F500]'
                }`}
              >
                {d.side === 'heads' ? 'H' : 'T'}
              </span>
            ))}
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
                className="px-2.5 py-1 rounded bg-[#A3F500] text-[#071426] text-[11px] font-extrabold cursor-pointer"
              >
                {walletMode === 'demo' ? 'Refill Demo Chips' : 'Deposit M-Pesa'}
              </button>
            )}
          </div>
        )}

        {proofHash && (
          <div className="flex items-center gap-1.5 text-[11px] text-[#7B8FA8] font-mono">
            <ShieldCheck className="w-3.5 h-3.5 text-[#A3F500]" />
            <span>Server CSPRNG SHA-256 Proof: {proofHash}</span>
          </div>
        )}
      </div>
    </div>
  );
};
