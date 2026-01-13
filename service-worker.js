const CACHE_NAME = "running-calc-v1";

// Archivos “app shell”
const APP_SHELL = [
  "./",
  "./index.html",
  "./styles.css",
  "./app.js",
  "./manifest.webmanifest",
  "./i18n/es.json",
  "./i18n/en.json",
  "./i18n/gl.json",
  "./i18n/eu.json",
  "./i18n/ca.json",
  "./i18n/fr.json",
  "./i18n/pt.json"
];

// Instala y precachea
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL))
  );
  self.skipWaiting();
});

// Activa y limpia caches viejas
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.map((k) => (k !== CACHE_NAME ? caches.delete(k) : null)))
    )
  );
  self.clients.claim();
});

// Estrategia:
// - Para navegación (HTML): network-first con fallback a cache
// - Para assets: cache-first con fallback a red
self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);

  // solo mismo origen (GitHub Pages)
  if (url.origin !== location.origin) return;

  // Navegación
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put("./", copy));
          return res;
        })
        .catch(() => caches.match("./"))
    );
    return;
  }

  // Assets / JSON
  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        return res;
      });
    })
  );
});
