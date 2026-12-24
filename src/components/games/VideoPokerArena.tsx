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

interface PokerThemeSkin {
  cabinetBg: string;
  feltBg: string;
  railBorder: string;
  deckBack: string;
  plaqueText: string;
  accentText: string;
}

const POKER_THEMES: Record<string, PokerThemeSkin> = {
  'deuces-wild-poker': {
    cabinetBg: 'from-[#2E1065] via-[#0F172A] to-[#064E3B]',
    feltBg: 'bg-[radial-gradient(ellipse_at_center,#2E1065_0%,#140B2D_70%,#070514_100%)]',
    railBorder: 'border-[#5C3A21]',
    deckBack: 'from-violet-700 to-indigo-950 border-violet-300/60',
    plaqueText: 'DEUCES WILD · ALL 2s GLOW WILD',
    accentText: 'text-violet-300',
  },
  'aces-and-faces-poker': {
    cabinetBg: 'from-[#7F1D1D] via-[#1E0B10] to-[#090D16]',
    feltBg: 'bg-[radial-gradient(ellipse_at_center,#7F1D1D_0%,#450A0A_70%,#1B0406_100%)]',
    railBorder: 'border-[#78350F]',
    deckBack: 'from-rose-800 to-red-950 border-amber-300/60',
    plaqueText: 'ACES & FACES VIP · ROYAL BONUS',
    accentText: 'text-amber-300',
  },
  'jacks-or-better': {
    cabinetBg: 'from-[#064E3B] via-[#0A251D] to-[#06120F]',
    feltBg: 'bg-[radial-gradient(ellipse_at_center,#0F5C41_0%,#063827_70%,#031F16_100%)]',
    railBorder: 'border-[#6D3B1E]',
    deckBack: 'from-emerald-800 to-teal-950 border-amber-200/60',
    plaqueText: 'JACKS OR BETTER · 5-CARD DRAW',
    accentText: 'text-[#A3F500]',
  },
};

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
  const pokerSkin = POKER_THEMES[game.id] || POKER_THEMES['jacks-or-better'];
  const isDeucesWild = game.id === 'deuces-wild-poker';
  const isAcesFaces = game.id === 'aces-and-faces-poker';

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
    <div className={`relative overflow-hidden rounded-2xl border border-amber-500/30 bg-gradient-to-br ${pokerSkin.cabinetBg} p-4 sm:p-6 shadow-2xl`}>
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
              <div className={`text-[11px] mt-1 font-semibold ${pokerSkin.accentText}`}>
                {pokerSkin.plaqueText} · Hold Winning Cards &amp; Draw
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

        {/* Paytable Grid */}
        <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-1.5">
          {PAYTABLE.map((row) => {
            const isMatch = handName === row.name;
            return (
              <div
                key={row.name}
                className={`rounded-lg border px-2 py-1.5 text-center transition-colors ${
                  isMatch
                    ? 'bg-[#A3F500]/25 border-[#A3F500] text-[#A3F500] shadow-lg'
                    : 'bg-black/45 border-white/15 text-slate-200'
                }`}
              >
                <div className="text-[10px] font-bold truncate">{row.name}</div>
                <div className="font-mono text-xs font-black text-white mt-0.5">{row.mult}x</div>
              </div>
            );
          })}
        </div>

        {/* Realistic Mahogany & Felt Poker Table */}
        <div className={`relative overflow-hidden rounded-[28px] border-[8px] ${pokerSkin.railBorder} ${pokerSkin.feltBg} p-4 sm:p-6 flex flex-col items-center gap-4 shadow-[inset_0_0_50px_rgba(0,0,0,0.65),0_20px_45px_rgba(0,0,0,0.6)]`}>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-[20px] border border-amber-300/25 animate-felt-shimmer"
          />

          {/* Table Header Row: Dealer Deck Stack + Plaque + Clay Stake Chip */}
          <div className="w-full flex items-center justify-between gap-3 relative z-10">
            <div className="hidden sm:flex items-center gap-2">
              <div className="relative w-9 h-12">
                <div className={`absolute inset-0 translate-x-1 -translate-y-1 rounded-md border bg-gradient-to-br ${pokerSkin.deckBack}`} />
                <div className={`relative w-full h-full rounded-md border bg-gradient-to-br ${pokerSkin.deckBack} flex items-center justify-center shadow`}>
                  <span className="text-[8px] font-black text-amber-200 tracking-wider">52</span>
                </div>
              </div>
              <span className="text-[10px] font-mono text-amber-200/80 uppercase tracking-widest">
                CSPRNG Deck
              </span>
            </div>

            <div className="mx-auto px-4 py-1 rounded-full bg-black/45 border border-amber-300/35 text-[11px] font-black text-amber-200 tracking-wider uppercase">
              {handName || pokerSkin.plaqueText}
            </div>

            <div className="hidden sm:flex items-center gap-2">
              <div
                key={`chip-${stake}`}
                className="w-10 h-10 rounded-full border-[3px] border-dashed border-amber-100 bg-gradient-to-br from-amber-400 to-amber-700 text-[#071426] font-mono text-[10px] font-black flex items-center justify-center shadow-lg animate-chip-place"
              >
                {stake}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-5 gap-2 sm:gap-4 w-full max-w-2xl relative z-10">
            {Array.from({ length: 5 }, (_, idx) => {
              const card = hand[idx];
              const isHeld = held.has(idx);
              const isRed = card ? card.suit === '♥' || card.suit === '♦' : false;
              const isWildDeuce = Boolean(card && isDeucesWild && card.rank === '2');
              const isHighBonus = Boolean(
                card && isAcesFaces && ['A', 'K', 'Q', 'J'].includes(card.rank)
              );
              return (
                <button
                  key={idx}
                  type="button"
                  disabled={phase !== 'holding' || busy}
                  onClick={() => toggleHold(idx)}
                  className={`relative aspect-[2/3] rounded-xl border-2 flex flex-col justify-between p-1.5 sm:p-2.5 transition-all cursor-pointer select-none ${
                    card
                      ? isHeld
                        ? 'bg-gradient-to-br from-white via-amber-50 to-amber-100 border-[#A3F500] ring-2 ring-[#A3F500]/60 -translate-y-2 shadow-2xl animate-card-3d-deal'
                        : isWildDeuce
                        ? 'bg-gradient-to-br from-violet-50 via-white to-violet-100 border-violet-400 hover:-translate-y-0.5 shadow-xl animate-card-3d-deal'
                        : 'bg-gradient-to-br from-white via-slate-50 to-slate-200 border-slate-200 hover:-translate-y-0.5 shadow-lg animate-card-3d-deal'
                      : `bg-gradient-to-br ${pokerSkin.deckBack} opacity-85`
                  }`}
                >
                  {isHeld && (
                    <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded bg-[#A3F500] text-[#071426] text-[9px] font-black tracking-wider shadow">
                      HOLD
                    </span>
                  )}
                  {isWildDeuce && !isHeld && (
                    <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded bg-violet-500 text-white text-[8px] font-black tracking-wider shadow">
                      WILD
                    </span>
                  )}
                  {isHighBonus && !isHeld && (
                    <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 text-[8px] font-black tracking-wider shadow">
                      FACE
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
                    <div className="w-full h-full rounded-lg border border-white/25 flex items-center justify-center text-[10px] font-black tracking-widest text-amber-200/80">
                      SWARI
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          <div className="text-[11px] text-amber-100/80 relative z-10 text-center">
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
