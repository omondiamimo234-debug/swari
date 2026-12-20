// Realistic low-pass filtered Web Audio soundscapes & Spribe Aviator SFX for SwariBet's Crash Games
// Uses warm ambient chord progressions (no harsh chiptune square beeps) with distinct musical character per game.

import { isCasinoMuted } from './casinoAudio';

interface AmbientMusicProfile {
  stepMs: number;
  chords: number[][]; // warm 3-note chord voicings in Hz
  bass: number[];
  filterHz: number;
  padGain: number;
  bassGain: number;
  pulseStyle: 'lounge' | 'synth' | 'house' | 'chill' | 'tactical';
}

const GAME_MUSIC_PROFILES: Record<string, AmbientMusicProfile> = {
  // Authentic Spribe Aviator atmospheric dark-lounge chill groove (Am9 -> Fmaj7 -> Dm9 -> Em7)
  aviator: {
    stepMs: 920,
    chords: [
      [220.0, 261.63, 329.63, 392.0],
      [174.61, 220.0, 261.63, 329.63],
      [146.83, 220.0, 261.63, 349.23],
      [164.81, 246.94, 293.66, 392.0],
    ],
    bass: [110.0, 87.31, 73.42, 82.41],
    filterHz: 680,
    padGain: 0.018,
    bassGain: 0.032,
    pulseStyle: 'lounge',
  },
  jetx: {
    stepMs: 680,
    chords: [
      [146.83, 220.0, 261.63],
      [174.61, 261.63, 329.63],
      [196.0, 293.66, 349.23],
      [164.81, 246.94, 329.63],
    ],
    bass: [73.42, 87.31, 98.0, 82.41],
    filterHz: 780,
    padGain: 0.016,
    bassGain: 0.03,
    pulseStyle: 'synth',
  },
  spaceman: {
    stepMs: 1150,
    chords: [
      [185.0, 277.18, 369.99],
      [207.65, 311.13, 415.3],
      [164.81, 246.94, 329.63],
      [146.83, 220.0, 329.63],
    ],
    bass: [92.5, 103.83, 82.41, 73.42],
    filterHz: 620,
    padGain: 0.02,
    bassGain: 0.028,
    pulseStyle: 'chill',
  },
  'avionix-1': {
    stepMs: 740,
    chords: [
      [164.81, 246.94, 293.66],
      [196.0, 293.66, 349.23],
      [146.83, 220.0, 261.63],
      [164.81, 246.94, 329.63],
    ],
    bass: [82.41, 98.0, 73.42, 82.41],
    filterHz: 720,
    padGain: 0.016,
    bassGain: 0.03,
    pulseStyle: 'tactical',
  },
  jetx3: {
    stepMs: 640,
    chords: [
      [196.0, 246.94, 293.66],
      [220.0, 261.63, 329.63],
      [174.61, 220.0, 261.63],
      [196.0, 246.94, 349.23],
    ],
    bass: [98.0, 110.0, 87.31, 98.0],
    filterHz: 820,
    padGain: 0.015,
    bassGain: 0.03,
    pulseStyle: 'synth',
  },
  aviatrix: {
    stepMs: 820,
    chords: [
      [196.0, 293.66, 392.0],
      [220.0, 329.63, 440.0],
      [164.81, 246.94, 329.63],
      [146.83, 220.0, 293.66],
    ],
    bass: [98.0, 110.0, 82.41, 73.42],
    filterHz: 740,
    padGain: 0.018,
    bassGain: 0.03,
    pulseStyle: 'lounge',
  },
  pepeta: {
    stepMs: 660,
    chords: [
      [196.0, 246.94, 293.66, 392.0],
      [220.0, 261.63, 329.63, 440.0],
      [174.61, 220.0, 261.63, 349.23],
      [196.0, 246.94, 293.66, 349.23],
    ],
    bass: [98.0, 110.0, 87.31, 98.0],
    filterHz: 860,
    padGain: 0.017,
    bassGain: 0.035,
    pulseStyle: 'house',
  },
  bazooka: {
    stepMs: 700,
    chords: [
      [138.59, 207.65, 277.18],
      [164.81, 246.94, 329.63],
      [146.83, 220.0, 293.66],
      [138.59, 207.65, 246.94],
    ],
    bass: [69.3, 82.41, 73.42, 69.3],
    filterHz: 650,
    padGain: 0.016,
    bassGain: 0.034,
    pulseStyle: 'tactical',
  },
  footballx: {
    stepMs: 650,
    chords: [
      [174.61, 261.63, 349.23],
      [196.0, 293.66, 392.0],
      [220.0, 329.63, 440.0],
      [196.0, 293.66, 392.0],
    ],
    bass: [87.31, 98.0, 110.0, 98.0],
    filterHz: 840,
    padGain: 0.016,
    bassGain: 0.035,
    pulseStyle: 'house',
  },
  balloon: {
    stepMs: 960,
    chords: [
      [261.63, 329.63, 392.0],
      [220.0, 261.63, 329.63],
      [174.61, 220.0, 261.63],
      [196.0, 246.94, 293.66],
    ],
    bass: [130.81, 110.0, 87.31, 98.0],
    filterHz: 760,
    padGain: 0.018,
    bassGain: 0.028,
    pulseStyle: 'chill',
  },
  helicopterx: {
    stepMs: 760,
    chords: [
      [146.83, 220.0, 293.66],
      [164.81, 246.94, 329.63],
      [130.81, 196.0, 261.63],
      [146.83, 220.0, 261.63],
    ],
    bass: [73.42, 82.41, 65.41, 73.42],
    filterHz: 660,
    padGain: 0.016,
    bassGain: 0.034,
    pulseStyle: 'tactical',
  },
  cricketx: {
    stepMs: 780,
    chords: [
      [196.0, 246.94, 329.63],
      [220.0, 293.66, 369.99],
      [164.81, 246.94, 329.63],
      [146.83, 220.0, 293.66],
    ],
    bass: [98.0, 110.0, 82.41, 73.42],
    filterHz: 800,
    padGain: 0.017,
    bassGain: 0.03,
    pulseStyle: 'house',
  },
};

