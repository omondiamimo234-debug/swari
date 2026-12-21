// Realistic Web Audio soundscapes, continuous in-flight engine/rotor loops, and SFX
// tailored individually for every SwariBet Crash Game (Aviator, HelicopterX, JetX, Spaceman, etc.).

import { isCasinoMuted } from './casinoAudio';

interface AmbientMusicProfile {
  stepMs: number;
  chords: number[][];
  bass: number[];
  filterHz: number;
  padGain: number;
  bassGain: number;
  pulseStyle: 'lounge' | 'synth' | 'house' | 'chill' | 'tactical' | 'rotor' | 'retro';
}

const GAME_MUSIC_PROFILES: Record<string, AmbientMusicProfile> = {
  // Authentic Spribe Aviator atmospheric dark-lounge minimal electronic groove (Am9 -> Fmaj7 -> Dm9 -> Em7)
  aviator: {
    stepMs: 880,
    chords: [
      [220.0, 261.63, 329.63, 392.0],
      [174.61, 220.0, 261.63, 329.63],
      [146.83, 220.0, 261.63, 349.23],
      [164.81, 246.94, 293.66, 392.0],
    ],
    bass: [110.0, 87.31, 73.42, 82.41],
    filterHz: 660,
    padGain: 0.022,
    bassGain: 0.036,
    pulseStyle: 'lounge',
  },
  // HelicopterX: tactical low-end rotor groove
  helicopterx: {
    stepMs: 620,
    chords: [
      [146.83, 220.0, 293.66],
      [164.81, 246.94, 329.63],
      [130.81, 196.0, 261.63],
      [146.83, 220.0, 261.63],
    ],
    bass: [73.42, 82.41, 65.41, 73.42],
    filterHz: 610,
    padGain: 0.015,
    bassGain: 0.04,
    pulseStyle: 'rotor',
  },
  jetx: {
    stepMs: 640,
    chords: [
      [146.83, 220.0, 261.63],
      [174.61, 261.63, 329.63],
      [196.0, 293.66, 349.23],
      [164.81, 246.94, 329.63],
    ],
    bass: [73.42, 87.31, 98.0, 82.41],
    filterHz: 800,
    padGain: 0.016,
    bassGain: 0.032,
    pulseStyle: 'synth',
  },
  spaceman: {
    stepMs: 1120,
    chords: [
      [185.0, 277.18, 369.99],
      [207.65, 311.13, 415.3],
      [164.81, 246.94, 329.63],
      [146.83, 220.0, 329.63],
    ],
    bass: [92.5, 103.83, 82.41, 73.42],
    filterHz: 590,
    padGain: 0.022,
    bassGain: 0.028,
    pulseStyle: 'chill',
  },
  'avionix-1': {
    stepMs: 700,
    chords: [
      [164.81, 246.94, 293.66],
      [196.0, 293.66, 349.23],
      [146.83, 220.0, 261.63],
      [164.81, 246.94, 329.63],
    ],
    bass: [82.41, 98.0, 73.42, 82.41],
    filterHz: 730,
    padGain: 0.016,
    bassGain: 0.032,
    pulseStyle: 'tactical',
  },
  jetx3: {
    stepMs: 590,
    chords: [
      [196.0, 246.94, 293.66],
      [220.0, 261.63, 329.63],
      [174.61, 220.0, 261.63],
      [196.0, 246.94, 349.23],
    ],
    bass: [98.0, 110.0, 87.31, 98.0],
    filterHz: 840,
    padGain: 0.015,
    bassGain: 0.031,
    pulseStyle: 'synth',
  },
  aviatrix: {
    stepMs: 800,
    chords: [
      [196.0, 293.66, 392.0],
      [220.0, 329.63, 440.0],
      [164.81, 246.94, 329.63],
      [146.83, 220.0, 293.66],
    ],
    bass: [98.0, 110.0, 82.41, 73.42],
    filterHz: 750,
    padGain: 0.019,
    bassGain: 0.03,
    pulseStyle: 'retro',
  },
  pepeta: {
    stepMs: 630,
    chords: [
      [196.0, 246.94, 293.66, 392.0],
      [220.0, 261.63, 329.63, 440.0],
      [174.61, 220.0, 261.63, 349.23],
      [196.0, 246.94, 293.66, 349.23],
    ],
    bass: [98.0, 110.0, 87.31, 98.0],
    filterHz: 880,
    padGain: 0.017,
    bassGain: 0.036,
    pulseStyle: 'house',
  },
  bazooka: {
    stepMs: 680,
    chords: [
      [138.59, 207.65, 277.18],
      [164.81, 246.94, 329.63],
      [146.83, 220.0, 293.66],
      [138.59, 207.65, 246.94],
    ],
    bass: [69.3, 82.41, 73.42, 69.3],
    filterHz: 630,
    padGain: 0.016,
    bassGain: 0.038,
    pulseStyle: 'tactical',
  },
  footballx: {
    stepMs: 620,
    chords: [
      [174.61, 261.63, 349.23],
      [196.0, 293.66, 392.0],
      [220.0, 329.63, 440.0],
      [196.0, 293.66, 392.0],
    ],
    bass: [87.31, 98.0, 110.0, 98.0],
    filterHz: 850,
    padGain: 0.016,
    bassGain: 0.036,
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
  cricketx: {
    stepMs: 740,
    chords: [
      [196.0, 246.94, 329.63],
      [220.0, 293.66, 369.99],
      [164.81, 246.94, 329.63],
      [146.83, 220.0, 293.66],
    ],
    bass: [98.0, 110.0, 82.41, 73.42],
    filterHz: 810,
    padGain: 0.017,
    bassGain: 0.032,
    pulseStyle: 'house',
  },
  aviarush: {
    stepMs: 600,
    chords: [
      [233.08, 293.66, 349.23],
      [196.0, 233.08, 293.66],
      [174.61, 220.0, 261.63],
      [220.0, 261.63, 329.63],
    ],
    bass: [116.54, 98.0, 87.31, 110.0],
    filterHz: 820,
    padGain: 0.017,
    bassGain: 0.032,
    pulseStyle: 'synth',
  },
  aero: {
    stepMs: 840,
    chords: [
      [246.94, 293.66, 369.99],
      [220.0, 277.18, 329.63],
      [196.0, 246.94, 293.66],
      [164.81, 246.94, 329.63],
    ],
    bass: [123.47, 110.0, 98.0, 82.41],
    filterHz: 710,
    padGain: 0.019,
    bassGain: 0.03,
    pulseStyle: 'retro',
  },
};

let crashAudioCtx: AudioContext | null = null;
let musicEnabled = true;
let musicTimer: number | null = null;
let activeMusicGameId: string | null = null;
let stepCursor = 0;

// Shared looping white/pink noise buffer for realistic engine, rotor chop, and jet rush SFX
let sharedNoiseBuffer: AudioBuffer | null = null;

interface FlightLoopHandle {
  gameId: string;
  masterGain: GainNode;
  primaryOsc?: OscillatorNode;
  secondaryOsc?: OscillatorNode;
  noiseSrc?: AudioBufferSourceNode;
  noiseFilter?: BiquadFilterNode;
  lfoOsc?: OscillatorNode;
  lfoGain?: GainNode;
  rotorGateGain?: GainNode;
}
let activeFlightLoop: FlightLoopHandle | null = null;

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (sharedNoiseBuffer && sharedNoiseBuffer.sampleRate === ctx.sampleRate) {
    return sharedNoiseBuffer;
  }
  const len = ctx.sampleRate * 2;
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  // Warm pink-ish noise (less harsh hiss than pure white noise)
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  for (let i = 0; i < len; i += 1) {
    const white = Math.random() * 2 - 1;
    b0 = 0.997 * b0 + white * 0.029;
    b1 = 0.985 * b1 + white * 0.032;
    b2 = 0.95 * b2 + white * 0.048;
    data[i] = (b0 + b1 + b2 + white * 0.12) * 1.4;
  }
  sharedNoiseBuffer = buffer;
  return buffer;
}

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

