// وقت — offline cache. Bump VERSION when you change any file.
const VERSION = 'waqt-v7';
const SHELL = ['./', 'index.html', 'manifest.json', 'icon-180.png', 'icon-192.png', 'icon-512.png',
  'fonts/amiri-arabic-400.woff2', 'fonts/amiri-arabic-700.woff2', 'fonts/amiri-latin-400.woff2', 'fonts/amiri-latin-700.woff2', 'fonts/plex-arabic-300.woff2', 'fonts/plex-arabic-400.woff2', 'fonts/plex-arabic-600.woff2', 'fonts/plex-arabic-700.woff2', 'fonts/plex-latin-300.woff2', 'fonts/plex-latin-400.woff2', 'fonts/plex-latin-600.woff2', 'fonts/plex-latin-700.woff2'];

// Install: fetch every file fresh from the server (skip the browser's HTTP cache),
// so a new version never gets cached with old files.
self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION)
    .then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// The page itself: try the network first (up to 3 seconds) so updates show up right away,
// and fall back to the saved copy when offline.
function page(e) {
  return caches.open(VERSION).then(async cache => {
    const key = new URL(e.request.url); key.search = ''; key.hash = '';
    const saved = () => cache.match(key.href).then(r => r || cache.match('index.html'));
    try {
      let res = await Promise.race([
        fetch(e.request.url, { cache: 'no-cache' }),
        new Promise((_, no) => setTimeout(() => no(new Error('slow')), 3000)),
      ]);
      // Safari refuses a page answer that came through a redirect, so pass on a clean copy
      if (res && res.redirected) res = new Response(await res.blob(), { status: res.status, statusText: res.statusText, headers: res.headers });
      if (res && res.ok) { cache.put(key.href, res.clone()); return res; }
      return (await saved()) || res;
    } catch {
      return (await saved()) || Response.error();
    }
  });
}

// Everything else (fonts, icons): serve from the saved copy instantly, refresh it in the background.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  if (e.request.mode === 'navigate') { e.respondWith(page(e)); return; }
  e.respondWith(caches.open(VERSION).then(async cache => {
    const cached = await cache.match(e.request, { ignoreSearch: true });
    const network = fetch(e.request).then(res => {
      if (res && (res.ok || res.type === 'opaque')) cache.put(e.request, res.clone());
      return res;
    }).catch(() => cached);
    return cached || network;
  }));
});
