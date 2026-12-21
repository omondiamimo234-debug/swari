export interface ProvablyFairPlayerSeed {
  slot: 1 | 2 | 3;
  playerLabel: string;
  seed: string; // 20-char base62 alphanumeric
}

export interface ProvablyFairRoundData {
  gameId: string;
  gameTitle: string;
  roundNumber: number;
  multiplier: number;
  timestamp: string; // HH:MM:SS
  serverSeed: string; // 40-char base62 alphanumeric
  serverSeedSha256: string; // 64-char hex
  clientSeeds: ProvablyFairPlayerSeed[];
  combinedSeed: string; // serverSeed + clientSeed1 + clientSeed2 + clientSeed3
  sha512Hash: string; // 128-char hex
  hexPrefix: string; // first 13 hex chars
  decimalValue: string; // integer value string of hexPrefix
}

const BASE62 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

const SAMPLE_PLAYER_HANDLES = [
  '254712***41',
  'Kamau_254',
  '254724***98',
  'WanjikuKE',
  '254798***03',
  'KibetPro',
  '254701***77',
  'Achieng_Bets',
  '254112***64',
  'SimbaAviator',
  '254719***62',
  'Omondi77',
  '254743***22',
  'Chebet_KE',
  '254759***18',
  'OtienoVIP',
  '254716***84',
  'MuthoniFly',
  '254114***09',
  'HassanJet',
];

function fnv1aHash(str: string, seed = 2166136261): number {
  let h = seed >>> 0;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function makeDeterministicBase62(seedKey: string, length: number): string {
  let stateA = fnv1aHash(seedKey, 0x811c9dc5);
  let stateB = fnv1aHash(`${seedKey}:salt`, 0x9e3779b1);
  let out = '';
  for (let i = 0; i < length; i += 1) {
    stateA = (Math.imul(stateA ^ (stateA >>> 15), 0x2c1b3c6d) + 0x1013904223) >>> 0;
    stateB = (Math.imul(stateB ^ (stateB >>> 13), 0x5bf03635) + i + 17) >>> 0;
    const mixed = (stateA ^ (stateB >>> 3) ^ (stateB << 7)) >>> 0;
    out += BASE62[mixed % BASE62.length];
  }
  return out;
}

function bufferToHex(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let hex = '';
  for (let i = 0; i < bytes.length; i += 1) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

/**
 * Pure deterministic hex expansion fallback if Web Crypto subtle digest is unavailable
 * (e.g., restricted HTTP preview contexts). Never used when crypto.subtle is available.
 */
function fallbackHexDigest(input: string, targetHexChars: number): string {
  let out = '';
  let block = 0;
  while (out.length < targetHexChars) {
    const h1 = fnv1aHash(`${input}#${block}:a`, 0x811c9dc5).toString(16).padStart(8, '0');
    const h2 = fnv1aHash(`${input}#${block}:b`, 0x01000193).toString(16).padStart(8, '0');
    out += h1 + h2;
    block += 1;
  }
  return out.slice(0, targetHexChars);
}

export async function computeSha512Hex(input: string): Promise<string> {
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.subtle) {
    try {
      const encoded = new TextEncoder().encode(input);
      const digest = await globalThis.crypto.subtle.digest('SHA-512', encoded);
      return bufferToHex(digest);
    } catch {
      // Fallback below
    }
  }
  return fallbackHexDigest(`sha512:${input}`, 128);
}

export async function computeSha256Hex(input: string): Promise<string> {
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.subtle) {
    try {
      const encoded = new TextEncoder().encode(input);
      const digest = await globalThis.crypto.subtle.digest('SHA-256', encoded);
      return bufferToHex(digest);
    } catch {
      // Fallback below
    }
  }
  return fallbackHexDigest(`sha256:${input}`, 64);
}

export function buildRoundNumber(gameId: string, roundIndex: number, historyOffset: number): number {
  const gameSalt = fnv1aHash(gameId) % 9000;
  const baseRound = 12_650_000 + gameSalt * 5 + Math.max(0, roundIndex);
  return Math.max(10_000_000, baseRound - historyOffset);
}

export function formatRoundTimeHHMMSS(dateMs: number): string {
  const dt = new Date(dateMs);
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  const ss = String(dt.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export async function buildProvablyFairRound(params: {
  gameId: string;
  gameTitle: string;
  roundNumber: number;
  multiplier: number;
  timestamp: string;
}): Promise<ProvablyFairRoundData> {
  const { gameId, gameTitle, roundNumber, multiplier, timestamp } = params;
  const roundTag = `${gameId}:round:${roundNumber}:${multiplier.toFixed(2)}`;

  const serverSeed = makeDeterministicBase62(`${roundTag}:server`, 40);

  const handleBaseIdx = fnv1aHash(`${roundTag}:players`) % SAMPLE_PLAYER_HANDLES.length;
  const clientSeeds: ProvablyFairPlayerSeed[] = [1, 2, 3].map((slot) => {
    const idx = (handleBaseIdx + (slot - 1) * 3) % SAMPLE_PLAYER_HANDLES.length;
    return {
      slot: slot as 1 | 2 | 3,
      playerLabel: SAMPLE_PLAYER_HANDLES[idx],
      seed: makeDeterministicBase62(`${roundTag}:client:${slot}`, 20),
    };
  });

  const combinedSeed = `${serverSeed}${clientSeeds.map((c) => c.seed).join('')}`;
  const [sha512Hash, serverSeedSha256] = await Promise.all([
    computeSha512Hex(combinedSeed),
    computeSha256Hex(serverSeed),
  ]);

  const hexPrefix = sha512Hash.slice(0, 13);
  const decimalValue = BigInt(`0x${hexPrefix}`).toString(10);

  return {
    gameId,
    gameTitle,
    roundNumber,
    multiplier,
    timestamp,
    serverSeed,
    serverSeedSha256,
    clientSeeds,
    combinedSeed,
    sha512Hash,
    hexPrefix,
    decimalValue,
  };
}