export function stopCrashFlightLoop(): void {
  const loop = activeFlightLoop;
  activeFlightLoop = null;
  if (!loop) return;
  try {
    const now = loop.masterGain.context.currentTime;
    loop.masterGain.gain.cancelScheduledValues(now);
    loop.masterGain.gain.setTargetAtTime(0.0001, now, 0.04);
    window.setTimeout(() => {
      try {
        loop.primaryOsc?.stop();
        loop.secondaryOsc?.stop();
        loop.noiseSrc?.stop();
        loop.lfoOsc?.stop();
        loop.masterGain.disconnect();
      } catch {
        // Already stopped
      }
    }, 180);
  } catch {
    // Ignore context teardown errors
  }
}

export function updateCrashFlightLoop(gameId: string, multiplier: number, isFlying: boolean): void {
  if (!isFlying || isCasinoMuted()) {
    if (activeFlightLoop) stopCrashFlightLoop();
    return;
  }

  const ctx = ensureCrashCtx(false);
  if (!ctx || ctx.state !== 'running') return;

  // Normalized tension 0..1 across 1x -> 300x+ (continues gently rising up to 30,000x)
  const tension = Math.max(0, Math.min(1, Math.log(Math.max(1, multiplier)) / Math.log(120)));
  const ultraTension = Math.max(0, Math.min(1, Math.log(Math.max(1, multiplier)) / Math.log(30000)));
  const now = ctx.currentTime;

  if (!activeFlightLoop || activeFlightLoop.gameId !== gameId) {
    stopCrashFlightLoop();

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, now);
    masterGain.connect(ctx.destination);

    const handle: FlightLoopHandle = { gameId, masterGain };
    const noiseBuf = getNoiseBuffer(ctx);

    if (gameId === 'helicopterx') {
      // Authentic HelicopterX rhythmic rotor chop ("thup-thup-thup") + turbine whine
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = noiseBuf;
      noiseSrc.loop = true;

      const noiseFilter = ctx.createBiquadFilter();
      noiseFilter.type = 'lowpass';
      noiseFilter.frequency.setValueAtTime(240, now);
      noiseFilter.Q.value = 1.6;

      const rotorGateGain = ctx.createGain();
      rotorGateGain.gain.setValueAtTime(0.32, now);

      const lfoOsc = ctx.createOscillator();
      lfoOsc.type = 'sine';
      lfoOsc.frequency.setValueAtTime(9.5, now); // ~9.5 blade chops/sec accelerating gently

      const lfoGain = ctx.createGain();
      lfoGain.gain.setValueAtTime(0.3, now);

      lfoOsc.connect(lfoGain);
      lfoGain.connect(rotorGateGain.gain);

      noiseSrc.connect(noiseFilter);
      noiseFilter.connect(rotorGateGain);
      rotorGateGain.connect(masterGain);

      // Subtle helicopter turbine whine layered softly underneath
      const turbine = ctx.createOscillator();
      turbine.type = 'sine';
      turbine.frequency.setValueAtTime(165, now);
      const tGain = ctx.createGain();
      tGain.gain.setValueAtTime(0.09, now);
      turbine.connect(tGain);
      tGain.connect(masterGain);

      noiseSrc.start(now);
      lfoOsc.start(now);
      turbine.start(now);
      masterGain.gain.setTargetAtTime(0.095, now, 0.08);

      handle.noiseSrc = noiseSrc;
      handle.noiseFilter = noiseFilter;
      handle.lfoOsc = lfoOsc;
      handle.lfoGain = lfoGain;
      handle.rotorGateGain = rotorGateGain;
      handle.primaryOsc = turbine;
    } else if (gameId === 'jetx' || gameId === 'jetx3' || gameId === 'avionix-1') {
      // Supersonic afterburner jet rush
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = noiseBuf;
      noiseSrc.loop = true;

      const noiseFilter = ctx.createBiquadFilter();
      noiseFilter.type = 'bandpass';
      noiseFilter.frequency.setValueAtTime(420, now);
      noiseFilter.Q.value = 0.85;

      const jetOsc = ctx.createOscillator();
      jetOsc.type = 'triangle';
      jetOsc.frequency.setValueAtTime(125, now);
      const jGain = ctx.createGain();
      jGain.gain.setValueAtTime(0.14, now);

      noiseSrc.connect(noiseFilter);
      noiseFilter.connect(masterGain);
      jetOsc.connect(jGain);
      jGain.connect(masterGain);

      noiseSrc.start(now);
      jetOsc.start(now);
      masterGain.gain.setTargetAtTime(0.055, now, 0.12);

      handle.noiseSrc = noiseSrc;
      handle.noiseFilter = noiseFilter;
      handle.primaryOsc = jetOsc;
    } else if (gameId === 'spaceman') {
      // Ethereal rising cosmic hum
      const osc1 = ctx.createOscillator();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(185, now);
      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(277.18, now);
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(620, now);

      osc1.connect(f);
      osc2.connect(f);
      f.connect(masterGain);

      osc1.start(now);
      osc2.start(now);
      masterGain.gain.setTargetAtTime(0.032, now, 0.18);

      handle.primaryOsc = osc1;
      handle.secondaryOsc = osc2;
      handle.noiseFilter = f;
    } else if (gameId === 'balloon') {
      // Warm soft hot-air burner breeze + gentle float hum
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = noiseBuf;
      noiseSrc.loop = true;

      const noiseFilter = ctx.createBiquadFilter();
      noiseFilter.type = 'bandpass';
      noiseFilter.frequency.setValueAtTime(300, now);
      noiseFilter.Q.value = 1.1;

      const lfoOsc = ctx.createOscillator();
      lfoOsc.type = 'sine';
      lfoOsc.frequency.setValueAtTime(1.4, now);
      const lfoGain = ctx.createGain();
      lfoGain.gain.setValueAtTime(0.18, now);
      const gate = ctx.createGain();
      gate.gain.setValueAtTime(0.32, now);
      lfoOsc.connect(lfoGain);
      lfoGain.connect(gate.gain);

      noiseSrc.connect(noiseFilter);
      noiseFilter.connect(gate);
      gate.connect(masterGain);

      noiseSrc.start(now);
      lfoOsc.start(now);
      masterGain.gain.setTargetAtTime(0.045, now, 0.14);

      handle.noiseSrc = noiseSrc;
      handle.noiseFilter = noiseFilter;
      handle.lfoOsc = lfoOsc;
    } else if (gameId === 'bazooka') {
      // Deep rocket thruster rumble
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = noiseBuf;
      noiseSrc.loop = true;
      const noiseFilter = ctx.createBiquadFilter();
      noiseFilter.type = 'lowpass';
      noiseFilter.frequency.setValueAtTime(320, now);
      const subOsc = ctx.createOscillator();
      subOsc.type = 'sawtooth';
      subOsc.frequency.setValueAtTime(72, now);
      const subFilter = ctx.createBiquadFilter();
      subFilter.type = 'lowpass';
      subFilter.frequency.setValueAtTime(180, now);

      noiseSrc.connect(noiseFilter);
      noiseFilter.connect(masterGain);
      subOsc.connect(subFilter);
      subFilter.connect(masterGain);

      noiseSrc.start(now);
      subOsc.start(now);
      masterGain.gain.setTargetAtTime(0.04, now, 0.1);

      handle.noiseSrc = noiseSrc;
      handle.noiseFilter = noiseFilter;
      handle.primaryOsc = subOsc;
    } else if (gameId === 'footballx' || gameId === 'cricketx' || gameId === 'pepeta') {
      // Soft rising stadium crowd swell
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = noiseBuf;
      noiseSrc.loop = true;
      const noiseFilter = ctx.createBiquadFilter();
      noiseFilter.type = 'bandpass';
      noiseFilter.frequency.setValueAtTime(640, now);
      noiseFilter.Q.value = 0.7;

      noiseSrc.connect(noiseFilter);
      noiseFilter.connect(masterGain);

      noiseSrc.start(now);
      masterGain.gain.setTargetAtTime(0.025, now, 0.15);

      handle.noiseSrc = noiseSrc;
      handle.noiseFilter = noiseFilter;
    } else {
      // Authentic Spribe Aviator / Aviatrix / Aero / Aviarush propeller hum + rising tension tone
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = noiseBuf;
      noiseSrc.loop = true;

      const noiseFilter = ctx.createBiquadFilter();
      noiseFilter.type = 'bandpass';
      noiseFilter.frequency.setValueAtTime(260, now);
      noiseFilter.Q.value = 1.4;

      const propOsc = ctx.createOscillator();
      propOsc.type = 'triangle';
      propOsc.frequency.setValueAtTime(gameId === 'aero' ? 112 : gameId === 'aviarush' ? 148 : 128, now);

      const propLfo = ctx.createOscillator();
      propLfo.type = 'sine';
      propLfo.frequency.setValueAtTime(gameId === 'aero' ? 13 : 16, now);
      const lfoGain = ctx.createGain();
      lfoGain.gain.setValueAtTime(0.08, now);

      const propGain = ctx.createGain();
      propGain.gain.setValueAtTime(0.24, now);
      propLfo.connect(lfoGain);
      lfoGain.connect(propGain.gain);

      noiseSrc.connect(noiseFilter);
      noiseFilter.connect(masterGain);
      propOsc.connect(propGain);
      propGain.connect(masterGain);

      noiseSrc.start(now);
      propOsc.start(now);
      propLfo.start(now);
      masterGain.gain.setTargetAtTime(0.038, now, 0.14);

      handle.noiseSrc = noiseSrc;
      handle.noiseFilter = noiseFilter;
      handle.primaryOsc = propOsc;
      handle.lfoOsc = propLfo;
    }

    activeFlightLoop = handle;
  }

  // Smooth real-time modulation keyed to live multiplier
  const loop = activeFlightLoop;
  if (!loop) return;

  if (gameId === 'helicopterx') {
    loop.lfoOsc?.frequency.setTargetAtTime(9.5 + tension * 5.2 + ultraTension * 2.0, now, 0.08);
    loop.noiseFilter?.frequency.setTargetAtTime(240 + tension * 210, now, 0.1);
    loop.primaryOsc?.frequency.setTargetAtTime(165 + tension * 145 + ultraTension * 80, now, 0.1);
  } else if (gameId === 'jetx' || gameId === 'jetx3' || gameId === 'avionix-1') {
    loop.noiseFilter?.frequency.setTargetAtTime(420 + tension * 980 + ultraTension * 420, now, 0.1);
    loop.primaryOsc?.frequency.setTargetAtTime(125 + tension * 210 + ultraTension * 120, now, 0.1);
  } else if (gameId === 'spaceman') {
    loop.primaryOsc?.frequency.setTargetAtTime(185 + tension * 195 + ultraTension * 110, now, 0.12);
    loop.secondaryOsc?.frequency.setTargetAtTime(277.18 + tension * 290 + ultraTension * 150, now, 0.12);
    loop.noiseFilter?.frequency.setTargetAtTime(620 + tension * 900, now, 0.12);
  } else if (gameId === 'balloon') {
    loop.noiseFilter?.frequency.setTargetAtTime(300 + tension * 340, now, 0.14);
  } else if (gameId === 'bazooka') {
    loop.noiseFilter?.frequency.setTargetAtTime(320 + tension * 580, now, 0.1);
    loop.primaryOsc?.frequency.setTargetAtTime(72 + tension * 110, now, 0.1);
  } else if (gameId === 'footballx' || gameId === 'cricketx' || gameId === 'pepeta') {
    loop.noiseFilter?.frequency.setTargetAtTime(620 + tension * 720, now, 0.15);
    loop.masterGain.gain.setTargetAtTime(0.022 + tension * 0.028, now, 0.15);
  } else {
    // Aviator / Aviatrix / Aero / Aviarush smooth rising flight hum
    loop.noiseFilter?.frequency.setTargetAtTime(260 + tension * 540 + ultraTension * 240, now, 0.1);
    const baseHz = gameId === 'aero' ? 112 : gameId === 'aviarush' ? 148 : 128;
    loop.primaryOsc?.frequency.setTargetAtTime(baseHz + tension * 170 + ultraTension * 90, now, 0.1);
    loop.lfoOsc?.frequency.setTargetAtTime((gameId === 'aero' ? 13 : 16) + tension * 8, now, 0.12);
  }
}

