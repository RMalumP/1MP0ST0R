// sw.js — Service worker: permite instalar el juego y usar el modo local sin conexión.
// Los archivos propios se piden primero a la red (así siempre ves la última versión) y, si no hay conexión, salen de la caché.
// Las miniaturas de Wikimedia y Openverse se guardan en su propia caché (las ya vistas salen al instante y sin conexión).
// Firebase, PeerJS, la API de Wikipedia y el Worker de Cloudflare no se tocan: van siempre directos a la red.
const CACHE = 'impostor-v2';
const IMG_CACHE = 'impostor-img-v1', IMG_MAX = 300;
const ESPERA_MS = 3000; // si la red tarda más y ya se tiene ESE archivo guardado, se usa el guardado (y la red lo actualiza por detrás)
const CORE = ['./', 'index.html', 'favicon.svg', 'manifest.webmanifest', 'fonts/bebas-neue.woff2', 'fonts/outfit.woff2', 'icons/icon-192.png', 'icons/icon-512.png'];

// Además de CORE se guardan los .css y .js que cita index.html, con su «?v=»: no hay que mantener la lista a mano.
async function instalar() {
  const c = await caches.open(CACHE), guarda = u => c.add(new Request(u, { cache: 'no-cache' })).catch(() => {});
  await Promise.all(CORE.map(guarda));
  const idx = await c.match('index.html'), html = idx ? await idx.text() : '';
  await Promise.all([...html.matchAll(/(?:src|href)="((?:js|css)\/[^"]+)"/g)].map(m => guarda(m[1])));
}
self.addEventListener('install', e => { e.waitUntil(instalar().then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('impostor-') && k !== CACHE && k !== IMG_CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// Guarda la respuesta y quita otras versiones («?v=») del mismo archivo.
async function guardar(req, res) {
  const c = await caches.open(CACHE), ruta = new URL(req.url).pathname;
  await c.put(req, res);
  for (const k of await c.keys()) if (k.url !== req.url && new URL(k.url).pathname === ruta) await c.delete(k);
}
async function propio(e) {
  const req = e.request, c = await caches.open(CACHE), exacto = await c.match(req);
  const red = fetch(req).then(res => { if (res && res.status === 200) e.waitUntil(guardar(req, res.clone()).catch(() => {})); return res; });
  e.waitUntil(red.catch(() => {}));
  try {
    if (!exacto) return await red;
    return await Promise.race([red, new Promise(ok => setTimeout(() => ok(exacto), ESPERA_MS))]);
  } catch (err) {
    return exacto || await c.match(req, { ignoreSearch: true }) || (req.mode === 'navigate' && await c.match('index.html')) || Response.error();
  }
}
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin) {
    e.respondWith(propio(e));
  } else if ((url.hostname === 'upload.wikimedia.org' || url.hostname === 'thumb.wikimedia.org' || url.hostname === 'api.openverse.org') && req.destination === 'image') {
    e.respondWith(caches.open(IMG_CACHE).then(c => c.match(req).then(hit => hit || fetch(req).then(res => {
      if (res && (res.ok || res.type === 'opaque')) c.put(req, res.clone()).then(() => c.keys()).then(ks => { if (ks.length > IMG_MAX) c.delete(ks[0]); }).catch(() => {});
      return res;
    }))));
  }
});
