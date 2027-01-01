// يخلي البرنامج نفسه يفتح بدون إنترنت. غيّر الرقم مع كل تحديث.
const V = 'watar-29';
const SHELL = ['./', 'index.html', 'style.css', 'app.js', 'db.js', 'tags.js', 'sources.js', 'sync.js', 'link.js', 'tube.js', 'fx.js', 'lyrics.js', 'videos.json', 'artists.json', 'free.json', 'live.json', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => Promise.all(SHELL.map(async u => { const r = await fetch(u + '?v=' + V, { cache: 'reload' }); if (!r.ok) throw new Error(u); await c.put(u, r); }))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('watar-') && x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.open(V).then(async c => (await c.match(e.request, { ignoreSearch: true })) || fetch(e.request).then(r => { if (r.ok && u.pathname.endsWith('/songs.json')) c.put(e.request, r.clone()); return r; })));
});
