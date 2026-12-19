// Synthesized Web Audio API sound effects for native SwariBet casino games

let audioCtx: AudioContext | null = null;
let muted = false;

function getCtx(): AudioContext | null {
  if (muted || typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function isCasinoMuted(): boolean {
  return muted;
}

export function setCasinoMuted(next: boolean): void {
  muted = next;
}

function playTone(
  freq: number,
  duration: number,
  type: OscillatorType = 'sine',
  volume = 0.08,
  delay = 0,
  endFreq?: number
) {
  const ctx = getCtx();
  if (!ctx) return;

  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
  }
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(volume, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export const casinoAudio = {
  click() {
    playTone(540, 0.05, 'triangle', 0.05, 0, 320);
  },
  chip() {
    playTone(1350, 0.045, 'sine', 0.05, 0, 980);
  },
  spinTick() {
    playTone(380, 0.035, 'triangle', 0.035, 0, 260);
  },
  reelStop(colIndex = 0) {
    playTone(180 + colIndex * 28, 0.08, 'square', 0.045, 0, 110);
  },
  cardFlip() {
    playTone(620, 0.06, 'triangle', 0.04, 0, 410);
  },
  gemSafe(step = 0) {
    const base = 520 + Math.min(step, 12) * 45;
    playTone(base, 0.11, 'sine', 0.07, 0, base * 1.18);
  },
  pegBounce() {
    playTone(760 + Math.random() * 140, 0.03, 'sine', 0.025, 0, 520);
  },
  win(big = false) {
    playTone(523.25, 0.12, 'triangle', 0.08, 0);
    playTone(659.25, 0.12, 'triangle', 0.08, 0.08);
    playTone(783.99, 0.16, 'triangle', 0.09, 0.16);
    if (big) {
      playTone(1046.5, 0.28, 'sine', 0.1, 0.24);
    }
  },
  crash() {
    playTone(190, 0.32, 'sawtooth', 0.08, 0, 52);
  },
  lose() {
    playTone(310, 0.14, 'triangle', 0.06, 0, 175);
  },
};
