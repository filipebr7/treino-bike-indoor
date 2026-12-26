// Guarda uma cópia para abrir sem internet. Com internet, sempre busca a versão nova.
const CACHE = "treino-bike-1";
const ARQUIVOS = ["./", "index.html", "estilo.css", "app.js", "percurso.js", "mundo.js", "manifest.webmanifest", "icone-192.png", "vendor/three.module.min.js", "vendor/three.core.min.js", "vendor/overpass.woff2"];
self.addEventListener("install", e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQUIVOS)).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(k => k.startsWith("treino-bike-") && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const k = r.clone(); caches.open(CACHE).then(c => c.put(e.request, k)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