let crashAudioCtx: AudioContext | null = null;
let musicEnabled = true;
let musicTimer: number | null = null;
let activeMusicGameId: string | null = null;
let stepCursor = 0;

function ensureCrashCtx(requireMusicActive = false): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (isCasinoMuted()) return null;
  if (requireMusicActive && !musicEnabled) return null;

  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;

  if (!crashAudioCtx) {
    crashAudioCtx = new Ctx();
  }
  if (crashAudioCtx.state === 'suspended') {
    void crashAudioCtx.resume().catch(() => {});
  }
  return crashAudioCtx;
}

export function unlockCrashAudio(): void {
  const ctx = ensureCrashCtx(false);
  if (ctx && ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }
}

export function isCrashMusicEnabled(): boolean {
  return musicEnabled;
}

export function setCrashMusicEnabled(next: boolean, currentGameId?: string): void {
  musicEnabled = next;
  if (!next) {
    stopCrashMusic();
  } else if (currentGameId) {
    startCrashMusic(currentGameId);
  }
}

function playWarmVoice(
  ctx: AudioContext,
  freq: number,
  duration: number,
  type: OscillatorType,
  volume: number,
  filterHz = 900,
  attackSec = 0.04,
  delay = 0,
  endFreq?: number
) {
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(25, freq), now);
  if (endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(25, endFreq), now + duration);
  }

  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(filterHz, now);
  filter.Q.value = 0.7;

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(volume, now + Math.min(attackSec, duration * 0.4));
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.04);
}

