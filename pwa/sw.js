/* Chrok — service worker
   Offline shell for the Phnom Penh 3D rain-route app. The build injects every
   built asset into PRECACHE and a content hash into SHELL, so the first visit
   is enough to boot the app offline. Page loads are network-first with a short
   timeout, so a deploy reaches users without a cache bump; the rest of the
   shell is cache-first. OpenFreeMap styles, glyphs, sprites and vector tiles
   are runtime cached, so a map you have already viewed still paints when the
   network drops. */

/* Cache Storage is shared by every app on this origin (all GitHub Pages
   projects of the account), so every cache this worker owns starts with
   `chrok-` and nothing else is ever read or deleted.
   - SHELL holds the complete app build; it is replaced on every release.
   - MAP holds runtime OpenFreeMap styles, sprites, glyphs and tiles. It
     survives releases so offline map coverage is not wiped by a deploy, and
     is trimmed to MAP_MAX_ENTRIES, oldest first. */
const PREFIX = 'chrok-';
const SHELL = 'chrok-shell-375b5b09a43e';
const MAP = 'chrok-map-v1';
const MAP_MAX_ENTRIES = 2000;
const NAV_TIMEOUT_MS = 3000;

/* The complete local app shell, injected by the Vite build. EVERY built asset
   is mandatory: if any of them fails to cache the install is rejected, so the
   previously working worker (and its complete cache) stays in control. */
const PRECACHE = ["./","./assets/MapPage-CsF4tnD2.js","./assets/index-BFQDZurO.css","./assets/index-D_Zx9jS7.js","./assets/rolldown-runtime-Dl_DZoUm.js","./fonts/OFL-Inter.txt","./fonts/OFL-KantumruyPro.txt","./fonts/OFL-SpaceGrotesk.txt","./fonts/inter-latin.woff2","./fonts/kantumruy-pro-khmer.woff2","./fonts/kantumruy-pro-latin.woff2","./fonts/space-grotesk-latin.woff2","./icon-180.png","./icon-192.png","./icon-512.png","./icon-maskable-512.png","./icon.svg","./index.html","./manifest.webmanifest","./sw.js"];

/* The two OpenFreeMap styles are tiny and optional: a transient failure must
   not block the shell install. If they are cached, the map boots offline too. */
const OPTIONAL_MAP = [
  'https://tiles.openfreemap.org/styles/liberty',
  'https://tiles.openfreemap.org/styles/dark',
];

/* Only OpenFreeMap is handled at runtime. Google Fonts and anything else are
   left to the browser so unrelated responses never land in our cache. */
const isOpenFreeMap = (url) =>
  url.hostname === 'tiles.openfreemap.org' ||
  url.hostname.endsWith('.tiles.openfreemap.org');

/* OpenFreeMap mixes immutable assets (versioned vector tiles, glyphs, Natural
   Earth rasters) with files it edits in place (style JSON, sprites, TileJSON).
   The immutable ones are cache-first; the rest is stale-while-revalidate. */
const isImmutableMapAsset = (url) =>
  url.pathname.startsWith('/planet/') ||
  url.pathname.startsWith('/fonts/') ||
  url.pathname.startsWith('/natural_earth/');

/* install — pre-cache the shell, then activate immediately instead of waiting
   for every old tab to close. */
self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const shell = await caches.open(SHELL);
      await Promise.all(
        PRECACHE.map((url) => shell.add(new Request(url, { cache: 'reload' }))),
      );
      const map = await caches.open(MAP);
      await Promise.all(
        OPTIONAL_MAP.map((url) =>
          map.add(new Request(url, { cache: 'reload' })).catch(() => null),
        ),
      );
      await self.skipWaiting();
    })(),
  );
});

/* activate — delete only Chrok's own caches from previous versions (never
   another app's), then control open pages so the first navigation after an
   update is already offline-capable. */
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith(PREFIX) && key !== SHELL && key !== MAP)
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

/* A response may enter the cache only if it is a complete 200. Error pages,
   redirects and opaque responses (status 0) are never stored, and range
   requests are skipped because a 206 body is only part of the file. */
const isCacheable = (request, response) =>
  response.status === 200 && !request.headers.has('range');

const matchIn = async (cacheName, request, options) =>
  (await caches.open(cacheName)).match(request, options);

