const CACHE_NAME = 'saunavida-emergencia-v1';
const ASSETS = [
  '/emergencia.html'
];

// Instalar el Service Worker y guardar en caché el archivo de emergencia
self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(ASSETS);
    })
  );
  self.skipWaiting();
});

// Activar y reclamar clientes
self.addEventListener('activate', (e) => {
  e.waitUntil(self.clients.claim());
});

// Interceptar peticiones y servir desde el caché si la red falla
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  
  // Solo interceptar la ruta de emergencia.html
  if (url.pathname === '/emergencia.html') {
    e.respondWith(
      fetch(e.request).catch(() => {
        return caches.match('/emergencia.html');
      })
    );
  }
});