function playFilteredSweep(
  ctx: AudioContext,
  duration: number,
  volume: number,
  startHz: number,
  endHz: number,
  delay = 0
) {
  const sampleCount = Math.max(512, Math.floor(ctx.sampleRate * duration));
  const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < sampleCount; i += 1) {
    const env = Math.sin((i / sampleCount) * Math.PI);
    data[i] = (Math.random() * 2 - 1) * env;
  }

  const src = ctx.createBufferSource();
  src.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  const now = ctx.currentTime + delay;
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(Math.max(60, startHz), now);
  filter.frequency.exponentialRampToValueAtTime(Math.max(60, endHz), now + duration);
  filter.Q.value = 1.2;

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.04, duration * 0.2));
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  src.start(now);
}

export function stopCrashMusic(): void {
  if (musicTimer !== null && typeof window !== 'undefined') {
    window.clearInterval(musicTimer);
    musicTimer = null;
  }
  activeMusicGameId = null;
}

export function startCrashMusic(gameId: string): void {
  if (typeof window === 'undefined') return;
  if (!musicEnabled || isCasinoMuted()) {
    stopCrashMusic();
    return;
  }
  if (activeMusicGameId === gameId && musicTimer !== null) {
    return;
  }

  stopCrashMusic();
  activeMusicGameId = gameId;
  stepCursor = 0;

  const profile = GAME_MUSIC_PROFILES[gameId] || GAME_MUSIC_PROFILES.aviator;

  const tick = () => {
    if (!musicEnabled || isCasinoMuted()) return;
    const ctx = ensureCrashCtx(true);
    if (!ctx || ctx.state !== 'running') return;

    const barIdx = Math.floor(stepCursor / 2) % profile.chords.length;
    const isDownbeat = stepCursor % 2 === 0;
    stepCursor += 1;

    const durSec = (profile.stepMs / 1000) * 1.35;

    if (isDownbeat) {
      // Smooth warm pad chord
      const chord = profile.chords[barIdx];
      chord.forEach((freq) => {
        playWarmVoice(
          ctx,
          freq,
          durSec * 1.4,
          'triangle',
          profile.padGain / chord.length,
          profile.filterHz,
          0.12
        );
      });
      // Deep warm sub-bass root
      playWarmVoice(
        ctx,
        profile.bass[barIdx],
        durSec * 1.2,
        'sine',
        profile.bassGain,
        280,
        0.05
      );
    } else {
      // Soft off-beat rhythmic shimmer or muted kick depending on style
      if (profile.pulseStyle === 'house') {
        playWarmVoice(ctx, 115, 0.14, 'sine', 0.038, 260, 0.005, 0, 48);
      } else if (profile.pulseStyle === 'lounge' || profile.pulseStyle === 'chill') {
        const chord = profile.chords[barIdx];
        const sparkle = chord[chord.length - 1];
        playWarmVoice(ctx, sparkle, 0.42, 'sine', 0.011, 1100, 0.04);
      } else {
        playFilteredSweep(ctx, 0.09, 0.015, 2200, 1400);
      }
    }
  };

  musicTimer = window.setInterval(tick, profile.stepMs);
}

export function playCrashLaunch(gameId: string): void {
  const ctx = ensureCrashCtx(false);
  if (!ctx) return;

  switch (gameId) {
    case 'aviator':
    case 'aviatrix':
    case 'aviarush':
    case 'aero':
      // Authentic Spribe Aviator turbine/propeller takeoff rise
      playFilteredSweep(ctx, 0.45, 0.065, 220, 920);
      playWarmVoice(ctx, 180, 0.38, 'sine', 0.045, 700, 0.03, 0, 340);
      break;
    case 'jetx':
    case 'jetx3':
      playFilteredSweep(ctx, 0.4, 0.08, 280, 1400);
      playWarmVoice(ctx, 140, 0.35, 'triangle', 0.04, 850, 0.02, 0, 420);
      break;
    case 'spaceman':
      playWarmVoice(ctx, 260, 0.42, 'sine', 0.05, 1100, 0.04, 0, 780);
      playWarmVoice(ctx, 390, 0.36, 'triangle', 0.035, 1300, 0.04, 0.06, 980);
      break;
    case 'footballx':
      playWarmVoice(ctx, 140, 0.14, 'sine', 0.09, 400, 0.004, 0, 50);
      break;
    case 'balloon':
      playFilteredSweep(ctx, 0.22, 0.05, 600, 1600);
      playWarmVoice(ctx, 280, 0.25, 'sine', 0.045, 900, 0.03, 0, 480);
      break;
    case 'helicopterx':
      playFilteredSweep(ctx, 0.1, 0.05, 220, 420, 0);
      playFilteredSweep(ctx, 0.1, 0.05, 220, 420, 0.11);
      playFilteredSweep(ctx, 0.1, 0.05, 220, 420, 0.22);
      break;
    case 'cricketx':
      playFilteredSweep(ctx, 0.08, 0.09, 1400, 2600);
      playWarmVoice(ctx, 540, 0.1, 'triangle', 0.05, 1200, 0.005, 0, 240);
      break;
    default:
      playFilteredSweep(ctx, 0.32, 0.06, 260, 880);
      break;
  }
}

