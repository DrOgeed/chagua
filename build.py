"""Joins src/ into the files the website serves. Run it after any change in src/."""
import hashlib
import pathlib

HERE = pathlib.Path(__file__).parent
URL = "https://drogeed.github.io/chagua/"
WHAT = "A quick game that finds what you really want from what you tap and how long you hesitate."

read = lambda name: (HERE / "src" / name).read_text(encoding="utf-8")
script = "\n".join(read(n) for n in ("engine.js", "i18n.js", "app.js"))
style = read("style.css")
version = hashlib.sha256((script + style).encode()).hexdigest()[:10]

# connect-src 'none': the browser itself stops this page from sending anything anywhere.
page = f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'none'; manifest-src 'self'; worker-src 'self'; form-action 'none'; base-uri 'none'">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>Chagua: can't decide? Your fingers already know</title>
<meta name="description" content="{WHAT}">
<meta name="theme-color" content="#35c3cf" media="(prefers-color-scheme:light)"><meta name="theme-color" content="#06232e" media="(prefers-color-scheme:dark)">
<meta property="og:title" content="Chagua: can't decide?"><meta property="og:description" content="{WHAT}">
<meta property="og:image" content="{URL}assets/share.png"><meta property="og:url" content="{URL}"><meta property="og:type" content="website"><meta name="twitter:card" content="summary_large_image">
<link rel="canonical" href="{URL}"><link rel="manifest" href="manifest.webmanifest"><link rel="icon" href="assets/icon-192.png"><link rel="apple-touch-icon" href="assets/icon-192.png">
<link rel="stylesheet" href="assets/style.css?{version}"></head><body>
<div id="app"><header><button id="logo">Chagua</button><select id="lang"></select><button class="ic" id="snd"></button></header><main></main></div>
<noscript>Chagua needs JavaScript.</noscript>
<script src="assets/app.js?{version}"></script></body></html>
"""
worker = f"""// Keeps the game working without a connection.
const NAME = "chagua-{version}";
const FILES = ["./", "assets/style.css?{version}", "assets/app.js?{version}", "manifest.webmanifest", "assets/icon-192.png",
  ...["latin", "latin-ext", "cyrillic", "arabic"].map((s) => `assets/fonts/rubik-${{s}}-wght-normal.woff2`)];
addEventListener("install", (e) => e.waitUntil(caches.open(NAME).then((c) => c.addAll(FILES)).then(() => skipWaiting())));
addEventListener("activate", (e) => e.waitUntil(caches.keys().then((all) => Promise.all(all.filter((k) => k.startsWith("chagua-") && k !== NAME).map((k) => caches.delete(k)))).then(() => clients.claim())));
addEventListener("fetch", (e) => {{
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  // The page itself: newest first, saved copy when offline. Everything else has a version in its name.
  e.respondWith(e.request.mode === "navigate"
    ? fetch(e.request).then((r) => {{ if (r.ok) {{ const copy = r.clone(); caches.open(NAME).then((c) => c.put("./", copy)); }} return r; }}).catch(() => caches.match("./"))
    : caches.match(e.request).then((r) => r || fetch(e.request)));
}});
"""
for name, body in {"index.html": page, "sw.js": worker, "assets/app.js": script, "assets/style.css": style}.items():
    (HERE / name).write_text(body, encoding="utf-8", newline="\n")
print("built", version)
