/* Offline support: serve fresh data when connected, fall back to last cached snapshot. */
const CACHE_NAME='mamba-metrics-20261228-accent-search-v1';
const CORE=['./','./index.html','./style.css','./app.js?v=20261228-accent-search-v1','./league.js','./data.js','./data.js?v=20261218-injury-v1','./manifest.webmanifest','./icon.svg'];
self.addEventListener('install',event=>{event.waitUntil(caches.open(CACHE_NAME).then(cache=>cache.addAll(CORE)).then(()=>self.skipWaiting()));});
self.addEventListener('activate',event=>{event.waitUntil(Promise.all([caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE_NAME).map(k=>caches.delete(k)))),self.clients.claim()]));});
self.addEventListener('fetch',event=>{
 const req=event.request;if(req.method!=='GET')return;
 const url=new URL(req.url);if(url.origin!==self.location.origin)return;
 event.respondWith(fetch(req,{cache:'no-store'}).then(response=>{if(response.ok){const clone=response.clone();caches.open(CACHE_NAME).then(cache=>cache.put(req,clone)).catch(()=>{});}return response;}).catch(async()=>await caches.match(req)||await caches.match('./index.html')||Response.error()));
});