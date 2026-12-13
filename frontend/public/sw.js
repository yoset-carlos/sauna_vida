// Retira únicamente la contingencia anterior; no intercepta solicitudes.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const nombres = await caches.keys();
    await Promise.all(nombres.filter(n => n.startsWith('saunavida-emergencia-')).map(n => caches.delete(n)));
    await self.registration.unregister();
  })());
});