export function playCrashCashout(gameId: string, bigWin = false): void {
  const ctx = ensureCrashCtx(false);
  if (!ctx) return;

  if (gameId === 'aviator') {
    // Crisp Spribe Aviator cashout double bell chime
    playWarmVoice(ctx, 1046.5, 0.18, 'sine', 0.075, 2800, 0.008, 0);
    playWarmVoice(ctx, 1318.51, 0.24, 'sine', 0.08, 3200, 0.008, 0.07);
    if (bigWin) {
      playWarmVoice(ctx, 1567.98, 0.32, 'sine', 0.085, 3600, 0.008, 0.14);
    }
    return;
  }

  playWarmVoice(ctx, 587.33, 0.14, 'triangle', 0.065, 2200, 0.008, 0);
  playWarmVoice(ctx, 783.99, 0.16, 'triangle', 0.07, 2500, 0.008, 0.07);
  playWarmVoice(ctx, 1046.5, 0.24, 'sine', 0.08, 3000, 0.008, 0.14);
}

export function playCrashBoom(gameId: string): void {
  const ctx = ensureCrashCtx(false);
  if (!ctx) return;

  switch (gameId) {
    case 'aviator':
    case 'aviatrix':
    case 'aviarush':
    case 'aero':
      // Authentic Spribe Aviator Doppler fly-away whoosh
      playFilteredSweep(ctx, 0.42, 0.075, 1100, 220);
      playWarmVoice(ctx, 260, 0.36, 'sine', 0.055, 600, 0.01, 0, 72);
      break;
    case 'footballx':
      playWarmVoice(ctx, 2650, 0.12, 'sine', 0.045, 3400, 0.01, 0);
      playWarmVoice(ctx, 2820, 0.18, 'sine', 0.045, 3400, 0.01, 0.1);
      break;
    case 'balloon':
      playFilteredSweep(ctx, 0.14, 0.14, 2800, 500);
      playWarmVoice(ctx, 210, 0.1, 'sine', 0.07, 500, 0.004, 0, 58);
      break;
    case 'cricketx':
      playFilteredSweep(ctx, 0.12, 0.1, 1800, 750);
      playWarmVoice(ctx, 360, 0.12, 'triangle', 0.055, 1100, 0.005, 0.03, 150);
      break;
    case 'spaceman':
      playWarmVoice(ctx, 740, 0.38, 'sine', 0.055, 1400, 0.01, 0, 140);
      break;
    case 'bazooka':
    case 'jetx':
    case 'jetx3':
      playFilteredSweep(ctx, 0.42, 0.12, 650, 140);
      playWarmVoice(ctx, 130, 0.36, 'triangle', 0.075, 420, 0.006, 0, 38);
      break;
    default:
      playFilteredSweep(ctx, 0.32, 0.07, 820, 220);
      playWarmVoice(ctx, 200, 0.28, 'sine', 0.05, 500, 0.01, 0, 62);
      break;
  }
}
