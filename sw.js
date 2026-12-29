const CACHE = 'pdf-birlestir-1';
const DOSYALAR = ['./', 'style.css?v=1', 'app.js?v=1', 'worker.js?v=1', 'merge.js', 'pdf-lib.min.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', (e) => e.waitUntil(
  caches.open(CACHE).then((c) => c.addAll(DOSYALAR.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith('pdf-birlestir-') && x !== CACHE).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method === 'POST' && u.pathname.endsWith('/paylas')) return e.respondWith(al(e.request));
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const r = e.request.mode === 'navigate' ? await c.match('./') : await c.match(e.request);
    return r || fetch(e.request);
  })());
});
async function al(istek) {
  const c = await caches.open('paylasilan');
  const f = (await istek.formData()).getAll('pdf').filter((x) => x instanceof File);
  let i = 0;
  for (const x of f) await c.put(`paylasilan/${Date.now()}-${String(i++).padStart(4, '0')}`, new Response(x, { headers: { 'X-Ad': encodeURIComponent(x.name || 'belge.pdf') } }));
  return Response.redirect('./', 303);
}
