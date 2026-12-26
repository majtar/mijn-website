/* Netwerk eerst, cache als er geen verbinding is. Boekingen en documenten van de server komen nooit in de cache. */
const CACHE='nassau-v11',CACHES='nassau-';
const SCHIL=['./','config.js','css/app.css','js/server.js','js/autopilot.js','js/jaarrekening.js','js/landing.js','js/app.js','manifest.webmanifest','icons/icon-192.png','vendor/jspdf.umd.min.js','vendor/pdf.min.js','vendor/pdf.worker.min.js','vendor/fonts/ibm-plex-sans-latin-400-normal.woff2','vendor/fonts/ibm-plex-sans-latin-600-normal.woff2'];
const URLS=new Set(SCHIL.map(p=>new URL(p,self.registration.scope).href));
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SCHIL)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(l=>Promise.all(l.filter(k=>k.startsWith(CACHES)&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url),url=(u.origin+u.pathname).replace(/\/index\.html$/,'/');
 if(e.request.method!=='GET'||!URLS.has(url))return;
 e.respondWith(fetch(e.request).then(r=>{if(r.ok){const k=r.clone();e.waitUntil(caches.open(CACHE).then(c=>c.put(url,k)))}return r}).catch(async()=>await caches.match(url)||Response.error()));
});
