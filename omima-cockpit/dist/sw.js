// sw.js — PWA service worker for omima-cockpit
//
// Strategy (per v0.2 Phase 2.2):
//   - App shell (HTML, JS, CSS, icons, manifest): cache-first
//   - API (/api/*, /events/*, /auth/*): network-first with offline fallback
//   - Other GETs: stale-while-revalidate
//
// Versioned by BUILD_TAG; on bump the old cache is purged. Set via
// Vite's `define` (build time) or fall back to a date stamp.
//
// The shell cache is intentionally small: just enough to render
// "you are offline" when the network is gone. We do not cache
// chat events or live agent state — those are pull-from-replay when
// the user comes back online, not stale-served.

const BUILD_TAG = "omima-cockpit-shell-v2-20260701";
const SHELL_CACHE = BUILD_TAG;
const RUNTIME_CACHE = `${BUILD_TAG}-runtime`;

const SHELL_URLS = [
  "/",
  "/index.html",
  "/manifest.webmanifest",
  "/icon-32.png",
  "/icon-128.png",
  "/icon.svg",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(SHELL_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== SHELL_CACHE && k !== RUNTIME_CACHE)
          .map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // ── Same-origin API: network-first, fall back to runtime cache, then offline stub ──
  if (url.origin === self.location.origin && url.pathname.startsWith("/api/")) {
    event.respondWith(networkFirstWithOfflineStub(req));
    return;
  }
  if (url.origin === self.location.origin && url.pathname.startsWith("/events/")) {
    event.respondWith(networkFirstWithOfflineStub(req));
    return;
  }
  if (url.origin === self.location.origin && url.pathname.startsWith("/auth/")) {
    // Auth must not be cached.
    return;
  }

  // Same-origin navigations must be network-first so packaged Tauri
  // releases cannot be trapped behind an older cached index.html.
  if (url.origin === self.location.origin && req.mode === "navigate") {
    event.respondWith(networkFirstShell(req));
    return;
  }

  // Same-origin hashed assets are safe to serve cache-first.
  if (url.origin === self.location.origin) {
    event.respondWith(cacheFirst(req, SHELL_CACHE));
    return;
  }

  // ── Cross-origin: stale-while-revalidate ──
  event.respondWith(staleWhileRevalidate(req, RUNTIME_CACHE));
});

async function networkFirstWithOfflineStub(req) {
  const cache = await caches.open(RUNTIME_CACHE);
  try {
    const resp = await fetch(req);
    if (resp && resp.ok) cache.put(req, resp.clone());
    return resp;
  } catch {
    const cached = await cache.match(req);
    if (cached) return cached;
    return new Response(
      JSON.stringify({
        offline: true,
        message: "网络不可达 — 显示的是缓存或占位数据。重新联网后请刷新页面。",
      }),
      { status: 503, headers: { "Content-Type": "application/json" } }
    );
  }
}

async function networkFirstShell(req) {
  const cache = await caches.open(SHELL_CACHE);
  try {
    const resp = await fetch(req, { cache: "no-store" });
    if (resp && resp.ok) cache.put(req, resp.clone());
    return resp;
  } catch {
    const cached = await cache.match(req) || await cache.match("/") || await cache.match("/index.html");
    if (cached) return cached;
    return new Response("offline", { status: 503 });
  }
}

async function cacheFirst(req, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(req);
  if (cached) return cached;
  try {
    const resp = await fetch(req);
    if (resp && resp.ok) cache.put(req, resp.clone());
    return resp;
  } catch {
    // Last-ditch: return the root document so the SPA can boot.
    const fallback = await cache.match("/");
    if (fallback) return fallback;
    return new Response("offline", { status: 503 });
  }
}

async function staleWhileRevalidate(req, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(req);
  const fetchPromise = fetch(req)
    .then((resp) => {
      if (resp && resp.ok) cache.put(req, resp.clone());
      return resp;
    })
    .catch(() => cached);
  return cached || fetchPromise;
}
