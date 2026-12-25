// Keeps the game working without a connection.
const NAME = "chagua-21b02d5b89";
const FILES = ["./", "assets/style.css?21b02d5b89", "assets/app.js?21b02d5b89", "manifest.webmanifest", "assets/icon-192.png",
  ...["latin", "latin-ext", "cyrillic", "arabic"].map((s) => `assets/fonts/rubik-${s}-wght-normal.woff2`)];
addEventListener("install", (e) => e.waitUntil(caches.open(NAME).then((c) => c.addAll(FILES)).then(() => skipWaiting())));
addEventListener("activate", (e) => e.waitUntil(caches.keys().then((all) => Promise.all(all.filter((k) => k.startsWith("chagua-") && k !== NAME).map((k) => caches.delete(k)))).then(() => clients.claim())));
addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  // The page itself: newest first, saved copy when offline. Everything else has a version in its name.
  e.respondWith(e.request.mode === "navigate"
    ? fetch(e.request).then((r) => { if (r.ok) { const copy = r.clone(); caches.open(NAME).then((c) => c.put("./", copy)); } return r; }).catch(() => caches.match("./"))
    : caches.match(e.request).then((r) => r || fetch(e.request)));
});
