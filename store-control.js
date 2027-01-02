/* =========================================================
   boss-talk · 매장 ON·OFF 관리 패널 (store-control.js)
   ---------------------------------------------------------
   · 관리자 전용 탭 '매장 ON·OFF' 의 화면과 저장 로직을 담당하는 독립 모듈.
   · 상단 서브탭: [영업 ON·OFF] | [메뉴 · 옵션 품절]
       - 영업 ON·OFF: 전체 일괄 적용 바(시작~종료·상태·프리셋),
                     매장별 시작/종료 시간(startAt/endAt)·메모·ON/OFF,
                     24시간 전체 임시중지.
       - 메뉴 · 옵션 품절: 배민 4개 매장의 공개 메뉴·옵션 카탈로그(menu-catalog.js)로
                           메뉴/옵션별 판매중·품절 토글.
   · app.js 가 mount(options) 로 세션·관리자 여부·Supabase 설정을 넘겨줍니다.
   · 저장소: Supabase public.store_controls 테이블
       - 읽기: RPC get_store_controls_as_admin(p_token)
       - 쓰기: RPC save_store_controls_as_admin(p_token, p_payload)
     테이블/함수가 아직 없으면(PGRST202·PGRST205) 이 브라우저 localStorage 로
     안전하게 폴백합니다.
   · v2.14.4 자동 저장: 스위치·품절·시간·메모 등 설정을 바꾸면 저장 버튼 없이도
     약 0.8초 디바운스 뒤 기존 save_store_controls_as_admin RPC 로 자동 저장합니다.
     화면 상단 바에 `자동 저장 중…` → `저장됨 · 5분 내 자동 반영 (시각)` / `자동 저장 실패 · 다시 시도`
     를 표시하고, 저장 요청 중 추가 변경이 있으면 완료 후 자동으로 다시 저장합니다.
   · v2.14.4 매장 목록: 쿠팡이츠 미승인 찜닭연구소 2곳(1073564·1080322)을 제거해
     배민 4곳 · 쿠팡이츠 3곳 · 땡겨요 1곳 = 8곳. DB payload 에 옛 키가 남아 있어도
     normalizePayload 가 STORES 기준으로만 읽으므로 안전하게 무시합니다.
   · payload 확장 필드 (기존 필드는 그대로 유지)
       stores[key].startAt / endAt : 'YYYY-MM-DDTHH:mm' (현지 벽시계, KST)
       appliedTimes[key]           : 마지막 반영된 { startAt, endAt }
       soldOutMenus[shopId]        : [품절 메뉴명, ...]
       soldOutOptions[shopId][gid] : [품절 옵션명, ...]
       appliedSoldOutMenus/Options : 마지막 반영된 품절 상태 ('적용 대기' 계산용)
     RPC 가 저장 시 public.store_controls.updated_at 을 갱신하므로 5분 자동 감지
     스케줄(check.sh → get_store_controls_updated_at)이 함께 감지합니다.
   · 공개 저장소에는 공개 메뉴판 정보(메뉴명·옵션명·판매가·기본 품절값)만 들어가고, 내부 운영·계정 데이터는 들어가지 않습니다.
   · v2.16.1 `전체 마감` 버그 수정:
       - 이미 마감 OFF이고 지난 마감 기간이 남아 있는 상태에서 `전체 마감`을 누르면 open 만
         false 로 두어 isDirty() 가 false 가 되고 RPC 를 보내지 않아 5분 자동 감지가 깨어나지 않았습니다.
       - 이제 `전체 마감`은 마감 기간(지금 ~ 다음 10:00 오픈 시각)을 새로 채우고 updatedAt 을
         갱신한 뒤 `scheduleAutosave({ force: true })` 로 isDirty() 와 무관하게 저장합니다.
       - 저장을 예약하지 못했을 때는 '자동으로 저장돼요' 토스트를 띄우지 않습니다.
   · v2.23.0 추가 (2탄 2차 — 매장 운영)
       - ⚡ 자주 쓰는 휴무 프리셋(applyHolidayPreset): 1시간 쉬기 · 3시간 쉬기 ·
         오늘 마감(내일 10:00까지) · 지금 바로 오픈 — 선택한 매장(또는 전체 8곳)에 한 번에
         적용하고 기존 자동 저장 경로(force → updated_at 갱신)로 바로 저장. 실패 시 롤백 없이 에러 안내.
       - ⏰ 브레이크타임 원터치 토글(배민 4곳): payload.breakTimes[shopKey] = { enabled, start:'HH:MM', end:'HH:MM' },
         적용 기준 appliedBreakTimes[shopKey] (하위 호환: 없으면 아무것도 안 함 · 기본 18:00~21:00).
       - 📢 품절 메뉴 한눈 모음(#scSoldOutDigest): soldOutMenus/soldOutOptions 의 현재 품절 항목 모음.
       - ⏳ 품절 자동 해제 시각(payload.soldOutUntil[shopId][메뉴명] = 'YYYY-MM-DDTHH:mm' 선택 필드):
         HH:MM 자동 해제·남은 시간 표시, 기한이 지나면 '기한 지남' 강조(자동으로 지우지 않음).
   · v2.33.0 추가 (메뉴·옵션 품절 사용성)
       - 🔎 품절 요약 칩(품절 메뉴 N · 품절 옵션 N · 적용 대기 N건)을 <button> 으로 만들어 누르면
         해당 모드로 전환하고 그 항목 행으로 스크롤 이동 + 1.9초 강조(performSoldOutJump).
         현재 매장 필터·검색어 때문에 안 보이면 검색어를 비우고 '전체 N곳'으로 자동 전환.
         0개면 이동 없이 토스트('품절된 메뉴가 없어요' 등). 같은 칩을 다시 누르면 다음 항목으로 순환.
         📢 품절 메뉴 한눈 모음(#scSoldOutDigest)의 항목을 눌러도 같은 이동 헬퍼로 이동.
       - 🔄 새로고침(#scSoRefresh): 저장 안 된 변경(자동 저장 디바운스 포함)을 먼저 flush 한 뒤
         get_store_controls_as_admin 을 다시 읽어 최신 soldOutMenus/Options·appliedSoldOutMenus/Options 반영.
         결과를 #scSoRefreshStatus 한 줄 + 토스트로 안내:
         ✅ 방금 바뀐 N건이 실제로 반영됐어요! / ⏳ 아직 반영 대기 N건 — 5분 자동 반영 후 다시 눌러 확인해 주세요 /
         최신 상태예요 — 적용 대기 없음 / 실패 시 현재 화면 유지 + 실패 토스트.
   · v2.33.1 추가 (품절 메뉴·옵션 모아보기)
       - [메뉴 | 옵션 | 품절만 N] 3단 모드 탭(#scSoModeSoldOut).
       - state.soUi.mode = 'soldout' → 판매중 항목은 숨기고 품절된 메뉴·옵션만
         🍽️ 품절 메뉴 (N) · 🧩 품절 옵션 (N) 두 섹션으로 모아서 렌더링.
         각 행은 매장명(·옵션그룹명) 태그·가격·적용 대기 배지·자동 해제 시각·토글 스위치 그대로,
         여기서 토글을 끄면(판매중) 즉시 목록에서 빠지고 카운트가 갱신됩니다.
       - 매장 필터(#scSoChips)·검색어(#scSoSearch)가 품절만 모드에도 적용.
       - 0건이면 '지금 품절된 메뉴·옵션이 없어요.' / 필터·검색 결과 0건이면
         '선택한 조건에 맞는 품절 항목이 없어요.' + [필터 초기화] 버튼.
       - 품절만 모드에서 '전체 판매중'은 현재 보이는 품절 메뉴·옵션만 판매중으로.
       - v2.33.0 호환: 요약 칩·한눈 모음 클릭 시 soldout 모드에서 해당 품절 항목이
         바로 보이면 그대로 이동·강조, 아니면 기존처럼 메뉴/옵션 모드로 전환해 이동.
   · v2.33.2 추가 (품절 7일 안내 · 지금 품절 한눈에)
       - 기본 품절 기간 7일(1주일) 안내: 메뉴·옵션 품절 탭 안내 문구(.sc-so-hint)와
         요청 문구(buildRequestText)에 '배민 기본 품절 기간 7일(1주일) · 쿠팡이츠는
         품절 시 숨김 / 해제 시 숨김 해제(판매 중)' 한 줄 표시. '품절만' 섹션 헤더와
         #scSoNowBar 에도 '기본 7일' 작은 배지.
       - #scSoNowBar (지금 품절 요약 바): 품절 항목이 1개 이상일 때만 .sc-summary 아래에
         표시. 현재 매장 필터 기준 품절 메뉴·옵션 이름 칩을 한눈에 나열하고 오른쪽
         '품절만 보기 →'(#scSoNowGo)로 품절만 모드 전환 + 목록 맨 위로 이동.
         칩을 누르면 v2.33.0 performSoldOutJump 로 해당 행 스크롤·강조.
         5개 초과면 '외 N건 더보기'(#scSoNowFold)로 접기/펼치기(펼침 max-height 스크롤).
       - 품절 토글(판매중 → 품절) 직후 토스트에 '품절만 보기 →' 액션 버튼(notify 3번째 인자
         { label, onClick } → app.js toast) + 적용된 항목 이름·현재 품절 메뉴/옵션 수 안내,
         #scSoNowBar 즉시 갱신 + 1.8초 강조(.is-flash).
   ========================================================= */
