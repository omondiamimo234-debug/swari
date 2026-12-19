import type { User } from 'firebase/auth';
import {
  deleteToken,
  getMessaging,
  getToken,
  isSupported,
  onMessage,
  type Messaging,
  type MessagePayload,
} from 'firebase/messaging';
import { authApp } from '../firebase';

export type PushCategory = 'welcome' | 'deposits' | 'bets' | 'account' | 'announcements';

export type PushPreferences = Record<PushCategory, boolean>;

export interface PushPublicConfig {
  ok: boolean;
  vapidPublicKey: string;
  vapidConfigured: boolean;
  senderId: string;
  projectId: string;
  domain: string;
  categories: PushPreferences;
}

export interface MyPushDevice {
  tokenHash: string;
  tokenSuffix: string;
  platform: string;
  deviceLabel: string;
  enabled: boolean;
  preferences: PushPreferences;
  updatedAtIso: string;
  lastSeenIso: string;
}

export const DEFAULT_PUSH_PREFERENCES: PushPreferences = {
  welcome: true,
  deposits: true,
  bets: true,
  account: true,
  announcements: true,
};

const FCM_SW_URL = '/firebase-messaging-sw.js';
const FCM_SW_SCOPE = '/firebase-cloud-messaging-push-scope';
const LOCAL_TOKEN_KEY = 'swaribet_fcm_token_v1';
const LOCAL_HASH_KEY = 'swaribet_fcm_hash_v1';
const LOCAL_DENIED_NOTE_KEY = 'swaribet_fcm_denied_ack_v1';

let cachedMessaging: Messaging | null = null;

async function getMessagingInstance(): Promise<Messaging | null> {
  if (typeof window === 'undefined') return null;
  try {
    const supported = await isSupported();
    if (!supported) return null;
    if (!cachedMessaging) {
      cachedMessaging = getMessaging(authApp);
    }
    return cachedMessaging;
  } catch {
    return null;
  }
}

export function getBrowserNotificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

export function hasUserAcknowledgedDenied(): boolean {
  try {
    return localStorage.getItem(LOCAL_DENIED_NOTE_KEY) === '1';
  } catch {
    return false;
  }
}

export function getSavedLocalFcmHash(): string {
  try {
    return localStorage.getItem(LOCAL_HASH_KEY) || '';
  } catch {
    return '';
  }
}

