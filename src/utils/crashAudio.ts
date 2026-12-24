// Realistic Web Audio soundscapes, continuous in-flight engine/rotor loops, and SFX
// tailored individually for every SwariBet Crash Game (Aviator, HelicopterX, JetX, Spaceman, etc.).

import { isCasinoMuted, unlockCasinoAudio } from './casinoAudio';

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
    filterHz: 1450,
    padGain: 0.135,
    bassGain: 0.165,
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
    filterHz: 1200,
    padGain: 0.11,
    bassGain: 0.16,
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
    filterHz: 1480,
    padGain: 0.115,
    bassGain: 0.15,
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
    filterHz: 1250,
    padGain: 0.13,
    bassGain: 0.14,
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
    filterHz: 1380,
    padGain: 0.115,
    bassGain: 0.15,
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
    filterHz: 1520,
    padGain: 0.11,
    bassGain: 0.145,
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
    filterHz: 1420,
    padGain: 0.125,
    bassGain: 0.145,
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
    filterHz: 1560,
    padGain: 0.12,
    bassGain: 0.16,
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
    filterHz: 1260,
    padGain: 0.115,
    bassGain: 0.165,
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
    filterHz: 1500,
    padGain: 0.115,
    bassGain: 0.155,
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
    filterHz: 1450,
    padGain: 0.125,
    bassGain: 0.135,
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
    filterHz: 1460,
    padGain: 0.12,
    bassGain: 0.15,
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
    filterHz: 1500,
    padGain: 0.12,
    bassGain: 0.15,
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
    filterHz: 1380,
    padGain: 0.125,
    bassGain: 0.145,
    pulseStyle: 'retro',
  },
};

let crashAudioCtx: AudioContext | null = null;
let masterBusNode: GainNode | null = null;
let musicEnabled = true;
let musicTimer: number | null = null;
let activeMusicGameId: string | null = null;
let activeMusicTick: (() => void) | null = null;
let stepCursor = 0;
let unlockListenersBound = false;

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

function getMasterBus(ctx: AudioContext): AudioNode {
  if (masterBusNode && masterBusNode.context === ctx) {
    return masterBusNode;
  }
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.knee.value = 12;
  comp.ratio.value = 4;
  comp.attack.value = 0.004;
  comp.release.value = 0.12;

  const outGain = ctx.createGain();
  outGain.gain.value = 0.92;
  outGain.connect(comp);
  comp.connect(ctx.destination);
  masterBusNode = outGain;
  return outGain;
}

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

function bindGlobalCrashAudioUnlock(): void {
  if (unlockListenersBound || typeof window === 'undefined') return;
  unlockListenersBound = true;
  const handleUserGesture = () => {
    unlockCrashAudio();
    unlockCasinoAudio();
  };
  window.addEventListener('pointerdown', handleUserGesture, { capture: true, passive: true });
  window.addEventListener('touchstart', handleUserGesture, { capture: true, passive: true });
  window.addEventListener('keydown', handleUserGesture, { capture: true, passive: true });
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
    bindGlobalCrashAudioUnlock();
    void crashAudioCtx
      .resume()
      .then(() => {
        if (
          crashAudioCtx?.state === 'running' &&
          activeMusicGameId &&
          musicEnabled &&
          !isCasinoMuted() &&
          activeMusicTick &&
          stepCursor === 0
        ) {
          activeMusicTick();
        }
      })
      .catch(() => {});
  }
  return crashAudioCtx;
}

