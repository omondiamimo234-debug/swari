import React, { useState } from 'react';
import { Award, Play, RefreshCw, ShieldCheck, Volume2, VolumeX } from 'lucide-react';
import { CasinoGame, CasinoWalletMode } from '../../types/sportsbook';
import { casinoAudio, isCasinoMuted, setCasinoMuted } from '../../utils/casinoAudio';
import { playAuthoritativeCasinoRound } from '../../utils/casinoControlClient';

interface PokerCard {
  rank: string;
  suit: string;
  rankVal: number;
  label: string;
}

interface VideoPokerArenaProps {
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

const PAYTABLE = [
  { name: 'Royal Flush', mult: 250 },
  { name: 'Straight Flush', mult: 50 },
  { name: 'Four of a Kind', mult: 25 },
  { name: 'Full House', mult: 9 },
  { name: 'Flush', mult: 6 },
  { name: 'Straight', mult: 4 },
  { name: 'Three of a Kind', mult: 3 },
  { name: 'Two Pair', mult: 2 },
  { name: 'Jacks or Better', mult: 1 },
];

export const VideoPokerArena: React.FC<VideoPokerArenaProps> = ({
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
  const [phase, setPhase] = useState<'idle' | 'holding' | 'settled'>('idle');
  const [roundId, setRoundId] = useState<string | null>(null);
  const [hand, setHand] = useState<PokerCard[]>([]);
  const [held, setHeld] = useState<Set<number>>(new Set());
  const [handName, setHandName] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [proofHash, setProofHash] = useState<string | null>(null);
  const [muted, setMuted] = useState<boolean>(() => isCasinoMuted());
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err' | 'info'; text: string } | null>(null);

  const handleDeal = async () => {
    if (busy || phase === 'holding') return;
    if (isPaused) {
      setStatusMsg({ type: 'err', text: `${game.title} is currently disabled by Admin.` });
      return;
    }
    if (walletMode === 'real' && !isLoggedIn) {
      setStatusMsg({ type: 'err', text: 'Sign in and deposit via M-Pesa to play real KES Video Poker.' });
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
      const ok = onWalletDelta(-stake, `${game.title} Deal`);
      if (!ok) {
        setStatusMsg({ type: 'err', text: 'Insufficient wallet balance.' });
        return;
      }
    }

    setBusy(true);
    setStatusMsg(null);
    setHandName('');
    setHeld(new Set());
    casinoAudio.click();

    const res = await playAuthoritativeCasinoRound<{
      roundId?: string;
      hand?: PokerCard[];
      evaluation?: { name?: string };
      rngProofHash?: string;
    }>({
      gameId: game.id,
      stake,
      walletMode,
      action: 'deal',
    });

    setBusy(false);
    if (!res.ok || !res.roundId || !Array.isArray(res.hand)) {
      if (walletMode === 'real') onWalletDelta(stake, `${game.title} Refund`);
      setStatusMsg({ type: 'err', text: res.error || 'Could not deal poker hand.' });
      return;
    }

    setRoundId(res.roundId);
    setHand(res.hand);
    const evalObj = res.evaluation as { handName?: string; name?: string } | undefined;
    setHandName(evalObj?.handName || evalObj?.name || '');
    setProofHash(res.rngProofHash || null);
    setPhase('holding');
    casinoAudio.cardFlip();
  };

  const toggleHold = (idx: number) => {
    if (phase !== 'holding' || busy) return;
    casinoAudio.chip();
    setHeld((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const handleDraw = async () => {
    if (phase !== 'holding' || !roundId || busy) return;
    setBusy(true);

    const res = await playAuthoritativeCasinoRound<{
      finalHand?: PokerCard[];
      hand?: PokerCard[];
      handName?: string;
      multiplier?: number;
      payout?: number;
      rngProofHash?: string;
    }>({
      gameId: game.id,
      walletMode,
      action: 'draw',
      roundId,
      heldIndices: Array.from(held),
    });

    setBusy(false);
    const nextHand = Array.isArray(res.finalHand) ? res.finalHand : res.hand;
    if (!res.ok || !Array.isArray(nextHand)) {
      setStatusMsg({ type: 'err', text: res.error || 'Could not draw replacement cards.' });
      return;
    }

    setHand(nextHand);
    const wonName = res.handName || 'High Card';
    const mult = Number(res.multiplier || 0);
    const payout = Number(res.payout || 0);
    setHandName(wonName);
    setPhase('settled');
    setRoundId(null);
    if (res.rngProofHash) setProofHash(res.rngProofHash);
    casinoAudio.cardFlip();

    if (payout > 0) {
      if (walletMode === 'real') {
        onWalletDelta(payout, `${game.title} ${wonName} (${mult}x)`);
      }
      casinoAudio.win(mult >= 4);
      setStatusMsg({
        type: 'ok',
        text: `${wonName}! Won ${unitLabel} ${payout.toLocaleString()} (${mult}x)`,
      });
    } else {
      casinoAudio.lose();
      setStatusMsg({
        type: 'info',
        text: `${wonName} — Deal again to chase a pair of Jacks or Better!`,
      });
    }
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
            <Award className="w-5 h-5 text-[#FFB020]" />
            <div>
              <h2 className="text-lg sm:text-xl font-black text-white leading-none">{game.title}</h2>
              <div className="text-[11px] text-[#AAB6C8] mt-1">
                5-Card Draw Video Poker · Hold Winning Cards &amp; Draw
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

        {/* Paytable Grid */}
        <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-1.5">
          {PAYTABLE.map((row) => {
            const isMatch = handName === row.name;
            return (
              <div
                key={row.name}
                className={`rounded-lg border px-2 py-1.5 text-center transition-colors ${
                  isMatch
                    ? 'bg-[#A3F500]/20 border-[#A3F500] text-[#A3F500]'
                    : 'bg-[#071426]/85 border-[#30445F] text-[#AAB6C8]'
                }`}
              >
                <div className="text-[10px] font-bold truncate">{row.name}</div>
                <div className="font-mono text-xs font-black text-white mt-0.5">{row.mult}x</div>
              </div>
            );
          })}
        </div>

        {/* 5-Card Interactive Felt */}
        <div className="rounded-2xl border border-[#30445F] bg-[#071426]/90 p-4 sm:p-6 flex flex-col items-center gap-4">
          {handName && (
            <div className="px-3.5 py-1 rounded-full bg-[#101F33] border border-[#FFB020]/50 text-xs font-black text-[#FFB020]">
              {handName}
            </div>
          )}

          <div className="grid grid-cols-5 gap-2 sm:gap-4 w-full max-w-2xl">
            {Array.from({ length: 5 }, (_, idx) => {
              const card = hand[idx];
              const isHeld = held.has(idx);
              const isRed = card ? card.suit === '♥' || card.suit === '♦' : false;
              return (
                <button
                  key={idx}
                  type="button"
                  disabled={phase !== 'holding' || busy}
                  onClick={() => toggleHold(idx)}
                  className={`relative aspect-[2/3] rounded-xl border-2 flex flex-col justify-between p-1.5 sm:p-2.5 transition-all cursor-pointer select-none ${
                    card
                      ? isHeld
                        ? 'bg-gradient-to-br from-white via-amber-50 to-amber-100 border-[#A3F500] ring-2 ring-[#A3F500]/50 -translate-y-1.5 shadow-xl'
                        : 'bg-gradient-to-br from-white via-slate-50 to-slate-200 border-slate-200 hover:-translate-y-0.5 shadow-lg'
                      : 'bg-[#101F33] border-[#30445F]'
                  }`}
                >
                  {isHeld && (
                    <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded bg-[#A3F500] text-[#071426] text-[9px] font-black tracking-wider shadow">
                      HOLD
                    </span>
                  )}
                  {card ? (
                    <>
                      <div className={`text-xs sm:text-base font-black leading-none text-left ${isRed ? 'text-rose-600' : 'text-slate-900'}`}>
                        {card.rank} {card.suit}
                      </div>
                      <div className={`text-2xl sm:text-4xl text-center leading-none ${isRed ? 'text-rose-600' : 'text-slate-900'}`}>
                        {card.suit}
                      </div>
                      <div className={`text-xs sm:text-base font-black leading-none text-right rotate-180 ${isRed ? 'text-rose-600' : 'text-slate-900'}`}>
                        {card.rank} {card.suit}
                      </div>
                    </>
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[10px] font-bold text-[#7B8FA8]">
                      POKER
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          <div className="text-[11px] text-[#AAB6C8]">
            {phase === 'holding'
              ? 'Tap cards you want to KEEP (HOLD), then tap DRAW.'
              : 'Press DEAL HAND to receive 5 cards from a CSPRNG shuffled deck.'}
          </div>
        </div>

        {/* Control Deck */}
        <div className="rounded-xl bg-[#101F33]/92 border border-[#30445F] p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-[#AAB6C8] font-semibold mr-1">Bet ({unitLabel}):</span>
            {[20, 50, 100, 250, 500, 1000].map((v) => (
              <button
                key={v}
                type="button"
                disabled={phase === 'holding' || busy}
                onClick={() => setStake(v)}
                className={`px-3 py-1.5 min-h-[44px] rounded-lg font-mono text-xs font-bold border cursor-pointer disabled:opacity-50 ${
                  stake === v
                    ? 'bg-[#A3F500] border-[#A3F500] text-[#071426]'
                    : 'bg-[#071426] border-[#30445F] text-white'
                }`}
              >
                {v}
              </button>
            ))}
          </div>

          {phase === 'holding' ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleDraw()}
              className="px-8 py-2.5 min-h-[44px] rounded-xl sb-btn-amber disabled:opacity-50 text-sm font-black inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              {busy ? 'Drawing...' : `DRAW (${held.size} Held)`}
            </button>
          ) : (
            <button
              type="button"
              disabled={busy || isPaused}
              onClick={() => void handleDeal()}
              className="px-8 py-2.5 min-h-[44px] rounded-xl sb-btn-lime disabled:opacity-50 text-sm font-black inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              {busy ? 'Dealing...' : `Deal Hand · ${unitLabel} ${stake}`}
            </button>
          )}
        </div>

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
