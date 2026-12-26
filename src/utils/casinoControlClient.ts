import { auth } from '../firebase';
import {
  CasinoDemoWalletState,
  CasinoEngine,
  CasinoHistoryItem,
  CasinoPublicConfig,
  CasinoWalletMode,
} from '../types/sportsbook';
import { safeFetchJson } from './safeFetch';
import { buildApiUrl } from './apiConfig';

const DEFAULT_PUBLIC_CONFIG: CasinoPublicConfig = {
  globalMode: 'balanced',
  globalWinRatePct: 44,
  maxMultiplierCap: 30000,
  pausedGames: [],
  gameModes: {},
  updatedAtIso: '',
};

let cachedPublicConfig: CasinoPublicConfig = { ...DEFAULT_PUBLIC_CONFIG };
let listeners = new Set<(cfg: CasinoPublicConfig) => void>();
let eventSourceStarted = false;
let initialFetchPromise: Promise<CasinoPublicConfig> | null = null;

function notifyListeners(cfg: CasinoPublicConfig) {
  cachedPublicConfig = cfg;
  listeners.forEach((fn) => {
    try {
      fn(cfg);
    } catch {
      // Ignore subscriber errors
    }
  });
}

export async function fetchPublicCasinoConfig(): Promise<CasinoPublicConfig> {
  if (initialFetchPromise) return initialFetchPromise;
  initialFetchPromise = (async () => {
    try {
      const { ok, data } = await safeFetchJson<{ ok?: boolean; config?: CasinoPublicConfig }>(
        '/api/casino/public-config',
        { cache: 'no-store' }
      );
      if (ok && data?.config) {
        notifyListeners(data.config);
        return data.config;
      }
    } catch {
      // Ignore transient network errors
    } finally {
      initialFetchPromise = null;
    }
    return cachedPublicConfig;
  })();
  return initialFetchPromise;
}

export function getCachedPublicCasinoConfig(): CasinoPublicConfig {
  return cachedPublicConfig;
}

export function isGamePausedInConfig(
  cfg: CasinoPublicConfig | null | undefined,
  gameId: string
): boolean {
  if (!cfg || !gameId) return false;
  return Array.isArray(cfg.pausedGames) && cfg.pausedGames.includes(gameId);
}

export function pushPublicCasinoConfig(cfg: CasinoPublicConfig) {
  if (!cfg || !Array.isArray(cfg.pausedGames)) return;
  notifyListeners(cfg);
}

function ensureCasinoControlEventListener() {
  if (eventSourceStarted || typeof window === 'undefined') {
    return;
  }
  eventSourceStarted = true;
  window.addEventListener('swaribet:casino-control-updated', (ev) => {
    const detail = (ev as CustomEvent<CasinoPublicConfig>).detail;
    if (detail && Array.isArray(detail.pausedGames)) {
      notifyListeners(detail);
    } else {
      void fetchPublicCasinoConfig();
    }
  });
}

export function subscribePublicCasinoConfig(
  onChange: (cfg: CasinoPublicConfig) => void
): () => void {
  listeners.add(onChange);
  onChange(cachedPublicConfig);
  ensureCasinoControlEventListener();
  void fetchPublicCasinoConfig();
  return () => {
    listeners.delete(onChange);
  };
}

export async function requestCasinoOutcome(
  gameId: string,
  betParams: Record<string, unknown> = {}
): Promise<{
  ok: boolean;
  paused?: boolean;
  error?: string;
  maxMultiplierCap?: number;
  outcome?: Record<string, unknown>;
}> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  try {
    if (auth.currentUser) {
      const token = await auth.currentUser.getIdToken();
      if (token) headers.Authorization = `Bearer ${token}`;
    }
  } catch {
    // Allow unauthenticated preview if needed; server enforces rules
  }

  const { ok, status, data } = await safeFetchJson<{
    ok?: boolean;
    paused?: boolean;
    error?: string;
    maxMultiplierCap?: number;
    outcome?: Record<string, unknown>;
  }>('/api/casino/outcome', {
    method: 'POST',
    headers,
    body: JSON.stringify({ gameId, betParams }),
  });

  if (!ok || !data?.ok) {
    return {
      ok: false,
      paused: Boolean(data?.paused || status === 423),
      error:
        data?.error ||
        (status === 423
          ? 'This game is currently paused by Admin.'
          : 'Unable to fetch round outcome from server.'),
    };
  }

  return {
    ok: true,
    maxMultiplierCap: data.maxMultiplierCap,
    outcome: data.outcome || {},
  };
}

export interface ServerCrashLiveBetRow {
  id: string;
  label: string;
  avatarIdx: number;
  panel: 1 | 2;
  stake: number;
  cashedOutAt: number | null;
  winAmount: number | null;
  isFreeBet: boolean;
  isYou: boolean;
}