export function unlockCrashAudio(): void {
  unlockCasinoAudio();
  const ctx = ensureCrashCtx(false);
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    void ctx
      .resume()
      .then(() => {
        if (
          ctx.state === 'running' &&
          activeMusicGameId &&
          musicEnabled &&
          !isCasinoMuted() &&
          activeMusicTick &&
          stepCursor === 0
        ) {
          activeMusicTick();
        }
      })
      .catch(() => {});
  } else if (
    activeMusicGameId &&
    musicEnabled &&
    !isCasinoMuted() &&
    activeMusicTick &&
    stepCursor === 0
  ) {
    activeMusicTick();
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
  filterHz = 1200,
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
  gain.connect(getMasterBus(ctx));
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
  gain.connect(getMasterBus(ctx));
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
    masterGain.connect(getMasterBus(ctx));

    const handle: FlightLoopHandle = { gameId, masterGain };
    const noiseBuf = getNoiseBuffer(ctx);

    if (gameId === 'helicopterx') {
      // Authentic HelicopterX rhythmic rotor chop ("thup-thup-thup") + turbine whine
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = noiseBuf;
      noiseSrc.loop = true;

      const noiseFilter = ctx.createBiquadFilter();
      noiseFilter.type = 'lowpass';
      noiseFilter.frequency.setValueAtTime(340, now);
      noiseFilter.Q.value = 1.6;

      const rotorGateGain = ctx.createGain();
      rotorGateGain.gain.setValueAtTime(0.42, now);

      const lfoOsc = ctx.createOscillator();
      lfoOsc.type = 'sine';
      lfoOsc.frequency.setValueAtTime(9.5, now);

      const lfoGain = ctx.createGain();
      lfoGain.gain.setValueAtTime(0.36, now);

      lfoOsc.connect(lfoGain);
      lfoGain.connect(rotorGateGain.gain);

      noiseSrc.connect(noiseFilter);
      noiseFilter.connect(rotorGateGain);
      rotorGateGain.connect(masterGain);

      const turbine = ctx.createOscillator();
      turbine.type = 'sine';
      turbine.frequency.setValueAtTime(185, now);
      const tGain = ctx.createGain();
      tGain.gain.setValueAtTime(0.18, now);
      turbine.connect(tGain);
      tGain.connect(masterGain);

      noiseSrc.start(now);
      lfoOsc.start(now);
      turbine.start(now);
      masterGain.gain.setTargetAtTime(0.19, now, 0.08);

      handle.noiseSrc = noiseSrc;
      handle.noiseFilter = noiseFilter;
      handle.lfoOsc = lfoOsc;
      handle.lfoGain = lfoGain;
      handle.rotorGateGain = rotorGateGain;
      handle.primaryOsc = turbine;
    } else if (gameId === 'jetx' || gameId === 'jetx3' || gameId === 'avionix-1') {
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = noiseBuf;
      noiseSrc.loop = true;

      const noiseFilter = ctx.createBiquadFilter();
      noiseFilter.type = 'bandpass';
      noiseFilter.frequency.setValueAtTime(480, now);
      noiseFilter.Q.value = 0.85;

      const jetOsc = ctx.createOscillator();
      jetOsc.type = 'triangle';
      jetOsc.frequency.setValueAtTime(145, now);
      const jGain = ctx.createGain();
      jGain.gain.setValueAtTime(0.24, now);

      noiseSrc.connect(noiseFilter);
      noiseFilter.connect(masterGain);
      jetOsc.connect(jGain);
      jGain.connect(masterGain);

      noiseSrc.start(now);
      jetOsc.start(now);
      masterGain.gain.setTargetAtTime(0.15, now, 0.12);

      handle.noiseSrc = noiseSrc;
      handle.noiseFilter = noiseFilter;
      handle.primaryOsc = jetOsc;
    } else if (gameId === 'spaceman') {
      const osc1 = ctx.createOscillator();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(220, now);
      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(329.63, now);
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(780, now);

      osc1.connect(f);
      osc2.connect(f);
      f.connect(masterGain);

      osc1.start(now);
      osc2.start(now);
      masterGain.gain.setTargetAtTime(0.12, now, 0.16);

      handle.primaryOsc = osc1;
      handle.secondaryOsc = osc2;
      handle.noiseFilter = f;
    } else if (gameId === 'balloon') {
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = noiseBuf;
      noiseSrc.loop = true;

      const noiseFilter = ctx.createBiquadFilter();
      noiseFilter.type = 'bandpass';
      noiseFilter.frequency.setValueAtTime(360, now);
      noiseFilter.Q.value = 1.1;

      const lfoOsc = ctx.createOscillator();
      lfoOsc.type = 'sine';
      lfoOsc.frequency.setValueAtTime(1.4, now);
      const lfoGain = ctx.createGain();
      lfoGain.gain.setValueAtTime(0.22, now);
      const gate = ctx.createGain();
      gate.gain.setValueAtTime(0.42, now);
      lfoOsc.connect(lfoGain);
      lfoGain.connect(gate.gain);

      noiseSrc.connect(noiseFilter);
      noiseFilter.connect(gate);
      gate.connect(masterGain);

      noiseSrc.start(now);
      lfoOsc.start(now);
      masterGain.gain.setTargetAtTime(0.13, now, 0.14);

      handle.noiseSrc = noiseSrc;
      handle.noiseFilter = noiseFilter;
      handle.lfoOsc = lfoOsc;
    } else if (gameId === 'bazooka') {
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = noiseBuf;
      noiseSrc.loop = true;
      const noiseFilter = ctx.createBiquadFilter();
      noiseFilter.type = 'lowpass';
      noiseFilter.frequency.setValueAtTime(420, now);
      const subOsc = ctx.createOscillator();
      subOsc.type = 'sawtooth';
      subOsc.frequency.setValueAtTime(88, now);
      const subFilter = ctx.createBiquadFilter();
      subFilter.type = 'lowpass';
      subFilter.frequency.setValueAtTime(280, now);

      noiseSrc.connect(noiseFilter);
      noiseFilter.connect(masterGain);
      subOsc.connect(subFilter);
      subFilter.connect(masterGain);

      noiseSrc.start(now);
      subOsc.start(now);
      masterGain.gain.setTargetAtTime(0.14, now, 0.1);

      handle.noiseSrc = noiseSrc;
      handle.noiseFilter = noiseFilter;
      handle.primaryOsc = subOsc;
    } else if (gameId === 'footballx' || gameId === 'cricketx' || gameId === 'pepeta') {
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = noiseBuf;
      noiseSrc.loop = true;
      const noiseFilter = ctx.createBiquadFilter();
      noiseFilter.type = 'bandpass';
      noiseFilter.frequency.setValueAtTime(680, now);
      noiseFilter.Q.value = 0.7;

      noiseSrc.connect(noiseFilter);
      noiseFilter.connect(masterGain);

      noiseSrc.start(now);
      masterGain.gain.setTargetAtTime(0.11, now, 0.15);

      handle.noiseSrc = noiseSrc;
      handle.noiseFilter = noiseFilter;
    } else {
      // Authentic Spribe Aviator / Aviatrix / Aero / Aviarush propeller hum + rising tension tone
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = noiseBuf;
      noiseSrc.loop = true;

      const noiseFilter = ctx.createBiquadFilter();
      noiseFilter.type = 'bandpass';
      noiseFilter.frequency.setValueAtTime(340, now);
      noiseFilter.Q.value = 1.25;

      const propOsc = ctx.createOscillator();
      propOsc.type = 'triangle';
      propOsc.frequency.setValueAtTime(gameId === 'aero' ? 130 : gameId === 'aviarush' ? 165 : 148, now);

      const propLfo = ctx.createOscillator();
      propLfo.type = 'sine';
      propLfo.frequency.setValueAtTime(gameId === 'aero' ? 13 : 16, now);
      const lfoGain = ctx.createGain();
      lfoGain.gain.setValueAtTime(0.12, now);

      const propGain = ctx.createGain();
      propGain.gain.setValueAtTime(0.38, now);
      propLfo.connect(lfoGain);
      lfoGain.connect(propGain.gain);

      noiseSrc.connect(noiseFilter);
      noiseFilter.connect(masterGain);
      propOsc.connect(propGain);
      propGain.connect(masterGain);

      noiseSrc.start(now);
      propOsc.start(now);
      propLfo.start(now);
      masterGain.gain.setTargetAtTime(0.135, now, 0.12);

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
    loop.noiseFilter?.frequency.setTargetAtTime(340 + tension * 260, now, 0.1);
    loop.primaryOsc?.frequency.setTargetAtTime(185 + tension * 155 + ultraTension * 80, now, 0.1);
  } else if (gameId === 'jetx' || gameId === 'jetx3' || gameId === 'avionix-1') {
    loop.noiseFilter?.frequency.setTargetAtTime(480 + tension * 1050 + ultraTension * 420, now, 0.1);
    loop.primaryOsc?.frequency.setTargetAtTime(145 + tension * 220 + ultraTension * 120, now, 0.1);
  } else if (gameId === 'spaceman') {
    loop.primaryOsc?.frequency.setTargetAtTime(220 + tension * 210 + ultraTension * 110, now, 0.12);
    loop.secondaryOsc?.frequency.setTargetAtTime(329.63 + tension * 310 + ultraTension * 150, now, 0.12);
    loop.noiseFilter?.frequency.setTargetAtTime(780 + tension * 950, now, 0.12);
  } else if (gameId === 'balloon') {
    loop.noiseFilter?.frequency.setTargetAtTime(360 + tension * 380, now, 0.14);
  } else if (gameId === 'bazooka') {
    loop.noiseFilter?.frequency.setTargetAtTime(420 + tension * 620, now, 0.1);
    loop.primaryOsc?.frequency.setTargetAtTime(88 + tension * 125, now, 0.1);
  } else if (gameId === 'footballx' || gameId === 'cricketx' || gameId === 'pepeta') {
    loop.noiseFilter?.frequency.setTargetAtTime(680 + tension * 760, now, 0.15);
    loop.masterGain.gain.setTargetAtTime(0.11 + tension * 0.08, now, 0.15);
  } else {
    // Aviator / Aviatrix / Aero / Aviarush smooth rising flight hum
    loop.noiseFilter?.frequency.setTargetAtTime(340 + tension * 580 + ultraTension * 240, now, 0.1);
    const baseHz = gameId === 'aero' ? 130 : gameId === 'aviarush' ? 165 : 148;
    loop.primaryOsc?.frequency.setTargetAtTime(baseHz + tension * 185 + ultraTension * 90, now, 0.1);
    loop.lfoOsc?.frequency.setTargetAtTime((gameId === 'aero' ? 13 : 16) + tension * 8, now, 0.12);
  }
}

