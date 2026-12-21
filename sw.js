/* Amor Palomero - Service Worker PWA */
'use strict';

const CACHE_NAME = 'amor-palomero-shell-v1';
const SHELL_FILES = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png'
];
const XLSX_CDN = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // El documento y el manifiesto son esenciales; los iconos pueden variar de ubicación.
    await cache.add('./index.html');
    await cache.add('./manifest.webmanifest');
    await Promise.all(SHELL_FILES.filter(p => p !== './index.html' && p !== './manifest.webmanifest')
      .map(p => cache.add(p).catch(() => undefined)));
    // XLSX se precarga para que las funciones de exportación/importación disponibles
    // también puedan arrancar sin conexión después de una primera instalación online.
    try {
      const response = await fetch(XLSX_CDN, { mode: 'cors', cache: 'no-cache' });
      if (response.ok) await cache.put(XLSX_CDN, response);
    } catch (_) {
      // La instalación no debe fallar si el CDN no está disponible.
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith('amor-palomero-') && name !== CACHE_NAME)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Firebase nunca se guarda en caché: ventas/movimientos usan la cola local ap_ev/ap_pend.
  if (url.hostname === 'firebaseio.com' || url.hostname.endsWith('.firebaseio.com')) return;

  // Dependencia externa usada por la app incrustada.
  if (url.href === XLSX_CDN) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const saved = await cache.match(request);
      if (saved) return saved;
      try {
        const fresh = await fetch(request);
        if (fresh.ok) await cache.put(request, fresh.clone());
        return fresh;
      } catch (error) {
        return new Response('La biblioteca XLSX no está disponible sin conexión.', {
          status: 503,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' }
        });
      }
    })());
    return;
  }

  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const fresh = await fetch(request);
        if (fresh.ok) await cache.put('./index.html', fresh.clone());
        return fresh;
      } catch (_) {
        return (await cache.match(request)) || (await cache.match('./index.html')) ||
          new Response('Amor Palomero no está disponible todavía. Abre la app una vez con internet.', {
            status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' }
          });
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);
    if (cached) return cached;
    try {
      const fresh = await fetch(request);
      if (fresh.ok) await cache.put(request, fresh.clone());
      return fresh;
    } catch (_) {
      return new Response('', { status: 504, statusText: 'Offline' });
    }
  })());
});
