/* Chrok — service worker
   Offline shell for the Phnom Penh rain-route demo: cache-first, network fallback. */

const VERSION = 'v5';
const CACHE = `chrok-${VERSION}`;

/* The complete app shell. Everything here must work with the network off. */
const PRECACHE = [
  './',
  './index.html',
  './three.min.js',
  './OrbitControls.js',
  './icon.svg',
  './manifest.webmanifest',
];

/* install — pre-cache the shell, then activate immediately instead of waiting
   for every old tab to close. Every shell asset is mandatory: if any of them
   fails to cache the install is rejected, so the previously working worker
   (and its complete cache) stays in control. Partially cached shells must
   never replace a good one, or the next offline reload breaks. */
self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await Promise.all(
        PRECACHE.map((url) => cache.add(new Request(url, { cache: 'reload' }))),
      );
      await self.skipWaiting();
    })(),
  );
});

/* activate — delete caches from previous versions, then control open pages
   so the first navigation after an update is already offline-capable. */
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)));
      await self.clients.claim();
    })(),
  );
});

/* fetch — cache-first for same-origin GETs, falling back to the network and
   caching whatever comes back. Cross-origin requests (Google Fonts) are left
   to the browser so we never poison the cache with opaque or error responses. */
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    (async () => {
      /* ignoreSearch lets ./index.html?v=2 still hit the cached ./index.html. */
      const cached = await caches.match(request, { ignoreSearch: true });
      if (cached) return cached;

      try {
        const response = await fetch(request);
        if (response.ok && response.type === 'basic') {
          /* A cache-write failure must never throw away a good response: the
             network answered, so hand it to the page regardless. */
          try {
            const cache = await caches.open(CACHE);
            await cache.put(request, response.clone());
          } catch (error) {
            /* storage full or read-only — the response is still usable */
          }
        }
        return response;
      } catch (error) {
        /* Navigation while offline: serve the shell so the app still boots. */
        if (request.mode === 'navigate') {
          const shell = await caches.match('./index.html');
          if (shell) return shell;
        }
        throw error;
      }
    })(),
  );
});
