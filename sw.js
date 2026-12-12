// Teleprompter service worker: the app opens fast and works without internet.
// If you ever change this file, also change the number in CACHE so phones drop the old copy.
const CACHE = "tp-v1";
const SHELL = ["./", "index.html", "manifest.json", "icon-192.png", "icon-512.png", "icon-maskable-512.png", "apple-touch-icon.png"];
const SAME = { ignoreVary: true };

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (req.mode === "navigate") return e.respondWith(openPage(e, req));
  const font = url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com";
  if (url.origin === location.origin || font) e.respondWith(refresh(e, req));
});

// The page itself: newest version from the internet, but if the connection is slow or missing, use the saved copy.
async function openPage(e, req) {
  const cache = await caches.open(CACHE);
  // no-cache = always ask the server if there is a newer version (hosts like GitHub Pages say "keep for 10 minutes")
  const net = fetch(req.url, { cache: "no-cache", redirect: "manual" }).then(res => { if (res.ok) cache.put(req, res.clone()); return res; });
  e.waitUntil(net.catch(() => {}));
  try {
    return await Promise.race([net, new Promise((_, no) => setTimeout(no, 4000))]);
  } catch {
    return (await cache.match(req, SAME)) || (await cache.match("index.html", SAME)) || (await cache.match("./", SAME)) || Response.error();
  }
}

// Icons and fonts: show the saved copy now, update it quietly for next time.
async function refresh(e, req) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req, SAME);
  const own = new URL(req.url).origin === location.origin;
  const net = fetch(req, own ? { cache: "no-cache" } : undefined)
    .then(res => { if (res.ok || res.type === "opaque") cache.put(req, res.clone()); return res; })
    .catch(() => null);
  e.waitUntil(net);
  return hit || (await net) || Response.error();
}
