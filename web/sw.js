// Service Worker for Android Chrome WebAPK installability + immutable announcement image cache.
const ANNONCE_CACHE = "anedisplay-annonce-v1";

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k.startsWith("anedisplay-annonce-") && k !== ANNONCE_CACHE)
          .map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

// Cache-first ONLY for non-Range immutable image requests under /annonce/image/<id>.
// Videos and HTTP Range requests stream directly so Android RAM and iOS Safari stay rock-solid.
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  if (req.headers.get("range")) return;
  if (req.destination === "video") return;
  let url;
  try {
    url = new URL(req.url);
  } catch (_) {
    return;
  }
  if (url.origin !== self.location.origin) return;
  if (!url.pathname.startsWith("/annonce/image/")) return;

  event.respondWith(
    caches.open(ANNONCE_CACHE).then(async (cache) => {
      const cached = await cache.match(req);
      if (cached) return cached;
      const resp = await fetch(req);
      const ct = (resp && resp.headers.get("Content-Type")) || "";
      if (resp && resp.ok && resp.status === 200 && ct.startsWith("image/")) {
        cache.put(req, resp.clone()).catch(() => {});
      }
      return resp;
    })
  );
});
