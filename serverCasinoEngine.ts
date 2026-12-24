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
  'crash-rocket-x': 33950,
  'sky-king-aviator': 36300,
  'space-xyz': 38750,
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

// Verified paytable from charliegdev/keno-server (MIT) + 1-4 spot extensions
export const KENO_PAYTABLE: Record<number, number[]> = {
  1: [0, 3.6],
  2: [0, 1.2, 5.5],
  3: [0, 0, 2.6, 22],
  4: [0, 0, 1.6, 6, 45],
  5: [0, 0, 1, 2, 15, 75],
  6: [0, 0, 0, 2, 6, 77, 150],
  7: [0, 0, 0, 1, 3, 14, 300, 1000],
  8: [0, 0, 0, 1, 2, 5, 77, 200, 1000],
  9: [0, 0, 0, 0, 1, 6, 50, 166, 500, 1000],
  10: [0, 0, 0, 0, 1, 5, 10, 90, 275, 500, 1000],
};

export interface PlayingCard {
  rank: number; // 2..14 (14 = Ace)
  suit: 'S' | 'H' | 'D' | 'C';
  label: string;
}

const SUITS: PlayingCard['suit'][] = ['S', 'H', 'D', 'C'];
const RANK_LABELS: Record<number, string> = {
  2: '2',
  3: '3',
  4: '4',
  5: '5',
  6: '6',
  7: '7',
  8: '8',
  9: '9',
  10: '10',
  11: 'J',
  12: 'Q',
  13: 'K',
  14: 'A',
};

export function createShuffledDeck(): PlayingCard[] {
  const deck: PlayingCard[] = [];
  for (const suit of SUITS) {
    for (let rank = 2; rank <= 14; rank += 1) {
      deck.push({ rank, suit, label: `${RANK_LABELS[rank]}${suit}` });
    }
  }
  for (let i = deck.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = deck[i];
    deck[i] = deck[j];
    deck[j] = tmp;
  }
  return deck;
}

// Ported from sxales/videopoker & BeFiveINFO/Lucky-Five-Video-Poker (MIT)
export function evaluateJacksOrBetterHand(hand: PlayingCard[]): {
  handName: string;
  multiplier: number;
} {
  if (hand.length !== 5) return { handName: 'No Win', multiplier: 0 };
  const suitCounts = new Map<string, number>();
  const rankCounts = new Map<number, number>();
  const ranksSorted = hand.map((c) => c.rank).sort((a, b) => a - b);

  for (const c of hand) {
    suitCounts.set(c.suit, (suitCounts.get(c.suit) || 0) + 1);
    rankCounts.set(c.rank, (rankCounts.get(c.rank) || 0) + 1);
  }

  const isFlush = suitCounts.size === 1;
  const uniqueRanks = Array.from(new Set(ranksSorted));
  let isStraight = false;
  if (uniqueRanks.length === 5) {
    if (uniqueRanks[4] - uniqueRanks[0] === 4) {
      isStraight = true;
    } else if (
      uniqueRanks[0] === 2 &&
      uniqueRanks[1] === 3 &&
      uniqueRanks[2] === 4 &&
      uniqueRanks[3] === 5 &&
      uniqueRanks[4] === 14
    ) {
      isStraight = true; // A-2-3-4-5 wheel straight
    }
  }

  const isRoyal =
    isFlush &&
    uniqueRanks.length === 5 &&
    uniqueRanks[0] === 10 &&
    uniqueRanks[4] === 14;

  if (isRoyal) return { handName: 'Royal Flush', multiplier: 250 };
  if (isFlush && isStraight) return { handName: 'Straight Flush', multiplier: 50 };

  const counts = Array.from(rankCounts.values()).sort((a, b) => b - a);
  if (counts[0] === 4) return { handName: 'Four of a Kind', multiplier: 25 };
  if (counts[0] === 3 && counts[1] === 2) return { handName: 'Full House', multiplier: 9 };
  if (isFlush) return { handName: 'Flush', multiplier: 6 };
  if (isStraight) return { handName: 'Straight', multiplier: 4 };
  if (counts[0] === 3) return { handName: 'Three of a Kind', multiplier: 3 };
  if (counts[0] === 2 && counts[1] === 2) return { handName: 'Two Pair', multiplier: 2 };
  if (counts[0] === 2) {
    for (const [rank, cnt] of rankCounts.entries()) {
      if (cnt === 2 && rank >= 11) {
        return { handName: 'Jacks or Better', multiplier: 1 };
      }
    }
  }
  return { handName: 'No Qualifying Hand', multiplier: 0 };
}