export function stopCrashMusic(): void {
  if (musicTimer !== null && typeof window !== 'undefined') {
    window.clearInterval(musicTimer);
    musicTimer = null;
  }
  activeMusicGameId = null;
  activeMusicTick = null;
  stopCrashFlightLoop();
}

export function startCrashMusic(gameId: string): void {
  if (typeof window === 'undefined') return;
  if (!musicEnabled || isCasinoMuted()) {
    stopCrashMusic();
    return;
  }
  if (activeMusicGameId === gameId && musicTimer !== null) {
    // Already started for this game; make sure AudioContext is awake
    unlockCrashAudio();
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
    const chord = profile.chords[barIdx];

    if (beat === 0) {
      // Smooth warm electric-piano / synth chord pad
      chord.forEach((freq) => {
        playWarmVoice(
          ctx,
          freq,
          durSec * 1.45,
          'triangle',
          profile.padGain / chord.length,
          profile.filterHz,
          0.08
        );
      });
      // Deep warm bass root + subtle octave harmonic so mobile speakers hear it clearly
      playWarmVoice(
        ctx,
        profile.bass[barIdx],
        durSec * 1.15,
        'sine',
        profile.bassGain,
        540,
        0.03
      );
      playWarmVoice(
        ctx,
        profile.bass[barIdx] * 2,
        durSec * 0.9,
        'triangle',
        profile.bassGain * 0.35,
        680,
        0.03
      );
      // Warm soft kick pulse
      playWarmVoice(ctx, 118, 0.14, 'sine', 0.14, 280, 0.004, 0, 48);
    } else if (beat === 2) {
      // Gentle groove pulse tailored to game character
      if (profile.pulseStyle === 'house' || profile.pulseStyle === 'rotor') {
        playWarmVoice(ctx, profile.pulseStyle === 'rotor' ? 105 : 122, 0.15, 'sine', 0.15, 320, 0.005, 0, 48);
        playWarmVoice(ctx, chord[beat % chord.length], 0.25, 'triangle', 0.055, 1350, 0.02);
      } else if (profile.pulseStyle === 'lounge') {
        // Authentic Aviator lounge groove: warm bass bounce + delicate Rhodes top bell + soft pulse
        playWarmVoice(ctx, profile.bass[barIdx] * 1.5, 0.36, 'sine', 0.095, 560, 0.02);
        playWarmVoice(ctx, chord[chord.length - 1] * 2, 0.38, 'sine', 0.05, 1900, 0.02);
        playWarmVoice(ctx, 108, 0.12, 'sine', 0.11, 260, 0.004, 0, 46);
      } else if (profile.pulseStyle === 'chill') {
        playWarmVoice(ctx, chord[chord.length - 1], 0.48, 'sine', 0.065, 1400, 0.04);
      } else if (profile.pulseStyle === 'retro') {
        playWarmVoice(ctx, profile.bass[barIdx] * 2, 0.26, 'triangle', 0.075, 920, 0.02);
      } else {
        playFilteredSweep(ctx, 0.09, 0.065, 2400, 1500);
        playWarmVoice(ctx, chord[1], 0.24, 'triangle', 0.055, 1300, 0.02);
      }
    } else {
      // Audible off-beat brushed hat & delicate chord sparkle
      if (profile.pulseStyle === 'lounge' || profile.pulseStyle === 'tactical' || profile.pulseStyle === 'rotor') {
        playFilteredSweep(ctx, 0.055, profile.pulseStyle === 'lounge' ? 0.045 : 0.055, 3400, 2200);
        if (beat === 3) {
          playWarmVoice(ctx, chord[1] * 2, 0.24, 'sine', 0.032, 1800, 0.015);
        }
      } else {
        playWarmVoice(ctx, chord[beat % chord.length], 0.2, 'triangle', 0.05, 1250, 0.01);
        playFilteredSweep(ctx, 0.05, 0.04, 3200, 2000);
      }
    }
  };

  activeMusicTick = tick;
  tick();
  musicTimer = window.setInterval(tick, Math.round(profile.stepMs / 2));
}

