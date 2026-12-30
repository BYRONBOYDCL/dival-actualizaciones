// Service worker de DIVAL (versión web / iPhone).
// Guarda la app para usarla sin internet. Siempre intenta traer lo más nuevo primero,
// así cada vez que se abre con internet queda con la última versión.
var CACHE = 'dival-7.1';
var ARCHIVOS = ["./", "conteo.js", "desh.js", "fondo.jpg", "fonts/LICENSE-Inter.txt", "fonts/inter-latin-400-normal.woff2", "fonts/inter-latin-600-normal.woff2", "fonts/inter-latin-800-normal.woff2", "icono-180.png", "icono-192.png", "icono-512.png", "icono-maskable-512.png", "index.html", "lib/leaflet.css", "lib/leaflet.js", "logo.svg", "logo_vertical.svg", "manifest.json", "revision.js", "suma.js", "terreno.js", "web.js", "western.js"];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(ARCHIVOS); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request).then(function (r) {
      var copia = r.clone();
      caches.open(CACHE).then(function (c) { c.put(e.request, copia); });
      return r;
    }).catch(function () { return caches.match(e.request, { ignoreSearch: true }); })
  );
});