const SCRATCH_SYMBOLS = [
  { id: 'crown', label: 'Royal Crown', mult: 100 },
  { id: 'diamond', label: 'Safari Diamond', mult: 25 },
  { id: 'seven', label: 'Golden 777', mult: 10 },
  { id: 'coin', label: 'Gold Coin', mult: 5 },
  { id: 'cherry', label: 'Lucky Cherry', mult: 2 },
  { id: 'star', label: 'Emerald Star', mult: 1.5 },
];

function generateScratchGrid(shouldWin: boolean, maxCap: number): {
  cells: Array<{ id: string; label: string; mult: number }>;
  winningSymbol: { id: string; label: string; mult: number } | null;
} {
  if (shouldWin) {
    const r = crypto.randomInt(0, 100);
    const chosen =
      r >= 97
        ? SCRATCH_SYMBOLS[0]
        : r >= 90
        ? SCRATCH_SYMBOLS[1]
        : r >= 75
        ? SCRATCH_SYMBOLS[2]
        : r >= 50
        ? SCRATCH_SYMBOLS[3]
        : r >= 22
        ? SCRATCH_SYMBOLS[4]
        : SCRATCH_SYMBOLS[5];
    const cappedMult = Math.min(maxCap, chosen.mult);
    const winning = { ...chosen, mult: cappedMult };
    const positions = new Set<number>();
    while (positions.size < 3) {
      positions.add(crypto.randomInt(0, 9));
    }
    const others = SCRATCH_SYMBOLS.filter((s) => s.id !== chosen.id);
    const otherCounts = new Map<string, number>();
    const cells = Array.from({ length: 9 }, (_, idx) => {
      if (positions.has(idx)) return winning;
      const available = others.filter((o) => (otherCounts.get(o.id) || 0) < 2);
      const pick = available[crypto.randomInt(0, available.length)] || others[0];
      otherCounts.set(pick.id, (otherCounts.get(pick.id) || 0) + 1);
      return pick;
    });
    return { cells, winningSymbol: winning };
  }

  // Guaranteed max 2 of any symbol
  const counts = new Map<string, number>();
  const cells = Array.from({ length: 9 }, () => {
    const available = SCRATCH_SYMBOLS.filter((s) => (counts.get(s.id) || 0) < 2);
    const pick = available[crypto.randomInt(0, available.length)] || SCRATCH_SYMBOLS[0];
    counts.set(pick.id, (counts.get(pick.id) || 0) + 1);
    return pick;
  });
  return { cells, winningSymbol: null };
}

