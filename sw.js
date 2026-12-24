/* TrailLog Pro — guarda la app en el dispositivo para que abra sin conexión. No toca tus datos ni las peticiones a otros sitios. */
const VERSION = '2026.12.35';
const CACHE = 'traillog-pro-' + VERSION;
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'icon-v2-192.png', 'icon-v2-512.png', 'icon-v2-maskable-512.png', 'icon-v2-180.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('traillog-pro-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // intervals.icu y cualquier otro sitio: sin intervenir
  if (req.mode === 'navigate') {
    // La página: primero la red (para recibir versiones nuevas), pero sin esperarla más de 3 s: con poca cobertura
    // (en el monte) la red puede no contestar nunca y la app se quedaba en blanco. Pasado ese tiempo, o sin conexión,
    // se abre la copia guardada; si la red contesta después, la copia se actualiza para la próxima vez.
    // 'no-cache': pregunta siempre al servidor si cambió (barato: responde «sin cambios»), sin fiarse de la copia de 10 minutos de GitHub Pages.
    const net = fetch(req, { cache: 'no-cache' }).then((res) => {
      if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put('index.html', copy)); }
      return res;
    });
    const saved = () => caches.match('index.html').then((r) => r || caches.match('./'));
    e.respondWith(new Promise((resolve) => {
      let done = false;
      const give = (r) => { if (!done && r) { done = true; resolve(r); } };
      const timer = setTimeout(() => saved().then(give), 3000); // si aún no hay copia guardada, se sigue esperando a la red
      net.then((res) => { clearTimeout(timer); give(res); })
        .catch(() => { clearTimeout(timer); saved().then((r) => { if (r) give(r); else { done = true; resolve(Response.error()); } }); });
    }));
    e.waitUntil(net.catch(() => {})); // que el service worker siga vivo hasta guardar la versión nueva
    return;
  }
  e.respondWith(caches.match(req).then((hit) => hit || fetch(req)));
});