function getSavedLocalFcmToken(): string {
  try {
    return localStorage.getItem(LOCAL_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

function setSavedLocalFcm(token: string, tokenHash: string): void {
  try {
    if (token) localStorage.setItem(LOCAL_TOKEN_KEY, token);
    else localStorage.removeItem(LOCAL_TOKEN_KEY);
    if (tokenHash) localStorage.setItem(LOCAL_HASH_KEY, tokenHash);
    else localStorage.removeItem(LOCAL_HASH_KEY);
  } catch {
    // Ignore storage quota/privacy mode errors
  }
}

function detectDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Web Browser';
  const ua = navigator.userAgent || '';
  const browser = ua.includes('Edg/')
    ? 'Edge'
    : ua.includes('OPR/') || ua.includes('Opera')
    ? 'Opera'
    : ua.includes('Firefox/')
    ? 'Firefox'
    : ua.includes('Chrome/')
    ? 'Chrome'
    : ua.includes('Safari/')
    ? 'Safari'
    : 'Browser';
  const os = /Android/i.test(ua)
    ? 'Android'
    : /iPhone|iPad|iPod/i.test(ua)
    ? 'iOS'
    : /Windows/i.test(ua)
    ? 'Windows'
    : /Macintosh|Mac OS/i.test(ua)
    ? 'macOS'
    : /Linux/i.test(ua)
    ? 'Linux'
    : 'Web';
  return `${browser} on ${os}`;
}

function normalizeClientVapidKey(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/^(?:firebase_)?(?:vite_)?vapid(?:_public)?_key\s*[:=]\s*/i, '')
    .replace(/^(?:web\s*push\s*)?(?:certificate\s*)?(?:key\s*pair|public\s*key)\s*[:=]\s*/i, '')
    .replace(/^["'`]+|["'`]+$/g, '')
    .replace(/\s+/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

export async function fetchPushPublicConfig(): Promise<PushPublicConfig> {
  const envVapid = normalizeClientVapidKey(
    String((import.meta as { env?: Record<string, string> }).env?.VITE_FIREBASE_VAPID_KEY || '')
  );
  try {
    const res = await fetch('/api/push/config', { cache: 'no-store' });
    if (res.ok) {
      const data = (await res.json()) as Partial<PushPublicConfig>;
      const resolvedKey = normalizeClientVapidKey(String(data.vapidPublicKey || envVapid || ''));
      return {
        ok: true,
        vapidPublicKey: resolvedKey,
        vapidConfigured: Boolean(resolvedKey),
        senderId: String(data.senderId || '628983004230'),
        projectId: String(data.projectId || 'swaribet'),
        domain: String(data.domain || 'https://swaribet.shop'),
        categories: {
          ...DEFAULT_PUSH_PREFERENCES,
          ...(data.categories || {}),
        },
      };
    }
  } catch {
    // Fallback below
  }
  return {
    ok: false,
    vapidPublicKey: envVapid,
    vapidConfigured: Boolean(envVapid),
    senderId: '628983004230',
    projectId: 'swaribet',
    domain: 'https://swaribet.shop',
    categories: { ...DEFAULT_PUSH_PREFERENCES },
  };
}

export async function registerFcmServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null;
  try {
    // Register under Firebase's dedicated scope so it never conflicts with VitePWA's /sw.js
    const registration = await navigator.serviceWorker.register(FCM_SW_URL, {
      scope: FCM_SW_SCOPE,
      updateViaCache: 'none',
    });
    return registration;
  } catch (err) {
    console.warn('FCM service worker registration failed:', err);
    return null;
  }
}

export async function enablePushNotifications(params: {
  user: User;
  preferences?: Partial<PushPreferences>;
}): Promise<{
  ok: boolean;
  reason?: 'unsupported' | 'denied' | 'dismissed' | 'missing_vapid' | 'sw_failed' | 'token_failed' | 'api_failed';
  message: string;
  tokenHash?: string;
  tokenSuffix?: string;
  welcomeTriggered?: boolean;
}> {
  const permBefore = getBrowserNotificationPermission();
  if (permBefore === 'unsupported') {
    return {
      ok: false,
      reason: 'unsupported',
      message: 'This browser does not support Web Push notifications.',
    };
  }
  // Never repeatedly prompt users who explicitly denied notifications
  if (permBefore === 'denied') {
    try {
      localStorage.setItem(LOCAL_DENIED_NOTE_KEY, '1');
    } catch {
      // Ignore
    }
    return {
      ok: false,
      reason: 'denied',
      message:
        'Notifications are blocked in your browser settings. To enable them later, click the lock icon in your address bar and allow Notifications.',
    };
  }

  const config = await fetchPushPublicConfig();
  if (!config.vapidPublicKey) {
    return {
      ok: false,
      reason: 'missing_vapid',
      message:
        'Web Push VAPID public key is not configured yet. Add it in Admin Studio → Notifications or set VITE_FIREBASE_VAPID_KEY.',
    };
  }

  const messaging = await getMessagingInstance();
  if (!messaging) {
    return {
      ok: false,
      reason: 'unsupported',
      message: 'Firebase Cloud Messaging is unavailable in this browser context (HTTPS or localhost required).',
    };
  }

  const permission =
    permBefore === 'granted' ? 'granted' : await Notification.requestPermission();
  if (permission === 'denied') {
    try {
      localStorage.setItem(LOCAL_DENIED_NOTE_KEY, '1');
    } catch {
      // Ignore
    }
    return {
      ok: false,
      reason: 'denied',
      message: 'Notifications were denied. We will not prompt you again.',
    };
  }
  if (permission !== 'granted') {
    return {
      ok: false,
      reason: 'dismissed',
      message: 'Notification permission prompt was dismissed.',
    };
  }

  const registration = await registerFcmServiceWorker();
  if (!registration) {
    return {
      ok: false,
      reason: 'sw_failed',
      message: 'Could not register the Firebase Messaging service worker (/firebase-messaging-sw.js).',
    };
  }

  let fcmToken = '';
  try {
    fcmToken = await getToken(messaging, {
      vapidKey: normalizeClientVapidKey(config.vapidPublicKey),
      serviceWorkerRegistration: registration,
    });
  } catch (err) {
    return {
      ok: false,
      reason: 'token_failed',
      message:
        err instanceof Error
          ? `Failed to obtain FCM token: ${err.message}`
          : 'Failed to obtain FCM registration token.',
    };
  }

  if (!fcmToken) {
    return {
      ok: false,
      reason: 'token_failed',
      message: 'No FCM registration token was returned by Firebase.',
    };
  }

  const idToken = await params.user.getIdToken();
  const res = await fetch('/api/push/register', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      token: fcmToken,
      deviceLabel: detectDeviceLabel(),
      preferences: params.preferences,
    }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    error?: string;
    tokenHash?: string;
    tokenSuffix?: string;
    welcomeTriggered?: boolean;
  };
  if (!res.ok || !data.ok) {
    return {
      ok: false,
      reason: 'api_failed',
      message: data.error || 'Could not save this device on the SwariBet push server.',
    };
  }

  setSavedLocalFcm(fcmToken, data.tokenHash || '');
  try {
    localStorage.removeItem(LOCAL_DENIED_NOTE_KEY);
  } catch {
    // Ignore
  }

  return {
    ok: true,
    message: `Notifications enabled on ${detectDeviceLabel()}${data.tokenSuffix ? ` (${data.tokenSuffix})` : ''}.`,
    tokenHash: data.tokenHash,
    tokenSuffix: data.tokenSuffix,
    welcomeTriggered: data.welcomeTriggered,
  };
}

export async function unsubscribePushNotifications(
  user: User,
  tokenHashOverride?: string
): Promise<{ ok: boolean; message: string }> {
  const localToken = getSavedLocalFcmToken();
  const localHash = tokenHashOverride || getSavedLocalFcmHash();
  const isCurrentDevice = !tokenHashOverride || tokenHashOverride === getSavedLocalFcmHash();

  try {
    const idToken = await user.getIdToken();
    const res = await fetch('/api/push/unsubscribe', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        token: isCurrentDevice && localToken ? localToken : undefined,
        tokenHash: localHash || undefined,
      }),
    });
    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as { error?: string };
      return { ok: false, message: errData.error || 'Could not unsubscribe device.' };
    }
  } catch {
    return { ok: false, message: 'Network error while unsubscribing.' };
  }

  if (isCurrentDevice) {
    try {
      const messaging = await getMessagingInstance();
      if (messaging) {
        await deleteToken(messaging);
      }
    } catch {
      // Non-fatal if browser already cleared token
    }
    setSavedLocalFcm('', '');
  }

  return { ok: true, message: 'Device unsubscribed from SwariBet push notifications.' };
}

