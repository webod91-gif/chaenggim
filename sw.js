// 인터넷이 없어도 열리게 앱 파일을 저장해 둔다. 파일을 고치면 VERSION을 올린다.
const VERSION = 'chaenggim-1.2.1';
const FILES = ['./', 'css/app.css', 'fonts/pretendard-1.3.9.woff2', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png', 'manifest.webmanifest',
  'js/app.js', 'js/keep.js', 'js/store.js', 'js/core/backup.js', 'js/core/date.js', 'js/core/ics.js', 'js/core/keep.js', 'js/core/model.js',
  'js/ui/dom.js', 'js/ui/history.js', 'js/ui/panels.js', 'js/ui/settings.js', 'js/ui/sort.js', 'js/ui/swipe.js', 'js/ui/today.js', 'js/ui/view.js'];

self.addEventListener('install', (e) => e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('chaenggim-') && k !== VERSION).map((k) => caches.delete(k))))));
self.addEventListener('message', (e) => { if (e.data === 'go') self.skipWaiting(); });
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(caches.open(VERSION).then(async (c) => (await c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true })) ?? fetch(e.request)));
});
