/* Amor Palomero - Service Worker PWA */
'use strict';

const CACHE_NAME = 'amor-palomero-shell-v3';
const SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './icon-192-maskable.png',
  './icon-512-maskable.png'
];
const XLSX_URL = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';

function isFirebase(url) {
  const host = url.hostname.toLowerCase();
  return host === 'firebaseio.com' ||
         host.endsWith('.firebaseio.com') ||
         host.endsWith('.firebasedatabase.app');
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // Cachea el documento principal y el manifiesto como recursos esenciales.
    await cache.add('./index.html');
    await cache.add('./manifest.webmanifest');
    // Los iconos pueden faltar temporalmente en repositorios antiguos; no deben
    // impedir la instalación del worker, aunque el paquete final ya los incluye.
    await Promise.all(SHELL.filter(p => p !== './index.html' && p !== './manifest.webmanifest')
      .map(p => cache.add(p).catch(() => undefined)));
    // La biblioteca de hojas de cálculo se guarda para el uso offline posterior.
    try {
      const response = await fetch(XLSX_URL, { mode: 'cors', cache: 'no-cache' });
      if (response.ok) await cache.put(XLSX_URL, response);
    } catch (_) {}
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter(key => key.startsWith('amor-palomero-shell-') && key !== CACHE_NAME)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // No interceptar ni almacenar peticiones a Firebase: las ventas usan su cola local.
  if (isFirebase(url)) return;

  // XLSX: cache-first después de la primera carga online.
  if (url.href === XLSX_URL) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const saved = await cache.match(XLSX_URL);
      if (saved) return saved;
      try {
        const response = await fetch(request);
        if (response.ok) await cache.put(XLSX_URL, response.clone());
        return response;
      } catch (_) {
        return new Response('La biblioteca XLSX aún no se ha guardado para uso sin conexión.', {
          status: 503,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' }
        });
      }
    })());
    return;
  }

  // No intervenir en recursos de otros dominios.
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const response = await fetch(request);
        if (response && response.ok) {
          await cache.put('./index.html', response.clone());
        }
        return response;
      } catch (_) {
        return (await cache.match(request)) ||
               (await cache.match('./index.html')) ||
               new Response('Abre Amor Palomero una vez con internet para preparar el modo sin conexión.', {
                 status: 503,
                 headers: { 'Content-Type': 'text/plain; charset=utf-8' }
               });
      }
    })());
    return;
  }

  // Recursos locales: cache-first y guarda en caché las nuevas respuestas válidas.
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);
    if (cached) return cached;
    try {
      const response = await fetch(request);
      if (response && response.ok) await cache.put(request, response.clone());
      return response;
    } catch (_) {
      return new Response('', { status: 504, statusText: 'Offline' });
    }
  })());
});
