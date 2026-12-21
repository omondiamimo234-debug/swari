import { auth } from '../firebase';
import { CasinoPublicConfig } from '../types/sportsbook';
import { safeFetchJson } from './safeFetch';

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
}

let crashRateLimitUntilMs = 0;

export function isCrashPollRateLimited(): boolean {
  return Date.now() < crashRateLimitUntilMs;
}

export async function fetchPublicCrashState(
  gameId: string
): Promise<ServerPublicCrashState | null> {
  if (Date.now() < crashRateLimitUntilMs) return null;
  const { ok, status, data } = await safeFetchJson<ServerPublicCrashState>(
    `/api/crash/public-state/${encodeURIComponent(gameId)}`,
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
