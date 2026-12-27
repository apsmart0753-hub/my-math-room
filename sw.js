/* 마이 수학쌤 service worker — Network-First + offline fallback
 * Bump CACHE_NAME together with version.json when deploying a new index.html.
 */
const CACHE_NAME = 'my-math-room-v6';
const CACHE_PREFIX = 'my-math-room-';
const SCOPE_URL = new URL(self.registration.scope);
const INDEX_URL = new URL('index.html', SCOPE_URL).href;

const PRECACHE_URLS = [
  './',
  './index.html',
  './manifest.json',
  './version.json',
  './icon-192.png',
  './icon-512.png',
  './icon-192-maskable.png',
  './icon-512-maskable.png',
  './apple-touch-icon.png'
].map((path) => new URL(path, SCOPE_URL).href);

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => Promise.all(
        PRECACHE_URLS.map((url) =>
          fetch(new Request(url, { cache: 'reload' })).then((response) => {
            if (!response || !response.ok) {
              throw new Error('Precache failed: ' + url + ' (' + (response && response.status) + ')');
            }
            return cache.put(url, response);
          })
        )
      ))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

function isNavigationRequest(request, url) {
  return request.mode === 'navigate'
    || url.pathname === SCOPE_URL.pathname
    || url.pathname === new URL('index.html', SCOPE_URL).pathname;
}

function isFreshOnly(url) {
  return url.pathname.endsWith('/version.json')
    || url.pathname.endsWith('/index.html')
    || url.pathname === SCOPE_URL.pathname;
}

async function networkFirst(request, url) {
  const cache = await caches.open(CACHE_NAME);
  const cleanUrl = new URL(url.href);
  cleanUrl.search = '';
  cleanUrl.hash = '';
  const navigation = isNavigationRequest(request, url);
  const cacheKey = navigation ? INDEX_URL : cleanUrl.href;

  try {
    const response = await fetch(request, isFreshOnly(url) ? { cache: 'no-store' } : undefined);
    if (response && response.ok) {
      cache.put(cacheKey, response.clone()).catch(() => {});
    }
    return response;
  } catch (error) {
    const cached = await cache.match(cacheKey)
      || await cache.match(cleanUrl.href)
      || (navigation ? await cache.match(INDEX_URL) : undefined);
    if (cached) return cached;
    return Response.error();
  }
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (!url.pathname.startsWith(SCOPE_URL.pathname)) return;

  event.respondWith(networkFirst(request, url));
});
