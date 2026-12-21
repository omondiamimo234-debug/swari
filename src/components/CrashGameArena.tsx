import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, Music, Share2, ShieldCheck, Volume2, VolumeX } from 'lucide-react';
import { CrashPanelState, useCrashBets } from '../context/CrashBetContext';
import { CasinoGame, WalletLedgerEntry } from '../types/sportsbook';
import { isCasinoMuted, setCasinoMuted } from '../utils/casinoAudio';
import {
  isCrashMusicEnabled,
  playCrashBoom,
  playCrashLaunch,
  setCrashMusicEnabled,
  startCrashMusic,
  stopCrashFlightLoop,
  stopCrashMusic,
  unlockCrashAudio,
  updateCrashFlightLoop,
} from '../utils/crashAudio';
import {
  CrashRoundPhase,
  CrashRoundSnapshot,
  getCrashRoundSnapshot,
  pollServerCrashState,
  syncServerClock,
} from '../utils/crashScheduleEngine';
import { buildRoundNumber, formatRoundTimeHHMMSS } from '../utils/provablyFair';
import { CrashVisualStage } from './games/CrashVisualStage';
import { ProvablyFairRoundModal } from './games/ProvablyFairRoundModal';

interface CrashGameArenaProps {
  game: CasinoGame;
  customImageUrl?: string;
  balance: number;
  isLoggedIn?: boolean;
  walletLedger?: WalletLedgerEntry[];
  onWalletDelta: (delta: number, label: string) => boolean;
  onSelectGame: (game: CasinoGame) => void;
  onBackToCasino: () => void;
  onOpenWallet?: () => void;
}

interface LivePlayerRow {
  id: string;
  label: string;
  subLabel: string;
  stake: number;
  target: number;
  skin: string;
  shirt: string;
  bg: string;
  accessory: 'none' | 'glasses' | 'headset' | 'cap';
}

const AVATAR_PALETTES = [
  { skin: '#8D5524', shirt: '#10B981', bg: '#064E3B', accessory: 'glasses' as const },
  { skin: '#6F4222', shirt: '#F59E0B', bg: '#78350F', accessory: 'headset' as const },
  { skin: '#C68642', shirt: '#3B82F6', bg: '#1E3A8A', accessory: 'cap' as const },
  { skin: '#5C3824', shirt: '#EC4899', bg: '#831843', accessory: 'none' as const },
  { skin: '#A66E4E', shirt: '#8B5CF6', bg: '#4C1D95', accessory: 'glasses' as const },
  { skin: '#7B4B2A', shirt: '#EF4444', bg: '#7F1D1D', accessory: 'headset' as const },
  { skin: '#B57B4C', shirt: '#14B8A6', bg: '#134E4A', accessory: 'none' as const },
  { skin: '#683D24', shirt: '#0EA5E9', bg: '#0C4A6E', accessory: 'cap' as const },
];

const PLAYER_IDENTITIES: { label: string; subLabel: string }[] = [
  { label: '254712***41', subLabel: 'Nairobi' },
  { label: 'Kamau_254', subLabel: '0722***19' },
  { label: '254724***98', subLabel: 'Mombasa' },
  { label: 'WanjikuKE', subLabel: '0714***83' },
  { label: '254798***03', subLabel: 'Kisumu' },
  { label: 'KibetPro', subLabel: '0708***52' },
  { label: '254701***77', subLabel: 'Nakuru' },
  { label: 'Achieng_Bets', subLabel: '0745***11' },
  { label: '254112***64', subLabel: 'Eldoret' },
  { label: 'SimbaAviator', subLabel: '0729***74' },
  { label: '254719***62', subLabel: 'Thika' },
  { label: 'Omondi77', subLabel: '0791***05' },
  { label: '254743***22', subLabel: 'Kiambu' },
  { label: 'Chebet_KE', subLabel: '0720***36' },
  { label: '254759***18', subLabel: 'Machakos' },
  { label: 'OtienoVIP', subLabel: '0711***90' },
  { label: '254716***84', subLabel: 'Nyeri' },
  { label: 'MuthoniFly', subLabel: '0726***47' },
  { label: '254114***09', subLabel: 'Kakamega' },
  { label: 'HassanJet', subLabel: '0733***61' },
  { label: '254790***55', subLabel: 'Meru' },
  { label: 'NairobiHigh', subLabel: '0705***28' },
  { label: '254728***13', subLabel: 'Kitale' },
  { label: 'Kiprop_Win', subLabel: '0741***88' },
  { label: '254768***30', subLabel: 'Naivasha' },
  { label: 'Njeri254', subLabel: '0717***42' },
];

const STAKE_POOL = [50, 100, 150, 200, 300, 500, 750, 1000, 1500, 2000, 3500, 5000, 10000, 25000];

function hashGameKey(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i += 1) {
    h = (h * 31 + id.charCodeAt(i)) >>> 0;
  }
  return h;
}

