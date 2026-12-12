/// <reference lib="webworker" />
/**
 * The Team Budget service worker. It is built to /sw.js by
 * build-tools/service-worker-plugin.ts and only runs in production builds.
 */
import {
  cacheNames,
  CACHE_PREFIX,
  chooseCacheStrategy,
  OFFLINE_PAGE,
} from "./cache-policy";

declare const self: ServiceWorkerGlobalScope;
/** Files to cache at install time. The build fills this in. */
declare const __PRECACHE_URLS__: string[];
/** Changes whenever the precache list changes. The build fills this in. */
declare const __CACHE_VERSION__: string;

const { precache: PRECACHE, runtime: RUNTIME } = cacheNames(__CACHE_VERSION__);

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(PRECACHE);
      await cache.addAll(__PRECACHE_URLS__);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter(
            (name) =>
              name.startsWith(CACHE_PREFIX) && name !== PRECACHE && name !== RUNTIME,
          )
          .map((name) => caches.delete(name)),
      );
      await self.clients.claim();
    })(),
  );
});

function canCache(response: Response): boolean {
  // "opaque" responses come from cross-origin requests without CORS, such as
  // Google Fonts stylesheets. They are safe to cache but cannot be read.
  return response.ok || response.type === "opaque";
}

async function cacheFirst(request: Request): Promise<Response> {
  const cached = await caches.match(request);
  if (cached) {
    return cached;
  }
  const response = await fetch(request);
  if (canCache(response)) {
    const cache = await caches.open(RUNTIME);
    await cache.put(request, response.clone());
  }
  return response;
}

async function staleWhileRevalidate(
  event: FetchEvent,
  request: Request,
): Promise<Response> {
  const cached = await caches.match(request);
  const refresh = fetch(request).then(async (response) => {
    if (canCache(response)) {
      const cache = await caches.open(RUNTIME);
      await cache.put(request, response.clone());
    }
    return response;
  });

  if (cached) {
    // Keep the service worker alive until the background refresh finishes.
    event.waitUntil(refresh.catch(() => undefined));
    return cached;
  }
  return refresh;
}

async function networkWithOfflinePage(request: Request): Promise<Response> {
  try {
    return await fetch(request);
  } catch {
    const offline = await caches.match(OFFLINE_PAGE);
    return (
      offline ??
      new Response("You are offline.", {
        status: 503,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      })
    );
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const strategy = chooseCacheStrategy({
    url: request.url,
    method: request.method,
    mode: request.mode,
    origin: self.location.origin,
  });

  switch (strategy) {
    case "navigation":
      event.respondWith(networkWithOfflinePage(request));
      break;
    case "cache-first":
      event.respondWith(cacheFirst(request));
      break;
    case "stale-while-revalidate":
      event.respondWith(staleWhileRevalidate(event, request));
      break;
    case "network-only":
      // Do not call respondWith. The browser handles the request normally.
      break;
  }
});
