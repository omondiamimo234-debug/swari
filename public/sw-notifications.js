/* SwariBet lockscreen notification handler imported into VitePWA Workbox SW */

self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { title: 'SwariBet', body: event.data ? event.data.text() : 'New SwariBet update' };
  }

  const title = String(payload.title || 'SwariBet').slice(0, 80);
  const body = String(payload.body || payload.message || 'Check out the latest update on SwariBet.').slice(0, 240);
  const url = String(payload.url || '/');
  const tag = String(payload.tag || 'swaribet-alert');
  const rawIcon = String(payload.icon || '').trim();
  const icon = rawIcon
    ? new URL(rawIcon, self.location.origin).href
    : new URL('/api/app-icon.png?size=192', self.location.origin).href;
  const rawBadge = String(payload.badge || '').trim();
  const badge = rawBadge
    ? new URL(rawBadge, self.location.origin).href
    : new URL('/api/app-badge.png?size=96', self.location.origin).href;

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon,
      badge,
      tag,
      timestamp: Date.now(),
      renotify: true,
      requireInteraction: true,
      silent: false,
      vibrate: [300, 120, 300, 120, 450],
      data: { url },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientsList) => {
      for (const client of clientsList) {
        if ('focus' in client) {
          client.focus();
          if ('navigate' in client && targetUrl) {
            try {
              const u = new URL(targetUrl, self.location.origin);
              if (u.origin === self.location.origin) {
                return client.navigate(u.href);
              }
            } catch {
              // Ignore invalid URL
            }
          }
          return client;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
