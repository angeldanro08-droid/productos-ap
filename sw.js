const CACHE_NAME='amor-palomero-pwa-v1';
const APP_FILES=['./','./index.html','./manifest.json','./icon.svg','./icon-192.png','./icon-512.png'];
const XLSX_CDN='https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
self.addEventListener('install',event=>{
 event.waitUntil((async()=>{
  const cache=await caches.open(CACHE_NAME);
  await cache.addAll(APP_FILES);
  try{await cache.add(XLSX_CDN);}catch(e){/* La venta offline no depende de XLSX. */}
  await self.skipWaiting();
 })());
});
self.addEventListener('activate',event=>{
 event.waitUntil((async()=>{
  const keys=await caches.keys();
  await Promise.all(keys.filter(k=>k.startsWith('amor-palomero-')&&k!==CACHE_NAME).map(k=>caches.delete(k)));
  await self.clients.claim();
 })());
});
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url);
 // Firebase nunca se guarda en caché: sus datos se sincronizan desde la cola local.
 if(url.hostname.endsWith('firebaseio.com')||url.hostname.endsWith('firebasedatabase.app'))return;
 if(event.request.method!=='GET')return;
 if(url.origin===self.location.origin){
  event.respondWith((async()=>{
   const cache=await caches.open(CACHE_NAME);
   const cached=await cache.match(event.request);
   if(cached)return cached;
   try{const response=await fetch(event.request);if(response&&response.ok)cache.put(event.request,response.clone());return response;}
   catch(e){return (await cache.match('./index.html'))||Response.error();}
  })());
 }else if(url.href===XLSX_CDN){
  event.respondWith((async()=>{const cache=await caches.open(CACHE_NAME);const cached=await cache.match(XLSX_CDN);if(cached)return cached;return fetch(event.request);})());
 }
});
