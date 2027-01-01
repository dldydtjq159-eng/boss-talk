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
const CACHE_NAME = 'boss-talk-v2.33.1';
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
// v2.25.0: 앱이 보낸 🌙 방해금지 시간 설정(BT_QUIET_HOURS)을 받아 캐시에 보관합니다.
//   (서비스 워커는 localStorage 를 읽을 수 없어서 Cache Storage 에 미러링해 둡니다)
self.addEventListener('message', (event) => {
  const data = event && event.data;
  if (data && (data.type === 'SKIP_WAITING' || data === 'SKIP_WAITING')) {
    self.skipWaiting();
    return;
  }
  if (data && data.type === 'BT_QUIET_HOURS') {
    const job = writeQuietConfig(data.config).catch(() => undefined);
    if (event && typeof event.waitUntil === 'function') event.waitUntil(job);
  }
});

/* =========================================================
   v2.25.0 🌙 방해금지 시간 (KST 기준)
   - localStorage 'bossTalk.quietHours.v1' → { enabled, start: 'HH:MM', end: 'HH:MM' }
   - isQuietHour(now, cfg): 지금 시각이 방해금지 시간에 들어 있으면 true
     · 자정을 넘는 구간(기본 23:00~08:00)과 같은 날 구간(예: 01:00~08:00) 모두 지원
     · 시작 = 종료면 방해금지 없음(false)
   ========================================================= */
const QUIET_PREFS_CACHE = 'bt-prefs-quiet-v1';
const QUIET_PREFS_URL = '/__bt_quiet_hours__';
let quietConfigMemory = null;
let quietNowOverride = null; // 테스트용 시각 고정 (운영에서는 항상 null → new Date())

function normalizeQuietConfig(cfg) {
  if (!cfg || typeof cfg !== 'object') return null;
  const hhmm = (v, fb) => {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(v == null ? '' : v).trim());
    if (!m) return fb;
    const h = Number(m[1]);
    const mi = Number(m[2]);
    if (!(h >= 0 && h <= 23 && mi >= 0 && mi <= 59)) return fb;
    return (h < 10 ? '0' : '') + h + ':' + (mi < 10 ? '0' : '') + mi;
  };
  return { enabled: cfg.enabled === true, start: hhmm(cfg.start, '23:00'), end: hhmm(cfg.end, '08:00') };
}

function quietMinutesOf(hhmm) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || ''));
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

// KST(UTC+9) 기준 자정부터 몇 분 지났는지 (0~1439)
function kstMinutesOf(now) {
  const d = (now instanceof Date) ? now : (now != null ? new Date(now) : new Date());
  const ms = d.getTime();
  if (!Number.isFinite(ms)) return null;
  const k = new Date(ms + 9 * 60 * 60 * 1000);
  return k.getUTCHours() * 60 + k.getUTCMinutes();
}

function isQuietHour(now, cfg) {
  const c = normalizeQuietConfig(cfg);
  if (!c || !c.enabled) return false;
  const cur = kstMinutesOf(now);
  const s = quietMinutesOf(c.start);
  const e = quietMinutesOf(c.end);
  if (cur == null || s == null || e == null) return false;
  if (s === e) return false;
  if (s < e) return cur >= s && cur < e; // 같은 날 구간 (예: 01:00~08:00)
  return cur >= s || cur < e;             // 자정을 넘는 구간 (기본 23:00~08:00)
}

async function readQuietConfig() {
  if (quietConfigMemory) return quietConfigMemory;
  try {
    if (typeof caches !== 'undefined') {
      const cache = await caches.open(QUIET_PREFS_CACHE);
      const res = await cache.match(QUIET_PREFS_URL);
      if (res) {
        quietConfigMemory = normalizeQuietConfig(await res.json());
        return quietConfigMemory;
      }
    }
  } catch (e) { /* 무시 */ }
  return null;
}

async function writeQuietConfig(cfg) {
  quietConfigMemory = normalizeQuietConfig(cfg);
  try {
    if (typeof caches !== 'undefined') {
      const cache = await caches.open(QUIET_PREFS_CACHE);
      if (quietConfigMemory) {
        await cache.put(QUIET_PREFS_URL, new Response(JSON.stringify(quietConfigMemory), {
          headers: { 'Content-Type': 'application/json' }
        }));
      } else {
        await cache.delete(QUIET_PREFS_URL);
      }
    }
  } catch (e) { /* 무시 */ }
  return quietConfigMemory;
}

// 테스트·디버그용: sw.js 를 페이지에서 불러와 순수 함수를 직접 검증할 수 있게 노출
self.__btQuiet = {
  normalizeQuietConfig,
  quietMinutesOf,
  kstMinutesOf,
  isQuietHour,
  readQuietConfig,
  writeQuietConfig,
  setNow: (v) => { quietNowOverride = (v == null ? null : new Date(v)); },
  reset: () => { quietConfigMemory = null; quietNowOverride = null; }
};

// v2.18.0: 휴대폰 웹 푸시 — 워커(pywebpush)가 보낸 알림을 표시합니다.
//   payload: { title, body, url, tag, kind, postId, commentId }
// v2.25.0: 🌙 방해금지 시간이면 알림을 표시하지 않습니다 (배지도 남기지 않음).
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
  event.waitUntil((async () => {
    try {
      const quiet = await readQuietConfig();
      const now = quietNowOverride || new Date();
      if (quiet && isQuietHour(now, quiet)) return; // 🌙 방해금지 시간 — 알림 표시 안 함
    } catch (e) { /* 무시: 설정을 읽지 못하면 평소처럼 알림을 표시 */ }
    await self.registration.showNotification(title, options).catch(() => undefined);
  })());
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
