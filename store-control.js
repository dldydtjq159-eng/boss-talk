/* =========================================================
   boss-talk · 매장 ON·OFF 관리 패널 (store-control.js)
   ---------------------------------------------------------
   · 관리자 전용 탭 '매장 ON·OFF' 의 화면과 저장 로직을 담당하는 독립 모듈.
   · app.js 가 mount(options) 로 세션·관리자 여부·Supabase 설정을 넘겨줍니다.
   · 저장소: Supabase public.store_controls 테이블
       - 읽기: RPC get_store_controls_as_admin(p_token)
       - 쓰기: RPC save_store_controls_as_admin(p_token, p_payload)
     테이블/함수가 아직 없으면(PGRST202·PGRST205) 이 브라우저 localStorage 로
     안전하게 폴백합니다.
   · 공개 저장소에는 실제 매장 운영 설정 데이터가 들어가지 않습니다.
   ========================================================= */
(function () {
  'use strict';

  var TAB_NAME = '매장 ON·OFF';
  var RPC_GET = 'get_store_controls_as_admin';
  var RPC_SAVE = 'save_store_controls_as_admin';
  var LS_KEY = 'bossTalk.storeControl.v1';
  var MEMO_MAX = 80;

  var PLATFORMS = [
    { id: 'baemin', label: '배민', countLabel: '배민' },
    { id: 'coupang', label: '쿠팡이츠', countLabel: '쿠팡이츠' },
    { id: 'ddangyo', label: '땡겨요', countLabel: '땡겨요' }
  ];

  /* 매장 목록 (memory/topics/delivery-stores 기준) */
  var STORES = [
    { key: 'baemin:14965894', platform: 'baemin', name: '김경영 김치찜연구소', id: '14965894' },
    { key: 'baemin:14965895', platform: 'baemin', name: '김경영 찜닭연구소', id: '14965895' },
    { key: 'baemin:14843749', platform: 'baemin', name: '김경영요리연구소', id: '14843749' },
    { key: 'baemin:14998861', platform: 'baemin', name: '야르분식 역북점', id: '14998861' },
    { key: 'coupang:967890', platform: 'coupang', name: '김경영요리연구소', id: '967890' },
    { key: 'coupang:1072121', platform: 'coupang', name: '김경영 김치찜 연구소', id: '1072121' },
    { key: 'coupang:1073564', platform: 'coupang', name: '김경영 찜닭 연구소', id: '1073564' },
    { key: 'coupang:1080322', platform: 'coupang', name: '김경영찜닭연구소', id: '1080322' },
    { key: 'coupang:1095076', platform: 'coupang', name: '야르분식', id: '1095076' },
    { key: 'ddangyo:kimkyungyoung', platform: 'ddangyo', name: '김경영요리연구소', id: '' }
  ];

  /* 2026-12-29 23시 기준 초기 상태 (DB에 저장 전 기본값으로만 사용)
     · 배민 4곳 · 쿠팡이츠 5곳: 마감(12/30 하루 휴무 · 12/31 10:00 오픈 예정)
     · 땡겨요: 이번 휴무 미적용 */
  var INITIAL_OPEN = {
    'baemin:14965894': false,
    'baemin:14965895': false,
    'baemin:14843749': false,
    'baemin:14998861': false,
    'coupang:967890': false,
    'coupang:1072121': false,
    'coupang:1073564': false,
    'coupang:1080322': false,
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
    refs: null
  };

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

  function platformLabel(id) {
    for (var i = 0; i < PLATFORMS.length; i++) if (PLATFORMS[i].id === id) return PLATFORMS[i].label;
    return id;
  }

  function notify(message, variant) {
    try {
      if (state.ctx && typeof state.ctx.toast === 'function') state.ctx.toast(message, variant);
    } catch (e) { /* 무시 */ }
  }

  /* ===================== 데이터 모델 ===================== */
  function buildDefaultPayload() {
    var stores = {};
    var applied = {};
    STORES.forEach(function (s) {
      var open = INITIAL_OPEN[s.key] !== false;
      stores[s.key] = {
        open: open,
        memo: s.platform === 'ddangyo' ? INITIAL_MEMO_DDANGYO : INITIAL_MEMO_CLOSED,
        updatedAt: null
      };
      applied[s.key] = open;
    });
    return {
      version: 1,
      pause: { active: false, startedAt: null, untilIso: null },
      appliedPause: false,
      stores: stores,
      applied: applied,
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
      savedAt: raw.savedAt || null,
      savedBy: raw.savedBy || null,
      isDefault: false
    };
    STORES.forEach(function (s) {
      var r = raw.stores && raw.stores[s.key];
      var d = def.stores[s.key];
      out.stores[s.key] = {
        open: r && typeof r.open === 'boolean' ? r.open : d.open,
        memo: r && typeof r.memo === 'string' ? String(r.memo).slice(0, MEMO_MAX) : d.memo,
        updatedAt: (r && r.updatedAt) || null
      };
      out.applied[s.key] = (raw.applied && typeof raw.applied[s.key] === 'boolean')
        ? raw.applied[s.key]
        : out.stores[s.key].open;
    });
    return out;
  }

  function pendingInfo() {
    var res = { keys: [], pause: false, total: 0 };
    if (!state.draft || !state.saved) return res;
    var applied = state.saved.applied || {};
    STORES.forEach(function (s) {
      if (state.draft.stores[s.key].open !== applied[s.key]) res.keys.push(s.key);
    });
    res.pause = state.draft.pause.active !== Boolean(state.saved.appliedPause);
    res.total = res.keys.length + (res.pause ? 1 : 0);
    return res;
  }

  function isDirty() {
    if (!state.draft || !state.saved) return false;
    if (state.draft.pause.active !== state.saved.pause.active) return true;
    for (var i = 0; i < STORES.length; i++) {
      var k = STORES[i].key;
      if (state.draft.stores[k].open !== state.saved.stores[k].open) return true;
      if ((state.draft.stores[k].memo || '') !== (state.saved.stores[k].memo || '')) return true;
    }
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
      state.loadError = (err && err.message === 'forbidden') ? 'forbidden' : 'error';
      renderAll();
    });
  }

  /* ===================== 요청 문구 ===================== */
  function buildRequestText() {
    var d = state.draft || buildDefaultPayload();
    var s = state.saved || d;
    var applied = s.applied || {};
    var lines = [];
    lines.push("피클, boss-talk '매장 ON·OFF' 설정 반영해 줘.");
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
          if (st.platform === p.id && d.stores[st.key].open !== applied[st.key]) n++;
        });
        if (n > 0) parts.push(p.label + ' ' + n + '곳');
      });
      if (pend.pause) parts.push('전체 임시중지 ' + (d.pause.active ? 'ON' : 'OFF(해제)'));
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
        var changed = cur.open !== applied[st.key];
        var memo = String(cur.memo || '').trim();
        var idPart = st.id ? ' (' + st.id + ')' : '';
        lines.push('· ' + st.name + idPart + ' → ' + statusText(cur.open) +
          (changed ? '  ※변경' : '') + (memo ? ' | 메모: ' + memo : ''));
      });
      lines.push('');
    });

    var when = s.savedAt ? fmtFullDateTime(s.savedAt) : '아직 저장 전(기본값)';
    lines.push('(boss-talk 저장 시각: ' + when + ')');
    return lines.join('\n');
  }

  function updateRequestText() {
    if (!state.refs) return;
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
  }

  function setAllOpen(open) {
    if (!state.draft || state.saving) return;
    STORES.forEach(function (s) { state.draft.stores[s.key].open = open; });
    if (open && state.draft.pause.active) {
      state.draft.pause.active = false;
      state.draft.pause.startedAt = null;
      state.draft.pause.untilIso = null;
    }
    renderAll();
    notify(open ? '전체 매장을 영업 ON으로 바꿨어요 — 아래 저장을 눌러 주세요.' : '전체 매장을 마감 OFF로 바꿨어요 — 아래 저장을 눌러 주세요.');
  }

  function revertDraft() {
    if (!state.saved || state.saving) return;
    if (!isDirty()) { notify('되돌릴 변경이 없어요.'); return; }
    state.draft = clone(state.saved);
    renderAll();
    notify('마지막으로 저장한 설정으로 되돌렸어요.');
  }

  function failureMessage(reason) {
    if (reason === 'forbidden') return '관리자 로그인이 만료됐어요. 다시 로그인해 주세요.';
    if (reason === 'too_large') return '설정 데이터가 너무 커요.';
    if (reason === 'local_storage') return '브라우저 저장 공간이 부족해요.';
    if (reason === 'network') return '네트워크 연결을 확인해 주세요.';
    return '저장하지 못했어요. 잠시 후 다시 시도해 주세요.';
  }

  function save() {
    if (!state.draft || !state.saved || state.saving) return Promise.resolve(false);
    state.saving = true;
    renderAll();

    var payload = clone(state.draft);
    payload.applied = clone(state.saved.applied);
    payload.appliedPause = Boolean(state.saved.appliedPause);
    payload.version = 1;

    return persist(payload).then(function (storedPayload) {
      state.saving = false;
      state.saved = storedPayload;
      state.draft = clone(storedPayload);
      state.loaded = true;
      renderAll();
      return copyRequest({ silent: true }).then(function (ok) {
        if (ok) notify('저장했어요. 요청 문구를 복사했어요 — 피클에게 붙여넣어 보내 주세요.');
        return true;
      });
    }).catch(function (err) {
      state.saving = false;
      renderAll();
      var reason = '';
      var msg = String((err && err.message) || '');
      if (msg === 'forbidden') reason = 'forbidden';
      else if (msg === 'save_too_large') reason = 'too_large';
      else if (msg === 'local_storage') reason = 'local_storage';
      else if (/Failed to fetch|NetworkError/i.test(msg)) reason = 'network';
      if (isMissingSchemaError(err)) {
        // RPC 가 그새 사라진 경우 → localStorage 폴백으로 한 번 더 시도
        state.storage = 'local';
        state.dbMissing = true;
        return persist(payload).then(function (storedPayload) {
          state.saved = storedPayload;
          state.draft = clone(storedPayload);
          renderAll();
          notify('DB 테이블이 아직 없어 이 브라우저에만 저장했어요.');
          return copyRequest({ silent: true }).then(function (ok) {
            if (ok) notify('이 브라우저에 저장했어요. 요청 문구도 복사했어요 — 피클에게 붙여넣어 보내 주세요.');
            return true;
          });
        });
      }
      notify(failureMessage(reason), 'error');
      return false;
    });
  }

  function markApplied() {
    if (!state.saved || !state.draft || state.saving) return Promise.resolve();
    if (isDirty()) { notify('먼저 저장을 눌러 주세요.', 'error'); return Promise.resolve(); }
    var pend = pendingInfo();
    if (pend.total === 0) { notify('적용 대기 중인 변경이 없어요.'); return Promise.resolve(); }
    if (!window.confirm('실제 매장에 반영이 끝났다면 눌러 주세요. 적용 대기 표시가 사라져요.')) return Promise.resolve();

    state.saving = true;
    renderAll();
    var payload = clone(state.saved);
    var applied = {};
    STORES.forEach(function (s) { applied[s.key] = payload.stores[s.key].open; });
    payload.applied = applied;
    payload.appliedPause = Boolean(payload.pause.active);

    return persist(payload).then(function (storedPayload) {
      state.saving = false;
      state.saved = storedPayload;
      state.draft = clone(storedPayload);
      renderAll();
      notify('적용 대기 표시를 지웠어요.');
    }).catch(function () {
      state.saving = false;
      renderAll();
      notify('적용 완료 표시를 저장하지 못했어요. 잠시 후 다시 시도해 주세요.', 'error');
    });
  }

  /* ===================== DOM 만들기 ===================== */
  function buildPanelDom(panel) {
    panel.innerHTML = [
      '<div class="dash-lock dash-lock--store" id="scLock" hidden>',
        '<span class="dash-lock-ic" aria-hidden="true">',
          '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="10.5" width="16" height="11" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/><circle cx="12" cy="15.5" r="1.4"/><path d="M12 16.9v2.2"/></svg>',
        '</span>',
        '<h2 class="dash-lock-title">🔒 관리자 전용 매장 ON·OFF</h2>',
        '<p class="dash-lock-desc">매장 영업 ON/OFF와 24시간 전체 임시중지 설정은 관리자 권한이 있는 계정만 바꿀 수 있습니다.</p>',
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
          '<p class="sc-desc">배민 4곳 · 쿠팡이츠 5곳 · 땡겨요 1곳 — 10개 매장을 한 화면에서 열고 닫아요. 바꾼 내용은 <b>저장 및 반영 요청</b>을 누른 뒤 요청 문구를 피클에게 보내면 실제 매장에 적용돼요.</p>',
        '</div>',
        '<div class="sc-notice" id="scNotice" hidden role="status"></div>',
        '<div id="scContent" hidden>',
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
          '<div class="sc-guide">',
            '<p class="sc-guide-text">배민·쿠팡은 공개 API가 없어 DB에 저장된 뒤 피클에게 <b>‘매장 ON·OFF 반영해 줘’</b>라고 보내면 실제 앱에 즉시 적용됩니다.</p>',
            '<textarea class="sc-request" id="scRequestText" rows="7" readonly aria-label="피클에게 보낼 요청 문구"></textarea>',
            '<div class="sc-guide-actions">',
              '<span class="sc-guide-state" id="scGuideState"></span>',
              '<div class="sc-guide-btns">',
                '<button type="button" class="sc-applied-btn" id="scAppliedBtn" hidden>반영 완료 표시</button>',
                '<button type="button" class="sc-copy-btn" id="scCopyBtn">요청 문구 복사</button>',
              '</div>',
            '</div>',
          '</div>',
          '<div id="scGroups"></div>',
          '<div class="sc-actions">',
            '<button type="button" class="btn btn-quiet" id="scRevertBtn">되돌리기</button>',
            '<button type="button" class="btn btn-primary" id="scSaveBtn">저장 및 반영 요청</button>',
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
        });

        side.appendChild(badges);
        side.appendChild(sw);

        top.appendChild(info);
        top.appendChild(side);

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
        });
        memoWrap.appendChild(memoLabel);
        memoWrap.appendChild(memoInput);

        card.appendChild(top);
        card.appendChild(memoWrap);
        cards.appendChild(card);

        refs.cards[st.key] = {
          card: card,
          stateBadge: stateBadge,
          pendingBadge: pendingBadge,
          sw: sw,
          memo: memoInput,
          count: count
        };
      });

      group.appendChild(cards);
      refs.groups.appendChild(group);
    });

    // 이벤트 연결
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

  /* ===================== 렌더링 ===================== */
  function renderStatusBits() {
    // 무거운 재렌더 없이 요약·요청 문구·저장 버튼 상태만 갱신
    if (!state.refs || !state.draft || !state.saved) return;
    var r = state.refs;
    var dirty = isDirty();
    var pend = pendingInfo();
    r.saveBtn.disabled = state.saving;
    r.saveBtn.textContent = state.saving ? '저장 중…' : '저장 및 반영 요청';
    r.revertBtn.disabled = state.saving || !dirty;
    r.copyBtn.disabled = state.saving;
    r.appliedBtn.hidden = pend.total === 0;

    // 요약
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
    if (pend.total > 0) {
      var sumPend = document.createElement('span');
      sumPend.className = 'sc-sum is-pending';
      sumPend.innerHTML = '적용 대기 <b>' + pend.total + '</b>건';
      r.summary.appendChild(sumPend);
    }
    if (dirty) {
      var sumDirty = document.createElement('span');
      sumDirty.className = 'sc-sum is-dirty';
      sumDirty.textContent = '저장 안 됨';
      r.summary.appendChild(sumDirty);
    }

    // 안내 상태
    r.guideState.classList.toggle('is-pending', pend.total > 0);
    r.guideState.textContent = pend.total > 0
      ? '적용 대기 ' + pend.total + '건 — 저장 후 요청 문구를 피클에게 보내세요.'
      : '적용 대기 없음 — 저장된 설정과 실제 반영 상태가 같아요.';

    // 푸터
    if (state.saved.savedAt) {
      r.foot.textContent = '마지막 저장: ' + fmtFullDateTime(state.saved.savedAt) + (state.saved.savedBy ? ' (' + state.saved.savedBy + ')' : '');
    } else if (state.storage === 'db') {
      r.foot.textContent = '아직 DB에 저장된 설정이 없어 기본값을 보여 주고 있어요. 저장을 누르면 DB에 기록돼요.';
    } else {
      r.foot.textContent = '아직 저장된 설정이 없어 기본값을 보여 주고 있어요.';
    }

    updateRequestText();
  }

  function renderCards() {
    if (!state.refs || !state.draft || !state.saved) return;
    var applied = state.saved.applied || {};
    var pauseOn = Boolean(state.draft.pause.active);
    var perGroup = {};

    STORES.forEach(function (st) {
      var ref = state.refs.cards[st.key];
      if (!ref) return;
      var cur = state.draft.stores[st.key];
      var changed = cur.open !== applied[st.key];

      ref.sw.setAttribute('aria-checked', cur.open ? 'true' : 'false');
      ref.stateBadge.textContent = cur.open ? '영업 ON' : '마감 OFF';
      ref.stateBadge.className = 'sc-badge ' + (cur.open ? 'sc-badge--on' : 'sc-badge--off');
      ref.pendingBadge.hidden = !changed;
      ref.card.classList.toggle('is-pending', changed);
      ref.card.classList.toggle('is-on', cur.open);
      ref.card.classList.toggle('is-off', !cur.open);
      if (document.activeElement !== ref.memo) ref.memo.value = cur.memo || '';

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

    renderCards();
    renderStatusBits();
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
    } else {
      var isPreview = false;
      try { isPreview = Boolean(c.isPreview && c.isPreview()); } catch (e3) { isPreview = false; }
      var forKey = isPreview ? 'local' : ((session && session.token) || '');
      if (state.loaded && state.loadedFor !== forKey) {
        state.loaded = false;
        state.saved = null;
        state.draft = null;
      }
      if (wasAdmin !== admin) {
        // 새로 관리자가 된 경우엔 자동으로 다시 불러옵니다
        state.loadedFor = null;
        state.loadError = '';
      }
      if (state.tabActive && !state.loaded && !state.loading && state.loadedFor !== forKey) load(true);
    }
    renderAll();
  }

  function setTabActive(active) {
    state.tabActive = Boolean(active);
    if (!state.tabActive) { renderAll(); return; }
    var c = state.ctx || {};
    var isPreview = false;
    try { isPreview = Boolean(c.isPreview && c.isPreview()); } catch (e) { isPreview = false; }
    var forKey = isPreview ? 'local' : (sessionToken() || '');
    if (state.admin && !state.loaded && !state.loading && state.loadedFor !== forKey) load();
    renderAll();
  }

  window.BOSS_STORE_CONTROL = {
    mount: mount,
    refreshAuth: refreshAuth,
    setTabActive: setTabActive,
    reload: function () { return load(true); },
    debug: function () {
      return {
        admin: state.admin,
        storage: state.storage,
        dbMissing: state.dbMissing,
        loaded: state.loaded,
        pending: pendingInfo().total,
        dirty: isDirty()
      };
    }
  };
})();
