const CACHE_NAME = 'winter-reading-v3';
const CORE = ['/', '/index.html', '/manifest.webmanifest', '/icon.svg', '/data/catalog.json'];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(CORE.map(path => new Request(path, {cache: 'reload'})));
    // Keep the current offline shell usable before retiring the old cache.
    const html = await (await cache.match('/')).text();
    const assets = Array.from(html.matchAll(/(?:href|src)="(\/assets\/[^"]+)"/g), m => m[1]);
    await cache.addAll(assets);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    for (const oldName of ['winter-reading-v1', 'winter-reading-v2']) {
      if ((await caches.keys()).includes(oldName)) {
        const old = await caches.open(oldName);
        for (const request of await old.keys()) {
          const path = new URL(request.url).pathname;
          if (/^\/(media|data)\//.test(path) && !(await cache.match(request))) {
            const response = await old.match(request);
            if (response) await cache.put(request, response);
          }
        }
        await caches.delete(oldName);
      }
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin ||
      url.pathname.startsWith('/api/') ||
      req.headers.has('range') || url.pathname.endsWith('.mp4')) return;

  const page = req.mode === 'navigate' || ['/', '/index.html'].includes(url.pathname);
  const immutable = url.pathname.startsWith('/assets/');
  const key = page && url.pathname === '/' ? '/' : req;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    if (immutable) {
      const hit = await cache.match(key);
      if (hit) return hit;
    }
    let response;
    try {
      response = await fetch(req, {cache: immutable ? 'default' : 'no-cache'});
    } catch {
      return (await cache.match(key)) || (page && await cache.match('/')) || Response.error();
    }
    if (response.status === 200 && !response.redirected) {
      try { await cache.put(key, response.clone()); } catch { /* Storage full; serve online. */ }
    } else if (response.status >= 500) {
      return (await cache.match(key)) || response;
    }
    return response;
  })());
});
