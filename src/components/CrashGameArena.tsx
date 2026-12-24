import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Banknote,
  Check,
  Coins,
  Fan,
  FileText,
  HelpCircle,
  History,
  Home,
  Menu,
  Music,
  RefreshCw,
  Share2,
  ShieldCheck,
  Star,
  UserRound,
  Volume2,
  VolumeX,
  Wallet,
} from 'lucide-react';
import { CrashPanelState, useCrashBets } from '../context/CrashBetContext';
import { CasinoGame, CasinoWalletMode, WalletLedgerEntry } from '../types/sportsbook';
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
  getCrashLiveRoomSnapshot,
  getCrashRoundSnapshot,
  pollServerCrashState,
  syncServerClock,
} from '../utils/crashScheduleEngine';
import {
  getCachedDemoState,
  refillDemoWalletServer,
  sendCrashPresence,
  sendDemoWalletDelta,
  ServerCrashLiveRoom,
  subscribeDemoWallet,
} from '../utils/casinoControlClient';
import { auth } from '../firebase';
import { safeParseJson } from '../utils/safeFetch';
import { buildRoundNumber, formatRoundTimeHHMMSS } from '../utils/provablyFair';
import { CrashChatPanel } from './games/CrashChatPanel';
import { CrashFreeBetItem, CrashMenuModal, CrashMenuModalType } from './games/CrashMenuModal';
import { CrashVisualStage } from './games/CrashVisualStage';
import { ProvablyFairRoundModal } from './games/ProvablyFairRoundModal';

const WALLET_MODE_KEY = 'swaribet_casino_wallet_mode';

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

const AVATAR_PALETTES = [
  { imgUrl: '/images/avatars/avatar_1.jpg', skin: '#8D5524', shirt: '#10B981', bg: '#064E3B', accessory: 'glasses' as const },
  { imgUrl: '/images/avatars/avatar_2.jpg', skin: '#6F4222', shirt: '#F59E0B', bg: '#78350F', accessory: 'headset' as const },
  { imgUrl: '/images/avatars/avatar_3.jpg', skin: '#C68642', shirt: '#3B82F6', bg: '#1E3A8A', accessory: 'cap' as const },
  { imgUrl: '/images/avatars/avatar_4.jpg', skin: '#5C3824', shirt: '#EC4899', bg: '#831843', accessory: 'none' as const },
  { imgUrl: '/images/avatars/avatar_5.jpg', skin: '#A66E4E', shirt: '#8B5CF6', bg: '#4C1D95', accessory: 'glasses' as const },
  { imgUrl: '/images/avatars/avatar_6.jpg', skin: '#7B4B2A', shirt: '#EF4444', bg: '#7F1D1D', accessory: 'headset' as const },
  { imgUrl: '/images/avatars/avatar_7.jpg', skin: '#B57B4C', shirt: '#14B8A6', bg: '#134E4A', accessory: 'none' as const },
  { imgUrl: '/images/avatars/avatar_8.jpg', skin: '#683D24', shirt: '#0EA5E9', bg: '#0C4A6E', accessory: 'cap' as const },
];

function hashGameKey(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i += 1) {
    h = (h * 31 + id.charCodeAt(i)) >>> 0;
  }
  return h;
}

interface SimCrashBet {
  id: string;
  label: string;
  avatarIdx: number;
  stake: number;
  entryThreshold: number;
  targetMult: number;
}

interface SimTopWin {
  id: string;
  label: string;
  avatarIdx: number;
  stake: number;
  mult: number;
  winAmount: number;
}

const SIM_HANDLE_PREFIXES = [
  'kev_', 'bri_', 'faith_', 'den_', 'joy_', 'ali_', 'mike_', 'shiko_',
  'omosh_', 'nanc_', 'tasha_', 'kibet_', 'manu_', 'vick_', 'zack_', 'wambu_',
  'chege_', 'njeri_', 'otero_', 'lisa_', 'sam_', 'peter_', 'grace_', 'danny_',
];

const SIM_STAKE_POOL = [
  20, 30, 50, 50, 100, 100, 150, 200, 250, 300, 500, 500, 750, 1000, 1200, 1500, 2000, 2500, 3000, 5000, 7500, 10000,
];