export interface ServerCrashPrevRoundSummary {
  roundKey: string;
  crashPoint: number | null;
  totalBets: number;
  cashedOutCount: number;
  totalWinKes: number;
  bets: Omit<ServerCrashLiveBetRow, 'isYou'>[];
}

export interface ServerCrashTopWinRow {
  id: string;
  gameId: string;
  label: string;
  avatarIdx: number;
  stake: number;
  mult: number;
  winAmount: number;
  recordedAtMs: number;
}

export interface ServerCrashLiveRoom {
  onlineCount: number;
  totalBets: number;
  cashedOutCount: number;
  totalWinKes: number;
  bets: ServerCrashLiveBetRow[];
  previousRound: ServerCrashPrevRoundSummary | null;
  topWins: ServerCrashTopWinRow[];
}

export interface ServerPublicCrashState {
  ok: boolean;
  serverTime: number;
  gameId: string;
  roundKey: string;
  roundIndex: number;
  phase: 'waiting' | 'flying' | 'crashed';
  countdown: number;
  waitProgress: number;
  multiplier: number;
  crashPoint: number | null;
  history: number[];
  elapsedFlightSec: number;
  paused: boolean;
  maxMultiplierCap: number;
  globalMode: string;
  liveRoom?: ServerCrashLiveRoom;
}

const CRASH_VIEWER_STORAGE_KEY = 'swaribet_crash_viewer_id_v1';
let cachedCrashViewerId = '';

