/* SwariBet Firebase Cloud Messaging HTTP v1 Service Worker
 * Registered at /firebase-messaging-sw.js (scope: /firebase-cloud-messaging-push-scope)
 * so it coexists cleanly with VitePWA's offline caching service worker (/sw.js).
 * Contains only PUBLIC Firebase web app configuration (never private keys or server tokens).
 */
importScripts('https://www.gstatic.com/firebasejs/11.10.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/11.10.0/firebase-messaging-compat.js');

const DEFAULT_ORIGIN = 'https://swaribet.shop';
const FALLBACK_ICON = '/api/app-icon.png?size=192';
const FALLBACK_BADGE = '/api/app-badge.png?size=96';

firebase.initializeApp({
  apiKey: 'AIzaSyBhOXenoboPgr6TlEAadTVDh_uAdeI_AVA',
  authDomain: 'swaribet.firebaseapp.com',
  projectId: 'swaribet',
  storageBucket: 'swaribet.firebasestorage.app',
  messagingSenderId: '628983004230',
  appId: '1:628983004230:web:5a6af58d454404eeb19e47',
});

const messaging = firebase.messaging();

function sanitizeTargetUrl(rawUrl) {
  const value = String(rawUrl || '/').trim();
  if (!value) return '/';
  // Allow safe relative paths
  if (value.startsWith('/') && !value.startsWith('//')) {
    return value;
  }
  try {
    const parsed = new URL(value);
    const allowedOrigins = [self.location.origin, DEFAULT_ORIGIN, 'https://www.swaribet.shop'];
    if (allowedOrigins.includes(parsed.origin)) {
      return parsed.href;
    }
  } catch {
    // Fallback below
  }
  return '/';
}

function sanitizeImageUrl(rawUrl) {
  const value = String(rawUrl || '').trim();
  if (!value) return FALLBACK_ICON;
  if (value.startsWith('/') && !value.startsWith('//')) return value;
  try {
    const parsed = new URL(value);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
  } catch {
    // Fallback below
  }
  return FALLBACK_ICON;
}

messaging.onBackgroundMessage((payload) => {
  const notif = (payload && payload.notification) || {};
  const data = (payload && payload.data) || {};

  const title = String(notif.title || data.title || 'SwariBet').slice(0, 90);
  const body = String(notif.body || data.body || 'You have a new update on SwariBet.').slice(0, 260);
  const rawIcon = notif.icon || data.icon || FALLBACK_ICON;
  const icon = new URL(sanitizeImageUrl(rawIcon), self.location.origin).href;
  const rawBadge = notif.badge || data.badge || FALLBACK_BADGE;
  const badge = new URL(sanitizeImageUrl(rawBadge), self.location.origin).href;
  const targetUrl = sanitizeTargetUrl(
    data.url || (payload && payload.fcmOptions && payload.fcmOptions.link) || '/'
  );
  const category = String(data.category || 'announcements');
  const tag = String(data.tag || data.eventId || `swaribet-${category}`);

  const notificationOptions = {
    body,
    icon,
    badge,
    tag,
    timestamp: Date.now(),
    renotify: true,
    requireInteraction: true,
    silent: false,
    vibrate: [300, 120, 300, 120, 450],
    data: {
      url: targetUrl,
      eventId: String(data.eventId || ''),
      category,
    },
  };

  if (notif.image || data.image) {
    notificationOptions.image = new URL(
      sanitizeImageUrl(notif.image || data.image),
      self.location.origin
    ).href;
  }

  return self.registration.showNotification(title, notificationOptions);
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = (event.notification && event.notification.data) || {};
  const rawTarget = data.url || '/';
  const safeTarget = sanitizeTargetUrl(rawTarget);

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientsList) => {
      const targetAbsolute = new URL(safeTarget, self.location.origin).href;
      for (const client of clientsList) {
        try {
          if (client.url && new URL(client.url).origin === self.location.origin && 'focus' in client) {
            client.focus();
            if ('navigate' in client) {
              return client.navigate(targetAbsolute).catch(() => client);
            }
            return client;
          }
        } catch {
          // Continue checking remaining clients
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetAbsolute);
      }
      return undefined;
    })
  );
});
