// Guarda los archivos de la app en el móvil para que funcione sin internet.
// Los DATOS no pasan por aquí: están cifrados en IndexedDB y nunca salen del dispositivo.
const VERSION = 'cuaderno-1.43.2-1797247699860';
// Los pictogramas (ARASAAC) también se guardan, para usarlos sin internet
importScripts('pictos.js');
const ARCHIVOS = ['./', 'index.html', 'styles.css', 'app.js', 'pictos.js', 'storage-web.js', 'nativo.js', 'manifest.webmanifest', 'fonts/roboto.woff2',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', ...PICTOS.map(p => `pictos/${p.id}.png`)];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Al tocar un aviso: abrir (o traer al frente) la app en el recuento que toca
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const k = (e.notification.data && e.notification.data.k) || '';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => {
    const c = cs.find(x => new URL(x.url).origin === location.origin);
    if (c) { c.postMessage({ aviso: k }); return c.focus(); }
    return self.clients.openWindow('./' + (k ? '#aviso-' + k : ''));
  }));
});

// Primero la red (para recibir actualizaciones); si no hay conexión, la copia guardada.
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    fetch(req, /\/pictos\//.test(req.url) ? undefined : { cache: 'no-cache' })
      .then(res => {
        if (res.ok) { const copia = res.clone(); caches.open(VERSION).then(c => c.put(req, copia)); }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match('index.html')))
  );
});