export function getCrashViewerId(): string {
  if (cachedCrashViewerId) return cachedCrashViewerId;
  if (typeof window === 'undefined') return '';
  try {
    const existing = window.sessionStorage.getItem(CRASH_VIEWER_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
      cachedCrashViewerId = existing;
      return existing;
    }
    const rnd =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().replace(/-/g, '')
        : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
    const nextId = `vw_${rnd}`.slice(0, 48);
    window.sessionStorage.setItem(CRASH_VIEWER_STORAGE_KEY, nextId);
    cachedCrashViewerId = nextId;
    return nextId;
  } catch {
    cachedCrashViewerId = `vw_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    return cachedCrashViewerId;
  }
}

async function getOptionalAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  try {
    if (auth.currentUser) {
      const token = await auth.currentUser.getIdToken();
      if (token) headers.Authorization = `Bearer ${token}`;
    }
  } catch {
    // Optional auth
  }
  return headers;
}

function getLocalCrashDisplayName(): string | undefined {
  const user = auth.currentUser;
  if (!user) return undefined;
  const dn = String(user.displayName || '').trim();
  if (dn && !dn.includes('@')) return dn;
  const phone = String(user.phoneNumber || '').trim();
  if (phone && phone.length >= 6) {
    return `${phone.slice(0, 6)}***${phone.slice(-2)}`;
  }
  return undefined;
}

function getLocalCrashAvatarIdx(): number {
  if (typeof window === 'undefined') return 3;
  try {
    const n = Number(window.localStorage.getItem('swaribet_crash_avatar'));
    return Number.isFinite(n) && n >= 0 ? Math.floor(n) % 12 : 3;
  } catch {
    return 3;
  }
}

export function sendCrashPresence(gameId: string, leave = false): void {
  if (!gameId || typeof window === 'undefined') return;
  const viewerId = getCrashViewerId();
  if (!viewerId) return;
  const bodyStr = JSON.stringify({ gameId, viewerId, leave });
  const presenceUrl = buildApiUrl('/api/crash/presence');
  if (leave && typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
    try {
      const blob = new Blob([bodyStr], { type: 'text/plain' });
      navigator.sendBeacon(presenceUrl, blob);
      return;
    } catch {
      // Fallback to fetch keepalive below
    }
  }
  void fetch(presenceUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: bodyStr,
    keepalive: leave,
  }).catch(() => {});
}

export async function publishCrashLiveBet(params: {
  gameId: string;
  roundKey: string;
  panel: 1 | 2;
  stake: number;
  isFreeBet?: boolean;
}): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    const headers = await getOptionalAuthHeaders();
    await fetch('/api/crash/live-bet', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        ...params,
        viewerId: getCrashViewerId(),
        avatarIdx: getLocalCrashAvatarIdx(),
        displayName: getLocalCrashDisplayName(),
      }),
    });
  } catch {
    // Non-fatal real-room sync
  }
}

export async function publishCrashLiveBetCancel(params: {
  gameId: string;
  roundKey: string;
  panel: 1 | 2;
}): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    const headers = await getOptionalAuthHeaders();
    await fetch('/api/crash/live-bet/cancel', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        ...params,
        viewerId: getCrashViewerId(),
      }),
    });
  } catch {
    // Non-fatal real-room sync
  }
}

export async function publishCrashLiveCashout(params: {
  gameId: string;
  roundKey: string;
  panel: 1 | 2;
  mult: number;
  stake: number;
  winAmount: number;
}): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    const headers = await getOptionalAuthHeaders();
    await fetch('/api/crash/live-cashout', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        ...params,
        viewerId: getCrashViewerId(),
        avatarIdx: getLocalCrashAvatarIdx(),
        displayName: getLocalCrashDisplayName(),
      }),
    });
  } catch {
    // Non-fatal real-room sync
  }
}

let crashRateLimitUntilMs = 0;

export function isCrashPollRateLimited(): boolean {
  return Date.now() < crashRateLimitUntilMs;
}

export async function fetchPublicCrashState(
  gameId: string
): Promise<ServerPublicCrashState | null> {
  if (Date.now() < crashRateLimitUntilMs) return null;
  const viewerId = getCrashViewerId();
  const qs = viewerId ? `?viewerId=${encodeURIComponent(viewerId)}` : '';
  const { ok, status, data } = await safeFetchJson<ServerPublicCrashState>(
    `/api/crash/public-state/${encodeURIComponent(gameId)}${qs}`,
    { cache: 'no-store' }
  );
  if (status === 429) {
    crashRateLimitUntilMs = Date.now() + 10_000;
    return null;
  }
  if (!ok || !data?.ok) return null;
  return data;
}

export async function verifyCrashedRoundServer(roundKey: string): Promise<number | null> {
  const { ok, data } = await safeFetchJson<{ ok?: boolean; crashPoint?: number }>(
    '/api/crash/verify-round',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roundKey }),
    }
  );
  if (!ok || !data?.ok || typeof data.crashPoint !== 'number') return null;
  return data.crashPoint;
}

// =========================================================================
// Neon-Backed Demo Wallet, Authoritative Play & Casino History Client
// =========================================================================
const DEMO_KEY_STORAGE = 'swaribet_demo_player_key_v1';
let cachedDemoWallet: CasinoDemoWalletState | null = null;
let cachedDemoHistory: CasinoHistoryItem[] = [];
const demoListeners = new Set<
  (wallet: CasinoDemoWalletState | null, history: CasinoHistoryItem[]) => void
>();

export function getDemoPlayerKey(): string {
  if (typeof window === 'undefined') return 'demo_ssr_guest';
  try {
    const uid = auth.currentUser?.uid;
    if (uid) return `uid_${uid}`;
    const saved = window.localStorage.getItem(DEMO_KEY_STORAGE);
    if (saved && /^demo_[a-zA-Z0-9_-]{8,64}$/.test(saved)) return saved;
    const rnd =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().replace(/-/g, '')
        : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
    const next = `demo_${rnd}`.slice(0, 48);
    window.localStorage.setItem(DEMO_KEY_STORAGE, next);
    return next;
  } catch {
    return `demo_${Date.now().toString(36)}`;
  }
}

function notifyDemoListeners(
  wallet: CasinoDemoWalletState | null,
  history?: CasinoHistoryItem[]
) {
  if (wallet) cachedDemoWallet = wallet;
  if (Array.isArray(history)) cachedDemoHistory = history;
  demoListeners.forEach((fn) => {
    try {
      fn(cachedDemoWallet, cachedDemoHistory);
    } catch {
      // Ignore subscriber errors
    }
  });
}

export function prependLocalHistoryItem(item?: CasinoHistoryItem) {
  if (!item) return;
  cachedDemoHistory = [item, ...cachedDemoHistory.filter((h) => h.id !== item.id)].slice(0, 30);
  notifyDemoListeners(cachedDemoWallet, cachedDemoHistory);
}

export function getCachedDemoState(): {
  wallet: CasinoDemoWalletState | null;
  history: CasinoHistoryItem[];
} {
  return { wallet: cachedDemoWallet, history: cachedDemoHistory };
}

export function subscribeDemoWallet(
  onChange: (wallet: CasinoDemoWalletState | null, history: CasinoHistoryItem[]) => void
): () => void {
  demoListeners.add(onChange);
  onChange(cachedDemoWallet, cachedDemoHistory);
  if (!cachedDemoWallet) {
    void fetchDemoWallet();
  }
  return () => {
    demoListeners.delete(onChange);
  };
}

export async function fetchDemoWallet(): Promise<{
  ok: boolean;
  wallet?: CasinoDemoWalletState;
  history?: CasinoHistoryItem[];
  error?: string;
}> {
  const playerKey = getDemoPlayerKey();
  const headers = await getOptionalAuthHeaders();
  const { ok, data } = await safeFetchJson<{
    ok?: boolean;
    wallet?: CasinoDemoWalletState;
    history?: CasinoHistoryItem[];
    error?: string;
  }>(`/api/casino/demo-wallet?playerKey=${encodeURIComponent(playerKey)}`, {
    headers,
    cache: 'no-store',
  });
  if (ok && data?.ok && data.wallet) {
    notifyDemoListeners(data.wallet, data.history || []);
    return { ok: true, wallet: data.wallet, history: data.history || [] };
  }
  return { ok: false, error: data?.error || 'Could not load demo wallet.' };
}

export async function refillDemoWalletServer(): Promise<{
  ok: boolean;
  wallet?: CasinoDemoWalletState;
  error?: string;
}> {
  const playerKey = getDemoPlayerKey();
  const headers = await getOptionalAuthHeaders();
  const { ok, data } = await safeFetchJson<{
    ok?: boolean;
    wallet?: CasinoDemoWalletState;
    history?: CasinoHistoryItem[];
    error?: string;
  }>('/api/casino/demo-wallet/refill', {
    method: 'POST',
    headers,
    body: JSON.stringify({ playerKey }),
  });
  if (ok && data?.ok && data.wallet) {
    notifyDemoListeners(data.wallet, data.history);
    return { ok: true, wallet: data.wallet };
  }
  return { ok: false, error: data?.error || 'Could not refill demo chips.' };
}

let demoDeltaQueue: Promise<void> = Promise.resolve();

export async function sendDemoWalletDelta(params: {
  delta: number;
  gameId: string;
  gameTitle: string;
  engine: CasinoEngine;
  label: string;
  multiplier?: number;
}): Promise<{ ok: boolean; wallet?: CasinoDemoWalletState; error?: string }> {
  const execute = async () => {
    const playerKey = getDemoPlayerKey();
    const headers = await getOptionalAuthHeaders();
    const { ok, data } = await safeFetchJson<{
      ok?: boolean;
      wallet?: CasinoDemoWalletState;
      historyItem?: CasinoHistoryItem;
      error?: string;
    }>('/api/casino/demo-wallet/delta', {
      method: 'POST',
      headers,
      body: JSON.stringify({ ...params, playerKey }),
    });
    if (ok && data?.ok && data.wallet) {
      if (data.historyItem) prependLocalHistoryItem(data.historyItem);
      notifyDemoListeners(data.wallet);
      return { ok: true, wallet: data.wallet };
    }
    return { ok: false, error: data?.error || 'Demo wallet adjustment failed.' };
  };

  const queued = demoDeltaQueue.then(execute, execute);
  demoDeltaQueue = queued.then(
    () => undefined,
    () => undefined
  );
  return queued;
}

export async function playAuthoritativeCasinoRound<
  T = Record<string, unknown>
>(params: {
  gameId: string;
  stake?: number;
  walletMode: CasinoWalletMode;
  action?: string;
  roundId?: string;
  heldIndices?: number[];
  choice?: string;
  betParams?: Record<string, unknown>;
}): Promise<{
  ok: boolean;
  paused?: boolean;
  error?: string;
  wallet?: CasinoDemoWalletState;
  historyItem?: CasinoHistoryItem;
} & T> {
  const playerKey = getDemoPlayerKey();
  const headers = await getOptionalAuthHeaders();
  const { ok, status, data } = await safeFetchJson<
    {
      ok?: boolean;
      paused?: boolean;
      error?: string;
      wallet?: CasinoDemoWalletState;
      historyItem?: CasinoHistoryItem;
    } & T
  >('/api/casino/play', {
    method: 'POST',
    headers,
    body: JSON.stringify({ ...params, playerKey }),
  });

  if (!ok || !data?.ok) {
    return {
      ok: false,
      paused: Boolean(data?.paused || status === 423),
      error:
        data?.error ||
        (status === 423
          ? 'This game is currently disabled by Admin.'
          : 'Unable to execute casino round.'),
    } as { ok: boolean; paused?: boolean; error?: string } & T;
  }

  if (data.wallet) {
    notifyDemoListeners(data.wallet);
  }
  if (data.historyItem) {
    prependLocalHistoryItem(data.historyItem);
  }
  return { ...data, ok: true };
}

export async function logRealCasinoHistory(params: {
  gameId: string;
  gameTitle: string;
  engine: CasinoEngine;
  stake: number;
  payout: number;
  multiplier: number;
  outcomeSummary: string;
  rngProofHash?: string;
  balanceAfter?: number | null;
}): Promise<void> {
  try {
    const playerKey = getDemoPlayerKey();
    const headers = await getOptionalAuthHeaders();
    const { ok, data } = await safeFetchJson<{ ok?: boolean; historyItem?: CasinoHistoryItem }>(
      '/api/casino/history',
      {
        method: 'POST',
        headers,
        body: JSON.stringify({ ...params, walletMode: 'real', playerKey }),
      }
    );
    if (ok && data?.historyItem) {
      prependLocalHistoryItem(data.historyItem);
    }
  } catch {
    // Non-fatal history logging
  }
}

