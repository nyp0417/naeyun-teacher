// 화면 파일만 저장해 두고(빨리 열리게), 학생 정보와 사진은 저장하지 않아요.
const CACHE = 'nyt-v1';
const SHELL = ['./', './index.html', './upload-bb02122b20118e75.css', './upload-27d5eabd6ddc5bfa.js', './config.js', './manifest.webmanifest', './upload-c90330de3ba225b4.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('nyt-') && x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); } return r; }).catch(() => caches.match(e.request).then(r => r || caches.match('./index.html'))));
});