export function stopCrashMusic(): void {
  if (musicTimer !== null && typeof window !== 'undefined') {
    window.clearInterval(musicTimer);
    musicTimer = null;
  }
  activeMusicGameId = null;
  stopCrashFlightLoop();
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

    const barIdx = Math.floor(stepCursor / 4) % profile.chords.length;
    const beat = stepCursor % 4;
    stepCursor += 1;

    const durSec = (profile.stepMs / 1000) * 2.2;

    if (beat === 0) {
      // Smooth warm ambient chord pad
      const chord = profile.chords[barIdx];
      chord.forEach((freq) => {
        playWarmVoice(
          ctx,
          freq,
          durSec * 1.45,
          'triangle',
          profile.padGain / chord.length,
          profile.filterHz,
          0.14
        );
      });
      // Deep warm bass root
      playWarmVoice(
        ctx,
        profile.bass[barIdx],
        durSec * 1.15,
        'sine',
        profile.bassGain,
        260,
        0.05
      );
    } else if (beat === 2) {
      // Gentle groove pulse tailored to game character
      if (profile.pulseStyle === 'house' || profile.pulseStyle === 'rotor') {
        playWarmVoice(ctx, profile.pulseStyle === 'rotor' ? 92 : 112, 0.14, 'sine', 0.036, 240, 0.006, 0, 44);
      } else if (profile.pulseStyle === 'lounge') {
        // Soft Aviator lounge sub-bounce + delicate high bell note
        playWarmVoice(ctx, profile.bass[barIdx] * 1.5, 0.36, 'sine', 0.018, 360, 0.02);
        const chord = profile.chords[barIdx];
        playWarmVoice(ctx, chord[chord.length - 1] * 2, 0.35, 'sine', 0.008, 1600, 0.03);
      } else if (profile.pulseStyle === 'chill') {
        const chord = profile.chords[barIdx];
        playWarmVoice(ctx, chord[chord.length - 1], 0.48, 'sine', 0.012, 1100, 0.05);
      } else if (profile.pulseStyle === 'retro') {
        playWarmVoice(ctx, profile.bass[barIdx] * 2, 0.24, 'triangle', 0.014, 650, 0.02);
      } else {
        playFilteredSweep(ctx, 0.08, 0.014, 2400, 1500);
      }
    } else {
      // Subtle off-beat brushed hat / pulse
      if (profile.pulseStyle === 'lounge' || profile.pulseStyle === 'tactical' || profile.pulseStyle === 'rotor') {
        playFilteredSweep(ctx, 0.045, profile.pulseStyle === 'lounge' ? 0.009 : 0.012, 3200, 2100);
      } else if (profile.pulseStyle === 'synth') {
        const chord = profile.chords[barIdx];
        playWarmVoice(ctx, chord[beat % chord.length], 0.16, 'triangle', 0.01, 950, 0.01);
      }
    }
  };

  musicTimer = window.setInterval(tick, Math.round(profile.stepMs / 2));
}

