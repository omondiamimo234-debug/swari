// Synthesized Web Audio API sound effects for native SwariBet casino games

let audioCtx: AudioContext | null = null;
let muted = false;
let masterCompressor: DynamicsCompressorNode | null = null;
let unlockListenersBound = false;

function getOutNode(ctx: AudioContext): AudioNode {
  if (masterCompressor && masterCompressor.context === ctx) {
    return masterCompressor;
  }
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.knee.value = 12;
  comp.ratio.value = 4;
  comp.attack.value = 0.004;
  comp.release.value = 0.12;
  comp.connect(ctx.destination);
  masterCompressor = comp;
  return comp;
}

function bindGestureUnlock(): void {
  if (unlockListenersBound || typeof window === 'undefined') return;
  unlockListenersBound = true;
  const onGesture = () => {
    if (audioCtx && audioCtx.state === 'suspended') {
      void audioCtx.resume().catch(() => {});
    }
  };
  window.addEventListener('pointerdown', onGesture, { capture: true, passive: true });
  window.addEventListener('touchstart', onGesture, { capture: true, passive: true });
  window.addEventListener('keydown', onGesture, { capture: true, passive: true });
}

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
    bindGestureUnlock();
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function unlockCasinoAudio(): void {
  const ctx = getCtx();
  if (ctx && ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }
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
  volume = 0.16,
  delay = 0,
  endFreq?: number
) {
  const ctx = getCtx();
  if (!ctx) return;

  const schedule = () => {
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(25, freq), now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(getOutNode(ctx));
    osc.start(now);
    osc.stop(now + duration + 0.03);
  };

  if (ctx.state === 'suspended') {
    void ctx.resume().then(schedule).catch(() => {});
  } else {
    schedule();
  }
}

export const casinoAudio = {
  click() {
    playTone(540, 0.06, 'triangle', 0.14, 0, 320);
  },
  chip() {
    playTone(1350, 0.055, 'sine', 0.15, 0, 980);
  },
  spinTick() {
    playTone(420, 0.04, 'triangle', 0.1, 0, 280);
  },
  reelStop(colIndex = 0) {
    playTone(190 + colIndex * 28, 0.09, 'triangle', 0.14, 0, 120);
  },
  cardFlip() {
    playTone(620, 0.065, 'triangle', 0.12, 0, 410);
  },
  gemSafe(step = 0) {
    const base = 520 + Math.min(step, 12) * 45;
    playTone(base, 0.12, 'sine', 0.18, 0, base * 1.18);
  },
  pegBounce() {
    playTone(760 + Math.random() * 140, 0.035, 'sine', 0.09, 0, 520);
  },
  win(big = false) {
    playTone(523.25, 0.14, 'triangle', 0.18, 0);
    playTone(659.25, 0.14, 'triangle', 0.18, 0.08);
    playTone(783.99, 0.18, 'triangle', 0.2, 0.16);
    if (big) {
      playTone(1046.5, 0.3, 'sine', 0.22, 0.24);
    }
  },
  crash() {
    playTone(210, 0.34, 'sawtooth', 0.2, 0, 54);
  },
  lose() {
    playTone(310, 0.16, 'triangle', 0.15, 0, 175);
  },
};
