// SwariBet notification sound (Web Audio chime) + Service Worker lockscreen notification helper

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
}): Promise<boolean> {
  const {
    title,
    body,
    url = '/',
    icon,
    tag = `swaribet-${Date.now()}`,
    variant = 'default',
    playSound = true,
  } = opts;

  if (playSound) {
    playNotificationChime(variant);
  }

  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(variant === 'deposit' ? [200, 80, 200, 80, 320] : [200, 100, 220]);
    } catch {
      // Ignore vibration denial
    }
  }

  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return false;
  }
  if (Notification.permission !== 'granted') {
    return false;
  }

  const resolvedIcon =
    icon && icon.trim()
      ? icon.trim()
      : `${window.location.origin}/api/app-icon.png?size=192`;
  const resolvedBadge = `${window.location.origin}/api/app-badge.png?size=96`;

  const notifOptions: NotificationOptions & {
    renotify?: boolean;
    vibrate?: number[];
  } = {
    body,
    tag,
    renotify: true,
    requireInteraction: true,
    silent: false,
    vibrate: [250, 100, 250, 100, 350],
    icon: resolvedIcon,
    badge: resolvedBadge,
    data: { url },
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, notifOptions);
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
