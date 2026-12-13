/*
  ElitePlex service worker
  ------------------------
  Receives Web Push messages from /api/push/broadcast and shows them as
  system notifications. Tapping a notification focuses the site (or opens
  the release section) instead of opening a duplicate tab.
*/
const DEFAULT_URL = '/#timeline';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));

self.addEventListener('push', event => {
  let data = {};
  if (event.data) {
    try {
      data = event.data.json();
    } catch (error) {
      data = { body: event.data.text() };
    }
  }

  const title = data.title || 'ElitePlex update';
  const options = {
    body: data.body || 'A new ElitePlex update is available.',
    icon: data.icon || '/icon-192.png',
    badge: '/badge-72.png',
    tag: data.tag || 'eliteplex-update',
    renotify: true,
    data: { url: data.url || DEFAULT_URL }
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || DEFAULT_URL;
  const url = new URL(target, self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
      for (const client of list) {
        if (new URL(client.url).origin !== self.location.origin) continue;
        if ('navigate' in client) return client.navigate(url).then(page => (page || client).focus());
        return client.focus();
      }
      return self.clients.openWindow(url);
    })
  );
});
