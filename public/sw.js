// CourtLink's background helper. It shows notifications and opens the right page when one is tapped.
// It also keeps one small page to show when CourtLink is opened without a connection, instead of the
// browser's error screen. It doesn't store anything else, and pages always come from the network first.

const OFFLINE_CACHE = 'courtlink-offline-v2'
const OFFLINE_URL = '/offline.html'

// Cloudflare serves /offline.html at /offline, so the download may arrive through a redirect.
// Browsers refuse a redirected answer for a page load, so a clean copy is kept instead.
async function keepOfflinePage() {
  const cache = await caches.open(OFFLINE_CACHE)
  const res = await fetch(OFFLINE_URL, { cache: 'reload' })
  if (!res.ok) throw new Error('offline page missing')
  const clean = res.redirected ? new Response(await res.blob(), { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } }) : res
  await cache.put(OFFLINE_URL, clean)
}

self.addEventListener('install', (event) => {
  event.waitUntil(keepOfflinePage().then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys()
      await Promise.all(names.filter((n) => n.startsWith('courtlink-') && n !== OFFLINE_CACHE).map((n) => caches.delete(n)))
      // Start loading the page while this helper wakes up, so pages aren't slowed down by it.
      if (self.registration.navigationPreload) await self.registration.navigationPreload.enable()
      await self.clients.claim()
    })()
  )
})

// Only whole-page loads pass through here. Everything else goes straight to the network.
self.addEventListener('fetch', (event) => {
  if (event.request.mode !== 'navigate') return
  event.respondWith(
    (async () => {
      try {
        const preloaded = await event.preloadResponse
        if (preloaded) return preloaded
        return await fetch(event.request)
      } catch {
        return (await caches.match(OFFLINE_URL)) || Response.error()
      }
    })()
  )
})

self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch {
    data = { body: event.data ? event.data.text() : '' }
  }
  event.waitUntil(
    self.registration.showNotification(data.title || 'CourtLink', {
      body: data.body || '',
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      tag: data.tag || undefined,
      renotify: Boolean(data.tag),
      data: { url: typeof data.url === 'string' && data.url.startsWith('/') ? data.url : '/' },
    })
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = new URL(event.notification.data?.url || '/', self.location.origin).href
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      for (const win of windows) {
        if (new URL(win.url).origin === self.location.origin && 'focus' in win) {
          await win.focus()
          if ('navigate' in win) await win.navigate(url).catch(() => {})
          return
        }
      }
      await self.clients.openWindow(url)
    })()
  )
})