function buildRoundPlayers(gameId: string, roundIndex: number): LivePlayerRow[] {
  const seedOffset = roundIndex + (hashGameKey(gameId) % 97);
  return PLAYER_IDENTITIES.map((ident, idx) => {
    const pal = AVATAR_PALETTES[(idx + seedOffset) % AVATAR_PALETTES.length];
    const stake = STAKE_POOL[(idx * 5 + seedOffset * 3) % STAKE_POOL.length];
    const selector = (idx * 7 + seedOffset * 5) % 10;
    const rawTarget =
      selector < 4
        ? 1.1 + (((idx * 3 + seedOffset) % 9) * 0.01)
        : 1.22 + (((idx * 17 + seedOffset * 11) % 62) / 10);
    return {
      id: `${seedOffset}-${idx}-${ident.label}`,
      label: ident.label,
      subLabel: ident.subLabel,
      stake,
      target: Number(rawTarget.toFixed(2)),
      skin: pal.skin,
      shirt: pal.shirt,
      bg: pal.bg,
      accessory: pal.accessory,
    };
  }).sort((a, b) => b.stake - a.stake);
}

const TOP_WINS_DATA: {
  id: string;
  label: string;
  subLabel: string;
  stake: number;
  mult: number;
  palIdx: number;
}[] = [
  { id: 'tw-1', label: '254722***91', subLabel: 'Nairobi', stake: 20000, mult: 62.4, palIdx: 0 },
  { id: 'tw-2', label: 'OtienoVIP', subLabel: '0711***90', stake: 15000, mult: 48.5, palIdx: 1 },
  { id: 'tw-3', label: '254708***14', subLabel: 'Eldoret', stake: 10000, mult: 41.2, palIdx: 2 },
  { id: 'tw-4', label: 'WanjikuKE', subLabel: '0714***83', stake: 5000, mult: 54.8, palIdx: 3 },
  { id: 'tw-5', label: '254745***67', subLabel: 'Mombasa', stake: 12000, mult: 21.6, palIdx: 4 },
  { id: 'tw-6', label: 'KibetPro', subLabel: '0708***52', stake: 8000, mult: 29.4, palIdx: 5 },
  { id: 'tw-7', label: '254712***41', subLabel: 'Kisumu', stake: 5000, mult: 38.0, palIdx: 6 },
  { id: 'tw-8', label: 'SimbaAviator', subLabel: '0729***74', stake: 4000, mult: 44.1, palIdx: 7 },
];

const PlayerAvatar: React.FC<{
  skin: string;
  shirt: string;
  bg: string;
  accessory?: 'none' | 'glasses' | 'headset' | 'cap';
}> = ({ skin, shirt, bg, accessory = 'none' }) => (
  <svg
    viewBox="0 0 36 36"
    className="w-7 h-7 rounded-full shrink-0 border border-slate-200 dark:border-slate-700"
    aria-hidden="true"
  >
    <rect width="36" height="36" rx="18" fill={bg} />
    <path d="M6 36c1.5-7 6-10 12-10s10.5 3 12 10Z" fill={shirt} />
    <circle cx="18" cy="14" r="6.2" fill={skin} />
    <path d="M12 13c.5-4 3-6 6-6s5.5 2 6 6c-1.5-1.5-4-2-6-2s-4.5.5-6 2Z" fill="#1E1B18" />
    {accessory === 'glasses' && (
      <g fill="#0F172A">
        <rect x="12.8" y="12.6" width="4.4" height="2.4" rx="1" />
        <rect x="18.8" y="12.6" width="4.4" height="2.4" rx="1" />
        <rect x="17.2" y="13.4" width="1.6" height="0.8" />
      </g>
    )}
    {accessory === 'headset' && (
      <g stroke="#E2E8F0" strokeWidth="1.4" fill="none">
        <path d="M11.5 14a6.5 6.5 0 0 1 13 0" />
        <rect x="10.4" y="13" width="2" height="4" rx="1" fill="#E2E8F0" stroke="none" />
        <rect x="23.6" y="13" width="2" height="4" rx="1" fill="#E2E8F0" stroke="none" />
      </g>
    )}
    {accessory === 'cap' && (
      <path d="M11.5 11.8c1-3.5 3.6-5.2 6.5-5.2s5.5 1.7 6.5 5.2h3v1.6h-16v-1.6Z" fill="#F59E0B" />
    )}
  </svg>
);