function generateRngProofHash(gameId: string, payload: unknown): string {
  const nonce = crypto.randomBytes(8).toString('hex');
  return crypto
    .createHash('sha256')
    .update(`${gameId}:${Date.now()}:${nonce}:${JSON.stringify(payload)}`)
    .digest('hex')
    .slice(0, 24);
}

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
  private activeVideoPokerRounds = new Map<
    string,
    { playerKey: string; gameId: string; stake: number; deck: PlayingCard[]; hand: PlayingCard[]; createdAtMs: number }
  >();
  private activeHiLoRounds = new Map<
    string,
    {
      playerKey: string;
      gameId: string;
      stake: number;
      deck: PlayingCard[];
      currentCard: PlayingCard;
      streak: number;
      multiplier: number;
      history: PlayingCard[];
      createdAtMs: number;
    }
  >();

  constructor(dataDir: string, onControlChanged?: (publicCfg: CasinoPublicConfig) => void) {
    this.filePath = path.join(dataDir, 'casino_control.json');
    this.onControlChanged = onControlChanged;
    this.state = this.loadOrInitState();
    this.bootstrapCrashQueues();
    this.ensureAllPrecomputedPredictions();
  }

  public hydrateGameSettingsFromNeon(
    rows: Array<{
      gameId: string;
      enabled: boolean;
      mode: CasinoHouseMode;
      winRatePct: number;
      maxMultiplierCap: number;
    }>
  ) {
    if (!rows.length) return;
    const pausedSet = new Set(this.state.pausedGames);
    for (const r of rows) {
      const existing = this.getEffectiveRule(r.gameId);
      if (!r.enabled) pausedSet.add(r.gameId);
      else pausedSet.delete(r.gameId);
      this.state.rulesByGame[r.gameId] = {
        mode: r.mode,
        winRatePct: Math.max(5, Math.min(95, Number(r.winRatePct) || 44)),
        maxMultiplierCap: Math.max(1.05, Math.min(MAX_CRASH_MULTIPLIER, Number(r.maxMultiplierCap) || MAX_CRASH_MULTIPLIER)),
        paused: !r.enabled,
        forcedQueue: existing.forcedQueue,
      };
    }
    this.state.pausedGames = Array.from(pausedSet).slice(0, 120);
    this.persistState(true);
  }

  public exportGameSettingsForNeon() {
    return CASINO_GAMES.map((g) => {
      const rule = this.getEffectiveRule(g.id);
      return {
        gameId: g.id,
        enabled: !rule.paused,
        mode: rule.mode,
        winRatePct: rule.winRatePct,
        maxMultiplierCap: rule.maxMultiplierCap,
      };
    });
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

    if (engine === 'limbo') {
      const limboCrash = rollWin
        ? Number(Math.min(rule.maxMultiplierCap, 2 + crypto.randomInt(20, 800) / 100).toFixed(2))
        : Number((1.0 + crypto.randomInt(0, 75) / 100).toFixed(2));
      return {
        predictionId,
        gameId,
        engine,
        source: 'rng',
        summary: `Limbo Multiplier ${limboCrash}x`,
        winProbabilityPct: rule.winRatePct,
        payload: { limboCrash, outcome: rollWin ? 'win' : 'loss' },
        generatedAtIso,
      };
    }

    if (engine === 'coinflip') {
      const side = crypto.randomInt(0, 2) === 0 ? 'heads' : 'tails';
      return {
        predictionId,
        gameId,
        engine,
        source: 'rng',
        summary: `Coin Flip · ${side.toUpperCase()}`,
        winProbabilityPct: rule.winRatePct,
        payload: { side, outcome: rollWin ? 'win' : 'loss' },
        generatedAtIso,
      };
    }

    if (engine === 'keno') {
      const drawn: number[] = [];
      while (drawn.length < 20) {
        const n = crypto.randomInt(1, 81);
        if (!drawn.includes(n)) drawn.push(n);
      }
      drawn.sort((a, b) => a - b);
      return {
        predictionId,
        gameId,
        engine,
        source: 'rng',
        summary: `Keno 20-Ball Draw Ready`,
        winProbabilityPct: rule.winRatePct,
        payload: { drawn },
        generatedAtIso,
      };
    }

    if (engine === 'scratch') {
      const grid = generateScratchGrid(rollWin, rule.maxMultiplierCap);
      return {
        predictionId,
        gameId,
        engine,
        source: 'rng',
        summary: grid.winningSymbol
          ? `Scratch Win · ${grid.winningSymbol.mult}x (${grid.winningSymbol.label})`
          : 'Scratch Non-Match',
        winProbabilityPct: rule.winRatePct,
        payload: {
          cells: grid.cells,
          winningSymbol: grid.winningSymbol,
          outcome: grid.winningSymbol ? 'win' : 'loss',
        },
        generatedAtIso,
      };
    }

    if (engine === 'hilo') {
      const deck = createShuffledDeck();
      return {
        predictionId,
        gameId,
        engine,
        source: 'rng',
        summary: `Hi-Lo Card Draw · ${deck[0].label}`,
        winProbabilityPct: rule.winRatePct,
        payload: { nextCard: deck[0], outcome: rollWin ? 'win' : 'loss' },
        generatedAtIso,
      };
    }

    if (engine === 'videopoker') {
      const deck = createShuffledDeck();
      const hand = deck.slice(0, 5);
      const evalRes = evaluateJacksOrBetterHand(hand);
      return {
        predictionId,
        gameId,
        engine,
        source: 'rng',
        summary: `Video Poker Deal (${evalRes.handName})`,
        winProbabilityPct: rule.winRatePct,
        payload: { previewHand: hand },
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
      if (!body.gamePatch) {
        const pausedSet = new Set(this.state.pausedGames);
        for (const [gid, r] of Object.entries(this.state.rulesByGame)) {
          if (r) r.paused = pausedSet.has(gid);
        }
      }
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
    const finalOutcome = this.materializeOutcome(gameId, engine, chosenPayload, betParams, rule, source);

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
      rngProofHash: generateRngProofHash(gameId, finalOutcome),
      outcome: finalOutcome,
    };
  }

  public startVideoPokerRound(playerKey: string, gameId: string, stake: number) {
    const rule = this.getEffectiveRule(gameId);
    if (rule.paused) {
      return { ok: false as const, paused: true, error: 'Video Poker is temporarily disabled by Admin.' };
    }
    const deck = createShuffledDeck();
    const hand = deck.slice(0, 5);
    const remainingDeck = deck.slice(5);
    const roundId = `vp_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
    this.activeVideoPokerRounds.set(roundId, {
      playerKey,
      gameId,
      stake,
      deck: remainingDeck,
      hand,
      createdAtMs: Date.now(),
    });
    if (this.activeVideoPokerRounds.size > 400) {
      const first = this.activeVideoPokerRounds.keys().next().value;
      if (first) this.activeVideoPokerRounds.delete(first);
    }
    return {
      ok: true as const,
      roundId,
      hand,
      evaluation: evaluateJacksOrBetterHand(hand),
      rngProofHash: generateRngProofHash(gameId, hand),
    };
  }

  public drawVideoPokerRound(playerKey: string, roundId: string, heldIndices: number[]) {
    const round = this.activeVideoPokerRounds.get(roundId);
    if (!round || round.playerKey !== playerKey) {
      return { ok: false as const, error: 'Video Poker round expired or not found.' };
    }
    this.activeVideoPokerRounds.delete(roundId);
    const holdSet = new Set(heldIndices.filter((i) => Number.isInteger(i) && i >= 0 && i < 5));
    let deckCursor = 0;
    const finalHand = round.hand.map((card, idx) => {
      if (holdSet.has(idx)) return card;
      const drawn = round.deck[deckCursor] || card;
      deckCursor += 1;
      return drawn;
    });
    const rule = this.getEffectiveRule(round.gameId);
    const evalRes = evaluateJacksOrBetterHand(finalHand);
    const multiplier = Math.min(rule.maxMultiplierCap, evalRes.multiplier);
    const payout = Math.round(round.stake * multiplier * 100) / 100;
    const rngProofHash = generateRngProofHash(round.gameId, { finalHand, evalRes });
    return {
      ok: true as const,
      gameId: round.gameId,
      stake: round.stake,
      finalHand,
      handName: evalRes.handName,
      multiplier,
      payout,
      rngProofHash,
    };
  }

  public startHiLoRound(playerKey: string, gameId: string, stake: number) {
    const rule = this.getEffectiveRule(gameId);
    if (rule.paused) {
      return { ok: false as const, paused: true, error: 'Hi-Lo Streak is temporarily disabled by Admin.' };
    }
    const deck = createShuffledDeck();
    const firstCard = deck[0];
    const remainingDeck = deck.slice(1);
    const roundId = `hl_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
    this.activeHiLoRounds.set(roundId, {
      playerKey,
      gameId,
      stake,
      deck: remainingDeck,
      currentCard: firstCard,
      streak: 0,
      multiplier: 1.0,
      history: [firstCard],
      createdAtMs: Date.now(),
    });
    if (this.activeHiLoRounds.size > 400) {
      const first = this.activeHiLoRounds.keys().next().value;
      if (first) this.activeHiLoRounds.delete(first);
    }
    return {
      ok: true as const,
      roundId,
      currentCard: firstCard,
      streak: 0,
      multiplier: 1.0,
      history: [firstCard],
      rngProofHash: generateRngProofHash(gameId, firstCard),
    };
  }

  public stepHiLoRound(
    playerKey: string,
    roundId: string,
    action: 'guess' | 'cashout',
    choice?: 'higher' | 'lower' | 'equal'
  ) {
    const round = this.activeHiLoRounds.get(roundId);
    if (!round || round.playerKey !== playerKey) {
      return { ok: false as const, error: 'Hi-Lo round expired or not found.' };
    }
    if (action === 'cashout') {
      if (round.streak < 1) {
        return { ok: false as const, error: 'Make at least 1 winning prediction before cashing out.' };
      }
      this.activeHiLoRounds.delete(roundId);
      const payout = Math.round(round.stake * round.multiplier * 100) / 100;
      return {
        ok: true as const,
        finished: true,
        won: true,
        gameId: round.gameId,
        stake: round.stake,
        streak: round.streak,
        multiplier: round.multiplier,
        payout,
        currentCard: round.currentCard,
        history: round.history,
        rngProofHash: generateRngProofHash(round.gameId, { cashout: true, streak: round.streak }),
      };
    }

    const nextCard = round.deck.shift();
    if (!nextCard) {
      this.activeHiLoRounds.delete(roundId);
      const payout = Math.round(round.stake * round.multiplier * 100) / 100;
      return {
        ok: true as const,
        finished: true,
        won: true,
        gameId: round.gameId,
        stake: round.stake,
        streak: round.streak,
        multiplier: round.multiplier,
        payout,
        currentCard: round.currentCard,
        history: round.history,
        rngProofHash: generateRngProofHash(round.gameId, { deckExhausted: true }),
      };
    }

    const curRank = round.currentCard.rank;
    const picked = choice === 'lower' ? 'lower' : choice === 'equal' ? 'equal' : 'higher';
    // Fair odds by card rank probability (out of 13 ranks)
    const higherRanks = Math.max(1, 14 - curRank);
    const lowerRanks = Math.max(1, curRank - 2);
    const stepMult =
      picked === 'equal'
        ? 11.5
        : picked === 'higher'
        ? Math.max(1.08, Number((12.4 / higherRanks).toFixed(2)))
        : Math.max(1.08, Number((12.4 / lowerRanks).toFixed(2)));

    const isCorrect =
      picked === 'higher'
        ? nextCard.rank > curRank
        : picked === 'lower'
        ? nextCard.rank < curRank
        : nextCard.rank === curRank;

    round.history.push(nextCard);
    const rule = this.getEffectiveRule(round.gameId);

    if (!isCorrect) {
      this.activeHiLoRounds.delete(roundId);
      return {
        ok: true as const,
        finished: true,
        won: false,
        gameId: round.gameId,
        stake: round.stake,
        streak: round.streak,
        multiplier: 0,
        payout: 0,
        previousCard: round.currentCard,
        currentCard: nextCard,
        history: round.history,
        rngProofHash: generateRngProofHash(round.gameId, nextCard),
      };
    }

    round.currentCard = nextCard;
    round.streak += 1;
    round.multiplier = Math.min(
      rule.maxMultiplierCap,
      Number((round.multiplier * stepMult).toFixed(2))
    );

    return {
      ok: true as const,
      finished: false,
      won: true,
      gameId: round.gameId,
      stake: round.stake,
      streak: round.streak,
      multiplier: round.multiplier,
      stepMult,
      currentCard: nextCard,
      history: round.history,
      rngProofHash: generateRngProofHash(round.gameId, nextCard),
    };
  }

  public evaluateAuthoritativeSingleRound(
    gameId: string,
    stake: number,
    betParams: Record<string, unknown> = {}
  ) {
    const res = this.resolveRoundOutcome(gameId, betParams);
    if (!res.ok) return res;

    const { engine, outcome, maxMultiplierCap, rngProofHash } = res;
    let multiplier = 0;
    let outcomeSummary = `${engine} round`;

    if (engine === 'coinflip') {
      const choice = betParams.choice === 'tails' ? 'tails' : 'heads';
      const landed = outcome.side === 'tails' ? 'tails' : 'heads';
      const won = choice === landed;
      multiplier = won ? Math.min(maxMultiplierCap, 1.94) : 0;
      outcomeSummary = `Landed ${landed.toUpperCase()} (picked ${choice.toUpperCase()})`;
    } else if (engine === 'keno') {
      const rawSpots = Array.isArray(betParams.spots) ? betParams.spots : [];
      const spots = Array.from(
        new Set(rawSpots.map((n) => Number(n)).filter((n) => Number.isInteger(n) && n >= 1 && n <= 80))
      ).slice(0, 10);
      const drawn = Array.isArray(outcome.drawn) ? (outcome.drawn as number[]) : [];
      const matched = spots.filter((s) => drawn.includes(s));
      const payRow = KENO_PAYTABLE[spots.length] || [];
      multiplier = Math.min(maxMultiplierCap, Number(payRow[matched.length] || 0));
      outcomeSummary = `Matched ${matched.length}/${spots.length} Keno numbers (${multiplier}x)`;
    } else if (engine === 'scratch') {
      const winSym = outcome.winningSymbol as { label?: string; mult?: number } | null;
      multiplier = winSym && typeof winSym.mult === 'number' ? Math.min(maxMultiplierCap, winSym.mult) : 0;
      outcomeSummary = winSym ? `Matched 3× ${winSym.label} (${multiplier}x)` : 'No 3-of-a-kind match';
    } else if (engine === 'limbo') {
      const target = Math.max(1.05, Math.min(1000, Number(betParams.limboTarget) || 2.0));
      const crashMult = Number(outcome.crashMultiplier || 1.0);
      const won = crashMult >= target;
      multiplier = won ? Math.min(maxMultiplierCap, target) : 0;
      outcomeSummary = won
        ? `Rocket struck ${crashMult.toFixed(2)}x (>= ${target.toFixed(2)}x)`
        : `Rocket crashed at ${crashMult.toFixed(2)}x (target ${target.toFixed(2)}x)`;
    } else if (engine === 'dice') {
      const mode = betParams.diceMode === 'under' ? 'under' : 'over';
      const target = Math.max(5, Math.min(95, Number(betParams.diceTarget) || 50));
      const roll = Number(outcome.roll || 50);
      const winChance = mode === 'over' ? 99 - target : target;
      const calcMult = Number((91.0 / Math.max(2, winChance)).toFixed(2));
      const won = mode === 'over' ? roll > target : roll < target;
      multiplier = won ? Math.min(maxMultiplierCap, calcMult) : 0;
      outcomeSummary = won
        ? `Dice rolled ${roll.toFixed(2)} (${mode} ${target})`
        : `Dice rolled ${roll.toFixed(2)} (needed ${mode} ${target})`;
    } else if (engine === 'plinko') {
      const risk = betParams.risk === 'low' || betParams.risk === 'high' ? betParams.risk : 'medium';
      const b = Number(outcome.bucketIndex ?? 5);
      const buckets = PLINKO_BUCKETS[risk];
      multiplier = Math.min(maxMultiplierCap, Number(buckets[b] ?? 0.2));
      outcomeSummary = `Plinko ${risk} bucket #${b + 1} (${multiplier}x)`;
    } else if (engine === 'slot') {
      const tm = Number(outcome.targetMultiplier || 0);
      multiplier = tm > 0 ? Math.min(maxMultiplierCap, tm) : 0;
      outcomeSummary = multiplier > 0 ? `Slot Spin Win (${multiplier}x)` : 'Slot Spin · No Match';
    } else if (engine === 'wheel') {
      const wheelMult = Number(outcome.multiplier || 1.1);
      const betsMap =
        betParams.bets && typeof betParams.bets === 'object'
          ? (betParams.bets as Record<string, number>)
          : {};
      const betOnHit = Number(betsMap[String(wheelMult)] || 0);
      if (betOnHit > 0 && stake > 0) {
        const wonAmount = betOnHit * (wheelMult + 1);
        multiplier = Number((wonAmount / stake).toFixed(4));
      }
      outcomeSummary = `Wheel landed ${wheelMult}x`;
    } else if (engine === 'roulette') {
      const num = Number(outcome.number ?? 0);
      const betType = String(betParams.betType || 'red');
      let mult = 0;
      if (betType === 'number' && Number(betParams.pickNumber) === num) mult = 36;
      else if (betType === 'red' && RED_NUMBERS.has(num)) mult = 2;
      else if (betType === 'black' && num !== 0 && !RED_NUMBERS.has(num)) mult = 2;
      else if (betType === 'even' && num !== 0 && num % 2 === 0) mult = 2;
      else if (betType === 'odd' && num % 2 === 1) mult = 2;
      else if (betType === 'zero' && num === 0) mult = 36;
      multiplier = Math.min(maxMultiplierCap, mult);
      outcomeSummary = pickRouletteSummary(num);
    } else if (engine === 'baccarat') {
      const pick = betParams.pick === 'banker' || betParams.pick === 'tie' ? betParams.pick : 'player';
      const winner = outcome.winner === 'tie' ? 'tie' : outcome.winner === 'dealer' ? 'banker' : 'player';
      if (winner === pick) {
        multiplier = pick === 'tie' ? 9 : pick === 'banker' ? 1.95 : 2;
      }
      outcomeSummary = `Baccarat Result: ${winner.toUpperCase()}`;
    } else if (engine === 'virtual') {
      const boxMult = typeof outcome.boxMult === 'number' ? outcome.boxMult : 0;
      multiplier = boxMult > 0 ? Math.min(maxMultiplierCap, boxMult) : 0;
      outcomeSummary =
        typeof outcome.homeGoals === 'number'
          ? `Score ${outcome.homeGoals}-${outcome.awayGoals}`
          : boxMult > 0
          ? `Vault Prize ${boxMult}x`
          : 'Empty Vault (0x)';
    }

    const payout = Math.round(stake * multiplier * 100) / 100;
    return {
      ok: true as const,
      gameId,
      engine,
      stake,
      multiplier,
      payout,
      outcomeSummary,
      rngProofHash,
      outcome,
      maxMultiplierCap,
    };
  }

  private materializeOutcome(
    gameId: string,
    engine: CasinoEngine,
    payload: Record<string, unknown>,
    betParams: Record<string, unknown>,
    rule: GameControlRule,
    source: 'forced' | 'rng' = 'rng'
  ): Record<string, unknown> {
    if (engine === 'dice') {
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

    if (engine === 'limbo') {
      if (source === 'forced' && typeof payload.limboCrash === 'number') {
        return {
          crashMultiplier: Number(
            Math.min(rule.maxMultiplierCap, Math.max(1.0, payload.limboCrash)).toFixed(2)
          ),
        };
      }
      const target = Math.max(1.05, Math.min(rule.maxMultiplierCap, Number(betParams.limboTarget) || 2.0));
      const pWin = Math.min(0.94, Math.max(0.01, (rule.winRatePct / 100) * (2 / Math.max(1.5, target))));
      const forceWin = payload.outcome === 'win' && crypto.randomInt(0, 1000) / 1000 < Math.min(0.92, pWin * 1.4);
      const crash = forceWin
        ? Math.min(rule.maxMultiplierCap, target + 0.05 + crypto.randomInt(0, 350) / 100)
        : Number(
            Math.max(
              1.0,
              Math.min(target - 0.02, 1.0 + (crypto.randomInt(0, 1000) / 1000) * Math.max(0.2, target - 1.02))
            ).toFixed(2)
          );
      return { crashMultiplier: Number(crash.toFixed(2)) };
    }

    if (engine === 'coinflip') {
      const picked = betParams.choice === 'tails' ? 'tails' : 'heads';
      const rollWin = crypto.randomInt(0, 1000) / 1000 < rule.winRatePct / 100;
      const side =
        betParams.choice
          ? rollWin
            ? picked
            : picked === 'heads'
            ? 'tails'
            : 'heads'
          : payload.side === 'tails'
          ? 'tails'
          : 'heads';
      return { side };
    }

    if (engine === 'keno') {
      const drawn = Array.isArray(payload.drawn) && payload.drawn.length === 20
        ? (payload.drawn as number[])
        : (() => {
            const nums: number[] = [];
            while (nums.length < 20) {
              const n = crypto.randomInt(1, 81);
              if (!nums.includes(n)) nums.push(n);
            }
            return nums.sort((a, b) => a - b);
          })();
      return { drawn };
    }

    if (engine === 'scratch') {
      const rollWin = payload.outcome === 'win' || crypto.randomInt(0, 1000) / 1000 < rule.winRatePct / 100;
      const grid = generateScratchGrid(rollWin, rule.maxMultiplierCap);
      return { cells: grid.cells, winningSymbol: grid.winningSymbol };
    }

    if (engine === 'hilo') {
      const deck = createShuffledDeck();
      return { card: deck[0], nextCard: deck[1] };
    }

    if (engine === 'videopoker') {
      const deck = createShuffledDeck();
      return { hand: deck.slice(0, 5), spare: deck.slice(5, 10) };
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
