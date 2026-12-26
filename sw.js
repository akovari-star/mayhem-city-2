// Offline copy of the installed game. scripts/package.mjs fills in the version
// and the file list. A new version is stored in the background and takes over
// the next time the game starts, never during a drive.
const VERSION = 'mayhem-city-2-f6b26a8b5eca'
const FILES = ["./","./assets/index-Ccmq2U4Q.css","./assets/index-Cqu5ao63.js","./icon-180.png","./icon-192.png","./icon-512.png","./icon-maskable-512.png","./manifest.webmanifest"]

self.addEventListener('install', event => {
  event.waitUntil(
    caches
      .open(VERSION)
      .then(cache => cache.addAll(FILES.map(file => new Request(file, { cache: 'no-cache' }))))
  )
})
self.addEventListener('activate', event => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith('mayhem-city-2-') && key !== VERSION) await caches.delete(key)
      await self.clients.claim()
    })()
  )
})
// The phone may clear the stored files and keep this worker. Whatever the page
// then loads from the network is stored again.
const KEEP = new Set(FILES.map(file => new URL(file, location.href).href))
self.addEventListener('fetch', event => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== location.origin) return
  event.respondWith(
    (async () => {
      const cache = await caches.open(VERSION)
      const stored = await cache.match(request, { ignoreSearch: true })
      if (stored) return stored
      const answer = await fetch(request)
      const name = url.origin + url.pathname
      if (answer.ok && !answer.redirected && KEEP.has(name)) event.waitUntil(cache.put(name, answer.clone()))
      return answer
    })()
  )
})
