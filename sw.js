// Offline: shell + data cached on install, media cached on use (or all at once from Settings), audio ranges.
const VERSION = '1b10b443ef';
const SHELL = `shell-${VERSION}`;
const MEDIA = 'media-v1';
const CORE = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'js/main.js', 'js/util.js', 'js/icons.js', 'js/data.js', 'js/store.js', 'js/srs.js', 'js/lang.js', 'js/ui.js', 'js/why.js', 'js/transfer.js',
  'js/screens/today.js', 'js/screens/trainer.js', 'js/screens/run.js', 'js/screens/tests.js', 'js/screens/exam.js',
  'js/screens/book.js', 'js/screens/profile.js', 'js/screens/welcome.js',
  'fonts/manrope-latin.woff2', 'fonts/manrope-latin-ext.woff2', 'fonts/manrope-cyrillic.woff2',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-180.png', 'icons/favicon-64.png',
  'vendor/qrcode.js', 'vendor/jsQR.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(SHELL);
    await c.addAll(CORE.map((u) => new Request(u, { cache: 'reload' })));
    const files = await (await fetch('data/files.json', { cache: 'reload' })).json();
    await c.put('data/files.json', new Response(JSON.stringify(files), { headers: { 'Content-Type': 'application/json' } }));
    const list = files.data.slice();
    const work = async () => { while (list.length) { const u = list.shift(); const r = await fetch(u, { cache: 'reload' }); if (r.ok) await c.put(u, r); } };
    await Promise.all(Array.from({ length: 6 }, work));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('shell-') && k !== SHELL) await caches.delete(k);
    await self.clients.claim();
  })());
});

const isMedia = (p) => p.includes('/img/') || p.includes('/audio/');

async function rangeResponse(req, full) {
  const range = req.headers.get('range');
  if (!range) return full;
  const buf = await full.arrayBuffer();
  const m = /bytes=(\d*)-(\d*)/.exec(range);
  const size = buf.byteLength;
  let start = m && m[1] ? +m[1] : 0;
  let end = m && m[2] ? +m[2] : size - 1;
  if (m && !m[1] && m[2]) { start = size - +m[2]; end = size - 1; }
  end = Math.min(end, size - 1);
  return new Response(buf.slice(start, end + 1), { status: 206, statusText: 'Partial Content', headers: {
    'Content-Type': full.headers.get('Content-Type') || 'audio/mpeg', 'Content-Range': `bytes ${start}-${end}/${size}`,
    'Content-Length': String(end - start + 1), 'Accept-Ranges': 'bytes' } });
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  const path = url.pathname;
  if (isMedia(path)) {
    e.respondWith((async () => {
      const key = new Request(url.href.split('#')[0].split('?')[0]);
      const media = await caches.open(MEDIA);
      let hit = await media.match(key);
      if (!hit) {
        try {
          const r = await fetch(key);
          if (r.ok && r.status === 200) { await media.put(key, r.clone()); hit = r; } else return r;
        } catch { return new Response('', { status: 504 }); }
      }
      return path.includes('/audio/') ? rangeResponse(req, hit) : hit;
    })());
    return;
  }
  e.respondWith((async () => {
    const shell = await caches.open(SHELL);
    const key = url.pathname.endsWith('/') ? new Request(url.origin + url.pathname + 'index.html') : new Request(url.origin + url.pathname);
    const hit = await shell.match(key) || await shell.match(req, { ignoreSearch: true });
    if (hit) return hit;
    try {
      const r = await fetch(req);
      if (r.ok && (path.includes('/data/') || path.endsWith('.js') || path.endsWith('.css'))) shell.put(key, r.clone());
      return r;
    } catch {
      if (req.mode === 'navigate') return (await shell.match('index.html')) || new Response('Нет сети', { status: 503 });
      return new Response('', { status: 504 });
    }
  })());
});