export function playCrashLaunch(gameId: string): void {
  const ctx = ensureCrashCtx(false);
  if (!ctx) return;

  const trigger = () => {
    switch (gameId) {
      case 'aviator':
      case 'aviatrix':
      case 'aviarush':
      case 'aero':
        // Authentic Spribe Aviator propeller/turbine wind-up takeoff
        playFilteredSweep(ctx, 0.52, 0.22, 210, 1080);
        playWarmVoice(ctx, 175, 0.46, 'sine', 0.16, 900, 0.025, 0, 390);
        playWarmVoice(ctx, 350, 0.3, 'triangle', 0.09, 1300, 0.03, 0.06, 560);
        break;
      case 'jetx':
      case 'jetx3':
      case 'avionix-1':
        playFilteredSweep(ctx, 0.46, 0.24, 280, 1650);
        playWarmVoice(ctx, 155, 0.4, 'triangle', 0.15, 1050, 0.02, 0, 460);
        break;
      case 'spaceman':
        playWarmVoice(ctx, 260, 0.48, 'sine', 0.16, 1300, 0.03, 0, 820);
        playWarmVoice(ctx, 390, 0.4, 'triangle', 0.11, 1500, 0.04, 0.05, 1020);
        break;
      case 'footballx':
        playWarmVoice(ctx, 155, 0.16, 'sine', 0.22, 520, 0.004, 0, 56);
        playFilteredSweep(ctx, 0.26, 0.15, 650, 1500, 0.04);
        break;
      case 'balloon':
        playFilteredSweep(ctx, 0.28, 0.16, 580, 1600);
        playWarmVoice(ctx, 280, 0.28, 'sine', 0.14, 1100, 0.025, 0, 480);
        break;
      case 'helicopterx':
        playFilteredSweep(ctx, 0.11, 0.2, 180, 420, 0);
        playFilteredSweep(ctx, 0.1, 0.21, 190, 450, 0.1);
        playFilteredSweep(ctx, 0.09, 0.22, 200, 480, 0.19);
        playFilteredSweep(ctx, 0.08, 0.23, 220, 520, 0.27);
        playWarmVoice(ctx, 155, 0.36, 'sine', 0.13, 680, 0.03, 0, 290);
        break;
      case 'cricketx':
        playFilteredSweep(ctx, 0.09, 0.22, 1400, 2600);
        playWarmVoice(ctx, 540, 0.11, 'triangle', 0.16, 1400, 0.005, 0, 240);
        break;
      case 'bazooka':
        playFilteredSweep(ctx, 0.4, 0.24, 200, 820);
        playWarmVoice(ctx, 105, 0.34, 'sawtooth', 0.14, 520, 0.01, 0, 230);
        break;
      default:
        playFilteredSweep(ctx, 0.36, 0.18, 260, 960);
        break;
    }
  };

  if (ctx.state === 'suspended') {
    void ctx.resume().then(trigger).catch(() => {});
  } else {
    trigger();
  }
}

