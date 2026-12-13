/* Chrok — service worker
   Offline shell for the Phnom Penh 3D rain-route demo. The local shell is
   cache-first; MapLibre GL JS and OpenFreeMap styles, glyphs, sprites and
   vector tiles are runtime cached, so a map you have already viewed still
   paints when the network drops. */

const VERSION = 'v10';
const CACHE = `chrok-${VERSION}`;

/* The complete local app shell. These MUST cache or the install is rejected. */
const PRECACHE = [
  './',
  './index.html',
  './icon.svg',
  './manifest.webmanifest',
];

/* Map dependencies are optional: a transient CDN failure must not block the
   shell install. If they are cached, the map boots offline too. Pinned to the
   same MapLibre build index.html loads; the two OpenFreeMap styles are tiny. */
const OPTIONAL = [
  'https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js',
  'https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css',
  'https://tiles.openfreemap.org/styles/liberty',
  'https://tiles.openfreemap.org/styles/dark',
];

/* Only these hosts are handled at runtime. Google Fonts and anything else are
   left to the browser so unrelated responses never land in our cache. */
const isMapLibre = (url) =>
  url.hostname === 'unpkg.com' && /^\/maplibre-gl(?:@|\/|$)/.test(url.pathname);

const isOpenFreeMap = (url) =>
  url.hostname === 'tiles.openfreemap.org' ||
  url.hostname.endsWith('.tiles.openfreemap.org');

/* Live traffic flow tiles. Unlike map geometry, these describe the road for a
   few minutes at most: a cached tile is not stale data, it is wrong data, and
   drawing it offline looks the same as drawing today's congestion. They are
   therefore never read from or written to the cache. */
const isLiveTraffic = (url) =>
  url.hostname === 'api.tomtom.com' ||
  url.hostname.endsWith('.api.tomtom.com');

/* OpenFreeMap mixes immutable assets (versioned vector tiles, glyphs, Natural
   Earth rasters) with files it edits in place (style JSON, sprites, TileJSON).
   The immutable ones are cache-first; the rest is stale-while-revalidate. */
const isImmutableMapAsset = (url) =>
  url.pathname.startsWith('/planet/') ||
  url.pathname.startsWith('/fonts/') ||
  url.pathname.startsWith('/natural_earth/');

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
      await Promise.all(
        OPTIONAL.map((url) =>
          cache.add(new Request(url, { cache: 'reload' })).catch(() => null),
        ),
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

/* A response may enter the cache only if it is a complete 200. Error pages,
   redirects and opaque responses (status 0) are never stored, and range
   requests are skipped because a 206 body is only part of the file. */
const isCacheable = (request, response) =>
  response.status === 200 && !request.headers.has('range');

const putIfCacheable = async (cache, request, response) => {
  if (!isCacheable(request, response)) return;
  try {
    await cache.put(request, response.clone());
  } catch (error) {
    /* quota full or storage read-only — the network response is still usable */
  }
};

/* Cross-origin <script> and <link> tags send no-cors requests, whose replies
   are opaque (status 0) and therefore never cacheable. Re-ask the map hosts
   for a CORS response so a 200 can be stored; if CORS is unavailable, fall
   back to the original request (it still renders, it just is not cached). */
async function fetchMapAsset(request) {
  if (request.mode === 'no-cors') {
    try {
      return await fetch(request.url, { mode: 'cors', credentials: 'omit' });
    } catch (error) {
      /* fall through to the plain request below */
    }
  }
  return fetch(request);
}

/* Versioned libraries and tiles never change under the same URL: serve from
   the cache when present, otherwise fetch and keep a copy. */
async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;

  const response = await fetchMapAsset(request);
  await putIfCacheable(cache, request, response);
  return response;
}

/* Style JSON, sprites and TileJSON change in place: answer from the cache at
   once and refresh it in the background so the next visit is current. The
   network work starts before the first await so waitUntil can be attached
   synchronously, while the event is still being dispatched. */
function staleWhileRevalidate(request, event) {
  const network = fetchMapAsset(request).then(async (response) => {
    const cache = await caches.open(CACHE);
    await putIfCacheable(cache, request, response);
    return response;
  });

  /* waitUntil keeps the worker alive until the background write lands. */
  event.waitUntil(network.catch(() => null));

  return caches.match(request).then((cached) => cached || network);
}

/* Same-origin: cached shell first, network second, and the cached index.html
   as the last resort for navigations so an offline reload still boots. */
async function shellResponse(request) {
  const cached = await caches.match(request, { ignoreSearch: true });
  if (cached) return cached;

  try {
    const response = await fetch(request);
    await putIfCacheable(await caches.open(CACHE), request, response);
    return response;
  } catch (error) {
    if (request.mode === 'navigate') {
      const shell = await caches.match('./index.html', { ignoreSearch: true });
      if (shell) return shell;
    }
    throw error;
  }
}

/* fetch — local shell via shellResponse; MapLibre CDN and OpenFreeMap assets
   via the runtime rules above; live traffic is network-only; every other
   request stays with the browser. */
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  /* Live traffic is network-only, and this check sits before every cache rule
     on purpose. Caching a traffic tile would freeze one moment of congestion
     and replay it as current, so a cache hit could route the user around a jam
     that cleared an hour ago. Without a cache the worst case offline is simply
     no traffic overlay, which is honest; a stale overlay is a confident wrong
     answer. */
  if (isLiveTraffic(url)) return;

  if (url.origin === self.location.origin) {
    event.respondWith(shellResponse(request));
    return;
  }

  if (!isMapLibre(url) && !isOpenFreeMap(url)) return;

  if (isMapLibre(url) || isImmutableMapAsset(url)) {
    event.respondWith(cacheFirst(request));
    return;
  }

  event.respondWith(staleWhileRevalidate(request, event));
});
