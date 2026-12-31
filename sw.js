/* =========================================================
   김경영 요리연구소 · 사장님 톡 — 서비스 워커 (PWA)
   ---------------------------------------------------------
   · 설치: 핵심 정적 파일만 미리 캐시해 둡니다 (실패해도 설치 계속).
   · 요청: 같은 출처(same-origin) GET 요청만 '네트워크 우선'으로 처리합니다.
       - 항상 네트워크에서 최신 파일(app.js·style.css·index.html 등)을 먼저 받아옵니다.
       - 받아온 성공 응답만 캐시에 덮어써서, 코드를 새로 올리면 즉시 반영됩니다.
       - 오프라인이거나 네트워크가 실패할 때만 캐시로 대신 응답합니다.
   · Supabase API(다른 출처) · POST 등 쓰기 요청은 전혀 가로채지 않습니다.
   ========================================================= */
const CACHE_NAME = 'boss-talk-v2.19.0';
const CORE_ASSETS = [
  './',
  './index.html',
  './style.css',
  './store-control.css',
  './layout-v2140.css',
  './config.js',
  './dashboard.js',
  './menu-catalog.js',
  './store-control.js',
  './app.js',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon-180.png'
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => {
        // 설치 시에는 HTTP 캐시를 건너뛰고(no-cache) 항상 최신 파일을 받아 둡니다.
        const requests = CORE_ASSETS.map((url) => new Request(url, { cache: 'no-cache' }));
        return Promise.all(requests.map((req) => cache.add(req).catch(() => undefined)));
      })
      .catch(() => undefined)
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key.startsWith('boss-talk-') && key !== CACHE_NAME) // 예전 boss-talk-v1 등 이전 캐시 이름 삭제
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
      .catch(() => undefined)
  );
});

// v2.16.0: 새 버전 배너의 [지금 새로고침]이 보낸 SKIP_WAITING 메시지에 바로 응답합니다
self.addEventListener('message', (event) => {
  const data = event && event.data;
  if (data && (data.type === 'SKIP_WAITING' || data === 'SKIP_WAITING')) {
    self.skipWaiting();
  }
});

// v2.18.0: 휴대폰 웹 푸시 — 워커(pywebpush)가 보낸 알림을 표시합니다.
//   payload: { title, body, url, tag, kind, postId, commentId }
self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    try { data = { body: event.data ? event.data.text() : '' }; } catch (e2) { data = {}; }
  }
  const title = data.title || '사장님 톡 새 알림';
  const options = {
    body: data.body || '새 알림이 왔어요.',
    icon: './icons/icon-192.png',
    badge: './icons/icon-192.png',
    tag: data.tag || 'boss-talk-notification',
    renotify: true,
    data: { url: data.url || './', kind: data.kind || 'comment', postId: data.postId || null, commentId: data.commentId || null }
  };
  event.waitUntil(self.registration.showNotification(title, options).catch(() => undefined));
});

// v2.18.0: 알림을 누르면 해당 글(/#post/{id})을 열거나 이미 열린 창으로 이동합니다.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const raw = (event.notification.data && event.notification.data.url) || './';
  let target;
  try {
    target = new URL(raw, self.location.origin + '/').href;
  } catch (e) {
    target = self.location.origin + '/';
  }
  event.waitUntil((async () => {
    try {
      const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of wins) {
        if (client.url && client.url.indexOf(self.location.origin) === 0) {
          try { await client.focus(); } catch (e) { /* 무시 */ }
          if (client.url !== target && 'navigate' in client) {
            try { await client.navigate(target); return; } catch (e) { /* 무시 */ }
          }
          if (client.url === target) return;
        }
      }
      await self.clients.openWindow(target);
    } catch (e) {
      /* 무시 */
    }
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  let url;
  try { url = new URL(req.url); } catch (e) { return; }
  // 외부 출처(Supabase API, CDN 폰트 등)는 서비스 워커가 개입하지 않습니다.
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(req, { cache: 'no-cache' })
      .then((res) => {
        if (res && res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE_NAME)
            .then((cache) => cache.put(req, copy))
            .catch(() => undefined);
        }
        return res;
      })
      .catch(() =>
        caches.match(req).then((cached) => {
          if (cached) return cached;
          if (req.mode === 'navigate') {
            return caches.match('./index.html').then((page) => page || offlineResponse());
          }
          return offlineResponse();
        })
      )
  );
});

function offlineResponse() {
  return new Response('오프라인 상태예요. 인터넷에 연결한 뒤 다시 열어 주세요.', {
    status: 503,
    headers: { 'Content-Type': 'text/plain; charset=utf-8' }
  });
}