(function () {
  'use strict';

  var TAB_NAME = '매장 ON·OFF';
  var RPC_GET = 'get_store_controls_as_admin';
  var RPC_SAVE = 'save_store_controls_as_admin';
  var LS_KEY = 'bossTalk.storeControl.v1';
  var MEMO_MAX = 80;
  var AUTO_DELAY = 800; // v2.14.4 자동 저장 디바운스(ms)
  /* v2.23.0 — 브레이크타임 대상(배민 4곳) · 기본 시간 · 휴무 프리셋 */
  var BREAK_KEYS = ['baemin:14965894', 'baemin:14965895', 'baemin:14843749', 'baemin:14998861'];
  var BREAK_DEFAULT = { start: '18:00', end: '21:00' };
  var HOLIDAY_PRESETS = {
    '1h': { label: '1시간 쉬기', openState: false, mins: 60 },
    '3h': { label: '3시간 쉬기', openState: false, mins: 180 },
    'today': { label: '오늘 마감(내일 10:00까지)', openState: false, until10: true },
    'open': { label: '지금 바로 오픈', openState: true }
  };
  /* v2.26.0 ⏰ 예약 마감·오픈 — 관리자가 정한 시각에 매장을 자동 마감/오픈하는 예약
     · 저장소: Supabase public.store_schedules (RLS 잠금) + 관리자 토큰 RPC
       list_store_schedules_as / create_store_schedule_as / cancel_store_schedule_as
     · 실제 매장 반영은 5분 간격 자동 반영 스케줄이 get_due_store_schedules 로 due 를 확인해 처리합니다.
       (사이트는 예약 목록 관리만 — 배민·쿠팡을 직접 건드리지 않음)
     · 미리보기/DB 미설치 시 localStorage 'bossTalk.storeSchedules.v1' 로 안전하게 폴백 */
  var RPC_SCHED_LIST = 'list_store_schedules_as';
  var RPC_SCHED_CREATE = 'create_store_schedule_as';
  var RPC_SCHED_CANCEL = 'cancel_store_schedule_as';
  var LS_SCHED_KEY = 'bossTalk.storeSchedules.v1';
  var SCHED_ACTIONS = { close: '마감', open: '오픈' };
  var SCHED_STATUS = { pending: '[예정]', done: '[완료]', failed: '[실패]', canceled: '[취소]' };
  var KST_OFFSET_MS = 9 * 60 * 60 * 1000;

  var PLATFORMS = [
    { id: 'baemin', label: '배민', countLabel: '배민' },
    { id: 'coupang', label: '쿠팡이츠', countLabel: '쿠팡이츠' },
    { id: 'ddangyo', label: '땡겨요', countLabel: '땡겨요' }
  ];

  /* 매장 목록 (memory/topics/delivery-stores 기준)
     v2.14.4: 쿠팡이츠 미승인 찜닭연구소 2곳(coupang:1073564 · coupang:1080322) 제거
     → 배민 4곳 · 쿠팡이츠 3곳 · 땡겨요 1곳 = 8곳. */
  var STORES = [
    { key: 'baemin:14965894', platform: 'baemin', name: '김경영 김치찜연구소', id: '14965894' },
    { key: 'baemin:14965895', platform: 'baemin', name: '김경영 찜닭연구소', id: '14965895' },
    { key: 'baemin:14843749', platform: 'baemin', name: '김경영요리연구소', id: '14843749' },
    { key: 'baemin:14998861', platform: 'baemin', name: '야르분식 역북점', id: '14998861' },
    { key: 'coupang:967890', platform: 'coupang', name: '김경영요리연구소', id: '967890' },
    { key: 'coupang:1072121', platform: 'coupang', name: '김경영 김치찜 연구소', id: '1072121' },
    { key: 'coupang:1095076', platform: 'coupang', name: '야르분식', id: '1095076' },
    { key: 'ddangyo:kimkyungyoung', platform: 'ddangyo', name: '김경영요리연구소', id: '' }
  ];

  /* 2026-12-29 23시 기준 초기 상태 (DB에 저장 전 기본값으로만 사용)
     · 배민 4곳 · 쿠팡이츠 3곳: 마감(12/30 하루 휴무 · 12/31 10:00 오픈 예정)
     · 땡겨요: 이번 휴무 미적용 */
  var INITIAL_OPEN = {
    'baemin:14965894': false,
    'baemin:14965895': false,
    'baemin:14843749': false,
    'baemin:14998861': false,
    'coupang:967890': false,
    'coupang:1072121': false,
    'coupang:1095076': false,
    'ddangyo:kimkyungyoung': true
  };
  var INITIAL_MEMO_CLOSED = '12/30 하루 휴무 · 12/31 10:00 오픈';
  var INITIAL_MEMO_DDANGYO = '이번 휴무 미적용 · 확인 필요';

  var state = {
    mounted: false,
    ctx: null,
    admin: false,
    loggedIn: false,
    loaded: false,
    loadedFor: null,
    loading: false,
    loadError: '',
    storage: 'none',   // 'db' | 'local' | 'none'
    dbMissing: false,
    saved: null,       // 마지막으로 저장된 설정 (applied 포함)
    draft: null,       // 화면에서 편집 중인 설정
    tabActive: false,
    saving: false,
    subtab: 'store',   // 'store' | 'soldout'
    soUi: { store: 'all', mode: 'menus', query: '', expanded: {}, nowOpen: false }, // mode: 'menus' | 'options' | 'soldout'(v2.33.1) · nowOpen: #scSoNowBar 펼침(v2.33.2)
    soRowRefs: null,
    soStoreRefs: null,
    soJump: null,        // v2.33.0 칩 클릭 순환 위치 { kind, key }
    soJumpTimer: null,
    soNowFlashTimer: null, // v2.33.2 #scSoNowBar 토글 직후 강조 타이머
    digestSig: '',
    sched: { loaded: false, loading: false, loadedFor: null, error: '', local: false, busy: false, upcoming: [], recent: [] }, // v2.26.0 ⏰ 예약
    refs: null
  };

  /* v2.14.4 자동 저장 상태 */
  var auto = {
    timer: null,
    inflight: false,
    queued: false,
    status: 'idle',   // 'idle' | 'pending' | 'saving' | 'saved' | 'error' | 'hold'
    savedAt: null,
    error: '',
    hold: '',
    force: false,     // v2.16.1: isDirty() 가 false 여도 한 번 저장 (전체 마감 등)
    gen: 0
  };

  /* v2.33.0 🔄 새로고침 상태 (실제 반영 확인) */
  var soRefresh = { busy: false, last: null };

  function storeCount() { return STORES.length; }

  /* ===================== 작은 유틸 ===================== */
  function clone(obj) {
    return obj == null ? obj : JSON.parse(JSON.stringify(obj));
  }

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function fmtDateTime(iso) {
    if (!iso) return '-';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '-';
    return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  function fmtFullDateTime(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  function toLocalInput(date) {
    return date.getFullYear() + '-' + pad2(date.getMonth() + 1) + '-' + pad2(date.getDate()) + 'T' + pad2(date.getHours()) + ':' + pad2(date.getMinutes());
  }

  /* 'YYYY-MM-DDTHH:mm' 문자열로 정규화 (날짜 없으면 ''). 시간대가 붙은 ISO는 현지 시각으로 변환. */
  function normDt(v) {
    if (!v || typeof v !== 'string') return '';
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)) return v;
    var d = new Date(v);
    if (isNaN(d.getTime())) return '';
    return toLocalInput(d);
  }

  /* v2.23.0 — 'HH:MM' 검사/정규화 */
  function isHHMM(v) {
    return typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
  }
  function normHHMM(v, dflt) {
    return isHHMM(v) ? v : dflt;
  }

  /* 'YYYY-MM-DDTHH:mm' → 'M/D HH:mm' */
  function fmtLocalInput(v) {
    var n = normDt(v);
    if (!n) return '';
    var d = new Date(n);
    if (isNaN(d.getTime())) return '';
    return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  /* ===================== v2.26.0 ⏰ 예약 시각 유틸 (항상 한국 시간 KST 기준) ===================== */
  function kstShift(ms) { return new Date((ms == null ? Date.now() : ms) + KST_OFFSET_MS); }
  /* ISO → '1/1 (금) 오전 10:00' (KST) */
  function fmtSchedFull(iso) {
    var t = new Date(iso);
    if (isNaN(t.getTime())) return '-';
    var k = kstShift(t.getTime());
    var wd = ['일', '월', '화', '수', '목', '금', '토'][k.getUTCDay()];
    var h = k.getUTCHours();
    var m = k.getUTCMinutes();
    var ampm = h < 12 ? '오전' : '오후';
    var h12 = h % 12; if (h12 === 0) h12 = 12;
    return (k.getUTCMonth() + 1) + '/' + k.getUTCDate() + ' (' + wd + ') ' + ampm + ' ' + h12 + ':' + pad2(m);
  }
  /* ISO → '1/1 10:00' (KST 24시간 · 홈 배너용) */
  function fmtSchedShort(iso) {
    var t = new Date(iso);
    if (isNaN(t.getTime())) return '-';
    var k = kstShift(t.getTime());
    return (k.getUTCMonth() + 1) + '/' + k.getUTCDate() + ' ' + pad2(k.getUTCHours()) + ':' + pad2(k.getUTCMinutes());
  }
  /* ms → datetime-local 값 'YYYY-MM-DDTHH:mm' (KST 벽시계) */
  function kstInputValue(ms) {
    var k = kstShift(ms);
    return k.getUTCFullYear() + '-' + pad2(k.getUTCMonth() + 1) + '-' + pad2(k.getUTCDate()) + 'T' + pad2(k.getUTCHours()) + ':' + pad2(k.getUTCMinutes());
  }
  function defaultSchedInput() { return kstInputValue(Date.now() + 3600000); }
  /* 'YYYY-MM-DDTHH:mm'(KST 벽시계) → ISO. 형식이 틀리면 '' */
  function kstInputToIso(v) {
    if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)) return '';
    var d = new Date(v + ':00+09:00');
    if (isNaN(d.getTime())) return '';
    return d.toISOString();
  }
  /* ===================== v2.29.0 📅 공휴일 · 대체공휴일 배지 (예약 마감·오픈) =====================
     · 모든 달력 공용 헬퍼 window.getKrHoliday(dateStr) (dashboard.js 가 등록) 를 그대로 씁니다. */
  function scKrHoliday(dateStr) {
    try { return (typeof window.getKrHoliday === 'function') ? window.getKrHoliday(dateStr) : null; } catch (e) { return null; }
  }
  /* ISO(UTC) → KST 날짜 'YYYY-MM-DD' */
  function scKstDateOfIso(iso) {
    var t = new Date(iso);
    if (isNaN(t.getTime())) return '';
    var k = kstShift(t.getTime());
    return k.getUTCFullYear() + '-' + pad2(k.getUTCMonth() + 1) + '-' + pad2(k.getUTCDate());
  }
  function updateSchedHolidayBadge() {
    var el = state.refs && state.refs.schedHoliday;
    var inp = state.refs && state.refs.schedRunAt;
    if (!el || !inp) return;
    var d = String(inp.value || '').slice(0, 10);
    var hol = /^\d{4}-\d{2}-\d{2}$/.test(d) ? scKrHoliday(d) : null;
    if (hol) {
      el.hidden = false;
      el.textContent = '🔴 ' + hol.label;
      el.title = d + ' · ' + hol.label;
      el.dataset.holiday = hol.name;
      el.dataset.holidayKind = hol.kind;
      inp.classList.add('has-holiday');
    } else {
      el.hidden = true;
      el.textContent = '';
      el.removeAttribute('data-holiday');
      el.removeAttribute('data-holiday-kind');
      inp.classList.remove('has-holiday');
    }
  }
  function platformLabelOf(id) {
    for (var i = 0; i < PLATFORMS.length; i++) if (PLATFORMS[i].id === id) return PLATFORMS[i].label;
    return id;
  }
  function schedActionLabel(a) { return SCHED_ACTIONS[a] || '마감'; }
  function schedTargetLabel(targets) {
    var arr = Array.isArray(targets) ? targets.map(String) : [];
    if (!arr.length || arr.indexOf('all') !== -1 || arr.length >= STORES.length) return '전체 ' + storeCount() + '곳';
    if (arr.length === 1) {
      var st = storeByKey(arr[0]);
      return st ? (platformLabelOf(st.platform) + ' · ' + st.name) : arr[0];
    }
    var first = storeByKey(arr[0]);
    return (first ? first.name : arr[0]) + ' 외 ' + (arr.length - 1) + '곳';
  }
  function normalizeSchedRow(raw) {
    var o = (raw && typeof raw === 'object') ? raw : {};
    var status = (o.status === 'done' || o.status === 'failed' || o.status === 'canceled') ? o.status : 'pending';
    return {
      id: Number(o.id) || 0,
      run_at: o.run_at || o.runAt || '',
      action: o.action === 'open' ? 'open' : 'close',
      targets: Array.isArray(o.targets) && o.targets.length ? o.targets.map(String) : ['all'],
      memo: o.memo ? String(o.memo) : '',
      status: status,
      result: o.result ? String(o.result) : '',
      created_by: o.created_by ? String(o.created_by) : '',
      created_at: o.created_at || '',
      executed_at: o.executed_at || null
    };
  }
  function sortSchedRows(rows, asc) {
    return rows.slice().sort(function (a, b) {
      var ta = new Date(a.run_at).getTime() || 0;
      var tb = new Date(b.run_at).getTime() || 0;
      if (ta !== tb) return asc ? (ta - tb) : (tb - ta);
      return asc ? (a.id - b.id) : (b.id - a.id);
    });
  }
  function schedReasonText(reason) {
    switch (reason) {
      case 'forbidden': return '관리자 로그인이 만료됐어요. 다시 로그인해 주세요.';
      case 'invalid_time': return '예약 시각은 지금보다 최소 1분 이후여야 해요.';
      case 'invalid_action': return '동작 값이 올바르지 않아요.';
      case 'invalid_targets': return '대상 매장이 올바르지 않아요.';
      case 'not_found': return '예약을 찾을 수 없어요.';
      case 'not_pending': return '이미 처리된 예약이에요.';
      default: return '예약을 처리하지 못했어요. 잠시 후 다시 시도해 주세요.';
    }
  }

  function formatWon(n) {
    var v = Number(n) || 0;
    try { return v.toLocaleString('ko-KR') + '원'; } catch (e) { return v + '원'; }
  }

  function statusText(open) {
    return open ? '영업 ON' : '마감 OFF';
  }

  function storeByKey(key) {
    for (var i = 0; i < STORES.length; i++) if (STORES[i].key === key) return STORES[i];
    return null;
  }

  function storesOf(platformId) {
    return STORES.filter(function (s) { return s.platform === platformId; });
  }

  /* 플랫폼별 매장 수 요약 (예: '배민 4곳 · 쿠팡이츠 3곳 · 땡겨요 1곳') */
  function platformCountText() {
    return PLATFORMS.map(function (p) { return p.label + ' ' + storesOf(p.id).length + '곳'; }).join(' · ');
  }

  function notify(message, variant, action) {
    try {
      if (state.ctx && typeof state.ctx.toast === 'function') state.ctx.toast(message, variant, action || null);
    } catch (e) { /* 무시 */ }
  }

  /* ===================== 메뉴·옵션 카탈로그 ===================== */
  function getCatalog() {
    var c = window.BOSS_MENU_CATALOG;
    return (c && Array.isArray(c.stores) && c.stores.length) ? c : null;
  }

  function catalogStore(shopId) {
    var c = getCatalog();
    if (!c) return null;
    var id = String(shopId);
    for (var i = 0; i < c.stores.length; i++) {
      if (String(c.stores[i].shopId) === id) return c.stores[i];
    }
    return null;
  }

  function catalogShopIds() {
    var c = getCatalog();
    if (!c) return [];
    return c.stores.map(function (s) { return String(s.shopId); });
  }

  function catalogOptionGroup(shopId, gid) {
    var st = catalogStore(shopId);
    if (!st) return null;
    var gs = st.optionGroups || [];
    for (var i = 0; i < gs.length; i++) if (gs[i].id === gid) return gs[i];
    return null;
  }

  /* 카탈로그에 적힌 기본 품절 상태 (배민에서 추출한 공개 스냅샷 기준) */
  function catalogDefaults() {
    var menus = {}, options = {};
    var c = getCatalog();
    if (!c) return { menus: menus, options: options };
    c.stores.forEach(function (st) {
      var sid = String(st.shopId);
      var sm = [];
      (st.menus || []).forEach(function (m) { if (m.soldOut) sm.push(m.name); });
      if (sm.length) menus[sid] = sm;
      var og = {};
      (st.optionGroups || []).forEach(function (g) {
        var arr = [];
        (g.options || []).forEach(function (o) { if (o.soldOut) arr.push(o.name); });
        if (arr.length) og[g.id] = arr;
      });
      if (Object.keys(og).length) options[sid] = og;
    });
    return { menus: menus, options: options };
  }

  function cleanNames(arr, keepFn) {
    var out = [], seen = {};
    if (!Array.isArray(arr)) return out;
    arr.forEach(function (n) {
      if (typeof n !== 'string' || !n || seen[n]) return;
      if (keepFn && !keepFn(n)) return;
      seen[n] = true;
      out.push(n);
    });
    return out;
  }

  function sanitizeSoldOutMenus(raw) {
    var out = {};
    if (!raw || typeof raw !== 'object') return out;
    var cat = getCatalog();
    Object.keys(raw).forEach(function (shopId) {
      var keep = null;
      if (cat) {
        var st = catalogStore(shopId);
        if (!st) return;
        var set = {};
        (st.menus || []).forEach(function (m) { set[m.name] = true; });
        keep = function (n) { return !!set[n]; };
      }
      var arr = cleanNames(raw[shopId], keep);
      if (arr.length) out[shopId] = arr;
    });
    return out;
  }

  function sanitizeSoldOutOptions(raw) {
    var out = {};
    if (!raw || typeof raw !== 'object') return out;
    var cat = getCatalog();
    Object.keys(raw).forEach(function (shopId) {
      var gs = raw[shopId];
      if (!gs || typeof gs !== 'object') return;
      if (cat && !catalogStore(shopId)) return;
      var og = {};
      Object.keys(gs).forEach(function (gid) {
        var keep = null;
        if (cat) {
          var g = catalogOptionGroup(shopId, gid);
          if (!g) return;
          var set = {};
          (g.options || []).forEach(function (o) { set[o.name] = true; });
          keep = function (n) { return !!set[n]; };
        }
        var arr = cleanNames(gs[gid], keep);
        if (arr.length) og[gid] = arr;
      });
      if (Object.keys(og).length) out[shopId] = og;
    });
    return out;
  }

  /* v2.23.0 ⏳ 품절 자동 해제 시각(선택 확장 필드): soldOutUntil[shopId][메뉴명] = 'YYYY-MM-DDTHH:mm' */
  function sanitizeSoldOutUntil(raw) {
    var out = {};
    if (!raw || typeof raw !== 'object') return out;
    var cat = getCatalog();
    Object.keys(raw).forEach(function (shopId) {
      var st = catalogStore(shopId);
      if (cat && !st) return;
      var names = raw[shopId];
      if (!names || typeof names !== 'object') return;
      var menuSet = {};
      if (st) (st.menus || []).forEach(function (m) { menuSet[m.name] = true; });
      var map = {};
      Object.keys(names).forEach(function (n) {
        if (st && !menuSet[n]) return;
        var v = normDt(names[n]);
        if (v) map[n] = v;
      });
      if (Object.keys(map).length) out[shopId] = map;
    });
    return out;
  }

  /* 품절 상태 비교: desired(초안) vs base(반영된 상태) */
  function toSetMap(arr) {
    var o = {};
    if (arr && arr.length) for (var i = 0; i < arr.length; i++) o[arr[i]] = true;
    return o;
  }

  function diffNameList(desiredArr, baseArr) {
    var d = toSetMap(desiredArr), b = toSetMap(baseArr);
    var mark = [], release = [];
    Object.keys(d).forEach(function (n) { if (!b[n]) mark.push(n); });
    Object.keys(b).forEach(function (n) { if (!d[n]) release.push(n); });
    return { mark: mark, release: release };
  }

  function orderedShopIds(maps) {
    var out = [], seen = {};
    catalogShopIds().forEach(function (id) {
      if (!seen[id]) { seen[id] = true; out.push(id); }
    });
    maps.forEach(function (m) {
      if (!m || typeof m !== 'object') return;
      Object.keys(m).forEach(function (id) {
        if (!seen[id]) { seen[id] = true; out.push(id); }
      });
    });
    return out;
  }

  function orderedGroupIds(shopId, maps) {
    var out = [], seen = {};
    var st = catalogStore(shopId);
    if (st) {
      (st.optionGroups || []).forEach(function (g) {
        if (!seen[g.id]) { seen[g.id] = true; out.push(g.id); }
      });
    }
    maps.forEach(function (m) {
      if (!m || typeof m !== 'object') return;
      Object.keys(m).forEach(function (id) {
        if (!seen[id]) { seen[id] = true; out.push(id); }
      });
    });
    return out;
  }

  /* 반환: { menus: { shopId: {mark:[], release:[]} }, options: { shopId: { gid: {mark,release} } }, total } */
  function diffSoldOut(dMenus, dOpts, bMenus, bOpts) {
    var res = { menus: {}, options: {}, total: 0 };
    dMenus = dMenus || {}; dOpts = dOpts || {}; bMenus = bMenus || {}; bOpts = bOpts || {};
    orderedShopIds([dMenus, dOpts, bMenus, bOpts]).forEach(function (shopId) {
      var md = diffNameList(dMenus[shopId], bMenus[shopId]);
      if (md.mark.length || md.release.length) {
        res.menus[shopId] = md;
        res.total += md.mark.length + md.release.length;
      }
      var dgs = dOpts[shopId] || {}, bgs = bOpts[shopId] || {};
      orderedGroupIds(shopId, [dgs, bgs]).forEach(function (gid) {
        var od = diffNameList(dgs[gid], bgs[gid]);
        if (od.mark.length || od.release.length) {
          if (!res.options[shopId]) res.options[shopId] = {};
          res.options[shopId][gid] = od;
          res.total += od.mark.length + od.release.length;
        }
      });
    });
    return res;
  }

  /* ===================== 데이터 모델 ===================== */
  function buildDefaultPayload() {
    var stores = {}, applied = {}, appliedTimes = {};
    STORES.forEach(function (s) {
      var open = INITIAL_OPEN[s.key] !== false;
      stores[s.key] = {
        open: open,
        startAt: '',
        endAt: '',
        memo: s.platform === 'ddangyo' ? INITIAL_MEMO_DDANGYO : INITIAL_MEMO_CLOSED,
        updatedAt: null
      };
      applied[s.key] = open;
      appliedTimes[s.key] = { startAt: '', endAt: '' };
    });
    var defSo = catalogDefaults();
    var breakTimes = {}, appliedBreakTimes = {};
    BREAK_KEYS.forEach(function (k) {
      breakTimes[k] = { enabled: false, start: BREAK_DEFAULT.start, end: BREAK_DEFAULT.end };
      appliedBreakTimes[k] = { enabled: false, start: BREAK_DEFAULT.start, end: BREAK_DEFAULT.end };
    });
    return {
      version: 1,
      pause: { active: false, startedAt: null, untilIso: null },
      appliedPause: false,
      stores: stores,
      applied: applied,
      appliedTimes: appliedTimes,
      soldOutMenus: defSo.menus,
      soldOutOptions: defSo.options,
      appliedSoldOutMenus: clone(defSo.menus),
      appliedSoldOutOptions: clone(defSo.options),
      breakTimes: breakTimes,
      appliedBreakTimes: appliedBreakTimes,
      soldOutUntil: {},
      savedAt: null,
      savedBy: null,
      isDefault: true
    };
  }

  function normalizePayload(raw) {
    var def = buildDefaultPayload();
    if (!raw || typeof raw !== 'object') return def;
    var out = {
      version: 1,
      pause: {
        active: Boolean(raw.pause && raw.pause.active),
        startedAt: (raw.pause && raw.pause.startedAt) || null,
        untilIso: (raw.pause && raw.pause.untilIso) || null
      },
      appliedPause: Boolean(raw.appliedPause),
      stores: {},
      applied: {},
      appliedTimes: {},
      soldOutMenus: {},
      soldOutOptions: {},
      appliedSoldOutMenus: {},
      appliedSoldOutOptions: {},
      breakTimes: {},
      appliedBreakTimes: {},
      soldOutUntil: {},
      savedAt: raw.savedAt || null,
      savedBy: raw.savedBy || null,
      isDefault: false
    };

    STORES.forEach(function (s) {
      var r = raw.stores && raw.stores[s.key];
      var d = def.stores[s.key];
      var startAt = r && typeof r.startAt === 'string' ? normDt(r.startAt) : '';
      var endAt = r && typeof r.endAt === 'string' ? normDt(r.endAt) : '';
      out.stores[s.key] = {
        open: r && typeof r.open === 'boolean' ? r.open : d.open,
        startAt: startAt,
        endAt: endAt,
        memo: r && typeof r.memo === 'string' ? String(r.memo).slice(0, MEMO_MAX) : d.memo,
        updatedAt: (r && r.updatedAt) || null
      };
      out.applied[s.key] = (raw.applied && typeof raw.applied[s.key] === 'boolean')
        ? raw.applied[s.key]
        : out.stores[s.key].open;
      var rt = raw.appliedTimes && raw.appliedTimes[s.key];
      out.appliedTimes[s.key] = rt
        ? { startAt: normDt(rt.startAt), endAt: normDt(rt.endAt) }
        : { startAt: out.stores[s.key].startAt, endAt: out.stores[s.key].endAt };
    });

    var hasSoM = raw.soldOutMenus && typeof raw.soldOutMenus === 'object';
    var hasSoO = raw.soldOutOptions && typeof raw.soldOutOptions === 'object';
    out.soldOutMenus = hasSoM ? sanitizeSoldOutMenus(raw.soldOutMenus) : clone(def.soldOutMenus);
    out.soldOutOptions = hasSoO ? sanitizeSoldOutOptions(raw.soldOutOptions) : clone(def.soldOutOptions);

    var hasAppM = raw.appliedSoldOutMenus && typeof raw.appliedSoldOutMenus === 'object';
    var hasAppO = raw.appliedSoldOutOptions && typeof raw.appliedSoldOutOptions === 'object';
    out.appliedSoldOutMenus = hasAppM ? sanitizeSoldOutMenus(raw.appliedSoldOutMenus) : clone(out.soldOutMenus);
    out.appliedSoldOutOptions = hasAppO ? sanitizeSoldOutOptions(raw.appliedSoldOutOptions) : clone(out.soldOutOptions);

    /* v2.23.0 ⏰ 브레이크타임 — 하위 호환: 필드가 없으면 기본값(꺼짐)으로 아무것도 하지 않음 */
    BREAK_KEYS.forEach(function (k) {
      var rb = raw.breakTimes && raw.breakTimes[k];
      out.breakTimes[k] = {
        enabled: Boolean(rb && rb.enabled),
        start: normHHMM(rb && rb.start, BREAK_DEFAULT.start),
        end: normHHMM(rb && rb.end, BREAK_DEFAULT.end)
      };
      var ab = raw.appliedBreakTimes && raw.appliedBreakTimes[k];
      out.appliedBreakTimes[k] = ab
        ? { enabled: Boolean(ab.enabled), start: normHHMM(ab.start, BREAK_DEFAULT.start), end: normHHMM(ab.end, BREAK_DEFAULT.end) }
        : { enabled: false, start: out.breakTimes[k].start, end: out.breakTimes[k].end };
    });
    out.soldOutUntil = sanitizeSoldOutUntil(raw.soldOutUntil);

    return out;
  }

  /* v2.23.0 ⏰ 브레이크타임 적용 대기 여부(초안 breakTimes vs 반영 기준 appliedBreakTimes) */
  function breakPending(key) {
    if (!state.draft || !state.saved) return false;
    var cur = state.draft.breakTimes && state.draft.breakTimes[key];
    if (!cur) return false;
    var app = state.saved.appliedBreakTimes && state.saved.appliedBreakTimes[key];
    if (!app) return true;
    if (Boolean(cur.enabled) !== Boolean(app.enabled)) return true;
    if ((cur.start || '') !== (app.start || '')) return true;
    if ((cur.end || '') !== (app.end || '')) return true;
    return false;
  }

  function storePending(key) {
    if (!state.draft || !state.saved) return false;
    var cur = state.draft.stores[key];
    if (!cur) return false;
    var applied = state.saved.applied || {};
    if (cur.open !== Boolean(applied[key])) return true;
    var at = (state.saved.appliedTimes && state.saved.appliedTimes[key]) || { startAt: '', endAt: '' };
    if ((cur.startAt || '') !== (at.startAt || '')) return true;
    if ((cur.endAt || '') !== (at.endAt || '')) return true;
    if (breakPending(key)) return true;
    return false;
  }

  function pendingInfo() {
    var res = {
      keys: [], pause: false, total: 0,
      storeTotal: 0, soldOut: 0, soldOutDetail: null
    };
    if (!state.draft || !state.saved) return res;
    STORES.forEach(function (s) {
      if (storePending(s.key)) res.keys.push(s.key);
    });
    res.pause = state.draft.pause.active !== Boolean(state.saved.appliedPause);
    res.storeTotal = res.keys.length + (res.pause ? 1 : 0);
    res.soldOutDetail = diffSoldOut(
      state.draft.soldOutMenus, state.draft.soldOutOptions,
      state.saved.appliedSoldOutMenus, state.saved.appliedSoldOutOptions
    );
    res.soldOut = res.soldOutDetail.total;
    res.total = res.storeTotal + res.soldOut;
    return res;
  }

  function isDirty() {
    if (!state.draft || !state.saved) return false;
    if (state.draft.pause.active !== state.saved.pause.active) return true;
    for (var i = 0; i < STORES.length; i++) {
      var k = STORES[i].key;
      var a = state.draft.stores[k], b = state.saved.stores[k];
      if (!a || !b) continue;
      if (a.open !== b.open) return true;
      if ((a.startAt || '') !== (b.startAt || '')) return true;
      if ((a.endAt || '') !== (b.endAt || '')) return true;
      if ((a.memo || '') !== (b.memo || '')) return true;
    }
    if (diffSoldOut(
      state.draft.soldOutMenus, state.draft.soldOutOptions,
      state.saved.soldOutMenus, state.saved.soldOutOptions
    ).total > 0) return true;
    /* v2.23.0 ⏰ 브레이크타임 · ⏳ 품절 자동 해제 시각 변경 */
    for (var bi = 0; bi < BREAK_KEYS.length; bi++) {
      var bk = BREAK_KEYS[bi];
      var ba = state.draft.breakTimes && state.draft.breakTimes[bk];
      var bb = state.saved.breakTimes && state.saved.breakTimes[bk];
      if (!ba || !bb) continue;
      if (Boolean(ba.enabled) !== Boolean(bb.enabled)) return true;
      if ((ba.start || '') !== (bb.start || '')) return true;
      if ((ba.end || '') !== (bb.end || '')) return true;
    }
    if (JSON.stringify(state.draft.soldOutUntil || {}) !== JSON.stringify(state.saved.soldOutUntil || {})) return true;
    return false;
  }

  function draftCounts() {
    var on = 0, off = 0;
    if (state.draft) {
      STORES.forEach(function (s) {
        if (state.draft.stores[s.key].open) on++; else off++;
      });
    }
    return { on: on, off: off };
  }

  /* ===================== 품절 상태 접근/변경 ===================== */
  function isMenuSoldOut(shopId, name) {
    var arr = state.draft && state.draft.soldOutMenus ? state.draft.soldOutMenus[shopId] : null;
    return !!(arr && arr.indexOf(name) !== -1);
  }

  function isOptionSoldOut(shopId, gid, name) {
    var shop = state.draft && state.draft.soldOutOptions ? state.draft.soldOutOptions[shopId] : null;
    var arr = shop ? shop[gid] : null;
    return !!(arr && arr.indexOf(name) !== -1);
  }

  function isMenuAppliedSoldOut(shopId, name) {
    var m = state.saved ? state.saved.appliedSoldOutMenus : null;
    var arr = m ? m[shopId] : null;
    return !!(arr && arr.indexOf(name) !== -1);
  }

  function isOptionAppliedSoldOut(shopId, gid, name) {
    var m = state.saved ? state.saved.appliedSoldOutOptions : null;
    var shop = m ? m[shopId] : null;
    var arr = shop ? shop[gid] : null;
    return !!(arr && arr.indexOf(name) !== -1);
  }

  function setMenuSoldOut(shopId, name, flag) {
    if (!state.draft) return;
    var map = state.draft.soldOutMenus;
    var arr = map[shopId] ? map[shopId].slice() : [];
    var idx = arr.indexOf(name);
    if (flag && idx === -1) arr.push(name);
    if (!flag && idx !== -1) arr.splice(idx, 1);
    if (arr.length) map[shopId] = arr; else delete map[shopId];
    if (!flag) setSoldOutUntil(shopId, name, ''); // v2.23.0 품절 해제 시 자동 해제 시각도 정리
  }

  /* v2.23.0 ⏳ 품절 자동 해제 시각 설정/해제 */
  function setSoldOutUntil(shopId, name, value) {
    if (!state.draft) return;
    var map = state.draft.soldOutUntil || (state.draft.soldOutUntil = {});
    var shop = map[shopId] ? clone(map[shopId]) : {};
    var v = normDt(value);
    if (v) shop[name] = v; else delete shop[name];
    if (Object.keys(shop).length) map[shopId] = shop; else delete map[shopId];
  }

  /* 품절에서 빠진 메뉴의 자동 해제 시각 정리 */
  function pruneSoldOutUntil() {
    if (!state.draft || !state.draft.soldOutUntil) return;
    var out = {};
    Object.keys(state.draft.soldOutUntil).forEach(function (sid) {
      var list = (state.draft.soldOutMenus && state.draft.soldOutMenus[sid]) || [];
      var m = state.draft.soldOutUntil[sid] || {};
      var keep = {};
      Object.keys(m).forEach(function (n) { if (list.indexOf(n) !== -1) keep[n] = m[n]; });
      if (Object.keys(keep).length) out[sid] = keep;
    });
    state.draft.soldOutUntil = out;
  }

  function setOptionSoldOut(shopId, gid, name, flag) {
    if (!state.draft) return;
    var map = state.draft.soldOutOptions;
    var shop = map[shopId] ? clone(map[shopId]) : {};
    var arr = shop[gid] ? shop[gid].slice() : [];
    var idx = arr.indexOf(name);
    if (flag && idx === -1) arr.push(name);
    if (!flag && idx !== -1) arr.splice(idx, 1);
    if (arr.length) shop[gid] = arr; else delete shop[gid];
    if (Object.keys(shop).length) map[shopId] = shop; else delete map[shopId];
  }

  /* ===================== 저장소 (RPC / localStorage) ===================== */
  function isMissingSchemaError(err) {
    var msg = String((err && err.message) || err || '');
    return /PGRST202|PGRST205|Could not find the (table|function)|schema cache/i.test(msg);
  }

  function rpc(fnName, body) {
    var c = state.ctx;
    var opts = {
      method: 'POST',
      headers: {
        apikey: c.supabaseKey,
        Authorization: 'Bearer ' + c.supabaseKey,
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Prefer: 'return=representation'
      },
      body: JSON.stringify(body)
    };
    return fetch(c.supabaseUrl + '/rest/v1/rpc/' + fnName, opts).then(function (res) {
      if (!res.ok) {
        return res.text().then(function (detail) {
          throw new Error(('Supabase ' + res.status + ' ' + res.statusText + ' ' + (detail || '')).slice(0, 600));
        });
      }
      return res.text().then(function (text) {
        if (!text) return null;
        try { return JSON.parse(text); } catch (e) { return null; }
      });
    });
  }

  function readLocal() {
    try {
      var raw = localStorage.getItem(LS_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      return (parsed && typeof parsed === 'object') ? parsed : null;
    } catch (e) { return null; }
  }

  function writeLocal(payload) {
    localStorage.setItem(LS_KEY, JSON.stringify(payload));
  }

  function sessionToken() {
    var c = state.ctx;
    var s = c && typeof c.getSession === 'function' ? c.getSession() : null;
    return s ? (s.token || null) : null;
  }

  /* 저장(DB 또는 localStorage). 성공하면 서버 기준 savedAt 이 들어간 payload 를 돌려줍니다. */
  function persist(payload) {
    var c = state.ctx;
    var session = c && typeof c.getSession === 'function' ? c.getSession() : null;
    var out = clone(payload);
    out.savedAt = new Date().toISOString();
    out.savedBy = session ? (session.userId || null) : null;
    out.isDefault = false;

    if (state.storage === 'db') {
      var token = sessionToken();
      if (!token) return Promise.reject(new Error('forbidden'));
      return rpc(RPC_SAVE, { p_token: token, p_payload: out }).then(function (res) {
        if (!res || res.ok !== true) {
          var reason = (res && res.reason) || 'failed';
          throw new Error(reason === 'forbidden' ? 'forbidden' : ('save_' + reason));
        }
        if (res.updated_at) out.savedAt = res.updated_at;
        return out;
      });
    }

    return new Promise(function (resolve, reject) {
      try {
        writeLocal(out);
        resolve(out);
      } catch (e) { reject(new Error('local_storage')); }
    });
  }

  /* ===================== 불러오기 ===================== */
  function load(force) {
    var c = state.ctx;
    if (!c) return Promise.resolve();
    var session = typeof c.getSession === 'function' ? c.getSession() : null;
    var isPreview = typeof c.isPreview === 'function' && c.isPreview();
    var token = session ? (session.token || null) : null;
    var forKey = isPreview ? 'local' : (token || '');

    if (!force && state.loaded && state.loadedFor === forKey && state.saved) return Promise.resolve();

    state.loading = true;
    state.loadError = '';
    renderAll();

    function finishLocal(raw) {
      state.storage = 'local';
      var payload = normalizePayload(raw);
      state.saved = payload;
      state.draft = clone(payload);
      state.loaded = true;
      state.loadedFor = forKey;
      state.loading = false;
      resetAuto();
      renderAll();
    }

    if (isPreview) {
      finishLocal(readLocal());
      return Promise.resolve();
    }

    if (!token) {
      state.loading = false;
      state.loaded = false;
      state.loadError = 'forbidden';
      renderAll();
      return Promise.resolve();
    }

    return rpc(RPC_GET, { p_token: token }).then(function (res) {
      if (!res || res.ok !== true) {
        throw new Error((res && res.reason === 'forbidden') ? 'forbidden' : 'load_failed');
      }
      state.storage = 'db';
      state.dbMissing = false;
      var payload = normalizePayload(res.payload);
      if (!payload.savedAt && res.updated_at) payload.savedAt = res.updated_at;
      state.saved = payload;
      state.draft = clone(payload);
      state.loaded = true;
      state.loadedFor = forKey;
      state.loading = false;
      resetAuto();
      renderAll();
    }).catch(function (err) {
      if (isMissingSchemaError(err)) {
        state.dbMissing = true;
        finishLocal(readLocal());
        return;
      }
      state.loading = false;
      state.loaded = false;
      state.loadedFor = forKey; // 자동 재시도 루프 방지 (다시 불러오기는 force 로)
      state.saved = null;
      state.draft = null;
      resetAuto();
      state.loadError = (err && err.message === 'forbidden') ? 'forbidden' : 'error';
      renderAll();
    });
  }

  /* ===================== 요청 문구 ===================== */
  /* v2.33.2 기본 품절 기간 안내 문구 (탭 안내·요청 문구 공통) */
  var SO_PERIOD_NOTE = '배민 기본 품절 기간 7일(1주일) · 쿠팡이츠는 품절 시 숨김 / 해제 시 숨김 해제(판매 중)';
  var SO_PERIOD_SHORT = '기본 7일';

  function buildRequestText() {
    var d = state.draft || buildDefaultPayload();
    var s = state.saved || d;
    var lines = [];
    lines.push("피클, boss-talk '매장 ON·OFF · 품절' 설정 반영해 줘.");
    lines.push('');

    if (d.pause.active) {
      lines.push('· 전체 24시간 임시중지: ON (' + fmtDateTime(d.pause.startedAt) + ' ~ ' + fmtDateTime(d.pause.untilIso) + ')' +
        (d.pause.active !== Boolean(s.appliedPause) ? '  ※변경' : ''));
    } else {
      lines.push('· 전체 24시간 임시중지: OFF' + (d.pause.active !== Boolean(s.appliedPause) ? '  ※변경(해제)' : ''));
    }

    var pend = pendingInfo();
    if (pend.total > 0) {
      var parts = [];
      PLATFORMS.forEach(function (p) {
        var n = 0;
        STORES.forEach(function (st) {
          if (st.platform === p.id && storePending(st.key)) n++;
        });
        if (n > 0) parts.push(p.label + ' ' + n + '곳');
      });
      if (pend.pause) parts.push('전체 임시중지 ' + (d.pause.active ? 'ON' : 'OFF(해제)'));
      if (pend.soldOut > 0) parts.push('메뉴·옵션 품절 ' + pend.soldOut + '건');
      lines.push('· 변경(적용 대기): ' + parts.join(' · '));
    } else {
      lines.push('· 변경(적용 대기): 없음 — 현재 설정 그대로예요.');
    }
    lines.push('');

    PLATFORMS.forEach(function (p) {
      var list = storesOf(p.id);
      lines.push('[' + p.label + '] ' + list.length + '곳');
      list.forEach(function (st) {
        var cur = d.stores[st.key];
        var changed = storePending(st.key);
        var memo = String(cur.memo || '').trim();
        var idPart = st.id ? ' (' + st.id + ')' : '';
        var timeTxt = '';
        if (cur.startAt || cur.endAt) {
          timeTxt = ' (' + (cur.startAt ? fmtLocalInput(cur.startAt) : '?') + ' ~ ' + (cur.endAt ? fmtLocalInput(cur.endAt) : '?') + ')';
        }
        var bt = d.breakTimes && d.breakTimes[st.key];
        var breakTxt = '';
        if (bt) {
          var bChg = breakPending(st.key);
          breakTxt = bt.enabled
            ? ' | 브레이크타임 ON ' + bt.start + '~' + bt.end + (bChg ? '  ※변경' : '')
            : ' | 브레이크타임 OFF' + (bChg ? '  ※변경' : '');
        }
        lines.push('· ' + st.name + idPart + ' → ' + statusText(cur.open) + timeTxt +
          (changed ? '  ※변경' : '') + breakTxt + (memo ? ' | 메모: ' + memo : ''));
      });
      lines.push('');
    });

    lines.push('[메뉴 · 옵션 품절] 배민 4곳');
    lines.push('· 기본 품절 기간: ' + SO_PERIOD_NOTE);
    var detail = pend.soldOutDetail || diffSoldOut(
      d.soldOutMenus, d.soldOutOptions,
      s.appliedSoldOutMenus, s.appliedSoldOutOptions
    );
    var shopIds = orderedShopIds([detail.menus, detail.options]).filter(function (sid) {
      return detail.menus[sid] || detail.options[sid];
    });
    if (!shopIds.length) {
      lines.push('· 변경(적용 대기): 없음');
    } else {
      shopIds.forEach(function (sid) {
        var cst = catalogStore(sid);
        var shopName = cst ? cst.name : sid;
        lines.push('· ' + shopName + ' (' + sid + ')');
        var md = detail.menus[sid];
        if (md) {
          if (md.mark.length) lines.push('  - 메뉴 품절: ' + md.mark.join(', '));
          if (md.release.length) lines.push('  - 메뉴 품절 해제: ' + md.release.join(', '));
        }
        var od = detail.options[sid];
        if (od) {
          Object.keys(od).forEach(function (gid) {
            var g = catalogOptionGroup(sid, gid);
            var gname = g ? g.name : gid;
            if (od[gid].mark.length) lines.push('  - 옵션 품절: [' + gname + '] ' + od[gid].mark.join(', '));
            if (od[gid].release.length) lines.push('  - 옵션 품절 해제: [' + gname + '] ' + od[gid].release.join(', '));
          });
        }
      });
    }
    lines.push('');

    var when = s.savedAt ? fmtFullDateTime(s.savedAt) : '아직 저장 전(기본값)';
    lines.push('(boss-talk 저장 시각: ' + when + ')');
    return lines.join('\n');
  }

  function updateRequestText() {
    if (!state.refs || !state.refs.request) return;
    state.refs.request.value = buildRequestText();
  }

  function copyText(text) {
    function fallback() {
      try {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.top = '-1000px';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        ta.setSelectionRange(0, ta.value.length);
        var ok = document.execCommand('copy');
        document.body.removeChild(ta);
        return ok;
      } catch (e) { return false; }
    }
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return fallback(); });
    }
    return Promise.resolve(fallback());
  }

  function copyRequest(opts) {
    var o = opts || {};
    var text = state.refs ? state.refs.request.value : buildRequestText();
    return copyText(text).then(function (ok) {
      if (ok) {
        if (!o.silent) notify('요청 문구를 복사했어요. 피클에게 붙여넣어 보내 주세요.');
      } else {
        if (state.refs && state.refs.request) {
          state.refs.request.focus();
          state.refs.request.select();
        }
        notify('복사가 막혔어요. 요청 문구 칸을 길게 눌러 직접 복사해 주세요.', 'error');
      }
      return ok;
    });
  }

  /* ===================== 동작 ===================== */
  function togglePause() {
    if (!state.draft || state.saving) return;
    var p = state.draft.pause;
    if (!p.active) {
      var now = new Date();
      now.setSeconds(0, 0);
      var until = new Date(now.getTime() + 24 * 60 * 60 * 1000);
      p.active = true;
      p.startedAt = now.toISOString();
      p.untilIso = until.toISOString();
    } else {
      p.active = false;
      p.startedAt = null;
      p.untilIso = null;
    }
    renderAll();
    scheduleAutosave();
  }

  function setAllOpen(open) {
    if (!state.draft || state.saving) return;
    var now = new Date();
    var nowIso = now.toISOString();
    var win = open ? null : closingWindow(now);
    STORES.forEach(function (s) {
      var cur = state.draft.stores[s.key];
      cur.open = open;
      if (win) {
        // v2.16.1: 전체 마감은 마감 기간을 지금 ~ 다음 10:00 으로 새로 채웁니다
        cur.startAt = win.start;
        cur.endAt = win.end;
      } else {
        // 전체 오픈은 지난 마감 기간을 비웁니다 (지금 바로 오픈)
        cur.startAt = '';
        cur.endAt = '';
      }
      cur.updatedAt = nowIso;
    });
    if (open && state.draft.pause.active) {
      state.draft.pause.active = false;
      state.draft.pause.startedAt = null;
      state.draft.pause.untilIso = null;
    }
    renderAll();
    // v2.16.1: 전체 마감은 같은 분에 다시 눌러 값이 똑같아져도(저장된 마감 기간이 지난 뒤라도)
    // updated_at 을 갱신해 5분 자동 감지가 깨어나도록 force 로 무조건 저장합니다.
    // 전체 오픈은 바뀐 내용이 있을 때만 저장합니다.
    var scheduled = scheduleAutosave(open ? null : { force: true });
    if (open) {
      notify(scheduled
        ? '전체 ' + storeCount() + '곳을 영업 ON으로 바꿨어요 — 자동으로 저장돼요.'
        : '전체 ' + storeCount() + '곳은 이미 영업 ON이에요 — 저장할 변경이 없어요.');
    } else if (scheduled) {
      notify('전체 ' + storeCount() + '곳을 마감 OFF로 바꿨어요 (' + fmtLocalInput(win.start) + ' ~ ' + fmtLocalInput(win.end) + ') — 자동으로 저장돼요.');
    }
  }

  function setBulkInputs(startAt, endAt, status) {
    if (!state.refs) return;
    state.refs.bulkStart.value = startAt || '';
    state.refs.bulkEnd.value = endAt || '';
    state.refs.bulkStatus.value = status || 'closed';
  }

  /* v2.16.1 마감 기간: 지금(분 단위) ~ 다음 10:00 오픈 시각.
     · 00:00~05:59 야간 마감 → 당일 10:00
     · 10:00 전이면 당일 10:00, 10:00 이 지났으면 다음 날 10:00 */
  function closingWindow(now) {
    var t = new Date(now ? now.getTime() : Date.now());
    t.setSeconds(0, 0);
    var endDate = new Date(t.getFullYear(), t.getMonth(), t.getDate(), 10, 0, 0, 0);
    if (endDate.getTime() <= t.getTime()) {
      endDate = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1, 10, 0, 0, 0);
    }
    return { start: toLocalInput(t), end: toLocalInput(endDate) };
  }

  /* 전체 매장에 일괄 적용 (opts.pause24 는 프리셋 '24시간 중지' 용).
     반환: 실패 시 false, 성공 시 { ok: true, scheduled: 자동 저장 예약 여부 } */
  function applyBulk(open, startAt, endAt, opts) {
    if (!state.draft || state.saving) return false;
    startAt = normDt(startAt);
    endAt = normDt(endAt);

    if ((startAt && !endAt) || (!startAt && endAt)) {
      notify('시작·종료 시간을 둘 다 정해 주세요.', 'error');
      return false;
    }
    if (startAt && endAt) {
      var s = new Date(startAt).getTime();
      var e = new Date(endAt).getTime();
      if (isNaN(s) || isNaN(e)) { notify('날짜·시간 형식을 확인해 주세요.', 'error'); return false; }
      if (e <= s) { notify('종료 시간은 시작 시간보다 뒤여야 해요.', 'error'); return false; }
    }
    if (!open && (!startAt || !endAt)) {
      notify('마감/임시중지 기간의 시작·종료 날짜와 시간을 둘 다 정해 주세요.', 'error');
      return false;
    }

    STORES.forEach(function (st) {
      var cur = state.draft.stores[st.key];
      cur.open = open;
      cur.startAt = startAt;
      cur.endAt = endAt;
    });

    if (open && state.draft.pause.active) {
      state.draft.pause.active = false;
      state.draft.pause.startedAt = null;
      state.draft.pause.untilIso = null;
    }
    if (opts && opts.pause24 && !open) {
      state.draft.pause.active = true;
      state.draft.pause.startedAt = opts.startedAtIso || null;
      state.draft.pause.untilIso = opts.untilIso || null;
    }
    renderAll();
    // v2.16.1: 실제로 저장이 예약됐을 때만 '자동으로 저장돼요' 안내
    var scheduled = scheduleAutosave();
    return { ok: true, scheduled: scheduled };
  }

  function onBulkApply() {
    if (!state.refs || !state.draft || state.saving) return;
    var open = state.refs.bulkStatus.value === 'open';
    var start = state.refs.bulkStart.value;
    var end = state.refs.bulkEnd.value;
    var res = applyBulk(open, start, end);
    if (!res) return;
    if (!res.scheduled) {
      notify('전체 ' + storeCount() + '곳은 이미 그 설정으로 저장돼 있어요 — 저장할 변경이 없어요.');
      return;
    }
    notify(open
      ? '전체 ' + storeCount() + '곳을 오픈으로 일괄 적용했어요 — 자동으로 저장돼요.'
      : '전체 ' + storeCount() + '곳에 마감·임시중지 일정을 일괄 적용했어요 — 자동으로 저장돼요.');
  }

  function applyPreset(kind) {
    if (!state.draft || state.saving) return;
    var now = new Date();
    now.setSeconds(0, 0);

    if (kind === 'today-to-10') {
      var win = closingWindow(now);
      var start = win.start;
      var end = win.end;
      setBulkInputs(start, end, 'closed');
      if (state.draft.pause.active) {
        state.draft.pause.active = false;
        state.draft.pause.startedAt = null;
        state.draft.pause.untilIso = null;
      }
      var resToday = applyBulk(false, start, end);
      if (resToday) {
        notify(resToday.scheduled
          ? '오늘 마감 ~ 내일 10:00 일정을 전체 ' + storeCount() + '곳에 넣었어요 — 자동으로 저장돼요.'
          : '전체 ' + storeCount() + '곳은 이미 이 마감 일정이에요 — 저장할 변경이 없어요.');
      }
      return;
    }

    if (kind === '24h') {
      var until = new Date(now.getTime() + 24 * 60 * 60 * 1000);
      var s24 = toLocalInput(now);
      var e24 = toLocalInput(until);
      setBulkInputs(s24, e24, 'closed');
      var res24 = applyBulk(false, s24, e24, {
        pause24: true,
        startedAtIso: now.toISOString(),
        untilIso: until.toISOString()
      });
      if (res24) {
        notify(res24.scheduled
          ? storeCount() + '곳 모두 지금부터 24시간 중지로 넣었어요 — 자동으로 저장돼요.'
          : '전체 ' + storeCount() + '곳은 이미 24시간 중지 중이에요 — 저장할 변경이 없어요.');
      }
      return;
    }

    if (kind === 'open-now') {
      setBulkInputs('', '', 'open');
      var resOpen = applyBulk(true, '', '');
      if (resOpen) {
        notify(resOpen.scheduled
          ? storeCount() + '곳 모두 지금 바로 오픈으로 바꿨어요 — 자동으로 저장돼요.'
          : '전체 ' + storeCount() + '곳은 이미 오픈 상태예요 — 저장할 변경이 없어요.');
      }
    }
  }

  /* ===================== v2.23.0 ⚡ 자주 쓰는 휴무 프리셋 =====================
     · 1시간 쉬기 · 3시간 쉬기 · 오늘 마감(내일 10:00까지) · 지금 바로 오픈
     · 선택한 매장(또는 전체 8곳)에 기존 자동 저장 경로(save_store_controls_as_admin + force)로
       한 번에 적용. updated_at 이 반드시 갱신되도록 force 저장.
     · 실패 시 롤백하지 않고 에러 안내(초안 유지 → '다시 시도' 가능). */
  function holidayPresetWindow(kind, now) {
    var p = HOLIDAY_PRESETS[kind];
    if (!p || p.openState) return null;
    var t = new Date(now.getTime());
    t.setSeconds(0, 0);
    if (p.until10) {
      var w = closingWindow(t);
      return { start: w.start, end: w.end };
    }
    var end = new Date(t.getTime() + (p.mins || 0) * 60000);
    return { start: toLocalInput(t), end: toLocalInput(end) };
  }

  function targetLabel(target) {
    if (!target || target === 'all') return '전체 ' + storeCount() + '곳';
    var st = storeByKey(target);
    return st ? st.name : target;
  }

  function applyHolidayPreset(kind, target) {
    var preset = HOLIDAY_PRESETS[kind];
    if (!preset) return Promise.resolve({ ok: false, reason: 'invalid', error: '알 수 없는 프리셋이에요.' });
    if (!state.admin) return Promise.resolve({ ok: false, reason: 'forbidden', error: '관리자 로그인이 만료됐어요. 다시 로그인해 주세요.' });
    if (!state.draft || !state.saved) return Promise.resolve({ ok: false, reason: 'not_ready', error: '매장 상태를 불러오지 못했어요.' });
    if (state.saving || auto.inflight) return Promise.resolve({ ok: false, reason: 'busy', error: '저장 중이에요. 잠시 후 다시 시도해 주세요.' });
    var all = !target || target === 'all';
    var keys = all ? STORES.map(function (s) { return s.key; }) : [String(target)];
    for (var i = 0; i < keys.length; i++) {
      if (!state.draft.stores[keys[i]]) return Promise.resolve({ ok: false, reason: 'unknown', error: '매장을 찾을 수 없어요.' });
    }
    var now = new Date();
    var nowIso = now.toISOString();
    var open = Boolean(preset.openState);
    var win = holidayPresetWindow(kind, now);
    keys.forEach(function (key) {
      var cur = state.draft.stores[key];
      cur.open = open;
      if (win) { cur.startAt = win.start; cur.endAt = win.end; }
      else { cur.startAt = ''; cur.endAt = ''; }
      cur.updatedAt = nowIso;
    });
    if (open && all && state.draft.pause.active) {
      state.draft.pause.active = false;
      state.draft.pause.startedAt = null;
      state.draft.pause.untilIso = null;
    }
    if (auto.timer) { clearTimeout(auto.timer); auto.timer = null; }
    auto.queued = false;
    auto.force = true; // 같은 값이어도 updated_at 을 갱신해 5분 자동 감지를 깨움
    renderAll();
    return runAutosave().then(function () {
      if (auto.status === 'saved') {
        return {
          ok: true, kind: kind, label: preset.label, target: all ? 'all' : keys[0], keys: keys,
          savedAt: auto.savedAt || nowIso, open: open,
          startAt: win ? win.start : '', endAt: win ? win.end : ''
        };
      }
      return { ok: false, reason: 'save_failed', error: auto.error || '저장하지 못했어요. 잠시 후 다시 시도해 주세요.' };
    });
  }

  function onHolidayPresetClick(kind) {
    if (!state.refs || !state.draft || state.saving) return;
    var sel = state.refs.quickTarget;
    var target = sel ? (sel.value || 'all') : 'all';
    applyHolidayPreset(kind, target).then(function (res) {
      if (res && res.ok) {
        var when = res.startAt ? ' (' + fmtLocalInput(res.startAt) + ' ~ ' + fmtLocalInput(res.endAt) + ')' : '';
        notify(targetLabel(target) + ' — ' + res.label + when + ' 저장됨 · 5분 내 자동 반영');
      } else {
        notify((res && res.error) || '저장하지 못했어요. 잠시 후 다시 시도해 주세요.', 'error');
      }
    });
  }

  /* ===================== v2.26.0 ⏰ 예약 마감·오픈 =====================
     · loadSchedules : list_store_schedules_as (미리보기/DB 미설치 시 localStorage 폴백)
     · createSchedule : create_store_schedule_as(p_token, p_run_at ISO, p_action, p_targets JSON 배열, p_memo)
     · cancelSchedule : cancel_store_schedule_as(p_token, p_id) — pending 만 취소
     · getNextSchedule : 홈 '지금 매장 상태' 배너에 가장 이른 pending 1건 */
  function notifyHomeChange() {
    try { if (state.ctx && typeof state.ctx.onChange === 'function') state.ctx.onChange(); } catch (e) { /* 무시 */ }
  }

  function readLocalSchedules() {
    try {
      var raw = localStorage.getItem(LS_SCHED_KEY);
      var arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr.map(normalizeSchedRow) : [];
    } catch (e) { return []; }
  }
  function writeLocalSchedules(rows) {
    try { localStorage.setItem(LS_SCHED_KEY, JSON.stringify(rows)); } catch (e) { /* 무시 */ }
  }
  function applySchedRows(rows) {
    var all = (rows || []).map(normalizeSchedRow);
    var cutoff = Date.now() - 30 * 86400000;
    state.sched.upcoming = sortSchedRows(all.filter(function (r) { return r.status === 'pending'; }), true);
    state.sched.recent = sortSchedRows(all.filter(function (r) {
      return r.status !== 'pending' && (new Date(r.run_at).getTime() || 0) >= cutoff;
    }), false).slice(0, 50);
    state.sched.loaded = true;
    state.sched.loading = false;
    state.sched.error = '';
  }

  function loadSchedules(force) {
    var c = state.ctx;
    if (!state.mounted || !c || !state.admin) return Promise.resolve();
    var session = typeof c.getSession === 'function' ? c.getSession() : null;
    var isPreview = typeof c.isPreview === 'function' && c.isPreview();
    var token = session ? (session.token || null) : null;
    var forKey = isPreview ? 'local' : (token || '');
    if (!force && state.sched.loaded && state.sched.loadedFor === forKey) return Promise.resolve();
    if (state.sched.loading) return Promise.resolve();
    if (state.sched.loadedFor !== forKey) {
      state.sched.loaded = false;
      state.sched.upcoming = [];
      state.sched.recent = [];
      state.sched.local = isPreview;
    }
    state.sched.loadedFor = forKey;
    state.sched.loading = true;
    state.sched.error = '';
    renderSched();
    if (isPreview || state.sched.local) {
      state.sched.local = true;
      applySchedRows(readLocalSchedules());
      renderSched();
      notifyHomeChange();
      return Promise.resolve();
    }
    if (!token) {
      state.sched.loading = false;
      state.sched.error = 'forbidden';
      renderSched();
      return Promise.resolve();
    }
    return rpc(RPC_SCHED_LIST, { p_token: token }).then(function (res) {
      if (!res || res.ok !== true) throw new Error((res && res.reason === 'forbidden') ? 'forbidden' : 'load_failed');
      state.sched.local = false;
      state.sched.upcoming = sortSchedRows((res.upcoming || []).map(normalizeSchedRow).filter(function (r) { return r.status === 'pending'; }), true);
      state.sched.recent = sortSchedRows((res.recent || []).map(normalizeSchedRow).filter(function (r) { return r.status !== 'pending'; }), false);
      state.sched.loaded = true;
      state.sched.loading = false;
      state.sched.error = '';
      renderSched();
      notifyHomeChange();
    }).catch(function (err) {
      if (isMissingSchemaError(err)) {
        state.sched.local = true;
        applySchedRows(readLocalSchedules());
        renderSched();
        notifyHomeChange();
        return;
      }
      state.sched.loading = false;
      state.sched.loaded = false;
      state.sched.error = (err && err.message === 'forbidden') ? 'forbidden' : 'error';
      renderSched();
    });
  }

  function createSchedule(opts) {
    var o = opts || {};
    if (!state.admin) return Promise.resolve({ ok: false, reason: 'forbidden', error: schedReasonText('forbidden') });
    var action = o.action === 'open' ? 'open' : 'close';
    var targets = Array.isArray(o.targets) && o.targets.length ? o.targets.map(String) : ['all'];
    var iso = kstInputToIso(o.runAtInput || '') || (o.runAt || '');
    if (!iso || isNaN(new Date(iso).getTime())) return Promise.resolve({ ok: false, reason: 'invalid_time', error: schedReasonText('invalid_time') });
    var memo = (o.memo == null ? '' : String(o.memo)).trim().slice(0, 60);
    if (state.sched.busy) return Promise.resolve({ ok: false, reason: 'busy', error: '예약을 처리 중이에요. 잠시 후 다시 시도해 주세요.' });
    var c = state.ctx || {};
    var isPreview = typeof c.isPreview === 'function' && c.isPreview();
    var session = typeof c.getSession === 'function' ? c.getSession() : null;
    var token = session ? (session.token || null) : null;

    function localCreate() {
      var rows = readLocalSchedules();
      var maxId = 0;
      rows.forEach(function (r) { if (r.id > maxId) maxId = r.id; });
      var row = normalizeSchedRow({
        id: maxId + 1, run_at: iso, action: action, targets: targets, memo: memo,
        status: 'pending', result: '', created_by: session ? (session.userId || '') : '',
        created_at: new Date().toISOString(), executed_at: null
      });
      rows.push(row);
      writeLocalSchedules(rows);
      applySchedRows(rows);
      renderSched();
      notifyHomeChange();
      return { ok: true, id: row.id, row: row };
    }

    if (isPreview || state.sched.local) return Promise.resolve(localCreate());
    if (!token) return Promise.resolve({ ok: false, reason: 'forbidden', error: schedReasonText('forbidden') });

    state.sched.busy = true;
    renderSched();
    return rpc(RPC_SCHED_CREATE, { p_token: token, p_run_at: iso, p_action: action, p_targets: targets, p_memo: memo || null }).then(function (res) {
      state.sched.busy = false;
      if (!res || res.ok !== true) {
        var reason = (res && res.reason) || 'failed';
        renderSched();
        return { ok: false, reason: reason, error: schedReasonText(reason) };
      }
      var row = normalizeSchedRow(res.row || { id: res.id, run_at: iso, action: action, targets: targets, memo: memo, status: 'pending' });
      return loadSchedules(true).then(function () { return { ok: true, id: row.id, row: row }; });
    }).catch(function (err) {
      state.sched.busy = false;
      if (isMissingSchemaError(err)) { state.sched.local = true; return localCreate(); }
      renderSched();
      return { ok: false, reason: 'failed', error: (err && err.message === 'forbidden') ? schedReasonText('forbidden') : '예약을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.' };
    });
  }

  function cancelSchedule(id) {
    var numId = Number(id) || 0;
    if (!state.admin || !numId) return Promise.resolve({ ok: false, reason: 'not_found', error: schedReasonText('not_found') });
    if (state.sched.busy) return Promise.resolve({ ok: false, reason: 'busy', error: '예약을 처리 중이에요. 잠시 후 다시 시도해 주세요.' });
    var c = state.ctx || {};
    var isPreview = typeof c.isPreview === 'function' && c.isPreview();
    var session = typeof c.getSession === 'function' ? c.getSession() : null;
    var token = session ? (session.token || null) : null;

    function localCancel() {
      var rows = readLocalSchedules();
      var hit = null;
      rows.forEach(function (r) { if (r.id === numId) hit = r; });
      if (!hit) return { ok: false, reason: 'not_found', error: schedReasonText('not_found') };
      if (hit.status !== 'pending') return { ok: false, reason: 'not_pending', error: schedReasonText('not_pending') };
      hit.status = 'canceled';
      hit.executed_at = new Date().toISOString();
      writeLocalSchedules(rows);
      applySchedRows(rows);
      renderSched();
      notifyHomeChange();
      return { ok: true, id: numId, status: 'canceled' };
    }

    if (isPreview || state.sched.local) return Promise.resolve(localCancel());
    if (!token) return Promise.resolve({ ok: false, reason: 'forbidden', error: schedReasonText('forbidden') });

    state.sched.busy = true;
    renderSched();
    return rpc(RPC_SCHED_CANCEL, { p_token: token, p_id: numId }).then(function (res) {
      state.sched.busy = false;
      if (!res || res.ok !== true) {
        var reason = (res && res.reason) || 'failed';
        if (reason === 'not_pending' || reason === 'not_found') loadSchedules(true);
        else renderSched();
        return { ok: false, reason: reason, error: schedReasonText(reason) };
      }
      return loadSchedules(true).then(function () { return { ok: true, id: numId, status: 'canceled' }; });
    }).catch(function (err) {
      state.sched.busy = false;
      if (isMissingSchemaError(err)) { state.sched.local = true; return localCancel(); }
      renderSched();
      return { ok: false, reason: 'failed', error: '예약을 취소하지 못했어요. 잠시 후 다시 시도해 주세요.' };
    });
  }

  function getNextSchedule() {
    if (!state.admin) return null;
    var up = (state.sched && state.sched.upcoming) || [];
    if (!up.length) return null;
    var row = up[0];
    return {
      id: row.id, runAt: row.run_at, action: row.action, targets: clone(row.targets), memo: row.memo || '',
      whenShort: fmtSchedShort(row.run_at),
      label: schedTargetLabel(row.targets) + ' ' + schedActionLabel(row.action)
    };
  }

  function schedMainText(row) {
    return '⏰ ' + fmtSchedFull(row.run_at) + ' · ' + schedTargetLabel(row.targets) + ' · ' + schedActionLabel(row.action);
  }

  function buildSchedItem(row, isPending) {
    var item = document.createElement('div');
    item.className = 'sc-sched-item is-' + row.status;
    item.dataset.schedId = String(row.id);
    item.dataset.status = row.status;
    var top = document.createElement('div');
    top.className = 'sc-sched-item-top';
    var badge = document.createElement('span');
    badge.className = 'sc-sched-badge is-' + row.status;
    badge.textContent = SCHED_STATUS[row.status] || '[예정]';
    var main = document.createElement('span');
    main.className = 'sc-sched-main';
    main.textContent = schedMainText(row);
    top.appendChild(main);
    /* v2.29.0 📅 예약한 날이 공휴일이면 빨간 배지 */
    var holRow = scKrHoliday(scKstDateOfIso(row.run_at));
    if (holRow) {
      var hTag = document.createElement('span');
      hTag.className = 'sc-sched-holiday' + (holRow.kind === 'substitute' ? ' is-sub' : '');
      hTag.textContent = '🔴 ' + holRow.label;
      hTag.title = holRow.date + ' · ' + holRow.label;
      hTag.dataset.schedHoliday = holRow.name;
      top.appendChild(document.createTextNode(' · '));
      top.appendChild(hTag);
    }
    top.appendChild(document.createTextNode(' · '));
    top.appendChild(badge);
    if (isPending) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sc-sched-cancel';
      btn.dataset.schedCancel = String(row.id);
      btn.textContent = '취소';
      btn.disabled = Boolean(state.sched.busy);
      btn.addEventListener('click', function () { onSchedCancelClick(row.id, btn); });
      top.appendChild(btn);
    }
    item.appendChild(top);
    var bits = [];
    if (row.result) bits.push(row.result);
    if (row.memo) bits.push('메모: ' + row.memo);
    if (bits.length) {
      var sub = document.createElement('div');
      sub.className = 'sc-sched-sub';
      sub.textContent = bits.join(' · ');
      item.appendChild(sub);
    }
    return item;
  }

  function renderSched() {
    if (!state.mounted || !state.refs) return;
    var r = state.refs;
    if (!r.schedSection) return;
    r.schedSection.hidden = !state.admin;
    if (!state.admin) return;
    var sc = state.sched;
    var upCount = (sc.upcoming || []).length;
    if (r.schedCount) r.schedCount.textContent = '예정 ' + upCount + '건';
    if (r.schedList) {
      r.schedList.textContent = '';
      (sc.upcoming || []).forEach(function (row) { r.schedList.appendChild(buildSchedItem(row, true)); });
    }
    if (r.schedEmpty) {
      var msg = '';
      if (sc.loading && !sc.loaded) msg = '예약을 불러오는 중…';
      else if (sc.error === 'forbidden') msg = '관리자 로그인이 만료됐어요. 다시 로그인해 주세요.';
      else if (sc.error) msg = '예약 목록을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.';
      else if (sc.loaded && upCount === 0) msg = '예약된 마감·오픈이 없어요';
      r.schedEmpty.hidden = !msg;
      r.schedEmpty.textContent = msg;
    }
    var hist = sc.recent || [];
    if (r.schedHistWrap) r.schedHistWrap.hidden = hist.length === 0;
    if (r.schedHistory) {
      r.schedHistory.textContent = '';
      hist.forEach(function (row) { r.schedHistory.appendChild(buildSchedItem(row, false)); });
    }
    if (r.schedLocalNote) {
      var isPreview = false;
      try { isPreview = Boolean(state.ctx && state.ctx.isPreview && state.ctx.isPreview()); } catch (e) { isPreview = false; }
      r.schedLocalNote.hidden = !(sc.local && !isPreview);
    }
    if (r.schedAdd) {
      r.schedAdd.disabled = Boolean(sc.busy);
      r.schedAdd.textContent = sc.busy ? '처리 중…' : '＋ 예약 추가';
    }
    if (r.schedTargetSelect) r.schedTargetSelect.disabled = Boolean(sc.busy);
    if (r.schedActionSelect) r.schedActionSelect.disabled = Boolean(sc.busy);
    updateSchedHolidayBadge();
  }

  function setSchedMsg(text, variant) {
    var el = state.refs && state.refs.schedMsg;
    if (!el) return;
    if (!text) { el.hidden = true; el.textContent = ''; el.removeAttribute('data-state'); return; }
    el.hidden = false;
    el.textContent = text;
    el.dataset.state = variant || 'info';
  }

  function onSchedAddClick() {
    if (!state.admin || !state.refs) return;
    var r = state.refs;
    if (state.sched.busy) return;
    r.schedRunAt.classList.remove('is-invalid');
    var target = r.schedTarget ? (r.schedTarget.value || 'all') : 'all';
    var action = (r.schedAction && r.schedAction.value === 'open') ? 'open' : 'close';
    var val = r.schedRunAt ? (r.schedRunAt.value || '') : '';
    var iso = kstInputToIso(val);
    if (!iso) {
      r.schedRunAt.classList.add('is-invalid');
      setSchedMsg('예약 시각을 입력해 주세요.', 'error');
      return;
    }
    if (new Date(iso).getTime() < Date.now() + 60000) {
      r.schedRunAt.classList.add('is-invalid');
      setSchedMsg('예약 시각은 지금보다 최소 1분 이후여야 해요.', 'error');
      return;
    }
    var memo = (r.schedMemo && r.schedMemo.value ? r.schedMemo.value : '').trim();
    var targets = target === 'all' ? ['all'] : [target];
    setSchedMsg('', '');
    createSchedule({ runAtInput: val, action: action, targets: targets, memo: memo }).then(function (res) {
      if (res && res.ok) {
        var msg = '⏰ 예약 추가됨 — ' + fmtSchedFull(iso) + ' · ' + schedTargetLabel(targets) + ' · ' + schedActionLabel(action);
        setSchedMsg(msg, 'saved');
        notify(msg);
        if (r.schedMemo) r.schedMemo.value = '';
        if (r.schedRunAt) r.schedRunAt.value = defaultSchedInput();
        updateSchedHolidayBadge();
      } else {
        var err = (res && res.error) || '예약을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.';
        if (res && res.reason === 'invalid_time') r.schedRunAt.classList.add('is-invalid');
        setSchedMsg(err, 'error');
        notify(err, 'error');
      }
    });
  }

  function onSchedCancelClick(id, btn) {
    if (!state.admin || state.sched.busy) return;
    if (btn) btn.disabled = true;
    cancelSchedule(id).then(function (res) {
      if (res && res.ok) {
        setSchedMsg('예약을 취소했어요.', 'saved');
        notify('예약을 취소했어요.');
      } else {
        var err = (res && res.error) || '예약을 취소하지 못했어요.';
        setSchedMsg(err, 'error');
        notify(err, 'error');
      }
    });
  }

  function revertDraft() {
    if (!state.saved || state.saving) return;
    if (!isDirty()) { notify('되돌릴 변경이 없어요.'); return; }
    state.draft = clone(state.saved);
    renderAll();
    scheduleAutosave();
    notify('마지막으로 저장한 설정으로 되돌렸어요.');
  }

  function validateDraft() {
    for (var i = 0; i < STORES.length; i++) {
      var st = STORES[i];
      var cur = state.draft.stores[st.key];
      var hasS = !!cur.startAt, hasE = !!cur.endAt;
      if (hasS !== hasE) return st.name + ' 매장의 시작·종료 시간을 둘 다 입력해 주세요.';
      if (hasS && hasE) {
        var s = new Date(cur.startAt).getTime();
        var e = new Date(cur.endAt).getTime();
        if (isNaN(s) || isNaN(e)) return st.name + ' 매장의 날짜·시간 형식을 확인해 주세요.';
        if (e <= s) return st.name + ' 매장의 종료 시간은 시작 시간보다 뒤여야 해요.';
      }
    }
    /* v2.23.0 ⏰ 브레이크타임 시간 검사 */
    for (var b = 0; b < BREAK_KEYS.length; b++) {
      var bk = BREAK_KEYS[b];
      var bt = state.draft.breakTimes && state.draft.breakTimes[bk];
      if (!bt) continue;
      var bst = storeByKey(bk);
      var bname = bst ? bst.name : bk;
      if (!isHHMM(bt.start) || !isHHMM(bt.end)) return bname + ' 브레이크타임 시간을 HH:MM 형식으로 입력해 주세요.';
      if (bt.enabled && bt.start === bt.end) return bname + ' 브레이크타임 시작·종료 시각이 같아요.';
    }
    return '';
  }

  function failureMessage(reason) {
    if (reason === 'forbidden') return '관리자 로그인이 만료됐어요. 다시 로그인해 주세요.';
    if (reason === 'too_large') return '설정 데이터가 너무 커요.';
    if (reason === 'local_storage') return '브라우저 저장 공간이 부족해요.';
    if (reason === 'network') return '네트워크 연결을 확인해 주세요.';
    return '저장하지 못했어요. 잠시 후 다시 시도해 주세요.';
  }

  /* ===================== 자동 저장 (v2.14.4) =====================
     스위치·품절·시간·메모 등 설정을 바꾸면 저장 버튼 없이 약 0.8초 디바운스 뒤
     save_store_controls_as_admin RPC 로 자동 저장합니다.
     · 연속 변경 → 마지막 상태만 한 번에 저장 (디바운스)
     · 저장 요청 중 추가 변경 → 직전 요청이 끝난 뒤 자동으로 다시 저장 */
  function fmtClock(d) {
    var t = d ? new Date(d) : new Date();
    if (isNaN(t.getTime())) t = new Date();
    return pad2(t.getHours()) + ':' + pad2(t.getMinutes()) + ':' + pad2(t.getSeconds());
  }

  function resetAuto() {
    if (auto.timer) clearTimeout(auto.timer);
    auto.timer = null;
    auto.inflight = false;
    auto.queued = false;
    auto.status = 'idle';
    auto.savedAt = null;
    auto.error = '';
    auto.hold = '';
    auto.force = false;
    auto.gen++;
  }

  function autoText() {
    if (auto.status === 'pending' || auto.status === 'saving') return '자동 저장 중…';
    if (auto.status === 'saved') {
      return '저장됨 · 5분 내 자동 반영' + (auto.savedAt ? ' · ' + fmtClock(auto.savedAt) + ' 저장' : '');
    }
    if (auto.status === 'error') return '자동 저장 실패 · 다시 시도';
    if (auto.status === 'hold') return '자동 저장 보류 · ' + (auto.hold || '입력값을 확인해 주세요.');
    return '자동 저장 켜짐 · 누르면 바로 저장돼요';
  }

  function renderAutosaveBar() {
    if (!state.refs || !state.refs.autoBar || !state.refs.autoText) return;
    var r = state.refs;
    r.autoBar.setAttribute('data-state', auto.status);
    r.autoText.textContent = autoText();
    if (r.autoRetry) r.autoRetry.hidden = auto.status !== 'error';
    r.autoBar.title = (auto.status === 'error' && auto.error) ? auto.error : '';
  }

  /* opts.force === true 이면 isDirty() 가 false 여도 한 번 저장합니다 (v2.16.1 — 전체 마감).
     반환값: 실제로 저장을 예약(또는 진행)했으면 true, 저장할 변경이 없어 아무것도 안 했으면 false. */
  function scheduleAutosave(opts) {
    if (!state.draft || !state.saved || !state.admin) return false;
    if (opts && opts.force) auto.force = true;
    if (auto.timer) { clearTimeout(auto.timer); auto.timer = null; }
    auto.error = '';
    auto.hold = '';
    if (!isDirty() && !auto.force) {
      if (!auto.inflight) auto.status = auto.savedAt ? 'saved' : 'idle';
      renderAutosaveBar();
      return false;
    }
    auto.status = 'pending';
    renderAutosaveBar();
    var scheduledGen = auto.gen;
    auto.timer = setTimeout(function () {
      auto.timer = null;
      if (scheduledGen !== auto.gen) return;
      runAutosave();
    }, AUTO_DELAY);
    return true;
  }

  function draftKey(p) {
    if (!p) return '';
    return JSON.stringify({
      pause: p.pause,
      stores: p.stores,
      soldOutMenus: p.soldOutMenus,
      soldOutOptions: p.soldOutOptions,
      breakTimes: p.breakTimes,
      soldOutUntil: p.soldOutUntil
    });
  }

  function buildSavePayload() {
    var payload = clone(state.draft);
    payload.applied = clone(state.saved.applied);
    payload.appliedPause = Boolean(state.saved.appliedPause);
    payload.appliedTimes = clone(state.saved.appliedTimes);
    payload.appliedSoldOutMenus = clone(state.saved.appliedSoldOutMenus);
    payload.appliedSoldOutOptions = clone(state.saved.appliedSoldOutOptions);
    payload.appliedBreakTimes = clone(state.saved.appliedBreakTimes);
    payload.version = 1;

    var nowIso = new Date().toISOString();
    STORES.forEach(function (st) {
      var cur = payload.stores[st.key];
      var prev = state.saved.stores[st.key];
      if (prev && (cur.open !== prev.open ||
          (cur.startAt || '') !== (prev.startAt || '') ||
          (cur.endAt || '') !== (prev.endAt || '') ||
          (cur.memo || '') !== (prev.memo || ''))) {
        cur.updatedAt = nowIso;
      }
    });
    return payload;
  }

  function persistWithFallback(payload) {
    return persist(payload).catch(function (err) {
      if (isMissingSchemaError(err)) {
        // RPC 가 그새 사라진 경우 → localStorage 폴백으로 한 번 더 시도
        state.storage = 'local';
        state.dbMissing = true;
        return persist(payload);
      }
      throw err;
    });
  }

  function errorReason(err) {
    var msg = String((err && err.message) || '');
    if (msg === 'forbidden') return 'forbidden';
    if (msg === 'save_too_large') return 'too_large';
    if (msg === 'local_storage') return 'local_storage';
    if (/Failed to fetch|NetworkError/i.test(msg)) return 'network';
    return '';
  }

  function runAutosave() {
    if (!state.draft || !state.saved || !state.admin) return Promise.resolve();
    if (state.saving || auto.inflight) { auto.queued = true; return Promise.resolve(); }
    if (!isDirty() && !auto.force) {
      if (auto.status !== 'error') auto.status = auto.savedAt ? 'saved' : 'idle';
      renderAutosaveBar();
      return Promise.resolve();
    }
    var invalid = validateDraft();
    if (invalid) {
      auto.status = 'hold';
      auto.hold = invalid;
      renderAutosaveBar();
      return Promise.resolve();
    }

    auto.inflight = true;
    auto.queued = false;
    auto.status = 'saving';
    auto.error = '';
    renderAutosaveBar();

    var gen = auto.gen;
    var before = draftKey(state.draft);
    var payload = buildSavePayload();

    return persistWithFallback(payload).then(function (storedPayload) {
      if (gen !== auto.gen) return;
      auto.inflight = false;
      auto.force = false;
      state.saved = storedPayload;
      // 요청 중 추가 변경이 없으면 draft 를 저장본으로 정리 (있으면 변경분 보존)
      if (draftKey(state.draft) === before) state.draft = clone(storedPayload);
      state.loaded = true;
      auto.savedAt = storedPayload.savedAt || new Date().toISOString();
      auto.status = 'saved';
      auto.hold = '';
      renderAll();
      if (auto.queued || isDirty()) {
        auto.queued = false;
        if (auto.timer) { clearTimeout(auto.timer); auto.timer = null; }
        auto.status = 'pending';
        renderAutosaveBar();
        auto.timer = setTimeout(function () { auto.timer = null; runAutosave(); }, 50);
      }
    }).catch(function (err) {
      if (gen !== auto.gen) return;
      auto.inflight = false;
      auto.status = 'error';
      auto.error = failureMessage(errorReason(err));
      renderAutosaveBar();
    });
  }

  function retryAutosave() {
    if (auto.timer) { clearTimeout(auto.timer); auto.timer = null; }
    auto.queued = false;
    runAutosave();
  }

  /* 수동 '지금 바로 저장' 버튼 — 자동 저장을 기다리지 않고 즉시 저장 */
  function save() {
    if (!state.draft || !state.saved || state.saving) return Promise.resolve(false);
    if (auto.timer) { clearTimeout(auto.timer); auto.timer = null; }
    var invalid = validateDraft();
    if (invalid) { notify(invalid, 'error'); return Promise.resolve(false); }
    if (!isDirty() && !auto.force) {
      notify('저장할 변경이 없어요.');
      if (!auto.inflight && auto.status !== 'saved') {
        auto.status = auto.savedAt ? 'saved' : 'idle';
        renderAutosaveBar();
      }
      return Promise.resolve(true);
    }

    state.saving = true;
    auto.status = 'saving';
    auto.error = '';
    renderAll();

    var gen = auto.gen;
    var before = draftKey(state.draft);
    var payload = buildSavePayload();

    return persistWithFallback(payload).then(function (storedPayload) {
      if (gen !== auto.gen) return false;
      state.saving = false;
      auto.inflight = false;
      auto.queued = false;
      state.saved = storedPayload;
      var same = draftKey(state.draft) === before;
      if (same) state.draft = clone(storedPayload);
      state.loaded = true;
      auto.savedAt = storedPayload.savedAt || new Date().toISOString();
      auto.status = 'saved';
      auto.force = false;
      renderAll();
      notify('저장했어요.');
      if (!same) scheduleAutosave();
      return true;
    }).catch(function (err) {
      if (gen !== auto.gen) return false;
      state.saving = false;
      auto.status = 'error';
      auto.error = failureMessage(errorReason(err));
      renderAll();
      notify(auto.error, 'error');
      return false;
    });
  }

  function markApplied() {
    if (!state.saved || !state.draft || state.saving) return Promise.resolve();
    if (isDirty()) { notify('자동 저장이 끝난 뒤 다시 눌러 주세요.', 'error'); return Promise.resolve(); }
    var pend = pendingInfo();
    if (pend.total === 0) { notify('적용 대기 중인 변경이 없어요.'); return Promise.resolve(); }
    if (!window.confirm('실제 매장에 반영이 끝났다면 눌러 주세요. 적용 대기 표시가 사라져요.')) return Promise.resolve();

    state.saving = true;
    renderAll();
    var payload = clone(state.saved);
    var applied = {}, appliedTimes = {};
    STORES.forEach(function (s) {
      applied[s.key] = payload.stores[s.key].open;
      appliedTimes[s.key] = {
        startAt: payload.stores[s.key].startAt || '',
        endAt: payload.stores[s.key].endAt || ''
      };
    });
    payload.applied = applied;
    payload.appliedPause = Boolean(payload.pause.active);
    payload.appliedTimes = appliedTimes;
    payload.appliedSoldOutMenus = clone(payload.soldOutMenus);
    payload.appliedSoldOutOptions = clone(payload.soldOutOptions);
    payload.appliedBreakTimes = clone(payload.breakTimes || {});

    return persist(payload).then(function (storedPayload) {
      state.saving = false;
      state.saved = storedPayload;
      state.draft = clone(storedPayload);
      auto.savedAt = storedPayload.savedAt || auto.savedAt;
      auto.status = 'saved';
      auto.force = false;
      renderAll();
      notify('적용 대기 표시를 지웠어요.');
    }).catch(function () {
      state.saving = false;
      renderAll();
      notify('적용 완료 표시를 저장하지 못했어요. 잠시 후 다시 시도해 주세요.', 'error');
    });
  }

  /* ===================== 품절 동작 ===================== */
  function revertSoldOut() {
    if (!state.draft || !state.saved || state.saving || soRefresh.busy) return;
    var baseM = state.saved.appliedSoldOutMenus || {};
    var baseO = state.saved.appliedSoldOutOptions || {};
    var diff = diffSoldOut(state.draft.soldOutMenus, state.draft.soldOutOptions, baseM, baseO);
    if (diff.total === 0) { notify('되돌릴 품절 변경이 없어요.'); return; }
    state.draft.soldOutMenus = clone(baseM);
    state.draft.soldOutOptions = clone(baseO);
    pruneSoldOutUntil();
    clearSoRefreshStatus();
    renderSoldOutPanel();
    renderStatusBits();
    renderSoldOutDigest();
    scheduleAutosave();
    notify('품절 변경을 되돌렸어요.');
  }

  function matchQuery(mode, item, groupName, query) {
    if (!query) return true;
    if (mode === 'menus') {
      return (item.name + ' ' + (groupName || '')).toLowerCase().indexOf(query) !== -1;
    }
    return item.name.toLowerCase().indexOf(query) !== -1;
  }

  function soldOutAllOn() {
    if (!state.draft || state.saving || soRefresh.busy) return;
    var cat = getCatalog();
    if (!cat) return;
    var mode = state.soUi.mode;
    var query = String(state.soUi.query || '').trim().toLowerCase();
    var shops = cat.stores.filter(function (st) {
      return state.soUi.store === 'all' || String(st.shopId) === state.soUi.store;
    });
    var changed = 0;
    shops.forEach(function (st) {
      var sid = String(st.shopId);
      /* v2.33.1 soldout 모드에서는 보이는 품절 메뉴 + 품절 옵션 모두 판매중으로 */
      if (mode === 'menus' || mode === 'soldout') {
        (st.menus || []).forEach(function (m) {
          if (query && (m.name + ' ' + (m.group || '')).toLowerCase().indexOf(query) === -1) return;
          if (isMenuSoldOut(sid, m.name)) { setMenuSoldOut(sid, m.name, false); changed++; }
        });
      }
      if (mode === 'options' || mode === 'soldout') {
        (st.optionGroups || []).forEach(function (g) {
          var gHit = !!query && g.name.toLowerCase().indexOf(query) !== -1;
          (g.options || []).forEach(function (o) {
            if (query && !gHit && o.name.toLowerCase().indexOf(query) === -1) return;
            if (isOptionSoldOut(sid, g.id, o.name)) { setOptionSoldOut(sid, g.id, o.name, false); changed++; }
          });
        });
      }
    });
    if (!changed) { notify('보이는 항목이 이미 모두 판매중이에요.'); return; }
    pruneSoldOutUntil();
    clearSoRefreshStatus();
    renderSoldOutPanel();
    renderStatusBits();
    renderSoldOutDigest();
    var scheduled = scheduleAutosave();
    notify('보이는 항목 ' + changed + '개를 판매중으로 바꿨어요' + (scheduled ? ' — 자동으로 저장돼요.' : '.'));
  }

  /* ===================== DOM 만들기 ===================== */
  function buildPanelDom(panel) {
    panel.innerHTML = [
      '<div class="dash-lock dash-lock--store" id="scLock" hidden>',
        '<span class="dash-lock-ic" aria-hidden="true">',
          '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="10.5" width="16" height="11" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/><circle cx="12" cy="15.5" r="1.4"/><path d="M12 16.9v2.2"/></svg>',
        '</span>',
        '<h2 class="dash-lock-title">🔒 관리자 전용 매장 ON·OFF</h2>',
        '<p class="dash-lock-desc">매장 영업 ON/OFF와 24시간 전체 임시중지, 메뉴·옵션 품절 설정은 관리자 권한이 있는 계정만 바꿀 수 있습니다.</p>',
        '<p class="dash-lock-member" id="scLockMember" hidden>현재 계정은 일반 회원입니다. 최고 관리자에게 권한을 요청하세요.</p>',
        '<button class="dash-lock-btn" id="scLockLogin" type="button">로그인</button>',
      '</div>',
      '<div class="sc-body" id="scBody" hidden>',
        '<div class="sc-head">',
          '<div class="sc-head-top">',
            '<span class="sc-eyebrow"><span class="sc-dot" aria-hidden="true"></span>ADMIN · STORE CONTROL</span>',
            '<span class="sc-source" id="scSource">—</span>',
          '</div>',
          '<h2 class="sc-title">매장 ON·OFF</h2>',
          '<p class="sc-desc">' + platformCountText() + ' — ' + storeCount() + '개 매장의 영업 상태와 기간을 한 화면에서 관리하고, 배민 메뉴·옵션 품절도 함께 바꿔요. 스위치를 누르면 <b>저장 버튼 없이 자동으로 저장</b>되고, 실제 매장은 5분 주기 자동 감지로 반영돼요.</p>',
        '</div>',
        '<div class="sc-notice" id="scNotice" hidden role="status"></div>',
        '<div id="scContent" hidden>',
          '<div class="sc-auto" id="scAutoBar" data-state="idle" role="status" aria-live="polite">',
            '<span class="sc-auto-dot" aria-hidden="true"></span>',
            '<span class="sc-auto-text" id="scAutoText">자동 저장 켜짐 · 누르면 바로 저장돼요</span>',
            '<button type="button" class="sc-auto-retry" id="scAutoRetry" hidden>다시 시도</button>',
          '</div>',
          '<p class="sc-auto-hint" id="scAutoHint">누르면 자동으로 저장되며, 실제 배민·쿠팡 매장은 5분 주기 자동 감지로 반영됩니다.</p>',
          '<div class="sc-subtabs" role="tablist" aria-label="매장 관리 구분">',
            '<button type="button" class="sc-subtab is-active" id="scTabStore" role="tab" aria-selected="true" aria-controls="scPaneStore">영업 ON·OFF</button>',
            '<button type="button" class="sc-subtab" id="scTabSoldOut" role="tab" aria-selected="false" aria-controls="scPaneSoldOut">메뉴 · 옵션 품절</button>',
          '</div>',

          '<div class="sc-pane" id="scPaneStore" role="tabpanel" aria-labelledby="scTabStore">',
            /* v2.23.0 ⚡ 자주 쓰는 휴무 프리셋 */
            '<section class="sc-presetbar" id="scHolidayPresets" aria-label="자주 쓰는 휴무 프리셋">',
              '<div class="sc-presetbar-head">',
                '<h3 class="sc-presetbar-title">⚡ 자주 쓰는 휴무 프리셋</h3>',
                '<label class="sc-presetbar-target"><span>적용 대상</span><select class="sc-select sc-presetbar-select" id="scQuickTarget" aria-label="휴무 프리셋 적용 대상"></select></label>',
              '</div>',
              '<div class="sc-presetbar-btns">',
                '<button type="button" class="sc-presetbar-btn" id="scQuickPreset1h">1시간 쉬기</button>',
                '<button type="button" class="sc-presetbar-btn" id="scQuickPreset3h">3시간 쉬기</button>',
                '<button type="button" class="sc-presetbar-btn" id="scQuickPresetToday">오늘 마감(내일 10:00까지)</button>',
                '<button type="button" class="sc-presetbar-btn sc-presetbar-btn--open" id="scQuickPresetOpen">지금 바로 오픈</button>',
              '</div>',
              '<p class="sc-presetbar-hint">선택한 매장(또는 전체 ' + storeCount() + '곳)에 한 번에 적용하고 바로 저장해요. 실패하면 화면 값은 그대로 두고 에러만 알려요.</p>',
            '</section>',
            /* v2.26.0 ⏰ 예약 마감·오픈 (접기·펼치기 가능 · 기본 펼침) */
            '<section class="sc-sched" id="scSchedSection" aria-label="예약 마감·오픈">',
              '<details class="sc-sched-details" id="scSchedDetails" open>',
                '<summary class="sc-sched-summary">',
                  '<span class="sc-sched-title">⏰ 예약 마감·오픈</span>',
                  '<span class="sc-sched-count" id="scSchedCount">예정 0건</span>',
                  '<span class="sc-sched-caret" aria-hidden="true">▾</span>',
                '</summary>',
                '<div class="sc-sched-body">',
                  '<p class="sc-sched-desc">정해 둔 시각이 되면 5분 주기 자동 반영이 선택한 매장을 <b>마감</b>하거나 <b>오픈</b>해요. 시각은 한국 시간(KST) 기준이에요.</p>',
                  '<div class="sc-sched-form">',
                    '<label class="sc-field"><span class="sc-field-label">대상</span><select class="sc-select" id="scSchedTarget" aria-label="예약 대상"></select></label>',
                    '<label class="sc-field"><span class="sc-field-label">동작</span><select class="sc-select" id="scSchedAction" aria-label="예약 동작"><option value="close">마감</option><option value="open">오픈</option></select></label>',
                    '<label class="sc-field"><span class="sc-field-label">시각 (한국 시간)</span><input class="sc-dt" type="datetime-local" id="scSchedRunAt" aria-label="예약 시각"><span class="sc-holiday-badge" id="scSchedHoliday" role="status" hidden></span></label>',
                    '<label class="sc-field"><span class="sc-field-label">메모 (선택)</span><input class="sc-input" type="text" id="scSchedMemo" maxlength="60" placeholder="예: 내일 10시 오픈" autocomplete="off" aria-label="예약 메모"></label>',
                  '</div>',
                  '<button type="button" class="sc-sched-add" id="scSchedAdd">＋ 예약 추가</button>',
                  '<p class="sc-sched-msg" id="scSchedMsg" role="status" hidden></p>',
                  '<p class="sc-sched-local" id="scSchedLocalNote" hidden>예약 기능 DB(store_schedules)가 아직 없어 지금은 이 브라우저에만 저장돼요.</p>',
                  '<div class="sc-sched-list" id="scSchedList"></div>',
                  '<p class="sc-sched-empty" id="scSchedEmpty" hidden>예약된 마감·오픈이 없어요</p>',
                  '<div class="sc-sched-hist" id="scSchedHistoryWrap" hidden>',
                    '<div class="sc-sched-hist-title">최근 예약 · 30일</div>',
                    '<div class="sc-sched-list" id="scSchedHistory"></div>',
                  '</div>',
                '</div>',
              '</details>',
            '</section>',
            /* v2.23.0 📢 품절 메뉴 한눈 모음 + ⏳ 자동 해제 시각 */
            '<section class="sc-so-digest" id="scSoldOutDigest" aria-label="품절 메뉴 한눈 모음">',
              '<div class="sc-digest-head"><h3 class="sc-digest-title">📢 지금 품절된 메뉴</h3><span class="sc-digest-count" id="scDigestCount">0개</span></div>',
              '<div class="sc-digest-list" id="scDigestList"></div>',
              '<p class="sc-digest-empty" id="scDigestEmpty" hidden>지금 품절된 메뉴가 없어요</p>',
            '</section>',
            '<section class="sc-bulk" id="scBulkBar" aria-label="전체 일괄 적용">',
              '<div class="sc-bulk-head">',
                '<h3 class="sc-bulk-title">전체 일괄 적용</h3>',
                '<span class="sc-bulk-sub">시작~종료 날짜·시간과 상태를 정하면 전체 ' + storeCount() + '곳에 한 번에 넣어요.</span>',
              '</div>',
              '<div class="sc-bulk-grid">',
                '<label class="sc-field"><span class="sc-field-label">시작</span><input class="sc-dt" type="datetime-local" id="scBulkStart" aria-label="일괄 적용 시작 날짜·시간"></label>',
                '<label class="sc-field"><span class="sc-field-label">종료</span><input class="sc-dt" type="datetime-local" id="scBulkEnd" aria-label="일괄 적용 종료 날짜·시간"></label>',
              '</div>',
              '<label class="sc-field"><span class="sc-field-label">상태</span><select class="sc-select" id="scBulkStatus" aria-label="일괄 적용 영업 상태"><option value="closed">마감 / 임시중지</option><option value="open">오픈</option></select></label>',
              '<button type="button" class="sc-bulk-apply" id="scBulkApply">전체 ' + storeCount() + '곳에 일괄 적용</button>',
              '<div class="sc-presets">',
                '<button type="button" class="sc-preset" id="scPresetToday">오늘 마감~내일 10시</button>',
                '<button type="button" class="sc-preset" id="scPreset24h">24시간 중지</button>',
                '<button type="button" class="sc-preset" id="scPresetNowOpen">지금 바로 오픈</button>',
              '</div>',
            '</section>',
            '<div class="sc-pause" id="scPauseCard">',
              '<div class="sc-pause-info">',
                '<div class="sc-pause-title" id="scPauseTitle">전체 24시간 임시중지</div>',
                '<div class="sc-pause-desc" id="scPauseDesc">OFF 상태 · 켜면 누른 시점부터 24시간 동안 중지 설정</div>',
              '</div>',
              '<button type="button" class="sc-switch sc-switch--pause" id="scPauseToggle" role="switch" aria-checked="false" aria-label="전체 24시간 임시중지 ON/OFF"><span class="sc-knob"></span></button>',
            '</div>',
            '<div class="sc-quick">',
              '<button type="button" class="sc-quick-btn sc-quick-btn--open" id="scOpenAll">전체 오픈</button>',
              '<button type="button" class="sc-quick-btn sc-quick-btn--close" id="scCloseAll">전체 마감</button>',
            '</div>',
            '<div class="sc-summary" id="scSummary"></div>',
            '<div id="scGroups"></div>',
          '</div>',

          '<div class="sc-pane" id="scPaneSoldOut" role="tabpanel" aria-labelledby="scTabSoldOut" hidden>',
            '<div class="sc-so-tools">',
              '<div class="sc-so-top">',
                '<div class="sc-seg-wrap" role="tablist" aria-label="메뉴 · 옵션 · 품절만">',
                  '<button type="button" class="sc-seg is-active" id="scSoModeMenus" role="tab" aria-selected="true">메뉴</button>',
                  '<button type="button" class="sc-seg" id="scSoModeOptions" role="tab" aria-selected="false">옵션</button>',
                  '<button type="button" class="sc-seg sc-seg--soldout" id="scSoModeSoldOut" role="tab" aria-selected="false">품절만 <span class="sc-seg-num" id="scSoModeSoldOutNum">0</span></button>',
                '</div>',
                '<div class="sc-so-actions">',
                  '<button type="button" class="sc-mini-btn sc-mini-btn--ok" id="scSoAllOn" title="지금 보이는 항목을 모두 판매중으로">전체 판매중</button>',
                  '<button type="button" class="sc-mini-btn sc-mini-btn--warn" id="scSoRevert" title="품절 변경을 마지막 반영 상태로 되돌리기">변경 되돌리기</button>',
                  '<button type="button" class="sc-mini-btn sc-mini-btn--refresh" id="scSoRefresh" title="서버에서 최신 품절 상태를 다시 불러와 실제 반영됐는지 확인">🔄 새로고침</button>',
                '</div>',
              '</div>',
              '<p class="sc-so-refresh-status" id="scSoRefreshStatus" role="status" aria-live="polite" hidden></p>',
              '<div class="sc-search-wrap">',
                '<span class="sc-search-ic" aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg></span>',
                '<input id="scSoSearch" class="sc-so-search" type="search" placeholder="메뉴·옵션 이름 검색" autocomplete="off" aria-label="메뉴·옵션 이름 검색" enterkeyhint="search">',
                '<button id="scSoSearchClear" class="sc-search-clear" type="button" aria-label="검색어 지우기" hidden>×</button>',
              '</div>',
              '<div class="sc-chips" id="scSoChips" role="group" aria-label="매장 선택"></div>',
              '<div class="sc-summary" id="scSoSummary"></div>',
              /* v2.33.2 지금 품절된 메뉴·옵션 실시간 요약 바 (품절 1개 이상일 때만 표시) */
              '<div class="sc-so-now" id="scSoNowBar" role="region" aria-label="지금 품절된 메뉴·옵션" hidden>',
                '<div class="sc-so-now-head">',
                  '<span class="sc-so-now-title">🔥 지금 품절 <b id="scSoNowCount">0</b></span>',
                  '<span class="sc-so-now-period" id="scSoNowPeriod" title="' + SO_PERIOD_NOTE + '">⏳ ' + SO_PERIOD_SHORT + '</span>',
                  '<button type="button" class="sc-so-now-go" id="scSoNowGo" title="품절된 메뉴·옵션만 모아서 보기">품절만 보기 →</button>',
                '</div>',
                '<div class="sc-so-now-chips" id="scSoNowChips"></div>',
                '<button type="button" class="sc-so-now-fold" id="scSoNowFold" aria-expanded="false" hidden></button>',
              '</div>',
              '<p class="sc-so-hint" id="scSoPeriodHint"><span class="sc-so-period-tag">⏳ ' + SO_PERIOD_SHORT + '</span> <b>' + SO_PERIOD_NOTE + '</b> · 배민 4곳 + 쿠팡이츠 승인 3곳 동시 반영 · 바꾼 품절은 누르면 <b>자동으로 저장</b>되고 5분 자동 감지로 반영돼요.</p>',
            '</div>',
            '<div id="scSoList" class="sc-so-list"></div>',
            '<div id="scSoEmpty" class="sc-so-empty" hidden></div>',
          '</div>',

          '<div class="sc-guide">',
            '<p class="sc-guide-text">배민·쿠팡은 공개 API가 없어 DB에 저장된 뒤 5분 주기 자동 감지 스케줄이 실제 매장에 반영합니다. 바로 반영이 필요하면 아래 요청 문구를 복사해 피클에게 보내 주세요.</p>',
            '<textarea class="sc-request" id="scRequestText" rows="7" readonly aria-label="피클에게 보낼 요청 문구"></textarea>',
            '<div class="sc-guide-actions">',
              '<span class="sc-guide-state" id="scGuideState"></span>',
              '<div class="sc-guide-btns">',
                '<button type="button" class="sc-applied-btn" id="scAppliedBtn" hidden>반영 완료 표시</button>',
                '<button type="button" class="sc-copy-btn" id="scCopyBtn">요청 문구 복사</button>',
              '</div>',
            '</div>',
          '</div>',
          '<div class="sc-actions">',
            '<button type="button" class="btn btn-quiet" id="scRevertBtn">되돌리기</button>',
            '<button type="button" class="btn btn-quiet sc-save-now" id="scSaveBtn">지금 바로 저장</button>',
          '</div>',
          '<p class="sc-foot" id="scFoot"></p>',
        '</div>',
      '</div>'
    ].join('');

    var q = function (id) { return panel.querySelector('#' + id); };
    var refs = {
      lock: q('scLock'),
      lockMember: q('scLockMember'),
      lockLogin: q('scLockLogin'),
      body: q('scBody'),
      source: q('scSource'),
      notice: q('scNotice'),
      content: q('scContent'),
      autoBar: q('scAutoBar'),
      autoText: q('scAutoText'),
      autoRetry: q('scAutoRetry'),
      autoHint: q('scAutoHint'),
      tabStore: q('scTabStore'),
      tabSoldOut: q('scTabSoldOut'),
      paneStore: q('scPaneStore'),
      paneSoldOut: q('scPaneSoldOut'),
      bulkStart: q('scBulkStart'),
      bulkEnd: q('scBulkEnd'),
      bulkStatus: q('scBulkStatus'),
      bulkApply: q('scBulkApply'),
      quickTarget: q('scQuickTarget'),
      quickPreset1h: q('scQuickPreset1h'),
      quickPreset3h: q('scQuickPreset3h'),
      quickPresetToday: q('scQuickPresetToday'),
      quickPresetOpen: q('scQuickPresetOpen'),
      digestCount: q('scDigestCount'),
      digestList: q('scDigestList'),
      digestEmpty: q('scDigestEmpty'),
      /* v2.26.0 ⏰ 예약 마감·오픈 */
      schedSection: q('scSchedSection'),
      schedDetails: q('scSchedDetails'),
      schedCount: q('scSchedCount'),
      schedTarget: q('scSchedTarget'),
      schedAction: q('scSchedAction'),
      schedRunAt: q('scSchedRunAt'),
      schedHoliday: q('scSchedHoliday'),
      schedMemo: q('scSchedMemo'),
      schedAdd: q('scSchedAdd'),
      schedMsg: q('scSchedMsg'),
      schedLocalNote: q('scSchedLocalNote'),
      schedList: q('scSchedList'),
      schedEmpty: q('scSchedEmpty'),
      schedHistWrap: q('scSchedHistoryWrap'),
      schedHistory: q('scSchedHistory'),
      schedTargetSelect: q('scSchedTarget'),
      schedActionSelect: q('scSchedAction'),
      presetToday: q('scPresetToday'),
      preset24h: q('scPreset24h'),
      presetNowOpen: q('scPresetNowOpen'),
      pauseCard: q('scPauseCard'),
      pauseTitle: q('scPauseTitle'),
      pauseDesc: q('scPauseDesc'),
      pauseToggle: q('scPauseToggle'),
      openAll: q('scOpenAll'),
      closeAll: q('scCloseAll'),
      summary: q('scSummary'),
      request: q('scRequestText'),
      guideState: q('scGuideState'),
      copyBtn: q('scCopyBtn'),
      appliedBtn: q('scAppliedBtn'),
      groups: q('scGroups'),
      soModeMenus: q('scSoModeMenus'),
      soModeOptions: q('scSoModeOptions'),
      soModeSoldOut: q('scSoModeSoldOut'),
      soModeSoldOutNum: q('scSoModeSoldOutNum'),
      soAllOn: q('scSoAllOn'),
      soRevert: q('scSoRevert'),
      soRefresh: q('scSoRefresh'),
      soRefreshStatus: q('scSoRefreshStatus'),
      soSearch: q('scSoSearch'),
      soSearchClear: q('scSoSearchClear'),
      soChips: q('scSoChips'),
      soSummary: q('scSoSummary'),
      soNowBar: q('scSoNowBar'),
      soNowCount: q('scSoNowCount'),
      soNowChips: q('scSoNowChips'),
      soNowFold: q('scSoNowFold'),
      soNowGo: q('scSoNowGo'),
      soList: q('scSoList'),
      soEmpty: q('scSoEmpty'),
      revertBtn: q('scRevertBtn'),
      saveBtn: q('scSaveBtn'),
      foot: q('scFoot'),
      cards: {}
    };

    // 플랫폼별 그룹 + 매장 카드
    PLATFORMS.forEach(function (p) {
      var group = document.createElement('section');
      group.className = 'sc-group sc-group--' + p.id;
      group.setAttribute('data-platform', p.id);
      group.setAttribute('aria-label', p.label + ' 매장');

      var head = document.createElement('div');
      head.className = 'sc-group-head';
      var badge = document.createElement('span');
      badge.className = 'sc-plat-badge';
      badge.textContent = p.label;
      var name = document.createElement('strong');
      name.className = 'sc-group-name';
      name.textContent = '매장 ' + storesOf(p.id).length + '곳';
      var count = document.createElement('span');
      count.className = 'sc-group-count';
      count.textContent = '0/' + storesOf(p.id).length + ' 운영';
      head.appendChild(badge);
      head.appendChild(name);
      head.appendChild(count);
      group.appendChild(head);

      var cards = document.createElement('div');
      cards.className = 'sc-cards';

      storesOf(p.id).forEach(function (st) {
        var card = document.createElement('article');
        card.className = 'sc-card';
        card.setAttribute('data-key', st.key);

        var top = document.createElement('div');
        top.className = 'sc-card-top';

        var info = document.createElement('div');
        info.className = 'sc-card-info';
        var nm = document.createElement('div');
        nm.className = 'sc-card-name';
        nm.textContent = st.name;
        var idLine = document.createElement('div');
        idLine.className = 'sc-card-id';
        idLine.textContent = st.id
          ? (p.label + ' · 매장 ID ' + st.id)
          : (p.label + ' 사장님 계정');
        info.appendChild(nm);
        info.appendChild(idLine);

        var side = document.createElement('div');
        side.className = 'sc-card-side';
        var badges = document.createElement('div');
        badges.className = 'sc-badges';
        var stateBadge = document.createElement('span');
        stateBadge.className = 'sc-badge sc-badge--off';
        stateBadge.textContent = '마감 OFF';
        var pendingBadge = document.createElement('span');
        pendingBadge.className = 'sc-badge sc-badge--pending';
        pendingBadge.textContent = '적용 대기';
        pendingBadge.hidden = true;
        badges.appendChild(stateBadge);
        badges.appendChild(pendingBadge);

        var sw = document.createElement('button');
        sw.type = 'button';
        sw.className = 'sc-switch';
        sw.setAttribute('role', 'switch');
        sw.setAttribute('aria-checked', 'false');
        sw.setAttribute('aria-label', st.name + ' 영업 ON/OFF');
        var knob = document.createElement('span');
        knob.className = 'sc-knob';
        sw.appendChild(knob);
        sw.addEventListener('click', function () {
          if (!state.draft || state.saving) return;
          state.draft.stores[st.key].open = !state.draft.stores[st.key].open;
          renderAll();
          scheduleAutosave();
        });

        side.appendChild(badges);
        side.appendChild(sw);

        top.appendChild(info);
        top.appendChild(side);

        // 매장별 시작~종료 시간
        var timeRow = document.createElement('div');
        timeRow.className = 'sc-time-row';

        var startWrap = document.createElement('label');
        startWrap.className = 'sc-time-field';
        var startLab = document.createElement('span');
        startLab.className = 'sc-time-label';
        startLab.textContent = '시작';
        var startInput = document.createElement('input');
        startInput.type = 'datetime-local';
        startInput.className = 'sc-dt sc-dt--store';
        startInput.setAttribute('aria-label', st.name + ' 시작 날짜·시간');
        startWrap.appendChild(startLab);
        startWrap.appendChild(startInput);

        var tilde = document.createElement('span');
        tilde.className = 'sc-time-tilde';
        tilde.setAttribute('aria-hidden', 'true');
        tilde.textContent = '~';

        var endWrap = document.createElement('label');
        endWrap.className = 'sc-time-field';
        var endLab = document.createElement('span');
        endLab.className = 'sc-time-label';
        endLab.textContent = '종료';
        var endInput = document.createElement('input');
        endInput.type = 'datetime-local';
        endInput.className = 'sc-dt sc-dt--store';
        endInput.setAttribute('aria-label', st.name + ' 종료 날짜·시간');
        endWrap.appendChild(endLab);
        endWrap.appendChild(endInput);

        function onTimeEdit() {
          if (!state.draft || state.saving) return;
          state.draft.stores[st.key].startAt = startInput.value || '';
          state.draft.stores[st.key].endAt = endInput.value || '';
          renderCards();
          renderStatusBits();
          scheduleAutosave();
        }
        startInput.addEventListener('input', onTimeEdit);
        startInput.addEventListener('change', onTimeEdit);
        endInput.addEventListener('input', onTimeEdit);
        endInput.addEventListener('change', onTimeEdit);

        timeRow.appendChild(startWrap);
        timeRow.appendChild(tilde);
        timeRow.appendChild(endWrap);

        var memoWrap = document.createElement('label');
        memoWrap.className = 'sc-memo-wrap';
        var memoLabel = document.createElement('span');
        memoLabel.className = 'sc-memo-label';
        memoLabel.textContent = '휴무 날짜·시간 메모';
        var memoInput = document.createElement('input');
        memoInput.className = 'sc-memo';
        memoInput.type = 'text';
        memoInput.maxLength = MEMO_MAX;
        memoInput.autocomplete = 'off';
        memoInput.placeholder = '예: 12/30 하루 휴무 · 12/31 10:00 오픈';
        memoInput.setAttribute('aria-label', st.name + ' 휴무 날짜·시간 메모');
        memoInput.addEventListener('input', function () {
          if (!state.draft) return;
          state.draft.stores[st.key].memo = memoInput.value.slice(0, MEMO_MAX);
          updateRequestText();
          renderStatusBits();
          scheduleAutosave();
        });
        memoWrap.appendChild(memoLabel);
        memoWrap.appendChild(memoInput);

        /* v2.23.0 ⏰ 브레이크타임 원터치 토글 — 배민 4곳만 */
        var breakRef = null;
        if (BREAK_KEYS.indexOf(st.key) !== -1) {
          var brkRow = document.createElement('div');
          brkRow.className = 'sc-break-row';
          var brkLabel = document.createElement('span');
          brkLabel.className = 'sc-break-label';
          brkLabel.textContent = '⏰ 브레이크타임';
          var brkStart = document.createElement('input');
          brkStart.type = 'time';
          brkStart.className = 'sc-break-time sc-break-start';
          brkStart.setAttribute('aria-label', st.name + ' 브레이크타임 시작');
          var brkTilde = document.createElement('span');
          brkTilde.className = 'sc-break-tilde';
          brkTilde.setAttribute('aria-hidden', 'true');
          brkTilde.textContent = '~';
          var brkEnd = document.createElement('input');
          brkEnd.type = 'time';
          brkEnd.className = 'sc-break-time sc-break-end';
          brkEnd.setAttribute('aria-label', st.name + ' 브레이크타임 종료');
          var brkSw = document.createElement('button');
          brkSw.type = 'button';
          brkSw.className = 'sc-switch sc-switch--break';
          brkSw.setAttribute('role', 'switch');
          brkSw.setAttribute('aria-checked', 'false');
          brkSw.setAttribute('aria-label', st.name + ' 브레이크타임 ON/OFF');
          var brkKnob = document.createElement('span');
          brkKnob.className = 'sc-knob';
          brkSw.appendChild(brkKnob);
          var brkPending = document.createElement('span');
          brkPending.className = 'sc-badge sc-badge--pending sc-break-pending';
          brkPending.textContent = '적용 대기';
          brkPending.hidden = true;
          (function (key) {
            function onBreakTimeEdit() {
              if (!state.draft || state.saving) return;
              var bt = state.draft.breakTimes[key];
              if (isHHMM(brkStart.value)) bt.start = brkStart.value;
              if (isHHMM(brkEnd.value)) bt.end = brkEnd.value;
              renderCards();
              renderStatusBits();
              scheduleAutosave();
            }
            brkStart.addEventListener('change', onBreakTimeEdit);
            brkStart.addEventListener('input', onBreakTimeEdit);
            brkEnd.addEventListener('change', onBreakTimeEdit);
            brkEnd.addEventListener('input', onBreakTimeEdit);
            brkSw.addEventListener('click', function () {
              if (!state.draft || state.saving) return;
              var bt = state.draft.breakTimes[key];
              bt.enabled = !bt.enabled;
              renderCards();
              renderStatusBits();
              scheduleAutosave();
            });
          })(st.key);
          brkRow.appendChild(brkLabel);
          brkRow.appendChild(brkStart);
          brkRow.appendChild(brkTilde);
          brkRow.appendChild(brkEnd);
          brkRow.appendChild(brkSw);
          brkRow.appendChild(brkPending);
          breakRef = { row: brkRow, start: brkStart, end: brkEnd, sw: brkSw, pendingBadge: brkPending };
        }

        card.appendChild(top);
        card.appendChild(timeRow);
        card.appendChild(memoWrap);
        if (breakRef) card.appendChild(breakRef.row);
        cards.appendChild(card);

        refs.cards[st.key] = {
          card: card,
          stateBadge: stateBadge,
          pendingBadge: pendingBadge,
          sw: sw,
          start: startInput,
          end: endInput,
          memo: memoInput,
          count: count,
          brk: breakRef
        };
      });

      group.appendChild(cards);
      refs.groups.appendChild(group);
    });

    // 이벤트 연결
    refs.tabStore.addEventListener('click', function () { setSubtab('store'); });
    refs.tabSoldOut.addEventListener('click', function () { setSubtab('soldout'); });

    /* v2.23.0 ⚡ 휴무 프리셋 대상 목록 + 버튼 */
    (function fillQuickTarget() {
      var sel = refs.quickTarget;
      if (!sel) return;
      var oAll = document.createElement('option');
      oAll.value = 'all';
      oAll.textContent = '전체 ' + storeCount() + '곳';
      sel.appendChild(oAll);
      STORES.forEach(function (st) {
        var pl = null;
        for (var i = 0; i < PLATFORMS.length; i++) if (PLATFORMS[i].id === st.platform) pl = PLATFORMS[i];
        var op = document.createElement('option');
        op.value = st.key;
        op.textContent = (pl ? pl.label : st.platform) + ' · ' + st.name;
        sel.appendChild(op);
      });
    })();
    refs.quickPreset1h.addEventListener('click', function () { onHolidayPresetClick('1h'); });
    refs.quickPreset3h.addEventListener('click', function () { onHolidayPresetClick('3h'); });
    refs.quickPresetToday.addEventListener('click', function () { onHolidayPresetClick('today'); });
    refs.quickPresetOpen.addEventListener('click', function () { onHolidayPresetClick('open'); });

    /* v2.26.0 ⏰ 예약 마감·오픈 — 대상 목록 · 기본 시각(지금+1시간 KST) · 추가 버튼 */
    (function fillSchedTarget() {
      var sel = refs.schedTarget;
      if (!sel) return;
      var oAll = document.createElement('option');
      oAll.value = 'all';
      oAll.textContent = '전체 ' + storeCount() + '곳';
      sel.appendChild(oAll);
      STORES.forEach(function (st) {
        var op = document.createElement('option');
        op.value = st.key;
        op.textContent = platformLabelOf(st.platform) + ' · ' + st.name;
        sel.appendChild(op);
      });
    })();
    if (refs.schedRunAt) refs.schedRunAt.value = defaultSchedInput();
    if (refs.schedRunAt) {
      refs.schedRunAt.addEventListener('input', updateSchedHolidayBadge);
      refs.schedRunAt.addEventListener('change', updateSchedHolidayBadge);
    }
    updateSchedHolidayBadge();
    if (refs.schedAdd) refs.schedAdd.addEventListener('click', onSchedAddClick);

    refs.bulkApply.addEventListener('click', onBulkApply);
    refs.presetToday.addEventListener('click', function () { applyPreset('today-to-10'); });
    refs.preset24h.addEventListener('click', function () { applyPreset('24h'); });
    refs.presetNowOpen.addEventListener('click', function () { applyPreset('open-now'); });

    refs.pauseToggle.addEventListener('click', togglePause);
    refs.openAll.addEventListener('click', function () { setAllOpen(true); });
    refs.closeAll.addEventListener('click', function () { setAllOpen(false); });
    refs.copyBtn.addEventListener('click', function () { copyRequest(); });
    refs.appliedBtn.addEventListener('click', function () { markApplied(); });
    refs.revertBtn.addEventListener('click', revertDraft);
    refs.saveBtn.addEventListener('click', function () {
      save().catch(function () {
        state.saving = false;
        renderAll();
        notify('저장하지 못했어요. 잠시 후 다시 시도해 주세요.', 'error');
      });
    });
    refs.autoRetry.addEventListener('click', function () { retryAutosave(); });

    refs.soModeMenus.addEventListener('click', function () { setSoMode('menus'); });
    refs.soModeOptions.addEventListener('click', function () { setSoMode('options'); });
    if (refs.soModeSoldOut) refs.soModeSoldOut.addEventListener('click', function () { setSoMode('soldout'); });
    refs.soAllOn.addEventListener('click', soldOutAllOn);
    refs.soRevert.addEventListener('click', revertSoldOut);
    refs.soRefresh.addEventListener('click', function () { refreshSoldOutFromServer(); });
    /* v2.33.0 🔎 요약 칩(품절 메뉴/품절 옵션/적용 대기) 클릭 → 해당 항목으로 이동 */
    refs.soSummary.addEventListener('click', function (ev) {
      var t = ev.target;
      var btn = t && t.closest ? t.closest('[data-sc-so-jump]') : null;
      if (!btn) return;
      onSoldOutChipJump(btn.getAttribute('data-sc-so-jump'));
    });
    /* v2.33.2 #scSoNowBar — 칩 클릭 이동 · 품절만 보기 전환 · 더보기 접기/펼치기 */
    if (refs.soNowChips) refs.soNowChips.addEventListener('click', function (ev) {
      var ct = ev.target;
      var chip = ct && ct.closest ? ct.closest('[data-sc-now-key]') : null;
      if (!chip) return;
      var key = chip.getAttribute('data-sc-now-key');
      var kind = chip.getAttribute('data-sc-now-kind') === 'option' ? 'options' : 'menus';
      performSoldOutJump(kind, key);
    });
    if (refs.soNowFold) refs.soNowFold.addEventListener('click', function () {
      state.soUi.nowOpen = !state.soUi.nowOpen;
      renderSoldOutNowBar(false);
    });
    if (refs.soNowGo) refs.soNowGo.addEventListener('click', function () { showSoldOutOnly(); });
    /* v2.33.0 📢 품절 메뉴 한눈 모음 항목 클릭 → 해당 항목으로 이동 */
    if (refs.digestList) refs.digestList.addEventListener('click', function (ev) {
      var t = ev.target;
      if (t && t.closest && t.closest('input, button, select, textarea, label')) return;
      var item = t && t.closest ? t.closest('.sc-digest-item') : null;
      if (!item) return;
      onDigestItemJump(item.getAttribute('data-digest-key'));
    });
    refs.soSearch.addEventListener('input', function () {
      state.soUi.query = refs.soSearch.value || '';
      refs.soSearchClear.hidden = !state.soUi.query;
      renderSoldOutList();
      renderSoldOutSummary();
    });
    refs.soSearchClear.addEventListener('click', function () {
      refs.soSearch.value = '';
      state.soUi.query = '';
      refs.soSearchClear.hidden = true;
      renderSoldOutList();
      renderSoldOutSummary();
      refs.soSearch.focus();
    });
    /* v2.33.1 품절만 모드 빈 상태 — [필터 초기화] 버튼 */
    if (refs.soEmpty) refs.soEmpty.addEventListener('click', function (ev) {
      var t = ev.target;
      if (!t || !t.closest) return;
      if (!t.closest('[data-sc-so-reset]')) return;
      resetSoFilter();
    });

    refs.lockLogin.addEventListener('click', function () {
      var btn = document.getElementById('authBtn');
      if (btn) btn.click();
    });
    refs.notice.addEventListener('click', function (event) {
      var t = event.target;
      if (t && t.getAttribute && t.getAttribute('data-sc-action') === 'retry') load(true);
    });

    return refs;
  }

  /* ===================== 서브탭 ===================== */
  function setSubtab(name) {
    state.subtab = (name === 'soldout') ? 'soldout' : 'store';
    if (!state.refs) return;
    renderSubtabs();
    if (state.subtab === 'soldout') renderSoldOutPanel();
    renderStatusBits();
  }

  function renderSubtabs() {
    if (!state.refs) return;
    var r = state.refs;
    var isSo = state.subtab === 'soldout';
    r.tabStore.classList.toggle('is-active', !isSo);
    r.tabStore.setAttribute('aria-selected', !isSo ? 'true' : 'false');
    r.tabSoldOut.classList.toggle('is-active', isSo);
    r.tabSoldOut.setAttribute('aria-selected', isSo ? 'true' : 'false');
    r.paneStore.hidden = isSo;
    r.paneSoldOut.hidden = !isSo;
  }

  /* ===================== 품절 렌더링 ===================== */
  function setSoMode(mode) {
    var next = (mode === 'options' || mode === 'soldout') ? mode : 'menus'; // v2.33.1: 'soldout' 추가
    if (state.soUi.mode === next) return;
    state.soUi.mode = next;
    renderSoldOutMode();
    renderSoldOutList();
    renderSoldOutSummary();
  }

  function renderSoldOutMode() {
    if (!state.refs) return;
    var r = state.refs;
    var m = state.soUi.mode;
    r.soModeMenus.classList.toggle('is-active', m === 'menus');
    r.soModeMenus.setAttribute('aria-selected', m === 'menus' ? 'true' : 'false');
    r.soModeOptions.classList.toggle('is-active', m === 'options');
    r.soModeOptions.setAttribute('aria-selected', m === 'options' ? 'true' : 'false');
    if (r.soModeSoldOut) {
      r.soModeSoldOut.classList.toggle('is-active', m === 'soldout');
      r.soModeSoldOut.setAttribute('aria-selected', m === 'soldout' ? 'true' : 'false');
    }
  }

  /* v2.33.1 필터(매장·검색어) 초기화 */
  function resetSoFilter() {
    state.soUi.query = '';
    state.soUi.store = 'all';
    if (state.refs && state.refs.soSearch) state.refs.soSearch.value = '';
    if (state.refs && state.refs.soSearchClear) state.refs.soSearchClear.hidden = true;
    renderSoldOutPanel();
  }

  /* v2.33.1 현재 매장 필터·검색어로 걸러낸 품절 메뉴·옵션 목록 */
  function collectFilteredSoldOut(cat, storeFilter, query) {
    var res = { menus: [], options: [] };
    if (!cat || !state.draft) return res;
    var q = query || '';
    (cat.stores || []).forEach(function (st) {
      if (storeFilter !== 'all' && String(st.shopId) !== String(storeFilter)) return;
      var sid = String(st.shopId);
      (st.menus || []).forEach(function (m) {
        if (!isMenuSoldOut(sid, m.name)) return;
        if (q && ((m.name || '') + ' ' + (m.group || '')).toLowerCase().indexOf(q) === -1) return;
        res.menus.push({ kind: 'menu', shopId: sid, shopName: st.name, gid: '', groupName: m.group || '', name: m.name, price: m.price });
      });
      (st.optionGroups || []).forEach(function (g) {
        var gHit = !!q && (g.name || '').toLowerCase().indexOf(q) !== -1;
        (g.options || []).forEach(function (o) {
          if (!isOptionSoldOut(sid, g.id, o.name)) return;
          if (q && !gHit && (o.name || '').toLowerCase().indexOf(q) === -1) return;
          res.options.push({ kind: 'option', shopId: sid, shopName: st.name, gid: g.id, groupName: g.name || '', name: o.name, price: o.price });
        });
      });
    });
    return res;
  }

  /* v2.33.1 '품절만 N' 탭 카운트 갱신 (현재 매장 필터·검색어 기준) */
  function updateSoSoldOutTabCount() {
    if (!state.refs || !state.refs.soModeSoldOutNum) return;
    var cat = getCatalog();
    var n = 0;
    if (cat && state.draft) {
      var query = String(state.soUi.query || '').trim().toLowerCase();
      var got = collectFilteredSoldOut(cat, state.soUi.store, query);
      n = got.menus.length + got.options.length;
    }
    state.refs.soModeSoldOutNum.textContent = String(n);
    if (state.refs.soModeSoldOut) state.refs.soModeSoldOut.setAttribute('aria-label', '품절만 보기 — 품절 메뉴·옵션 ' + n + '개');
  }

  /* ===================== v2.33.2 🔥 지금 품절 한눈에 (#scSoNowBar) ===================== */
  var SO_NOW_MAX_COLLAPSED = 5; // 접힌 상태에서 보여 줄 칩 수

  /* 현재 매장 필터 기준 품절 메뉴·옵션 (검색어와 무관 — 항상 "지금 품절된 것 전체") */
  function collectStoreSoldOut(cat, storeFilter) {
    var got = collectFilteredSoldOut(cat, storeFilter || 'all', '');
    var menus = [], options = [];
    got.menus.forEach(function (m) {
      menus.push({
        kind: 'menu', key: 'menu|' + m.shopId + '|' + m.name,
        shopId: m.shopId, shopName: m.shopName, groupName: m.groupName || '', name: m.name, price: m.price
      });
    });
    got.options.forEach(function (o) {
      options.push({
        kind: 'option', key: 'option|' + o.shopId + '|' + o.gid + '|' + o.name,
        shopId: o.shopId, shopName: o.shopName, groupName: o.groupName || '', name: o.name, price: o.price
      });
    });
    return { menus: menus, options: options, items: menus.concat(options) };
  }

  function flashSoldOutNowBar() {
    var el = state.refs && state.refs.soNowBar;
    if (!el) return;
    if (state.soNowFlashTimer) { clearTimeout(state.soNowFlashTimer); state.soNowFlashTimer = null; }
    el.classList.remove('is-flash');
    void el.offsetWidth; // 애니메이션 재시작
    el.classList.add('is-flash');
    state.soNowFlashTimer = setTimeout(function () {
      state.soNowFlashTimer = null;
      el.classList.remove('is-flash');
    }, 1800);
  }

  /* 반환: { total, menus, options } — 현재 매장 필터 기준 */
  function renderSoldOutNowBar(withFlash) {
    var r = state.refs;
    if (!r || !r.soNowBar) return { total: 0, menus: 0, options: 0 };
    var cat = getCatalog();
    var got = (cat && state.draft) ? collectStoreSoldOut(cat, state.soUi.store) : { menus: [], options: [], items: [] };
    var total = got.items.length;
    var info = { total: total, menus: got.menus.length, options: got.options.length };
    r.soNowBar.hidden = total === 0;
    r.soNowBar.setAttribute('data-total', String(total));
    r.soNowBar.setAttribute('data-menus', String(info.menus));
    r.soNowBar.setAttribute('data-options', String(info.options));
    if (r.soNowCount) r.soNowCount.textContent = String(total);
    r.soNowChips.textContent = '';
    r.soNowFold.hidden = true;
    r.soNowFold.setAttribute('aria-expanded', 'false');
    if (r.soNowGo) {
      r.soNowGo.hidden = (state.soUi.mode === 'soldout');
      r.soNowGo.disabled = total === 0;
    }
    r.soNowChips.classList.remove('is-open');
    if (!total) return info;

    var open = !!state.soUi.nowOpen && total > SO_NOW_MAX_COLLAPSED;
    var shown = open ? got.items : got.items.slice(0, SO_NOW_MAX_COLLAPSED);
    shown.forEach(function (it) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'sc-now-chip sc-now-chip--' + it.kind;
      b.setAttribute('data-sc-now-key', it.key);
      b.setAttribute('data-sc-now-kind', it.kind);
      var where = it.shopName + (it.kind === 'option' && it.groupName ? ' · ' + it.groupName : '') + (it.kind === 'option' ? ' 옵션' : ' 메뉴');
      b.title = where + ' — 눌러서 이동';
      b.setAttribute('aria-label', (it.kind === 'option' ? '품절 옵션 ' : '품절 메뉴 ') + it.name + ' — ' + where + ' — 눌러서 이동');
      var ic = document.createElement('span');
      ic.className = 'sc-now-chip-ic';
      ic.setAttribute('aria-hidden', 'true');
      ic.textContent = it.kind === 'option' ? '🧩' : '🍽️';
      var nm = document.createElement('span');
      nm.className = 'sc-now-chip-name';
      nm.textContent = it.name;
      b.appendChild(ic);
      b.appendChild(nm);
      r.soNowChips.appendChild(b);
    });
    if (total > SO_NOW_MAX_COLLAPSED) {
      r.soNowFold.hidden = false;
      r.soNowFold.setAttribute('aria-expanded', open ? 'true' : 'false');
      r.soNowFold.textContent = open ? '접기 ▴' : ('외 ' + (total - SO_NOW_MAX_COLLAPSED) + '건 더보기 ▾');
      r.soNowChips.classList.toggle('is-open', open);
    }
    if (withFlash) flashSoldOutNowBar();
    return info;
  }

  /* v2.33.2 '품절만 보기 →' — 품절만 모드로 전환하고 목록 맨 위로 */
  function showSoldOutOnly() {
    if (!state.refs || !state.draft || !state.saved) return;
    var r = state.refs;
    var cat = getCatalog();
    var changed = false;
    if (cat) {
      var q = String(state.soUi.query || '').trim().toLowerCase();
      var cur = collectFilteredSoldOut(cat, state.soUi.store, q);
      if (cur.menus.length + cur.options.length === 0) {
        var all = collectStoreSoldOut(cat, 'all');
        if (all.items.length > 0) {
          state.soUi.query = '';
          state.soUi.store = 'all';
          if (r.soSearch) r.soSearch.value = '';
          if (r.soSearchClear) r.soSearchClear.hidden = true;
          changed = true;
        }
      }
    }
    if (state.soUi.mode !== 'soldout') {
      state.soUi.mode = 'soldout';
      renderSoldOutMode();
      renderSoldOutPanel();
    } else if (changed) {
      renderSoldOutPanel();
    }
    try { r.soList.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    catch (err) { try { r.soList.scrollIntoView(); } catch (e2) { /* 무시 */ } }
  }

  /* v2.33.2 품절 토글(판매중 → 품절) 직후 토스트 + #scSoNowBar 즉시 갱신·강조 */
  function notifySoldOutApplied(kind, name) {
    var r = state.refs;
    if (r && state.subtab === 'soldout') {
      renderSoldOutNowBar(false);
      flashSoldOutNowBar();
    }
    var cat = getCatalog();
    var got = (cat && state.draft) ? collectStoreSoldOut(cat, state.soUi.store) : { menus: [], options: [] };
    var msg = (kind === 'option' ? '🧩 ' : '🍽️ ') + "'" + name + "' 품절 적용 — 현재 품절 메뉴 " + got.menus.length + ' · 옵션 ' + got.options.length;
    notify(msg, '', {
      label: '품절만 보기 →',
      onClick: function () {
        if (state.subtab !== 'soldout') setSubtab('soldout');
        showSoldOutOnly();
      }
    });
  }

  function renderSoldOutChips() {
    if (!state.refs) return;
    var r = state.refs;
    r.soChips.innerHTML = '';
    var cat = getCatalog();
    if (!cat) return;
    var chips = [{ id: 'all', name: '전체 ' + cat.stores.length + '곳' }];
    cat.stores.forEach(function (s) { chips.push({ id: String(s.shopId), name: s.name }); });
    chips.forEach(function (ch) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sc-chip' + (state.soUi.store === ch.id ? ' is-active' : '');
      btn.setAttribute('aria-pressed', state.soUi.store === ch.id ? 'true' : 'false');
      btn.textContent = ch.name;
      btn.addEventListener('click', function () {
        if (state.soUi.store === ch.id) return;
        state.soUi.store = ch.id;
        renderSoldOutPanel();
      });
      r.soChips.appendChild(btn);
    });
  }

  function renderSoldOutSummary() {
    if (!state.refs || !state.refs.soSummary || !state.draft) return;
    var r = state.refs;
    r.soSummary.textContent = '';
    var cat = getCatalog();
    if (!cat) return;
    var shopIds = [];
    if (state.soUi.store === 'all') cat.stores.forEach(function (s) { shopIds.push(String(s.shopId)); });
    else shopIds.push(state.soUi.store);

    var mCount = 0, oCount = 0;
    shopIds.forEach(function (sid) {
      mCount += (state.draft.soldOutMenus[sid] || []).length;
      var og = state.draft.soldOutOptions[sid] || {};
      Object.keys(og).forEach(function (gid) { oCount += (og[gid] || []).length; });
    });

    function jumpChip(kind, cls, html, label, title) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'sc-sum sc-sum-btn' + (cls ? ' ' + cls : '');
      b.setAttribute('data-sc-so-jump', kind);
      b.setAttribute('aria-label', label);
      b.title = title;
      b.innerHTML = html;
      return b;
    }
    r.soSummary.appendChild(jumpChip('menus', '', '품절 메뉴 <b>' + mCount + '</b>',
      '품절 메뉴 ' + mCount + '개 — 눌러서 품절 메뉴로 이동', '눌러서 첫 품절 메뉴로 이동 · 다시 누르면 다음 품절 메뉴'));
    r.soSummary.appendChild(jumpChip('options', '', '품절 옵션 <b>' + oCount + '</b>',
      '품절 옵션 ' + oCount + '개 — 눌러서 품절 옵션으로 이동', '눌러서 첫 품절 옵션으로 이동 · 다시 누르면 다음 품절 옵션'));

    var pend = pendingInfo();
    if (pend.soldOut > 0) {
      r.soSummary.appendChild(jumpChip('pending', 'is-pending', '적용 대기 <b>' + pend.soldOut + '</b>건',
        '적용 대기 ' + pend.soldOut + '건 — 눌러서 첫 적용 대기 항목으로 이동', '눌러서 첫 적용 대기 항목으로 이동'));
    }
    if (isDirty()) {
      var c4 = document.createElement('span');
      c4.className = 'sc-sum is-dirty';
      c4.textContent = dirtyLabel();
      r.soSummary.appendChild(c4);
    }
    updateSoSoldOutTabCount(); // v2.33.1 '품절만 N' 탭 숫자
    renderSoldOutNowBar(false); // v2.33.2 #scSoNowBar 지금 품절 요약 바
  }

  /* ===================== v2.33.0 🔎 품절 칩 클릭 → 해당 메뉴·옵션으로 이동 ===================== */
  var SO_EMPTY_MSG = { menus: '품절된 메뉴가 없어요.', options: '품절된 옵션이 없어요.', pending: '적용 대기 중인 항목이 없어요.' };

  function collectSoldOutTargets(kind) {
    var cat = getCatalog();
    var out = [];
    if (!cat || !state.draft) return out;
    cat.stores.forEach(function (st) {
      var sid = String(st.shopId);
      if (kind === 'menus' || kind === 'pending') {
        (st.menus || []).forEach(function (m) {
          var so = isMenuSoldOut(sid, m.name);
          var ap = isMenuAppliedSoldOut(sid, m.name);
          if (kind === 'menus' ? so : (so !== ap)) {
            out.push({ kind: 'menu', shopId: sid, gid: '', name: m.name, key: 'menu|' + sid + '|' + m.name });
          }
        });
      }
      if (kind === 'options' || kind === 'pending') {
        (st.optionGroups || []).forEach(function (g) {
          (g.options || []).forEach(function (o) {
            var so2 = isOptionSoldOut(sid, g.id, o.name);
            var ap2 = isOptionAppliedSoldOut(sid, g.id, o.name);
            if (kind === 'options' ? so2 : (so2 !== ap2)) {
              out.push({ kind: 'option', shopId: sid, gid: g.id, name: o.name, key: 'option|' + sid + '|' + g.id + '|' + o.name });
            }
          });
        });
      }
    });
    return out;
  }

  function targetMatchesFilter(it, storeFilter, query) {
    if (storeFilter !== 'all' && String(it.shopId) !== String(storeFilter)) return false;
    if (!query) return true;
    var st = catalogStore(it.shopId);
    if (it.kind === 'menu') {
      var grp = '';
      if (st) {
        for (var i = 0; i < (st.menus || []).length; i++) {
          if (st.menus[i].name === it.name) { grp = st.menus[i].group || ''; break; }
        }
      }
      return ((it.name || '') + ' ' + grp).toLowerCase().indexOf(query) !== -1;
    }
    if ((it.name || '').toLowerCase().indexOf(query) !== -1) return true;
    var g = catalogOptionGroup(it.shopId, it.gid);
    return !!(g && g.name.toLowerCase().indexOf(query) !== -1);
  }

  function highlightSoldOutRow(row) {
    if (!row) return;
    if (state.soJumpTimer) { clearTimeout(state.soJumpTimer); state.soJumpTimer = null; }
    if (state.refs && state.refs.soList) {
      var olds = state.refs.soList.querySelectorAll('.is-jump-target');
      for (var i = 0; i < olds.length; i++) olds[i].classList.remove('is-jump-target');
    }
    row.classList.remove('is-jump-target');
    void row.offsetWidth; // 애니메이션 재시작
    row.classList.add('is-jump-target');
    state.soJumpTimer = setTimeout(function () {
      state.soJumpTimer = null;
      row.classList.remove('is-jump-target');
    }, 1900);
  }

  /* kind: 'menus' | 'options' | 'pending' · explicitKey: 특정 행 키(모음 클릭) */
  function performSoldOutJump(kind, explicitKey) {
    if (!state.refs || !state.draft || !state.saved) return false;
    var all = collectSoldOutTargets(kind);
    if (!all.length) {
      notify(SO_EMPTY_MSG[kind] || '항목이 없어요.');
      return false;
    }
    var query = String(state.soUi.query || '').trim().toLowerCase();
    var filter = state.soUi.store;
    var candidates = all.filter(function (it) { return targetMatchesFilter(it, filter, query); });
    var resetFilter = false;
    if (!candidates.length) {
      query = ''; filter = 'all'; resetFilter = true; candidates = all;
    }
    var idx = 0;
    if (explicitKey) {
      var hit = -1;
      for (var a = 0; a < candidates.length; a++) if (candidates[a].key === explicitKey) { hit = a; break; }
      if (hit === -1) {
        query = ''; filter = 'all'; resetFilter = true; candidates = all;
        for (var b = 0; b < all.length; b++) if (all[b].key === explicitKey) { hit = b; break; }
      }
      if (hit === -1) { notify(SO_EMPTY_MSG[kind] || '항목이 없어요.'); return false; }
      idx = hit;
    } else if (state.soJump && state.soJump.kind === kind && state.soJump.key) {
      var prev = -1;
      for (var c = 0; c < candidates.length; c++) if (candidates[c].key === state.soJump.key) { prev = c; break; }
      if (prev !== -1) idx = (prev + 1) % candidates.length;
    }
    var target = candidates[idx];
    /* v2.33.1 품절만 모드: 대상이 지금 품절 상태면 soldout 모드 그대로 그 자리로 이동 */
    var targetSoldOut = target.kind === 'option'
      ? isOptionSoldOut(target.shopId, target.gid, target.name)
      : isMenuSoldOut(target.shopId, target.name);
    var wantMode = (state.soUi.mode === 'soldout' && targetSoldOut)
      ? 'soldout'
      : (target.kind === 'option' ? 'options' : 'menus');
    if (resetFilter) {
      state.soUi.query = '';
      state.soUi.store = 'all';
      if (state.refs.soSearch) state.refs.soSearch.value = '';
      if (state.refs.soSearchClear) state.refs.soSearchClear.hidden = true;
    }
    state.soUi.mode = wantMode;
    if (target.kind === 'option') state.soUi.expanded[target.shopId + ':' + target.gid] = true;
    renderSoldOutMode();
    renderSoldOutPanel();
    var ref = state.soRowRefs && state.soRowRefs[target.key];
    if (!ref || !ref.row) {
      notify(SO_EMPTY_MSG[kind] || '항목이 없어요.');
      return false;
    }
    state.soJump = { kind: kind, key: target.key };
    try { ref.row.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
    catch (err) { try { ref.row.scrollIntoView(); } catch (e2) { /* 무시 */ } }
    highlightSoldOutRow(ref.row);
    return true;
  }

  function onSoldOutChipJump(kind) {
    if (!state.draft || !state.saved) return;
    if (kind !== 'menus' && kind !== 'options' && kind !== 'pending') return;
    if (state.subtab !== 'soldout') setSubtab('soldout');
    performSoldOutJump(kind, '');
  }

  function onDigestItemJump(key) {
    if (!state.draft || !state.saved || !key) return;
    var parts = key.split('|');
    var kind = parts[0] === 'option' ? 'options' : 'menus';
    if (state.subtab !== 'soldout') setSubtab('soldout');
    performSoldOutJump(kind, key);
  }

  /* ===================== v2.33.0 🔄 새로고침 — 실제 반영 여부 확인 ===================== */
  function clearSoRefreshStatus() {
    if (!state.refs || !state.refs.soRefreshStatus) return;
    var el = state.refs.soRefreshStatus;
    el.hidden = true;
    el.textContent = '';
    el.className = 'sc-so-refresh-status';
    el.removeAttribute('data-state');
  }

  function setSoRefreshStatus(kind, message) {
    if (!state.refs || !state.refs.soRefreshStatus) return;
    var el = state.refs.soRefreshStatus;
    el.hidden = false;
    el.className = 'sc-so-refresh-status is-' + kind;
    el.setAttribute('data-state', kind);
    el.textContent = message;
  }

  function setSoRefreshBusy(busy) {
    soRefresh.busy = Boolean(busy);
    if (!state.refs || !state.refs.soRefresh) return;
    var btn = state.refs.soRefresh;
    btn.disabled = Boolean(busy);
    btn.classList.toggle('is-loading', Boolean(busy));
    btn.setAttribute('aria-busy', busy ? 'true' : 'false');
    btn.textContent = busy ? '🔄 불러오는 중…' : '🔄 새로고침';
  }

  function waitSavingIdle() {
    return new Promise(function (resolve) {
      var tries = 0;
      (function poll() {
        if ((!state.saving && !auto.inflight) || tries++ > 240) return resolve();
        setTimeout(poll, 50);
      })();
    });
  }

  /* 새로고침 전에 아직 저장 안 된 변경(자동 저장 디바운스 대기 포함)을 먼저 저장 — 변경 유실 방지 */
  function flushBeforeSoRefresh() {
    if (auto.timer) { clearTimeout(auto.timer); auto.timer = null; }
    return waitSavingIdle().then(function () {
      if (auto.timer) { clearTimeout(auto.timer); auto.timer = null; }
      if (!isDirty() && !auto.force) return { ok: true, saved: false };
      var invalid = validateDraft();
      if (invalid) {
        auto.status = 'hold';
        auto.hold = invalid;
        renderAutosaveBar();
        return { ok: false, reason: 'hold', message: invalid };
      }
      return runAutosave().then(function () {
        if (auto.status === 'error') return { ok: false, reason: 'error', message: auto.error || '저장하지 못했어요.' };
        if (auto.status === 'hold') return { ok: false, reason: 'hold', message: auto.hold || '저장할 수 없는 값이 있어요.' };
        if (isDirty()) return { ok: false, reason: 'dirty', message: '저장이 끝나지 않았어요.' };
        return { ok: true, saved: true };
      });
    });
  }

  function fetchLatestControlPayload() {
    var c = state.ctx || {};
    var isPreview = typeof c.isPreview === 'function' && c.isPreview();
    if (isPreview || state.storage === 'local') {
      return new Promise(function (resolve) { resolve(normalizePayload(readLocal())); });
    }
    var token = sessionToken();
    if (!token) return Promise.reject(new Error('forbidden'));
    return rpc(RPC_GET, { p_token: token }).then(function (res) {
      if (!res || res.ok !== true) {
        throw new Error((res && res.reason === 'forbidden') ? 'forbidden' : 'load_failed');
      }
      var payload = normalizePayload(res.payload);
      if (!payload.savedAt && res.updated_at) payload.savedAt = res.updated_at;
      return payload;
    });
  }

  function refreshSoldOutFromServer() {
    if (!state.admin || !state.refs || !state.draft || !state.saved) return Promise.resolve(false);
    if (soRefresh.busy || state.loading) return Promise.resolve(false);
    setSoRefreshBusy(true);
    var beforeSoldOut = 0;
    var draftAtRequest = '';
    return flushBeforeSoRefresh().then(function (fl) {
      if (!fl.ok) {
        var fm = fl.reason === 'hold'
          ? ('저장할 수 없는 값이 있어 새로고침하지 않았어요 — ' + (fl.message || '입력값을 확인해 주세요.'))
          : ('자동 저장에 실패해 새로고침하지 않았어요 — ' + (fl.message || '잠시 후 다시 시도해 주세요.'));
        soRefresh.last = { ok: false, kind: 'error', before: null, after: null, message: fm, at: Date.now() };
        setSoRefreshBusy(false);
        setSoRefreshStatus('error', '❌ ' + fm);
        notify(fm, 'error');
        return false;
      }
      beforeSoldOut = pendingInfo().soldOut;
      draftAtRequest = draftKey(state.draft);
      return fetchLatestControlPayload().then(function (payload) {
        var sameDraft = draftKey(state.draft) === draftAtRequest;
        state.saved = payload;
        if (sameDraft) state.draft = clone(payload);
        state.loaded = true;
        state.loadError = '';
        if (sameDraft) {
          auto.force = false;
          if (payload.savedAt) auto.savedAt = payload.savedAt;
          auto.status = auto.savedAt ? 'saved' : 'idle';
        } else {
          scheduleAutosave();
        }
        renderAll();
        var afterPend = pendingInfo().soldOut;
        var kind, msg;
        if (afterPend === 0 && beforeSoldOut > 0) {
          kind = 'done';
          msg = '✅ 방금 바뀐 ' + beforeSoldOut + '건이 실제로 반영됐어요!';
        } else if (afterPend > 0) {
          kind = 'pending';
          msg = '⏳ 아직 반영 대기 ' + afterPend + '건 — 5분 자동 반영 후 다시 눌러 확인해 주세요';
        } else {
          kind = 'latest';
          msg = '최신 상태예요 — 적용 대기 없음';
        }
        soRefresh.last = { ok: true, kind: kind, before: beforeSoldOut, after: afterPend, message: msg, at: Date.now() };
        setSoRefreshBusy(false);
        setSoRefreshStatus(kind, msg);
        notify(msg);
        return true;
      });
    }).catch(function (err) {
      var em = (err && err.message === 'forbidden')
        ? '관리자 로그인이 만료돼 새로고침하지 못했어요.'
        : '새로고침 실패 — 네트워크를 확인하고 다시 시도해 주세요.';
      soRefresh.last = { ok: false, kind: 'error', before: null, after: null, message: em, at: Date.now() };
      setSoRefreshBusy(false);
      setSoRefreshStatus('error', '❌ ' + em);
      notify(em, 'error');
      return false;
    });
  }

  function updateStoreHeadCount(shopId) {
    if (!state.soStoreRefs) return;
    var ref = state.soStoreRefs[shopId];
    if (!ref) return;
    var st = catalogStore(shopId);
    if (!st) return;
    var mode = state.soUi.mode;
    var total = 0, sold = 0;
    if (mode === 'menus') {
      total = (st.menus || []).length;
      (st.menus || []).forEach(function (m) { if (isMenuSoldOut(shopId, m.name)) sold++; });
      ref.countEl.textContent = '메뉴 ' + total + ' · 품절 ' + sold;
    } else {
      (st.optionGroups || []).forEach(function (g) {
        total += (g.options || []).length;
        (g.options || []).forEach(function (o) { if (isOptionSoldOut(shopId, g.id, o.name)) sold++; });
      });
      ref.countEl.textContent = '옵션 ' + total + ' · 품절 ' + sold;
    }
  }

  function makeStoreHead(shopId, name) {
    var head = document.createElement('div');
    head.className = 'sc-so-store-head';
    var nm = document.createElement('span');
    nm.className = 'sc-so-store-name';
    nm.textContent = name;
    var cnt = document.createElement('span');
    cnt.className = 'sc-so-store-count';
    head.appendChild(nm);
    head.appendChild(cnt);
    if (!state.soStoreRefs) state.soStoreRefs = {};
    state.soStoreRefs[shopId] = { countEl: cnt };
    updateStoreHeadCount(shopId);
    return head;
  }

  function updateOptGroupCountEl(el, shopId, gid, options) {
    if (!el) return;
    var n = 0;
    (options || []).forEach(function (o) { if (isOptionSoldOut(shopId, gid, o.name)) n++; });
    el.textContent = n > 0 ? ('품절 ' + n) : '판매중';
    el.classList.toggle('is-soldout', n > 0);
  }

  function buildSoldOutRow(opts) {
    var row = document.createElement('div');
    row.className = 'sc-so-row' + (opts.soldOut ? ' is-soldout' : '') + (opts.pending ? ' is-pending' : '');

    var info = document.createElement('div');
    info.className = 'sc-so-info';
    var nameEl = document.createElement('div');
    nameEl.className = 'sc-so-name';
    nameEl.textContent = opts.name;
    var metaWrap = document.createElement('div');
    metaWrap.className = 'sc-so-meta';
    var metaEl = document.createElement('span');
    metaEl.textContent = opts.meta || '';
    var pendingBadge = document.createElement('span');
    pendingBadge.className = 'sc-badge sc-badge--pending sc-so-pending';
    pendingBadge.textContent = '적용 대기';
    pendingBadge.hidden = !opts.pending;
    var untilBadge = document.createElement('span');
    untilBadge.className = 'sc-badge sc-so-until';
    untilBadge.hidden = true;
    /* v2.33.1 품절만 모드 — 매장명·옵션그룹명 태그 */
    (opts.tags || []).forEach(function (tg) {
      var tag = document.createElement('span');
      tag.className = 'sc-so-tag' + (tg.cls ? ' ' + tg.cls : '');
      tag.textContent = tg.text;
      metaWrap.appendChild(tag);
    });
    metaWrap.appendChild(metaEl);
    metaWrap.appendChild(pendingBadge);
    metaWrap.appendChild(untilBadge);
    info.appendChild(nameEl);
    info.appendChild(metaWrap);

    var side = document.createElement('div');
    side.className = 'sc-so-side';
    var statusEl = document.createElement('span');
    statusEl.className = 'sc-so-status ' + (opts.soldOut ? 'is-soldout' : 'is-on');
    statusEl.textContent = opts.soldOut ? '품절' : '판매중';
    var sw = document.createElement('button');
    sw.type = 'button';
    sw.className = 'sc-switch sc-switch--soldout';
    sw.setAttribute('role', 'switch');
    sw.setAttribute('aria-checked', opts.soldOut ? 'false' : 'true'); // true = 판매중
    sw.setAttribute('aria-label', opts.name + ' 판매중/품절');
    var knob = document.createElement('span');
    knob.className = 'sc-knob';
    sw.appendChild(knob);
    sw.addEventListener('click', opts.onToggle);
    side.appendChild(statusEl);
    side.appendChild(sw);

    row.appendChild(info);
    row.appendChild(side);

    var key = opts.kind + '|' + opts.shopId + (opts.kind === 'option' ? '|' + opts.gid : '') + '|' + opts.name;
    if (!state.soRowRefs) state.soRowRefs = {};
    state.soRowRefs[key] = { row: row, sw: sw, status: statusEl, pendingBadge: pendingBadge, untilBadge: untilBadge };
    if (opts.kind === 'menu') {
      var ui = untilInfo(opts.shopId, opts.name);
      if (ui) { untilBadge.hidden = false; untilBadge.textContent = ui.text; untilBadge.classList.toggle('is-overdue', ui.overdue); }
    }
    return row;
  }

  function refreshSoldOutRow(kind, shopId, gid, name) {
    clearSoRefreshStatus(); // v2.33.0 변경 후에는 이전 새로고침 결과 문구를 지움
    var key = kind + '|' + shopId + (kind === 'option' ? '|' + gid : '') + '|' + name;
    var ref = state.soRowRefs && state.soRowRefs[key];
    if (!ref) return;
    var soldOut = kind === 'menu' ? isMenuSoldOut(shopId, name) : isOptionSoldOut(shopId, gid, name);
    var applied = kind === 'menu' ? isMenuAppliedSoldOut(shopId, name) : isOptionAppliedSoldOut(shopId, gid, name);
    var pending = soldOut !== applied;
    ref.sw.setAttribute('aria-checked', soldOut ? 'false' : 'true');
    ref.status.textContent = soldOut ? '품절' : '판매중';
    ref.status.className = 'sc-so-status ' + (soldOut ? 'is-soldout' : 'is-on');
    ref.pendingBadge.hidden = !pending;
    ref.row.classList.toggle('is-soldout', soldOut);
    ref.row.classList.toggle('is-pending', pending);
    if (kind === 'menu') updateUntilBadgeEl(ref.untilBadge, shopId, name);
    updateStoreHeadCount(shopId);
    renderSoldOutDigest();
    renderSoldOutNowBar(false); // v2.33.2 지금 품절 요약 바 즉시 갱신
  }

  function buildOptionGroup(shopId, g, options) {
    var key = shopId + ':' + g.id;
    var forceOpen = !!String(state.soUi.query || '').trim();
    var expanded = forceOpen || !!state.soUi.expanded[key];

    var wrap = document.createElement('div');
    wrap.className = 'sc-optgroup' + (expanded ? ' is-open' : '');

    var head = document.createElement('button');
    head.type = 'button';
    head.className = 'sc-optgroup-head';
    head.setAttribute('aria-expanded', expanded ? 'true' : 'false');

    var chev = document.createElement('span');
    chev.className = 'sc-chev';
    chev.setAttribute('aria-hidden', 'true');
    chev.innerHTML = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>';

    var main = document.createElement('span');
    main.className = 'sc-optgroup-main';
    var nm = document.createElement('span');
    nm.className = 'sc-optgroup-name';
    nm.textContent = g.name;
    var meta = document.createElement('span');
    meta.className = 'sc-optgroup-meta';
    var parts = ['옵션 ' + options.length + '개'];
    parts.push(g.required ? '필수' : '선택');
    if (typeof g.max === 'number' && g.max > 1) parts.push('최대 ' + g.max + '개');
    if (g.usedBy) parts.push('사용 메뉴 ' + g.usedBy + '개');
    meta.textContent = parts.join(' · ');
    main.appendChild(nm);
    main.appendChild(meta);

    var cnt = document.createElement('span');
    cnt.className = 'sc-optgroup-count';
    updateOptGroupCountEl(cnt, shopId, g.id, options);

    head.appendChild(chev);
    head.appendChild(main);
    head.appendChild(cnt);

    var rows = document.createElement('div');
    rows.className = 'sc-optgroup-rows';
    rows.hidden = !expanded;

    options.forEach(function (o) {
      var soldOut = isOptionSoldOut(shopId, g.id, o.name);
      var pending = soldOut !== isOptionAppliedSoldOut(shopId, g.id, o.name);
      rows.appendChild(buildSoldOutRow({
        kind: 'option',
        shopId: shopId,
        gid: g.id,
        name: o.name,
        meta: o.price > 0 ? '+' + formatWon(o.price) : '무료',
        soldOut: soldOut,
        pending: pending,
        onToggle: function () {
          if (!state.draft || state.saving || soRefresh.busy) return;
          var nextSo = !isOptionSoldOut(shopId, g.id, o.name);
          setOptionSoldOut(shopId, g.id, o.name, nextSo);
          refreshSoldOutRow('option', shopId, g.id, o.name);
          updateOptGroupCountEl(cnt, shopId, g.id, options);
          renderStatusBits();
          scheduleAutosave();
          if (nextSo) notifySoldOutApplied('option', o.name); // v2.33.2 토스트 + 품절만 보기 액션
        }
      }));
    });

    head.addEventListener('click', function () {
      var nowOpen = !wrap.classList.contains('is-open');
      wrap.classList.toggle('is-open', nowOpen);
      rows.hidden = !nowOpen;
      head.setAttribute('aria-expanded', nowOpen ? 'true' : 'false');
      state.soUi.expanded[key] = nowOpen;
    });

    wrap.appendChild(head);
    wrap.appendChild(rows);
    return wrap;
  }

  function renderSoldOutList() {
    if (!state.refs) return;
    var r = state.refs;
    var list = r.soList;
    list.innerHTML = '';
    state.soRowRefs = {};
    state.soStoreRefs = {};

    var cat = getCatalog();
    if (!cat) {
      r.soEmpty.hidden = false;
      r.soEmpty.textContent = '메뉴 카탈로그를 불러오지 못했어요. (menu-catalog.js 없음)';
      return;
    }

    var mode = state.soUi.mode;
    var query = String(state.soUi.query || '').trim().toLowerCase();

    /* v2.33.1 품절만 모드 — 품절된 메뉴·옵션만 두 섹션으로 모아서 */
    if (mode === 'soldout') {
      var shownSo = renderSoldOutOnlyList(r, cat, query);
      updateSoSoldOutTabCount();
      r.soEmpty.hidden = shownSo > 0;
      if (shownSo === 0) buildSoSoldOutEmptyState(r, cat, query);
      else r.soEmpty.textContent = '';
      return;
    }

    var shops = cat.stores.filter(function (st) {
      return state.soUi.store === 'all' || String(st.shopId) === state.soUi.store;
    });
    var shown = 0;

    shops.forEach(function (st) {
      var sid = String(st.shopId);

      if (mode === 'menus') {
        var groupOrder = [], groupMap = {};
        (st.menus || []).forEach(function (m) {
          if (query) {
            var hay = ((m.name || '') + ' ' + (m.group || '')).toLowerCase();
            if (hay.indexOf(query) === -1) return;
          }
          if (!groupMap[m.group]) { groupMap[m.group] = []; groupOrder.push(m.group); }
          groupMap[m.group].push(m);
        });
        if (!groupOrder.length) return;

        var sec = document.createElement('section');
        sec.className = 'sc-so-store';
        sec.appendChild(makeStoreHead(sid, st.name));
        groupOrder.forEach(function (gname) {
          var catEl = document.createElement('div');
          catEl.className = 'sc-so-cat';
          catEl.textContent = gname || '메뉴';
          sec.appendChild(catEl);
          groupMap[gname].forEach(function (m) {
            var soldOut = isMenuSoldOut(sid, m.name);
            var pending = soldOut !== isMenuAppliedSoldOut(sid, m.name);
            sec.appendChild(buildSoldOutRow({
              kind: 'menu',
              shopId: sid,
              gid: '',
              name: m.name,
              meta: formatWon(m.price),
              soldOut: soldOut,
              pending: pending,
              onToggle: function () {
                if (!state.draft || state.saving || soRefresh.busy) return;
                var nextSo = !isMenuSoldOut(sid, m.name);
                setMenuSoldOut(sid, m.name, nextSo);
                refreshSoldOutRow('menu', sid, '', m.name);
                renderStatusBits();
                scheduleAutosave();
                if (nextSo) notifySoldOutApplied('menu', m.name); // v2.33.2 토스트 + 품절만 보기 액션
              }
            }));
            shown++;
          });
        });
        list.appendChild(sec);
      } else {
        var groupsOut = [];
        (st.optionGroups || []).forEach(function (g) {
          var gHit = !!query && g.name.toLowerCase().indexOf(query) !== -1;
          var opts = [];
          (g.options || []).forEach(function (o) {
            if (!query || gHit || o.name.toLowerCase().indexOf(query) !== -1) opts.push(o);
          });
          if (!opts.length) return;
          groupsOut.push({ g: g, opts: opts });
        });
        if (!groupsOut.length) return;

        var sec2 = document.createElement('section');
        sec2.className = 'sc-so-store';
        sec2.appendChild(makeStoreHead(sid, st.name));
        groupsOut.forEach(function (item) {
          sec2.appendChild(buildOptionGroup(sid, item.g, item.opts));
          shown += item.opts.length;
        });
        list.appendChild(sec2);
      }
    });

    r.soEmpty.hidden = shown > 0;
    if (shown === 0) {
      r.soEmpty.textContent = query
        ? '‘' + state.soUi.query.trim() + '’ 검색 결과가 없어요.'
        : '표시할 항목이 없어요.';
    }
    updateSoSoldOutTabCount();
  }

  /* ===================== v2.33.1 품절만 모아보기 ===================== */
  function soldOutOnlyToggle(it) {
    if (!state.draft || state.saving || soRefresh.busy) return;
    if (it.kind === 'menu') setMenuSoldOut(it.shopId, it.name, !isMenuSoldOut(it.shopId, it.name));
    else setOptionSoldOut(it.shopId, it.gid, it.name, !isOptionSoldOut(it.shopId, it.gid, it.name));
    clearSoRefreshStatus();
    /* 판매중으로 바꾼 행은 목록에서 즉시 빠지고 카운트가 갱신됨 */
    renderSoldOutPanel();
    renderStatusBits();
    renderSoldOutDigest();
    scheduleAutosave();
  }

  function buildSoldOutOnlyRow(it) {
    var soldOut = it.kind === 'menu' ? isMenuSoldOut(it.shopId, it.name) : isOptionSoldOut(it.shopId, it.gid, it.name);
    var applied = it.kind === 'menu' ? isMenuAppliedSoldOut(it.shopId, it.name) : isOptionAppliedSoldOut(it.shopId, it.gid, it.name);
    var pending = soldOut !== applied;
    var tags = [{ text: it.shopName, cls: 'sc-so-tag--shop' }];
    if (it.kind === 'option' && it.groupName) tags.push({ text: it.groupName, cls: 'sc-so-tag--group' });
    var priceText = '';
    if (typeof it.price === 'number') {
      if (it.kind === 'option') priceText = it.price > 0 ? '+' + formatWon(it.price) : '무료';
      else priceText = formatWon(it.price);
    }
    return buildSoldOutRow({
      kind: it.kind,
      shopId: it.shopId,
      gid: it.gid || '',
      name: it.name,
      meta: priceText,
      tags: tags,
      soldOut: soldOut,
      pending: pending,
      onToggle: function () { soldOutOnlyToggle(it); }
    });
  }

  function renderSoldOutOnlyList(r, cat, query) {
    var list = r.soList;
    var got = collectFilteredSoldOut(cat, state.soUi.store, query);
    var total = got.menus.length + got.options.length;
    if (total === 0) return 0;

    function makeSection(key, emoji, title, items, emptyText) {
      var sec = document.createElement('section');
      sec.className = 'sc-so-soldout-sec sc-so-soldout-sec--' + key;
      sec.setAttribute('data-so-section', key);
      sec.setAttribute('aria-label', title);
      var head = document.createElement('div');
      head.className = 'sc-so-sec-head';
      var h = document.createElement('h3');
      h.className = 'sc-so-sec-title';
      h.textContent = emoji + ' ' + title;
      var cnt = document.createElement('span');
      cnt.className = 'sc-so-sec-count';
      cnt.textContent = '(' + items.length + ')';
      head.appendChild(h);
      head.appendChild(cnt);
      if (key === 'menus') {
        var prd = document.createElement('span'); // v2.33.2 기본 품절 기간 7일 안내
        prd.className = 'sc-so-sec-period';
        prd.textContent = '⏳ ' + SO_PERIOD_SHORT;
        prd.title = SO_PERIOD_NOTE;
        head.appendChild(prd);
      }
      sec.appendChild(head);
      if (!items.length) {
        var em = document.createElement('p');
        em.className = 'sc-so-sec-empty';
        em.textContent = emptyText;
        sec.appendChild(em);
      } else {
        var rows = document.createElement('div');
        rows.className = 'sc-so-sec-rows';
        items.forEach(function (it) { rows.appendChild(buildSoldOutOnlyRow(it)); });
        sec.appendChild(rows);
      }
      list.appendChild(sec);
      return items.length;
    }

    makeSection('menus', '🍽️', '품절 메뉴', got.menus, '품절된 메뉴가 없어요.');
    makeSection('options', '🧩', '품절 옵션', got.options, '품절된 옵션이 없어요.');
    return total;
  }

  function buildSoSoldOutEmptyState(r, cat, query) {
    var el = r.soEmpty;
    el.innerHTML = '';
    var all = collectFilteredSoldOut(cat, 'all', '');
    var totalAll = all.menus.length + all.options.length;
    var hasFilter = state.soUi.store !== 'all' || !!query;
    var p = document.createElement('p');
    p.className = 'sc-so-empty-msg';
    if (totalAll === 0) p.textContent = '지금 품절된 메뉴·옵션이 없어요.';
    else p.textContent = '선택한 조건에 맞는 품절 항목이 없어요.';
    el.appendChild(p);
    if (totalAll > 0 && hasFilter) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'sc-so-empty-reset';
      b.setAttribute('data-sc-so-reset', '1');
      b.textContent = '필터 초기화';
      el.appendChild(b);
    }
  }

  function renderSoldOutPanel() {
    if (!state.refs || !state.draft || !state.saved) return;
    renderSoldOutMode();
    renderSoldOutChips();
    renderSoldOutSummary();
    renderSoldOutList();
  }

  /* ===================== v2.23.0 📢 품절 메뉴 한눈 모음 · ⏳ 자동 해제 시각 ===================== */
  function untilMapValue(shopId, name) {
    if (!state.draft || !state.draft.soldOutUntil) return '';
    var m = state.draft.soldOutUntil[shopId];
    var v = m ? m[name] : '';
    return normDt(v);
  }

  /* 반환: null | { value, overdue, hhmm, text } */
  function untilInfo(shopId, name, nowTs) {
    var v = untilMapValue(shopId, name);
    if (!v) return null;
    var ts = new Date(v).getTime();
    if (isNaN(ts)) return null;
    var now = nowTs || Date.now();
    var d = new Date(ts);
    var today = new Date(now);
    var sameDay = d.getFullYear() === today.getFullYear() && d.getMonth() === today.getMonth() && d.getDate() === today.getDate();
    var hhmm = pad2(d.getHours()) + ':' + pad2(d.getMinutes());
    var dayTxt = sameDay ? '' : ((d.getMonth() + 1) + '/' + d.getDate() + ' ');
    if (ts <= now) {
      return { value: v, overdue: true, hhmm: hhmm, text: '⏳ 기한 지남 (' + dayTxt + hhmm + ')' };
    }
    var mins = Math.max(1, Math.round((ts - now) / 60000));
    var remain = mins >= 60
      ? (Math.floor(mins / 60) + '시간' + (mins % 60 ? ' ' + (mins % 60) + '분' : ''))
      : (mins + '분');
    return { value: v, overdue: false, hhmm: hhmm, text: '⏳ ' + dayTxt + hhmm + ' 자동 해제 · 남은 ' + remain };
  }

  function updateUntilBadgeEl(el, shopId, name) {
    if (!el) return;
    var info = untilInfo(shopId, name);
    if (!info) { el.hidden = true; el.textContent = ''; el.classList.remove('is-overdue'); return; }
    el.hidden = false;
    el.textContent = info.text;
    el.classList.toggle('is-overdue', info.overdue);
  }

  function refreshUntilBadges() {
    if (!state.refs || !state.draft) return;
    var els = state.refs.digestList ? state.refs.digestList.querySelectorAll('.sc-digest-until') : [];
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      var info = untilInfo(el.getAttribute('data-until-shop'), el.getAttribute('data-until-name'));
      if (!info) { el.hidden = true; continue; }
      el.hidden = false;
      el.textContent = info.text;
      el.classList.toggle('is-overdue', info.overdue);
    }
    Object.keys(state.soRowRefs || {}).forEach(function (k) {
      var parts = k.split('|');
      if (parts[0] !== 'menu') return;
      var ref = state.soRowRefs[k];
      if (ref && ref.untilBadge) updateUntilBadgeEl(ref.untilBadge, parts[1], parts.slice(2).join('|'));
    });
  }

  function currentSoldOutItems() {
    var items = [];
    if (!state.draft) return items;
    var soM = state.draft.soldOutMenus || {};
    var soO = state.draft.soldOutOptions || {};
    orderedShopIds([soM, soO]).forEach(function (shopId) {
      var st = catalogStore(shopId);
      var shopName = st ? st.name : shopId;
      (soM[shopId] || []).forEach(function (name) {
        items.push({ kind: 'menu', shopId: shopId, shopName: shopName, platform: '배민', name: name, groupName: '', gid: '', until: untilMapValue(shopId, name) });
      });
      var og = soO[shopId] || {};
      orderedGroupIds(shopId, [og]).forEach(function (gid) {
        var g = catalogOptionGroup(shopId, gid);
        var gname = g ? g.name : gid;
        (og[gid] || []).forEach(function (name) {
          items.push({ kind: 'option', shopId: shopId, shopName: shopName, platform: '배민', name: name, groupName: gname, gid: gid, until: '' });
        });
      });
    });
    return items;
  }

  function digestSignature() {
    if (!state.draft) return '';
    return JSON.stringify({
      m: state.draft.soldOutMenus || {},
      o: state.draft.soldOutOptions || {},
      u: state.draft.soldOutUntil || {}
    });
  }

  function renderSoldOutDigest() {
    if (!state.refs || !state.draft || !state.refs.digestList) return;
    var r = state.refs;
    /* 입력 중이면 재구성 보류 */
    if (r.digestList.contains(document.activeElement)) { state.digestSig = ''; return; }
    var sig = digestSignature();
    if (state.digestSig === sig) { refreshUntilBadges(); return; }
    state.digestSig = sig;
    var items = currentSoldOutItems();
    r.digestList.textContent = '';
    if (r.digestCount) r.digestCount.textContent = '총 ' + items.length + '개';
    if (!items.length) {
      r.digestList.hidden = true;
      if (r.digestEmpty) r.digestEmpty.hidden = false;
      return;
    }
    r.digestList.hidden = false;
    if (r.digestEmpty) r.digestEmpty.hidden = true;
    items.forEach(function (it) {
      var row = document.createElement('div');
      row.className = 'sc-digest-item is-' + it.kind;
      row.setAttribute('data-digest-kind', it.kind);
      row.setAttribute('data-digest-shop', it.shopId);
      row.setAttribute('data-digest-name', it.name);
      /* v2.33.0 누르면 해당 품절 항목 행으로 이동 */
      row.setAttribute('data-digest-key', it.kind === 'option'
        ? ('option|' + it.shopId + '|' + it.gid + '|' + it.name)
        : ('menu|' + it.shopId + '|' + it.name));
      row.classList.add('is-jumpable');
      row.title = '누르면 해당 항목으로 이동해요';
      var head = document.createElement('div');
      head.className = 'sc-digest-item-head';
      var plat = document.createElement('span');
      plat.className = 'sc-digest-plat';
      plat.textContent = it.platform;
      var shop = document.createElement('span');
      shop.className = 'sc-digest-shop';
      shop.textContent = it.shopName;
      var kindEl = document.createElement('span');
      kindEl.className = 'sc-digest-kind';
      kindEl.textContent = it.kind === 'option' ? ('옵션 · ' + it.groupName) : '메뉴';
      head.appendChild(plat);
      head.appendChild(shop);
      head.appendChild(kindEl);
      var nm = document.createElement('strong');
      nm.className = 'sc-digest-name';
      nm.textContent = it.name;
      row.appendChild(head);
      row.appendChild(nm);
      if (it.kind === 'menu') {
        var untilEl = document.createElement('span');
        untilEl.className = 'sc-digest-until';
        untilEl.setAttribute('data-until-shop', it.shopId);
        untilEl.setAttribute('data-until-name', it.name);
        untilEl.hidden = true;
        var info = untilInfo(it.shopId, it.name);
        if (info) { untilEl.hidden = false; untilEl.textContent = info.text; untilEl.classList.toggle('is-overdue', info.overdue); }
        var ctl = document.createElement('div');
        ctl.className = 'sc-digest-until-row';
        var lab = document.createElement('span');
        lab.className = 'sc-digest-until-label';
        lab.textContent = '⏳ 자동 해제 시각';
        var inp = document.createElement('input');
        inp.type = 'datetime-local';
        inp.className = 'sc-dt sc-digest-until-input';
        inp.setAttribute('aria-label', it.shopName + ' ' + it.name + ' 자동 해제 시각');
        inp.value = it.until || '';
        var clr = document.createElement('button');
        clr.type = 'button';
        clr.className = 'sc-digest-clear';
        clr.textContent = '지우기';
        clr.setAttribute('aria-label', it.shopName + ' ' + it.name + ' 자동 해제 시각 지우기');
        clr.hidden = !it.until;
        var onUntilChange = function () {
          if (!state.draft || state.saving) return;
          setSoldOutUntil(it.shopId, it.name, inp.value || '');
          clr.hidden = !normDt(inp.value || '');
          renderStatusBits();
          refreshUntilBadges();
          state.digestSig = digestSignature();
          scheduleAutosave();
        };
        inp.addEventListener('change', onUntilChange);
        inp.addEventListener('input', onUntilChange);
        clr.addEventListener('click', function () {
          inp.value = '';
          onUntilChange();
        });
        ctl.appendChild(lab);
        ctl.appendChild(inp);
        ctl.appendChild(clr);
        row.appendChild(untilEl);
        row.appendChild(ctl);
      }
      r.digestList.appendChild(row);
    });
  }

  /* ===================== 렌더링 ===================== */
  /* 저장 안 된 변경의 요약 칩 문구 (v2.14.4 자동 저장 상태 반영) */
  function dirtyLabel() {
    if (auto.status === 'error') return '저장 안 됨';
    if (auto.status === 'hold') return '저장 보류';
    return '자동 저장 중…';
  }

  function renderStatusBits() {
    // 무거운 재렌더 없이 요약·요청 문구·저장 버튼 상태만 갱신
    if (!state.refs || !state.draft || !state.saved) return;
    var r = state.refs;
    var dirty = isDirty();
    var pend = pendingInfo();
    r.saveBtn.disabled = state.saving;
    r.saveBtn.textContent = state.saving ? '저장 중…' : '지금 바로 저장';
    r.revertBtn.disabled = state.saving || !dirty;
    r.copyBtn.disabled = state.saving;
    r.appliedBtn.hidden = pend.total === 0;
    renderAutosaveBar();

    // 요약 (영업 ON·OFF 탭)
    var counts = draftCounts();
    r.summary.textContent = '';
    var sumOn = document.createElement('span');
    sumOn.className = 'sc-sum is-on';
    sumOn.innerHTML = '영업 ON <b>' + counts.on + '</b>곳';
    var sumOff = document.createElement('span');
    sumOff.className = 'sc-sum';
    sumOff.innerHTML = '마감 OFF <b>' + counts.off + '</b>곳';
    r.summary.appendChild(sumOn);
    r.summary.appendChild(sumOff);
    if (state.draft.pause.active) {
      var sumPause = document.createElement('span');
      sumPause.className = 'sc-sum is-dirty';
      sumPause.textContent = '전체 임시중지 ON';
      r.summary.appendChild(sumPause);
    }
    if (pend.storeTotal > 0) {
      var sumPend = document.createElement('span');
      sumPend.className = 'sc-sum is-pending';
      sumPend.innerHTML = '영업 적용 대기 <b>' + pend.storeTotal + '</b>건';
      r.summary.appendChild(sumPend);
    }
    if (pend.soldOut > 0) {
      var sumSo = document.createElement('span');
      sumSo.className = 'sc-sum is-pending';
      sumSo.innerHTML = '품절 적용 대기 <b>' + pend.soldOut + '</b>건';
      r.summary.appendChild(sumSo);
    }
    if (dirty) {
      var sumDirty = document.createElement('span');
      sumDirty.className = 'sc-sum is-dirty';
      sumDirty.textContent = dirtyLabel();
      r.summary.appendChild(sumDirty);
    }

    // 안내 상태
    r.guideState.classList.toggle('is-pending', pend.total > 0);
    r.guideState.textContent = pend.total > 0
      ? '적용 대기 ' + pend.total + '건 — 5분 주기 자동 감지로 실제 매장에 반영돼요.'
      : '적용 대기 없음 — 저장된 설정과 실제 반영 상태가 같아요.';

    // 푸터
    if (state.saved.savedAt) {
      r.foot.textContent = '마지막 저장: ' + fmtFullDateTime(state.saved.savedAt) + (state.saved.savedBy ? ' (' + state.saved.savedBy + ')' : '');
    } else if (state.storage === 'db') {
      r.foot.textContent = '아직 DB에 저장된 설정이 없어 기본값을 보여 주고 있어요. 누르면 자동으로 DB에 저장돼요.';
    } else {
      r.foot.textContent = '아직 저장된 설정이 없어 기본값을 보여 주고 있어요.';
    }

    updateRequestText();

    if (state.subtab === 'soldout') renderSoldOutSummary();
  }

  function renderCards() {
    if (!state.refs || !state.draft || !state.saved) return;
    var perGroup = {};

    STORES.forEach(function (st) {
      var ref = state.refs.cards[st.key];
      if (!ref) return;
      var cur = state.draft.stores[st.key];
      var changed = storePending(st.key);

      ref.sw.setAttribute('aria-checked', cur.open ? 'true' : 'false');
      ref.stateBadge.textContent = cur.open ? '영업 ON' : '마감 OFF';
      ref.stateBadge.className = 'sc-badge ' + (cur.open ? 'sc-badge--on' : 'sc-badge--off');
      ref.pendingBadge.hidden = !changed;
      ref.card.classList.toggle('is-pending', changed);
      ref.card.classList.toggle('is-on', cur.open);
      ref.card.classList.toggle('is-off', !cur.open);
      if (document.activeElement !== ref.memo) ref.memo.value = cur.memo || '';
      if (document.activeElement !== ref.start) ref.start.value = cur.startAt || '';
      if (document.activeElement !== ref.end) ref.end.value = cur.endAt || '';

      var invalid = false;
      if (cur.startAt && cur.endAt) {
        var ts = new Date(cur.startAt).getTime();
        var te = new Date(cur.endAt).getTime();
        invalid = !isNaN(ts) && !isNaN(te) && te <= ts;
      }
      ref.start.classList.toggle('is-invalid', invalid);
      ref.end.classList.toggle('is-invalid', invalid);
      ref.start.setAttribute('aria-invalid', invalid ? 'true' : 'false');
      ref.end.setAttribute('aria-invalid', invalid ? 'true' : 'false');

      /* v2.23.0 ⏰ 브레이크타임 UI */
      if (ref.brk && state.draft.breakTimes && state.draft.breakTimes[st.key]) {
        var bt = state.draft.breakTimes[st.key];
        ref.brk.sw.setAttribute('aria-checked', bt.enabled ? 'true' : 'false');
        if (document.activeElement !== ref.brk.start) ref.brk.start.value = bt.start || BREAK_DEFAULT.start;
        if (document.activeElement !== ref.brk.end) ref.brk.end.value = bt.end || BREAK_DEFAULT.end;
        var bpend = breakPending(st.key);
        ref.brk.pendingBadge.hidden = !bpend;
        ref.brk.row.classList.toggle('is-on', Boolean(bt.enabled));
        ref.brk.row.classList.toggle('is-off', !bt.enabled);
        var binv = Boolean(bt.enabled) && bt.start === bt.end;
        ref.brk.start.classList.toggle('is-invalid', binv);
        ref.brk.end.classList.toggle('is-invalid', binv);
      }

      if (!perGroup[st.platform]) perGroup[st.platform] = { on: 0, total: 0 };
      perGroup[st.platform].total++;
      if (cur.open) perGroup[st.platform].on++;
    });

    PLATFORMS.forEach(function (p) {
      var g = perGroup[p.id] || { on: 0, total: 0 };
      var list = storesOf(p.id);
      if (!list.length) return;
      var firstRef = state.refs.cards[list[0].key];
      if (firstRef && firstRef.count) firstRef.count.textContent = g.on + '/' + g.total + ' 운영';
    });
  }

  function noticeHtml(text, variant, withRetry) {
    var r = state.refs;
    r.notice.hidden = false;
    r.notice.className = 'sc-notice' + (variant ? ' is-' + variant : '');
    r.notice.textContent = text;
    if (withRetry) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sc-notice-btn';
      btn.setAttribute('data-sc-action', 'retry');
      btn.textContent = '다시 불러오기';
      r.notice.appendChild(document.createElement('br'));
      r.notice.appendChild(btn);
    }
  }

  function renderAll() {
    if (!state.mounted || !state.refs) return;
    // v2.17.0: 홈 첫 화면 매장 상태 카드(app.js)가 최신 상태를 다시 그리도록 알림
    try { if (state.ctx && typeof state.ctx.onChange === 'function') state.ctx.onChange(); } catch (e) { /* 무시 */ }
    var r = state.refs;

    // 잠금 카드 / 본문 전환
    r.lock.hidden = state.admin;
    r.body.hidden = !state.admin;

    if (!state.admin) {
      r.lockMember.hidden = !state.loggedIn;
      r.lockLogin.hidden = state.loggedIn;
      return;
    }

    // 저장소 배지
    if (state.storage === 'db') {
      r.source.className = 'sc-source is-db';
      r.source.textContent = 'DB 저장';
    } else if (state.storage === 'local') {
      r.source.className = 'sc-source is-local';
      r.source.textContent = state.dbMissing ? '브라우저 저장(폴백)' : '브라우저 저장';
    } else {
      r.source.className = 'sc-source';
      r.source.textContent = '—';
    }

    // 로딩 / 오류
    if (state.loading && !state.draft) {
      r.notice.hidden = false;
      r.notice.className = 'sc-notice';
      r.notice.textContent = '매장 ON·OFF 설정을 불러오는 중…';
      r.content.hidden = true;
      return;
    }
    if (state.loadError) {
      var msg = state.loadError === 'forbidden'
        ? '관리자 로그인이 만료됐어요. 다시 로그인해 주세요.'
        : '매장 ON·OFF 설정을 불러오지 못했어요. 네트워크나 DB 연결을 확인해 주세요.';
      noticeHtml(msg, 'error', true);
      r.content.hidden = true;
      return;
    }
    if (!state.draft || !state.saved) { r.content.hidden = true; return; }

    r.content.hidden = false;

    if (state.dbMissing) {
      noticeHtml('Supabase DB에 store_controls 테이블·함수가 아직 없어요. 지금은 이 브라우저(localStorage)에만 저장돼요. Supabase SQL Editor에서 boss-talk-store-controls-migration.sql을 실행하면 서버 저장으로 바뀌어요.', 'warn', false);
    } else if (state.storage === 'local') {
      noticeHtml('지금은 미리보기 모드라 이 브라우저(localStorage)에만 저장돼요.', '', false);
    } else {
      r.notice.hidden = true;
    }

    // 전체 24시간 임시중지 카드
    var p = state.draft.pause;
    r.pauseCard.classList.toggle('is-active', Boolean(p.active));
    r.pauseToggle.setAttribute('aria-checked', p.active ? 'true' : 'false');
    if (p.active) {
      r.pauseTitle.textContent = '전체 24시간 임시중지 ON';
      r.pauseDesc.textContent = (p.startedAt && p.untilIso)
        ? (fmtDateTime(p.startedAt) + ' ~ ' + fmtDateTime(p.untilIso) + ' 동안 전체 매장 임시중지 (24시간)')
        : '지금부터 24시간 동안 전체 매장 임시중지';
    } else {
      r.pauseTitle.textContent = '전체 24시간 임시중지';
      r.pauseDesc.textContent = 'OFF 상태 · 켜면 누른 시점부터 24시간 동안 중지 설정';
    }

    renderSubtabs();
    renderCards();
    renderStatusBits();
    renderSoldOutDigest();
    renderSched();
    if (state.subtab === 'soldout') renderSoldOutPanel();
  }

  /* ===================== 공개 API ===================== */
  function mount(options) {
    if (state.mounted) { refreshAuth(); return; }
    state.ctx = options || {};
    state.mounted = true;

    var panel = document.getElementById('storeControlPanel');
    if (!panel) {
      panel = document.createElement('section');
      panel.id = 'storeControlPanel';
      panel.className = 'store-panel';
      panel.hidden = true;
      panel.setAttribute('aria-label', TAB_NAME);
      var anchor = document.getElementById('coupangDashLock');
      if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(panel, anchor.nextSibling);
      else {
        var main = document.getElementById('feedView');
        if (main) main.appendChild(panel);
      }
    }
    state.refs = buildPanelDom(panel);
    /* v2.23.0 ⏳ 남은 시간 표시 30초마다 갱신 */
    if (!state.untilTimer) {
      state.untilTimer = setInterval(function () {
        if (state.mounted && state.admin && state.draft) refreshUntilBadges();
      }, 30000);
    }
    refreshAuth();
  }

  function refreshAuth() {
    if (!state.mounted || !state.refs) return;
    var c = state.ctx || {};
    var admin = false;
    try { admin = Boolean(c.isAdmin && c.isAdmin()); } catch (e) { admin = false; }
    var session = null;
    try { session = c.getSession ? c.getSession() : null; } catch (e2) { session = null; }
    var wasAdmin = state.admin;

    state.admin = admin;
    state.loggedIn = Boolean(session);

    if (!admin) {
      // 권한이 없으면 메모리에 있던 매장 운영 설정을 즉시 비웁니다
      state.loaded = false;
      state.loadedFor = null;
      state.loading = false;
      state.loadError = '';
      state.saved = null;
      state.draft = null;
      state.storage = 'none';
      state.dbMissing = false;
      /* v2.26.0 ⏰ 예약 상태도 비움 */
      state.sched.loaded = false;
      state.sched.loading = false;
      state.sched.loadedFor = null;
      state.sched.error = '';
      state.sched.local = false;
      state.sched.busy = false;
      state.sched.upcoming = [];
      state.sched.recent = [];
      resetAuto();
    } else {
      var isPreview = false;
      try { isPreview = Boolean(c.isPreview && c.isPreview()); } catch (e3) { isPreview = false; }
      var forKey = isPreview ? 'local' : ((session && session.token) || '');
      if (state.loaded && state.loadedFor !== forKey) {
        state.loaded = false;
        state.saved = null;
        state.draft = null;
        resetAuto();
      }
      if (wasAdmin !== admin) {
        // 새로 관리자가 된 경우엔 자동으로 다시 불러옵니다
        state.loadedFor = null;
        state.loadError = '';
      }
      if (state.tabActive && !state.loaded && !state.loading && state.loadedFor !== forKey) load(true);
      if (state.tabActive) loadSchedules(false);
    }
    renderAll();
  }

  function setTabActive(active) {
    var wasActive = state.tabActive;
    state.tabActive = Boolean(active);
    if (!state.tabActive) { renderAll(); return; }
    var c = state.ctx || {};
    var isPreview = false;
    try { isPreview = Boolean(c.isPreview && c.isPreview()); } catch (e) { isPreview = false; }
    var forKey = isPreview ? 'local' : (sessionToken() || '');
    if (state.admin && !state.loaded && !state.loading && state.loadedFor !== forKey) load();
    if (state.admin && !wasActive) loadSchedules(true);
    renderAll();
  }

  /* ===================== v2.17.0 홈 첫 화면 매장 상태 카드 =====================
     · 저장된(또는 기본) store_controls 8곳을 앱 첫 화면 카드가 읽어 갑니다.
     · 상태: open(영업중) / break(브레이크 — 전체 24시간 임시중지 또는 마감 기간 진행 중) / closed(마감) */
  function homeStoreStatus(cur, pause, nowTs) {
    if (pause && pause.active) {
      var until = pause.untilIso ? new Date(pause.untilIso).getTime() : NaN;
      if (isNaN(until) || until > nowTs) return 'break';
    }
    if (cur && cur.open) return 'open';
    var s = cur && cur.startAt ? new Date(cur.startAt).getTime() : NaN;
    var e = cur && cur.endAt ? new Date(cur.endAt).getTime() : NaN;
    if (!isNaN(s) && !isNaN(e) && nowTs >= s && nowTs < e) return 'break';
    return 'closed';
  }

  function getHomeSummary() {
    if (!state.admin || !state.saved) return null;
    var nowTs = Date.now();
    var pause = state.saved.pause || { active: false, startedAt: null, untilIso: null };
    var stores = STORES.map(function (s) {
      var cur = (state.saved.stores && state.saved.stores[s.key]) || {};
      var plat = null;
      for (var i = 0; i < PLATFORMS.length; i++) if (PLATFORMS[i].id === s.platform) plat = PLATFORMS[i];
      return {
        key: s.key,
        platform: s.platform,
        platformLabel: plat ? plat.label : s.platform,
        name: s.name,
        id: s.id,
        open: Boolean(cur.open),
        startAt: cur.startAt || '',
        endAt: cur.endAt || '',
        memo: cur.memo || '',
        updatedAt: cur.updatedAt || null,
        status: homeStoreStatus(cur, pause, nowTs)
      };
    });
    return {
      savedAt: state.saved.savedAt || null,
      savedBy: state.saved.savedBy || null,
      storage: state.storage,
      dbMissing: Boolean(state.dbMissing),
      loading: Boolean(state.loading),
      loadError: state.loadError || '',
      pause: {
        active: Boolean(pause.active),
        startedAt: pause.startedAt || null,
        untilIso: pause.untilIso || null
      },
      breakTimes: clone(state.saved.breakTimes || {}),
      stores: stores
    };
  }

  /* 홈 첫 화면(관리자)에서 카드용 데이터를 아직 안 불러왔으면 불러옵니다. */
  function ensureHomeLoaded() {
    if (!state.mounted || !state.admin) return;
    /* v2.26.0 ⏰ 다음 예약 배너용 — 매장 상태와 별개로 예약 목록도 한 번 불러옵니다 */
    loadSchedules(false);
    if (state.loaded || state.loading) return;
    var c = state.ctx || {};
    var isPreview = false;
    try { isPreview = Boolean(c.isPreview && c.isPreview()); } catch (e) { isPreview = false; }
    var forKey = isPreview ? 'local' : (sessionToken() || '');
    if (state.loadError && state.loadedFor === forKey) return;
    if (state.loadedFor !== forKey) state.loadedFor = null;
    load();
  }

  /* ===================== v2.21.0 🏪 홈 매장 상태 카드에서 바로 영업 ON/OFF =====================
     · 홈 카드 토글이 호출합니다. 기존 자동 저장 경로(persist → save_store_controls_as_admin RPC)를 그대로 씁니다.
     · 켜기(open:true): 즉시 영업 — startAt/endAt 비움
     · 끄기(open:false): closingWindow(now)(지금 ~ 다음 10:00)로 마감 기간을 채우고 force 저장 → updated_at 갱신
       (v2.16.1 전체 마감 버그와 같은 이유: 같은 값이어도 updated_at 이 갱신돼야 5분 자동 감지가 깨어납니다)
     · 성공: { ok:true, savedAt, open, startAt, endAt } · 실패: 변경 전 상태로 롤백 후 { ok:false, error } */
  function setStoreOpenFromHome(key, open) {
    if (!state.admin || !state.draft || !state.saved) {
      return Promise.resolve({ ok: false, reason: 'not_ready', error: '매장 상태를 불러오지 못했어요.' });
    }
    if (state.saving || auto.inflight) {
      return Promise.resolve({ ok: false, reason: 'busy', error: '저장 중이에요. 잠시 후 다시 시도해 주세요.' });
    }
    var cur = state.draft.stores[key];
    if (!cur) return Promise.resolve({ ok: false, reason: 'unknown', error: '매장을 찾을 수 없어요.' });
    var prev = { open: cur.open, startAt: cur.startAt || '', endAt: cur.endAt || '', updatedAt: cur.updatedAt || null };
    var want = Boolean(open);
    var now = new Date();
    var nowIso = now.toISOString();
    cur.open = want;
    if (want) {
      cur.startAt = '';
      cur.endAt = '';
    } else {
      var win = closingWindow(now);
      cur.startAt = win.start;
      cur.endAt = win.end;
    }
    cur.updatedAt = nowIso;
    if (auto.timer) { clearTimeout(auto.timer); auto.timer = null; }
    auto.queued = false;
    auto.force = true; // updated_at 을 확실히 갱신
    renderAll();
    return runAutosave().then(function () {
      if (auto.status === 'saved') {
        var stored = (state.saved.stores && state.saved.stores[key]) || {};
        return { ok: true, savedAt: auto.savedAt || nowIso, open: Boolean(stored.open), startAt: stored.startAt || '', endAt: stored.endAt || '' };
      }
      // 저장 실패 → 변경 전 상태로 롤백
      var back = state.draft.stores[key];
      back.open = prev.open;
      back.startAt = prev.startAt;
      back.endAt = prev.endAt;
      back.updatedAt = prev.updatedAt;
      var errMsg = auto.error || '저장하지 못했어요. 잠시 후 다시 시도해 주세요.';
      auto.error = '';
      auto.hold = '';
      auto.force = false;
      var stillDirty = isDirty();
      auto.status = stillDirty ? 'pending' : (state.saved.savedAt ? 'saved' : 'idle');
      renderAll();
      if (stillDirty) scheduleAutosave();
      return { ok: false, reason: 'save_failed', error: errMsg };
    });
  }

  window.BOSS_STORE_CONTROL = {
    version: '2.33.8',
    mount: mount,
    refreshAuth: refreshAuth,
    setTabActive: setTabActive,
    reload: function () { return load(true); },
    getHomeSummary: getHomeSummary,
    ensureHomeLoaded: ensureHomeLoaded,
    setStoreOpenFromHome: setStoreOpenFromHome,
    applyHolidayPreset: applyHolidayPreset,
    /* v2.26.0 ⏰ 예약 마감·오픈 */
    loadSchedules: loadSchedules,
    createSchedule: createSchedule,
    cancelSchedule: cancelSchedule,
    getNextSchedule: getNextSchedule,
    getSchedules: function () {
      return { loaded: state.sched.loaded, loading: state.sched.loading, local: state.sched.local,
               upcoming: clone(state.sched.upcoming), recent: clone(state.sched.recent) };
    },
    formatScheduleFull: fmtSchedFull,
    formatScheduleShort: fmtSchedShort,
    debug: function () {
      var p = pendingInfo();
      return {
        admin: state.admin,
        storage: state.storage,
        dbMissing: state.dbMissing,
        loaded: state.loaded,
        pending: p.total,
        storePending: p.storeTotal,
        soldOutPending: p.soldOut,
        dirty: isDirty(),
        subtab: state.subtab,
        catalog: getCatalog() ? getCatalog().stores.length : 0,
        stores: storeCount(),
        auto: autoStatus(),
        refreshBusy: soRefresh.busy,
        refreshLast: soRefresh.last ? clone(soRefresh.last) : null
      };
    },
    _test: {
      /* 검증용 읽기 전용 핸들 (민감 정보 없음) */
      getDraft: function () { return clone(state.draft); },
      getSaved: function () { return clone(state.saved); },
      pendingInfo: function () { return pendingInfo(); },
      requestText: function () { return buildRequestText(); },
      autoStatus: function () { return autoStatus(); },
      storeKeys: function () { return STORES.map(function (s) { return s.key; }); },
      saveNow: function () { return save(); },
      retryAutosave: function () { retryAutosave(); },
      closingWindow: function (iso) { return closingWindow(iso ? new Date(iso) : new Date()); },
      homeStoreStatus: function (cur, pause, ts) { return homeStoreStatus(cur || {}, pause || {}, ts || Date.now()); },
      breakPending: function (key) { return breakPending(key); },
      soldOutItems: function () { return currentSoldOutItems(); },
      untilInfo: function (shopId, name, ts) { return untilInfo(shopId, name, ts); },
      digestSignature: function () { return digestSignature(); },
      soRefresh: function () { return { busy: soRefresh.busy, last: soRefresh.last ? clone(soRefresh.last) : null }; },
      soJump: function () { return state.soJump ? clone(state.soJump) : null; },
      soldOutTargets: function (kind) { return collectSoldOutTargets(kind || 'menus'); },
      refresh: function () { return refreshSoldOutFromServer(); },
      jump: function (kind, key) { return performSoldOutJump(kind, key || ''); },
      nowSoldOut: function () {
        var cat = getCatalog();
        var got = (cat && state.draft) ? collectStoreSoldOut(cat, state.soUi.store) : { menus: [], options: [], items: [] };
        return { total: got.items.length, menus: got.menus.length, options: got.options.length };
      },
      showSoldOutOnly: function () { showSoldOutOnly(); },
      soPeriodNote: function () { return SO_PERIOD_NOTE; },
      schedules: function () { return clone(state.sched); },
      nextSchedule: function () { return getNextSchedule(); },
      schedInput: function () { return defaultSchedInput(); },
      kstInputToIso: function (v) { return kstInputToIso(v); },
      fmtSchedFull: function (iso) { return fmtSchedFull(iso); },
      fmtSchedShort: function (iso) { return fmtSchedShort(iso); }
    }
  };

  function autoStatus() {
    return {
      status: auto.status,
      savedAt: auto.savedAt,
      error: auto.error,
      hold: auto.hold,
      inflight: auto.inflight,
      queued: auto.queued,
      force: Boolean(auto.force),
      timer: Boolean(auto.timer),
      text: autoText()
    };
  }
})();