export function playCrashCashout(gameId: string, bigWin = false): void {
  const ctx = ensureCrashCtx(false);
  if (!ctx) return;

  const trigger = () => {
    if (gameId === 'aviator' || gameId === 'aviatrix' || gameId === 'aero' || gameId === 'aviarush') {
      playWarmVoice(ctx, 1046.5, 0.2, 'sine', 0.22, 3200, 0.005, 0);
      playWarmVoice(ctx, 1318.51, 0.28, 'sine', 0.24, 3600, 0.005, 0.07);
      if (bigWin) {
        playWarmVoice(ctx, 1567.98, 0.36, 'sine', 0.26, 4000, 0.005, 0.14);
      }
      return;
    }

    if (gameId === 'helicopterx') {
      playWarmVoice(ctx, 783.99, 0.16, 'triangle', 0.2, 2400, 0.006, 0);
      playWarmVoice(ctx, 1174.66, 0.26, 'sine', 0.24, 3200, 0.006, 0.07);
      return;
    }

    playWarmVoice(ctx, 587.33, 0.16, 'triangle', 0.2, 2400, 0.008, 0);
    playWarmVoice(ctx, 783.99, 0.18, 'triangle', 0.22, 2800, 0.008, 0.07);
    playWarmVoice(ctx, 1046.5, 0.26, 'sine', 0.24, 3400, 0.008, 0.14);
  };

  if (ctx.state === 'suspended') {
    void ctx.resume().then(trigger).catch(() => {});
  } else {
    trigger();
  }
}

