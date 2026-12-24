import React, { useState } from 'react';
import { ArrowDown, ArrowUp, Equal, Layers, Play, ShieldCheck, Volume2, VolumeX } from 'lucide-react';
import { CasinoGame, CasinoWalletMode } from '../../types/sportsbook';
import { casinoAudio, isCasinoMuted, setCasinoMuted } from '../../utils/casinoAudio';
import { playAuthoritativeCasinoRound } from '../../utils/casinoControlClient';

interface HiLoCard {
  rank: string;
  suit: string;
  rankVal: number;
  label: string;
}

interface HiLoArenaProps {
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

const CardFace: React.FC<{ card: HiLoCard; large?: boolean }> = ({ card, large }) => {
  const isRed = card.suit === '♥' || card.suit === '♦';
  return (
    <div
      className={`${
        large ? 'w-28 h-40 sm:w-32 sm:h-44 p-3' : 'w-14 h-20 p-1.5'
      } rounded-xl border border-slate-200 bg-gradient-to-br from-white via-slate-50 to-slate-200 shadow-[0_14px_28px_rgba(0,0,0,0.55)] flex flex-col justify-between select-none shrink-0 animate-card-3d-deal`}
    >
      <div className={`${large ? 'text-lg' : 'text-xs'} font-black leading-none ${isRed ? 'text-rose-600' : 'text-slate-900'}`}>
        {card.rank} {card.suit}
      </div>
      <div className={`${large ? 'text-5xl' : 'text-xl'} text-center leading-none ${isRed ? 'text-rose-600' : 'text-slate-900'}`}>
        {card.suit}
      </div>
      <div className={`${large ? 'text-lg' : 'text-xs'} font-black leading-none text-right rotate-180 ${isRed ? 'text-rose-600' : 'text-slate-900'}`}>
        {card.rank} {card.suit}
      </div>
    </div>
  );
};

const HILO_THEMES: Record<string, { shell: string; felt: string; rail: string; shoe: string; accent: string }> = {
  'royal-hilo-pro': {
    shell: 'from-[#0C4A6E] via-[#0F172A] to-[#1E1B4B]',
    felt: 'bg-[radial-gradient(ellipse_at_center,#0E4C75_0%,#082B47_70%,#041729_100%)]',
    rail: 'border-[#5C3A21]',
    shoe: 'from-sky-800 to-indigo-950 border-amber-300/60',
    accent: 'text-sky-300',
  },
  'hi-lo-streak': {
    shell: 'from-[#064E3B] via-[#071D17] to-[#04120F]',
    felt: 'bg-[radial-gradient(ellipse_at_center,#0F5C41_0%,#063827_70%,#031F16_100%)]',
    rail: 'border-[#6D3B1E]',
    shoe: 'from-emerald-800 to-teal-950 border-amber-200/60',
    accent: 'text-[#A3F500]',
  },
};

export const HiLoArena: React.FC<HiLoArenaProps> = ({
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
  const hiloSkin = HILO_THEMES[game.id] || HILO_THEMES['hi-lo-streak'];

  const [stake, setStake] = useState<number>(Math.max(game.minBet, 50));
  const [roundId, setRoundId] = useState<string | null>(null);
  const [active, setActive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [currentCard, setCurrentCard] = useState<HiLoCard | null>(null);
  const [trail, setTrail] = useState<HiLoCard[]>([]);
  const [streak, setStreak] = useState(0);
  const [multiplier, setMultiplier] = useState(1.0);
  const [proofHash, setProofHash] = useState<string | null>(null);
  const [muted, setMuted] = useState<boolean>(() => isCasinoMuted());
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err' | 'info'; text: string } | null>(null);

  const startRound = async () => {
    if (busy || active) return;
    if (isPaused) {
      setStatusMsg({ type: 'err', text: `${game.title} is currently disabled by Admin.` });
      return;
    }
    if (walletMode === 'real' && !isLoggedIn) {
      setStatusMsg({ type: 'err', text: 'Sign in and deposit via M-Pesa to play real KES Hi-Lo.' });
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
      const ok = onWalletDelta(-stake, `${game.title} Start`);
      if (!ok) {
        setStatusMsg({ type: 'err', text: 'Insufficient wallet balance.' });
        return;
      }
    }

    setBusy(true);
    setStatusMsg(null);
    casinoAudio.click();

    const res = await playAuthoritativeCasinoRound<{
      roundId?: string;
      currentCard?: HiLoCard;
      streak?: number;
      multiplier?: number;
      rngProofHash?: string;
    }>({
      gameId: game.id,
      stake,
      walletMode,
      action: 'start',
    });

    setBusy(false);
    if (!res.ok || !res.roundId || !res.currentCard) {
      if (walletMode === 'real') onWalletDelta(stake, `${game.title} Refund`);
      setStatusMsg({ type: 'err', text: res.error || 'Could not start Hi-Lo round.' });
      return;
    }

    setRoundId(res.roundId);
    setCurrentCard(res.currentCard);
    setTrail([res.currentCard]);
    setStreak(0);
    setMultiplier(1.0);
    setActive(true);
    setProofHash(res.rngProofHash || null);
    casinoAudio.cardFlip();
  };

  const stepRound = async (action: 'guess' | 'cashout', choice?: 'higher' | 'lower' | 'equal') => {
    if (!active || !roundId || busy) return;
    if (action === 'cashout' && streak === 0) return;

    setBusy(true);
    const res = await playAuthoritativeCasinoRound<{
      finished?: boolean;
      won?: boolean;
      currentCard?: HiLoCard;
      streak?: number;
      multiplier?: number;
      payout?: number;
      rngProofHash?: string;
    }>({
      gameId: game.id,
      walletMode,
      action,
      roundId,
      choice,
    });

    setBusy(false);
    if (!res.ok) {
      setStatusMsg({ type: 'err', text: res.error || 'Hi-Lo action failed.' });
      return;
    }

    if (res.rngProofHash) setProofHash(res.rngProofHash);

    if (action === 'cashout') {
      const payout = Number(res.payout || 0);
      if (walletMode === 'real' && payout > 0) {
        onWalletDelta(payout, `${game.title} Cashout (${res.multiplier}x)`);
      }
      setActive(false);
      setRoundId(null);
      casinoAudio.win(true);
      setStatusMsg({
        type: 'ok',
        text: `Cashed out ${streak}-card streak at ${res.multiplier}x · Won ${unitLabel} ${payout.toLocaleString()}!`,
      });
      return;
    }

    if (res.currentCard) {
      setCurrentCard(res.currentCard);
      setTrail((prev) => [...prev, res.currentCard!].slice(-10));
      casinoAudio.cardFlip();
    }

    if (res.finished) {
      setActive(false);
      setRoundId(null);
      if (res.won && Number(res.payout || 0) > 0) {
        const payout = Number(res.payout || 0);
        if (walletMode === 'real') {
          onWalletDelta(payout, `${game.title} Shoe Clear (${res.multiplier}x)`);
        }
        casinoAudio.win(true);
        setStatusMsg({
          type: 'ok',
          text: `Deck cleared! Won ${unitLabel} ${payout.toLocaleString()} (${res.multiplier}x)`,
        });
      } else {
        casinoAudio.lose();
        setStatusMsg({
          type: 'info',
          text: `Drew ${res.currentCard?.label || 'card'} — Streak ended. Deal a new hand!`,
        });
      }
    } else {
      setStreak(Number(res.streak || 0));
      setMultiplier(Number(res.multiplier || 1));
      casinoAudio.gemSafe(Number(res.streak || 1));
    }
  };

  // Approximate remaining win chance guidance for current rankVal (2..14)
  const val = currentCard?.rankVal ?? 8;
  const hiProb = Math.max(8, Math.round(((14 - val) / 13) * 100));
  const loProb = Math.max(8, Math.round(((val - 2) / 13) * 100));

  return (
    <div className={`relative overflow-hidden rounded-2xl border border-amber-500/30 bg-gradient-to-br ${hiloSkin.shell} p-4 sm:p-6 shadow-2xl`}>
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
            <Layers className={`w-5 h-5 ${hiloSkin.accent}`} />
            <div>
              <h2 className="text-lg sm:text-xl font-black text-white leading-none">{game.title}</h2>
              <div className="text-[11px] text-slate-300 mt-1">
                CSPRNG 52-Card Shoe · Build Multiplier Streaks &amp; Cash Out Anytime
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
            className="p-2.5 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg bg-black/40 border border-white/15 text-white cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>

        {/* Realistic Felt Hi-Lo Table */}
        <div className={`relative overflow-hidden rounded-[28px] border-[8px] ${hiloSkin.rail} ${hiloSkin.felt} p-5 sm:p-6 flex flex-col items-center gap-5 shadow-[inset_0_0_50px_rgba(0,0,0,0.65),0_20px_45px_rgba(0,0,0,0.6)]`}>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-[20px] border border-amber-300/25 animate-felt-shimmer"
          />
          <div className="px-4 py-1 rounded-full bg-black/45 border border-amber-300/35 text-[10px] font-black tracking-[0.2em] uppercase text-amber-200 relative z-10">
            ACE HIGH (14) · SAME RANK PUSHES MULTIPLIER · 2 LOW
          </div>

          <div className="flex items-center gap-6 flex-wrap justify-center relative z-10">
            {/* Facedown Dealer Shoe Stack */}
            <div className="hidden sm:flex flex-col items-center gap-2">
              <div className="relative w-24 h-36">
                <div className={`absolute inset-0 translate-x-1.5 -translate-y-1.5 rounded-xl border-2 bg-gradient-to-br ${hiloSkin.shoe} shadow`} />
                <div className={`absolute inset-0 translate-x-0.5 -translate-y-0.5 rounded-xl border-2 bg-gradient-to-br ${hiloSkin.shoe} shadow`} />
                <div className={`relative w-full h-full rounded-xl border-2 bg-gradient-to-br ${hiloSkin.shoe} flex flex-col items-center justify-center shadow-xl`}>
                  <div className="w-16 h-28 rounded-lg border border-amber-200/35 flex flex-col items-center justify-center">
                    <span className="text-[10px] font-black tracking-widest text-amber-200">SWARI</span>
                    <span className="text-[8px] font-mono text-white/60 mt-1">SHOE 52</span>
                  </div>
                </div>
              </div>
              <span className="text-[10px] font-mono text-amber-200/75 uppercase">Dealer Shoe</span>
            </div>

            <div className="flex flex-col items-center gap-2">
              {currentCard ? (
                <CardFace card={currentCard} large />
              ) : (
                <div className="w-28 h-40 sm:w-32 sm:h-44 rounded-xl border-2 border-dashed border-amber-300/40 bg-black/35 flex flex-col items-center justify-center text-xs text-amber-100/80 font-bold text-center px-3">
                  Tap Deal Hand to Start
                </div>
              )}
              <span className="text-[11px] font-mono text-amber-100">
                {currentCard ? `Active Card: ${currentCard.label}` : '2 Low · Ace High'}
              </span>
            </div>

            <div className="flex flex-col gap-2 min-w-[190px]">
              <div className="rounded-xl bg-black/45 border border-white/15 p-3 text-center">
                <div className="text-[11px] text-slate-300">Current Multiplier</div>
                <div className="font-mono text-3xl font-black text-[#A3F500]">
                  {multiplier.toFixed(2)}x
                </div>
                <div className="text-[11px] text-[#FFB020] font-mono mt-0.5">
                  Potential: {unitLabel} {Math.round(stake * multiplier).toLocaleString()}
                </div>
              </div>
              <div className="rounded-xl bg-black/45 border border-white/15 px-3 py-2 flex items-center justify-between text-xs">
                <span className="text-slate-300">Streak / Bet</span>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-white">{streak} cards</span>
                  <span
                    key={`hilo-chip-${stake}`}
                    className="px-2 py-0.5 rounded-full border border-dashed border-amber-100 bg-amber-400 text-[#071426] font-mono text-[10px] font-black animate-chip-place"
                  >
                    {stake}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {active && (
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 w-full max-w-2xl">
              <button
                type="button"
                disabled={busy || val >= 14}
                onClick={() => void stepRound('guess', 'higher')}
                className="py-3 min-h-[48px] rounded-xl bg-[#22C55E] hover:bg-[#16A34A] disabled:opacity-40 text-[#071426] font-black text-sm flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ArrowUp className="w-4 h-4" />
                Higher ({hiProb}%)
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void stepRound('guess', 'equal')}
                className="py-3 min-h-[48px] rounded-xl bg-[#00B8FF] hover:bg-[#38BDF8] disabled:opacity-40 text-[#071426] font-black text-sm flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Equal className="w-4 h-4" />
                Same Rank
              </button>
              <button
                type="button"
                disabled={busy || val <= 2}
                onClick={() => void stepRound('guess', 'lower')}
                className="py-3 min-h-[48px] rounded-xl bg-[#FFB020] hover:bg-[#F59E0B] disabled:opacity-40 text-[#071426] font-black text-sm flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ArrowDown className="w-4 h-4" />
                Lower ({loProb}%)
              </button>
              <button
                type="button"
                disabled={busy || streak === 0}
                onClick={() => void stepRound('cashout')}
                className="py-3 min-h-[48px] rounded-xl sb-btn-lime disabled:opacity-40 font-black text-sm cursor-pointer"
              >
                Cash Out {unitLabel} {Math.round(stake * multiplier).toLocaleString()}
              </button>
            </div>
          )}

          {trail.length > 0 && (
            <div className="w-full flex items-center gap-2 overflow-x-auto no-scrollbar pt-2 border-t border-white/10">
              <span className="text-[11px] text-[#AAB6C8] shrink-0 font-semibold">Card Trail:</span>
              {trail.map((c, idx) => (
                <CardFace key={`${c.rank}-${c.suit}-${idx}`} card={c} />
              ))}
            </div>
          )}
        </div>

        {/* Bet Deck */}
        {!active && (
          <div className="rounded-xl bg-[#101F33]/92 border border-[#30445F] p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-[#AAB6C8] font-semibold mr-1">Bet ({unitLabel}):</span>
              {[20, 50, 100, 250, 500, 1000].map((v) => (
                <button
                  key={v}
                  type="button"
                  disabled={busy}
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
              disabled={busy || isPaused}
              onClick={() => void startRound()}
              className="px-7 py-2.5 min-h-[44px] rounded-xl sb-btn-lime disabled:opacity-50 text-sm font-black inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              {busy ? 'Dealing...' : `Deal Hand · ${unitLabel} ${stake}`}
            </button>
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
