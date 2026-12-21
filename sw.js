const CACHE_NAME = 'amor-palomero-shell-v1';
const CORE_FILES = ['./', './index.html', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png'];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(CORE_FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // Firebase y servicios externos nunca se cachean.
  const scopePath = new URL(self.registration.scope).pathname;
  const isShell = url.pathname === scopePath || url.pathname === scopePath + 'index.html' ||
    url.pathname === scopePath + 'manifest.webmanifest' ||
    url.pathname === scopePath + 'icons/icon-192.png' ||
    url.pathname === scopePath + 'icons/icon-512.png';
  if (!isShell) return;
  if (request.mode === 'navigate' || url.pathname.endsWith('/index.html') || url.pathname === scopePath) {
    event.respondWith(fetch(request).then(response => {
      if (response && response.ok) caches.open(CACHE_NAME).then(cache => cache.put(request, response.clone()));
      return response;
    }).catch(() => caches.match(request).then(hit => hit || caches.match('./index.html'))));
  } else {
    event.respondWith(caches.match(request).then(hit => hit || fetch(request)));
  }
});