function createSeededRng(seedNum: number): () => number {
  let state = (seedNum ^ 0x9e3779b9) >>> 0 || 1;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildSimulatedRoundCrowd(gameId: string, roundSeed: string): {
  bets: SimCrashBet[];
  onlineCount: number;
} {
  const rng = createSeededRng(hashGameKey(`${gameId}:${roundSeed}`));
  const totalBets = 185 + Math.floor(rng() * 165); // 185 - 349 active crowd bets
  const onlineCount = totalBets + 75 + Math.floor(rng() * 140); // ~260 - 560 online
  const bets: SimCrashBet[] = [];

  for (let i = 0; i < totalBets; i += 1) {
    const prefix = SIM_HANDLE_PREFIXES[Math.floor(rng() * SIM_HANDLE_PREFIXES.length)];
    const digits = String(100 + Math.floor(rng() * 899));
    const masked = `${prefix.slice(0, 2)}***${digits}`;
    const stake = SIM_STAKE_POOL[Math.floor(rng() * SIM_STAKE_POOL.length)];
    const roll = rng();
    const targetMult =
      roll < 0.35
        ? Number((1.15 + rng() * 0.7).toFixed(2))
        : roll < 0.72
        ? Number((1.85 + rng() * 2.1).toFixed(2))
        : roll < 0.92
        ? Number((4.0 + rng() * 8.5).toFixed(2))
        : Number((12.5 + rng() * 48.0).toFixed(2));
    const entryThreshold = Number((rng() * 0.92).toFixed(3));
    bets.push({
      id: `sim_${roundSeed}_${i}`,
      label: masked,
      avatarIdx: Math.floor(rng() * AVATAR_PALETTES.length),
      stake,
      entryThreshold,
      targetMult,
    });
  }
  bets.sort((a, b) => b.stake - a.stake);
  return { bets, onlineCount };
}

function buildSimulatedTopWins(gameId: string, anchorIndex: number): SimTopWin[] {
  const rng = createSeededRng(hashGameKey(`${gameId}:top:${Math.floor(anchorIndex / 3)}`));
  const rows: SimTopWin[] = [];
  for (let i = 0; i < 18; i += 1) {
    const prefix = SIM_HANDLE_PREFIXES[Math.floor(rng() * SIM_HANDLE_PREFIXES.length)];
    const digits = String(100 + Math.floor(rng() * 899));
    const stake = [500, 1000, 1500, 2000, 3000, 5000, 10000][Math.floor(rng() * 7)];
    const mult = Number((12 + rng() * 140).toFixed(2));
    rows.push({
      id: `sim_top_${gameId}_${i}`,
      label: `${prefix.slice(0, 2)}***${digits}`,
      avatarIdx: Math.floor(rng() * AVATAR_PALETTES.length),
      stake,
      mult,
      winAmount: Math.round(stake * mult),
    });
  }
  rows.sort((a, b) => b.winAmount - a.winAmount);
  return rows;
}

const PlayerAvatar: React.FC<{
  imgUrl?: string;
  alt?: string;
  sizeClass?: string;
  skin?: string;
  shirt?: string;
  bg?: string;
  accessory?: 'none' | 'glasses' | 'headset' | 'cap';
}> = ({ imgUrl, alt = '', sizeClass = 'w-7 h-7', bg = '#1E293B' }) => (
  <img
    src={imgUrl || AVATAR_PALETTES[0].imgUrl}
    alt={alt}
    width={28}
    height={28}
    loading="lazy"
    style={{ backgroundColor: bg }}
    className={`${sizeClass} rounded-full object-cover shrink-0 border border-white/15`}
    aria-hidden={alt === '' ? true : undefined}
  />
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
  const [localDemoBalance, setLocalDemoBalance] = useState<number>(
    () => getCachedDemoState().wallet?.balance ?? 10000
  );
  const localDemoBalanceRef = useRef<number>(localDemoBalance);
  localDemoBalanceRef.current = localDemoBalance;
  const [refillingDemo, setRefillingDemo] = useState(false);

  const [walletMode, setWalletMode] = useState<CasinoWalletMode>(() => {
    if (typeof window !== 'undefined') {
      const saved = window.sessionStorage.getItem(WALLET_MODE_KEY);
      if (saved === 'demo' || saved === 'real') return saved;
    }
    return isLoggedIn && balance > 0 ? 'real' : 'demo';
  });

  useEffect(() => {
    return subscribeDemoWallet((w) => {
      if (w) {
        setLocalDemoBalance(w.balance);
      }
    });
  }, []);

  const effectiveBalance = walletMode === 'demo' ? localDemoBalance : balance;
  const effectiveIsLoggedIn = walletMode === 'demo' ? true : isLoggedIn;

  const balanceRef = useRef<number>(balance);
  balanceRef.current = balance;
  const effectiveBalanceRef = useRef<number>(effectiveBalance);
  effectiveBalanceRef.current = effectiveBalance;

  const [snap, setSnap] = useState<CrashRoundSnapshot>(() => getCrashRoundSnapshot(game.id));
  const [liveRoom, setLiveRoom] = useState<ServerCrashLiveRoom | null>(() =>
    getCrashLiveRoomSnapshot(game.id)
  );
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [liveBetsTab, setLiveBetsTab] = useState<'all' | 'previous' | 'top'>('all');
  const [muted, setMuted] = useState<boolean>(() => isCasinoMuted());
  const [musicOn, setMusicOn] = useState<boolean>(() => isCrashMusicEnabled());
  const [animationOn, setAnimationOn] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem('swaribet_crash_animation');
      return saved === null ? true : saved === '1';
    } catch {
      return true;
    }
  });
  const [menuOpen, setMenuOpen] = useState(false);
  const [avatarPickerOpen, setAvatarPickerOpen] = useState(false);
  const [avatarIdx, setAvatarIdx] = useState<number>(() => {
    try {
      const saved = Number(window.localStorage.getItem('swaribet_crash_avatar'));
      return Number.isFinite(saved) && saved >= 0 ? saved % AVATAR_PALETTES.length : 3;
    } catch {
      return 3;
    }
  });
  const [activeMenuModal, setActiveMenuModal] = useState<CrashMenuModalType>(null);
  const [copiedShare, setCopiedShare] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [panelTab, setPanelTab] = useState<{ 1: 'bet' | 'auto'; 2: 'bet' | 'auto' }>({
    1: 'bet',
    2: 'bet',
  });
  const [stakeDraft, setStakeDraft] = useState<{ 1: string | null; 2: string | null }>({
    1: null,
    2: null,
  });
  const effectiveMinStake = Math.max(10, game.minBet);
  const [selectedFairRound, setSelectedFairRound] = useState<{
    roundNumber: number;
    multiplier: number;
    timestamp: string;
    mode: 'round' | 'info';
  } | null>(null);
  const [freeBets, setFreeBets] = useState<CrashFreeBetItem[]>([]);
  const [usingFreeBetId, setUsingFreeBetId] = useState<string | null>(null);

  const handleDemoWalletDelta = useCallback(
    (delta: number, label: string, multiplier?: number): boolean => {
      if (delta < 0 && localDemoBalanceRef.current + delta < 0) {
        return false;
      }
      const nextVal = Math.max(0, Math.round((localDemoBalanceRef.current + delta) * 100) / 100);
      localDemoBalanceRef.current = nextVal;
      setLocalDemoBalance(nextVal);
      void sendDemoWalletDelta({
        delta,
        gameId: game.id,
        gameTitle: game.title,
        engine: 'crash',
        label,
        multiplier,
      });
      return true;
    },
    [game.id, game.title]
  );

  const handleEffectiveWalletDelta = useCallback(
    (delta: number, label: string): boolean => {
      if (walletMode === 'demo') {
        return handleDemoWalletDelta(delta, label);
      }
      return onWalletDelta(delta, label);
    },
    [walletMode, handleDemoWalletDelta, onWalletDelta]
  );

  const handleRefillDemo = async () => {
    if (refillingDemo) return;
    setRefillingDemo(true);
    const res = await refillDemoWalletServer();
    if (res.ok && res.wallet) {
      setLocalDemoBalance(res.wallet.balance);
      setStatusMessage('Demo practice balance refilled to 10,000 DEMO.');
    }
    setRefillingDemo(false);
  };

  const fetchFreeBets = useCallback(async () => {
    if (!isLoggedIn || !auth.currentUser) {
      setFreeBets([]);
      return;
    }
    try {
      const token = await auth.currentUser.getIdToken();
      const res = await fetch(`/api/crash/free-bets?gameId=${encodeURIComponent(game.id)}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      const json = await safeParseJson<{ ok?: boolean; freeBets?: CrashFreeBetItem[] }>(res);
      if (res.ok && json?.ok && Array.isArray(json.freeBets)) {
        setFreeBets(json.freeBets);
      }
    } catch {
      // ignore transient error
    }
  }, [isLoggedIn, game.id]);

  useEffect(() => {
    void fetchFreeBets();
    const onRefresh = () => void fetchFreeBets();
    window.addEventListener('swaribet:crash-free-bets', onRefresh);
    return () => window.removeEventListener('swaribet:crash-free-bets', onRefresh);
  }, [fetchFreeBets]);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
        setAvatarPickerOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        setAvatarPickerOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [menuOpen]);

  const toggleSound = () => {
    unlockCrashAudio();
    const next = !muted;
    setCasinoMuted(next);
    setMuted(next);
    if (next) {
      stopCrashMusic();
    } else if (musicOn) {
      startCrashMusic(game.id);
    }
  };

  const toggleMusic = () => {
    unlockCrashAudio();
    const next = !musicOn;
    setCrashMusicEnabled(next, game.id);
    setMusicOn(next);
  };

  const toggleAnimation = () => {
    setAnimationOn((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('swaribet_crash_animation', next ? '1' : '0');
      } catch {
        // Ignore storage error
      }
      return next;
    });
  };

  const selectAvatar = (idx: number) => {
    setAvatarIdx(idx);
    try {
      window.localStorage.setItem('swaribet_crash_avatar', String(idx));
    } catch {
      // Ignore storage error
    }
  };

  const prevRoundPhaseRef = useRef<{ gameId: string; roundKey: string; phase: CrashRoundPhase }>({
    gameId: game.id,
    roundKey: snap.roundKey,
    phase: snap.phase,
  });

  // Calibrate global server time & poll live server crash state + real multi-user room counts
  useEffect(() => {
    syncServerClock();
    setLiveRoom(getCrashLiveRoomSnapshot(game.id));
    sendCrashPresence(game.id, false);
    void pollServerCrashState(game.id, true);

    const interval = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      void pollServerCrashState(game.id);
    }, 450);

    const onControlUpdate = () => {
      void pollServerCrashState(game.id, true);
    };
    const onLiveRoomEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<{ gameId?: string; liveRoom?: ServerCrashLiveRoom }>).detail;
      if (detail?.gameId === game.id && detail.liveRoom) {
        setLiveRoom(detail.liveRoom);
      }
    };
    const onLiveRoomPing = (ev: Event) => {
      const detail = (ev as CustomEvent<{ gameId?: string }>).detail;
      if (!detail?.gameId || detail.gameId === game.id) {
        void pollServerCrashState(game.id, true);
      }
    };
    const onPageHide = () => {
      sendCrashPresence(game.id, true);
    };

    window.addEventListener('swaribet:casino-control-updated', onControlUpdate);
    window.addEventListener('swaribet:crash-live-room', onLiveRoomEvent);
    window.addEventListener('swaribet:crash-live-room-ping', onLiveRoomPing);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('beforeunload', onPageHide);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('swaribet:casino-control-updated', onControlUpdate);
      window.removeEventListener('swaribet:crash-live-room', onLiveRoomEvent);
      window.removeEventListener('swaribet:crash-live-room-ping', onLiveRoomPing);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('beforeunload', onPageHide);
      sendCrashPresence(game.id, true);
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

  // Global deterministic timeline loop: audio & auto-settlement run at full frame cadence while heavy React list/panel re-renders stay throttled (60fps visual stage updates directly via refs & WebGL)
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

    let lastSetSnapMs = 0;
    let lastAudioMs = 0;
    let lastSnapKey = `${initial.roundKey}:${initial.phase}:${initial.multiplier.toFixed(2)}:${initial.countdown}`;

    const tick = () => {
      if (typeof document !== 'undefined' && document.hidden) {
        rafId = window.requestAnimationFrame(tick);
        return;
      }
      const current = getCrashRoundSnapshot(game.id);
      const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const nextKey = `${current.roundKey}:${current.phase}:${current.multiplier.toFixed(2)}:${current.countdown}`;
      const phaseChanged =
        prevRoundPhaseRef.current.roundKey !== current.roundKey ||
        prevRoundPhaseRef.current.phase !== current.phase;
      const countdownChanged =
        current.phase === 'waiting' && Number(lastSnapKey.split(':')[3]) !== current.countdown;
      const minIntervalMs = current.phase === 'flying' ? 240 : 300;
      if (
        phaseChanged ||
        countdownChanged ||
        (nextKey !== lastSnapKey && nowMs - lastSetSnapMs >= minIntervalMs)
      ) {
        lastSetSnapMs = nowMs;
        lastSnapKey = nextKey;
        setSnap(current);
      }

      const prev = prevRoundPhaseRef.current;
      if (prev.gameId === game.id && prev.roundKey === current.roundKey && prev.phase !== current.phase) {
        if (prev.phase === 'waiting' && current.phase === 'flying') {
          playCrashLaunch(game.id);
        } else if (prev.phase === 'flying' && current.phase === 'crashed') {
          playCrashBoom(game.id);
        }
      }
      // Smooth continuous in-flight SFX throttled cleanly (~15Hz audio param updates)
      if (!muted && current.phase === 'flying') {
        if (nowMs - lastAudioMs >= 65) {
          lastAudioMs = nowMs;
          updateCrashFlightLoop(game.id, current.multiplier, true);
        }
      } else {
        stopCrashFlightLoop();
      }
      prevRoundPhaseRef.current = {
        gameId: game.id,
        roundKey: current.roundKey,
        phase: current.phase,
      };

      if (crashBets) {
        const msg = crashBets.tickAutoSettlement(
          game.id,
          game.title,
          onWalletDelta,
          handleDemoWalletDelta
        );
        if (msg) setStatusMessage(msg);
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      stopCrashFlightLoop();
    };
  }, [game.id, game.title, crashBets, onWalletDelta, handleDemoWalletDelta, muted]);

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

  // 100% Real multi-user room metrics (scales from 0 to 1,000+ or more real players)
  const serverBets = liveRoom?.bets || [];
  const serverMineBets = useMemo(() => serverBets.filter((b) => b.isYou), [serverBets]);
  const serverOtherBets = useMemo(() => serverBets.filter((b) => !b.isYou), [serverBets]);

  const hasLocalP1 = panel1.placedRoundKey === snap.roundKey;
  const hasLocalP2 = panel2.placedRoundKey === snap.roundKey;
  const localMineCount = (hasLocalP1 ? 1 : 0) + (hasLocalP2 ? 1 : 0);
  const localMineCashedCount =
    (hasLocalP1 && panel1.cashedOutAt !== null ? 1 : 0) +
    (hasLocalP2 && panel2.cashedOutAt !== null ? 1 : 0);
  const localMineWinKes =
    (hasLocalP1 && panel1.cashedOutAt !== null ? Math.round(panel1.stake * panel1.cashedOutAt) : 0) +
    (hasLocalP2 && panel2.cashedOutAt !== null ? Math.round(panel2.stake * panel2.cashedOutAt) : 0);

  const serverMineCashedCount = serverMineBets.filter((b) => b.cashedOutAt !== null).length;
  const serverMineWinKes = serverMineBets.reduce(
    (acc, b) =>
      acc +
      (b.cashedOutAt !== null ? Number(b.winAmount ?? Math.round(b.stake * b.cashedOutAt)) || 0 : 0),
    0
  );

  const realTotalBets =
    Math.max(0, (liveRoom?.totalBets ?? 0) - serverMineBets.length) + localMineCount;
  const realCashedOutCount =
    Math.max(0, (liveRoom?.cashedOutCount ?? 0) - serverMineCashedCount) + localMineCashedCount;
  const realTotalWinKes =
    Math.max(0, (liveRoom?.totalWinKes ?? 0) - serverMineWinKes) + localMineWinKes;
  const realOnlineCount = Math.max(
    liveRoom?.onlineCount ?? 0,
    localMineCount > 0 ? 1 : 0
  );

  // Visual simulated crowd combined alongside real multi-user bets (zero balance/server impact)
  const simRoundCrowd = useMemo(
    () => buildSimulatedRoundCrowd(game.id, snap.roundKey),
    [game.id, snap.roundKey]
  );
  const simPrevRoundCrowd = useMemo(() => {
    const prevKey = `${game.id}:prev:${Math.max(0, snap.roundIndex - 1)}`;
    return buildSimulatedRoundCrowd(game.id, prevKey);
  }, [game.id, snap.roundIndex]);
  const simTopWins = useMemo(
    () => buildSimulatedTopWins(game.id, snap.roundIndex),
    [game.id, snap.roundIndex]
  );

  const activeSimBets = useMemo(() => {
    if (snap.phase === 'waiting') {
      return simRoundCrowd.bets.filter((b) => b.entryThreshold <= snap.waitProgress);
    }
    return simRoundCrowd.bets;
  }, [simRoundCrowd.bets, snap.phase, snap.waitProgress]);

  const simCashedStats = useMemo(() => {
    if (snap.phase === 'waiting') {
      return { cashedCount: 0, totalWinKes: 0 };
    }
    let cashedCount = 0;
    let totalWinKes = 0;
    const capMult = snap.multiplier;
    for (const b of simRoundCrowd.bets) {
      if (capMult >= b.targetMult) {
        cashedCount += 1;
        totalWinKes += Math.round(b.stake * b.targetMult);
      }
    }
    return { cashedCount, totalWinKes };
  }, [simRoundCrowd.bets, snap.phase, snap.multiplier]);

  const displayTotalBets = realTotalBets + activeSimBets.length;
  const displayMaxBetsInRound = realTotalBets + simRoundCrowd.bets.length;
  const displayCashedOutCount = realCashedOutCount + simCashedStats.cashedCount;
  const displayTotalWinKes = realTotalWinKes + simCashedStats.totalWinKes;
  const displayOnlineCount = realOnlineCount + simRoundCrowd.onlineCount;

  const prevCrashMultiplier = snap.history[0] ?? 2.15;
  const simPrevRoundStats = useMemo(() => {
    let cashedCount = 0;
    let totalWinKes = 0;
    for (const b of simPrevRoundCrowd.bets) {
      if (prevCrashMultiplier >= b.targetMult) {
        cashedCount += 1;
        totalWinKes += Math.round(b.stake * b.targetMult);
      }
    }
    return {
      totalBets: simPrevRoundCrowd.bets.length,
      cashedCount,
      totalWinKes,
    };
  }, [simPrevRoundCrowd.bets, prevCrashMultiplier]);

  const prevRoundSummary = liveRoom?.previousRound ?? null;
  const prevRoundTotalBets = (prevRoundSummary?.totalBets ?? 0) + simPrevRoundStats.totalBets;
  const prevRoundCashedCount = (prevRoundSummary?.cashedOutCount ?? 0) + simPrevRoundStats.cashedCount;
  const prevRoundTotalWinKes = (prevRoundSummary?.totalWinKes ?? 0) + simPrevRoundStats.totalWinKes;
  const prevRoundRealBets = prevRoundSummary?.bets ?? [];
  const realTopWins = liveRoom?.topWins ?? [];
  const mergedTopWins = useMemo(() => {
    const combined = [
      ...realTopWins.map((r) => ({ ...r })),
      ...simTopWins.map((r) => ({ ...r })),
    ];
    combined.sort((a, b) => b.winAmount - a.winAmount);
    return combined.slice(0, 30);
  }, [realTopWins, simTopWins]);

  const stagePlayerCount = displayOnlineCount;

  const playerAvatarPal = AVATAR_PALETTES[avatarIdx % AVATAR_PALETTES.length];
  const playerHandle = isLoggedIn ? `swari_${String(10400 + (hashGameKey(game.id) % 88000)).slice(-5)}` : `guest_${String(65248)}`;

  const handleUseFreeBet = async (voucher: CrashFreeBetItem) => {
    if (walletMode === 'demo') {
      setStatusMessage('Switch to Real Money mode to place Free Bets.');
      return;
    }
    if (!crashBets || !isLoggedIn || !auth.currentUser) {
      setStatusMessage('Sign in to use your Free Bets.');
      return;
    }
    const pairNow = crashBets.getPanels(game.id, game.minBet);
    const p1Busy = pairNow.panel1.placedRoundKey === snap.roundKey || pairNow.panel1.queuedForNextRound;
    const p2Busy = pairNow.panel2.placedRoundKey === snap.roundKey || pairNow.panel2.queuedForNextRound;
    const targetPanel: 1 | 2 | null = !p1Busy ? 1 : !p2Busy ? 2 : null;
    if (!targetPanel) {
      setStatusMessage('Both bet panels already have an active or queued bet.');
      return;
    }
    setUsingFreeBetId(voucher.id);
    try {
      const token = await auth.currentUser.getIdToken();
      const res = await fetch('/api/crash/free-bets/use', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ voucherId: voucher.id, gameId: game.id }),
      });
      const json = await safeParseJson<{ ok?: boolean; voucher?: CrashFreeBetItem; error?: string }>(res);
      if (res.ok && json?.ok && json.voucher) {
        setFreeBets((prev) => prev.filter((f) => f.id !== voucher.id));
        const msg = crashBets.placeFreeBet(
          game.id,
          game.title,
          game.minBet,
          targetPanel,
          json.voucher.id,
          json.voucher.amount
        );
        setStatusMessage(msg);
      } else {
        setStatusMessage(json?.error || 'Could not apply free bet.');
        void fetchFreeBets();
      }
    } catch {
      setStatusMessage('Network error applying free bet.');
    } finally {
      setUsingFreeBetId(null);
    }
  };

  const handlePlaceOrCashout = (which: 1 | 2, intent?: 'cashout' | 'place' | 'cancel') => {
    unlockCrashAudio();
    if (musicOn && !muted) {
      startCrashMusic(game.id);
    }
    if (!crashBets) return;
    const currentPanel = which === 1 ? panel1 : panel2;
    const draftStr = stakeDraft[which];
    if (draftStr !== null && intent !== 'cashout' && intent !== 'cancel') {
      const parsed = Number(draftStr);
      if (!draftStr.trim() || !Number.isFinite(parsed) || parsed < effectiveMinStake) {
        setStatusMessage(
          `Minimum bet is ${effectiveMinStake} ${walletMode === 'demo' ? 'DEMO' : 'KSh'}.`
        );
        return;
      }
      const cleanStake = Math.floor(parsed * 100) / 100;
      crashBets.updatePanel(game.id, game.minBet, which, (p) => ({ ...p, stake: cleanStake }));
      setStakeDraft((prev) => ({ ...prev, [which]: null }));
    }
    const refundVoucherId =
      (intent === 'cancel' || (!intent && (currentPanel.queuedForNextRound || (snap.phase === 'waiting' && currentPanel.placedRoundKey === snap.roundKey)))) &&
      currentPanel.freeBetVoucherId
        ? currentPanel.freeBetVoucherId
        : null;
    const activeModeForPanel = currentPanel.walletMode || walletMode;
    const activeBalanceForPanel =
      activeModeForPanel === 'demo' ? localDemoBalanceRef.current : balanceRef.current;
    const activeDeltaForPanel =
      activeModeForPanel === 'demo' ? handleDemoWalletDelta : handleEffectiveWalletDelta;

    const msg = crashBets.placeOrCashout(
      game.id,
      game.title,
      game.minBet,
      which,
      activeBalanceForPanel,
      effectiveIsLoggedIn,
      activeDeltaForPanel,
      intent,
      activeModeForPanel
    );
    if (refundVoucherId && auth.currentUser) {
      void (async () => {
        try {
          const token = await auth.currentUser?.getIdToken();
          if (!token) return;
          await fetch('/api/crash/free-bets/refund', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ voucherId: refundVoucherId }),
          });
          void fetchFreeBets();
        } catch {
          // ignore
        }
      })();
    }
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
    const panelCurrency = (panel.walletMode || walletMode) === 'demo' ? 'DEMO' : 'KES';
    const panelPrefix = (panel.walletMode || walletMode) === 'demo' ? '' : 'KSh ';
    const panelSuffix = (panel.walletMode || walletMode) === 'demo' ? ' DEMO' : '';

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
              {panel.freeBetVoucherId && (
                <span className="px-2 py-0.5 rounded-full bg-amber-400/20 border border-amber-400/50 text-amber-300 font-extrabold text-[10px]">
                  FREE BET
                </span>
              )}
              {panel.autoCashOut && activeTab === 'bet' && (
                <span className="text-[#94A3B8]">
                  Auto {panel.autoTarget.toFixed(2)}×
                </span>
              )}
              {panel.cashedOutAt !== null && panel.lastWinAmount !== null && (
                <span className="font-bold text-[#4ADE80]">
                  +{panel.lastWinAmount.toLocaleString()} {panelCurrency} ({panel.cashedOutAt.toFixed(2)}×)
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
                  onClick={() => {
                    setStakeDraft((prev) => ({ ...prev, [which]: null }));
                    update((p) => ({
                      ...p,
                      stake: Math.max(effectiveMinStake, p.stake - stakeStep),
                    }));
                  }}
                  aria-label="Decrease stake"
                  className="w-7 h-7 rounded-full border border-[#3B3D44] bg-[#1C1D21] hover:bg-[#2A2C32] font-bold text-sm text-white/90 disabled:opacity-40 cursor-pointer shrink-0 flex items-center justify-center"
                >
                  -
                </button>
                <input
                  type="text"
                  inputMode="decimal"
                  aria-label={`Bet amount deck ${which}`}
                  disabled={isLocked}
                  value={stakeDraft[which] !== null ? stakeDraft[which]! : String(panel.stake)}
                  placeholder={String(effectiveMinStake)}
                  onChange={(e) => {
                    const raw = e.target.value.replace(/[^0-9.]/g, '');
                    const sanitized = raw.split('.').slice(0, 2).join('.');
                    setStakeDraft((prev) => ({ ...prev, [which]: sanitized }));
                    const num = Number(sanitized);
                    if (sanitized !== '' && Number.isFinite(num) && num >= effectiveMinStake) {
                      update((p) => ({ ...p, stake: Math.floor(num * 100) / 100 }));
                    }
                  }}
                  onBlur={() => {
                    const draft = stakeDraft[which];
                    if (draft !== null) {
                      const num = Number(draft);
                      const nextStake =
                        draft.trim() === '' || !Number.isFinite(num) || num < effectiveMinStake
                          ? effectiveMinStake
                          : Math.floor(num * 100) / 100;
                      update((p) => ({ ...p, stake: nextStake }));
                      setStakeDraft((prev) => ({ ...prev, [which]: null }));
                    }
                  }}
                  className="w-full bg-transparent text-sm sm:text-base font-display font-bold tabular-nums text-white focus:outline-none disabled:opacity-60 min-w-0 text-center"
                />
                <button
                  type="button"
                  disabled={isLocked}
                  onClick={() => {
                    setStakeDraft((prev) => ({ ...prev, [which]: null }));
                    update((p) => ({
                      ...p,
                      stake: p.stake + stakeStep,
                    }));
                  }}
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
                    onClick={() => {
                      setStakeDraft((prev) => ({ ...prev, [which]: null }));
                      update((p) => ({ ...p, stake: amt }));
                    }}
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
              onClick={() =>
                handlePlaceOrCashout(
                  which,
                  canCashOut
                    ? 'cashout'
                    : panel.queuedForNextRound || (snap.phase === 'waiting' && isActiveThisRound)
                    ? 'cancel'
                    : 'place'
                )
              }
              className={`col-span-6 sm:col-span-7 rounded-2xl font-display font-extrabold flex flex-col items-center justify-center px-3 py-3 transition-all active:scale-[0.985] cursor-pointer touch-manipulation select-none disabled:opacity-50 disabled:cursor-not-allowed ${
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
                    {potentialPayout.toLocaleString()}.00 <span className="text-xs font-bold">{panelCurrency}</span>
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
                    {panel.stake.toFixed(2)} {panelCurrency}
                  </span>
                </>
              ) : (
                <>
                  <span className="text-base sm:text-lg font-black tracking-wide">Bet</span>
                  <span className="text-sm sm:text-base font-bold tabular-nums opacity-95 mt-0.5">
                    {panel.stake.toFixed(2)} <span className="text-xs">{panelCurrency}</span>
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
        className="rounded-2xl p-3.5 sm:p-4 flex flex-col gap-3 bg-gradient-to-b from-[#14243A] to-[#101F33] border shadow-xl"
        style={{ borderColor: `${game.accentColor}40` }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center rounded-full bg-[#071426] p-0.5 border border-[#30445F]">
            {(['bet', 'auto'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setPanelTab((prev) => ({ ...prev, [which]: tab }))}
                className={`px-4 py-1 rounded-full text-xs font-bold capitalize transition-colors cursor-pointer ${
                  activeTab === tab
                    ? 'text-[#071426] shadow'
                    : 'text-[#AAB6C8] hover:text-white'
                }`}
                style={activeTab === tab ? { backgroundColor: game.accentColor } : undefined}
              >
                {tab === 'bet' ? 'Bet' : 'Auto'}
              </button>
            ))}
          </div>
          {panel.freeBetVoucherId ? (
            <span className="px-2 py-0.5 rounded-full bg-amber-400/20 border border-amber-400/50 text-amber-300 font-mono font-extrabold text-[10px]">
              FREE BET
            </span>
          ) : panel.cashedOutAt !== null && panel.lastWinAmount !== null ? (
            <span className="text-[11px] font-mono font-bold text-emerald-400 tabular-nums">
              +{panelPrefix}{panel.lastWinAmount.toLocaleString()}{panelSuffix} ({panel.cashedOutAt.toFixed(2)}×)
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
                onClick={() => {
                  setStakeDraft((prev) => ({ ...prev, [which]: null }));
                  update((p) => ({
                    ...p,
                    stake: Math.max(effectiveMinStake, p.stake - 50),
                  }));
                }}
                aria-label="Decrease stake"
                className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/15 font-bold text-sm text-white disabled:opacity-40 cursor-pointer shrink-0"
              >
                −
              </button>
              <input
                type="text"
                inputMode="decimal"
                aria-label={`Bet amount deck ${which}`}
                disabled={isLocked}
                value={stakeDraft[which] !== null ? stakeDraft[which]! : String(panel.stake)}
                placeholder={String(effectiveMinStake)}
                onChange={(e) => {
                  const raw = e.target.value.replace(/[^0-9.]/g, '');
                  const sanitized = raw.split('.').slice(0, 2).join('.');
                  setStakeDraft((prev) => ({ ...prev, [which]: sanitized }));
                  const num = Number(sanitized);
                  if (sanitized !== '' && Number.isFinite(num) && num >= effectiveMinStake) {
                    update((p) => ({ ...p, stake: Math.floor(num * 100) / 100 }));
                  }
                }}
                onBlur={() => {
                  const draft = stakeDraft[which];
                  if (draft !== null) {
                    const num = Number(draft);
                    const nextStake =
                      draft.trim() === '' || !Number.isFinite(num) || num < effectiveMinStake
                        ? effectiveMinStake
                        : Math.floor(num * 100) / 100;
                    update((p) => ({ ...p, stake: nextStake }));
                    setStakeDraft((prev) => ({ ...prev, [which]: null }));
                  }
                }}
                className="w-full bg-transparent text-sm font-mono font-black tabular-nums text-white focus:outline-none disabled:opacity-60 min-w-0 text-center"
              />
              <button
                type="button"
                disabled={isLocked}
                onClick={() => {
                  setStakeDraft((prev) => ({ ...prev, [which]: null }));
                  update((p) => ({
                    ...p,
                    stake: p.stake + 50,
                  }));
                }}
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
                  onClick={() => {
                    setStakeDraft((prev) => ({ ...prev, [which]: null }));
                    update((p) => ({ ...p, stake: amt }));
                  }}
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
            onClick={() =>
              handlePlaceOrCashout(
                which,
                canCashOut
                  ? 'cashout'
                  : panel.queuedForNextRound || (snap.phase === 'waiting' && isActiveThisRound)
                  ? 'cancel'
                  : 'place'
              )
            }
            className={`col-span-6 sm:col-span-7 rounded-2xl font-display font-black text-sm flex flex-col items-center justify-center px-3 py-3 transition-all active:scale-[0.985] cursor-pointer touch-manipulation select-none shadow-lg ${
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
                  {panelPrefix}{potentialPayout.toLocaleString()}{panelSuffix}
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
                  {panelPrefix}{panel.stake.toLocaleString()}{panelSuffix}
                </span>
              </>
            ) : (
              <>
                <span className="text-base font-black tracking-wide">BET</span>
                <span className="text-xs opacity-95 font-mono font-bold tabular-nums mt-0.5">
                  {isNextRoundMode
                    ? `Next Round · ${panelPrefix}${panel.stake.toLocaleString()}${panelSuffix}`
                    : `${panelPrefix}${panel.stake.toLocaleString()}${panelSuffix}`}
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
      {/* Compact Dark Header Bar with Live Balance & Slide-Down Menu */}
      <div className="rounded-xl border border-[#30445F] bg-[#101F33] text-white overflow-visible flex flex-col">
        <div className="px-3.5 sm:px-4 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onBackToCasino}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#30445F] bg-[#071426] hover:bg-[#172A42] text-xs font-medium text-white cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Casino</span>
            </button>
            <div className="inline-flex items-center gap-1.5 min-w-0">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: game.accentColor }}
              />
              <span className="text-sm font-black italic tracking-tight truncate">
                {game.title}
              </span>
            </div>
            {statusMessage && (
              <div
                className={`hidden md:flex items-center gap-1.5 text-[11px] font-semibold ml-2 ${
                  statusMessage.includes('Insufficient') || statusMessage.includes('Minimum')
                    ? 'text-[#EF4444]'
                    : 'text-[#A3F500]'
                }`}
              >
                <span className="truncate max-w-[260px]">{statusMessage}</span>
                {statusMessage.includes('Insufficient') &&
                  (walletMode === 'demo' ? (
                    <button
                      type="button"
                      onClick={() => void handleRefillDemo()}
                      className="underline text-[#FFB020] cursor-pointer shrink-0"
                    >
                      Refill Demo
                    </button>
                  ) : (
                    onOpenWallet && (
                      <button
                        type="button"
                        onClick={onOpenWallet}
                        className="underline text-[#A3F500] cursor-pointer shrink-0"
                      >
                        Deposit
                      </button>
                    )
                  ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end" ref={menuRef}>
            {/* Demo / Real Money Switcher */}
            {(() => {
              const hasOpenBet =
                hasLocalP1 || hasLocalP2 || panel1.queuedForNextRound || panel2.queuedForNextRound;
              const switchMode = (nextMode: CasinoWalletMode) => {
                if (hasOpenBet) {
                  setStatusMessage('Finish or cancel active flight bets before switching wallet mode.');
                  return;
                }
                setWalletMode(nextMode);
                setStatusMessage(null);
                if (typeof window !== 'undefined') {
                  window.sessionStorage.setItem(WALLET_MODE_KEY, nextMode);
                }
              };
              return (
                <div className="inline-flex rounded-lg bg-[#071426] border border-[#30445F] p-0.5">
                  <button
                    type="button"
                    onClick={() => switchMode('demo')}
                    className={`px-2 py-1 rounded-md text-[10px] sm:text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer ${
                      walletMode === 'demo'
                        ? 'bg-[#FFB020] text-[#071426]'
                        : 'text-[#AAB6C8] hover:text-white'
                    }`}
                  >
                    <Coins className="w-3 h-3" />
                    Demo
                  </button>
                  <button
                    type="button"
                    onClick={() => switchMode('real')}
                    className={`px-2 py-1 rounded-md text-[10px] sm:text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer ${
                      walletMode === 'real'
                        ? 'bg-[#A3F500] text-[#071426]'
                        : 'text-[#AAB6C8] hover:text-white'
                    }`}
                  >
                    <Wallet className="w-3 h-3" />
                    Real
                  </button>
                </div>
              );
            })()}

            {walletMode === 'demo' && (
              <button
                type="button"
                disabled={refillingDemo}
                onClick={() => void handleRefillDemo()}
                title="Refill Demo practice chips to 10,000 DEMO"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[#FFB020]/45 bg-[#FFB020]/15 hover:bg-[#FFB020]/25 text-[10px] font-bold text-[#FFB020] cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3 h-3 ${refillingDemo ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">Refill</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (walletMode === 'demo') {
                  void handleRefillDemo();
                } else if (onOpenWallet) {
                  onOpenWallet();
                }
              }}
              className="text-right font-mono tabular-nums cursor-pointer hover:opacity-90 transition-opacity"
              title={
                walletMode === 'demo'
                  ? 'Demo Practice Balance (No Withdrawals Allowed)'
                  : 'Open Real KES Wallet'
              }
            >
              <span
                className={`text-sm sm:text-base font-extrabold ${
                  walletMode === 'demo' ? 'text-[#FFB020]' : 'text-[#A3F500]'
                }`}
              >
                {effectiveBalance.toLocaleString('en-US', {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </span>
              <span className="ml-1 text-[11px] font-semibold text-[#AAB6C8]">
                {walletMode === 'demo' ? 'DEMO' : 'KES'}
              </span>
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
              className="hidden sm:inline-flex p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
            >
              {copiedShare ? <Check className="w-4 h-4 text-[#4ADE80]" /> : <Share2 className="w-4 h-4" />}
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen((prev) => !prev);
                  if (menuOpen) setAvatarPickerOpen(false);
                }}
                aria-label="Open game menu"
                aria-expanded={menuOpen}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-200 hover:bg-white/10 cursor-pointer transition-colors"
              >
                <Menu className="w-5 h-5" />
              </button>

              {menuOpen && (
                <div className="absolute right-0 top-10 z-50 w-[290px] sm:w-[310px] rounded-xl border border-[#32353B] bg-[#1F2125] text-white shadow-[0_18px_48px_rgba(0,0,0,0.75)] overflow-hidden">
                  {/* Profile + Change Avatar Row */}
                  <div className="px-3.5 py-3 flex items-center justify-between gap-2.5 border-b border-[#2E3137]">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <PlayerAvatar
                        imgUrl={playerAvatarPal.imgUrl}
                        alt={playerHandle}
                        sizeClass="w-10 h-10"
                        bg={playerAvatarPal.bg}
                      />
                      <span className="text-sm font-bold text-white truncate">
                        {playerHandle}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setAvatarPickerOpen((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-[#444851] bg-[#26292F] hover:bg-[#30343B] text-[10px] leading-tight text-slate-200 font-medium cursor-pointer shrink-0"
                    >
                      <UserRound className="w-3.5 h-3.5 text-slate-400" />
                      <span className="text-left">
                        Change
                        <br />
                        Avatar
                      </span>
                    </button>
                  </div>

                  {avatarPickerOpen && (
                    <div className="px-3.5 py-2.5 border-b border-[#2E3137] bg-[#17191C] grid grid-cols-8 gap-1.5">
                      {AVATAR_PALETTES.map((pal, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => {
                            selectAvatar(idx);
                            setAvatarPickerOpen(false);
                          }}
                          aria-label={`Select avatar ${idx + 1}`}
                          className={`rounded-full p-0.5 cursor-pointer transition-transform hover:scale-105 ${
                            avatarIdx === idx ? 'ring-2 ring-[#28A909]' : 'opacity-80 hover:opacity-100'
                          }`}
                        >
                          <PlayerAvatar imgUrl={pal.imgUrl} sizeClass="w-7 h-7" bg={pal.bg} />
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Toggle Controls */}
                  <div className="divide-y divide-[#2E3137] border-b border-[#2E3137] bg-[#1B1D21]">
                    <div className="px-4 py-2.5 flex items-center justify-between">
                      <div className="flex items-center gap-2.5 text-xs font-semibold text-slate-100">
                        {muted ? (
                          <VolumeX className="w-4 h-4 text-slate-400" />
                        ) : (
                          <Volume2 className="w-4 h-4 text-slate-400" />
                        )}
                        <span>Sound</span>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={!muted}
                        onClick={toggleSound}
                        className={`relative w-10 h-5 rounded-full transition-colors cursor-pointer ${
                          !muted ? 'bg-[#28A909]' : 'bg-[#363940]'
                        }`}
                      >
                        <span
                          className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${
                            !muted ? 'left-5' : 'left-0.5'
                          }`}
                        />
                      </button>
                    </div>

                    <div className="px-4 py-2.5 flex items-center justify-between">
                      <div className="flex items-center gap-2.5 text-xs font-semibold text-slate-100">
                        <Music className="w-4 h-4 text-slate-400" />
                        <span>Music</span>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={musicOn && !muted}
                        onClick={toggleMusic}
                        className={`relative w-10 h-5 rounded-full transition-colors cursor-pointer ${
                          musicOn && !muted ? 'bg-[#28A909]' : 'bg-[#363940]'
                        }`}
                      >
                        <span
                          className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${
                            musicOn && !muted ? 'left-5' : 'left-0.5'
                          }`}
                        />
                      </button>
                    </div>

                    <div className="px-4 py-2.5 flex items-center justify-between">
                      <div className="flex items-center gap-2.5 text-xs font-semibold text-slate-100">
                        <Fan className="w-4 h-4 text-slate-400" />
                        <span>Animation</span>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={animationOn}
                        onClick={toggleAnimation}
                        className={`relative w-10 h-5 rounded-full transition-colors cursor-pointer ${
                          animationOn ? 'bg-[#28A909]' : 'bg-[#363940]'
                        }`}
                      >
                        <span
                          className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${
                            animationOn ? 'left-5' : 'left-0.5'
                          }`}
                        />
                      </button>
                    </div>
                  </div>

                  {/* Action Rows */}
                  <div className="divide-y divide-[#2E3137] bg-[#181A1E]">
                    {(
                      [
                        { key: 'free_bets' as const, label: 'Free Bets', Icon: Star },
                        { key: 'history' as const, label: 'My Bet History', Icon: History },
                        { key: 'limits' as const, label: 'Game Limits', Icon: Banknote },
                        { key: 'how_to_play' as const, label: 'How To Play', Icon: HelpCircle },
                        { key: 'rules' as const, label: 'Game Rules', Icon: FileText },
                      ]
                    ).map(({ key, label, Icon }) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          setActiveMenuModal(key);
                        }}
                        className="w-full px-4 py-2.5 flex items-center gap-2.5 text-xs font-semibold text-slate-100 hover:bg-white/5 cursor-pointer text-left transition-colors"
                      >
                        <Icon className="w-4 h-4 text-slate-400" />
                        <span className="flex-1">{label}</span>
                        {key === 'free_bets' && freeBets.length > 0 && (
                          <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950 font-mono text-[10px] font-extrabold">
                            {freeBets.length}
                          </span>
                        )}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        const latestVal = snap.history[0] ?? 1.95;
                        setSelectedFairRound({
                          roundNumber: buildRoundNumber(game.id, snap.roundIndex, 1),
                          multiplier: latestVal,
                          timestamp: formatRoundTimeHHMMSS(Date.now() - 14_000),
                          mode: 'info',
                        });
                      }}
                      className="w-full px-4 py-2.5 flex items-center gap-2.5 text-xs font-semibold text-slate-100 hover:bg-white/5 cursor-pointer text-left transition-colors"
                    >
                      <ShieldCheck className="w-4 h-4 text-slate-400" />
                      <span>Provably Fair Settings</span>
                    </button>
                  </div>

                  {/* Footer Home Button */}
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onBackToCasino();
                    }}
                    className="w-full py-2.5 flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-white bg-[#23262C] hover:bg-[#2C3037] border-t border-[#32353B] cursor-pointer transition-colors"
                  >
                    <Home className="w-3.5 h-3.5" />
                    <span>Home</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {statusMessage && (
          <div
            className={`md:hidden px-3.5 pb-2 text-[11px] font-semibold flex items-center gap-2 ${
              statusMessage.includes('Insufficient') || statusMessage.includes('Minimum')
                ? 'text-rose-400'
                : 'text-[#4ADE80]'
            }`}
          >
            <span>{statusMessage}</span>
            {statusMessage.includes('Insufficient') &&
              (walletMode === 'demo' ? (
                <button
                  type="button"
                  onClick={() => void handleRefillDemo()}
                  className="underline text-[#FFB020] cursor-pointer"
                >
                  Refill Demo
                </button>
              ) : (
                onOpenWallet && (
                  <button
                    type="button"
                    onClick={onOpenWallet}
                    className="underline text-[#4ADE80] cursor-pointer"
                  >
                    Deposit M-Pesa
                  </button>
                )
              ))}
          </div>
        )}

        {/* Synchronized Recent Multipliers */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar border-t border-[#30445F] bg-[#071426] px-3.5 sm:px-4 py-2 rounded-b-xl">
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
            className="inline-flex items-center gap-1 px-2 py-1 rounded-full border border-[#A3F500]/45 bg-[#A3F500]/15 hover:bg-[#A3F500]/25 text-[10px] font-bold text-[#A3F500] shrink-0 cursor-pointer transition-colors"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-[#A3F500]" />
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
                className={`px-2 py-0.5 rounded-full font-mono text-xs font-bold tabular-nums shrink-0 cursor-pointer border border-transparent hover:border-[#30445F] hover:bg-[#172A42] active:scale-95 transition-all ${
                  val >= 10
                    ? 'text-[#FFB020]'
                    : val >= 2
                    ? 'text-[#A3F500]'
                    : 'text-[#00B8FF]'
                }`}
              >
                {val.toFixed(2)}×
              </button>
            );
          })}
        </div>
      </div>

      {walletMode === 'demo' && (
        <div className="rounded-xl border border-[#FFB020]/45 bg-[#FFB020]/10 px-4 py-2.5 text-xs font-bold text-[#FFB020] flex flex-wrap items-center justify-between gap-2">
          <span>
            Demo Mode Active · Playing {game.title} with practice chips (No withdrawals allowed on Demo balance)
          </span>
          <button
            type="button"
            onClick={() => {
              const hasOpenBet =
                hasLocalP1 || hasLocalP2 || panel1.queuedForNextRound || panel2.queuedForNextRound;
              if (hasOpenBet) {
                setStatusMessage('Finish or cancel active flight bets before switching to Real Money.');
                return;
              }
              setWalletMode('real');
              if (typeof window !== 'undefined') {
                window.sessionStorage.setItem(WALLET_MODE_KEY, 'real');
              }
            }}
            className="px-3 py-1 rounded-lg bg-[#A3F500] hover:bg-[#b5ff1f] text-[#071426] text-[11px] font-black cursor-pointer"
          >
            Switch to Real Money
          </button>
        </div>
      )}

      {/* Main Arena + Left Live Bets Panel */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        {/* Stage & Dual Bet Panels */}
        <div className="xl:col-span-8 xl:order-2 flex flex-col gap-4">
          <CrashVisualStage
            game={game}
            customImageUrl={customImageUrl}
            phase={snap.phase}
            multiplier={snap.multiplier}
            countdown={snap.countdown}
            waitProgress={snap.waitProgress}
            elapsedFlightSec={snap.elapsedFlightSec}
            animationEnabled={animationOn}
            onlinePlayerCount={stagePlayerCount}
          />

          {/* Quick-Use Free Bets Strip */}
          {walletMode === 'real' && freeBets.length > 0 && (
            <div className="rounded-xl border border-amber-400/40 bg-[#1F1A10] px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-amber-300 font-bold">
                <Star className="w-4 h-4 fill-amber-400 text-amber-400 shrink-0" />
                <span>
                  You have {freeBets.length} Free Bet{freeBets.length === 1 ? '' : 's'} (Next: KES{' '}
                  {freeBets[0].amount.toLocaleString()})
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={usingFreeBetId !== null}
                  onClick={() => void handleUseFreeBet(freeBets[0])}
                  className="px-3 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-slate-950 font-extrabold cursor-pointer"
                >
                  {usingFreeBetId === freeBets[0].id ? 'Applying...' : 'Play Free Bet'}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveMenuModal('free_bets')}
                  className="text-amber-200/80 hover:text-white underline cursor-pointer text-[11px]"
                >
                  View all
                </button>
              </div>
            </div>
          )}

          {/* Dual Bet Panels */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {renderPanel(1, panel1)}
            {renderPanel(2, panel2)}
          </div>

          {/* Live Player Chat & Free Bet Rain Area */}
          <CrashChatPanel
            isLoggedIn={isLoggedIn}
            avatarIdx={avatarIdx}
            avatarUrls={AVATAR_PALETTES.map((p) => p.imgUrl)}
            onClaimedFreeBet={(amt) => {
              setStatusMessage(`Claimed KES ${amt.toLocaleString()} Free Bet from Rain!`);
              void fetchFreeBets();
            }}
          />
        </div>

        {/* Left / Bottom Unified Live Bets Panel */}
        <div className="xl:col-span-4 xl:order-1 rounded-2xl border border-[#30445F] bg-[#101F33] text-white overflow-hidden flex flex-col min-h-[420px]">
          {/* Segmented Top Tabs: All Bets | Previous | Top */}
          <div className="p-2.5">
            <div className="grid grid-cols-3 rounded-full bg-[#071426] border border-[#30445F] p-0.5 text-xs font-semibold">
              {(
                [
                  { id: 'all' as const, label: 'All Bets' },
                  { id: 'previous' as const, label: 'Previous' },
                  { id: 'top' as const, label: 'Top' },
                ]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setLiveBetsTab(tab.id)}
                  className={`py-1.5 rounded-full cursor-pointer transition-colors ${
                    liveBetsTab === tab.id
                      ? 'bg-[#A3F500] text-[#071426] font-extrabold shadow-sm'
                      : 'text-[#AAB6C8] hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Summary Card with overlapping avatars, real bet ratio (0 to 1000+ players), live total win & progress bar */}
          <div className="mx-2.5 mb-2 rounded-xl bg-[#071426] border border-[#30445F] px-3 py-2.5 flex flex-col gap-2">
            <div className="flex items-start justify-between gap-2">
              <div className="flex flex-col gap-1">
                <div className="flex items-center -space-x-2">
                  {[
                    AVATAR_PALETTES[0],
                    AVATAR_PALETTES[1],
                    AVATAR_PALETTES[5],
                  ].map((av, idx) => (
                    <div key={idx} className="ring-1 ring-[#0F1013] rounded-full">
                      <PlayerAvatar imgUrl={av.imgUrl} sizeClass="w-7 h-7" bg={av.bg} />
                    </div>
                  ))}
                </div>
                <div className="text-xs leading-tight tabular-nums flex items-center gap-2 flex-wrap">
                  <span>
                    <span className="font-bold text-white">
                      {liveBetsTab === 'previous'
                        ? `${prevRoundCashedCount.toLocaleString('en-US')}/${prevRoundTotalBets.toLocaleString('en-US')}`
                        : liveBetsTab === 'top'
                        ? `${mergedTopWins.length.toLocaleString('en-US')}`
                        : snap.phase === 'waiting'
                        ? `${displayTotalBets.toLocaleString('en-US')}/${Math.max(displayMaxBetsInRound, displayOnlineCount).toLocaleString('en-US')}`
                        : `${displayCashedOutCount.toLocaleString('en-US')}/${displayTotalBets.toLocaleString('en-US')}`}
                    </span>{' '}
                    <span className="text-[#8C9099]">
                      {liveBetsTab === 'top' ? 'Top Wins' : 'Bets'}
                    </span>
                  </span>
                  <span className="text-[10px] font-mono text-[#00B8FF]">
                    · {displayOnlineCount.toLocaleString('en-US')} online
                  </span>
                </div>
              </div>

              <div className="text-right tabular-nums">
                <div className="text-lg font-extrabold text-white leading-tight font-mono">
                  {liveBetsTab === 'previous'
                    ? prevRoundTotalWinKes.toLocaleString('en-US', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })
                    : liveBetsTab === 'top'
                    ? (mergedTopWins[0]?.winAmount ?? 0).toLocaleString('en-US', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })
                    : displayTotalWinKes > 0
                    ? displayTotalWinKes.toLocaleString('en-US', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })
                    : '0.00'}
                </div>
                <div className="text-[11px] text-[#8C9099] leading-tight">
                  {liveBetsTab === 'top' ? 'Biggest win KES' : 'Total win KES'}
                </div>
              </div>
            </div>

            <div className="w-full h-1.5 rounded-full bg-[#25272C] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#28A909] transition-all duration-200"
                style={{
                  width: `${
                    liveBetsTab === 'previous'
                      ? prevRoundTotalBets > 0
                        ? Math.min(100, Math.round((prevRoundCashedCount / prevRoundTotalBets) * 100))
                        : 0
                      : liveBetsTab === 'top'
                      ? mergedTopWins.length > 0
                        ? 100
                        : 0
                      : snap.phase === 'waiting'
                      ? Math.max(displayMaxBetsInRound, displayOnlineCount) > 0
                        ? Math.min(
                            100,
                            Math.round((displayTotalBets / Math.max(displayMaxBetsInRound, displayOnlineCount)) * 100)
                          )
                        : 0
                      : displayTotalBets > 0
                      ? Math.min(100, Math.round((displayCashedOutCount / displayTotalBets) * 100))
                      : 0
                  }%`,
                }}
              />
            </div>
          </div>

          {/* Column Headers */}
          <div className="grid grid-cols-12 px-3 py-1.5 text-[10px] font-medium text-[#8C9099] border-b border-[#23252A]">
            <span className="col-span-5">Player</span>
            <span className="col-span-3 text-right">Bet KES</span>
            <span className="col-span-2 text-center">X</span>
            <span className="col-span-2 text-right">Win KES</span>
          </div>

          {/* Rows */}
          <div className="flex-1 divide-y divide-[#1E2025] text-xs max-h-[420px] xl:max-h-[445px] overflow-y-auto px-1">
            {liveBetsTab === 'all' ? (
              <>
                {(panel1.placedRoundKey === snap.roundKey || panel1.queuedForNextRound) && (
                  <div className="grid grid-cols-12 items-center px-2 py-2 my-0.5 rounded-lg bg-[#28A909]/15 border border-[#28A909]/35 text-white">
                    <div className="col-span-5 flex items-center gap-2 min-w-0">
                      <PlayerAvatar imgUrl={playerAvatarPal.imgUrl} sizeClass="w-7 h-7" bg={playerAvatarPal.bg} />
                      <span className="truncate font-semibold text-[11px]">You (P1)</span>
                    </div>
                    <span className="col-span-3 text-right font-mono tabular-nums text-[11px]">
                      {panel1.stake.toFixed(2)}
                    </span>
                    <span className="col-span-2 text-center font-mono tabular-nums text-[10px]">
                      {panel1.cashedOutAt ? (
                        <span className="px-1.5 py-0.5 rounded-full bg-[#28A909]/25 text-[#4ADE80] font-bold">
                          {panel1.cashedOutAt.toFixed(2)}x
                        </span>
                      ) : panel1.queuedForNextRound ? (
                        <span className="text-amber-400">Next</span>
                      ) : (
                        <span className="text-slate-500">—</span>
                      )}
                    </span>
                    <span className="col-span-2 text-right font-mono tabular-nums text-[11px] font-bold text-[#4ADE80]">
                      {panel1.cashedOutAt
                        ? Math.round(panel1.stake * panel1.cashedOutAt).toLocaleString()
                        : ''}
                    </span>
                  </div>
                )}
                {(panel2.placedRoundKey === snap.roundKey || panel2.queuedForNextRound) && (
                  <div className="grid grid-cols-12 items-center px-2 py-2 my-0.5 rounded-lg bg-[#28A909]/15 border border-[#28A909]/35 text-white">
                    <div className="col-span-5 flex items-center gap-2 min-w-0">
                      <PlayerAvatar imgUrl={playerAvatarPal.imgUrl} sizeClass="w-7 h-7" bg={playerAvatarPal.bg} />
                      <span className="truncate font-semibold text-[11px]">You (P2)</span>
                    </div>
                    <span className="col-span-3 text-right font-mono tabular-nums text-[11px]">
                      {panel2.stake.toFixed(2)}
                    </span>
                    <span className="col-span-2 text-center font-mono tabular-nums text-[10px]">
                      {panel2.cashedOutAt ? (
                        <span className="px-1.5 py-0.5 rounded-full bg-[#28A909]/25 text-[#4ADE80] font-bold">
                          {panel2.cashedOutAt.toFixed(2)}x
                        </span>
                      ) : panel2.queuedForNextRound ? (
                        <span className="text-amber-400">Next</span>
                      ) : (
                        <span className="text-slate-500">—</span>
                      )}
                    </span>
                    <span className="col-span-2 text-right font-mono tabular-nums text-[11px] font-bold text-[#4ADE80]">
                      {panel2.cashedOutAt
                        ? Math.round(panel2.stake * panel2.cashedOutAt).toLocaleString()
                        : ''}
                    </span>
                  </div>
                )}
                {serverOtherBets.map((row) => {
                  const pal = AVATAR_PALETTES[row.avatarIdx % AVATAR_PALETTES.length];
                  const hit = row.cashedOutAt !== null;
                  const winAmt = Math.round(
                    row.winAmount ?? (hit && row.cashedOutAt ? row.stake * row.cashedOutAt : 0)
                  );
                  return (
                    <div
                      key={row.id}
                      className={`grid grid-cols-12 items-center px-2 py-1.5 rounded-md ${
                        hit ? 'bg-[#132613] text-white' : 'text-slate-300'
                      }`}
                    >
                      <div className="col-span-5 flex items-center gap-2 min-w-0">
                        <PlayerAvatar imgUrl={pal.imgUrl} sizeClass="w-7 h-7" bg={pal.bg} />
                        <span className="font-mono text-[11px] truncate text-slate-200">
                          {row.label}
                        </span>
                      </div>
                      <span className="col-span-3 text-right font-mono tabular-nums text-[11px]">
                        {row.stake.toFixed(2)}
                      </span>
                      <span className="col-span-2 text-center font-mono tabular-nums text-[10px]">
                        {hit && row.cashedOutAt !== null ? (
                          <span className="px-1.5 py-0.5 rounded-full bg-[#28A909]/25 text-[#4ADE80] font-bold">
                            {row.cashedOutAt.toFixed(2)}x
                          </span>
                        ) : (
                          ''
                        )}
                      </span>
                      <span className="col-span-2 text-right font-mono tabular-nums text-[11px] font-bold text-[#4ADE80]">
                        {hit ? winAmt.toLocaleString() : ''}
                      </span>
                    </div>
                  );
                })}
                {activeSimBets.slice(0, 75).map((row) => {
                  const pal = AVATAR_PALETTES[row.avatarIdx % AVATAR_PALETTES.length];
                  const hit = snap.phase !== 'waiting' && snap.multiplier >= row.targetMult;
                  const winAmt = hit ? Math.round(row.stake * row.targetMult) : 0;
                  return (
                    <div
                      key={row.id}
                      className={`grid grid-cols-12 items-center px-2 py-1.5 rounded-md ${
                        hit ? 'bg-[#132613] text-white' : 'text-slate-300'
                      }`}
                    >
                      <div className="col-span-5 flex items-center gap-2 min-w-0">
                        <PlayerAvatar imgUrl={pal.imgUrl} sizeClass="w-7 h-7" bg={pal.bg} />
                        <span className="font-mono text-[11px] truncate text-slate-200">
                          {row.label}
                        </span>
                      </div>
                      <span className="col-span-3 text-right font-mono tabular-nums text-[11px]">
                        {row.stake.toFixed(2)}
                      </span>
                      <span className="col-span-2 text-center font-mono tabular-nums text-[10px]">
                        {hit ? (
                          <span className="px-1.5 py-0.5 rounded-full bg-[#28A909]/25 text-[#4ADE80] font-bold">
                            {row.targetMult.toFixed(2)}x
                          </span>
                        ) : (
                          ''
                        )}
                      </span>
                      <span className="col-span-2 text-right font-mono tabular-nums text-[11px] font-bold text-[#4ADE80]">
                        {hit ? winAmt.toLocaleString() : ''}
                      </span>
                    </div>
                  );
                })}
              </>
            ) : liveBetsTab === 'previous' ? (
              <>
                {prevRoundRealBets.map((row) => {
                  const pal = AVATAR_PALETTES[row.avatarIdx % AVATAR_PALETTES.length];
                  const wonPrev = row.cashedOutAt !== null;
                  const winAmt = Math.round(
                    row.winAmount ?? (wonPrev && row.cashedOutAt ? row.stake * row.cashedOutAt : 0)
                  );
                  return (
                    <div
                      key={`prev-${row.id}`}
                      className={`grid grid-cols-12 items-center px-2 py-1.5 rounded-md ${
                        wonPrev ? 'bg-[#132613] text-white' : 'text-slate-400'
                      }`}
                    >
                      <div className="col-span-5 flex items-center gap-2 min-w-0">
                        <PlayerAvatar imgUrl={pal.imgUrl} sizeClass="w-7 h-7" bg={pal.bg} />
                        <span className="font-mono text-[11px] truncate">{row.label}</span>
                      </div>
                      <span className="col-span-3 text-right font-mono tabular-nums text-[11px]">
                        {row.stake.toFixed(2)}
                      </span>
                      <span className="col-span-2 text-center font-mono tabular-nums text-[10px]">
                        {wonPrev && row.cashedOutAt !== null ? (
                          <span className="px-1.5 py-0.5 rounded-full bg-[#28A909]/25 text-[#4ADE80] font-bold">
                            {row.cashedOutAt.toFixed(2)}x
                          </span>
                        ) : (
                          ''
                        )}
                      </span>
                      <span className="col-span-2 text-right font-mono tabular-nums text-[11px] font-bold text-[#4ADE80]">
                        {wonPrev ? winAmt.toLocaleString() : ''}
                      </span>
                    </div>
                  );
                })}
                {simPrevRoundCrowd.bets.slice(0, 75).map((row) => {
                  const pal = AVATAR_PALETTES[row.avatarIdx % AVATAR_PALETTES.length];
                  const wonPrev = prevCrashMultiplier >= row.targetMult;
                  const winAmt = wonPrev ? Math.round(row.stake * row.targetMult) : 0;
                  return (
                    <div
                      key={`prev-${row.id}`}
                      className={`grid grid-cols-12 items-center px-2 py-1.5 rounded-md ${
                        wonPrev ? 'bg-[#132613] text-white' : 'text-slate-400'
                      }`}
                    >
                      <div className="col-span-5 flex items-center gap-2 min-w-0">
                        <PlayerAvatar imgUrl={pal.imgUrl} sizeClass="w-7 h-7" bg={pal.bg} />
                        <span className="font-mono text-[11px] truncate">{row.label}</span>
                      </div>
                      <span className="col-span-3 text-right font-mono tabular-nums text-[11px]">
                        {row.stake.toFixed(2)}
                      </span>
                      <span className="col-span-2 text-center font-mono tabular-nums text-[10px]">
                        {wonPrev ? (
                          <span className="px-1.5 py-0.5 rounded-full bg-[#28A909]/25 text-[#4ADE80] font-bold">
                            {row.targetMult.toFixed(2)}x
                          </span>
                        ) : (
                          ''
                        )}
                      </span>
                      <span className="col-span-2 text-right font-mono tabular-nums text-[11px] font-bold text-[#4ADE80]">
                        {wonPrev ? winAmt.toLocaleString() : ''}
                      </span>
                    </div>
                  );
                })}
              </>
            ) : (
              mergedTopWins.map((row) => {
                const pal = AVATAR_PALETTES[row.avatarIdx % AVATAR_PALETTES.length];
                const winAmt = Math.round(row.winAmount);
                return (
                  <div
                    key={row.id}
                    className="grid grid-cols-12 items-center px-2 py-2 text-slate-200"
                  >
                    <div className="col-span-5 flex items-center gap-2 min-w-0">
                      <PlayerAvatar imgUrl={pal.imgUrl} sizeClass="w-7 h-7" bg={pal.bg} />
                      <span className="font-mono text-[11px] truncate">{row.label}</span>
                    </div>
                    <span className="col-span-3 text-right font-mono tabular-nums text-[11px]">
                      {row.stake.toFixed(2)}
                    </span>
                    <span className="col-span-2 text-center font-mono tabular-nums text-[10px]">
                      <span
                        className={`px-1.5 py-0.5 rounded-full font-bold ${
                          row.mult >= 40
                            ? 'bg-[#FFB020]/20 text-[#FFB020]'
                            : 'bg-[#00B8FF]/20 text-[#00B8FF]'
                        }`}
                      >
                        {row.mult.toFixed(2)}x
                      </span>
                    </span>
                    <span className="col-span-2 text-right font-mono tabular-nums text-[11px] font-bold text-[#22C55E]">
                      {winAmt.toLocaleString()}
                    </span>
                  </div>
                );
              })
            )}
          </div>

          {/* Pinned Footer: Provably Fair Game | Powered by SwariBet */}
          <div className="px-3.5 py-2.5 border-t border-[#30445F] bg-[#071426] flex items-center justify-between gap-2 text-[11px]">
            <button
              type="button"
              onClick={() => {
                const latestVal = snap.history[0] ?? 1.95;
                setSelectedFairRound({
                  roundNumber: buildRoundNumber(game.id, snap.roundIndex, 1),
                  multiplier: latestVal,
                  timestamp: formatRoundTimeHHMMSS(Date.now() - 14_000),
                  mode: 'info',
                });
              }}
              className="inline-flex items-center gap-1.5 text-[#AAB6C8] hover:text-white cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[#A3F500]" />
              <span>Provably Fair Game</span>
            </button>
            <span className="text-[#64748B]">
              Powered by <span className="font-extrabold tracking-tight text-white">SwariBet</span>
            </span>
          </div>
        </div>
      </div>

      {/* Menu Action Modal (Free Bets, Bet History, Limits, How To Play, Rules) */}
      <CrashMenuModal
        type={activeMenuModal}
        game={game}
        walletLedger={walletLedger}
        freeBets={freeBets}
        onSelectFreeBet={(voucher) => void handleUseFreeBet(voucher)}
        onClose={() => setActiveMenuModal(null)}
      />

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
