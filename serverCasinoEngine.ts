import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { CASINO_GAMES } from './src/data/sportsbookData';
import type {
  CasinoEngine,
  CasinoHouseMode,
  CasinoPublicConfig,
} from './src/types/sportsbook';

export interface ForcedGamePrediction {
  id: string;
  label: string;
  payload: Record<string, unknown>;
  createdAtIso: string;
}

export interface NextGamePrediction {
  predictionId: string;
  gameId: string;
  engine: CasinoEngine;
  source: 'forced' | 'rng';
  summary: string;
  winProbabilityPct: number;
  payload: Record<string, unknown>;
  generatedAtIso: string;
}

export interface GameControlRule {
  mode: CasinoHouseMode;
  winRatePct: number;
  maxMultiplierCap: number;
  paused: boolean;
  forcedQueue: ForcedGamePrediction[];
}

export interface RecentCasinoOutcome {
  id: string;
  gameId: string;
  gameTitle: string;
  engine: CasinoEngine;
  summary: string;
  source: 'forced' | 'rng';
  createdAtIso: string;
}

export interface CrashScheduledRound {
  roundIndex: number;
  roundKey: string;
  crashPoint: number;
  overridden: boolean;
  startMs: number;
  waitMs: number;
  flightMs: number;
  holdMs: number;
}

export interface CasinoControlStateFile {
  globalMode: CasinoHouseMode;
  globalWinRatePct: number;
  maxMultiplierCap: number;
  pausedGames: string[];
  rulesByGame: Record<string, GameControlRule>;
  precomputedNext: Record<string, NextGamePrediction>;
  crashHistoryByGame: Record<string, number[]>;
  recentOutcomes: RecentCasinoOutcome[];
  updatedAtIso: string;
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
};

const RED_NUMBERS = new Set([
  1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36,
]);

const WHEEL_VALS = [
  1.1, 2, 1.1, 4, 1.1, 2, 8, 1.1, 2, 4, 1.1, 12,
  1.1, 2, 1.1, 4, 2, 8, 1.1, 2, 4, 1.1, 20, 2,
];

const PLINKO_BUCKETS: Record<'low' | 'medium' | 'high', number[]> = {
  low: [5.5, 2.0, 1.3, 1.1, 1.0, 0.3, 1.0, 1.1, 1.3, 2.0, 5.5],
  medium: [14, 4.0, 1.7, 1.1, 0.8, 0.2, 0.8, 1.1, 1.7, 4.0, 14],
  high: [48, 7.5, 2.2, 1.1, 0.4, 0.1, 0.4, 1.1, 2.2, 7.5, 48],
};