/* Keep the map cache under MAP_MAX_ENTRIES. Cache keys come back in insertion
   order, so the oldest entries go first. Listing keys is not free, so a trim
   runs at most once every TRIM_INTERVAL_MS. */
const TRIM_INTERVAL_MS = 30000;
let lastTrim = 0;
async function trimMapCache() {
  const now = Date.now();
  if (now - lastTrim < TRIM_INTERVAL_MS) return;
  lastTrim = now;
  const cache = await caches.open(MAP);
  const keys = await cache.keys();
  const excess = keys.length - MAP_MAX_ENTRIES;
  for (let i = 0; i < excess; i++) await cache.delete(keys[i]);
}

const putIfCacheable = async (cacheName, request, response) => {
  if (!isCacheable(request, response)) return;
  try {
    const cache = await caches.open(cacheName);
    await cache.put(request, response.clone());
    if (cacheName === MAP) await trimMapCache();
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

/* Versioned tiles, glyphs and rasters never change under the same URL: serve
   from the map cache when present, otherwise fetch and keep a copy. */
async function cacheFirst(request) {
  const cached = await matchIn(MAP, request);
  if (cached) return cached;

  const response = await fetchMapAsset(request);
  await putIfCacheable(MAP, request, response);
  return response;
}

/* Style JSON, sprites and TileJSON change in place: answer from the cache at
   once and refresh it in the background so the next visit is current. The
   network work starts before the first await so waitUntil can be attached
   synchronously, while the event is still being dispatched. */
function staleWhileRevalidate(request, event) {
  const network = fetchMapAsset(request).then(async (response) => {
    await putIfCacheable(MAP, request, response);
    return response;
  });

  /* waitUntil keeps the worker alive until the background write lands. */
  event.waitUntil(network.catch(() => null));

  return matchIn(MAP, request).then((cached) => cached || network);
}

/* The cached page for a navigation: the exact URL first, then the shell. */
const cachedPage = async (request) =>
  (await matchIn(SHELL, request, { ignoreSearch: true })) ||
  (await matchIn(SHELL, './index.html')) ||
  (await matchIn(SHELL, './'));

/* Navigations are network-first so a deploy that only changes index.html
   reaches users on their next load. If the network has not answered within
   NAV_TIMEOUT_MS, fails, or returns a 5xx error page, the cached page is
   served; with no cache a 5xx is passed through. A late network answer still
   refreshes the cache for next time. */
function navigationResponse(request, event) {
  const network = fetch(request).then(async (response) => {
    if (response.status < 500) await putIfCacheable(SHELL, request, response);
    return response;
  });
  event.waitUntil(network.catch(() => null));

  return new Promise((resolve, reject) => {
    let settled = false;
    const fallback = async () => {
      if (settled) return;
      const cached = await cachedPage(request);
      if (settled) return;
      if (cached) {
        settled = true;
        resolve(cached);
      }
    };
    const timer = setTimeout(fallback, NAV_TIMEOUT_MS);
    network.then(
      async (response) => {
        clearTimeout(timer);
        if (settled) return;
        if (response.status >= 500) {
          await fallback();
          if (settled) return;
          settled = true;
          resolve(response);
          return;
        }
        settled = true;
        resolve(response);
      },
      async (error) => {
        clearTimeout(timer);
        await fallback();
        if (!settled) {
          settled = true;
          reject(error);
        }
      },
    );
  });
}

/* Other same-origin files (hashed chunks, icons, manifest): cached copy first,
   network second. */
async function shellAsset(request) {
  const cached = await matchIn(SHELL, request, { ignoreSearch: true });
  if (cached) return cached;
  const response = await fetch(request);
  await putIfCacheable(SHELL, request, response);
  return response;
}

/* fetch — navigations network-first, other local files cache-first; OpenFreeMap
   assets via the runtime rules; every other request stays with the browser. */
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  if (url.origin === self.location.origin) {
    event.respondWith(
      request.mode === 'navigate' ? navigationResponse(request, event) : shellAsset(request),
    );
    return;
  }

  if (!isOpenFreeMap(url)) return;

  if (isImmutableMapAsset(url)) {
    event.respondWith(cacheFirst(request));
    return;
  }

  event.respondWith(staleWhileRevalidate(request, event));
});
