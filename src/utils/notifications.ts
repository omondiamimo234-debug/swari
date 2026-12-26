// SwariBet notification sound (Web Audio chime) + Service Worker lockscreen notification helper

import { buildApiUrl } from './apiConfig';

const NOTIF_SOUND_PREF_KEY = 'swaribet_notif_sound_v1';

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

export function isNotificationSoundEnabled(): boolean {
  try {
    return localStorage.getItem(NOTIF_SOUND_PREF_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function setNotificationSoundEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(NOTIF_SOUND_PREF_KEY, enabled ? 'on' : 'off');
  } catch {
    // Ignore storage errors
  }
}

export function unlockNotificationAudio(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
  } catch {
    // Ignore
  }
}

export function playNotificationChime(variant: 'default' | 'deposit' | 'alert' = 'default'): void {
  if (!isNotificationSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const notes =
      variant === 'deposit'
        ? [523.25, 659.25, 783.99, 1046.5] // C5-E5-G5-C6 joyful deposit chime
        : variant === 'alert'
        ? [880, 698.46, 880] // crisp two-tone attention alert
        : [659.25, 880]; // clean E5-A5 chime

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = variant === 'alert' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.11);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.18, now + idx * 0.11 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.11 + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.11);
      osc.stop(now + idx * 0.11 + 0.3);
    });
  } catch {
    // Ignore audio errors on restricted devices
  }
}

export function getNotificationPermissionState(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestAppNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  unlockNotificationAudio();
  try {
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      playNotificationChime('default');
    }
    return perm;
  } catch {
    return Notification.permission;
  }
}

export async function showLockscreenNotification(opts: {
  title: string;
  body: string;
  url?: string;
  icon?: string;
  tag?: string;
  variant?: 'default' | 'deposit' | 'alert';
  playSound?: boolean;
  textOnly?: boolean;
}): Promise<boolean> {
  const {
    title,
    body,
    url = '/',
    icon,
    tag = `swaribet-${Date.now()}`,
    variant = 'default',
    playSound = true,
    textOnly = false,
  } = opts;

  if (playSound) {
    playNotificationChime(variant);
  }

  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate([300, 120, 300, 120, 450]);
    } catch {
      // Ignore vibration denial
    }
  }

  // Best-effort screen wake lock while the app tab is active (browsers do not allow waking a locked OS screen from JS)
  try {
    const wl = (navigator as unknown as { wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock;
    if (wl && document.visibilityState === 'visible') {
      void wl.request('screen').then((sentinel) => {
        window.setTimeout(() => void sentinel.release().catch(() => {}), 8000);
      }).catch(() => {});
    }
  } catch {
    // Ignore unsupported wake lock
  }

  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return false;
  }
  if (Notification.permission !== 'granted') {
    return false;
  }

  const resolvedIcon = (() => {
    const candidate = icon && icon.trim() ? icon.trim() : '';
    if (!candidate) {
      return buildApiUrl('/api/app-icon.png', { size: 192 });
    }
    try {
      return new URL(candidate, window.location.origin).href;
    } catch {
      return buildApiUrl('/api/app-icon.png', { size: 192 });
    }
  })();
  const resolvedBadge = buildApiUrl('/api/app-badge.png', { size: 96 });

  const notifOptions: NotificationOptions & {
    renotify?: boolean;
    vibrate?: number[];
    timestamp?: number;
  } = {
    body,
    tag,
    timestamp: Date.now(),
    renotify: true,
    requireInteraction: true,
    silent: false,
    vibrate: [300, 120, 300, 120, 450],
    ...(textOnly ? {} : { icon: resolvedIcon, badge: resolvedBadge }),
    data: { url, textOnly },
  };

  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      const activeReg =
        regs.find((r) => r.active && typeof r.showNotification === 'function') ||
        (await navigator.serviceWorker.getRegistration());
      if (activeReg && typeof activeReg.showNotification === 'function') {
        await activeReg.showNotification(title, notifOptions);
        return true;
      }
    }
  } catch {
    // Fall back to Notification constructor
  }

  try {
    const n = new Notification(title, notifOptions);
    n.onclick = () => {
      window.focus();
      if (url && url !== '/') {
        try {
          const target = new URL(url, window.location.origin);
          if (target.origin === window.location.origin) {
            window.location.assign(target.href);
          }
        } catch {
          // Ignore invalid URL
        }
      }
      n.close();
    };
    return true;
  } catch {
    return false;
  }
}
