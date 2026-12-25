// Guarda la app para abrirla sin internet y recibe lo que se comparte desde otras apps.
const V = 'mussc-v27';
const BASE = [
  './',
  'app.html',
  'css/app.css',
  'fonts/gabarito.woff2',
  'fonts/figtree.woff2',
  'vendor/conexion.js',
  'vendor/osmd.js',
  'img/icono.svg',
  'img/icono-192.png',
  'manifest.webmanifest',
  ...[
    'musica',
    'motor',
    'datos',
    'audio',
    'letra',
    'arma',
    'oido',
    'video',
    'arreglo',
    'armonia',
    'lienzo',
    'canto',
    'voz',
    'partitura',
    'pistas',
    'nube',
    'pdf',
    'practica',
    'app',
  ].map(n => `js/${n}.js`),
];
self.addEventListener('install', e =>
  e.waitUntil(
    caches
      .open(V)
      .then(c => c.addAll(BASE.map(u => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  ),
);
self.addEventListener('activate', e =>
  e.waitUntil(
    caches
      .keys()
      .then(ks => Promise.all(ks.filter(k => /^(sala|mussc)-/.test(k) && k !== V).map(k => caches.delete(k))))
      .then(() => self.clients.claim()),
  ),
);
// Aislar la página permite usar varios núcleos al escuchar la canción, sin estorbar a los videos incrustados
const aisla = r => {
  if (!r || r.type === 'opaque' || !/html|javascript/.test(r.headers.get('content-type') || '')) return r;
  const h = new Headers(r.headers);
  h.set('Document-Isolation-Policy', 'isolate-and-credentialless');
  h.set('Cross-Origin-Embedder-Policy', 'credentialless');
  if (/html/.test(h.get('content-type'))) h.delete('Cross-Origin-Embedder-Policy');
  return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h });
};
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (u.origin !== location.origin) return;
  if (e.request.method === 'POST' && u.pathname.endsWith('/compartir')) {
    e.respondWith(
      (async () => {
        const f = await e.request.formData(),
          a = f.get('audio'),
          c = await caches.open('compartido');
        await c.put(
          'datos',
          new Response(JSON.stringify({ title: f.get('title'), text: f.get('text'), url: f.get('url'), nombre: a?.name })),
        );
        if (a?.size) await c.put('archivo', new Response(a));
        return Response.redirect('./app.html#compartido', 303);
      })(),
    );
    return;
  }
  // El APK entrega el audio compartido a los pedidos que hace este archivo, no a los que deja pasar
  if (u.pathname.includes('/_compartido/')) return e.respondWith(fetch(e.request));
  // los modelos pesan mucho: los guarda aparte quien los usa
  if (e.request.method !== 'GET' || u.pathname.includes('/modelos/')) return;
  // Primero la red, para tener siempre la última versión; si no hay, lo guardado
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' })
      .then(r => {
        if (r.ok && r.status === 200) {
          const k = r.clone();
          e.waitUntil(caches.open(V).then(c => c.put(e.request, k)));
        }
        return r;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
      .then(aisla),
  );
});
