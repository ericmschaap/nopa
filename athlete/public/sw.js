// The service worker: shows the training-day message (#40) and the
// evening reminder (#55), and opens the app when it is tapped.
self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (e) { data = { body: event.data && event.data.text() }; }
  event.waitUntil(self.registration.showNotification(data.title || 'Korda', {
    body: data.body || 'Messages are waiting for you.',
    icon: 'icon-192.png',
    tag: data.tag || 'training-day',
    data: { url: data.url || self.registration.scope },
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || self.registration.scope;
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((all) => {
    // An open app has to go to the address too, or it would never learn what was tapped.
    const open = all.find((c) => c.url.startsWith(self.registration.scope) && 'navigate' in c);
    if (!open) return self.clients.openWindow(url);
    return open.focus().then((c) => c.navigate(url)).catch(() => self.clients.openWindow(url));
  }));
});
