// Lets the page open without the internet. It always asks for the newest version first, and only
// uses the copy kept in this browser when none comes. It keeps the app's own files and nothing else.
const KEPT = 'lines-on-water-1';
const FILES = [
  './', 'water.css', 'water.mjs', 'hours.mjs', 'measure.mjs', 'scene.mjs', 'sound.mjs',
  'letters-latin.woff2', 'letters-greek.woff2', 'icon.svg', 'icon-192.png', 'icon-512.png', 'manifest.webmanifest',
  '../timer.mjs', '../sea/lines.mjs', '../sit/link.mjs', '../sit/page.mjs', '../sit/bell.mjs', '../sit/sea.mjs', '../sit/dawn.mjs', '../sit/places.mjs',
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(KEPT).then(kept => kept.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(names => Promise.all(names.filter(name => name.startsWith('lines-on-water-') && name !== KEPT).map(name => caches.delete(name))))
    .then(() => self.clients.claim()));
});

async function find(request) {
  const kept = await caches.open(KEPT);
  const copy = await kept.match(request, { ignoreSearch: true });
  const newest = fetch(request).then(response => {
    if (copy && response.ok) kept.put(request, response.clone());
    return response;
  });
  if (!copy) return newest;
  // A connection that hangs is no better than none.
  const patience = new Promise(resolve => { setTimeout(() => resolve(copy), 3000); });
  return Promise.race([newest, patience]).catch(() => copy);
}
self.addEventListener('fetch', event => {
  const { method, url } = event.request;
  if (method === 'GET' && url.startsWith(self.location.origin)) event.respondWith(find(event.request));
});
