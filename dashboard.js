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

  let DATA = null;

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

    const hero = el('div', 'dash-hero');
    hero.append(
      el('span', 'dash-hero-label', '합계'),
      el('strong', 'dash-hero-value', fmtWon(s.total))
    );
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
      list.append(li);
    });
    block.append(list);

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
      el('span', 'dash-total-sub', `${fmtNum(q.count)}건 · ${q.metricLabel} 기준`)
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
    root.append(buildScheduled(platform, d));
    root.append(buildDaily7(platform, d));
    root.append(buildStore7(d, platform));
    root.append(buildRecentPaid(platform, d));

    if (Array.isArray(d.footnotes) && d.footnotes.length) {
      const foot = el('div', 'dash-foot');
      d.footnotes.forEach((text) => foot.append(el('p', null, text)));
      root.append(foot);
    }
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
  }

  function showSetupNotice() { showNotice(SETUP_NOTICE); }
  function showExpiredNotice() { showNotice(EXPIRED_NOTICE); }

  function clearData() {
    DATA = null;
    showNotice(LOADING_NOTICE);
  }

  function setData(data) {
    if (!data || typeof data !== 'object' || !data.baemin || !data.coupang) {
      clearData();
      return false;
    }
    DATA = data;
    PLATFORMS.forEach(({ key }) => render(key));
    return true;
  }

  window.BOSS_DASHBOARD = {
    version: '2.1.0',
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
    hasData: () => Boolean(DATA)
  };
  window.__BOSS_TALK_DASH__ = { version: '2.1.0', hasData: () => Boolean(DATA) };

  /* 시작 상태: 데이터 로드 전 — 로딩 안내 문구 */
  clearData();
})();
