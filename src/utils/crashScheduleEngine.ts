// Server-authoritative synchronized Crash Game engine with SSE streaming (85ms ticks)
// and monotonic 60fps local interpolation bounded strictly by server-confirmed flight time.
// Predictions remain hidden on the server (crashPoint === null until phase === 'crashed').

import {
  fetchPublicCrashState,
  getCrashViewerId,
  ServerCrashLiveRoom,
  ServerPublicCrashState,
  verifyCrashedRoundServer,
} from './casinoControlClient';
import { buildApiUrl } from './apiConfig';

export type CrashRoundPhase = 'waiting' | 'flying' | 'crashed';

export interface CrashRoundSnapshot {
  gameId: string;
  roundKey: string; // unique across UTC day + round index, e.g. "aviator:20799:142"
  roundIndex: number;
  phase: CrashRoundPhase;
  countdown: number; // integer seconds left when waiting
  waitProgress: number; // 0..1 during waiting
  multiplier: number; // 1.00 when waiting, e^(0.14*t) when flying, crashPoint when crashed
  crashPoint: number | null; // null while waiting/flying from server so predictions never leak
  history: number[]; // last 14 crashed multipliers (most recent first)
  elapsedFlightSec: number;
  paused?: boolean;
  source?: 'server' | 'fallback';
}

const WAIT_MS = 2200;
const CRASH_HOLD_MS = 1800;
const GROWTH_RATE = 0.14;
const DAY_MS = 86_400_000;

const GAME_PHASE_SHIFTS: Record<string, number> = {
  aviator: 0,
  jetx: 2350,
  spaceman: 4900,
  'avionix-1': 7150,
  jetx3: 9800,
  aviatrix: 12100,
  pepeta: 14650,
  bazooka: 17200,
  footballx: 19400,
  balloon: 21950,
  helicopterx: 24300,
  cricketx: 26850,
  aviarush: 29100,
  aero: 31600,
  'crash-rocket-x': 33950,
  'sky-king-aviator': 36300,
  'space-xyz': 38750,
};

let serverClockOffsetMs = 0;
let syncStarted = false;

interface CachedCrashEntry {
  state: ServerPublicCrashState;
  receivedPerfMs: number;
}

const serverCrashCache = new Map<string, CachedCrashEntry>();
const inFlightCrashPolls = new Map<string, Promise<ServerPublicCrashState | null>>();
const lastCrashPollMs = new Map<string, number>();
const firstSyncAttemptMs = new Map<string, number>();
const verifiedRoundCache = new Map<string, number | 'pending' | 'unknown'>();
const MIN_CRASH_POLL_INTERVAL_MS = 240;

interface StreamSlot {
  es: EventSource;
  refCount: number;
}
const crashStreams = new Map<string, StreamSlot>();

interface VisualDisplayState {
  roundKey: string;
  displayedElapsedSec: number;
  displayedMultiplier: number;
  lastPerfMs: number;
  lastSnapshot: CrashRoundSnapshot | null;
}
const visualDisplayMap = new Map<string, VisualDisplayState>();

function applyIncomingServerCrashState(
  gameId: string,
  state: ServerPublicCrashState,
  roundTripHalfMs = 0
): ServerPublicCrashState {
  const prevEntry = serverCrashCache.get(gameId);
  const prevState = prevEntry?.state;

  // Reject stale / out-of-order packets so multiplier & elapsed time NEVER step backwards
  if (prevState) {
    if (state.serverTime < prevState.serverTime) {
      return prevState;
    }
    if (
      state.roundKey === prevState.roundKey &&
      state.phase === 'flying' &&
      prevState.phase === 'flying' &&
      (state.elapsedFlightSec < prevState.elapsedFlightSec ||
        state.multiplier < prevState.multiplier)
    ) {
      return prevState;
    }
    if (
      state.roundKey === prevState.roundKey &&
      prevState.phase === 'crashed' &&
      state.phase !== 'crashed'
    ) {
      return prevState;
    }
  }

  const nowDate = Date.now();
  serverClockOffsetMs = state.serverTime + roundTripHalfMs - nowDate;
  const nowPerf = typeof performance !== 'undefined' ? performance.now() : nowDate;
  serverCrashCache.set(gameId, {
    state,
    receivedPerfMs: nowPerf,
  });

  if (state.phase === 'crashed' && typeof state.crashPoint === 'number') {
    verifiedRoundCache.set(state.roundKey, state.crashPoint);
  }
  if (typeof window !== 'undefined' && state.liveRoom) {
    window.dispatchEvent(
      new CustomEvent('swaribet:crash-live-room', {
        detail: { gameId, roundKey: state.roundKey, liveRoom: state.liveRoom },
      })
    );
  }
  return state;
}

