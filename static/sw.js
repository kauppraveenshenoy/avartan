/**
 * Avartan Chrome App (PWA) Service Worker
 * Scope: /
 * Strategy:
 *  - Pre-cache core application shell for instant startup in Chrome Desktop / Mobile App mode
 *  - Network-First with cache fallback for HTML & static assets (always fresh after Render deploys)
 *  - Strictly Network-Only for /api/* so live authentication, logbook & HOD governance data is never stale
 */
const CACHE_NAME = "avartan-chrome-app-v2";
const APP_SHELL = [
  "/",
  "/manifest.webmanifest",
  "/static/css/styles.css",
  "/static/js/qrcode.js",
  "/static/js/aero_fx.js",
  "/static/js/vendor/three.min.js",
  "/static/js/viewer3d_pbr.js",
  "/static/js/viewer3d.js",
  "/static/js/reel_player.js",
  "/static/js/api.js",
  "/static/js/components.js",
  "/static/js/pwa.js",
  "/static/js/app.js",
  "/static/icons/icon.svg",
  "/static/icons/apple-touch-icon.png",
  "/static/icons/icon-192.png",
  "/static/icons/icon-512.png",
  "/static/icons/favicon-32.png",
];

const OFFLINE_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Avartan — Offline</title>
  <style>
    body { margin:0; min-height:100vh; display:flex; align-items:center; justify-content:center;
      background:linear-gradient(135deg,#07152e 0%,#0f2b57 100%); color:#f8fafc;
      font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif; padding:24px; }
    .card { max-width:440px; width:100%; background:rgba(15,23,42,0.78);
      border:1px solid rgba(125,211,252,0.28); border-radius:16px; padding:28px; text-align:center;
      box-shadow:0 24px 60px rgba(0,0,0,0.45); }
    h1 { margin:12px 0 8px; font-size:1.35rem; color:#ffffff; }
    p { margin:0 0 20px; font-size:0.9rem; line-height:1.55; color:#cbd5e1; }
    button { background:#0369a1; color:#ffffff; border:0; border-radius:10px;
      padding:10px 20px; font-weight:600; font-size:0.9rem; cursor:pointer; }
    button:hover { background:#075985; }
    .tag { font-family:monospace; font-size:0.72rem; letter-spacing:0.1em; color:#7dd3fc; text-transform:uppercase; }
  </style>
</head>
<body>
  <div class="card">
    <div class="tag">Avartan Chrome App · SIT Aeronautical Engineering</div>
    <h1>No Network Connection</h1>
    <p>Avartan requires an active campus or internet connection to synchronize live sensor vaults, alumni shipments, and HOD approvals. Reconnect and retry.</p>
    <button type="button" onclick="window.location.reload()">Retry Connection</button>
  </div>
</body>
</html>`;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL).catch(() => undefined))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Never cache live REST API responses
  if (url.pathname.startsWith("/api/")) {
    event.respondWith(
      fetch(req).catch(
        () =>
          new Response(
            JSON.stringify({
              error: "You appear to be offline. Reconnect to reach the Avartan server.",
            }),
            { status: 503, headers: { "Content-Type": "application/json; charset=utf-8" } }
          )
      )
    );
    return;
  }

  // Navigation requests: Network-First -> cached shell -> branded offline fallback
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200 && !res.redirected) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() =>
          caches.match(req).then((cached) => {
            if (cached) return cached;
            const clubSegMatch = !url.searchParams.has("club")
              ? url.pathname.match(/^\/(saosc|lakshya|parallax|alumni)\/?$/i)
              : null;
            const clubKey = clubSegMatch ? `/${clubSegMatch[1].toLowerCase()}` : null;
            const fallbackPromise = clubKey
              ? caches.match(clubKey).then((clubCached) => clubCached || caches.match("/"))
              : caches.match("/");
            return fallbackPromise.then(
              (shellCached) =>
                shellCached ||
                new Response(OFFLINE_HTML, {
                  status: 503,
                  headers: { "Content-Type": "text/html; charset=utf-8" },
                })
            );
          })
        )
    );
    return;
  }

  // Static assets (CSS, JS, Icons, Images, Manifest): Network-First with Cache Fallback
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req).then((c) => c || Response.error()))
  );
});