export function playCrashLaunch(gameId: string): void {
  const ctx = ensureCrashCtx(false);
  if (!ctx) return;

  switch (gameId) {
    case 'aviator':
    case 'aviatrix':
    case 'aviarush':
    case 'aero':
      // Authentic Spribe Aviator propeller/turbine wind-up takeoff
      playFilteredSweep(ctx, 0.5, 0.075, 210, 980);
      playWarmVoice(ctx, 165, 0.44, 'sine', 0.05, 760, 0.03, 0, 360);
      playWarmVoice(ctx, 330, 0.28, 'triangle', 0.025, 1100, 0.04, 0.08, 520);
      break;
    case 'jetx':
    case 'jetx3':
    case 'avionix-1':
      playFilteredSweep(ctx, 0.44, 0.09, 280, 1550);
      playWarmVoice(ctx, 140, 0.38, 'triangle', 0.045, 920, 0.02, 0, 440);
      break;
    case 'spaceman':
      playWarmVoice(ctx, 260, 0.46, 'sine', 0.05, 1100, 0.04, 0, 780);
      playWarmVoice(ctx, 390, 0.38, 'triangle', 0.035, 1300, 0.04, 0.06, 980);
      break;
    case 'footballx':
      playWarmVoice(ctx, 145, 0.14, 'sine', 0.09, 420, 0.004, 0, 52);
      playFilteredSweep(ctx, 0.25, 0.05, 650, 1400, 0.05);
      break;
    case 'balloon':
      playFilteredSweep(ctx, 0.26, 0.055, 580, 1500);
      playWarmVoice(ctx, 270, 0.26, 'sine', 0.045, 900, 0.03, 0, 460);
      break;
    case 'helicopterx':
      // Rapid spooling helicopter blade takeoff chops
      playFilteredSweep(ctx, 0.11, 0.075, 180, 390, 0);
      playFilteredSweep(ctx, 0.1, 0.08, 190, 410, 0.1);
      playFilteredSweep(ctx, 0.09, 0.085, 200, 440, 0.19);
      playFilteredSweep(ctx, 0.08, 0.09, 220, 470, 0.27);
      playWarmVoice(ctx, 140, 0.35, 'sine', 0.04, 520, 0.03, 0, 260);
      break;
    case 'cricketx':
      playFilteredSweep(ctx, 0.08, 0.09, 1400, 2600);
      playWarmVoice(ctx, 540, 0.1, 'triangle', 0.05, 1200, 0.005, 0, 240);
      break;
    case 'bazooka':
      playFilteredSweep(ctx, 0.38, 0.1, 200, 760);
      playWarmVoice(ctx, 95, 0.3, 'sawtooth', 0.045, 420, 0.01, 0, 210);
      break;
    default:
      playFilteredSweep(ctx, 0.34, 0.06, 260, 880);
      break;
  }
}

