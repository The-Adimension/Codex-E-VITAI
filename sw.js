const CACHE_NAME = 'vitai-v3-cache-v1';
const urlsToCache = [
  './',
  './index.html',
  './styles/main.css',
  './scripts/main.js'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(urlsToCache))
      .catch(error => console.warn('Service worker cache failed:', error))
  );
});

self.addEventListener('fetch', event => {
  // Simple network-first, fallback-to-cache strategy for basic offline support
  event.respondWith(
    fetch(event.request).catch(() => caches.match(event.request))
  );
});