export function playCrashBoom(gameId: string): void {
  stopCrashFlightLoop();
  const ctx = ensureCrashCtx(false);
  if (!ctx) return;

  const trigger = () => {
    switch (gameId) {
      case 'aviator':
      case 'aviatrix':
      case 'aviarush':
      case 'aero':
        // Authentic Spribe Aviator Doppler "flew away" whoosh
        playFilteredSweep(ctx, 0.48, 0.24, 1280, 210);
        playWarmVoice(ctx, 290, 0.4, 'sine', 0.18, 720, 0.01, 0, 72);
        break;
      case 'helicopterx':
        playFilteredSweep(ctx, 0.16, 0.22, 380, 170, 0);
        playFilteredSweep(ctx, 0.22, 0.18, 300, 120, 0.16);
        playWarmVoice(ctx, 250, 0.4, 'sine', 0.17, 560, 0.01, 0, 60);
        break;
      case 'footballx':
        playWarmVoice(ctx, 2650, 0.14, 'sine', 0.16, 3600, 0.01, 0);
        playWarmVoice(ctx, 2820, 0.2, 'sine', 0.16, 3600, 0.01, 0.1);
        break;
      case 'balloon':
        playFilteredSweep(ctx, 0.16, 0.28, 2800, 500);
        playWarmVoice(ctx, 220, 0.12, 'sine', 0.2, 620, 0.004, 0, 58);
        break;
      case 'cricketx':
        playFilteredSweep(ctx, 0.14, 0.24, 1800, 750);
        playWarmVoice(ctx, 360, 0.14, 'triangle', 0.17, 1200, 0.005, 0.03, 150);
        break;
      case 'spaceman':
        playWarmVoice(ctx, 740, 0.4, 'sine', 0.18, 1500, 0.01, 0, 140);
        break;
      case 'bazooka':
      case 'jetx':
      case 'jetx3':
      case 'avionix-1':
        playFilteredSweep(ctx, 0.46, 0.28, 720, 130);
        playWarmVoice(ctx, 140, 0.4, 'triangle', 0.22, 480, 0.006, 0, 38);
        break;
      default:
        playFilteredSweep(ctx, 0.34, 0.2, 820, 220);
        playWarmVoice(ctx, 210, 0.3, 'sine', 0.16, 560, 0.01, 0, 62);
        break;
    }
  };

  if (ctx.state === 'suspended') {
    void ctx.resume().then(trigger).catch(() => {});
  } else {
    trigger();
  }
}