export function playCrashCashout(gameId: string, bigWin = false): void {
  const ctx = ensureCrashCtx(false);
  if (!ctx) return;

  if (gameId === 'aviator' || gameId === 'aviatrix' || gameId === 'aero' || gameId === 'aviarush') {
    // Crisp Spribe Aviator cashout double bell chime
    playWarmVoice(ctx, 1046.5, 0.18, 'sine', 0.08, 2800, 0.006, 0);
    playWarmVoice(ctx, 1318.51, 0.26, 'sine', 0.085, 3200, 0.006, 0.07);
    if (bigWin) {
      playWarmVoice(ctx, 1567.98, 0.34, 'sine', 0.09, 3600, 0.006, 0.14);
    }
    return;
  }

  if (gameId === 'helicopterx') {
    playWarmVoice(ctx, 783.99, 0.14, 'triangle', 0.07, 2200, 0.006, 0);
    playWarmVoice(ctx, 1174.66, 0.24, 'sine', 0.08, 3000, 0.006, 0.07);
    return;
  }

  playWarmVoice(ctx, 587.33, 0.14, 'triangle', 0.065, 2200, 0.008, 0);
  playWarmVoice(ctx, 783.99, 0.16, 'triangle', 0.07, 2500, 0.008, 0.07);
  playWarmVoice(ctx, 1046.5, 0.24, 'sine', 0.08, 3000, 0.008, 0.14);
}

