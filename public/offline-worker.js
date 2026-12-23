// Offline shell worker. Strategy (docs/pwa.md):
//  - Navigations: serve the cached shell immediately, refresh it in the background for the next launch.
//  - /assets/*: hashed, immutable files; cache first (the precache list is stamped in at build time).
//  - Build ids are stamped by vite.config.ts (stampOfflineWorker): `kohei-shell-<time>-<hash>`. The newest TWO
//    caches are kept so a page still running the previous build can load its own files after an update.
// The diary itself lives in IndexedDB and never touches the network.
const BUILD_ID = '__BUILD_ID__';
const BUILD_ASSETS = [/*__PRECACHE_ASSETS__*/];
const CACHE_PREFIX = 'kohei-shell-';
const CACHE = CACHE_PREFIX + BUILD_ID;
const COP_DATA_CACHE = 'kohei-cop-data-v1';
const COP_MEDIA_CACHE = 'kohei-cop-media-v1';
const MAX_COP_MEDIA_ENTRIES = 600;
const scope = self.registration.scope;
const SHELL = new URL('index.html', scope).href;
const ASSET_URLS = BUILD_ASSETS.map((file) => new URL(file, scope).href);
// PWA install assets. Cached best-effort: a missing icon must never make the install of the worker fail.
const PWA_ASSETS = [
  'manifest.webmanifest',
  'kohei-icon-light.svg',
  'kohei-icon-dark.svg',
  'kohei-logo-light.svg',
  'kohei-logo-dark.svg',
  'kohei-animation-light.svg',
  'kohei-animation-dark.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/maskable-512.png',
  'icons/apple-touch-icon.png',
  'icons/notification-badge.png',
].map((file) => new URL(file, scope).href);
const COP_DATA_URLS = new Set([
  'data/cop-mag-2025.json',
  'data/cop-wag-2025.json',
].map((file) => new URL(file, scope).href));

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then(async (cache) => {
    await cache.add(new Request(SHELL, { cache: 'reload' }));
    // Hashed assets are required: a shell without them cannot start, so a failure here fails the install.
    await Promise.all(ASSET_URLS.map((asset) => cache.add(new Request(asset, { cache: 'reload' }))));
    await Promise.all(PWA_ASSETS.map((asset) => cache.add(new Request(asset, { cache: 'reload' })).catch(() => undefined)));
  }).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => {
    const shells = keys.filter((key) => key.startsWith(CACHE_PREFIX)).sort().reverse(); // newest first
    const keep = new Set([CACHE, ...shells.slice(0, 2)]);
    return Promise.all(shells.filter((key) => !keep.has(key)).map((key) => caches.delete(key)));
  }).then(() => self.clients.claim()));
});

async function fromAnyShell(url) {
  const current = await caches.open(CACHE);
  return (await current.match(url)) || (await caches.match(url));
}

async function trimCache(cacheName, maxEntries) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  const excess = keys.length - maxEntries;
  for (let i = 0; i < excess; i += 1) {
    await cache.delete(keys[i]);
  }
}

async function storeSharedAudioFiles(files) {
  if (!files || files.length === 0) return false;
  return new Promise((resolve) => {
    const req = indexedDB.open('kohei-share-inbox', 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('pendingAudioImports')) {
        db.createObjectStore('pendingAudioImports', { autoIncrement: true });
      }
    };
    req.onerror = () => resolve(false);
    req.onsuccess = () => {
      const db = req.result;
      let count = 0;
      try {
        const tx = db.transaction('pendingAudioImports', 'readwrite');
        const store = tx.objectStore('pendingAudioImports');
        for (const f of files) {
          if (f && typeof f.arrayBuffer === 'function') {
            store.add({ name: f.name || 'audio.mp3', type: f.type || 'audio/mpeg', blob: f });
            count += 1;
          }
        }
        tx.oncomplete = () => { db.close(); resolve(count > 0); };
        tx.onerror = () => { db.close(); resolve(false); };
        tx.onabort = () => { db.close(); resolve(false); };
      } catch {
        db.close();
        resolve(false);
      }
    };
  });
}

async function storeSharedPlanPayload(raw) {
  if (!raw || typeof raw !== 'string' || !raw.trim()) return false;
  return new Promise((resolve) => {
    const req = indexedDB.open('kohei-plan-share-inbox', 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('pendingPlanImports')) {
        db.createObjectStore('pendingPlanImports', { autoIncrement: true });
      }
    };
    req.onerror = () => resolve(false);
    req.onsuccess = () => {
      const db = req.result;
      try {
        const tx = db.transaction('pendingPlanImports', 'readwrite');
        const store = tx.objectStore('pendingPlanImports');
        store.add({ raw, createdAt: Date.now() });
        tx.oncomplete = () => { db.close(); resolve(true); };
        tx.onerror = () => { db.close(); resolve(false); };
        tx.onabort = () => { db.close(); resolve(false); };
      } catch {
        db.close();
        resolve(false);
      }
    };
  });
}

function isJsonShareFile(file) {
  if (!file || typeof file.text !== 'function') return false;
  const name = typeof file.name === 'string' ? file.name.toLowerCase() : '';
  return name.endsWith('.json') || file.type === 'application/json';
}

