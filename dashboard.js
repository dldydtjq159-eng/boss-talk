/* =========================================================
   김경영 요리연구소 · 사장님 톡 — dashboard.js
   배민·쿠팡 탭 인라인 대시보드 렌더러

   · 데이터는 공개 저장소에 두지 않습니다.
     app.js 가 관리자 로그인 토큰으로 Supabase RPC
     (get_dashboard_snapshot)를 호출해 받은 payload만
     BOSS_DASHBOARD.setData(data) 로 넘겨받아 메모리에서 렌더합니다.
   · 로그아웃 / 일반 회원 / 권한 회수 시 clearData() 로
     메모리(DATA)와 화면을 즉시 비웁니다.
   · 표시 여부(관리자 전용 잠금)는 app.js의 updateDashAccess()가
     #baeminDashCard / #coupangDashCard 의 hidden 속성을 제어합니다.
   · 모든 숫자·문자열은 textContent로만 화면에 표시합니다.
   ========================================================= */
(() => {
  'use strict';

  const PLATFORMS = [
    { key: 'baemin', rootId: 'baeminDashCard' },
    { key: 'coupang', rootId: 'coupangDashCard' }
  ];
  const SETUP_NOTICE = '서버 DB 초기화가 아직 완료되지 않았어요. Supabase SQL Editor에서 schema.sql을 실행해 주세요.';
  const LOADING_NOTICE = '대시보드 데이터를 불러오는 중...';
  const EXPIRED_NOTICE = '로그인 세션이 만료됐어요. 로그아웃 후 다시 로그인해 주세요.';
  const NO_DATA_NOTICE = '아직 등록된 정산 데이터가 없어요.';
  const ERROR_NOTICE = '대시보드 데이터를 불러오지 못했어요. 잠시 후 새로고침해 주세요.';

  /* ===================== v2.29.0 📅 한국 법정 공휴일 · 대체공휴일 (2026~2028) =====================
     · 관공서의 공휴일에 관한 규정(2026-05-11 시행 개정 포함: 노동절·제헌절 공휴일)과
       우주항공청 월력요항 · 한국천문연구원 특일 정보를 대조한 날짜입니다.
     · [이름, 종류, 대체 원공휴일] — 종류: 'public'(공휴일) · 'substitute'(대체공휴일) · 'election'(선거일)
     · 매출 달력(dashboard.js) · 출퇴근 달력(app.js) · 예약 마감·오픈(store-control.js) 이 같은
       window.getKrHoliday(dateStr) 헬퍼 하나를 씁니다. */
  const KR_HOLIDAYS = {
    /* ---------- 2026 ---------- */
    '2026-01-01': ['신정', 'public'],
    '2026-02-16': ['설날 연휴', 'public'],
    '2026-02-17': ['설날', 'public'],
    '2026-02-18': ['설날 연휴', 'public'],
    '2026-03-01': ['삼일절', 'public'],
    '2026-03-02': ['대체공휴일', 'substitute', '삼일절'],
    '2026-05-01': ['노동절', 'public'],
    '2026-05-05': ['어린이날', 'public'],
    '2026-05-24': ['부처님오신날', 'public'],
    '2026-05-25': ['대체공휴일', 'substitute', '부처님오신날'],
    '2026-06-03': ['전국동시지방선거일', 'election'],
    '2026-06-06': ['현충일', 'public'],
    '2026-07-17': ['제헌절', 'public'],
    '2026-08-15': ['광복절', 'public'],
    '2026-08-17': ['대체공휴일', 'substitute', '광복절'],
    '2026-09-24': ['추석 연휴', 'public'],
    '2026-09-25': ['추석', 'public'],
    '2026-09-26': ['추석 연휴', 'public'],
    '2026-10-03': ['개천절', 'public'],
    '2026-10-05': ['대체공휴일', 'substitute', '개천절'],
    '2026-10-09': ['한글날', 'public'],
    '2026-12-25': ['성탄절', 'public'],
    /* ---------- 2027 ---------- */
    '2027-01-01': ['신정', 'public'],
    '2027-02-06': ['설날 연휴', 'public'],
    '2027-02-07': ['설날', 'public'],
    '2027-02-08': ['설날 연휴', 'public'],
    '2027-02-09': ['대체공휴일', 'substitute', '설날'],
    '2027-03-01': ['삼일절', 'public'],
    '2027-05-01': ['노동절', 'public'],
    '2027-05-03': ['대체공휴일', 'substitute', '노동절'],
    '2027-05-05': ['어린이날', 'public'],
    '2027-05-13': ['부처님오신날', 'public'],
    '2027-06-06': ['현충일', 'public'],
    '2027-07-17': ['제헌절', 'public'],
    '2027-07-19': ['대체공휴일', 'substitute', '제헌절'],
    '2027-08-15': ['광복절', 'public'],
    '2027-08-16': ['대체공휴일', 'substitute', '광복절'],
    '2027-09-14': ['추석 연휴', 'public'],
    '2027-09-15': ['추석', 'public'],
    '2027-09-16': ['추석 연휴', 'public'],
    '2027-10-03': ['개천절', 'public'],
    '2027-10-04': ['대체공휴일', 'substitute', '개천절'],
    '2027-10-09': ['한글날', 'public'],
    '2027-10-11': ['대체공휴일', 'substitute', '한글날'],
    '2027-12-25': ['성탄절', 'public'],
    '2027-12-27': ['대체공휴일', 'substitute', '성탄절'],
    /* ---------- 2028 ---------- */
    '2028-01-01': ['신정', 'public'],
    '2028-01-26': ['설날 연휴', 'public'],
    '2028-01-27': ['설날', 'public'],
    '2028-01-28': ['설날 연휴', 'public'],
    '2028-03-01': ['삼일절', 'public'],
    '2028-04-12': ['국회의원선거일', 'election'],
    '2028-05-01': ['노동절', 'public'],
    '2028-05-02': ['부처님오신날', 'public'],
    '2028-05-05': ['어린이날', 'public'],
    '2028-06-06': ['현충일', 'public'],
    '2028-07-17': ['제헌절', 'public'],
    '2028-08-15': ['광복절', 'public'],
    '2028-10-02': ['추석 연휴', 'public'],
    '2028-10-03': ['추석·개천절', 'public'],
    '2028-10-04': ['추석 연휴', 'public'],
    '2028-10-05': ['대체공휴일', 'substitute', '추석'],
    '2028-10-09': ['한글날', 'public'],
    '2028-12-25': ['성탄절', 'public'],
  };
  const KR_HOLIDAY_SHORT = {
    '설날 연휴': '설', '추석 연휴': '추석', '부처님오신날': '부처님',
    '전국동시지방선거일': '선거', '국회의원선거일': '선거', '대체공휴일': '대체', '추석·개천절': '추석'
  };
  /* dateStr 'YYYY-MM-DD' → { date, name, kind, base, label, short } 또는 null */
  function getKrHoliday(dateStr) {
    const s = String(dateStr == null ? '' : dateStr).slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
    const e = Object.prototype.hasOwnProperty.call(KR_HOLIDAYS, s) ? KR_HOLIDAYS[s] : null;
    if (!e) return null;
    const name = e[0];
    const kind = e[1];
    const base = e[2] || '';
    return {
      date: s,
      name,
      kind,
      base,
      label: (kind === 'substitute' && base) ? `대체공휴일 (${base})` : name,
      short: kind === 'substitute' ? '대체' : (KR_HOLIDAY_SHORT[name] || name)
    };
  }
  window.getKrHoliday = getKrHoliday;

  let DATA = null;

  /* ===================== v2.23.0 🏦 입금 완료 체크 · 메모 =====================
     · 대시보드의 다음 입금 D-day 배지와 입금 예정 목록(배민·쿠팡 예정일별 금액) 각 건 옆에
       '입금 확인' 체크박스 + 한 줄 메모를 붙입니다.
     · 기기별 저장: localStorage 'bossTalk.depositChecks.v1' — 키는 플랫폼+날짜+금액(platform|date|amount).
     · 체크된 건 흐리게 + '확인 완료' 배지. 스냅샷이 갱신돼도 유지됩니다(관리자만 대시보드 렌더). */
  const DEPOSIT_LS_KEY = 'bossTalk.depositChecks.v1';
  let DEPOSIT_CHECKS = loadDepositChecks();

  function loadDepositChecks() {
    try {
      const raw = localStorage.getItem(DEPOSIT_LS_KEY);
      const obj = raw ? JSON.parse(raw) : null;
      return (obj && typeof obj === 'object' && !Array.isArray(obj)) ? obj : {};
    } catch (e) { return {}; }
  }
  function saveDepositChecks() {
    try { localStorage.setItem(DEPOSIT_LS_KEY, JSON.stringify(DEPOSIT_CHECKS)); } catch (e) { /* 무시 */ }
  }
  function depositKey(platform, date, amount) {
    return `${platform}|${String(date || '')}|${Number(amount) || 0}`;
  }
  function depositState(key) {
    const e = DEPOSIT_CHECKS[key];
    return (e && typeof e === 'object')
      ? { checked: Boolean(e.checked), memo: typeof e.memo === 'string' ? e.memo : '' }
      : { checked: false, memo: '' };
  }
  function writeDepositState(key, next) {
    if (!next || (!next.checked && !next.memo)) delete DEPOSIT_CHECKS[key];
    else DEPOSIT_CHECKS[key] = { checked: Boolean(next.checked), memo: String(next.memo || '').slice(0, 80) };
    saveDepositChecks();
  }
  function applyDepositState(key) {
    const st = depositState(key);
    document.querySelectorAll('[data-deposit-key]').forEach((node) => {
      if (node.getAttribute('data-deposit-key') !== key) return;
      const box = node.querySelector('.deposit-check-box');
      const memo = node.querySelector('.deposit-memo');
      const badge = node.querySelector('.deposit-done-badge');
      if (box) box.checked = st.checked;
      if (memo && document.activeElement !== memo) memo.value = st.memo;
      if (badge) badge.hidden = !st.checked;
      node.classList.toggle('is-checked', st.checked);
      const host = node.closest('.dash-row, .payout-badge');
      if (host) host.classList.toggle('is-deposit-checked', st.checked);
    });
  }
  function depositLabel(platform, date, amount) {
    const p = platform === 'coupang' ? '쿠팡이츠' : '배민';
    return `${p} ${mdw(date)} ${fmtWon(amount)}`;
  }
  function buildDepositCheck(platform, date, amount) {
    if (!ymdParts(date) || !(Number(amount) > 0)) return null;
    const key = depositKey(platform, date, amount);
    const st = depositState(key);
    const box = el('div', 'deposit-check' + (st.checked ? ' is-checked' : ''));
    box.dataset.depositKey = key;
    box.dataset.depositPlatform = platform;
    box.dataset.depositDate = String(date);
    box.dataset.depositAmount = String(Number(amount) || 0);
    const label = depositLabel(platform, date, amount);
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.className = 'deposit-check-box';
    cb.checked = st.checked;
    cb.setAttribute('aria-label', `${label} 입금 확인`);
    const lab = el('label', 'deposit-check-label');
    lab.append(cb, document.createTextNode(' 입금 확인'));
    const done = el('span', 'deposit-done-badge', '확인 완료');
    done.hidden = !st.checked;
    const memo = document.createElement('input');
    memo.type = 'text';
    memo.className = 'deposit-memo';
    memo.maxLength = 80;
    memo.placeholder = '메모 (예: 통장 확인)';
    memo.value = st.memo;
    memo.setAttribute('aria-label', `${label} 입금 메모`);
    cb.addEventListener('change', () => {
      const cur = depositState(key);
      cur.checked = cb.checked;
      writeDepositState(key, cur);
      applyDepositState(key);
    });
    const onMemo = () => {
      const cur = depositState(key);
      cur.memo = memo.value.slice(0, 80);
      writeDepositState(key, cur);
      applyDepositState(key);
    };
    memo.addEventListener('input', onMemo);
    memo.addEventListener('change', onMemo);
    box.append(lab, done, memo);
    return box;
  }
  function appendDepositCheck(parent, platform, date, amount) {
    const node = buildDepositCheck(platform, date, amount);
    if (!node) return null;
    parent.append(node);
    if (node.classList.contains('is-checked')) {
      const host = node.closest('.dash-row, .payout-badge');
      if (host) host.classList.add('is-deposit-checked');
    }
    return node;
  }

  const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function fmtNum(n) {
    return Number(n || 0).toLocaleString('ko-KR');
  }

  function fmtWon(n) {
    return `${fmtNum(n)}원`;
  }

  /* 막대 위 짧은 금액 라벨: 534,800 → 53.5만 */
  function fmtShort(n) {
    const v = Number(n || 0);
    if (v <= 0) return '0';
    if (v >= 1000000) return `${(Math.round(v / 100000) / 10).toString().replace(/\.0$/, '')}백만`;
    const man = Math.round(v / 1000) / 10;
    return `${man.toString().replace(/\.0$/, '')}만`;
  }

  /* ===================== v2.21.0 💰 매출 예상 입금액 =====================
     · 판매금액에서 중개수수료·배달비(건당 ~3,400원)·결제수수료·고객할인·부가세를 뺀 실제 입금 비율을
       최근 14일 입금 완료 스냅샷(recentPaid.total ÷ recentPaid.orderTotal)에서 계산해 판매금액에 곱합니다.
     · 비율은 0.2~0.9 범위로 클램프, 값이 없거나 0이면 기본값 배민 53.8% · 쿠팡 55.8% (2026-12-31 실데이터). */
  const EST_RATE_DEFAULT = { baemin: 0.538, coupang: 0.558 };
  const EST_RATE_MIN = 0.2;
  const EST_RATE_MAX = 0.9;
  const EST_RATE_BASIS = '최근 14일 실제 정산 입금률(중개수수료·배달비·결제수수료·고객할인·부가세 반영)';

  function estRateOf(platform, d) {
    const def = EST_RATE_DEFAULT[platform] || EST_RATE_DEFAULT.baemin;
    const src = d || (DATA && DATA[platform]);
    if (!src) return def;
    const rp = src.recentPaid || {};
    let order = Number(rp.orderTotal);
    let paid = Number(rp.total);
    if (!(order > 0)) {
      order = Number(src.total_recent_order_amount);
      paid = Number(src.total_recent_paid);
    }
    if (order > 0 && paid > 0) {
      const r = paid / order;
      if (isFinite(r) && r > 0) return Math.min(EST_RATE_MAX, Math.max(EST_RATE_MIN, r));
    }
    return def;
  }

  function fmtEstPct(rate) {
    return `${(Math.round((Number(rate) || 0) * 1000) / 10).toFixed(1).replace(/\.0$/, '')}%`;
  }

  /* 판매금액 → 예상 입금액 (100원 단위 반올림) */
  function estDeposit(platform, amount, d) {
    const amt = Number(amount) || 0;
    if (amt <= 0) return 0;
    const rate = estRateOf(platform, d);
    return Math.round((amt * rate) / 100) * 100;
  }

  function estCombinedRange(baeminAmount, coupangAmount) {
    const b = estDeposit('baemin', baeminAmount);
    const c = estDeposit('coupang', coupangAmount);
    return { b, c, total: b + c };
  }

  function estDayText(baeminAmount, coupangAmount) {
    const e = estCombinedRange(baeminAmount, coupangAmount);
    if (e.total <= 0) return '예상 입금 0원';
    const parts = [];
    if (Number(baeminAmount) > 0) parts.push(`배민 ~${fmtWon(e.b)}`);
    if (Number(coupangAmount) > 0) parts.push(`쿠팡 ~${fmtWon(e.c)}`);
    return `예상 입금 약 ${fmtWon(e.total)}${parts.length ? ` (${parts.join(' · ')})` : ''}`;
  }

  function estShortText(platform, amount) {
    const amt = Number(amount) || 0;
    return amt > 0 ? `예상 ~${fmtWon(estDeposit(platform, amt))}` : '예상 0원';
  }

  function estFootnoteText() {
    return `예상 입금액은 ${EST_RATE_BASIS} 기준이에요 — 배민 ${fmtEstPct(estRateOf('baemin'))} · 쿠팡 ${fmtEstPct(estRateOf('coupang'))} 기준이며 실제 정산액과 조금 다를 수 있어요.`;
  }

  function dateParts(dateStr) {
    const arr = String(dateStr || '').split('-').map(Number);
    const wd = new Date(Date.UTC(arr[0], (arr[1] || 1) - 1, arr[2] || 1)).getUTCDay();
    return { m: arr[1], d: arr[2], wd };
  }

  function md(dateStr) {
    const p = dateParts(dateStr);
    return `${p.m}/${p.d}`;
  }

  function mdw(dateStr) {
    const p = dateParts(dateStr);
    return `${p.m}/${p.d} (${WEEKDAYS[p.wd]})`;
  }

  function mdd(dateStr) {
    const p = dateParts(dateStr);
    return `${p.m}/${p.d} ${WEEKDAYS[p.wd]}`;
  }

  function blockHead(title, meta) {
    const head = el('div', 'dash-block-head');
    head.append(el('h3', 'dash-block-title', title));
    if (meta) head.append(el('span', 'dash-block-meta', meta));
    return head;
  }

  /* ===================== 1. 정산 예정 ===================== */
  function buildScheduled(platform, d) {
    const s = d.scheduled;
    const block = el('section', 'dash-block dash-block--scheduled');

    const head = blockHead('정산 예정 금액', s.meta);
    block.append(head);

    // v2.17.0 다음 입금 D-day 배지 (이 플랫폼만)
    const pInfo = payoutInfoFor(platform, d);
    if (pInfo) block.append(payoutBadgeEl(pInfo, { long: true }));

    const hero = el('div', 'dash-hero');
    hero.append(
      el('span', 'dash-hero-label', '합계'),
      el('strong', 'dash-hero-value', fmtWon(s.total))
    );
    if (s.nextPayoutDate) {
      hero.append(el('span', 'dash-status is-pending', `입금 예정일 ${mdw(s.nextPayoutDate)}`));
    }
    block.append(hero);

    const list = el('ul', 'dash-rows');
    s.items.forEach((item) => {
      const li = el('li', 'dash-row');
      const main = el('div', 'dash-row-main');
      const title = el('span', 'dash-row-title');

      if (item.date) {
        title.append(el('span', 'dash-row-date', mdw(item.date)));
        if (item.status) {
          const badge = el('span', 'dash-status', item.status);
          if (item.status === '입금예정') badge.classList.add('is-pending');
          title.append(badge);
        }
        if (item.period) main.append(title, el('span', 'dash-row-sub', `정산기간 ${item.period}`));
        else main.append(title);
      } else {
        title.textContent = item.name || '';
        main.append(title);
      }

      li.append(main, el('strong', 'dash-row-amt', fmtWon(item.amount)));
      /* v2.23.0 🏦 입금 확인 체크 + 메모 */
      const depDate = item.date || (platform === 'coupang' ? item.nextPayoutDate : '');
      if (depDate) {
        li.classList.add('has-deposit');
        appendDepositCheck(li, platform, depDate, item.amount);
      }
      list.append(li);
    });
    block.append(list);

    /* ---- 입금 예정일별 정산 일정 (쿠팡이츠 등 날짜별 payoutSchedule이 있을 때) ---- */
    if (Array.isArray(s.payoutSchedule) && s.payoutSchedule.length) {
      const sHead = blockHead('입금 예정일', s.scheduleMeta || '포털 주문별 정산 예정일 기준');
      sHead.style.marginTop = '14px';
      block.append(sHead);

      const nameById = new Map();
      (Array.isArray(s.items) ? s.items : []).forEach((it) => {
        if (it && it.id) nameById.set(String(it.id), it.name || String(it.id));
      });
      const sList = el('ul', 'dash-rows');
      s.payoutSchedule.forEach((row) => {
        if (!row || !row.date) return;
        const li = el('li', 'dash-row');
        const main = el('div', 'dash-row-main');
        const title = el('span', 'dash-row-title');
        title.append(el('span', 'dash-row-date', mdw(row.date)));
        if (row.date === s.nextPayoutDate) title.append(el('span', 'dash-status is-pending', '다음 입금'));
        main.append(title);
        const parts = [];
        const byStore = row.byStore || {};
        Object.keys(byStore).forEach((id) => {
          const amt = Number(byStore[id] || 0);
          if (amt > 0) parts.push(`${nameById.get(String(id)) || id} ${fmtWon(amt)}`);
        });
        if (parts.length) main.append(el('span', 'dash-row-sub', parts.join(' · ')));
        li.append(main, el('strong', 'dash-row-amt', fmtWon(row.amount)));
        li.classList.add('has-deposit');
        appendDepositCheck(li, platform, row.date, row.amount);
        sList.append(li);
      });
      block.append(sList);
      if (s.scheduleNote) block.append(el('p', 'dash-mini-note', s.scheduleNote));
    }

    if (Array.isArray(s.unapproved) && s.unapproved.length) {
      const note = el('p', 'dash-mini-note');
      note.append(el('span', 'dash-mini-tag', '미승인'), document.createTextNode(`${s.unapproved.join(' · ')} — ${s.unapprovedNote || ''}`));
      block.append(note);
    }
    return block;
  }

  /* ===================== 2. 최근 7일 일일 판매금액 ===================== */
  function buildDaily7(platform, d) {
    const q = d.daily7;
    const block = el('section', 'dash-block dash-block--daily7');
    block.append(blockHead('최근 7일 일일 판매금액', `${md(q.from)}~${md(q.to)} · 오픈~마감 영업일 기준`));

    const totalLine = el('div', 'dash-total-line');
    totalLine.append(
      el('strong', 'dash-total-value', fmtWon(q.total)),
      el('span', 'dash-total-sub', `${fmtNum(q.count)}건 · ${q.metricLabel} 기준`),
      el('span', 'dash-total-est', `예상 입금 약 ${fmtWon(estDeposit(platform, q.total, d))} (입금률 ${fmtEstPct(estRateOf(platform, d))})`)
    );
    block.append(totalLine);

    /* ---- 세로 막대 그래프 ---- */
    const maxAmount = q.days.reduce((m, day) => Math.max(m, day.amount || 0), 0);
    const chart = el('div', 'dash-chart');
    chart.setAttribute('role', 'img');
    const ariaParts = q.days.map((day) => `${md(day.date)} ${fmtWon(day.amount)}`);
    const maxDay = q.days.find((day) => day.amount === maxAmount);
    chart.setAttribute('aria-label', `최근 7일 일일 판매금액 막대 그래프. ${ariaParts.join(', ')}.${maxDay ? ` 최고 ${md(maxDay.date)} ${fmtWon(maxDay.amount)}.` : ''}`);

    q.days.forEach((day) => {
      const col = el('div', 'dash-col');
      const isMax = maxAmount > 0 && day.amount === maxAmount;
      if (isMax) col.classList.add('is-max');
      if (!day.amount) col.classList.add('is-zero');

      col.append(el('span', 'dash-col-val', fmtShort(day.amount)));

      const track = el('div', 'dash-col-track');
      const bar = el('div', 'dash-col-bar');
      if (day.amount > 0) {
        const pct = maxAmount > 0 ? Math.max(6, Math.round((day.amount / maxAmount) * 1000) / 10) : 0;
        bar.style.height = `${pct}%`;
      } else {
        bar.style.height = '3px';
      }
      track.append(bar);
      col.append(track);
      col.append(el('span', 'dash-col-day', md(day.date)));
      chart.append(col);
    });
    block.append(chart);

    /* ---- 날짜별 금액 / 건수 / 매장별 요약 ---- */
    const storeShort = new Map(q.stores.map((st) => [String(st.id), st.short]));
    const storeOrder = q.stores.map((st) => String(st.id));
    const dayList = el('ul', 'dash-day-list');

    q.days.slice().reverse().forEach((day) => {
      const li = el('li', 'dash-day');
      const top = el('div', 'dash-day-top');

      const dateBox = el('span', 'dash-day-date');
      dateBox.append(document.createTextNode(mdd(day.date)));
      if (day.holiday) dateBox.append(el('span', 'dash-holiday-tag', '휴무'));
      top.append(dateBox);

      const fig = el('span', 'dash-day-fig');
      fig.append(el('strong', 'dash-day-amt', fmtWon(day.amount)), el('em', 'dash-day-count', `${fmtNum(day.count)}건`));
      top.append(fig);
      li.append(top);

      if (day.amount > 0) {
        const storesBox = el('div', 'dash-day-stores');
        storeOrder.forEach((id) => {
          const amt = Number((day.byStore || {})[id] || 0);
          if (amt <= 0) return;
          const tag = el('span', 'dash-store-tag');
          tag.append(el('i', null, storeShort.get(id) || id), el('b', null, fmtNum(amt)));
          storesBox.append(tag);
        });
        li.append(storesBox);
      }
      dayList.append(li);
    });
    block.append(dayList);

    if (q.calendarNote) block.append(el('p', 'dash-mini-note', q.calendarNote));
    return block;
  }

  /* ===================== 3. 매장별 최근 7일 주문금액 ===================== */
  function buildStore7(d, label) {
    const q = d.daily7;
    const block = el('section', 'dash-block dash-block--stores7');
    block.append(blockHead('매장별 최근 7일 주문금액', `영업일 기준 · ${q.metricLabel}`));

    const list = el('ul', 'dash-store-list');
    q.stores.forEach((st) => {
      const li = el('li', 'dash-store');
      const main = el('div', 'dash-store-main');
      main.append(el('span', 'dash-store-name', st.name), el('span', 'dash-store-count', `${fmtNum(st.count)}건`));

      const side = el('div', 'dash-store-side');
      side.append(el('strong', 'dash-store-amount', fmtWon(st.amount)));
      if (st.altAmount != null) {
        side.append(el('span', 'dash-store-alt', `달력일 기준 ${fmtWon(st.altAmount)} · ${fmtNum(st.altCount)}건`));
      }
      li.append(main, side);
      list.append(li);
    });
    block.append(list);

    block.append(el('p', 'dash-mini-note',
      `영업일 기준 합계 ${fmtWon(q.total)} · ${fmtNum(q.count)}건 / 화면(달력일) ${fmtWon(q.calendarTotal.amount)} · ${fmtNum(q.calendarTotal.count)}건`));
    return block;
  }

  /* ===================== 4. 최근 14일 입금 완료 ===================== */
  function buildRecentPaid(platform, d) {
    const r = d.recentPaid;
    const block = el('section', 'dash-block dash-block--recent');
    block.append(blockHead('최근 14일 입금 완료', `${md(r.from)}~${md(r.to)} · 입금일 기준`));

    const totalLine = el('div', 'dash-total-line');
    totalLine.append(
      el('strong', 'dash-total-value', fmtWon(r.total)),
      el('span', 'dash-total-sub', `주문금액 ${fmtWon(r.orderTotal)}`)
    );
    block.append(totalLine);

    if (platform === 'baemin') {
      const list = el('ul', 'dash-rows dash-rows--compact');
      r.items.slice().sort((a, b) => b.date.localeCompare(a.date)).forEach((item) => {
        const li = el('li', 'dash-row dash-row--compact');
        const main = el('div', 'dash-row-main');
        main.append(el('span', 'dash-row-title', mdw(item.date)), el('span', 'dash-row-sub', `정산기간 ${item.period}`));
        li.append(main, el('strong', 'dash-row-amt', fmtWon(item.amount)));
        list.append(li);
      });
      block.append(list);
    } else {
      const foldList = el('div', 'dash-folds');
      r.stores.forEach((store) => {
        const det = el('details', 'dash-fold');
        det.open = true;
        const sum = el('summary', 'dash-fold-sum');
        const title = el('span', 'dash-fold-title');
        title.append(document.createTextNode(store.name), el('em', null, `${store.items.length}건`));
        sum.append(title, el('strong', 'dash-fold-amt', fmtWon(store.total)));
        det.append(sum);

        const sub = el('p', 'dash-fold-sub', `주문금액 ${fmtWon(store.orderTotal)}`);
        det.append(sub);

        const list = el('ul', 'dash-rows dash-rows--compact');
        store.items.slice().sort((a, b) => b.date.localeCompare(a.date)).forEach((item) => {
          const li = el('li', 'dash-row dash-row--compact');
          const main = el('div', 'dash-row-main');
          main.append(
            el('span', 'dash-row-title', mdw(item.date)),
            el('span', 'dash-row-sub', item.adjust ? '매출 없는 조정·환급' : `매출 ${fmtWon(item.order)}`)
          );
          li.append(main, el('strong', 'dash-row-amt', fmtWon(item.amount)));
          list.append(li);
        });
        det.append(list);
        foldList.append(det);
      });
      block.append(foldList);
    }

    return block;
  }

  /* ===================== 5. 고객 리뷰 하위 탭 ===================== */
  const REVIEW_EMPTY_TEXT = '최신 리뷰를 불러오는 중이거나 아직 동기화 전이에요. 곧 업데이트됩니다.';
  const REVIEW_PAGE_SIZE = 20;
  const TAB_STATE = { baemin: 'settle', coupang: 'settle' };
  const REVIEW_FILTER = { baemin: 'all', coupang: 'all' };
  const REVIEW_LIMIT = { baemin: REVIEW_PAGE_SIZE, coupang: REVIEW_PAGE_SIZE };

  function pickFirst(obj, keys) {
    if (!obj) return undefined;
    for (let i = 0; i < keys.length; i++) {
      const v = obj[keys[i]];
      if (v !== undefined && v !== null && v !== '') return v;
    }
    return undefined;
  }

  /* d.reviews 는 배열이거나 { updatedAt, stores: [...], items: [...] } 형태를 모두 허용 */
  function normalizeReviewsRaw(raw) {
    if (Array.isArray(raw)) return { items: raw, stores: [], updatedAt: '' };
    if (raw && typeof raw === 'object') {
      const items = Array.isArray(raw.items) ? raw.items : (Array.isArray(raw.reviews) ? raw.reviews : null);
      const stores = Array.isArray(raw.stores) ? raw.stores : [];
      return { items, stores, updatedAt: raw.updatedAt || raw.updated_at || '' };
    }
    return null;
  }

  function storeNameOfStore(store) {
    if (!store) return '';
    if (typeof store === 'string') return store;
    return String(pickFirst(store, ['name', 'storeName', 'store_name', 'shopName', 'title']) || '');
  }

  function reviewStoreName(item) {
    return String(pickFirst(item, ['storeName', 'store_name', 'store', 'shopName', 'shop_name']) || '');
  }

  function reviewRating(item) {
    const n = Number(pickFirst(item, ['rating', 'score', 'stars', 'star', 'grade']));
    if (!Number.isFinite(n)) return 0;
    return Math.max(0, Math.min(5, n));
  }

  function reviewAuthor(item) {
    return String(pickFirst(item, ['author', 'reviewer', 'nickname', 'writer', 'userName', 'user_name', 'customer']) || '고객');
  }

  function reviewDateRaw(item) {
    return String(pickFirst(item, ['date', 'createdAt', 'created_at', 'writtenAt', 'written_at', 'orderDate']) || '');
  }

  function fmtReviewDate(value) {
    if (!value) return '';
    const raw = String(value).trim();
    const m = /^([0-9]{4})[-./]([0-9]{1,2})[-./]([0-9]{1,2})/.exec(raw);
    if (m) return `${m[1]}-${String(m[2]).padStart(2, '0')}-${String(m[3]).padStart(2, '0')}`;
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return raw;
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function reviewMenu(item) {
    const v = pickFirst(item, ['menu', 'orderMenu', 'order_menu', 'orderItems', 'order_items', 'menus', 'items']);
    if (Array.isArray(v)) {
      return v.map((x) => {
        if (typeof x === 'string') return x;
        if (x && typeof x === 'object') {
          const name = pickFirst(x, ['name', 'menu', 'title', 'menuName', 'menu_name']) || '';
          const qty = pickFirst(x, ['quantity', 'qty', 'count']);
          return qty ? `${name} ${qty}` : name;
        }
        return '';
      }).filter(Boolean).join(', ');
    }
    return v ? String(v) : '';
  }

  function reviewBody(item) {
    const v = pickFirst(item, ['body', 'content', 'text', 'review', 'reviewText', 'review_text', 'message']);
    return v ? String(v) : '';
  }

  function reviewPhotoCount(item) {
    const arr = pickFirst(item, ['photos', 'images', 'photoUrls', 'photo_urls']);
    if (Array.isArray(arr) && arr.length > 0) return arr.length;
    const n = Number(pickFirst(item, ['photoCount', 'photo_count', 'imageCount', 'image_count', 'photosCount', 'photos_count']));
    if (Number.isFinite(n) && n > 0) return Math.floor(n);
    // 사진 개수 없이 불리언만 있는 리뷰(v2.13.1) — true / 'true' / 1 / '1' 이면 사진 있음(1)
    const flag = pickFirst(item, ['hasPhoto', 'has_photo']);
    if (flag === true || flag === 1 || flag === 'true' || flag === '1') return 1;
    return 0;
  }

  // 배열 길이나 숫자 개수 없이 hasPhoto 불리언만으로 사진 여부를 알려 주는 리뷰인지
  function reviewPhotoIsFlagOnly(item) {
    const arr = pickFirst(item, ['photos', 'images', 'photoUrls', 'photo_urls']);
    if (Array.isArray(arr) && arr.length > 0) return false;
    const n = Number(pickFirst(item, ['photoCount', 'photo_count', 'imageCount', 'image_count', 'photosCount', 'photos_count']));
    if (Number.isFinite(n) && n > 0) return false;
    return reviewPhotoCount(item) > 0;
  }

  function reviewReply(item) {
    const r = pickFirst(item, ['reply', 'ownerReply', 'owner_reply', 'answer', 'ownerComment', 'owner_comment', 'replyText', 'reply_text']);
    if (!r) return null;
    if (typeof r === 'string') {
      return { text: r, date: fmtReviewDate(pickFirst(item, ['replyDate', 'reply_date', 'answeredAt', 'answered_at']) || '') };
    }
    if (typeof r === 'object') {
      const text = pickFirst(r, ['text', 'body', 'content', 'comment', 'reply', 'message']);
      if (!text) return null;
      return {
        text: String(text),
        date: fmtReviewDate(pickFirst(r, ['date', 'createdAt', 'created_at', 'answeredAt', 'answered_at']) || '')
      };
    }
    return null;
  }

  function buildReviewCard(item) {
    const rating = reviewRating(item);
    const filled = Math.max(0, Math.min(5, Math.round(rating)));
    const card = el('li', 'dash-review-card');

    const top = el('div', 'dash-review-top');
    const stars = el('span', 'dash-review-stars', '★'.repeat(filled) + '☆'.repeat(5 - filled));
    stars.setAttribute('aria-label', `별점 ${rating}점 (5점 만점)`);
    top.append(stars, el('strong', 'dash-review-rating', rating.toFixed(1)));
    card.append(top);

    const meta = el('div', 'dash-review-meta');
    const storeName = reviewStoreName(item);
    if (storeName) meta.append(el('span', 'dash-review-store', storeName));
    meta.append(el('span', 'dash-review-author', reviewAuthor(item)));
    const dateText = fmtReviewDate(reviewDateRaw(item));
    if (dateText) meta.append(el('span', 'dash-review-date', dateText));
    card.append(meta);

    const menu = reviewMenu(item);
    if (menu) card.append(el('p', 'dash-review-menu', `주문 ${menu}`));

    const body = reviewBody(item);
    card.append(el('p', 'dash-review-body' + (body ? '' : ' is-empty'), body || '리뷰 내용 없이 별점만 남겼어요.'));

    const photos = reviewPhotoCount(item);
    if (photos > 0) {
      const photoLabel = reviewPhotoIsFlagOnly(item) ? '📷 사진 있음' : `📷 사진 ${photos}장`;
      card.append(el('p', 'dash-review-photos', photoLabel));
    }

    const reply = reviewReply(item);
    const replyBox = el('div', 'dash-review-reply' + (reply ? ' is-done' : ' is-pending'));
    const rhead = el('div', 'dash-review-reply-head');
    rhead.append(el('span', 'dash-review-reply-label', '사장님 답글'));
    rhead.append(el('span', 'dash-review-reply-badge' + (reply ? ' done' : ' pending'), reply ? '답글 완료' : '미답변'));
    if (reply && reply.date) rhead.append(el('span', 'dash-review-reply-date', reply.date));
    replyBox.append(rhead);
    replyBox.append(el('p', 'dash-review-reply-text' + (reply ? '' : ' is-empty'), reply ? reply.text : '아직 사장님 답글이 등록되지 않았어요.'));
    card.append(replyBox);
    return card;
  }

  function buildReviews(platform, d) {
    const block = el('section', 'dash-block dash-block--reviews');
    block.append(blockHead('고객 리뷰', ''));

    const raw = normalizeReviewsRaw(d.reviews);
    if (!raw || !Array.isArray(raw.items)) {
      const empty = el('div', 'dash-review-empty');
      empty.setAttribute('role', 'status');
      empty.append(el('span', 'dash-review-empty-ic', '💬'), el('p', 'dash-review-empty-text', REVIEW_EMPTY_TEXT));
      block.append(empty);
      return block;
    }

    const items = raw.items.filter((it) => it && typeof it === 'object');
    const storeNames = [];
    raw.stores.forEach((s) => {
      const n = storeNameOfStore(s);
      if (n && !storeNames.includes(n)) storeNames.push(n);
    });
    items.forEach((it) => {
      const n = reviewStoreName(it);
      if (n && !storeNames.includes(n)) storeNames.push(n);
    });

    if (REVIEW_FILTER[platform] !== 'all' && !storeNames.includes(REVIEW_FILTER[platform])) {
      REVIEW_FILTER[platform] = 'all';
    }
    const activeStore = REVIEW_FILTER[platform];
    const filtered = activeStore === 'all' ? items : items.filter((it) => reviewStoreName(it) === activeStore);

    if (raw.updatedAt) {
      const up = el('p', 'dash-updated dash-review-updated');
      up.append(el('span', 'dash-live-dot'), document.createTextNode(`리뷰 업데이트 ${raw.updatedAt} 기준`));
      block.append(up);
    }

    if (storeNames.length) {
      const filters = el('div', 'dash-review-filters');
      filters.setAttribute('role', 'tablist');
      filters.setAttribute('aria-label', '매장별 리뷰 필터');
      const addChip = (key, label, count) => {
        const btn = el('button', 'dash-review-chip' + (activeStore === key ? ' active' : ''), `${label} ${fmtNum(count)}`);
        btn.type = 'button';
        btn.setAttribute('role', 'tab');
        btn.setAttribute('aria-selected', String(activeStore === key));
        btn.addEventListener('click', () => {
          if (REVIEW_FILTER[platform] === key) return;
          REVIEW_FILTER[platform] = key;
          REVIEW_LIMIT[platform] = REVIEW_PAGE_SIZE;
          render(platform);
        });
        filters.append(btn);
      };
      addChip('all', '전체', items.length);
      storeNames.forEach((name) => {
        addChip(name, name, items.filter((it) => reviewStoreName(it) === name).length);
      });
      block.append(filters);
    }

    if (!filtered.length) {
      const empty = el('div', 'dash-review-empty');
      empty.setAttribute('role', 'status');
      empty.append(el('span', 'dash-review-empty-ic', '💬'), el('p', 'dash-review-empty-text', '아직 등록된 리뷰가 없어요.'));
      block.append(empty);
      return block;
    }

    const rated = filtered.filter((it) => reviewRating(it) > 0);
    const avg = rated.length ? (rated.reduce((sum, it) => sum + reviewRating(it), 0) / rated.length) : 0;
    const answered = filtered.filter((it) => Boolean(reviewReply(it))).length;
    const pending = filtered.length - answered;
    const summary = el('div', 'dash-review-summary');
    summary.append(
      el('span', 'dash-review-summary-item', `총 ${fmtNum(filtered.length)}건`),
      el('span', 'dash-review-summary-item', `평균 ★ ${avg.toFixed(1)}`),
      el('span', 'dash-review-summary-item is-done', `답글 완료 ${fmtNum(answered)}`),
      el('span', 'dash-review-summary-item is-pending', `미답변 ${fmtNum(pending)}`)
    );
    block.append(summary);

    const limit = Math.max(REVIEW_PAGE_SIZE, REVIEW_LIMIT[platform] || REVIEW_PAGE_SIZE);
    const shown = filtered.slice(0, limit);
    const list = el('ul', 'dash-review-list');
    shown.forEach((item) => list.append(buildReviewCard(item)));
    block.append(list);

    if (filtered.length > shown.length) {
      const more = el('button', 'dash-review-more', `리뷰 더 보기 (${fmtNum(filtered.length - shown.length)}건 남음)`);
      more.type = 'button';
      more.addEventListener('click', () => {
        REVIEW_LIMIT[platform] = limit + REVIEW_PAGE_SIZE;
        render(platform);
      });
      block.append(more);
    }
    return block;
  }

  function buildDashTabs(platform) {
    const tabs = el('div', 'dash-tabs');
    tabs.setAttribute('role', 'tablist');
    tabs.setAttribute('aria-label', platform === 'baemin' ? '배민 대시보드 하위 메뉴' : '쿠팡 대시보드 하위 메뉴');
    const active = TAB_STATE[platform] || 'settle';
    [['settle', '정산·매출'], ['reviews', '리뷰']].forEach(([key, label]) => {
      const btn = el('button', 'dash-tab' + (active === key ? ' active' : ''), label);
      btn.type = 'button';
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', String(active === key));
      btn.addEventListener('click', () => {
        if (TAB_STATE[platform] === key) return;
        TAB_STATE[platform] = key;
        render(platform);
      });
      tabs.append(btn);
    });
    return tabs;
  }

  /* ===================== 카드 전체 렌더 ===================== */
  function render(platform) {
    if (!DATA) return;
    const d = DATA[platform];
    if (!d) return;
    const root = document.getElementById(platform === 'baemin' ? 'baeminDashCard' : 'coupangDashCard');
    if (!root) return;

    root.textContent = '';

    const head = el('div', 'dash-head');
    const title = el('h2', 'dash-title');
    title.append(el('span', 'dash-emoji', '📊'), document.createTextNode(` ${d.title}`));
    head.append(title, el('span', 'dash-tag', '실시간'));

    const sub = el('p', 'dash-sub', d.subtitle);

    const updated = el('p', 'dash-updated');
    updated.append(el('span', 'dash-live-dot'), document.createTextNode(`업데이트 ${DATA.updatedAt} 기준`));

    root.append(head, sub, updated);
    root.append(buildDashTabs(platform));

    if ((TAB_STATE[platform] || 'settle') === 'reviews') {
      root.append(buildReviews(platform, d));
      return;
    }

    root.append(buildScheduled(platform, d));
    root.append(buildDaily7(platform, d));
    root.append(buildStore7(d, platform));
    root.append(buildRecentPaid(platform, d));

    const estFoot = el('div', 'dash-foot');
    if (Array.isArray(d.footnotes)) d.footnotes.forEach((text) => estFoot.append(el('p', null, text)));
    estFoot.append(el('p', 'dash-est-note', estFootnoteText()));
    root.append(estFoot);
  }


  /* ===================== 6. 통합 대시보드 (배민 + 쿠팡, 매출·정산 탭) ===================== */
  const COMBINED_ROOT_ID = 'combinedDashCard';
  let COMBINED_LABEL = '매출·정산';
  // v2.19.0 🗓️ 매출 달력 — 관리자 RPC get_sales_calendar_as 가 돌려준 최근 62일 sales_daily
  let CAL = null; // { today:'YYYY-MM-DD', days:[{date, baeminAmount, baeminOrders, coupangAmount, coupangOrders, totalAmount, totalOrders}] }
  const CAL_STATE = { ym: null, selected: null };

  function mdRange(q) {
    return `${md(q.from)}~${md(q.to)}`;
  }

  function pctOf(part, total) {
    if (!total) return 0;
    return Math.round((part / total) * 1000) / 10;
  }

  function fmtPct(v) {
    return `${Number(v || 0).toFixed(1).replace(/\.0$/, '')}%`;
  }

  function combineDailyDays(bq, cq) {
    const map = new Map();
    (Array.isArray(bq.days) ? bq.days : []).forEach((d) => {
      if (!d || !d.date) return;
      map.set(d.date, { date: d.date, baeminDay: d, coupangDay: null });
    });
    (Array.isArray(cq.days) ? cq.days : []).forEach((d) => {
      if (!d || !d.date) return;
      if (!map.has(d.date)) map.set(d.date, { date: d.date, baeminDay: null, coupangDay: null });
      map.get(d.date).coupangDay = d;
    });
    return Array.from(map.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((row) => {
        const bd = row.baeminDay;
        const cd = row.coupangDay;
        const bAmt = Number(bd && bd.amount) || 0;
        const cAmt = Number(cd && cd.amount) || 0;
        const bCnt = Number(bd && bd.count) || 0;
        const cCnt = Number(cd && cd.count) || 0;
        return {
          date: row.date,
          baemin: { amount: bAmt, count: bCnt, byStore: (bd && bd.byStore) || {} },
          coupang: { amount: cAmt, count: cCnt, byStore: (cd && cd.byStore) || {} },
          total: bAmt + cAmt,
          count: bCnt + cCnt,
          holiday: Boolean((bd && bd.holiday) || (cd && cd.holiday))
        };
      });
  }

  function storeTagList(byStore, storeOrder, storeShort) {
    const box = el('div', 'dash-day-stores');
    let any = false;
    storeOrder.forEach((id) => {
      const amt = Number((byStore || {})[id] || 0);
      if (amt <= 0) return;
      any = true;
      const tag = el('span', 'dash-store-tag');
      tag.append(el('i', null, storeShort.get(id) || id), el('b', null, fmtNum(amt)));
      box.append(tag);
    });
    if (!any) box.append(el('span', 'dash-cd-nostore', '주문 없음'));
    return box;
  }

  function buildCombinedSummary(b, c) {
    const bq = b.daily7;
    const cq = c.daily7;
    const bSched = Number((b.scheduled && b.scheduled.total) || 0);
    const cSched = Number((c.scheduled && c.scheduled.total) || 0);
    const schedTotal = bSched + cSched;

    const b7 = Number(bq.total) || 0;
    const c7 = Number(cq.total) || 0;
    const total7 = b7 + c7;
    const count7 = (Number(bq.count) || 0) + (Number(cq.count) || 0);

    const bPaid = Number((b.recentPaid && b.recentPaid.total) || 0);
    const cPaid = Number((c.recentPaid && c.recentPaid.total) || 0);
    const paid14 = bPaid + cPaid;
    const paidRange = (b.recentPaid && c.recentPaid && b.recentPaid.from === c.recentPaid.from && b.recentPaid.to === c.recentPaid.to)
      ? mdRange(b.recentPaid)
      : '플랫폼별 기간 참고';

    const block = el('section', 'dash-block dash-block--combined-summary');
    block.append(blockHead('통합 요약', '배민 + 쿠팡이츠'));

    const grid = el('div', 'dash-cd-grid');

    const card = (label, value, sub, mod) => {
      const box = el('div', 'dash-cd-card' + (mod ? ` ${mod}` : ''));
      box.append(el('span', 'dash-cd-label', label), el('strong', 'dash-cd-value', value));
      if (sub) box.append(el('span', 'dash-cd-sub', sub));
      return box;
    };

    const cSchedRows = (c.scheduled && Array.isArray(c.scheduled.payoutSchedule)) ? c.scheduled.payoutSchedule : [];
    const cDatesText = cSchedRows.length ? ` · 쿠팡 입금일 ${cSchedRows.map((r) => md(r.date)).join(' · ')}` : '';
    grid.append(card(
      '통합 입금 예정',
      fmtWon(schedTotal),
      `배민 ${fmtWon(bSched)} · 쿠팡 ${fmtWon(cSched)}${cDatesText}`,
      'is-scheduled'
    ));
    const est7 = estCombinedRange(b7, c7);
    const weekCard = card(
      '통합 최근 7일 판매금액',
      fmtWon(total7),
      `${fmtNum(count7)}건 · ${mdRange(bq)} · 오픈~마감 영업일 기준`,
      'is-week'
    );
    weekCard.append(el('span', 'dash-cd-sub dash-cd-est', est7.total > 0 ? `예상 입금 합계 약 ${fmtWon(est7.total)}` : '예상 입금 0원'));
    const estParts7 = [];
    if (b7 > 0) estParts7.push(`배민 약 ${fmtWon(est7.b)}`);
    if (c7 > 0) estParts7.push(`쿠팡 약 ${fmtWon(est7.c)}`);
    if (estParts7.length) weekCard.append(el('span', 'dash-cd-sub', estParts7.join(' · ')));
    grid.append(weekCard);
    grid.append(card(
      '통합 최근 14일 입금 완료',
      fmtWon(paid14),
      `${paidRange} · 입금일 기준`,
      'is-paid'
    ));

    /* 배민 vs 쿠팡 비중 */
    const share = el('div', 'dash-cd-card dash-cd-card--share');
    share.append(el('span', 'dash-cd-label', '최근 7일 판매금액 비중'));
    const bPct = pctOf(b7, total7);
    const cPct = total7 > 0 ? Math.round((100 - bPct) * 10) / 10 : 0;
    const bar = el('div', 'dash-cd-share-bar');
    bar.setAttribute('role', 'img');
    bar.setAttribute('aria-label', `배민 ${fmtPct(bPct)}, 쿠팡이츠 ${fmtPct(cPct)}`);
    if (total7 > 0) {
      const segB = el('span', 'dash-cd-share-seg is-baemin');
      segB.style.width = `${bPct}%`;
      const segC = el('span', 'dash-cd-share-seg is-coupang');
      segC.style.width = `${cPct}%`;
      bar.append(segB, segC);
    } else {
      bar.append(el('span', 'dash-cd-share-empty', '판매금액 없음'));
    }
    share.append(bar);
    const legend = el('div', 'dash-cd-share-legend');
    const legItem = (cls, name, pct, amt) => {
      const item = el('span', 'dash-cd-share-item');
      item.append(el('i', `dash-cd-dot is-${cls}`), el('b', null, name), el('em', null, fmtPct(pct)), el('span', null, fmtWon(amt)));
      return item;
    };
    legend.append(legItem('baemin', '배민', bPct, b7), legItem('coupang', '쿠팡이츠', cPct, c7));
    share.append(legend);
    share.classList.add('dash-cd-card--wide');
    grid.append(share);

    block.append(grid);
    return block;
  }

  function buildCombinedChart(days, bq, cq) {
    const block = el('section', 'dash-block dash-block--combined-chart');
    block.append(blockHead('통합 최근 7일 일별 판매금액', `${mdRange(bq)} · 배민 + 쿠팡 합계`));
    const total7 = days.reduce((sum, d) => sum + d.total, 0);
    const count7 = days.reduce((sum, d) => sum + d.count, 0);

    const b7sum = days.reduce((sum, x) => sum + x.baemin.amount, 0);
    const c7sum = days.reduce((sum, x) => sum + x.coupang.amount, 0);
    const est7 = estCombinedRange(b7sum, c7sum);
    const totalLine = el('div', 'dash-total-line');
    totalLine.append(
      el('strong', 'dash-total-value', fmtWon(total7)),
      el('span', 'dash-total-sub', `${fmtNum(count7)}건 · 영업일 기준`),
      el('span', 'dash-total-est', est7.total > 0 ? `예상 입금 합계 약 ${fmtWon(est7.total)}` : '예상 입금 0원')
    );
    block.append(totalLine);

    const maxAmount = days.reduce((m, day) => Math.max(m, day.total), 0);
    const chart = el('div', 'dash-chart dash-cd-chart');
    chart.setAttribute('role', 'img');
    chart.setAttribute('aria-label', `최근 7일 통합 판매금액 막대 그래프. ${days.map((d) => `${md(d.date)} ${fmtWon(d.total)}`).join(', ')}`);

    days.forEach((day) => {
      const col = el('div', 'dash-col');
      if (maxAmount > 0 && day.total === maxAmount) col.classList.add('is-max');
      if (!day.total) col.classList.add('is-zero');
      col.append(el('span', 'dash-col-val', fmtShort(day.total)));

      const track = el('div', 'dash-col-track dash-cd-track');
      const stack = el('div', 'dash-cd-stack');
      if (day.total > 0 && maxAmount > 0) {
        const totalPct = Math.max(4, Math.round((day.total / maxAmount) * 1000) / 10);
        const bShare = day.total > 0 ? (day.baemin.amount / day.total) : 0;
        const bPct = Math.round(totalPct * bShare * 10) / 10;
        const cPct = Math.round((totalPct - bPct) * 10) / 10;
        if (day.baemin.amount > 0) {
          const segB = el('span', 'dash-cd-seg is-baemin');
          segB.style.flexBasis = `${Math.max(2, bPct)}%`;
          stack.append(segB);
        }
        if (day.coupang.amount > 0) {
          const segC = el('span', 'dash-cd-seg is-coupang');
          segC.style.flexBasis = `${Math.max(2, cPct)}%`;
          stack.append(segC);
        }
        if (!stack.childNodes.length) {
          stack.append(el('span', 'dash-cd-seg is-baemin'));
        }
      } else {
        stack.append(el('span', 'dash-cd-zero'));
      }
      track.append(stack);
      col.append(track);
      const dayLabel = el('span', 'dash-col-day', md(day.date));
      if (day.holiday) dayLabel.classList.add('is-holiday');
      col.append(dayLabel);
      chart.append(col);
    });
    block.append(chart);

    const legend = el('div', 'dash-cd-legend');
    legend.append(el('span', 'dash-cd-legend-item', '아래 민트 = 배민 · 위 파랑 = 쿠팡이츠'));
    block.append(legend);
    return block;
  }

  function buildCombinedDays(b, c, days) {
    const bq = b.daily7;
    const cq = c.daily7;
    const block = el('section', 'dash-block dash-block--combined-days');
    block.append(blockHead('날짜별 상세 내역', '최신순 · 눌러서 매장별 내역 보기'));

    const bStores = Array.isArray(bq.stores) ? bq.stores : [];
    const cStores = Array.isArray(cq.stores) ? cq.stores : [];
    const bOrder = bStores.map((st) => String(st.id));
    const cOrder = cStores.map((st) => String(st.id));
    const bShort = new Map(bStores.map((st) => [String(st.id), st.short || st.name || st.id]));
    const cShort = new Map(cStores.map((st) => [String(st.id), st.short || st.name || st.id]));

    const list = el('div', 'dash-cd-days');
    days.slice().reverse().forEach((day) => {
      const det = el('details', 'dash-cd-day');
      if (day.holiday) det.classList.add('is-holiday');
      const sum = el('summary', 'dash-cd-day-sum');

      const top = el('div', 'dash-cd-sum-top');
      const dateBox = el('span', 'dash-day-date');
      dateBox.append(document.createTextNode(mdd(day.date)));
      if (day.holiday) dateBox.append(el('span', 'dash-holiday-tag', '휴무'));
      const totalFig = el('span', 'dash-cd-sum-fig');
      totalFig.append(el('strong', 'dash-day-amt', fmtWon(day.total)), el('em', 'dash-day-count', `${fmtNum(day.count)}건`));
      top.append(dateBox, totalFig);
      sum.append(top);

      const split = el('div', 'dash-cd-sum-split');
      const pill = (cls, name, amount) => {
        const p = el('span', `dash-cd-pill is-${cls}`);
        p.append(el('i', null, name), el('b', null, fmtWon(amount)));
        return p;
      };
      split.append(pill('baemin', '배민', day.baemin.amount), pill('coupang', '쿠팡이츠', day.coupang.amount));
      sum.append(split);
      sum.append(el('div', 'dash-cd-sum-est', estDayText(day.baemin.amount, day.coupang.amount)));
      det.append(sum);

      const detail = el('div', 'dash-cd-day-detail');
      const platBox = (cls, title, storeOrder, storeShort, dayPart) => {
        const box = el('div', `dash-cd-plat is-${cls}`);
        const head = el('div', 'dash-cd-plat-head');
        head.append(
          el('i', `dash-cd-dot is-${cls}`),
          el('b', null, title),
          el('span', 'dash-cd-plat-amt', fmtWon(dayPart.amount)),
          el('em', null, `${fmtNum(dayPart.count)}건`),
          el('em', 'dash-cd-plat-est', estShortText(cls, dayPart.amount))
        );
        box.append(head);
        box.append(storeTagList(dayPart.byStore, storeOrder, storeShort));
        return box;
      };
      detail.append(
        platBox('baemin', '배민', bOrder, bShort, day.baemin),
        platBox('coupang', '쿠팡이츠', cOrder, cShort, day.coupang)
      );
      det.append(detail);
      list.append(det);
    });
    block.append(list);

    block.append(el('p', 'dash-mini-note', '매장별 내역은 그날 그 매장의 판매금액이에요. 건수는 플랫폼별 일별 합계만 제공돼요.'));
    return block;
  }

  /* 플랫폼 공통 입금 예정일 목록 (배민 계정 합산 일정 + 쿠팡이츠 날짜별 정산 일정) */
  function buildCombinedPayoutSchedule(b, c) {
    const bItems = (b.scheduled && Array.isArray(b.scheduled.items)) ? b.scheduled.items : [];
    const cSched = (c.scheduled && Array.isArray(c.scheduled.payoutSchedule) && c.scheduled.payoutSchedule.length) ? c.scheduled : null;
    const cRows = cSched ? cSched.payoutSchedule : [];
    if (!bItems.length && !cRows.length) return null;

    const cNames = new Map();
    (Array.isArray(c.scheduled && c.scheduled.items) ? c.scheduled.items : []).forEach((it) => {
      if (it && it.id) cNames.set(String(it.id), it.name || String(it.id));
    });
    if (!cNames.size && c.daily7 && Array.isArray(c.daily7.stores)) {
      c.daily7.stores.forEach((st) => { if (st && st.id) cNames.set(String(st.id), st.name || st.short || String(st.id)); });
    }

    const entries = [];
    bItems.forEach((it) => {
      if (!it || !it.date) return;
      entries.push({
        date: it.date,
        platform: 'baemin',
        amount: it.amount,
        status: it.status || '',
        sub: `배민(계정 합산)${it.period ? ` · 정산기간 ${it.period}` : ''}`
      });
    });
    cRows.forEach((row) => {
      if (!row || !row.date) return;
      const parts = [];
      const byStore = row.byStore || {};
      Object.keys(byStore).forEach((id) => {
        const amt = Number(byStore[id] || 0);
        if (amt > 0) parts.push(`${cNames.get(String(id)) || id} ${fmtWon(amt)}`);
      });
      entries.push({
        date: row.date,
        platform: 'coupang',
        amount: row.amount,
        status: row.date === cSched.nextPayoutDate ? '다음 입금' : '',
        sub: `쿠팡이츠${parts.length ? ` · ${parts.join(' · ')}` : ''}`
      });
    });
    entries.sort((x, y) => String(x.date).localeCompare(String(y.date)));

    const block = el('section', 'dash-block dash-block--combined-schedule');
    block.append(blockHead('입금 예정일', '배민 · 쿠팡이츠'));

    const list = el('ul', 'dash-rows');
    entries.forEach((entry) => {
      const li = el('li', 'dash-row');
      const main = el('div', 'dash-row-main');
      const title = el('span', 'dash-row-title');
      title.append(el('i', `dash-cd-dot is-${entry.platform}`), el('span', 'dash-row-date', mdw(entry.date)));
      if (entry.status) {
        const badge = el('span', 'dash-status', entry.status);
        if (entry.status === '입금예정' || entry.status === '다음 입금') badge.classList.add('is-pending');
        title.append(badge);
      }
      main.append(title, el('span', 'dash-row-sub', entry.sub));
      li.append(main, el('strong', 'dash-row-amt', fmtWon(entry.amount)));
      li.classList.add('has-deposit');
      appendDepositCheck(li, entry.platform, entry.date, entry.amount);
      list.append(li);
    });
    block.append(list);

    if (cSched && cSched.scheduleNote) block.append(el('p', 'dash-mini-note', cSched.scheduleNote));
    return block;
  }

  /* ===================== 7. v2.19.0 🗓️ 매출 달력 =====================
     · 데이터: Supabase sales_daily (영업일 10:00 경계 하루 1행) — 관리자 RPC get_sales_calendar_as 최근 62일
     · 월 이동(◀ ▶ · 오늘) · 칸에는 그날 합계(배민+쿠팡) 만원 단위 축약 + 배민/쿠팡 비중 막대
     · 칸을 누르면 "배민 N건 ○○원 · 쿠팡 N건 ○○원" 요약 · 오늘 표시 · 기록 없는 날은 비움 */
  const CAL_WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

  function fmtCalShort(v) {
    const n = Number(v || 0);
    if (n <= 0) return '0';
    if (n >= 100000000) return `${(Math.round(n / 10000000) / 10).toString().replace(/\.0$/, '')}억`;
    if (n >= 1000000) return `${Math.round(n / 10000).toLocaleString('ko-KR')}만`;
    return `${(Math.round(n / 1000) / 10).toString().replace(/\.0$/, '')}만`;
  }

  function calAddYm(ym, delta) {
    const parts = String(ym || '').split('-').map(Number);
    const idx = parts[0] * 12 + (parts[1] - 1) + delta;
    const y = Math.floor(idx / 12);
    const m = (idx % 12) + 1;
    return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}`;
  }

  function calDayMap() {
    const map = new Map();
    if (CAL) CAL.days.forEach((d) => map.set(d.date, d));
    return map;
  }

  function refreshSalesCalendarBlock() {
    const cur = document.getElementById('salesCalendarBlock');
    if (!cur || !CAL) return;
    cur.replaceWith(buildSalesCalendar());
  }

  function setSalesCalendar(payload) {
    if (!payload || payload.ok !== true || !Array.isArray(payload.days)) {
      CAL = null;
      CAL_STATE.ym = null;
      CAL_STATE.selected = null;
    } else {
      const days = payload.days.map((d) => {
        const date = String((d && d.date) || '');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
        const ba = Math.max(0, Number(d.baemin_amount) || 0);
        const bo = Math.max(0, Number(d.baemin_orders) || 0);
        const ca = Math.max(0, Number(d.coupang_amount) || 0);
        const co = Math.max(0, Number(d.coupang_orders) || 0);
        return { date, baeminAmount: ba, baeminOrders: bo, coupangAmount: ca, coupangOrders: co, totalAmount: ba + ca, totalOrders: bo + co };
      }).filter(Boolean).sort((a, b) => a.date.localeCompare(b.date));
      const today = /^\d{4}-\d{2}-\d{2}$/.test(String(payload.today || '')) ? String(payload.today) : kstTodayYmd();
      CAL = { today, days };
      const map = calDayMap();
      if (!CAL_STATE.ym || CAL_STATE.ym > today.slice(0, 7)) CAL_STATE.ym = today.slice(0, 7);
      const minYm = days.length ? days[0].date.slice(0, 7) : null;
      if (minYm && CAL_STATE.ym < minYm) CAL_STATE.ym = minYm;
      if (!CAL_STATE.selected || !map.has(CAL_STATE.selected)) {
        if (map.has(today)) CAL_STATE.selected = today;
        else {
          const inMonth = days.filter((d) => d.date.startsWith(CAL_STATE.ym + '-'));
          const pool = inMonth.length ? inMonth : days;
          CAL_STATE.selected = pool.length ? pool[pool.length - 1].date : null;
        }
      }
    }
    if (DATA) renderCombined();
    return CAL !== null;
  }

  function buildSalesCalendar() {
    const map = calDayMap();
    const today = CAL.today;
    const maxYm = today.slice(0, 7);
    const minYm = CAL.days.length ? CAL.days[0].date.slice(0, 7) : null;
    let ym = CAL_STATE.ym || maxYm;
    if (ym > maxYm) ym = maxYm;
    if (minYm && ym < minYm) ym = minYm;
    CAL_STATE.ym = ym;

    const parts = ym.split('-').map(Number);
    const yy = parts[0];
    const mm = parts[1];

    const block = el('section', 'dash-block dash-block--calendar');
    block.id = 'salesCalendarBlock';
    block.append(blockHead('매출 달력', '오픈~마감 영업일 기준 · 배민 + 쿠팡 합계 누적'));

    // 월 이동 헤더
    const nav = el('div', 'sales-cal-nav');
    const prev = el('button', 'sales-cal-nav-btn');
    prev.type = 'button';
    prev.id = 'salesCalPrev';
    prev.setAttribute('aria-label', '이전 달');
    prev.textContent = '◀';
    prev.disabled = Boolean(minYm && ym <= minYm);
    prev.addEventListener('click', () => {
      if (prev.disabled) return;
      CAL_STATE.ym = calAddYm(ym, -1);
      refreshSalesCalendarBlock();
    });
    const label = el('strong', 'sales-cal-month');
    label.id = 'salesCalLabel';
    label.textContent = `${yy}년 ${mm}월`;
    const next = el('button', 'sales-cal-nav-btn');
    next.type = 'button';
    next.id = 'salesCalNext';
    next.setAttribute('aria-label', '다음 달');
    next.textContent = '▶';
    next.disabled = ym >= maxYm;
    next.addEventListener('click', () => {
      if (next.disabled) return;
      CAL_STATE.ym = calAddYm(ym, 1);
      refreshSalesCalendarBlock();
    });
    const todayBtn = el('button', 'sales-cal-today-btn', '오늘');
    todayBtn.type = 'button';
    todayBtn.id = 'salesCalTodayBtn';
    todayBtn.hidden = ym === maxYm;
    todayBtn.addEventListener('click', () => {
      CAL_STATE.ym = maxYm;
      CAL_STATE.selected = today;
      refreshSalesCalendarBlock();
    });
    nav.append(prev, label, next, todayBtn);
    block.append(nav);

    // 이 달 합계 (기록이 있는 날만)
    const monthPrefix = `${ym}-`;
    let mTotal = 0;
    let mOrders = 0;
    let mDays = 0;
    let mBaemin = 0;
    let mCoupang = 0;
    CAL.days.forEach((d) => {
      if (!d.date.startsWith(monthPrefix)) return;
      mTotal += d.totalAmount;
      mOrders += d.totalOrders;
      mDays += 1;
      mBaemin += d.baeminAmount;
      mCoupang += d.coupangAmount;
    });
    const sum = el('div', 'sales-cal-sum');
    sum.id = 'salesCalMonthSum';
    if (mDays) {
      const mEst = estCombinedRange(mBaemin, mCoupang);
      sum.append(document.createTextNode('이 달 합계 '), el('strong', null, fmtWon(mTotal)), el('span', null, ` · ${fmtNum(mOrders)}건 · ${mDays}일`));
      sum.append(el('span', 'sales-cal-est', mEst.total > 0 ? ` · 예상 입금 약 ${fmtWon(mEst.total)}` : ' · 예상 입금 0원'));
    } else {
      sum.append(document.createTextNode('이 달은 기록된 매출이 없어요'));
    }
    block.append(sum);

    // 요일 헤더 + 날짜 칸
    const grid = el('div', 'sales-cal-grid');
    grid.setAttribute('role', 'grid');
    grid.setAttribute('aria-label', `${yy}년 ${mm}월 매출 달력`);
    CAL_WEEKDAYS.forEach((w, i) => {
      const h = el('span', 'sales-cal-wd' + (i === 0 ? ' is-sun' : i === 6 ? ' is-sat' : ''), w);
      h.setAttribute('role', 'columnheader');
      grid.append(h);
    });

    const firstWd = new Date(Date.UTC(yy, mm - 1, 1)).getUTCDay();
    const lastDay = new Date(Date.UTC(yy, mm, 0)).getUTCDate();
    for (let i = 0; i < firstWd; i++) {
      const blank = el('span', 'sales-cal-cell is-blank');
      blank.setAttribute('aria-hidden', 'true');
      grid.append(blank);
    }
    for (let day = 1; day <= lastDay; day++) {
      const dateStr = `${ym}-${String(day).padStart(2, '0')}`;
      const rec = map.get(dateStr);
      const wd = new Date(Date.UTC(yy, mm - 1, day)).getUTCDay();
      const hol = getKrHoliday(dateStr); // v2.29.0 📅 공휴일·대체공휴일
      const cls = ['sales-cal-cell', rec ? 'has-data' : 'no-data'];
      if (hol) cls.push('is-holiday');
      if (dateStr === today) cls.push('is-today');
      if (dateStr === CAL_STATE.selected) cls.push('is-selected');
      if (dateStr > today) cls.push('is-future');
      const cell = el(rec ? 'button' : 'div', cls.join(' '));
      if (hol) {
        cell.dataset.salesHoliday = hol.name;
        cell.title = `${mm}월 ${day}일 · ${hol.label}`;
      }
      if (rec) {
        cell.type = 'button';
        cell.dataset.date = dateStr;
        cell.setAttribute('aria-pressed', dateStr === CAL_STATE.selected ? 'true' : 'false');
        cell.setAttribute('aria-label', `${mm}월 ${day}일 ${CAL_WEEKDAYS[wd]}요일 ${fmtWon(rec.totalAmount)} ${fmtNum(rec.totalOrders)}건${hol ? ` · ${hol.label}` : ''}`);
        cell.addEventListener('click', () => {
          CAL_STATE.selected = dateStr;
          refreshSalesCalendarBlock();
        });
      } else {
        cell.setAttribute('aria-disabled', 'true');
      }
      cell.append(el('span', 'sales-cal-day', String(day)));
      if (hol) cell.append(el('span', 'sales-cal-holiday-tag' + (hol.kind === 'substitute' ? ' is-sub' : ''), hol.short));
      if (rec) {
        cell.append(el('span', 'sales-cal-amt' + (rec.totalAmount <= 0 ? ' is-zero' : ''), fmtCalShort(rec.totalAmount)));
        const bar = el('span', 'sales-cal-bar');
        bar.setAttribute('aria-hidden', 'true');
        if (rec.totalAmount > 0) {
          const bw = Math.max(4, Math.round((rec.baeminAmount / rec.totalAmount) * 100));
          const sb = el('i', 'is-baemin');
          sb.style.width = `${bw}%`;
          bar.append(sb);
          if (rec.coupangAmount > 0) {
            const sc = el('i', 'is-coupang');
            sc.style.width = `${Math.max(0, 100 - bw)}%`;
            bar.append(sc);
          }
        } else {
          bar.classList.add('is-empty');
        }
        cell.append(bar);
      }
      grid.append(cell);
    }
    block.append(grid);

    // 선택한 날짜 요약
    const detail = el('div', 'sales-cal-detail');
    detail.id = 'salesCalDetail';
    const sel = CAL_STATE.selected;
    if (!sel) {
      detail.append(el('p', 'sales-cal-hint', '날짜를 누르면 그날 매출이 여기에 보여요.'));
    } else {
      const sp = ymdParts(sel) || { y: yy, m: mm, d: 0 };
      const wd = new Date(Date.UTC(sp.y, sp.m - 1, sp.d)).getUTCDay();
      const head = el('div', 'sales-cal-detail-head');
      head.append(el('strong', null, `${sp.m}월 ${sp.d}일 (${CAL_WEEKDAYS[wd]})`));
      const selHol = getKrHoliday(sel); // v2.29.0 📅 공휴일 배지
      if (selHol) {
        const hb = el('span', 'sales-cal-holiday-badge' + (selHol.kind === 'substitute' ? ' is-sub' : ''), `🔴 ${selHol.label}`);
        hb.dataset.salesHoliday = selHol.name;
        hb.title = selHol.label;
        head.append(hb);
      }
      detail.append(head);
      const rec = map.get(sel);
      if (rec) {
        const bEst = estDeposit('baemin', rec.baeminAmount);
        const cEst = estDeposit('coupang', rec.coupangAmount);
        const dayEst = bEst + cEst;
        const platDetail = (label, orders, amount, est) => `${label} ${fmtNum(orders)}건 ${fmtWon(amount)}${amount > 0 ? `(예상 ~${fmtWon(est)})` : ''}`;
        const line = el('p', 'sales-cal-detail-line');
        line.id = 'salesCalDetailLine';
        line.textContent = `${platDetail('배민', rec.baeminOrders, rec.baeminAmount, bEst)} · ${platDetail('쿠팡', rec.coupangOrders, rec.coupangAmount, cEst)}`;
        detail.append(line);
        const tot = el('p', 'sales-cal-detail-total');
        tot.append(document.createTextNode('합계 '), el('strong', null, `${fmtNum(rec.totalOrders)}건 ${fmtWon(rec.totalAmount)}`));
        tot.append(el('span', 'sales-cal-detail-est', dayEst > 0 ? ` · 예상 입금 약 ${fmtWon(dayEst)}` : ' · 예상 입금 0원'));
        detail.append(tot);
      } else {
        detail.append(el('p', 'sales-cal-hint', '이 날은 기록된 매출이 없어요.'));
      }
    }
    block.append(detail);
    block.append(el('p', 'dash-mini-note', '날짜 경계는 매일 오전 10시예요. 다음날 오전 10시 이전(심야·연장) 주문은 전날 영업일에 합산하고, 칸 금액은 배민+쿠팡 합계(참고용)예요.'));
    block.append(el('p', 'dash-mini-note dash-est-note', estFootnoteText()));
    return block;
  }

  function renderCombined() {
    const root = document.getElementById(COMBINED_ROOT_ID);
    if (!root) return;
    root.textContent = '';
    if (!DATA) return;
    const b = DATA.baemin;
    const c = DATA.coupang;
    if (!b || !c || !b.daily7 || !c.daily7) {
      renderNotice(root, NO_DATA_NOTICE);
      return;
    }

    const head = el('div', 'dash-head');
    const title = el('h2', 'dash-title');
    title.append(el('span', 'dash-emoji', '📊'), document.createTextNode(` ${COMBINED_LABEL} 통합 대시보드`));
    head.append(title, el('span', 'dash-tag', '통합'));
    const sub = el('p', 'dash-sub', '배민 + 쿠팡이츠의 최근 7일 판매금액과 정산 예정 금액을 한 번에 확인하세요.');
    const updated = el('p', 'dash-updated');
    updated.append(el('span', 'dash-live-dot'), document.createTextNode(`업데이트 ${DATA.updatedAt} 기준`));
    root.append(head, sub, updated);

    // v2.17.0 다음 입금 D-day 배지 (배민 + 쿠팡이츠 통합)
    const nInfo = nextPayoutInfo(DATA);
    if (nInfo) root.append(payoutBadgeEl(nInfo, { combined: true, long: true }));

    const days = combineDailyDays(b.daily7, c.daily7);
    root.append(buildCombinedSummary(b, c));
    const schedBlock = buildCombinedPayoutSchedule(b, c);
    if (schedBlock) root.append(schedBlock);
    root.append(buildCombinedChart(days, b.daily7, c.daily7));
    root.append(buildCombinedDays(b, c, days));
    if (CAL) root.append(buildSalesCalendar());

    const foot = el('div', 'dash-foot');
    [
      '배민은 즉시할인을 뺀 고객 결제금액, 쿠팡이츠는 할인 전 매출액(주문취소 제외) 기준이라 두 금액을 합산한 값은 참고용이에요.',
      '쿠팡이츠 미승인 매장 2곳은 매출 관리에 표시되지 않아 최근 7일 판매금액·정산에 빠져 있어요.',
      '쿠팡이츠 입금 예정일은 사장님 포털 매출 관리의 주문별 “기본 정산 예정 금액(날짜)” 기준이에요. 매출일 D+4 영업일(주말·공휴일 제외)이며, 그날 출금 가능 금액으로 바뀌어 직접 출금하면 계좌로 입금돼요.',
      '최근 7일 판매금액은 오픈~마감 영업일 기준이고, 휴무일은 0원으로 표시돼요. 자세한 정산·리뷰는 배민·쿠팡 탭에서 볼 수 있어요.'
    ].forEach((text) => foot.append(el('p', null, text)));
    foot.append(el('p', 'dash-est-note', estFootnoteText()));
    root.append(foot);
  }

  /* ===================== 메인 화면: 좌 배민 / 우 쿠팡 최근 7일 판매 그래프 =====================
     · app.js 가 관리자 로그인 시에만 #mainSalesPanel 을 보여 주고,
       비회원·일반·VIP 에게는 패널 자체를 숨김 + clearData 로 내용을 비웁니다.
     · 데이터 소스: get_dashboard_snapshot payload 의 baemin / coupang 각각
         daily7.days[{date, amount, count, holiday}]  (또는 daily_7d.daily[{date, amount, count}])
     · 전일 대비: 마지막 판매일(amount>0)과 그 직전의 비휴무 영업일을 비교합니다. */
  const MAIN_CARD_IDS = { baemin: 'mainSalesBaemin', coupang: 'mainSalesCoupang' };
  const MAIN_PLATFORM_LABEL = { baemin: '배민', coupang: '쿠팡이츠' };

  function localTodayStr() {
    const n = new Date();
    return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
  }

  function extractDailyDays(d) {
    const out = [];
    const push = (arr) => {
      if (!Array.isArray(arr)) return;
      arr.forEach((x) => {
        if (!x || !x.date) return;
        out.push({
          date: String(x.date),
          amount: Number(x.amount) || 0,
          count: Number(x.count) || 0,
          holiday: Boolean(x.holiday)
        });
      });
    };
    if (d && d.daily7) push(d.daily7.days);
    if (!out.length && d && d.daily_7d) push(d.daily_7d.daily);
    if (!out.length && d && Array.isArray(d.days)) push(d.days);
    out.sort((a, b) => a.date.localeCompare(b.date));
    return out;
  }

  function analyzeDailyDays(days) {
    if (!days.length) return null;
    let latestIdx = -1;
    for (let i = days.length - 1; i >= 0; i--) {
      if (days[i].amount > 0) { latestIdx = i; break; }
    }
    if (latestIdx < 0) latestIdx = days.length - 1; // 전부 0원이면 마지막 날 기준
    const latest = days[latestIdx];
    const trailing = days.slice(latestIdx + 1);
    let prevIdx = -1;
    for (let i = latestIdx - 1; i >= 0; i--) {
      if (!days[i].holiday) { prevIdx = i; break; }
    }
    const prev = prevIdx >= 0 ? days[prevIdx] : null;
    const skipped = prevIdx >= 0 && prevIdx < latestIdx - 1
      ? days.slice(prevIdx + 1, latestIdx).filter((x) => x.holiday)
      : [];
    const delta = prev ? latest.amount - prev.amount : null;
    const pct = (prev && prev.amount > 0 && delta != null) ? (delta / prev.amount) * 100 : null;
    return { latestIdx, latest, prevIdx, prev, skipped, trailing, delta, pct };
  }

  function mainEmptyBox(message) {
    const box = el('div', 'ms-empty');
    box.setAttribute('role', 'status');
    box.append(el('span', 'ms-empty-ic', '📊'), el('p', 'ms-empty-text', message));
    return box;
  }

  function renderMainPlaceholder(message) {
    const updated = document.getElementById('mainSalesUpdated');
    if (updated) updated.textContent = '기준 시각: —';
    Object.keys(MAIN_CARD_IDS).forEach((key) => {
      const root = document.getElementById(MAIN_CARD_IDS[key]);
      if (!root) return;
      root.textContent = '';
      root.append(mainEmptyBox(message || LOADING_NOTICE));
    });
  }

  function mainDeltaInfo(a) {
    if (!a || !a.prev || a.delta == null) {
      return { cls: 'none', text: '비교할 전 영업일이 없어요', arrow: '' };
    }
    const d = a.delta;
    if (d === 0) return { cls: 'flat', text: '0원 (변동 없음)', arrow: '–' };
    const sign = d > 0 ? '+' : '-';
    const pctPart = a.pct != null ? ` (${sign}${Math.abs(a.pct).toFixed(1)}%)` : ' (전일 0원)';
    return {
      cls: d > 0 ? 'up' : 'down',
      arrow: d > 0 ? '▲' : '▼',
      text: `${sign}${fmtNum(Math.abs(d))}원${pctPart}`
    };
  }

  function renderMainCard(key, d) {
    const root = document.getElementById(MAIN_CARD_IDS[key]);
    if (!root) return;
    root.textContent = '';
    const days = extractDailyDays(d);
    const a = analyzeDailyDays(days);
    if (!a) {
      root.append(mainEmptyBox('아직 표시할 일일 판매 데이터가 없어요.'));
      return;
    }

    // 상단: 배지 + 최근 판매일
    const top = el('div', 'ms-top');
    top.append(el('span', 'ms-badge', MAIN_PLATFORM_LABEL[key]));
    const latestNote = el('span', 'ms-date');
    latestNote.textContent = `최근 판매일 ${mdw(a.latest.date)}`;
    top.append(latestNote);

    // 대표 금액 + 건수
    const hero = el('div', 'ms-hero');
    hero.append(el('strong', 'ms-amount', fmtWon(a.latest.amount)));
    hero.append(el('span', 'ms-count', `${fmtNum(a.latest.count)}건`));

    // 전일 대비 배지 + 비교 기준
    const info = mainDeltaInfo(a);
    const deltaRow = el('div', 'ms-delta-row');
    const badge = el('span', `ms-delta ms-delta--${info.cls}`);
    if (info.arrow) badge.append(el('span', 'ms-delta-arrow', info.arrow));
    badge.append(el('span', 'ms-delta-text', info.text));
    deltaRow.append(badge);
    if (a.prev) {
      const isYesterday = a.prevIdx === a.latestIdx - 1;
      let basis = isYesterday ? `전일(${md(a.prev.date)}) 대비` : `직전 영업일(${md(a.prev.date)}) 대비`;
      if (a.skipped.length) basis += ` · ${a.skipped.map((x) => md(x.date)).join(', ')} 휴무 제외`;
      deltaRow.append(el('span', 'ms-basis', basis));
    }
    const trailingNote = el('p', 'ms-trailing');
    if (a.trailing.length) {
      const today = localTodayStr();
      const parts = a.trailing.map((x) => {
        if (x.date === today) return x.holiday ? `오늘(${md(x.date)})은 휴무예요` : `오늘(${md(x.date)})은 아직 판매 전이에요`;
        return x.holiday ? `${md(x.date)} 휴무` : `${md(x.date)} 판매 전`;
      });
      trailingNote.textContent = parts.join(' · ');
    } else {
      trailingNote.hidden = true;
    }

    // 최근 7일 막대 그래프
    const maxAmount = days.reduce((m, x) => Math.max(m, x.amount), 0);
    const chart = el('div', 'ms-chart');
    chart.setAttribute('role', 'img');
    const ariaParts = days.map((x) => `${mdw(x.date)} ${x.holiday ? '휴무 ' : ''}${fmtWon(x.amount)} ${fmtNum(x.count)}건`);
    chart.setAttribute('aria-label', `${MAIN_PLATFORM_LABEL[key]} 최근 ${days.length}일 판매 막대 그래프. ${ariaParts.join(', ')}.`);
    days.forEach((x, i) => {
      const col = el('div', 'ms-col');
      if (x.amount <= 0) col.classList.add('is-zero');
      if (x.holiday) col.classList.add('is-holiday');
      if (i === a.latestIdx) col.classList.add('is-latest');
      col.title = `${mdw(x.date)} · ${fmtWon(x.amount)} · ${fmtNum(x.count)}건${x.holiday ? ' (휴무)' : ''}`;
      col.append(el('span', 'ms-col-val', fmtShort(x.amount)));
      const track = el('div', 'ms-col-track');
      const bar = el('div', 'ms-col-bar');
      if (x.amount > 0 && maxAmount > 0) {
        const pct = Math.max(6, Math.round((x.amount / maxAmount) * 1000) / 10);
        bar.style.height = `${pct}%`;
      } else {
        bar.style.height = '3px';
      }
      track.append(bar);
      col.append(track);
      const dayLabel = el('span', 'ms-col-day', md(x.date));
      col.append(dayLabel);
      chart.append(col);
    });

    // 최근 7일 합계
    const totalAmount = days.reduce((s, x) => s + x.amount, 0);
    const totalCount = days.reduce((s, x) => s + x.count, 0);
    const foot = el('div', 'ms-foot');
    foot.append(
      el('span', 'ms-foot-label', `최근 ${days.length}일 합계`),
      el('strong', 'ms-foot-val', `${fmtWon(totalAmount)} · ${fmtNum(totalCount)}건`),
      el('span', 'ms-foot-est', `예상 입금 약 ${fmtWon(estDeposit(key, totalAmount, d))} · 입금률 ${fmtEstPct(estRateOf(key, d))}`)
    );

    root.append(top, hero, deltaRow);
    if (!trailingNote.hidden) root.append(trailingNote);
    root.append(chart, foot);
  }

  function renderMainSales() {
    const updated = document.getElementById('mainSalesUpdated');
    updateMainEstNote();
    if (!DATA) {
      renderMainPlaceholder(LOADING_NOTICE);
      renderMainSummary();
      return;
    }
    if (updated) {
      const stamp = DATA.updatedAt || DATA.updated_at || '';
      updated.textContent = `기준 시각: ${stamp || '—'}`;
    }
    renderMainCard('baemin', DATA.baemin);
    renderMainCard('coupang', DATA.coupang);
    renderMainSummary();
  }

  /* v2.16.0 접힘 상태일 때 보여 줄 한 줄 요약 — "배민 96,000원(6건) · 쿠팡 36,800원(2건)" */
  function mainLatestLine(key) {
    if (!DATA) return '';
    const days = extractDailyDays(DATA[key]);
    const a = analyzeDailyDays(days);
    if (!a) return '';
    const amt = Number(a.latest.amount) || 0;
    const estPart = amt > 0 ? ` · 예상 약 ${fmtWon(estDeposit(key, amt, DATA[key]))}` : '';
    return `${MAIN_PLATFORM_LABEL[key]} ${fmtWon(amt)}(${fmtNum(a.latest.count)}건${estPart})`;
  }
  function mainLatestEstimateTotal() {
    let total = 0;
    Object.keys(MAIN_CARD_IDS).forEach((key) => {
      if (!DATA || !DATA[key]) return;
      const a = analyzeDailyDays(extractDailyDays(DATA[key]));
      const amt = a ? (Number(a.latest.amount) || 0) : 0;
      if (amt > 0) total += estDeposit(key, amt, DATA[key]);
    });
    return total;
  }
  function renderMainSummary() {
    const box = document.getElementById('mainSalesSummary');
    if (!box) return;
    const parts = [mainLatestLine('baemin'), mainLatestLine('coupang')].filter(Boolean);
    if (parts.length) parts.push(`예상 입금 합계 약 ${fmtWon(mainLatestEstimateTotal())}`);
    box.textContent = parts.length ? parts.join(' · ') : '매출 데이터 없음';
  }
  function updateMainEstNote() {
    const note = document.getElementById('mainSalesEstNote');
    if (!note) return;
    if (!DATA) {
      note.hidden = true;
      note.textContent = '';
      return;
    }
    note.hidden = false;
    note.textContent = estFootnoteText();
  }

  /* ===================== 안내 문구 (데이터 없음 / 초기화 전) ===================== */
  function renderNotice(root, message) {
    root.textContent = '';
    const box = el('div', 'dash-notice');
    box.setAttribute('role', 'status');
    box.append(el('span', 'dash-notice-icon', '🔒'), el('p', 'dash-notice-text', message));
    root.append(box);
  }

  function showNotice(message) {
    const text = message || LOADING_NOTICE;
    PLATFORMS.forEach(({ rootId }) => {
      const root = document.getElementById(rootId);
      if (root) renderNotice(root, text);
    });
    const combinedRoot = document.getElementById(COMBINED_ROOT_ID);
    if (combinedRoot) renderNotice(combinedRoot, text);
    renderMainPlaceholder(text);
  }

  function showSetupNotice() { showNotice(SETUP_NOTICE); }
  function showExpiredNotice() { showNotice(EXPIRED_NOTICE); }

  function clearData() {
    DATA = null;
    CAL = null;
    CAL_STATE.ym = null;
    CAL_STATE.selected = null;
    showNotice(LOADING_NOTICE);
  }

  function setData(data) {
    if (!data || typeof data !== 'object' || !data.baemin || !data.coupang) {
      clearData();
      return false;
    }
    DATA = data;
    DEPOSIT_CHECKS = loadDepositChecks(); // v2.23.0 스냅샷이 갱신돼도 기기별 입금 확인 유지
    PLATFORMS.forEach(({ key }) => render(key));
    renderCombined();
    renderMainSales();
    // v2.17.0 홈 다음 입금 배지 (app.js 가 #homePayoutRow 를 그림)
    try { if (typeof window.__BT_RENDER_HOME_PAYOUT__ === 'function') window.__BT_RENDER_HOME_PAYOUT__(); } catch (e) { /* 무시 */ }
    return true;
  }

  /* ===================== v2.17.0 📅 정산 입금 D-day 배지 =====================
     · 데이터 소스: get_dashboard_snapshot 의 baemin.scheduled / coupang.scheduled
       - 배민: items[{date, amount, status, period}] — 날짜별 합산
       - 쿠팡이츠: payoutSchedule[{date, amount, byStore}] 우선, 없으면 items[].nextPayoutDate / nextPayoutDate
     · 오늘(Asia/Seoul) 기준 date >= 오늘인 가장 이른 입금일을 골라 D-day 와 금액을 계산합니다. */
  function kstTodayYmd() {
    try {
      return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    } catch (e) {
      const n = new Date(Date.now() + 9 * 3600000);
      return `${n.getUTCFullYear()}-${String(n.getUTCMonth() + 1).padStart(2, '0')}-${String(n.getUTCDate()).padStart(2, '0')}`;
    }
  }
  function ymdParts(s) {
    const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return null;
    return { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) };
  }
  function ddayFromToday(dateStr) {
    const p = ymdParts(dateStr);
    const t = ymdParts(kstTodayYmd());
    if (!p || !t) return null;
    return Math.round((Date.UTC(p.y, p.m - 1, p.d) - Date.UTC(t.y, t.m - 1, t.d)) / 86400000);
  }
  function payoutDateMap(platform, d) {
    const map = new Map();
    const add = (date, amount) => {
      if (!ymdParts(date)) return;
      const amt = Number(amount) || 0;
      if (amt <= 0) return;
      map.set(date, (map.get(date) || 0) + amt);
    };
    const s = (d && d.scheduled) || {};
    if (platform === 'coupang') {
      if (Array.isArray(s.payoutSchedule) && s.payoutSchedule.length) {
        s.payoutSchedule.forEach((row) => { if (row) add(row.date, row.amount); });
      } else if (Array.isArray(s.items) && s.items.length) {
        s.items.forEach((it) => { if (it && it.nextPayoutDate) add(it.nextPayoutDate, it.amount); });
      }
      if (!map.size && s.nextPayoutDate) add(s.nextPayoutDate, s.total);
    } else {
      (Array.isArray(s.items) ? s.items : []).forEach((it) => { if (it && it.date) add(it.date, it.amount); });
      if (!map.size && s.nextPayoutDate) add(s.nextPayoutDate, s.total);
    }
    return map;
  }
  function payoutInfoFor(platform, d) {
    if (!d) return null;
    const map = payoutDateMap(platform, d);
    const dates = Array.from(map.keys()).sort();
    for (let i = 0; i < dates.length; i++) {
      const dd = ddayFromToday(dates[i]);
      if (dd != null && dd >= 0) {
        return {
          platform: platform,
          label: platform === 'coupang' ? '쿠팡이츠' : '배민',
          date: dates[i],
          dday: dd,
          amount: Number(map.get(dates[i])) || 0
        };
      }
    }
    return null;
  }
  function nextPayoutInfo(data) {
    const src = data || DATA;
    if (!src) return null;
    const parts = [];
    const b = payoutInfoFor('baemin', src.baemin);
    const c = payoutInfoFor('coupang', src.coupang);
    if (b) parts.push(b);
    if (c) parts.push(c);
    if (!parts.length) return null;
    const minDate = parts.map((x) => x.date).sort()[0];
    const onDate = parts.filter((x) => x.date === minDate);
    return {
      date: minDate,
      dday: onDate[0].dday,
      amount: onDate.reduce((sum, x) => sum + (Number(x.amount) || 0), 0),
      platforms: onDate.map((x) => x.platform),
      parts: parts
    };
  }
  function payoutDdayText(dday) {
    return dday === 0 ? 'D-0' : `D-${dday}`;
  }
  function payoutShortMd(dateStr) {
    const p = ymdParts(dateStr);
    return p ? `${p.m}/${p.d}` : String(dateStr || '');
  }
  function payoutBadgeEl(info, opts) {
    const o = opts || {};
    const box = el('div', 'payout-badge' + (o.combined ? ' payout-badge--combined' : ''));
    box.dataset.payoutDday = String(info.dday);
    box.dataset.payoutDate = info.date;
    box.append(el('span', 'payout-badge-ic', '📅'));
    const main = el('span', 'payout-badge-main');
    main.append(document.createTextNode('다음 입금 '));
    main.append(el('strong', 'payout-badge-dday', payoutDdayText(info.dday)));
    main.append(document.createTextNode(' · '));
    main.append(el('strong', 'payout-badge-amt', fmtWon(info.amount)));
    box.append(main);
    const parts = (opts.combined ? info.parts : [info]) || [];
    if (parts.length) {
      const detail = el('span', 'payout-badge-detail');
      detail.textContent = parts.map((p) => `${p.label} ${payoutShortMd(p.date)} ${fmtWon(p.amount)} (${payoutDdayText(p.dday)})`).join(' · ');
      box.append(detail);
      /* v2.23.0 🏦 다음 입금 D-day 입금 확인 체크 + 메모 */
      const checks = el('div', 'payout-badge-checks');
      parts.forEach((p) => appendDepositCheck(checks, p.platform, p.date, p.amount));
      if (checks.childNodes.length) box.append(checks);
    }
    return box;
  }

  function setCombinedLabel(label) {
    const next = String(label || '').trim() || '매출·정산';
    if (next === COMBINED_LABEL) return;
    COMBINED_LABEL = next;
    if (DATA) renderCombined();
  }

  window.BOSS_DASHBOARD = {
    version: '2.33.5',
    setupNotice: SETUP_NOTICE,
    loadingNotice: LOADING_NOTICE,
    expiredNotice: EXPIRED_NOTICE,
    noDataNotice: NO_DATA_NOTICE,
    errorNotice: ERROR_NOTICE,
    setData,
    clearData,
    showNotice,
    showSetupNotice,
    showExpiredNotice,
    setCombinedLabel,
    hasData: () => Boolean(DATA),
    // v2.17.0 다음 입금 D-day
    nextPayoutInfo,
    payoutInfoFor,
    payoutDdayText,
    payoutShortMd,
    kstTodayYmd,
    ddayFromToday,
    // v2.19.0 🗓️ 매출 달력
    setSalesCalendar,
    hasSalesCalendar: () => Boolean(CAL),
    // v2.21.0 💰 매출 예상 입금액
    estRateOf,
    estDeposit,
    fmtEstPct,
    estRates: () => ({
      baemin: { rate: estRateOf('baemin'), pct: fmtEstPct(estRateOf('baemin')), default: EST_RATE_DEFAULT.baemin },
      coupang: { rate: estRateOf('coupang'), pct: fmtEstPct(estRateOf('coupang')), default: EST_RATE_DEFAULT.coupang }
    }),
    // v2.23.0 🏦 입금 완료 체크 · 메모
    depositKey,
    depositState,
    depositChecks: () => Object.assign({}, DEPOSIT_CHECKS),
    reloadDepositChecks: () => { DEPOSIT_CHECKS = loadDepositChecks(); return Object.assign({}, DEPOSIT_CHECKS); }
  };
  window.__BOSS_TALK_DASH__ = { version: '2.33.5', hasData: () => Boolean(DATA), activeTabs: () => Object.assign({}, TAB_STATE), mainSummary: () => (document.getElementById('mainSalesSummary') || {}).textContent || '', calendar: () => ({ hasData: Boolean(CAL), days: CAL ? CAL.days.length : 0, today: CAL ? CAL.today : null, ym: CAL_STATE.ym, selected: CAL_STATE.selected }), holiday: (d) => getKrHoliday(d), est: () => ({ baemin: { rate: estRateOf('baemin'), pct: fmtEstPct(estRateOf('baemin')) }, coupang: { rate: estRateOf('coupang'), pct: fmtEstPct(estRateOf('coupang')) } }) };

  /* 시작 상태: 데이터 로드 전 — 로딩 안내 문구 */
  clearData();
})();