export const CrashGameArena: React.FC<CrashGameArenaProps> = ({
  game,
  customImageUrl,
  balance,
  isLoggedIn = true,
  walletLedger = [],
  onWalletDelta,
  onSelectGame,
  onBackToCasino,
  onOpenWallet,
}) => {
  const crashBets = useCrashBets();
  const inPlayStake = crashBets ? crashBets.getGameInPlayStake(game.id) : 0;
  const [snap, setSnap] = useState<CrashRoundSnapshot>(() => getCrashRoundSnapshot(game.id));
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [liveOnlineCount, setLiveOnlineCount] = useState<number>(1482940);
  const [liveBetsTab, setLiveBetsTab] = useState<'all' | 'top'>('all');
  const [muted, setMuted] = useState<boolean>(() => isCasinoMuted());
  const [musicOn, setMusicOn] = useState<boolean>(() => isCrashMusicEnabled());
  const [copiedShare, setCopiedShare] = useState(false);
  const [panelTab, setPanelTab] = useState<{ 1: 'bet' | 'auto'; 2: 'bet' | 'auto' }>({
    1: 'bet',
    2: 'bet',
  });
  const [selectedFairRound, setSelectedFairRound] = useState<{
    roundNumber: number;
    multiplier: number;
    timestamp: string;
    mode: 'round' | 'info';
  } | null>(null);

  const prevRoundPhaseRef = useRef<{ gameId: string; roundKey: string; phase: CrashRoundPhase }>({
    gameId: game.id,
    roundKey: snap.roundKey,
    phase: snap.phase,
  });

  // Calibrate global server time & poll live server crash state (never exposing future crashPoint)
  useEffect(() => {
    syncServerClock();
    void pollServerCrashState(game.id);
    const interval = window.setInterval(() => {
      void pollServerCrashState(game.id);
    }, 130);
    const onControlUpdate = () => {
      void pollServerCrashState(game.id, true);
    };
    window.addEventListener('swaribet:casino-control-updated', onControlUpdate);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('swaribet:casino-control-updated', onControlUpdate);
    };
  }, [game.id]);

  // Auto-clear transient toast banner
  useEffect(() => {
    if (!statusMessage) return;
    const timer = window.setTimeout(() => setStatusMessage(null), 3500);
    return () => window.clearTimeout(timer);
  }, [statusMessage]);

  // Per-game synthesized music soundtrack + clean cleanup when leaving crash arena or switching game
  useEffect(() => {
    setStatusMessage(null);
    if (musicOn && !muted) {
      startCrashMusic(game.id);
    } else {
      stopCrashMusic();
    }
    return () => {
      stopCrashMusic();
    };
  }, [game.id, musicOn, muted]);

  // 60fps global deterministic timeline loop for active game
  useEffect(() => {
    let rafId = 0;

    // Reset phase tracker cleanly when switching games so we don't fire stale transition SFX
    const initial = getCrashRoundSnapshot(game.id);
    setSnap(initial);
    prevRoundPhaseRef.current = {
      gameId: game.id,
      roundKey: initial.roundKey,
      phase: initial.phase,
    };

    const tick = () => {
      const current = getCrashRoundSnapshot(game.id);
      setSnap(current);

      const prev = prevRoundPhaseRef.current;
      if (prev.gameId === game.id && prev.roundKey === current.roundKey && prev.phase !== current.phase) {
        if (prev.phase === 'waiting' && current.phase === 'flying') {
          playCrashLaunch(game.id);
        } else if (prev.phase === 'flying' && current.phase === 'crashed') {
          playCrashBoom(game.id);
        }
      }
      // Smooth continuous in-flight SFX (Aviator propeller/turbine, HelicopterX rotor chop, JetX afterburner, etc.)
      if (!muted && current.phase === 'flying') {
        updateCrashFlightLoop(game.id, current.multiplier, true);
      } else {
        stopCrashFlightLoop();
      }
      prevRoundPhaseRef.current = {
        gameId: game.id,
        roundKey: current.roundKey,
        phase: current.phase,
      };

      if (crashBets) {
        const msg = crashBets.tickAutoSettlement(game.id, game.title, onWalletDelta);
        if (msg) setStatusMessage(msg);
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      stopCrashFlightLoop();
    };
  }, [game.id, game.title, crashBets, onWalletDelta, muted]);

  // Subtle social crowd counter
  useEffect(() => {
    const tick = window.setInterval(() => {
      setLiveOnlineCount((prev) => prev + Math.floor(Math.random() * 680) - 310);
    }, 2800);
    return () => window.clearInterval(tick);
  }, []);

  const roundPlayers = useMemo(
    () => buildRoundPlayers(game.id, snap.roundIndex),
    [game.id, snap.roundIndex]
  );

  // Reactive panels pair from global CrashBetContext (persists when switching games!)
  const pair =
    (crashBets && crashBets.panelsByGame[game.id]) ||
    (crashBets && crashBets.getPanels(game.id, game.minBet));

  const fallbackPanel: CrashPanelState = {
    stake: Math.max(game.minBet, 100),
    placedRoundKey: null,
    queuedFromRoundKey: null,
    queuedForNextRound: false,
    cashedOutAt: null,
    lastWinAmount: null,
    autoCashOut: false,
    autoTarget: 2.0,
  };

  const panel1 = pair?.panel1 || fallbackPanel;
  const panel2 = pair?.panel2 || { ...fallbackPanel, stake: Math.max(game.minBet, 200), autoCashOut: true, autoTarget: 1.75 };

  const handlePlaceOrCashout = (which: 1 | 2) => {
    unlockCrashAudio();
    if (musicOn && !muted) {
      startCrashMusic(game.id);
    }
    if (!crashBets) return;
    const msg = crashBets.placeOrCashout(
      game.id,
      game.title,
      game.minBet,
      which,
      balance,
      isLoggedIn,
      onWalletDelta
    );
    if (msg !== null) {
      setStatusMessage(msg);
    } else {
      setStatusMessage(null);
    }
  };

  const renderPanel = (which: 1 | 2, panel: CrashPanelState) => {
    const isActiveThisRound = panel.placedRoundKey === snap.roundKey;
    const canCashOut = snap.phase === 'flying' && isActiveThisRound && panel.cashedOutAt === null;
    const isLocked =
      (snap.phase === 'waiting' && isActiveThisRound) ||
      canCashOut ||
      panel.queuedForNextRound;
    const potentialPayout = Math.round(panel.stake * snap.multiplier);
    const isNextRoundMode =
      snap.phase === 'crashed' ||
      (snap.phase === 'flying' && (!isActiveThisRound || panel.cashedOutAt !== null));

    const update = (updater: (prev: CrashPanelState) => CrashPanelState) => {
      crashBets?.updatePanel(game.id, game.minBet, which, updater);
    };

    const isAviator = game.id === 'aviator';
    const activeTab = panelTab[which];

    if (isAviator) {
      const stakeStep = panel.stake < 100 ? 10 : panel.stake < 500 ? 50 : 100;
      return (
        <div className="rounded-2xl p-3.5 sm:p-4 flex flex-col gap-3 border border-[#2B2C30] bg-[#1B1C1E] text-white shadow-[0_8px_24px_rgba(0,0,0,0.35)]">
          {/* Authentic Spribe Bet | Auto segmented switch */}
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center p-0.5 rounded-full bg-[#111214] border border-[#2A2B30]">
              <button
                type="button"
                onClick={() => setPanelTab((prev) => ({ ...prev, [which]: 'bet' }))}
                className={`px-5 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === 'bet'
                    ? 'bg-[#2C2D32] text-white shadow-sm'
                    : 'text-[#8C8F96] hover:text-white'
                }`}
              >
                Bet
              </button>
              <button
                type="button"
                onClick={() => setPanelTab((prev) => ({ ...prev, [which]: 'auto' }))}
                className={`px-5 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === 'auto'
                    ? 'bg-[#2C2D32] text-white shadow-sm'
                    : 'text-[#8C8F96] hover:text-white'
                }`}
              >
                Auto
              </button>
            </div>

            <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums">
              {panel.autoCashOut && activeTab === 'bet' && (
                <span className="text-[#94A3B8]">
                  Auto {panel.autoTarget.toFixed(2)}×
                </span>
              )}
              {panel.cashedOutAt !== null && panel.lastWinAmount !== null && (
                <span className="font-bold text-[#4ADE80]">
                  +{panel.lastWinAmount.toLocaleString()} KES ({panel.cashedOutAt.toFixed(2)}×)
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-12 gap-3 items-stretch">
            {/* Left Stake Stepper + 2x2 Quick Chips */}
            <div className="col-span-6 sm:col-span-5 flex flex-col gap-2">
              <div className="flex items-center justify-between rounded-full border border-[#34363C] bg-[#0D0E10] px-1.5 py-1 gap-1">
                <button
                  type="button"
                  disabled={isLocked}
                  onClick={() =>
                    update((p) => ({
                      ...p,
                      stake: Math.max(game.minBet, p.stake - stakeStep),
                    }))
                  }
                  aria-label="Decrease stake"
                  className="w-7 h-7 rounded-full border border-[#3B3D44] bg-[#1C1D21] hover:bg-[#2A2C32] font-bold text-sm text-white/90 disabled:opacity-40 cursor-pointer shrink-0 flex items-center justify-center"
                >
                  -
                </button>
                <input
                  type="number"
                  min={game.minBet}
                  step={10}
                  disabled={isLocked}
                  value={panel.stake}
                  onChange={(e) =>
                    update((p) => ({
                      ...p,
                      stake: Math.max(game.minBet, Number(e.target.value) || game.minBet),
                    }))
                  }
                  className="w-full bg-transparent text-sm sm:text-base font-display font-bold tabular-nums text-white focus:outline-none disabled:opacity-60 min-w-0 text-center"
                />
                <button
                  type="button"
                  disabled={isLocked}
                  onClick={() =>
                    update((p) => ({
                      ...p,
                      stake: p.stake + stakeStep,
                    }))
                  }
                  aria-label="Increase stake"
                  className="w-7 h-7 rounded-full border border-[#3B3D44] bg-[#1C1D21] hover:bg-[#2A2C32] font-bold text-sm text-white/90 disabled:opacity-40 cursor-pointer shrink-0 flex items-center justify-center"
                >
                  +
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {[100, 250, 1000, 5000].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    disabled={isLocked}
                    onClick={() => update((p) => ({ ...p, stake: amt }))}
                    className={`py-1 rounded-full text-[11px] font-mono font-semibold tabular-nums transition-colors disabled:opacity-45 cursor-pointer ${
                      panel.stake === amt
                        ? 'bg-[#2E3037] text-white border border-white/15'
                        : 'bg-[#121316] hover:bg-[#23252A] text-[#A1A5AE] border border-transparent'
                    }`}
                  >
                    {amt.toLocaleString()}
                  </button>
                ))}
              </div>
            </div>

            {/* Right Tall Vibrant Spribe Bet / Cash Out / Cancel CTA */}
            <button
              type="button"
              onClick={() => handlePlaceOrCashout(which)}
              className={`col-span-6 sm:col-span-7 rounded-2xl font-display font-extrabold flex flex-col items-center justify-center px-3 py-3 transition-all active:scale-[0.985] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                canCashOut
                  ? 'bg-gradient-to-b from-[#EB8C09] to-[#CC6B00] hover:from-[#F69814] hover:to-[#DC7604] border border-[#FCD34D]/65 text-white shadow-[0_6px_22px_rgba(235,140,9,0.42),inset_0_1px_0_rgba(255,255,255,0.35)]'
                  : panel.queuedForNextRound || (snap.phase === 'waiting' && isActiveThisRound)
                  ? 'bg-gradient-to-b from-[#D9162B] to-[#B40417] hover:from-[#EB1E34] hover:to-[#C6081D] border border-[#FCA5A5]/45 text-white shadow-[0_6px_20px_rgba(203,1,26,0.38),inset_0_1px_0_rgba(255,255,255,0.22)]'
                  : 'bg-gradient-to-b from-[#2EB80D] to-[#239307] hover:from-[#36C912] hover:to-[#29A80A] border border-[#86EFAC]/50 text-white shadow-[0_6px_22px_rgba(40,169,9,0.42),inset_0_1px_0_rgba(255,255,255,0.3)]'
              }`}
            >
              {canCashOut ? (
                <>
                  <span className="text-xs sm:text-sm font-bold uppercase tracking-wider opacity-95">
                    Cash Out
                  </span>
                  <span className="text-lg sm:text-xl font-black tabular-nums leading-tight mt-0.5">
                    {potentialPayout.toLocaleString()}.00 <span className="text-xs font-bold">KES</span>
                  </span>
                </>
              ) : panel.queuedForNextRound ? (
                <>
                  <span className="text-base sm:text-lg font-black uppercase tracking-wide">Cancel</span>
                  <span className="text-[11px] font-medium opacity-90 mt-0.5">Waiting for next round</span>
                </>
              ) : snap.phase === 'waiting' && isActiveThisRound ? (
                <>
                  <span className="text-base sm:text-lg font-black uppercase tracking-wide">Cancel</span>
                  <span className="text-xs font-mono font-bold tabular-nums opacity-90 mt-0.5">
                    {panel.stake.toFixed(2)} KES
                  </span>
                </>
              ) : (
                <>
                  <span className="text-base sm:text-lg font-black tracking-wide">Bet</span>
                  <span className="text-sm sm:text-base font-bold tabular-nums opacity-95 mt-0.5">
                    {panel.stake.toFixed(2)} <span className="text-xs">KES</span>
                  </span>
                  {isNextRoundMode && (
                    <span className="text-[10px] font-semibold uppercase tracking-wider opacity-85 mt-0.5">
                      Next Round
                    </span>
                  )}
                </>
              )}
            </button>
          </div>

          {/* Auto Cash Out Drawer when Auto tab is selected */}
          {activeTab === 'auto' && (
            <div className="pt-2.5 border-t border-[#2A2B30] flex items-center justify-between gap-3 flex-wrap">
              <label className="inline-flex items-center gap-2.5 text-xs font-semibold text-[#D4D6DC] cursor-pointer">
                <input
                  type="checkbox"
                  checked={panel.autoCashOut}
                  disabled={isLocked}
                  onChange={(e) => update((p) => ({ ...p, autoCashOut: e.target.checked }))}
                  className="w-4 h-4 accent-[#28A909] rounded cursor-pointer"
                />
                <span>Auto Cash Out</span>
              </label>

              <div className="inline-flex items-center gap-1.5 rounded-full bg-[#0D0E10] border border-[#34363C] px-3 py-1">
                <input
                  type="number"
                  step="0.1"
                  min="1.1"
                  max="100"
                  disabled={isLocked || !panel.autoCashOut}
                  value={panel.autoTarget}
                  onChange={(e) =>
                    update((p) => ({
                      ...p,
                      autoTarget: Math.max(1.1, Number(e.target.value) || 1.1),
                    }))
                  }
                  className="w-14 bg-transparent font-mono text-xs font-bold tabular-nums text-white text-right focus:outline-none disabled:opacity-45"
                />
                <span className="text-xs font-bold text-[#94A3B8]">×</span>
              </div>
            </div>
          )}
        </div>
      );
    }

    return (
      <div
        className="rounded-2xl p-3.5 sm:p-4 flex flex-col gap-3 bg-gradient-to-b from-[#131A26] to-[#0D131D] border shadow-xl"
        style={{ borderColor: `${game.accentColor}40` }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center rounded-full bg-[#090D14] p-0.5 border border-white/10">
            {(['bet', 'auto'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setPanelTab((prev) => ({ ...prev, [which]: tab }))}
                className={`px-4 py-1 rounded-full text-xs font-bold capitalize transition-colors cursor-pointer ${
                  activeTab === tab
                    ? 'text-slate-950 shadow'
                    : 'text-slate-400 hover:text-white'
                }`}
                style={activeTab === tab ? { backgroundColor: game.accentColor } : undefined}
              >
                {tab === 'bet' ? 'Bet' : 'Auto'}
              </button>
            ))}
          </div>
          {panel.cashedOutAt !== null && panel.lastWinAmount !== null ? (
            <span className="text-[11px] font-mono font-bold text-emerald-400 tabular-nums">
              +KSh {panel.lastWinAmount.toLocaleString()} ({panel.cashedOutAt.toFixed(2)}×)
            </span>
          ) : (
            <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
              Deck {which}
            </span>
          )}
        </div>

        <div className="grid grid-cols-12 gap-3 items-stretch">
          <div className="col-span-6 sm:col-span-5 flex flex-col justify-between gap-2">
            <div className="flex items-center rounded-xl border border-white/15 bg-[#080C13] px-1.5 py-1 gap-1">
              <button
                type="button"
                disabled={isLocked}
                onClick={() =>
                  update((p) => ({
                    ...p,
                    stake: Math.max(game.minBet, p.stake - 50),
                  }))
                }
                aria-label="Decrease stake"
                className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/15 font-bold text-sm text-white disabled:opacity-40 cursor-pointer shrink-0"
              >
                −
              </button>
              <input
                type="number"
                min={game.minBet}
                step={10}
                disabled={isLocked}
                value={panel.stake}
                onChange={(e) =>
                  update((p) => ({
                    ...p,
                    stake: Math.max(game.minBet, Number(e.target.value) || game.minBet),
                  }))
                }
                className="w-full bg-transparent text-sm font-mono font-black tabular-nums text-white focus:outline-none disabled:opacity-60 min-w-0 text-center"
              />
              <button
                type="button"
                disabled={isLocked}
                onClick={() =>
                  update((p) => ({
                    ...p,
                    stake: p.stake + 50,
                  }))
                }
                aria-label="Increase stake"
                className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/15 font-bold text-sm text-white disabled:opacity-40 cursor-pointer shrink-0"
              >
                +
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {[50, 100, 500, 1000].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  disabled={isLocked}
                  onClick={() => update((p) => ({ ...p, stake: amt }))}
                  className={`py-1 rounded-lg text-[11px] font-mono font-bold tabular-nums border transition-colors disabled:opacity-45 cursor-pointer ${
                    panel.stake === amt
                      ? 'bg-white/15 border-white/30 text-white'
                      : 'bg-[#090D14] border-white/5 hover:border-white/20 text-slate-300'
                  }`}
                >
                  {amt.toLocaleString()}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => handlePlaceOrCashout(which)}
            className={`col-span-6 sm:col-span-7 rounded-2xl font-display font-black text-sm flex flex-col items-center justify-center px-3 py-3 transition-all active:scale-[0.985] cursor-pointer shadow-lg ${
              canCashOut
                ? 'bg-gradient-to-b from-amber-400 to-amber-600 hover:from-amber-300 hover:to-amber-500 text-slate-950 border border-amber-200/70'
                : panel.queuedForNextRound || (snap.phase === 'waiting' && isActiveThisRound)
                ? 'bg-gradient-to-b from-rose-500 to-rose-700 hover:from-rose-400 hover:to-rose-600 text-white border border-rose-300/40'
                : 'bg-gradient-to-b from-emerald-500 to-emerald-700 hover:from-emerald-400 hover:to-emerald-600 text-white border border-emerald-300/40'
            }`}
          >
            {canCashOut ? (
              <>
                <span className="text-xs font-bold uppercase tracking-wider">Cash Out</span>
                <span className="font-mono text-lg font-black tabular-nums mt-0.5">
                  KSh {potentialPayout.toLocaleString()}
                </span>
              </>
            ) : panel.queuedForNextRound ? (
              <>
                <span className="text-base font-black uppercase">Cancel</span>
                <span className="text-[11px] opacity-90">Queued next flight</span>
              </>
            ) : snap.phase === 'waiting' && isActiveThisRound ? (
              <>
                <span className="text-base font-black uppercase">Cancel</span>
                <span className="text-xs opacity-90 font-mono tabular-nums">
                  KSh {panel.stake.toLocaleString()}
                </span>
              </>
            ) : (
              <>
                <span className="text-base font-black tracking-wide">BET</span>
                <span className="text-xs opacity-95 font-mono font-bold tabular-nums mt-0.5">
                  {isNextRoundMode
                    ? `Next Round · KSh ${panel.stake.toLocaleString()}`
                    : `KSh ${panel.stake.toLocaleString()}`}
                </span>
              </>
            )}
          </button>
        </div>

        {activeTab === 'auto' && (
          <div className="pt-2.5 border-t border-white/10 flex items-center justify-between gap-3 flex-wrap">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={panel.autoCashOut}
                disabled={isLocked}
                onChange={(e) => update((p) => ({ ...p, autoCashOut: e.target.checked }))}
                className="w-4 h-4 accent-emerald-500 rounded cursor-pointer"
              />
              <span>Auto Cash Out</span>
            </label>
            <div className="inline-flex items-center gap-1.5 rounded-lg bg-[#080C13] border border-white/15 px-3 py-1">
              <input
                type="number"
                step="0.1"
                min="1.1"
                max="100"
                disabled={isLocked || !panel.autoCashOut}
                value={panel.autoTarget}
                onChange={(e) =>
                  update((p) => ({
                    ...p,
                    autoTarget: Math.max(1.1, Number(e.target.value) || 1.1),
                  }))
                }
                className="w-14 bg-transparent font-mono text-xs font-bold tabular-nums text-white text-right focus:outline-none disabled:opacity-45"
              />
              <span className="text-xs font-bold text-slate-400">×</span>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      className="flex flex-col gap-5"
      onPointerDown={() => {
        unlockCrashAudio();
        if (musicOn && !muted) startCrashMusic(game.id);
      }}
    >
      {/* Compact Controls & History Strip (no repeated header/balance) */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121A27] p-3.5 sm:p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2.5 flex-wrap">
            <button
              type="button"
              onClick={onBackToCasino}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Casino
            </button>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => {
                unlockCrashAudio();
                const next = !musicOn;
                setCrashMusicEnabled(next, game.id);
                setMusicOn(next);
              }}
              aria-label={musicOn ? 'Mute game music' : 'Play game music'}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                musicOn && !muted
                  ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                  : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-500 dark:text-slate-400'
              }`}
            >
              <Music className="w-3.5 h-3.5" />
              <span>{musicOn && !muted ? 'Music On' : 'Music Off'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                unlockCrashAudio();
                const next = !muted;
                setCasinoMuted(next);
                setMuted(next);
                if (next) {
                  stopCrashMusic();
                } else if (musicOn) {
                  startCrashMusic(game.id);
                }
              }}
              aria-label={muted ? 'Unmute sounds' : 'Mute sounds'}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={async () => {
                const shareUrl = `${window.location.origin}${game.playPath}`;
                try {
                  if (navigator.share) {
                    await navigator.share({
                      title: `${game.title} — SwariBet Crash`,
                      text: game.tagline,
                      url: shareUrl,
                    });
                  } else if (navigator.clipboard) {
                    await navigator.clipboard.writeText(shareUrl);
                  }
                } catch {
                  // Ignore cancelled share
                }
                setCopiedShare(true);
                window.setTimeout(() => setCopiedShare(false), 2000);
              }}
              aria-label={`Share ${game.title}`}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              {copiedShare ? (
                <Check className="w-3.5 h-3.5 text-emerald-500" />
              ) : (
                <Share2 className="w-3.5 h-3.5" />
              )}
              <span>{copiedShare ? 'Copied' : 'Share'}</span>
            </button>

            {statusMessage && (
              <div
                className={`text-xs font-semibold flex items-center gap-2 ${
                  statusMessage.includes('Insufficient') || statusMessage.includes('Minimum')
                    ? 'text-rose-500'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                <span>{statusMessage}</span>
                {statusMessage.includes('Insufficient') && onOpenWallet && (
                  <button
                    type="button"
                    onClick={onOpenWallet}
                    className="underline text-emerald-600 dark:text-emerald-400 hover:opacity-80 cursor-pointer"
                  >
                    Deposit M-Pesa
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Synchronized Recent Multipliers (Click any multiplier to inspect its unique Round & SHA512 hash) */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-2.5 border-t border-slate-200 dark:border-slate-800 bg-[#0E121B] -mx-3.5 sm:-mx-4 -mb-3.5 sm:-mb-4 px-3.5 sm:px-4 py-2 rounded-b-xl">
          <button
            type="button"
            onClick={() => {
              const latestVal = snap.history[0] ?? 1.95;
              const rn = buildRoundNumber(game.id, snap.roundIndex, 1);
              setSelectedFairRound({
                roundNumber: rn,
                multiplier: latestVal,
                timestamp: formatRoundTimeHHMMSS(Date.now() - 14_000),
                mode: 'info',
              });
            }}
            title="What is Provably Fair?"
            aria-label="What is Provably Fair?"
            className="inline-flex items-center gap-1 px-2 py-1 rounded-full border border-[#38D11A]/40 bg-[#1B3316] hover:bg-[#24441D] text-[10px] font-bold text-[#86EFAC] shrink-0 cursor-pointer transition-colors"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-[#4ADE80]" />
            <span className="hidden sm:inline">Fair</span>
          </button>

          {snap.history.map((val, idx) => {
            const roundNum = buildRoundNumber(game.id, snap.roundIndex, idx + 1);
            const approxMs = Date.now() - (idx + 1) * 14_000;
            return (
              <button
                key={`${snap.roundIndex}-${idx}-${val}`}
                type="button"
                onClick={() =>
                  setSelectedFairRound({
                    roundNumber: roundNum,
                    multiplier: val,
                    timestamp: formatRoundTimeHHMMSS(approxMs),
                    mode: 'round',
                  })
                }
                title={`Round ${roundNum} — Click to view SHA512 hash`}
                className={`px-2 py-0.5 rounded-full font-mono text-xs font-bold tabular-nums shrink-0 cursor-pointer border border-transparent hover:border-white/25 hover:bg-white/10 active:scale-95 transition-all ${
                  val >= 10
                    ? 'text-[#F472B6]'
                    : val >= 2
                    ? 'text-[#B48EFF]'
                    : 'text-[#34B4FF]'
                }`}
              >
                {val.toFixed(2)}×
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Arena + Dual Bet Panels */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-8 flex flex-col gap-4">
          <CrashVisualStage
            game={game}
            customImageUrl={customImageUrl}
            phase={snap.phase}
            multiplier={snap.multiplier}
            countdown={snap.countdown}
            waitProgress={snap.waitProgress}
            elapsedFlightSec={snap.elapsedFlightSec}
          />

          {/* Dual Bet Panels */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {renderPanel(1, panel1)}
            {renderPanel(2, panel2)}
          </div>
        </div>

        {/* Live Round Players Table */}
        <div className="xl:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121A27] overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                {game.title} Live Bets
              </div>
              <div className="text-[11px] font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                {liveOnlineCount.toLocaleString()} players online
              </div>
            </div>
            <div className="flex items-center gap-1 border border-slate-200 dark:border-slate-700 rounded-lg p-0.5 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setLiveBetsTab('all')}
                className={`px-2.5 py-1 rounded-md cursor-pointer ${
                  liveBetsTab === 'all'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                All Bets
              </button>
              <button
                type="button"
                onClick={() => setLiveBetsTab('top')}
                className={`px-2.5 py-1 rounded-md cursor-pointer ${
                  liveBetsTab === 'top'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                Top Wins
              </button>
            </div>
          </div>

          <div className="grid grid-cols-12 px-4 py-2 border-b border-slate-100 dark:border-slate-800/80 text-[11px] text-slate-500 dark:text-slate-400 font-medium">
            <span className="col-span-5">Player</span>
            <span className="col-span-3 text-right">Stake</span>
            <span className="col-span-4 text-right">Cash Out</span>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs max-h-[450px] overflow-y-auto">
            {liveBetsTab === 'all' ? (
              <>
                {(panel1.placedRoundKey === snap.roundKey || panel1.queuedForNextRound) && (
                  <div className="grid grid-cols-12 items-center px-4 py-2.5 bg-emerald-500/10 font-semibold text-slate-900 dark:text-white">
                    <div className="col-span-5 flex items-center gap-2 min-w-0">
                      <PlayerAvatar skin="#8D5524" shirt="#10B981" bg="#065F46" accessory="headset" />
                      <div className="truncate">
                        <div className="truncate">You (Panel 1)</div>
                        <div className="text-[10px] text-emerald-600 dark:text-emerald-400 font-normal">
                          Active ticket
                        </div>
                      </div>
                    </div>
                    <span className="col-span-3 text-right font-mono tabular-nums">
                      KSh {panel1.stake.toLocaleString()}
                    </span>
                    <span className="col-span-4 text-right font-mono tabular-nums text-emerald-500">
                      {panel1.queuedForNextRound
                        ? 'Next Round'
                        : panel1.cashedOutAt
                        ? `${panel1.cashedOutAt.toFixed(2)}× · KSh ${Math.round(panel1.stake * panel1.cashedOutAt).toLocaleString()}`
                        : 'In Flight'}
                    </span>
                  </div>
                )}
                {(panel2.placedRoundKey === snap.roundKey || panel2.queuedForNextRound) && (
                  <div className="grid grid-cols-12 items-center px-4 py-2.5 bg-emerald-500/10 font-semibold text-slate-900 dark:text-white">
                    <div className="col-span-5 flex items-center gap-2 min-w-0">
                      <PlayerAvatar skin="#8D5524" shirt="#F59E0B" bg="#78350F" accessory="glasses" />
                      <div className="truncate">
                        <div className="truncate">You (Panel 2)</div>
                        <div className="text-[10px] text-emerald-600 dark:text-emerald-400 font-normal">
                          Active ticket
                        </div>
                      </div>
                    </div>
                    <span className="col-span-3 text-right font-mono tabular-nums">
                      KSh {panel2.stake.toLocaleString()}
                    </span>
                    <span className="col-span-4 text-right font-mono tabular-nums text-emerald-500">
                      {panel2.queuedForNextRound
                        ? 'Next Round'
                        : panel2.cashedOutAt
                        ? `${panel2.cashedOutAt.toFixed(2)}× · KSh ${Math.round(panel2.stake * panel2.cashedOutAt).toLocaleString()}`
                        : 'In Flight'}
                    </span>
                  </div>
                )}
                {roundPlayers.map((row) => {
                  const hit =
                    snap.phase === 'flying'
                      ? snap.multiplier >= row.target
                      : snap.phase === 'crashed' &&
                        snap.crashPoint !== null &&
                        snap.multiplier >= row.target &&
                        row.target <= snap.crashPoint;
                  const winAmt = Math.round(row.stake * row.target);
                  return (
                    <div
                      key={row.id}
                      className={`grid grid-cols-12 items-center px-4 py-2 text-slate-700 dark:text-slate-300 ${
                        hit ? 'bg-emerald-500/5' : ''
                      }`}
                    >
                      <div className="col-span-5 flex items-center gap-2.5 min-w-0">
                        <PlayerAvatar
                          skin={row.skin}
                          shirt={row.shirt}
                          bg={row.bg}
                          accessory={row.accessory}
                        />
                        <div className="min-w-0">
                          <div className="font-mono text-[11px] font-semibold text-slate-800 dark:text-slate-100 truncate">
                            {row.label}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">{row.subLabel}</div>
                        </div>
                      </div>
                      <span className="col-span-3 text-right font-mono tabular-nums text-[11px]">
                        KSh {row.stake.toLocaleString()}
                      </span>
                      <span
                        className={`col-span-4 text-right font-mono tabular-nums text-[11px] ${
                          hit
                            ? 'text-emerald-600 dark:text-emerald-400 font-bold'
                            : 'text-slate-400'
                        }`}
                      >
                        {hit ? `${row.target.toFixed(2)}× · KSh ${winAmt.toLocaleString()}` : '—'}
                      </span>
                    </div>
                  );
                })}
              </>
            ) : (
              TOP_WINS_DATA.map((row) => {
                const pal = AVATAR_PALETTES[row.palIdx % AVATAR_PALETTES.length];
                const winAmt = Math.round(row.stake * row.mult);
                return (
                  <div
                    key={row.id}
                    className="grid grid-cols-12 items-center px-4 py-2.5 text-slate-700 dark:text-slate-300"
                  >
                    <div className="col-span-5 flex items-center gap-2.5 min-w-0">
                      <PlayerAvatar
                        skin={pal.skin}
                        shirt={pal.shirt}
                        bg={pal.bg}
                        accessory={pal.accessory}
                      />
                      <div className="min-w-0">
                        <div className="font-mono text-[11px] font-semibold text-slate-800 dark:text-slate-100 truncate">
                          {row.label}
                        </div>
                        <div className="text-[10px] text-slate-400 truncate">{row.subLabel}</div>
                      </div>
                    </div>
                    <span className="col-span-3 text-right font-mono tabular-nums text-[11px]">
                      KSh {row.stake.toLocaleString()}
                    </span>
                    <span className="col-span-4 text-right font-mono tabular-nums text-[11px] text-amber-500 font-bold">
                      {row.mult.toFixed(2)}× · KSh {winAmt.toLocaleString()}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Provably Fair Round Verification & SHA512 Hash Modal */}
      {selectedFairRound && (
        <ProvablyFairRoundModal
          isOpen={true}
          initialMode={selectedFairRound.mode}
          gameId={game.id}
          gameTitle={game.title}
          roundNumber={selectedFairRound.roundNumber}
          multiplier={selectedFairRound.multiplier}
          timestamp={selectedFairRound.timestamp}
          onClose={() => setSelectedFairRound(null)}
        />
      )}
    </div>
  );
};