function looksLikeKoheiPlanText(value) {
  if (!value || typeof value !== 'string') return false;
  return (
    value.includes('#plan=') ||
    value.includes('?plan=') ||
    value.includes('kohei://plan') ||
    value.includes('KP1:') ||
    value.includes('KP1U:') ||
    value.includes('"kohei-plan"')
  );
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method === 'POST') {
    const url = new URL(request.url);
    if (url.origin === self.location.origin && url.pathname.endsWith('/share-audio')) {
      event.respondWith((async () => {
        let stored = false;
        try {
          const formData = await request.formData();
          const uploaded = formData.getAll('audio');
          const jsonFiles = [];
          const audioFiles = [];
          for (const f of uploaded) {
            if (isJsonShareFile(f)) {
              jsonFiles.push(f);
            } else if (f && typeof f.arrayBuffer === 'function') {
              audioFiles.push(f);
            }
          }
          const rawText = formData.get('text');
          const rawUrl = formData.get('url');
          const textPart = typeof rawText === 'string' ? rawText.trim() : '';
          const urlPart = typeof rawUrl === 'string' ? rawUrl.trim() : '';
          const combined = [urlPart, textPart].filter(Boolean).join('\n');

          if (jsonFiles.length > 0 && audioFiles.length === 0) {
            const payload = await jsonFiles[0].text();
            const storedPlan = await storeSharedPlanPayload(payload);
            return Response.redirect(storedPlan ? './?import-plan=1' : './?import-plan=error', 303);
          }
          if (audioFiles.length === 0 && looksLikeKoheiPlanText(combined)) {
            const storedPlan = await storeSharedPlanPayload(combined);
            return Response.redirect(storedPlan ? './?import-plan=1' : './?import-plan=error', 303);
          }
          stored = await storeSharedAudioFiles(audioFiles);
        } catch {
          stored = false;
        }
        return Response.redirect(stored ? './?import-audio=1' : './?import-audio=quota-error', 303);
      })());
      return;
    }
    return;
  }
  if (request.method !== 'GET') return;
  if (ASSET_URLS.includes(request.url)) {
    // Content-hashed file: cache first, network only when it is somehow missing.
    event.respondWith(fromAnyShell(request.url).then((hit) => hit || fetch(request)));
    return;
  }
  if (PWA_ASSETS.includes(request.url)) {
    // Cache first (instant, works offline), refreshed in the background for the next launch.
    event.respondWith(caches.open(CACHE).then(async (cache) => {
      const hit = await cache.match(request.url);
      const refresh = fetch(request).then(async (response) => {
        if (response.ok && !response.headers.get('content-type')?.includes('text/html')) {
          await cache.put(request.url, response.clone());
        }
        return response;
      });
      if (hit) { refresh.catch(() => undefined); return hit; }
      return refresh;
    }));
    return;
  }
  if (COP_DATA_URLS.has(request.url)) {
    event.respondWith(caches.open(COP_DATA_CACHE).then(async (cache) => {
      const hit = await cache.match(request.url);
      const refresh = fetch(request).then(async (response) => {
        if (response.ok && !response.headers.get('content-type')?.includes('text/html')) {
          await cache.put(request.url, response.clone());
        }
        return response;
      });
      if (hit) { refresh.catch(() => undefined); return hit; }
      return refresh;
    }));
    return;
  }
  const url = new URL(request.url);
  const base = new URL(scope);
  if (url.origin === base.origin && url.pathname.includes('/cop-media/')) {
    event.respondWith(caches.open(COP_MEDIA_CACHE).then(async (cache) => {
      const hit = await cache.match(request.url);
      if (hit) return hit;
      const response = await fetch(request);
      if (response.ok && !response.headers.get('content-type')?.includes('text/html')) {
        await cache.put(request.url, response.clone());
        event.waitUntil(trimCache(COP_MEDIA_CACHE, MAX_COP_MEDIA_ENTRIES).catch(() => undefined));
      }
      return response;
    }));
    return;
  }
  if (url.origin === base.origin && url.pathname.includes('/assets/') && url.pathname.endsWith('.woff2')) {
    event.respondWith(caches.open(CACHE).then(async (cache) => {
      const hit = await cache.match(request.url);
      if (hit) return hit;
      const response = await fetch(request);
      if (response.ok && !response.headers.get('content-type')?.includes('text/html')) {
        await cache.put(request.url, response.clone());
      }
      return response;
    }));
    return;
  }
  if (request.mode !== 'navigate' || url.origin !== base.origin ||
      (url.pathname !== base.pathname && url.pathname !== new URL(SHELL).pathname)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(SHELL);
    // Revalidate in the background (a conditional request when the host sends validators, not a full download).
    const refresh = fetch(new Request(SHELL, { cache: 'no-cache' })).then(async (response) => {
      if (response.ok && response.headers.get('content-type')?.includes('text/html')) await cache.put(SHELL, response.clone());
      return response;
    });
    if (cached) { event.waitUntil(refresh.catch(() => undefined)); return cached; }
    try { return await refresh; } catch { return Response.error(); }
  })());
});
