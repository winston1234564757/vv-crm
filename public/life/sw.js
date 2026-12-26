const CACHE = 'life-os-shell-v2';
const SHELL = [
  '/life/manifest.webmanifest',
  '/life/icons/icon-192.png',
  '/life/icons/icon-512.png',
  '/life/icons/icon-maskable-512.png',
];

const OFFLINE_HTML = `<!doctype html>
<html lang="uk">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Немає зʼєднання · Life OS</title>
</head>
<body>
  <main>
    <h1>Немає зʼєднання з сервером</h1>
    <p>Перевірте інтернет і спробуйте ще раз. Дані у вебі офлайн не зберігаються.</p>
    <form method="get"><button type="submit">Повторити</button></form>
  </main>
</body>
</html>`;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('life-os-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  if (req.mode === 'navigate') {
    // Never cache or serve cached authenticated HTML pages; offline is user-independent.
    event.respondWith(
      fetch(req).catch(
        () =>
          new Response(OFFLINE_HTML, {
            status: 503,
            headers: {
              'Content-Type': 'text/html; charset=utf-8',
              'Cache-Control': 'no-store',
            },
          })
      )
    );
    return;
  }

  const isStatic =
    url.pathname.startsWith('/_next/static/') ||
    url.pathname.startsWith('/life/icons/') ||
    url.pathname === '/life/manifest.webmanifest';
  if (!isStatic) return;

  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(req, copy));
        }
        return res;
      });
    })
  );
});