function defaultWinRateForMode(mode: CasinoHouseMode): number {
  if (mode === 'house_favor') return 22;
  if (mode === 'player_boost') return 72;
  return 44;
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

const MAX_CRASH_MULTIPLIER = 30000;

function computeTargetRtp(mode: CasinoHouseMode, winRatePct: number): number {
  const pct = Math.max(5, Math.min(95, Number(winRatePct) || 44));
  if (mode === 'house_favor') {
    // Tighter house margin (80% – 91% RTP, default 22% -> ~85.5% RTP)
    return Math.max(0.8, Math.min(0.91, 0.8 + ((pct - 5) / 90) * 0.11));
  }
  if (mode === 'player_boost') {
    // Generous player wins while preserving sustainable edge (96% – 98.5% RTP)
    return Math.max(0.96, Math.min(0.985, 0.96 + ((pct - 5) / 90) * 0.025));
  }
  // Balanced global default: exact 95% RTP (5% house edge) at winRatePct = 44%
  const offset = ((pct - 44) / 51) * 0.025;
  return Math.max(0.91, Math.min(0.975, 0.95 + offset));
}

function sampleModeAwareCrash(
  gameId: string,
  dayIndex: number,
  roundIndex: number,
  mode: CasinoHouseMode,
  winRatePct: number,
  maxCap: number
): number {
  const safeCap = Math.max(1.05, Math.min(MAX_CRASH_MULTIPLIER, Number(maxCap) || MAX_CRASH_MULTIPLIER));
  const rtp = computeTargetRtp(mode, winRatePct);
  const cryptoU = crypto.randomInt(0, 1_000_000_000) / 1_000_000_000;
  const detU = deterministicFloat(gameId, dayIndex, roundIndex);
  // High-entropy global uniform u in [0, 1)
  const u = (cryptoU + detU) % 1;

  // Heavy-tail provably-fair crash curve: P(M >= x) = rtp / x
  // At 95% RTP: 5% instant 1.00x (house edge), ~47.5% >= 2x, ~9.5% >= 10x,
  // ~4.75% >= 20x, ~2.38% >= 40x, ~1.9% >= 50x, ~0.95% >= 100x,
  // ~0.32% >= 300x, rare climbs up to 30,000x!
  const instantEdge = 1 - rtp;
  if (u < instantEdge) {
    return 1.0;
  }
  const scaledU = Math.min(0.9999999, Math.max(0, (u - instantEdge) / rtp));
  const raw = 1 / Math.max(1e-7, 1 - scaledU);
  const clamped = Math.max(1.0, Math.min(safeCap, raw));
  return Number(clamped.toFixed(2));
}

function getFlightMs(crashPoint: number): number {
  return Math.max(250, Math.round((Math.log(Math.max(1.01, crashPoint)) / GROWTH_RATE) * 1000));
}

function pickRouletteSummary(num: number): string {
  if (num === 0) return 'Green #0 (Zero)';
  const col = RED_NUMBERS.has(num) ? 'Red' : 'Black';
  const parity = num % 2 === 0 ? 'Even' : 'Odd';
  return `${col} #${num} (${parity})`;
}

export class ServerCasinoControlEngine {
  private filePath: string;
  private state: CasinoControlStateFile;
  private crashQueues = new Map<string, CrashScheduledRound[]>();
  private resolvedCrashRounds = new Map<string, number>();
  private onControlChanged?: (publicCfg: CasinoPublicConfig) => void;

  constructor(dataDir: string, onControlChanged?: (publicCfg: CasinoPublicConfig) => void) {
    this.filePath = path.join(dataDir, 'casino_control.json');
    this.onControlChanged = onControlChanged;
    this.state = this.loadOrInitState();
    this.bootstrapCrashQueues();
    this.ensureAllPrecomputedPredictions();
  }

  private loadOrInitState(): CasinoControlStateFile {
    const fallback: CasinoControlStateFile = {
      globalMode: 'balanced',
      globalWinRatePct: 44,
      maxMultiplierCap: MAX_CRASH_MULTIPLIER,
      pausedGames: [],
      rulesByGame: {},
      precomputedNext: {},
      crashHistoryByGame: {},
      recentOutcomes: [],
      updatedAtIso: new Date().toISOString(),
    };
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = JSON.parse(fs.readFileSync(this.filePath, 'utf8')) as Partial<CasinoControlStateFile>;
        return {
          globalMode:
            raw.globalMode === 'house_favor' || raw.globalMode === 'player_boost'
              ? raw.globalMode
              : 'balanced',
          globalWinRatePct: Number.isFinite(Number(raw.globalWinRatePct))
            ? Math.max(5, Math.min(95, Number(raw.globalWinRatePct)))
            : 44,
          maxMultiplierCap: Number.isFinite(Number(raw.maxMultiplierCap))
            ? Math.max(1.05, Math.min(MAX_CRASH_MULTIPLIER, Number(raw.maxMultiplierCap)))
            : MAX_CRASH_MULTIPLIER,
          pausedGames: Array.isArray(raw.pausedGames)
            ? raw.pausedGames.map(String).slice(0, 80)
            : [],
          rulesByGame:
            raw.rulesByGame && typeof raw.rulesByGame === 'object' ? raw.rulesByGame : {},
          precomputedNext:
            raw.precomputedNext && typeof raw.precomputedNext === 'object' ? raw.precomputedNext : {},
          crashHistoryByGame:
            raw.crashHistoryByGame && typeof raw.crashHistoryByGame === 'object'
              ? raw.crashHistoryByGame
              : {},
          recentOutcomes: Array.isArray(raw.recentOutcomes) ? raw.recentOutcomes.slice(0, 40) : [],
          updatedAtIso:
            typeof raw.updatedAtIso === 'string' && raw.updatedAtIso
              ? raw.updatedAtIso
              : new Date().toISOString(),
        };
      }
    } catch {
      // Fallback cleanly
    }
    return fallback;
  }

  private persistState(broadcast = false) {
    this.state.updatedAtIso = new Date().toISOString();
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(this.filePath, JSON.stringify(this.state, null, 2));
    } catch {
      // Non-fatal
    }
    if (broadcast && this.onControlChanged) {
      this.onControlChanged(this.getPublicConfig());
    }
  }

  public getEffectiveRule(gameId: string): GameControlRule {
    const custom = this.state.rulesByGame[gameId];
    const mode = custom?.mode || this.state.globalMode;
    const winRatePct =
      typeof custom?.winRatePct === 'number'
        ? Math.max(5, Math.min(95, custom.winRatePct))
        : this.state.globalWinRatePct;
    const maxMultiplierCap =
      typeof custom?.maxMultiplierCap === 'number'
        ? Math.max(1.05, Math.min(MAX_CRASH_MULTIPLIER, custom.maxMultiplierCap))
        : this.state.maxMultiplierCap;
    const paused = Boolean(custom?.paused || this.state.pausedGames.includes(gameId));
    return {
      mode,
      winRatePct,
      maxMultiplierCap,
      paused,
      forcedQueue: Array.isArray(custom?.forcedQueue) ? custom.forcedQueue : [],
    };
  }

  public getPublicConfig(): CasinoPublicConfig {
    const gameModes: Record<string, CasinoHouseMode> = {};
    for (const [gid, r] of Object.entries(this.state.rulesByGame)) {
      if (r?.mode) gameModes[gid] = r.mode;
    }
    const pausedSet = new Set(this.state.pausedGames);
    for (const [gid, r] of Object.entries(this.state.rulesByGame)) {
      if (r?.paused) pausedSet.add(gid);
    }
    return {
      globalMode: this.state.globalMode,
      globalWinRatePct: this.state.globalWinRatePct,
      maxMultiplierCap: this.state.maxMultiplierCap,
      pausedGames: Array.from(pausedSet).slice(0, 80),
      gameModes,
      updatedAtIso: this.state.updatedAtIso,
    };
  }

  private bootstrapCrashQueues() {
    const now = Date.now();
    const crashGames = CASINO_GAMES.filter((g) => g.engine === 'crash');
    for (const g of crashGames) {
      this.ensureCrashQueueForGame(g.id, now);
    }
  }

  private ensureCrashQueueForGame(gameId: string, nowMs = Date.now()): CrashScheduledRound[] {
    let queue = this.crashQueues.get(gameId);
    const shift = GAME_PHASE_SHIFTS[gameId] ?? (hashSeed(gameId) % 28) * 1000;
    const dayIndex = Math.floor((nowMs + shift) / DAY_MS);

    if (!queue || queue.length === 0) {
      queue = [];
      const baseRoundIdx = Math.floor(((nowMs + shift) % DAY_MS) / 8000);
      let cursor = nowMs - 800;
      const rule = this.getEffectiveRule(gameId);
      for (let i = 0; i < 7; i += 1) {
        const roundIndex = baseRoundIdx + i;
        const cp = sampleModeAwareCrash(
          gameId,
          dayIndex,
          roundIndex,
          rule.mode,
          rule.winRatePct,
          rule.maxMultiplierCap
        );
        const flightMs = getFlightMs(cp);
        queue.push({
          roundIndex,
          roundKey: `${gameId}:${dayIndex}:${roundIndex}`,
          crashPoint: cp,
          overridden: false,
          startMs: cursor,
          waitMs: WAIT_MS,
          flightMs,
          holdMs: CRASH_HOLD_MS,
        });
        cursor += WAIT_MS + flightMs + CRASH_HOLD_MS;
      }
      this.crashQueues.set(gameId, queue);
      if (!this.state.crashHistoryByGame[gameId] || this.state.crashHistoryByGame[gameId].length < 8) {
        const hist: number[] = [];
        for (let k = 1; k <= 14; k += 1) {
          hist.push(
            sampleModeAwareCrash(
              gameId,
              dayIndex,
              Math.max(0, baseRoundIdx - k),
              rule.mode,
              rule.winRatePct,
              rule.maxMultiplierCap
            )
          );
        }
        this.state.crashHistoryByGame[gameId] = hist;
      }
    }

    // Advance completed rounds
    let advanced = false;
    while (queue.length > 0) {
      const head = queue[0];
      const totalDuration = head.waitMs + head.flightMs + head.holdMs;
      if (nowMs < head.startMs + totalDuration) break;

      this.resolvedCrashRounds.set(head.roundKey, head.crashPoint);
      if (this.resolvedCrashRounds.size > 400) {
        const firstKey = this.resolvedCrashRounds.keys().next().value;
        if (firstKey) this.resolvedCrashRounds.delete(firstKey);
      }
      const prevHist = this.state.crashHistoryByGame[gameId] || [];
      this.state.crashHistoryByGame[gameId] = [head.crashPoint, ...prevHist].slice(0, 14);
      queue.shift();
      advanced = true;
    }

    // Top up queue to 7 rounds
    const rule = this.getEffectiveRule(gameId);
    while (queue.length < 7) {
      const last = queue[queue.length - 1];
      const nextStart = last ? last.startMs + last.waitMs + last.flightMs + last.holdMs : nowMs;
      const nextIdx = last ? last.roundIndex + 1 : 1;
      const forcedNext = rule.forcedQueue.shift();
      let cp: number;
      let overridden = false;
      if (forcedNext && typeof forcedNext.payload?.crashPoint === 'number') {
        cp = Math.max(1.0, Math.min(MAX_CRASH_MULTIPLIER, Number(forcedNext.payload.crashPoint)));
        overridden = true;
        if (this.state.rulesByGame[gameId]) {
          this.state.rulesByGame[gameId].forcedQueue = rule.forcedQueue;
        }
      } else {
        cp = sampleModeAwareCrash(
          gameId,
          dayIndex,
          nextIdx,
          rule.mode,
          rule.winRatePct,
          rule.maxMultiplierCap
        );
      }
      queue.push({
        roundIndex: nextIdx,
        roundKey: `${gameId}:${dayIndex}:${nextIdx}`,
        crashPoint: cp,
        overridden,
        startMs: nextStart,
        waitMs: WAIT_MS,
        flightMs: getFlightMs(cp),
        holdMs: CRASH_HOLD_MS,
      });
      advanced = true;
    }

    if (advanced) {
      this.crashQueues.set(gameId, queue);
    }
    return queue;
  }

  public getPublicCrashState(gameId: string, nowMs = Date.now()) {
    const rule = this.getEffectiveRule(gameId);
    const queue = this.ensureCrashQueueForGame(gameId, nowMs);
    const head = queue[0];
    const localMs = Math.max(0, nowMs - head.startMs);

    let phase: 'waiting' | 'flying' | 'crashed' = 'waiting';
    let countdown = 0;
    let waitProgress = 0;
    let multiplier = 1.0;
    let elapsedFlightSec = 0;
    const history = [...(this.state.crashHistoryByGame[gameId] || [])];

    if (localMs < head.waitMs) {
      phase = 'waiting';
      countdown = Math.max(1, Math.ceil((head.waitMs - localMs) / 1000));
      waitProgress = localMs / head.waitMs;
      multiplier = 1.0;
    } else if (localMs < head.waitMs + head.flightMs) {
      phase = 'flying';
      elapsedFlightSec = (localMs - head.waitMs) / 1000;
      multiplier = Math.min(
        head.crashPoint,
        Number(Math.pow(Math.E, GROWTH_RATE * elapsedFlightSec).toFixed(2))
      );
    } else {
      phase = 'crashed';
      elapsedFlightSec = head.flightMs / 1000;
      multiplier = head.crashPoint;
      if (history[0] !== head.crashPoint) {
        history.unshift(head.crashPoint);
      }
    }

    // NEVER leak head.crashPoint while waiting or flying!
    return {
      ok: true,
      serverTime: nowMs,
      gameId,
      roundKey: head.roundKey,
      roundIndex: head.roundIndex,
      phase,
      countdown,
      waitProgress,
      multiplier,
      crashPoint: phase === 'crashed' ? head.crashPoint : null,
      history: history.slice(0, 14),
      elapsedFlightSec,
      paused: rule.paused,
      maxMultiplierCap: rule.maxMultiplierCap,
      globalMode: rule.mode,
    };
  }

  public verifyCrashedRound(roundKey: string): number | null {
    const known = this.resolvedCrashRounds.get(roundKey);
    if (typeof known === 'number') return known;
    const gameId = String(roundKey || '').split(':')[0];
    if (!gameId) return null;
    const queue = this.ensureCrashQueueForGame(gameId, Date.now());
    const found = queue.find((r) => r.roundKey === roundKey);
    if (found) {
      const elapsed = Date.now() - found.startMs;
      if (elapsed >= found.waitMs + found.flightMs) {
        return found.crashPoint;
      }
    }
    return this.resolvedCrashRounds.get(roundKey) ?? null;
  }

  public forceCrashAction(
    gameId: string,
    opts: { target?: 'current_now' | 'next' | 'active'; crashPoint?: number }
  ) {
    const now = Date.now();
    const queue = this.ensureCrashQueueForGame(gameId, now);
    const current = queue[0];
    if (opts.target === 'current_now' && current) {
      const localMs = now - current.startMs;
      const elapsedFlightSec = Math.max(0.05, (localMs - current.waitMs) / 1000);
      const liveMult =
        localMs < current.waitMs
          ? 1.0
          : Math.min(
              current.crashPoint,
              Number(Math.pow(Math.E, GROWTH_RATE * elapsedFlightSec).toFixed(2))
            );
      current.crashPoint = liveMult;
      current.flightMs = Math.max(0, localMs - current.waitMs);
      current.overridden = true;
      this.resolvedCrashRounds.set(current.roundKey, liveMult);
      this.crashQueues.set(gameId, queue);
      this.persistState(true);
      return { ok: true, appliedTo: current.roundKey, crashPoint: liveMult };
    }

    const cp = Math.max(1.0, Math.min(MAX_CRASH_MULTIPLIER, Number(opts.crashPoint) || 2.0));
    let idxToPatch = 1;
    if (opts.target === 'active' && current) {
      const localMs = now - current.startMs;
      if (localMs < current.waitMs) {
        idxToPatch = 0;
      } else if (localMs < current.waitMs + current.flightMs) {
        const elapsedFlightSec = Math.max(0, (localMs - current.waitMs) / 1000);
        const liveMult = Number(Math.pow(Math.E, GROWTH_RATE * elapsedFlightSec).toFixed(2));
        if (cp >= liveMult) {
          idxToPatch = 0;
        }
      }
    }
    const targetRound = queue[idxToPatch];
    if (targetRound) {
      const oldTotal = targetRound.waitMs + targetRound.flightMs + targetRound.holdMs;
      targetRound.crashPoint = Number(cp.toFixed(2));
      targetRound.flightMs = getFlightMs(targetRound.crashPoint);
      targetRound.overridden = true;
      const newTotal = targetRound.waitMs + targetRound.flightMs + targetRound.holdMs;
      const diff = newTotal - oldTotal;
      for (let i = idxToPatch + 1; i < queue.length; i += 1) {
        queue[i].startMs += diff;
      }
      this.crashQueues.set(gameId, queue);
      this.persistState(true);
      return { ok: true, appliedTo: targetRound.roundKey, crashPoint: targetRound.crashPoint };
    }
    return { ok: false, error: 'Could not schedule crash override.' };
  }

  private generateNonCrashPrediction(gameId: string, engine: CasinoEngine): NextGamePrediction {
    const rule = this.getEffectiveRule(gameId);
    const pWin = rule.winRatePct / 100;
    const rollWin = crypto.randomInt(0, 1000) / 1000 < pWin;
    const predictionId = `pred_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`;
    const generatedAtIso = new Date().toISOString();

    if (engine === 'roulette') {
      const num = crypto.randomInt(0, 37);
      return {
        predictionId,
        gameId,
        engine,
        source: 'rng',
        summary: pickRouletteSummary(num),
        winProbabilityPct: rule.winRatePct,
        payload: { number: num },
        generatedAtIso,
      };
    }

    if (engine === 'slot') {
      let tier: 'loss' | 'win' | 'big_win' = 'loss';
      let targetMult = 0;
      if (rollWin) {
        const bigRoll = crypto.randomInt(0, 100);
        if (bigRoll >= 86) {
          tier = 'big_win';
          targetMult = Math.min(rule.maxMultiplierCap, [8, 12, 18, 25][crypto.randomInt(0, 4)]);
        } else {
          tier = 'win';
          targetMult = Math.min(rule.maxMultiplierCap, [1.5, 2, 3, 5][crypto.randomInt(0, 4)]);
        }
      }
      return {
        predictionId,
        gameId,
        engine,
        source: 'rng',
        summary:
          tier === 'loss'
            ? 'House Miss (No Match)'
            : `${tier === 'big_win' ? 'BIG WIN' : 'WIN'} · ${targetMult}x`,
        winProbabilityPct: rule.winRatePct,
        payload: { outcome: tier, targetMultiplier: targetMult },
        generatedAtIso,
      };
    }

    if (engine === 'mines') {
      const safeClicksAllowed = rollWin
        ? crypto.randomInt(2, 7)
        : crypto.randomInt(0, 2);
      const summary =
        safeClicksAllowed === 0
          ? 'Trap First Tile (0 safe clicks)'
          : `Allows ${safeClicksAllowed} Safe Click${safeClicksAllowed === 1 ? '' : 's'} Before Bomb`;
      return {
        predictionId,
        gameId,
        engine,
        source: 'rng',
        summary,
        winProbabilityPct: rule.winRatePct,
        payload: { safeClicksAllowed },
        generatedAtIso,
      };
    }

    if (engine === 'plinko') {
      const centerIndices = [4, 5, 6];
      const goodIndices = [0, 1, 2, 3, 7, 8, 9, 10];
      const bucketIndex = rollWin
        ? goodIndices[crypto.randomInt(0, goodIndices.length)]
        : centerIndices[crypto.randomInt(0, centerIndices.length)];
      const sampleMult = PLINKO_BUCKETS.medium[bucketIndex];
      return {
        predictionId,
        gameId,
        engine,
        source: 'rng',
        summary: `Bucket #${bucketIndex + 1} (${sampleMult}x Medium Risk)`,
        winProbabilityPct: rule.winRatePct,
        payload: { bucketIndex },
        generatedAtIso,
      };
    }

    if (engine === 'wheel') {
      const losingIndices = WHEEL_VALS.map((v, i) => (v <= 1.1 ? i : -1)).filter((i) => i >= 0);
      const winningIndices = WHEEL_VALS.map((v, i) => (v >= 2 && v <= rule.maxMultiplierCap ? i : -1)).filter(
        (i) => i >= 0
      );
      const segmentIndex =
        rollWin && winningIndices.length > 0
          ? winningIndices[crypto.randomInt(0, winningIndices.length)]
          : losingIndices[crypto.randomInt(0, losingIndices.length)];
      const mult = WHEEL_VALS[segmentIndex] || 1.1;
      return {
        predictionId,
        gameId,
        engine,
        source: 'rng',
        summary: `Wheel Segment #${segmentIndex + 1} (${mult}x)`,
        winProbabilityPct: rule.winRatePct,
        payload: { segmentIndex, multiplier: mult },
        generatedAtIso,
      };
    }

    if (engine === 'dice') {
      const isLimbo = gameId.toLowerCase().includes('limbo');
      if (isLimbo) {
        const limboCrash = rollWin
          ? Number(Math.min(rule.maxMultiplierCap, 2 + crypto.randomInt(50, 900) / 100).toFixed(2))
          : Number((1.0 + crypto.randomInt(0, 75) / 100).toFixed(2));
        return {
          predictionId,
          gameId,
          engine,
          source: 'rng',
          summary: `Limbo Rocket Target ${limboCrash}x`,
          winProbabilityPct: rule.winRatePct,
          payload: { limboCrash, outcome: rollWin ? 'win' : 'loss' },
          generatedAtIso,
        };
      }
      const diceRoll = Number((crypto.randomInt(100, 9999) / 100).toFixed(2));
      return {
        predictionId,
        gameId,
        engine,
        source: 'rng',
        summary: `Dice ${rollWin ? 'Favors Player' : 'Favors House'} (Est. ${diceRoll})`,
        winProbabilityPct: rule.winRatePct,
        payload: { outcome: rollWin ? 'win' : 'loss', suggestedRoll: diceRoll },
        generatedAtIso,
      };
    }

    if (engine === 'blackjack' || engine === 'baccarat') {
      const winner = rollWin ? 'player' : crypto.randomInt(0, 100) < 9 ? 'tie' : 'dealer';
      return {
        predictionId,
        gameId,
        engine,
        source: 'rng',
        summary:
          winner === 'player'
            ? 'Player Hand Wins'
            : winner === 'tie'
            ? 'Push / Tie Draw'
            : 'House / Dealer Wins',
        winProbabilityPct: rule.winRatePct,
        payload: { winner },
        generatedAtIso,
      };
    }

    // Virtual
    const vType = gameId.includes('box') || gameId.includes('color') ? 'box' : 'match';
    if (vType === 'box') {
      const boxMult = rollWin
        ? Math.min(rule.maxMultiplierCap, [1.5, 2.5, 4, 8][crypto.randomInt(0, 4)])
        : 0;
      return {
        predictionId,
        gameId,
        engine,
        source: 'rng',
        summary: boxMult > 0 ? `Winning Box ${boxMult}x` : 'Empty Box (0x)',
        winProbabilityPct: rule.winRatePct,
        payload: { boxMult, outcome: boxMult > 0 ? 'win' : 'loss' },
        generatedAtIso,
      };
    }
    const homeGoals = rollWin ? crypto.randomInt(1, 4) : crypto.randomInt(0, 2);
    const awayGoals = rollWin ? crypto.randomInt(0, Math.max(1, homeGoals)) : homeGoals + crypto.randomInt(0, 2);
    const winner = homeGoals > awayGoals ? 'home' : homeGoals < awayGoals ? 'away' : 'draw';
    return {
      predictionId,
      gameId,
      engine,
      source: 'rng',
      summary: `Virtual Score ${homeGoals} - ${awayGoals} (${winner.toUpperCase()})`,
      winProbabilityPct: rule.winRatePct,
      payload: { homeGoals, awayGoals, winner },
      generatedAtIso,
    };
  }

  private ensureAllPrecomputedPredictions() {
    let changed = false;
    for (const g of CASINO_GAMES) {
      if (g.engine === 'crash') continue;
      if (!this.state.precomputedNext[g.id]) {
        this.state.precomputedNext[g.id] = this.generateNonCrashPrediction(g.id, g.engine);
        changed = true;
      }
    }
    if (changed) this.persistState(false);
  }

  public getAdminSnapshot() {
    const now = Date.now();
    const crashGames = CASINO_GAMES.filter((g) => g.engine === 'crash').map((g) => {
      const queue = this.ensureCrashQueueForGame(g.id, now);
      const pub = this.getPublicCrashState(g.id, now);
      const rule = this.getEffectiveRule(g.id);
      return {
        gameId: g.id,
        title: g.title,
        provider: g.provider,
        phase: pub.phase,
        countdown: pub.countdown,
        liveMultiplier: pub.multiplier,
        currentCrashPoint: queue[0]?.crashPoint ?? 1.5,
        currentRoundKey: queue[0]?.roundKey ?? '',
        currentOverridden: Boolean(queue[0]?.overridden),
        nextPredictions: queue.slice(1, 6).map((r) => ({
          roundKey: r.roundKey,
          roundIndex: r.roundIndex,
          crashPoint: r.crashPoint,
          overridden: r.overridden,
          startsInSec: Math.max(0, Math.round((r.startMs - now) / 1000)),
        })),
        rule,
      };
    });

    this.ensureAllPrecomputedPredictions();
    const otherGames = CASINO_GAMES.filter((g) => g.engine !== 'crash').map((g) => {
      const rule = this.getEffectiveRule(g.id);
      const forced = rule.forcedQueue[0];
      const pre = this.state.precomputedNext[g.id];
      const nextPrediction: NextGamePrediction = forced
        ? {
            predictionId: forced.id,
            gameId: g.id,
            engine: g.engine,
            source: 'forced',
            summary: forced.label,
            winProbabilityPct: rule.winRatePct,
            payload: forced.payload,
            generatedAtIso: forced.createdAtIso,
          }
        : pre;
      return {
        gameId: g.id,
        title: g.title,
        category: g.category,
        engine: g.engine,
        provider: g.provider,
        rule,
        forcedCount: rule.forcedQueue.length,
        nextPrediction,
      };
    });

    return {
      globalMode: this.state.globalMode,
      globalWinRatePct: this.state.globalWinRatePct,
      maxMultiplierCap: this.state.maxMultiplierCap,
      pausedGames: this.getPublicConfig().pausedGames,
      crashGames,
      otherGames,
      recentOutcomes: this.state.recentOutcomes.slice(0, 30),
      updatedAtIso: this.state.updatedAtIso,
    };
  }

  public updateSettings(body: {
    globalMode?: CasinoHouseMode;
    globalWinRatePct?: number;
    maxMultiplierCap?: number;
    pausedGames?: string[];
    gamePatch?: {
      gameId: string;
      mode?: CasinoHouseMode;
      winRatePct?: number;
      maxMultiplierCap?: number;
      paused?: boolean;
    };
  }) {
    if (
      body.globalMode === 'balanced' ||
      body.globalMode === 'house_favor' ||
      body.globalMode === 'player_boost'
    ) {
      this.state.globalMode = body.globalMode;
      if (body.globalWinRatePct === undefined) {
        this.state.globalWinRatePct = defaultWinRateForMode(body.globalMode);
      }
    }
    if (typeof body.globalWinRatePct === 'number' && Number.isFinite(body.globalWinRatePct)) {
      this.state.globalWinRatePct = Math.max(5, Math.min(95, Math.round(body.globalWinRatePct)));
    }
    if (typeof body.maxMultiplierCap === 'number' && Number.isFinite(body.maxMultiplierCap)) {
      this.state.maxMultiplierCap = Math.max(
        1.05,
        Math.min(MAX_CRASH_MULTIPLIER, Number(body.maxMultiplierCap))
      );
    }
    if (Array.isArray(body.pausedGames)) {
      this.state.pausedGames = body.pausedGames.map((s) => String(s).trim()).filter(Boolean).slice(0, 80);
    }

    if (body.gamePatch && body.gamePatch.gameId) {
      const gid = String(body.gamePatch.gameId).trim();
      const existing = this.getEffectiveRule(gid);
      const nextMode =
        body.gamePatch.mode === 'balanced' ||
        body.gamePatch.mode === 'house_favor' ||
        body.gamePatch.mode === 'player_boost'
          ? body.gamePatch.mode
          : existing.mode;
      const nextWin =
        typeof body.gamePatch.winRatePct === 'number'
          ? Math.max(5, Math.min(95, Math.round(body.gamePatch.winRatePct)))
          : body.gamePatch.mode
          ? defaultWinRateForMode(nextMode)
          : existing.winRatePct;
      const nextCap =
        typeof body.gamePatch.maxMultiplierCap === 'number'
          ? Math.max(1.05, Math.min(MAX_CRASH_MULTIPLIER, Number(body.gamePatch.maxMultiplierCap)))
          : existing.maxMultiplierCap;
      const nextPaused =
        typeof body.gamePatch.paused === 'boolean' ? body.gamePatch.paused : existing.paused;

      if (nextPaused) {
        if (!this.state.pausedGames.includes(gid)) this.state.pausedGames.push(gid);
      } else {
        this.state.pausedGames = this.state.pausedGames.filter((x) => x !== gid);
      }

      this.state.rulesByGame[gid] = {
        mode: nextMode,
        winRatePct: nextWin,
        maxMultiplierCap: nextCap,
        paused: nextPaused,
        forcedQueue: existing.forcedQueue,
      };
      const gameObj = CASINO_GAMES.find((g) => g.id === gid);
      if (gameObj && gameObj.engine !== 'crash') {
        this.state.precomputedNext[gid] = this.generateNonCrashPrediction(gid, gameObj.engine);
      }
    } else {
      // Regenerate non-forced predictions when global mode/win-rate changes
      for (const g of CASINO_GAMES) {
        if (g.engine === 'crash') continue;
        this.state.precomputedNext[g.id] = this.generateNonCrashPrediction(g.id, g.engine);
      }
    }

    this.persistState(true);
    return this.getAdminSnapshot();
  }

  public queueForcedPrediction(
    gameId: string,
    payload: Record<string, unknown>,
    label?: string
  ) {
    const game = CASINO_GAMES.find((g) => g.id === gameId);
    if (!game) return { ok: false, error: 'Unknown casino game ID.' };

    if (game.engine === 'crash') {
      const target =
        payload.action === 'crash_now'
          ? 'current_now'
          : payload.target === 'active'
          ? 'active'
          : 'next';
      return this.forceCrashAction(gameId, {
        target,
        crashPoint: typeof payload.crashPoint === 'number' ? payload.crashPoint : undefined,
      });
    }

    const existing = this.getEffectiveRule(gameId);
    const forced: ForcedGamePrediction = {
      id: `frc_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
      label: String(label || 'Admin Forced Outcome').slice(0, 120),
      payload,
      createdAtIso: new Date().toISOString(),
    };
    this.state.rulesByGame[gameId] = {
      ...existing,
      forcedQueue: [forced, ...existing.forcedQueue].slice(0, 10),
    };
    this.persistState(true);
    return { ok: true, forced };
  }

  public clearForcedPredictions(gameId: string) {
    const existing = this.getEffectiveRule(gameId);
    this.state.rulesByGame[gameId] = { ...existing, forcedQueue: [] };
    this.persistState(true);
  }

  public resolveRoundOutcome(gameId: string, betParams: Record<string, unknown> = {}) {
    const game = CASINO_GAMES.find((g) => g.id === gameId);
    const engine: CasinoEngine = game?.engine || 'slot';
    const rule = this.getEffectiveRule(gameId);

    if (rule.paused) {
      return {
        ok: false as const,
        paused: true,
        error: `${game?.title || 'This game'} is temporarily paused by Admin.`,
      };
    }

    let chosenPayload: Record<string, unknown>;
    let chosenSummary: string;
    let source: 'forced' | 'rng';

    const custom = this.state.rulesByGame[gameId];
    if (custom && custom.forcedQueue.length > 0) {
      const forced = custom.forcedQueue.shift()!;
      chosenPayload = forced.payload || {};
      chosenSummary = forced.label;
      source = 'forced';
    } else {
      const pre =
        this.state.precomputedNext[gameId] || this.generateNonCrashPrediction(gameId, engine);
      chosenPayload = pre.payload || {};
      chosenSummary = pre.summary;
      source = 'rng';
    }

    // Apply player bet context (e.g. Dice target + Over/Under, or Mines count)
    const finalOutcome = this.materializeOutcome(gameId, engine, chosenPayload, betParams, rule);

    this.state.recentOutcomes = [
      {
        id: `out_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
        gameId,
        gameTitle: game?.title || gameId,
        engine,
        summary: chosenSummary,
        source,
        createdAtIso: new Date().toISOString(),
      },
      ...this.state.recentOutcomes,
    ].slice(0, 40);

    // Precompute next round immediately so Admin sees the NEW upcoming prediction
    if (engine !== 'crash') {
      this.state.precomputedNext[gameId] = this.generateNonCrashPrediction(gameId, engine);
    }
    this.persistState(true);

    return {
      ok: true as const,
      gameId,
      engine,
      maxMultiplierCap: rule.maxMultiplierCap,
      outcome: finalOutcome,
    };
  }

  private materializeOutcome(
    gameId: string,
    engine: CasinoEngine,
    payload: Record<string, unknown>,
    betParams: Record<string, unknown>,
    rule: GameControlRule
  ): Record<string, unknown> {
    if (engine === 'dice') {
      const isLimbo = Boolean(betParams.isLimbo) || gameId.toLowerCase().includes('limbo');
      if (isLimbo) {
        const crash = Math.max(
          1.0,
          Math.min(
            rule.maxMultiplierCap,
            Number(payload.limboCrash ?? (payload.outcome === 'win' ? 3.5 : 1.05))
          )
        );
        return { crashMultiplier: Number(crash.toFixed(2)) };
      }
      const mode = betParams.diceMode === 'under' ? 'under' : 'over';
      const target = Math.max(5, Math.min(95, Number(betParams.diceTarget) || 50));
      if (typeof payload.exactRoll === 'number') {
        return { roll: Math.max(0.01, Math.min(99.99, Number(payload.exactRoll))) };
      }
      const shouldWin = payload.outcome === 'win';
      let roll: number;
      if (mode === 'over') {
        if (shouldWin) {
          const minR = Math.min(99.9, target + 0.25);
          roll = minR + (crypto.randomInt(0, 1000) / 1000) * Math.max(0.1, 99.99 - minR);
        } else {
          roll = 0.01 + (crypto.randomInt(0, 1000) / 1000) * Math.max(0.1, target - 0.1);
        }
      } else {
        if (shouldWin) {
          roll = 0.01 + (crypto.randomInt(0, 1000) / 1000) * Math.max(0.1, target - 0.2);
        } else {
          const minR = Math.min(99.9, target + 0.1);
          roll = minR + (crypto.randomInt(0, 1000) / 1000) * Math.max(0.1, 99.99 - minR);
        }
      }
      return { roll: Number(roll.toFixed(2)) };
    }

    if (engine === 'roulette') {
      const n = Number(payload.number);
      const number = Number.isInteger(n) && n >= 0 && n <= 36 ? n : crypto.randomInt(0, 37);
      return { number };
    }

    if (engine === 'slot') {
      const outcome =
        payload.outcome === 'big_win' || payload.outcome === 'win' || payload.outcome === 'loss'
          ? payload.outcome
          : 'loss';
      const mult = Number(payload.targetMultiplier);
      return {
        outcome,
        targetMultiplier: Number.isFinite(mult) && mult > 0 ? Math.min(rule.maxMultiplierCap, mult) : 0,
      };
    }

    if (engine === 'mines') {
      const safeClicksAllowed = Number.isFinite(Number(payload.safeClicksAllowed))
        ? Math.max(0, Math.min(20, Math.round(Number(payload.safeClicksAllowed))))
        : 3;
      return { safeClicksAllowed };
    }

    if (engine === 'plinko') {
      const b = Number(payload.bucketIndex);
      const bucketIndex = Number.isInteger(b) && b >= 0 && b <= 10 ? b : 5;
      return { bucketIndex };
    }

    if (engine === 'wheel') {
      const s = Number(payload.segmentIndex);
      const segmentIndex =
        Number.isInteger(s) && s >= 0 && s < WHEEL_VALS.length ? s : 0;
      return {
        segmentIndex,
        multiplier: Math.min(rule.maxMultiplierCap, WHEEL_VALS[segmentIndex] || 1.1),
      };
    }

    if (engine === 'blackjack' || engine === 'baccarat') {
      const winner =
        payload.winner === 'player' || payload.winner === 'dealer' || payload.winner === 'tie'
          ? payload.winner
          : 'dealer';
      return { winner };
    }

    // Virtual
    return {
      homeGoals: typeof payload.homeGoals === 'number' ? payload.homeGoals : undefined,
      awayGoals: typeof payload.awayGoals === 'number' ? payload.awayGoals : undefined,
      winner: payload.winner,
      boxMult:
        typeof payload.boxMult === 'number'
          ? Math.min(rule.maxMultiplierCap, payload.boxMult)
          : undefined,
    };
  }
}
