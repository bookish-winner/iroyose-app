/* いろよせ — 電波がなくても遊べるように、全ファイルを端末に置く。中身が変わると VER も変わり、次に開いたとき新しくなる */
const VER = 'iroyose-615619556a', FILES = ["index.html", "manifest.webmanifest", "icon-180.png", "icon-192.png", "icon-512.png", "icon-mask.png", "engine.js", "com.js", "skin.js", "songs.js", "sound.js", "game.js", "fonts/DotGothic16.woff2", "fonts/MPLUS1p-Bold.woff2", "fonts/PressStart2P-Regular.ttf"];
self.addEventListener('install', e => e.waitUntil(caches.open(VER).then(c => c.addAll(['./', ...FILES].map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('iroyose-') && k !== VER).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(VER).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
