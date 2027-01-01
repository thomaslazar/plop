// Offline play, latest version when online. Only `install` fills the cache, so that it always holds one whole version.
// The deployment puts the commit into the name of the cache and of src/ and style.css: such a file never changes and
// comes from the cache at once, as do the fonts. All others come from the server, past the browser's own cache, and from the cache when
// offline or when no answer arrives within 3 s.
const CACHE = 'plop-dev';
const SHELL = ['./', 'index.html', 'style.css', 'manifest.webmanifest', 'lang/de.json', 'lang/en.json',
  'src/aim.js', 'src/body.js', 'src/cats.js', 'src/core.js', 'src/draw.js', 'src/ears.js', 'src/lang.js',
  'src/loop.js', 'src/merge.js',
  'src/music/compose.js', 'src/music/drums.js', 'src/music/instruments.js', 'src/music/melody.js',
  'src/music/notes.js', 'src/music/player.js', 'src/music/rng.js', 'src/music/toys.js',
  'src/plays.js', 'src/scene.js', 'src/sound.js', 'src/soundtrack.js', 'src/speed.js',
  'src/styles/cat.js', 'src/styles/clouds.js',
  'src/styles/diary.js', 'src/styles/goo.js', 'src/styles/index.js', 'src/styles/sweets.js',
  'src/styles/window.js', 'src/themes.js', 'src/ui.js',
  'sounds/pops.wav',
  'fonts/baloo2.woff2', 'fonts/patrickhand.woff2',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, {cache: 'no-cache'})))));
  self.skipWaiting();
});
// The origin is shared with the sibling games: only caches of Plop may go.
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(names => Promise.all(names.filter(n => n.startsWith('plop-') && n !== CACHE).map(n => caches.delete(n))))
  .then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith((async () => {
    const kept = await caches.match(url.origin + url.pathname, {cacheName: CACHE});  // whatever the query string
    if (kept && /-[0-9a-f]{40}[/.]|\/fonts\//.test(url.pathname)) return kept;
    const stop = new AbortController(), timer = kept && setTimeout(() => stop.abort(), 3000);
    // By URL, as requests for a page take no options.
    try { return await fetch(e.request.url, {cache: 'no-cache', signal: stop.signal}); }
    catch { return kept ?? Response.error(); }
    finally { clearTimeout(timer); }
  })());
});