export function isCrashStreamOpen(gameId: string): boolean {
  const slot = crashStreams.get(gameId);
  return Boolean(slot && typeof EventSource !== 'undefined' && slot.es.readyState === EventSource.OPEN);
}

export function startCrashStream(gameId: string): () => void {
  if (!gameId || typeof window === 'undefined' || typeof EventSource === 'undefined') {
    return () => {};
  }
  if (!firstSyncAttemptMs.has(gameId)) {
    firstSyncAttemptMs.set(gameId, Date.now());
  }

  const existing = crashStreams.get(gameId);
  if (existing) {
    existing.refCount += 1;
    return () => stopCrashStream(gameId);
  }

  const viewerId = getCrashViewerId();
  const qs = viewerId ? `?viewerId=${encodeURIComponent(viewerId)}` : '';
  const es = new EventSource(buildApiUrl(`/api/crash/stream/${encodeURIComponent(gameId)}${qs}`));

  es.addEventListener('crashState', (ev) => {
    try {
      const parsed = JSON.parse((ev as MessageEvent).data) as ServerPublicCrashState;
      if (parsed && parsed.ok) {
        applyIncomingServerCrashState(gameId, parsed, 0);
      }
    } catch {
      // Ignore malformed frame
    }
  });

  es.onerror = () => {
    // EventSource reconnects automatically; poll fallback bridges any temporary outage
  };

  crashStreams.set(gameId, { es, refCount: 1 });
  return () => stopCrashStream(gameId);
}

function stopCrashStream(gameId: string): void {
  const slot = crashStreams.get(gameId);
  if (!slot) return;
  slot.refCount -= 1;
  if (slot.refCount <= 0) {
    try {
      slot.es.close();
    } catch {
      // Ignore close error
    }
    crashStreams.delete(gameId);
  }
}

export async function pollServerCrashState(
  gameId: string,
  force = false
): Promise<ServerPublicCrashState | null> {
  if (!gameId || typeof window === 'undefined') return null;
  if (!firstSyncAttemptMs.has(gameId)) {
    firstSyncAttemptMs.set(gameId, Date.now());
  }
  if (typeof document !== 'undefined' && document.hidden && !force) {
    return serverCrashCache.get(gameId)?.state ?? null;
  }
  const existing = inFlightCrashPolls.get(gameId);
  if (existing) return existing;

  const now = Date.now();
  const prevPoll = lastCrashPollMs.get(gameId) || 0;
  if (!force && now - prevPoll < MIN_CRASH_POLL_INTERVAL_MS) {
    return serverCrashCache.get(gameId)?.state ?? null;
  }
  lastCrashPollMs.set(gameId, now);

  const p = (async () => {
    try {
      const t0 = Date.now();
      const state = await fetchPublicCrashState(gameId);
      const t1 = Date.now();
      if (state) {
        return applyIncomingServerCrashState(gameId, state, (t1 - t0) / 2);
      }
    } catch {
      // Ignore transient poll failures
    } finally {
      inFlightCrashPolls.delete(gameId);
    }
    return null;
  })();

  inFlightCrashPolls.set(gameId, p);
  return p;
}

export function syncServerClock(): void {
  if (syncStarted || typeof window === 'undefined') return;
  syncStarted = true;

  const sample = async () => {
    try {
      const t0 = Date.now();
      const res = await fetch('/api/crash/sync', { cache: 'no-store' });
      if (!res.ok) return;
      const t1 = Date.now();
      const { safeParseJson } = await import('./safeFetch');
      const data = await safeParseJson<{ serverTime?: number }>(res);
      if (data && typeof data.serverTime === 'number') {
        const estimatedNow = data.serverTime + (t1 - t0) / 2;
        serverClockOffsetMs = estimatedNow - t1;
      }
    } catch {
      // Fall back silently to device UTC clock if offline
    }
  };

  void sample();
}