export function playCrashBoom(gameId: string): void {
  stopCrashFlightLoop();
  const ctx = ensureCrashCtx(false);
  if (!ctx) return;

  switch (gameId) {
    case 'aviator':
    case 'aviatrix':
    case 'aviarush':
    case 'aero':
      // Authentic Spribe Aviator Doppler "flew away" whoosh
      playFilteredSweep(ctx, 0.46, 0.085, 1180, 210);
      playWarmVoice(ctx, 270, 0.38, 'sine', 0.06, 620, 0.01, 0, 68);
      break;
    case 'helicopterx':
      // Slowing rotor sweep down + turbine wind-down
      playFilteredSweep(ctx, 0.15, 0.08, 380, 170, 0);
      playFilteredSweep(ctx, 0.2, 0.06, 300, 120, 0.16);
      playWarmVoice(ctx, 240, 0.38, 'sine', 0.055, 500, 0.01, 0, 58);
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
    case 'avionix-1':
      playFilteredSweep(ctx, 0.44, 0.12, 680, 130);
      playWarmVoice(ctx, 130, 0.38, 'triangle', 0.075, 420, 0.006, 0, 36);
      break;
    default:
      playFilteredSweep(ctx, 0.32, 0.07, 820, 220);
      playWarmVoice(ctx, 200, 0.28, 'sine', 0.05, 500, 0.01, 0, 62);
      break;
  }
}