export async function fetchMyPushDevices(user: User): Promise<{
  ok: boolean;
  devices: MyPushDevice[];
  preferences: PushPreferences;
}> {
  try {
    const idToken = await user.getIdToken();
    const res = await fetch('/api/push/my-devices', {
      cache: 'no-store',
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (!res.ok) {
      return { ok: false, devices: [], preferences: { ...DEFAULT_PUSH_PREFERENCES } };
    }
    const data = (await res.json()) as {
      devices?: MyPushDevice[];
      preferences?: PushPreferences;
    };
    return {
      ok: true,
      devices: Array.isArray(data.devices) ? data.devices : [],
      preferences: { ...DEFAULT_PUSH_PREFERENCES, ...(data.preferences || {}) },
    };
  } catch {
    return { ok: false, devices: [], preferences: { ...DEFAULT_PUSH_PREFERENCES } };
  }
}

export async function updateMyPushPreferences(
  user: User,
  preferences: Partial<PushPreferences>,
  enabled?: boolean
): Promise<{ ok: boolean; preferences?: PushPreferences; error?: string }> {
  try {
    const idToken = await user.getIdToken();
    const res = await fetch('/api/push/preferences', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        tokenHash: getSavedLocalFcmHash() || undefined,
        preferences,
        enabled,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      preferences?: PushPreferences;
      error?: string;
    };
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || 'Could not update notification preferences.' };
    }
    return { ok: true, preferences: data.preferences };
  } catch {
    return { ok: false, error: 'Network error updating preferences.' };
  }
}

export async function sendSelfTestPush(user: User): Promise<{
  ok: boolean;
  message: string;
  sentCount?: number;
  failureCount?: number;
  status?: string;
}> {
  try {
    const idToken = await user.getIdToken();
    const res = await fetch('/api/push/test-self', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      error?: string;
      record?: {
        status?: string;
        sentCount?: number;
        failureCount?: number;
        note?: string;
      };
    };
    if (!res.ok || !data.ok) {
      return { ok: false, message: data.error || 'Test notification failed.' };
    }
    const sent = Number(data.record?.sentCount || 0);
    const failed = Number(data.record?.failureCount || 0);
    return {
      ok: sent > 0 && failed === 0,
      sentCount: sent,
      failureCount: failed,
      status: data.record?.status,
      message: data.record?.note || `Sent: ${sent}, Failed: ${failed}.`,
    };
  } catch {
    return { ok: false, message: 'Network error sending test push.' };
  }
}

export async function reportVerifiedBetStatusEvent(user: User, betId: string): Promise<void> {
  if (!betId) return;
  try {
    const idToken = await user.getIdToken();
    await fetch('/api/push/events/bet-status', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ betId }),
    });
  } catch {
    // Non-fatal
  }
}

export async function subscribeForegroundMessages(
  handler: (payload: MessagePayload) => void
): Promise<(() => void) | null> {
  const messaging = await getMessagingInstance();
  if (!messaging) return null;
  try {
    const unsubscribe = onMessage(messaging, handler);
    return unsubscribe;
  } catch {
    return null;
  }
}