export function getGlobalNowMs(): number {
  return Date.now() + serverClockOffsetMs;
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function deterministicFloat(gameId: string, dayIndex: number, roundIndex: number): number {
  let s = hashSeed(`${gameId}:${dayIndex}:${roundIndex}`);
  s += 0x6d2b79f5;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function sampleDeterministicCrash(gameId: string, dayIndex: number, roundIndex: number): number {
  const rtp = 0.95;
  const maxCap = 30000;
  const u = deterministicFloat(gameId, dayIndex, roundIndex);
  const instantEdge = 1 - rtp;
  if (u < instantEdge) return 1.0;
  const scaledU = Math.min(0.9999999, Math.max(0, (u - instantEdge) / rtp));
  const raw = 1 / Math.max(1e-7, 1 - scaledU);
  return Number(Math.max(1.0, Math.min(maxCap, raw)).toFixed(2));
}

interface DayRoundEntry {
  roundIndex: number;
  startOffsetMs: number;
  endOffsetMs: number;
  flightMs: number;
  crashPoint: number;
}

const dayTableCache = new Map<string, { entries: DayRoundEntry[]; cursor: number; idx: number }>();

function getDayTable(gameId: string, dayIndex: number, minOffsetMs = DAY_MS + 45_000): DayRoundEntry[] {
  const key = `${gameId}:${dayIndex}`;
  let bucket = dayTableCache.get(key);
  if (!bucket) {
    if (dayTableCache.size > 48) {
      dayTableCache.clear();
    }
    bucket = { entries: [], cursor: 0, idx: 0 };
    dayTableCache.set(key, bucket);
  }

  const targetCursor = Math.min(DAY_MS + 45_000, Math.max(0, minOffsetMs) + 45_000);
  while (bucket.cursor < targetCursor) {
    const crashPoint = sampleDeterministicCrash(gameId, dayIndex, bucket.idx);
    const flightMs = Math.max(250, Math.round((Math.log(Math.max(1.01, crashPoint)) / GROWTH_RATE) * 1000));
    const totalMs = WAIT_MS + flightMs + CRASH_HOLD_MS;
    bucket.entries.push({
      roundIndex: bucket.idx,
      startOffsetMs: bucket.cursor,
      endOffsetMs: bucket.cursor + totalMs,
      flightMs,
      crashPoint,
    });
    bucket.cursor += totalMs;
    bucket.idx += 1;
  }

  return bucket.entries;
}

function getGameShift(gameId: string): number {
  if (gameId in GAME_PHASE_SHIFTS) return GAME_PHASE_SHIFTS[gameId];
  return (hashSeed(gameId) % 28) * 1000;
}

export function getCrashRoundSnapshot(gameId: string, rawNowMs = getGlobalNowMs()): CrashRoundSnapshot {
  const cached = serverCrashCache.get(gameId);
  const nowPerf = typeof performance !== 'undefined' ? performance.now() : Date.now();

  if (cached && nowPerf - cached.receivedPerfMs < 60_000) {
    const st = cached.state;
    const existingVis = visualDisplayMap.get(gameId);

    // Coalesce multiple caller reads within the same animation frame (~4ms)
    if (
      existingVis &&
      existingVis.lastSnapshot &&
      existingVis.roundKey === st.roundKey &&
      existingVis.lastSnapshot.phase === st.phase &&
      nowPerf - existingVis.lastPerfMs < 4
    ) {
      return existingVis.lastSnapshot;
    }

    const dtSec = Math.max(0, (nowPerf - cached.receivedPerfMs) / 1000);
    const paused = false;

    if (st.phase === 'waiting') {
      const waitProgress = Math.min(0.99, st.waitProgress + dtSec / (WAIT_MS / 1000));
      const countdown = Math.max(1, Math.ceil((1 - waitProgress) * (WAIT_MS / 1000)));
      const snap: CrashRoundSnapshot = {
        gameId,
        roundKey: st.roundKey,
        roundIndex: st.roundIndex,
        phase: 'waiting',
        countdown,
        waitProgress,
        multiplier: 1.0,
        crashPoint: null,
        history: st.history,
        elapsedFlightSec: 0,
        paused,
        source: 'server',
      };
      visualDisplayMap.set(gameId, {
        roundKey: st.roundKey,
        displayedElapsedSec: 0,
        displayedMultiplier: 1.0,
        lastPerfMs: nowPerf,
        lastSnapshot: snap,
      });
      return snap;
    }

    if (st.phase === 'flying') {
      // SERVER-CONFIRMED MONOTONIC FLIGHT INTERPOLATION:
      // 1. We NEVER extrapolate beyond `st.elapsedFlightSec` confirmed by the server,
      //    so it is mathematically IMPOSSIBLE to overshoot to 4.50x and snap back to 3.30x.
      // 2. A tiny ~90ms trailing runway behind the 85ms SSE stream keeps seconds & multiplier
      //    counting smoothly at 1.0x real time with zero mid-flight pauses or hangs.
      const prevVis = existingVis;
      const sameRound = Boolean(prevVis && prevVis.roundKey === st.roundKey);
      const confirmedElapsed = Math.max(0, st.elapsedFlightSec);
      const smoothTargetElapsed =
        confirmedElapsed > 0.14 ? Math.max(0, confirmedElapsed - 0.08) : confirmedElapsed;

      let nextElapsed: number;
      if (sameRound && prevVis) {
        const frameDtSec = Math.min(0.05, Math.max(0, (nowPerf - prevVis.lastPerfMs) / 1000));
        const lagToConfirmed = confirmedElapsed - prevVis.displayedElapsedSec;
        const lagToSmooth = smoothTargetElapsed - prevVis.displayedElapsedSec;
        // Catch up cleanly if we fell behind (e.g. tab resume or network jitter), otherwise advance at exact 1.0x seconds
        const rate =
          lagToSmooth > 0.45
            ? Math.min(4.0, 1.4 + lagToSmooth * 1.5)
            : lagToSmooth > 0.12
            ? 1.25
            : lagToConfirmed > 0.005
            ? 1.0
            : 0;
        const stepped = prevVis.displayedElapsedSec + frameDtSec * rate;
        nextElapsed = Math.max(
          prevVis.displayedElapsedSec,
          Math.min(confirmedElapsed, stepped)
        );
      } else {
        nextElapsed = smoothTargetElapsed;
      }

      const rawMult = Math.floor(Math.pow(Math.E, GROWTH_RATE * nextElapsed) * 100) / 100;
      const finalMult = sameRound && prevVis
        ? Math.max(prevVis.displayedMultiplier, Math.max(1.0, rawMult))
        : Math.max(1.0, rawMult);

      const snap: CrashRoundSnapshot = {
        gameId,
        roundKey: st.roundKey,
        roundIndex: st.roundIndex,
        phase: 'flying',
        countdown: 0,
        waitProgress: 1,
        multiplier: finalMult,
        crashPoint: null,
        history: st.history,
        elapsedFlightSec: nextElapsed,
        paused,
        source: 'server',
      };
      visualDisplayMap.set(gameId, {
        roundKey: st.roundKey,
        displayedElapsedSec: nextElapsed,
        displayedMultiplier: finalMult,
        lastPerfMs: nowPerf,
        lastSnapshot: snap,
      });
      return snap;
    }

    // st.phase === 'crashed'
    const crashTarget = Math.max(1.0, Number((st.crashPoint ?? st.multiplier).toFixed(2)));
    const targetFlightSec = Math.max(0, Math.log(Math.max(1.01, crashTarget)) / GROWTH_RATE);
    const prevVis = existingVis;
    const sameRound = Boolean(prevVis && prevVis.roundKey === st.roundKey);

    // If we were trailing slightly behind confirmed crashPoint (~90ms), glide smoothly right up to exact crashTarget
    // in <= ~120ms so there is never an abrupt jump, and NEVER overshoot or step backwards.
    if (sameRound && prevVis && prevVis.displayedMultiplier < crashTarget - 0.005) {
      const frameDtSec = Math.min(0.05, Math.max(0.004, (nowPerf - prevVis.lastPerfMs) / 1000));
      const remaining = crashTarget - prevVis.displayedMultiplier;
      const catchupRate = Math.max(0.85, remaining * 9.0);
      const stepMult = Math.max(0.01, Math.min(remaining, frameDtSec * catchupRate));
      const nextMult = Number(
        Math.min(
          crashTarget,
          Math.max(prevVis.displayedMultiplier, prevVis.displayedMultiplier + stepMult)
        ).toFixed(2)
      );
      const nextElapsed = Math.max(
        prevVis.displayedElapsedSec,
        Math.min(targetFlightSec, Math.log(Math.max(1.0, nextMult)) / GROWTH_RATE)
      );

      if (nextMult < crashTarget) {
        const snap: CrashRoundSnapshot = {
          gameId,
          roundKey: st.roundKey,
          roundIndex: st.roundIndex,
          phase: 'flying',
          countdown: 0,
          waitProgress: 1,
          multiplier: nextMult,
          crashPoint: null,
          history:
            st.history[0] === crashTarget ? st.history.slice(1) : st.history,
          elapsedFlightSec: nextElapsed,
          paused,
          source: 'server',
        };
        visualDisplayMap.set(gameId, {
          roundKey: st.roundKey,
          displayedElapsedSec: nextElapsed,
          displayedMultiplier: nextMult,
          lastPerfMs: nowPerf,
          lastSnapshot: snap,
        });
        return snap;
      }
    }

    const finalCrashMult =
      sameRound && prevVis && prevVis.displayedMultiplier > crashTarget
        ? crashTarget
        : crashTarget;

    const snap: CrashRoundSnapshot = {
      gameId,
      roundKey: st.roundKey,
      roundIndex: st.roundIndex,
      phase: 'crashed',
      countdown: 0,
      waitProgress: 1,
      multiplier: finalCrashMult,
      crashPoint: finalCrashMult,
      history: st.history,
      elapsedFlightSec: targetFlightSec,
      paused,
      source: 'server',
    };
    visualDisplayMap.set(gameId, {
      roundKey: st.roundKey,
      displayedElapsedSec: targetFlightSec,
      displayedMultiplier: finalCrashMult,
      lastPerfMs: nowPerf,
      lastSnapshot: snap,
    });
    return snap;
  }

  // While initial SSE/HTTP server sync is still connecting (< 3.5s), show clean Waiting/Syncing state
  // instead of flashing an unrelated offline deterministic round that would snap when server responds!
  const firstAttempt = firstSyncAttemptMs.get(gameId);
  if (typeof window !== 'undefined' && (!firstAttempt || Date.now() - firstAttempt < 3500)) {
    return {
      gameId,
      roundKey: `${gameId}:syncing:0`,
      roundIndex: 0,
      phase: 'waiting',
      countdown: 2,
      waitProgress: 0.15,
      multiplier: 1.0,
      crashPoint: null,
      history: [],
      elapsedFlightSec: 0,
      paused: false,
      source: 'server',
    };
  }

  // True offline fallback only when server is unreachable
  const shiftedNow = rawNowMs + getGameShift(gameId);
  const dayIndex = Math.floor(shiftedNow / DAY_MS);
  const offsetInDay = shiftedNow - dayIndex * DAY_MS;
  const table = getDayTable(gameId, dayIndex, offsetInDay);

  let lo = 0;
  let hi = table.length - 1;
  let matched = table[0];
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const item = table[mid];
    if (offsetInDay < item.startOffsetMs) {
      hi = mid - 1;
    } else if (offsetInDay >= item.endOffsetMs) {
      lo = mid + 1;
    } else {
      matched = item;
      break;
    }
  }

  const localMs = Math.max(0, offsetInDay - matched.startOffsetMs);
  let phase: CrashRoundPhase = 'waiting';
  let countdown = 0;
  let waitProgress = 0;
  let multiplier = 1.0;
  let elapsedFlightSec = 0;

  if (localMs < WAIT_MS) {
    phase = 'waiting';
    countdown = Math.max(1, Math.ceil((WAIT_MS - localMs) / 1000));
    waitProgress = localMs / WAIT_MS;
    multiplier = 1.0;
  } else if (localMs < WAIT_MS + matched.flightMs) {
    phase = 'flying';
    elapsedFlightSec = (localMs - WAIT_MS) / 1000;
    multiplier = Math.min(
      matched.crashPoint,
      Number(Math.pow(Math.E, GROWTH_RATE * elapsedFlightSec).toFixed(2))
    );
  } else {
    phase = 'crashed';
    elapsedFlightSec = matched.flightMs / 1000;
    multiplier = matched.crashPoint;
  }

  const history: number[] = [];
  if (phase === 'crashed') {
    history.push(matched.crashPoint);
  }
  for (let back = 1; history.length < 14; back += 1) {
    const prevIdx = matched.roundIndex - back;
    if (prevIdx >= 0) {
      history.push(table[prevIdx].crashPoint);
    } else {
      history.push(sampleDeterministicCrash(gameId, dayIndex - 1, 5200 + prevIdx));
    }
  }

  return {
    gameId,
    roundKey: `${gameId}:${dayIndex}:${matched.roundIndex}`,
    roundIndex: matched.roundIndex,
    phase,
    countdown,
    waitProgress,
    multiplier,
    crashPoint: phase === 'crashed' ? matched.crashPoint : null,
    history,
    elapsedFlightSec,
    paused: false,
    source: 'fallback',
  };
}

export function getRoundCrashPointStatus(
  roundKey: string
): { status: 'resolved' | 'pending' | 'unknown'; crashPoint: number | null } {
  const cached = verifiedRoundCache.get(roundKey);
  if (typeof cached === 'number') {
    return { status: 'resolved', crashPoint: cached };
  }
  if (cached === 'unknown') {
    return { status: 'unknown', crashPoint: null };
  }
  if (cached !== 'pending' && typeof window !== 'undefined') {
    verifiedRoundCache.set(roundKey, 'pending');
    void verifyCrashedRoundServer(roundKey).then((cp) => {
      if (typeof cp === 'number') {
        verifiedRoundCache.set(roundKey, cp);
      } else {
        verifiedRoundCache.set(roundKey, 'unknown');
      }
    });
  }
  return { status: 'pending', crashPoint: null };
}

export function getRoundCrashPointByKey(roundKey: string): number | null {
  const cached = verifiedRoundCache.get(roundKey);
  if (typeof cached === 'number') return cached;
  const parts = String(roundKey || '').split(':');
  if (parts.length !== 3) return null;
  const [gameId, dayStr, roundStr] = parts;
  const dayIndex = Number(dayStr);
  const roundIndex = Number(roundStr);
  if (!gameId || !Number.isInteger(dayIndex) || !Number.isInteger(roundIndex) || roundIndex < 0) {
    return null;
  }
  return sampleDeterministicCrash(gameId, dayIndex, roundIndex);
}

export interface CrashStageKinematics {
  x: number;
  y: number;
  tailX: number;
  tailY: number;
  pitchDeg: number;
  originX: number;
  originY: number;
}

export function computeCrashStageKinematics(
  gameId: string,
  phase: CrashRoundPhase,
  multiplier: number,
  elapsedFlightSec?: number
): CrashStageKinematics {
  const safeMult = Math.max(1.0, multiplier);
  const progress = phase === 'waiting' ? 0 : Math.min(1, Math.log(safeMult) / Math.log(12));
  const flightT =
    phase === 'waiting'
      ? 0
      : Math.max(0, elapsedFlightSec ?? Math.log(safeMult) / GROWTH_RATE);

  if (gameId === 'aviator') {
    const originX = 4;
    const originY = 92;
    if (phase === 'waiting') {
      return { x: 11.5, y: 85.5, tailX: 4, tailY: 92, pitchDeg: -6, originX, originY };
    }
    if (phase === 'crashed') {
      return { x: 120, y: -20, tailX: 112, tailY: -12, pitchDeg: -26, originX, originY };
    }
    const climbNorm = Math.min(1, flightT / 4.5);
    const easedClimb = 1 - Math.pow(1 - climbNorm, 2.15);
    const cruiseBlend = Math.min(1, Math.max(0, (flightT - 2.6) / 2.2));
    const waveY = Math.sin(Math.max(0, flightT - 2.4) * 1.85) * 4.8 * cruiseBlend;
    const waveX = Math.cos(Math.max(0, flightT - 2.4) * 1.15) * 2.8 * cruiseBlend;
    const highAltBoost = Math.min(4.5, Math.max(0, Math.log(safeMult) - 0.8) * 1.3);

    const x = Math.min(82, Math.max(11.5, 11.5 + easedClimb * 64.5 + waveX));
    const y = Math.max(13, Math.min(85.5, 85.5 - Math.pow(easedClimb, 0.94) * 62.5 - highAltBoost + waveY));
    const tailX = Math.max(originX, x - 3.2);
    const tailY = Math.min(originY, y + 2.4);
    const pitchDeg =
      -15 * (1 - cruiseBlend * 0.42) +
      Math.cos(Math.max(0, flightT - 2.4) * 1.85) * 2.6 * cruiseBlend;
    return { x, y, tailX, tailY, pitchDeg, originX, originY };
  }

  const originX = 8;
  const originY = 86;
  const climbNorm = Math.min(1, flightT / 5.0);
  const eased = 1 - Math.pow(1 - climbNorm, 2.05);
  const cruiseBlend = Math.min(1, Math.max(0, (flightT - 3.0) / 2.0));
  const wave = Math.sin(Math.max(0, flightT - 2.8) * 1.9) * 3.6 * cruiseBlend;

  let x = 13;
  let y = 83;
  let pitchDeg = -15;

  if (phase === 'waiting') {
    if (gameId === 'balloon') {
      x = 50;
      y = 52;
      pitchDeg = 0;
    } else {
      x = 13;
      y = 83;
      pitchDeg = -7;
    }
  } else if (phase === 'crashed') {
    if (gameId === 'balloon') {
      x = 50;
      y = 48;
      pitchDeg = 0;
    } else if (gameId === 'footballx' || gameId === 'cricketx') {
      x = 46 + progress * 36;
      y = 78 - Math.pow(progress, 0.85) * 52;
      pitchDeg = 0;
    } else if (gameId === 'spaceman') {
      x = 64;
      y = -18;
      pitchDeg = -28;
    } else {
      x = 122;
      y = -22;
      pitchDeg = -28;
    }
  } else if (gameId === 'balloon') {
    x = 50;
    y = 50 - eased * 6;
    pitchDeg = 0;
  } else if (gameId === 'footballx') {
    const bounce = Math.abs(Math.sin(flightT * 3.6)) * 13;
    x = 13 + eased * 67;
    y = Math.max(16, 78 - eased * 42 - bounce);
    pitchDeg = 0;
  } else if (gameId === 'cricketx') {
    const arc = Math.sin(Math.min(1, eased) * Math.PI) * 24;
    x = 12 + eased * 69;
    y = Math.max(14, 80 - eased * 38 - arc);
    pitchDeg = 0;
  } else if (gameId === 'helicopterx') {
    x = 15 + eased * 62;
    y = Math.max(17, 80 - eased * 54 + wave);
    pitchDeg = -5;
  } else if (gameId === 'spaceman') {
    x = 15 + eased * 63;
    y = Math.max(16, 82 - eased * 58 + wave * 1.1);
    pitchDeg = -12;
  } else if (gameId === 'bazooka' || gameId === 'pepeta') {
    x = 13 + eased * 65;
    y = Math.max(15, 84 - Math.pow(eased, 1.12) * 62 + wave * 0.7);
    pitchDeg = -26;
  } else {
    x = 13 + eased * 65;
    y = Math.max(15, 83 - Math.pow(eased, 0.95) * 61 + wave);
    pitchDeg = -15;
  }

  return {
    x,
    y,
    tailX: Math.max(8, x - 3),
    tailY: Math.min(86, y + 2),
    pitchDeg,
    originX,
    originY,
  };
}

export function getCrashLiveRoomSnapshot(gameId: string): ServerCrashLiveRoom | null {
  return serverCrashCache.get(gameId)?.state.liveRoom ?? null;
}
