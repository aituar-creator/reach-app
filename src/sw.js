// Template: vite.config.ts fills in the version and the file list.
const CACHE = 'reach-__VERSION__';
const FILES = __FILES__;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});

// The app asks for this when nothing is being filled in, see version.ts.
self.addEventListener('message', (e) => {
  if (e.data === 'go') self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((ks) => Promise.all(ks.filter((k) => k.startsWith('reach-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// A server may add «Vary: Origin», and then a saved file is not recognised without ignoreVary.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== self.location.origin) return;
  const key = e.request.mode === 'navigate' ? './' : e.request;
  e.respondWith(
    caches.open(CACHE).then(async (c) => (await c.match(key, { ignoreSearch: true, ignoreVary: true })) ?? fetch(e.request)),
  );
});
