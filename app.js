/* =========================================================
   김경영 요리연구소 · 사장님 톡 — app.js
   · Supabase 키가 비어 있으면 localStorage '미리보기 모드'
   · 키가 있으면 Supabase REST API(/rest/v1/...) + Storage 사용
   · 모든 사용자 입력은 textContent 로만 화면에 표시 (XSS 방지)
   · 비밀번호는 랜덤 솔트 + SHA-256 해시로만 저장 (평문 저장/전송 없음)
   ========================================================= */
(() => {
  'use strict';

  /* ===================== 오류 수집(디버그용) ===================== */
  const runtimeErrors = [];
  window.addEventListener('error', (event) => {
    runtimeErrors.push(String((event && (event.message || event.error)) || 'script error'));
  });
  window.addEventListener('unhandledrejection', (event) => {
    runtimeErrors.push(String((event && event.reason) || 'unhandled rejection'));
  });

  /* ===================== 설정 / 상수 ===================== */
  const CFG = Object.assign(
    { SUPABASE_URL: '', SUPABASE_ANON_KEY: '', DEMO_MODE_WHEN_EMPTY: true },
    window.BOSS_TALK_CONFIG || {}
  );
  const SUPABASE_URL = String(CFG.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const SUPABASE_KEY = String(CFG.SUPABASE_ANON_KEY || '').trim();
  const HAS_KEYS =
    /^https?:\/\//.test(SUPABASE_URL) &&
    SUPABASE_KEY.length > 20 &&
    !/YOUR_|여기에|example/i.test(SUPABASE_URL + SUPABASE_KEY);
  const PREVIEW_MODE = !HAS_KEYS;

  const ADMIN_CFG = CFG.adminAccount || {};
  const ADMIN_ID = String(ADMIN_CFG.id || 'dldydtjq159').trim().toLowerCase();
  const ADMIN_PASSWORD_HASH = String(ADMIN_CFG.passwordHash || '').toLowerCase();
  const ADMIN_SALT = String(ADMIN_CFG.salt || '');
  const ADMIN_NICKNAME = String(ADMIN_CFG.nickname || '관리자');

  // 가입코드 (평문 없음 · 랜덤 솔트 + SHA-256 해시 비교)
  //  · Supabase 모드: 서버 DB(public.signup_config)에서 검증 (register_account RPC)
  //  · 미리보기 모드: config.js 의 signupInvite 해시로 브라우저에서 검증
  const INVITE_CFG = CFG.signupInvite || {};
  const INVITE_SALT = String(INVITE_CFG.salt || '');
  const INVITE_CODE_HASH = String(INVITE_CFG.codeHash || '').toLowerCase();
  const INVITE_CODE_ERROR = '가입코드가 맞지 않아요. 다시 확인해 주세요.';

  const UPLOAD_CFG = CFG.upload || {};
  const STORAGE_BUCKET = String(UPLOAD_CFG.bucket || 'boss-talk-files');

  const BASE_TITLE = '김경영 요리연구소 · 사장님 톡';
  // v2.16.0 새 버전 자동 알림 배너 — 이 스크립트가 실행 중인 버전과 배포된 index.html 의 버전을 비교합니다
  const APP_VERSION = '2.28.1';

  /* ===================== 게시판(카테고리) =====================
     · 고정 시스템 탭: 전체 / 원가율 계산 / 매장 ON·OFF / 배민 / 쿠팡 / 자료실 (삭제 불가)
     · 일반 게시판: public.boards (미리보기 모드에서는 localStorage)에서 읽고
       관리자 '게시판 관리' 모달에서 추가·삭제합니다.
     · boards 테이블이 아직 없으면(PGRST205) 기본 게시판으로 안전 폴백 */
  const FIXED_TABS = ['전체', '원가율 계산', '매장 ON·OFF', '배민', '쿠팡', '자료실'];
  const FIXED_TAB_DESC = {
    '전체': '모든 게시판 글 모아보기',
    '원가율 계산': '원가율 계산기 · 계산 결과 글',
    '매장 ON·OFF': '매장 영업 ON/OFF · 24시간 임시중지 (관리자)',
    '배민': '배민 정산·매출·리뷰 전용 탭',
    '쿠팡': '쿠팡이츠 정산·매출·리뷰 전용 탭',
    '자료실': '파일 자료 모음',
    '휴지통': '삭제된 글 7일 보관 · 복원 · 영구삭제 (최고 관리자 전용)'
  };
  // boards 에 넣을 수 없는 이름 (고정 탭 + 예전 통합 카테고리)
  const LOCKED_BOARD_NAMES = FIXED_TABS.concat(['배민·쿠팡']);
  // '리뷰 자동 답글' — 로그인 회원(admin·vip·member) 모두에게 탭 맨 끝에 보이는 기능 탭 (비회원은 숨김)
  //   · 구독권 유효(또는 최고 관리자) → 설정 화면 / 미구독·만료 → 오픈카톡 안내 팝업 + 잠금 카드
  //   · 비밀번호 입력칸·비밀번호 저장은 절대 없습니다 (사장님 포털 아이디만 저장)
  const REVIEW_AUTO_TAB = '리뷰 자동 답글';
  const SUB_OPEN_KAKAO_URL = 'https://open.kakao.com/o/sHKAKH3i';
  const REVIEW_TONES = ['warm', 'polite', 'brief'];
  const REVIEW_CONSENT_VERSION = '2026-12-30';
  const MAX_REVIEW_ACCOUNTS = 20;
  const REVIEW_CONN_LABEL = {
    unlinked: '미연동',
    pending: '연동 대기 · 샵인샵 확인 중',
    active: '연동 완료'
  };
  LOCKED_BOARD_NAMES.push(REVIEW_AUTO_TAB);
  // v2.14.3 휴지통 — 삭제한 글을 7일 보관·복원·영구삭제하는 최고 관리자(dldydtjq159) 전용 화면
  const TRASH_TAB = '휴지통';
  const TRASH_RETENTION_DAYS = 7;
  LOCKED_BOARD_NAMES.push(TRASH_TAB);
  // 배민·쿠팡 등 전용 탭, 매장 ON·OFF·리뷰 자동 답글·휴지통은 관리/기능 화면이라 글쓰기를 막습니다
  const FIXED_READONLY_TABS = ['배민', '쿠팡', '매장 ON·OFF', REVIEW_AUTO_TAB, TRASH_TAB];
  // 일반 게시판이지만 관리자에게는 배민+쿠팡 통합 매출·정산 대시보드 탭으로 보이는 게시판(내부 키 고정)
  const COMBINED_TAB = '매출·정산';
  const DEFAULT_BOARDS = [
    { name: '자유', description: '일상·운영 이야기', sort_order: 10, writable: true, parent_name: null, board_type: 'general', max_images: 5, allow_files: true, read_role: 'admin', write_role: 'admin', comment_role: 'admin' },
    { name: '식자재', description: '재료·시세·구매처', sort_order: 20, writable: true, parent_name: null, board_type: 'ingredient', max_images: 5, allow_files: true, read_role: 'vip', write_role: 'vip', comment_role: 'vip' },
    { name: '리뷰·CS', description: '리뷰·고객 응대', sort_order: 30, writable: true, parent_name: null, board_type: 'general', max_images: 5, allow_files: true, read_role: 'admin', write_role: 'admin', comment_role: 'admin' },
    { name: '질문', description: '궁금한 점 질문', sort_order: 40, writable: true, parent_name: null, board_type: 'general', max_images: 5, allow_files: true, read_role: 'admin', write_role: 'admin', comment_role: 'admin' },
    { name: '매출·정산', description: '매출·정산 이야기 (읽기 전용)', sort_order: 50, writable: false, parent_name: null, board_type: 'general', max_images: 5, allow_files: true, read_role: 'admin', write_role: 'admin', comment_role: 'admin' },
    { name: '레시피', description: '소스·재료 그램수 레시피', sort_order: 35, writable: true, parent_name: null, board_type: 'recipe', max_images: 5, allow_files: true, read_role: 'vip', write_role: 'vip', comment_role: 'vip' }
  ];
  /* ===================== v2.15.0 게시판 상세 설정 · 이미지 · 링크 · 등급 권한 =====================
     · 게시판마다 유형(board_type) · 최대 이미지 개수(max_images) · 파일 첨부(allow_files)
       · 읽기/글쓰기/댓글쓰기 등급(read_role/write_role/comment_role)을 정할 수 있습니다.
     · 글에는 이미지 배열(images) · 개별 권한(read_role/comment_role) · 링크(link_url/link_label)를 저장합니다.
     · 서버(RLS + RPC)와 화면 모두 같은 규칙(등급 순위 guest 0 < member 1 < vip 2 < admin 3)으로 검증합니다. */
  const BOARD_TYPES = [
    { value: 'general', label: '일반 글', icon: '📝', badge: '일반', desc: '제목·본문·이미지·링크·파일' },
    { value: 'recipe', label: '레시피 전용', icon: '🍳', badge: '레시피', desc: '재료·소스 그램수 + 배수 환산' },
    { value: 'cost', label: '원가율 계산', icon: '🧮', badge: '원가율', desc: '판매가·원가 계산 입력' },
    { value: 'files', label: '자료실 (파일 첨부)', icon: '📁', badge: '자료실', desc: '파일 첨부 강조' },
    { value: 'image', label: '이미지 갤러리', icon: '🖼️', badge: '이미지', desc: '사진 여러 장 · 목록에서 바로 미리보기' },
    { value: 'chat', label: '채팅 · 한줄 수다', icon: '💬', badge: '채팅', desc: '제목 없이 짧게 한줄로' },
    { value: 'ingredient', label: '식자재', icon: '🥬', badge: '식자재', desc: '품목·구매처·참고 가격' },
    { value: 'link', label: '링크 (바로가기)', icon: '🔗', badge: '링크', desc: 'URL 모음 + 바로가기 버튼' }
  ];
  const BOARD_TYPE_VALUES = BOARD_TYPES.map((t) => t.value);
  const BT_ROLE_LABEL = { guest: '전체(비회원)', member: '일반 회원', vip: 'VIP', admin: '관리자' };
  const BT_ROLE_SHORT = { guest: '전체', member: '일반', vip: 'VIP', admin: '관리자' };
  const BT_ROLE_RANK = { guest: 0, member: 1, vip: 2, admin: 3 };
  const BT_READ_ROLES = ['guest', 'member', 'vip', 'admin'];
  const BT_WRITE_ROLES = ['member', 'vip', 'admin'];
  const MAX_IMAGE_LIMIT = 20;
  const IMAGE_MAX_DIM = 1280;
  const IMAGE_QUALITY = 0.74;
  const IMAGE_MAX_DATAURL = 1400000;
  // v2.16.0 목록용 가벼운 썸네일(최대 480px · 품질 0.68). dataUrl(상세/라이트박스)과 분리해 저장합니다
  const THUMB_MAX_DIM = 480;
  const THUMB_QUALITY = 0.68;
  const THUMB_MAX_DATAURL = 300000;   // 서버 bt_clean_images 상한(400000자)보다 여유 있게
  const IMAGES_TOTAL_MAX = 5200000;   // 글 한 건의 images 전체(dataUrl + thumb) 합계 상한(자) — 서버 요청 크기 보호
  // v2.22.0 😊 글 이모지 리액션 · 📎 댓글 사진(최대 3장) · 🔒 비밀 댓글 · ✏️ 댓글 수정
  const REACTION_EMOJIS = ['👏', '🔥', '😂', '👍'];
  const COMMENT_IMAGE_LIMIT = 3;
  const COMMENT_IMAGES_TOTAL_MAX = 2400000;   // 댓글 사진 최대 3장 합계 상한(자)
  const LINK_LABEL_MAX = 40;
  const SITE_SETTINGS_LABEL = 'bossTalk.siteSettings.v1';

  const DEFAULT_SITE_SETTINGS = {
    hero_eyebrow: 'KIM KYUNG YOUNG FOOD LAB',
    hero_title: '김경영 요리연구소',
    hero_subtitle_accent: '사장님 톡',
    hero_subtitle_rest: '배달·자영업 소통방 & 자료실',
    hero_desc: '매출·정산, 배민, 쿠팡, 식자재, 리뷰 대응, 자료 공유까지 — 혼자 고민하지 말고 같이 이야기해요.'
  };

  function roleRankOf(role) {
    const r = String(role || 'guest').toLowerCase();
    return BT_ROLE_RANK[r] != null ? BT_ROLE_RANK[r] : 0;
  }
  function normalizeBoardType(type) {
    const t = String(type || '').toLowerCase();
    return BOARD_TYPE_VALUES.includes(t) ? t : 'general';
  }
  function boardTypeMeta(type) {
    const t = normalizeBoardType(type);
    return BOARD_TYPES.find((x) => x.value === t) || BOARD_TYPES[0];
  }
  function validRole(role, allowGuest) {
    const r = String(role || '').toLowerCase();
    if (r === 'member' || r === 'vip' || r === 'admin') return r;
    if (allowGuest && r === 'guest') return 'guest';
    return null;
  }
  // v2.14.8 이전 등급 정책과 같은 기본값 (기존 게시판 매핑 · 미리보기 기본 게시판)
  function legacyRolesForBoard(name) {
    const n = String(name || '');
    if (n === '레시피' || n === '식자재') return 'vip';
    if (n === '자료실') return 'member';
    return 'admin';
  }
  function legacyTypeForBoard(name) {
    const n = String(name || '');
    if (n === '레시피') return 'recipe';
    if (n === '식자재') return 'ingredient';
    if (n === '자료실') return 'files';
    if (n === '원가율 계산') return 'cost';
    return 'general';
  }
  function normalizeBoardRow(b) {
    const type = b && b.board_type ? normalizeBoardType(b.board_type) : legacyTypeForBoard(b && b.name);
    const legacy = legacyRolesForBoard(b && b.name);
    const maxRaw = Number(b && b.max_images);
    const maxImages = Number.isFinite(maxRaw) && maxRaw >= 1 ? Math.min(MAX_IMAGE_LIMIT, Math.round(maxRaw)) : 5;
    const hasAllow = b && b.allow_files !== undefined && b.allow_files !== null;
    return {
      name: String(b.name),
      description: String(b.description || ''),
      sort_order: Number(b.sort_order) || 100,
      writable: b.writable !== false,
      parent_name: b.parent_name ? String(b.parent_name) : null,
      created_at: b.created_at || null,
      board_type: type,
      max_images: maxImages,
      allow_files: hasAllow ? (Boolean(b.allow_files) || type === 'files') : true,
      read_role: validRole(b.read_role, true) || legacy,
      write_role: validRole(b.write_role, false) || legacy,
      comment_role: validRole(b.comment_role, false) || legacy
    };
  }

  const CATEGORY_CLASS = {
    '배민': 'cat-baemin',
    '쿠팡': 'cat-coupang',
    '자유': 'cat-free',
    '매출·정산': 'cat-money',
    '식자재': 'cat-ingredient',
    '리뷰·CS': 'cat-review',
    '질문': 'cat-question',
    '원가율 계산': 'cat-cost',
    '레시피': 'cat-recipe',
    '자료실': 'cat-resource'
  };

  /* ===================== 레시피 게시판 =====================
     · 카테고리 '레시피' 글은 posts.body 안에 사람이 읽는 일반 텍스트 + 안전 마커
         <!--RECIPE_V1:{...}-->
       를 함께 저장합니다 (기존 posts 스키마·다른 화면은 그대로).
     · 구조화 데이터: { v:1, base:'1회 기준', items:[{name, amount, unit}], memo:'...' }
     · amount 는 기준 배수(×1)의 숫자 값, unit 이 '적당량'이면 amount 는 null.
     · 마커가 없거나 깨진 글은 지금처럼 일반 글로 보여 줍니다. */
  const RECIPE_CATEGORY = '레시피';
  const RECIPE_MARKER = '<!--RECIPE_V1:';
  // v2.14.3 단위 선택 드롭다운 — g · kg · ml · L · 개 · 통 · 큰술 · 작은술 · 컵 · 봉 · 포 · 장 · 적당량 + 직접 입력
  const RECIPE_UNIT_OPTIONS = ['g', 'kg', 'ml', 'L', '개', '통', '큰술', '작은술', '컵', '봉', '포', '장', '적당량'];
  const RECIPE_CUSTOM_UNIT = '직접 입력';
  const RECIPE_UNIT_MAX = 10;
  function cleanRecipeUnit(raw, fallback) {
    const u = String(raw == null ? '' : raw).trim().slice(0, RECIPE_UNIT_MAX);
    if (!u || u === RECIPE_CUSTOM_UNIT) return fallback || 'g';
    return u;
  }
  const RECIPE_SCALES = [0.5, 1, 2, 3, 5];
  const RECIPE_DEFAULT_BASE = '1회 기준';
  const RECIPE_BODY_MAX = 5000;
  const RECIPE_MEMO_MAX = 3000;
  const RECIPE_ITEM_MAX = 40;
  const RECIPE_NAME_MAX = 30;
  // 예전 통합 카테고리('배민·쿠팡') 글은 지우지 않고 배민 게시판으로 이어서 보여줍니다.
  const LEGACY_CATEGORY_MAP = { '배민·쿠팡': '배민' };
  function normalizeCategory(category) {
    return LEGACY_CATEGORY_MAP[category] || category;
  }

  /* ===================== 공지 상단 고정 (DB 스키마 변경 없이) =====================
     · posts 테이블에 pin/notice 컬럼이 없으므로, 최고 관리자가 글쓰기에서 ‘공지로 상단 고정’을 체크하면
       제목 앞에 `[공지] ` 접두어를 붙여 저장합니다 (기존 posts 구조 그대로 · 최대 80자 안에서).
     · 목록에서는 접두어를 떼고 보여 주고, `📌 상단 고정` 배지 + 맨 위 정렬로 표시합니다.
     · 최고 관리자(dldydtjq159)가 쓴 글의 `[공지]` 접두어만 공지로 인정해 일반/VIP 회원이 제목으로 흉내 못 내게 합니다. */
  const NOTICE_PREFIX_RE = /^\s*\[공지\]\s*/;

  function parseNoticeTitle(title) {
    const raw = String(title || '');
    const m = raw.match(NOTICE_PREFIX_RE);
    if (!m) return { pinned: false, title: raw };
    const clean = raw.slice(m[0].length).trim();
    return { pinned: true, title: clean || raw };
  }

  function noticeInfoOf(post) {
    const raw = String((post && post.title) || '');
    if (!post || normalizeUserId(post.author_id) !== ADMIN_ID) return { pinned: false, title: raw };
    const info = parseNoticeTitle(raw);
    return info.pinned ? info : { pinned: false, title: raw };
  }

  function isNoticePost(post) {
    return noticeInfoOf(post).pinned;
  }

  function charLength(text) {
    return Array.from(String(text || '')).length;
  }

  function cloneDefaultBoards() {
    return DEFAULT_BOARDS.map((b) => Object.assign({}, b));
  }

  function sortBoards(list) {
    return (Array.isArray(list) ? list : [])
      .filter((b) => b && b.name)
      .map((b) => normalizeBoardRow(b))
      .sort((a, b) => (a.sort_order - b.sort_order) || a.name.localeCompare(b.name, 'ko'));
  }

  function boardByName(name) {
    return state.boards.find((b) => b.name === name) || null;
  }

  /* ----- v2.15.0 게시판 상세 설정값 읽기 (boards 행이 없으면 고정 탭 규칙) ----- */
  function boardTypeOf(cat) {
    const b = boardByName(cat);
    return b ? b.board_type : legacyTypeForBoard(cat);
  }
  function boardMaxImages(cat) {
    const b = boardByName(cat);
    return b ? b.max_images : 5;
  }
  function boardAllowFiles(cat) {
    const b = boardByName(cat);
    if (b) return Boolean(b.allow_files) || b.board_type === 'files';
    return cat === '자료실';
  }
  function boardReadRole(cat) {
    const b = boardByName(cat);
    if (b) return b.read_role;
    if (cat === '자료실') return 'member';
    if (cat === '원가율 계산') return 'vip';
    return 'admin';
  }
  function boardWriteRole(cat) {
    const b = boardByName(cat);
    if (b) return b.write_role;
    if (cat === '자료실') return 'member';
    if (cat === '원가율 계산') return 'vip';
    return 'admin';
  }
  function boardCommentRole(cat) {
    const b = boardByName(cat);
    if (b) return b.comment_role;
    if (cat === '자료실') return 'member';
    if (cat === '원가율 계산') return 'vip';
    return 'admin';
  }
  function effectiveReadRole(post) {
    if (!post) return 'admin';
    return validRole(post.read_role, true) || boardReadRole(normalizeCategory(post.category || ''));
  }
  function effectiveCommentRole(post) {
    if (!post) return 'admin';
    return validRole(post.comment_role, false) || boardCommentRole(normalizeCategory(post.category || ''));
  }
  function canWriteBoard(cat, roleInput) {
    const role = roleInput || currentRole();
    if (!cat || role === 'guest') return false;
    if (isWriteBlocked(cat)) return false;
    if (!canAccessCategory(cat, role)) return false;
    return roleRankOf(role) >= roleRankOf(boardWriteRole(cat));
  }

  /* ----- 하위 메뉴(게시판 최대 3단계 계층) -----
     · parent_name 이 null/빈칸이면 최상위(레벨 0), 값이 있으면 그 부모 아래의 하위 메뉴
     · 최상위(0) → 하위 1단계(1) → 하위 2단계(2) → 하위 3단계(3) 까지 허용 (MAX_BOARD_DEPTH = 3)
     · 부모가 사라진 게시판·자기 자신 참조는 안전하게 최상위 메뉴로 취급 */
  const MAX_BOARD_DEPTH = 3;

  function hasBoard(name) {
    return state.boards.some((b) => b.name === name);
  }

  // 실제로 유효한 부모 이름 (없는 부모·자기 자신이면 null = 최상위)
  function parentNameOf(board) {
    if (!board || !board.parent_name) return null;
    if (board.parent_name === board.name) return null;
    if (!hasBoard(board.parent_name)) return null;
    return board.parent_name;
  }

  function topLevelBoards() {
    return state.boards.filter((b) => !parentNameOf(b));
  }

  function childrenOf(name) {
    return state.boards.filter((b) => parentNameOf(b) === name && b.name !== name);
  }

  function hasChildren(name) {
    return childrenOf(name).length > 0;
  }

  // 레벨(최상위 = 0). 잘못된 순환 참조가 있어도 무한 루프 없이 멈춥니다.
  function boardLevel(name) {
    let level = 0;
    const seen = new Set([name]);
    let cur = boardByName(name);
    while (cur) {
      const p = parentNameOf(cur);
      if (!p || seen.has(p)) break;
      seen.add(p);
      level += 1;
      if (level > 20) break;
      cur = boardByName(p);
    }
    return level;
  }

  // 자기 자신을 제외한 모든 자손(하위 1~3단계)
  function descendantsOf(name) {
    const out = [];
    const seen = new Set([name]);
    const walk = (n) => {
      childrenOf(n).forEach((c) => {
        if (seen.has(c.name)) return;
        seen.add(c.name);
        out.push(c);
        walk(c.name);
      });
    };
    walk(name);
    return out;
  }

  // 서브트리 높이(자손 중 가장 먼 거리, 리프면 0)
  function subtreeHeight(name, guard) {
    const seen = guard || new Set([name]);
    const kids = childrenOf(name);
    if (!kids.length) return 0;
    let max = 0;
    kids.forEach((k) => {
      if (seen.has(k.name)) return;
      seen.add(k.name);
      max = Math.max(max, 1 + subtreeHeight(k.name, seen));
    });
    return max;
  }

  // 화면 표시 순서: 트리 순서(부모 → 하위1 → 하위2 → 하위3)
  function orderedBoards() {
    const out = [];
    const seen = new Set();
    const push = (b) => { if (b && !seen.has(b.name)) { seen.add(b.name); out.push(b); } };
    const walk = (b) => {
      push(b);
      childrenOf(b.name).forEach((c) => {
        if (!seen.has(c.name)) walk(c);
      });
    };
    topLevelBoards().forEach(walk);
    state.boards.forEach(push);
    return out;
  }

  // 선택 드롭다운용 들여쓰기 라벨: 레벨 1 → '↳ ', 레벨 2 → '　↳ ', 레벨 3 → '　　↳ '
  function boardOptionLabel(boardOrName) {
    const name = typeof boardOrName === 'string' ? boardOrName : (boardOrName && boardOrName.name);
    if (!name) return '';
    const level = boardLevel(name);
    return (level > 0 ? '　'.repeat(level - 1) + '↳ ' : '') + labelOf(name);
  }

  // 상단 탭 전체 목록: 고정 탭 + 최상위 일반 게시판(sort_order 순) — 하위 메뉴는 드롭다운에 보입니다
  function allCategories() {
    return FIXED_TABS.concat(topLevelBoards().map((b) => b.name));
  }

  // 글쓰기에서 고를 수 있는 카테고리: 게시판 write_role 기준 (기존 등급 정책은 마이그레이션 매핑으로 유지)
  function writeCategories(includeResource) {
    const role = currentRole();
    if (role === 'guest') return [];
    const list = [];
    const wantResource = canWriteBoard('자료실', role);
    if (includeResource && wantResource) list.push('자료실');
    else if (role === 'member' && wantResource) list.push('자료실');
    if (canWriteBoard('원가율 계산', role)) list.push('원가율 계산');
    orderedBoards()
      .filter((b) => b.writable && !FIXED_TABS.includes(b.name) && canWriteBoard(b.name, role))
      .forEach((b) => { if (!list.includes(b.name)) list.push(b.name); });
    return list;
  }

  function isWriteBlocked(category) {
    if (!category || category === '전체' || category === '자료실') return false;
    if (category === TRASH_TAB) return true;
    if (category === '원가율 계산') return false;
    if (FIXED_READONLY_TABS.includes(category)) return true;
    const board = boardByName(category);
    if (board) return !board.writable;
    return category === '매출·정산';
  }

  function defaultWriteCategory() {
    const list = writeCategories();
    if (list.includes('자유')) return '자유';
    return list[0] || '원가율 계산';
  }

  function ensureValidCategory() {
    const role = currentRole();
    if (role === 'guest') { state.category = '전체'; return; }
    // 묶음(그룹) 전체 보기는 '전체'를 임시 카테고리로 쓰므로 그대로 둡니다 (VIP·일반도 묶음 필터 사용 가능)
    if (state.navGroup && GROUP_META[state.navGroup] && state.category === '전체') return;
    if (!canAccessCategory(state.category, role)) state.category = defaultCategoryForRole(role);
  }

  /* ===================== 탭·게시판 표시 이름(라벨) =====================
     · 내부 키(고정 탭 이름 / boards.name)는 그대로 두고, 화면에 보이는 이름만 바꿉니다.
     · 저장: Supabase public.site_tab_labels (공개 SELECT) · 쓰기는 관리자 RPC rename_board_as_admin
     · 미리보기 모드: localStorage 'bossTalk.tabLabels.v1' */
  function normalizeTabLabels(obj) {
    const out = {};
    if (!obj || typeof obj !== 'object') return out;
    Object.keys(obj).forEach((k) => {
      const key = String(k || '').trim();
      const val = String(obj[k] || '').trim();
      if (!key || !val) return;
      if (charLength(key) > 40 || charLength(val) > 16) return;
      if (val === key) return;
      out[key] = val;
    });
    return out;
  }

  function labelOf(key) {
    const k = String(key || '');
    return (state && state.tabLabels && state.tabLabels[k]) || k;
  }

  // v2.24.0: 아이폰 기본 사진(HEIC/HEIF)도 이미지로 인식·허용합니다
  const IMAGE_EXTS = new Set(['jpg', 'jpeg', 'png', 'gif', 'webp', 'heic', 'heif']);
  const HEIC_EXTS = new Set(['heic', 'heif']);
  const SHEET_EXTS = new Set(['xls', 'xlsx', 'csv']);
  const DOC_EXTS = new Set(['pdf', 'doc', 'docx', 'hwp', 'hwpx', 'txt', 'ppt', 'pptx']);
  const ALLOWED_EXTS = new Set([...IMAGE_EXTS, ...SHEET_EXTS, ...DOC_EXTS, 'zip']);
  const ALLOWED_LABEL = 'jpg·heic·png·pdf·hwp·xlsx·zip 등';

  const LS = {
    data: 'bossTalk.preview.v3',
    legacyData: 'bossTalk.preview.v2',
    accounts: 'bossTalk.accounts.v1',
    session: 'bossTalk.session.v1',
    clientId: 'bossTalk.clientId',
    theme: 'bossTalk.theme',
    adminGrants: 'bossTalk.adminGrants.v1',
    autoLogin: 'bossTalk.autoLogin',
    tabLabels: 'bossTalk.tabLabels.v1',
    memos: 'bossTalk.memos.v1',
    reviewAuto: 'bossTalk.reviewAuto.v1',
    sidebarCollapsed: 'bossTalk.sbCollapsed.v1',
    sidebarGroupsCollapsed: 'bossTalk.sbGroupsCollapsed.v1',
    sidebarSubCollapsed: 'bossTalk.sbSubCollapsed.v1',
    adminSecurity: 'bossTalk.adminSecurity.v1',
    mainSalesCollapsed: 'bossTalk.mainSalesCollapsed.v1',
    seenCommentsPrefix: 'bossTalk.seenComments.v1.',
    // v2.17.0: 글 임시저장 · 글자 크기 · 포인트 색상 · 세션당 조회수 1회 기록
    composeDrafts: 'bossTalk.composeDrafts.v1',
    fontSize: 'bossTalk.fontSize.v1',
    accentTheme: 'bossTalk.accentTheme.v1',
    viewedPosts: 'bossTalk.viewedPosts.v1',
    // v2.24.0: 출퇴근 · 가입코드 · 전체 공지 (미리보기 모드 저장소)
    attendance: 'bossTalk.attendance.v1',
    // v2.28.0: 급여 설정(미리보기 저장소) · 출퇴근 달력 접기/펼치기 상태
    payroll: 'bossTalk.payroll.v1',
    attCalOpen: 'bossTalk.attCalOpen.v1',
    signupCodes: 'bossTalk.signupCodes.v1',
    notices: 'bossTalk.notices.v1',
    // v2.25.0: 🔄 자동 새로고침 · 📌 안 읽은 새 글 배지 · 🌙 방해금지 시간 · 🔍 최근 검색어
    autoRefresh: 'bossTalk.autoRefresh.v1',
    boardSeen: 'bossTalk.boardSeen.v1',
    quietHours: 'bossTalk.quietHours.v1',
    recentSearch: 'bossTalk.recentSearch.v1'
  };

  /* ===================== v2.17.0 편의 기능 상수 ===================== */
  // 글자 크기 4단계 (90% · 100% · 115% · 130%) — :root[data-fontsize] + --read-scale
  const FONT_STEPS = [90, 100, 115, 130];
  const FONT_DEFAULT = 100;
  // 포인트 색상 6종 (기본 = 현행 크림슨, 주황·초록·파랑·보라·분홍)
  const ACCENT_PALETTES = [
    { id: 'default', label: '기본', color: '#FF5C6C' },
    { id: 'orange', label: '주황', color: '#FF8A3D',
      dark: { brand: '#FF8A3D', strong: '#FFA25C', soft: 'rgba(255, 138, 61, 0.16)', ink: '#FFB27A', glow: 'rgba(255, 138, 61, 0.09)' },
      light: { brand: '#D9661A', strong: '#B85512', soft: '#FDF0E4', ink: '#A34A0F' } },
    { id: 'green', label: '초록', color: '#34D399',
      dark: { brand: '#34D399', strong: '#5BE0AC', soft: 'rgba(52, 211, 153, 0.15)', ink: '#6EE7B7', glow: 'rgba(52, 211, 153, 0.08)' },
      light: { brand: '#15803D', strong: '#116631', soft: '#E6F5EB', ink: '#14532D' } },
    { id: 'blue', label: '파랑', color: '#60A5FA',
      dark: { brand: '#60A5FA', strong: '#7DB7FF', soft: 'rgba(96, 165, 250, 0.16)', ink: '#93C5FD', glow: 'rgba(96, 165, 250, 0.09)' },
      light: { brand: '#1D4ED8', strong: '#1A44BE', soft: '#E0EEFF', ink: '#1E40AF' } },
    { id: 'purple', label: '보라', color: '#A78BFA',
      dark: { brand: '#A78BFA', strong: '#B9A2FF', soft: 'rgba(167, 139, 250, 0.16)', ink: '#C4B5FD', glow: 'rgba(167, 139, 250, 0.09)' },
      light: { brand: '#6D28D9', strong: '#5B21B6', soft: '#EFE9FE', ink: '#5B21B6' } },
    { id: 'pink', label: '분홍', color: '#F472B6',
      dark: { brand: '#F472B6', strong: '#FF8FC6', soft: 'rgba(244, 114, 182, 0.16)', ink: '#F9A8D4', glow: 'rgba(244, 114, 182, 0.09)' },
      light: { brand: '#BE185D', strong: '#9D174D', soft: '#FDE7F2', ink: '#9D174D' } }
  ];
  const COMPOSE_DRAFT_DELAY = 800;
  const AUTHOR_FILTER_TITLE_MAX = 12;

  /* ===================== DOM 헬퍼 ===================== */
  const $ = (id) => document.getElementById(id);

  function div(className, text) {
    const node = document.createElement('div');
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function span(className, text) {
    const node = document.createElement('span');
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  /* ===================== 정적 아이콘 (상수 마크업) ===================== */
  const ICONS = {
    heart:
      '<svg class="ic heart-ic" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z"/></svg>',
    comment:
      '<svg class="ic" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5z"/></svg>',
    moon:
      '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>',
    sun:
      '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
    x:
      '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>'
  };

  function iconEl(name) {
    const holder = document.createElement('span');
    holder.innerHTML = ICONS[name]; // 정적 상수만 사용
    return holder.firstElementChild;
  }

  /* ===================== 유틸 ===================== */
  function normalizeUserId(value) {
    return String(value || '').trim().toLowerCase();
  }

  /* ===================== 관리자 권한(role) =====================
     · 최고 관리자(owner) = ADMIN_ID (항상 관리자, 자기 권한 회수 불가)
     · 관리자 권한 부여 목록은 localStorage 'bossTalk.adminGrants.v1' 에 저장
       (미리보기 모드에서는 가입 계정의 role 값도 함께 맞춤)
     · Supabase 모드에서는 같은 역할을 accounts.role 컬럼이 담당함       */
  function isOwnerId(userId) {
    return normalizeUserId(userId) === ADMIN_ID;
  }

  function readAdminGrants() {
    try {
      const raw = localStorage.getItem(LS.adminGrants);
      const parsed = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(parsed)) return [];
      return Array.from(new Set(parsed.map(normalizeUserId).filter((id) => id && id !== ADMIN_ID)));
    } catch (e) { return []; }
  }

  function writeAdminGrants(list) {
    const clean = Array.from(new Set(
      (list || []).map(normalizeUserId).filter((id) => id && id !== ADMIN_ID)
    ));
    try { localStorage.setItem(LS.adminGrants, JSON.stringify(clean)); } catch (e) { /* 무시 */ }
    return clean;
  }

  function isAdminUser(session) {
    const s = session === undefined ? state.session : session;
    if (!s || !s.userId) return false;
    if (isOwnerId(s.userId)) return true;
    if (s.role === 'admin') return true;
    if (!PREVIEW_MODE) return false; // Supabase 모드에서는 서버 DB accounts.role 기준
    return readAdminGrants().includes(normalizeUserId(s.userId));
  }

  /* ===================== 회원 등급제 (admin / vip / member / 비회원) =====================
     · admin(관리자): 전체 메뉴 + 메인 좌 배민 / 우 쿠팡 7일 판매 그래프·정산 대시보드
     · vip: 원가율 계산 · 식자재 · 레시피 · 자료실 4개 탭만
     · member(일반): 자료실 탭만
     · guest(비회원): 메뉴 탭 전부 숨김 + 로그인 안내 카드만 */
  const ROLE_LABEL = { admin: '관리자', vip: 'VIP', member: '일반' };
  const VIP_ALLOWED_TABS = ['원가율 계산', '식자재', '레시피', '자료실'];

  function normalizeRole(role) {
    const r = String(role || '').toLowerCase();
    if (r === 'admin' || r === 'vip') return r;
    return 'member';
  }

  function currentRole() {
    if (!state.session) return 'guest';
    if (isAdminUser()) return 'admin';
    return normalizeRole(state.session.role) === 'vip' ? 'vip' : 'member';
  }

  function canAccessCategory(category, roleInput) {
    const role = roleInput || currentRole();
    const cat = String(category || '');
    if (!cat || role === 'guest') return false;
    // v2.14.3 휴지통은 최고 관리자(dldydtjq159)만 접근할 수 있습니다
    if (cat === TRASH_TAB) return role === 'admin' && Boolean(state.session && isOwnerId(state.session.userId));
    // '리뷰 자동 답글' 은 로그인한 모든 등급(admin·vip·member)에게 맨 끝 탭으로 보입니다
    if (cat === REVIEW_AUTO_TAB) return true;
    if (role === 'admin') return true;
    if (cat === '전체') return false;
    // v2.15.0: 게시판 상세 설정의 '읽기 가능 등급'(read_role) 기준으로 접근을 정합니다.
    //   기존 게시판은 마이그레이션에서 지금 정책과 같게 매핑해 두어(레시피·식자재 VIP / 자료실 일반 …)
    //   예전과 같은 메뉴가 보입니다.
    return roleRankOf(role) >= roleRankOf(boardReadRole(cat));
  }

  function categoriesForRole(roleInput) {
    const role = roleInput || currentRole();
    if (role === 'guest') return [];
    const all = allCategories();
    let list;
    if (role === 'admin') {
      list = all.slice();
    } else if (role === 'member') {
      // 일반: 자료실이 먼저, 그 뒤에 일반 회원에게 열린 게시판(read_role 이 guest/member) 순서대로
      const allowed = all.filter((c) => canAccessCategory(c, role));
      const ordered = allowed.includes('자료실') ? ['자료실'] : [];
      allowed.forEach((c) => { if (!ordered.includes(c)) ordered.push(c); });
      list = ordered;
    } else {
      // vip: 원가율 계산 · 식자재 · 레시피 · 자료실 순서 뒤에, VIP 에게 열린 다른 게시판
      const allowed = all.filter((c) => canAccessCategory(c, role));
      const ordered = VIP_ALLOWED_TABS.filter((c) => allowed.includes(c));
      allowed.forEach((c) => { if (!ordered.includes(c)) ordered.push(c); });
      list = ordered;
    }
    // 맨 끝에 '리뷰 자동 답글' 탭 추가 (로그인 회원 모두)
    if (!list.includes(REVIEW_AUTO_TAB)) list.push(REVIEW_AUTO_TAB);
    return list;
  }

  function defaultCategoryForRole(roleInput) {
    const role = roleInput || currentRole();
    if (role === 'member') return '자료실';
    if (role === 'vip') return '원가율 계산';
    return '전체';
  }

  // 글 열람 권한: 개별 글 read_role(없으면 게시판 read_role) 이상 + 게시판 접근 가능
  // v2.20.0 🔒 비밀글 — 작성자 본인과 관리자(admin)만 볼 수 있습니다
  function canViewPrivatePost(post, roleInput) {
    if (!post || !post.is_private) return true;
    const role = roleInput || currentRole();
    if (role === 'admin') return true;
    const me = state.session ? normalizeUserId(state.session.userId) : '';
    return Boolean(me) && normalizeUserId(post.author_id) === me;
  }

  function canViewPost(post, roleInput) {
    if (!post) return false;
    const role = roleInput || currentRole();
    if (role === 'admin') return true;
    if (role === 'guest') return false;
    if (!canViewPrivatePost(post, role)) return false;
    if (roleRankOf(role) < roleRankOf(effectiveReadRole(post))) return false;
    return canAccessCategory(normalizeCategory(post.category || ''), role);
  }

  // 역할에 맞게 화면(탭·메인·쓰기 버튼·열린 글)을 다시 맞춥니다.
  function applyRoleView(opts) {
    const o = opts || {};
    const role = currentRole();
    // 등급이 바뀌거나 화면을 다시 맞출 때는 PC 묶음 필터도 초기화합니다
    // (그룹 접기·펴기 상태는 v2.14.5부터 localStorage에 저장된 사용자 선택을 그대로 유지)
    state.navGroup = null;
    const feedViewEl = $('feedView');
    if (feedViewEl) feedViewEl.classList.toggle('guest-mode', role === 'guest');
    const chipsWrap = $('chipsWrap');
    if (chipsWrap) chipsWrap.hidden = role === 'guest';
    if (role === 'guest' || o.resetCategory) state.authorFilter = null;
    if (role === 'guest' || o.resetCategory || !canAccessCategory(state.category, role)) {
      state.category = defaultCategoryForRole(role);
    }
    if (state.detail && state.detail.post && !canViewPost(state.detail.post, role)) {
      history.replaceState(null, '', location.pathname + location.search);
      showFeedView();
    }
    renderChips();
    renderFeed({ animate: false });
    renderComposeCategories();
    renderResourceCategories();
    if (!state.session && $('memoOverlay') && !$('memoOverlay').hidden) closeOverlay($('memoOverlay'));
    // '리뷰 자동 답글' 탭: 로그인 상태가 바뀌거나 그 탭에 머무는 경우 구독 상태를 새로 불러옵니다
    if (role !== 'guest' && state.category === REVIEW_AUTO_TAB) {
      loadReviewAutoTab({ showPopup: false });
    } else if ($('reviewAutoPanel')) {
      $('reviewAutoPanel').hidden = true;
    }
    // v2.14.3 휴지통 — 최고 관리자만 목록·배지 갱신, 그 외에는 비움
    if (isOwnerUser()) {
      loadTrash({ silent: true });
    } else {
      state.trash = [];
      state.trashCount = 0;
      state.trashLoading = false;
      state.trashError = '';
      state.trashBusy = false;
      updateTrashBadges();
      if ($('trashPanel')) $('trashPanel').hidden = true;
    }
    maybeAutoShowCompetitorPopup();
  }

  /* ===================== v2.15.0 메인 히어로 배너 문구 (관리자 편집) =====================
     · DB public.site_settings('main') — 읽기는 공개 RPC(get_site_settings),
       저장은 관리자 토큰 RPC(save_site_settings_as_admin) 로만 합니다.
     · 화면에는 항상 textContent 로만 넣습니다 (XSS 방지). */
  function normalizeSiteSettings(raw) {
    const out = Object.assign({}, DEFAULT_SITE_SETTINGS);
    if (raw && typeof raw === 'object') {
      Object.keys(DEFAULT_SITE_SETTINGS).forEach((k) => {
        if (typeof raw[k] === 'string') out[k] = raw[k];
      });
    }
    return out;
  }
  function applySiteSettings() {
    const st = normalizeSiteSettings(state.siteSettings);
    const eyebrow = $('heroEyebrowText');
    if (eyebrow) eyebrow.textContent = st.hero_eyebrow || DEFAULT_SITE_SETTINGS.hero_eyebrow;
    const pcEyebrow = $('pageHeadEyebrow');
    if (pcEyebrow) {
      const e = (st.hero_eyebrow || DEFAULT_SITE_SETTINGS.hero_eyebrow).trim();
      const a = (st.hero_subtitle_accent || DEFAULT_SITE_SETTINGS.hero_subtitle_accent).trim();
      pcEyebrow.textContent = a ? `${e} · ${a}` : e;
    }
    const title = $('heroHomeTitle');
    if (title) {
      title.textContent = st.hero_title || DEFAULT_SITE_SETTINGS.hero_title;
      title.setAttribute('aria-label', `${title.textContent} — 메인 화면으로`);
    }
    const accent = $('heroSubtitleAccent');
    if (accent) accent.textContent = st.hero_subtitle_accent || DEFAULT_SITE_SETTINGS.hero_subtitle_accent;
    const rest = $('heroSubtitleRest');
    if (rest) rest.textContent = st.hero_subtitle_rest ? ` · ${st.hero_subtitle_rest}` : '';
    const desc = $('heroDesc');
    if (desc) desc.textContent = st.hero_desc || DEFAULT_SITE_SETTINGS.hero_desc;
  }
  async function loadSiteSettings() {
    try {
      state.siteSettings = normalizeSiteSettings(await api.getSiteSettings());
    } catch (e) {
      state.siteSettings = Object.assign({}, DEFAULT_SITE_SETTINGS);
    }
    applySiteSettings();
  }
  function updateHeroEditButton() {
    const hide = !isAdminUser();
    const btn = $('heroEditBtn');
    if (btn) btn.hidden = hide;
    const pcBtn = $('heroEditBtnPc');
    if (pcBtn) pcBtn.hidden = hide;
  }
  function openSiteSettings() {
    if (!ensureActiveSession()) return;
    if (!isAdminUser()) {
      toast('관리자 권한이 있는 계정만 문구를 바꿀 수 있어요.', 'error');
      return;
    }
    const st = normalizeSiteSettings(state.siteSettings);
    const set = (id, v) => { const el = $(id); if (el) el.value = v || ''; };
    set('ssEyebrow', st.hero_eyebrow);
    set('ssTitle', st.hero_title);
    set('ssAccent', st.hero_subtitle_accent);
    set('ssRest', st.hero_subtitle_rest);
    set('ssDesc', st.hero_desc);
    const err = $('ssError');
    if (err) err.textContent = '';
    const overlay = $('siteSettingsOverlay');
    if (overlay) openOverlay(overlay);
    setTimeout(() => { const t = $('ssTitle'); if (t && overlay && !overlay.hidden) t.focus({ preventScroll: true }); }, 60);
  }
  async function saveSiteSettingsFromModal() {
    if (!ensureActiveSession()) return;
    const err = $('ssError');
    if (err) err.textContent = '';
    const data = {
      hero_eyebrow: String(($('ssEyebrow') || {}).value || '').trim().slice(0, 60),
      hero_title: String(($('ssTitle') || {}).value || '').trim(),
      hero_subtitle_accent: String(($('ssAccent') || {}).value || '').trim().slice(0, 20),
      hero_subtitle_rest: String(($('ssRest') || {}).value || '').trim().slice(0, 50),
      hero_desc: String(($('ssDesc') || {}).value || '').trim().slice(0, 200)
    };
    if (charLength(data.hero_title) < 1) { if (err) err.textContent = '제목(가게 이름)은 비울 수 없어요.'; return; }
    if (charLength(data.hero_title) > 40) { if (err) err.textContent = '제목은 40자까지 입력할 수 있어요.'; return; }
    const btn = $('ssSave');
    if (btn) { btn.disabled = true; btn.textContent = '저장 중…'; }
    try {
      const res = await api.saveSiteSettingsAsAdmin(state.session, data);
      if (!res || !res.ok) {
        if (err) err.textContent = (res && res.reason === 'forbidden')
          ? '관리자 권한이 있는 계정만 바꿀 수 있어요.'
          : '문구를 저장하지 못했어요. 잠시 후 다시 시도해 주세요.';
        return;
      }
      state.siteSettings = normalizeSiteSettings(res.settings || data);
      applySiteSettings();
      closeOverlay($('siteSettingsOverlay'));
      toast('메인 문구를 저장했어요');
    } catch (ex) {
      console.warn('[사장님 톡] 메인 문구를 저장하지 못했어요', ex);
      if (err) err.textContent = '문구를 저장하지 못했어요. 잠시 후 다시 시도해 주세요.';
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = '저장'; }
    }
  }
  function fillSiteSettingsDefaults() {
    const set = (id, v) => { const el = $(id); if (el) el.value = v || ''; };
    set('ssEyebrow', DEFAULT_SITE_SETTINGS.hero_eyebrow);
    set('ssTitle', DEFAULT_SITE_SETTINGS.hero_title);
    set('ssAccent', DEFAULT_SITE_SETTINGS.hero_subtitle_accent);
    set('ssRest', DEFAULT_SITE_SETTINGS.hero_subtitle_rest);
    set('ssDesc', DEFAULT_SITE_SETTINGS.hero_desc);
    const err = $('ssError');
    if (err) err.textContent = '';
  }

  function maxFileMB() {
    return PREVIEW_MODE ? (Number(UPLOAD_CFG.previewMaxMB) || 2) : (Number(UPLOAD_CFG.supabaseMaxMB) || 10);
  }
  function maxFileBytes() {
    return maxFileMB() * 1024 * 1024;
  }

  function formatBytes(bytes) {
    const n = Number(bytes) || 0;
    if (n < 1024) return `${n}B`;
    if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))}KB`;
    return `${(n / (1024 * 1024)).toFixed(1)}MB`;
  }

  function fileExt(name) {
    const m = /\.([A-Za-z0-9]+)$/.exec(String(name || ''));
    return m ? m[1].toLowerCase() : '';
  }

  /* v2.24.0 HEIC(아이폰 사진) 도우미 — MIME 이 비어 있어도 확장자로 사진 여부를 판단합니다 */
  function isImageLikeFile(file) {
    if (!file) return false;
    const mime = String(file.type || file.mime || file.mime_type || '').toLowerCase();
    if (mime.startsWith('image/')) return true;
    const ext = fileExt(file.name || file.file_name || '');
    return IMAGE_EXTS.has(ext);
  }
  function isHeicLikeFile(file) {
    if (!file) return false;
    const mime = String(file.type || '').toLowerCase();
    const ext = fileExt(file.name || '');
    return mime === 'image/heic' || mime === 'image/heif' || HEIC_EXTS.has(ext);
  }
  function dataUrlToFileObject(dataUrl, name) {
    const parts = String(dataUrl || '').split(',');
    const head = parts[0] || '';
    const mm = /data:([^;]+)/.exec(head);
    const mime = mm ? mm[1] : 'application/octet-stream';
    const bin = atob(parts[1] || '');
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    const blob = new Blob([bytes], { type: mime });
    try { return new File([blob], name, { type: mime }); } catch (e) { blob.name = name; return blob; }
  }

  function isImageFile(file) {
    if (!file) return false;
    return String(file.mime_type || '').toLowerCase().startsWith('image/') || IMAGE_EXTS.has(fileExt(file.file_name));
  }

  /* ===================== v2.15.0 링크 · 이미지 도우미 ===================== */
  function apiError(reason, extra) {
    const err = new Error(String(reason || 'unknown'));
    err.reason = String(reason || 'unknown');
    if (extra && typeof extra === 'object') Object.assign(err, extra);
    return err;
  }
  // http:// · https:// 만 허용 (javascript: 등 다른 스킴·공백·따옴표·제어문자 차단)
  function sanitizeLinkUrl(raw) {
    const s = String(raw == null ? '' : raw).trim();
    if (!s || s.length > 500) return '';
    if (!/^https?:\/\//i.test(s)) return '';
    if (/[\s"'<>\\\u0000-\u001f\u007f]/.test(s)) return '';
    try {
      const u = new URL(s);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
      if (!u.hostname) return '';
      return s;
    } catch (e) { return ''; }
  }
  function linkHostOf(url) {
    try { return new URL(String(url)).hostname.replace(/^www\./i, ''); } catch (e) { return ''; }
  }
  function linkDisplayLabel(post) {
    const url = sanitizeLinkUrl(post && post.link_url);
    if (!url) return '';
    const label = String((post && post.link_label) || '').trim();
    return label || linkHostOf(url) || url;
  }
  function postImagesOf(post) {
    const raw = post && post.images;
    if (!Array.isArray(raw)) return [];
    return raw.filter((im) => im && typeof im.dataUrl === 'string' && /^data:image\/[a-z0-9.+-]+;base64,/i.test(im.dataUrl));
  }
  function validImageDataUrl(url) {
    return /^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(String(url || ''));
  }
  // v2.16.0: 목록 카드·테이블 행·갤러리에는 가벼운 thumb(480px)을, 상세·라이트박스에는 원본 dataUrl을 사용합니다
  //          (기존 글처럼 thumb 이 없으면 dataUrl 로 자연스럽게 대체)
  function imageThumbOf(im) {
    if (!im) return '';
    const t = typeof im.thumb === 'string' ? im.thumb : '';
    if (t && /^data:image\/[a-z0-9.+-]+;base64,/i.test(t)) return t;
    return String(im.dataUrl || '');
  }
  function imagesTotalChars(list) {
    return (Array.isArray(list) ? list : []).reduce((sum, im) => {
      if (!im) return sum;
      return sum + String(im.dataUrl || '').length + (typeof im.thumb === 'string' ? im.thumb.length : 0);
    }, 0);
  }
  function cleanImagesInput(rawList, maxImages, maxTotal) {
    const list = Array.isArray(rawList) ? rawList : [];
    const cap = Math.max(1, Math.min(MAX_IMAGE_LIMIT, Number(maxImages) || 5));
    const totalCap = Number(maxTotal) > 0 ? Number(maxTotal) : IMAGES_TOTAL_MAX;
    if (list.length > cap) throw apiError('too_many_images');
    const out = list.map((im) => {
      const url = String((im && im.dataUrl) || '');
      if (!validImageDataUrl(url)) throw apiError('invalid_image');
      if (url.length > IMAGE_MAX_DATAURL) throw apiError('image_too_large');
      const item = {
        name: String((im && im.name) || '').slice(0, 80),
        dataUrl: url,
        width: Number(im && im.width) || 0,
        height: Number(im && im.height) || 0
      };
      const thumb = typeof (im && im.thumb) === 'string' ? im.thumb : '';
      if (thumb) {
        if (!validImageDataUrl(thumb)) throw apiError('invalid_image');
        if (thumb.length > THUMB_MAX_DATAURL) throw apiError('image_too_large');
        item.thumb = thumb;
      }
      return item;
    });
    if (imagesTotalChars(out) > totalCap) throw apiError('images_total_too_large');
    return out;
  }
  function postErrorText(reason) {
    switch (reason) {
      case 'write_forbidden': return '이 게시판에 글을 쓸 수 있는 등급이 아니에요.';
      case 'invalid_token': return '로그인이 만료됐어요. 다시 로그인해 주세요.';
      case 'invalid_category': return '글을 쓸 수 없는 게시판이에요.';
      case 'invalid_title': return '제목은 1~80자로 입력해 주세요.';
      case 'invalid_body': return '본문을 입력해 주세요.';
      case 'too_many_images': return '이미지가 너무 많아요. 게시판 최대 장수를 넘었어요.';
      case 'image_too_large': return '이미지 한 장의 용량이 너무 커요. 더 작은 사진으로 올려 주세요.';
      case 'images_total_too_large': return '이미지 전체 용량이 너무 커요. 사진 수를 줄이거나 더 작은 사진으로 올려 주세요.';
      case 'invalid_image': return '이미지 파일만 올릴 수 있어요.';
      case 'invalid_link_url': return '링크는 http:// 또는 https:// 주소만 넣을 수 있어요.';
      case 'invalid_link_label': return '링크 이름은 40자까지 입력할 수 있어요.';
      case 'forbidden_read_role': return '게시판 기본보다 낮거나 내 등급보다 높은 읽기 등급은 고를 수 없어요.';
      case 'forbidden_comment_role': return '게시판 기본보다 낮거나 내 등급보다 높은 댓글 등급은 고를 수 없어요.';
      case 'invalid_role': return '등급을 다시 골라 주세요.';
      case 'comment_forbidden': return '댓글을 쓸 수 있는 등급이 아니에요.';
      case 'forbidden': return '작성자 본인 또는 관리자만 바꿀 수 있어요.';
      case 'not_found': return '글을 찾을 수 없어요.';
      default: return '잠시 후 다시 시도해 주세요.';
    }
  }
  function commentForbiddenText(post) {
    const need = effectiveCommentRole(post);
    if (roleRankOf(currentRole()) >= roleRankOf(need)) return '';
    if (need === 'admin') return '🔒 관리자만 댓글을 작성할 수 있어요';
    if (need === 'vip') return '🔒 VIP 이상만 댓글을 작성할 수 있어요';
    return '🔒 일반 회원 이상만 댓글을 작성할 수 있어요';
  }
  function postPermBadges(post) {
    const out = [];
    const rr = validRole(post && post.read_role, true);
    if (rr) out.push({ icon: '🔒', text: `${BT_ROLE_SHORT[rr]} 이상`, cls: 'read' });
    const cr = validRole(post && post.comment_role, false);
    if (cr) out.push({ icon: '💬', text: `${BT_ROLE_SHORT[cr]} 댓글`, cls: 'comment' });
    return out;
  }
  // v2.16.0: 한 장의 원본 이미지를 지정 크기·품질의 JPEG dataUrl 로 그립니다
  function renderJpegDataUrl(img, maxDim, quality) {
    const nw = img.naturalWidth || img.width || 1;
    const nh = img.naturalHeight || img.height || 1;
    const scale = Math.min(1, maxDim / Math.max(nw, nh));
    const w = Math.max(1, Math.round(nw * scale));
    const h = Math.max(1, Math.round(nh * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    return { url: canvas.toDataURL('image/jpeg', quality), width: w, height: h };
  }
  function loadImageFromSrc(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(apiError('invalid_image'));
      img.src = src;
    });
  }
  // 업로드한 사진을 최대 1280px · JPEG dataUrl(상세용) + 최대 480px · JPEG thumb(목록용)으로 만듭니다
  function compressImageFile(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        try {
          // 상세용: 1280px → 안 들어가면 크기·품질을 단계적으로 낮춰 1.4M자 이하로
          const mainAttempts = [
            { max: IMAGE_MAX_DIM, q: IMAGE_QUALITY },
            { max: 1024, q: 0.64 },
            { max: 800, q: 0.56 },
            { max: 640, q: 0.48 }
          ];
          let last = '';
          let dims = { w: img.naturalWidth || 1, h: img.naturalHeight || 1 };
          for (const a of mainAttempts) {
            const out = renderJpegDataUrl(img, a.max, a.q);
            last = out.url;
            dims = { w: out.width, h: out.height };
            if (last.length <= IMAGE_MAX_DATAURL) break;
          }
          // 목록용 썸네일: 480px · 품질 0.68 → 안 들어가면 더 낮춰 300K자 이하로
          let thumb = '';
          const thumbAttempts = [
            { max: THUMB_MAX_DIM, q: THUMB_QUALITY },
            { max: 400, q: 0.6 },
            { max: 320, q: 0.52 }
          ];
          for (const a of thumbAttempts) {
            const t = renderJpegDataUrl(img, a.max, a.q).url;
            if (validImageDataUrl(t) && t.length <= THUMB_MAX_DATAURL) { thumb = t; break; }
          }
          URL.revokeObjectURL(url);
          if (!validImageDataUrl(last)) { reject(apiError('invalid_image')); return; }
          if (last.length > IMAGE_MAX_DATAURL) { reject(apiError('image_too_large')); return; }
          const out = { name: String(file.name || 'image.jpg').slice(0, 80), dataUrl: last, width: dims.w, height: dims.h };
          if (thumb) out.thumb = thumb;
          resolve(out);
        } catch (e) {
          URL.revokeObjectURL(url);
          reject(apiError('invalid_image'));
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(apiError('invalid_image'));
      };
      img.src = url;
    });
  }
  // v2.16.0: 글 한 건의 images 전체가 상한(IMAGES_TOTAL_MAX)을 넘으면 큰 이미지부터 다시 압축해 통과시킵니다
  // v2.22.0: 댓글 사진(최대 3장)에도 같은 예산 압축을 씁니다 (fitImagesBudget(list, maxTotal))
  async function fitImagesBudget(list, maxTotal) {
    const limit = Number(maxTotal) > 0 ? Number(maxTotal) : IMAGES_TOTAL_MAX;
    let guard = 0;
    while (imagesTotalChars(list) > limit && guard < 24) {
      guard += 1;
      let maxIdx = -1;
      let maxLen = 0;
      list.forEach((im, idx) => {
        const l = String(im.dataUrl || '').length;
        if (l > maxLen) { maxLen = l; maxIdx = idx; }
      });
      if (maxIdx < 0) break;
      const im = list[maxIdx];
      if (im.thumb) { delete im.thumb; continue; }
      if (im._shrink >= 3) {
        list.splice(maxIdx, 1);
        continue;
      }
      const step = (im._shrink || 0) + 1;
      const plans = { 1: { max: 900, q: 0.52 }, 2: { max: 720, q: 0.44 }, 3: { max: 560, q: 0.38 } };
      const plan = plans[step];
      try {
        const img = await loadImageFromSrc(im.dataUrl);
        const out = renderJpegDataUrl(img, plan.max, plan.q);
        im.dataUrl = out.url;
        im.width = out.width;
        im.height = out.height;
        im._shrink = step;
      } catch (e) {
        list.splice(maxIdx, 1);
      }
    }
  }
  async function fitComposeImagesBudget() {
    return fitImagesBudget(state.composeImages, IMAGES_TOTAL_MAX);
  }

  function guessMime(name) {
    const ext = fileExt(name);
    if (IMAGE_EXTS.has(ext)) {
      if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
      return `image/${ext}`;
    }
    if (ext === 'pdf') return 'application/pdf';
    if (ext === 'txt') return 'text/plain';
    if (ext === 'csv') return 'text/csv';
    if (ext === 'zip') return 'application/zip';
    return 'application/octet-stream';
  }

  function validatePickedFile(file) {
    if (!file) return '파일을 선택해 주세요.';
    const ext = fileExt(file.name);
    if (!ext || !ALLOWED_EXTS.has(ext)) {
      return `지원하지 않는 파일 형식이에요. (${ALLOWED_LABEL})`;
    }
    if (file.size <= 0) return '빈 파일은 올릴 수 없어요.';
    if (file.size > maxFileBytes()) {
      return `파일이 너무 커요. 최대 ${maxFileMB()}MB까지 올릴 수 있어요.`;
    }
    return '';
  }

  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('파일을 읽지 못했어요.'));
      reader.readAsDataURL(file);
    });
  }

  function utf8ToBase64(text) {
    const bytes = new TextEncoder().encode(text);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  function dataUrlToBlobUrl(dataUrl) {
    const parts = String(dataUrl || '').split(',');
    const m = /data:([^;]+);base64/.exec(parts[0] || '');
    const mime = m ? m[1] : 'application/octet-stream';
    const bin = atob(parts[1] || '');
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return URL.createObjectURL(new Blob([bytes], { type: mime }));
  }

  const blobUrlCache = new Map();

  function resolveFileHref(file) {
    if (!file) return '';
    const raw = file.url || file.data_url || '';
    if (!raw) return '';
    if (!raw.startsWith('data:')) return raw;
    if (blobUrlCache.has(file.id)) return blobUrlCache.get(file.id);
    try {
      const url = dataUrlToBlobUrl(raw);
      blobUrlCache.set(file.id, url);
      return url;
    } catch (e) {
      return raw;
    }
  }

  function extBadge(ext) {
    const node = document.createElement('span');
    const e = String(ext || '').toLowerCase();
    let cls = '';
    if (IMAGE_EXTS.has(e)) cls = ' ext-img';
    else if (SHEET_EXTS.has(e)) cls = ' ext-sheet';
    else if (DOC_EXTS.has(e)) cls = ' ext-doc';
    node.className = 'file-ext' + cls;
    node.textContent = (e || 'file').toUpperCase().slice(0, 5);
    return node;
  }

  function formatRelative(iso) {
    const date = new Date(iso);
    const diff = Date.now() - date.getTime();
    if (Number.isNaN(diff)) return '';
    if (diff < 0 || diff < 60 * 1000) return '방금 전';
    const min = Math.floor(diff / 60000);
    if (min < 60) return `${min}분 전`;
    const hours = Math.floor(min / 60);
    if (hours < 24) return `${hours}시간 전`;
    const days = Math.floor(hours / 24);
    if (days === 1) return '어제';
    if (days < 7) return `${days}일 전`;
    const now = new Date();
    if (date.getFullYear() === now.getFullYear()) return `${date.getMonth() + 1}월 ${date.getDate()}일`;
    return `${date.getFullYear()}. ${date.getMonth() + 1}. ${date.getDate()}.`;
  }

  function formatFullDate(iso) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const h24 = d.getHours();
    const ampm = h24 < 12 ? '오전' : '오후';
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 ${ampm} ${h12}:${mm}`;
  }

  function timeEl(iso) {
    const t = document.createElement('time');
    t.className = 'time';
    t.dateTime = iso;
    t.title = formatFullDate(iso);
    t.textContent = formatRelative(iso);
    return t;
  }

  const AVATAR_COLORS = ['#D9455F', '#DF7A3F', '#B8862B', '#4E8F5B', '#3D8A8A', '#4F72C7', '#7A62D1', '#B0528C'];

  function avatarColor(name) {
    const text = String(name || '?');
    let hash = 0;
    for (let i = 0; i < text.length; i++) hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
    return AVATAR_COLORS[hash % AVATAR_COLORS.length];
  }

  function avatarEl(name, size) {
    const s = size || 24;
    const node = document.createElement('span');
    node.className = 'avatar';
    node.style.width = `${s}px`;
    node.style.height = `${s}px`;
    node.style.fontSize = `${Math.max(10, Math.round(s * 0.44))}px`;
    node.style.background = avatarColor(name);
    node.setAttribute('aria-hidden', 'true');
    node.textContent = String(name || '?').trim().charAt(0) || '?';
    return node;
  }

  function catBadge(category) {
    const node = document.createElement('span');
    node.className = `cat-badge ${CATEGORY_CLASS[category] || 'cat-free'}`;
    node.textContent = labelOf(category);
    return node;
  }

  function toast(message, variant) {
    const region = $('toastRegion');
    const node = document.createElement('div');
    node.className = 'toast' + (variant === 'error' ? ' error' : '');
    node.textContent = message;
    region.append(node);
    while (region.children.length > 3) region.firstElementChild.remove();
    setTimeout(() => {
      node.classList.add('out');
      setTimeout(() => node.remove(), 240);
    }, 2400);
  }

  function getClientId() {
    try {
      let id = localStorage.getItem(LS.clientId);
      if (id && id.length >= 8) return id;
      const rand = (window.crypto && typeof window.crypto.randomUUID === 'function')
        ? window.crypto.randomUUID()
        : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}-${Math.random().toString(36).slice(2, 12)}`;
      id = `bt-${rand}`;
      localStorage.setItem(LS.clientId, id);
      return id;
    } catch (e) {
      return `bt-temp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
    }
  }

  /* ===================== SHA-256 (SubtleCrypto + 순수 JS 폴백) ===================== */
  async function sha256Hex(text) {
    const value = String(text);
    try {
      if (window.crypto && window.crypto.subtle && window.isSecureContext) {
        const bytes = new TextEncoder().encode(value);
        const digest = await window.crypto.subtle.digest('SHA-256', bytes);
        return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
      }
    } catch (e) { /* 폴백 사용 */ }
    return sha256Fallback(value);
  }

  // 순수 JS SHA-256 폴백 (crypto.subtle 을 못 쓰는 환경: file:// 등)
  function sha256Fallback(input) {
    function rightRotate(value, amount) {
      return (value >>> amount) | (value << (32 - amount));
    }
    const mathPow = Math.pow;
    const maxWord = mathPow(2, 32);
    let result = '';
    const words = [];
    let ascii = unescape(encodeURIComponent(String(input)));
    const asciiBitLength = ascii.length * 8;

    let hash = (sha256Fallback.h = sha256Fallback.h || []);
    const k = (sha256Fallback.k = sha256Fallback.k || []);
    let primeCounter = k.length;
    const isComposite = {};

    for (let candidate = 2; primeCounter < 64; candidate++) {
      if (!isComposite[candidate]) {
        for (let i = 0; i < 313; i += candidate) isComposite[i] = candidate;
        hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
        k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
      }
    }

    ascii += '\x80';
    while ((ascii.length % 64) - 56) ascii += '\x00';
    for (let i = 0; i < ascii.length; i++) {
      const j = ascii.charCodeAt(i);
      if (j >> 8) return '';
      words[i >> 2] |= j << (((3 - i) % 4) * 8);
    }
    words[words.length] = (asciiBitLength / maxWord) | 0;
    words[words.length] = asciiBitLength;

    for (let j = 0; j < words.length;) {
      const w = words.slice(j, (j += 16));
      const oldHash = hash;
      hash = hash.slice(0, 8);

      for (let i = 0; i < 64; i++) {
        const w15 = w[i - 15];
        const w2 = w[i - 2];
        const a = hash[0];
        const e = hash[4];
        const temp1 = hash[7]
          + (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25))
          + ((e & hash[3]) ^ ((~e) & hash[5]))
          + k[i]
          + (w[i] = (i < 16) ? w[i] : (
            w[i - 16]
            + (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3))
            + w[i - 7]
            + (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))
          ) | 0);
        const temp2 = (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22))
          + ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));

        hash = [(temp1 + temp2) | 0].concat(hash);
        hash[4] = (hash[4] + temp1) | 0;
      }

      for (let i = 0; i < 8; i++) {
        hash[i] = (hash[i] + oldHash[i]) | 0;
      }
    }

    for (let i = 0; i < 8; i++) {
      for (let j = 3; j + 1; j--) {
        const b = (hash[i] >> (j * 8)) & 255;
        result += ((b < 16) ? '0' : '') + b.toString(16);
      }
    }
    return result;
  }

  function randomSaltHex() {
    const bytes = new Uint8Array(16);
    if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(bytes);
    else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
    return Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  async function makePasswordHash(password, salt) {
    const s = salt || randomSaltHex();
    const passwordHash = await sha256Hex(`${s}:${password}`);
    return { salt: s, passwordHash };
  }

  /* ===================== 예시 글 (비워 둠 — 빈 게시판으로 시작) ===================== */
  const SEED_POSTS = [];

  function isSeedPost(post) {
    if (!post) return false;
    return post.author_id === 'seed' || String(post.id || '').startsWith('seed_');
  }

  /* ===================== v2.22.0 😊 이모지 리액션 · 📎 댓글 사진 · 🔒 비밀 댓글 · ✏️ 댓글 수정 helpers ===================== */
  function emptyReactions() {
    const out = {};
    REACTION_EMOJIS.forEach((e) => { out[e] = { count: 0, active: false }; });
    return out;
  }
  function normalizeReactions(raw) {
    const out = emptyReactions();
    if (raw && typeof raw === 'object') {
      REACTION_EMOJIS.forEach((e) => {
        const st = raw[e] || {};
        out[e] = { count: Math.max(0, Number(st.count) || 0), active: Boolean(st.active) };
      });
    }
    return out;
  }
  function summarizeReactionRows(rows, myId) {
    const out = emptyReactions();
    const me = myId ? normalizeUserId(myId) : '';
    (Array.isArray(rows) ? rows : []).forEach((r) => {
      if (!r || !REACTION_EMOJIS.includes(r.emoji)) return;
      out[r.emoji].count += 1;
      if (me && normalizeUserId(r.account_id) === me) out[r.emoji].active = true;
    });
    return out;
  }
  function cleanCommentImagesInput(rawList) {
    const list = Array.isArray(rawList) ? rawList : [];
    if (list.length > COMMENT_IMAGE_LIMIT) throw apiError('too_many_images');
    return cleanImagesInput(list, COMMENT_IMAGE_LIMIT, COMMENT_IMAGES_TOTAL_MAX);
  }
  // 댓글 사진: 최대 900px · JPEG 로 더 가볍게 (라이트박스용 dataUrl + 목록용 thumb 480px)
  async function compressCommentImageFile(file) {
    const im = await compressImageFile(file);
    try {
      const img = await loadImageFromSrc(im.dataUrl);
      let out = null;
      const plans = [{ max: 900, q: 0.7 }, { max: 720, q: 0.6 }, { max: 560, q: 0.5 }, { max: 480, q: 0.42 }];
      for (const a of plans) {
        out = renderJpegDataUrl(img, a.max, a.q);
        if (out.url.length <= 600000) break;
      }
      if (out && validImageDataUrl(out.url)) {
        const thumb = (typeof im.thumb === 'string' && im.thumb) ? im.thumb : out.url;
        return { name: im.name, dataUrl: out.url, width: out.width, height: out.height, thumb };
      }
    } catch (e) { /* 원본 압축본 사용 */ }
    return { name: im.name, dataUrl: im.dataUrl, width: im.width, height: im.height, thumb: im.thumb || im.dataUrl };
  }
  function canEditComment(comment) {
    if (!comment || comment.deleted_at || comment.masked) return false;
    if (!state.session) return false;
    if (isAdminUser()) return true;
    return normalizeUserId(comment.author_id) === normalizeUserId(state.session.userId);
  }

  /* ===================== 미리보기 저장소 (localStorage) ===================== */
  function buildSeedData() {
    const data = {
      version: 3,
      nextPostId: 1,
      nextCommentId: 1,
      nextFileId: 1,
      posts: [],
      comments: [],
      likes: [],
      files: [],
      boards: cloneDefaultBoards()
    };
    SEED_POSTS.forEach((seed) => {
      const postId = data.nextPostId++;
      data.posts.push({
        id: postId,
        category: seed.category,
        title: seed.title,
        body: seed.body,
        nickname: seed.nickname,
        author_id: 'seed',
        created_at: new Date().toISOString()
      });
    });
    return data;
  }

  // 구버전(v2) 미리보기 저장값에서 예시 글(author_id='seed')만 걷어내고 남은 데이터를 물려받는다.
  function migrateLegacyPreviewDb() {
    let parsed = null;
    try {
      const raw = localStorage.getItem(LS.legacyData);
      if (raw) parsed = JSON.parse(raw);
    } catch (e) { parsed = null; }
    if (!parsed || !Array.isArray(parsed.posts)) {
      try { localStorage.removeItem(LS.legacyData); } catch (e) { /* 무시 */ }
      return null;
    }
    const seedPostIds = new Set(parsed.posts.filter(isSeedPost).map((p) => p.id));
    const data = {
      version: 3,
      nextPostId: Number(parsed.nextPostId) || 1,
      nextCommentId: Number(parsed.nextCommentId) || 1,
      nextFileId: Number(parsed.nextFileId) || 1,
      posts: parsed.posts.filter((p) => !seedPostIds.has(p.id)),
      comments: Array.isArray(parsed.comments) ? parsed.comments.filter((c) => !seedPostIds.has(c.post_id)) : [],
      likes: Array.isArray(parsed.likes) ? parsed.likes.filter((l) => !seedPostIds.has(l.post_id)) : [],
      files: Array.isArray(parsed.files) ? parsed.files.filter((f) => !seedPostIds.has(f.post_id)) : [],
      boards: Array.isArray(parsed.boards) ? parsed.boards : cloneDefaultBoards()
    };
    try {
      localStorage.setItem(LS.data, JSON.stringify(data));
      localStorage.removeItem(LS.legacyData);
    } catch (e) { /* 무시 */ }
    return data;
  }

  const previewDb = {
    memory: null,
    _readRaw() {
      if (this.memory) return this.memory;
      try {
        const raw = localStorage.getItem(LS.data);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (
            parsed && Array.isArray(parsed.posts) && Array.isArray(parsed.comments) &&
            Array.isArray(parsed.likes) && Array.isArray(parsed.files)
          ) {
            return parsed;
          }
        }
      } catch (e) { /* 손상된 저장값은 새로 시드 */ }
      const migrated = migrateLegacyPreviewDb();
      if (migrated) return migrated;
      const seeded = buildSeedData();
      try {
        localStorage.setItem(LS.data, JSON.stringify(seeded));
      } catch (e) {
        this.memory = seeded;
      }
      return seeded;
    },
    read() {
      const d = JSON.parse(JSON.stringify(this._readRaw()));
      // v2.20.0: 예전 저장값에도 수정 이력·댓글 좋아요 배열을 준비
      if (!Array.isArray(d.post_edits)) d.post_edits = [];
      if (!Array.isArray(d.comment_likes)) d.comment_likes = [];
      // v2.22.0: 글 이모지 리액션 배열
      if (!Array.isArray(d.post_reactions)) d.post_reactions = [];
      if (!Number.isFinite(Number(d.nextEditId))) d.nextEditId = d.post_edits.reduce((m, e) => Math.max(m, Number(e.id) || 0), 0) + 1;
      return d;
    },
    write(data) {
      if (this.memory) { this.memory = data; return; }
      try {
        localStorage.setItem(LS.data, JSON.stringify(data));
      } catch (e) {
        const isQuota = e && (
          e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
          e.code === 22 || e.code === 1014
        );
        if (isQuota) {
          const err = new Error('저장 공간이 부족해요.');
          err.code = 'QUOTA';
          throw err;
        }
        this.memory = data;
      }
    },
    reset() {
      this.memory = null;
      try { localStorage.removeItem(LS.data); } catch (e) { /* 무시 */ }
      const seeded = buildSeedData();
      this.write(seeded);
      return seeded;
    }
  };

  const previewAccounts = {
    memory: null,
    read() {
      if (this.memory) return JSON.parse(JSON.stringify(this.memory));
      try {
        const raw = localStorage.getItem(LS.accounts);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
      } catch (e) { return []; }
    },
    write(list) {
      if (this.memory) { this.memory = list; return; }
      try {
        localStorage.setItem(LS.accounts, JSON.stringify(list));
      } catch (e) {
        const isQuota = e && (e.name === 'QuotaExceededError' || e.code === 22);
        if (isQuota) {
          const err = new Error('저장 공간이 부족해요.');
          err.code = 'QUOTA';
          throw err;
        }
        this.memory = list;
      }
    }
  };

  /* 미리보기 모드 관리자 보안 오버라이드 (localStorage · 미리보기에서만 사용)
     · 관리자가 프로필에서 비밀번호·2차 비밀번호를 바꿔도 config.js 의 기본값을 건드리지 않고
       이 브라우저에만 바뀐 salt/hash 를 저장해 로그인 검증에 사용합니다. */
  const previewAdminSecurity = {
    read() {
      try {
        const raw = localStorage.getItem(LS.adminSecurity);
        const o = raw ? JSON.parse(raw) : null;
        return (o && typeof o === 'object' && !Array.isArray(o)) ? o : {};
      } catch (e) { return {}; }
    },
    write(obj) {
      try { localStorage.setItem(LS.adminSecurity, JSON.stringify(obj || {})); } catch (e) { /* 무시 */ }
    }
  };

  function adminSecurityState() {
    const o = previewAdminSecurity.read();
    return {
      salt: o.salt || ADMIN_SALT,
      passwordHash: String(o.passwordHash || ADMIN_PASSWORD_HASH || '').toLowerCase(),
      secondSalt: o.secondSalt || null,
      secondHash: o.secondHash ? String(o.secondHash).toLowerCase() : null
    };
  }

  /* 미리보기 모드 2차 비밀번호 로그인 챌린지 (메모리 · 5분 만료 · 1회용 · 5회 실패 제한) */
  const previewLoginChallenges = new Map();

  function issuePreviewSecondChallenge(userId) {
    const now = Date.now();
    for (const [k, v] of previewLoginChallenges) {
      if (v.expiresAt <= now) previewLoginChallenges.delete(k);
    }
    const ch = `ch-${randomSaltHex()}${randomSaltHex()}`;
    previewLoginChallenges.set(ch, { userId, expiresAt: now + 5 * 60 * 1000, attempts: 0 });
    const mine = Array.from(previewLoginChallenges.entries()).filter(([, v]) => v.userId === userId);
    if (mine.length > 5) mine.slice(0, mine.length - 5).forEach(([k]) => previewLoginChallenges.delete(k));
    return { ok: true, requiresSecondPassword: true, challengeToken: ch, expiresInSeconds: 300 };
  }

  /* 미리보기 모드 메모장 (localStorage) — 서버 public.memos 와 같은 모델/권한
     · 자기 메모만 보이고, 최고 관리자(dldydtjq159)는 모든 회원 메모 열람·수정·삭제 */
  const previewMemos = {
    read() {
      try {
        const raw = localStorage.getItem(LS.memos);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
      } catch (e) { return []; }
    },
    write(list) {
      try {
        localStorage.setItem(LS.memos, JSON.stringify(list));
      } catch (e) {
        const err = new Error('저장 공간이 부족해요.');
        err.code = 'QUOTA';
        throw err;
      }
    }
  };

  function previewMemoUuid() {
    try {
      if (window.crypto && typeof window.crypto.randomUUID === 'function') return window.crypto.randomUUID();
    } catch (e) { /* 폴백 */ }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = Math.floor(Math.random() * 16);
      const v = c === 'x' ? r : ((r & 0x3) | 0x8);
      return v.toString(16);
    });
  }

  /* 미리보기 모드 리뷰 자동 답글 설정 (localStorage) — 서버 public.review_auto_settings 와 같은 모델
     · { ownerId: { enabled, tone, reply_complaints, store_names, baemin_id, coupang_id, is_shop_in_shop, shop_in_shop_stores, connection_status, updated_at } }
     · 비밀번호는 저장하지 않습니다 (사장님 포털 아이디만) */
  const previewReview = {
    read() {
      try {
        const raw = localStorage.getItem(LS.reviewAuto);
        const parsed = raw ? JSON.parse(raw) : {};
        return (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : {};
      } catch (e) { return {}; }
    },
    write(map) {
      try {
        localStorage.setItem(LS.reviewAuto, JSON.stringify(map || {}));
      } catch (e) {
        const err = new Error('저장 공간이 부족해요.');
        err.code = 'QUOTA';
        throw err;
      }
    }
  };

  function previewFileToClient(f) {
    if (!f) return null;
    return {
      id: f.id,
      file_name: f.file_name,
      mime_type: f.mime_type,
      size_bytes: f.size_bytes,
      created_at: f.created_at,
      url: f.data_url
    };
  }

  // v2.14.3 미리보기 모드: 7일 지난 휴지통 글을 영구 삭제(댓글·좋아요·첨부 cascade)하고 삭제한 개수 반환
  function previewPurgeExpiredTrash(db) {
    const cutoff = Date.now() - TRASH_RETENTION_DAYS * 86400000;
    const expired = new Set((db.posts || [])
      .filter((p) => p.deleted_at && new Date(p.deleted_at).getTime() < cutoff)
      .map((p) => p.id));
    if (!expired.size) return 0;
    db.posts = db.posts.filter((p) => !expired.has(p.id));
    db.comments = db.comments.filter((c) => !expired.has(c.post_id));
    db.likes = db.likes.filter((l) => !expired.has(l.post_id));
    db.files = db.files.filter((f) => !expired.has(f.post_id));
    return expired.size;
  }

  /* ===================== v2.24.0 미리보기 저장소 — ⏱️ 출퇴근 · 🎟️ 가입코드 · 📣 전체 공지 =====================
     · Supabase 모드에서는 서버 테이블/RPC 를 쓰고, 미리보기 모드에서는 같은 모양의 데이터를 localStorage 에 둡니다. */
  const previewAttendance = {
    read() {
      try {
        const raw = localStorage.getItem(LS.attendance);
        const arr = raw ? JSON.parse(raw) : [];
        return Array.isArray(arr) ? arr : [];
      } catch (e) { return []; }
    },
    write(list) {
      try { localStorage.setItem(LS.attendance, JSON.stringify(Array.isArray(list) ? list : [])); } catch (e) { /* 무시 */ }
    }
  };
  /* v2.28.0 미리보기 급여 설정 — 계정별 {hourly_wage, weekly_holiday_pay, tax_withhold} (localStorage bossTalk.payroll.v1) */
  const previewPayroll = {
    read() {
      try {
        const raw = localStorage.getItem(LS.payroll);
        const o = raw ? JSON.parse(raw) : {};
        return (o && typeof o === 'object' && !Array.isArray(o)) ? o : {};
      } catch (e) { return {}; }
    },
    write(map) {
      try { localStorage.setItem(LS.payroll, JSON.stringify(map || {})); } catch (e) { /* 무시 */ }
    }
  };
  function previewPayrollFor(uid) {
    const id = normalizeUserId(uid);
    const saved = previewPayroll.read()[id];
    if (saved && typeof saved === 'object') return attPayrollNormalize(saved);
    if (id === ADMIN_ID) return attPayrollNormalize({});
    const acc = previewAccounts.read().find((a) => a.userId === id);
    return attPayrollNormalize(acc || {});
  }
  const previewSignupCodes = {
    read() {
      try {
        const raw = localStorage.getItem(LS.signupCodes);
        const arr = raw ? JSON.parse(raw) : [];
        return Array.isArray(arr) ? arr : [];
      } catch (e) { return []; }
    },
    write(list) {
      try { localStorage.setItem(LS.signupCodes, JSON.stringify(Array.isArray(list) ? list : [])); } catch (e) { /* 무시 */ }
    }
  };
  const previewNotices = {
    read() {
      try {
        const raw = localStorage.getItem(LS.notices);
        const arr = raw ? JSON.parse(raw) : [];
        return Array.isArray(arr) ? arr : [];
      } catch (e) { return []; }
    },
    write(list) {
      try { localStorage.setItem(LS.notices, JSON.stringify(Array.isArray(list) ? list : [])); } catch (e) { /* 무시 */ }
    }
  };
  function previewMaskCode(code) {
    const c = String(code || '');
    if (!c) return '';
    if (c.length <= 2) return '*'.repeat(c.length);
    return c.slice(0, 1) + '*'.repeat(Math.max(1, c.length - 2)) + c.slice(-1);
  }
  function previewAttNextDayIso(dateStr) {
    return new Date(`${addDaysToDateStr(dateStr, 1)}T00:00:00+09:00`).toISOString();
  }
  function previewAttMinutesOf(rec, today, nowIso) {
    const inMs = new Date(rec.clockIn).getTime();
    let outMs;
    if (rec.clockOut) outMs = new Date(rec.clockOut).getTime();
    else if (rec.workDate >= today) outMs = new Date(nowIso).getTime();
    else outMs = new Date(previewAttNextDayIso(rec.workDate)).getTime();
    return Math.max(0, Math.floor((outMs - inMs) / 60000));
  }
  function previewAttRow(rec, today) {
    const acc = rec.accountId === ADMIN_ID ? { nickname: ADMIN_NICKNAME } : previewAccounts.read().find((a) => a.userId === rec.accountId);
    const nowIso = new Date().toISOString();
    return {
      id: rec.id, account_id: rec.accountId, nickname: (acc && acc.nickname) || rec.accountId,
      work_date: rec.workDate, clock_in: rec.clockIn, clock_out: rec.clockOut || null,
      minutes: previewAttMinutesOf(rec, today, nowIso), memo: rec.memo || '', working: !rec.clockOut,
      edit_reason: rec.editReason || '', updated_at: rec.updatedAt || null, updated_by: rec.updatedBy || ''
    };
  }
  function previewAttSummary(uid, list) {
    const today = kstTodayStr();
    const nowIso = new Date().toISOString();
    const ym = today.slice(0, 7);
    const mine = list.filter((r) => r.accountId === uid);
    const todays = mine.filter((r) => r.workDate === today).sort((a, b) => (a.clockIn < b.clockIn ? -1 : 1));
    const month = mine.filter((r) => String(r.workDate).slice(0, 7) === ym && r.workDate <= today);
    const daySet = new Set(month.map((r) => r.workDate));
    const working = todays.some((r) => !r.clockOut);
    const clockOuts = todays.filter((r) => r.clockOut).map((r) => r.clockOut).sort();
    const openRec = todays.filter((r) => !r.clockOut).pop();
    return {
      today: {
        date: today,
        working,
        clock_in: todays.length ? todays[0].clockIn : null,
        clock_out: working ? null : (clockOuts.length ? clockOuts[clockOuts.length - 1] : null),
        minutes: todays.reduce((sum, r) => sum + previewAttMinutesOf(r, today, nowIso), 0),
        memo: (openRec && openRec.memo) || (todays.length ? (todays[todays.length - 1].memo || '') : '')
      },
      month: {
        year_month: ym,
        work_days: daySet.size,
        total_minutes: month.reduce((sum, r) => sum + previewAttMinutesOf(r, today, nowIso), 0)
      }
    };
  }

  /* ===================== 저장소 어댑터: 미리보기 ===================== */
  const previewApi = {
    async listPosts(clientId) {
      const db = previewDb.read();
      const role = currentRole();
      const liked = new Set(db.likes.filter((l) => l.client_id === clientId).map((l) => l.post_id));
      const likeCounts = new Map();
      db.likes.forEach((l) => likeCounts.set(l.post_id, (likeCounts.get(l.post_id) || 0) + 1));
      const commentCounts = new Map();
      db.comments.forEach((c) => commentCounts.set(c.post_id, (commentCounts.get(c.post_id) || 0) + 1));
      const filesByPost = new Map();
      db.files.forEach((f) => filesByPost.set(f.post_id, f));
      return db.posts
        .filter((p) => !p.deleted_at)
        .map((p) => ({
          id: p.id,
          category: normalizeCategory(p.category),
          title: p.title,
          body: p.body,
          nickname: p.nickname,
          author_id: p.author_id || '',
          created_at: p.created_at,
          images: Array.isArray(p.images) ? p.images : [],
          read_role: validRole(p.read_role, true),
          comment_role: validRole(p.comment_role, false),
          link_url: sanitizeLinkUrl(p.link_url) || null,
          link_label: sanitizeLinkUrl(p.link_url) ? (String(p.link_label || '').trim() || null) : null,
          is_private: Boolean(p.is_private),
          likeCount: likeCounts.get(p.id) || 0,
          commentCount: commentCounts.get(p.id) || 0,
          viewCount: Number(p.view_count) || 0,
          liked: liked.has(p.id),
          file: previewFileToClient(filesByPost.get(p.id))
        }))
        .filter((p) => canViewPost(p, role))
        .sort((a, b) => (new Date(b.created_at) - new Date(a.created_at)) || (b.id - a.id));
    },

    async getPost(id, clientId) {
      const db = previewDb.read();
      const role = currentRole();
      const p = db.posts.find((x) => x.id === id);
      if (!p || p.deleted_at) return null;
      const mapped = {
        id: p.id,
        category: normalizeCategory(p.category),
        title: p.title,
        body: p.body,
        nickname: p.nickname,
        author_id: p.author_id || '',
        created_at: p.created_at,
        images: Array.isArray(p.images) ? p.images : [],
        read_role: validRole(p.read_role, true),
        comment_role: validRole(p.comment_role, false),
        link_url: sanitizeLinkUrl(p.link_url) || null,
        link_label: sanitizeLinkUrl(p.link_url) ? (String(p.link_label || '').trim() || null) : null,
        is_private: Boolean(p.is_private),
        viewCount: Number(p.view_count) || 0,
        file: previewFileToClient(db.files.find((f) => f.post_id === id))
      };
      const likes = db.likes.filter((l) => l.post_id === id);
      mapped.likeCount = likes.length;
      mapped.liked = likes.some((l) => l.client_id === clientId);
      // v2.20.0 🔒 비밀글: 작성자·관리자가 아니면 서버(RLS)처럼 '없는 글'로
      if (mapped.is_private && !canViewPost(mapped, role)) return null;
      if (!canViewPost(mapped, role)) {
        mapped.commentCount = 0;
        return { post: mapped, comments: [] };
      }
      const commentLikes = Array.isArray(db.comment_likes) ? db.comment_likes : [];
      const myId = state.session ? normalizeUserId(state.session.userId) : '';
      // v2.22.0 😊 글 이모지 리액션 요약 (counts + 내가 누른 것)
      const rxRows = (Array.isArray(db.post_reactions) ? db.post_reactions : []).filter((r) => Number(r.post_id) === Number(id));
      mapped.reactions = summarizeReactionRows(rxRows, myId);
      const postAuthorId = normalizeUserId(p.author_id || '');
      const comments = db.comments
        .filter((c) => c.post_id === id)
        .sort((a, b) => (new Date(a.created_at) - new Date(b.created_at)) || (a.id - b.id))
        .map((c) => {
          const isPriv = Boolean(c.is_private);
          const isDeleted = Boolean(c.deleted_at);
          // v2.22.0 🔒 비밀 댓글: 댓글 작성자 · 원글 작성자 · 관리자만 내용을 봅니다 (서버 list_comments_as 와 같은 규칙)
          const canRead = !isPriv || isDeleted || role === 'admin'
            || (Boolean(myId) && normalizeUserId(c.author_id) === myId)
            || (Boolean(myId) && postAuthorId === myId);
          if (!canRead) {
            return {
              id: c.id,
              post_id: c.post_id,
              body: '',
              nickname: '',
              author_id: '',
              created_at: c.created_at,
              updated_at: null,
              parent_id: c.parent_id || null,
              deleted_at: null,
              is_private: true,
              masked: true,
              images: [],
              likeCount: 0,
              liked: false
            };
          }
          return {
            id: c.id,
            post_id: c.post_id,
            body: c.body,
            nickname: c.nickname,
            author_id: c.author_id || '',
            created_at: c.created_at,
            updated_at: c.updated_at || null,
            parent_id: c.parent_id || null,
            deleted_at: c.deleted_at || null,
            is_private: isPriv,
            masked: false,
            images: Array.isArray(c.images) ? c.images : [],
            likeCount: commentLikes.filter((l) => l.comment_id === c.id).length,
            liked: Boolean(myId) && commentLikes.some((l) => l.comment_id === c.id && normalizeUserId(l.account_id) === myId)
          };
        });
      mapped.commentCount = comments.length;
      return { post: mapped, comments };
    },

    // v2.17.0 조회수 1 증가 (미리보기 — localStorage · 세션당 1회는 호출부에서 보장)
    async incrementPostView(id) {
      const db = previewDb.read();
      const p = db.posts.find((x) => x.id === Number(id) && !x.deleted_at);
      if (!p) return null;
      p.view_count = (Number(p.view_count) || 0) + 1;
      previewDb.write(db);
      return p.view_count;
    },

    // v2.17.0 @멘션 알림: 내 닉네임(@닉네임)이 들어간 댓글을 모아옵니다(미리보기 — localStorage)
    async listMentionComments(nickname) {
      const nick = String(nickname || '').trim();
      if (!nick) return [];
      const db = previewDb.read();
      const role = currentRole();
      const needle = `@${nick}`.toLowerCase();
      const allowed = new Set(db.posts.filter((p) => !p.deleted_at && canViewPost({
        category: normalizeCategory(p.category),
        read_role: validRole(p.read_role, true),
        author_id: p.author_id || ''
      }, role)).map((p) => p.id));
      return db.comments
        .filter((c) => allowed.has(c.post_id) && String(c.body || '').toLowerCase().includes(needle))
        .map((c) => ({
          id: c.id,
          post_id: c.post_id,
          body: c.body,
          nickname: c.nickname,
          author_id: c.author_id || '',
          created_at: c.created_at,
          parent_id: c.parent_id || null
        }))
        .sort((a, b) => (new Date(b.created_at) - new Date(a.created_at)) || (b.id - a.id));
    },

    // v2.16.0 알림: 내 글들에 달린 댓글을 한 번에 모아옵니다(미리보기 — localStorage)
    async listCommentsForPosts(postIds) {
      const ids = new Set((Array.isArray(postIds) ? postIds : []).map((x) => Number(x)).filter((n) => Number.isFinite(n)));
      if (!ids.size) return [];
      const db = previewDb.read();
      const role = currentRole();
      const allowed = new Set(db.posts.filter((p) => ids.has(p.id) && !p.deleted_at && canViewPost({
        category: normalizeCategory(p.category),
        read_role: validRole(p.read_role, true),
        author_id: p.author_id || ''
      }, role)).map((p) => p.id));
      return db.comments
        .filter((c) => allowed.has(c.post_id))
        .map((c) => ({
          id: c.id,
          post_id: c.post_id,
          body: c.body,
          nickname: c.nickname,
          author_id: c.author_id || '',
          created_at: c.created_at,
          parent_id: c.parent_id || null
        }))
        .sort((a, b) => (new Date(b.created_at) - new Date(a.created_at)) || (b.id - a.id));
    },

    async createPost(input) {
      const session = state.session;
      if (!session || !session.userId) throw apiError('invalid_token');
      const role = currentRole();
      const category = normalizeCategory(input.category);
      if (!canWriteBoard(category, role)) throw apiError('write_forbidden');
      const vTitle = String(input.title == null ? '' : input.title).trim();
      const vBody = String(input.body == null ? '' : input.body);
      if (!vBody.trim() || vBody.length > 5000) throw apiError('invalid_body');
      const finalTitle = vTitle || vBody.replace(/\s+/g, ' ').trim().slice(0, 60);
      if (finalTitle.length < 1 || finalTitle.length > 80) throw apiError('invalid_title');
      const images = cleanImagesInput(input.images, boardMaxImages(category));

      const readIn = String(input.read_role == null ? '' : input.read_role).trim().toLowerCase();
      let readRole = null;
      if (readIn && readIn !== 'board') {
        if (!validRole(readIn, true)) throw apiError('invalid_role');
        if (role !== 'admin' && (roleRankOf(readIn) < roleRankOf(boardReadRole(category)) || roleRankOf(readIn) > roleRankOf(role))) {
          throw apiError('forbidden_read_role');
        }
        readRole = readIn;
      }
      const commentIn = String(input.comment_role == null ? '' : input.comment_role).trim().toLowerCase();
      let commentRole = null;
      if (commentIn && commentIn !== 'board') {
        if (!validRole(commentIn, false)) throw apiError('invalid_role');
        if (role !== 'admin' && (roleRankOf(commentIn) < roleRankOf(boardCommentRole(category)) || roleRankOf(commentIn) > roleRankOf(role))) {
          throw apiError('forbidden_comment_role');
        }
        commentRole = commentIn;
      }

      const linkRaw = String(input.link_url == null ? '' : input.link_url).trim();
      let linkUrl = null;
      let linkLabel = null;
      if (linkRaw) {
        linkUrl = sanitizeLinkUrl(linkRaw);
        if (!linkUrl) throw apiError('invalid_link_url');
        const lb = String(input.link_label == null ? '' : input.link_label).trim();
        if (lb.length > LINK_LABEL_MAX) throw apiError('invalid_link_label');
        linkLabel = lb || null;
      }

      const db = previewDb.read();
      const postId = db.nextPostId++;
      const createdAt = new Date().toISOString();
      const post = {
        id: postId,
        category,
        title: finalTitle,
        body: vBody,
        nickname: session.nickname || session.userId,
        author_id: session.userId,
        created_at: createdAt,
        images,
        read_role: readRole,
        comment_role: commentRole,
        link_url: linkUrl,
        link_label: linkLabel,
        is_private: Boolean(input.is_private)
      };
      db.posts.push(post);
      let fileRecord = null;
      if (input.file) {
        fileRecord = {
          id: db.nextFileId++,
          post_id: postId,
          file_name: input.file.name,
          mime_type: input.file.mime,
          size_bytes: input.file.size,
          data_url: input.file.dataUrl,
          created_at: createdAt
        };
        db.files.push(fileRecord);
      }
      previewDb.write(db);
      return {
        id: post.id,
        category: post.category,
        title: post.title,
        body: post.body,
        nickname: post.nickname,
        author_id: post.author_id,
        created_at: post.created_at,
        images: post.images,
        read_role: post.read_role,
        comment_role: post.comment_role,
        link_url: post.link_url,
        link_label: post.link_label,
        is_private: Boolean(post.is_private),
        likeCount: 0,
        commentCount: 0,
        viewCount: 0,
        liked: false,
        file: previewFileToClient(fileRecord)
      };
    },

    async updatePost(id, input, session) {
      if (!session) return { ok: false, reason: 'forbidden' };
      const db = previewDb.read();
      const post = db.posts.find((p) => p.id === id);
      if (!post || post.deleted_at) return { ok: false, reason: 'not_found' };
      const allowed = isAdminUser(session) || session.userId === post.author_id;
      if (!allowed) return { ok: false, reason: 'forbidden' };
      const role = currentRole();
      const category = normalizeCategory(post.category);
      const vTitle = String(input.title == null ? '' : input.title).trim();
      const vBody = String(input.body == null ? '' : input.body);
      if (!vBody.trim() || vBody.length > 5000) return { ok: false, reason: 'invalid_body' };
      const finalTitle = vTitle || vBody.replace(/\s+/g, ' ').trim().slice(0, 60);
      if (finalTitle.length < 1 || finalTitle.length > 80) return { ok: false, reason: 'invalid_title' };

      let images = Array.isArray(post.images) ? post.images : [];
      if (input.images !== undefined && input.images !== null) {
        try { images = cleanImagesInput(input.images, boardMaxImages(category)); }
        catch (e) { return { ok: false, reason: e.reason || 'invalid_image' }; }
      }

      let readRole = validRole(post.read_role, true);
      if (input.read_role !== undefined) {
        if (input.read_role === null || input.read_role === '' || input.read_role === 'board') readRole = null;
        else {
          const r = String(input.read_role).toLowerCase();
          if (!validRole(r, true)) return { ok: false, reason: 'invalid_role' };
          if (role !== 'admin' && (roleRankOf(r) < roleRankOf(boardReadRole(category)) || roleRankOf(r) > roleRankOf(role))) {
            return { ok: false, reason: 'forbidden_read_role' };
          }
          readRole = r;
        }
      }
      let commentRole = validRole(post.comment_role, false);
      if (input.comment_role !== undefined) {
        if (input.comment_role === null || input.comment_role === '' || input.comment_role === 'board') commentRole = null;
        else {
          const r = String(input.comment_role).toLowerCase();
          if (!validRole(r, false)) return { ok: false, reason: 'invalid_role' };
          if (role !== 'admin' && (roleRankOf(r) < roleRankOf(boardCommentRole(category)) || roleRankOf(r) > roleRankOf(role))) {
            return { ok: false, reason: 'forbidden_comment_role' };
          }
          commentRole = r;
        }
      }

      let linkUrl = sanitizeLinkUrl(post.link_url) || null;
      let linkLabel = linkUrl ? (String(post.link_label || '').trim() || null) : null;
      if (input.link_url !== undefined) {
        const raw = String(input.link_url == null ? '' : input.link_url).trim();
        if (!raw) { linkUrl = null; linkLabel = null; }
        else {
          linkUrl = sanitizeLinkUrl(raw);
          if (!linkUrl) return { ok: false, reason: 'invalid_link_url' };
          const lb = String(input.link_label == null ? '' : input.link_label).trim();
          if (lb.length > LINK_LABEL_MAX) return { ok: false, reason: 'invalid_link_label' };
          linkLabel = lb || null;
        }
      } else if (input.link_label !== undefined) {
        const lb = String(input.link_label == null ? '' : input.link_label).trim();
        if (lb.length > LINK_LABEL_MAX) return { ok: false, reason: 'invalid_link_label' };
        linkLabel = lb || null;
      }

      // v2.20.0 🔒 비밀글 (undefined = 유지)
      if (input.is_private !== undefined) post.is_private = Boolean(input.is_private);
      // v2.20.0 🗂️ 수정 이력 — 제목·본문이 실제로 바뀔 때만 수정 전 내용을 남깁니다
      if (finalTitle !== post.title || vBody !== post.body) {
        if (!Array.isArray(db.post_edits)) db.post_edits = [];
        db.post_edits.push({
          id: db.nextEditId ? db.nextEditId++ : (db.post_edits.length + 1),
          post_id: post.id,
          title: post.title,
          body: post.body,
          edited_by: session.userId || '',
          edited_by_nickname: session.nickname || session.userId || '',
          created_at: new Date().toISOString()
        });
      }
      post.title = finalTitle;
      post.body = vBody;
      post.images = images;
      post.read_role = readRole;
      post.comment_role = commentRole;
      post.link_url = linkUrl;
      post.link_label = linkLabel;
      previewDb.write(db);
      return {
        ok: true,
        id: post.id,
        category: post.category,
        title: post.title,
        body: post.body,
        created_at: post.created_at,
        images: post.images,
        read_role: post.read_role || null,
        comment_role: post.comment_role || null,
        link_url: post.link_url || null,
        link_label: post.link_label || null,
        is_private: Boolean(post.is_private)
      };
    },

    // v2.14.3 글 삭제 = 소프트 삭제(휴지통 이동) — 서버 delete_post_as 와 같은 모델
    async deletePost(id, session) {
      const db = previewDb.read();
      const post = db.posts.find((p) => p.id === id);
      if (!post || post.deleted_at) return { ok: false, reason: 'not_found' };
      const allowed = session && (session.role === 'admin' || session.userId === post.author_id);
      if (!allowed) return { ok: false, reason: 'forbidden' };
      previewPurgeExpiredTrash(db);
      post.deleted_at = new Date().toISOString();
      post.deleted_by_user_id = session.userId;
      post.deleted_by_nickname = session.nickname || session.userId;
      previewDb.write(db);
      return { ok: true };
    },

    /* ----- 휴지통 (미리보기 모드 · 최고 관리자 전용 · 서버 RPC 와 같은 모델) ----- */
    async listTrashPosts(session) {
      if (!session || !session.userId) return { ok: false, reason: 'invalid_token' };
      if (!isOwnerId(session.userId)) return { ok: false, reason: 'forbidden' };
      const db = previewDb.read();
      const purged = previewPurgeExpiredTrash(db);
      if (purged) previewDb.write(db);
      const now = Date.now();
      const posts = db.posts
        .filter((p) => p.deleted_at)
        .map((p) => {
          const exp = new Date(p.deleted_at).getTime() + TRASH_RETENTION_DAYS * 86400000;
          const daysLeft = Math.max(1, Math.min(TRASH_RETENTION_DAYS, Math.ceil((exp - now) / 86400000) || 1));
          const f = db.files.find((x) => x.post_id === p.id);
          return {
            id: p.id,
            category: p.category,
            title: p.title,
            body: p.body,
            nickname: p.nickname,
            author_id: p.author_id || '',
            created_at: p.created_at,
            deleted_at: p.deleted_at,
            deleted_by_user_id: p.deleted_by_user_id || '',
            deleted_by_nickname: p.deleted_by_nickname || '',
            expires_at: new Date(exp).toISOString(),
            days_left: daysLeft,
            file: previewFileToClient(f)
          };
        })
        .sort((a, b) => (new Date(b.deleted_at) - new Date(a.deleted_at)) || (b.id - a.id));
      return { ok: true, posts, count: posts.length, purged };
    },

    async restoreTrashPost(session, id) {
      if (!session || !session.userId) return { ok: false, reason: 'invalid_token' };
      if (!isOwnerId(session.userId)) return { ok: false, reason: 'forbidden' };
      const db = previewDb.read();
      previewPurgeExpiredTrash(db);
      const post = db.posts.find((p) => p.id === Number(id));
      if (!post) { previewDb.write(db); return { ok: false, reason: 'not_found' }; }
      if (!post.deleted_at) { previewDb.write(db); return { ok: false, reason: 'not_in_trash' }; }
      post.deleted_at = null;
      post.deleted_by_user_id = null;
      post.deleted_by_nickname = null;
      previewDb.write(db);
      return { ok: true, id: post.id, category: post.category, title: post.title };
    },

    async permanentlyDeleteTrashPost(session, id) {
      if (!session || !session.userId) return { ok: false, reason: 'invalid_token' };
      if (!isOwnerId(session.userId)) return { ok: false, reason: 'forbidden' };
      const db = previewDb.read();
      previewPurgeExpiredTrash(db);
      const post = db.posts.find((p) => p.id === Number(id));
      if (!post) { previewDb.write(db); return { ok: false, reason: 'not_found' }; }
      if (!post.deleted_at) { previewDb.write(db); return { ok: false, reason: 'not_in_trash' }; }
      db.posts = db.posts.filter((p) => p.id !== post.id);
      db.comments = db.comments.filter((c) => c.post_id !== post.id);
      db.likes = db.likes.filter((l) => l.post_id !== post.id);
      db.files = db.files.filter((f) => f.post_id !== post.id);
      previewDb.write(db);
      return { ok: true, id: post.id };
    },

    async emptyTrash(session) {
      if (!session || !session.userId) return { ok: false, reason: 'invalid_token' };
      if (!isOwnerId(session.userId)) return { ok: false, reason: 'forbidden' };
      const db = previewDb.read();
      previewPurgeExpiredTrash(db);
      const ids = new Set(db.posts.filter((p) => p.deleted_at).map((p) => p.id));
      db.posts = db.posts.filter((p) => !p.deleted_at);
      db.comments = db.comments.filter((c) => !ids.has(c.post_id));
      db.likes = db.likes.filter((l) => !ids.has(l.post_id));
      db.files = db.files.filter((f) => !ids.has(f.post_id));
      previewDb.write(db);
      return { ok: true, deleted: ids.size };
    },

    async createComment(input) {
      const session = state.session;
      if (!session || !session.userId) throw apiError('invalid_token');
      const db = previewDb.read();
      const post = db.posts.find((p) => p.id === input.post_id && !p.deleted_at);
      if (!post) throw apiError('not_found');
      const role = currentRole();
      const mapped = { category: normalizeCategory(post.category), read_role: validRole(post.read_role, true) };
      if (!canViewPost(mapped, role)) throw apiError('not_found');
      const need = validRole(post.comment_role, false) || boardCommentRole(normalizeCategory(post.category));
      if (roleRankOf(role) < roleRankOf(need)) throw apiError('comment_forbidden', { requiredRole: need });
      const body = String(input.body || '').trim();
      if (!body || body.length > 500) throw apiError('invalid_body');
      // v2.22.0 📎 댓글 사진 (최대 3장) · 🔒 비밀 댓글
      const images = cleanCommentImagesInput(input.images || []);
      const isPrivate = Boolean(input.is_private);
      // v2.20.0 💬 대댓글: 같은 글의 살아 있는 댓글에만 · 답글의 답글은 최상위 부모 댓글에 붙임
      let parentId = null;
      if (input.parent_id != null) {
        const parent = db.comments.find((c) => c.id === Number(input.parent_id));
        if (!parent || parent.post_id !== input.post_id || parent.deleted_at) throw apiError('invalid_parent');
        // v2.22.0 🔒 볼 수 없는 비밀 댓글에는 답글을 달 수 없음 (서버 create_comment_as 와 같은 규칙)
        const myIdv = normalizeUserId(session.userId);
        const parentReadable = !parent.is_private || role === 'admin'
          || normalizeUserId(parent.author_id) === myIdv || normalizeUserId(post.author_id || '') === myIdv;
        if (!parentReadable) throw apiError('invalid_parent');
        let root = parent;
        if (root.parent_id) {
          root = db.comments.find((c) => c.id === root.parent_id);
          if (!root || root.deleted_at) throw apiError('invalid_parent');
          const rootReadable = !root.is_private || role === 'admin'
            || normalizeUserId(root.author_id) === myIdv || normalizeUserId(post.author_id || '') === myIdv;
          if (!rootReadable) throw apiError('invalid_parent');
        }
        parentId = root.id;
      }
      const comment = {
        id: db.nextCommentId++,
        post_id: input.post_id,
        body,
        nickname: session.nickname || session.userId,
        author_id: session.userId,
        created_at: new Date().toISOString(),
        updated_at: null,
        parent_id: parentId,
        deleted_at: null,
        images,
        is_private: isPrivate
      };
      db.comments.push(comment);
      previewDb.write(db);
      return {
        id: comment.id,
        post_id: comment.post_id,
        body: comment.body,
        nickname: comment.nickname,
        author_id: comment.author_id,
        created_at: comment.created_at,
        updated_at: null,
        parent_id: comment.parent_id,
        deleted_at: null,
        images: comment.images,
        is_private: comment.is_private,
        masked: false,
        likeCount: 0,
        liked: false
      };
    },

    // v2.22.0 ✏️ 댓글 수정 (미리보기 — 본인 또는 관리자만 · p_images/p_is_private 생략 시 기존 값 유지)
    async updateComment(commentId, input) {
      const session = state.session;
      if (!session || !session.userId) return { ok: false, reason: 'invalid_token' };
      const db = previewDb.read();
      const comment = db.comments.find((c) => c.id === Number(commentId));
      if (!comment) return { ok: false, reason: 'not_found' };
      const post = db.posts.find((p) => p.id === comment.post_id && !p.deleted_at);
      if (!post) return { ok: false, reason: 'not_found' };
      const allowed = currentRole() === 'admin' || normalizeUserId(comment.author_id) === normalizeUserId(session.userId);
      if (!allowed) return { ok: false, reason: 'forbidden' };
      if (comment.deleted_at) return { ok: false, reason: 'deleted' };
      const body = String(input && input.body != null ? input.body : '').trim();
      if (!body || body.length > 500) return { ok: false, reason: 'invalid_body' };
      let images;
      try {
        images = (input && input.images !== undefined) ? cleanCommentImagesInput(input.images || []) : (Array.isArray(comment.images) ? comment.images : []);
      } catch (e) {
        return { ok: false, reason: (e && e.reason) || 'invalid_image' };
      }
      const isPrivate = (input && input.is_private !== undefined) ? Boolean(input.is_private) : Boolean(comment.is_private);
      comment.body = body;
      comment.images = images;
      comment.is_private = isPrivate;
      comment.updated_at = new Date().toISOString();
      previewDb.write(db);
      return {
        ok: true,
        comment: {
          id: comment.id,
          post_id: comment.post_id,
          body: comment.body,
          nickname: comment.nickname,
          author_id: comment.author_id,
          created_at: comment.created_at,
          updated_at: comment.updated_at,
          parent_id: comment.parent_id || null,
          deleted_at: null,
          images: comment.images,
          is_private: comment.is_private,
          masked: false
        }
      };
    },

    // v2.22.0 😊 글 이모지 리액션 토글 (미리보기 — 계정당 글·이모지 1개)
    async togglePostReaction(postId, emoji) {
      const session = state.session;
      if (!session || !session.userId) return { ok: false, reason: 'invalid_token' };
      const em = String(emoji || '');
      if (!REACTION_EMOJIS.includes(em)) return { ok: false, reason: 'invalid_emoji' };
      const db = previewDb.read();
      if (!Array.isArray(db.post_reactions)) db.post_reactions = [];
      const post = db.posts.find((p) => p.id === Number(postId) && !p.deleted_at);
      if (!post) return { ok: false, reason: 'not_found' };
      const mapped = { category: normalizeCategory(post.category), read_role: validRole(post.read_role, true), is_private: Boolean(post.is_private), author_id: post.author_id || '' };
      if (!canViewPost(mapped, currentRole())) return { ok: false, reason: 'not_found' };
      const me = normalizeUserId(session.userId);
      const idx = db.post_reactions.findIndex((r) => Number(r.post_id) === Number(postId) && normalizeUserId(r.account_id) === me && r.emoji === em);
      if (idx >= 0) db.post_reactions.splice(idx, 1);
      else db.post_reactions.push({ post_id: Number(postId), account_id: session.userId, emoji: em, created_at: new Date().toISOString() });
      previewDb.write(db);
      const rows = db.post_reactions.filter((r) => Number(r.post_id) === Number(postId));
      const counts = {};
      rows.forEach((r) => { counts[r.emoji] = (counts[r.emoji] || 0) + 1; });
      const active = rows.some((r) => normalizeUserId(r.account_id) === me && r.emoji === em);
      return { ok: true, post_id: Number(postId), emoji: em, active, count: counts[em] || 0, counts };
    },

    async deleteComment(id, session) {
      const db = previewDb.read();
      const comment = db.comments.find((c) => c.id === id);
      if (!comment) return { ok: false, reason: 'not_found' };
      const allowed = session && (session.role === 'admin' || session.userId === comment.author_id);
      if (!allowed) return { ok: false, reason: 'forbidden' };
      const kids = db.comments.filter((c) => c.parent_id === id).length;
      if (kids > 0) {
        // 답글이 남아 있으면 자리만 남기고 '삭제된 댓글이에요' 표시
        comment.body = '삭제된 댓글이에요';
        comment.deleted_at = comment.deleted_at || new Date().toISOString();
        if (Array.isArray(db.comment_likes)) db.comment_likes = db.comment_likes.filter((l) => l.comment_id !== id);
      } else {
        db.comments = db.comments.filter((c) => c.id !== id);
        if (Array.isArray(db.comment_likes)) db.comment_likes = db.comment_likes.filter((l) => l.comment_id !== id);
        if (comment.parent_id) {
          const parent = db.comments.find((c) => c.id === comment.parent_id);
          if (parent && parent.deleted_at && !db.comments.some((c) => c.parent_id === parent.id)) {
            db.comments = db.comments.filter((c) => c.id !== parent.id);
          }
        }
      }
      previewDb.write(db);
      return { ok: true };
    },

    // v2.20.0 👍 댓글 좋아요 (미리보기 — 계정당 댓글 1개 · 다시 누르면 취소)
    async toggleCommentLike(commentId) {
      const session = state.session;
      if (!session || !session.userId) return { ok: false, reason: 'invalid_token' };
      const db = previewDb.read();
      if (!Array.isArray(db.comment_likes)) db.comment_likes = [];
      const comment = db.comments.find((c) => c.id === Number(commentId));
      if (!comment || comment.deleted_at) return { ok: false, reason: 'not_found' };
      const post = db.posts.find((p) => p.id === comment.post_id && !p.deleted_at);
      if (!post) return { ok: false, reason: 'not_found' };
      const mapped = { category: normalizeCategory(post.category), read_role: validRole(post.read_role, true), is_private: Boolean(post.is_private), author_id: post.author_id || '' };
      if (!canViewPost(mapped, currentRole())) return { ok: false, reason: 'not_found' };
      const idx = db.comment_likes.findIndex((l) => l.comment_id === comment.id && normalizeUserId(l.account_id) === normalizeUserId(session.userId));
      if (idx >= 0) db.comment_likes.splice(idx, 1);
      else db.comment_likes.push({ comment_id: comment.id, account_id: session.userId, created_at: new Date().toISOString() });
      previewDb.write(db);
      const likes = db.comment_likes.filter((l) => l.comment_id === comment.id);
      return { ok: true, comment_id: comment.id, liked: likes.some((l) => normalizeUserId(l.account_id) === normalizeUserId(session.userId)), count: likes.length };
    },

    // v2.20.0 🗂️ 수정 이력 (미리보기 — 작성자·관리자만)
    async listPostEdits(postId, session) {
      if (!session || !session.userId) return { ok: false, reason: 'invalid_token' };
      const db = previewDb.read();
      const post = db.posts.find((p) => p.id === Number(postId) && !p.deleted_at);
      if (!post) return { ok: false, reason: 'not_found' };
      if (!(session.role === 'admin' || post.author_id === session.userId)) return { ok: false, reason: 'forbidden' };
      const edits = (Array.isArray(db.post_edits) ? db.post_edits : [])
        .filter((e) => e.post_id === post.id)
        .sort((a, b) => (new Date(b.created_at) - new Date(a.created_at)) || (b.id - a.id))
        .map((e) => ({ id: e.id, title: e.title, body: e.body, edited_by: e.edited_by || '', edited_by_nickname: e.edited_by_nickname || '', created_at: e.created_at }));
      return { ok: true, post_id: post.id, edits, count: edits.length };
    },

    // v2.20.0 💬 내 댓글에 달린 답글 (알림용 · 미리보기)
    async listRepliesToMe(userId) {
      const me = normalizeUserId(userId || '');
      if (!me) return [];
      const db = previewDb.read();
      const role = currentRole();
      const allowed = new Set(db.posts.filter((p) => !p.deleted_at && canViewPost({
        category: normalizeCategory(p.category),
        read_role: validRole(p.read_role, true),
        is_private: Boolean(p.is_private),
        author_id: p.author_id || ''
      }, role)).map((p) => p.id));
      const byId = new Map(db.comments.map((c) => [c.id, c]));
      return db.comments
        .filter((c) => c.parent_id && allowed.has(c.post_id) && normalizeUserId(c.author_id) !== me)
        .filter((c) => {
          const parent = byId.get(c.parent_id);
          return parent && normalizeUserId(parent.author_id) === me;
        })
        .map((c) => ({ id: c.id, post_id: c.post_id, body: c.body, nickname: c.nickname, author_id: c.author_id || '', created_at: c.created_at, parent_id: c.parent_id }))
        .sort((a, b) => (new Date(b.created_at) - new Date(a.created_at)) || (b.id - a.id));
    },

    async toggleLike(postId, clientId) {
      const db = previewDb.read();
      const idx = db.likes.findIndex((l) => l.post_id === postId && l.client_id === clientId);
      if (idx >= 0) db.likes.splice(idx, 1);
      else db.likes.push({ post_id: postId, client_id: clientId, created_at: new Date().toISOString() });
      previewDb.write(db);
      const likes = db.likes.filter((l) => l.post_id === postId);
      return { liked: likes.some((l) => l.client_id === clientId), count: likes.length };
    },

    /* ----- 게시판 (미리보기 모드: localStorage) ----- */
    async listBoards() {
      const db = previewDb.read();
      return sortBoards(Array.isArray(db.boards) ? db.boards : cloneDefaultBoards());
    },

    async addBoardAsAdmin(session, name, description, writable, parentName, settings) {
      if (!session || !isAdminUser(session)) return { ok: false, reason: 'forbidden' };
      const vName = String(name || '').trim();
      if (charLength(vName) < 1 || charLength(vName) > 12) return { ok: false, reason: 'invalid_name' };
      if (LOCKED_BOARD_NAMES.includes(vName)) return { ok: false, reason: 'locked' };
      const db = previewDb.read();
      const boards = Array.isArray(db.boards) ? db.boards.map((b) => normalizeBoardRow(b)) : cloneDefaultBoards();
      if (boards.some((b) => b.name === vName)) return { ok: false, reason: 'duplicate' };
      const parent = String(parentName || '').trim() || null;
      if (parent) {
        if (parent === vName) return { ok: false, reason: 'invalid_parent' };
        const p = boards.find((b) => b.name === parent);
        if (!p) return { ok: false, reason: 'parent_not_found' };
        let pLevel = 0;
        let cur = p;
        const seen = new Set([p.name]);
        while (cur && cur.parent_name && !seen.has(cur.parent_name)) {
          seen.add(cur.parent_name);
          pLevel += 1;
          cur = boards.find((b) => b.name === cur.parent_name);
          if (!cur) break;
        }
        if (pLevel >= MAX_BOARD_DEPTH) return { ok: false, reason: 'max_depth_exceeded' };
      }
      const st = settings && typeof settings === 'object' ? settings : {};
      const typeRaw = st.board_type === undefined || st.board_type === null || st.board_type === '' ? 'general' : String(st.board_type).toLowerCase();
      if (!BOARD_TYPE_VALUES.includes(typeRaw)) return { ok: false, reason: 'invalid_board_type' };
      const maxRaw = st.max_images === undefined || st.max_images === null || st.max_images === '' ? 5 : Number(st.max_images);
      if (!Number.isFinite(maxRaw) || maxRaw < 1 || maxRaw > MAX_IMAGE_LIMIT) return { ok: false, reason: 'invalid_max_images' };
      const readRole = validRole(st.read_role === undefined ? 'member' : st.read_role, true);
      const writeRole = validRole(st.write_role === undefined ? 'member' : st.write_role, false);
      const commentRole = validRole(st.comment_role === undefined ? 'member' : st.comment_role, false);
      if (!readRole || !writeRole || !commentRole) return { ok: false, reason: 'invalid_role' };
      const maxSort = boards.reduce((m, b) => Math.max(m, Number(b.sort_order) || 0), 0);
      const board = {
        name: vName,
        description: Array.from(String(description || '').trim()).slice(0, 80).join(''),
        sort_order: maxSort + 10,
        writable: writable !== false,
        parent_name: parent,
        created_at: new Date().toISOString(),
        board_type: typeRaw,
        max_images: Math.round(maxRaw),
        allow_files: typeRaw === 'files' ? true : Boolean(st.allow_files),
        read_role: readRole,
        write_role: writeRole,
        comment_role: commentRole
      };
      db.boards = sortBoards(boards.concat(board));
      previewDb.write(db);
      return { ok: true, board };
    },

    async updateBoardAsAdmin(session, name, settings) {
      if (!session || !isAdminUser(session)) return { ok: false, reason: 'forbidden' };
      const vName = String(name || '').trim();
      if (FIXED_TABS.includes(vName)) return { ok: false, reason: 'locked' };
      const db = previewDb.read();
      const boards = Array.isArray(db.boards) ? db.boards.map((b) => normalizeBoardRow(b)) : cloneDefaultBoards();
      const board = boards.find((b) => b.name === vName);
      if (!board) return { ok: false, reason: 'not_found' };
      const st = settings && typeof settings === 'object' ? settings : {};
      let type = board.board_type;
      if (st.board_type !== undefined && st.board_type !== null && st.board_type !== '') {
        type = String(st.board_type).toLowerCase();
        if (!BOARD_TYPE_VALUES.includes(type)) return { ok: false, reason: 'invalid_board_type' };
      }
      let maxImages = board.max_images;
      if (st.max_images !== undefined && st.max_images !== null && st.max_images !== '') {
        const m = Number(st.max_images);
        if (!Number.isFinite(m) || m < 1 || m > MAX_IMAGE_LIMIT) return { ok: false, reason: 'invalid_max_images' };
        maxImages = Math.round(m);
      }
      let readRole = board.read_role;
      if (st.read_role !== undefined && st.read_role !== null && st.read_role !== '') {
        readRole = validRole(st.read_role, true);
        if (!readRole) return { ok: false, reason: 'invalid_role' };
      }
      let writeRole = board.write_role;
      if (st.write_role !== undefined && st.write_role !== null && st.write_role !== '') {
        writeRole = validRole(st.write_role, false);
        if (!writeRole) return { ok: false, reason: 'invalid_role' };
      }
      let commentRole = board.comment_role;
      if (st.comment_role !== undefined && st.comment_role !== null && st.comment_role !== '') {
        commentRole = validRole(st.comment_role, false);
        if (!commentRole) return { ok: false, reason: 'invalid_role' };
      }
      board.board_type = type;
      board.max_images = maxImages;
      board.allow_files = type === 'files' ? true : (st.allow_files === undefined || st.allow_files === null ? board.allow_files : Boolean(st.allow_files));
      board.read_role = readRole;
      board.write_role = writeRole;
      board.comment_role = commentRole;
      if (st.description !== undefined && st.description !== null) board.description = Array.from(String(st.description).trim()).slice(0, 80).join('');
      if (st.writable !== undefined && st.writable !== null) board.writable = Boolean(st.writable);
      db.boards = sortBoards(boards);
      previewDb.write(db);
      return { ok: true, board };
    },

    async deleteBoardAsAdmin(session, name) {
      if (!session || session.role !== 'admin') return { ok: false, reason: 'forbidden' };
      const vName = String(name || '').trim();
      if (FIXED_TABS.includes(vName)) return { ok: false, reason: 'locked' };
      const db = previewDb.read();
      const boards = Array.isArray(db.boards) ? db.boards : cloneDefaultBoards();
      if (!boards.some((b) => b.name === vName)) return { ok: false, reason: 'not_found' };
      const childCount = boards.filter((b) => b.parent_name === vName).length;
      if (childCount > 0) return { ok: false, reason: 'has_children', child_count: childCount };
      const deletedIds = new Set(db.posts.filter((p) => normalizeCategory(p.category) === vName).map((p) => p.id));
      db.posts = db.posts.filter((p) => !deletedIds.has(p.id));
      db.comments = db.comments.filter((c) => !deletedIds.has(c.post_id));
      db.likes = db.likes.filter((l) => !deletedIds.has(l.post_id));
      db.files = db.files.filter((f) => !deletedIds.has(f.post_id));
      db.boards = boards.filter((b) => b.name !== vName);
      previewDb.write(db);
      return { ok: true, name: vName, deleted_posts_count: deletedIds.size };
    },

    async setBoardParentAsAdmin(session, name, parentName) {
      if (!session || session.role !== 'admin') return { ok: false, reason: 'forbidden' };
      const vName = String(name || '').trim();
      if (FIXED_TABS.includes(vName)) return { ok: false, reason: 'locked' };
      const db = previewDb.read();
      const boards = Array.isArray(db.boards) ? db.boards : cloneDefaultBoards();
      const board = boards.find((b) => b.name === vName);
      if (!board) return { ok: false, reason: 'not_found' };
      const parent = String(parentName || '').trim() || null;
      if (parent) {
        if (parent === vName) return { ok: false, reason: 'invalid_parent' };
        const p = boards.find((b) => b.name === parent);
        if (!p) return { ok: false, reason: 'parent_not_found' };
        // 순환 참조: 부모 또는 부모의 조상에 자기 자신이 있으면 거부
        let up = p;
        const seenUp = new Set();
        while (up) {
          if (up.name === vName) return { ok: false, reason: 'invalid_parent' };
          if (seenUp.has(up.name)) break;
          seenUp.add(up.name);
          up = up.parent_name ? boards.find((b) => b.name === up.parent_name) : null;
        }
        // 부모 레벨 계산
        let pLevel = 0;
        let cur = p;
        const seenLv = new Set([p.name]);
        while (cur && cur.parent_name && !seenLv.has(cur.parent_name)) {
          seenLv.add(cur.parent_name);
          pLevel += 1;
          cur = boards.find((b) => b.name === cur.parent_name);
          if (!cur) break;
        }
        // 본인 서브트리 높이 계산
        const heightOf = (root, guard) => {
          const kids = boards.filter((b) => b.parent_name === root && b.name !== root && !guard.has(b.name));
          if (!kids.length) return 0;
          return 1 + Math.max(...kids.map((k) => { guard.add(k.name); return heightOf(k.name, guard); }));
        };
        const height = heightOf(vName, new Set([vName]));
        if (pLevel + 1 + height > MAX_BOARD_DEPTH) return { ok: false, reason: 'max_depth_exceeded' };
      }
      board.parent_name = parent;
      db.boards = sortBoards(boards);
      previewDb.write(db);
      return { ok: true, name: vName, parent_name: parent };
    },

    async reorderBoardsAsAdmin(session, names) {
      if (!session || session.role !== 'admin') return { ok: false, reason: 'forbidden' };
      const wanted = Array.isArray(names) ? names.map((n) => String(n || '').trim()) : [];
      const db = previewDb.read();
      const boards = Array.isArray(db.boards) ? db.boards : cloneDefaultBoards();
      const next = [];
      wanted.forEach((name) => {
        const board = boards.find((b) => b.name === name);
        if (board && !next.some((b) => b.name === name)) next.push(Object.assign({}, board));
      });
      // names 에 빠진 게시판은 뒤에 기존 순서대로 붙입니다.
      sortBoards(boards).forEach((b) => {
        if (!next.some((n) => n.name === b.name)) next.push(Object.assign({}, b));
      });
      next.forEach((b, i) => { b.sort_order = (i + 1) * 10; });
      db.boards = sortBoards(next);
      previewDb.write(db);
      return { ok: true };
    },

    /* ----- 탭 표시 이름 (미리보기 모드: localStorage) ----- */
    async listTabLabels() {
      try {
        const raw = localStorage.getItem(LS.tabLabels);
        return normalizeTabLabels(raw ? JSON.parse(raw) : {});
      } catch (e) {
        return {};
      }
    },

    async renameBoardAsAdmin(session, targetKey, newLabel) {
      if (!session || session.role !== 'admin') return { ok: false, reason: 'forbidden' };
      const key = String(targetKey || '').trim();
      const label = String(newLabel || '').trim();
      const db = previewDb.read();
      const boards = Array.isArray(db.boards) ? db.boards : cloneDefaultBoards();
      if (!FIXED_TABS.includes(key) && !boards.some((b) => b.name === key)) {
        return { ok: false, reason: 'not_found' };
      }
      if (charLength(label) < 1 || charLength(label) > 16) return { ok: false, reason: 'invalid_name' };
      let labels = {};
      try {
        const raw = localStorage.getItem(LS.tabLabels);
        labels = normalizeTabLabels(raw ? JSON.parse(raw) : {});
      } catch (e) { labels = {}; }
      if (label === key) {
        delete labels[key];
        try { localStorage.setItem(LS.tabLabels, JSON.stringify(labels)); } catch (e) { /* 무시 */ }
        return { ok: true, target_key: key, label: key, reset: true };
      }
      const allKeys = FIXED_TABS.concat(boards.map((b) => b.name)).filter((k) => k !== key);
      for (let i = 0; i < allKeys.length; i++) {
        const other = allKeys[i];
        if ((labels[other] || other) === label) return { ok: false, reason: 'duplicate' };
      }
      labels[key] = label;
      try { localStorage.setItem(LS.tabLabels, JSON.stringify(labels)); } catch (e) { /* 무시 */ }
      return { ok: true, target_key: key, label, reset: false };
    },

    /* ----- 계정 ----- */
    async getAccountSalt(userId) {
      if (userId === ADMIN_ID) return adminSecurityState().salt || null;
      const acc = previewAccounts.read().find((a) => a.userId === userId);
      return acc ? acc.salt : null;
    },

    async loginAccount(userId, passwordHash) {
      const h = String(passwordHash || '').toLowerCase();
      if (userId === ADMIN_ID) {
        const st = adminSecurityState();
        if (!st.passwordHash || st.passwordHash !== h) return { ok: false, reason: 'invalid' };
        if (st.secondHash && st.secondSalt) return issuePreviewSecondChallenge(ADMIN_ID);
        return { ok: true, session: { userId: ADMIN_ID, nickname: ADMIN_NICKNAME, role: 'admin', token: 'local-admin' } };
      }
      const acc = previewAccounts.read().find((a) => a.userId === userId);
      if (!acc || String(acc.passwordHash).toLowerCase() !== h) {
        return { ok: false, reason: 'invalid' };
      }
      if (acc.secondHash && acc.secondSalt) return issuePreviewSecondChallenge(acc.userId);
      return {
        ok: true,
        session: {
          userId: acc.userId,
          nickname: acc.nickname,
          role: (acc.role === 'admin' || readAdminGrants().includes(acc.userId)) ? 'admin' : 'member',
          token: acc.token || `local-${acc.userId}`
        }
      };
    },

    /* 2차 비밀번호 검증 (미리보기) — 성공 시에만 세션 반환 */
    async verifySecondPassword(challengeToken, secondPassword) {
      const key = String(challengeToken || '');
      const ch = previewLoginChallenges.get(key);
      if (!ch) return { ok: false, reason: 'invalid_challenge' };
      if (ch.expiresAt <= Date.now()) {
        previewLoginChallenges.delete(key);
        return { ok: false, reason: 'challenge_expired' };
      }
      if (ch.attempts >= 5) {
        previewLoginChallenges.delete(key);
        return { ok: false, reason: 'too_many_attempts', attemptsLeft: 0 };
      }
      let secondSalt = null;
      let secondHash = null;
      let info = null;
      if (ch.userId === ADMIN_ID) {
        const st = adminSecurityState();
        secondSalt = st.secondSalt;
        secondHash = st.secondHash;
        info = { userId: ADMIN_ID, nickname: ADMIN_NICKNAME, role: 'admin', token: 'local-admin' };
      } else {
        const acc = previewAccounts.read().find((a) => a.userId === ch.userId);
        if (acc) {
          secondSalt = acc.secondSalt || null;
          secondHash = acc.secondHash ? String(acc.secondHash).toLowerCase() : null;
          info = {
            userId: acc.userId,
            nickname: acc.nickname,
            role: (acc.role === 'admin' || readAdminGrants().includes(acc.userId)) ? 'admin' : 'member',
            token: acc.token || `local-${acc.userId}`
          };
        }
      }
      if (!info || !secondSalt || !secondHash) {
        previewLoginChallenges.delete(key);
        return { ok: false, reason: 'invalid_challenge' };
      }
      const calc = await sha256Hex(`${secondSalt}:${String(secondPassword || '').trim()}`);
      if (calc !== secondHash) {
        ch.attempts += 1;
        const left = Math.max(0, 5 - ch.attempts);
        if (left <= 0) {
          previewLoginChallenges.delete(key);
          return { ok: false, reason: 'invalid_second_password', attemptsLeft: 0, locked: true };
        }
        return { ok: false, reason: 'invalid_second_password', attemptsLeft: left };
      }
      previewLoginChallenges.delete(key);
      return { ok: true, session: info };
    },

    /* 내 비밀번호 변경 (미리보기) */
    async changeMyPassword(session, currentPassword, newPassword) {
      if (!session || !session.userId) return { ok: false, reason: 'invalid_token' };
      const cur = String(currentPassword || '');
      const nw = String(newPassword || '');
      if (nw.length < 6 || nw.length > 64) return { ok: false, reason: 'invalid_new_password' };
      if (session.userId === ADMIN_ID) {
        const st = adminSecurityState();
        const curHash = await sha256Hex(`${st.salt}:${cur}`);
        if (curHash !== st.passwordHash) return { ok: false, reason: 'invalid_current_password' };
        const salt = randomSaltHex();
        const hash = await sha256Hex(`${salt}:${nw}`);
        previewAdminSecurity.write(Object.assign({}, previewAdminSecurity.read(), { salt, passwordHash: hash }));
        return { ok: true, user_id: ADMIN_ID };
      }
      const list = previewAccounts.read();
      const acc = list.find((a) => a.userId === session.userId);
      if (!acc) return { ok: false, reason: 'invalid_token' };
      const curHash = await sha256Hex(`${acc.salt}:${cur}`);
      if (curHash !== String(acc.passwordHash).toLowerCase()) return { ok: false, reason: 'invalid_current_password' };
      const salt = randomSaltHex();
      acc.salt = salt;
      acc.passwordHash = await sha256Hex(`${salt}:${nw}`);
      previewAccounts.write(list);
      return { ok: true, user_id: acc.userId };
    },

    /* 내 2차 비밀번호 설정·변경·해제 (미리보기) — 빈 값이면 해제 */
    async setMySecondPassword(session, currentPassword, newSecondPassword) {
      if (!session || !session.userId) return { ok: false, reason: 'invalid_token' };
      const cur = String(currentPassword || '');
      const second = String(newSecondPassword == null ? '' : newSecondPassword).trim();
      let secondSalt = null;
      let secondHash = null;
      if (second) {
        if (second.length < 4 || second.length > 64) return { ok: false, reason: 'invalid_second_password' };
        secondSalt = randomSaltHex();
        secondHash = await sha256Hex(`${secondSalt}:${second}`);
      }
      if (session.userId === ADMIN_ID) {
        const st = adminSecurityState();
        const curHash = await sha256Hex(`${st.salt}:${cur}`);
        if (curHash !== st.passwordHash) return { ok: false, reason: 'invalid_current_password' };
        previewAdminSecurity.write(Object.assign({}, previewAdminSecurity.read(), { secondSalt, secondHash }));
        return { ok: true, user_id: ADMIN_ID, has_second_password: Boolean(secondHash), cleared: !secondHash };
      }
      const list = previewAccounts.read();
      const acc = list.find((a) => a.userId === session.userId);
      if (!acc) return { ok: false, reason: 'invalid_token' };
      const curHash = await sha256Hex(`${acc.salt}:${cur}`);
      if (curHash !== String(acc.passwordHash).toLowerCase()) return { ok: false, reason: 'invalid_current_password' };
      acc.secondSalt = secondSalt;
      acc.secondHash = secondHash;
      previewAccounts.write(list);
      return { ok: true, user_id: acc.userId, has_second_password: Boolean(secondHash), cleared: !secondHash };
    },

    /* 내 보안 상태 (미리보기) — 2차 비밀번호 설정 여부 · 내 휴대폰 번호(v2.18.0) */
    async getMySecurityStatus(session) {
      if (!session || !session.userId) return { ok: false, reason: 'invalid_token' };
      if (session.userId === ADMIN_ID) {
        const st = adminSecurityState();
        return { ok: true, has_second_password: Boolean(st.secondHash && st.secondSalt), phone: '' };
      }
      const acc = previewAccounts.read().find((a) => a.userId === session.userId);
      if (!acc) return { ok: false, reason: 'invalid_token' };
      return { ok: true, has_second_password: Boolean(acc.secondHash && acc.secondSalt), phone: acc.phone || '' };
    },

    /* v2.18.0 내 휴대폰 알림 상태 (미리보기 — localStorage) */
    async getMyPushStatus(session) {
      if (!session || !session.userId) return { ok: false, reason: 'invalid_token' };
      const acc = session.userId === ADMIN_ID ? null : previewAccounts.read().find((a) => a.userId === session.userId);
      return { ok: true, phone: acc ? (acc.phone || '') : '', subscriptions: readPreviewPushSubs(session.userId) };
    },
    async savePushSubscription(session, input) {
      if (!session || !session.userId) return { ok: false, reason: 'invalid_token' };
      const endpoint = String(input && input.endpoint || '').trim();
      if (!/^https:\/\//.test(endpoint)) return { ok: false, reason: 'invalid_endpoint' };
      const all = readPreviewPushSubs(session.userId).slice();
      const record = {
        id: Date.now(),
        endpoint,
        p256dh: String(input.p256dh || ''),
        auth: String(input.auth || ''),
        user_agent: String(input.userAgent || ''),
        notify_comments: input.notifyComments !== false,
        notify_mentions: input.notifyMentions !== false,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };
      const idx = all.findIndex((x) => x.endpoint === endpoint);
      if (idx >= 0) all[idx] = Object.assign({}, all[idx], record, { id: all[idx].id, created_at: all[idx].created_at });
      else all.unshift(record);
      writePreviewPushSubs(session.userId, all.slice(0, 10));
      return { ok: true, subscription: record };
    },
    async deletePushSubscription(session, endpoint) {
      if (!session || !session.userId) return { ok: false, reason: 'invalid_token' };
      const all = readPreviewPushSubs(session.userId);
      const ep = endpoint ? String(endpoint) : '';
      const next = ep ? all.filter((x) => x.endpoint !== ep) : [];
      writePreviewPushSubs(session.userId, next);
      return { ok: true, deleted: all.length - next.length };
    },

    /* 미리보기 모드는 기기별 세션이 없으므로 서버 로그아웃 요청이 필요 없습니다. */
    async logoutAccount() {
      return { ok: true, revoked: false };
    },

    async registerAccount(input) {
      if (input.userId === ADMIN_ID) return { ok: false, reason: 'duplicate' };
      // 가입코드 확인 (미리보기 모드: 기존 고정코드 + v2.24.0 일회용·만료 코드)
      const inviteCode = String(input.inviteCode || '').trim();
      if (!inviteCode) return { ok: false, reason: 'invalid_invite_code' };
      let legacyOk = false;
      if (INVITE_SALT && INVITE_CODE_HASH) {
        const codeHash = await sha256Hex(`${INVITE_SALT}:${inviteCode}`);
        legacyOk = (codeHash === INVITE_CODE_HASH);
      }
      let usedCodeId = null;
      if (!legacyOk) {
        const codes = previewSignupCodes.read();
        const nowMs = Date.now();
        const hit = codes.find((c) => c.code === inviteCode);
        if (!hit) return { ok: false, reason: 'invalid_invite_code' };
        if (hit.used_at) return { ok: false, reason: 'invite_code_used' };
        if (hit.expires_at && new Date(hit.expires_at).getTime() <= nowMs) return { ok: false, reason: 'invite_code_expired' };
        usedCodeId = hit.id;
      }
      // 선택형 2차 비밀번호 (미리보기에서도 평문 저장 금지 · 랜덤 솔트 + SHA-256 해시)
      const second = String(input.secondPassword || '').trim();
      let secondSalt = null;
      let secondHash = null;
      if (second) {
        if (second.length < 4 || second.length > 64) return { ok: false, reason: 'invalid_second_password' };
        secondSalt = randomSaltHex();
        secondHash = await sha256Hex(`${secondSalt}:${second}`);
      }
      // v2.18.0 선택 휴대폰 번호(알림용): 빈 값 허용 · 숫자 7~15자리만 저장
      const phoneRaw = String(input.phone || '').trim();
      let phone = '';
      if (phoneRaw) {
        const digits = normalizePhoneDigits(phoneRaw);
        if (!/^\+?[0-9]{7,15}$/.test(digits)) return { ok: false, reason: 'invalid_phone' };
        phone = digits;
      }
      const list = previewAccounts.read();
      if (list.some((a) => a.userId === input.userId)) return { ok: false, reason: 'duplicate' };
      const token = `local-${randomSaltHex().slice(0, 24)}`;
      list.push({
        userId: input.userId,
        nickname: input.nickname,
        salt: input.salt,
        passwordHash: String(input.passwordHash).toLowerCase(),
        secondSalt,
        secondHash,
        phone,
        role: 'member',
        token,
        created_at: new Date().toISOString()
      });
      try {
        previewAccounts.write(list);
      } catch (e) {
        return { ok: false, reason: 'storage' };
      }
      if (usedCodeId) {
        const codes = previewSignupCodes.read();
        const hit = codes.find((c) => c.id === usedCodeId);
        if (hit) {
          hit.used_count = (Number(hit.used_count) || 0) + 1;
          if (hit.one_time) hit.used_at = new Date().toISOString();
          if (!hit.used_by_user_id) hit.used_by_user_id = input.userId;
          previewSignupCodes.write(codes);
        }
      }
      return {
        ok: true,
        session: { userId: input.userId, nickname: input.nickname, role: 'member', token },
        has_second_password: Boolean(secondHash),
        phone
      };
    },


    /* ----- v2.24.0 ⏱️ 출퇴근 (미리보기) ----- */
    async attendanceToggle(session, memo) {
      const sess = session || state.session;
      const uid = normalizeUserId(sess && sess.userId);
      if (!uid) return { ok: false, reason: 'invalid_token' };
      const today = kstTodayStr();
      const nowIso = new Date().toISOString();
      const list = previewAttendance.read();
      list.forEach((r) => {
        if (r.accountId === uid && !r.clockOut && r.workDate < today) r.clockOut = previewAttNextDayIso(r.workDate);
      });
      const memoClean = String(memo == null ? '' : memo).trim().slice(0, 100);
      let openIdx = -1;
      for (let i = 0; i < list.length; i += 1) {
        if (list[i].accountId === uid && !list[i].clockOut && list[i].workDate === today) openIdx = i;
      }
      let action;
      let rec;
      if (openIdx >= 0) {
        rec = list[openIdx];
        rec.clockOut = nowIso;
        if (memoClean) rec.memo = memoClean;
        action = 'out';
      } else {
        rec = { id: Date.now(), accountId: uid, workDate: today, clockIn: nowIso, clockOut: null, memo: memoClean };
        list.push(rec);
        action = 'in';
      }
      previewAttendance.write(list);
      const pay = previewPayrollFor(uid);
      return Object.assign({ ok: true, action, record: previewAttRow(rec, today), hourly_wage: pay.hourly_wage, weekly_holiday_pay: pay.weekly_holiday_pay, tax_withhold: pay.tax_withhold, payroll: pay }, previewAttSummary(uid, list));
    },
    async listMyAttendance(session, from, to) {
      const sess = session || state.session;
      const uid = normalizeUserId(sess && sess.userId);
      if (!uid) return { ok: false, reason: 'invalid_token' };
      const today = kstTodayStr();
      const f = from || `${today.slice(0, 7)}-01`;
      const t = to || today;
      const list = previewAttendance.read();
      const items = list
        .filter((r) => r.accountId === uid && r.workDate >= f && r.workDate <= t)
        .sort((a, b) => (a.clockIn < b.clockIn ? 1 : -1))
        .map((r) => previewAttRow(r, today));
      const pay = previewPayrollFor(uid);
      return Object.assign({ ok: true, from: f, to: t, items, hourly_wage: pay.hourly_wage, weekly_holiday_pay: pay.weekly_holiday_pay, tax_withhold: pay.tax_withhold, payroll: pay }, previewAttSummary(uid, list));
    },
    async listAttendanceAsAdmin(session, from, to, accountId) {
      const sess = session || state.session;
      if (!sess || sess.role !== 'admin') return { ok: false, reason: 'forbidden' };
      const today = kstTodayStr();
      const f = from || `${today.slice(0, 7)}-01`;
      const t = to || today;
      const target = accountId ? normalizeUserId(accountId) : '';
      const list = previewAttendance.read().filter((r) => r.workDate >= f && r.workDate <= t && (!target || r.accountId === target));
      const items = list.slice().sort((a, b) => (a.clockIn < b.clockIn ? 1 : -1)).map((r) => previewAttRow(r, today));
      const map = {};
      list.forEach((r) => {
        const key = r.accountId;
        if (!map[key]) map[key] = { account_id: key, nickname: key === ADMIN_ID ? ADMIN_NICKNAME : ((previewAccounts.read().find((a) => a.userId === key) || {}).nickname || key), _days: new Set(), total_minutes: 0, working: false, last_clock_in: '' };
        const nowIso = new Date().toISOString();
        map[key]._days.add(r.workDate);
        map[key].total_minutes += previewAttMinutesOf(r, today, nowIso);
        if (!r.clockOut && r.workDate === today) map[key].working = true;
        if (!map[key].last_clock_in || r.clockIn > map[key].last_clock_in) map[key].last_clock_in = r.clockIn;
      });
      const by = Object.values(map).map((m) => Object.assign({ account_id: m.account_id, nickname: m.nickname, work_days: m._days.size, total_minutes: m.total_minutes, working: m.working, last_clock_in: m.last_clock_in }, previewPayrollFor(m.account_id))).sort((a, b) => (a.last_clock_in < b.last_clock_in ? 1 : -1));
      return { ok: true, from: f, to: t, today, items, by_account: by };
    },

    /* ----- v2.28.0 💰 급여 설정 · ✏️ 출퇴근 기록 수정/추가/삭제 (미리보기) ----- */
    async setAccountPayrollAsAdmin(session, accountId, hourlyWage, weeklyHolidayPay, taxWithhold) {
      const sess = session || state.session;
      if (!sess || (sess.role !== 'admin' && !isOwnerId(sess.userId))) return { ok: false, reason: 'forbidden' };
      const target = normalizeUserId(accountId);
      if (!target) return { ok: false, reason: 'not_found' };
      const wage = Number(hourlyWage);
      if (!Number.isFinite(wage) || wage < 0 || wage > 1000000 || Math.round(wage) !== wage) return { ok: false, reason: 'invalid_wage' };
      const exists = target === ADMIN_ID || previewAccounts.read().some((a) => a.userId === target);
      if (!exists) return { ok: false, reason: 'not_found' };
      const map = previewPayroll.read();
      map[target] = { hourly_wage: wage, weekly_holiday_pay: Boolean(weeklyHolidayPay), tax_withhold: Boolean(taxWithhold) };
      previewPayroll.write(map);
      const list = previewAccounts.read();
      const acc = list.find((a) => a.userId === target);
      if (acc) {
        acc.hourly_wage = map[target].hourly_wage;
        acc.weekly_holiday_pay = map[target].weekly_holiday_pay;
        acc.tax_withhold = map[target].tax_withhold;
        previewAccounts.write(list);
      }
      return Object.assign({ ok: true, account_id: target }, map[target]);
    },
    async updateAttendanceAsAdmin(session, id, clockIn, clockOut, memo, editReason) {
      const sess = session || state.session;
      if (!sess || (sess.role !== 'admin' && !isOwnerId(sess.userId))) return { ok: false, reason: 'forbidden' };
      const list = previewAttendance.read();
      const rec = list.find((r) => String(r.id) === String(id));
      if (!rec) return { ok: false, reason: 'not_found' };
      const inD = new Date(clockIn);
      if (!clockIn || Number.isNaN(inD.getTime())) return { ok: false, reason: 'invalid_time' };
      let outIso = null;
      if (clockOut) {
        const outD = new Date(clockOut);
        if (Number.isNaN(outD.getTime()) || outD.getTime() < inD.getTime()) return { ok: false, reason: 'invalid_time' };
        outIso = outD.toISOString();
      }
      rec.clockIn = inD.toISOString();
      rec.clockOut = outIso;
      rec.workDate = kstDateStr(rec.clockIn);
      if (memo != null) rec.memo = String(memo).trim().slice(0, 100);
      const r = String(editReason == null ? '' : editReason).trim().slice(0, 200);
      if (r) rec.editReason = r;
      rec.updatedAt = new Date().toISOString();
      rec.updatedBy = normalizeUserId(sess.userId);
      previewAttendance.write(list);
      return { ok: true, id: rec.id, record: previewAttRow(rec, kstTodayStr()) };
    },
    async createAttendanceAsAdmin(session, accountId, workDate, clockIn, clockOut, memo, editReason) {
      const sess = session || state.session;
      if (!sess || (sess.role !== 'admin' && !isOwnerId(sess.userId))) return { ok: false, reason: 'forbidden' };
      const target = normalizeUserId(accountId);
      const exists = target && (target === ADMIN_ID || previewAccounts.read().some((a) => a.userId === target));
      if (!exists) return { ok: false, reason: 'not_found' };
      const inD = new Date(clockIn);
      if (!clockIn || Number.isNaN(inD.getTime())) return { ok: false, reason: 'invalid_time' };
      let outIso = null;
      if (clockOut) {
        const outD = new Date(clockOut);
        if (Number.isNaN(outD.getTime()) || outD.getTime() < inD.getTime()) return { ok: false, reason: 'invalid_time' };
        outIso = outD.toISOString();
      }
      const list = previewAttendance.read();
      const nextId = list.reduce((mx, r) => Math.max(mx, Number(r.id) || 0), 0) + 1;
      const rec = {
        id: Date.now() + nextId,
        accountId: target,
        workDate: kstDateStr(inD.toISOString()),
        clockIn: inD.toISOString(),
        clockOut: outIso,
        memo: String(memo == null ? '' : memo).trim().slice(0, 100),
        editReason: String(editReason == null ? '' : editReason).trim().slice(0, 200),
        updatedAt: new Date().toISOString(),
        updatedBy: normalizeUserId(sess.userId)
      };
      list.push(rec);
      previewAttendance.write(list);
      return { ok: true, id: rec.id, record: previewAttRow(rec, kstTodayStr()) };
    },
    async deleteAttendanceAsAdmin(session, id) {
      const sess = session || state.session;
      if (!sess || (sess.role !== 'admin' && !isOwnerId(sess.userId))) return { ok: false, reason: 'forbidden' };
      const list = previewAttendance.read();
      const idx = list.findIndex((r) => String(r.id) === String(id));
      if (idx < 0) return { ok: false, reason: 'not_found' };
      list.splice(idx, 1);
      previewAttendance.write(list);
      return { ok: true, id: Number(id) };
    },

    /* ----- v2.24.0 🛡️ 로그인 기기 목록 (미리보기: 이 브라우저 1대) ----- */
    async listMySessions(session) {
      const sess = session || state.session;
      if (!sess || !sess.userId) return { ok: false, reason: 'invalid_token' };
      const now = new Date();
      return {
        ok: true, count: 1,
        sessions: [{
          session_id: 'preview-current', user_agent: navigator.userAgent || '',
          created_at: new Date(now.getTime() - 3600000).toISOString(), last_seen_at: now.toISOString(),
          expires_at: new Date(now.getTime() + 86400000).toISOString(), is_current: true
        }]
      };
    },
    async revokeSession(session, sessionId) {
      if (!session || !session.userId) return { ok: false, reason: 'invalid_token' };
      if (sessionId === 'preview-current') return { ok: false, reason: 'cannot_revoke_current' };
      return { ok: false, reason: 'not_found' };
    },
    async revokeOtherSessions(session) {
      if (!session || !session.userId) return { ok: false, reason: 'invalid_token' };
      return { ok: true, revoked: 0, remaining: 1 };
    },
    async listAccountSessionsAsAdmin(session, accountId) {
      if (!session || session.role !== 'admin') return { ok: false, reason: 'forbidden' };
      const id = normalizeUserId(accountId);
      if (!id) return { ok: false, reason: 'not_found' };
      const now = new Date();
      return {
        ok: true, account_id: id, count: 1,
        sessions: [{
          session_id: 'preview-' + id, user_agent: navigator.userAgent || '',
          created_at: new Date(now.getTime() - 7200000).toISOString(), last_seen_at: now.toISOString(),
          expires_at: new Date(now.getTime() + 86400000).toISOString(), is_current: normalizeUserId(session.userId) === id
        }]
      };
    },
    async revokeAccountSessionAsAdmin(session, accountId, sessionId) {
      if (!session || session.role !== 'admin') return { ok: false, reason: 'forbidden' };
      if (!sessionId) return { ok: false, reason: 'not_found' };
      return { ok: true, account_id: normalizeUserId(accountId), revoked: 1 };
    },
    async revokeAllAccountSessionsAsAdmin(session, accountId) {
      if (!session || session.role !== 'admin') return { ok: false, reason: 'forbidden' };
      const id = normalizeUserId(accountId);
      if (isOwnerId(id)) return { ok: false, reason: 'owner_locked' };
      if (id === normalizeUserId(session.userId)) return { ok: false, reason: 'cannot_revoke_self' };
      return { ok: true, account_id: id, revoked: 1 };
    },

    /* ----- v2.24.0 🎟️ 가입코드 (미리보기) ----- */
    async listSignupCodesAsAdmin(session) {
      if (!session || session.role !== 'admin') return { ok: false, reason: 'forbidden' };
      const nowMs = Date.now();
      const accs = previewAccounts.read();
      const items = previewSignupCodes.read().map((c) => {
        const u = accs.find((a) => a.userId === c.used_by_user_id);
        return Object.assign({}, c, {
          used_by_nickname: u ? u.nickname : '',
          status: c.used_at ? 'used' : (c.expires_at && new Date(c.expires_at).getTime() <= nowMs ? 'expired' : 'active')
        });
      }).sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
      return { ok: true, items, legacy_configured: Boolean(INVITE_SALT && INVITE_CODE_HASH) };
    },
    async createSignupCodeAsAdmin(session, input) {
      if (!session || session.role !== 'admin') return { ok: false, reason: 'forbidden' };
      const code = String((input && input.code) || '').trim();
      const memo = String((input && input.memo) || '').trim().slice(0, 60);
      if (!/^[A-Za-z0-9_-]{4,32}$/.test(code)) return { ok: false, reason: 'invalid_code' };
      const expiresIso = (input && input.expiresAt) || null;
      if (expiresIso && new Date(expiresIso).getTime() <= Date.now()) return { ok: false, reason: 'invalid_expiry' };
      if (INVITE_SALT && INVITE_CODE_HASH) {
        const h = await sha256Hex(`${INVITE_SALT}:${code}`);
        if (h === INVITE_CODE_HASH) return { ok: false, reason: 'duplicate_code' };
      }
      const list = previewSignupCodes.read();
      if (list.some((c) => c.code === code)) return { ok: false, reason: 'duplicate_code' };
      const row = {
        id: previewMemoUuid(), code, preview: previewMaskCode(code), memo,
        one_time: Boolean(input && input.oneTime), expires_at: expiresIso || null,
        used_at: null, used_by_user_id: '', used_count: 0,
        created_by: session.userId, created_at: new Date().toISOString()
      };
      list.push(row);
      previewSignupCodes.write(list);
      return { ok: true, id: row.id, code: row.code, preview: row.preview, memo: row.memo, one_time: row.one_time, expires_at: row.expires_at, created_at: row.created_at };
    },
    async deleteSignupCodeAsAdmin(session, id) {
      if (!session || session.role !== 'admin') return { ok: false, reason: 'forbidden' };
      const list = previewSignupCodes.read();
      const next = list.filter((c) => c.id !== id);
      if (next.length === list.length) return { ok: false, reason: 'not_found' };
      previewSignupCodes.write(next);
      return { ok: true, id };
    },

    /* ----- v2.24.0 👤 회원 관리자 메모·별명 (미리보기) ----- */
    async setAccountAdminNoteAsAdmin(session, accountId, note, alias) {
      if (!session || session.role !== 'admin') return { ok: false, reason: 'forbidden' };
      const id = normalizeUserId(accountId);
      const cleanNote = String(note == null ? '' : note).trim();
      if (cleanNote.length > 120) return { ok: false, reason: 'invalid_note' };
      const list = previewAccounts.read();
      const acc = list.find((a) => normalizeUserId(a.userId) === id);
      if (!acc) return { ok: false, reason: 'not_found' };
      acc.admin_note = cleanNote;
      if (alias !== undefined && alias !== null) {
        const a = String(alias).trim().slice(0, 20);
        acc.admin_alias = a;
      }
      previewAccounts.write(list);
      return { ok: true, account_id: id, admin_note: acc.admin_note || '', admin_alias: acc.admin_alias || '' };
    },

    /* ----- v2.24.0 📣 전체 공지 (미리보기) ----- */
    async getActiveNotice(session) {
      const sess = session || state.session;
      if (!sess || !sess.userId) return { ok: false, reason: 'invalid_token' };
      const role = sess.role === 'admin' || readAdminGrants().includes(normalizeUserId(sess.userId)) ? 'admin' : (sess.role === 'vip' ? 'vip' : 'member');
      const rank = { guest: 0, member: 1, vip: 2, admin: 3 };
      const nowMs = Date.now();
      const list = previewNotices.read()
        .filter((n) => n.active !== false && new Date(n.starts_at).getTime() <= nowMs
          && (!n.ends_at || new Date(n.ends_at).getTime() > nowMs)
          && rank[n.min_role || 'member'] <= rank[role])
        .sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
      const n = list[0];
      if (!n) return { ok: true, notice: null };
      return { ok: true, notice: { id: n.id, body: n.body, starts_at: n.starts_at, ends_at: n.ends_at, min_role: n.min_role, updated_at: n.updated_at } };
    },
    async listSiteNoticesAsAdmin(session) {
      if (!session || session.role !== 'admin') return { ok: false, reason: 'forbidden' };
      const nowMs = Date.now();
      const items = previewNotices.read().map((n) => {
        const started = new Date(n.starts_at).getTime() <= nowMs;
        const ended = n.ends_at && new Date(n.ends_at).getTime() <= nowMs;
        return Object.assign({}, n, {
          status: n.active === false ? 'off' : (ended ? 'ended' : (!started ? 'scheduled' : 'live'))
        });
      }).sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
      return { ok: true, items };
    },
    async setSiteNoticeAs(session, input) {
      if (!session || session.role !== 'admin') return { ok: false, reason: 'forbidden' };
      const body = String((input && input.body) || '').trim();
      if (body.length < 1 || body.length > 1000) return { ok: false, reason: 'invalid_body' };
      const minRole = ['member', 'vip', 'admin'].includes(input && input.minRole) ? input.minRole : 'member';
      const startsIso = (input && input.startsAt) || new Date().toISOString();
      const endsIso = (input && input.endsAt) || null;
      if (endsIso && new Date(endsIso).getTime() <= new Date(startsIso).getTime()) return { ok: false, reason: 'invalid_period' };
      const list = previewNotices.read();
      const nowIso = new Date().toISOString();
      let row;
      if (input && input.id != null && String(input.id) !== '') {
        row = list.find((n) => String(n.id) === String(input.id));
        if (!row) return { ok: false, reason: 'not_found' };
        Object.assign(row, { body, starts_at: startsIso, ends_at: endsIso, min_role: minRole, active: input.active !== false, updated_at: nowIso });
      } else {
        const nextId = list.reduce((mx, n) => Math.max(mx, Number(n.id) || 0), 0) + 1;
        row = { id: nextId, body, starts_at: startsIso, ends_at: endsIso, min_role: minRole, active: input.active !== false, created_by: session.userId, created_at: nowIso, updated_at: nowIso };
        list.push(row);
      }
      previewNotices.write(list);
      return { ok: true, id: row.id, notice: { id: row.id, body: row.body, starts_at: row.starts_at, ends_at: row.ends_at, min_role: row.min_role, active: row.active, updated_at: row.updated_at } };
    },
    async deleteSiteNoticeAsAdmin(session, id) {
      if (!session || session.role !== 'admin') return { ok: false, reason: 'forbidden' };
      const list = previewNotices.read();
      const next = list.filter((n) => String(n.id) !== String(id));
      if (next.length === list.length) return { ok: false, reason: 'not_found' };
      previewNotices.write(next);
      return { ok: true, id };
    },

    async deleteAccountAsAdmin(session, targetUserId) {
      if (!session || session.role !== 'admin') return { ok: false, reason: 'forbidden' };
      const id = normalizeUserId(targetUserId);
      if (!id) return { ok: false, reason: 'not_found' };
      if (isOwnerId(id)) return { ok: false, reason: 'cannot_delete_owner' };
      if (id === normalizeUserId(session.userId)) return { ok: false, reason: 'cannot_delete_self' };
      const list = previewAccounts.read();
      const idx = list.findIndex((a) => a.userId === id);
      if (idx < 0) return { ok: false, reason: 'not_found' };
      list.splice(idx, 1);
      try {
        previewAccounts.write(list);
      } catch (e) {
        return { ok: false, reason: 'storage' };
      }
      const grants = readAdminGrants();
      if (grants.includes(id)) writeAdminGrants(grants.filter((x) => x !== id));
      try {
        previewMemos.write(previewMemos.read().filter((m) => normalizeUserId(m.owner_id) !== id));
      } catch (e) { /* 무시 */ }
      return { ok: true, user_id: id };
    },

    /* ----- 메모장 (미리보기 모드: localStorage · 서버와 동일한 권한 모델) ----- */
    async listMemos(session) {
      if (!session || !session.userId) return { ok: false, reason: 'invalid_token' };
      const me = normalizeUserId(session.userId);
      const owner = isOwnerId(me);
      const memos = previewMemos.read()
        .filter((m) => owner || normalizeUserId(m.owner_id) === me)
        .slice()
        .sort((a, b) => String(b.updated_at || '').localeCompare(String(a.updated_at || '')))
        .map((m) => Object.assign({}, m, { is_mine: normalizeUserId(m.owner_id) === me }));
      return { ok: true, scope: owner ? 'all' : 'mine', is_owner: owner, memos };
    },

    async createMemo(session, title, body) {
      if (!session || !session.userId) return { ok: false, reason: 'invalid_token' };
      const t = String(title || '').trim();
      const b = String(body || '');
      if (t && charLength(t) > 80) return { ok: false, reason: 'invalid_title' };
      if (!b.trim() || charLength(b) > 5000) return { ok: false, reason: 'invalid_body' };
      const list = previewMemos.read();
      const now = new Date().toISOString();
      const memo = {
        id: previewMemoUuid(),
        owner_id: normalizeUserId(session.userId),
        owner_nickname: session.nickname || session.userId,
        title: t || null,
        body: b,
        created_at: now,
        updated_at: now
      };
      list.push(memo);
      previewMemos.write(list);
      return { ok: true, memo: Object.assign({}, memo, { is_mine: true }) };
    },

    async updateMemo(session, id, title, body) {
      if (!session || !session.userId) return { ok: false, reason: 'invalid_token' };
      const t = String(title || '').trim();
      const b = String(body || '');
      if (t && charLength(t) > 80) return { ok: false, reason: 'invalid_title' };
      if (!b.trim() || charLength(b) > 5000) return { ok: false, reason: 'invalid_body' };
      const list = previewMemos.read();
      const idx = list.findIndex((m) => m.id === id);
      if (idx < 0) return { ok: false, reason: 'not_found' };
      const me = normalizeUserId(session.userId);
      if (!isOwnerId(me) && normalizeUserId(list[idx].owner_id) !== me) return { ok: false, reason: 'forbidden' };
      list[idx] = Object.assign({}, list[idx], { title: t || null, body: b, updated_at: new Date().toISOString() });
      previewMemos.write(list);
      return { ok: true, memo: Object.assign({}, list[idx], { is_mine: normalizeUserId(list[idx].owner_id) === me }) };
    },

    async deleteMemo(session, id) {
      if (!session || !session.userId) return { ok: false, reason: 'invalid_token' };
      const list = previewMemos.read();
      const idx = list.findIndex((m) => m.id === id);
      if (idx < 0) return { ok: false, reason: 'not_found' };
      const me = normalizeUserId(session.userId);
      if (!isOwnerId(me) && normalizeUserId(list[idx].owner_id) !== me) return { ok: false, reason: 'forbidden' };
      list.splice(idx, 1);
      previewMemos.write(list);
      return { ok: true, id };
    },

    /* ----- 구독권 · 리뷰 자동 답글 (미리보기 모드: localStorage · 서버와 같은 규칙) ----- */
    async setAccountSubscriptionAsAdmin(session, targetUserId, expiresAt, note) {
      if (!isAdminUser(session)) return { ok: false, reason: 'forbidden' };
      const id = normalizeUserId(targetUserId);
      const list = previewAccounts.read();
      const acc = list.find((a) => normalizeUserId(a.userId) === id);
      if (!acc) return { ok: false, reason: 'not_found' };
      acc.subscription_expires_at = expiresAt || null;
      if (note !== undefined && note !== null) acc.subscription_note = String(note).trim() || null;
      try { previewAccounts.write(list); } catch (e) { return { ok: false, reason: 'storage' }; }
      const info = subscriptionInfoFor(id, acc.subscription_expires_at);
      return Object.assign({ ok: true, user_id: id, subscription_expires_at: acc.subscription_expires_at, subscription_note: acc.subscription_note || null }, info);
    },

    async getMySubscription(session) {
      if (!session || !session.userId) return { ok: false, error: 'invalid_token' };
      const id = normalizeUserId(session.userId);
      let expiresAt = null;
      let note = null;
      if (!isOwnerId(id)) {
        const acc = previewAccounts.read().find((a) => normalizeUserId(a.userId) === id);
        expiresAt = acc ? (acc.subscription_expires_at || null) : null;
        note = acc ? (acc.subscription_note || null) : null;
      }
      const info = subscriptionInfoFor(id, expiresAt);
      return Object.assign({ ok: true, user_id: id, subscription_expires_at: expiresAt, expires_at: expiresAt, subscription_note: note }, info);
    },

    async getReviewAutoSettingsAs(session) {
      if (!session || !session.userId) return { ok: false, error: 'invalid_token' };
      const id = normalizeUserId(session.userId);
      let expiresAt = null;
      if (!isOwnerId(id)) {
        const acc = previewAccounts.read().find((a) => normalizeUserId(a.userId) === id);
        expiresAt = acc ? (acc.subscription_expires_at || null) : null;
      }
      const info = subscriptionInfoFor(id, expiresAt);
      const base = { user_id: id, is_owner: info.is_owner, active: info.active, subscription_expires_at: info.expires_at, expires_date: info.expires_date, days_left: info.days_left };
      if (!info.active) return Object.assign({ ok: false, error: 'subscription_required' }, base);
      const map = previewReview.read();
      const raw = map[id] || null;
      const settings = raw
        ? Object.assign({ linked_accounts: [], consent_agreed: false, consent_agreed_at: null, consent_version: REVIEW_CONSENT_VERSION }, raw, { exists: true })
        : { enabled: false, tone: 'warm', reply_complaints: true, store_names: '', baemin_id: '', coupang_id: '', is_shop_in_shop: false, shop_in_shop_stores: '', linked_accounts: [], consent_agreed: false, consent_agreed_at: null, consent_version: REVIEW_CONSENT_VERSION, connection_status: 'unlinked', updated_at: null, exists: false };
      return Object.assign({ ok: true, settings }, base);
    },

    async saveReviewAutoSettingsAs(session, input) {
      if (!session || !session.userId) return { ok: false, error: 'invalid_token' };
      const id = normalizeUserId(session.userId);
      let expiresAt = null;
      if (!isOwnerId(id)) {
        const acc = previewAccounts.read().find((a) => normalizeUserId(a.userId) === id);
        expiresAt = acc ? (acc.subscription_expires_at || null) : null;
      }
      const info = subscriptionInfoFor(id, expiresAt);
      if (!info.active) return { ok: false, error: 'subscription_required', active: false, expires_date: info.expires_date, days_left: info.days_left };
      const map = previewReview.read();
      const prev = map[id] || null;
      const tone = REVIEW_TONES.includes(String(input && input.tone)) ? input.tone : 'warm';
      const accounts = sanitizeLinkedAccounts(input && input.linkedAccounts, input);
      const hasIds = accounts.length > 0;
      const consent = Boolean(input && input.consentAgreed);
      if (hasIds && !consent) return { ok: false, error: 'consent_required' };
      const legacy = legacyFieldsFromAccounts(accounts);
      let status;
      if (!hasIds) status = 'unlinked';
      else if (prev && prev.connection_status === 'active' && linkedAccountsSignature(sanitizeLinkedAccounts(prev.linked_accounts, prev)) === linkedAccountsSignature(accounts)) status = 'active';
      else status = 'pending';
      const prevConsentAt = prev && prev.consent_agreed ? (prev.consent_agreed_at || null) : null;
      const settings = {
        owner_id: id,
        enabled: Boolean(input && input.enabled),
        tone,
        reply_complaints: Boolean(input && input.replyComplaints),
        store_names: hasIds ? legacy.store_names : String((input && input.storeNames) || '').trim().slice(0, 200),
        baemin_id: legacy.baemin_id,
        coupang_id: legacy.coupang_id,
        is_shop_in_shop: legacy.is_shop_in_shop,
        shop_in_shop_stores: legacy.shop_in_shop_stores,
        linked_accounts: accounts,
        consent_agreed: consent,
        consent_agreed_at: consent ? (prevConsentAt || new Date().toISOString()) : null,
        consent_version: String((input && input.consentVersion) || REVIEW_CONSENT_VERSION),
        connection_status: status,
        updated_at: new Date().toISOString(),
        exists: true
      };
      map[id] = settings;
      try { previewReview.write(map); } catch (e) { return { ok: false, error: 'storage' }; }
      return { ok: true, user_id: id, active: true, expires_date: info.expires_date, days_left: info.days_left, settings };
    },

    /* ----- v2.15.0 사이트 문구(히어로 배너) — 미리보기: localStorage ----- */
    async getSiteSettings() {
      let saved = {};
      try {
        const raw = localStorage.getItem(SITE_SETTINGS_LABEL);
        const parsed = raw ? JSON.parse(raw) : {};
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) saved = parsed;
      } catch (e) { saved = {}; }
      const out = Object.assign({}, DEFAULT_SITE_SETTINGS);
      Object.keys(DEFAULT_SITE_SETTINGS).forEach((k) => {
        if (typeof saved[k] === 'string' && saved[k].trim() !== '') out[k] = saved[k];
      });
      return out;
    },

    async saveSiteSettingsAsAdmin(session, data) {
      if (!isAdminUser(session)) return { ok: false, reason: 'forbidden' };
      const d = data || {};
      const title = String(d.hero_title == null ? '' : d.hero_title).trim();
      if (charLength(title) < 1 || charLength(title) > 40) return { ok: false, reason: 'invalid_title' };
      const settings = {
        hero_eyebrow: String(d.hero_eyebrow == null ? '' : d.hero_eyebrow).trim().slice(0, 60),
        hero_title: title,
        hero_subtitle_accent: String(d.hero_subtitle_accent == null ? '' : d.hero_subtitle_accent).trim().slice(0, 20),
        hero_subtitle_rest: String(d.hero_subtitle_rest == null ? '' : d.hero_subtitle_rest).trim().slice(0, 50),
        hero_desc: String(d.hero_desc == null ? '' : d.hero_desc).trim().slice(0, 200)
      };
      try { localStorage.setItem(SITE_SETTINGS_LABEL, JSON.stringify(settings)); }
      catch (e) { return { ok: false, reason: 'storage' }; }
      return { ok: true, settings };
    },

    /* ----- 관리자 대시보드(미리보기 모드에서는 서버 DB 없음) ----- */
    async getDashboardSnapshot() {
      return null;
    }
  };

  /* ===================== 저장소 어댑터: Supabase REST + Storage ===================== */
  function isSchemaMissingError(err) {
    const msg = String((err && err.message) || err || '');
    return /PGRST202|PGRST205|Could not find the (table|function)|schema cache/i.test(msg);
  }

  async function sbRequest(path, options) {
    const opts = options || {};
    const headers = Object.assign({
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
      Accept: 'application/json'
    }, opts.headers || {});
    if (opts.body) headers['Content-Type'] = 'application/json';
    if (opts.prefer) headers.Prefer = opts.prefer;
    // v2.15.0: 로그인 세션 토큰을 x-bt-token 헤더로 보내 서버 RLS 가 읽기 등급을 판별합니다.
    if (state && state.session && state.session.token && !opts.noAuth) {
      headers['x-bt-token'] = String(state.session.token);
    }

    const res = await fetch(`${SUPABASE_URL}${path}`, {
      method: opts.method || 'GET',
      headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined
    });

    if (!res.ok) {
      let detail = '';
      try { detail = (await res.text()).slice(0, 300); } catch (e) { /* 무시 */ }
      throw new Error(`Supabase ${res.status} ${res.statusText} ${detail}`);
    }
    if (res.status === 204) return null;
    const text = await res.text();
    if (!text) return null;
    try { return JSON.parse(text); } catch (e) { return null; }
  }

  function embeddedCount(rows) {
    if (Array.isArray(rows) && rows[0] && rows[0].count != null) return Number(rows[0].count) || 0;
    return 0;
  }

  function supabasePublicFileUrl(storagePath) {
    const encoded = String(storagePath || '').split('/').map(encodeURIComponent).join('/');
    return `${SUPABASE_URL}/storage/v1/object/public/${encodeURIComponent(STORAGE_BUCKET)}/${encoded}`;
  }

  function mapFileRow(row) {
    if (!row) return null;
    return {
      id: row.id,
      file_name: row.file_name,
      mime_type: row.mime_type,
      size_bytes: Number(row.size_bytes) || 0,
      created_at: row.created_at,
      storage_path: row.storage_path,
      url: supabasePublicFileUrl(row.storage_path)
    };
  }

  function storagePathFor(name) {
    const ext = fileExt(name);
    const rand = Math.random().toString(36).slice(2, 10);
    const d = new Date();
    const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
    return `posts/${ymd}/${Date.now()}-${rand}${ext ? '.' + ext : ''}`;
  }

  async function sbUploadFile(blob, path, contentType) {
    const encoded = String(path).split('/').map(encodeURIComponent).join('/');
    const res = await fetch(`${SUPABASE_URL}/storage/v1/object/${encodeURIComponent(STORAGE_BUCKET)}/${encoded}`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${SUPABASE_KEY}`,
        'Content-Type': contentType || 'application/octet-stream',
        'x-upsert': 'false'
      },
      body: blob
    });
    if (!res.ok) {
      let detail = '';
      try { detail = (await res.text()).slice(0, 200); } catch (e) { /* 무시 */ }
      throw new Error(`Storage ${res.status} ${detail}`);
    }
  }

  function parseRpcObject(data) {
    let obj = data;
    if (typeof obj === 'string') {
      try { obj = JSON.parse(obj); } catch (e) { obj = null; }
    }
    return (obj && typeof obj === 'object' && !Array.isArray(obj)) ? obj : null;
  }

  function normalizeRpcSession(data) {
    const obj = parseRpcObject(data);
    if (obj && obj.ok === true) {
      // v2.14.2: 2차 비밀번호가 설정된 계정 — 세션 토큰 없이 챌린지만 반환
      if (obj.requires_second_password) {
        return {
          ok: true,
          requiresSecondPassword: true,
          challengeToken: obj.challenge_token || null,
          expiresInSeconds: Number(obj.expires_in_seconds) || 300
        };
      }
      return {
        ok: true,
        session: {
          userId: obj.user_id,
          nickname: obj.nickname,
          role: obj.role || 'member',
          token: obj.token || null
        }
      };
    }
    const out = { ok: false, reason: (obj && obj.reason) || 'invalid' };
    if (obj && obj.attempts_left !== undefined) out.attemptsLeft = Number(obj.attempts_left);
    if (obj && obj.locked) out.locked = true;
    return out;
  }

  const supabaseApi = {
    async listPosts(clientId) {
      const posts = await sbRequest(
        '/rest/v1/posts?select=id,category,title,body,nickname,author_id,created_at,images,read_role,comment_role,link_url,link_label,view_count,is_private,comments(count),post_likes(count),files(id,file_name,mime_type,size_bytes,storage_path,created_at)&order=created_at.desc&limit=200'
      );
      const mine = await sbRequest(
        `/rest/v1/post_likes?select=post_id&client_id=eq.${encodeURIComponent(clientId)}&limit=1000`
      );
      const likedSet = new Set((mine || []).map((r) => r.post_id));
      return (posts || []).map((p) => ({
        id: p.id,
        category: normalizeCategory(p.category),
        title: p.title,
        body: p.body,
        nickname: p.nickname,
        author_id: p.author_id || '',
        created_at: p.created_at,
        images: Array.isArray(p.images) ? p.images : [],
        read_role: validRole(p.read_role, true),
        comment_role: validRole(p.comment_role, false),
        link_url: sanitizeLinkUrl(p.link_url) || null,
        link_label: sanitizeLinkUrl(p.link_url) ? (String(p.link_label || '').trim() || null) : null,
        is_private: Boolean(p.is_private),
        likeCount: embeddedCount(p.post_likes),
        commentCount: embeddedCount(p.comments),
        viewCount: Number(p.view_count) || 0,
        liked: likedSet.has(p.id),
        file: mapFileRow(Array.isArray(p.files) ? p.files[0] : p.files)
      }));
    },

    async getPost(id, clientId) {
      const rows = await sbRequest(
        `/rest/v1/posts?id=eq.${id}&select=id,category,title,body,nickname,author_id,created_at,images,read_role,comment_role,link_url,link_label,view_count,is_private,post_likes(count),files(id,file_name,mime_type,size_bytes,storage_path,created_at)&limit=1`
      );
      if (!rows || !rows.length) return null;
      const p = rows[0];
      const likedRows = await sbRequest(
        `/rest/v1/post_likes?post_id=eq.${id}&client_id=eq.${encodeURIComponent(clientId)}&select=post_id&limit=1`
      );
      const myId = state.session && state.session.userId ? String(state.session.userId) : '';
      // v2.22.0 😊 글 이모지 리액션 — 글의 리액션 개수 + 내가 누른 것
      let reactions = emptyReactions();
      try {
        const rx = await sbRequest(`/rest/v1/post_reactions?post_id=eq.${id}&select=emoji,account_id&limit=1000`);
        reactions = summarizeReactionRows(rx, myId);
      } catch (e) { /* 리액션 조회 실패는 상세 열람을 막지 않음 */ }
      // v2.22.0 📎🔒 댓글 목록 — 🔒 비밀 댓글 마스킹(list_comments_as RPC) 우선 · RPC 가 없으면 기존 REST 로 폴백
      let list = null;
      try {
        const rpcData = await sbRequest('/rest/v1/rpc/list_comments_as', {
          method: 'POST',
          prefer: 'return=representation',
          body: { p_token: (state.session && state.session.token) || null, p_post_id: Number(id) }
        });
        const obj = parseRpcObject(rpcData);
        if (obj && obj.ok === true && Array.isArray(obj.comments)) {
          list = obj.comments.map((c) => ({
            id: c.id,
            post_id: c.post_id,
            body: c.body || '',
            nickname: c.nickname || '',
            author_id: c.author_id || '',
            created_at: c.created_at,
            updated_at: c.updated_at || null,
            parent_id: c.parent_id || null,
            deleted_at: c.deleted_at || null,
            is_private: Boolean(c.is_private),
            masked: Boolean(c.masked),
            images: Array.isArray(c.images) ? c.images : [],
            likeCount: Number(c.like_count) || 0,
            liked: Boolean(c.liked)
          }));
        }
      } catch (e) { /* 마이그레이션 전 DB: 아래 REST 폴백 */ }
      if (!list) {
        const comments = await sbRequest(
          `/rest/v1/comments?post_id=eq.${id}&select=id,post_id,body,nickname,author_id,created_at,parent_id,deleted_at,images,is_private,updated_at,comment_likes(count)&order=created_at.asc&limit=500`
        );
        const rawList = comments || [];
        // v2.20.0 👍 댓글 좋아요 — 내가 누른 댓글 id (로그인 계정 기준)
        let likedCommentIds = new Set();
        if (myId && rawList.length) {
          try {
            const ids = rawList.slice(0, 200).map((c) => Number(c.id)).filter((n) => Number.isFinite(n));
            const mine = await sbRequest(
              `/rest/v1/comment_likes?account_id=eq.${encodeURIComponent(myId)}&comment_id=in.(${ids.join(',')})&select=comment_id&limit=500`
            );
            likedCommentIds = new Set((mine || []).map((r) => Number(r.comment_id)));
          } catch (e) { /* 댓글 좋아요 조회 실패는 상세 열람을 막지 않음 */ }
        }
        list = rawList.map((c) => ({
          id: c.id,
          post_id: c.post_id,
          body: c.body,
          nickname: c.nickname,
          author_id: c.author_id || '',
          created_at: c.created_at,
          updated_at: c.updated_at || null,
          parent_id: c.parent_id || null,
          deleted_at: c.deleted_at || null,
          is_private: Boolean(c.is_private),
          masked: false,
          images: Array.isArray(c.images) ? c.images : [],
          likeCount: embeddedCount(c.comment_likes),
          liked: likedCommentIds.has(Number(c.id))
        }));
      }
      return {
        post: {
          id: p.id,
          category: normalizeCategory(p.category),
          title: p.title,
          body: p.body,
          nickname: p.nickname,
          author_id: p.author_id || '',
          created_at: p.created_at,
          images: Array.isArray(p.images) ? p.images : [],
          read_role: validRole(p.read_role, true),
          comment_role: validRole(p.comment_role, false),
          link_url: sanitizeLinkUrl(p.link_url) || null,
          link_label: sanitizeLinkUrl(p.link_url) ? (String(p.link_label || '').trim() || null) : null,
          is_private: Boolean(p.is_private),
          likeCount: embeddedCount(p.post_likes),
          commentCount: list.length,
          viewCount: Number(p.view_count) || 0,
          liked: Array.isArray(likedRows) && likedRows.length > 0,
          reactions,
          file: mapFileRow(Array.isArray(p.files) ? p.files[0] : p.files)
        },
        comments: list
      };
    },

    // v2.17.0 조회수 1 증가 — increment_post_view SECURITY DEFINER RPC
    async incrementPostView(id) {
      const n = Number(id);
      if (!Number.isFinite(n)) return null;
      const data = await sbRequest('/rest/v1/rpc/increment_post_view', {
        method: 'POST',
        prefer: 'return=representation',
        body: { p_post_id: n }
      });
      const v = Array.isArray(data) ? data[0] : data;
      const num = Number(v);
      return Number.isFinite(num) ? num : null;
    },

    // v2.17.0 @멘션 알림: 내 닉네임이 들어간 댓글을 모아옵니다 (RLS 상 내가 볼 수 있는 글의 댓글만 내려옴)
    async listMentionComments(nickname) {
      const nick = String(nickname || '').trim();
      if (!nick) return [];
      const pat = encodeURIComponent(`*@${nick}*`);
      const rows = await sbRequest(
        `/rest/v1/comments?body=ilike.${pat}&select=id,post_id,body,nickname,author_id,created_at,parent_id&order=created_at.desc&limit=100`
      );
      return (rows || []).map((c) => ({
        id: c.id,
        post_id: c.post_id,
        body: c.body,
        nickname: c.nickname,
        author_id: c.author_id || '',
        created_at: c.created_at,
        parent_id: c.parent_id || null
      }));
    },

    // v2.20.0 💬 내 댓글에 달린 답글 (알림용 · RLS 상 내가 볼 수 있는 글의 댓글만 내려옴)
    async listRepliesToMe(userId) {
      const me = String(userId || '').trim();
      if (!me) return [];
      const rows = await sbRequest(
        `/rest/v1/comments?parent_id=not.is.null&select=id,post_id,body,nickname,author_id,created_at,parent_id,parent:comments!parent_id(author_id)&order=created_at.desc&limit=200`
      );
      return (rows || [])
        .filter((c) => c.parent && String(c.parent.author_id || '') === me && String(c.author_id || '') !== me)
        .map((c) => ({
          id: c.id,
          post_id: c.post_id,
          body: c.body,
          nickname: c.nickname,
          author_id: c.author_id || '',
          created_at: c.created_at,
          parent_id: c.parent_id || null
        }));
    },

    // v2.16.0 알림: 내 글들에 달린 댓글을 한 번에 모아옵니다 (RLS 상 내가 볼 수 있는 글의 댓글만 내려옴)
    async listCommentsForPosts(postIds) {
      const ids = (Array.isArray(postIds) ? postIds : [])
        .map((x) => Number(x)).filter((n) => Number.isFinite(n)).slice(0, 80);
      if (!ids.length) return [];
      const rows = await sbRequest(
        `/rest/v1/comments?post_id=in.(${ids.join(',')})&select=id,post_id,body,nickname,author_id,created_at,parent_id&order=created_at.desc&limit=300`
      );
      return (rows || []).map((c) => ({
        id: c.id,
        post_id: c.post_id,
        body: c.body,
        nickname: c.nickname,
        author_id: c.author_id || '',
        created_at: c.created_at,
        parent_id: c.parent_id || null
      }));
    },

    async createPost(input) {
      const sess = state.session;
      if (!sess || !sess.token) throw apiError('invalid_token');
      let uploadedPath = null;
      if (input.file && input.file.blob) {
        uploadedPath = storagePathFor(input.file.name);
        await sbUploadFile(input.file.blob, uploadedPath, input.file.mime);
      }
      let data;
      try {
        data = await sbRequest('/rest/v1/rpc/create_post_as', {
          method: 'POST',
          prefer: 'return=representation',
          body: {
            p_token: sess.token,
            p_category: input.category,
            p_title: input.title == null ? '' : String(input.title),
            p_body: input.body == null ? '' : String(input.body),
            p_images: Array.isArray(input.images)
              ? input.images.map((im) => Object.assign(
                  { name: im.name, dataUrl: im.dataUrl, width: im.width || 0, height: im.height || 0 },
                  typeof im.thumb === 'string' && im.thumb ? { thumb: im.thumb } : {}
                ))
              : [],
            p_read_role: input.read_role ? String(input.read_role) : null,
            p_comment_role: input.comment_role ? String(input.comment_role) : null,
            p_link_url: input.link_url ? String(input.link_url) : null,
            p_link_label: input.link_label ? String(input.link_label) : null,
            p_is_private: Boolean(input.is_private)
          }
        });
      } catch (err) {
        if (isSchemaMissingError(err)) throw apiError('db_setup');
        throw err;
      }
      const obj = parseRpcObject(data);
      if (!obj || obj.ok !== true || !obj.post) throw apiError((obj && obj.reason) || 'unknown');
      const row = obj.post;

      let file = null;
      if (input.file && uploadedPath) {
        const fileRows = await sbRequest(
          '/rest/v1/files?select=id,file_name,mime_type,size_bytes,storage_path,created_at',
          {
            method: 'POST',
            prefer: 'return=representation',
            body: {
              post_id: row.id,
              file_name: input.file.name,
              mime_type: input.file.mime,
              size_bytes: input.file.size,
              storage_path: uploadedPath
            }
          }
        );
        file = mapFileRow(Array.isArray(fileRows) ? fileRows[0] : fileRows);
      }

      return {
        id: row.id,
        category: normalizeCategory(row.category),
        title: row.title,
        body: row.body,
        nickname: row.nickname,
        author_id: row.author_id || sess.userId,
        created_at: row.created_at,
        images: Array.isArray(row.images) ? row.images : [],
        read_role: validRole(row.read_role, true),
        comment_role: validRole(row.comment_role, false),
        link_url: sanitizeLinkUrl(row.link_url) || null,
        link_label: sanitizeLinkUrl(row.link_url) ? (String(row.link_label || '').trim() || null) : null,
        is_private: Boolean(row.is_private),
        likeCount: 0,
        commentCount: 0,
        viewCount: 0,
        liked: false,
        file
      };
    },

    // v2.14.3 글 삭제 = 소프트 삭제(휴지통 이동) — 서버 delete_post_as 가 휴지통으로 옮깁니다
    async deletePost(id, session) {
      if (!session || !session.token) return { ok: false, reason: 'forbidden' };
      const ok = await sbRequest('/rest/v1/rpc/delete_post_as', {
        method: 'POST',
        prefer: 'return=representation',
        body: { p_post_id: id, p_token: session.token }
      });
      if (ok === true) return { ok: true };
      const exists = await sbRequest(`/rest/v1/posts?id=eq.${id}&select=id&limit=1`);
      return { ok: false, reason: (Array.isArray(exists) && exists.length) ? 'forbidden' : 'not_found' };
    },

    /* ----- v2.14.3 휴지통 (최고 관리자 전용 RPC) ----- */
    async listTrashPosts(session) {
      if (!session || !session.token) return { ok: false, reason: 'invalid_token' };
      try {
        const data = await sbRequest('/rest/v1/rpc/list_trash_posts_as', {
          method: 'POST',
          prefer: 'return=representation',
          body: { p_token: session.token }
        });
        return parseRpcObject(data) || { ok: false, reason: 'unknown' };
      } catch (err) {
        if (isSchemaMissingError(err)) return { ok: false, reason: 'db_setup' };
        throw err;
      }
    },

    async restoreTrashPost(session, id) {
      if (!session || !session.token) return { ok: false, reason: 'invalid_token' };
      try {
        const data = await sbRequest('/rest/v1/rpc/restore_post_as', {
          method: 'POST',
          prefer: 'return=representation',
          body: { p_token: session.token, p_post_id: String(id) }
        });
        return parseRpcObject(data) || { ok: false, reason: 'unknown' };
      } catch (err) {
        if (isSchemaMissingError(err)) return { ok: false, reason: 'db_setup' };
        throw err;
      }
    },

    async permanentlyDeleteTrashPost(session, id) {
      if (!session || !session.token) return { ok: false, reason: 'invalid_token' };
      try {
        const data = await sbRequest('/rest/v1/rpc/permanently_delete_post_as', {
          method: 'POST',
          prefer: 'return=representation',
          body: { p_token: session.token, p_post_id: String(id) }
        });
        return parseRpcObject(data) || { ok: false, reason: 'unknown' };
      } catch (err) {
        if (isSchemaMissingError(err)) return { ok: false, reason: 'db_setup' };
        throw err;
      }
    },

    async emptyTrash(session) {
      if (!session || !session.token) return { ok: false, reason: 'invalid_token' };
      try {
        const data = await sbRequest('/rest/v1/rpc/empty_trash_as', {
          method: 'POST',
          prefer: 'return=representation',
          body: { p_token: session.token }
        });
        return parseRpcObject(data) || { ok: false, reason: 'unknown' };
      } catch (err) {
        if (isSchemaMissingError(err)) return { ok: false, reason: 'db_setup' };
        throw err;
      }
    },

    async updatePost(id, input, session) {
      if (!session || !session.token) return { ok: false, reason: 'forbidden' };
      const payload = {
        p_post_id: id,
        p_token: session.token,
        p_title: input.title == null ? '' : String(input.title),
        p_body: input.body == null ? '' : String(input.body)
      };
      if (input.images !== undefined && input.images !== null) {
        payload.p_images = Array.isArray(input.images)
          ? input.images.map((im) => Object.assign(
              { name: im.name, dataUrl: im.dataUrl, width: im.width || 0, height: im.height || 0 },
              typeof im.thumb === 'string' && im.thumb ? { thumb: im.thumb } : {}
            ))
          : [];
      }
      if (input.read_role !== undefined) {
        payload.p_read_role = (input.read_role === null || input.read_role === '' || input.read_role === 'board') ? 'board' : String(input.read_role);
      }
      if (input.comment_role !== undefined) {
        payload.p_comment_role = (input.comment_role === null || input.comment_role === '' || input.comment_role === 'board') ? 'board' : String(input.comment_role);
      }
      if (input.link_url !== undefined) {
        payload.p_link_url = input.link_url == null ? '' : String(input.link_url);
        payload.p_link_label = input.link_label == null ? '' : String(input.link_label);
      } else if (input.link_label !== undefined) {
        payload.p_link_label = input.link_label == null ? '' : String(input.link_label);
      }
      if (input.is_private !== undefined) payload.p_is_private = Boolean(input.is_private);
      let data;
      try {
        data = await sbRequest('/rest/v1/rpc/update_post_as', {
          method: 'POST',
          prefer: 'return=representation',
          body: payload
        });
      } catch (err) {
        if (isSchemaMissingError(err)) return { ok: false, reason: 'db_setup' };
        throw err;
      }
      if (typeof data === 'string') {
        try { data = JSON.parse(data); } catch (e) { data = null; }
      }
      return (data && typeof data === 'object') ? data : { ok: false, reason: 'unknown' };
    },

    async createComment(input) {
      const sess = state.session;
      if (!sess || !sess.token) throw apiError('invalid_token');
      // v2.22.0 📎 댓글 사진(최대 3장) · 🔒 비밀 댓글
      const images = cleanCommentImagesInput(input.images || []);
      let data;
      try {
        data = await sbRequest('/rest/v1/rpc/create_comment_as', {
          method: 'POST',
          prefer: 'return=representation',
          body: {
            p_token: sess.token,
            p_post_id: input.post_id,
            p_body: input.body,
            p_parent_id: input.parent_id == null ? null : Number(input.parent_id),
            p_images: images,
            p_is_private: Boolean(input.is_private)
          }
        });
      } catch (err) {
        if (isSchemaMissingError(err)) throw apiError('db_setup');
        throw err;
      }
      const obj = parseRpcObject(data);
      if (!obj || obj.ok !== true || !obj.comment) {
        throw apiError((obj && obj.reason) || 'unknown', { requiredRole: obj && obj.required_role });
      }
      return Object.assign({ parent_id: null, deleted_at: null, images: [], is_private: false, updated_at: null, masked: false, likeCount: 0, liked: false }, obj.comment);
    },

    // v2.22.0 ✏️ 댓글 수정 (본인 또는 관리자 · p_images/p_is_private 생략 시 기존 값 유지)
    async updateComment(commentId, input) {
      const sess = state.session;
      if (!sess || !sess.token) return { ok: false, reason: 'invalid_token' };
      const payload = {
        p_token: sess.token,
        p_comment_id: Number(commentId),
        p_body: input && input.body != null ? String(input.body) : ''
      };
      try {
        if (input && input.images !== undefined) payload.p_images = cleanCommentImagesInput(input.images || []);
      } catch (err) {
        return { ok: false, reason: (err && err.reason) || 'invalid_image' };
      }
      if (input && input.is_private !== undefined) payload.p_is_private = Boolean(input.is_private);
      try {
        const data = await sbRequest('/rest/v1/rpc/update_comment_as', {
          method: 'POST',
          prefer: 'return=representation',
          body: payload
        });
        return parseRpcObject(data) || { ok: false, reason: 'unknown' };
      } catch (err) {
        if (isSchemaMissingError(err)) return { ok: false, reason: 'db_setup' };
        throw err;
      }
    },

    // v2.22.0 😊 글 이모지 리액션 토글 (계정당 글·이모지 1개 · 다시 누르면 취소)
    async togglePostReaction(postId, emoji) {
      const sess = state.session;
      if (!sess || !sess.token) return { ok: false, reason: 'invalid_token' };
      try {
        const data = await sbRequest('/rest/v1/rpc/toggle_post_reaction_as', {
          method: 'POST',
          prefer: 'return=representation',
          body: { p_token: sess.token, p_post_id: Number(postId), p_emoji: String(emoji) }
        });
        return parseRpcObject(data) || { ok: false, reason: 'unknown' };
      } catch (err) {
        if (isSchemaMissingError(err)) return { ok: false, reason: 'db_setup' };
        throw err;
      }
    },

    // v2.20.0 👍 댓글 좋아요 토글 (계정당 1개 · 다시 누르면 취소)
    async toggleCommentLike(commentId) {
      const sess = state.session;
      if (!sess || !sess.token) return { ok: false, reason: 'invalid_token' };
      try {
        const data = await sbRequest('/rest/v1/rpc/toggle_comment_like_as', {
          method: 'POST',
          prefer: 'return=representation',
          body: { p_token: sess.token, p_comment_id: Number(commentId) }
        });
        return parseRpcObject(data) || { ok: false, reason: 'unknown' };
      } catch (err) {
        if (isSchemaMissingError(err)) return { ok: false, reason: 'db_setup' };
        throw err;
      }
    },

    // v2.20.0 🗂️ 수정 이력 조회 (작성자·관리자만)
    async listPostEdits(postId, session) {
      const token = session && session.token;
      if (!token) return { ok: false, reason: 'invalid_token' };
      try {
        const data = await sbRequest('/rest/v1/rpc/list_post_edits_as', {
          method: 'POST',
          prefer: 'return=representation',
          body: { p_token: token, p_post_id: Number(postId) }
        });
        return parseRpcObject(data) || { ok: false, reason: 'unknown' };
      } catch (err) {
        if (isSchemaMissingError(err)) return { ok: false, reason: 'db_setup' };
        throw err;
      }
    },

    async deleteComment(id, session) {
      if (!session || !session.token) return { ok: false, reason: 'forbidden' };
      const ok = await sbRequest('/rest/v1/rpc/delete_comment_as', {
        method: 'POST',
        prefer: 'return=representation',
        body: { p_comment_id: id, p_token: session.token }
      });
      if (ok === true) return { ok: true };
      const exists = await sbRequest(`/rest/v1/comments?id=eq.${id}&select=id&limit=1`);
      return { ok: false, reason: (Array.isArray(exists) && exists.length) ? 'forbidden' : 'not_found' };
    },

    async toggleLike(postId, clientId) {
      const existing = await sbRequest(
        `/rest/v1/post_likes?post_id=eq.${postId}&client_id=eq.${encodeURIComponent(clientId)}&select=post_id&limit=1`
      );
      const liked = Array.isArray(existing) && existing.length > 0;
      if (liked) {
        await sbRequest(
          `/rest/v1/post_likes?post_id=eq.${postId}&client_id=eq.${encodeURIComponent(clientId)}`,
          { method: 'DELETE', prefer: 'return=minimal' }
        );
      } else {
        await sbRequest('/rest/v1/post_likes?on_conflict=post_id,client_id', {
          method: 'POST',
          prefer: 'resolution=ignore-duplicates,return=minimal',
          body: { post_id: postId, client_id: clientId }
        });
      }
      const rows = await sbRequest(
        `/rest/v1/post_likes?post_id=eq.${postId}&select=client_id&limit=1000`
      );
      const list = rows || [];
      return { liked: list.some((r) => r.client_id === clientId), count: list.length };
    },

    /* ----- 계정 (SECURITY DEFINER RPC) ----- */
    async getAccountSalt(userId) {
      const data = await sbRequest('/rest/v1/rpc/get_account_salt', {
        method: 'POST',
        body: { p_user_id: userId }
      });
      return (typeof data === 'string' && data) ? data : null;
    },

    /* 이 기기의 세션 토큰만 서버에서 지웁니다 (다른 기기 로그인은 그대로 유지). */
    async logoutAccount(token) {
      if (!token) return { ok: true, revoked: false };
      const data = await sbRequest('/rest/v1/rpc/logout_account', {
        method: 'POST',
        prefer: 'return=representation',
        body: { p_token: token }
      });
      return (data && typeof data === 'object') ? data : { ok: true, revoked: false };
    },

    async loginAccount(userId, passwordHash) {
      const data = await sbRequest('/rest/v1/rpc/login_account', {
        method: 'POST',
        body: { p_user_id: userId, p_password_hash: passwordHash, p_user_agent: navigator.userAgent || null }
      });
      return normalizeRpcSession(data);
    },

    async registerAccount(input) {
      const second = String(input.secondPassword == null ? '' : input.secondPassword).trim();
      const data = await sbRequest('/rest/v1/rpc/register_account', {
        method: 'POST',
        body: {
          p_user_id: input.userId,
          p_nickname: input.nickname,
          p_salt: input.salt,
          p_password_hash: input.passwordHash,
          p_invite_code: String(input.inviteCode || '').trim(),
          p_second_password: second || null,
          p_phone: String(input.phone || '').trim() || null,
          p_user_agent: navigator.userAgent || null
        }
      });
      return normalizeRpcSession(data);
    },

    /* 2차 비밀번호 검증 (v2.14.2) — 성공 시에만 세션 토큰 반환 */
    async verifySecondPassword(challengeToken, secondPassword) {
      const data = await sbRequest('/rest/v1/rpc/verify_second_password', {
        method: 'POST',
        prefer: 'return=representation',
        body: {
          p_challenge_token: String(challengeToken || ''),
          p_second_password: String(secondPassword == null ? '' : secondPassword),
          p_user_agent: navigator.userAgent || null
        }
      });
      return normalizeRpcSession(data);
    },

    /* 내 비밀번호 변경 (v2.14.2) */
    async changeMyPassword(token, currentPassword, newPassword) {
      const data = await sbRequest('/rest/v1/rpc/change_my_password_as', {
        method: 'POST',
        prefer: 'return=representation',
        body: {
          p_token: String(token || ''),
          p_current_password: String(currentPassword == null ? '' : currentPassword),
          p_new_password: String(newPassword == null ? '' : newPassword)
        }
      });
      return parseRpcObject(data) || { ok: false, reason: 'unknown' };
    },

    /* 내 2차 비밀번호 설정·변경·해제 (v2.14.2) — 빈 값이면 해제 */
    async setMySecondPassword(token, currentPassword, newSecondPassword) {
      const data = await sbRequest('/rest/v1/rpc/set_my_second_password_as', {
        method: 'POST',
        prefer: 'return=representation',
        body: {
          p_token: String(token || ''),
          p_current_password: String(currentPassword == null ? '' : currentPassword),
          p_new_second_password: String(newSecondPassword == null ? '' : newSecondPassword)
        }
      });
      return parseRpcObject(data) || { ok: false, reason: 'unknown' };
    },

    /* 내 보안 상태 (v2.14.2) — 2차 비밀번호 설정 여부만 반환 */
    async getMySecurityStatus(token) {
      if (!token) return { ok: false, reason: 'invalid_token' };
      try {
        const data = await sbRequest('/rest/v1/rpc/get_my_security_status_as', {
          method: 'POST',
          prefer: 'return=representation',
          body: { p_token: String(token) }
        });
        return parseRpcObject(data) || { ok: false, reason: 'unknown' };
      } catch (err) {
        return { ok: false, reason: isSchemaMissingError(err) ? 'db_setup' : 'network' };
      }
    },

    /* ----- v2.24.0 ⏱️ 출퇴근 · 🛡️ 기기 세션 · 🎟️ 가입코드 · 👤 회원 관리자 메모 · 📣 전체 공지 ----- */
    async attendanceToggle(token, memo) {
      if (!token) return { ok: false, reason: 'invalid_token' };
      try {
        const body = { p_token: String(token) };
        if (memo != null && String(memo).trim()) body.p_memo = String(memo).trim().slice(0, 100);
        const data = await sbRequest('/rest/v1/rpc/attendance_toggle_as', { method: 'POST', prefer: 'return=representation', body });
        return parseRpcObject(data) || { ok: false, reason: 'unknown' };
      } catch (err) {
        return { ok: false, reason: isSchemaMissingError(err) ? 'db_setup' : 'network' };
      }
    },
    async listMyAttendance(token, from, to) {
      if (!token) return { ok: false, reason: 'invalid_token' };
      try {
        const body = { p_token: String(token) };
        if (from) body.p_from = String(from);
        if (to) body.p_to = String(to);
        const data = await sbRequest('/rest/v1/rpc/list_my_attendance_as', { method: 'POST', prefer: 'return=representation', body });
        return parseRpcObject(data) || { ok: false, reason: 'unknown' };
      } catch (err) {
        return { ok: false, reason: isSchemaMissingError(err) ? 'db_setup' : 'network' };
      }
    },
    async listAttendanceAsAdmin(token, from, to, accountId) {
      if (!token) return { ok: false, reason: 'invalid_token' };
      try {
        const body = { p_token: String(token) };
        if (from) body.p_from = String(from);
        if (to) body.p_to = String(to);
        if (accountId) body.p_account_id = String(accountId);
        const data = await sbRequest('/rest/v1/rpc/list_attendance_as', { method: 'POST', prefer: 'return=representation', body });
        return parseRpcObject(data) || { ok: false, reason: 'unknown' };
      } catch (err) {
        return { ok: false, reason: isSchemaMissingError(err) ? 'db_setup' : 'network' };
      }
    },
    /* ----- v2.28.0 💰 급여 설정 · ✏️ 출퇴근 기록 수정/추가/삭제 (관리자 RPC) ----- */
    async setAccountPayrollAsAdmin(token, accountId, hourlyWage, weeklyHolidayPay, taxWithhold) {
      if (!token) return { ok: false, reason: 'forbidden' };
      try {
        const data = await sbRequest('/rest/v1/rpc/set_account_payroll_as_admin', {
          method: 'POST',
          prefer: 'return=representation',
          body: {
            p_token: String(token),
            p_account_id: String(accountId || ''),
            p_hourly_wage: Math.round(Number(hourlyWage) || 0),
            p_weekly_holiday_pay: Boolean(weeklyHolidayPay),
            p_tax_withhold: Boolean(taxWithhold)
          }
        });
        return parseRpcObject(data) || { ok: false, reason: 'unknown' };
      } catch (err) {
        return { ok: false, reason: isSchemaMissingError(err) ? 'db_setup' : 'network' };
      }
    },
    async updateAttendanceAsAdmin(token, id, clockIn, clockOut, memo, editReason) {
      if (!token) return { ok: false, reason: 'forbidden' };
      try {
        const body = {
          p_token: String(token),
          p_id: Number(id),
          p_clock_in: clockIn ? String(clockIn) : null,
          p_clock_out: clockOut ? String(clockOut) : null,
          p_memo: memo == null ? null : String(memo)
        };
        if (editReason != null) body.p_edit_reason = String(editReason);
        const data = await sbRequest('/rest/v1/rpc/update_attendance_as_admin', { method: 'POST', prefer: 'return=representation', body });
        return parseRpcObject(data) || { ok: false, reason: 'unknown' };
      } catch (err) {
        return { ok: false, reason: isSchemaMissingError(err) ? 'db_setup' : 'network' };
      }
    },
    async createAttendanceAsAdmin(token, accountId, workDate, clockIn, clockOut, memo, editReason) {
      if (!token) return { ok: false, reason: 'forbidden' };
      try {
        const body = {
          p_token: String(token),
          p_account_id: String(accountId || ''),
          p_work_date: workDate ? String(workDate) : null,
          p_clock_in: clockIn ? String(clockIn) : null,
          p_clock_out: clockOut ? String(clockOut) : null,
          p_memo: memo == null ? '' : String(memo),
          p_edit_reason: editReason == null ? '' : String(editReason)
        };
        const data = await sbRequest('/rest/v1/rpc/create_attendance_as_admin', { method: 'POST', prefer: 'return=representation', body });
        return parseRpcObject(data) || { ok: false, reason: 'unknown' };
      } catch (err) {
        return { ok: false, reason: isSchemaMissingError(err) ? 'db_setup' : 'network' };
      }
    },
    async deleteAttendanceAsAdmin(token, id) {
      if (!token) return { ok: false, reason: 'forbidden' };
      try {
        const data = await sbRequest('/rest/v1/rpc/delete_attendance_as_admin', {
          method: 'POST',
          prefer: 'return=representation',
          body: { p_token: String(token), p_id: Number(id) }
        });
        return parseRpcObject(data) || { ok: false, reason: 'unknown' };
      } catch (err) {
        return { ok: false, reason: isSchemaMissingError(err) ? 'db_setup' : 'network' };
      }
    },

    async listMySessions(token) {
      if (!token) return { ok: false, reason: 'invalid_token' };
      try {
        const data = await sbRequest('/rest/v1/rpc/list_my_sessions_as', { method: 'POST', prefer: 'return=representation', body: { p_token: String(token) } });
        return parseRpcObject(data) || { ok: false, reason: 'unknown' };
      } catch (err) {
        return { ok: false, reason: isSchemaMissingError(err) ? 'db_setup' : 'network' };
      }
    },
    async revokeSession(token, sessionId) {
      if (!token) return { ok: false, reason: 'invalid_token' };
      try {
        const data = await sbRequest('/rest/v1/rpc/revoke_session_as', { method: 'POST', prefer: 'return=representation', body: { p_token: String(token), p_session_id: String(sessionId || '') } });
        return parseRpcObject(data) || { ok: false, reason: 'unknown' };
      } catch (err) {
        return { ok: false, reason: isSchemaMissingError(err) ? 'db_setup' : 'network' };
      }
    },
    async revokeOtherSessions(token) {
      if (!token) return { ok: false, reason: 'invalid_token' };
      try {
        const data = await sbRequest('/rest/v1/rpc/revoke_other_sessions_as', { method: 'POST', prefer: 'return=representation', body: { p_token: String(token) } });
        return parseRpcObject(data) || { ok: false, reason: 'unknown' };
      } catch (err) {
        return { ok: false, reason: isSchemaMissingError(err) ? 'db_setup' : 'network' };
      }
    },
    async listAccountSessionsAsAdmin(token, accountId) {
      if (!token) return { ok: false, reason: 'invalid_token' };
      try {
        const data = await sbRequest('/rest/v1/rpc/list_account_sessions_as_admin', { method: 'POST', prefer: 'return=representation', body: { p_token: String(token), p_account_id: String(accountId || '') } });
        return parseRpcObject(data) || { ok: false, reason: 'unknown' };
      } catch (err) {
        return { ok: false, reason: isSchemaMissingError(err) ? 'db_setup' : 'network' };
      }
    },
    async revokeAccountSessionAsAdmin(token, accountId, sessionId) {
      if (!token) return { ok: false, reason: 'invalid_token' };
      try {
        const data = await sbRequest('/rest/v1/rpc/revoke_account_session_as_admin', { method: 'POST', prefer: 'return=representation', body: { p_token: String(token), p_account_id: String(accountId || ''), p_session_id: String(sessionId || '') } });
        return parseRpcObject(data) || { ok: false, reason: 'unknown' };
      } catch (err) {
        return { ok: false, reason: isSchemaMissingError(err) ? 'db_setup' : 'network' };
      }
    },
    async revokeAllAccountSessionsAsAdmin(token, accountId) {
      if (!token) return { ok: false, reason: 'invalid_token' };
      try {
        const data = await sbRequest('/rest/v1/rpc/revoke_all_account_sessions_as_admin', { method: 'POST', prefer: 'return=representation', body: { p_token: String(token), p_account_id: String(accountId || '') } });
        return parseRpcObject(data) || { ok: false, reason: 'unknown' };
      } catch (err) {
        return { ok: false, reason: isSchemaMissingError(err) ? 'db_setup' : 'network' };
      }
    },
    async listSignupCodesAsAdmin(token) {
      if (!token) return { ok: false, reason: 'invalid_token' };
      try {
        const data = await sbRequest('/rest/v1/rpc/list_signup_codes_as_admin', { method: 'POST', prefer: 'return=representation', body: { p_token: String(token) } });
        return parseRpcObject(data) || { ok: false, reason: 'unknown' };
      } catch (err) {
        return { ok: false, reason: isSchemaMissingError(err) ? 'db_setup' : 'network' };
      }
    },
    async createSignupCodeAsAdmin(token, input) {
      if (!token) return { ok: false, reason: 'invalid_token' };
      try {
        const body = {
          p_token: String(token),
          p_code: String((input && input.code) || '').trim(),
          p_memo: String((input && input.memo) || '').trim(),
          p_one_time: Boolean(input && input.oneTime),
          p_expires_at: (input && input.expiresAt) || null
        };
        const data = await sbRequest('/rest/v1/rpc/create_signup_code_as_admin', { method: 'POST', prefer: 'return=representation', body });
        return parseRpcObject(data) || { ok: false, reason: 'unknown' };
      } catch (err) {
        return { ok: false, reason: isSchemaMissingError(err) ? 'db_setup' : 'network' };
      }
    },
    async deleteSignupCodeAsAdmin(token, id) {
      if (!token) return { ok: false, reason: 'invalid_token' };
      try {
        const data = await sbRequest('/rest/v1/rpc/delete_signup_code_as_admin', { method: 'POST', prefer: 'return=representation', body: { p_token: String(token), p_id: id ? String(id) : null } });
        return parseRpcObject(data) || { ok: false, reason: 'unknown' };
      } catch (err) {
        return { ok: false, reason: isSchemaMissingError(err) ? 'db_setup' : 'network' };
      }
    },
    async setAccountAdminNoteAsAdmin(token, accountId, note, alias) {
      if (!token) return { ok: false, reason: 'invalid_token' };
      try {
        const body = { p_token: String(token), p_account_id: String(accountId || ''), p_note: String(note == null ? '' : note) };
        if (alias !== undefined) body.p_alias = alias == null ? '' : String(alias);
        const data = await sbRequest('/rest/v1/rpc/set_account_admin_note_as', { method: 'POST', prefer: 'return=representation', body });
        return parseRpcObject(data) || { ok: false, reason: 'unknown' };
      } catch (err) {
        return { ok: false, reason: isSchemaMissingError(err) ? 'db_setup' : 'network' };
      }
    },
    async getActiveNotice(token) {
      if (!token) return { ok: false, reason: 'invalid_token' };
      try {
        const data = await sbRequest('/rest/v1/rpc/get_active_notice_as', { method: 'POST', prefer: 'return=representation', body: { p_token: String(token) } });
        return parseRpcObject(data) || { ok: false, reason: 'unknown' };
      } catch (err) {
        return { ok: false, reason: isSchemaMissingError(err) ? 'db_setup' : 'network' };
      }
    },
    async listSiteNoticesAsAdmin(token) {
      if (!token) return { ok: false, reason: 'invalid_token' };
      try {
        const data = await sbRequest('/rest/v1/rpc/list_site_notices_as_admin', { method: 'POST', prefer: 'return=representation', body: { p_token: String(token) } });
        return parseRpcObject(data) || { ok: false, reason: 'unknown' };
      } catch (err) {
        return { ok: false, reason: isSchemaMissingError(err) ? 'db_setup' : 'network' };
      }
    },
    async setSiteNoticeAs(token, input) {
      if (!token) return { ok: false, reason: 'invalid_token' };
      try {
        const body = {
          p_token: String(token),
          p_body: String((input && input.body) || ''),
          p_starts_at: (input && input.startsAt) || null,
          p_ends_at: (input && input.endsAt) || null,
          p_min_role: String((input && input.minRole) || 'member'),
          p_active: !(input && input.active === false),
          p_id: (input && input.id != null && String(input.id) !== '') ? Number(input.id) : null
        };
        const data = await sbRequest('/rest/v1/rpc/set_site_notice_as', { method: 'POST', prefer: 'return=representation', body });
        return parseRpcObject(data) || { ok: false, reason: 'unknown' };
      } catch (err) {
        return { ok: false, reason: isSchemaMissingError(err) ? 'db_setup' : 'network' };
      }
    },
    async deleteSiteNoticeAsAdmin(token, id) {
      if (!token) return { ok: false, reason: 'invalid_token' };
      try {
        const data = await sbRequest('/rest/v1/rpc/delete_site_notice_as_admin', { method: 'POST', prefer: 'return=representation', body: { p_token: String(token), p_id: id != null ? Number(id) : null } });
        return parseRpcObject(data) || { ok: false, reason: 'unknown' };
      } catch (err) {
        return { ok: false, reason: isSchemaMissingError(err) ? 'db_setup' : 'network' };
      }
    },

    /* ----- v2.18.0 📱 휴대폰 알림(웹 푸시) 구독 RPC ----- */
    async getMyPushStatus(token) {
      if (!token) return { ok: false, reason: 'invalid_token' };
      try {
        const data = await sbRequest('/rest/v1/rpc/get_my_push_status_as', {
          method: 'POST',
          prefer: 'return=representation',
          body: { p_token: String(token) }
        });
        return parseRpcObject(data) || { ok: false, reason: 'unknown' };
      } catch (err) {
        return { ok: false, reason: isSchemaMissingError(err) ? 'db_setup' : 'network' };
      }
    },
    async savePushSubscription(token, input) {
      if (!token) return { ok: false, reason: 'invalid_token' };
      try {
        const data = await sbRequest('/rest/v1/rpc/save_push_subscription_as', {
          method: 'POST',
          prefer: 'return=representation',
          body: {
            p_token: String(token),
            p_endpoint: String(input && input.endpoint || ''),
            p_p256dh: String(input && input.p256dh || ''),
            p_auth: String(input && input.auth || ''),
            p_user_agent: String(input && input.userAgent || ''),
            p_notify_comments: !(input && input.notifyComments === false),
            p_notify_mentions: !(input && input.notifyMentions === false)
          }
        });
        return parseRpcObject(data) || { ok: false, reason: 'unknown' };
      } catch (err) {
        return { ok: false, reason: isSchemaMissingError(err) ? 'db_setup' : 'network' };
      }
    },
    async deletePushSubscription(token, endpoint) {
      if (!token) return { ok: false, reason: 'invalid_token' };
      try {
        const data = await sbRequest('/rest/v1/rpc/delete_push_subscription_as', {
          method: 'POST',
          prefer: 'return=representation',
          body: { p_token: String(token), p_endpoint: endpoint ? String(endpoint) : null }
        });
        return parseRpcObject(data) || { ok: false, reason: 'unknown' };
      } catch (err) {
        return { ok: false, reason: isSchemaMissingError(err) ? 'db_setup' : 'network' };
      }
    },

    /* ----- 관리자 전용 RPC (토큰 검증은 항상 서버 DB) ----- */
    async getDashboardSnapshot(token) {
      if (!token) return null;
      const data = await sbRequest('/rest/v1/rpc/get_dashboard_snapshot', {
        method: 'POST',
        prefer: 'return=representation',
        body: { p_token: token }
      });
      return (data && typeof data === 'object' && !Array.isArray(data)) ? data : null;
    },

    // v2.19.0 🗓️ 매출 달력 — 관리자 토큰으로 최근 62일 sales_daily 조회 (SECURITY DEFINER RPC)
    async getSalesCalendar(token) {
      if (!token) return null;
      try {
        const data = await sbRequest('/rest/v1/rpc/get_sales_calendar_as', {
          method: 'POST',
          prefer: 'return=representation',
          body: { p_token: token }
        });
        return (data && typeof data === 'object' && !Array.isArray(data)) ? data : null;
      } catch (err) {
        if (isSchemaMissingError(err)) return null;
        console.warn('[사장님 톡] 매출 달력 데이터를 불러오지 못했어요', err);
        return null;
      }
    },

    // 로그인 토큰의 현재 등급만 조회 (admin / vip / member) — RPC 미적용 시 ok:false
    async getMyRole(token) {
      if (!token) return { ok: false, role: null };
      try {
        const data = await sbRequest('/rest/v1/rpc/get_my_role', {
          method: 'POST',
          prefer: 'return=representation',
          body: { p_token: token }
        });
        const role = typeof data === 'string' && data ? normalizeRole(data) : null;
        return { ok: true, role };
      } catch (err) {
        return { ok: false, role: null };
      }
    },

    async listAccountsAsAdmin(token) {
      if (!token) return null;
      const data = await sbRequest('/rest/v1/rpc/list_accounts_as_admin', {
        method: 'POST',
        prefer: 'return=representation',
        body: { p_token: token }
      });
      return Array.isArray(data) ? data : null;
    },

    async setAccountRoleAsAdmin(token, targetUserId, role) {
      if (!token) return { ok: false, reason: 'forbidden' };
      const data = await sbRequest('/rest/v1/rpc/set_account_role_as_admin', {
        method: 'POST',
        prefer: 'return=representation',
        body: { p_token: token, p_target_user_id: targetUserId, p_role: role }
      });
      return (data && typeof data === 'object') ? data : { ok: false, reason: 'unknown' };
    },

    async deleteAccountAsAdmin(token, targetUserId) {
      if (!token) return { ok: false, reason: 'forbidden' };
      const data = await sbRequest('/rest/v1/rpc/delete_account_as_admin', {
        method: 'POST',
        prefer: 'return=representation',
        body: { p_token: token, p_user_id: targetUserId }
      });
      return (data && typeof data === 'object') ? data : { ok: false, reason: 'unknown' };
    },

    /* ----- 구독권 · 리뷰 자동 답글 (SEURITY DEFINER RPC · 서버에서 구독권 검증) ----- */
    async setAccountSubscriptionAsAdmin(token, targetUserId, expiresAt, note) {
      if (!token) return { ok: false, reason: 'forbidden' };
      const body = { p_token: token, p_target_user_id: targetUserId, p_expires_at: expiresAt || null };
      if (note !== undefined) body.p_note = note;
      const data = await sbRequest('/rest/v1/rpc/set_account_subscription_as_admin', {
        method: 'POST',
        prefer: 'return=representation',
        body
      });
      return (data && typeof data === 'object') ? data : { ok: false, reason: 'unknown' };
    },

    async getMySubscription(token) {
      if (!token) return { ok: false, error: 'invalid_token' };
      try {
        const data = await sbRequest('/rest/v1/rpc/get_my_subscription', {
          method: 'POST',
          prefer: 'return=representation',
          body: { p_token: token }
        });
        return (data && typeof data === 'object') ? data : { ok: false, error: 'invalid_token' };
      } catch (err) {
        return { ok: false, error: isSchemaMissingError(err) ? 'db_setup' : 'network' };
      }
    },

    async getReviewAutoSettingsAs(token) {
      if (!token) return { ok: false, error: 'invalid_token' };
      const data = await sbRequest('/rest/v1/rpc/get_review_auto_settings_as', {
        method: 'POST',
        prefer: 'return=representation',
        body: { p_token: token }
      });
      return (data && typeof data === 'object') ? data : { ok: false, error: 'unknown' };
    },

    async saveReviewAutoSettingsAs(token, input) {
      if (!token) return { ok: false, error: 'invalid_token' };
      const data = await sbRequest('/rest/v1/rpc/save_review_auto_settings_as', {
        method: 'POST',
        prefer: 'return=representation',
        body: {
          p_token: token,
          p_enabled: Boolean(input && input.enabled),
          p_tone: (input && input.tone) || 'warm',
          p_reply_complaints: Boolean(input && input.replyComplaints),
          p_store_names: String((input && input.storeNames) || ''),
          p_baemin_id: String((input && input.baeminId) || ''),
          p_coupang_id: String((input && input.coupangId) || ''),
          p_is_shop_in_shop: Boolean(input && input.isShopInShop),
          p_shop_in_shop_stores: String((input && input.shopInShopStores) || ''),
          p_linked_accounts: Array.isArray(input && input.linkedAccounts) ? input.linkedAccounts : [],
          p_consent_agreed: Boolean(input && input.consentAgreed),
          p_consent_version: String((input && input.consentVersion) || REVIEW_CONSENT_VERSION)
        }
      });
      return (data && typeof data === 'object') ? data : { ok: false, error: 'unknown' };
    },

    /* ----- 게시판 (공개 SELECT + 관리자 토큰 RPC) ----- */
    async listBoards() {
      const rows = await sbRequest(
        '/rest/v1/boards?select=name,description,sort_order,writable,parent_name,created_at,board_type,max_images,allow_files,read_role,write_role,comment_role&order=sort_order.asc,name.asc&limit=200'
      );
      return Array.isArray(rows) ? sortBoards(rows) : [];
    },

    async addBoardAsAdmin(token, name, description, writable, parentName, settings) {
      if (!token) return { ok: false, reason: 'forbidden' };
      const st = settings && typeof settings === 'object' ? settings : {};
      const data = await sbRequest('/rest/v1/rpc/add_board_as_admin', {
        method: 'POST',
        prefer: 'return=representation',
        body: {
          p_token: token,
          p_name: name,
          p_description: description || '',
          p_writable: writable !== false,
          p_parent_name: parentName || null,
          p_board_type: st.board_type || 'general',
          p_max_images: st.max_images === undefined || st.max_images === null || st.max_images === '' ? 5 : Number(st.max_images),
          p_allow_files: Boolean(st.allow_files),
          p_read_role: st.read_role || 'member',
          p_write_role: st.write_role || 'member',
          p_comment_role: st.comment_role || 'member'
        }
      });
      return (data && typeof data === 'object') ? data : { ok: false, reason: 'unknown' };
    },

    async updateBoardAsAdmin(token, name, settings) {
      if (!token) return { ok: false, reason: 'forbidden' };
      const st = settings && typeof settings === 'object' ? settings : {};
      const body = { p_token: token, p_board_name: name };
      if (st.description !== undefined) body.p_description = st.description;
      if (st.writable !== undefined) body.p_writable = Boolean(st.writable);
      if (st.board_type !== undefined) body.p_board_type = st.board_type;
      if (st.max_images !== undefined) body.p_max_images = Number(st.max_images);
      if (st.allow_files !== undefined) body.p_allow_files = Boolean(st.allow_files);
      if (st.read_role !== undefined) body.p_read_role = st.read_role;
      if (st.write_role !== undefined) body.p_write_role = st.write_role;
      if (st.comment_role !== undefined) body.p_comment_role = st.comment_role;
      const data = await sbRequest('/rest/v1/rpc/update_board_as_admin', {
        method: 'POST',
        prefer: 'return=representation',
        body
      });
      return (data && typeof data === 'object') ? data : { ok: false, reason: 'unknown' };
    },

    async setBoardParentAsAdmin(token, name, parentName) {
      if (!token) return { ok: false, reason: 'forbidden' };
      const data = await sbRequest('/rest/v1/rpc/set_board_parent_as_admin', {
        method: 'POST',
        prefer: 'return=representation',
        body: { p_token: token, p_board_name: name, p_parent_name: parentName || null }
      });
      return (data && typeof data === 'object') ? data : { ok: false, reason: 'unknown' };
    },

    async deleteBoardAsAdmin(token, name) {
      if (!token) return { ok: false, reason: 'forbidden' };
      const data = await sbRequest('/rest/v1/rpc/delete_board_as_admin', {
        method: 'POST',
        prefer: 'return=representation',
        body: { p_token: token, p_name: name }
      });
      return (data && typeof data === 'object') ? data : { ok: false, reason: 'unknown' };
    },

    async reorderBoardsAsAdmin(token, names) {
      if (!token) return { ok: false, reason: 'forbidden' };
      const data = await sbRequest('/rest/v1/rpc/reorder_boards_as_admin', {
        method: 'POST',
        prefer: 'return=representation',
        body: { p_token: token, p_names: Array.isArray(names) ? names : [] }
      });
      return (data && typeof data === 'object') ? data : { ok: false, reason: 'unknown' };
    },

    /* ----- 탭·게시판 표시 이름 (공개 SELECT + 관리자 토큰 RPC) ----- */
    async listTabLabels() {
      const rows = await sbRequest(
        '/rest/v1/site_tab_labels?select=target_key,label&order=target_key.asc&limit=200'
      );
      const out = {};
      (Array.isArray(rows) ? rows : []).forEach((r) => {
        if (!r || !r.target_key || !r.label) return;
        out[r.target_key] = r.label;
      });
      return out;
    },

    async renameBoardAsAdmin(token, targetKey, newLabel) {
      if (!token) return { ok: false, reason: 'forbidden' };
      const data = await sbRequest('/rest/v1/rpc/rename_board_as_admin', {
        method: 'POST',
        prefer: 'return=representation',
        body: { p_token: token, p_target_key: targetKey, p_new_label: newLabel }
      });
      return (data && typeof data === 'object') ? data : { ok: false, reason: 'unknown' };
    },

    /* ----- v2.15.0 사이트 문구(히어로 배너) — 공개 읽기 / 관리자 저장 RPC ----- */
    async getSiteSettings() {
      try {
        const data = await sbRequest('/rest/v1/rpc/get_site_settings', { method: 'POST', body: {} });
        const obj = (data && typeof data === 'object' && !Array.isArray(data)) ? data : {};
        const out = Object.assign({}, DEFAULT_SITE_SETTINGS);
        Object.keys(DEFAULT_SITE_SETTINGS).forEach((k) => {
          if (typeof obj[k] === 'string' && obj[k].trim() !== '') out[k] = obj[k];
        });
        return out;
      } catch (err) {
        return Object.assign({}, DEFAULT_SITE_SETTINGS);
      }
    },

    async saveSiteSettingsAsAdmin(session, data) {
      const token = session && session.token;
      if (!token) return { ok: false, reason: 'forbidden' };
      const d = data || {};
      try {
        const res = await sbRequest('/rest/v1/rpc/save_site_settings_as_admin', {
          method: 'POST',
          prefer: 'return=representation',
          body: {
            p_token: token,
            p_hero_eyebrow: String(d.hero_eyebrow == null ? '' : d.hero_eyebrow),
            p_hero_title: String(d.hero_title == null ? '' : d.hero_title),
            p_hero_subtitle_accent: String(d.hero_subtitle_accent == null ? '' : d.hero_subtitle_accent),
            p_hero_subtitle_rest: String(d.hero_subtitle_rest == null ? '' : d.hero_subtitle_rest),
            p_hero_desc: String(d.hero_desc == null ? '' : d.hero_desc)
          }
        });
        const obj = parseRpcObject(res);
        return obj || { ok: false, reason: 'unknown' };
      } catch (err) {
        if (isSchemaMissingError(err)) return { ok: false, reason: 'db_setup' };
        throw err;
      }
    },

    /* ----- 메모장 (SECURITY DEFINER RPC · 서버 토큰 검증) ----- */
    async listMemos(session) {
      const token = session && session.token;
      if (!token) return { ok: false, reason: 'invalid_token' };
      try {
        const data = await sbRequest('/rest/v1/rpc/list_memos_as', {
          method: 'POST',
          prefer: 'return=representation',
          body: { p_token: token }
        });
        return (data && typeof data === 'object') ? data : { ok: false, reason: 'unknown' };
      } catch (err) {
        if (isSchemaMissingError(err)) return { ok: false, reason: 'db_setup' };
        throw err;
      }
    },

    async createMemo(session, title, body) {
      const token = session && session.token;
      if (!token) return { ok: false, reason: 'invalid_token' };
      try {
        const data = await sbRequest('/rest/v1/rpc/create_memo_as', {
          method: 'POST',
          prefer: 'return=representation',
          body: { p_token: token, p_title: title == null ? '' : String(title), p_body: body == null ? '' : String(body) }
        });
        return (data && typeof data === 'object') ? data : { ok: false, reason: 'unknown' };
      } catch (err) {
        if (isSchemaMissingError(err)) return { ok: false, reason: 'db_setup' };
        throw err;
      }
    },

    async updateMemo(session, id, title, body) {
      const token = session && session.token;
      if (!token) return { ok: false, reason: 'invalid_token' };
      try {
        const data = await sbRequest('/rest/v1/rpc/update_memo_as', {
          method: 'POST',
          prefer: 'return=representation',
          body: { p_token: token, p_memo_id: id, p_title: title == null ? '' : String(title), p_body: body == null ? '' : String(body) }
        });
        return (data && typeof data === 'object') ? data : { ok: false, reason: 'unknown' };
      } catch (err) {
        if (isSchemaMissingError(err)) return { ok: false, reason: 'db_setup' };
        throw err;
      }
    },

    async deleteMemo(session, id) {
      const token = session && session.token;
      if (!token) return { ok: false, reason: 'invalid_token' };
      try {
        const data = await sbRequest('/rest/v1/rpc/delete_memo_as', {
          method: 'POST',
          prefer: 'return=representation',
          body: { p_token: token, p_memo_id: id }
        });
        return (data && typeof data === 'object') ? data : { ok: false, reason: 'unknown' };
      } catch (err) {
        if (isSchemaMissingError(err)) return { ok: false, reason: 'db_setup' };
        throw err;
      }
    }
  };

  const api = PREVIEW_MODE ? previewApi : supabaseApi;

  /* ===================== 앱 상태 ===================== */
  const clientId = getClientId();
  const state = {
    session: null,
    posts: [],
    category: '전체',
    navGroup: null,
    query: '',
    loading: true,
    loadError: false,
    dbNotReady: false,
    dashboardData: null,
    dashboardStatus: 'idle',
    dashboardToken: null,
    salesCalendar: null,
    roleAccounts: null,
    roleLoading: false,
    roleError: '',
    roleQuery: '',
    boards: cloneDefaultBoards(),
    boardFallback: false,
    boardLoading: false,
    boardReordering: false,
    boardUpdating: false,
    boardError: '',
    tabLabels: {},
    tabLabelsFallback: false,
    renamingKey: null,
    renamingBusy: false,
    boardSettingsKey: null,
    boardSubCollapsed: new Set(),
    boardAddType: 'general',
    sessionRemember: true,
    sessionAutoExpired: false,
    feedScrollY: 0,
    currentPostId: null,
    lastViewedPostId: null,
    returnFocusPostId: null,
    detail: null,
    replyTarget: null,
    commentLiking: new Set(),
    editHistoryOpen: false,
    // v2.22.0 😊 이모지 리액션 · 📎 댓글 사진 · 🔒 비밀 댓글 · ✏️ 댓글 수정
    reacting: new Set(),
    commentDraft: { images: [], isPrivate: false },
    replyDraft: { images: [], isPrivate: false },
    editingComment: null,
    commentEditBusy: false,
    homeLayoutOpen: false,
    composeCategory: '자유',
    resourceCategory: '자유',
    composeImages: [],
    composeReadRole: '',
    composeCommentRole: '',
    composeEditing: null,
    composing: false,
    resourcing: false,
    commenting: false,
    liking: new Set(),
    noticeToggling: new Set(),
    composeFile: null,
    resourceFile: null,
    pendingAction: null,
    confirmAction: null,
    authMode: 'login',
    recipeFile: null,
    recipeEditingId: null,
    recipeEditingPost: null,
    recipeScale: 1,
    composingRecipe: false,
    memoFilter: 'all',
    memos: [],
    memoEditingId: null,
    memoBusy: false,
    compData: null,
    compLoading: null,
    compCategory: '김치찜',
    compAutoHandled: false,
    siteSettings: Object.assign({}, DEFAULT_SITE_SETTINGS),
    lightbox: null,
    chatSending: false,
    trash: [],
    trashCount: 0,
    trashLoading: false,
    trashError: '',
    trashBusy: false,
    // v2.16.0: 정렬(최신순/좋아요순/댓글 많은순) · 내 글만 보기 · 새 댓글 알림 · 새 버전 배너
    sortMode: 'latest',
    mineOnly: false,
    // v2.17.0: 작성자 필터 · 글자 크기 · 포인트 색상 · 임시저장 · 조회수
    authorFilter: null,
    fontSize: FONT_DEFAULT,
    accentTheme: 'default',
    composeDraftPrompt: null,
    composeDraftTimer: null,
    composeDraftCat: null,
    composeDraftActive: false,
    viewBusy: new Set(),
    notifComments: [],
    notifSeen: new Set(),
    notifBusy: false,
    notifPanelOpen: false,
    pendingCommentFocus: null,
    updateReady: null,
    // v2.24.0 ⏱️ 출퇴근 · 🛡️ 로그인 기기 · 🎟️ 가입코드 · 👤 회원 관리자 메모 · 📣 전체 공지
    attendance: null,
    attendanceBusy: false,
    // v2.27.0 📅 출퇴근 달력 (프로필 기본 표시 · 홈 토글 · 관리자 회원별/전체)
    attCal: { ym: null, selected: null, items: [], loading: false, error: '', loaded: false, payroll: null },
    attCalHomeOpen: attCalOpenOf('home', false),
    attCalProfileOpen: attCalOpenOf('profile', true),
    adminAttCal: {},
    adminAllAtt: { open: attCalOpenOf('adminAll', false), ym: null, selected: null, items: [], loading: false, error: '', loaded: false, payrollByAccount: {}, byAccount: [] },
    // v2.28.0 💰 급여 · 출퇴근 수정 · 급여명세서
    attPayEdit: null,
    payslip: null,
    mySessions: null,
    mySessionsLoading: false,
    mySessionsError: '',
    roleTab: 'members',
    adminAttendance: null,
    adminAttendanceLoading: false,
    adminAttendanceError: '',
    adminNoteEditing: null,
    adminAttOpen: null,
    adminSessions: {},
    signupCodes: null,
    signupCodesLoading: false,
    signupCodeError: '',
    signupCodeCreated: '',
    siteNotices: null,
    siteNoticesLoading: false,
    siteNoticeError: '',
    noticePopup: null,
    adminAttendancePromise: null,
    // v2.25.0 🔄 자동 새로고침 · 📌 안 읽은 새 글 배지 · 🔍 최근 검색어
    newPostsCount: 0,
    autoRefreshBusy: false,
    recentSearchOpen: false
  };

  /* ===================== 세션 =====================
     · '자동 로그인' 체크 ON  → 세션 토큰을 localStorage 에 저장하고 24시간(expiresAt) 유지
       (브라우저를 닫았다 다시 열어도 24시간 동안 로그인 유지)
     · '자동 로그인' 체크 OFF → 세션 토큰을 sessionStorage 에만 저장 (탭을 닫으면 자동 로그아웃)
     · 만료(expiresAt 경과) 시 두 저장소를 모두 비우고 자동 로그아웃 + 다시 로그인 안내
     · 비밀번호·비밀번호 해시는 어느 저장소에도 저장하지 않습니다 — 세션 토큰만 저장합니다.
     · 초기 로드 시 localStorage → sessionStorage 순서로 복원합니다. */
  const AUTO_LOGIN_TTL_MS = 24 * 60 * 60 * 1000; // 24시간
  let sessionExpiryTimer = null;

  function isSessionExpired(session) {
    const s = session || state.session;
    if (!s) return false;
    const exp = Number(s.expiresAt);
    return Number.isFinite(exp) && exp > 0 && exp <= Date.now();
  }

  function scheduleSessionExpiryTimer() {
    if (sessionExpiryTimer) {
      clearTimeout(sessionExpiryTimer);
      sessionExpiryTimer = null;
    }
    const s = state.session;
    if (!s) return;
    const exp = Number(s.expiresAt);
    if (!Number.isFinite(exp) || exp <= 0) return;
    const delay = exp - Date.now();
    if (delay <= 0) {
      handleAutoLoginExpired();
      return;
    }
    // setTimeout 최대 지연(약 24.8일)을 넘으면 아직 걸지 않습니다 (24시간은 안전)
    if (delay > 2147483000) return;
    sessionExpiryTimer = setTimeout(() => {
      sessionExpiryTimer = null;
      if (state.session && isSessionExpired(state.session)) handleAutoLoginExpired();
    }, delay + 200);
  }

  function readAutoLoginPref() {
    try {
      const v = localStorage.getItem(LS.autoLogin);
      return v === '0' ? false : true; // 저장된 값이 없으면 기본값 ON
    } catch (e) { return true; }
  }

  function writeAutoLoginPref(checked) {
    try { localStorage.setItem(LS.autoLogin, checked ? '1' : '0'); } catch (e) { /* 무시 */ }
  }

  function applyAutoLoginPref() {
    const box = $('loginAutoLogin');
    if (box) box.checked = readAutoLoginPref();
  }

  function loadStoredSession() {
    try {
      let raw = null;
      let remember = true;
      try { raw = localStorage.getItem(LS.session); } catch (e) { raw = null; }
      if (!raw) {
        try { raw = sessionStorage.getItem(LS.session); } catch (e) { raw = null; }
        if (raw) remember = false;
      }
      state.sessionRemember = remember;
      if (!raw) return null;
      const s = JSON.parse(raw);
      if (!s || !s.userId) return null;

      // 24시간 자동 로그인 만료 검사 — 지났으면 두 저장소를 즉시 비우고 재로그인 안내
      if (s.expiresAt !== undefined && s.expiresAt !== null) {
        const exp = Number(s.expiresAt);
        if (!Number.isFinite(exp) || exp <= Date.now()) {
          try { localStorage.removeItem(LS.session); } catch (e) { /* 무시 */ }
          try { sessionStorage.removeItem(LS.session); } catch (e) { /* 무시 */ }
          state.sessionAutoExpired = true;
          return null;
        }
      } else if (remember) {
        // 업데이트 전에 저장된 자동 로그인 세션은 지금부터 24시간으로 만료 시각을 잡아 둡니다.
        s.expiresAt = Date.now() + AUTO_LOGIN_TTL_MS;
        try {
          localStorage.setItem(LS.session, JSON.stringify(s));
          sessionStorage.removeItem(LS.session);
        } catch (e) { /* 무시 */ }
      }

      const userId = normalizeUserId(s.userId);
      if (userId === ADMIN_ID) {
        const rawToken = s.token || null;
        const token = PREVIEW_MODE ? 'local-admin' : (rawToken && rawToken !== 'local-admin' ? rawToken : null);
        return { userId: ADMIN_ID, nickname: ADMIN_NICKNAME, role: 'admin', token, expiresAt: s.expiresAt || null };
      }
      if (PREVIEW_MODE) {
        const acc = previewAccounts.read().find((a) => a.userId === userId);
        if (!acc) return null;
        const admin = acc.role === 'admin' || readAdminGrants().includes(acc.userId);
        const role = admin ? 'admin' : (acc.role === 'vip' ? 'vip' : 'member');
        return { userId: acc.userId, nickname: acc.nickname, role, token: s.token || acc.token || null, expiresAt: s.expiresAt || null };
      }
      return {
        userId,
        nickname: s.nickname || userId,
        role: normalizeRole(s.role),
        token: s.token || null,
        expiresAt: s.expiresAt || null
      };
    } catch (e) {
      return null;
    }
  }

  function persistSession(session) {
    try {
      if (session) {
        const raw = JSON.stringify(session);
        if (state.sessionRemember) {
          localStorage.setItem(LS.session, raw);
          sessionStorage.removeItem(LS.session);
        } else {
          sessionStorage.setItem(LS.session, raw);
          localStorage.removeItem(LS.session);
        }
      } else {
        // 로그아웃 · 만료 · 추방 시 두 저장소 모두 즉시 삭제
        localStorage.removeItem(LS.session);
        sessionStorage.removeItem(LS.session);
      }
    } catch (e) { /* 무시 */ }
  }

  function setSession(session, remember) {
    if (session && typeof remember === 'boolean') state.sessionRemember = remember;
    const prevUserId = state.session ? normalizeUserId(state.session.userId) : '';
    state.session = session;
    if (!session || normalizeUserId(session.userId) !== prevUserId) {
      // v2.24.0 계정이 바뀌거나 로그아웃하면 이전 계정의 출퇴근·기기·회원 목록을 비웁니다
      state.attendance = null;
      // v2.27.0 📅 출퇴근 달력 상태도 계정이 바뀌면 비웁니다
      state.attCal = { ym: null, selected: null, items: [], loading: false, error: '', loaded: false, payroll: null };
      state.attCalHomeOpen = attCalOpenOf('home', false);
      state.attCalProfileOpen = attCalOpenOf('profile', true);
      state.adminAttCal = {};
      state.adminAllAtt = { open: attCalOpenOf('adminAll', false), ym: null, selected: null, items: [], loading: false, error: '', loaded: false, payrollByAccount: {}, byAccount: [] };
      state.attPayEdit = null;
      state.payslip = null;
      selfAttCalSeq += 1;
      adminAllAttSeq += 1;
      Object.keys(adminMemberAttSeq).forEach((k) => { adminMemberAttSeq[k] += 1; });
      state.mySessions = null;
      state.mySessionsError = '';
      state.roleAccounts = null;
      state.adminAttendance = null;
      renderAttendanceWidgets();
      renderMySessions();
    }
    persistSession(session);
    updateAuthUI();
    scheduleSessionExpiryTimer();
    applyRoleView({ resetCategory: true });
    // v2.15.0: 서버 RLS 가 요청 토큰의 등급으로 글을 걸러 주므로 로그인/로그아웃 때 목록을 다시 불러옵니다.
    if (typeof init !== 'function' || state.initDone) {
      state.detail = null;
      refreshPosts({ silent: true });
    }
  }

  // 주요 보호 액션 진입 시 24시간 만료를 한 번 더 확인합니다.
  function ensureActiveSession() {
    if (state.session && isSessionExpired(state.session)) {
      handleAutoLoginExpired();
      return false;
    }
    return true;
  }

  function canDelete(item) {
    if (!state.session || !item) return false;
    if (isAdminUser()) return true;
    return item.author_id === state.session.userId;
  }

  // 최고 관리자(dldydtjq159) 여부 — 휴지통은 이 계정에만 열립니다
  function isOwnerUser() {
    return Boolean(state.session && isOwnerId(state.session.userId));
  }

  function updateAuthUI() {
    const loggedIn = Boolean(state.session);
    const admin = isAdminUser();
    $('authBtn').hidden = loggedIn;
    $('userChip').hidden = !loggedIn;
    const roleManageBtn = $('roleManageBtn');
    if (roleManageBtn) roleManageBtn.hidden = !admin;
    const boardManageBtn = $('boardManageBtn');
    if (boardManageBtn) boardManageBtn.hidden = !admin;
    const adminBarBtn = $('adminBarBtn');
    if (adminBarBtn) adminBarBtn.hidden = !admin;
    const adminBarBoardBtn = $('adminBarBoardBtn');
    if (adminBarBoardBtn) adminBarBoardBtn.hidden = !admin;
    const adminBarTrashBtn = $('adminBarTrashBtn');
    if (adminBarTrashBtn) adminBarTrashBtn.hidden = !isOwnerUser();
    updateHeroEditButton();
    const accountRoleBtn = $('accountRoleBtn');
    if (accountRoleBtn) accountRoleBtn.hidden = !admin;
    if (loggedIn) {
      const name = state.session.nickname || state.session.userId;
      $('userChipName').textContent = name;
      $('userChipAvatar').textContent = name.trim().charAt(0) || '?';
      const roleNow = currentRole();
      $('userChipAvatar').style.background = roleNow === 'admin'
        ? 'linear-gradient(140deg, #F5C76A, #E23744)'
        : roleNow === 'vip'
        ? 'linear-gradient(140deg, #A78BFA, #60A5FA)'
        : `linear-gradient(140deg, ${avatarColor(name)}, ${avatarColor(name + 'x')})`;
      $('userChip').setAttribute('aria-label', `${name}님 계정 열기 (${roleNow === 'admin' ? '관리자' : roleNow === 'vip' ? 'VIP' : '일반'} 등급)`);
    }
    if (!admin && $('roleOverlay') && !$('roleOverlay').hidden) closeOverlay($('roleOverlay'));
    if (!admin && $('boardOverlay') && !$('boardOverlay').hidden) closeOverlay($('boardOverlay'));
    updateTrashBadges();
    updateSidebarUser();
    if (window.BOSS_STORE_CONTROL) window.BOSS_STORE_CONTROL.refreshAuth();
    updateDashAccess();
    loadDashboardData();
    if (!$('detailView').hidden && state.detail) {
      renderDetail({ keepScroll: true, keepDraft: true });
    }
  }

  /* ===================== 인증 흐름 ===================== */
  async function attemptLogin(userId, password) {
    // v2.14.2: 관리자도 서버(미리보기는 오버라이드)의 salt/hash 로 검증합니다.
    //   · 프로필에서 비밀번호를 바꿔도 새 비밀번호로 바로 로그인됩니다.
    //   · 2차 비밀번호가 설정돼 있으면 서버가 세션 대신 챌린지 토큰만 돌려줍니다.
    if (userId === ADMIN_ID && PREVIEW_MODE) {
      const st = adminSecurityState();
      if (!st.salt || !st.passwordHash) {
        return { ok: false, message: '관리자 계정이 설정되지 않았어요.' };
      }
    }
    const salt = await api.getAccountSalt(userId);
    if (!salt) return { ok: false, message: '아이디 또는 비밀번호가 맞지 않아요.' };
    const hash = await sha256Hex(`${salt}:${password}`);
    const res = await api.loginAccount(userId, hash);
    if (!res || !res.ok) return { ok: false, message: '아이디 또는 비밀번호가 맞지 않아요.' };
    if (res.requiresSecondPassword) {
      return {
        ok: true,
        requiresSecondPassword: true,
        challengeToken: res.challengeToken,
        userId
      };
    }
    return { ok: true, session: res.session };
  }

  function requireLogin(action) {
    if (!ensureActiveSession()) return;
    if (state.session) {
      action();
      return;
    }
    state.pendingAction = action;
    openAuth('login');
    toast('로그인 후 이용할 수 있어요');
  }

  /* ===================== 비밀번호 보기/숨기기 토글 ===================== */
  const PW_EYE_SVG = '<svg class="pw-icon pw-icon-eye" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M2.2 12S5.8 5.2 12 5.2 21.8 12 21.8 12 18.2 18.8 12 18.8 2.2 12 2.2 12z"/><circle cx="12" cy="12" r="3.1"/></svg>';
  const PW_EYE_OFF_SVG = '<svg class="pw-icon pw-icon-eye-off" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M3.2 3.2l17.6 17.6"/><path d="M10.6 5.4A11 11 0 0 1 12 5.2c6.2 0 9.8 6.8 9.8 6.8a18 18 0 0 1-3.3 4.4"/><path d="M6.5 6.7A17.6 17.6 0 0 0 2.2 12s3.6 6.8 9.8 6.8a10.7 10.7 0 0 0 4.5-1"/><path d="M9.9 9.9a3.1 3.1 0 0 0 4.2 4.2"/></svg>';

  // HTML에 토글 없이 들어온 input[type="password"]도 자동으로 감싸 줍니다.
  function enhancePasswordInputs(root) {
    const scope = root || document;
    scope.querySelectorAll('input[type="password"]').forEach((input) => {
      if (input.closest('.pw-field')) return;
      const wrap = document.createElement('div');
      wrap.className = 'pw-field';
      input.parentNode.insertBefore(wrap, input);
      wrap.appendChild(input);
      input.classList.add('has-pw-toggle');
      wrap.insertAdjacentHTML('beforeend',
        '<button type="button" class="pw-toggle" aria-label="비밀번호 보기" aria-pressed="false" aria-controls="' + (input.id || '') + '" title="비밀번호 보기" data-show-label="비밀번호 보기" data-hide-label="비밀번호 숨기기">' +
        PW_EYE_SVG + PW_EYE_OFF_SVG + '</button>');
    });
  }

  function applyPasswordToggleState(toggle, visible) {
    if (!toggle) return;
    const showLabel = toggle.getAttribute('data-show-label') || '비밀번호 보기';
    const hideLabel = toggle.getAttribute('data-hide-label') || '비밀번호 숨기기';
    const label = visible ? hideLabel : showLabel;
    toggle.setAttribute('aria-pressed', String(visible));
    toggle.setAttribute('aria-label', label);
    toggle.setAttribute('title', label);
  }

  function togglePasswordField(toggle, fromPointer) {
    if (!toggle) return;
    const wrap = toggle.closest('.pw-field');
    const input = wrap ? wrap.querySelector('input') : null;
    if (!input) return;
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    applyPasswordToggleState(toggle, show);
    // 마우스·터치로 눌렀을 때는 입력칸에 포커스를 그대로 두어 바로 이어서 타이핑할 수 있게 합니다.
    // (키보드 Enter/Space로 눌렀을 때는 버튼에 포커스를 남겨 둡니다.)
    if (fromPointer) {
      try { input.focus({ preventScroll: true }); } catch (e) { input.focus(); }
      try { input.setSelectionRange(input.value.length, input.value.length); } catch (e) { /* noop */ }
    }
  }

  // 로그인 창을 닫거나 로그인↔회원가입 탭을 바꾸면 비밀번호를 다시 가려 둡니다.
  function hideAllPasswords(root) {
    const scope = root || document;
    scope.querySelectorAll('.pw-field').forEach((wrap) => {
      const input = wrap.querySelector('input');
      const toggle = wrap.querySelector('.pw-toggle');
      if (input && input.type !== 'password') input.type = 'password';
      applyPasswordToggleState(toggle, false);
    });
  }

  function openAuth(mode) {
    state.authMode = mode === 'signup' ? 'signup' : 'login';
    $('loginForm').reset();
    $('signupForm').reset();
    applyAutoLoginPref();
    $('loginError').textContent = '';
    const expiredNotice = $('authExpiredNotice');
    if (expiredNotice) {
      expiredNotice.hidden = true;
      expiredNotice.textContent = '로그인 정보가 만료됐어요. 다시 로그인해 주세요.';
    }
    clearSignupErrors();
    ['loginId', 'loginPassword', 'signupId', 'signupNickname', 'signupInviteCode', 'signupPassword', 'signupPasswordConfirm', 'signupSecondPassword']
      .forEach((id) => $(id).classList.remove('invalid'));
    setAuthMode(state.authMode, true);
    openOverlay($('authOverlay'));
    setTimeout(() => {
      if ($('authOverlay').hidden) return;
      const focusId = state.authMode === 'login' ? 'loginId' : 'signupId';
      $(focusId).focus({ preventScroll: true });
    }, 160);
  }

  function setAuthMode(mode, skipFocus) {
    state.authMode = mode === 'signup' ? 'signup' : 'login';
    hideAllPasswords($('authOverlay'));
    const isLogin = state.authMode === 'login';
    $('loginForm').hidden = !isLogin;
    $('signupForm').hidden = isLogin;
    $('authTabLogin').classList.toggle('active', isLogin);
    $('authTabSignup').classList.toggle('active', !isLogin);
    $('authTabLogin').setAttribute('aria-selected', String(isLogin));
    $('authTabSignup').setAttribute('aria-selected', String(!isLogin));
    $('authTitle').textContent = isLogin ? '로그인' : '회원가입';
    if (!skipFocus && !$('authOverlay').hidden) {
      const focusId = isLogin ? 'loginId' : 'signupId';
      setTimeout(() => { if (!$('authOverlay').hidden) $(focusId).focus({ preventScroll: true }); }, 30);
    }
  }

  function closeAuth() {
    hideAllPasswords($('authOverlay'));
    closeOverlay($('authOverlay'));
    state.pendingAction = null;
  }

  function completeAuth(session, message, remember) {
    const expiredNotice = $('authExpiredNotice');
    if (expiredNotice) expiredNotice.hidden = true;
    // 2차 비밀번호 확인 팝업이 열려 있으면 함께 정리
    if ($('secondPwOverlay') && !$('secondPwOverlay').hidden) {
      hideAllPasswords($('secondPwOverlay'));
      closeOverlay($('secondPwOverlay'));
    }
    resetSecondPwUi();
    const rememberOn = typeof remember === 'boolean' ? remember : true;
    const nextSession = Object.assign({}, session);
    if (rememberOn) {
      // 자동 로그인 ON: 지금으로부터 24시간 뒤 만료
      nextSession.expiresAt = Date.now() + AUTO_LOGIN_TTL_MS;
    } else {
      // 자동 로그인 OFF: sessionStorage 에만 저장(브라우저 닫으면 종료) — 24시간 만료 없음
      delete nextSession.expiresAt;
    }
    setSession(nextSession, rememberOn);
    hideAllPasswords($('authOverlay'));
    closeOverlay($('authOverlay'));
    toast(message);
    loadMyAttendance();
    loadMySessions();
    setTimeout(() => { try { checkActiveNotice(); } catch (e) { /* 무시 */ } }, 520);
    const pending = state.pendingAction;
    state.pendingAction = null;
    if (typeof pending === 'function') {
      setTimeout(() => {
        try { pending(); } catch (e) { console.error('[사장님 톡] 후속 동작 실패', e); }
      }, 320);
    }
  }

  function clearSignupErrors() {
    ['signupIdError', 'signupNicknameError', 'signupInviteCodeError', 'signupPasswordError', 'signupSecondPasswordError', 'signupPhoneError', 'signupError']
      .forEach((id) => { const el = $(id); if (el) el.textContent = ''; });
    ['signupId', 'signupNickname', 'signupInviteCode', 'signupPassword', 'signupPasswordConfirm', 'signupSecondPassword', 'signupPhone']
      .forEach((id) => { const el = $(id); if (el) el.classList.remove('invalid'); });
  }

  /* ===================== 로그인 2차 비밀번호 확인 팝업 (v2.14.2) ===================== */
  const secondPwUi = { challengeToken: null, userId: null, autoLogin: true };

  function resetSecondPwUi() {
    secondPwUi.challengeToken = null;
    secondPwUi.userId = null;
    secondPwUi.autoLogin = true;
  }

  function openSecondPwModal(data) {
    secondPwUi.challengeToken = data.challengeToken;
    secondPwUi.userId = data.userId || '';
    secondPwUi.autoLogin = Boolean(data.autoLogin);
    $('secondPwInput').value = '';
    $('secondPwInput').classList.remove('invalid');
    $('secondPwError').textContent = '';
    hideAllPasswords($('secondPwOverlay'));
    openOverlay($('secondPwOverlay'));
    setTimeout(() => {
      if ($('secondPwOverlay').hidden) return;
      $('secondPwInput').focus({ preventScroll: true });
    }, 160);
  }

  function closeSecondPwModal(cancelled) {
    hideAllPasswords($('secondPwOverlay'));
    closeOverlay($('secondPwOverlay'));
    resetSecondPwUi();
    if (cancelled) {
      toast('로그인을 취소했어요');
      setTimeout(() => {
        if (!$('authOverlay').hidden) {
          $('loginPassword').value = '';
          $('loginPassword').focus({ preventScroll: true });
        }
      }, 60);
    }
  }

  async function handleSecondPwSubmit(event) {
    event.preventDefault();
    if (!secondPwUi.challengeToken) return;
    const input = $('secondPwInput');
    const errEl = $('secondPwError');
    const pw = input.value;
    errEl.textContent = '';
    input.classList.remove('invalid');
    if (!pw) {
      errEl.textContent = '2차 비밀번호를 입력해 주세요.';
      input.classList.add('invalid');
      input.focus();
      return;
    }
    const btn = $('secondPwSubmit');
    const prev = btn.textContent;
    btn.disabled = true;
    btn.textContent = '확인 중…';
    try {
      const res = await api.verifySecondPassword(secondPwUi.challengeToken, pw);
      if (!res || !res.ok) {
        const reason = res && res.reason;
        if (reason === 'invalid_second_password') {
          if (res.attemptsLeft === 0 || res.locked) {
            resetSecondPwUi();
            hideAllPasswords($('secondPwOverlay'));
            closeOverlay($('secondPwOverlay'));
            $('loginError').textContent = '2차 비밀번호를 5번 틀려 확인이 잠겼어요. 다시 로그인해 주세요.';
            toast('2차 비밀번호를 5번 틀려 확인이 잠겼어요', 'error');
            return;
          }
          const leftNum = Number(res.attemptsLeft);
          errEl.textContent = Number.isFinite(leftNum)
            ? `2차 비밀번호가 맞지 않아요. 남은 시도 ${leftNum}회`
            : '2차 비밀번호가 맞지 않아요.';
          input.value = '';
          input.classList.add('invalid');
          input.focus();
          return;
        }
        if (reason === 'challenge_expired' || reason === 'invalid_challenge' || reason === 'too_many_attempts') {
          resetSecondPwUi();
          hideAllPasswords($('secondPwOverlay'));
          closeOverlay($('secondPwOverlay'));
          $('loginError').textContent = '확인 시간이 만료됐어요. 다시 로그인해 주세요.';
          toast('확인 시간이 만료됐어요. 다시 로그인해 주세요.', 'error');
          return;
        }
        errEl.textContent = '2차 비밀번호 확인 중 문제가 생겼어요. 잠시 후 다시 시도해 주세요.';
        return;
      }
      const session = res.session;
      const autoLogin = secondPwUi.autoLogin;
      resetSecondPwUi();
      hideAllPasswords($('secondPwOverlay'));
      closeOverlay($('secondPwOverlay'));
      completeAuth(session, `${session.nickname}님, 환영해요!`, autoLogin);
    } catch (err) {
      console.error('[사장님 톡] 2차 비밀번호 확인 실패', err);
      errEl.textContent = '2차 비밀번호 확인 중 문제가 생겼어요. 잠시 후 다시 시도해 주세요.';
    } finally {
      btn.disabled = false;
      btn.textContent = prev;
    }
  }

  async function handleLoginSubmit(event) {
    event.preventDefault();
    const userId = normalizeUserId($('loginId').value);
    const password = $('loginPassword').value;
    $('loginError').textContent = '';
    $('loginId').classList.remove('invalid');
    $('loginPassword').classList.remove('invalid');

    if (!userId) {
      $('loginError').textContent = '아이디를 입력해 주세요.';
      $('loginId').classList.add('invalid');
      $('loginId').focus();
      return;
    }
    if (!password) {
      $('loginError').textContent = '비밀번호를 입력해 주세요.';
      $('loginPassword').classList.add('invalid');
      $('loginPassword').focus();
      return;
    }

    const btn = $('loginSubmit');
    const prev = btn.textContent;
    btn.disabled = true;
    btn.textContent = '확인 중…';
    try {
      const res = await attemptLogin(userId, password);
      if (!res.ok) {
        $('loginError').textContent = res.message || '아이디 또는 비밀번호가 맞지 않아요.';
        $('loginPassword').classList.add('invalid');
        $('loginPassword').focus();
        $('loginPassword').select();
        return;
      }
      $('loginPassword').value = '';
      const autoBox = $('loginAutoLogin');
      const autoLogin = autoBox ? Boolean(autoBox.checked) : true;
      writeAutoLoginPref(autoLogin);
      if (res.requiresSecondPassword) {
        if (!res.challengeToken) {
          $('loginError').textContent = '2차 비밀번호 확인을 시작하지 못했어요. 다시 로그인해 주세요.';
          return;
        }
        openSecondPwModal({ challengeToken: res.challengeToken, userId, autoLogin });
        return;
      }
      completeAuth(res.session, `${res.session.nickname}님, 환영해요!`, autoLogin);
    } catch (err) {
      console.error('[사장님 톡] 로그인 실패', err);
      $('loginError').textContent = '로그인 처리 중 문제가 생겼어요. 잠시 후 다시 시도해 주세요.';
    } finally {
      btn.disabled = false;
      btn.textContent = prev;
    }
  }

  async function handleSignupSubmit(event) {
    event.preventDefault();
    clearSignupErrors();
    const userId = normalizeUserId($('signupId').value);
    const nickname = $('signupNickname').value.trim();
    const inviteCode = $('signupInviteCode').value.trim();
    const password = $('signupPassword').value;
    const passwordConfirm = $('signupPasswordConfirm').value;
    const secondPassword = $('signupSecondPassword').value.trim();
    const phone = $('signupPhone') ? $('signupPhone').value.trim() : '';

    let firstInvalid = null;
    const fail = (inputId, errorId, message) => {
      if (errorId) $(errorId).textContent = message;
      if (inputId) {
        $(inputId).classList.add('invalid');
        if (!firstInvalid) firstInvalid = $(inputId);
      }
    };

    if (!/^[a-z0-9_]{4,20}$/.test(userId)) {
      fail('signupId', 'signupIdError', '아이디는 영문 소문자·숫자·밑줄(_) 4~20자로 정해 주세요.');
    } else if (userId === ADMIN_ID) {
      fail('signupId', 'signupIdError', '이미 사용 중인 아이디예요.');
    }
    if (nickname.length < 2 || nickname.length > 12) {
      fail('signupNickname', 'signupNicknameError', '닉네임은 2~12자로 입력해 주세요.');
    }
    if (!inviteCode) {
      fail('signupInviteCode', 'signupInviteCodeError', '가입코드를 입력해 주세요.');
    }
    if (password.length < 6) {
      fail('signupPassword', 'signupPasswordError', '비밀번호는 6자 이상으로 정해 주세요.');
    } else if (password.length > 64) {
      fail('signupPassword', 'signupPasswordError', '비밀번호는 64자까지 입력할 수 있어요.');
    } else if (passwordConfirm !== password) {
      fail('signupPasswordConfirm', 'signupPasswordError', '비밀번호가 서로 맞지 않아요.');
    } else if (!passwordConfirm) {
      fail('signupPasswordConfirm', 'signupPasswordError', '비밀번호 확인을 한 번 더 입력해 주세요.');
    }
    if (secondPassword && (secondPassword.length < 4 || secondPassword.length > 64)) {
      fail('signupSecondPassword', 'signupSecondPasswordError', '2차 비밀번호는 4~64자로 정해 주세요.');
    }
    if (phone && !isValidPhoneInput(phone)) {
      fail('signupPhone', 'signupPhoneError', '휴대폰 번호는 숫자 7~15자리로 입력해 주세요. (비워 두어도 돼요)');
    }

    if (firstInvalid) {
      firstInvalid.focus();
      return;
    }

    const btn = $('signupSubmit');
    const prev = btn.textContent;
    btn.disabled = true;
    btn.textContent = '가입 중…';
    try {
      const salt = randomSaltHex();
      const passwordHash = await sha256Hex(`${salt}:${password}`);
      const res = await api.registerAccount({ userId, nickname, salt, passwordHash, inviteCode, secondPassword, phone });
      if (!res || !res.ok) {
        if (res && res.reason === 'invalid_invite_code') {
          fail('signupInviteCode', 'signupInviteCodeError', INVITE_CODE_ERROR);
          $('signupInviteCode').focus();
          $('signupInviteCode').select();
        } else if (res && res.reason === 'invite_code_used') {
          fail('signupInviteCode', 'signupInviteCodeError', '이미 사용한 가입코드예요. 새 가입코드를 받아 주세요.');
          $('signupInviteCode').focus();
          $('signupInviteCode').select();
        } else if (res && res.reason === 'invite_code_expired') {
          fail('signupInviteCode', 'signupInviteCodeError', '만료된 가입코드예요. 새 가입코드를 받아 주세요.');
          $('signupInviteCode').focus();
          $('signupInviteCode').select();
        } else if (res && res.reason === 'duplicate') {
          fail('signupId', 'signupIdError', '이미 사용 중인 아이디예요.');
          $('signupId').focus();
        } else if (res && res.reason === 'invalid_second_password') {
          fail('signupSecondPassword', 'signupSecondPasswordError', '2차 비밀번호는 4~64자로 정해 주세요.');
          $('signupSecondPassword').focus();
        } else if (res && res.reason === 'invalid_phone') {
          fail('signupPhone', 'signupPhoneError', '휴대폰 번호는 숫자 7~15자리로 입력해 주세요. (비워 두어도 돼요)');
          $('signupPhone').focus();
        } else if (res && res.reason === 'storage') {
          $('signupError').textContent = '브라우저 저장 공간이 부족해 가입 정보를 저장하지 못했어요.';
        } else {
          $('signupError').textContent = '회원가입 처리 중 문제가 생겼어요. 잠시 후 다시 시도해 주세요.';
        }
        return;
      }

      let session = res.session;
      if (!session) {
        const login = await api.loginAccount(userId, passwordHash);
        if (login && login.ok) session = login.session;
      }
      if (!session) {
        $('signupError').textContent = '가입은 됐지만 자동 로그인에 문제가 생겼어요. 로그인 탭에서 다시 로그인해 주세요.';
        setAuthMode('login');
        $('loginId').value = userId;
        return;
      }
      $('signupForm').reset();
      applyAutoLoginPref();
      completeAuth(session, '회원가입 완료! 환영해요', true);
    } catch (err) {
      console.error('[사장님 톡] 회원가입 실패', err);
      $('signupError').textContent = '회원가입 처리 중 문제가 생겼어요. 잠시 후 다시 시도해 주세요.';
    } finally {
      btn.disabled = false;
      btn.textContent = prev;
    }
  }

  function openAccount() {
    if (!ensureActiveSession()) return;
    const s = state.session;
    if (!s) return;
    const name = s.nickname || s.userId;
    const admin = isAdminUser(s);
    const roleNow = currentRole();
    $('accountAvatar').textContent = name.trim().charAt(0) || '?';
    $('accountNickname').textContent = name;
    $('accountRole').textContent = isOwnerId(s.userId) ? '최고 관리자' : (roleNow === 'admin' ? '관리자' : roleNow === 'vip' ? 'VIP' : '일반 회원');
    $('accountRole').classList.toggle('admin', admin);
    $('accountRole').classList.toggle('vip', !admin && roleNow === 'vip');
    $('accountRole').classList.toggle('owner', isOwnerId(s.userId));
    $('accountUserId').textContent = `@${s.userId}`;
    const accountRoleBtn = $('accountRoleBtn');
    if (accountRoleBtn) accountRoleBtn.hidden = !admin;
    // v2.14.3 컴팩트 프로필: 열 때는 항상 기본(프로필) 뷰부터 보여 줍니다
    setAccountSecurityView(false);
    resetAccountSecurityForms();
    openOverlay($('accountOverlay'));
    loadAccountSecurityStatus();
    loadMyAttendance();
    loadMySessions();
    const pushBadge = $('pushStatusBadge');
    if (pushBadge) { pushBadge.textContent = '확인 중…'; pushBadge.className = 'acct-status-badge'; }
    refreshPushUi();
    // v2.25.0 🌙 방해금지 시간 설정 표시
    refreshQuietHoursUi();
  }

  // v2.14.3 프로필 모달 — 기본은 컴팩트 뷰, '비밀번호 설정'을 누르면 같은 모달 안에서 보안 설정 뷰로 전환
  function setAccountSecurityView(show) {
    const dlg = document.querySelector('#accountOverlay .account-dialog');
    const on = Boolean(show);
    if (dlg) {
      dlg.classList.toggle('is-security-view', on);
      dlg.scrollTop = 0;
    }
    const view = $('accountSecurityView');
    if (view) view.hidden = !on;
    if (!on) hideAllPasswords($('accountOverlay'));
  }

  function setSecondPwBadges(text, cls) {
    ['secondPwStatus', 'profileSecondPwStatus'].forEach((id) => {
      const badge = $(id);
      if (badge) {
        badge.textContent = text;
        badge.className = 'acct-status-badge' + (cls ? ' ' + cls : '');
      }
    });
  }

  /* ===================== 프로필 보안 설정 (v2.14.2) =====================
     · 비밀번호 변경: 현재 비밀번호 확인 → 새 비밀번호(6~64자) + 확인 → 서버 RPC
     · 2차 비밀번호: 설정됨/미설정 배지 + 설정·변경·해제 (현재 로그인 비밀번호 확인 필수) */
  function resetAccountSecurityForms() {
    ['pwCurrent', 'pwNew', 'pwNewConfirm', 'secondPwCurrent', 'secondPwNew'].forEach((id) => {
      const el = $(id);
      if (el) { el.value = ''; el.classList.remove('invalid'); }
    });
    const err1 = $('pwChangeError');
    if (err1) err1.textContent = '';
    const err2 = $('secondPwFormError');
    if (err2) err2.textContent = '';
    setSecondPwBadges('확인 중…', '');
    const save = $('secondPwSave');
    if (save) { save.disabled = true; save.textContent = '설정'; }
    const clear = $('secondPwClear');
    if (clear) clear.hidden = true;
    hideAllPasswords($('accountOverlay'));
  }

  function applySecondPwBadge(has) {
    const on = Boolean(has);
    setSecondPwBadges(on ? '설정됨' : '미설정', on ? 'is-on' : 'is-off');
    const save = $('secondPwSave');
    if (save) { save.disabled = false; save.textContent = on ? '변경' : '설정'; }
    const clear = $('secondPwClear');
    if (clear) clear.hidden = !on;
    const input = $('secondPwNew');
    if (input) input.placeholder = on ? '새 2차 비밀번호 (4자 이상)' : '2차 비밀번호 (4자 이상)';
  }

  async function loadAccountSecurityStatus() {
    if (!state.session) return;
    const s = state.session;
    try {
      const res = await api.getMySecurityStatus(PREVIEW_MODE ? s : s.token);
      if (!state.session || state.session.userId !== s.userId) return;
      if (!res || !res.ok) {
        if (res && res.reason === 'invalid_token') return;
        setSecondPwBadges('확인 실패', '');
        const save = $('secondPwSave');
        if (save) save.disabled = false;
        return;
      }
      applySecondPwBadge(Boolean(res.has_second_password));
      applyMyPhone(res.phone || '');
    } catch (e) {
      setSecondPwBadges('확인 실패', '');
      const save = $('secondPwSave');
      if (save) save.disabled = false;
      applyMyPhone('');
    }
  }

  /* ===================== v2.18.0 📱 휴대폰 번호 · 휴대폰 알림 (웹 푸시) =====================
     · 회원가입 때 선택 입력한 휴대폰 번호(알림용)를 프로필에 표시(본인만) — 회원 관리 목록에도 표시
     · 휴대폰 알림: Notification.requestPermission → serviceWorker.ready → pushManager.subscribe(VAPID 공개 키)
     · 구독(endpoint·p256dh·auth)은 Supabase push_subscriptions 에 저장(로그인 토큰 필요)
     · 댓글 등록 직후 워커 /api/push/notify 로 발송 요청 — 글 작성자(새 댓글) + @멘션된 회원,
       댓글 작성자 본인 제외. 워커 호출 실패는 댓글 등록에 영향을 주지 않습니다. */
  const PUSH_GUIDE_IPHONE = '아이폰은 공유 → 홈 화면에 추가 후 앱에서 알림을 허용해 주세요.';
  function normalizePhoneDigits(raw) {
    return String(raw == null ? '' : raw).replace(/[\s().-]/g, '');
  }
  function isValidPhoneInput(raw) {
    const v = String(raw == null ? '' : raw).trim();
    if (!v) return true;
    return /^\+?[0-9]{7,15}$/.test(normalizePhoneDigits(v));
  }
  function formatPhoneDisplay(phone) {
    const raw = String(phone || '').trim();
    if (!raw) return '';
    if (/^01[016789][0-9]{7,8}$/.test(raw)) {
      return raw.length === 11 ? `${raw.slice(0, 3)}-${raw.slice(3, 7)}-${raw.slice(7)}` : `${raw.slice(0, 3)}-${raw.slice(3, 6)}-${raw.slice(6)}`;
    }
    return raw;
  }
  function applyMyPhone(phone) {
    const el = $('profilePhoneStatus');
    if (!el) return;
    const raw = String(phone || '').trim();
    el.textContent = raw ? formatPhoneDisplay(raw) : '미입력';
  }
  function getVapidPublicKey() {
    const cfg = window.BOSS_TALK_CONFIG || {};
    return String(cfg.VAPID_PUBLIC_KEY || '').trim();
  }
  function getWorkerApiUrl() {
    const cfg = window.BOSS_TALK_CONFIG || {};
    return String(cfg.WORKER_API_URL || '').trim().replace(/\/+$/, '');
  }
  function isIosDevice() {
    return /iphone|ipad|ipod/i.test(navigator.userAgent || '');
  }
  function isStandalonePwa() {
    try {
      return Boolean((window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true);
    } catch (e) { return false; }
  }
  function pushBrowserSupported() {
    return Boolean(typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window);
  }
  function urlBase64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - (String(base64String).length % 4)) % 4);
    const base64 = (String(base64String) + padding).replace(/-/g, '+').replace(/_/g, '/');
    const raw = atob(base64);
    const out = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
    return out;
  }
  function pushPrefsKey(userId) { return `bossTalk.pushPrefs.v1.${normalizeUserId(userId || '')}`; }
  function readPushPrefs(userId) {
    try {
      const raw = localStorage.getItem(pushPrefsKey(userId));
      const o = raw ? JSON.parse(raw) : null;
      return { notifyComments: !o || o.notifyComments !== false, notifyMentions: !o || o.notifyMentions !== false };
    } catch (e) { return { notifyComments: true, notifyMentions: true }; }
  }
  function savePushPrefs(userId, prefs) {
    try { localStorage.setItem(pushPrefsKey(userId), JSON.stringify(prefs)); } catch (e) { /* 무시 */ }
  }
  function previewPushStoreKey(userId) { return `bossTalk.pushSubs.v1.${normalizeUserId(userId || '')}`; }
  function readPreviewPushSubs(userId) {
    try {
      const raw = localStorage.getItem(previewPushStoreKey(userId));
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
  }
  function writePreviewPushSubs(userId, list) {
    try { localStorage.setItem(previewPushStoreKey(userId), JSON.stringify(Array.isArray(list) ? list : [])); } catch (e) { /* 무시 */ }
  }
  function subscriptionToRecord(sub, prefs) {
    let json = {};
    try { json = (typeof sub.toJSON === 'function') ? sub.toJSON() : {}; } catch (e) { json = {}; }
    const keys = (json && json.keys) || {};
    let p256dh = keys.p256dh || '';
    let auth = keys.auth || '';
    if ((!p256dh || !auth) && typeof sub.getKey === 'function') {
      const toB64u = (buf) => {
        if (!buf) return '';
        let bin = '';
        const bytes = new Uint8Array(buf);
        for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
        return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      };
      if (!p256dh) p256dh = toB64u(sub.getKey('p256dh'));
      if (!auth) auth = toB64u(sub.getKey('auth'));
    }
    return {
      endpoint: sub.endpoint,
      p256dh,
      auth,
      userAgent: navigator.userAgent || '',
      notifyComments: prefs.notifyComments !== false,
      notifyMentions: prefs.notifyMentions !== false
    };
  }
  async function getCurrentPushSubscription() {
    if (!pushBrowserSupported()) return null;
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (!reg || !reg.pushManager) return null;
      return await reg.pushManager.getSubscription();
    } catch (e) { return null; }
  }
  function setPushGuide(text) {
    const el = $('pushGuide');
    if (!el) return;
    if (text) el.textContent = text;
    el.hidden = !text;
  }
  async function refreshPushUi() {
    const badge = $('pushStatusBadge');
    if (!badge || !state.session) return;
    const desc = $('pushStatusDesc');
    const toggles = $('pushToggles');
    const enableBtn = $('pushEnableBtn');
    const disableBtn = $('pushDisableBtn');
    const pref = readPushPrefs(state.session.userId);
    const prefComments = $('pushPrefComments');
    const prefMentions = $('pushPrefMentions');
    if (prefComments) prefComments.checked = pref.notifyComments;
    if (prefMentions) prefMentions.checked = pref.notifyMentions;
    const setBadge = (text, cls) => { badge.textContent = text; badge.className = 'acct-status-badge' + (cls ? ' ' + cls : ''); };
    const show = (el, on) => { if (el) el.hidden = !on; };
    const supported = pushBrowserSupported();
    const ios = isIosDevice();
    if (!supported) {
      setBadge(ios ? '홈 화면 필요' : '지원 안 함', '');
      if (desc) desc.textContent = ios
        ? '아이폰은 공유 → 홈 화면에 추가한 앱에서만 알림을 받을 수 있어요.'
        : '이 브라우저는 휴대폰 알림(웹 푸시)을 지원하지 않아요.';
      show(enableBtn, false); show(disableBtn, false); show(toggles, false);
      setPushGuide(ios ? PUSH_GUIDE_IPHONE : '');
      return;
    }
    if (ios && !isStandalonePwa()) {
      setBadge('홈 화면 필요', '');
      if (desc) desc.textContent = '아이폰은 공유 → 홈 화면에 추가한 뒤 그 앱에서 알림을 허용해야 받을 수 있어요.';
      show(enableBtn, false); show(disableBtn, false); show(toggles, false);
      setPushGuide(PUSH_GUIDE_IPHONE);
      return;
    }
    setPushGuide('');
    const permission = (typeof Notification !== 'undefined') ? Notification.permission : 'default';
    const sub = await getCurrentPushSubscription();
    if (permission === 'denied') {
      setBadge('차단됨', 'is-off');
      if (desc) desc.textContent = '브라우저 설정에서 이 사이트의 알림을 허용으로 바꿔 주세요.';
      show(enableBtn, false); show(disableBtn, Boolean(sub)); show(toggles, Boolean(sub));
      return;
    }
    if (sub && permission === 'granted') {
      setBadge('알림 켜짐', 'is-on');
      if (desc) desc.textContent = '이 기기에서 알림을 받고 있어요. 새 댓글·@멘션 알림을 골라서 받을 수 있어요.';
      show(enableBtn, false); show(disableBtn, true); show(toggles, true);
      return;
    }
    setBadge('알림 꺼짐', 'is-off');
    if (desc) desc.textContent = '내 글에 새 댓글이 달리거나 회원님이 @멘션되면 이 기기로 알림을 보내 드려요.';
    show(enableBtn, true); show(disableBtn, Boolean(sub)); show(toggles, false);
  }
  async function enablePushNotifications() {
    if (!state.session) return;
    const sess = state.session;
    if (!pushBrowserSupported()) { await refreshPushUi(); return; }
    const vapid = getVapidPublicKey();
    if (!vapid) { toast('알림 설정(공개 키)이 아직 없어요.', 'error'); await refreshPushUi(); return; }
    const enableBtn = $('pushEnableBtn');
    if (enableBtn) { enableBtn.disabled = true; enableBtn.textContent = '연결 중…'; }
    try {
      let permission = Notification.permission;
      if (permission !== 'granted') permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        toast('알림 권한이 허용되지 않았어요.', 'error');
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(vapid) });
      }
      const prefs = readPushPrefs(sess.userId);
      const record = subscriptionToRecord(sub, prefs);
      const res = await api.savePushSubscription(PREVIEW_MODE ? sess : sess.token, record);
      if (!res || !res.ok) throw new Error((res && res.reason) || 'save_failed');
      toast('휴대폰 알림을 켰어요 📱');
    } catch (err) {
      console.warn('[사장님 톡] 휴대폰 알림을 켜지 못했어요', err);
      toast('휴대폰 알림을 켜지 못했어요. 잠시 후 다시 시도해 주세요.', 'error');
    } finally {
      if (enableBtn) { enableBtn.disabled = false; enableBtn.textContent = '📱 휴대폰 알림 받기'; }
      await refreshPushUi();
    }
  }
  async function disablePushNotifications() {
    if (!state.session) return;
    const sess = state.session;
    const disableBtn = $('pushDisableBtn');
    if (disableBtn) { disableBtn.disabled = true; disableBtn.textContent = '끄는 중…'; }
    try {
      const sub = await getCurrentPushSubscription();
      const endpoint = sub ? sub.endpoint : '';
      if (sub) { try { await sub.unsubscribe(); } catch (e) { /* 무시 */ } }
      const res = await api.deletePushSubscription(PREVIEW_MODE ? sess : sess.token, endpoint || null);
      if (!res || !res.ok) throw new Error((res && res.reason) || 'delete_failed');
      toast('휴대폰 알림을 껐어요');
    } catch (err) {
      console.warn('[사장님 톡] 휴대폰 알림을 끄지 못했어요', err);
      toast('알림을 끄지 못했어요. 잠시 후 다시 시도해 주세요.', 'error');
    } finally {
      if (disableBtn) { disableBtn.disabled = false; disableBtn.textContent = '알림 끄기'; }
      await refreshPushUi();
    }
  }
  async function updatePushPrefsFromToggles() {
    if (!state.session) return;
    const sess = state.session;
    const prefs = {
      notifyComments: Boolean($('pushPrefComments') && $('pushPrefComments').checked),
      notifyMentions: Boolean($('pushPrefMentions') && $('pushPrefMentions').checked)
    };
    savePushPrefs(sess.userId, prefs);
    try {
      const sub = await getCurrentPushSubscription();
      if (!sub) return;
      await api.savePushSubscription(PREVIEW_MODE ? sess : sess.token, subscriptionToRecord(sub, prefs));
    } catch (err) {
      console.warn('[사장님 톡] 알림 종류 설정을 저장하지 못했어요', err);
    }
  }
  /* 댓글 등록 직후 워커로 발송 요청 — 실패해도 댓글 등록에는 영향 없음(fire-and-forget) */
  function notifyPushForComment(commentId) {
    try {
      if (PREVIEW_MODE) return;
      const token = state.session && state.session.token;
      const worker = getWorkerApiUrl();
      if (!token || !worker || !commentId) return;
      fetch(`${worker}/api/push/notify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-bt-token': String(token) },
        body: JSON.stringify({ comment_id: Number(commentId) }),
        keepalive: true
      }).catch(() => undefined);
    } catch (e) { /* 무시 */ }
  }

  async function handlePwChangeSubmit(event) {
    event.preventDefault();
    if (!state.session) return;
    const cur = $('pwCurrent').value;
    const nw = $('pwNew').value;
    const nc = $('pwNewConfirm').value;
    const errEl = $('pwChangeError');
    errEl.textContent = '';
    ['pwCurrent', 'pwNew', 'pwNewConfirm'].forEach((id) => $(id).classList.remove('invalid'));
    if (!cur) {
      errEl.textContent = '현재 비밀번호를 입력해 주세요.';
      $('pwCurrent').classList.add('invalid');
      $('pwCurrent').focus();
      return;
    }
    if (nw.length < 6) {
      errEl.textContent = '새 비밀번호는 6자 이상으로 정해 주세요.';
      $('pwNew').classList.add('invalid');
      $('pwNew').focus();
      return;
    }
    if (nw.length > 64) {
      errEl.textContent = '새 비밀번호는 64자까지 입력할 수 있어요.';
      $('pwNew').classList.add('invalid');
      $('pwNew').focus();
      return;
    }
    if (!nc) {
      errEl.textContent = '새 비밀번호 확인을 한 번 더 입력해 주세요.';
      $('pwNewConfirm').classList.add('invalid');
      $('pwNewConfirm').focus();
      return;
    }
    if (nc !== nw) {
      errEl.textContent = '새 비밀번호가 서로 맞지 않아요.';
      $('pwNewConfirm').classList.add('invalid');
      $('pwNewConfirm').focus();
      return;
    }
    const btn = $('pwChangeSubmit');
    const prev = btn.textContent;
    btn.disabled = true;
    btn.textContent = '변경 중…';
    try {
      const res = await api.changeMyPassword(PREVIEW_MODE ? state.session : state.session.token, cur, nw);
      if (!res || !res.ok) {
        const reason = res && res.reason;
        if (reason === 'invalid_token') { handleExpiredSession(); return; }
        if (reason === 'invalid_current_password') {
          errEl.textContent = '현재 비밀번호가 맞지 않아요.';
          $('pwCurrent').classList.add('invalid');
          $('pwCurrent').focus();
          $('pwCurrent').select();
          return;
        }
        if (reason === 'invalid_new_password') {
          errEl.textContent = '새 비밀번호는 6자 이상 64자 이하로 정해 주세요.';
          $('pwNew').classList.add('invalid');
          $('pwNew').focus();
          return;
        }
        errEl.textContent = '비밀번호를 변경하지 못했어요. 잠시 후 다시 시도해 주세요.';
        return;
      }
      ['pwCurrent', 'pwNew', 'pwNewConfirm'].forEach((id) => { $(id).value = ''; });
      hideAllPasswords($('pwChangeSection'));
      toast('비밀번호를 변경했어요. 다음 로그인부터 새 비밀번호를 사용해 주세요.');
    } catch (err) {
      console.error('[사장님 톡] 비밀번호 변경 실패', err);
      errEl.textContent = '비밀번호를 변경하지 못했어요. 잠시 후 다시 시도해 주세요.';
    } finally {
      btn.disabled = false;
      btn.textContent = prev;
    }
  }

  async function handleSecondPwSave(event) {
    event.preventDefault();
    if (!state.session) return;
    const cur = $('secondPwCurrent').value;
    const nw = $('secondPwNew').value.trim();
    const errEl = $('secondPwFormError');
    errEl.textContent = '';
    ['secondPwCurrent', 'secondPwNew'].forEach((id) => $(id).classList.remove('invalid'));
    if (!cur) {
      errEl.textContent = '현재 로그인 비밀번호를 입력해 주세요.';
      $('secondPwCurrent').classList.add('invalid');
      $('secondPwCurrent').focus();
      return;
    }
    if (!nw) {
      errEl.textContent = '새 2차 비밀번호를 입력해 주세요. 해제하려면 해제 버튼을 눌러 주세요.';
      $('secondPwNew').classList.add('invalid');
      $('secondPwNew').focus();
      return;
    }
    if (nw.length < 4 || nw.length > 64) {
      errEl.textContent = '2차 비밀번호는 4~64자로 정해 주세요.';
      $('secondPwNew').classList.add('invalid');
      $('secondPwNew').focus();
      return;
    }
    const wasSet = $('secondPwStatus').textContent === '설정됨';
    const btn = $('secondPwSave');
    const prev = btn.textContent;
    btn.disabled = true;
    btn.textContent = '저장 중…';
    try {
      const res = await api.setMySecondPassword(PREVIEW_MODE ? state.session : state.session.token, cur, nw);
      if (!res || !res.ok) {
        const reason = res && res.reason;
        if (reason === 'invalid_token') { handleExpiredSession(); return; }
        if (reason === 'invalid_current_password') {
          errEl.textContent = '현재 로그인 비밀번호가 맞지 않아요.';
          $('secondPwCurrent').classList.add('invalid');
          $('secondPwCurrent').focus();
          $('secondPwCurrent').select();
          return;
        }
        if (reason === 'invalid_second_password') {
          errEl.textContent = '2차 비밀번호는 4~64자로 정해 주세요.';
          $('secondPwNew').classList.add('invalid');
          $('secondPwNew').focus();
          return;
        }
        errEl.textContent = '2차 비밀번호를 저장하지 못했어요. 잠시 후 다시 시도해 주세요.';
        return;
      }
      applySecondPwBadge(Boolean(res.has_second_password));
      $('secondPwCurrent').value = '';
      $('secondPwNew').value = '';
      hideAllPasswords($('secondPwSection'));
      toast(wasSet ? '2차 비밀번호를 변경했어요' : '2차 비밀번호를 설정했어요');
    } catch (err) {
      console.error('[사장님 톡] 2차 비밀번호 저장 실패', err);
      errEl.textContent = '2차 비밀번호를 저장하지 못했어요. 잠시 후 다시 시도해 주세요.';
    } finally {
      btn.disabled = false;
      btn.textContent = ($('secondPwStatus').textContent === '설정됨') ? '변경' : '설정';
      void prev;
    }
  }

  async function handleSecondPwClear() {
    if (!state.session) return;
    const cur = $('secondPwCurrent').value;
    const errEl = $('secondPwFormError');
    errEl.textContent = '';
    $('secondPwCurrent').classList.remove('invalid');
    if (!cur) {
      errEl.textContent = '현재 로그인 비밀번호를 입력해 주세요.';
      $('secondPwCurrent').classList.add('invalid');
      $('secondPwCurrent').focus();
      return;
    }
    if (!window.confirm('2차 비밀번호를 해제할까요?\n해제하면 로그인할 때 2차 비밀번호를 묻지 않아요.')) return;
    const btn = $('secondPwClear');
    btn.disabled = true;
    try {
      const res = await api.setMySecondPassword(PREVIEW_MODE ? state.session : state.session.token, cur, '');
      if (!res || !res.ok) {
        const reason = res && res.reason;
        if (reason === 'invalid_token') { handleExpiredSession(); return; }
        if (reason === 'invalid_current_password') {
          errEl.textContent = '현재 로그인 비밀번호가 맞지 않아요.';
          $('secondPwCurrent').classList.add('invalid');
          $('secondPwCurrent').focus();
          $('secondPwCurrent').select();
          return;
        }
        errEl.textContent = '2차 비밀번호를 해제하지 못했어요. 잠시 후 다시 시도해 주세요.';
        return;
      }
      applySecondPwBadge(false);
      $('secondPwCurrent').value = '';
      $('secondPwNew').value = '';
      hideAllPasswords($('secondPwSection'));
      toast('2차 비밀번호를 해제했어요');
    } catch (err) {
      console.error('[사장님 톡] 2차 비밀번호 해제 실패', err);
      errEl.textContent = '2차 비밀번호를 해제하지 못했어요. 잠시 후 다시 시도해 주세요.';
    } finally {
      btn.disabled = false;
    }
  }

  /* ===================== 관리자 권한 관리 =====================
     · 미리보기 모드: localStorage 'bossTalk.adminGrants.v1'
     · Supabase 모드: 서버 RPC list_accounts_as_admin / set_account_role_as_admin
       (accounts.role 을 실시간으로 갱신) */
  function getRegisteredMembers() {
    return PREVIEW_MODE ? previewAccounts.read() : [];
  }

  function collectRoleRows() {
    const rows = [];
    const seen = new Set([ADMIN_ID]);
    const reviewMap = previewReview.read();
    const ownerReview = reviewMap[ADMIN_ID] || {};
    const ownerPay = previewPayroll.read()[ADMIN_ID] || {};
    rows.push({
      userId: ADMIN_ID,
      nickname: ADMIN_NICKNAME,
      level: 'owner',
      registered: true,
      createdAt: null,
      subscriptionIsOwner: true,
      hourlyWage: Number(ownerPay.hourly_wage) || 0,
      weeklyHolidayPay: Boolean(ownerPay.weekly_holiday_pay),
      taxWithhold: Boolean(ownerPay.tax_withhold),
      reviewConnectionStatus: ownerReview.connection_status || 'unlinked',
      reviewEnabled: Boolean(ownerReview.enabled),
      reviewBaeminId: ownerReview.baemin_id || '',
      reviewCoupangId: ownerReview.coupang_id || '',
      reviewIsShopInShop: Boolean(ownerReview.is_shop_in_shop),
      reviewShopInShopStores: ownerReview.shop_in_shop_stores || '',
      reviewStoreNames: ownerReview.store_names || '',
      reviewLinkedAccounts: Array.isArray(ownerReview.linked_accounts) ? ownerReview.linked_accounts : [],
      reviewConsentAgreed: Boolean(ownerReview.consent_agreed),
      reviewConsentAgreedAt: ownerReview.consent_agreed_at || null,
      reviewConsentVersion: ownerReview.consent_version || REVIEW_CONSENT_VERSION
    });
    const grants = readAdminGrants();
    getRegisteredMembers().forEach((acc) => {
      const id = normalizeUserId(acc.userId);
      if (!id || seen.has(id)) return;
      seen.add(id);
      const admin = acc.role === 'admin' || grants.includes(id);
      const level = admin ? 'admin' : (acc.role === 'vip' ? 'vip' : 'member');
      const info = subscriptionInfoFor(id, acc.subscription_expires_at || null);
      const rev = reviewMap[id] || {};
      const pp = previewPayroll.read()[id] || {};
      rows.push({
        userId: id,
        nickname: acc.nickname || id,
        level,
        registered: true,
        createdAt: acc.created_at || null,
        subscriptionExpiresAt: acc.subscription_expires_at || null,
        subscriptionNote: acc.subscription_note || null,
        subscriptionActive: info.active,
        subscriptionDate: info.expires_date,
        subscriptionDaysLeft: info.days_left,
        phone: acc.phone || '',
        adminNote: acc.admin_note || '',
        adminAlias: acc.admin_alias || '',
        hourlyWage: Number(pp.hourly_wage != null ? pp.hourly_wage : acc.hourly_wage) || 0,
        weeklyHolidayPay: Boolean(pp.weekly_holiday_pay != null ? pp.weekly_holiday_pay : acc.weekly_holiday_pay),
        taxWithhold: Boolean(pp.tax_withhold != null ? pp.tax_withhold : acc.tax_withhold),
        reviewConnectionStatus: rev.connection_status || 'unlinked',
        reviewEnabled: Boolean(rev.enabled),
        reviewBaeminId: rev.baemin_id || '',
        reviewCoupangId: rev.coupang_id || '',
        reviewIsShopInShop: Boolean(rev.is_shop_in_shop),
        reviewShopInShopStores: rev.shop_in_shop_stores || '',
        reviewStoreNames: rev.store_names || '',
        reviewLinkedAccounts: Array.isArray(rev.linked_accounts) ? rev.linked_accounts : [],
        reviewConsentAgreed: Boolean(rev.consent_agreed),
        reviewConsentAgreedAt: rev.consent_agreed_at || null,
        reviewConsentVersion: rev.consent_version || REVIEW_CONSENT_VERSION
      });
    });
    grants.forEach((id) => {
      if (seen.has(id)) return;
      seen.add(id);
      rows.push({ userId: id, nickname: id, level: 'admin', registered: false, createdAt: null, hourlyWage: 0, weeklyHolidayPay: false, taxWithhold: false });
    });
    return rows;
  }

  function collectRoleRowsFromAccounts(accounts) {
    const rows = [];
    const seen = new Set();
    (Array.isArray(accounts) ? accounts : []).forEach((acc) => {
      const id = normalizeUserId(acc && acc.user_id);
      if (!id || seen.has(id)) return;
      seen.add(id);
      const row = {
        userId: id,
        nickname: acc.nickname || id,
        level: 'member',
        registered: true,
        createdAt: acc.created_at || null,
        subscriptionExpiresAt: acc.subscription_expires_at || null,
        subscriptionNote: acc.subscription_note || null,
        subscriptionActive: (acc.active === undefined) ? null : Boolean(acc.active),
        subscriptionDate: acc.expires_date || null,
        subscriptionDaysLeft: (acc.days_left === undefined || acc.days_left === null) ? null : Number(acc.days_left),
        subscriptionIsOwner: Boolean(acc.is_owner),
        phone: acc.phone || '',
        adminNote: acc.admin_note || '',
        adminAlias: acc.admin_alias || '',
        hourlyWage: Number(acc.hourly_wage) || 0,
        weeklyHolidayPay: Boolean(acc.weekly_holiday_pay),
        taxWithhold: Boolean(acc.tax_withhold),
        reviewConnectionStatus: acc.review_connection_status || 'unlinked',
        reviewEnabled: Boolean(acc.review_enabled),
        reviewBaeminId: acc.review_baemin_id || '',
        reviewCoupangId: acc.review_coupang_id || '',
        reviewIsShopInShop: Boolean(acc.review_is_shop_in_shop),
        reviewShopInShopStores: acc.review_shop_in_shop_stores || '',
        reviewStoreNames: acc.review_store_names || '',
        reviewLinkedAccounts: Array.isArray(acc.review_linked_accounts) ? acc.review_linked_accounts : [],
        reviewConsentAgreed: Boolean(acc.review_consent_agreed),
        reviewConsentAgreedAt: acc.review_consent_agreed_at || null,
        reviewConsentVersion: acc.review_consent_version || REVIEW_CONSENT_VERSION
      };
      if (isOwnerId(id)) {
        row.userId = ADMIN_ID;
        row.nickname = acc.nickname || ADMIN_NICKNAME;
        row.level = 'owner';
        row.subscriptionIsOwner = true;
      } else {
        const r = String(acc.role || 'member').toLowerCase();
        row.level = r === 'admin' ? 'admin' : r === 'vip' ? 'vip' : 'member';
      }
      rows.push(row);
    });
    if (!seen.has(ADMIN_ID)) {
      rows.unshift({ userId: ADMIN_ID, nickname: ADMIN_NICKNAME, level: 'owner', registered: true, createdAt: null, subscriptionIsOwner: true, hourlyWage: 0, weeklyHolidayPay: false, taxWithhold: false });
    }
    return rows;
  }

  /* created_at(UTC ISO/타임스탬프) → 가입일 YYYY-MM-DD (브라우저 현지 날짜) */
  function formatJoinDate(value) {
    if (!value) return '';
    const raw = String(value);
    const parsed = new Date(raw.replace(' ', 'T'));
    if (Number.isNaN(parsed.getTime())) {
      const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw);
      return m ? `${m[1]}-${m[2]}-${m[3]}` : '';
    }
    const y = parsed.getFullYear();
    const mo = String(parsed.getMonth() + 1).padStart(2, '0');
    const da = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${mo}-${da}`;
  }

  function filterRoleRows(rows) {
    const q = state.roleQuery.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) =>
      row.userId.toLowerCase().includes(q) ||
      String(row.nickname || '').toLowerCase().includes(q)
    );
  }

  function updateRoleSummary(allRows, shownRows) {
    const box = $('roleSummary');
    if (!box) return;
    if (!Array.isArray(allRows)) {
      box.textContent = '총 —명 · 관리자 —명 · VIP —명 · 일반 —명';
      return;
    }
    const total = allRows.length;
    const adminCount = allRows.filter((row) => row.level === 'owner' || row.level === 'admin').length;
    const vipCount = allRows.filter((row) => row.level === 'vip').length;
    const memberCount = allRows.filter((row) => row.level === 'member').length;
    let text = `총 ${total}명 · 관리자 ${adminCount}명 · VIP ${vipCount}명 · 일반 ${memberCount}명`;
    if (state.roleQuery.trim()) text += ` · 검색 ${shownRows.length}명`;
    box.textContent = text;
  }

  function updateRoleRefreshState() {
    const btn = $('roleRefreshBtn');
    if (!btn) return;
    btn.disabled = Boolean(state.roleLoading);
    btn.classList.toggle('spinning', Boolean(state.roleLoading));
    btn.setAttribute('aria-busy', String(Boolean(state.roleLoading)));
  }

  function buildRoleRow(row) {
    const li = document.createElement('li');
    li.className = 'role-row role-row--stack';
    li.dataset.userId = row.userId;

    const info = div('role-row-info');
    const nameRow = div('role-row-name');
    nameRow.append(span('role-row-nick', row.nickname));
    if (row.adminAlias) {
      const aliasBadge = span('role-row-alias', `📝 ${row.adminAlias}`);
      aliasBadge.title = '관리자 전용 별명 (회원 본인에게는 보이지 않아요)';
      nameRow.append(aliasBadge);
    }
    const levelClass = row.level === 'owner' ? ' admin owner' : row.level === 'admin' ? ' admin' : row.level === 'vip' ? ' vip' : ' member';
    const levelText = row.level === 'owner' ? '최고 관리자' : row.level === 'admin' ? '관리자' : row.level === 'vip' ? 'VIP' : '일반';
    const badge = span('role-badge' + levelClass, levelText);
    nameRow.append(badge);
    if (!row.registered) nameRow.append(span('role-badge pre', '사전 지정'));
    info.append(nameRow, span('role-row-id', `@${row.userId}${row.registered ? '' : ' · 아직 가입 전'}`));

    const joined = formatJoinDate(row.createdAt);
    const dateText = joined ? `가입일 ${joined}` : (row.registered ? '가입일 —' : '아직 가입 전');
    info.append(span('role-row-date', dateText));
    if (row.phone) info.append(span('role-row-phone', `📱 ${formatPhoneDisplay(row.phone)}`));
    if (row.adminNote) info.append(span('role-row-admin-note', `👤 ${row.adminNote}`));

    const actionBox = div('role-row-action');
    const selfId = state.session ? normalizeUserId(state.session.userId) : '';
    const canKick = Boolean(row.registered) && row.level !== 'owner' && normalizeUserId(row.userId) !== selfId;
    if (row.level === 'owner') {
      actionBox.append(span('role-self-note', '본인 등급은 바꿀 수 없어요'));
    } else {
      const btnGroup = div('role-row-buttons');
      const seg = div('role-seg');
      seg.setAttribute('role', 'group');
      seg.setAttribute('aria-label', `${row.nickname || row.userId} 등급 선택`);
      [['member', '일반'], ['vip', 'VIP'], ['admin', '관리자']].forEach(([value, label]) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'role-seg-btn role-seg-btn--' + value + (row.level === value ? ' is-active' : '');
        b.textContent = label;
        b.setAttribute('aria-pressed', String(row.level === value));
        b.dataset.roleAction = 'set';
        b.dataset.roleValue = value;
        b.dataset.userId = row.userId;
        b.dataset.nickname = row.nickname || '';
        if (row.level === value) b.disabled = true;
        seg.append(b);
      });
      btnGroup.append(seg);
      if (canKick) {
        const kick = document.createElement('button');
        kick.type = 'button';
        kick.className = 'btn btn-sm btn-danger-outline';
        kick.textContent = '추방';
        kick.title = '회원 추방(삭제)';
        kick.setAttribute('aria-label', `${row.nickname || row.userId} 회원 추방`);
        kick.dataset.roleAction = 'kick';
        kick.dataset.userId = row.userId;
        kick.dataset.nickname = row.nickname || '';
        btnGroup.append(kick);
      }
      actionBox.append(btnGroup);
    }
    const main = div('role-row-main');
    main.append(info, actionBox);
    li.append(main, buildRoleAdminRow(row), buildRoleSubRow(row));
    return li;
  }

  /* 회원 행 아래 구독권 + 리뷰 자동 답글 연동 상태 (배지 · 아이디 · 매장명 · 구독권 컨트롤) */
  function buildRoleSubRow(row) {
    const sub = div('role-sub');
    const line = div('role-sub-line');
    const st = subscriptionStatusOf(row);
    const subBadge = span('sub-badge sub-badge--' + st.cls, st.text);
    subBadge.dataset.subBadge = row.userId;
    line.append(subBadge);

    const conn = row.reviewConnectionStatus || 'unlinked';
    const connText = conn === 'pending' ? '연동 대기' : conn === 'active' ? '연동 완료' : '미연동';
    const accounts = sanitizeLinkedAccounts(row.reviewLinkedAccounts, {
      baemin_id: row.reviewBaeminId,
      coupang_id: row.reviewCoupangId,
      is_shop_in_shop: row.reviewIsShopInShop,
      shop_in_shop_stores: row.reviewShopInShopStores
    });
    const bmCount = accounts.filter((a) => a.platform === 'baemin').length;
    const cpCount = accounts.filter((a) => a.platform === 'coupang').length;
    const hasSis = accounts.some((a) => a.shop_in_shop);
    line.append(span('sub-badge sub-badge--conn-' + conn, `리뷰 ${connText}`));
    if (accounts.length) {
      const accBadge = span('sub-badge sub-badge--accounts', `배민 ${bmCount} · 쿠팡 ${cpCount}`);
      accBadge.dataset.accBadge = row.userId;
      line.append(accBadge);
    }
    if (hasSis || row.reviewIsShopInShop) line.append(span('sub-badge sub-badge--sis', '샵인샵'));
    if (row.reviewEnabled && conn !== 'unlinked') line.append(span('sub-badge sub-badge--on', '자동 답글 ON'));
    const consentOk = Boolean(row.reviewConsentAgreed);
    const consentBadge = span('sub-badge ' + (consentOk ? 'sub-badge--consent' : 'sub-badge--consent-no'), consentOk ? '동의 완료' : '미동의');
    consentBadge.dataset.consentBadge = row.userId;
    if (consentOk && row.reviewConsentAgreedAt) consentBadge.title = `${formatKstDateTime(row.reviewConsentAgreedAt)} 동의 · 동의서 v${row.reviewConsentVersion || REVIEW_CONSENT_VERSION}`;
    line.append(consentBadge);
    sub.append(line);

    if (accounts.length) {
      const accBox = div('role-sub-accounts');
      accounts.forEach((acc) => {
        const item = div('role-sub-account');
        item.dataset.accRow = row.userId;
        const plat = span('role-sub-plat role-sub-plat--' + acc.platform, acc.platform === 'coupang' ? '쿠팡이츠' : '배민');
        const idEl = span('role-sub-acc-id', acc.account_id);
        item.append(plat, idEl);
        if (acc.store_name) item.append(span('role-sub-acc-store', acc.store_name));
        if (acc.shop_in_shop) item.append(span('sub-badge sub-badge--sis', '샵인샵'));
        accBox.append(item);
        if (acc.shop_in_shop && acc.shop_in_shop_stores) {
          const sisLine = div('role-sub-account-sis');
          sisLine.textContent = `샵인샵 매장: ${acc.shop_in_shop_stores}`;
          accBox.append(sisLine);
        }
      });
      sub.append(accBox);
    } else {
      const meta = div('role-sub-meta');
      meta.append(
        span('role-sub-id', `배민 ID ${row.reviewBaeminId || '—'}`),
        span('role-sub-id', `쿠팡 ID ${row.reviewCoupangId || '—'}`)
      );
      sub.append(meta);
    }

    if (consentOk) {
      const consentLine = div('role-sub-consent');
      const at = row.reviewConsentAgreedAt ? formatKstDateTime(row.reviewConsentAgreedAt) : '';
      consentLine.textContent = at
        ? `${at} 동의 · 동의서 v${row.reviewConsentVersion || REVIEW_CONSENT_VERSION}`
        : `동의서 v${row.reviewConsentVersion || REVIEW_CONSENT_VERSION}`;
      sub.append(consentLine);
    }

    if (row.level === 'owner' || row.subscriptionIsOwner) {
      sub.append(span('role-sub-owner-note', '최고 관리자는 만료일과 관계없이 항상 활성'));
      return sub;
    }
    if (!row.registered) return sub;

    const ctrl = div('role-sub-controls');
    const dateInput = document.createElement('input');
    dateInput.type = 'date';
    dateInput.className = 'input role-sub-date';
    dateInput.dataset.subDate = row.userId;
    dateInput.value = row.subscriptionExpiresAt ? (row.subscriptionDate || kstDateStr(row.subscriptionExpiresAt)) : '';
    dateInput.setAttribute('aria-label', `${row.nickname || row.userId} 구독 만료일 선택`);

    const mkBtn = (action, label, cls, title) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn btn-sm role-sub-btn ' + cls;
      b.textContent = label;
      b.title = title || label;
      b.dataset.roleAction = action;
      b.dataset.userId = row.userId;
      b.dataset.subExpires = row.subscriptionExpiresAt || '';
      b.dataset.subDate = row.subscriptionDate || (row.subscriptionExpiresAt ? kstDateStr(row.subscriptionExpiresAt) : '');
      return b;
    };
    ctrl.append(
      dateInput,
      mkBtn('sub-save', '저장', 'btn-primary role-sub-btn--save', '선택한 날짜까지 구독권 저장'),
      mkBtn('sub-extend', '+30일 연장', 'role-sub-btn--extend', '미래 만료일은 그 날짜 +30일 / 없거나 만료면 오늘 +30일'),
      mkBtn('sub-expire', '만료 처리', 'btn-danger-outline role-sub-btn--expire', '지금 즉시 만료 처리')
    );
    sub.append(ctrl);
    return sub;
  }

  function renderRoleList() {
    const list = $('roleList');
    if (!list) return;
    list.textContent = '';
    updateRoleRefreshState();
    updateAdminAllAttSummary();

    const addRoleMessage = (text, addClass) => {
      const li = document.createElement('li');
      li.className = 'role-empty' + (addClass ? ' ' + addClass : '');
      li.textContent = text;
      list.append(li);
    };

    if (PREVIEW_MODE) {
      const rows = collectRoleRows();
      const shown = filterRoleRows(rows);
      updateRoleSummary(rows, shown);
      if (!shown.length && state.roleQuery.trim()) addRoleMessage('검색 결과가 없어요.');
      shown.forEach((row) => list.append(buildRoleRow(row)));
      return;
    }

    if (Array.isArray(state.roleAccounts)) {
      const rows = collectRoleRowsFromAccounts(state.roleAccounts);
      const shown = filterRoleRows(rows);
      updateRoleSummary(rows, shown);
      if (shown.length) {
        shown.forEach((row) => list.append(buildRoleRow(row)));
      } else if (state.roleQuery.trim()) {
        addRoleMessage('검색 결과가 없어요.');
      } else {
        addRoleMessage('아직 가입한 회원이 없어요.');
      }
      if (state.roleError) addRoleMessage(state.roleError);
    } else if (state.roleLoading) {
      updateRoleSummary(null, []);
      addRoleMessage('회원 목록을 불러오는 중…');
    } else if (state.roleError) {
      updateRoleSummary(null, []);
      addRoleMessage(state.roleError);
    } else {
      updateRoleSummary(null, []);
      addRoleMessage('회원 목록이 아직 없어요.');
    }
  }

  async function loadAccountsFromServer() {
    if (PREVIEW_MODE) return;
    const s = state.session;
    if (!s || !s.token || !isAdminUser()) return;
    state.roleLoading = true;
    state.roleError = '';
    renderRoleList();
    try {
      const accounts = await api.listAccountsAsAdmin(s.token);
      if (!state.session || state.session.token !== s.token) return;
      if (Array.isArray(accounts)) {
        state.roleAccounts = accounts;
      } else {
        state.roleAccounts = null;
        state.roleError = '관리자 권한을 확인하지 못했어요. 다시 로그인해 주세요.';
      }
    } catch (err) {
      if (isSchemaMissingError(err)) {
        state.roleError = '서버 DB 초기화가 아직 완료되지 않았어요. Supabase SQL Editor에서 schema.sql을 실행해 주세요.';
      } else {
        console.warn('[사장님 톡] 계정 목록을 불러오지 못했어요', err);
        state.roleError = '계정 목록을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.';
      }
    } finally {
      state.roleLoading = false;
      renderRoleList();
    }
  }

  function applyRoleToPreviewAccount(userId, role) {
    if (!PREVIEW_MODE) return;
    const list = previewAccounts.read();
    const acc = list.find((a) => a.userId === userId);
    const next = normalizeRole(role);
    if (!acc || acc.role === next) return;
    acc.role = next;
    try { previewAccounts.write(list); } catch (e) { /* 무시 */ }
  }

  function roleFailureMessage(reason) {
    if (reason === 'owner_locked') return '최고 관리자의 등급은 바꿀 수 없어요.';
    if (reason === 'not_found') return '아직 가입하지 않은 아이디는 VIP·일반으로 바꿀 수 없어요. 가입 후 변경할 수 있어요.';
    if (reason === 'forbidden') return '관리자 등급이 있는 계정만 변경할 수 있어요.';
    if (reason === 'invalid_role') return '서버 DB에 VIP 등급이 아직 없어요. Supabase SQL Editor에서 boss-talk-tier-migration.sql을 실행해 주세요.';
    if (reason === 'db_setup') return '서버 DB 초기화가 아직 완료되지 않았어요. Supabase SQL Editor에서 schema.sql을 실행해 주세요.';
    return '등급을 변경하지 못했어요. 잠시 후 다시 시도해 주세요.';
  }

  async function setRoleAction(userId, role) {
    const s = state.session;
    if (!s || !s.token) return { ok: false, reason: 'forbidden' };
    try {
      const res = await api.setAccountRoleAsAdmin(s.token, userId, normalizeRole(role));
      if (res && res.ok) {
        if (state.session && normalizeUserId(state.session.userId) === normalizeUserId(userId)) {
          setSession(Object.assign({}, state.session, { role: normalizeRole(res.role || role) }));
        }
        await loadAccountsFromServer();
        updateDashAccess();
        return { ok: true };
      }
      return { ok: false, reason: (res && res.reason) || 'unknown' };
    } catch (err) {
      console.warn('[사장님 톡] 회원 등급을 변경하지 못했어요', err);
      return { ok: false, reason: isSchemaMissingError(err) ? 'db_setup' : 'network' };
    }
  }

  // 회원 등급 변경(일반 / VIP / 관리자) — 미리보기·서버(DB) 모드 공통
  async function changeRoleAction(userId, newRole, opts) {
    if (!ensureActiveSession()) return { ok: false, reason: 'expired' };
    const id = normalizeUserId(userId);
    const role = normalizeRole(newRole);
    const quiet = Boolean(opts && opts.quiet);
    if (!id) return { ok: false, reason: 'not_found' };
    if (isOwnerId(id)) {
      if (!quiet) toast('최고 관리자의 등급은 바꿀 수 없어요.', 'error');
      return { ok: false, reason: 'owner_locked' };
    }
    if (!PREVIEW_MODE) {
      const res = await setRoleAction(id, role);
      if (res.ok && !quiet) toast(`@${id} 계정을 ${ROLE_LABEL[role]} 등급으로 바꿨어요`);
      return res;
    }
    // 미리보기 모드(localStorage)
    const accounts = previewAccounts.read();
    const acc = accounts.find((a) => normalizeUserId(a.userId) === id);
    if (!acc) {
      if (role === 'admin') {
        const grants = readAdminGrants();
        if (!grants.includes(id)) writeAdminGrants(grants.concat(id));
        renderRoleList();
        if (!quiet) toast(`@${id} 계정을 관리자 등급으로 사전 지정했어요`);
        return { ok: true };
      }
      return { ok: false, reason: 'not_found' };
    }
    const grants = readAdminGrants();
    if (role === 'admin') {
      if (!grants.includes(id)) writeAdminGrants(grants.concat(id));
    } else {
      writeAdminGrants(grants.filter((x) => x !== id));
    }
    applyRoleToPreviewAccount(id, role);
    if (state.session && normalizeUserId(state.session.userId) === id && state.session.role !== role) {
      setSession(Object.assign({}, state.session, { role }));
    }
    renderRoleList();
    updateDashAccess();
    if (!quiet) toast(`@${id} 계정을 ${ROLE_LABEL[role]} 등급으로 바꿨어요`);
    return { ok: true };
  }

  async function grantAdminRole(userId) {
    return changeRoleAction(userId, 'admin');
  }

  async function revokeAdminRole(userId) {
    return changeRoleAction(userId, 'member');
  }

  function accountKickFailureMessage(reason) {
    if (reason === 'cannot_delete_owner') return '최고 관리자는 삭제·추방할 수 없어요.';
    if (reason === 'cannot_delete_self') return '본인 계정은 삭제·추방할 수 없어요.';
    if (reason === 'not_found') return '이미 없는 회원이에요.';
    if (reason === 'forbidden') return '관리자 권한이 있는 계정만 회원을 추방할 수 있어요.';
    if (reason === 'storage') return '브라우저 저장 공간이 부족해 회원을 추방하지 못했어요.';
    if (reason === 'db_setup') return '서버 DB 초기화가 아직 완료되지 않았어요. Supabase SQL Editor에서 schema.sql을 실행해 주세요.';
    return '회원을 추방하지 못했어요. 잠시 후 다시 시도해 주세요.';
  }

  async function kickAccountAction(userId, nickname) {
    if (!ensureActiveSession()) return false;
    const id = normalizeUserId(userId);
    const s = state.session;
    if (!s || !isAdminUser()) {
      toast('관리자 권한이 있는 계정만 회원을 추방할 수 있어요', 'error');
      return { ok: false, reason: 'forbidden' };
    }
    if (isOwnerId(id)) {
      toast(accountKickFailureMessage('cannot_delete_owner'), 'error');
      return { ok: false, reason: 'cannot_delete_owner' };
    }
    if (normalizeUserId(s.userId) === id) {
      toast(accountKickFailureMessage('cannot_delete_self'), 'error');
      return { ok: false, reason: 'cannot_delete_self' };
    }
    try {
      const res = PREVIEW_MODE
        ? await api.deleteAccountAsAdmin(s, id)
        : await api.deleteAccountAsAdmin(s.token, id);
      if (!res || !res.ok) {
        const reason = (res && res.reason) || 'unknown';
        toast(accountKickFailureMessage(reason), 'error');
        if (reason === 'not_found') {
          if (PREVIEW_MODE) renderRoleList();
          else await loadAccountsFromServer();
        }
        return { ok: false, reason };
      }
      if (PREVIEW_MODE) renderRoleList();
      else await loadAccountsFromServer();
      const label = nickname && nickname !== id ? `${nickname} (@${id})` : `@${id}`;
      toast(`${label} 회원을 추방했어요`);
      return { ok: true };
    } catch (err) {
      console.warn('[사장님 톡] 회원을 추방하지 못했어요', err);
      const reason = isSchemaMissingError(err) ? 'db_setup' : 'network';
      toast(accountKickFailureMessage(reason), 'error');
      return { ok: false, reason };
    }
  }

  function requestKickAccount(userId, nickname) {
    if (!isAdminUser()) {
      toast('관리자 권한이 있는 계정만 회원을 추방할 수 있어요', 'error');
      return;
    }
    const id = normalizeUserId(userId);
    if (!id || isOwnerId(id)) return;
    if (state.session && normalizeUserId(state.session.userId) === id) return;
    const label = nickname && nickname !== id ? `${nickname} (@${id})` : `@${id}`;
    openConfirm({
      title: `${label} 회원을 추방(삭제)할까요?`,
      desc: '즉시 로그아웃되고 복구할 수 없어요. 작성한 글·댓글은 그대로 남아 있어요.',
      okText: '추방하기',
      onOk: () => kickAccountAction(id, nickname)
    });
  }

  /* ===================== v2.24.0 ⏱️ 알바 출퇴근 =====================
     · 로그인 회원 누구나 홈 카드 · 프로필에서 한 번 눌러 출근/퇴근 토글
     · DB public.attendance + attendance_toggle_as / list_my_attendance_as RPC (미리보기는 localStorage)
     · 관리자는 회원 관리 화면에서 회원별 이번 달 근무일수·누적 시간·최근 기록 확인 */
  function fmtAttMinutes(mins) {
    const m = Math.max(0, Math.round(Number(mins) || 0));
    if (!m) return '0분';
    const h = Math.floor(m / 60);
    const r = m % 60;
    if (!h) return `${r}분`;
    return r ? `${h}시간 ${r}분` : `${h}시간`;
  }
  function fmtAttClock(value) {
    if (!value) return '';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '';
    const k = new Date(d.getTime() + 9 * 3600 * 1000);
    const p = (n) => String(n).padStart(2, '0');
    return `${p(k.getUTCHours())}:${p(k.getUTCMinutes())}`;
  }
  function fmtAttDateShort(value) {
    if (!value) return '';
    const raw = String(value);
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw);
    if (m) return `${Number(m[2])}/${Number(m[3])}`;
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return '';
    const k = new Date(d.getTime() + 9 * 3600 * 1000);
    return `${k.getUTCMonth() + 1}/${k.getUTCDate()}`;
  }
  function attTodaySummaryText(att) {
    const today = att && att.today ? att.today : null;
    if (!today) return '출근 기록을 불러오는 중…';
    if (today.working) return `🟢 근무 중 · ${fmtAttClock(today.clock_in)} 출근${today.memo ? ` · ${today.memo}` : ''}`;
    if (today.clock_in) return `오늘 ${fmtAttClock(today.clock_in)} 출근 → ${today.clock_out ? fmtAttClock(today.clock_out) + ' 퇴근' : '퇴근 전'} · ${fmtAttMinutes(today.minutes)}`;
    return '오늘은 아직 출근 기록이 없어요';
  }
  function attMonthText(att) {
    const mo = att && att.month ? att.month : null;
    if (!mo) return '이번 달 —';
    return `이번 달 ${mo.work_days}일 · ${fmtAttMinutes(mo.total_minutes)}`;
  }
  /* ===================== v2.27.0 📅 출퇴근 달력 (공용 컴포넌트) =====================
     · 회원 프로필(기본 표시) · 홈 카드(📅 달력 토글) · 관리자 회원별/전체 달력에서 재사용
     · 월 이동 시 list_my_attendance_as / list_attendance_as 에 p_from(월초)·p_to(월말) KST 날짜를 넘깁니다 */
  const ATT_CAL_WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
  let selfAttCalSeq = 0;
  let adminAllAttSeq = 0;
  const adminMemberAttSeq = {};
  function attCalNowYm() { return kstTodayStr().slice(0, 7); }
  function attCalYmAdd(ym, delta) {
    const parts = String(ym || '').split('-').map(Number);
    const idx = parts[0] * 12 + (parts[1] - 1) + delta;
    const y = Math.floor(idx / 12);
    const m = (idx % 12) + 1;
    return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}`;
  }
  function attCalYmRange(ym) {
    const p = String(ym || '').split('-').map(Number);
    const y = p[0];
    const m = p[1];
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return { from: `${ym}-01`, to: `${ym}-${String(last).padStart(2, '0')}` };
  }
  function attCalYmLabel(ym) {
    const p = String(ym || '').split('-').map(Number);
    return `${p[0]}년 ${p[1]}월`;
  }
  function attCalDateParts(dateStr) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || ''));
    if (!m) return null;
    return { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) };
  }
  function attCalWeekday(dateStr) {
    const p = attCalDateParts(dateStr);
    if (!p) return 0;
    return new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay();
  }
  function attCalMonthDayText(dateStr) {
    const p = attCalDateParts(dateStr);
    if (!p) return '';
    return `${p.m}월 ${p.d}일 (${ATT_CAL_WEEKDAYS[attCalWeekday(dateStr)]})`;
  }
  function fmtAttHoursShort(mins) {
    const m = Math.max(0, Math.round(Number(mins) || 0));
    if (m <= 0) return '0h';
    const h = Math.round(m / 6) / 10;
    if (h < 0.1) return '<0.1h';
    return `${Number.isInteger(h) ? h : h.toFixed(1)}h`;
  }
  function attCalGroupByDate(items) {
    const map = new Map();
    (Array.isArray(items) ? items : []).forEach((it) => {
      const d = it && it.work_date ? String(it.work_date).slice(0, 10) : '';
      if (!d) return;
      if (!map.has(d)) map.set(d, []);
      map.get(d).push(it);
    });
    map.forEach((rows) => rows.sort((a, b) => String(a.clock_in || '').localeCompare(String(b.clock_in || ''))));
    return map;
  }
  function attCalField(label, value, cls) {
    const w = span('att-cal-field');
    w.append(span('att-cal-k', label), span('att-cal-v' + (cls ? ' ' + cls : ''), value));
    return w;
  }
  /* ===================== v2.28.0 💰 시급 · 주휴수당 · 급여 계산 =====================
     · 기본급 = round((분 / 60) × 시급) (일별도 같은 규칙)
     · 주휴수당 = weekly_holiday_pay && 시급>0 && 그 주(월~일 KST) 15시간 이상일 때만
       주휴시간 = min(주간시간, 40) / 40 × 8 (최대 8시간) → round(주휴시간 × 시급)
     · 3.3% 원천징수 = round((기본급 + 주휴수당) × 0.033) · 실수령 = 합계 - 공제
     · 월 경계에 걸친 주는 그 달에 포함된 기록만 합산합니다. */
  function readAttCalOpenPrefs() {
    try {
      const raw = localStorage.getItem(LS.attCalOpen);
      const o = raw ? JSON.parse(raw) : {};
      return (o && typeof o === 'object' && !Array.isArray(o)) ? o : {};
    } catch (e) { return {}; }
  }
  function attCalOpenOf(key, fallback) {
    const o = readAttCalOpenPrefs();
    return (typeof o[key] === 'boolean') ? o[key] : fallback;
  }
  function setAttCalOpenPref(key, value) {
    const o = readAttCalOpenPrefs();
    if (key === 'memberOpen') {
      if (value) o[key] = String(value); else delete o[key];
    } else {
      o[key] = Boolean(value);
    }
    try { localStorage.setItem(LS.attCalOpen, JSON.stringify(o)); } catch (e) { /* 무시 */ }
  }
  function attPayrollNormalize(p) {
    const o = p || {};
    const wageRaw = o.hourly_wage != null ? o.hourly_wage : o.hourlyWage;
    const weeklyRaw = o.weekly_holiday_pay != null ? o.weekly_holiday_pay : o.weeklyHolidayPay;
    const taxRaw = o.tax_withhold != null ? o.tax_withhold : o.taxWithhold;
    const wage = Math.max(0, Math.min(1000000, Math.round(Number(wageRaw) || 0)));
    return { hourly_wage: wage, weekly_holiday_pay: Boolean(weeklyRaw), tax_withhold: Boolean(taxRaw) };
  }
  function fmtWon(n) {
    return `${Math.round(Number(n) || 0).toLocaleString('ko-KR')}원`;
  }
  /* v2.28.1 💰 달력 날짜 칸 일당 축약 — 좁은 칸(모바일 390/320px)에서 넘치지 않게 만/천 단위로 줄여 표시합니다 */
  function fmtAttPayShort(n) {
    const v = Math.max(0, Math.round(Number(n) || 0));
    if (v <= 0) return '';
    if (v < 9950) {
      if (v < 1000) return `${v}원`;
      const k = Math.round(v / 100) / 10;
      return `${Number.isInteger(k) ? k : k.toFixed(1)}천`;
    }
    const m = Math.round(v / 1000) / 10;
    if (m < 100) return `${Number.isInteger(m) ? m : m.toFixed(1)}만`;
    return `${Math.round(v / 10000).toLocaleString('ko-KR')}만`;
  }
  /* v2.28.1 💰 하루 일당 — 그 날 기록 중 시급이 설정된 인원의 당일 기본급 합계(round(분/60 × 시급))입니다.
     주휴수당은 주 단위로 계산되므로 합계에는 넣지 않고 anyWeekly 로 '(주휴 별도)' 표시만 합니다. */
  function attCalDayPay(rows, payAll) {
    let base = 0;
    let anyWeekly = false;
    const seen = new Set();
    (Array.isArray(rows) ? rows : []).forEach((r) => {
      const key = r.account_id || 'self';
      const acc = payAll && payAll.accounts ? payAll.accounts[key] : null;
      if (!acc || !(acc.payroll && acc.payroll.hourly_wage > 0)) return;
      const info = (acc.byId && acc.byId[r.id]) || null;
      if (info) base += Math.max(0, Math.round(Number(info.pay) || 0));
      if (acc.payroll.weekly_holiday_pay) anyWeekly = true;
      seen.add(key);
    });
    return { base, anyWeekly, people: seen.size };
  }
  function attCalDateShort(dateStr) {
    const p = attCalDateParts(dateStr);
    return p ? `${p.m}/${p.d}` : '';
  }
  function attCalWeekStart(dateStr) {
    const p = attCalDateParts(dateStr);
    if (!p) return '';
    const wd = attCalWeekday(dateStr);
    const offset = (wd + 6) % 7; // 월요일 시작
    const t = Date.UTC(p.y, p.m - 1, p.d) - offset * 86400000;
    return new Date(t).toISOString().slice(0, 10);
  }
  function attCalPayrollMap(payroll, items) {
    const map = {};
    if (!payroll || typeof payroll !== 'object') return map;
    const single = payroll.hourly_wage !== undefined || payroll.hourlyWage !== undefined
      || payroll.weekly_holiday_pay !== undefined || payroll.weeklyHolidayPay !== undefined
      || payroll.tax_withhold !== undefined || payroll.taxWithhold !== undefined;
    if (single) {
      (Array.isArray(items) ? items : []).forEach((it) => { if (it && it.account_id) map[it.account_id] = payroll; });
    } else {
      Object.keys(payroll).forEach((k) => { map[k] = payroll[k]; });
    }
    return map;
  }
  function payrollMapFromByAccount(by) {
    const map = {};
    (Array.isArray(by) ? by : []).forEach((b) => { if (b && b.account_id) map[b.account_id] = attPayrollNormalize(b); });
    return map;
  }
  function calcAttPayrollOne(items, payroll) {
    const pr = attPayrollNormalize(payroll);
    const rows = (Array.isArray(items) ? items : []).filter((it) => it && it.work_date);
    const daily = {};
    const byId = {};
    const weekMap = new Map();
    const daySet = new Set();
    let totalMinutes = 0;
    rows.forEach((it) => {
      const mins = Math.max(0, Math.round(Number(it.minutes) || 0));
      const day = String(it.work_date).slice(0, 10);
      daySet.add(day);
      totalMinutes += mins;
      daily[it.id] = Math.round((mins / 60) * pr.hourly_wage);
      const ws = attCalWeekStart(day);
      if (!ws) return;
      if (!weekMap.has(ws)) weekMap.set(ws, { weekStart: ws, items: [], minutes: 0 });
      const w = weekMap.get(ws);
      w.items.push(it);
      w.minutes += mins;
    });
    const sortedWeeks = Array.from(weekMap.values()).sort((a, b) => a.weekStart.localeCompare(b.weekStart));
    const weeks = sortedWeeks.map((w, i) => {
      const hours = w.minutes / 60;
      const qualified = pr.weekly_holiday_pay && pr.hourly_wage > 0 && w.minutes >= 15 * 60;
      const holidayHours = qualified ? (Math.min(hours, 40) / 40) * 8 : 0;
      const holidayPay = qualified ? Math.round(holidayHours * pr.hourly_wage) : 0;
      const end = addDaysToDateStr(w.weekStart, 6);
      w.items.sort((a, b) => String(a.clock_in || '').localeCompare(String(b.clock_in || '')));
      const allocId = qualified && w.items.length ? w.items[w.items.length - 1].id : null;
      return {
        weekStart: w.weekStart,
        weekEnd: end,
        label: `${i + 1}주차`,
        rangeLabel: `${attCalDateShort(w.weekStart)}~${attCalDateShort(end)}`,
        minutes: w.minutes,
        qualified,
        capped: hours > 40,
        holidayHours,
        holidayPay,
        allocId
      };
    });
    rows.forEach((it) => {
      const wk = weeks.find((w) => w.allocId === it.id) || null;
      byId[it.id] = { pay: daily[it.id] || 0, holidayPay: wk ? wk.holidayPay : 0 };
    });
    const basePay = Math.round((totalMinutes / 60) * pr.hourly_wage);
    const holidayPay = weeks.reduce((s, w) => s + w.holidayPay, 0);
    const holidayHours = weeks.reduce((s, w) => s + w.holidayHours, 0);
    const total = basePay + holidayPay;
    const withholding = pr.tax_withhold ? Math.round(total * 0.033) : 0;
    const net = total - withholding;
    return {
      payroll: pr,
      days: daySet.size,
      recordCount: rows.length,
      totalMinutes,
      basePay,
      holidayPay,
      holidayHours,
      total,
      withholding,
      net,
      weeks,
      daily,
      byId
    };
  }
  function calcAttPayrollByAccount(items, payrollMap, ym) {
    const monthItems = (Array.isArray(items) ? items : []).filter((it) => it && it.work_date && (!ym || String(it.work_date).startsWith(ym + '-')));
    const groups = new Map();
    const daySet = new Set();
    monthItems.forEach((it) => {
      const id = it.account_id || 'self';
      daySet.add(String(it.work_date).slice(0, 10));
      if (!groups.has(id)) groups.set(id, { accountId: id, nickname: it.nickname || id, items: [] });
      groups.get(id).items.push(it);
    });
    const res = {
      ym: ym || '',
      people: [],
      accounts: {},
      recordCount: monthItems.length,
      days: daySet.size,
      totalMinutes: 0,
      basePay: 0,
      holidayPay: 0,
      total: 0,
      withholding: 0,
      net: 0,
      weekLines: []
    };
    groups.forEach((g, id) => {
      const p = calcAttPayrollOne(g.items, (payrollMap && (payrollMap[id] || payrollMap[g.accountId])) || {});
      p.accountId = id;
      p.nickname = g.nickname;
      res.accounts[id] = p;
      res.people.push(p);
      res.totalMinutes += p.totalMinutes;
      res.basePay += p.basePay;
      res.holidayPay += p.holidayPay;
      res.total += p.total;
      res.withholding += p.withholding;
      res.net += p.net;
      p.weeks.forEach((week) => res.weekLines.push({ accountId: id, nickname: g.nickname, week }));
    });
    res.people.sort((a, b) => String(a.nickname).localeCompare(String(b.nickname)));
    return res;
  }

  function buildAttCalendar(opts) {
    const o = opts || {};
    const scope = o.scope || 'self';
    const userId = o.userId || '';
    const today = o.today || kstTodayStr();
    const curYm = today.slice(0, 7);
    const ym = o.ym || curYm;
    const items = Array.isArray(o.items) ? o.items : [];
    const byDate = attCalGroupByDate(items);
    const parts = String(ym).split('-').map(Number);
    const yy = parts[0];
    const mm = parts[1];
    const root = div('att-cal att-cal--' + scope);
    root.dataset.attCalScope = scope;
    if (userId) root.dataset.attCalUser = userId;
    root.dataset.attCalYm = ym;

    // v2.28.0 급여 설정(계정별) · 이 달 급여 계산
    const payrollMap = attCalPayrollMap(o.payroll, items);
    const payAll = calcAttPayrollByAccount(items, payrollMap, ym);

    // v2.28.0 📥 CSV 다운로드 (전체 출퇴근 달력 · 우측 상단)
    if (scope === 'adminAll') {
      const tools = div('att-cal-tools');
      const csvBtn = document.createElement('button');
      csvBtn.type = 'button';
      csvBtn.className = 'att-cal-csv-btn';
      csvBtn.textContent = '📥 CSV 다운로드';
      csvBtn.title = '이 달 출퇴근·급여 내역을 CSV(엑셀)로 저장';
      csvBtn.dataset.attCsv = '1';
      csvBtn.dataset.attCalScope = scope;
      tools.append(csvBtn);
      root.append(tools);
    }

    // 월 네비게이션: < · YYYY년 M월 · > · 오늘
    const nav = div('att-cal-nav');
    const prev = document.createElement('button');
    prev.type = 'button';
    prev.className = 'att-cal-nav-btn';
    prev.dataset.attCalNav = '-1';
    prev.dataset.attCalScope = scope;
    prev.dataset.attCalUser = userId;
    prev.setAttribute('aria-label', '이전 달');
    prev.textContent = '<';
    const label = document.createElement('strong');
    label.className = 'att-cal-month';
    label.textContent = attCalYmLabel(ym);
    const next = document.createElement('button');
    next.type = 'button';
    next.className = 'att-cal-nav-btn';
    next.dataset.attCalNav = '1';
    next.dataset.attCalScope = scope;
    next.dataset.attCalUser = userId;
    next.setAttribute('aria-label', '다음 달');
    next.textContent = '>';
    next.disabled = ym >= curYm;
    const todayBtn = document.createElement('button');
    todayBtn.type = 'button';
    todayBtn.className = 'att-cal-today-btn';
    todayBtn.dataset.attCalToday = '1';
    todayBtn.dataset.attCalScope = scope;
    todayBtn.dataset.attCalUser = userId;
    todayBtn.textContent = '오늘';
    todayBtn.hidden = ym === curYm;
    nav.append(prev, label, next, todayBtn);
    root.append(nav);

    // 월간 요약: 날짜별 급여 + (관리자 전체) 인원·건수·총 예상 급여
    const monthPrefix = `${ym}-`;
    const monthRows = items.filter((it) => String((it && it.work_date) || '').startsWith(monthPrefix));
    const daySet = new Set(monthRows.map((it) => String(it.work_date).slice(0, 10)));
    const totalMins = monthRows.reduce((s, it) => s + Math.max(0, Number(it.minutes) || 0), 0);
    const peopleSet = new Set(monthRows.map((it) => it.account_id).filter(Boolean));
    const sum = div('att-cal-sum');
    sum.dataset.attCalSum = '1';
    if (scope === 'adminAll') {
      sum.textContent = `총 ${peopleSet.size}명 · ${monthRows.length}건 · ${fmtAttMinutes(totalMins)}`
        + (payAll.total > 0 ? ` · 총 예상 급여 ${fmtWon(payAll.total)} (기본 ${fmtWon(payAll.basePay)} + 주휴 ${fmtWon(payAll.holidayPay)})` : '');
    } else {
      const selfPay = payAll.people.length ? payAll.people[0] : null;
      sum.textContent = `${daySet.size}일 출근 · 총 ${fmtAttMinutes(totalMins)}`
        + (selfPay && selfPay.total > 0
          ? ` · 예상 급여 ${fmtWon(selfPay.total)}${selfPay.holidayPay > 0 ? ` (기본 ${fmtWon(selfPay.basePay)} + 주휴 ${fmtWon(selfPay.holidayPay)})` : ''}${selfPay.withholding > 0 ? ` · 실수령 ${fmtWon(selfPay.net)}` : ''}`
          : '');
    }
    root.append(sum);

    if (o.loading) {
      root.append(div('att-cal-loading', '출퇴근 기록을 불러오는 중…'));
      return root;
    }
    if (o.error) {
      root.append(div('att-cal-error', o.error));
      return root;
    }

    // v2.28.0 주휴수당 주별 내역 (접기/펼치기)
    const anyWeekly = payAll.people.some((p) => p.payroll.weekly_holiday_pay);
    if (anyWeekly && payAll.recordCount) {
      const wk = document.createElement('details');
      wk.className = 'att-cal-weeks';
      wk.dataset.attCalWeeks = '1';
      const wsum = document.createElement('summary');
      wsum.textContent = `주휴수당 주별 내역 · ${fmtWon(payAll.holidayPay)}`;
      wk.append(wsum);
      payAll.weekLines.forEach(({ nickname, week }) => {
        const line = div('att-cal-week-line' + (week.qualified ? ' is-qualified' : ''), '');
        const who = scope === 'adminAll' ? `${nickname} · ` : '';
        line.textContent = `${who}${week.label}(${week.rangeLabel}): ${fmtAttMinutes(week.minutes)} → ${week.qualified ? `주휴 ${Number(week.holidayHours.toFixed(1))}시간 · ${fmtWon(week.holidayPay)}${week.capped ? ' (40시간 상한)' : ''}` : '주 15시간 미만 · 0원'}`;
        line.dataset.attWeek = week.weekStart;
        wk.append(line);
      });
      wk.append(div('att-cal-week-note', '주 단위는 월~일 기준이며, 월 경계에 걸친 주는 이 달에 포함된 기록만 합산해요.'));
      root.append(wk);
    }

    // 요일 헤더 + 날짜 칸
    const grid = div('att-cal-grid');
    grid.setAttribute('role', 'grid');
    grid.setAttribute('aria-label', `${yy}년 ${mm}월 출퇴근 달력`);
    ATT_CAL_WEEKDAYS.forEach((w, i) => {
      const h = span('att-cal-wd' + (i === 0 ? ' is-sun' : i === 6 ? ' is-sat' : ''), w);
      h.setAttribute('role', 'columnheader');
      grid.append(h);
    });
    const firstWd = new Date(Date.UTC(yy, mm - 1, 1)).getUTCDay();
    const lastDay = new Date(Date.UTC(yy, mm, 0)).getUTCDate();
    for (let i = 0; i < firstWd; i += 1) {
      const blank = span('att-cal-cell is-blank');
      blank.setAttribute('aria-hidden', 'true');
      grid.append(blank);
    }
    const selected = o.selected || null;
    for (let day = 1; day <= lastDay; day += 1) {
      const dateStr = `${ym}-${String(day).padStart(2, '0')}`;
      const rows = byDate.get(dateStr) || [];
      const wd = new Date(Date.UTC(yy, mm - 1, day)).getUTCDay();
      const working = rows.some((r) => r.working || !r.clock_out);
      const dayPay = rows.length ? attCalDayPay(rows, payAll) : { base: 0, anyWeekly: false, people: 0 };
      const cls = ['att-cal-cell', rows.length ? 'has-record' : 'no-record'];
      if (dayPay.base > 0) cls.push('has-pay');
      if (wd === 0) cls.push('is-sun');
      if (wd === 6) cls.push('is-sat');
      if (dateStr === today) cls.push('is-today');
      if (dateStr === selected) cls.push('is-selected');
      if (dateStr > today) cls.push('is-future');
      if (working) cls.push('is-working');
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = cls.join(' ');
      cell.dataset.attCalDay = dateStr;
      cell.dataset.attCalScope = scope;
      cell.dataset.attCalUser = userId;
      cell.setAttribute('aria-pressed', dateStr === selected ? 'true' : 'false');
      let summaryLabel = '기록 없음';
      if (rows.length) {
        const ppl = new Set(rows.map((r) => r.account_id || r.nickname)).size;
        const mins = rows.reduce((s, r) => s + Math.max(0, Number(r.minutes) || 0), 0);
        summaryLabel = working ? '근무 중' : fmtAttMinutes(mins);
        if (scope === 'adminAll') summaryLabel = `${ppl}명 · ${summaryLabel}`;
        if (dayPay.base > 0) summaryLabel += ` · ${scope === 'adminAll' ? '당일 일당 합계' : '당일 일당'} ${fmtWon(dayPay.base)}${dayPay.anyWeekly ? ' (주휴 별도)' : ''}`;
      }
      cell.setAttribute('aria-label', `${mm}월 ${day}일 ${ATT_CAL_WEEKDAYS[wd]}요일 ${summaryLabel}`);
      cell.append(span('att-cal-day', String(day)));
      if (rows.length) {
        if (scope === 'adminAll') {
          const ppl = new Set(rows.map((r) => r.account_id || r.nickname)).size;
          cell.append(span('att-cal-badge is-count' + (working ? ' is-working' : ''), `${ppl}명`));
        } else if (working) {
          const badge = span('att-cal-badge is-working');
          badge.append(span('att-cal-dot'), document.createTextNode('근무중'));
          cell.append(badge);
        } else {
          const mins = rows.reduce((s, r) => s + Math.max(0, Number(r.minutes) || 0), 0);
          const badge = span('att-cal-badge is-done');
          badge.append(span('att-cal-dot'), document.createTextNode(fmtAttHoursShort(mins)));
          cell.append(badge);
        }
        // v2.28.1 💰 날짜 칸 일당 — PC 는 정확한 원 단위, 좁은 화면은 만/천 단위 축약(둘 다 title 에는 정확한 금액)
        if (dayPay.base > 0) {
          const payEl = span('att-cal-pay');
          payEl.dataset.attCellPay = String(dayPay.base);
          payEl.title = scope === 'adminAll'
            ? `당일 일당 합계 ${fmtWon(dayPay.base)}${dayPay.anyWeekly ? ' (주휴 별도)' : ''}`
            : `당일 일당 ${fmtWon(dayPay.base)}${dayPay.anyWeekly ? ' (주휴 별도)' : ''}`;
          payEl.append(span('att-cal-pay-full', fmtWon(dayPay.base)), span('att-cal-pay-short', fmtAttPayShort(dayPay.base)));
          cell.append(payEl);
        }
      }
      grid.append(cell);
    }
    root.append(grid);

    // 선택한 날짜 상세 카드 (v2.28.0 사람별 상세 · 분 단위 · 당일 급여 · 수정/삭제/추가)
    const detail = div('att-cal-detail');
    detail.dataset.attCalDetail = '1';
    const isAdminScope = scope === 'adminAll' || scope === 'adminMember';
    if (!selected) {
      detail.append(div('att-cal-hint', '날짜를 누르면 그날 출퇴근 기록이 여기에 보여요.'));
    } else {
      const head = div('att-cal-detail-head');
      head.append(span('att-cal-detail-date', attCalMonthDayText(selected)));
      const rows = byDate.get(selected) || [];
      if (rows.length) {
        const workingAny = rows.some((r) => r.working || !r.clock_out);
        head.append(span('att-cal-detail-badge' + (workingAny ? ' is-working' : ''), workingAny ? '근무 중' : '근무 완료'));
      }
      detail.append(head);
      // v2.28.1 💰 상세 카드 상단 강조 — 그 날 시급 설정 인원의 당일 총 일당(기본급 합계 · 주휴 별도 안내)
      const dayTotalPay = rows.length ? attCalDayPay(rows, payAll) : { base: 0, anyWeekly: false, people: 0 };
      if (rows.length && dayTotalPay.base > 0) {
        const tp = div('att-cal-total-pay');
        tp.dataset.attDayTotal = String(dayTotalPay.base);
        tp.title = `당일 총 일당 ${fmtWon(dayTotalPay.base)}${dayTotalPay.anyWeekly ? ' (주휴 별도)' : ''} · 시급 설정 ${dayTotalPay.people}명 기준`;
        tp.append(span('att-cal-total-pay-k', '당일 총 일당 '), span('att-cal-total-pay-v', fmtWon(dayTotalPay.base)));
        if (dayTotalPay.anyWeekly) tp.append(span('att-cal-total-pay-note', ' (주휴 별도)'));
        detail.append(tp);
      }
      if (!rows.length) {
        detail.append(div('att-cal-empty', '이 날 출퇴근 기록이 없어요'));
      } else {
        if (scope === 'adminAll') {
          const names = new Set(rows.map((r) => r.nickname || r.account_id));
          detail.append(div('att-cal-detail-sub', `${names.size}명 출근`));
        }
        rows.forEach((r) => {
          const row = div('att-cal-detail-row');
          row.dataset.attRowId = String(r.id);
          const top = div('att-cal-detail-top');
          top.append(span('att-cal-name', r.nickname || r.account_id || ''));
          top.append(attCalField('출근', fmtAttClock(r.clock_in) || '—'));
          if (r.working || !r.clock_out) top.append(attCalField('퇴근', '근무 중', 'is-working'));
          else top.append(attCalField('퇴근', fmtAttClock(r.clock_out) || '—'));
          if (r.edit_reason || r.updated_at) {
            const ed = span('att-cal-edited', '수정됨');
            ed.dataset.attEdited = String(r.id);
            ed.title = r.edit_reason ? `수정 사유: ${r.edit_reason}` : (r.updated_at ? `수정: ${formatKstDateTime(r.updated_at)}` : '수정됨');
            top.append(ed);
          }
          row.append(top);

          const mins = Math.max(0, Math.round(Number(r.minutes) || 0));
          const meta = div('att-cal-detail-meta');
          meta.append(attCalField('근무', `${fmtAttMinutes(mins)} (총 ${mins}분)`, 'is-mins'));
          const accPay = payAll.accounts[r.account_id || 'self'];
          if (accPay && accPay.payroll.hourly_wage > 0) {
            const dayInfo = accPay.byId[r.id] || { pay: 0, holidayPay: 0 };
            const payTxt = `당일 급여 ${fmtWon(dayInfo.pay)}${accPay.payroll.weekly_holiday_pay ? ' · 주휴 별도' : ''}`;
            const payEl = span('att-cal-daypay', payTxt);
            payEl.dataset.attDayPay = String(r.id);
            meta.append(payEl);
          }
          row.append(meta);
          if (r.memo) row.append(div('att-cal-memo', `메모 ${r.memo}`));
          if (r.edit_reason) row.append(div('att-cal-reason', `수정 사유: ${r.edit_reason}`));
          if (isAdminScope) {
            const acts = div('att-cal-row-actions');
            const editBtn = document.createElement('button');
            editBtn.type = 'button';
            editBtn.className = 'att-cal-act att-cal-act--edit';
            editBtn.textContent = '✏️ 수정';
            editBtn.dataset.attEdit = String(r.id);
            editBtn.dataset.attScope = scope;
            editBtn.dataset.attCalUser = userId;
            editBtn.dataset.attDate = selected;
            const delBtn = document.createElement('button');
            delBtn.type = 'button';
            delBtn.className = 'att-cal-act att-cal-act--del';
            delBtn.textContent = '🗑️ 삭제';
            delBtn.dataset.attDel = String(r.id);
            delBtn.dataset.attScope = scope;
            delBtn.dataset.attCalUser = userId;
            delBtn.dataset.attDate = selected;
            acts.append(editBtn, delBtn);
            row.append(acts);
          }
          detail.append(row);
        });
      }
      if (isAdminScope) {
        const addBtn = document.createElement('button');
        addBtn.type = 'button';
        addBtn.className = 'att-cal-act att-cal-act--add';
        addBtn.textContent = '＋ 이 날 기록 추가';
        addBtn.dataset.attAdd = selected;
        addBtn.dataset.attScope = scope;
        addBtn.dataset.attCalUser = userId;
        detail.append(addBtn);
      }
    }
    root.append(detail);
    return root;
  }

  function renderSelfCalendarInto(el) {
    if (!el) return;
    el.textContent = '';
    const today = kstTodayStr();
    const cal = state.attCal || {};
    const ym = cal.ym || attCalNowYm();
    const payroll = cal.payroll || (state.attendance && state.attendance.payroll) || null;
    el.append(buildAttCalendar({
      scope: 'self', ym, today,
      selected: cal.selected || null,
      items: cal.items || [],
      payroll,
      loading: Boolean(cal.loading),
      error: cal.error || ''
    }));
  }
  function renderAttCalendars() {
    const homeWrap = $('homeAttCalendar');
    if (homeWrap) {
      homeWrap.hidden = !state.attCalHomeOpen;
      if (state.attCalHomeOpen) renderSelfCalendarInto(homeWrap);
      else homeWrap.textContent = '';
    }
    const prof = $('profileAttCalendar');
    if (prof) {
      const open = state.attCalProfileOpen !== false;
      prof.hidden = !open;
      if (open) renderSelfCalendarInto(prof);
      else prof.textContent = '';
    }
    const profBtn = $('profileAttCalToggle');
    if (profBtn) {
      const open = state.attCalProfileOpen !== false;
      profBtn.textContent = open ? '📅 달력 접기' : '📅 달력 보기';
      profBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      profBtn.classList.toggle('is-open', open);
    }
    const homeBtn = $('homeAttCalToggle');
    if (homeBtn) {
      homeBtn.textContent = state.attCalHomeOpen ? '📅 달력 접기' : '📅 달력';
      homeBtn.setAttribute('aria-expanded', state.attCalHomeOpen ? 'true' : 'false');
      homeBtn.classList.toggle('is-open', Boolean(state.attCalHomeOpen));
    }
  }
  async function loadSelfAttCalendar(ym) {
    if (!state.session) return null;
    const sess = state.session;
    const targetYm = ym || (state.attCal && state.attCal.ym) || attCalNowYm();
    const prevSelected = (state.attCal && state.attCal.ym === targetYm) ? state.attCal.selected : null;
    const prevPayroll = (state.attCal && state.attCal.payroll) || (state.attendance && state.attendance.payroll) || null;
    const seq = ++selfAttCalSeq;
    state.attCal = { ym: targetYm, selected: prevSelected, items: [], loading: true, error: '', loaded: false, payroll: prevPayroll };
    renderAttendanceWidgets();
    const range = attCalYmRange(targetYm);
    let res = null;
    try { res = await api.listMyAttendance(PREVIEW_MODE ? sess : sess.token, range.from, range.to); }
    catch (e) { res = null; }
    if (seq !== selfAttCalSeq) return null;
    if (!state.session || state.session.userId !== sess.userId) return null;
    if (res && res.ok) {
      state.attCal = { ym: targetYm, selected: state.attCal.selected, items: Array.isArray(res.items) ? res.items : [], loading: false, error: '', loaded: true, payroll: attPayrollNormalize(res.payroll || res) };
    } else if (res && res.reason === 'invalid_token') {
      handleExpiredSession();
      return null;
    } else {
      state.attCal = { ym: targetYm, selected: state.attCal.selected, items: [], loading: false, error: '출퇴근 기록을 불러오지 못했어요.', loaded: false, payroll: state.attCal.payroll || null };
    }
    renderAttendanceWidgets();
    return state.attCal;
  }
  function renderAdminAllCalendar() {
    const host = $('adminAllAttCalendar');
    if (!host) return;
    host.textContent = '';
    const cal = state.adminAllAtt || {};
    const ym = cal.ym || attCalNowYm();
    host.append(buildAttCalendar({
      scope: 'adminAll', ym, today: kstTodayStr(),
      selected: cal.selected || null,
      items: cal.items || [],
      payroll: cal.payrollByAccount || {},
      loading: Boolean(cal.loading),
      error: cal.error || ''
    }));
    updateAdminAllAttSummary();
  }
  async function loadAdminAllCalendar(ym) {
    if (!isAdminUser() || !state.session) return null;
    const sess = state.session;
    const targetYm = ym || (state.adminAllAtt && state.adminAllAtt.ym) || attCalNowYm();
    const prevSelected = (state.adminAllAtt && state.adminAllAtt.ym === targetYm) ? state.adminAllAtt.selected : null;
    const seq = ++adminAllAttSeq;
    state.adminAllAtt = { open: true, ym: targetYm, selected: prevSelected, items: [], loading: true, error: '', loaded: false, payrollByAccount: {}, byAccount: [] };
    renderAdminAllCalendar();
    const range = attCalYmRange(targetYm);
    let res = null;
    try { res = await api.listAttendanceAsAdmin(PREVIEW_MODE ? sess : sess.token, range.from, range.to); }
    catch (e) { res = null; }
    if (seq !== adminAllAttSeq) return null;
    if (!state.session || state.session.userId !== sess.userId) return null;
    if (res && res.ok) {
      const byAcc = Array.isArray(res.by_account) ? res.by_account : [];
      state.adminAllAtt = { open: true, ym: targetYm, selected: state.adminAllAtt.selected, items: Array.isArray(res.items) ? res.items : [], loading: false, error: '', loaded: true, payrollByAccount: payrollMapFromByAccount(byAcc), byAccount: byAcc };
    } else if (res && res.reason === 'invalid_token') {
      handleExpiredSession();
      return null;
    } else if (res && res.reason === 'forbidden') {
      state.adminAllAtt = { open: true, ym: targetYm, selected: null, items: [], loading: false, error: '관리자만 볼 수 있어요.', loaded: false, payrollByAccount: {}, byAccount: [] };
    } else {
      state.adminAllAtt = { open: true, ym: targetYm, selected: state.adminAllAtt.selected, items: [], loading: false, error: '출퇴근 기록을 불러오지 못했어요.', loaded: false, payrollByAccount: {}, byAccount: [] };
    }
    renderAdminAllCalendar();
    return state.adminAllAtt;
  }
  function adminMemberCalOf(userId) {
    return (state.adminAttCal && state.adminAttCal[userId]) || null;
  }
  async function loadAdminMemberCalendar(userId, ym) {
    if (!isAdminUser() || !state.session || !userId) return null;
    const sess = state.session;
    const prev = adminMemberCalOf(userId);
    const targetYm = ym || (prev && prev.ym) || attCalNowYm();
    const prevSelected = ((prev && prev.ym === targetYm) ? prev.selected : null) || (targetYm === attCalNowYm() ? kstTodayStr() : null);
    const seq = (adminMemberAttSeq[userId] || 0) + 1;
    adminMemberAttSeq[userId] = seq;
    state.adminAttCal = Object.assign({}, state.adminAttCal, { [userId]: { ym: targetYm, selected: prevSelected, items: [], loading: true, error: '', loaded: false, payroll: (prev && prev.payroll) || null } });
    if (state.adminAttOpen === userId && $('roleOverlay') && !$('roleOverlay').hidden) renderRoleList();
    const range = attCalYmRange(targetYm);
    let res = null;
    try { res = await api.listAttendanceAsAdmin(PREVIEW_MODE ? sess : sess.token, range.from, range.to, userId); }
    catch (e) { res = null; }
    if (seq !== adminMemberAttSeq[userId]) return null;
    if (!state.session || state.session.userId !== sess.userId) return null;
    const cur = adminMemberCalOf(userId) || {};
    let next;
    if (res && res.ok) {
      const by = Array.isArray(res.by_account) ? res.by_account : [];
      next = { ym: targetYm, selected: cur.selected || null, items: Array.isArray(res.items) ? res.items : [], loading: false, error: '', loaded: true, payroll: by.length ? attPayrollNormalize(by[0]) : (cur.payroll || null) };
    } else if (res && res.reason === 'invalid_token') {
      handleExpiredSession();
      return null;
    } else {
      next = { ym: targetYm, selected: cur.selected || null, items: [], loading: false, error: '출퇴근 기록을 불러오지 못했어요.', loaded: false, payroll: cur.payroll || null };
    }
    state.adminAttCal = Object.assign({}, state.adminAttCal, { [userId]: next });
    if (state.adminAttOpen === userId && $('roleOverlay') && !$('roleOverlay').hidden) renderRoleList();
    return next;
  }

  /* ===================== v2.28.0 💰 관리자 시급·급여 설정 UI ===================== */
  function attRoleRowsAll() {
    if (PREVIEW_MODE) return collectRoleRows();
    return collectRoleRowsFromAccounts(state.roleAccounts || []);
  }
  function btalkApiArg() {
    return PREVIEW_MODE ? state.session : (state.session ? state.session.token : null);
  }
  function buildRolePayrollBox(row) {
    const pay = attPayrollNormalize({ hourly_wage: row.hourlyWage, weekly_holiday_pay: row.weeklyHolidayPay, tax_withhold: row.taxWithhold });
    const box = div('role-pay-box');
    box.dataset.payrollBox = row.userId;
    box.append(span('role-pay-title', '💰 시급·급여'));
    const field = document.createElement('label');
    field.className = 'role-pay-field';
    field.append(span('role-pay-label', '시급'));
    const wageInput = document.createElement('input');
    wageInput.type = 'number';
    wageInput.className = 'input role-pay-wage';
    wageInput.min = '0';
    wageInput.max = '1000000';
    wageInput.step = '10';
    wageInput.inputMode = 'numeric';
    wageInput.placeholder = '예: 10030';
    wageInput.value = pay.hourly_wage > 0 ? String(pay.hourly_wage) : '';
    wageInput.dataset.payrollWage = row.userId;
    wageInput.setAttribute('aria-label', `${row.nickname || row.userId} 시급(원)`);
    field.append(wageInput, span('role-pay-unit', '원'));

    const mkCheck = (cls, datasetKey, checked, label) => {
      const lab = document.createElement('label');
      lab.className = 'role-pay-check';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = Boolean(checked);
      cb.dataset[datasetKey] = row.userId;
      cb.setAttribute('aria-label', `${row.nickname || row.userId} ${label}`);
      lab.append(cb, span('', label));
      return lab;
    };
    const weeklyLab = mkCheck('role-pay-check', 'payrollWeekly', pay.weekly_holiday_pay, '주휴수당 적용');
    const taxLab = mkCheck('role-pay-check', 'payrollTax', pay.tax_withhold, '3.3% 원천징수');

    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'btn btn-sm btn-primary role-pay-save';
    saveBtn.textContent = '저장';
    saveBtn.title = '시급·주휴수당·원천징수 설정 저장';
    saveBtn.dataset.roleAction = 'payroll-save';
    saveBtn.dataset.userId = row.userId;

    const slipBtn = document.createElement('button');
    slipBtn.type = 'button';
    slipBtn.className = 'btn btn-sm btn-quiet role-pay-slip';
    slipBtn.textContent = '📄 급여명세서';
    slipBtn.title = '이번 달 급여명세서 미리보기 · PDF 저장';
    slipBtn.dataset.roleAction = 'payslip';
    slipBtn.dataset.userId = row.userId;

    box.append(field, weeklyLab, taxLab, saveBtn, slipBtn);
    return box;
  }
  function applyPayrollLocally(userId, p) {
    const pay = attPayrollNormalize(p);
    if (Array.isArray(state.roleAccounts)) {
      state.roleAccounts = state.roleAccounts.map((a) => normalizeUserId(a.user_id) === userId
        ? Object.assign({}, a, { hourly_wage: pay.hourly_wage, weekly_holiday_pay: pay.weekly_holiday_pay, tax_withhold: pay.tax_withhold })
        : a);
    }
    if (state.adminAttendance && Array.isArray(state.adminAttendance.by_account)) {
      state.adminAttendance = Object.assign({}, state.adminAttendance, {
        by_account: state.adminAttendance.by_account.map((b) => b.account_id === userId ? Object.assign({}, b, pay) : b)
      });
    }
    if (state.adminAllAtt && state.adminAllAtt.payrollByAccount && state.adminAllAtt.payrollByAccount[userId]) {
      state.adminAllAtt = Object.assign({}, state.adminAllAtt, {
        payrollByAccount: Object.assign({}, state.adminAllAtt.payrollByAccount, { [userId]: pay })
      });
    }
    const mc = adminMemberCalOf(userId);
    if (mc) {
      state.adminAttCal = Object.assign({}, state.adminAttCal, { [userId]: Object.assign({}, mc, { payroll: pay }) });
    }
    if (state.session && normalizeUserId(state.session.userId) === userId && state.attendance) {
      state.attendance = Object.assign({}, state.attendance, {
        payroll: pay, hourly_wage: pay.hourly_wage, weekly_holiday_pay: pay.weekly_holiday_pay, tax_withhold: pay.tax_withhold
      });
      renderAttendanceWidgets();
    }
  }
  async function saveAdminPayroll(userId, btn) {
    if (!ensureActiveSession() || !isAdminUser() || !state.session) return;
    const wEl = document.querySelector(`[data-payroll-wage="${userId}"]`);
    const wkEl = document.querySelector(`[data-payroll-weekly="${userId}"]`);
    const txEl = document.querySelector(`[data-payroll-tax="${userId}"]`);
    const raw = wEl ? String(wEl.value || '').replace(/[^0-9]/g, '') : '';
    const wage = raw === '' ? 0 : Number(raw);
    if (!Number.isFinite(wage) || wage < 0 || wage > 1000000) {
      toast('시급은 0 ~ 1,000,000원 사이 숫자로 넣어 주세요.', 'error');
      if (wEl) wEl.focus();
      return;
    }
    const weekly = Boolean(wkEl && wkEl.checked);
    const tax = Boolean(txEl && txEl.checked);
    if (btn) btn.disabled = true;
    try {
      const res = await api.setAccountPayrollAsAdmin(btalkApiArg(), userId, wage, weekly, tax);
      if (res && res.ok) {
        applyPayrollLocally(userId, { hourly_wage: wage, weekly_holiday_pay: weekly, tax_withhold: tax });
        renderRoleList();
        if (state.adminAllAtt && state.adminAllAtt.loaded) renderAdminAllCalendar();
        toast(`@${userId} 시급 설정을 저장했어요${wage > 0 ? ` · ${fmtWon(wage)}` : ''}`);
      } else if (res && res.reason === 'invalid_token') {
        handleExpiredSession();
      } else if (res && res.reason === 'invalid_wage') {
        toast('시급은 0 ~ 1,000,000원 사이로 넣어 주세요.', 'error');
      } else if (res && res.reason === 'db_setup') {
        toast('서버 DB 마이그레이션이 필요해요.', 'error');
      } else {
        toast('시급 설정을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.', 'error');
      }
    } catch (e) {
      toast('시급 설정을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.', 'error');
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  /* 관리자 📅 전체 출퇴근 달력 접힌 상태 한 줄 요약: 총 N명 · 이번 달 N시간 N분 · 예상 급여 X원 */
  function updateAdminAllAttSummary() {
    const el = document.querySelector('.admin-all-att-sub');
    if (!el) return;
    const curYm = attCalNowYm();
    let items = null;
    let by = null;
    if (state.adminAllAtt && state.adminAllAtt.loaded && state.adminAllAtt.ym === curYm) {
      items = state.adminAllAtt.items || [];
      by = state.adminAllAtt.byAccount || state.adminAllAtt.by_account || [];
    } else if (state.adminAttendance) {
      items = state.adminAttendance.items || [];
      by = state.adminAttendance.by_account || [];
    }
    if (!items) return;
    const monthItems = items.filter((it) => String(it && it.work_date || '').startsWith(curYm + '-'));
    const people = new Set(monthItems.map((it) => it.account_id).filter(Boolean));
    const totalMinutes = monthItems.reduce((s, it) => s + Math.max(0, Number(it.minutes) || 0), 0);
    const payMap = payrollMapFromByAccount(by);
    const payAll = calcAttPayrollByAccount(monthItems, payMap, curYm);
    el.textContent = `총 ${people.size}명 · 이번 달 ${fmtAttMinutes(totalMinutes)}${payAll.total > 0 ? ` · 예상 급여 ${fmtWon(payAll.total)}` : ''}`;
  }
  function ensureAdminAllCalendarLoaded() {
    if (!state.session || !isAdminUser()) return;
    const curYm = attCalNowYm();
    const cur = state.adminAllAtt || {};
    if (!cur.ym) {
      state.adminAllAtt = { open: true, ym: curYm, selected: kstTodayStr(), items: [], loading: true, error: '', loaded: false, payrollByAccount: {}, byAccount: [] };
      loadAdminAllCalendar(curYm);
    } else if (!cur.loaded && !cur.loading) {
      loadAdminAllCalendar(cur.ym);
    } else {
      renderAdminAllCalendar();
    }
  }

  /* ===================== v2.28.0 ✏️ 출퇴근 기록 수정 · 추가 · 삭제 (관리자) ===================== */
  function toKstInputValue(value) {
    if (!value) return '';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '';
    const k = new Date(d.getTime() + 9 * 3600 * 1000);
    const p = (n) => String(n).padStart(2, '0');
    return `${k.getUTCFullYear()}-${p(k.getUTCMonth() + 1)}-${p(k.getUTCDate())}T${p(k.getUTCHours())}:${p(k.getUTCMinutes())}`;
  }
  function kstInputToIso(v) {
    const s = String(v || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s)) return null;
    const d = new Date(`${s}:00+09:00`);
    if (Number.isNaN(d.getTime())) return null;
    return d.toISOString();
  }
  function findAttRecord(scope, userId, id) {
    let items = [];
    if (scope === 'adminAll') items = (state.adminAllAtt && state.adminAllAtt.items) || [];
    else if (scope === 'adminMember') items = (adminMemberCalOf(userId) || {}).items || [];
    else items = (state.attCal && state.attCal.items) || [];
    return items.find((it) => String(it.id) === String(id)) || null;
  }
  function payrollMemberOptions() {
    return attRoleRowsAll().filter((r) => r.registered).map((r) => ({ userId: r.userId, nickname: r.nickname || r.userId }));
  }
  function openAttEdit(mode, opts) {
    if (!ensureActiveSession() || !isAdminUser()) return;
    const o = opts || {};
    const rec = o.record || null;
    const fixedUser = (o.scope === 'adminMember' && o.userId) ? o.userId : (rec ? rec.account_id : '');
    const date = o.date || (rec && rec.work_date) || kstTodayStr();
    state.attPayEdit = { mode, scope: o.scope || 'adminAll', userId: o.userId || '', fixedUser: fixedUser || '', date, id: rec ? rec.id : null };
    const title = $('attEditTitle');
    if (title) title.textContent = mode === 'edit' ? '✏️ 출퇴근 기록 수정' : '＋ 출퇴근 기록 추가';
    const selRow = $('attEditMemberRow');
    const sel = $('attEditMember');
    if (sel && selRow) {
      const list = payrollMemberOptions();
      const canChoose = mode === 'add' && o.scope === 'adminAll';
      sel.textContent = '';
      list.forEach((m) => {
        const op = document.createElement('option');
        op.value = m.userId;
        op.textContent = `${m.nickname} (@${m.userId})`;
        sel.append(op);
      });
      if (fixedUser) {
        if (!list.some((m) => m.userId === fixedUser)) {
          const op = document.createElement('option');
          op.value = fixedUser;
          op.textContent = fixedUser;
          sel.append(op);
        }
        sel.value = fixedUser;
      } else if (canChoose && list.length) {
        sel.value = (list.find((m) => !isOwnerId(m.userId)) || list[0]).userId;
      }
      sel.disabled = !canChoose;
      selRow.hidden = !canChoose;
    }
    const cin = $('attEditClockIn');
    const cout = $('attEditClockOut');
    const memo = $('attEditMemo');
    const reason = $('attEditReason');
    if (cin) cin.value = rec ? toKstInputValue(rec.clock_in) : `${date}T09:00`;
    if (cout) cout.value = rec ? toKstInputValue(rec.clock_out) : '';
    if (memo) memo.value = rec ? (rec.memo || '') : '';
    if (reason) reason.value = rec ? (rec.edit_reason || '') : '';
    const err = $('attEditError');
    if (err) err.textContent = '';
    openOverlay($('attEditOverlay'));
    setTimeout(() => { if (cin && $('attEditOverlay') && !$('attEditOverlay').hidden) cin.focus({ preventScroll: true }); }, 140);
  }
  function closeAttEdit() {
    state.attPayEdit = null;
    const ov = $('attEditOverlay');
    if (ov) closeOverlay(ov);
  }
  async function handleAttEditSubmit(event) {
    if (event) event.preventDefault();
    const ctx = state.attPayEdit;
    if (!ctx) return;
    const err = $('attEditError');
    const setErr = (msg) => { if (err) err.textContent = msg; };
    setErr('');
    const cinVal = $('attEditClockIn') ? $('attEditClockIn').value : '';
    const coutVal = $('attEditClockOut') ? $('attEditClockOut').value : '';
    const cinIso = kstInputToIso(cinVal);
    const coutIso = coutVal ? kstInputToIso(coutVal) : null;
    if (!cinIso) { setErr('출근 시각을 넣어 주세요.'); return; }
    if (coutVal && !coutIso) { setErr('퇴근 시각을 확인해 주세요.'); return; }
    if (coutIso && new Date(coutIso).getTime() < new Date(cinIso).getTime()) { setErr('퇴근 시각은 출근 시각보다 빠를 수 없어요.'); return; }
    const memoVal = $('attEditMemo') ? $('attEditMemo').value.trim() : '';
    const reasonVal = $('attEditReason') ? $('attEditReason').value.trim() : '';
    let accountId = ctx.fixedUser;
    if (ctx.mode === 'add' && ctx.scope === 'adminAll') accountId = $('attEditMember') ? $('attEditMember').value : '';
    if (!accountId) { setErr('회원을 골라 주세요.'); return; }
    const workDate = cinVal.slice(0, 10);
    const saveBtn = $('attEditSave');
    if (saveBtn) saveBtn.disabled = true;
    try {
      let res;
      if (ctx.mode === 'edit') res = await api.updateAttendanceAsAdmin(btalkApiArg(), ctx.id, cinIso, coutIso, memoVal, reasonVal);
      else res = await api.createAttendanceAsAdmin(btalkApiArg(), accountId, workDate, cinIso, coutIso, memoVal, reasonVal);
      if (res && res.ok) {
        const scope = ctx.scope;
        const uid = ctx.userId;
        closeAttEdit();
        toast(ctx.mode === 'edit' ? '출퇴근 기록을 수정했어요' : '출퇴근 기록을 추가했어요');
        await refreshAfterAttEdit(scope, uid);
      } else if (res && res.reason === 'invalid_token') {
        handleExpiredSession();
      } else if (res && res.reason === 'invalid_time') {
        setErr('퇴근 시각은 출근 시각보다 빠를 수 없어요.');
      } else if (res && res.reason === 'not_found') {
        setErr('기록이나 회원을 찾을 수 없어요.');
      } else if (res && res.reason === 'forbidden') {
        setErr('관리자만 수정할 수 있어요.');
      } else if (res && res.reason === 'db_setup') {
        setErr('서버 DB 마이그레이션이 필요해요.');
      } else {
        setErr('저장하지 못했어요. 잠시 후 다시 시도해 주세요.');
      }
    } catch (e) {
      setErr('저장하지 못했어요. 잠시 후 다시 시도해 주세요.');
    } finally {
      if (saveBtn) saveBtn.disabled = false;
    }
  }
  async function refreshAfterAttEdit(scope, userId) {
    if (!isAdminUser() || !state.session) return;
    state.adminAttendancePromise = null;
    await loadAdminAttendance();
    if (scope === 'adminAll') {
      const ym = (state.adminAllAtt && state.adminAllAtt.ym) || attCalNowYm();
      await loadAdminAllCalendar(ym);
    } else if (scope === 'adminMember' && userId) {
      const cur = adminMemberCalOf(userId) || {};
      await loadAdminMemberCalendar(userId, cur.ym || attCalNowYm());
    } else {
      if (state.adminAllAtt && state.adminAllAtt.loaded) renderAdminAllCalendar();
      renderRoleList();
    }
    if ($('roleOverlay') && !$('roleOverlay').hidden && state.roleTab === 'members') renderRoleList();
  }
  function requestDeleteAttendance(scope, userId, rec) {
    if (!isAdminUser() || !rec) return;
    const who = rec.nickname || rec.account_id || '회원';
    openConfirm({
      title: `${who} · ${attCalMonthDayText(String(rec.work_date || '').slice(0, 10))} 출퇴근 기록을 삭제할까요?`,
      desc: '삭제하면 되돌릴 수 없어요.',
      okText: '삭제하기',
      onOk: async () => {
        try {
          const res = await api.deleteAttendanceAsAdmin(btalkApiArg(), rec.id);
          if (res && res.ok) {
            toast('출퇴근 기록을 삭제했어요');
            await refreshAfterAttEdit(scope, userId);
          } else if (res && res.reason === 'invalid_token') {
            handleExpiredSession();
          } else if (res && res.reason === 'not_found') {
            toast('이미 삭제된 기록이에요', 'error');
            await refreshAfterAttEdit(scope, userId);
          } else if (res && res.reason === 'db_setup') {
            toast('서버 DB 마이그레이션이 필요해요.', 'error');
          } else {
            toast('삭제하지 못했어요. 잠시 후 다시 시도해 주세요.', 'error');
          }
        } catch (e) {
          toast('삭제하지 못했어요. 잠시 후 다시 시도해 주세요.', 'error');
        }
      }
    });
  }

  /* ===================== v2.28.0 📥 출퇴근 CSV 다운로드 (UTF-8 BOM · 엑셀 한글) ===================== */
  function csvEscapeCell(v) {
    const s = String(v == null ? '' : v);
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }
  function buildAttCsvText(ym, items, payrollMap) {
    const monthItems = (Array.isArray(items) ? items : []).filter((it) => it && String(it.work_date || '').startsWith(ym + '-'));
    const payAll = calcAttPayrollByAccount(monthItems, payrollMap || {}, ym);
    const sorted = monthItems.slice().sort((a, b) => String(a.work_date).localeCompare(String(b.work_date))
      || String(a.clock_in || '').localeCompare(String(b.clock_in || ''))
      || String(a.nickname || '').localeCompare(String(b.nickname || '')));
    const header = ['날짜', '이름', '출근', '퇴근', '근무(분)', '근무시간', '시급', '기본급', '주휴수당', '합계', '메모', '수정사유'];
    const lines = [header.join(',')];
    sorted.forEach((it) => {
      const acc = payAll.accounts[it.account_id || 'self'] || null;
      const detail = acc ? (acc.byId[it.id] || { pay: 0, holidayPay: 0 }) : { pay: 0, holidayPay: 0 };
      const wage = acc ? acc.payroll.hourly_wage : 0;
      const mins = Math.max(0, Math.round(Number(it.minutes) || 0));
      const row = [
        String(it.work_date || '').slice(0, 10),
        it.nickname || it.account_id || '',
        fmtAttClock(it.clock_in),
        (it.working || !it.clock_out) ? '근무 중' : fmtAttClock(it.clock_out),
        mins,
        fmtAttMinutes(mins),
        wage > 0 ? wage : '',
        detail.pay,
        detail.holidayPay,
        detail.pay + detail.holidayPay,
        it.memo || '',
        it.edit_reason || ''
      ].map(csvEscapeCell);
      lines.push(row.join(','));
    });
    return { text: '\uFEFF' + lines.join('\r\n') + '\r\n', count: sorted.length };
  }
  function downloadAttCsv() {
    const cal = state.adminAllAtt || {};
    const ym = cal.ym || attCalNowYm();
    const items = Array.isArray(cal.items) ? cal.items : [];
    const out = buildAttCsvText(ym, items, cal.payrollByAccount || {});
    const blob = new Blob([out.text], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `출퇴근_급여_${ym}.csv`;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => { try { URL.revokeObjectURL(url); } catch (e) { /* 무시 */ } }, 1500);
    toast(`📥 CSV 다운로드 완료 · ${out.count}건`);
  }

  /* ===================== v2.28.0 📄 급여명세서 (A4 한 장 미리보기 · 인쇄/PDF) ===================== */
  function psTable(headers, rows, cls) {
    const table = document.createElement('table');
    table.className = 'ps-table ' + (cls || '');
    const thead = document.createElement('thead');
    const trh = document.createElement('tr');
    headers.forEach((h) => { const th = document.createElement('th'); th.textContent = h; trh.append(th); });
    thead.append(trh);
    table.append(thead);
    const tbody = document.createElement('tbody');
    rows.forEach((cells) => {
      const tr = document.createElement('tr');
      cells.forEach((c) => { const td = document.createElement('td'); td.textContent = String(c == null ? '' : c); tr.append(td); });
      tbody.append(tr);
    });
    table.append(tbody);
    return table;
  }
  function renderPayslip(info) {
    const host = $('payslipSheet');
    if (!host) return;
    host.textContent = '';
    const pay = info.pay;
    const pr = info.payroll;
    const ymLabel = attCalYmLabel(info.ym);

    const head = div('ps-head');
    const hLeft = div('ps-brand');
    hLeft.append(div('ps-title', '급여명세서'), div('ps-brand-sub', '김경영 요리연구소 · 사장님 톡'));
    const hRight = div('ps-meta');
    const metaLine = (k, v) => {
      const p = div('ps-meta-line');
      p.append(span('ps-meta-k', k), span('ps-meta-v', v));
      return p;
    };
    hRight.append(metaLine('지급월', ymLabel), metaLine('성명', `${info.nickname} (@${info.accountId})`));
    head.append(hLeft, hRight);
    host.append(head);

    const grid = div('ps-grid');
    const cell = (k, v) => {
      const c = div('ps-cell');
      c.append(span('ps-k', k), span('ps-v', v));
      return c;
    };
    grid.append(
      cell('시급', pr.hourly_wage > 0 ? fmtWon(pr.hourly_wage) : '미설정'),
      cell('주휴수당', pr.weekly_holiday_pay ? '적용' : '미적용'),
      cell('3.3% 원천징수', pr.tax_withhold ? '적용' : '미적용'),
      cell('근무일수', `${pay.days}일`),
      cell('총 근무시간', `${fmtAttMinutes(pay.totalMinutes)} (총 ${pay.totalMinutes}분)`),
      cell('근무기록', `${pay.recordCount}건`)
    );
    host.append(grid);

    const amt = document.createElement('table');
    amt.className = 'ps-table ps-amount';
    const ab = document.createElement('tbody');
    const addAmt = (label, value, cls) => {
      const tr = document.createElement('tr');
      if (cls) tr.className = cls;
      const th = document.createElement('th');
      th.textContent = label;
      const td = document.createElement('td');
      td.textContent = value;
      tr.append(th, td);
      ab.append(tr);
    };
    addAmt('기본급', fmtWon(pay.basePay));
    addAmt('주휴수당', fmtWon(pay.holidayPay));
    addAmt('지급 합계', fmtWon(pay.total), 'is-total');
    if (pr.tax_withhold) addAmt('공제 (3.3% 사업소득)', `-${fmtWon(pay.withholding)}`);
    else addAmt('공제', '없음 (3.3% 원천징수 미적용)');
    addAmt('실수령 예상액', fmtWon(pay.net), 'is-net');
    amt.append(ab);
    host.append(amt);

    host.append(div('ps-sec-title', '주별 내역 (월~일)'));
    const weekRows = pay.weeks.length
      ? pay.weeks.map((w) => [w.label, w.rangeLabel, fmtAttMinutes(w.minutes), w.qualified ? `${Number(w.holidayHours.toFixed(1))}시간` : '—', w.qualified ? fmtWon(w.holidayPay) : '0원 (주 15시간 미만)'])
      : [['—', '이 달 근무 기록 없음', '—', '—', '—']];
    host.append(psTable(['주차', '기간', '근무시간', '주휴시간', '주휴수당'], weekRows, 'ps-weeks'));

    host.append(div('ps-sec-title', '일자별 상세'));
    const dailyItems = (Array.isArray(info.items) ? info.items : []).slice()
      .sort((a, b) => String(a.work_date).localeCompare(String(b.work_date)) || String(a.clock_in || '').localeCompare(String(b.clock_in || '')));
    const dailyRows = dailyItems.length ? dailyItems.map((it) => {
      const d = pay.byId[it.id] || { pay: 0, holidayPay: 0 };
      return [
        String(it.work_date || '').slice(0, 10),
        fmtAttClock(it.clock_in),
        (it.working || !it.clock_out) ? '근무 중' : fmtAttClock(it.clock_out),
        fmtAttMinutes(it.minutes),
        pr.hourly_wage > 0 ? fmtWon(pr.hourly_wage) : '—',
        fmtWon(d.pay),
        d.holidayPay > 0 ? fmtWon(d.holidayPay) : '—',
        fmtWon(d.pay + d.holidayPay),
        it.memo || ''
      ];
    }) : [['—', '—', '—', '—', '—', '—', '—', '—', '이 달 근무 기록 없음']];
    host.append(psTable(['날짜', '출근', '퇴근', '근무', '시급', '기본급', '주휴수당', '합계', '메모'], dailyRows, 'ps-daily'));

    host.append(div('ps-note', '* 기본급 = 근무 분 ÷ 60 × 시급 (원 단위 반올림). 주휴수당은 월~일 주 단위로 주 15시간 이상 근무 시 min(주간시간, 40) ÷ 40 × 8시간 × 시급이며, 월 경계에 걸친 주는 이 달에 포함된 기록만 합산합니다. * 3.3% 공제는 사업소득 원천징수 미리보기 예상액입니다.'));
  }
  function openPayslipFor(info) {
    if (!info) return;
    const ym = info.ym || attCalNowYm();
    const items = (Array.isArray(info.items) ? info.items : []).filter((it) => it && String(it.work_date || '').startsWith(ym + '-'));
    const payroll = attPayrollNormalize(info.payroll);
    const pay = calcAttPayrollOne(items, payroll);
    state.payslip = { accountId: info.accountId, nickname: info.nickname, ym, payroll, pay };
    renderPayslip({ accountId: info.accountId, nickname: info.nickname, ym, payroll, pay, items });
    openOverlay($('payslipOverlay'));
  }
  function openAdminPayslip(userId) {
    if (!isAdminUser()) return;
    const row = attRoleRowsAll().find((r) => r.userId === userId);
    if (!row) return;
    const att = adminAttSummaryFor(userId);
    const payroll = attPayrollNormalize({
      hourly_wage: row.hourlyWage || (att && att.hourly_wage) || 0,
      weekly_holiday_pay: row.weeklyHolidayPay != null ? row.weeklyHolidayPay : (att && att.weekly_holiday_pay),
      tax_withhold: row.taxWithhold != null ? row.taxWithhold : (att && att.tax_withhold)
    });
    const ym = attCalNowYm();
    const items = adminAttItemsFor(userId).filter((it) => String(it.work_date || '').startsWith(ym + '-'));
    openPayslipFor({ accountId: userId, nickname: row.nickname || userId, ym, items, payroll });
  }
  function openSelfPayslip() {
    const s = state.session;
    if (!s) return;
    const att = state.attendance || {};
    const payroll = attPayrollNormalize(att.payroll || att);
    if (payroll.hourly_wage <= 0) {
      toast('시급이 설정되어 있지 않아요.', 'error');
      return;
    }
    const ym = attCalNowYm();
    const items = (att.items || []).filter((it) => String(it.work_date || '').startsWith(ym + '-'));
    openPayslipFor({ accountId: normalizeUserId(s.userId), nickname: s.nickname || s.userId, ym, items, payroll });
  }
  function renderProfileAttPay() {
    const el = $('profileAttPay');
    const btn = $('profilePayslipBtn');
    const att = state.attendance;
    const payroll = attPayrollNormalize(att && (att.payroll || att));
    const has = payroll.hourly_wage > 0 && Boolean(att);
    let text = '';
    if (has) {
      const ym = attCalNowYm();
      const items = (att.items || []).filter((it) => String(it.work_date || '').startsWith(ym + '-'));
      const pay = calcAttPayrollOne(items, payroll);
      text = `💰 이번 달 예상 급여 ${fmtWon(pay.total)}${pay.holidayPay > 0 ? ` (기본 ${fmtWon(pay.basePay)} + 주휴 ${fmtWon(pay.holidayPay)})` : ''}${pay.withholding > 0 ? ` · 3.3% 공제 후 ${fmtWon(pay.net)}` : ''}`;
    }
    if (el) {
      el.hidden = !has;
      el.textContent = text;
    }
    if (btn) btn.hidden = !has;
  }

  function isAttendanceHomeOn() {
    if (!state.session || currentRole() === 'guest') return false;
    if (state.category === '전체') return !state.navGroup && !state.authorFilter;
    // 일반·VIP 회원은 첫 화면(자료실 · 원가율 계산)에서도 출퇴근 카드를 볼 수 있어요
    return state.category === defaultCategoryForRole(currentRole()) && !state.authorFilter;
  }
  function renderAttendanceWidgets() {
    const att = state.attendance;
    const working = Boolean(att && att.today && att.today.working);
    const todayText = attTodaySummaryText(att);
    const monthText = attMonthText(att);
    const label = working ? '🌙 퇴근' : '⏱️ 출근';
    const card = $('homeAttendanceCard');
    if (card) {
      card.hidden = !isAttendanceHomeOn();
      const st = $('homeAttStatus'); if (st) st.textContent = todayText;
      const mo = $('homeAttMonth'); if (mo) mo.textContent = monthText;
      const btn = $('homeAttToggleBtn');
      if (btn) { btn.textContent = label; btn.classList.toggle('is-working', working); btn.disabled = Boolean(state.attendanceBusy); }
    }
    const badge = $('profileAttBadge');
    if (badge) {
      badge.textContent = working ? '근무 중' : (att && att.today && att.today.clock_in ? '퇴근 완료' : '출근 전');
      badge.className = 'acct-status-badge' + (working ? ' is-on' : ((att && att.today && att.today.clock_in) ? '' : ' is-off'));
    }
    const pToday = $('profileAttToday'); if (pToday) pToday.textContent = todayText;
    const pMonth = $('profileAttMonth'); if (pMonth) pMonth.textContent = monthText;
    const pBtn = $('profileAttToggleBtn');
    if (pBtn) { pBtn.textContent = label; pBtn.classList.toggle('is-working', working); pBtn.disabled = Boolean(state.attendanceBusy); }
    // v2.27.0 📅 출퇴근 달력 (프로필 기본 · 홈 📅 달력 토글)
    renderAttCalendars();
    // v2.28.0 💰 본인 이번 달 예상 급여 · 급여명세서 버튼
    renderProfileAttPay();
  }
  function renderHomeAttendance() {
    const card = $('homeAttendanceCard');
    if (!card) return;
    card.hidden = !isAttendanceHomeOn();
    if (card.hidden) return;
    renderAttendanceWidgets();
  }
  let attendanceRequestSeq = 0;
  async function loadMyAttendance() {
    if (!state.session) { state.attendance = null; renderAttendanceWidgets(); return null; }
    const sess = state.session;
    const seq = ++attendanceRequestSeq;
    let res = null;
    try { res = await api.listMyAttendance(PREVIEW_MODE ? sess : sess.token); }
    catch (e) { res = null; }
    if (seq !== attendanceRequestSeq) return null;
    if (!state.session || state.session.userId !== sess.userId) return null;
    if (res && res.ok) {
      const items = Array.isArray(res.items) ? res.items : [];
      const payNow = attPayrollNormalize(res.payroll || res);
      state.attendance = { today: res.today || null, month: res.month || null, items, from: res.from, to: res.to, payroll: payNow, hourly_wage: payNow.hourly_wage, weekly_holiday_pay: payNow.weekly_holiday_pay, tax_withhold: payNow.tax_withhold };
      // v2.27.0 📅 달력도 이번 달 목록으로 맞춰 둡니다 (다른 달을 보고 있으면 유지)
      const curYm = attCalNowYm();
      const curCal = state.attCal || {};
      if ((!curCal.ym || curCal.ym === curYm) && !curCal.loading) {
        const sel = (curCal.ym === curYm && curCal.selected) ? curCal.selected : kstTodayStr();
        state.attCal = { ym: curYm, selected: sel, items, loading: false, error: '', loaded: true };
      }
    } else {
      state.attendance = null;
    }
    renderAttendanceWidgets();
    return state.attendance;
  }
  async function toggleAttendance(btn) {
    if (!ensureActiveSession()) return;
    if (!state.session) { requireLogin(() => toggleAttendance()); return; }
    if (state.attendanceBusy) return;
    const sess = state.session;
    const profileOpen = $('accountOverlay') && !$('accountOverlay').hidden;
    const memoEl = profileOpen ? $('profileAttMemo') : $('homeAttMemo');
    const memo = memoEl ? memoEl.value.trim() : '';
    state.attendanceBusy = true;
    renderAttendanceWidgets();
    if (btn) btn.disabled = true;
    try {
      const res = await api.attendanceToggle(PREVIEW_MODE ? sess : sess.token, memo);
      if (res && res.ok) {
        const prevItems = (state.attendance && state.attendance.items) || [];
        const rec = res.record;
        const items = [rec].concat(prevItems.filter((it) => it.id !== rec.id));
        const payNow = attPayrollNormalize(res.payroll || res);
        state.attendance = { today: res.today || null, month: res.month || null, items, payroll: payNow, hourly_wage: payNow.hourly_wage, weekly_holiday_pay: payNow.weekly_holiday_pay, tax_withhold: payNow.tax_withhold };
        // v2.27.0 📅 달력에 방금 기록을 바로 반영
        const recYm = String((rec && rec.work_date) || '').slice(0, 7);
        const curCal = state.attCal || {};
        if (recYm && (!curCal.ym || curCal.ym === recYm)) {
          const calItems = [rec].concat((curCal.items || []).filter((it) => it.id !== rec.id));
          const keepSel = curCal.selected || (rec && rec.work_date) || kstTodayStr();
          state.attCal = { ym: recYm, selected: keepSel, items: calItems, loading: false, error: '', loaded: true };
        }
        if (memoEl) memoEl.value = '';
        if (res.action === 'out') {
          const mins = res.today ? res.today.minutes : 0;
          toast(`퇴근 기록 완료 · ${fmtAttClock(rec.clock_out)} (오늘 ${fmtAttMinutes(mins)})`);
        } else {
          toast(`출근 기록 완료 · ${fmtAttClock(rec.clock_in)}`);
        }
      } else if (res && res.reason === 'invalid_token') {
        handleExpiredSession();
        return;
      } else if (res && res.reason === 'db_setup') {
        toast('출퇴근 기능을 쓰려면 서버 DB 마이그레이션이 필요해요.', 'error');
      } else {
        toast('출퇴근 기록을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.', 'error');
      }
    } catch (err) {
      console.warn('[사장님 톡] 출퇴근 기록 실패', err);
      toast('출퇴근 기록을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.', 'error');
    } finally {
      state.attendanceBusy = false;
      renderAttendanceWidgets();
    }
  }

  /* ===================== v2.24.0 🛡️ 로그인 기기 목록 · 강제 로그아웃 ===================== */
  function deviceInfoFromUA(ua) {
    const s = String(ua || '');
    if (!s) return { icon: '💻', label: '알 수 없는 기기' };
    const ios = /iPhone/i.test(s) ? 'iPhone' : /iPad/i.test(s) ? 'iPad' : /iPod/i.test(s) ? 'iPod' : '';
    const android = /Android/i.test(s);
    const windows = /Windows/i.test(s);
    const mac = /Macintosh|Mac OS X/i.test(s) && !ios;
    const samsung = /SM-[A-Z0-9]+/i.exec(s);
    let osLabel = '';
    if (ios) osLabel = ios;
    else if (android) osLabel = samsung ? `Galaxy ${samsung[0].toUpperCase()}` : 'Android';
    else if (windows) osLabel = 'Windows PC';
    else if (mac) osLabel = 'Mac';
    else if (/Linux/i.test(s)) osLabel = 'Linux';
    let br = '';
    if (/Edg\//i.test(s)) br = 'Edge';
    else if (/Whale/i.test(s)) br = 'Whale';
    else if (/KAKAOTALK/i.test(s)) br = '카카오톡';
    else if (/NAVER/i.test(s)) br = '네이버';
    else if (/Chrome\//i.test(s) && !/Chromium/i.test(s)) br = 'Chrome';
    else if (/Firefox\//i.test(s)) br = 'Firefox';
    else if (/Safari\//i.test(s)) br = 'Safari';
    const mobile = /Mobile/i.test(s) || Boolean(ios) || android;
    const icon = (ios || android) ? '📱' : ((mac || windows) ? '💻' : '🖥️');
    const label = [osLabel || (mobile ? '모바일' : 'PC'), br].filter(Boolean).join(' · ');
    return { icon, label: label || '알 수 없는 기기' };
  }
  function sessionRelativeText(iso) {
    if (!iso) return '';
    const t = new Date(iso).getTime();
    if (Number.isNaN(t)) return '';
    const diff = Date.now() - t;
    if (diff < 0) return formatKstDateTime(iso);
    const min = Math.floor(diff / 60000);
    if (min < 1) return '방금 전';
    if (min < 60) return `${min}분 전`;
    const h = Math.floor(min / 60);
    if (h < 24) return `${h}시간 전`;
    return formatKstDateTime(iso);
  }
  function renderMySessions() {
    const list = $('mySessionsList');
    if (!list) return;
    const countEl = $('mySessionsCount');
    const data = state.mySessions;
    list.textContent = '';
    if (countEl) countEl.textContent = Array.isArray(data && data.sessions) ? `${data.sessions.length}대` : '—';
    if (state.mySessionsLoading && !data) {
      list.append(div('session-empty', '로그인한 기기를 불러오는 중…'));
      return;
    }
    if (state.mySessionsError) {
      list.append(div('session-empty', state.mySessionsError));
      return;
    }
    const sessions = (data && Array.isArray(data.sessions)) ? data.sessions : [];
    if (!sessions.length) {
      list.append(div('session-empty', '표시할 기기가 없어요.'));
      return;
    }
    sessions.forEach((ss) => {
      const info = deviceInfoFromUA(ss.user_agent);
      const li = document.createElement('li');
      li.className = 'session-item' + (ss.is_current ? ' is-current' : '');
      li.dataset.sessionId = ss.session_id || '';
      const main = div('session-main');
      const dev = div('session-device');
      dev.append(span('session-ic', info.icon), span('session-name', info.label));
      if (ss.is_current) dev.append(span('session-now', '현재 기기'));
      const meta = div('session-meta', `로그인 ${formatKstDateTime(ss.created_at)} · 마지막 사용 ${sessionRelativeText(ss.last_seen_at)} · 만료 ${formatKstDateTime(ss.expires_at)}`);
      main.append(dev, meta);
      const act = div('session-act');
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn btn-sm ' + (ss.is_current ? 'btn-quiet' : 'btn-danger-outline');
      if (ss.is_current) {
        b.textContent = '이 기기 로그아웃';
        b.dataset.sessionAction = 'logout-current';
      } else {
        b.textContent = '로그아웃';
        b.dataset.sessionAction = 'revoke';
        b.dataset.sessionId = ss.session_id || '';
        b.dataset.device = info.label;
      }
      act.append(b);
      li.append(main, act);
      list.append(li);
    });
  }
  async function loadMySessions() {
    if (!state.session) return null;
    const sess = state.session;
    state.mySessionsLoading = true;
    state.mySessionsError = '';
    renderMySessions();
    try {
      const res = await api.listMySessions(PREVIEW_MODE ? sess : sess.token);
      if (!state.session || state.session.userId !== sess.userId) return null;
      if (res && res.ok) {
        state.mySessions = res;
      } else {
        state.mySessions = null;
        if (!(res && res.reason === 'invalid_token')) state.mySessionsError = '기기 목록을 불러오지 못했어요.';
      }
    } catch (e) {
      state.mySessions = null;
      state.mySessionsError = '기기 목록을 불러오지 못했어요.';
    } finally {
      state.mySessionsLoading = false;
      renderMySessions();
    }
    return state.mySessions;
  }
  async function revokeMySession(sessionId, deviceLabel) {
    if (!state.session || !sessionId) return;
    const sess = state.session;
    try {
      const res = await api.revokeSession(PREVIEW_MODE ? sess : sess.token, sessionId);
      if (res && res.ok) {
        toast(`${deviceLabel || '기기'}를 로그아웃했어요`);
        await loadMySessions();
      } else if (res && res.reason === 'cannot_revoke_current') {
        toast('현재 기기는 여기서 로그아웃할 수 없어요', 'error');
      } else if (res && res.reason === 'invalid_token') {
        handleExpiredSession();
      } else {
        toast('기기를 로그아웃하지 못했어요. 잠시 후 다시 시도해 주세요.', 'error');
        await loadMySessions();
      }
    } catch (e) {
      toast('기기를 로그아웃하지 못했어요. 잠시 후 다시 시도해 주세요.', 'error');
    }
  }
  function revokeOtherSessions() {
    if (!ensureActiveSession() || !state.session) return;
    const sessions = (state.mySessions && state.mySessions.sessions) || [];
    const others = sessions.filter((x) => !x.is_current).length;
    openConfirm({
      title: others ? `다른 기기 ${others}대를 모두 로그아웃할까요?` : '다른 기기 모두 로그아웃할까요?',
      desc: '이 기기는 그대로 유지되고, 다른 기기에서는 다시 로그인해야 해요.',
      okText: '모두 로그아웃',
      onOk: async () => {
        const sess = state.session;
        try {
          const res = await api.revokeOtherSessions(PREVIEW_MODE ? sess : sess.token);
          if (res && res.ok) {
            toast(res.revoked ? `다른 기기 ${res.revoked}대를 로그아웃했어요` : '로그아웃할 다른 기기가 없어요');
            await loadMySessions();
          } else if (res && res.reason === 'invalid_token') {
            handleExpiredSession();
          } else {
            toast('다른 기기를 로그아웃하지 못했어요. 잠시 후 다시 시도해 주세요.', 'error');
          }
        } catch (e) {
          toast('다른 기기를 로그아웃하지 못했어요. 잠시 후 다시 시도해 주세요.', 'error');
        }
      }
    });
  }

  /* ===================== v2.24.0 👤 회원 관리자 메모 · ⏱️ 출퇴근 요약 · 🛡️ 세션 강제 종료 ===================== */
  function adminAttSummaryFor(userId) {
    const by = (state.adminAttendance && Array.isArray(state.adminAttendance.by_account)) ? state.adminAttendance.by_account : [];
    return by.find((x) => x.account_id === userId) || null;
  }
  function adminAttItemsFor(userId) {
    const items = (state.adminAttendance && Array.isArray(state.adminAttendance.items)) ? state.adminAttendance.items : [];
    return items.filter((x) => x.account_id === userId);
  }
  function loadAdminAttendance() {
    if (!isAdminUser() || !state.session) return Promise.resolve(state.adminAttendance);
    if (state.adminAttendancePromise) return state.adminAttendancePromise;
    state.adminAttendanceLoading = true;
    const sess = state.session;
    const p = (async () => {
      try {
        const res = await api.listAttendanceAsAdmin(PREVIEW_MODE ? sess : sess.token);
        if (state.session && state.session.userId === sess.userId) {
          if (res && res.ok) {
            state.adminAttendance = { from: res.from, to: res.to, items: res.items || [], by_account: res.by_account || [] };
            state.adminAttendanceError = '';
          } else if (!(res && res.reason === 'invalid_token')) {
            state.adminAttendanceError = '출퇴근 기록을 불러오지 못했어요.';
          }
        }
      } catch (e) {
        state.adminAttendanceError = '출퇴근 기록을 불러오지 못했어요.';
      } finally {
        state.adminAttendanceLoading = false;
        state.adminAttendancePromise = null;
      }
      return state.adminAttendance;
    })();
    state.adminAttendancePromise = p;
    return p;
  }
  async function saveAdminNote(userId) {
    if (!ensureActiveSession() || !isAdminUser() || !state.session) return;
    const aliasEl = document.querySelector(`[data-admin-note-alias="${userId}"]`);
    const noteEl = document.querySelector(`[data-admin-note-text="${userId}"]`);
    const alias = aliasEl ? aliasEl.value.trim() : '';
    const note = noteEl ? noteEl.value.trim() : '';
    const sess = state.session;
    try {
      const res = await api.setAccountAdminNoteAsAdmin(PREVIEW_MODE ? sess : sess.token, userId, note, alias);
      if (res && res.ok) {
        if (Array.isArray(state.roleAccounts)) {
          state.roleAccounts = state.roleAccounts.map((a) => normalizeUserId(a.user_id) === userId
            ? Object.assign({}, a, { admin_note: res.admin_note || '', admin_alias: res.admin_alias || '' })
            : a);
        }
        state.adminNoteEditing = null;
        renderRoleList();
        toast(`@${userId} 메모를 저장했어요`);
      } else if (res && res.reason === 'invalid_token') {
        handleExpiredSession();
      } else {
        toast('메모를 저장하지 못했어요. 잠시 후 다시 시도해 주세요.', 'error');
      }
    } catch (e) {
      toast('메모를 저장하지 못했어요. 잠시 후 다시 시도해 주세요.', 'error');
    }
  }
  async function loadAdminSessions(userId) {
    if (!isAdminUser() || !state.session) return;
    const sess = state.session;
    const cur = state.adminSessions[userId] || {};
    state.adminSessions = Object.assign({}, state.adminSessions, { [userId]: { loading: true, items: cur.items || [], error: '' } });
    renderRoleList();
    let next;
    try {
      const res = await api.listAccountSessionsAsAdmin(PREVIEW_MODE ? sess : sess.token, userId);
      if (!state.session || state.session.userId !== sess.userId) return;
      if (res && res.ok) next = { loading: false, items: res.sessions || [], error: '' };
      else next = { loading: false, items: [], error: (res && res.reason === 'forbidden') ? '관리자만 볼 수 있어요.' : '기기 목록을 불러오지 못했어요.' };
    } catch (e) {
      next = { loading: false, items: [], error: '기기 목록을 불러오지 못했어요.' };
    }
    state.adminSessions = Object.assign({}, state.adminSessions, { [userId]: next });
    renderRoleList();
  }
  async function revokeAdminSession(userId, sessionId, deviceLabel) {
    if (!state.session || !isAdminUser() || !sessionId) return;
    const sess = state.session;
    try {
      const res = await api.revokeAccountSessionAsAdmin(PREVIEW_MODE ? sess : sess.token, userId, sessionId);
      if (res && res.ok) {
        toast(`@${userId} · ${deviceLabel || '기기'} 로그인을 강제 종료했어요`);
        await loadAdminSessions(userId);
      } else if (res && res.reason === 'cannot_revoke_current') {
        toast('현재 기기 세션은 여기서 종료할 수 없어요', 'error');
      } else if (res && res.reason === 'invalid_token') {
        handleExpiredSession();
      } else {
        toast('기기 세션을 강제 종료하지 못했어요. 잠시 후 다시 시도해 주세요.', 'error');
      }
    } catch (e) {
      toast('기기 세션을 강제 종료하지 못했어요. 잠시 후 다시 시도해 주세요.', 'error');
    }
  }
  function requestRevokeAllAdminSessions(userId, nickname) {
    if (!isAdminUser()) return;
    const label = nickname && nickname !== userId ? `${nickname} (@${userId})` : `@${userId}`;
    openConfirm({
      title: `${label} 회원의 모든 기기를 강제 로그아웃할까요?`,
      desc: '그 회원은 모든 기기에서 즉시 로그아웃되고 다시 로그인해야 해요.',
      okText: '모두 강제 로그아웃',
      onOk: async () => {
        const sess = state.session;
        try {
          const res = await api.revokeAllAccountSessionsAsAdmin(PREVIEW_MODE ? sess : sess.token, userId);
          if (res && res.ok) {
            toast(`${label} 회원의 기기 ${res.revoked || 0}대를 강제 로그아웃했어요`);
            await loadAdminSessions(userId);
          } else if (res && res.reason === 'owner_locked') {
            toast('최고 관리자 세션은 강제 종료할 수 없어요', 'error');
          } else if (res && res.reason === 'cannot_revoke_self') {
            toast('본인 세션은 프로필의 기기 목록에서 로그아웃해 주세요', 'error');
          } else if (res && res.reason === 'invalid_token') {
            handleExpiredSession();
          } else {
            toast('강제 로그아웃하지 못했어요. 잠시 후 다시 시도해 주세요.', 'error');
          }
        } catch (e) {
          toast('강제 로그아웃하지 못했어요. 잠시 후 다시 시도해 주세요.', 'error');
        }
      }
    });
  }
  function buildRoleAdminRow(row) {
    const wrap = div('role-admin-wrap');
    const userId = row.userId;
    const bar = div('role-admin-row');
    const att = adminAttSummaryFor(userId);
    const payInfo = attPayrollNormalize({ hourly_wage: row.hourlyWage, weekly_holiday_pay: row.weeklyHolidayPay, tax_withhold: row.taxWithhold });
    let payText = '';
    if (payInfo.hourly_wage > 0) {
      const payItems = adminAttItemsFor(userId).filter((it) => String(it.work_date || '').startsWith(attCalNowYm() + '-'));
      const pay = calcAttPayrollOne(payItems, payInfo);
      payText = ` · 예상 급여 ${fmtWon(pay.total)}${pay.holidayPay > 0 ? ` (기본 ${fmtWon(pay.basePay)} + 주휴 ${fmtWon(pay.holidayPay)})` : ''}${pay.withholding > 0 ? ` · 실수령 ${fmtWon(pay.net)}` : ''}`;
    }
    const attText = (att
      ? `⏱️ 이번 달 ${att.work_days}일 · ${fmtAttMinutes(att.total_minutes)}${att.working ? ' · 근무 중' : ''}`
      : '⏱️ 이번 달 출퇴근 없음') + payText;
    const attEl = span('role-admin-att' + (att && att.working ? ' is-working' : ''), attText);
    attEl.dataset.adminAttSummary = userId;
    bar.append(attEl);
    const btns = div('role-admin-btns');
    const mk = (action, label, title) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn btn-sm btn-quiet role-admin-btn';
      b.textContent = label;
      b.title = title || label;
      b.dataset.roleAction = action;
      b.dataset.userId = userId;
      b.dataset.nickname = row.nickname || '';
      return b;
    };
    btns.append(
      mk('note-edit', '📝 메모', '관리자 전용 별명·메모'),
      mk('att-toggle', (state.adminAttOpen === userId ? '⏱️ 기록 닫기' : '⏱️ 출퇴근 기록'), '이번 달 출퇴근 기록'),
      mk('sessions-toggle', (state.adminSessions[userId] ? '🛡️ 기기 닫기' : '🛡️ 기기'), '로그인한 기기·강제 로그아웃')
    );
    bar.append(btns);
    wrap.append(bar, buildRolePayrollBox(row));

    if (state.adminNoteEditing === userId) {
      const form = div('admin-note-form');
      form.dataset.adminNoteForm = userId;
      const alias = document.createElement('input');
      alias.className = 'input admin-note-input admin-note-alias';
      alias.type = 'text';
      alias.maxLength = 20;
      alias.placeholder = '별명 (관리자만 · 예: 알바생)';
      alias.value = row.adminAlias || '';
      alias.dataset.adminNoteAlias = userId;
      alias.setAttribute('aria-label', `${row.nickname} 관리자 별명`);
      const note = document.createElement('input');
      note.className = 'input admin-note-input admin-note-text';
      note.type = 'text';
      note.maxLength = 120;
      note.placeholder = '메모 (예: 지인 · 직원 · 거래처)';
      note.value = row.adminNote || '';
      note.dataset.adminNoteText = userId;
      note.setAttribute('aria-label', `${row.nickname} 관리자 메모`);
      const save = document.createElement('button');
      save.type = 'button';
      save.className = 'btn btn-sm btn-primary';
      save.textContent = '저장';
      save.dataset.roleAction = 'note-save';
      save.dataset.userId = userId;
      const cancel = document.createElement('button');
      cancel.type = 'button';
      cancel.className = 'btn btn-sm btn-quiet';
      cancel.textContent = '취소';
      cancel.dataset.roleAction = 'note-cancel';
      cancel.dataset.userId = userId;
      form.append(alias, note, save, cancel);
      wrap.append(form);
    }

    if (state.adminAttOpen === userId) {
      // v2.27.0 📅 회원별 월간 출퇴근 달력 (날짜 클릭 상세 + 하단 최근 기록 요약)
      const panel = div('admin-att-panel');
      panel.dataset.adminAttPanel = userId;
      const calState = adminMemberCalOf(userId) || { ym: attCalNowYm(), selected: kstTodayStr(), items: [], loading: true, error: '', loaded: false };
      const calYm = calState.ym || attCalNowYm();
      panel.append(div('admin-att-panel-head', `⏱️ ${row.nickname} · ${attCalYmLabel(calYm)}`));
      panel.append(buildAttCalendar({
        scope: 'adminMember', userId, ym: calYm, today: kstTodayStr(),
        selected: calState.selected || null,
        items: calState.items || [],
        payroll: calState.payroll || { hourly_wage: row.hourlyWage, weekly_holiday_pay: row.weeklyHolidayPay, tax_withhold: row.taxWithhold },
        loading: Boolean(calState.loading),
        error: calState.error || ''
      }));
      if (!calState.loading && !calState.error) {
        const items = (Array.isArray(calState.items) ? calState.items.slice() : [])
          .sort((a, b) => String(b.clock_in || '').localeCompare(String(a.clock_in || '')));
        if (!items.length) {
          panel.append(div('admin-att-empty', '이 기간 출퇴근 기록이 없어요.'));
        } else {
          panel.append(div('admin-att-sub-head', `최근 기록 ${Math.min(items.length, 8)}건`));
          const ul = document.createElement('ul');
          ul.className = 'admin-att-list';
          items.slice(0, 8).forEach((it) => {
            const rowEl = document.createElement('li');
            rowEl.className = 'admin-att-item' + ((it.working || !it.clock_out) ? ' is-working' : '');
            rowEl.append(
              span('admin-att-when', `${fmtAttDateShort(it.work_date)} ${fmtAttClock(it.clock_in)} ~ ${(it.working || !it.clock_out) ? '근무 중' : fmtAttClock(it.clock_out)}`),
              span('admin-att-mins', fmtAttMinutes(it.minutes))
            );
            if (it.memo) rowEl.append(span('admin-att-memo', `· ${it.memo}`));
            ul.append(rowEl);
          });
          panel.append(ul);
          if (items.length > 8) panel.append(div('admin-att-more', `최근 8건 표시 · 전체 ${items.length}건`));
        }
      }
      wrap.append(panel);
    }

    const sessState = state.adminSessions[userId];
    if (sessState) {
      const panel = div('admin-sessions-panel');
      const head = div('admin-sessions-head');
      head.append(span('admin-sessions-title', `🛡️ ${row.nickname} 로그인 기기`));
      if (!sessState.loading && !sessState.error && !isOwnerId(userId) && normalizeUserId(state.session && state.session.userId) !== userId) {
        const allBtn = document.createElement('button');
        allBtn.type = 'button';
        allBtn.className = 'btn btn-sm btn-danger-outline';
        allBtn.textContent = '모두 강제 로그아웃';
        allBtn.dataset.roleAction = 'sessions-revoke-all';
        allBtn.dataset.userId = userId;
        allBtn.dataset.nickname = row.nickname || '';
        head.append(allBtn);
      }
      panel.append(head);
      if (sessState.loading) {
        panel.append(div('admin-sessions-empty', '기기를 불러오는 중…'));
      } else if (sessState.error) {
        panel.append(div('admin-sessions-empty', sessState.error));
      } else if (!(sessState.items || []).length) {
        panel.append(div('admin-sessions-empty', '활성 세션이 없어요.'));
      } else {
        const ul = document.createElement('ul');
        ul.className = 'admin-session-list';
        sessState.items.forEach((ss) => {
          const info = deviceInfoFromUA(ss.user_agent);
          const it = document.createElement('li');
          it.className = 'admin-session-item';
          it.append(span('admin-session-text', `${info.icon} ${info.label} · 로그인 ${formatKstDateTime(ss.created_at)} · 최근 ${sessionRelativeText(ss.last_seen_at)}${ss.is_current ? ' · 현재 기기' : ''}`));
          if (!ss.is_current) {
            const rb = document.createElement('button');
            rb.type = 'button';
            rb.className = 'btn btn-sm btn-danger-outline';
            rb.textContent = '강제 로그아웃';
            rb.dataset.roleAction = 'session-revoke';
            rb.dataset.userId = userId;
            rb.dataset.sessionId = ss.session_id || '';
            rb.dataset.device = info.label;
            it.append(rb);
          }
          ul.append(it);
        });
        panel.append(ul);
      }
      wrap.append(panel);
    }
    return wrap;
  }

  /* ===================== v2.24.0 🎟️ 가입코드 일회용 · 만료 설정 ===================== */
  function signupCodeStatusInfo(it) {
    if (it.status === 'used') return { cls: 'used', text: '사용됨' };
    if (it.status === 'expired') return { cls: 'expired', text: '만료됨' };
    return { cls: 'active', text: '사용 가능' };
  }
  function signupCodeFailureMessage(reason) {
    if (reason === 'invalid_code') return '가입코드는 4~32자 영문·숫자·-·_ 만 쓸 수 있어요.';
    if (reason === 'duplicate_code') return '이미 있는 가입코드(또는 기존 고정 코드)와 겹쳐요.';
    if (reason === 'invalid_expiry') return '만료 일시는 지금보다 뒤여야 해요.';
    if (reason === 'forbidden') return '관리자만 가입코드를 만들 수 있어요.';
    if (reason === 'db_setup') return '서버 DB 마이그레이션을 먼저 실행해 주세요.';
    return '가입코드를 만들지 못했어요. 잠시 후 다시 시도해 주세요.';
  }
  function genNumericCode(len) {
    const n = len || 6;
    let out = '';
    for (let i = 0; i < n; i += 1) out += String(Math.floor(Math.random() * 10));
    return out;
  }
  async function loadSignupCodes() {
    if (!isAdminUser() || !state.session) return;
    if (state.signupCodesLoading) return;
    const sess = state.session;
    state.signupCodesLoading = true;
    state.signupCodeError = '';
    renderSignupCodes();
    try {
      const res = await api.listSignupCodesAsAdmin(PREVIEW_MODE ? sess : sess.token);
      if (!state.session || state.session.userId !== sess.userId) return;
      if (res && res.ok) {
        state.signupCodes = res;
      } else if (res && res.reason === 'invalid_token') {
        handleExpiredSession();
        return;
      } else {
        state.signupCodes = null;
        state.signupCodeError = '가입코드 목록을 불러오지 못했어요.';
      }
    } catch (e) {
      state.signupCodes = null;
      state.signupCodeError = '가입코드 목록을 불러오지 못했어요.';
    } finally {
      state.signupCodesLoading = false;
      renderSignupCodes();
    }
  }
  function renderSignupCodes() {
    const list = $('signupCodeList');
    if (!list) return;
    list.textContent = '';
    const createdBox = $('signupCodeCreated');
    if (createdBox) {
      createdBox.hidden = !state.signupCodeCreated;
      const v = $('signupCodeCreatedValue');
      if (v) v.textContent = state.signupCodeCreated || '';
    }
    const errEl = $('signupCodeError');
    if (errEl) errEl.textContent = state.signupCodeError || '';
    if (state.signupCodesLoading && !state.signupCodes) {
      list.append(div('code-empty', '가입코드를 불러오는 중…'));
      return;
    }
    const items = state.signupCodes && Array.isArray(state.signupCodes.items) ? state.signupCodes.items : null;
    if (!items) {
      list.append(div('code-empty', state.signupCodeError || '가입코드 목록이 아직 없어요.'));
      return;
    }
    if (!items.length) {
      list.append(div('code-empty', '아직 만든 가입코드가 없어요. 위에서 새 코드를 만들어 보세요.'));
      return;
    }
    items.forEach((it) => {
      const li = document.createElement('li');
      li.className = 'code-item';
      li.dataset.codeId = it.id || '';
      const top = div('code-item-top');
      const prev = span('code-preview', it.preview || '****');
      prev.title = '가입코드 (가운데 가림)';
      top.append(prev);
      const st = signupCodeStatusInfo(it);
      top.append(span('code-status code-status--' + st.cls, st.text));
      top.append(span('code-kind', it.one_time ? '일회용' : '기간 내 여러 번'));
      if (it.memo) top.append(span('code-memo', it.memo));
      li.append(top);
      const meta = div('code-meta', `${it.expires_at ? `만료 ${formatKstDateTime(it.expires_at)}` : '만료 없음'} · 만든 날 ${formatKstDateTime(it.created_at)}`);
      li.append(meta);
      if (it.used_by_user_id || Number(it.used_count) > 0) {
        const who = it.used_by_nickname ? `${it.used_by_nickname} (@${it.used_by_user_id})` : `@${it.used_by_user_id}`;
        let txt = `사용한 회원: ${who}`;
        if (it.used_at) txt += ` · ${formatKstDateTime(it.used_at)}`;
        if (Number(it.used_count) > 1) txt += ` · ${it.used_count}명 사용`;
        li.append(div('code-used', txt));
      }
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'btn btn-sm btn-quiet code-del';
      del.textContent = '삭제';
      del.dataset.codeAction = 'delete';
      del.dataset.codeId = it.id || '';
      del.dataset.codePreview = it.preview || '';
      li.append(del);
      list.append(li);
    });
  }
  async function createSignupCodeFromForm(event) {
    if (event) event.preventDefault();
    if (!ensureActiveSession() || !state.session || !isAdminUser()) return;
    const errEl = $('signupCodeError');
    if (errEl) errEl.textContent = '';
    const input = $('signupCodeInput');
    const memoEl = $('signupCodeMemo');
    const oneEl = $('signupCodeOneTime');
    const expEl = $('signupCodeExpires');
    let code = input ? input.value.trim() : '';
    if (!code) {
      code = genNumericCode(6);
      if (input) input.value = code;
    }
    if (!/^[A-Za-z0-9_-]{4,32}$/.test(code)) {
      if (errEl) errEl.textContent = signupCodeFailureMessage('invalid_code');
      if (input) input.focus();
      return;
    }
    const expiresIso = expEl && expEl.value ? isoFromKstInput(expEl.value) : null;
    const sess = state.session;
    const btn = $('signupCodeCreateBtn');
    if (btn) btn.disabled = true;
    try {
      const res = await api.createSignupCodeAsAdmin(PREVIEW_MODE ? sess : sess.token, {
        code,
        memo: memoEl ? memoEl.value.trim() : '',
        oneTime: oneEl ? oneEl.checked : true,
        expiresAt: expiresIso
      });
      if (res && res.ok) {
        state.signupCodeCreated = res.code || code;
        if (input) input.value = '';
        if (memoEl) memoEl.value = '';
        if (expEl) expEl.value = '';
        if (oneEl) oneEl.checked = true;
        toast(`가입코드 ${res.preview || ''} 를 만들었어요`);
        await loadSignupCodes();
      } else if (res && res.reason === 'invalid_token') {
        handleExpiredSession();
      } else if (errEl) {
        errEl.textContent = signupCodeFailureMessage(res && res.reason);
      }
    } catch (e) {
      if (errEl) errEl.textContent = signupCodeFailureMessage('unknown');
    } finally {
      if (btn) btn.disabled = false;
    }
  }
  async function deleteSignupCode(id, preview) {
    if (!state.session || !isAdminUser() || !id) return;
    const sess = state.session;
    try {
      const res = await api.deleteSignupCodeAsAdmin(PREVIEW_MODE ? sess : sess.token, id);
      if (res && res.ok) {
        toast(`가입코드 ${preview || ''} 를 삭제했어요`);
        await loadSignupCodes();
      } else if (res && res.reason === 'invalid_token') {
        handleExpiredSession();
      } else {
        state.signupCodeError = '가입코드를 삭제하지 못했어요.';
        renderSignupCodes();
      }
    } catch (e) {
      state.signupCodeError = '가입코드를 삭제하지 못했어요.';
      renderSignupCodes();
    }
  }

  /* ===================== v2.24.0 📣 전체 공지 (관리자 설정 · 회원 팝업) ===================== */
  function kstInputFromIso(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const k = new Date(d.getTime() + 9 * 3600 * 1000);
    const p = (n) => String(n).padStart(2, '0');
    return `${k.getUTCFullYear()}-${p(k.getUTCMonth() + 1)}-${p(k.getUTCDate())}T${p(k.getUTCHours())}:${p(k.getUTCMinutes())}`;
  }
  function isoFromKstInput(val) {
    const raw = String(val || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(raw)) return null;
    const base = raw.length >= 19 ? raw.slice(0, 19) : `${raw.slice(0, 16)}:00`;
    const d = new Date(`${base}+09:00`);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  function noticeStatusLabel(st) {
    if (st === 'live') return '공지 중';
    if (st === 'scheduled') return '예정';
    if (st === 'ended') return '기간 종료';
    return '꺼짐';
  }
  function noticeRoleLabel(r) {
    if (r === 'vip') return 'VIP 이상';
    if (r === 'admin') return '관리자만';
    return '전체 회원';
  }
  function siteNoticeFailureMessage(reason) {
    if (reason === 'invalid_body') return '공지 문구는 1~1000자로 입력해 주세요.';
    if (reason === 'invalid_period') return '종료 일시는 시작 일시보다 뒤여야 해요.';
    if (reason === 'invalid_role') return '대상 등급이 올바르지 않아요.';
    if (reason === 'forbidden') return '관리자만 공지를 설정할 수 있어요.';
    if (reason === 'not_found') return '이미 삭제된 공지예요.';
    if (reason === 'db_setup') return '서버 DB 마이그레이션을 먼저 실행해 주세요.';
    return '공지를 저장하지 못했어요. 잠시 후 다시 시도해 주세요.';
  }
  function noticeFormReset() {
    const set = (id, v) => { const el = $(id); if (el) el.value = v; };
    set('siteNoticeId', '');
    set('siteNoticeBody', '');
    set('siteNoticeStart', '');
    set('siteNoticeEnd', '');
    const r = $('siteNoticeRole');
    if (r) r.value = 'member';
    const a = $('siteNoticeActive');
    if (a) a.checked = true;
    const e = $('siteNoticeError');
    if (e) e.textContent = '';
    state.siteNoticeEditing = null;
  }
  async function loadSiteNotices() {
    if (!isAdminUser() || !state.session) return;
    if (state.siteNoticesLoading) return;
    const sess = state.session;
    state.siteNoticesLoading = true;
    state.siteNoticeError = '';
    renderSiteNotices();
    try {
      const res = await api.listSiteNoticesAsAdmin(PREVIEW_MODE ? sess : sess.token);
      if (!state.session || state.session.userId !== sess.userId) return;
      if (res && res.ok) {
        state.siteNotices = res;
      } else if (res && res.reason === 'invalid_token') {
        handleExpiredSession();
        return;
      } else {
        state.siteNotices = null;
        state.siteNoticeError = '공지 목록을 불러오지 못했어요.';
      }
    } catch (e) {
      state.siteNotices = null;
      state.siteNoticeError = '공지 목록을 불러오지 못했어요.';
    } finally {
      state.siteNoticesLoading = false;
      renderSiteNotices();
    }
  }
  function renderSiteNotices() {
    const list = $('siteNoticeList');
    if (!list) return;
    list.textContent = '';
    const errEl = $('siteNoticeError');
    if (errEl && state.siteNoticeError && !errEl.textContent) errEl.textContent = state.siteNoticeError;
    if (state.siteNoticesLoading && !state.siteNotices) {
      list.append(div('notice-empty', '공지를 불러오는 중…'));
      return;
    }
    const items = state.siteNotices && Array.isArray(state.siteNotices.items) ? state.siteNotices.items : null;
    if (!items) {
      list.append(div('notice-empty', state.siteNoticeError || '아직 만든 공지가 없어요.'));
      return;
    }
    if (!items.length) {
      list.append(div('notice-empty', '아직 만든 공지가 없어요. 위에서 첫 공지를 만들어 보세요.'));
      return;
    }
    items.forEach((n) => {
      const li = document.createElement('li');
      li.className = 'notice-item';
      li.dataset.noticeId = String(n.id);
      li.dataset.noticeStatus = n.status || '';
      const top = div('notice-item-top');
      top.append(span('notice-status notice-status--' + (n.status || 'off'), noticeStatusLabel(n.status)));
      top.append(span('notice-role', noticeRoleLabel(n.min_role)));
      const period = [];
      if (n.starts_at) period.push(formatKstDateTime(n.starts_at));
      if (n.ends_at) period.push(`~ ${formatKstDateTime(n.ends_at)}`);
      else period.push('~ 무기한');
      top.append(span('notice-period', period.join(' ')));
      li.append(top);
      li.append(div('notice-item-body', n.body || ''));
      const actions = div('notice-item-actions');
      const edit = document.createElement('button');
      edit.type = 'button';
      edit.className = 'btn btn-sm btn-quiet';
      edit.textContent = '수정';
      edit.dataset.noticeAction = 'edit';
      edit.dataset.noticeId = String(n.id);
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'btn btn-sm btn-quiet';
      del.textContent = '삭제';
      del.dataset.noticeAction = 'delete';
      del.dataset.noticeId = String(n.id);
      actions.append(edit, del);
      li.append(actions);
      list.append(li);
    });
  }
  async function saveSiteNoticeFromForm(event) {
    if (event) event.preventDefault();
    if (!ensureActiveSession() || !state.session || !isAdminUser()) return;
    const errEl = $('siteNoticeError');
    if (errEl) errEl.textContent = '';
    const bodyEl = $('siteNoticeBody');
    const body = bodyEl ? bodyEl.value.trim() : '';
    if (!body) {
      if (errEl) errEl.textContent = '공지 문구를 입력해 주세요.';
      if (bodyEl) bodyEl.focus();
      return;
    }
    const startVal = $('siteNoticeStart') ? $('siteNoticeStart').value : '';
    const endVal = $('siteNoticeEnd') ? $('siteNoticeEnd').value : '';
    const startsIso = startVal ? isoFromKstInput(startVal) : null;
    const endsIso = endVal ? isoFromKstInput(endVal) : null;
    if (endsIso && startsIso && new Date(endsIso).getTime() <= new Date(startsIso).getTime()) {
      if (errEl) errEl.textContent = '종료 일시는 시작 일시보다 뒤여야 해요.';
      return;
    }
    const idVal = $('siteNoticeId') ? $('siteNoticeId').value.trim() : '';
    const input = {
      id: idVal || null,
      body,
      startsAt: startsIso,
      endsAt: endsIso,
      minRole: $('siteNoticeRole') ? $('siteNoticeRole').value : 'member',
      active: $('siteNoticeActive') ? $('siteNoticeActive').checked : true
    };
    const sess = state.session;
    const btn = $('siteNoticeSaveBtn');
    if (btn) btn.disabled = true;
    try {
      const res = await api.setSiteNoticeAs(PREVIEW_MODE ? sess : sess.token, input);
      if (res && res.ok) {
        toast('전체 공지를 저장했어요');
        noticeFormReset();
        await loadSiteNotices();
      } else if (res && res.reason === 'invalid_token') {
        handleExpiredSession();
      } else if (errEl) {
        errEl.textContent = siteNoticeFailureMessage(res && res.reason);
      }
    } catch (e) {
      if (errEl) errEl.textContent = siteNoticeFailureMessage('unknown');
    } finally {
      if (btn) btn.disabled = false;
    }
  }
  function editSiteNotice(id) {
    const items = state.siteNotices && Array.isArray(state.siteNotices.items) ? state.siteNotices.items : [];
    const n = items.find((x) => String(x.id) === String(id));
    if (!n) return;
    state.siteNoticeEditing = String(n.id);
    const set = (eid, v) => { const el = $(eid); if (el) el.value = v; };
    set('siteNoticeId', String(n.id));
    set('siteNoticeBody', n.body || '');
    set('siteNoticeStart', kstInputFromIso(n.starts_at));
    set('siteNoticeEnd', kstInputFromIso(n.ends_at));
    const r = $('siteNoticeRole');
    if (r) r.value = n.min_role || 'member';
    const a = $('siteNoticeActive');
    if (a) a.checked = n.active !== false;
    const e = $('siteNoticeError');
    if (e) e.textContent = '';
    const b = $('siteNoticeBody');
    if (b) b.focus();
  }
  async function deleteSiteNoticeById(id) {
    if (!state.session || !isAdminUser()) return;
    const sess = state.session;
    try {
      const res = await api.deleteSiteNoticeAsAdmin(PREVIEW_MODE ? sess : sess.token, id);
      if (res && res.ok) {
        toast('공지를 삭제했어요');
        await loadSiteNotices();
      } else if (res && res.reason === 'invalid_token') {
        handleExpiredSession();
      } else {
        const e = $('siteNoticeError');
        if (e) e.textContent = '공지를 삭제하지 못했어요.';
      }
    } catch (e) {
      const el = $('siteNoticeError');
      if (el) el.textContent = '공지를 삭제하지 못했어요.';
    }
  }
  function noticeAckKey(notice) {
    return `${notice.id}|${notice.updated_at || notice.starts_at || ''}`;
  }
  function noticeAckStorageKey(userId) {
    return `bossTalk.noticeAck.v1.${normalizeUserId(userId || '')}`;
  }
  function readNoticeAck(userId) {
    try { return localStorage.getItem(noticeAckStorageKey(userId)) || ''; } catch (e) { return ''; }
  }
  function writeNoticeAck(userId, val) {
    try { localStorage.setItem(noticeAckStorageKey(userId), val); } catch (e) { /* 무시 */ }
  }
  async function checkActiveNotice() {
    if (!state.session || currentRole() === 'guest') return;
    const sess = state.session;
    let res = null;
    try { res = await api.getActiveNotice(PREVIEW_MODE ? sess : sess.token); }
    catch (e) { return; }
    if (!res || !res.ok || !res.notice) return;
    if (!state.session || state.session.userId !== sess.userId) return;
    const key = noticeAckKey(res.notice);
    if (readNoticeAck(sess.userId) === key) return;
    showNoticePopup(res.notice, key);
  }
  function showNoticePopup(notice, key) {
    state.noticePopup = { notice, key };
    const body = $('noticePopupBody');
    if (body) body.textContent = notice.body || '';
    const per = $('noticePopupPeriod');
    if (per) {
      const parts = [];
      if (notice.starts_at) parts.push(formatKstDateTime(notice.starts_at));
      if (notice.ends_at) parts.push(`~ ${formatKstDateTime(notice.ends_at)}`);
      per.textContent = parts.join(' ');
      per.hidden = !parts.length;
    }
    const ov = $('noticeOverlay');
    if (ov) openOverlay(ov);
  }
  function ackNotice() {
    const pop = state.noticePopup;
    if (pop && state.session) writeNoticeAck(state.session.userId, pop.key);
    state.noticePopup = null;
    const ov = $('noticeOverlay');
    if (ov && !ov.hidden) closeOverlay(ov);
  }

  /* 회원 관리 탭 전환 (👥 회원 관리 · 🎟️ 가입코드 · 📣 전체 공지) */
  function setRoleTab(tab) {
    const t = (tab === 'codes' || tab === 'notice') ? tab : 'members';
    state.roleTab = t;
    document.querySelectorAll('#roleTabs .role-tab').forEach((b) => {
      const on = b.dataset.roleTab === t;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', String(on));
      b.tabIndex = on ? 0 : -1;
    });
    document.querySelectorAll('#roleOverlay [data-role-panel]').forEach((p) => { p.hidden = p.dataset.rolePanel !== t; });
    if (t === 'codes') loadSignupCodes();
    else if (t === 'notice') loadSiteNotices();
    else if (state.session) loadAdminAttendance().then(() => { if (state.roleTab === 'members' && !$('roleOverlay').hidden) renderRoleList(); });
  }

  function openRoleModal() {
    if (!ensureActiveSession()) return;
    if (!isAdminUser()) {
      toast('관리자 권한이 있는 계정만 열 수 있어요', 'error');
      return;
    }
    state.roleQuery = '';
    state.adminNoteEditing = null;
    const savedMemberOpen = readAttCalOpenPrefs().memberOpen || '';
    state.adminAttOpen = savedMemberOpen ? savedMemberOpen : null;
    // v2.27.0 📅 달력 패널 상태 초기화 (회원별 · 전체) · v2.28.0 접기/펼치기 상태 localStorage 복원
    state.adminAttCal = {};
    adminAllAttSeq += 1;
    Object.keys(adminMemberAttSeq).forEach((k) => { adminMemberAttSeq[k] += 1; });
    const allAttOpen = attCalOpenOf('adminAll', false);
    state.adminAllAtt = { open: allAttOpen, ym: null, selected: null, items: [], loading: false, error: '', loaded: false, payrollByAccount: {}, byAccount: [] };
    const allAttSecReset = $('adminAllAttSection');
    if (allAttSecReset) allAttSecReset.open = allAttOpen;
    state.adminSessions = {};
    state.signupCodeCreated = '';
    state.signupCodeError = '';
    noticeFormReset();
    const search = $('roleSearchInput');
    if (search) search.value = '';
    $('roleAddError').textContent = '';
    $('roleAddInput').classList.remove('invalid');
    setRoleTab('members');
    renderRoleList();
    openOverlay($('roleOverlay'));
    if (!PREVIEW_MODE) loadAccountsFromServer();
    loadAdminAttendance().then(() => {
      if (state.roleTab === 'members' && !$('roleOverlay').hidden) renderRoleList();
      if (allAttSecReset && allAttSecReset.open) ensureAdminAllCalendarLoaded();
    });
    if (state.adminAttOpen) {
      const curOpen = adminMemberCalOf(state.adminAttOpen);
      loadAdminMemberCalendar(state.adminAttOpen, (curOpen && curOpen.ym) || attCalNowYm());
    }
  }

  async function handleRoleAddSubmit(event) {
    event.preventDefault();
    if (!ensureActiveSession()) return;
    const input = $('roleAddInput');
    const err = $('roleAddError');
    const id = normalizeUserId(input.value);
    err.textContent = '';
    input.classList.remove('invalid');
    const invalid = (msg) => {
      err.textContent = msg;
      input.classList.add('invalid');
      input.focus();
      return undefined;
    };
    if (!id) return invalid('아이디를 입력해 주세요.');
    if (!/^[a-z0-9_]{4,20}$/.test(id)) return invalid('아이디는 영문 소문자·숫자·밑줄(_) 4~20자예요.');
    if (isOwnerId(id)) return invalid('최고 관리자 아이디는 이미 관리자예요.');
    const alreadyAdmin = PREVIEW_MODE
      ? readAdminGrants().includes(id)
      : (Array.isArray(state.roleAccounts) && state.roleAccounts.some((a) => normalizeUserId(a.user_id) === id && String(a.role) === 'admin'));
    if (alreadyAdmin) return invalid('이미 관리자로 지정된 아이디예요.');

    const btn = $('roleAddBtn');
    const prev = btn ? btn.textContent : '';
    if (btn) { btn.disabled = true; btn.textContent = '처리 중…'; }
    try {
      const res = await grantAdminRole(id);
      if (!res.ok) return invalid(roleFailureMessage(res.reason));
      input.value = '';
      return undefined;
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = prev; }
    }
  }

  /* ===================== 구독권 · 리뷰 자동 답글 =====================
     · '리뷰 자동 답글' 탭: 로그인한 admin·vip·member 모두 맨 끝 탭으로 보임 (비회원 숨김)
     · 구독권 유효(또는 최고 관리자 dldydtjq159) → 설정 화면
     · 미구독·만료 → 탭 진입 시 오픈카톡 안내 팝업 + 잠금 카드
     · Supabase 모드: get_review_auto_settings_as / save_review_auto_settings_as RPC
       (서버에서도 구독권을 검증하고 미구독/만료면 { ok:false, error:'subscription_required' })
     · 미리보기 모드: localStorage 'bossTalk.reviewAuto.v1' */
  const reviewUi = {
    seq: 0,
    loaded: false,
    loading: false,
    locked: false,
    sub: null,
    settings: null,
    saving: false,
    error: ''
  };

  function kstDateStr(value) {
    const d = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(d.getTime())) return '';
    return new Date(d.getTime() + 9 * 3600 * 1000).toISOString().slice(0, 10);
  }

  function kstTodayStr() { return kstDateStr(new Date()); }

  function addDaysToDateStr(dateStr, days) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || ''));
    if (!m) return '';
    const t = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) + days * 86400000;
    return new Date(t).toISOString().slice(0, 10);
  }

  function daysBetweenDateStr(fromStr, toStr) {
    const a = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(fromStr || ''));
    const b = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(toStr || ''));
    if (!a || !b) return null;
    return Math.round((Date.UTC(Number(b[1]), Number(b[2]) - 1, Number(b[3])) - Date.UTC(Number(a[1]), Number(a[2]) - 1, Number(a[3]))) / 86400000);
  }

  // YYYY-MM-DD(KST) → 그날 23:59:59 KST 의 UTC ISO (구독권은 그날 하루 끝까지 유효)
  function kstEndOfDayIso(dateStr) {
    return new Date(`${dateStr}T23:59:59+09:00`).toISOString();
  }

  function formatKstDateTime(value) {
    if (!value) return '';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return String(value);
    const k = new Date(d.getTime() + 9 * 3600 * 1000);
    const p = (n) => String(n).padStart(2, '0');
    return `${k.getUTCFullYear()}-${p(k.getUTCMonth() + 1)}-${p(k.getUTCDate())} ${p(k.getUTCHours())}:${p(k.getUTCMinutes())}`;
  }

  // 서버 account_subscription_info 와 같은 규칙 (미리보기 모드·클라이언트 폴백용)
  function subscriptionInfoFor(userId, expiresAt) {
    const owner = isOwnerId(userId);
    const ms = expiresAt ? new Date(expiresAt).getTime() : NaN;
    const active = owner || (Number.isFinite(ms) && ms > Date.now());
    const dateStr = (expiresAt && Number.isFinite(ms)) ? kstDateStr(expiresAt) : null;
    const days = (!owner && active && dateStr) ? daysBetweenDateStr(kstTodayStr(), dateStr) : null;
    return { is_owner: owner, active, expires_at: expiresAt || null, expires_date: dateStr, days_left: days };
  }

  /* ----- 다중 계정·매장(linked_accounts) · 동의서 helper ----- */
  function sanitizeLinkedAccounts(list, legacy) {
    const out = [];
    const src = Array.isArray(list) ? list : [];
    for (let i = 0; i < src.length && out.length < MAX_REVIEW_ACCOUNTS; i++) {
      const it = (src[i] && typeof src[i] === 'object') ? src[i] : {};
      const platform = String(it.platform || '').toLowerCase() === 'coupang' ? 'coupang' : 'baemin';
      const rawId = it.account_id !== undefined ? it.account_id : (it.accountId !== undefined ? it.accountId : '');
      const accountId = String(rawId || '').trim().toLowerCase().slice(0, 40);
      if (!accountId) continue;
      const sis = Boolean(it.shop_in_shop !== undefined ? it.shop_in_shop : it.shopInShop);
      const rawStores = it.shop_in_shop_stores !== undefined ? it.shop_in_shop_stores : (it.shopInShopStores || '');
      out.push({
        platform,
        account_id: accountId,
        store_name: String(it.store_name !== undefined ? it.store_name : (it.storeName || '')).trim().slice(0, 80),
        shop_in_shop: sis,
        shop_in_shop_stores: sis ? String(rawStores || '').trim().slice(0, 200) : ''
      });
    }
    if (!out.length && legacy && typeof legacy === 'object') {
      const bm = String(legacy.baeminId !== undefined ? legacy.baeminId : (legacy.baemin_id || '')).trim().toLowerCase().slice(0, 40);
      const cp = String(legacy.coupangId !== undefined ? legacy.coupangId : (legacy.coupang_id || '')).trim().toLowerCase().slice(0, 40);
      const sis = Boolean(legacy.isShopInShop !== undefined ? legacy.isShopInShop : legacy.is_shop_in_shop);
      const sisStores = String(legacy.shopInShopStores !== undefined ? legacy.shopInShopStores : (legacy.shop_in_shop_stores || '')).trim().slice(0, 200);
      if (bm) out.push({ platform: 'baemin', account_id: bm, store_name: '', shop_in_shop: sis, shop_in_shop_stores: sis ? sisStores : '' });
      if (cp) out.push({ platform: 'coupang', account_id: cp, store_name: '', shop_in_shop: !bm && sis, shop_in_shop_stores: (!bm && sis) ? sisStores : '' });
    }
    return out;
  }

  function legacyFieldsFromAccounts(accounts) {
    const list = Array.isArray(accounts) ? accounts : [];
    const bm = list.find((a) => a.platform === 'baemin');
    const cp = list.find((a) => a.platform === 'coupang');
    return {
      baemin_id: bm ? bm.account_id : '',
      coupang_id: cp ? cp.account_id : '',
      store_names: list.map((a) => a.store_name).filter(Boolean).join(', ').slice(0, 200),
      is_shop_in_shop: list.some((a) => a.shop_in_shop),
      shop_in_shop_stores: list.filter((a) => a.shop_in_shop).map((a) => a.shop_in_shop_stores).filter(Boolean).join(', ').slice(0, 200)
    };
  }

  function linkedAccountsSignature(list) {
    return (Array.isArray(list) ? list : []).map((a) => `${a.platform}:${a.account_id}`).join('|');
  }

  function linkedAccountsFromSettings(set) {
    const s = set || {};
    return sanitizeLinkedAccounts(s.linked_accounts, s);
  }

  function normalizeReviewSettings(raw) {
    const r = raw && typeof raw === 'object' ? raw : {};
    const tone = REVIEW_TONES.includes(String(r.tone || '')) ? String(r.tone) : 'warm';
    const connRaw = String(r.connection_status || 'unlinked');
    const conn = ['unlinked', 'pending', 'active'].includes(connRaw) ? connRaw : 'unlinked';
    return {
      enabled: Boolean(r.enabled),
      tone,
      reply_complaints: (r.reply_complaints === undefined || r.reply_complaints === null) ? true : Boolean(r.reply_complaints),
      store_names: String(r.store_names || ''),
      baemin_id: String(r.baemin_id || ''),
      coupang_id: String(r.coupang_id || ''),
      is_shop_in_shop: Boolean(r.is_shop_in_shop),
      shop_in_shop_stores: String(r.shop_in_shop_stores || ''),
      linked_accounts: sanitizeLinkedAccounts(r.linked_accounts, r),
      consent_agreed: Boolean(r.consent_agreed),
      consent_agreed_at: r.consent_agreed_at || null,
      consent_version: String(r.consent_version || REVIEW_CONSENT_VERSION),
      connection_status: conn,
      updated_at: r.updated_at || null,
      exists: Boolean(r.exists)
    };
  }

  function reviewSubscriptionBadgeText(sub) {
    const s = sub || {};
    if (s.is_owner) return '관리자 기본 활성';
    if (s.active) return `구독중 · ${s.expires_date}까지 (D-${s.days_left})`;
    if (s.expires_date) return `만료 (${s.expires_date})`;
    return '구독권 없음';
  }

  function reviewConnBadgeText(status, isShopInShop) {
    if (status === 'active') return '연동 완료';
    if (status === 'pending') return isShopInShop ? '연동 대기 · 샵인샵 확인 중' : '연동 대기 · 샵인샵 확인 중';
    return '미연동';
  }

  function updateReviewSwitchUI() {
    const enabled = $('reviewAutoEnabled');
    const st = $('reviewAutoSwitchState');
    if (st && enabled) st.textContent = enabled.checked ? 'ON' : 'OFF';
    const sw = enabled ? enabled.closest('.review-switch') : null;
    if (sw) sw.classList.toggle('is-on', Boolean(enabled && enabled.checked));
  }

  /* ----- 연동 계정 · 매장 행 (동적 추가/삭제 · 최대 20개 · 아이디만) ----- */
  function buildReviewAccountRow(entry, index) {
    const e = entry || {};
    const row = document.createElement('div');
    row.className = 'review-account';
    row.dataset.reviewAccount = '';

    const head = document.createElement('div');
    head.className = 'review-account-head';
    const no = document.createElement('span');
    no.className = 'review-account-no';
    no.textContent = `계정 ${index + 1}`;
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'btn btn-sm btn-danger-outline review-account-del';
    del.dataset.reviewAccountDel = '';
    del.textContent = '삭제';
    del.setAttribute('aria-label', `계정 ${index + 1} 삭제`);
    head.append(no, del);

    const grid = document.createElement('div');
    grid.className = 'review-account-grid';

    const pf = document.createElement('div');
    pf.className = 'review-field review-account-pf';
    const pfLabel = document.createElement('span');
    pfLabel.className = 'label';
    pfLabel.textContent = '플랫폼';
    const sel = document.createElement('select');
    sel.className = 'input review-account-platform';
    sel.dataset.reviewAccountPlatform = '';
    [['baemin', '배민'], ['coupang', '쿠팡이츠']].forEach(([v, label]) => {
      const o = document.createElement('option');
      o.value = v;
      o.textContent = label;
      sel.append(o);
    });
    sel.value = e.platform === 'coupang' ? 'coupang' : 'baemin';
    pf.append(pfLabel, sel);

    const idf = document.createElement('div');
    idf.className = 'review-field review-account-idf';
    const idLabel = document.createElement('span');
    idLabel.className = 'label';
    idLabel.textContent = '아이디';
    const idInput = document.createElement('input');
    idInput.className = 'input';
    idInput.type = 'text';
    idInput.maxLength = 40;
    idInput.dataset.reviewAccountId = '';
    idInput.placeholder = sel.value === 'coupang' ? '쿠팡이츠 사장님포털 아이디' : '배민셀프서비스 아이디';
    idInput.autocomplete = 'off';
    idInput.setAttribute('autocapitalize', 'none');
    idInput.setAttribute('autocorrect', 'off');
    idInput.spellcheck = false;
    idInput.value = e.account_id || '';
    idf.append(idLabel, idInput);

    // 비밀번호 — 화면 메모리에서만 잠깐 쓰고 DB·브라우저 저장소·콘솔 어디에도 남기지 않습니다.
    // '매장 자동 불러오기'를 누를 때만 연동 서버(WORKER_API_URL)로 HTTPS 전송됩니다.
    const pwf = document.createElement('div');
    pwf.className = 'review-field review-account-pwf';
    const pwLabel = document.createElement('span');
    pwLabel.className = 'label';
    pwLabel.innerHTML = '비밀번호 <em class="label-opt">저장 안 됨</em>';
    const pwInput = document.createElement('input');
    pwInput.className = 'input';
    pwInput.type = 'password';
    pwInput.maxLength = 200;
    pwInput.dataset.reviewAccountPw = '';
    pwInput.placeholder = '매장 조회 시에만 사용';
    pwInput.autocomplete = 'off';
    pwInput.setAttribute('autocapitalize', 'none');
    pwInput.setAttribute('autocorrect', 'off');
    pwInput.spellcheck = false;
    pwf.append(pwLabel, pwInput);
    // input[type=password] 를 .pw-field + 눈 아이콘 토글로 감쌉니다.
    enhancePasswordInputs(pwf);

    const sf = document.createElement('div');
    sf.className = 'review-field review-account-storef';
    const sLabel = document.createElement('span');
    sLabel.className = 'label';
    sLabel.innerHTML = '매장명 <em class="label-opt">선택</em>';
    const storeInput = document.createElement('input');
    storeInput.className = 'input';
    storeInput.type = 'text';
    storeInput.maxLength = 80;
    storeInput.dataset.reviewAccountStore = '';
    storeInput.placeholder = '예: 김경영 김치찜연구소';
    storeInput.autocomplete = 'off';
    storeInput.value = e.store_name || '';
    sf.append(sLabel, storeInput);

    grid.append(pf, idf, pwf, sf);

    const sisCheck = document.createElement('label');
    sisCheck.className = 'review-check review-account-sis-check';
    const sisInput = document.createElement('input');
    sisInput.type = 'checkbox';
    sisInput.dataset.reviewAccountSis = '';
    sisInput.checked = Boolean(e.shop_in_shop);
    const box = document.createElement('span');
    box.className = 'review-check-box';
    box.setAttribute('aria-hidden', 'true');
    box.innerHTML = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
    const txt = document.createElement('span');
    txt.className = 'review-check-text';
    txt.innerHTML = '샵인샵(다중 매장)<small>한 아이디로 여러 매장을 운영하면 매장 구분 확인이 필요해요</small>';
    sisCheck.append(sisInput, box, txt);

    const sisBox = document.createElement('div');
    sisBox.className = 'review-sis-box review-account-sis-box';
    sisBox.hidden = !e.shop_in_shop;
    const sisBadge = document.createElement('span');
    sisBadge.className = 'review-sis-badge';
    sisBadge.textContent = '샵인샵 감지';
    const sisLabel = document.createElement('span');
    sisLabel.className = 'label';
    sisLabel.innerHTML = '샵인샵 매장 목록 · 개수 입력 <em class="label-opt">샵인샵 운영 중일 때</em>';
    const sisArea = document.createElement('textarea');
    sisArea.className = 'input textarea textarea-sm';
    sisArea.rows = 2;
    sisArea.maxLength = 200;
    sisArea.dataset.reviewAccountSisStores = '';
    sisArea.placeholder = '예: 역북점 김치찜(본점), 역북점 야르분식 — 2곳';
    sisArea.value = e.shop_in_shop_stores || '';
    const sisHint = document.createElement('p');
    sisHint.className = 'review-field-hint';
    sisHint.textContent = '같은 아이디로 운영 중인 매장 이름과 개수를 적어 주세요. 확인 후 매장별로 답글을 나눠 달아요.';
    sisBox.append(sisBadge, sisLabel, sisArea, sisHint);

    // 매장 자동 불러오기 버튼 + 상태 배지 + 정직 안내문
    const fetchBar = document.createElement('div');
    fetchBar.className = 'review-account-fetch';
    const fetchBtn = document.createElement('button');
    fetchBtn.type = 'button';
    fetchBtn.className = 'btn btn-quiet review-fetch-btn';
    fetchBtn.dataset.reviewAccountFetch = '';
    fetchBtn.innerHTML = '<span class="review-fetch-spinner" aria-hidden="true"></span><span class="review-fetch-label">매장 자동 불러오기</span>';
    fetchBtn.setAttribute('aria-label', `계정 ${index + 1} 매장 자동 불러오기`);
    const fetchStatus = document.createElement('span');
    fetchStatus.className = 'review-fetch-status';
    fetchStatus.dataset.reviewAccountFetchStatus = '';
    fetchStatus.setAttribute('role', 'status');
    fetchStatus.setAttribute('aria-live', 'polite');
    fetchStatus.hidden = true;
    fetchBar.append(fetchBtn, fetchStatus);

    const pwHint = document.createElement('p');
    pwHint.className = 'review-account-pw-hint';
    pwHint.innerHTML = '<span class="review-account-pw-lock" aria-hidden="true">🔒</span> 비밀번호는 DB·브라우저에 저장되지 않고 매장 조회 시 연동 서버로만 전송됩니다.';

    row.append(head, grid, sisCheck, sisBox, fetchBar, pwHint);
    return row;
  }

  function blankReviewAccount() {
    return { platform: 'baemin', account_id: '', store_name: '', shop_in_shop: false, shop_in_shop_stores: '' };
  }

  function renderReviewAccountRows(entries) {
    const list = $('reviewAccountList');
    if (!list) return;
    list.textContent = '';
    const arr = Array.isArray(entries) ? entries.filter((e) => e && e.account_id) : [];
    const rows = arr.length ? arr.slice(0, MAX_REVIEW_ACCOUNTS) : [blankReviewAccount()];
    rows.forEach((e, i) => list.append(buildReviewAccountRow(e, i)));
    updateReviewAccountUI();
  }

  function updateReviewAccountUI() {
    const list = $('reviewAccountList');
    if (!list) return;
    const rows = Array.from(list.querySelectorAll('[data-review-account]'));
    const countEl = $('reviewAccountCount');
    if (countEl) countEl.textContent = `계정 ${rows.length}개`;
    rows.forEach((row, i) => {
      row.dataset.accountIndex = String(i);
      const no = row.querySelector('.review-account-no');
      if (no) no.textContent = `계정 ${i + 1}`;
      const del = row.querySelector('[data-review-account-del]');
      if (del) del.setAttribute('aria-label', `계정 ${i + 1} 삭제`);
      const sel = row.querySelector('[data-review-account-platform]');
      const idInput = row.querySelector('[data-review-account-id]');
      if (sel && idInput) {
        sel.setAttribute('aria-label', `계정 ${i + 1} 플랫폼`);
        idInput.setAttribute('aria-label', `계정 ${i + 1} 아이디`);
        idInput.placeholder = sel.value === 'coupang' ? '쿠팡이츠 사장님포털 아이디' : '배민셀프서비스 아이디';
      }
      const storeInput = row.querySelector('[data-review-account-store]');
      if (storeInput) storeInput.setAttribute('aria-label', `계정 ${i + 1} 매장명 (선택)`);
      const pwInput = row.querySelector('[data-review-account-pw]');
      if (pwInput) pwInput.setAttribute('aria-label', `계정 ${i + 1} 비밀번호 (저장 안 됨)`);
      const fetchBtn = row.querySelector('[data-review-account-fetch]');
      if (fetchBtn) fetchBtn.setAttribute('aria-label', `계정 ${i + 1} 매장 자동 불러오기`);
      const sis = row.querySelector('[data-review-account-sis]');
      const box = row.querySelector('.review-account-sis-box');
      if (box && sis) box.hidden = !sis.checked;
      const sisArea = row.querySelector('[data-review-account-sis-stores]');
      if (sisArea) sisArea.setAttribute('aria-label', `계정 ${i + 1} 샵인샵 매장 목록 · 개수`);
    });
    const add = $('reviewAccountAddBtn');
    if (add) {
      const full = rows.length >= MAX_REVIEW_ACCOUNTS;
      add.disabled = full;
      add.textContent = full ? `계정 최대 ${MAX_REVIEW_ACCOUNTS}개` : '+ 계정 · 매장 추가';
    }
  }

  function addReviewAccountRow() {
    const list = $('reviewAccountList');
    if (!list) return;
    const rows = list.querySelectorAll('[data-review-account]');
    if (rows.length >= MAX_REVIEW_ACCOUNTS) {
      toast(`계정은 최대 ${MAX_REVIEW_ACCOUNTS}개까지 등록할 수 있어요.`, 'error');
      return;
    }
    const row = buildReviewAccountRow(blankReviewAccount(), rows.length);
    list.append(row);
    updateReviewAccountUI();
    const input = row.querySelector('[data-review-account-id]');
    if (input) input.focus();
    if (row.scrollIntoView) row.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  function removeReviewAccountRow(btn) {
    const list = $('reviewAccountList');
    if (!list || !btn) return;
    const row = btn.closest('[data-review-account]');
    if (!row) return;
    const rows = list.querySelectorAll('[data-review-account]');
    if (rows.length <= 1) {
      // 마지막 한 행은 지우지 않고 빈 행으로 비웁니다
      list.textContent = '';
      list.append(buildReviewAccountRow(blankReviewAccount(), 0));
      updateReviewAccountUI();
      return;
    }
    row.remove();
    updateReviewAccountUI();
  }

  function collectReviewAccountRows() {
    const list = $('reviewAccountList');
    if (!list) return [];
    // ※ 비밀번호([data-review-account-pw])는 여기서 읽지 않습니다.
    //   Supabase RPC · 미리보기 localStorage 저장 페이로드에 비밀번호가 절대 들어가지 않도록
    //   아래 반환 객체는 저장 필드만 골라서 만듭니다.
    return Array.from(list.querySelectorAll('[data-review-account]')).map((row) => {
      const sel = row.querySelector('[data-review-account-platform]');
      const idInput = row.querySelector('[data-review-account-id]');
      const storeInput = row.querySelector('[data-review-account-store]');
      const sis = row.querySelector('[data-review-account-sis]');
      const sisArea = row.querySelector('[data-review-account-sis-stores]');
      return {
        platform: (sel && sel.value === 'coupang') ? 'coupang' : 'baemin',
        account_id: idInput ? String(idInput.value || '').trim() : '',
        store_name: storeInput ? String(storeInput.value || '').trim() : '',
        shop_in_shop: Boolean(sis && sis.checked),
        shop_in_shop_stores: sisArea ? String(sisArea.value || '').trim() : ''
      };
    });
  }

  /* ----- 매장 자동 불러오기 (연동 서버 WORKER_API_URL · 비밀번호는 요청 때만 메모리에서 사용) ----- */
  const REVIEW_WORKER_MESSAGES = {
    unauthorized: '로그인이 필요해요. 다시 로그인해 주세요.',
    invalid_token: '로그인이 만료됐어요. 다시 로그인해 주세요.',
    subscription_required: '구독권이 필요해요. 오픈카톡으로 문의해 주세요.',
    captcha_required: '보안문자(캡차) 또는 2단계 인증이 떠 자동 로그인을 할 수 없어요. 잠시 후 다시 시도하거나 매장명을 직접 입력해 주세요.',
    invalid_credentials: '아이디 또는 비밀번호가 맞지 않아요. 다시 확인해 주세요.',
    validation_error: '아이디와 비밀번호를 다시 확인해 주세요.',
    consent_required: '계정 연동 동의가 필요해요.',
    parse_failed: '로그인은 됐지만 매장 목록을 찾지 못했어요. 매장명을 직접 입력해 주세요.',
    timeout: '매장 정보를 불러오는 시간이 너무 오래 걸려요. 잠시 후 다시 시도해 주세요.',
    blocked: '플랫폼에서 자동 접속을 막았어요. 잠시 후 다시 시도해 주세요.',
    network: '연동 서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.'
  };

  function workerApiUrl() {
    const raw = String(CFG.WORKER_API_URL || '').trim();
    return raw.replace(/\/+$/, '');
  }

  // 행의 비밀번호 입력칸을 즉시 비우고 다시 가림 상태로 되돌립니다.
  function clearReviewRowPassword(row) {
    if (!row) return;
    const pwInput = row.querySelector('[data-review-account-pw]');
    if (!pwInput) return;
    pwInput.value = '';
    const wrap = pwInput.closest('.pw-field');
    if (wrap) {
      const toggle = wrap.querySelector('.pw-toggle');
      if (pwInput.type !== 'password') pwInput.type = 'password';
      applyPasswordToggleState(toggle, false);
    }
  }

  function setReviewFetchStatus(row, kind, text) {
    const el = row ? row.querySelector('[data-review-account-fetch-status]') : null;
    if (!el) return;
    if (!text) {
      el.hidden = true;
      el.textContent = '';
      el.className = 'review-fetch-status';
      return;
    }
    el.hidden = false;
    el.textContent = text;
    el.className = `review-fetch-status is-${kind}`;
  }

  function setReviewFetchLoading(row, loading) {
    const btn = row ? row.querySelector('[data-review-account-fetch]') : null;
    if (!btn) return;
    row.classList.toggle('is-fetching', Boolean(loading));
    btn.disabled = Boolean(loading);
    btn.setAttribute('aria-busy', loading ? 'true' : 'false');
    const label = btn.querySelector('.review-fetch-label');
    if (label) label.textContent = loading ? '매장 확인 중…' : '매장 자동 불러오기';
  }

  async function fetchStoresFromWorker(row) {
    if (!row) return;
    const s = state.session;
    if (!s) {
      toast('로그인 후 이용할 수 있어요');
      return;
    }
    const sel = row.querySelector('[data-review-account-platform]');
    const idInput = row.querySelector('[data-review-account-id]');
    const pwInput = row.querySelector('[data-review-account-pw]');
    const storeInput = row.querySelector('[data-review-account-store]');
    const sis = row.querySelector('[data-review-account-sis]');
    const sisBox = row.querySelector('.review-account-sis-box');
    const sisArea = row.querySelector('[data-review-account-sis-stores]');
    if (!sel || !idInput || !pwInput) return;

    const platform = sel.value === 'coupang' ? 'coupang' : 'baemin';
    const loginId = String(idInput.value || '').trim();
    const password = String(pwInput.value || '');
    row.classList.remove('is-invalid');

    if (!loginId) {
      setReviewFetchStatus(row, 'error', '아이디를 먼저 입력해 주세요.');
      try { idInput.focus(); } catch (e) { /* noop */ }
      return;
    }
    if (!password) {
      setReviewFetchStatus(row, 'error', '비밀번호를 입력해 주세요.');
      try { pwInput.focus(); } catch (e) { /* noop */ }
      return;
    }

    const base = workerApiUrl();
    if (!base) {
      // 연동 서버 주소가 없으면 성공으로 꾸미지 않고 정직하게 안내만 합니다.
      setReviewFetchStatus(row, 'info', '연동 서버 주소가 아직 연결되지 않았어요. 배포된 서버 주소를 config.js의 WORKER_API_URL에 입력하면 자동으로 매장을 불러옵니다.');
      toast('연동 서버 주소(WORKER_API_URL)가 아직 설정되지 않았어요.');
      return;
    }
    if (row.classList.contains('is-fetching')) return;

    setReviewFetchLoading(row, true);
    setReviewFetchStatus(row, '', '');

    const token = s.token || '';
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => { try { ctrl.abort(); } catch (e) { /* noop */ } }, 60000) : null;
    let res = null;
    let data = null;
    let networkError = false;
    try {
      res = await fetch(`${base}/api/stores/discover`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ platform, login_id: loginId, password }),
        signal: ctrl ? ctrl.signal : undefined
      });
      try { data = await res.json(); } catch (e) { data = null; }
    } catch (err) {
      // 비밀번호나 토큰은 오류 로그에도 남기지 않습니다.
      networkError = true;
    } finally {
      if (timer) clearTimeout(timer);
      setReviewFetchLoading(row, false);
    }

    if (networkError) {
      setReviewFetchStatus(row, 'error', REVIEW_WORKER_MESSAGES.network);
      return;
    }
    if (!res || !res.ok || !data || data.ok !== true) {
      const code = (data && data.error) ? String(data.error) : (res && res.status === 401 ? 'unauthorized' : 'network');
      const msg = REVIEW_WORKER_MESSAGES[code] || (data && data.message) || '매장 정보를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.';
      setReviewFetchStatus(row, 'error', msg);
      if (code === 'invalid_token' || code === 'unauthorized') toast(msg, 'error');
      // 구독권이 없으면 인라인 문구만 띄우지 않고 구독권/오픈카톡 안내 팝업도 함께 띄웁니다 (v2.13.1)
      if (code === 'subscription_required') openSubscriptionPopup();
      return;
    }

    const stores = Array.isArray(data.stores) ? data.stores.filter((x) => x && x.name) : [];
    const names = stores.map((x) => String(x.name).trim()).filter(Boolean);
    if (!names.length) {
      setReviewFetchStatus(row, 'warn', '매장을 찾지 못했어요. 매장명을 직접 입력해 주세요.');
      return;
    }
    const multi = names.length > 1;
    if (storeInput) {
      storeInput.value = (multi ? names.join(', ') : names[0]).slice(0, 80);
    }
    if (sis) sis.checked = multi;
    if (sisBox) sisBox.hidden = !multi;
    if (sisArea) sisArea.value = multi ? `${names.join(', ')} — ${names.length}곳`.slice(0, 200) : '';

    // 성공: 비밀번호 입력칸을 즉시 비우고 다시 가림 상태로 되돌립니다.
    clearReviewRowPassword(row);
    setReviewFetchStatus(row, 'success', `매장 ${names.length}곳 자동 조회 완료`);
    toast(`매장 ${names.length}곳을 불러왔어요`);
  }

  /* ----- 동의 배지 · 오류 · 전문 모달 ----- */
  function updateReviewConsentBadge() {
    const badge = $('reviewConsentBadge');
    if (!badge) return;
    const set = reviewUi.settings || {};
    if (set.consent_agreed) {
      badge.hidden = false;
      badge.textContent = set.consent_agreed_at ? `동의 완료 (${formatKstDateTime(set.consent_agreed_at)})` : '동의 완료';
    } else {
      badge.hidden = true;
    }
  }

  function showConsentError(msg) {
    const err = $('reviewConsentError');
    if (err) {
      err.textContent = msg;
      err.hidden = false;
    }
    const box = $('reviewConsentBox');
    if (box) {
      box.classList.remove('shake');
      void box.offsetWidth;
      box.classList.add('shake');
      if (box.scrollIntoView) box.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
    const cb = $('reviewConsentAgree');
    if (cb) cb.focus({ preventScroll: true });
  }

  function hideConsentError() {
    const err = $('reviewConsentError');
    if (err) {
      err.hidden = true;
      err.textContent = '';
    }
    const box = $('reviewConsentBox');
    if (box) box.classList.remove('shake');
  }

  function openConsentModal() {
    const overlay = $('consentOverlay');
    if (!overlay) return;
    const body = $('consentBody');
    if (body) body.scrollTop = 0;
    openOverlay(overlay);
  }

  function closeConsentModal() {
    const overlay = $('consentOverlay');
    if (overlay && !overlay.hidden) closeOverlay(overlay);
  }

  function fillReviewForm() {
    const set = reviewUi.settings;
    if (!set) return;
    const enabled = $('reviewAutoEnabled');
    if (enabled) enabled.checked = set.enabled;
    const comp = $('reviewAutoComplaints');
    if (comp) comp.checked = set.reply_complaints;
    renderReviewAccountRows(linkedAccountsFromSettings(set));
    const consent = $('reviewConsentAgree');
    if (consent) consent.checked = Boolean(set.consent_agreed);
    hideConsentError();
    document.querySelectorAll('#reviewTones .review-tone-btn').forEach((b) => {
      const on = b.dataset.reviewTone === set.tone;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-checked', String(on));
    });
    updateReviewSwitchUI();
    updateReviewConsentBadge();
  }

  function renderReviewAutoPanel() {
    const panel = $('reviewAutoPanel');
    if (!panel) return;
    const onTab = state.category === REVIEW_AUTO_TAB && Boolean(state.session);
    panel.hidden = !onTab;
    if (!onTab) {
      // 탭을 벗어나면 화면에 남아 있던 비밀번호도 즉시 비웁니다.
      const accList = $('reviewAccountList');
      if (accList) accList.querySelectorAll('[data-review-account]').forEach(clearReviewRowPassword);
      return;
    }
    const loading = $('reviewAutoLoading');
    const lockedEl = $('reviewAutoLocked');
    const activeEl = $('reviewAutoActive');
    const errEl = $('reviewAutoError');
    const sub = reviewUi.sub || {};
    const set = reviewUi.settings;
    const showActive = reviewUi.loaded && !reviewUi.loading && !reviewUi.locked && Boolean(set) && !reviewUi.error;
    if (loading) loading.hidden = reviewUi.loaded && !reviewUi.loading;
    if (lockedEl) lockedEl.hidden = !(reviewUi.loaded && !reviewUi.loading && reviewUi.locked && !reviewUi.error);
    if (activeEl) activeEl.hidden = !showActive;
    if (errEl) {
      errEl.hidden = !reviewUi.error;
      errEl.textContent = reviewUi.error || '';
    }
    if (!showActive) return;
    const badge = $('reviewSubBadge');
    if (badge) {
      badge.textContent = reviewSubscriptionBadgeText(sub);
      badge.className = 'sub-badge ' + (sub.is_owner ? 'sub-badge--owner' : sub.active ? 'sub-badge--active' : 'sub-badge--expired');
    }
    const accList = linkedAccountsFromSettings(set);
    const sisList = accList.filter((a) => a.shop_in_shop);
    const connBadge = $('reviewConnBadge');
    if (connBadge) {
      connBadge.hidden = false;
      connBadge.textContent = reviewConnBadgeText(set.connection_status, sisList.length > 0);
      connBadge.className = 'sub-badge sub-badge--conn-' + set.connection_status;
    }
    const sisBadge = $('reviewSisBadge');
    if (sisBadge) {
      if (sisList.length) {
        sisBadge.hidden = false;
        const stores = sisList.map((a) => a.shop_in_shop_stores).filter(Boolean).join(', ').trim();
        sisBadge.textContent = stores ? `샵인샵 · ${stores}` : '샵인샵 · 매장 확인 중';
        sisBadge.className = 'sub-badge sub-badge--sis';
      } else {
        sisBadge.hidden = true;
      }
    }
    const accBadge = $('reviewAccountsBadge');
    if (accBadge) {
      if (accList.length) {
        const bm = accList.filter((a) => a.platform === 'baemin').length;
        const cp = accList.filter((a) => a.platform === 'coupang').length;
        accBadge.hidden = false;
        accBadge.textContent = `계정 ${accList.length}개 · 배민 ${bm} · 쿠팡 ${cp}`;
      } else {
        accBadge.hidden = true;
      }
    }
    updateReviewConsentBadge();
    const status = $('reviewAutoStatus');
    if (status) status.textContent = set.updated_at ? `마지막 저장 ${formatKstDateTime(set.updated_at)}` : '아직 저장한 설정이 없어요.';
  }

  function openSubscriptionPopup() {
    const overlay = $('subOverlay');
    if (!overlay) return;
    const go = $('subGoBtn');
    if (go) go.setAttribute('href', SUB_OPEN_KAKAO_URL);
    openOverlay(overlay);
  }

  async function loadReviewAutoTab(opts) {
    const o = opts || {};
    const s = state.session;
    if (!s || state.category !== REVIEW_AUTO_TAB) return;
    const seq = ++reviewUi.seq;
    reviewUi.loading = true;
    reviewUi.error = '';
    renderReviewAutoPanel();
    let res;
    try {
      res = await api.getReviewAutoSettingsAs(PREVIEW_MODE ? s : s.token);
    } catch (err) {
      if (seq !== reviewUi.seq) return;
      console.warn('[사장님 톡] 리뷰 자동 답글 설정을 불러오지 못했어요', err);
      reviewUi.loading = false;
      reviewUi.loaded = true;
      reviewUi.locked = false;
      reviewUi.settings = null;
      reviewUi.sub = null;
      reviewUi.error = isSchemaMissingError(err)
        ? '리뷰 자동 답글 기능을 서버에서 불러오지 못했어요. 잠시 후 다시 시도해 주세요.'
        : '구독권 상태를 확인하지 못했어요. 잠시 후 다시 시도해 주세요.';
      renderReviewAutoPanel();
      return;
    }
    if (seq !== reviewUi.seq) return;
    if (!state.session || state.category !== REVIEW_AUTO_TAB) return;
    reviewUi.loading = false;
    reviewUi.loaded = true;
    if (res && res.ok) {
      reviewUi.locked = false;
      reviewUi.error = '';
      reviewUi.sub = {
        active: true,
        is_owner: Boolean(res.is_owner),
        expires_date: res.expires_date || null,
        days_left: (res.days_left === undefined || res.days_left === null) ? null : Number(res.days_left),
        subscription_expires_at: res.subscription_expires_at || null
      };
      reviewUi.settings = normalizeReviewSettings(res.settings);
      renderReviewAutoPanel();
      fillReviewForm();
      return;
    }
    if (res && res.error === 'subscription_required') {
      reviewUi.locked = true;
      reviewUi.error = '';
      reviewUi.settings = null;
      reviewUi.sub = {
        active: false,
        is_owner: Boolean(res.is_owner),
        expires_date: res.expires_date || null,
        days_left: (res.days_left === undefined || res.days_left === null) ? null : Number(res.days_left),
        subscription_expires_at: res.subscription_expires_at || null
      };
      renderReviewAutoPanel();
      if (o.showPopup !== false) openSubscriptionPopup();
      return;
    }
    reviewUi.locked = false;
    reviewUi.settings = null;
    reviewUi.sub = null;
    reviewUi.error = (res && res.error === 'invalid_token')
      ? '로그인이 만료됐어요. 다시 로그인해 주세요.'
      : '리뷰 자동 답글 설정을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.';
    renderReviewAutoPanel();
  }

  async function saveReviewAutoSettings() {
    const s = state.session;
    if (!s || reviewUi.saving) return;
    if (reviewUi.locked) {
      openSubscriptionPopup();
      return;
    }
    const rows = collectReviewAccountRows();
    const incomplete = rows.find((r) => !r.account_id && (r.store_name || r.shop_in_shop || r.shop_in_shop_stores));
    if (incomplete) {
      const idx = rows.indexOf(incomplete) + 1;
      toast(`계정 ${idx}의 아이디가 비어 있어요. 아이디를 입력하거나 행을 삭제해 주세요.`, 'error');
      const list = $('reviewAccountList');
      const rowEl = list ? list.querySelectorAll('[data-review-account]')[idx - 1] : null;
      const idInput = rowEl ? rowEl.querySelector('[data-review-account-id]') : null;
      if (rowEl) rowEl.classList.add('is-invalid');
      if (idInput) idInput.focus();
      return;
    }
    const accounts = rows.filter((r) => r.account_id).slice(0, MAX_REVIEW_ACCOUNTS);
    const hasIds = accounts.length > 0;
    const consentEl = $('reviewConsentAgree');
    const consentAgreed = Boolean(consentEl && consentEl.checked);
    if (hasIds && !consentAgreed) {
      showConsentError('계정을 등록하려면 [필수] 계정 연동 및 유의사항에 동의해 주세요.');
      toast('계정 연동 및 유의사항에 동의해 주세요.', 'error');
      return;
    }
    hideConsentError();
    const legacy = legacyFieldsFromAccounts(accounts);
    const activeTone = document.querySelector('#reviewTones .review-tone-btn.is-active');
    const input = {
      enabled: Boolean($('reviewAutoEnabled') && $('reviewAutoEnabled').checked),
      tone: activeTone ? activeTone.dataset.reviewTone : 'warm',
      replyComplaints: Boolean($('reviewAutoComplaints') && $('reviewAutoComplaints').checked),
      storeNames: legacy.store_names,
      baeminId: legacy.baemin_id,
      coupangId: legacy.coupang_id,
      isShopInShop: legacy.is_shop_in_shop,
      shopInShopStores: legacy.shop_in_shop_stores,
      linkedAccounts: accounts.map((r) => ({
        platform: r.platform,
        account_id: r.account_id,
        store_name: r.store_name,
        shop_in_shop: r.shop_in_shop,
        shop_in_shop_stores: r.shop_in_shop ? r.shop_in_shop_stores : ''
      })),
      consentAgreed,
      consentVersion: REVIEW_CONSENT_VERSION
    };
    const btn = $('reviewAutoSaveBtn');
    reviewUi.saving = true;
    if (btn) { btn.disabled = true; btn.textContent = '저장 중…'; }
    try {
      const res = await api.saveReviewAutoSettingsAs(PREVIEW_MODE ? s : s.token, input);
      if (res && res.ok) {
        reviewUi.settings = normalizeReviewSettings(res.settings);
        if (res.days_left !== undefined && res.days_left !== null) {
          reviewUi.sub = Object.assign({}, reviewUi.sub || {}, { days_left: Number(res.days_left), expires_date: res.expires_date || (reviewUi.sub && reviewUi.sub.expires_date) || null });
        }
        renderReviewAutoPanel();
        fillReviewForm();
        const conn = reviewUi.settings.connection_status;
        if (conn === 'pending') toast('연동 요청을 저장했어요 · 자동 리뷰 답글 실행은 연동 요청(준비) 단계예요');
        else toast('리뷰 자동 답글 설정을 저장했어요');
      } else if (res && res.error === 'consent_required') {
        showConsentError('계정을 등록하려면 [필수] 계정 연동 및 유의사항에 동의해 주세요.');
        toast('계정 연동 및 유의사항에 동의해 주세요.', 'error');
      } else if (res && res.error === 'subscription_required') {
        reviewUi.locked = true;
        reviewUi.settings = null;
        reviewUi.sub = Object.assign({}, reviewUi.sub || {}, { active: false, expires_date: res.expires_date || null, days_left: null });
        renderReviewAutoPanel();
        openSubscriptionPopup();
        toast('구독권이 필요해요. 오픈카톡으로 문의해 주세요.', 'error');
      } else {
        toast(res && res.error === 'invalid_token' ? '로그인이 만료됐어요. 다시 로그인해 주세요.' : '설정을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.', 'error');
      }
    } catch (err) {
      console.warn('[사장님 톡] 리뷰 자동 답글 설정을 저장하지 못했어요', err);
      toast(isSchemaMissingError(err) ? '아직 서버 설정이 준비되지 않았어요. 잠시 후 다시 시도해 주세요.' : '설정을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.', 'error');
    } finally {
      reviewUi.saving = false;
      if (btn) { btn.disabled = false; btn.textContent = '연동 요청 · 설정 저장'; }
    }
  }

  /* ===================== 구독권 관리 (관리자 · 회원·권한 관리 모달) ===================== */
  function subscriptionStatusOf(row) {
    if (row.level === 'owner' || row.subscriptionIsOwner) return { cls: 'owner', text: '관리자 기본 활성' };
    const exp = row.subscriptionExpiresAt;
    if (!exp) return { cls: 'none', text: '미구독' };
    const dateStr = row.subscriptionDate || kstDateStr(exp);
    const active = (row.subscriptionActive !== undefined && row.subscriptionActive !== null)
      ? Boolean(row.subscriptionActive)
      : (new Date(exp).getTime() > Date.now());
    if (!active) return { cls: 'expired', text: `만료 (${dateStr})` };
    let days = row.subscriptionDaysLeft;
    if (days === undefined || days === null) days = daysBetweenDateStr(kstTodayStr(), dateStr);
    return { cls: 'active', text: `구독중 · D-${days} (${dateStr}까지)` };
  }

  function subFailureMessage(reason) {
    if (reason === 'forbidden') return '관리자 권한이 있는 계정만 구독권을 바꿀 수 있어요.';
    if (reason === 'not_found') return '없는 회원이에요.';
    if (reason === 'db_setup') return '서버 DB에 구독권 기능이 아직 없어요. Supabase SQL Editor에서 boss-talk-subscription-migration.sql을 실행해 주세요.';
    return '구독권을 변경하지 못했어요. 잠시 후 다시 시도해 주세요.';
  }

  async function setSubscriptionAction(userId, expiresIso, opts) {
    const o = opts || {};
    if (!ensureActiveSession()) return { ok: false, reason: 'expired' };
    const id = normalizeUserId(userId);
    if (!id) return { ok: false, reason: 'not_found' };
    const s = state.session;
    if (!s) return { ok: false, reason: 'forbidden' };
    const note = (o.note === undefined) ? null : o.note;
    try {
      const res = PREVIEW_MODE
        ? await api.setAccountSubscriptionAsAdmin(s, id, expiresIso || null, note)
        : await api.setAccountSubscriptionAsAdmin(s.token, id, expiresIso || null, note);
      if (res && res.ok) {
        if (PREVIEW_MODE) renderRoleList();
        else await loadAccountsFromServer();
        if (state.session && normalizeUserId(state.session.userId) === id && state.category === REVIEW_AUTO_TAB) {
          loadReviewAutoTab({ showPopup: false });
        }
        return { ok: true, res };
      }
      return { ok: false, reason: (res && res.reason) || 'unknown' };
    } catch (err) {
      console.warn('[사장님 톡] 구독권을 변경하지 못했어요', err);
      return { ok: false, reason: isSchemaMissingError(err) ? 'db_setup' : 'network' };
    }
  }

  async function handleSubscriptionAction(action, btn) {
    const id = normalizeUserId(btn.dataset.userId);
    if (!id) return;
    if (isOwnerId(id)) {
      toast('최고 관리자는 만료일과 관계없이 항상 활성 상태예요.', 'error');
      return;
    }
    if (action === 'sub-save') {
      const rowEl = btn.closest('.role-row');
      const input = rowEl ? rowEl.querySelector('input[data-sub-date]') : null;
      const dateStr = input ? String(input.value || '').trim() : '';
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
        toast('구독 만료 날짜를 먼저 골라 주세요.', 'error');
        if (input) input.focus();
        return;
      }
      const res = await setSubscriptionAction(id, kstEndOfDayIso(dateStr), { note: null });
      if (res.ok) toast(`@${id} 구독 만료일을 ${dateStr}까지로 저장했어요`);
      else toast(subFailureMessage(res.reason), 'error');
      return;
    }
    if (action === 'sub-extend') {
      const cur = String(btn.dataset.subExpires || '');
      const curMs = cur ? new Date(cur).getTime() : NaN;
      const future = Number.isFinite(curMs) && curMs > Date.now();
      const baseDate = future ? (btn.dataset.subDate || kstDateStr(cur)) : kstTodayStr();
      const nextDate = addDaysToDateStr(baseDate, 30);
      if (!nextDate) { toast('날짜를 계산하지 못했어요.', 'error'); return; }
      const res = await setSubscriptionAction(id, kstEndOfDayIso(nextDate), { note: null });
      if (res.ok) toast(`@${id} 구독을 30일 연장했어요 (${nextDate}까지)`);
      else toast(subFailureMessage(res.reason), 'error');
      return;
    }
    if (action === 'sub-expire') {
      const res = await setSubscriptionAction(id, new Date().toISOString(), { note: null });
      if (res.ok) toast(`@${id} 구독을 만료 처리했어요`);
      else toast(subFailureMessage(res.reason), 'error');
    }
  }

  /* ===================== 게시판 관리 (관리자) =====================
     · 미리보기 모드: localStorage(미리보기 DB).boards
     · Supabase 모드: public.boards SELECT + add_board_as_admin / delete_board_as_admin RPC
     · boards 테이블이 아직 없으면(PGRST205) 기본 게시판으로 안전 폴백 */
  function boardFailureMessage(reason) {
    if (reason === 'forbidden') return '관리자 권한이 있는 계정만 게시판을 바꿀 수 있어요.';
    if (reason === 'invalid_name') return '게시판 이름은 1~12자로 입력해 주세요.';
    if (reason === 'locked') return '고정 탭 이름은 게시판으로 쓸 수 없어요.';
    if (reason === 'duplicate') return '이미 있는 게시판 이름이에요.';
    if (reason === 'not_found') return '이미 삭제된 게시판이에요.';
    if (reason === 'invalid_parent') return '자기 자신이나 하위 메뉴를 상위 메뉴로 고를 수 없어요.';
    if (reason === 'parent_not_found') return '상위 메뉴를 찾을 수 없어요. 새로고침 후 다시 시도해 주세요.';
    if (reason === 'max_depth_exceeded') return '하위 메뉴는 최대 3단계까지 만들 수 있어요. 하위 메뉴가 있는 메뉴는 더 깊은 곳으로 옮길 수 없어요.';
    if (reason === 'has_children') return '하위 메뉴가 있는 게시판은 삭제할 수 없어요. 하위 메뉴를 먼저 정리해 주세요.';
    if (reason === 'invalid_board_type') return '게시판 유형을 다시 골라 주세요.';
    if (reason === 'invalid_max_images') return '최대 이미지 개수는 1~20장 사이로 정해 주세요.';
    if (reason === 'invalid_role') return '등급을 다시 골라 주세요. (글쓰기·댓글은 일반 회원 이상)';
    if (reason === 'db_setup') return '서버 DB에 게시판 저장소가 아직 없어요. Supabase SQL Editor에서 boss-talk-board-image-perm-migration.sql을 실행해 주세요.';
    return '게시판을 바꾸지 못했어요. 잠시 후 다시 시도해 주세요.';
  }

  /* ===================== v2.15.0 게시판 상세 설정 UI ===================== */
  const MAX_BOARD_IMAGES = 20;
  function boardTypeBadgeText(board) {
    const meta = boardTypeMeta(board && board.board_type);
    if (meta.value === 'image') return `${meta.icon} ${meta.badge} · 최대 ${board.max_images}장`;
    if (meta.value === 'link') return `${meta.icon} ${meta.badge}`;
    if (meta.value === 'chat') return `${meta.icon} ${meta.badge}`;
    if (meta.value === 'files') return `${meta.icon} ${meta.badge}`;
    if (meta.value === 'recipe') return `${meta.icon} ${meta.badge}`;
    if (meta.value === 'cost') return `${meta.icon} ${meta.badge}`;
    if (meta.value === 'ingredient') return `${meta.icon} ${meta.badge}`;
    return `${meta.icon} ${meta.badge}`;
  }
  function boardPermSummary(board) {
    const r = board.read_role || 'member';
    const w = board.write_role || 'member';
    const c = board.comment_role || 'member';
    const parts = [
      `읽기 ${BT_ROLE_SHORT[r] || r}`,
      `쓰기 ${BT_ROLE_SHORT[w] || w}`,
      `댓글 ${BT_ROLE_SHORT[c] || c}`,
      `이미지 최대 ${board.max_images || 5}장`,
      board.allow_files ? '파일 첨부' : '파일 없음'
    ];
    return parts.join(' · ');
  }
  function buildRoleSelect(id, value, roles, ariaLabel) {
    const sel = document.createElement('select');
    sel.id = id;
    sel.className = 'input board-settings-select';
    sel.setAttribute('aria-label', ariaLabel);
    roles.forEach((r) => {
      const o = document.createElement('option');
      o.value = r;
      o.textContent = BT_ROLE_LABEL[r] || r;
      sel.append(o);
    });
    sel.value = roles.includes(value) ? value : roles[0];
    return sel;
  }
  function buildTypeSelect(id, value, ariaLabel) {
    const sel = document.createElement('select');
    sel.id = id;
    sel.className = 'input board-settings-select';
    sel.setAttribute('aria-label', ariaLabel);
    BOARD_TYPES.forEach((t) => {
      const o = document.createElement('option');
      o.value = t.value;
      o.textContent = `${t.icon} ${t.label}`;
      sel.append(o);
    });
    sel.value = normalizeBoardType(value);
    return sel;
  }
  function buildMaxImagesField(id, value) {
    const wrap = div('board-stepper');
    const minus = document.createElement('button');
    minus.type = 'button';
    minus.className = 'board-step-btn';
    minus.dataset.boardStep = '-';
    minus.dataset.boardStepTarget = id;
    minus.textContent = '−';
    minus.setAttribute('aria-label', '이미지 개수 줄이기');
    const input = document.createElement('input');
    input.id = id;
    input.className = 'input board-step-input';
    input.type = 'number';
    input.min = '1';
    input.max = String(MAX_BOARD_IMAGES);
    input.inputMode = 'numeric';
    input.value = String(Math.max(1, Math.min(MAX_BOARD_IMAGES, Number(value) || 5)));
    input.setAttribute('aria-label', '최대 이미지 개수 (1~20장)');
    const plus = document.createElement('button');
    plus.type = 'button';
    plus.className = 'board-step-btn';
    plus.dataset.boardStep = '+';
    plus.dataset.boardStepTarget = id;
    plus.textContent = '+';
    plus.setAttribute('aria-label', '이미지 개수 늘리기');
    wrap.append(minus, input, plus);
    return wrap;
  }

  function buildBoardSettingsRow(board) {
    const li = document.createElement('li');
    li.className = 'board-row board-row--settings';
    li.dataset.boardName = board.name;
    const label = labelOf(board.name);
    const form = document.createElement('form');
    form.className = 'board-settings-form';
    form.dataset.boardSettingsForm = board.name;
    form.noValidate = true;

    const head = div('board-settings-head');
    head.append(span('board-row-title', `‘${label}’ 상세 설정`));
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'btn btn-quiet btn-sm board-settings-cancel';
    cancel.dataset.boardAction = 'settings-cancel';
    cancel.dataset.boardName = board.name;
    cancel.textContent = '닫기';
    head.append(cancel);

    const grid = div('board-settings-grid');
    const field = (cap, node) => {
      const lab = document.createElement('label');
      lab.className = 'board-field board-settings-field';
      lab.append(span('board-field-cap', cap), node);
      return lab;
    };
    const typeSel = buildTypeSelect('boardSettingsType', board.board_type, `${label} 게시판 유형`);
    const maxField = buildMaxImagesField('boardSettingsMaxImages', board.max_images);
    const maxFieldLab = field('최대 이미지 개수 (1~20장)', maxField);
    const readSel = buildRoleSelect('boardSettingsReadRole', board.read_role, BT_READ_ROLES, `${label} 읽기 가능 등급`);
    const writeSel = buildRoleSelect('boardSettingsWriteRole', board.write_role, BT_WRITE_ROLES, `${label} 글쓰기 가능 등급`);
    const commentSel = buildRoleSelect('boardSettingsCommentRole', board.comment_role, BT_WRITE_ROLES, `${label} 댓글쓰기 가능 등급`);
    const filesLab = document.createElement('label');
    filesLab.className = 'board-check board-settings-files';
    filesLab.htmlFor = 'boardSettingsAllowFiles';
    const filesBox = document.createElement('input');
    filesBox.type = 'checkbox';
    filesBox.id = 'boardSettingsAllowFiles';
    filesBox.checked = Boolean(board.allow_files) || board.board_type === 'files';
    const filesText = document.createElement('span');
    filesText.className = 'board-check-text';
    filesText.textContent = '파일 첨부 허용';
    const filesSmall = document.createElement('small');
    filesSmall.textContent = '자료실 유형이면 항상 켜져요';
    filesLab.append(filesBox, filesText, filesSmall);

    maxFieldLab.id = 'boardSettingsMaxImagesField';
    maxFieldLab.classList.add('board-field-max-images');
    grid.append(
      field('게시판 유형', typeSel),
      maxFieldLab,
      field('읽기 가능 등급', readSel),
      field('글쓰기 가능 등급', writeSel),
      field('댓글쓰기 가능 등급', commentSel),
      filesLab
    );
    // v2.20.0 최대 이미지 개수 칸은 '이미지 갤러리' 유형일 때만 보이고, 다른 유형을 고르면 숨깁니다 (저장값은 유지)
    const syncSettingsMaxField = () => {
      const show = normalizeBoardType(typeSel.value) === 'image';
      maxFieldLab.hidden = !show;
      maxFieldLab.style.display = show ? '' : 'none';
    };
    typeSel.addEventListener('change', () => {
      if (typeSel.value === 'files') { filesBox.checked = true; filesBox.disabled = true; }
      else filesBox.disabled = false;
      syncSettingsMaxField();
    });
    if (typeSel.value === 'files') filesBox.disabled = true;
    syncSettingsMaxField();

    const foot = div('board-settings-foot');
    const err = document.createElement('p');
    err.className = 'field-error';
    err.dataset.boardSettingsError = '1';
    err.setAttribute('role', 'alert');
    const save = document.createElement('button');
    save.type = 'submit';
    save.className = 'btn btn-primary btn-sm board-settings-save';
    save.textContent = '저장';
    foot.append(err, save);

    form.append(head, grid, foot);
    li.append(form);
    return li;
  }

  function startBoardSettings(name) {
    if (!ensureActiveSession()) return;
    if (!isAdminUser()) {
      toast('관리자 권한이 있는 계정만 게시판 설정을 바꿀 수 있어요.', 'error');
      return;
    }
    if (state.boardFallback) {
      toast(boardFailureMessage('db_setup'), 'error');
      return;
    }
    state.boardSettingsKey = name;
    state.renamingKey = null;
    renderBoardList();
    setTimeout(() => {
      const form = document.querySelector(`form[data-board-settings-form]`);
      if (form && !$('boardOverlay').hidden) {
        const first = form.querySelector('select');
        if (first) first.focus({ preventScroll: true });
      }
    }, 30);
  }

  function cancelBoardSettings() {
    const key = state.boardSettingsKey;
    state.boardSettingsKey = null;
    renderBoardList();
    if (!key) return;
    const btn = Array.from($('boardOverlay').querySelectorAll('button[data-board-action="settings"]'))
      .find((b) => b.dataset.boardName === key);
    if (btn && !btn.disabled) btn.focus({ preventScroll: true });
  }

  async function handleBoardSettingsSubmit(event) {
    const form = event.target;
    if (!form || !form.dataset || !form.dataset.boardSettingsForm) return;
    event.preventDefault();
    if (!ensureActiveSession()) return;
    const name = form.dataset.boardSettingsForm;
    const errEl = form.querySelector('[data-board-settings-error]');
    const saveBtn = form.querySelector('.board-settings-save');
    const fail = (msg) => { if (errEl) errEl.textContent = msg; };
    if (errEl) errEl.textContent = '';
    if (state.boardUpdating || state.boardLoading || state.boardReordering || state.boardFallback) return;
    const board = boardByName(name);
    if (!board) { fail(boardFailureMessage('not_found')); return; }
    const type = normalizeBoardType(form.querySelector('#boardSettingsType') ? form.querySelector('#boardSettingsType').value : board.board_type);
    const maxImages = Number(form.querySelector('#boardSettingsMaxImages') ? form.querySelector('#boardSettingsMaxImages').value : board.max_images);
    if (!Number.isFinite(maxImages) || maxImages < 1 || maxImages > MAX_BOARD_IMAGES) {
      fail(boardFailureMessage('invalid_max_images'));
      return;
    }
    const readRole = validRole(form.querySelector('#boardSettingsReadRole').value, true);
    const writeRole = validRole(form.querySelector('#boardSettingsWriteRole').value, false);
    const commentRole = validRole(form.querySelector('#boardSettingsCommentRole').value, false);
    if (!readRole || !writeRole || !commentRole) { fail(boardFailureMessage('invalid_role')); return; }
    const allowBox = form.querySelector('#boardSettingsAllowFiles');
    const allowFiles = type === 'files' ? true : Boolean(allowBox && allowBox.checked);
    const settings = {
      board_type: type,
      max_images: Math.round(maxImages),
      allow_files: allowFiles,
      read_role: readRole,
      write_role: writeRole,
      comment_role: commentRole
    };
    const previous = state.boards.map((b) => Object.assign({}, b));
    state.boardUpdating = true;
    state.boards = state.boards.map((b) => (b.name === name ? normalizeBoardRow(Object.assign({}, b, settings)) : b));
    if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = '저장 중…'; }
    try {
      const sess = state.session;
      const res = PREVIEW_MODE
        ? await api.updateBoardAsAdmin(sess, name, settings)
        : await api.updateBoardAsAdmin(sess && sess.token, name, settings);
      if (!res || !res.ok) {
        state.boards = previous;
        fail(boardFailureMessage((res && res.reason) || 'unknown'));
        return;
      }
      const raw = res.board || Object.assign({}, board, settings);
      state.boards = sortBoards(state.boards.map((b) => (b.name === name ? normalizeBoardRow(Object.assign({}, b, raw)) : b)));
      state.boardSettingsKey = null;
      state.boardUpdating = false;
      refreshBoardViews();
      renderFeed({ animate: false });
      toast(`‘${labelOf(name)}’ 게시판 설정을 저장했어요`);
    } catch (ex) {
      console.warn('[사장님 톡] 게시판 설정을 저장하지 못했어요', ex);
      state.boards = previous;
      fail(boardFailureMessage(isSchemaMissingError(ex) ? 'db_setup' : 'network'));
    } finally {
      state.boardUpdating = false;
      if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = '저장'; }
    }
  }

  /* ----- 새 게시판 추가 폼: 유형 카드 · 이미지 개수 · 등급 ----- */
  // v2.20.0 최대 이미지 개수 칸은 '이미지 갤러리'(image) 유형일 때만 보입니다 (숨겨도 저장값은 5 유지)
  function syncBoardAddMaxImagesVisibility() {
    const show = normalizeBoardType(state.boardAddType) === 'image';
    const input = $('boardMaxImagesInput');
    const lab = input ? input.closest('.board-field') : null;
    if (lab) { lab.hidden = !show; lab.style.display = show ? '' : 'none'; }
  }
  function renderBoardAddTypePicker() {
    const box = $('boardTypePicker');
    if (!box) return;
    box.textContent = '';
    BOARD_TYPES.forEach((t) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'board-type-option' + (state.boardAddType === t.value ? ' active' : '');
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-checked', String(state.boardAddType === t.value));
      btn.dataset.boardType = t.value;
      btn.disabled = Boolean(state.boardFallback);
      const ic = span('board-type-ic', t.icon);
      ic.setAttribute('aria-hidden', 'true');
      const tx = span('board-type-tx');
      const labelEl = document.createElement('strong');
      labelEl.textContent = t.label;
      tx.append(labelEl, span('board-type-desc', t.desc));
      btn.append(ic, tx);
      btn.addEventListener('click', () => {
        state.boardAddType = t.value;
        renderBoardAddTypePicker();
        const allow = $('boardAllowFilesInput');
        if (allow) {
          if (t.value === 'files') { allow.checked = true; allow.disabled = true; }
          else allow.disabled = Boolean(state.boardFallback);
        }
        syncBoardAddMaxImagesVisibility();
        $('boardAddError').textContent = '';
      });
      box.append(btn);
    });
    syncBoardAddMaxImagesVisibility();
  }
  function collectBoardAddSettings() {
    const maxRaw = Number(($('boardMaxImagesInput') || {}).value);
    const allowEl = $('boardAllowFilesInput');
    const type = normalizeBoardType(state.boardAddType);
    return {
      board_type: type,
      max_images: maxRaw,
      allow_files: type === 'files' ? true : Boolean(allowEl && allowEl.checked),
      read_role: ($('boardReadRoleInput') || {}).value || 'member',
      write_role: ($('boardWriteRoleInput') || {}).value || 'member',
      comment_role: ($('boardCommentRoleInput') || {}).value || 'member'
    };
  }
  function resetBoardAddSettings() {
    state.boardAddType = 'general';
    renderBoardAddTypePicker();
    const max = $('boardMaxImagesInput');
    if (max) max.value = '5';
    const allow = $('boardAllowFilesInput');
    if (allow) { allow.checked = false; allow.disabled = false; }
    const rr = $('boardReadRoleInput'); if (rr) rr.value = 'member';
    const wr = $('boardWriteRoleInput'); if (wr) wr.value = 'member';
    const cr = $('boardCommentRoleInput'); if (cr) cr.value = 'member';
  }

  async function loadTabLabels() {
    if (PREVIEW_MODE) {
      try { state.tabLabels = normalizeTabLabels(await api.listTabLabels()); }
      catch (e) { state.tabLabels = {}; }
      state.tabLabelsFallback = false;
      syncCombinedDashLabel();
      return;
    }
    try {
      state.tabLabels = normalizeTabLabels(await api.listTabLabels());
      state.tabLabelsFallback = false;
    } catch (err) {
      if (isSchemaMissingError(err)) {
        // site_tab_labels 테이블 미생성(PGRST205) → 기본 이름으로 안전 폴백
        state.tabLabels = {};
        state.tabLabelsFallback = true;
        console.warn('[사장님 톡] site_tab_labels 테이블이 아직 없어 기본 탭 이름으로 동작해요', err);
      } else {
        console.warn('[사장님 톡] 탭 표시 이름을 불러오지 못했어요', err);
      }
    }
    syncCombinedDashLabel();
  }

  function syncCombinedDashLabel() {
    if (window.BOSS_DASHBOARD && typeof window.BOSS_DASHBOARD.setCombinedLabel === 'function') {
      window.BOSS_DASHBOARD.setCombinedLabel(labelOf(COMBINED_TAB));
    }
  }

  function refreshBoardViews() {
    ensureValidCategory();
    renderChips();
    renderComposeCategories();
    renderResourceCategories();
    renderBoardList();
    syncCombinedDashLabel();
  }

  function tabRenameFailureMessage(reason) {
    if (reason === 'forbidden') return '관리자 권한이 있는 계정만 이름을 바꿀 수 있어요.';
    if (reason === 'invalid_name') return '이름은 1~16자로 입력해 주세요.';
    if (reason === 'duplicate') return '다른 탭이 이미 쓰는 이름이에요.';
    if (reason === 'not_found') return '게시판을 찾을 수 없어요. 새로고침 후 다시 시도해 주세요.';
    if (reason === 'db_setup') return '서버 DB에 이름 저장소가 아직 없어요. Supabase SQL Editor에서 boss-talk-tab-labels-migration.sql을 실행해 주세요.';
    return '이름을 바꾸지 못했어요. 잠시 후 다시 시도해 주세요.';
  }

  async function loadBoards(options) {
    const opts = options || {};
    if (PREVIEW_MODE) {
      try {
        state.boards = sortBoards(await api.listBoards());
      } catch (e) {
        state.boards = cloneDefaultBoards();
      }
      state.boardFallback = false;
      state.boardError = '';
      refreshBoardViews();
      return;
    }
    if (opts.spinner) {
      state.boardLoading = true;
      updateBoardRefreshState();
    }
    try {
      const list = await api.listBoards();
      state.boards = sortBoards(list);
      state.boardFallback = false;
      state.boardError = '';
    } catch (err) {
      if (isSchemaMissingError(err)) {
        // boards 테이블 미생성(PGRST205) → 기본 게시판으로 안전 폴백 (에러 없이 동작)
        state.boards = cloneDefaultBoards();
        state.boardFallback = true;
        state.boardError = '';
        console.warn('[사장님 톡] boards 테이블이 아직 없어 기본 게시판으로 동작해요', err);
      } else {
        console.warn('[사장님 톡] 게시판 목록을 불러오지 못했어요', err);
        if (!state.boards.length) state.boards = cloneDefaultBoards();
        state.boardError = '게시판 목록을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.';
      }
    } finally {
      state.boardLoading = false;
      refreshBoardViews();
    }
  }

  function updateBoardRefreshState() {
    const btn = $('boardRefreshBtn');
    if (!btn) return;
    btn.disabled = Boolean(state.boardLoading);
    btn.classList.toggle('spinning', Boolean(state.boardLoading));
    btn.setAttribute('aria-busy', String(Boolean(state.boardLoading)));
  }

  function makeBoardRenameBtn(key, label, extraBusy) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn-board-rename';
    btn.textContent = '이름 수정';
    btn.dataset.boardAction = 'rename';
    btn.dataset.boardName = key;
    btn.disabled = Boolean(extraBusy) || Boolean(state.boardLoading) || Boolean(state.boardReordering) ||
      Boolean(state.renamingBusy) || Boolean(state.tabLabelsFallback);
    btn.setAttribute('aria-label', `${label} 탭 이름 수정`);
    btn.title = `${label} 이름 수정`;
    return btn;
  }

  function buildBoardRenameRow(key, currentLabel) {
    const li = document.createElement('li');
    li.className = 'board-row board-row--editing';
    li.dataset.boardName = key;

    const form = document.createElement('form');
    form.className = 'board-rename-form';
    form.dataset.boardRenameForm = key;
    form.noValidate = true;

    const label = document.createElement('label');
    label.className = 'label board-rename-label';
    label.htmlFor = 'boardRenameInput';
    label.textContent = `‘${currentLabel}’ 이름 수정`;

    const row = div('board-rename-row');
    const input = document.createElement('input');
    input.id = 'boardRenameInput';
    input.className = 'input board-rename-input';
    input.type = 'text';
    input.maxLength = 16;
    input.autocomplete = 'off';
    input.setAttribute('autocapitalize', 'none');
    input.setAttribute('spellcheck', 'false');
    input.value = currentLabel;
    input.placeholder = `새 이름 (1~16자, 비우면 기본 ‘${key}’)`;
    input.setAttribute('aria-label', `${currentLabel} 새 이름 (1~16자)`);

    const save = document.createElement('button');
    save.type = 'submit';
    save.className = 'btn btn-primary btn-sm board-rename-save';
    save.textContent = '저장';

    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'btn btn-quiet btn-sm board-rename-cancel';
    cancel.dataset.boardRenameCancel = key;
    cancel.textContent = '취소';

    row.append(input, save, cancel);

    const hint = document.createElement('p');
    hint.className = 'board-rename-hint';
    hint.textContent = `비워 두고 저장하면 기본 이름 ‘${key}’(으)로 돌아가요. 화면에 보이는 이름만 바뀌고 기존 글·권한·기능은 그대로예요.`;

    const err = document.createElement('p');
    err.className = 'field-error';
    err.dataset.boardRenameError = '1';
    err.setAttribute('role', 'alert');

    form.append(label, row, hint, err);
    li.append(form);
    return li;
  }

  function buildFixedBoardRow(name) {
    if (state.renamingKey === name) return buildBoardRenameRow(name, labelOf(name));
    const li = document.createElement('li');
    li.className = 'board-row';
    li.dataset.boardName = name;
    const label = labelOf(name);
    const info = div('board-row-info');
    const nameRow = div('board-row-name');
    nameRow.append(span('board-row-title', label), span('board-badge locked', '고정'));
    if (state.tabLabels[name]) nameRow.append(span('board-row-default', `기본 ${name}`));
    info.append(nameRow, span('board-row-desc', FIXED_TAB_DESC[name] || ''));
    const action = div('board-row-actions');
    action.append(makeBoardRenameBtn(name, label, false), span('role-self-note', '삭제 불가'));
    li.append(info, action);
    return li;
  }

  // 같은 상위(부모) 아래에서의 형제 게시판 목록 — ↑/↓ 순서 이동은 같은 단계 안에서만 일어납니다.
  function siblingBoards(board) {
    const parentName = parentNameOf(board);
    if (parentName) {
      const kids = childrenOf(parentName);
      if (kids.some((b) => b.name === board.name)) return kids;
    }
    return topLevelBoards();
  }

  // v2.20.0 게시판 관리 목록에서도 상위 게시판의 하위 메뉴 행을 접고 펼 수 있습니다
  function boardHiddenBySubCollapse(board) {
    let p = parentNameOf(board);
    let guard = 0;
    while (p && guard < 12) {
      if (state.boardSubCollapsed && state.boardSubCollapsed.has(p)) return true;
      const pb = boardByName(p);
      p = pb ? parentNameOf(pb) : null;
      guard += 1;
    }
    return false;
  }

  function buildBoardRow(board, index, total) {
    if (state.renamingKey === board.name) return buildBoardRenameRow(board.name, labelOf(board.name));
    if (state.boardSettingsKey === board.name) return buildBoardSettingsRow(board);
    const depth = boardLevel(board.name);
    const parentName = parentNameOf(board);
    const li = document.createElement('li');
    li.className = 'board-row' + (depth > 0 ? ' board-row--child board-row--depth' + Math.min(depth, MAX_BOARD_DEPTH) : '');
    li.dataset.boardName = board.name;
    li.dataset.depth = String(depth);
    li.style.paddingLeft = `${11 + depth * 12}px`; // 트리 들여쓰기
    const label = labelOf(board.name);
    const kids = childrenOf(board.name);
    const info = div('board-row-info');
    const nameRow = div('board-row-name');
    if (kids.length) {
      const subCollapsed = state.boardSubCollapsed.has(board.name);
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'board-child-toggle';
      toggle.dataset.boardSubToggle = board.name;
      toggle.setAttribute('aria-expanded', String(!subCollapsed));
      toggle.setAttribute('aria-label', `${label} 하위 메뉴 ${subCollapsed ? '펴기' : '접기'}`);
      toggle.title = subCollapsed ? '하위 메뉴 펴기' : '하위 메뉴 접기';
      toggle.textContent = subCollapsed ? '▸' : '▾';
      toggle.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        if (state.boardSubCollapsed.has(board.name)) state.boardSubCollapsed.delete(board.name);
        else state.boardSubCollapsed.add(board.name);
        renderBoardList();
      });
      nameRow.append(toggle);
    }
    if (parentName) nameRow.append(span('board-row-parent-tag', `↳ ${labelOf(parentName)}`));
    nameRow.append(span('board-row-title', label));
    if (state.tabLabels[board.name]) nameRow.append(span('board-row-default', `기본 ${board.name}`));
    if (depth > 0) nameRow.append(span('board-badge depth', `하위${depth}`));
    if (kids.length) nameRow.append(span('board-badge child', `하위 메뉴 ${kids.length}`));
    nameRow.append(span('board-badge ' + (board.writable ? 'write' : 'locked'), board.writable ? '글쓰기 허용' : '읽기 전용'));
    nameRow.append(span('board-badge type board-type-' + board.board_type, boardTypeBadgeText(board)));
    info.append(nameRow);
    if (board.description) info.append(span('board-row-desc', board.description));
    const count = state.posts.filter((p) => normalizeCategory(p.category) === board.name).length;
    info.append(span('board-row-meta', count ? `글 ${count}개` : '아직 글이 없어요'));
    info.append(span('board-row-perms', boardPermSummary(board)));

    const busy = Boolean(state.boardFallback) || Boolean(state.boardLoading) || Boolean(state.boardReordering) || Boolean(state.boardUpdating);
    const actions = div('board-row-actions');
    const makeMoveBtn = (dir, symbol, label, edgeDisabled) => {
      const moveBtn = document.createElement('button');
      moveBtn.type = 'button';
      moveBtn.className = 'btn-board-move';
      moveBtn.textContent = symbol;
      moveBtn.dataset.boardAction = dir;
      moveBtn.dataset.boardName = board.name;
      moveBtn.disabled = busy || edgeDisabled;
      moveBtn.setAttribute('aria-label', label);
      moveBtn.title = label;
      return moveBtn;
    };
    actions.append(makeBoardRenameBtn(board.name, label, busy));
    const settingsBtn = document.createElement('button');
    settingsBtn.type = 'button';
    settingsBtn.className = 'btn-board-settings';
    settingsBtn.textContent = '⚙ 설정';
    settingsBtn.dataset.boardAction = 'settings';
    settingsBtn.dataset.boardName = board.name;
    settingsBtn.disabled = busy;
    settingsBtn.setAttribute('aria-label', `${label} 게시판 상세 설정`);
    settingsBtn.title = `${label} 게시판 유형 · 이미지 개수 · 등급 설정`;
    actions.append(settingsBtn);
    actions.append(
      makeMoveBtn('up', '↑', `${label} 게시판 위로 이동`, index <= 0),
      makeMoveBtn('down', '↓', `${label} 게시판 아래로 이동`, index >= total - 1)
    );
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn-board-delete';
    btn.textContent = '삭제';
    btn.dataset.boardAction = 'delete';
    btn.dataset.boardName = board.name;
    btn.disabled = busy;
    btn.setAttribute('aria-label', `${label} 게시판 삭제`);
    actions.append(btn);
    li.append(info, actions);

    // 상위 메뉴(부모) 선택 — 자기 자신·자기 자손·깊이 초과 대상을 뺀 레벨 0~2 메뉴로 자유롭게 이동
    const parentRow = document.createElement('label');
    parentRow.className = 'board-row-parent';
    parentRow.append(span('board-parent-cap', '상위 메뉴'));
    const select = document.createElement('select');
    select.className = 'board-parent-select';
    select.dataset.boardParent = board.name;
    select.setAttribute('aria-label', `${label} 상위 메뉴 선택`);
    const addOpt = (value, text) => {
      const o = document.createElement('option');
      o.value = value;
      o.textContent = text;
      select.append(o);
    };
    addOpt('', '없음 — 최상위 메뉴');
    const selfHeight = subtreeHeight(board.name);
    const blocked = new Set([board.name].concat(descendantsOf(board.name).map((d) => d.name)));
    orderedBoards().forEach((cand) => {
      if (blocked.has(cand.name)) return;
      const candDepth = boardLevel(cand.name);
      if (candDepth + 1 + selfHeight > MAX_BOARD_DEPTH) return; // 옮기면 3단계 초과
      addOpt(cand.name, boardOptionLabel(cand.name));
    });
    select.value = parentName || '';
    select.disabled = busy;
    parentRow.append(select);
    li.append(parentRow);
    return li;
  }

  function renderBoardList() {
    const fixedList = $('boardFixedList');
    const list = $('boardList');
    if (!fixedList || !list) return;
    updateBoardRefreshState();
    fixedList.textContent = '';
    FIXED_TABS.forEach((name) => fixedList.append(buildFixedBoardRow(name)));

    const notice = $('boardNotice');
    if (notice) {
      const notices = [];
      if (state.boardFallback) {
        notices.push('게시판 저장소(DB)가 아직 준비되지 않아 기본 게시판으로 보여 주고 있어요. Supabase SQL Editor에서 boss-talk-boards-migration.sql을 실행하면 추가·삭제가 켜져요.');
      }
      if (state.tabLabelsFallback) {
        notices.push('탭 이름 저장소(DB)가 아직 준비되지 않아 기본 이름으로 보여 주고 있어요. Supabase SQL Editor에서 boss-talk-tab-labels-migration.sql을 실행하면 이름 수정이 켜져요.');
      }
      if (state.boardError) notices.push(state.boardError);
      if (notices.length) {
        notice.textContent = notices.join(' ');
        notice.hidden = false;
      } else {
        notice.textContent = '';
        notice.hidden = true;
      }
    }

    list.textContent = '';
    if (!state.boards.length) {
      const li = document.createElement('li');
      li.className = 'board-empty';
      li.textContent = '게시판이 없어요. 아래에서 새 게시판을 추가해 보세요.';
      list.append(li);
    } else {
      orderedBoards()
        .filter((b) => !boardHiddenBySubCollapse(b) || b.name === state.boardSettingsKey || b.name === state.renamingKey)
        .forEach((board) => {
          const siblings = siblingBoards(board);
          const idx = siblings.findIndex((b) => b.name === board.name);
          list.append(buildBoardRow(board, idx, siblings.length));
        });
    }

    const hint = $('boardCountHint');
    if (hint) {
      const childTotal = state.boards.filter((b) => b.parent_name).length;
      hint.textContent = state.boardFallback
        ? '기본 게시판'
        : `게시판 ${state.boards.length}개` + (childTotal ? ` · 하위 메뉴 ${childTotal}개` : '');
    }

    const nameInput = $('boardNameInput');
    const descInput = $('boardDescInput');
    const writableInput = $('boardWritableInput');
    const parentInput = $('boardParentInput');
    const addBtn = $('boardAddBtn');
    const disabled = Boolean(state.boardFallback);
    if (nameInput) nameInput.disabled = disabled;
    if (descInput) descInput.disabled = disabled;
    if (writableInput) writableInput.disabled = disabled;
    if (parentInput) {
      const prev = parentInput.value;
      parentInput.textContent = '';
      const none = document.createElement('option');
      none.value = '';
      none.textContent = '없음 — 최상위 메뉴';
      parentInput.append(none);
      // 하위 메뉴를 더 만들 수 있는 레벨 0~2 게시판까지 들여쓰기와 함께 표시 (레벨 3은 제외)
      orderedBoards().forEach((cand) => {
        if (boardLevel(cand.name) >= MAX_BOARD_DEPTH) return;
        const o = document.createElement('option');
        o.value = cand.name;
        o.textContent = boardOptionLabel(cand.name);
        parentInput.append(o);
      });
      parentInput.value = (prev && Array.from(parentInput.options).some((o) => o.value === prev)) ? prev : '';
      parentInput.disabled = disabled;
    }
    if (addBtn) addBtn.disabled = disabled;
    const maxInput = $('boardMaxImagesInput');
    if (maxInput) maxInput.disabled = disabled;
    renderBoardAddTypePicker();
    ['boardMaxImagesMinus', 'boardMaxImagesPlus'].forEach((id) => { const b = $(id); if (b) b.disabled = disabled; });
    ['boardReadRoleInput', 'boardWriteRoleInput', 'boardCommentRoleInput'].forEach((id) => { const el = $(id); if (el) el.disabled = disabled; });
    const allowInput = $('boardAllowFilesInput');
    if (allowInput) allowInput.disabled = disabled || state.boardAddType === 'files';
  }

  function openBoardModal() {
    if (!ensureActiveSession()) return;
    if (!isAdminUser()) {
      toast('관리자 권한이 있는 계정만 열 수 있어요', 'error');
      return;
    }
    const err = $('boardAddError');
    if (err) err.textContent = '';
    const nameInput = $('boardNameInput');
    if (nameInput) nameInput.classList.remove('invalid');
    state.renamingKey = null;
    state.boardSettingsKey = null;
    renderBoardList();
    openOverlay($('boardOverlay'));
    loadBoards({ spinner: true });
  }

  async function handleBoardAddSubmit(event) {
    event.preventDefault();
    if (!ensureActiveSession()) return;
    const nameInput = $('boardNameInput');
    const descInput = $('boardDescInput');
    const writableInput = $('boardWritableInput');
    const parentInput = $('boardParentInput');
    const err = $('boardAddError');
    const name = String(nameInput.value || '').trim();
    const description = String(descInput.value || '').trim();
    const writable = Boolean(writableInput.checked);
    const parentName = String((parentInput && parentInput.value) || '').trim() || null;
    const settings = collectBoardAddSettings();
    err.textContent = '';
    nameInput.classList.remove('invalid');
    const invalid = (msg) => {
      err.textContent = msg;
      nameInput.classList.add('invalid');
      nameInput.focus();
      return undefined;
    };
    if (!state.session) return undefined;
    if (state.boardFallback) return invalid(boardFailureMessage('db_setup'));
    if (!name) return invalid('게시판 이름을 입력해 주세요.');
    if (charLength(name) > 12) return invalid('게시판 이름은 12자까지 입력할 수 있어요.');
    if (LOCKED_BOARD_NAMES.includes(name)) return invalid('고정 탭 이름은 게시판으로 쓸 수 없어요.');
    if (state.boards.some((b) => b.name === name)) return invalid('이미 있는 게시판 이름이에요.');
    if (charLength(description) > 80) return invalid('설명은 80자까지 입력할 수 있어요.');
    if (!Number.isFinite(settings.max_images) || settings.max_images < 1 || settings.max_images > MAX_BOARD_IMAGES) {
      return invalid(boardFailureMessage('invalid_max_images'));
    }
    settings.max_images = Math.round(settings.max_images);
    if (!validRole(settings.read_role, true) || !validRole(settings.write_role, false) || !validRole(settings.comment_role, false)) {
      return invalid(boardFailureMessage('invalid_role'));
    }
    if (parentName) {
      if (parentName === name) return invalid(boardFailureMessage('invalid_parent'));
      const parentBoard = boardByName(parentName);
      if (!parentBoard) return invalid(boardFailureMessage('parent_not_found'));
      if (boardLevel(parentName) >= MAX_BOARD_DEPTH) return invalid(boardFailureMessage('max_depth_exceeded'));
    }

    const btn = $('boardAddBtn');
    const prev = btn ? btn.textContent : '';
    if (btn) { btn.disabled = true; btn.textContent = '추가 중…'; }
    try {
      let res;
      if (PREVIEW_MODE) {
        res = await api.addBoardAsAdmin(state.session, name, description, writable, parentName, settings);
      } else {
        if (!state.session.token) return invalid(boardFailureMessage('forbidden'));
        res = await api.addBoardAsAdmin(state.session.token, name, description, writable, parentName, settings);
      }
      if (!res || !res.ok) {
        return invalid(boardFailureMessage((res && res.reason) || 'unknown'));
      }
      const raw = res.board || {};
      const board = normalizeBoardRow({
        name: String(raw.name || name),
        description: String(raw.description || ''),
        sort_order: Number(raw.sort_order) || 100,
        writable: raw.writable !== false,
        parent_name: raw.parent_name ? String(raw.parent_name) : parentName,
        created_at: raw.created_at || new Date().toISOString(),
        board_type: raw.board_type || settings.board_type,
        max_images: raw.max_images || settings.max_images,
        allow_files: raw.allow_files === undefined ? settings.allow_files : raw.allow_files,
        read_role: raw.read_role || settings.read_role,
        write_role: raw.write_role || settings.write_role,
        comment_role: raw.comment_role || settings.comment_role
      });
      state.boards = sortBoards(state.boards.concat(board));
      nameInput.value = '';
      descInput.value = '';
      writableInput.checked = true;
      if (parentInput) parentInput.value = '';
      resetBoardAddSettings();
      refreshBoardViews();
      const addedDepth = board.parent_name ? boardLevel(board.name) : 0;
      toast(board.parent_name
        ? `'${labelOf(board.parent_name)}' 아래 하위${addedDepth}단계로 '${board.name}' 메뉴를 추가했어요`
        : `'${board.name}' 게시판을 추가했어요`);
      return undefined;
    } catch (ex) {
      console.warn('[사장님 톡] 게시판을 추가하지 못했어요', ex);
      return invalid(boardFailureMessage(isSchemaMissingError(ex) ? 'db_setup' : 'network'));
    } finally {
      if (btn) { btn.disabled = Boolean(state.boardFallback); btn.textContent = prev; }
    }
  }

  function requestDeleteBoard(name) {
    if (!ensureActiveSession()) return;
    if (!isAdminUser()) {
      toast('관리자 권한이 있는 계정만 게시판을 삭제할 수 있어요', 'error');
      return;
    }
    if (!name || FIXED_TABS.includes(name)) return;
    const board = boardByName(name);
    if (!board) return;
    const kids = childrenOf(name);
    if (kids.length) {
      toast(`'${labelOf(name)}'에는 하위 메뉴가 ${kids.length}개 있어 삭제할 수 없어요. 하위 메뉴를 먼저 최상위로 옮기거나 삭제해 주세요.`, 'error');
      return;
    }
    const count = state.posts.filter((p) => normalizeCategory(p.category) === name).length;
    openConfirm({
      title: `'${name}' 게시판을 삭제할까요?`,
      desc: count
        ? `이 게시판에 있는 글 ${count}개와 댓글·첨부파일도 함께 삭제되며 되돌릴 수 없어요.`
        : '빈 게시판이에요. 삭제하면 상단 탭에서 사라지고 되돌릴 수 없어요.',
      okText: '게시판 삭제',
      onOk: () => deleteBoardAction(name)
    });
  }

  async function deleteBoardAction(name) {
    if (!ensureActiveSession()) return false;
    const s = state.session;
    if (!s) return false;
    let res;
    try {
      res = PREVIEW_MODE
        ? await api.deleteBoardAsAdmin(s, name)
        : await api.deleteBoardAsAdmin(s.token, name);
    } catch (ex) {
      console.warn('[사장님 톡] 게시판을 삭제하지 못했어요', ex);
      toast(boardFailureMessage(isSchemaMissingError(ex) ? 'db_setup' : 'network'), 'error');
      return false;
    }
    if (!res || !res.ok) {
      toast(boardFailureMessage((res && res.reason) || 'unknown'), 'error');
      return false;
    }
    state.boards = state.boards.filter((b) => b.name !== name);
    state.posts = state.posts.filter((p) => p.category !== name);
    if (state.category === name) state.category = defaultCategoryForRole(currentRole());
    if (state.composeCategory === name) state.composeCategory = defaultWriteCategory();
    if (state.resourceCategory === name) state.resourceCategory = defaultWriteCategory();
    refreshBoardViews();
    renderFeed();
    const deleted = Number(res.deleted_posts_count) || 0;
    toast(deleted ? `'${name}' 게시판과 글 ${deleted}개를 삭제했어요` : `'${name}' 게시판을 삭제했어요`);
    refreshPosts({ silent: true });
    return true;
  }

  function focusBoardMoveButton(name, direction) {
    const list = $('boardList');
    if (!list) return;
    const find = (dir) => Array.from(list.querySelectorAll('button[data-board-action]'))
      .find((b) => b.dataset.boardAction === dir && b.dataset.boardName === name);
    let btn = find(direction);
    if (!btn || btn.disabled) btn = find(direction === 'up' ? 'down' : 'up');
    if (btn && !btn.disabled) btn.focus({ preventScroll: true });
  }

  async function moveBoard(name, direction) {
    if (!ensureActiveSession()) return;
    if (state.boardReordering || state.boardUpdating || state.boardLoading || state.boardFallback) return;
    if (!isAdminUser()) {
      toast('관리자 권한이 있는 계정만 게시판 순서를 바꿀 수 있어요.', 'error');
      return;
    }
    const board = boardByName(name);
    if (!board) return;
    const siblings = siblingBoards(board);
    const index = siblings.findIndex((b) => b.name === name);
    const target = direction === 'up' ? index - 1 : index + 1;
    if (index < 0 || target < 0 || target >= siblings.length) return;

    const previous = state.boards.map((b) => Object.assign({}, b));
    const nextSiblings = siblings.slice();
    const moved = nextSiblings.splice(index, 1)[0];
    nextSiblings.splice(target, 0, moved);

    // 바뀔 형제 그룹(nextSiblings)을 해당 부모의 자식 순서로 반영해 트리 전체 순서를 다시 만듭니다.
    const parentKey = parentNameOf(board);
    const childListOf = (nodeName) => (parentKey && nodeName === parentKey ? nextSiblings : childrenOf(nodeName));
    const nextOrdered = [];
    const seen = new Set();
    const push = (b) => { if (b && !seen.has(b.name)) { seen.add(b.name); nextOrdered.push(b); } };
    const walk = (b) => {
      push(b);
      childListOf(b.name).forEach((child) => {
        if (!seen.has(child.name)) walk(child);
      });
    };
    if (parentKey) {
      topLevelBoards().forEach(walk);
    } else {
      nextSiblings.forEach(walk);
    }
    state.boards.forEach(push);
    const reordered = sortBoards(nextOrdered.map((b, i) => Object.assign({}, b, { sort_order: (i + 1) * 10 })));

    state.boards = reordered;
    state.boardReordering = true;
    refreshBoardViews();
    focusBoardMoveButton(name, direction);
    try {
      const s = state.session;
      const names = reordered.map((b) => b.name);
      const res = PREVIEW_MODE
        ? await api.reorderBoardsAsAdmin(s, names)
        : await api.reorderBoardsAsAdmin(s && s.token, names);
      if (!res || !res.ok) {
        state.boards = previous;
        toast(boardFailureMessage((res && res.reason) || 'unknown'), 'error');
        return;
      }
      toast(`'${name}' 게시판을 ${direction === 'up' ? '위로' : '아래로'} 옮겼어요`);
    } catch (ex) {
      console.warn('[사장님 톡] 게시판 순서를 바꾸지 못했어요', ex);
      state.boards = previous;
      toast(boardFailureMessage(isSchemaMissingError(ex) ? 'db_setup' : 'network'), 'error');
    } finally {
      state.boardReordering = false;
      renderBoardList();
      focusBoardMoveButton(name, direction === 'up' ? 'up' : 'down');
    }
  }

  /* ----- 상위 메뉴(부모) 지정/변경 ----- */
  async function changeBoardParent(name, parentRaw) {
    if (!ensureActiveSession()) return;
    if (state.boardReordering || state.boardUpdating || state.boardLoading || state.boardFallback) return;
    if (!isAdminUser()) {
      toast('관리자 권한이 있는 계정만 상위 메뉴를 바꿀 수 있어요.', 'error');
      renderBoardList();
      return;
    }
    const board = boardByName(name);
    if (!board) return;
    const parentName = String(parentRaw || '').trim() || null;
    if ((board.parent_name || null) === parentName) return;
    if (parentName) {
      if (parentName === name) {
        toast(boardFailureMessage('invalid_parent'), 'error');
        renderBoardList();
        return;
      }
      const target = boardByName(parentName);
      if (!target) {
        toast(boardFailureMessage('parent_not_found'), 'error');
        renderBoardList();
        return;
      }
      // 순환 참조: 자기 자신·자기 자손 아래로는 옮길 수 없음
      if (parentName === name || descendantsOf(name).some((d) => d.name === parentName)) {
        toast(boardFailureMessage('invalid_parent'), 'error');
        renderBoardList();
        return;
      }
      // 이동 후 본인 서브트리를 포함한 최대 깊이가 3단계를 넘으면 거부
      if (boardLevel(parentName) + 1 + subtreeHeight(name) > MAX_BOARD_DEPTH) {
        toast(boardFailureMessage('max_depth_exceeded'), 'error');
        renderBoardList();
        return;
      }
    }
    const previous = state.boards.map((b) => Object.assign({}, b));
    state.boardUpdating = true;
    state.boards = state.boards.map((b) => (b.name === name ? Object.assign({}, b, { parent_name: parentName }) : b));
    refreshBoardViews();
    try {
      const s = state.session;
      const res = PREVIEW_MODE
        ? await api.setBoardParentAsAdmin(s, name, parentName)
        : await api.setBoardParentAsAdmin(s && s.token, name, parentName);
      if (!res || !res.ok) {
        state.boards = previous;
        toast(boardFailureMessage((res && res.reason) || 'unknown'), 'error');
        return;
      }
      if (parentName) {
        const movedDepth = boardLevel(name);
        toast(`‘${labelOf(name)}’을(를) ‘${labelOf(parentName)}’ 아래 하위${movedDepth}단계로 옮겼어요`);
      } else {
        toast(`‘${labelOf(name)}’을(를) 최상위 메뉴로 옮겼어요`);
      }
    } catch (ex) {
      console.warn('[사장님 톡] 상위 메뉴를 바꾸지 못했어요', ex);
      state.boards = previous;
      toast(boardFailureMessage(isSchemaMissingError(ex) ? 'db_setup' : 'network'), 'error');
    } finally {
      state.boardUpdating = false;
      refreshBoardViews();
    }
  }

  /* ----- 탭·게시판 이름 수정 (인라인 폼) ----- */
  function startBoardRename(key) {
    if (!ensureActiveSession()) return;
    if (!isAdminUser()) {
      toast('관리자 권한이 있는 계정만 이름을 바꿀 수 있어요.', 'error');
      return;
    }
    if (state.tabLabelsFallback) {
      toast(tabRenameFailureMessage('db_setup'), 'error');
      return;
    }
    state.renamingKey = key;
    renderBoardList();
    setTimeout(() => {
      const input = $('boardRenameInput');
      if (input && !$('boardOverlay').hidden) {
        input.focus({ preventScroll: true });
        input.select();
      }
    }, 30);
  }

  function cancelBoardRename() {
    const key = state.renamingKey;
    state.renamingKey = null;
    renderBoardList();
    if (!key) return;
    const btn = Array.from($('boardOverlay').querySelectorAll('button[data-board-action="rename"]'))
      .find((b) => b.dataset.boardName === key);
    if (btn && !btn.disabled) btn.focus({ preventScroll: true });
  }

  async function handleBoardRenameSubmit(event) {
    const form = event.target;
    if (!form || !form.dataset || !form.dataset.boardRenameForm) return;
    event.preventDefault();
    if (!ensureActiveSession()) return;
    const key = form.dataset.boardRenameForm;
    const errEl = form.querySelector('[data-board-rename-error]');
    const input = form.querySelector('.board-rename-input');
    const saveBtn = form.querySelector('.board-rename-save');
    const raw = String((input && input.value) || '').trim();
    if (errEl) errEl.textContent = '';
    if (input) input.classList.remove('invalid');
    const fail = (msg) => {
      if (errEl) errEl.textContent = msg;
      if (input) { input.classList.add('invalid'); input.focus(); }
    };
    if (state.renamingBusy) return;
    if (state.tabLabelsFallback) return fail(tabRenameFailureMessage('db_setup'));
    if (!state.session) return fail(tabRenameFailureMessage('forbidden'));
    if (charLength(raw) > 16) return fail(tabRenameFailureMessage('invalid_name'));

    const currentLabel = labelOf(key);
    // 빈칸으로 저장하면 기본 이름(key)으로 복원
    const newLabel = raw ? raw : key;
    if (newLabel === currentLabel) {
      state.renamingKey = null;
      renderBoardList();
      return;
    }
    state.renamingBusy = true;
    if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = '저장 중…'; }
    try {
      const s = state.session;
      const res = PREVIEW_MODE
        ? await api.renameBoardAsAdmin(s, key, newLabel)
        : await api.renameBoardAsAdmin(s.token, key, newLabel);
      if (!res || !res.ok) {
        fail(tabRenameFailureMessage((res && res.reason) || 'unknown'));
        return;
      }
      const saved = String(res.label || newLabel);
      if (saved === key) delete state.tabLabels[key];
      else state.tabLabels[key] = saved;
      state.renamingBusy = false; // 다시 그리기 전에 해제해야 목록의 '이름 수정' 버튼이 활성 상태로 생성됨
      state.renamingKey = null;
      refreshBoardViews();
      renderFeed({ animate: false });
      if (res.reset) toast(`‘${key}’ 기본 이름으로 되돌렸어요`);
      else toast(`탭 이름을 ‘${saved}’(으)로 바꿨어요`);
    } catch (ex) {
      console.warn('[사장님 톡] 탭 이름을 바꾸지 못했어요', ex);
      fail(tabRenameFailureMessage(isSchemaMissingError(ex) ? 'db_setup' : 'network'));
    } finally {
      state.renamingBusy = false;
      const btn = form.querySelector('.board-rename-save');
      if (btn) { btn.disabled = false; btn.textContent = '저장'; }
    }
  }

  function handleBoardListClick(event) {
    const cancelBtn = event.target.closest('button[data-board-rename-cancel]');
    if (cancelBtn) {
      cancelBoardRename();
      return;
    }
    const stepBtn = event.target.closest('button[data-board-step]');
    if (stepBtn && !stepBtn.disabled) {
      const input = $(stepBtn.dataset.boardStepTarget);
      if (input) {
        const cur = Number(input.value) || 5;
        const next = Math.max(1, Math.min(MAX_BOARD_IMAGES, cur + (stepBtn.dataset.boardStep === '+' ? 1 : -1)));
        input.value = String(next);
        const form = stepBtn.closest('form');
        const err = form && form.querySelector('[data-board-settings-error]');
        if (err) err.textContent = '';
      }
      return;
    }
    const btn = event.target.closest('button[data-board-action]');
    if (!btn || btn.disabled) return;
    const action = btn.dataset.boardAction;
    if (action === 'delete') requestDeleteBoard(btn.dataset.boardName);
    else if (action === 'up' || action === 'down') moveBoard(btn.dataset.boardName, action);
    else if (action === 'rename') startBoardRename(btn.dataset.boardName);
    else if (action === 'settings') startBoardSettings(btn.dataset.boardName);
    else if (action === 'settings-cancel') cancelBoardSettings();
  }

  function logout() {
    // 이 기기의 세션 토큰만 서버에서 지웁니다(다른 기기 로그인은 유지).
    // 화면은 바로 로그아웃하고, 서버 요청 실패는 조용히 무시합니다.
    const revokedToken = state.session && state.session.token;
    if (revokedToken && !PREVIEW_MODE) {
      try {
        Promise.resolve(api.logoutAccount(revokedToken)).catch(() => {});
      } catch (e) { /* 무시 */ }
    }
    setSession(null);
    closeOverlay($('accountOverlay'));
    if ($('secondPwOverlay') && !$('secondPwOverlay').hidden) closeOverlay($('secondPwOverlay'));
    resetSecondPwUi();
    if ($('subOverlay') && !$('subOverlay').hidden) closeOverlay($('subOverlay'));
    if ($('consentOverlay') && !$('consentOverlay').hidden) closeOverlay($('consentOverlay'));
    toast('로그아웃했어요');
    if (!$('composeOverlay').hidden) closeCompose();
    if (!$('resourceOverlay').hidden) closeResource();
    if (!$('recipeOverlay').hidden) closeRecipeCompose();
    if (!$('boardOverlay').hidden) closeOverlay($('boardOverlay'));
  }

  /* 저장된 세션 토큰이 만료·무효(미리보기 시절 토큰 포함)일 때:
     새로고침 없이 즉시 로그아웃하고 로그인 모달로 안내합니다. */
  function handleExpiredSession() {
    if (!state.session) return;
    dashRequestSeq++;
    setSession(null);
    ['accountOverlay', 'roleOverlay', 'boardOverlay', 'subOverlay', 'consentOverlay', 'secondPwOverlay'].forEach((id) => {
      const overlay = $(id);
      if (overlay && !overlay.hidden) closeOverlay(overlay);
    });
    resetSecondPwUi();
    if (!$('composeOverlay').hidden) closeCompose();
    if (!$('resourceOverlay').hidden) closeResource();
    if (!$('recipeOverlay').hidden) closeRecipeCompose();
    if (window.BOSS_DASHBOARD) window.BOSS_DASHBOARD.showNotice(window.BOSS_DASHBOARD.expiredNotice);
    toast('로그인 정보가 만료됐어요. 다시 로그인해 주세요.', 'error');
    state.pendingAction = null;
    openAuth('login');
    const notice = $('authExpiredNotice');
    if (notice) {
      notice.textContent = '로그인 정보가 만료됐어요. 다시 로그인해 주세요.';
      notice.hidden = false;
    }
  }

  /* 자동 로그인 24시간(expiresAt)이 지났을 때:
     두 저장소를 모두 비우고 즉시 자동 로그아웃 + 다시 로그인 안내를 띄웁니다. */
  function handleAutoLoginExpired() {
    const msg = '24시간이 지나 자동 로그아웃됐어요. 다시 로그인해 주세요.';
    if (sessionExpiryTimer) {
      clearTimeout(sessionExpiryTimer);
      sessionExpiryTimer = null;
    }
    state.sessionAutoExpired = false;
    dashRequestSeq++;
    setSession(null);
    ['accountOverlay', 'roleOverlay', 'boardOverlay', 'subOverlay', 'consentOverlay', 'secondPwOverlay'].forEach((id) => {
      const overlay = $(id);
      if (overlay && !overlay.hidden) closeOverlay(overlay);
    });
    resetSecondPwUi();
    if (!$('composeOverlay').hidden) closeCompose();
    if (!$('resourceOverlay').hidden) closeResource();
    if (!$('recipeOverlay').hidden) closeRecipeCompose();
    if (window.BOSS_DASHBOARD) window.BOSS_DASHBOARD.showNotice(window.BOSS_DASHBOARD.expiredNotice);
    toast(msg, 'error');
    state.pendingAction = null;
    openAuth('login');
    const notice = $('authExpiredNotice');
    if (notice) {
      notice.textContent = msg;
      notice.hidden = false;
    }
  }

  /* ===================== 오버레이 관리 ===================== */
  const overlayTimers = new WeakMap();

  function openOverlay(overlay) {
    clearTimeout(overlayTimers.get(overlay));
    overlay.hidden = false;
    document.body.classList.add('modal-open');
    void overlay.offsetWidth;
    overlay.classList.add('open');
  }

  function closeOverlay(overlay) {
    if (overlay.hidden) return;
    overlay.classList.remove('open');
    const timer = setTimeout(() => {
      overlay.hidden = true;
      if ($('composeOverlay').hidden && $('resourceOverlay').hidden && $('authOverlay').hidden &&
          $('accountOverlay').hidden && $('confirmOverlay').hidden && $('roleOverlay').hidden &&
          $('boardOverlay').hidden && $('submenuOverlay').hidden && $('installOverlay').hidden &&
          $('recipeOverlay').hidden && $('memoOverlay').hidden && $('compOverlay').hidden &&
          $('subOverlay').hidden && $('consentOverlay').hidden &&
          (!$('noticeOverlay') || $('noticeOverlay').hidden) &&
          (!$('secondPwOverlay') || $('secondPwOverlay').hidden) &&
          (!$('payslipOverlay') || $('payslipOverlay').hidden) &&
          (!$('attEditOverlay') || $('attEditOverlay').hidden) &&
          (!$('btGroupOverlay') || $('btGroupOverlay').hidden)) {
        document.body.classList.remove('modal-open');
      }
    }, 260);
    overlayTimers.set(overlay, timer);
  }

  /* ===================== 테마 (기본 = 다크 블랙) ===================== */
  function getStoredTheme() {
    try {
      const v = localStorage.getItem(LS.theme);
      return v === 'light' ? 'light' : 'dark';
    } catch (e) { return 'dark'; }
  }

  function effectiveTheme() {
    return getStoredTheme() === 'light' ? 'light' : 'dark';
  }

  function updateThemeButton() {
    const dark = effectiveTheme() === 'dark';
    document.querySelectorAll('.js-theme-toggle').forEach((btn) => {
      btn.setAttribute('aria-label', dark ? '라이트 모드로 전환' : '다크 모드로 전환');
      btn.title = dark ? '라이트 모드' : '다크 모드';
      btn.innerHTML = dark ? ICONS.sun : ICONS.moon; // 정적 상수
    });
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', dark ? '#0D0E11' : '#F5F4F0');
  }

  function applyStoredTheme() {
    if (getStoredTheme() === 'light') document.documentElement.dataset.theme = 'light';
    else delete document.documentElement.dataset.theme;
    updateThemeButton();
  }

  function toggleTheme() {
    const next = effectiveTheme() === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem(LS.theme, next); } catch (e) { /* 무시 */ }
    if (next === 'light') document.documentElement.dataset.theme = 'light';
    else delete document.documentElement.dataset.theme;
    updateThemeButton();
    // v2.17.0: 라이트/다크에 따라 포인트 색상 팔레트 값이 달라지므로 다시 적용
    applyAccentTheme(state.accentTheme || 'default');
  }

  /* ===================== v2.17.0 🔤 글자 크기 A- / A+ =====================
     · 읽기 화면(상세 본문·레시피·댓글·목록 글자)을 90% · 100% · 115% · 130% 4단계로 조절
     · :root[data-fontsize] + CSS 변수 --read-scale 로 확대·축소 · localStorage 'bossTalk.fontSize.v1' 에 기억 */
  function readStoredFontSize() {
    try {
      const n = Number(localStorage.getItem(LS.fontSize));
      return FONT_STEPS.includes(n) ? n : FONT_DEFAULT;
    } catch (e) { return FONT_DEFAULT; }
  }
  function applyFontSize(step) {
    const n = FONT_STEPS.includes(Number(step)) ? Number(step) : FONT_DEFAULT;
    state.fontSize = n;
    const root = document.documentElement;
    if (n === FONT_DEFAULT) delete root.dataset.fontsize;
    else root.dataset.fontsize = String(n);
    const now = $('fontSizeNow');
    if (now) now.textContent = `지금 글자 크기 ${n}%`;
    document.querySelectorAll('#fontSizeSteps [data-font-step]').forEach((btn) => {
      const on = Number(btn.dataset.fontStep) === n;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-checked', String(on));
    });
    const down = $('fontSizeDown');
    const up = $('fontSizeUp');
    if (down) down.disabled = n <= FONT_STEPS[0];
    if (up) up.disabled = n >= FONT_STEPS[FONT_STEPS.length - 1];
  }
  function setFontSize(step, opts) {
    applyFontSize(step);
    try { localStorage.setItem(LS.fontSize, String(state.fontSize)); } catch (e) { /* 무시 */ }
    if (!opts || opts.toast !== false) toast(`글자 크기 ${state.fontSize}%`);
  }
  function stepFontSize(dir) {
    const idx = FONT_STEPS.indexOf(state.fontSize);
    const nextIdx = Math.max(0, Math.min(FONT_STEPS.length - 1, (idx < 0 ? 1 : idx) + (dir > 0 ? 1 : -1)));
    if (FONT_STEPS[nextIdx] === state.fontSize) return;
    setFontSize(FONT_STEPS[nextIdx]);
  }

  /* ===================== v2.17.0 🎨 포인트 색상 테마 =====================
     · 사이트 강조색(--brand·--brand-strong·--brand-soft·--brand-ink)을 고른 팔레트로 교체합니다.
     · 기본(현행 크림슨) + 주황 · 초록 · 파랑 · 보라 · 분홍 6종 · localStorage 'bossTalk.accentTheme.v1' 에 기억 */
  function readStoredAccent() {
    try {
      const v = localStorage.getItem(LS.accentTheme);
      return ACCENT_PALETTES.some((p) => p.id === v) ? v : 'default';
    } catch (e) { return 'default'; }
  }
  function applyAccentTheme(id) {
    const pal = ACCENT_PALETTES.find((p) => p.id === id) || ACCENT_PALETTES[0];
    state.accentTheme = pal.id;
    const st = document.documentElement.style;
    ['--brand', '--brand-strong', '--brand-soft', '--brand-ink', '--bg-glow-1'].forEach((k) => st.removeProperty(k));
    if (pal.id !== 'default') {
      const light = effectiveTheme() === 'light';
      const c = light ? pal.light : pal.dark;
      st.setProperty('--brand', c.brand);
      st.setProperty('--brand-strong', c.strong);
      st.setProperty('--brand-soft', c.soft);
      st.setProperty('--brand-ink', c.ink);
      if (!light && c.glow) st.setProperty('--bg-glow-1', c.glow);
    }
    document.documentElement.dataset.accent = pal.id;
    document.querySelectorAll('#accentPalette [data-accent]').forEach((btn) => {
      const on = btn.dataset.accent === pal.id;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-checked', String(on));
    });
  }
  function setAccentTheme(id) {
    const pal = ACCENT_PALETTES.find((p) => p.id === id) || ACCENT_PALETTES[0];
    applyAccentTheme(pal.id);
    try { localStorage.setItem(LS.accentTheme, pal.id); } catch (e) { /* 무시 */ }
    toast(`포인트 색상 · ${pal.label}`);
  }

  /* ===================== v2.17.0 보기 설정 패널 (글자 크기 · 포인트 색상) ===================== */
  function positionDisplayPanel(btn) {
    const panel = $('displayPanel');
    if (!panel) return;
    if (document.body.classList.contains('bt-mobile') || isMobileLayout()) {
      panel.style.top = '';
      panel.style.right = '';
      return;
    }
    if (btn && btn.getBoundingClientRect) {
      const r = btn.getBoundingClientRect();
      panel.style.top = `${Math.round(r.bottom + 8)}px`;
      panel.style.right = `${Math.max(8, Math.round(window.innerWidth - r.right))}px`;
    }
  }
  function openDisplayPanel(btn) {
    const panel = $('displayPanel');
    if (!panel) return;
    applyFontSize(state.fontSize);
    applyAccentTheme(state.accentTheme);
    positionDisplayPanel(btn);
    panel.hidden = false;
    void panel.offsetWidth;
    panel.classList.add('open');
    ['displayBtnPc', 'displayBtnMobile'].forEach((id) => { const b = $(id); if (b) b.setAttribute('aria-expanded', 'true'); });
  }
  function closeDisplayPanel() {
    const panel = $('displayPanel');
    if (!panel || panel.hidden) return;
    panel.classList.remove('open');
    panel.hidden = true;
    ['displayBtnPc', 'displayBtnMobile'].forEach((id) => { const b = $(id); if (b) b.setAttribute('aria-expanded', 'false'); });
  }
  function toggleDisplayPanel(btn) {
    const panel = $('displayPanel');
    if (panel && !panel.hidden) closeDisplayPanel();
    else openDisplayPanel(btn);
  }

  /* ===================== 모드 UI ===================== */
  function setupModeUI() {
    const modeBar = document.querySelector('.mode-bar');
    const badge = $('modeBadge');
    const previewNote = $('previewNote');
    const resetBtn = $('resetPreviewBtn');
    const mb = maxFileMB();

    const bannerSpan = document.querySelector('#resourceBanner .resource-banner-text span');
    if (bannerSpan) bannerSpan.textContent = `서식·가이드·메뉴 사진처럼 도움이 되는 파일을 자유롭게 올려주세요. 최대 ${mb}MB.`;
    const resZoneSmall = document.querySelector('#resourceFileZone .file-zone-text small');
    if (resZoneSmall) resZoneSmall.textContent = `jpg · heic · png · pdf · hwp · xlsx · zip 등 · 최대 ${mb}MB (사진은 자동 압축)`;
    const compZoneSmall = document.querySelector('#composeFileZone .file-zone-text small');
    if (compZoneSmall) compZoneSmall.textContent = `이미지·문서 첨부 · 최대 ${mb}MB · 1개`;
    const recipeZoneSmall = document.querySelector('#recipeFileZone .file-zone-text small');
    if (recipeZoneSmall) recipeZoneSmall.textContent = `사진·문서 첨부 · 최대 ${mb}MB · 1개`;

    // v2.14.8 모바일 유틸 바: 배지에는 짧은 글자('연결됨' · '미리보기')만 보이게 하고,
    // 전체 설명은 title · aria-label 에 그대로 남겨 화면·접근성에서 확인할 수 있게 합니다.
    const setModeBadge = (shortText, fullText) => {
      const txt = $('modeBadgeText');
      if (txt) txt.textContent = shortText;
      if (badge) {
        badge.setAttribute('title', fullText);
        badge.setAttribute('aria-label', fullText);
      }
    };

    if (PREVIEW_MODE) {
      modeBar.hidden = false;
      badge.hidden = false;
      badge.classList.remove('ok');
      const sbStatus = $('sbStatus');
      const sbStatusText = $('sbStatusText');
      if (CFG.DEMO_MODE_WHEN_EMPTY === false) {
        badge.classList.add('error');
        setModeBadge('연결 필요', 'DB 연결 필요 · config.js에 Supabase 키를 넣어주세요');
        if (sbStatus) { sbStatus.classList.remove('is-preview'); sbStatus.classList.add('is-error'); }
        if (sbStatusText) sbStatusText.textContent = 'DB 연결 필요';
      } else {
        setModeBadge('미리보기', '미리보기 모드 · DB 연결 전');
        if (sbStatus) { sbStatus.classList.remove('is-error'); sbStatus.classList.add('is-preview'); }
        if (sbStatusText) sbStatusText.textContent = '미리보기 모드 · DB 연결 전';
      }
      previewNote.hidden = false;
      resetBtn.hidden = false;
    } else {
      modeBar.hidden = false;
      badge.hidden = false;
      badge.classList.remove('error');
      badge.classList.add('ok');
      setModeBadge('연결됨', 'Supabase 연결됨');
      const sbStatus = $('sbStatus');
      const sbStatusText = $('sbStatusText');
      if (sbStatus) { sbStatus.classList.remove('is-error', 'is-preview'); }
      if (sbStatusText) sbStatusText.textContent = 'Supabase 연결됨';
      previewNote.hidden = true;
      resetBtn.hidden = true;
    }
  }

  /* ===================== 레시피 데이터 (파싱 · 직렬화 · 검색) ===================== */
  function normalizeRecipeItem(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const name = String(raw.name || '').trim().slice(0, RECIPE_NAME_MAX);
    if (!name) return null;
    let unit = cleanRecipeUnit(raw.unit, 'g');
    let amount = null;
    if (unit !== '적당량') {
      const n = Number(raw.amount);
      if (Number.isFinite(n) && n >= 0) amount = n;
      else unit = '적당량';
    }
    // v2.17.0 선택 입력 단가(원) — 1g·1ml·1개당 가격 · 없으면 null (기존 레시피와 그대로 호환)
    let price = null;
    if (raw.price !== undefined && raw.price !== null && raw.price !== '') {
      const p = Number(raw.price);
      if (Number.isFinite(p) && p > 0) price = Math.round(p * 100) / 100;
    }
    const item = { name, amount, unit };
    if (price != null) item.price = price;
    return item;
  }

  function parseRecipe(body) {
    const text = String(body || '');
    const at = text.lastIndexOf(RECIPE_MARKER);
    if (at < 0) return null;
    const end = text.indexOf('-->', at + RECIPE_MARKER.length);
    if (end < 0) return null;
    let data = null;
    try { data = JSON.parse(text.slice(at + RECIPE_MARKER.length, end)); } catch (e) { return null; }
    if (!data || typeof data !== 'object' || !Array.isArray(data.items)) return null;
    const items = data.items.map(normalizeRecipeItem).filter(Boolean).slice(0, RECIPE_ITEM_MAX);
    if (!items.length) return null;
    const base = String(data.base || '').trim().slice(0, 20) || RECIPE_DEFAULT_BASE;
    const memo = String(data.memo || '').replace(/\r\n/g, '\n').trim().slice(0, RECIPE_MEMO_MAX);
    // v2.17.0 선택 판매가(원) — 없으면 null
    let salePrice = null;
    if (data.salePrice !== undefined && data.salePrice !== null && data.salePrice !== '') {
      const sp = Number(data.salePrice);
      if (Number.isFinite(sp) && sp > 0) salePrice = sp;
    }
    const plain = text.slice(0, at).replace(/\s+$/, '');
    const recipe = { v: 1, base, items, memo };
    if (salePrice != null) recipe.salePrice = salePrice;
    return { recipe, plain };
  }

  function isRecipePost(post) {
    return Boolean(post && parseRecipe(post.body));
  }

  function formatRecipeAmount(n) {
    const num = Number(n);
    if (!Number.isFinite(num)) return '';
    const rounded = Math.round((num + Number.EPSILON) * 100) / 100;
    return rounded.toLocaleString('ko-KR', { maximumFractionDigits: 2 });
  }

  function recipeAmountText(item, scale) {
    const s = scale == null ? 1 : scale;
    if (!item || item.unit === '적당량' || item.amount == null || !Number.isFinite(Number(item.amount))) return '적당량';
    return `${formatRecipeAmount(Number(item.amount) * s)}${item.unit}`;
  }

  function recipeItemText(item, scale) {
    if (!item) return '';
    const amt = recipeAmountText(item, scale);
    if (amt === '적당량') return `${item.name} 적당량`;
    return `${item.name} ${amt}`;
  }

  // posts.body 로 저장할 텍스트: 사람이 읽는 일반 텍스트 + JSON 마커(끝)
  function serializeRecipeBody(recipe) {
    const items = (recipe.items || []).map((it) => {
      const out = {
        name: String(it.name || '').trim().slice(0, RECIPE_NAME_MAX),
        amount: it.unit === '적당량' ? null : Number(it.amount),
        unit: it.unit === '적당량' ? '적당량' : cleanRecipeUnit(it.unit, 'g')
      };
      // v2.17.0 단가(원) — 입력한 행만 price 필드를 저장(없으면 기존과 같은 형식)
      if (it.price !== undefined && it.price !== null && it.price !== '') {
        const p = Number(it.price);
        if (Number.isFinite(p) && p > 0) out.price = Math.round(p * 100) / 100;
      }
      return out;
    }).filter((it) => it.name);
    const base = String(recipe.base || '').trim().slice(0, 20) || RECIPE_DEFAULT_BASE;
    const memo = String(recipe.memo || '').replace(/\r\n/g, '\n').trim();
    const data = { v: 1, base, items, memo };
    if (recipe.salePrice !== undefined && recipe.salePrice !== null && recipe.salePrice !== '') {
      const sp = Number(recipe.salePrice);
      if (Number.isFinite(sp) && sp > 0) data.salePrice = sp;
    }
    // 사용자 입력에 <!-- 나 --> 가 들어가도 마커가 깨지지 않게 < > 를 이스케이프
    const json = JSON.stringify(data).replace(/</g, '\\u003c').replace(/>/g, '\\u003e');
    const lines = [`[레시피 · ${base}]`];
    items.forEach((it) => lines.push(`· ${recipeItemText(it, 1)}`));
    if (memo) lines.push('', memo);
    return `${lines.join('\n')}\n${RECIPE_MARKER}${json}-->`;
  }

  // 레시피 검색용 텍스트 (제목·조리 내용·재료/소스명·용량)
  function recipeSearchText(post) {
    const parsed = parseRecipe(post && post.body);
    if (!parsed) return '';
    const r = parsed.recipe;
    const itemText = r.items.map((it) => `${it.name} ${recipeAmountText(it, 1)}`).join(' ');
    return [r.base, itemText, r.memo].join(' ');
  }

  /* ===================== v2.17.0 🧮 레시피 원가 자동 계산 =====================
     · 재료 행의 선택 입력 ‘단가(원)’ = 1g·1ml·1개당 가격 → 행 원가 = 용량 × 단가 (×배수 반영)
     · ‘적당량’ 행은 용량이 없으므로 입력한 단가를 그 행의 원가로 계산
     · 글에 ‘판매가’를 넣으면 원가율(원가 ÷ 판매가 × 100)을 함께 표시 · 단가가 없으면 기존 화면 그대로 */
  function recipeItemCost(item, scale) {
    if (!item || item.price == null) return null;
    const price = Number(item.price);
    if (!Number.isFinite(price) || price <= 0) return null;
    const s = scale == null ? 1 : Number(scale);
    if (item.unit === '적당량' || item.amount == null || !Number.isFinite(Number(item.amount))) return price * s;
    return Number(item.amount) * s * price;
  }
  function recipeCostSummary(recipe, scale) {
    let hasCost = false;
    let cost = 0;
    (recipe && Array.isArray(recipe.items) ? recipe.items : []).forEach((it) => {
      const c = recipeItemCost(it, scale);
      if (c != null) { hasCost = true; cost += c; }
    });
    const sale = recipe && Number(recipe.salePrice) > 0 ? Number(recipe.salePrice) : null;
    return {
      hasCost,
      hasPriceInput: (recipe && Array.isArray(recipe.items) ? recipe.items : []).some((it) => it && it.price != null),
      cost: Math.round(cost * 100) / 100,
      sale,
      rate: (sale && hasCost) ? (cost / sale) * 100 : null
    };
  }
  function updateRecipeCostBox(box, recipe, scale) {
    if (!box) return;
    const sum = recipeCostSummary(recipe, scale);
    const totalEl = box.querySelector('.recipe-cost-total');
    const saleEl = box.querySelector('.recipe-cost-sale');
    const rateEl = box.querySelector('.recipe-cost-rate');
    const noteEl = box.querySelector('.recipe-cost-note');
    if (totalEl) totalEl.textContent = sum.hasCost ? formatWon(Math.round(sum.cost)) : '-';
    if (saleEl) saleEl.textContent = sum.sale ? formatWon(sum.sale) : '—';
    if (rateEl) {
      if (sum.rate != null) {
        rateEl.textContent = `${sum.rate.toFixed(1)}%`;
        rateEl.dataset.rate = sum.rate.toFixed(1);
        box.dataset.level = sum.rate <= 35 ? 'good' : sum.rate <= 50 ? 'mid' : 'high';
      } else {
        rateEl.textContent = '판매가를 넣으면 계산돼요';
        delete rateEl.dataset.rate;
        box.dataset.level = 'none';
      }
    }
    if (noteEl) {
      noteEl.textContent = sum.hasCost
        ? `단가 × 용량 합계로 계산한 재료 원가예요${scale && scale !== 1 ? ` (×${scale} 환산 반영)` : ''}. 수수료·포장비는 빠져 있어요.`
        : '재료 행에 단가(원)를 넣으면 재료 원가 합계와 원가율이 자동으로 계산돼요.';
    }
  }

  /* ===================== 레시피 카드 / 상세 보기 (배수 환산) ===================== */
  function buildRecipeCard(post, parsed, index, animate) {
    const recipe = parsed.recipe;
    const noticeInfo = noticeInfoOf(post);
    const card = document.createElement('article');
    card.className = 'post-card recipe-card post-card--slim post-card--slim-recipe' + (noticeInfo.pinned ? ' is-notice' : '');
    card.tabIndex = 0;
    card.setAttribute('role', 'button');
    card.setAttribute('aria-label', `${post.category} 글: ${noticeInfo.title}`);
    card.dataset.postId = String(post.id);
    if (animate) card.style.animationDelay = `${Math.min(index || 0, 8) * 28}ms`;
    else card.style.animation = 'none';

    const open = () => navigateToPost(post.id);
    card.addEventListener('click', open);
    card.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        open();
      }
    });

    const top = div('card-top');
    const topLeft = div('card-top-left');
    topLeft.append(catBadge(post.category));
    if (noticeInfo.pinned) topLeft.append(span('pin-line', '📌 상단 고정'));
    const privateBadge = buildPrivateBadge(post);
    if (privateBadge) topLeft.append(privateBadge);
    const noticeToggle = buildNoticeToggle(post, 'card');
    if (noticeToggle) topLeft.append(noticeToggle);
    top.append(topLeft, timeEl(post.created_at));

    const title = document.createElement('h2');
    title.className = 'card-title recipe-card-title';
    title.textContent = noticeInfo.title;

    const metaRow = div('recipe-card-meta');
    metaRow.append(span('recipe-pill recipe-pill--count', `재료 ${recipe.items.length}개`));
    metaRow.append(span('recipe-pill', `기준 ${recipe.base}`));

    const chips = div('recipe-card-chips');
    recipe.items.slice(0, 4).forEach((it) => chips.append(span('recipe-chip', recipeItemText(it, 1))));
    if (recipe.items.length > 4) chips.append(span('recipe-chip recipe-chip--more', `+${recipe.items.length - 4}`));

    card.append(top, title, metaRow, chips);
    if (recipe.memo) {
      const memo = div('card-body recipe-card-memo', recipe.memo.replace(/\s+/g, ' ').trim());
      card.append(memo);
    }    if (post.file) card.append(buildCardFile(post.file));

    const foot = div('card-foot');
    const author = buildAuthorButton(post, 'author', 24);
    const actions = div('card-actions');
    actions.append(buildLikeButton(post), buildCommentCount(post), buildViewCount(post));
    foot.append(author, actions);
    card.append(foot);
    return card;
  }

  function applyRecipeScale(box) {
    if (!box) return;
    const scale = state.recipeScale || 1;
    box.querySelectorAll('.scale-btn').forEach((btn) => {
      const on = Number(btn.dataset.scale) === scale;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-pressed', String(on));
    });
    box.querySelectorAll('.recipe-amount').forEach((td) => {
      const raw = td.dataset.amount;
      const amount = raw === '' || raw == null ? null : Number(raw);
      td.textContent = recipeAmountText({ amount, unit: td.dataset.unit }, scale);
    });
    const note = box.querySelector('.recipe-scale-note');
    if (note) {
      note.textContent = scale === 1
        ? '기본 레시피 양이에요. ×0.5 · ×2 · ×3 · ×5를 누르면 재료·소스 용량이 자동으로 환산돼요.'
        : `×${scale}로 환산했어요 · 모든 재료·소스 용량이 ${scale}배로 계산됐어요.`;
      note.classList.toggle('is-scaled', scale !== 1);
    }
    // v2.17.0 원가 요약도 배수에 맞춰 다시 계산
    if (box._recipe) updateRecipeCostBox(box.querySelector('.recipe-cost-box'), box._recipe, scale);
    const tableWrap = box.querySelector('.recipe-table-wrap');
    if (tableWrap && scale !== 1) {
      tableWrap.classList.remove('flash');
      void tableWrap.offsetWidth;
      tableWrap.classList.add('flash');
    }
  }

  function buildRecipeView(post, recipe) {
    const box = document.createElement('section');
    box.className = 'recipe-view';
    box.id = 'recipeView';
    box.setAttribute('aria-label', '레시피 재료와 조리법');

    const head = div('recipe-view-head');
    head.append(span('recipe-pill recipe-pill--count', `재료 ${recipe.items.length}개`));
    head.append(span('recipe-pill', `기준 ${recipe.base}`));
    box.append(head);

    const scaleRow = div('recipe-scale-row');
    scaleRow.append(span('recipe-scale-label', '배수'));
    const scaler = div('recipe-scaler');
    scaler.setAttribute('role', 'group');
    scaler.setAttribute('aria-label', '레시피 배수 선택');
    RECIPE_SCALES.forEach((s) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'scale-btn';
      btn.dataset.scale = String(s);
      btn.textContent = `×${s}`;
      btn.setAttribute('aria-pressed', String(s === (state.recipeScale || 1)));
      btn.setAttribute('aria-label', `${s}배로 환산`);
      btn.addEventListener('click', () => {
        state.recipeScale = s;
        applyRecipeScale(box);
      });
      scaler.append(btn);
    });
    scaleRow.append(scaler);
    box.append(scaleRow);

    const note = div('recipe-scale-note');
    note.setAttribute('aria-live', 'polite');
    box.append(note);

    const tableWrap = div('recipe-table-wrap');
    const table = document.createElement('table');
    table.className = 'recipe-table';
    const thead = document.createElement('thead');
    const hr = document.createElement('tr');
    const thName = document.createElement('th');
    thName.scope = 'col';
    thName.textContent = '재료/소스';
    const thAmt = document.createElement('th');
    thAmt.scope = 'col';
    thAmt.className = 'recipe-amount-col';
    thAmt.textContent = '용량';
    hr.append(thName, thAmt);
    // v2.17.0 단가(원)를 넣은 재료가 있을 때만 단가 컬럼 추가 (없으면 기존과 같은 2열 표)
    const costSum = recipeCostSummary(recipe, 1);
    const showPriceCol = costSum.hasPriceInput;
    if (showPriceCol) {
      const thPrice = document.createElement('th');
      thPrice.scope = 'col';
      thPrice.className = 'recipe-price-col';
      thPrice.textContent = '단가';
      hr.append(thPrice);
    }
    thead.append(hr);

    const tbody = document.createElement('tbody');
    recipe.items.forEach((it) => {
      const tr = document.createElement('tr');
      const tdName = document.createElement('td');
      tdName.className = 'recipe-name';
      tdName.textContent = it.name;
      const tdAmt = document.createElement('td');
      tdAmt.className = 'recipe-amount';
      tdAmt.dataset.amount = it.amount == null ? '' : String(it.amount);
      tdAmt.dataset.unit = it.unit;
      tdAmt.textContent = recipeAmountText(it, 1);
      tr.append(tdName, tdAmt);
      if (showPriceCol) {
        const tdPrice = document.createElement('td');
        tdPrice.className = 'recipe-price';
        tdPrice.textContent = it.price != null ? formatWon(Number(it.price)) : '—';
        tr.append(tdPrice);
      }
      tbody.append(tr);
    });
    table.append(thead, tbody);
    tableWrap.append(table);
    box.append(tableWrap);

    // v2.17.0 재료 원가 합계 · 판매가 · 원가율 요약 (단가·판매가가 없으면 표시하지 않음 — 하위 호환)
    if (costSum.hasPriceInput || costSum.sale) {
      const costBox = div('recipe-cost-box');
      costBox.id = 'recipeCostBox';
      costBox.setAttribute('aria-label', '재료 원가와 원가율');
      const rows = [
        ['recipe-cost-total', '재료 원가 합계'],
        ['recipe-cost-sale', '판매가'],
        ['recipe-cost-rate', '원가율']
      ];
      rows.forEach(([cls, label]) => {
        const r = div('recipe-cost-row' + (cls === 'recipe-cost-rate' ? ' recipe-cost-row--rate' : ''));
        r.append(span('recipe-cost-label', label), document.createElement('strong'));
        const strong = r.querySelector('strong');
        strong.className = cls;
        costBox.append(r);
      });
      const costNote = div('recipe-cost-note');
      costBox.append(costNote);
      box.append(costBox);
      updateRecipeCostBox(costBox, recipe, 1);
    }
    box._recipe = recipe;
    if (recipe.memo) {
      const memoBox = div('recipe-memo-box');
      const h = document.createElement('h3');
      h.className = 'recipe-memo-title';
      h.textContent = '조리 내용 / 메모';
      const memo = div('recipe-memo', recipe.memo);
      memoBox.append(h, memo);
      box.append(memoBox);
    }

    applyRecipeScale(box);
    return box;
  }

  /* ===================== 레시피 쓰기 / 수정 시트 ===================== */
  // rowsBoxId·itemsErrorId 를 바꿔 끼울 수 있게 해서 새 글 모달(레시피 모드)에서도 같은 행 UI를 씁니다
  function createRecipeRow(item, ctx) {
    const c = ctx || {};
    const rowsBoxId = c.rowsBoxId || 'recipeRows';
    const itemsErrorId = c.itemsErrorId || 'recipeItemsError';
    const data = item && typeof item === 'object' ? item : {};
    const row = div('recipe-row');

    const nameEl = document.createElement('input');
    nameEl.type = 'text';
    nameEl.className = 'input recipe-item-name';
    nameEl.maxLength = RECIPE_NAME_MAX;
    nameEl.placeholder = '재료/소스명 (예: 간장)';
    nameEl.autocomplete = 'off';
    nameEl.setAttribute('aria-label', '재료/소스명');
    nameEl.value = data.name ? String(data.name) : '';

    const amountEl = document.createElement('input');
    amountEl.type = 'number';
    amountEl.className = 'input recipe-item-amount';
    amountEl.inputMode = 'decimal';
    amountEl.min = '0';
    amountEl.step = 'any';
    amountEl.placeholder = '양 (예: 100)';
    amountEl.autocomplete = 'off';
    amountEl.setAttribute('aria-label', '양');

    const unitEl = document.createElement('select');
    unitEl.className = 'input recipe-item-unit';
    unitEl.setAttribute('aria-label', '단위');
    RECIPE_UNIT_OPTIONS.forEach((u) => {
      const opt = document.createElement('option');
      opt.value = u;
      opt.textContent = u;
      unitEl.append(opt);
    });
    const customOpt = document.createElement('option');
    customOpt.value = RECIPE_CUSTOM_UNIT;
    customOpt.textContent = RECIPE_CUSTOM_UNIT;
    unitEl.append(customOpt);

    // v2.14.3 직접 입력 단위 — 단위 드롭다운에서 '직접 입력'을 고르면 옆에 텍스트 입력칸이 열립니다
    const customUnitEl = document.createElement('input');
    customUnitEl.type = 'text';
    customUnitEl.className = 'input recipe-item-unit-custom';
    customUnitEl.maxLength = RECIPE_UNIT_MAX;
    customUnitEl.placeholder = '단위 입력';
    customUnitEl.autocomplete = 'off';
    customUnitEl.setAttribute('aria-label', '직접 입력 단위');
    customUnitEl.hidden = true;

    const savedUnit = cleanRecipeUnit(data.unit, 'g');
    if (RECIPE_UNIT_OPTIONS.includes(savedUnit)) {
      unitEl.value = savedUnit;
    } else {
      unitEl.value = RECIPE_CUSTOM_UNIT;
      customUnitEl.value = savedUnit;
    }

    const effectiveUnit = () => (unitEl.value === RECIPE_CUSTOM_UNIT ? customUnitEl.value.trim() : unitEl.value);
    const syncAmountState = () => {
      const isCustom = unitEl.value === RECIPE_CUSTOM_UNIT;
      row.classList.toggle('has-custom', isCustom);
      customUnitEl.hidden = !isCustom;
      if (unitEl.value === '적당량') {
        amountEl.value = '';
        amountEl.disabled = true;
        amountEl.placeholder = '적당량';
      } else {
        amountEl.disabled = false;
        amountEl.placeholder = '양 (예: 100)';
      }
    };
    if (data.amount != null && Number.isFinite(Number(data.amount))) {
      amountEl.value = String(data.amount);
    }
    unitEl.addEventListener('change', () => {
      syncAmountState();
      if (unitEl.value === RECIPE_CUSTOM_UNIT) customUnitEl.focus({ preventScroll: true });
    });
    customUnitEl.addEventListener('input', () => customUnitEl.classList.remove('invalid'));
    syncAmountState();
    void effectiveUnit;

    // v2.17.0 선택 입력 — 단가(원): 1g·1ml·1개당 가격. 비워 두면 원가 계산을 하지 않음
    const priceEl = document.createElement('input');
    priceEl.type = 'number';
    priceEl.className = 'input recipe-item-price';
    priceEl.inputMode = 'numeric';
    priceEl.min = '0';
    priceEl.step = 'any';
    priceEl.placeholder = '단가(원) · 1g·1개당 (선택)';
    priceEl.autocomplete = 'off';
    priceEl.setAttribute('aria-label', '단가(원, 선택)');
    priceEl.title = '1g·1ml·1개당 가격(원) · 적당량은 입력값을 그대로 원가로 계산해요';
    if (data.price != null && data.price !== '' && Number.isFinite(Number(data.price))) {
      priceEl.value = String(data.price);
    }
    priceEl.addEventListener('input', () => priceEl.classList.remove('invalid'));

    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'recipe-row-del';
    del.setAttribute('aria-label', '재료/소스 행 삭제');
    del.innerHTML = ICONS.x; // 정적 상수
    del.addEventListener('click', () => {
      const rowsBox = $(rowsBoxId);
      if (rowsBox && rowsBox.querySelectorAll('.recipe-row').length <= 1) {
        nameEl.value = '';
        amountEl.value = '';
        unitEl.value = 'g';
        customUnitEl.value = '';
        priceEl.value = '';
        syncAmountState();
        if ($(itemsErrorId)) $(itemsErrorId).textContent = '';
        nameEl.focus();
        return;
      }
      row.remove();
    });

    row.append(nameEl, amountEl, unitEl, customUnitEl, priceEl, del);
    return row;
  }

  function addRecipeRow(item, ctx) {
    const c = ctx || {};
    const rowsBox = $(c.rowsBoxId || 'recipeRows');
    if (!rowsBox) return;
    if (rowsBox.querySelectorAll('.recipe-row').length >= RECIPE_ITEM_MAX) {
      toast(`재료/소스는 최대 ${RECIPE_ITEM_MAX}개까지 넣을 수 있어요.`, 'error');
      return;
    }
    const row = createRecipeRow(item, ctx);
    rowsBox.append(row);
    const nameEl = row.querySelector('.recipe-item-name');
    if (nameEl) nameEl.focus({ preventScroll: true });
  }

  function updateRecipeCounters() {
    const t = $('recipeTitle');
    const m = $('recipeMemo');
    if (t) $('recipeTitleCount').textContent = `${t.value.length}/80`;
    if (m) $('recipeMemoCount').textContent = `${m.value.length}/${RECIPE_MEMO_MAX}`;
  }

  function clearRecipeErrors() {
    ['recipeTitle', 'recipeMemo'].forEach((id) => {
      const err = $(`${id}Error`);
      if (err) err.textContent = '';
      const input = $(id);
      if (input) input.classList.remove('invalid');
    });
    $('recipeItemsError').textContent = '';
    $('recipeFileError').textContent = '';
    document.querySelectorAll('#recipeRows .invalid').forEach((el) => el.classList.remove('invalid'));
  }

  function collectRecipeItems(ctx) {
    const c = ctx || {};
    const rowsRoot = c.rowsBoxId ? $(c.rowsBoxId) : $('recipeRows');
    const rows = rowsRoot ? Array.from(rowsRoot.querySelectorAll('.recipe-row')) : [];
    const items = [];
    let error = '';
    rows.forEach((row) => {
      const nameEl = row.querySelector('.recipe-item-name');
      const amountEl = row.querySelector('.recipe-item-amount');
      const unitEl = row.querySelector('.recipe-item-unit');
      const customEl = row.querySelector('.recipe-item-unit-custom');
      const name = nameEl.value.trim();
      const unitChoice = unitEl.value;
      const unit = unitChoice === RECIPE_CUSTOM_UNIT ? String(customEl ? customEl.value : '').trim() : unitChoice;
      const amountRaw = amountEl.value.trim();
      if (!name && !amountRaw) return; // 빈 행은 건너뜀
      if (!name) {
        if (!error) error = '재료/소스 이름을 입력해 주세요.';
        nameEl.classList.add('invalid');
        return;
      }
      if (charLength(name) > RECIPE_NAME_MAX) {
        if (!error) error = `재료/소스 이름은 ${RECIPE_NAME_MAX}자까지 입력할 수 있어요.`;
        nameEl.classList.add('invalid');
        return;
      }
      if (unitChoice === RECIPE_CUSTOM_UNIT) {
        if (!unit) {
          if (!error) error = `‘${name}’의 단위를 입력해 주세요.`;
          if (customEl) customEl.classList.add('invalid');
          return;
        }
        if (charLength(unit) > RECIPE_UNIT_MAX) {
          if (!error) error = `단위는 ${RECIPE_UNIT_MAX}자까지 입력할 수 있어요.`;
          if (customEl) customEl.classList.add('invalid');
          return;
        }
      }
      let amount = null;
      if (unit !== '적당량') {
        if (amountRaw === '') {
          if (!error) error = `‘${name}’의 양을 입력하거나 단위를 ‘적당량’으로 골라 주세요.`;
          amountEl.classList.add('invalid');
          return;
        }
        amount = Number(amountRaw);
        if (!Number.isFinite(amount) || amount < 0) {
          if (!error) error = `‘${name}’의 양은 0 이상의 숫자로 입력해 주세요.`;
          amountEl.classList.add('invalid');
          return;
        }
        if (amount > 1000000) {
          if (!error) error = `‘${name}’의 양이 너무 커요. 숫자를 다시 확인해 주세요.`;
          amountEl.classList.add('invalid');
          return;
        }
        amount = Math.round(amount * 1000) / 1000;
      }
      // v2.17.0 선택 입력 단가(원) — 비어 있으면 저장하지 않음(기존과 같은 형식)
      let price = null;
      const priceEl = row.querySelector('.recipe-item-price');
      const priceRaw = priceEl ? priceEl.value.trim() : '';
      if (priceRaw !== '') {
        price = Number(priceRaw);
        if (!Number.isFinite(price) || price < 0) {
          if (!error) error = `‘${name}’의 단가(원)는 0 이상의 숫자로 입력해 주세요.`;
          if (priceEl) priceEl.classList.add('invalid');
          return;
        }
        price = Math.round(price * 100) / 100;
        if (price === 0) price = null;
      }
      const item = { name, amount, unit };
      if (price != null) item.price = price;
      items.push(item);
    });
    if (!error && !items.length) error = '재료/소스를 1개 이상 입력해 주세요. (이름 · 양 · 단위)';
    if (!error && items.length > RECIPE_ITEM_MAX) error = `재료/소스는 최대 ${RECIPE_ITEM_MAX}개까지 넣을 수 있어요.`;
    return { items, error };
  }

  function openRecipeCompose(opts) {
    if (!ensureActiveSession()) return;
    const o = opts && typeof opts === 'object' ? opts : {};
    if (!state.session) {
      requireLogin(() => openRecipeCompose(o));
      return;
    }
    if (!canAccessCategory(RECIPE_CATEGORY)) {
      toast('현재 등급은 레시피를 작성할 수 없어요.', 'error');
      return;
    }
    let editingPost = o.post && typeof o.post === 'object' ? o.post : null;
    if (!editingPost && o.editId != null) {
      if (state.detail && state.detail.post && state.detail.post.id === o.editId) editingPost = state.detail.post;
      else editingPost = state.posts.find((p) => p.id === o.editId) || null;
    }
    const parsed = editingPost ? parseRecipe(editingPost.body) : null;
    if (editingPost && !parsed) editingPost = null;

    clearRecipeErrors();
    state.recipeEditingId = editingPost ? editingPost.id : null;
    state.recipeEditingPost = editingPost || null;

    $('recipeComposeTitle').textContent = editingPost ? '레시피 수정' : '레시피 쓰기';
    $('recipeSubmit').textContent = editingPost ? '수정 저장' : '레시피 등록';
    // v2.15.1: 레시피 모달에도 최고 관리자 전용 공지 상단 고정 체크박스 (일반 글쓰기 모달과 동일)
    const editNotice = editingPost ? noticeInfoOf(editingPost) : { pinned: false, title: '' };
    const recipePinRow = $('recipePinRow');
    const recipePinBox = $('recipePinNotice');
    const canRecipePin = currentRole() === 'admin' && isOwnerId(state.session.userId)
      && (!editingPost || normalizeUserId(editingPost.author_id) === ADMIN_ID);
    if (recipePinRow) recipePinRow.hidden = !canRecipePin;
    if (recipePinBox) recipePinBox.checked = Boolean(canRecipePin && editNotice.pinned);
    if ($('recipePrivateBox')) $('recipePrivateBox').checked = Boolean(editingPost && editingPost.is_private);
    $('recipeTitle').value = editingPost ? String(editNotice.title || '').slice(0, 80) : '';
    $('recipeBase').value = parsed ? parsed.recipe.base : '';
    if ($('recipeSalePrice')) $('recipeSalePrice').value = parsed && parsed.recipe.salePrice ? String(parsed.recipe.salePrice) : '';
    $('recipeMemo').value = parsed ? parsed.recipe.memo : '';

    // 수정할 때는 기존 첨부 사진·파일을 그대로 두고, 새 첨부는 받지 않아요
    const fileField = $('recipeFileField');
    if (fileField) fileField.hidden = Boolean(editingPost);
    $('recipeFileInput').value = '';
    state.recipeFile = null;
    renderSelectedFile('recipe');

    const rowsBox = $('recipeRows');
    rowsBox.textContent = '';
    const items = parsed ? parsed.recipe.items : [];
    if (items.length) items.forEach((it) => rowsBox.append(createRecipeRow(it)));
    else for (let i = 0; i < 3; i++) rowsBox.append(createRecipeRow());

    updateRecipeCounters();
    $('recipeWriter').textContent = editingPost
      ? `${state.session.nickname}(${state.session.userId}) 님으로 수정돼요.`
      : `${state.session.nickname}(${state.session.userId}) 님으로 작성돼요.`;
    openOverlay($('recipeOverlay'));
    setTimeout(() => {
      if (!$('recipeOverlay').hidden) $('recipeTitle').focus({ preventScroll: true });
    }, 150);
  }

  function closeRecipeCompose() {
    closeOverlay($('recipeOverlay'));
    state.recipeEditingId = null;
    state.recipeEditingPost = null;
  }

  async function handleRecipeSubmit(event) {
    event.preventDefault();
    if (!ensureActiveSession()) return;
    if (state.composingRecipe) return;
    if (!state.session) {
      closeRecipeCompose();
      requireLogin(() => openRecipeCompose());
      return;
    }

    clearRecipeErrors();
    const title = $('recipeTitle').value.trim();
    const base = $('recipeBase').value.trim().slice(0, 20);
    const memo = $('recipeMemo').value.replace(/\r\n/g, '\n').trim();
    const editingPost = state.recipeEditingId != null ? state.recipeEditingPost : null;

    let firstInvalid = null;
    const fail = (el, errorId, message) => {
      $(errorId).textContent = message;
      if (el) {
        el.classList.add('invalid');
        if (!firstInvalid) firstInvalid = el;
      }
    };
    if (title.length < 2) fail($('recipeTitle'), 'recipeTitleError', '제목은 2자 이상 입력해 주세요.');
    else if (title.length > 80) fail($('recipeTitle'), 'recipeTitleError', '제목은 80자까지 입력할 수 있어요.');
    if (memo.length > RECIPE_MEMO_MAX) fail($('recipeMemo'), 'recipeMemoError', `조리 내용은 ${RECIPE_MEMO_MAX}자까지 입력할 수 있어요.`);

    // v2.15.1: 레시피 공지 상단 고정 — 체크하면 저장 제목 앞에 `[공지] `, 해제하면 접두어 제거
    const recipePinBox = $('recipePinNotice');
    const canRecipePin = currentRole() === 'admin' && isOwnerId(state.session.userId)
      && (!editingPost || normalizeUserId(editingPost.author_id) === ADMIN_ID);
    const recipePinNotice = Boolean(recipePinBox && recipePinBox.checked && canRecipePin);
    if (recipePinNotice && title.length > 75) fail($('recipeTitle'), 'recipeTitleError', '공지로 고정할 때는 제목을 75자까지 입력할 수 있어요.');
    const recipeFinalTitle = recipePinNotice ? `[공지] ${title}` : title;

    const collected = collectRecipeItems();
    if (collected.error) {
      $('recipeItemsError').textContent = collected.error;
      if (!firstInvalid) {
        const bad = document.querySelector('#recipeRows .invalid');
        if (bad) firstInvalid = bad;
      }
    }
    if (firstInvalid) {
      firstInvalid.focus();
      return;
    }

    // v2.17.0 선택 판매가(원) — 비어 있거나 0 이하면 저장하지 않음
    let recipeSalePrice = null;
    const saleEl = $('recipeSalePrice');
    const saleRaw = saleEl ? String(saleEl.value).trim() : '';
    if (saleRaw !== '') {
      const sp = Number(saleRaw);
      if (Number.isFinite(sp) && sp > 0) recipeSalePrice = sp;
    }
    const body = serializeRecipeBody({ base, items: collected.items, memo, salePrice: recipeSalePrice });
    if (body.length > RECIPE_BODY_MAX) {
      $('recipeMemoError').textContent = '레시피 내용이 너무 길어요(5000자 제한). 재료/소스나 조리 내용을 조금 줄여 주세요.';
      $('recipeMemo').focus();
      return;
    }

    state.composingRecipe = true;
    const btn = $('recipeSubmit');
    const prevLabel = btn.textContent;
    btn.disabled = true;
    btn.textContent = editingPost ? '저장 중…' : '등록 중…';

    try {
      if (editingPost) {
        const res = await api.updatePost(editingPost.id, { title: recipeFinalTitle, body, is_private: Boolean($('recipePrivateBox') && $('recipePrivateBox').checked) }, state.session);
        if (!res || res.ok !== true) {
          const reason = res && res.reason;
          if (reason === 'forbidden') toast('작성자만 수정할 수 있어요.', 'error');
          else if (reason === 'not_found') toast('이미 삭제된 글이에요.', 'error');
          else if (reason === 'invalid_token') toast('로그인 정보가 만료됐어요. 다시 로그인해 주세요.', 'error');
          else if (reason === 'invalid_title' || reason === 'invalid_body') toast('제목과 내용을 다시 확인해 주세요.', 'error');
          else if (reason === 'db_setup') toast('서버 DB에 레시피 수정 기능이 아직 없어요. 레시피 마이그레이션 SQL을 실행해 주세요.', 'error');
          else toast('레시피를 수정하지 못했어요. 잠시 후 다시 시도해 주세요.', 'error');
          return;
        }
        const savedTitle = res.title != null ? String(res.title) : recipeFinalTitle;
        const savedBody = res.body != null ? String(res.body) : body;
        const listPost = state.posts.find((p) => p.id === editingPost.id);
        if (listPost) { listPost.title = savedTitle; listPost.body = savedBody; }
        if (state.detail && state.detail.post && state.detail.post.id === editingPost.id) {
          state.detail.post.title = savedTitle;
          state.detail.post.body = savedBody;
          if (res.is_private !== undefined) state.detail.post.is_private = Boolean(res.is_private);
          document.title = `${savedTitle} · 김경영 요리연구소`;
          const info = state.posts.find((p) => p.id === editingPost.id);
          if (info) state.detail.post.likeCount = info.likeCount;
          renderDetail({ keepScroll: true, keepDraft: true });
          if (typeof api.listPostEdits === 'function') loadPostEdits(editingPost.id);
        }
        closeRecipeCompose();
        renderFeed({ animate: false });
        toast('레시피를 수정했어요');
        refreshPosts({ silent: true });
        return;
      }

      const created = await api.createPost({
        category: RECIPE_CATEGORY,
        title: recipeFinalTitle,
        body,
        nickname: state.session.nickname,
        author_id: state.session.userId,
        file: pickedToApiFile(state.recipeFile),
        is_private: Boolean($('recipePrivateBox') && $('recipePrivateBox').checked)
      });

      state.posts = [created, ...state.posts.filter((p) => p.id !== created.id)];
      state.category = RECIPE_CATEGORY;
      if (state.query) {
        state.query = '';
        syncSearchInputs();
      }
      closeRecipeCompose();
      renderChips();
      renderFeed();
      toast('레시피를 등록했어요');
      requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
      refreshPosts({ silent: true });
    } catch (err) {
      console.error('[사장님 톡] 레시피 저장 실패', err);
      if (err && err.code === 'QUOTA') toast('브라우저 저장 공간이 부족해요. 더 작은 파일로 다시 시도해 주세요.', 'error');
      else toast(editingPost ? '레시피를 수정하지 못했어요. 잠시 후 다시 시도해 주세요.' : '레시피를 등록하지 못했어요. 잠시 후 다시 시도해 주세요.', 'error');
    } finally {
      state.composingRecipe = false;
      btn.disabled = false;
      btn.textContent = prevLabel;
    }
  }

  function syncSearchInputs() {
    const q = state.query || '';
    const main = $('searchInput');
    const rec = $('recipeSearchInput');
    if (main && main.value !== q) main.value = q;
    if (rec && rec.value !== q) rec.value = q;
    const sc = $('searchClear');
    const rc = $('recipeSearchClear');
    if (sc) sc.hidden = !q;
    if (rc) rc.hidden = !q;
  }

  function updateRecipeSearchMeta(count, q) {
    const meta = $('recipeSearchMeta');
    if (!meta) return;
    const query = String(q || '').trim();
    if (query) {
      meta.textContent = `‘${query}’ 검색 결과 ${count}개 · 제목 · 내용 · 재료/소스명에서 찾았어요`;
      meta.classList.add('is-search');
    } else {
      meta.textContent = `레시피 ${count}개 · 배수(×0.5~×5)를 누르면 재료·소스 용량이 자동으로 환산돼요`;
      meta.classList.remove('is-search');
    }
  }

  /* ===================== v2.14.3 휴지통 (최고 관리자 전용) =====================
     · 글 삭제 = 소프트 삭제(휴지통 이동) · 7일 보관 후 서버에서 자동 영구 삭제
     · 휴지통 목록·복원·영구삭제·비우기는 최고 관리자(dldydtjq159)만 */
  function trashReasonMessage(reason) {
    if (reason === 'forbidden') return '최고 관리자만 휴지통을 사용할 수 있어요.';
    if (reason === 'invalid_token') return '로그인 정보가 만료됐어요. 다시 로그인해 주세요.';
    if (reason === 'db_setup') return '서버 DB에 휴지통 기능이 아직 없어요. Supabase SQL Editor에서 boss-talk-trash-migration.sql을 실행해 주세요.';
    if (reason === 'not_found') return '이미 사라진 글이에요.';
    if (reason === 'not_in_trash') return '휴지통에 없는 글이에요.';
    return '처리하지 못했어요. 잠시 후 다시 시도해 주세요.';
  }

  function trashDaysLeft(item) {
    const n = Number(item && item.days_left);
    if (Number.isFinite(n) && n >= 1) return Math.min(TRASH_RETENTION_DAYS, Math.round(n));
    const exp = item && item.expires_at ? new Date(item.expires_at).getTime() : NaN;
    if (!Number.isFinite(exp)) return TRASH_RETENTION_DAYS;
    const days = Math.ceil((exp - Date.now()) / 86400000);
    return Math.max(1, Math.min(TRASH_RETENTION_DAYS, days || 1));
  }

  function updateTrashBadges() {
    const n = Number(state.trashCount) || 0;
    document.querySelectorAll('[data-trash-count]').forEach((el) => {
      el.textContent = String(n);
      el.hidden = n <= 0;
    });
  }

  async function loadTrash(options) {
    const o = options || {};
    if (!isOwnerUser()) return;
    if (!o.silent) {
      state.trashLoading = true;
      state.trashError = '';
      renderTrash();
    }
    try {
      const res = await api.listTrashPosts(state.session);
      if (!res || res.ok !== true) {
        state.trashLoading = false;
        state.trash = [];
        state.trashError = trashReasonMessage(res && res.reason);
        state.trashCount = 0;
        updateTrashBadges();
        renderTrash();
        return;
      }
      state.trash = Array.isArray(res.posts) ? res.posts : [];
      state.trashCount = state.trash.length;
      state.trashLoading = false;
      state.trashError = '';
      updateTrashBadges();
      renderTrash();
    } catch (err) {
      console.error('[사장님 톡] 휴지통을 불러오지 못했어요', err);
      state.trashLoading = false;
      state.trashError = '휴지통을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.';
      renderTrash();
    }
  }

  function renderTrash() {
    const panel = $('trashPanel');
    if (!panel) return;
    if (state.category !== TRASH_TAB || !isOwnerUser()) return;
    const listBox = $('trashList');
    const emptyBox = $('trashEmpty');
    const countEl = $('trashCount');
    const emptyBtn = $('trashEmptyBtn');
    if (!listBox || !emptyBox) return;
    if (countEl) countEl.textContent = state.trashLoading ? '불러오는 중…' : `보관 중 ${state.trashCount}개`;
    if (emptyBtn) emptyBtn.disabled = state.trashLoading || state.trashBusy || !state.trash.length;
    listBox.textContent = '';
    emptyBox.hidden = true;
    emptyBox.textContent = '';
    if (state.trashLoading) {
      listBox.append(div('trash-state', '휴지통을 불러오는 중…'));
      return;
    }
    if (state.trashError) {
      const box = div('trash-state trash-state--error');
      box.append(span('', state.trashError));
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'btn btn-quiet btn-sm';
      retry.textContent = '다시 시도';
      retry.addEventListener('click', () => loadTrash());
      box.append(retry);
      listBox.append(box);
      return;
    }
    if (!state.trash.length) {
      emptyBox.hidden = false;
      emptyBox.append(span('trash-empty-ic', '🗑️'));
      emptyBox.append(span('trash-empty-title', '휴지통이 비어 있어요'));
      emptyBox.append(span('trash-empty-desc', '삭제된 글은 7일 동안 여기에 보관된 뒤 자동으로 영구 삭제됩니다.'));
      return;
    }
    state.trash.forEach((item) => listBox.append(buildTrashItem(item)));
  }

  function buildTrashItem(item) {
    const card = div('trash-item');
    card.dataset.trashId = String(item.id);
    const head = div('trash-item-head');
    head.append(catBadge(normalizeCategory(item.category || '')));
    const title = document.createElement('h3');
    title.className = 'trash-item-title';
    title.textContent = String(item.title || '(제목 없음)');
    head.append(title);
    card.append(head);

    const meta = div('trash-item-meta');
    meta.append(span('trash-meta-author', `작성자: ${item.nickname || '?'} (${item.author_id || '?'})`));
    meta.append(span('trash-meta-deleted', `삭제: ${item.deleted_by_nickname || item.deleted_by_user_id || '알 수 없음'} (${item.deleted_by_user_id || '?'})`));
    card.append(meta);

    const chips = div('trash-item-chips');
    if (item.deleted_at) chips.append(span('trash-chip', `삭제 시각 ${formatFullDate(item.deleted_at)}`));
    const days = trashDaysLeft(item);
    chips.append(span(`trash-chip trash-chip--d${days <= 1 ? '1' : days <= 3 ? '3' : 'normal'}`, `D-${days} · ${days}일 남음`));
    if (item.expires_at) chips.append(span('trash-chip', `자동 삭제 ${formatFullDate(item.expires_at)}`));
    const parsed = parseRecipe(item.body);
    if (item.file && item.file.file_name) chips.append(span('trash-chip', `📎 ${item.file.file_name}`));
    if (parsed) chips.append(span('trash-chip trash-chip--recipe', `레시피 재료 ${parsed.recipe.items.length}개 · 기준 ${parsed.recipe.base}`));
    card.append(chips);

    const previewText = parsed
      ? recipeItemText(parsed.recipe.items[0], 1) + (parsed.recipe.items.length > 1 ? ` 외 ${parsed.recipe.items.length - 1}개` : '')
      : String(item.body || '').replace(/\s+/g, ' ').trim().slice(0, 120);
    if (previewText) card.append(div('trash-item-excerpt', previewText));

    const actions = div('trash-item-actions');
    const restoreBtn = document.createElement('button');
    restoreBtn.type = 'button';
    restoreBtn.className = 'btn btn-primary btn-sm trash-restore-btn';
    restoreBtn.textContent = '복원';
    restoreBtn.disabled = state.trashBusy;
    restoreBtn.addEventListener('click', () => restoreTrashPost(item));
    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn btn-danger-outline btn-sm trash-delete-btn';
    delBtn.textContent = '영구삭제';
    delBtn.disabled = state.trashBusy;
    delBtn.addEventListener('click', () => requestPermanentDeleteTrashPost(item));
    actions.append(restoreBtn, delBtn);
    card.append(actions);
    return card;
  }

  async function restoreTrashPost(item) {
    if (!isOwnerUser() || state.trashBusy) return;
    state.trashBusy = true;
    renderTrash();
    try {
      const res = await api.restoreTrashPost(state.session, item.id);
      if (!res || res.ok !== true) {
        toast(trashReasonMessage(res && res.reason), 'error');
        return;
      }
      toast(`‘${item.title || '글'}’을(를) 원래 게시판에 복원했어요`);
      await loadTrash({ silent: true });
      refreshPosts({ silent: true });
    } catch (err) {
      console.error('[사장님 톡] 글 복원 실패', err);
      toast('글을 복원하지 못했어요. 잠시 후 다시 시도해 주세요.', 'error');
    } finally {
      state.trashBusy = false;
      renderTrash();
    }
  }

  function requestPermanentDeleteTrashPost(item) {
    if (!isOwnerUser() || state.trashBusy) return;
    openConfirm({
      title: '이 글을 영구삭제할까요?',
      desc: `‘${item.title || '글'}’을(를) 완전히 지웁니다. 댓글·첨부도 함께 사라지며 되돌릴 수 없어요.`,
      okText: '영구삭제',
      onOk: async () => {
        state.trashBusy = true;
        try {
          const res = await api.permanentlyDeleteTrashPost(state.session, item.id);
          if (!res || res.ok !== true) {
            toast(trashReasonMessage(res && res.reason), 'error');
            return;
          }
          toast('영구삭제했어요');
          await loadTrash({ silent: true });
        } catch (err) {
          console.error('[사장님 톡] 영구삭제 실패', err);
          toast('영구삭제하지 못했어요. 잠시 후 다시 시도해 주세요.', 'error');
        } finally {
          state.trashBusy = false;
          renderTrash();
        }
      }
    });
  }

  function requestEmptyTrash() {
    if (!isOwnerUser() || state.trashBusy || !state.trash.length) return;
    openConfirm({
      title: '휴지통을 비울까요?',
      desc: `보관 중인 글 ${state.trash.length}개를 모두 영구삭제합니다. 되돌릴 수 없어요.`,
      okText: '휴지통 비우기',
      onOk: async () => {
        state.trashBusy = true;
        try {
          const res = await api.emptyTrash(state.session);
          if (!res || res.ok !== true) {
            toast(trashReasonMessage(res && res.reason), 'error');
            return;
          }
          toast('휴지통을 비웠어요');
          await loadTrash({ silent: true });
        } catch (err) {
          console.error('[사장님 톡] 휴지통 비우기 실패', err);
          toast('휴지통을 비우지 못했어요. 잠시 후 다시 시도해 주세요.', 'error');
        } finally {
          state.trashBusy = false;
          renderTrash();
        }
      }
    });
  }

  /* ===================== 피드 렌더링 ===================== */
  function renderStats() {
    const posts = String(state.posts.length);
    const comments = String(
      state.posts.reduce((sum, p) => sum + (p.commentCount || 0), 0)
    );
    $('statPosts').textContent = posts;
    $('statComments').textContent = comments;
    const bp = $('btStatPosts');
    const bc = $('btStatComments');
    if (bp) bp.textContent = posts;
    if (bc) bc.textContent = comments;
  }

  // v2.16.0 정렬: 공지 글은 어떤 정렬에서도 항상 맨 위 · 같은 값이면 원래 순서(최신 글 먼저) 유지
  function sortPostsForList(list, mode) {
    const m = mode === 'likes' || mode === 'comments' ? mode : 'latest';
    const scoreOf = (p) => (m === 'likes' ? Number(p.likeCount) || 0 : m === 'comments' ? Number(p.commentCount) || 0 : 0);
    const arr = list.slice();
    arr.sort((a, b) => {
      const na = isNoticePost(a) ? 1 : 0;
      const nb = isNoticePost(b) ? 1 : 0;
      if (na !== nb) return nb - na;
      if (m !== 'latest') {
        const d = scoreOf(b) - scoreOf(a);
        if (d) return d;
      }
      return 0;
    });
    return arr;
  }

  function filteredPosts() {
    const role = currentRole();
    if (role === 'guest') return [];
    const groupKey = activeNavGroup();
    if (!groupKey && !canAccessCategory(state.category, role)) return [];
    const q = state.query.trim().toLowerCase();
    const groupSet = groupKey ? new Set(groupCategoryList(groupKey, role)) : null;
    const myId = state.session ? normalizeUserId(state.session.userId) : '';
    const list = state.posts.filter((p) => {
      if (!canViewPost(p, role)) return false;
      // v2.17.0 작성자 글 모아보기 필터
      if (state.authorFilter && !authorFilterMatches(p)) return false;
      // v2.16.0 '내 글만' 토글 — 로그인한 내가 쓴 글만
      if (state.mineOnly && (!myId || normalizeUserId(p.author_id) !== myId)) return false;
      if (groupSet) {
        // v2.14.1 묶음 전체 보기 — 그 묶음에 속한 게시판 글만
        if (!groupSet.has(normalizeCategory(p.category || ''))) return false;
      } else if (state.category === '자료실') {
        if (!p.file) return false;
      } else if (state.category !== '전체' && p.category !== state.category) {
        return false;
      }
      if (!q) return true;
      return [p.title, p.body, p.nickname, p.file ? p.file.file_name : '', recipeSearchText(p)]
        .some((t) => String(t || '').toLowerCase().includes(q));
    });
    // 공지 고정 글은 항상 맨 위 · 선택한 정렬(최신순/좋아요순/댓글 많은순)
    return sortPostsForList(list, state.sortMode);
  }

  /* ===================== v2.16.0 목록 정렬 · 내 글만 보기 =====================
     · 최신순(기본) · 좋아요순 · 댓글 많은순 — 공지 글(📌)은 어떤 정렬에서도 맨 위 고정
     · 내 글만: 로그인한 계정이 쓴 글만(로그인 시에만 버튼 노출) · 전부 프론트엔드 처리, DB 변경 없음 */
  const SORT_MODES = [
    { key: 'latest', label: '최신순', title: '최신 글' },
    { key: 'likes', label: '좋아요순', title: '좋아요 많은 글' },
    { key: 'comments', label: '댓글 많은순', title: '댓글 많은 글' }
  ];
  function sortModeInfo(mode) {
    return SORT_MODES.find((m) => m.key === mode) || SORT_MODES[0];
  }
  function renderSortBar() {
    const loggedIn = Boolean(state.session && currentRole() !== 'guest');
    const titleEl = $('feedToolbarTitle');
    if (titleEl) titleEl.textContent = sortModeInfo(state.sortMode).title;
    const bar = $('feedSort');
    if (!bar) return;
    bar.hidden = !loggedIn;
    bar.querySelectorAll('[data-sort-mode]').forEach((btn) => {
      const on = btn.dataset.sortMode === state.sortMode;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-pressed', String(on));
    });
    const mine = $('mineOnlyBtn');
    if (mine) {
      mine.hidden = !loggedIn;
      mine.classList.toggle('is-active', state.mineOnly);
      mine.setAttribute('aria-pressed', String(state.mineOnly));
      mine.setAttribute('aria-label', state.mineOnly ? '내 글만 보기 끄기' : '내 글만 보기');
    }
    // v2.25.0 🔄 최신 글 자동 새로고침 설정 토글
    const auto = $('autoRefreshToggle');
    if (auto) {
      const on = readAutoRefreshEnabled();
      auto.hidden = !loggedIn;
      auto.classList.toggle('is-active', on);
      auto.setAttribute('aria-checked', String(on));
      auto.textContent = on ? '🔄 자동 새로고침 켜짐' : '🔄 자동 새로고침 꺼짐';
      auto.title = on ? `${Math.round(autoRefreshIntervalMs / 1000)}초마다 새 글을 확인해요 (누르면 끔)` : '자동 새로고침이 꺼져 있어요 (누르면 켬)';
    }
  }
  function setSortMode(mode) {
    const key = mode === 'likes' || mode === 'comments' ? mode : 'latest';
    if (state.sortMode === key) return;
    state.sortMode = key;
    renderFeed({ animate: false });
  }
  function toggleMineOnly() {
    if (!state.session || currentRole() === 'guest') return;
    state.mineOnly = !state.mineOnly;
    renderFeed({ animate: false });
    toast(state.mineOnly ? '내가 쓴 글만 보여드려요' : '모든 글을 보여드려요');
  }

  /* ===================== v2.16.0 '배민 · 쿠팡 최근 7일 판매' 접기/펼치기 =====================
     · 접으면 7일 막대 그래프·카드 본문을 숨기고 한 줄 요약(배민 96,000원(6건) · 쿠팡 36,800원(2건))만 남깁니다.
     · 상태는 localStorage 'bossTalk.mainSalesCollapsed.v1' 에 기억(기본 = 펼침). 새로고침·경쟁 매장 순위 버튼은 그대로 유지 */
  function readMainSalesCollapsed() {
    try { return localStorage.getItem(LS.mainSalesCollapsed) === '1'; } catch (e) { return false; }
  }
  function applyMainSalesCollapsed(collapsed) {
    const panel = $('mainSalesPanel');
    const on = Boolean(collapsed);
    if (panel) panel.classList.toggle('is-collapsed', on);
    const btn = $('mainSalesToggle');
    if (btn) {
      btn.textContent = on ? '펼치기 ▸' : '접기 ▾';
      btn.setAttribute('aria-expanded', String(!on));
      btn.setAttribute('aria-label', on ? '최근 7일 판매 펼치기' : '최근 7일 판매 접기');
    }
    const summary = $('mainSalesSummary');
    if (summary) {
      summary.hidden = !on;
      if (on && !String(summary.textContent || '').trim()) summary.textContent = '최근 7일 판매를 접어 두고 있어요 — [펼치기]로 자세히 볼 수 있어요';
    }
  }
  function isMainSalesCollapsed() {
    const panel = $('mainSalesPanel');
    return Boolean(panel && panel.classList.contains('is-collapsed'));
  }
  function toggleMainSalesCollapsed() {
    const next = !isMainSalesCollapsed();
    applyMainSalesCollapsed(next);
    try { localStorage.setItem(LS.mainSalesCollapsed, next ? '1' : '0'); } catch (e) { /* 무시 */ }
  }

  function renderSkeletonCards(container, count) {
    for (let i = 0; i < count; i++) {
      const card = div('skeleton-card');
      card.setAttribute('aria-hidden', 'true');
      card.innerHTML =
        '<div class="sk sk-1"></div>' +
        '<div class="sk sk-2"></div>' +
        '<div class="sk sk-3"></div>' +
        '<div class="sk sk-4"></div>' +
        '<div class="sk-foot"><div class="sk sk-5"></div><div class="sk sk-6"></div></div>';
      container.append(card);
    }
  }

  function buildLikeButton(post) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'like-btn' + (post.liked ? ' liked' : '');
    btn.dataset.likePost = String(post.id);
    btn.setAttribute('aria-pressed', String(Boolean(post.liked)));
    btn.setAttribute('aria-label', '좋아요');
    btn.append(iconEl('heart'), span('like-count', String(post.likeCount || 0)));
    btn.addEventListener('click', (event) => {
      event.stopPropagation();
      toggleLike(post);
    });
    return btn;
  }

  function buildCommentCount(post) {
    const node = span('meta-item');
    node.append(iconEl('comment'), span('comment-num', String(post.commentCount || 0)));
    const num = node.querySelector('.comment-num');
    num.dataset.commentPost = String(post.id);
    return node;
  }

  function buildCardFile(file) {
    const row = div('card-file');
    const ext = fileExt(file.file_name);
    if (isImageFile(file)) {
      const img = document.createElement('img');
      img.className = 'card-thumb';
      img.src = file.url || resolveFileHref(file);
      img.alt = '';
      img.loading = 'lazy';
      row.append(img);
    } else {
      row.append(extBadge(ext));
    }
    const info = div('card-file-info');
    info.append(
      span('card-file-name', file.file_name),
      span('card-file-sub', `${ext.toUpperCase() || 'FILE'} · ${formatBytes(file.size_bytes)}`)
    );
    row.append(info);
    return row;
  }

  /* ===================== v2.15.0 이미지 갤러리 미리보기 · 링크 바로가기 ===================== */
  function buildLinkShortcut(post, variant) {
    const url = sanitizeLinkUrl(post && post.link_url);
    if (!url) return null;
    const a = document.createElement('a');
    a.className = `link-shortcut link-shortcut--${variant || 'card'}`;
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    const label = linkDisplayLabel(post);
    a.setAttribute('aria-label', `${label} 바로가기 (새 탭)`);
    const ic = span('link-shortcut-ic', '🔗');
    ic.setAttribute('aria-hidden', 'true');
    a.append(ic, span('link-shortcut-label', label), span('link-shortcut-go', '바로가기 ↗'));
    ['click', 'keydown', 'pointerdown'].forEach((ev) => {
      a.addEventListener(ev, (event) => event.stopPropagation());
    });
    return a;
  }

  function buildImageGallery(post, variant) {
    const images = postImagesOf(post);
    if (!images.length) return null;
    const total = images.length;
    const title = noticeInfoOf(post).title || '글';
    const wrap = div(`gallery gallery--${variant || 'card'}` + (total === 1 ? ' gallery--one' : total === 2 ? ' gallery--two' : ' gallery--many'));
    wrap.setAttribute('role', 'group');
    wrap.setAttribute('aria-label', `${title} 이미지 ${total}장 미리보기`);
    const makeImg = (im, idx) => {
      const img = document.createElement('img');
      img.className = 'gallery-img';
      // v2.16.0: 목록 갤러리에는 가벼운 썸네일(thumb, 없으면 dataUrl)
      img.src = imageThumbOf(im);
      img.alt = `${title} 이미지 ${idx + 1}`;
      img.loading = 'lazy';
      img.decoding = 'async';
      img.draggable = false;
      return img;
    };
    if (total === 1) {
      wrap.append(makeImg(images[0], 0));
    } else if (total === 2) {
      images.slice(0, 2).forEach((im, idx) => wrap.append(makeImg(im, idx)));
    } else {
      const big = makeImg(images[0], 0);
      big.className = 'gallery-img gallery-big';
      const cell2 = div('gallery-cell');
      cell2.append(makeImg(images[1], 1));
      const cell3 = div('gallery-cell');
      cell3.append(makeImg(images[2], 2));
      const rest = total - 3;
      if (rest > 0) {
        const more = span('gallery-more', `+${rest}`);
        more.setAttribute('aria-label', `이미지 ${rest}장 더 있음`);
        cell3.append(more);
      }
      wrap.append(big, cell2, cell3);
    }
    return wrap;
  }

  // v2.20.0 🔒 비밀글 배지 (작성자 본인·관리자만 보는 글)
  function buildPrivateBadge(post, cls) {
    if (!post || !post.is_private) return null;
    const s = span('private-badge' + (cls ? ' ' + cls : ''), '🔒 비밀글');
    s.title = '비밀글 — 작성자 본인과 관리자만 볼 수 있어요';
    return s;
  }

  function buildPermBadges(post, cls) {
    const badges = postPermBadges(post);
    if (!badges.length) return null;
    const wrap = div('perm-badges' + (cls ? ' ' + cls : ''));
    badges.forEach((b) => {
      const s = span(`perm-badge perm-badge--${b.cls}`, `${b.icon} ${b.text}`);
      s.title = b.cls === 'read' ? '이 글에만 정한 읽기 가능 등급' : '이 글에만 정한 댓글쓰기 가능 등급';
      wrap.append(s);
    });
    return wrap;
  }

  /* ===================== v2.15.2 목록 인라인 📌 공지 체크박스 =====================
     · 최고 관리자(dldydtjq159)가 로그인했고 원 글 작성자도 최고 관리자인 글에만
       목록(PC 테이블 행 · 모바일 카드 · 이미지 갤러리 카드)에 작은 `📌 공지` 체크박스를 보여 줍니다.
     · 체크 ON  → 제목 앞에 `[공지] ` 접두어를 붙여 update_post_as 로 저장 → 목록 맨 위 `📌 상단 고정`으로 이동
     · 체크 OFF → 접두어를 떼고 저장 → 일반 목록 위치로 복귀
     · DB 스키마 변경 없음(v2.15.0 공지 접두어 규칙 그대로). 일반/VIP 회원·비회원·부관리자에게는 미노출. */
  function canQuickToggleNotice(post) {
    if (!post) return false;
    if (!state.session || currentRole() !== 'admin' || !isOwnerUser()) return false;
    return normalizeUserId(post.author_id) === ADMIN_ID;
  }

  function buildNoticeToggle(post, variant) {
    if (!canQuickToggleNotice(post)) return null;
    const pinned = noticeInfoOf(post).pinned;
    const label = document.createElement('label');
    label.className = 'notice-toggle notice-toggle--' + (variant || 'card') + (pinned ? ' is-on' : '');
    const stop = (event) => event.stopPropagation();
    ['click', 'keydown', 'pointerdown'].forEach((ev) => label.addEventListener(ev, stop));
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.className = 'notice-toggle-box';
    box.checked = pinned;
    box.dataset.noticeToggle = String(post.id);
    const titleText = noticeInfoOf(post).title || '글';
    box.setAttribute('aria-label', pinned ? `‘${titleText}’ 공지 고정 해제` : `‘${titleText}’ 공지로 상단 고정`);
    box.title = pinned ? '공지 고정 해제' : '공지로 상단 고정';
    ['click', 'keydown', 'pointerdown'].forEach((ev) => box.addEventListener(ev, stop));
    box.addEventListener('change', () => toggleNoticePinned(post, box));
    label.append(box, span('notice-toggle-text', '📌 공지'));
    return label;
  }

  async function toggleNoticePinned(post, box) {
    const prevPinned = noticeInfoOf(post).pinned;
    if (!canQuickToggleNotice(post) || state.noticeToggling.has(post.id) || !ensureActiveSession()) {
      box.checked = prevPinned;
      return;
    }
    const id = post.id;
    const wantPinned = Boolean(box.checked);
    const rawTitle = String(post.title || '');
    const clean = rawTitle.replace(NOTICE_PREFIX_RE, '').trim();
    if (!clean) {
      box.checked = prevPinned;
      toast('제목이 없어 공지를 바꿀 수 없어요.', 'error');
      return;
    }
    if (wantPinned && charLength(clean) > 75) {
      box.checked = false;
      toast('제목이 75자를 넘어 공지로 고정할 수 없어요. 제목을 줄인 뒤 다시 시도해 주세요.', 'error');
      return;
    }
    const bodyText = String(post.body || '');
    if (!bodyText.trim()) {
      box.checked = prevPinned;
      toast('본문이 비어 있어 공지를 바꿀 수 없어요.', 'error');
      return;
    }
    const nextTitle = wantPinned ? `[공지] ${clean}` : clean;
    state.noticeToggling.add(id);
    box.disabled = true;
    const wrapEl = box.closest('.notice-toggle');
    if (wrapEl) wrapEl.classList.add('is-busy');
    let succeeded = false;
    try {
      const res = await api.updatePost(id, { title: nextTitle, body: bodyText }, state.session);
      if (!res || !res.ok) {
        const err = new Error((res && res.reason) || 'unknown');
        err.reason = (res && res.reason) || 'unknown';
        throw err;
      }
      const savedTitle = String(res.title != null ? res.title : nextTitle);
      state.posts = state.posts.map((p) => (p.id === id ? Object.assign({}, p, { title: savedTitle }) : p));
      if (state.detail && state.detail.post && state.detail.post.id === id) state.detail.post.title = savedTitle;
      state.noticeToggling.delete(id);
      succeeded = true;
      renderFeed({ animate: false });
      toast(wantPinned ? '📌 공지로 상단 고정했어요' : '공지 고정을 해제했어요');
      if (wantPinned) window.scrollTo({ top: 0, behavior: 'smooth' });
      await refreshPosts({ silent: true });
      const fresh = document.querySelector(`#feedList [data-notice-toggle="${id}"]`);
      if (fresh && !fresh.disabled) fresh.focus({ preventScroll: true });
    } catch (err) {
      state.noticeToggling.delete(id);
      if (succeeded) { console.error('[사장님 톡] 공지 저장 후 화면 갱신 오류', err); return; }
      console.error('[사장님 톡] 공지 설정 실패', err);
      const reason = err && err.reason;
      box.checked = prevPinned;
      box.disabled = false;
      if (wrapEl) wrapEl.classList.remove('is-busy');
      if (reason === 'invalid_title') toast('제목이 75자를 넘어 공지로 고정할 수 없어요. 제목을 줄인 뒤 다시 시도해 주세요.', 'error');
      else if (reason === 'forbidden') toast('이 글은 공지로 바꿀 권한이 없어요.', 'error');
      else toast('공지 설정에 실패했어요. 잠시 후 다시 시도해 주세요.', 'error');
    }
  }

  // v2.22.0 📝 목록 카드 본문 미리보기가 길면 접어 두고 '더보기 / 접기' (2줄 초과 또는 80자 초과)
  function isLongPostBody(text) {
    const t = String(text == null ? '' : text).trim();
    if (!t) return false;
    const lines = t.split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
    if (lines.length > 2) return true;
    return t.replace(/\s+/g, ' ').length > 80;
  }

  function buildPostCard(post, index, animate) {
    const noticeInfo = noticeInfoOf(post);
    const images = postImagesOf(post);
    const btype = boardTypeOf(normalizeCategory(post.category));
    const isChat = btype === 'chat';
    // v2.16.0 컴팩트 목록: 사진이 없는 일반 글은 슬림 카드(한 화면에 ~10개)
    const slim = !images.length && btype !== 'image';
    const card = document.createElement('article');
    card.className = 'post-card'
      + (noticeInfo.pinned ? ' is-notice' : '')
      + (images.length ? ' has-images' : '')
      + (isChat ? ' chat-card' : '')
      + (btype === 'image' ? ' image-board-card' : '')
      + (btype === 'link' ? ' link-board-card' : '')
      + (slim ? ' post-card--slim' : '');
    card.tabIndex = 0;
    card.setAttribute('role', 'button');
    card.setAttribute('aria-label', `${post.category} 글: ${noticeInfo.title}`);
    card.dataset.postId = String(post.id);
    if (animate) card.style.animationDelay = `${Math.min(index || 0, 8) * 28}ms`;
    else card.style.animation = 'none';

    card.addEventListener('click', () => navigateToPost(post.id));
    card.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        if (event.target && event.target !== card && event.target.closest && event.target.closest('a')) return;
        event.preventDefault();
        navigateToPost(post.id);
      }
    });

    const top = div('card-top');
    const topLeft = div('card-top-left');
    topLeft.append(catBadge(post.category));
    if (noticeInfo.pinned) topLeft.append(span('pin-line', '📌 상단 고정'));
    const privateBadge = buildPrivateBadge(post);
    if (privateBadge) topLeft.append(privateBadge);
    const permBadges = buildPermBadges(post, 'perm-badges--card');
    if (permBadges) topLeft.append(permBadges);
    const noticeToggle = buildNoticeToggle(post, 'card');
    if (noticeToggle) topLeft.append(noticeToggle);
    top.append(topLeft, timeEl(post.created_at));

    // 이미지가 있으면 글을 누르지 않아도 목록에서 바로 크게 보입니다
    const gallery = buildImageGallery(post, 'card');

    const title = document.createElement('h2');
    title.className = 'card-title' + (isChat ? ' card-title--chat' : '');
    title.textContent = noticeInfo.title;

    const body = document.createElement('p');
    body.className = 'card-body' + (isChat ? ' card-body--one' : '');
    body.textContent = post.body;
    const longBody = !isChat && Boolean(String(post.body || '').trim()) && isLongPostBody(post.body);

    const shortcut = buildLinkShortcut(post, 'card');

    const foot = div('card-foot');
    const author = buildAuthorButton(post, 'author', 24);

    const actions = div('card-actions');
    actions.append(buildLikeButton(post), buildCommentCount(post), buildViewCount(post));

    foot.append(author, actions);
    card.append(top);
    if (gallery) card.append(gallery);
    card.append(title);
    // v2.16.0 슬림 카드는 본문 미리보기를 숨깁니다(채팅 글은 한 줄만 유지)
    // v2.22.0 📝 사진 없는 일반 글 중 본문이 길 때만 2줄 미리보기로 접어 두고 '더보기 / 접기'
    //          (짧은 글은 v2.16.0 컴팩트 슬림 카드 그대로 본문 숨김 · 이미지 갤러리·레시피 카드도 기존 그대로)
    if (isChat) {
      card.append(body);
    } else if (slim && longBody) {
      body.classList.add('card-body--preview');
      body.classList.add('is-clamped');
      card.append(body);
      {
        const more = div('card-more');
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'card-more-btn';
        btn.dataset.cardMore = String(post.id);
        btn.setAttribute('aria-expanded', 'false');
        btn.textContent = '더보기';
        btn.setAttribute('aria-label', `${noticeInfo.title} 본문 더보기`);
        ['click', 'keydown', 'pointerdown'].forEach((ev) => btn.addEventListener(ev, (event) => event.stopPropagation()));
        btn.addEventListener('click', (event) => {
          event.stopPropagation();
          const expanded = !body.classList.contains('is-expanded');
          body.classList.toggle('is-expanded', expanded);
          body.classList.toggle('is-clamped', !expanded);
          btn.setAttribute('aria-expanded', String(expanded));
          btn.textContent = expanded ? '접기' : '더보기';
          btn.setAttribute('aria-label', `${noticeInfo.title} 본문 ${expanded ? '접기' : '더보기'}`);
        });
        more.append(btn);
        card.append(more);
      }
    }
    if (shortcut) card.append(shortcut);
    if (post.file) card.append(buildCardFile(post.file));
    card.append(foot);
    return card;
  }

  function buildFeedError() {
    const box = div('detail-error');
    const h = document.createElement('h2');
    h.textContent = '글을 불러오지 못했어요';
    const p = document.createElement('p');
    p.textContent = '네트워크나 DB 연결을 확인한 뒤 다시 시도해 주세요.';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-primary';
    btn.textContent = '다시 시도';
    btn.addEventListener('click', () => refreshPosts());
    box.append(h, p, btn);
    return box;
  }

  function updateWriteLabels() {
    const role = currentRole();
    const guest = role === 'guest';
    const allowed = !guest && canAccessCategory(state.category, role);
    const isResource = state.category === '자료실' && allowed;
    const isRecipe = state.category === RECIPE_CATEGORY && allowed;
    // v2.15.0: 게시판 write_role 보다 낮은 등급이면 글쓰기 버튼을 숨깁니다
    const canWriteHere = !guest && allowed && !isWriteBlocked(state.category) && canWriteBoard(state.category, role);
    const blocked = !canWriteHere;
    const writeLabel = isResource ? '자료 올리기' : isRecipe ? '레시피 쓰기' : '글쓰기';
    $('headerWriteLabel').textContent = writeLabel;
    $('fabWriteLabel').textContent = writeLabel;
    const sbWriteLabel = $('sbWriteLabel');
    if (sbWriteLabel) sbWriteLabel.textContent = writeLabel;
    const mtWriteLabel = $('mtWriteLabel');
    if (mtWriteLabel) mtWriteLabel.textContent = writeLabel;
    const writeAria = isResource ? '자료실에 자료 올리기' : isRecipe ? '레시피 쓰기' : '새 글 쓰기';
    $('headerWriteBtn').setAttribute('aria-label', writeAria);
    $('fabWrite').setAttribute('aria-label', writeAria);
    $('headerWriteBtn').hidden = blocked;
    $('fabWrite').hidden = blocked;
    const sbWrite = $('sbWriteBtn');
    if (sbWrite) { sbWrite.hidden = blocked; sbWrite.setAttribute('aria-label', writeAria); }
    const mtWrite = $('mtWriteBtn');
    if (mtWrite) { mtWrite.hidden = blocked; mtWrite.setAttribute('aria-label', writeAria); }
    $('resourceBanner').hidden = !isResource;
  }

  function groupCardDescOf(cat) {
    if (GROUP_CARD_DESC[cat]) return GROUP_CARD_DESC[cat];
    const board = boardByName(cat);
    if (board && board.description) return board.description;
    return FIXED_TAB_DESC[cat] || '';
  }

  // v2.14.1 PC 묶음(그룹) 바로가기 카드 — 매출·분석 · 운영 관리 묶음에서 보여 줍니다
  function renderGroupPanel(groupKey) {
    const panel = $('groupPanel');
    if (!panel) return;
    panel.textContent = '';
    if (!groupKey || groupKey === 'boards') {
      panel.hidden = true;
      panel.removeAttribute('data-group-key');
      return;
    }
    const role = currentRole();
    const cats = groupCategoryList(groupKey, role);
    if (!cats.length) { panel.hidden = true; return; }
    panel.hidden = false;
    panel.dataset.groupKey = groupKey;
    const head = div('bt-gp-head');
    head.append(span('bt-gp-eyebrow', `${GROUP_META[groupKey].label} 바로가기`));
    head.append(span('bt-gp-desc', GROUP_META[groupKey].desc));
    const grid = div('bt-gp-grid');
    cats.forEach((cat) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'bt-gp-card' + (state.category === cat ? ' is-active' : '');
      card.dataset.groupCat = cat;
      card.setAttribute('aria-label', `${labelOf(cat)} 열기`);
      const iconBox = span('bt-gp-ic');
      iconBox.append(navIcon(cat));
      const text = div('bt-gp-text');
      text.append(span('bt-gp-title', labelOf(cat)));
      text.append(span('bt-gp-sub', groupCardDescOf(cat)));
      const tags = span('bt-gp-tags');
      if (nodeIsAdminOnly(cat)) tags.append(span('admin-tag', '관리자'));
      if (cat === REVIEW_AUTO_TAB) tags.append(span('sub-tag', '구독권'));
      if (tags.childNodes.length) card.append(iconBox, text, tags);
      else card.append(iconBox, text, span('bt-gp-arrow', '›'));
      card.addEventListener('click', () => selectCategory(cat));
      grid.append(card);
    });
    panel.append(head, grid);
  }

  function renderFeed(options) {
    const opts = options || {};
    const animate = opts.animate !== false;
    const role = currentRole();
    const guest = role === 'guest';
    const mobileLayout = isMobileLayout();
    const groupKey = activeNavGroup();
    const feedViewEl = $('feedView');
    if (feedViewEl) feedViewEl.classList.toggle('guest-mode', guest);
    const guestGate = $('guestGate');
    if (guestGate) guestGate.hidden = !guest;
    // v2.17.0: 홈 다음 입금 D-day 배지 · 매장 상태 카드
    renderHomePayoutBadge();
    renderHomeStoreCard();
    // v2.24.0 ⏱️ 홈 오늘 출퇴근 카드 (로그인 회원)
    renderHomeAttendance();
    // v2.22.0 🏠 홈 꾸미기 바 (관리자 · 전체 탭 · 묶음/작성자 필터 없을 때만)
    renderHomeLayoutBar();
    const afBarReset = $('authorFilterBar');
    if (afBarReset) afBarReset.hidden = true;
    // v2.14.3 휴지통 패널 (최고 관리자 전용) — 휴지통 탭에서는 필터 칩을 숨깁니다
    const trashOnly = !guest && state.category === TRASH_TAB && isOwnerUser();
    // v2.15.0 채팅 게시판: 한줄 입력창 (메신저처럼 바로 전송)
    const chatComposerEl = $('chatComposer');
    if (chatComposerEl) {
      const isChatBoard = !guest && boardTypeOf(state.category) === 'chat' && canAccessCategory(state.category, role);
      chatComposerEl.hidden = !(isChatBoard && canWriteBoard(state.category, role));
      const ci = $('chatComposerInput');
      if (ci) ci.placeholder = `${labelOf(state.category)}에 한 줄로 가볍게 남겨보세요`;
      const ce = $('chatComposerError');
      if (ce) ce.textContent = '';
    }
    const chipsWrap = $('chipsWrap');
    if (chipsWrap) chipsWrap.hidden = guest || trashOnly;
    const trashPanel = $('trashPanel');
    if (trashPanel) trashPanel.hidden = !trashOnly;
    const mainSales = $('mainSalesPanel');
    if (mainSales) mainSales.hidden = !(role === 'admin' && !PREVIEW_MODE && state.category === '전체' && !groupKey);
    renderStats();
    updatePageHead();
    updateWriteLabels();
    renderSortBar();
    // v2.25.0 🔄 새 글 알림 배너 · 📌 안 읽은 새 글 배지
    renderNewPostsBanner();
    updateUnreadBadges();
    const calcPanel = $('calcPanel');
    if (calcPanel) calcPanel.hidden = guest || state.category !== '원가율 계산';
    const baeminBanner = $('baeminBanner');
    if (baeminBanner) baeminBanner.hidden = guest || state.category !== '배민';
    const coupangBanner = $('coupangBanner');
    if (coupangBanner) coupangBanner.hidden = guest || state.category !== '쿠팡';
    // 매장 ON·OFF (관리자 전용) 패널 — store-control.js 가 내용을 채웁니다
    const storePanel = $('storeControlPanel');
    const storeOnly = !guest && state.category === '매장 ON·OFF';
    if (storePanel) storePanel.hidden = !storeOnly;
    if (window.BOSS_STORE_CONTROL) window.BOSS_STORE_CONTROL.setTabActive(storeOnly);
    // 리뷰 자동 답글 패널 (로그인 회원 전체 · 구독권 유효 시 설정 / 미구독 시 잠금 카드)
    const reviewOnly = !guest && state.category === REVIEW_AUTO_TAB;
    const reviewPanel = $('reviewAutoPanel');
    if (reviewPanel) reviewPanel.hidden = !reviewOnly;
    updateDashAccess();
    renderGroupPanel(groupKey);

    // 레시피 게시판 전용 검색·쓰기 패널 (레시피 탭에서만 표시)
    const recipeOnly = !guest && state.category === RECIPE_CATEGORY;
    const recipePanel = $('recipePanel');
    if (recipePanel) recipePanel.hidden = !recipeOnly;
    const searchInput = $('searchInput');
    if (searchInput) {
      searchInput.placeholder = recipeOnly
        ? '레시피 제목 · 내용 · 재료/소스명으로 검색'
        : state.category === '자료실'
        ? '자료실 제목·설명·파일명으로 검색'
        : '제목·본문·닉네임·파일명으로 검색';
    }

    const listBox = $('feedList');
    const empty = $('feedEmpty');
    const countEl = $('feedCount');
    const emptyWriteBtn = $('emptyWriteBtn');
    const feedToolbar = $('feedToolbar');
    listBox.textContent = '';
    if (emptyWriteBtn) emptyWriteBtn.hidden = false;

    // 비회원: 메인 영역에는 로그인 안내 카드만 남깁니다
    if (guest) {
      if (feedToolbar) feedToolbar.hidden = true;
      listBox.hidden = true;
      empty.hidden = true;
      return;
    }

    // 배민·쿠팡·매출·정산 탭은 전용 대시보드·리뷰 영역만, 매장 ON·OFF 탭은 관리 패널만 보여 주고
    // 일반 피드/빈 박스는 숨깁니다.
    const combinedOnly = state.category === COMBINED_TAB;
    const platformOnly = state.category === '배민' || state.category === '쿠팡' || combinedOnly;
    // v2.14.1 운영 관리 묶음 — 선택 카드만 보여 주고 게시판 목록은 숨깁니다
    if (groupKey === 'ops') {
      if (feedToolbar) feedToolbar.hidden = true;
      listBox.hidden = true;
      empty.hidden = true;
      return;
    }
    if (feedToolbar) feedToolbar.hidden = platformOnly || storeOnly || reviewOnly || trashOnly;
    listBox.hidden = platformOnly || storeOnly || reviewOnly || trashOnly;
    if (storeOnly || reviewOnly || trashOnly) {
      empty.hidden = true;
      if (trashOnly) renderTrash();
      return;
    }
    if (platformOnly) {
      empty.hidden = true;
      return;
    }

    if (state.loading) {
      countEl.textContent = '불러오는 중…';
      empty.hidden = true;
      if (recipeOnly && $('recipeSearchMeta')) $('recipeSearchMeta').textContent = '레시피를 불러오는 중…';
      listBox.classList.remove('bt-rows', 'bt-gallery');
      renderSkeletonCards(listBox, 3);
      return;
    }

    if (state.loadError) {
      countEl.textContent = '';
      empty.hidden = true;
      listBox.append(buildFeedError());
      return;
    }

    if (state.dbNotReady) {
      countEl.textContent = '';
      empty.hidden = false;
      $('emptyTitle').textContent = '서버 DB 초기화가 아직 완료되지 않았어요';
      $('emptyDesc').textContent = 'Supabase SQL Editor에서 schema.sql을 실행해 주세요.';
      if (emptyWriteBtn) emptyWriteBtn.hidden = true;
      return;
    }

    const q = state.query.trim();
    const list = filteredPosts();
    if (recipeOnly) updateRecipeSearchMeta(list.length, q);

    // 매출·분석 묶음에 보여 줄 글이 없으면 바로가기 카드만 남깁니다
    if (groupKey === 'money' && !list.length) {
      if (feedToolbar) feedToolbar.hidden = true;
      empty.hidden = true;
      return;
    }

    if (q) countEl.textContent = `‘${q}’ 검색 결과 ${list.length}개`;
    else if (groupKey) countEl.textContent = `${GROUP_META[groupKey].label} 글 ${list.length}개`;
    else if (state.category === '전체') countEl.textContent = `${labelOf('전체')} 글 ${list.length}개`;
    else countEl.textContent = `${labelOf(state.category)} · ${list.length}개`;
    if (state.mineOnly) countEl.textContent += ' · 내 글만';
    // v2.17.0: 작성자 필터 칩
    updateAuthorFilterBar(list.length);
    if (state.authorFilter) countEl.textContent += ` · 작성자 ${state.authorFilter.nickname}`;

    if (!list.length) {
      empty.hidden = false;
      if (state.mineOnly && !q) {
        // v2.16.0 '내 글만' — 내가 쓴 글이 없을 때
        $('emptyTitle').textContent = '내가 쓴 글이 없어요';
        $('emptyDesc').textContent = '이 게시판에 내가 쓴 글이 없어요. ‘내 글만’을 끄면 다른 사람 글도 볼 수 있어요.';
        if (emptyWriteBtn) {
          const canWriteMine = !isWriteBlocked(state.category) && canWriteBoard(state.category, role);
          emptyWriteBtn.hidden = !canWriteMine;
          emptyWriteBtn.textContent = state.category === RECIPE_CATEGORY ? '레시피 쓰기' : '글쓰기';
        }
        return;
      }
      if (isWriteBlocked(state.category)) {
        $('emptyTitle').textContent = '이 게시판은 읽기 전용이에요';
        $('emptyDesc').textContent = state.category === '매장 ON·OFF'
          ? '매장 ON·OFF 탭은 관리자 전용 관리 화면이에요.'
          : FIXED_READONLY_TABS.includes(state.category)
          ? '배민·쿠팡 게시판에는 글을 쓸 수 없어요. 사장님 간 이야기는 자유·질문 게시판에 남겨 주세요.'
          : '관리자가 읽기 전용으로 설정한 게시판이라 글을 쓸 수 없어요. 글쓰기가 허용된 게시판에 남겨 주세요.';
        if (emptyWriteBtn) emptyWriteBtn.hidden = true;
        return;
      }
      if (q) {
        $('emptyTitle').textContent = '검색 결과가 없어요';
        $('emptyDesc').textContent = `‘${q}’에 맞는 글이 없어요. 다른 검색어로 찾아보거나 첫 글을 남겨보세요.`;
        $('emptyWriteBtn').textContent = state.category === '자료실'
          ? '자료 올리기'
          : state.category === RECIPE_CATEGORY ? '레시피 쓰기' : '글쓰기';
      } else if (state.category === '자료실') {
        $('emptyTitle').textContent = '등록된 자료가 아직 없어요';
        $('emptyDesc').textContent = '서식·가이드·메뉴 사진처럼 도움이 되는 파일을 첫 번째로 올려보세요.';
        $('emptyWriteBtn').textContent = '첫 자료 올리기';
      } else if (state.category === '원가율 계산') {
        $('emptyTitle').textContent = '아직 원가율 계산 글이 없어요';
        $('emptyDesc').textContent = '위 계산기로 원가율을 계산해 첫 글로 올려보세요.';
        $('emptyWriteBtn').textContent = '원가율 계산 글 쓰기';
      } else if (state.category === RECIPE_CATEGORY) {
        $('emptyTitle').textContent = '아직 등록된 레시피가 없어요';
        $('emptyDesc').textContent = '소스·재료 그램수와 조리법을 적어 첫 레시피를 남겨보세요.';
        $('emptyWriteBtn').textContent = '첫 레시피 쓰기';
      } else if (state.category === '배민' || state.category === '쿠팡') {
        $('emptyTitle').textContent = `아직 ${state.category} 게시판 글이 없어요`;
        $('emptyDesc').textContent = state.category === '배민'
          ? '배민 매장 운영 팁·노하우·공지를 첫 글로 남겨보세요.'
          : '쿠팡이츠 매장 운영 팁·노하우·공지를 첫 글로 남겨보세요.';
        $('emptyWriteBtn').textContent = `${state.category} 글 쓰기`;
      } else if (state.category !== '전체') {
        $('emptyTitle').textContent = `‘${labelOf(state.category)}’ 글이 아직 없어요`;
        $('emptyDesc').textContent = '이 주제로 첫 이야기를 꺼내보세요.';
        $('emptyWriteBtn').textContent = `${labelOf(state.category)} 글 쓰기`;
      } else if (groupKey) {
        $('emptyTitle').textContent = `‘${GROUP_META[groupKey].label}’ 묶음에 아직 글이 없어요`;
        $('emptyDesc').textContent = '다른 묶음을 골라 보거나 첫 글을 남겨보세요.';
        $('emptyWriteBtn').textContent = '첫 글 쓰기';
      } else {
        $('emptyTitle').textContent = '아직 등록된 글이 없어요';
        $('emptyDesc').textContent = '첫 글을 남겨 보세요!';
        $('emptyWriteBtn').textContent = '첫 글 쓰기';
      }
      return;
    }

    empty.hidden = true;
    const fragment = document.createDocumentFragment();
    if (mobileLayout) {
      /* 모바일(시안 A): 1열 카드형 */
      listBox.classList.remove('bt-rows', 'bt-gallery');
      listBox.classList.add('bt-cards');
      list.forEach((post, i) => {
        const parsedRecipe = parseRecipe(post.body);
        fragment.append(parsedRecipe ? buildRecipeCard(post, parsedRecipe, i, animate) : buildPostCard(post, i, animate));
      });
    } else {
      /* PC(시안 B): 이미지 게시판(또는 전부 이미지 글)은 갤러리 카드 그리드, 나머지는 테이블 행 리스트형 */
      const galleryMode = boardTypeOf(state.category) === 'image' || (list.length > 0 && list.every((p) => postImagesOf(p).length > 0 && !parseRecipe(p.body)));
      if (galleryMode) {
        listBox.classList.remove('bt-cards', 'bt-rows');
        listBox.classList.add('bt-gallery');
        list.forEach((post, i) => {
          fragment.append(buildPostCard(post, i, animate));
        });
      } else {
        listBox.classList.remove('bt-cards', 'bt-gallery');
        listBox.classList.add('bt-rows');
        fragment.append(buildRowHeader());
        list.forEach((post) => {
          fragment.append(buildPostRow(post, parseRecipe(post.body)));
        });
      }
    }
    listBox.append(fragment);
  }

  /* 배민·쿠팡 인라인 대시보드는 관리자 권한이 있는 계정에만 노출하고,
     비로그인·일반 회원에게는 잠금 카드를 보여 줍니다. */
  function updateDashAccess() {
    const admin = isAdminUser();
    const loggedIn = Boolean(state.session);
    const onBaemin = state.category === '배민';
    const onCoupang = state.category === '쿠팡';
    const onCombined = state.category === COMBINED_TAB;

    // 메인 화면 좌 배민 / 우 쿠팡 7일 판매 그래프 — 관리자 + '전체' 탭에서만 (미리보기 모드는 데이터가 없어 숨김)
    const mainSales = $('mainSalesPanel');
    if (mainSales) mainSales.hidden = !(admin && !PREVIEW_MODE && state.category === '전체' && !activeNavGroup());

    const baeminDash = $('baeminDashCard');
    if (baeminDash) baeminDash.hidden = !(onBaemin && admin);
    const coupangDash = $('coupangDashCard');
    if (coupangDash) coupangDash.hidden = !(onCoupang && admin);
    const combinedDash = $('combinedDashCard');
    if (combinedDash) combinedDash.hidden = !(onCombined && admin);
    const baeminLock = $('baeminDashLock');
    if (baeminLock) baeminLock.hidden = !(onBaemin && !admin);
    const coupangLock = $('coupangDashLock');
    if (coupangLock) coupangLock.hidden = !(onCoupang && !admin);
    const combinedLock = $('combinedDashLock');
    if (combinedLock) combinedLock.hidden = !(onCombined && !admin);

    ['baemin', 'coupang', 'combined'].forEach((key) => {
      const loginBtn = $(`${key}LockLogin`);
      const memberMsg = $(`${key}LockMember`);
      if (loginBtn) loginBtn.hidden = loggedIn;
      if (memberMsg) memberMsg.hidden = !loggedIn;
    });
    syncCombinedDashLabel();
  }

  /* ===================== 관리자 대시보드 데이터 (Supabase RPC) =====================
     · 공개 저장소에는 매출 데이터가 존재하지 않습니다.
     · 관리자 로그인 토큰으로 get_dashboard_snapshot RPC를 호출해 받은 payload만
       메모리(state.dashboardData + BOSS_DASHBOARD DATA)에 올리고 렌더합니다.
     · 로그아웃 / 일반 회원 / 권한 회수 시 즉시 메모리와 화면을 비웁니다. */
  let dashRequestSeq = 0;

  function clearDashboardMemory() {
    state.dashboardData = null;
    state.dashboardStatus = 'idle';
    state.dashboardToken = null;
    state.salesCalendar = null;
    if (window.BOSS_DASHBOARD) window.BOSS_DASHBOARD.clearData();
  }

  // v2.19.0 🗓️ 매출 달력 — 스냅샷 다음에 관리자 토큰으로 최근 62일 sales_daily 를 받아 dashboard.js 에 넘깁니다.
  //   · RPC 미적용·실패 시 null → 대시보드의 매출 달력 블록은 숨겨집니다.
  async function loadSalesCalendar(token, seq) {
    let cal = null;
    try {
      cal = await api.getSalesCalendar(token);
    } catch (err) {
      console.warn('[사장님 톡] 매출 달력 데이터를 불러오지 못했어요', err);
      cal = null;
    }
    if (seq !== undefined && seq !== dashRequestSeq) return;
    if (!token || state.dashboardToken !== token || !isAdminUser()) return;
    state.salesCalendar = (cal && cal.ok === true && Array.isArray(cal.days)) ? cal : null;
    if (window.BOSS_DASHBOARD && typeof window.BOSS_DASHBOARD.setSalesCalendar === 'function') {
      window.BOSS_DASHBOARD.setSalesCalendar(state.salesCalendar);
    }
  }

  async function loadDashboardData(force) {
    const s = state.session;
    const admin = isAdminUser();
    const token = admin && s ? s.token : null;

    if (PREVIEW_MODE) {
      dashRequestSeq++;
      clearDashboardMemory();
      return;
    }

    if (!admin || !s) {
      dashRequestSeq++;
      clearDashboardMemory();
      return;
    }

    // Supabase 모드 관리자인데 토큰이 없으면(미리보기 시절 저장된 세션 등) 만료로 처리
    if (!token) {
      dashRequestSeq++;
      clearDashboardMemory();
      handleExpiredSession();
      return;
    }

    if (!force && state.dashboardToken === token &&
        (state.dashboardStatus === 'ready' || state.dashboardStatus === 'loading')) {
      return;
    }

    const seq = ++dashRequestSeq;
    state.dashboardToken = token;
    state.dashboardStatus = 'loading';
    if (window.BOSS_DASHBOARD && !window.BOSS_DASHBOARD.hasData()) {
      window.BOSS_DASHBOARD.clearData();
    }

    try {
      const data = await api.getDashboardSnapshot(token);
      if (seq !== dashRequestSeq) return;

      if (data && data.baemin && data.coupang) {
        state.dashboardData = data;
        state.dashboardStatus = 'ready';
        if (window.BOSS_DASHBOARD) window.BOSS_DASHBOARD.setData(data);
        await loadSalesCalendar(token, seq);
        return;
      }

      // null 반환: 토큰 만료·무효이거나, 토큰은 유효하지만 대시보드 스냅샷이 아직 없을 때
      // → 최고 관리자 포함 모든 계정에서 list_accounts_as_admin 으로 토큰 유효성을 확인
      state.dashboardData = null;
      state.salesCalendar = null;
      let accounts = null;
      try {
        accounts = await api.listAccountsAsAdmin(token);
      } catch (checkErr) {
        if (seq !== dashRequestSeq) return;
        state.dashboardStatus = 'empty';
        if (isSchemaMissingError(checkErr)) {
          if (window.BOSS_DASHBOARD) window.BOSS_DASHBOARD.showNotice(window.BOSS_DASHBOARD.setupNotice);
          return;
        }
        console.warn('[사장님 톡] 관리자 토큰을 확인하지 못했어요', checkErr);
        state.dashboardStatus = 'error';
        if (window.BOSS_DASHBOARD) window.BOSS_DASHBOARD.showNotice(window.BOSS_DASHBOARD.errorNotice);
        return;
      }
      if (seq !== dashRequestSeq) return;

      if (!Array.isArray(accounts)) {
        // 예전 미리보기 토큰·만료된 토큰 → 즉시 로그아웃 + 로그인 모달 안내
        state.dashboardStatus = 'expired';
        handleExpiredSession();
        return;
      }

      // 토큰은 유효한 관리자이지만 등록된 정산 데이터가 아직 없음
      state.dashboardStatus = 'empty';
      if (window.BOSS_DASHBOARD) window.BOSS_DASHBOARD.showNotice(window.BOSS_DASHBOARD.noDataNotice);
    } catch (err) {
      if (seq !== dashRequestSeq) return;
      state.dashboardData = null;
      state.salesCalendar = null;
      if (isSchemaMissingError(err)) {
        state.dashboardStatus = 'setup';
        if (window.BOSS_DASHBOARD) window.BOSS_DASHBOARD.showNotice(window.BOSS_DASHBOARD.setupNotice);
        return;
      }
      console.warn('[사장님 톡] 대시보드 데이터를 불러오지 못했어요', err);
      state.dashboardStatus = 'error';
      if (window.BOSS_DASHBOARD) {
        window.BOSS_DASHBOARD.showNotice(window.BOSS_DASHBOARD.errorNotice);
      }
    }
  }

  async function refreshSessionRoleFromServer() {
    if (PREVIEW_MODE) return;
    const s = state.session;
    if (!s || !s.token || isOwnerId(s.userId)) return;
    // 1) get_my_role RPC(등급제 마이그레이션 후): 로그인 토큰의 현재 등급(admin/vip/member)을 그대로 반영
    const my = await api.getMyRole(s.token);
    if (!state.session || state.session.token !== s.token) return;
    if (my.ok) {
      if (!my.role) return; // DB에 없는 토큰 — 관리자 토큰 확인 경로에서 만료 처리
      if (state.session.role !== my.role) {
        setSession(Object.assign({}, state.session, { role: my.role }));
      }
      return;
    }
    // 2) get_my_role RPC가 아직 없는 경우(마이그레이션 전): 관리자 승격만 확인하고, 저장된 vip 등급은 유지
    try {
      const accounts = await api.listAccountsAsAdmin(s.token);
      if (!state.session || state.session.token !== s.token) return;
      if (Array.isArray(accounts) && state.session.role !== 'admin') {
        setSession(Object.assign({}, state.session, { role: 'admin' }));
      }
    } catch (e) { /* DB 초기화 전이면 loadDashboardData 안내로 처리 */ }
  }

  /* ===================== 상단 탭 칩 · 하위 메뉴 드롭다운 =====================
     · PC(호버·≥768px): 최상위 메뉴에 마우스를 가리키면 아래로 다크 드롭다운이 열리고,
       하위가 또 있는 항목(▸)에 마우스를 가리키면 오른쪽으로 계단식 플라이아웃(하위2 → 하위3)이 열립니다.
       화면 오른쪽 끝을 넘으면 왼쪽으로 자동 플립. (▾ 배지를 누르면 고정/해제, 부모 칩 클릭=부모 게시판)
     · 모바일(터치): 부모 칩을 탭하면 하위 메뉴 시트가 아래에서 펼쳐지고
       하위 1 → 2 → 3단계까지 트리 들여쓰기로 한 번에 탭 이동할 수 있습니다. */
  const chipUi = { hoverCloseTimer: null, sheetKey: null };

  function isHoverDesktop() {
    try {
      return window.matchMedia('(hover: hover) and (pointer: fine)').matches && window.innerWidth >= 768;
    } catch (e) { return false; }
  }

  function boardPostCount(name) {
    return state.posts.filter((p) => normalizeCategory(p.category) === name).length;
  }

  function viewportWidth() {
    return window.innerWidth || document.documentElement.clientWidth || 0;
  }

  // 드롭다운/플라이아웃이 화면 오른쪽 끝을 넘으면 왼쪽으로 자동 플립
  function flipIfOverflow(wrap, panel) {
    if (!wrap || !panel) return;
    wrap.classList.remove('flip-left');
    const rect = panel.getBoundingClientRect();
    if (rect.right > viewportWidth() - 8) wrap.classList.add('flip-left');
  }

  function openChipDropdown(item, cat) {
    if (!item) return;
    clearTimeout(chipUi.hoverCloseTimer);
    document.querySelectorAll('.chip-item.open').forEach((other) => {
      if (other === item) return;
      closeChipDropdown(other);
    });
    item.classList.add('open');
    const trigger = item.querySelector('.chip');
    if (trigger) trigger.setAttribute('aria-expanded', 'true');
    const dd = item.querySelector(':scope > .chip-dropdown');
    if (dd) flipIfOverflow(item, dd);
  }

  function closeChipDropdown(item) {
    if (!item) return;
    item.classList.remove('open');
    item.classList.remove('flip-left');
    item.querySelectorAll('.chip-dropdown-sub.sub-open').forEach((s) => s.classList.remove('sub-open'));
    const trigger = item.querySelector('.chip');
    if (trigger) trigger.setAttribute('aria-expanded', 'false');
  }

  function openSubmenuFlyout(wrap) {
    if (!wrap) return;
    const sub = wrap.querySelector(':scope > .chip-submenu');
    if (!sub) return;
    wrap.classList.add('sub-open');
    flipIfOverflow(wrap, sub);
  }

  function closeChipDropdowns() {
    document.querySelectorAll('.chip-item.open').forEach((item) => closeChipDropdown(item));
  }

  function toggleChipDropdown(item, cat) {
    if (item.classList.contains('open')) closeChipDropdown(item);
    else openChipDropdown(item, cat);
  }

  function selectCategory(cat) {
    closeChipDropdowns();
    if (!canAccessCategory(cat)) {
      toast('현재 등급에서는 볼 수 없는 메뉴예요', 'error');
      return;
    }
    // v2.15.2: 글 상세를 보던 중이면 같은 게시판이든 다른 게시판이든 먼저 상세를 닫고 목록으로 나옵니다
    const fromDetail = closeDetailForMenu();
    const leavingGroup = cat === '전체' && Boolean(state.navGroup);
    const groupOutside = Boolean(state.navGroup) && cat !== '전체' && !groupCategoryList(state.navGroup).includes(cat);
    if (state.category === cat && !leavingGroup && !groupOutside) {
      if (fromDetail) {
        // v2.15.2: 상세에서 같은 메뉴를 다시 눌러도 early-return 하지 않고 목록을 새로 그려 맨 위로 이동합니다
        renderChips();
        renderFeed({ animate: false });
        window.scrollTo(0, 0);
      }
      // 이미 보고 있는 '리뷰 자동 답글' 탭을 다시 누르면 구독 상태를 새로 확인합니다
      // (미구독·만료 회원이면 오픈카톡 팝업을 다시 띄웁니다)
      if (cat === REVIEW_AUTO_TAB && state.session) {
        if (reviewUi.locked) openSubscriptionPopup();
        else loadReviewAutoTab({ showPopup: true });
      }
      if (cat === TRASH_TAB) loadTrash();
      return;
    }
    state.category = cat;
    // v2.25.0: 게시판을 열면 그 게시판을 본 것으로 기록(안 읽은 배지 0) · 새 글 배너 초기화
    state.newPostsCount = 0;
    if (cat !== '전체') markBoardSeen(cat);
    if (cat === '전체') {
      state.navGroup = null;
    } else if (groupOutside) {
      state.navGroup = null;
    }
    renderChips();
    renderFeed();
    if (fromDetail) window.scrollTo(0, 0);
    if (cat === REVIEW_AUTO_TAB && state.session) loadReviewAutoTab({ showPopup: true });
    if (cat === TRASH_TAB) loadTrash();
  }

  function buildDropdownItem(kid, depth) {
    const level = Number(depth) || 1;
    const kids = childrenOf(kid.name).filter((k) => canAccessCategory(k.name));
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chip-dropdown-item' + (state.category === kid.name ? ' active' : '')
      + (kids.length ? ' chip-dropdown-item--parent' : '');
    btn.setAttribute('role', 'menuitem');
    btn.dataset.subKey = kid.name;
    btn.dataset.depth = String(level);
    if (kids.length) btn.setAttribute('aria-haspopup', 'true');
    const titleRow = div('chip-dropdown-titlerow');
    titleRow.append(span('chip-dropdown-title', labelOf(kid.name)));
    if (kids.length) {
      const arrow = span('chip-dropdown-arrow', '▸');
      arrow.setAttribute('aria-hidden', 'true');
      titleRow.append(arrow);
    }
    btn.append(titleRow);
    const metaBits = [];
    if (kid.description) metaBits.push(kid.description);
    metaBits.push(`글 ${boardPostCount(kid.name)}개`);
    if (!kid.writable) metaBits.push('읽기 전용');
    btn.append(span('chip-dropdown-meta', metaBits.join(' · ')));
    btn.addEventListener('click', (event) => {
      event.stopPropagation();
      selectCategory(kid.name);
    });
    if (!kids.length) return btn;

    const sub = div('chip-submenu');
    sub.setAttribute('role', 'menu');
    sub.setAttribute('aria-label', `${labelOf(kid.name)} 하위 메뉴`);
    kids.forEach((child) => sub.append(buildDropdownItem(child, level + 1)));
    const wrap = div('chip-dropdown-sub');
    wrap.dataset.parentKey = kid.name;
    wrap.append(btn, sub);
    wrap.addEventListener('mouseenter', () => openSubmenuFlyout(wrap));
    wrap.addEventListener('focusin', () => openSubmenuFlyout(wrap));
    return wrap;
  }

  function buildSheetItem(board, opts) {
    const o = opts || {};
    const isParent = Boolean(o.isParent);
    const depth = Number(o.depth) || 0;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'submenu-item' + (state.category === board.name ? ' active' : '')
      + (isParent ? ' submenu-item--parent' : '')
      + (depth > 0 ? ' submenu-item--depth submenu-item--depth' + Math.min(depth, MAX_BOARD_DEPTH) : '');
    btn.dataset.subKey = board.name;
    btn.dataset.depth = String(depth);
    btn.setAttribute('role', 'menuitem');
    if (depth > 0) btn.style.paddingLeft = `${12 + (depth - 1) * 14}px`; // 트리 들여쓰기
    const main = div('submenu-item-main');
    const titleRow = div('submenu-item-titlerow');
    titleRow.append(span('submenu-item-title', labelOf(board.name)));
    if (depth > 0) titleRow.append(span('submenu-item-badge', `하위${depth}`));
    main.append(titleRow);
    const metaBits = [];
    if (isParent) metaBits.push('상위 게시판');
    if (board.description) metaBits.push(board.description);
    metaBits.push(`글 ${boardPostCount(board.name)}개`);
    if (!board.writable) metaBits.push('읽기 전용');
    main.append(span('submenu-item-meta', metaBits.join(' · ')));
    const arrow = span('submenu-item-arrow', state.category === board.name ? '✓' : '›');
    arrow.setAttribute('aria-hidden', 'true');
    btn.append(main, arrow);
    btn.addEventListener('click', () => {
      closeSubmenuSheet();
      selectCategory(board.name);
    });
    return btn;
  }

  function openSubmenuSheet(parentKey) {
    const overlay = $('submenuOverlay');
    const list = $('submenuList');
    const title = $('submenuTitle');
    const sub = $('submenuSubtitle');
    if (!overlay || !list || !title) return;
    closeChipDropdowns();
    chipUi.sheetKey = parentKey;
    title.textContent = labelOf(parentKey);
    const allKids = descendantsOf(parentKey).filter((k) => canAccessCategory(k.name));
    if (sub) sub.textContent = `하위 메뉴 ${allKids.length}개 · 최대 3단계`;
    list.textContent = '';
    const parentBoard = boardByName(parentKey) || { name: parentKey, description: '', writable: true };
    list.append(buildSheetItem(parentBoard, { isParent: true, depth: 0 }));
    const walk = (name, depth) => {
      childrenOf(name).filter((k) => canAccessCategory(k.name)).forEach((kid) => {
        list.append(buildSheetItem(kid, { depth }));
        walk(kid.name, depth + 1);
      });
    };
    walk(parentKey, 1);
    openOverlay(overlay);
    // v2.25.0 📌 하위 메뉴 시트에도 안 읽은 새 글 배지
    updateUnreadBadges();
  }

  function closeSubmenuSheet() {
    const overlay = $('submenuOverlay');
    if (overlay && !overlay.hidden) closeOverlay(overlay);
    chipUi.sheetKey = null;
  }

  /* ===================== v2.14.0 레이아웃 (PC 시안 B · 모바일 시안 A) =====================
     · body.bt-mobile 클래스 하나로 모바일(시안 A) / PC(시안 B) 레이아웃을 전환합니다.
     · PC: 접이식 좌측 사이드바(#sbNav) + 본문 상단 바(#btCrumbs·#mtThemeToggle·#mtWriteBtn) + 테이블 행 리스트
     · 모바일: 5개 그룹 한 줄 탭(#btMobileNav) + 그룹 바텀 시트(#btGroupOverlay) + 1열 카드
     · 등급(admin/vip/member/guest)에 맞춰 볼 수 없는 그룹·메뉴는 자동 숨김 */
  const NAV_ICON_SVG = {
    home: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10.5 12 3l9 7.5"/><path d="M5.5 9.5V20h13V9.5"/></svg>',
    power: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v8"/><path d="M6.3 6.3a8 8 0 1 0 11.4 0"/></svg>',
    chat: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5z"/></svg>',
    bars: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20V10"/><path d="M10 20V4"/><path d="M16 20v-7"/><path d="M21 20H3"/></svg>',
    calc: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="3"/><path d="M8 7h8"/><path d="M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15h.01M8 18.5h4"/></svg>',
    board: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5.5h16v11H8.5L4 20z"/><path d="M8 9.5h8M8 12.5h5"/></svg>',
    leaf: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 19c0-8 5-13 14-14 0 9-5 14-13 14Z"/><path d="M5 19c3-5 7-8 11-9"/></svg>',
    bowl: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 11h16v6a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z"/><path d="M2.5 11h19"/><path d="M9 7.5c0-1 1-1.4 1-2.5M14 7.5c0-1 1-1.4 1-2.5"/></svg>',
    folder: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7a2 2 0 0 1 2-2h4l2 2h6a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/></svg>',
    shield: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l7 3v5c0 4.4-2.9 8.2-7 9.6-4.1-1.4-7-5.2-7-9.6V6z"/><path d="M9 12l2 2 4-4"/></svg>',
    grid: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="7" height="7" rx="2"/><rect x="14" y="4" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><path d="M17.5 14.5v6M14.5 17.5h6"/></svg>',
    note: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4h14v12l-4 4H5z"/><path d="M15 20v-4h4"/><path d="M8.5 9h7M8.5 12.5h4.5"/></svg>',
    trash: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16"/><path d="M9.5 7V4.5h5V7"/><path d="M6.5 7l1 12.5a1.5 1.5 0 0 0 1.5 1.5h6a1.5 1.5 0 0 0 1.5-1.5l1-12.5"/><path d="M10 11v6M14 11v6"/></svg>'
  };
  const NAV_ICON_FOR = {
    '전체': 'home',
    '휴지통': 'trash',
    '매장 ON·OFF': 'power',
    [REVIEW_AUTO_TAB]: 'chat',
    [COMBINED_TAB]: 'bars',
    '배민': 'baemin',
    '쿠팡': 'coupang',
    '원가율 계산': 'calc',
    '자유': 'board',
    '식자재': 'leaf',
    '레시피': 'bowl',
    '자료실': 'folder',
    '회원 관리': 'shield',
    '게시판 관리': 'grid',
    '메모장': 'note'
  };
  const NAV_ADMIN_ONLY = ['매장 ON·OFF', COMBINED_TAB];
  const NAV_HANDLED_SET = new Set(FIXED_TABS.concat([COMBINED_TAB, REVIEW_AUTO_TAB]));
  const NAV_OPS_KEYS = ['매장 ON·OFF', REVIEW_AUTO_TAB];
  const NAV_MONEY_KEYS = [COMBINED_TAB, '배민', '쿠팡', '원가율 계산'];
  const navUi = { sheetKey: null, collapsedGroups: null, subCollapsed: null };

  /* ===================== v2.14.5 PC 사이드바 그룹 접기·펴기 =====================
     · 그룹 헤더 오른쪽의 화살표 버튼(36×36)을 누르면 필터 이동 없이 그 그룹만 접고 펴며,
       그룹 이름 줄을 누르면 기존처럼 그 묶음만 필터링합니다(접혀 있었으면 펴서 보여 줌).
     · 접힘 상태는 localStorage(bossTalk.sbGroupsCollapsed.v1)에 저장해 새로고침해도 유지합니다.
     · 접힌 그룹 헤더에는 메뉴 개수 배지가 남아 있어 안에 뭐가 몇 개 있는지 한눈에 보입니다. */
  const SB_GROUP_KEYS = ['ops', 'money', 'boards', 'admin'];

  function readStoredCollapsedGroups() {
    try {
      const raw = JSON.parse(localStorage.getItem(LS.sidebarGroupsCollapsed) || '[]');
      if (Array.isArray(raw)) return new Set(raw.filter((k) => SB_GROUP_KEYS.includes(k)));
    } catch (e) { /* 무시 */ }
    return new Set();
  }

  function ensureCollapsedGroups() {
    if (!navUi.collapsedGroups) navUi.collapsedGroups = readStoredCollapsedGroups();
    return navUi.collapsedGroups;
  }

  function persistCollapsedGroups() {
    try {
      const set = ensureCollapsedGroups();
      localStorage.setItem(LS.sidebarGroupsCollapsed, JSON.stringify(SB_GROUP_KEYS.filter((k) => set.has(k))));
    } catch (e) { /* 무시 */ }
  }

  function sbGroupCollapsed(key) {
    return ensureCollapsedGroups().has(key);
  }

  function applySbGroupDom(key, collapsed) {
    const sec = document.querySelector(`#sbNav .sb-group[data-sb-group="${key}"]`);
    if (!sec) return;
    sec.classList.toggle('is-collapsed', collapsed);
    const chev = sec.querySelector('.sb-group-chevron');
    if (chev) {
      const label = chev.dataset.groupLabel || '';
      const verb = collapsed ? '펴기' : '접기';
      chev.setAttribute('aria-expanded', String(!collapsed));
      chev.setAttribute('aria-label', `${label} ${verb}`);
      chev.title = `${label} ${verb}`;
    }
  }

  function updateSbGroupsAllBtn() {
    const btn = $('sbGroupsAllBtn');
    if (!btn) return;
    const keys = Array.from(document.querySelectorAll('#sbNav .sb-group')).map((el) => el.dataset.sbGroup);
    const allCollapsed = keys.length > 0 && keys.every((k) => sbGroupCollapsed(k));
    btn.dataset.allCollapsed = allCollapsed ? '1' : '0';
    const text = btn.querySelector('.sb-groups-all-text');
    if (text) text.textContent = allCollapsed ? '전체 펴기' : '전체 접기';
    btn.setAttribute('aria-label', allCollapsed ? '접힌 메뉴 그룹 전체 펴기' : '메뉴 그룹 전체 접기');
    btn.title = allCollapsed ? '접힌 모든 그룹 펴기' : '모든 그룹 접기';
    btn.classList.toggle('is-all-collapsed', allCollapsed);
  }

  function setGroupCollapsed(key, collapsed) {
    if (!SB_GROUP_KEYS.includes(key)) return;
    const set = ensureCollapsedGroups();
    const next = Boolean(collapsed);
    if (next) set.add(key); else set.delete(key);
    persistCollapsedGroups();
    applySbGroupDom(key, next);
    updateSbGroupsAllBtn();
  }

  function toggleAllSbGroups() {
    const keys = Array.from(document.querySelectorAll('#sbNav .sb-group')).map((el) => el.dataset.sbGroup);
    if (!keys.length) return;
    const set = ensureCollapsedGroups();
    const allCollapsed = keys.every((k) => set.has(k));
    const next = !allCollapsed; // 모두 접혀 있으면 전체 펴기, 아니면 전체 접기
    keys.forEach((k) => { if (next) set.add(k); else set.delete(k); });
    persistCollapsedGroups();
    keys.forEach((k) => applySbGroupDom(k, next));
    updateSbGroupsAllBtn();
  }

  /* ===================== v2.14.1 PC 사이드바 묶음(그룹) 필터 =====================
     · 사이드바 그룹 헤더(운영 관리 · 매출·분석 · 게시판)를 누르면 그 묶음만 펼치고,
       본문 글 목록과 상단 필터 칩도 그 묶음에 속한 게시판만 보여 줍니다.
     · '전체'를 누르면 묶음 필터가 풀리고 기본 화면(전체 글 · 기본 칩)으로 돌아갑니다. */
  const GROUP_META = {
    ops: { label: '운영 관리', desc: '매장 ON·OFF · 리뷰 자동 답글' },
    money: { label: '매출·분석', desc: '매출·정산 · 배민 · 쿠팡 · 원가율 계산' },
    boards: { label: '게시판', desc: '자유 · 식자재 · 레시피 · 자료실 글 모아보기' }
  };
  const GROUP_CARD_DESC = {
    '매장 ON·OFF': '배민·쿠팡 매장 영업 ON/OFF · 24시간 임시중지',
    [REVIEW_AUTO_TAB]: '배민·쿠팡 리뷰에 사장님 말투로 정성껏 답글',
    [COMBINED_TAB]: '배민·쿠팡 통합 입금 예정 · 최근 7일 판매',
    '배민': '배민 정산·매출·리뷰 대시보드',
    '쿠팡': '쿠팡이츠 정산·매출·리뷰 대시보드',
    '원가율 계산': '판매가·재료 원가로 원가율·남는 금액 계산'
  };

  function groupCategoryList(key, roleInput) {
    const role = roleInput || currentRole();
    if (role === 'guest') return [];
    if (key === 'ops') return NAV_OPS_KEYS.filter((k) => canAccessCategory(k, role));
    if (key === 'money') return NAV_MONEY_KEYS.filter((k) => canAccessCategory(k, role));
    if (key === 'boards') {
      const out = [];
      const walk = (name) => {
        out.push(name);
        childrenOf(name).filter((c) => canAccessCategory(c.name, role)).forEach((c) => walk(c.name));
      };
      navBoardRoots(role).forEach((b) => walk(b.name));
      if (canAccessCategory('자료실', role)) out.push('자료실');
      return out;
    }
    return [];
  }

  // 현재 본문이 '묶음 전체 보기' 상태인지 (PC 레이아웃 · 전체 카테고리 · 묶음 선택됨)
  function activeNavGroup() {
    if (isMobileLayout()) return null;
    if (state.category !== '전체') return null;
    const key = state.navGroup;
    return (key && GROUP_META[key]) ? key : null;
  }

  function isMobileLayout() {
    return document.body.classList.contains('bt-mobile');
  }

  function isIOSHandheld() {
    const ua = navigator.userAgent || '';
    if (/iPhone|iPad|iPod/i.test(ua)) return true;
    // iPadOS 13+ Safari 는 Macintosh UA + 멀티터치
    return /Macintosh/i.test(ua) && Number(navigator.maxTouchPoints) > 1;
  }

  function isMobileViewContext() {
    return window.innerWidth <= 768 || isIOSHandheld();
  }

  function desiredMobileLayout() {
    // v2.14.2: 'PC 화면으로 보기'(force-pc-view)가 켜져 있을 때만 PC 레이아웃(시안 B).
    //   그 외에는 폭·기기와 관계없이 모바일 레이아웃(시안 A)입니다.
    //   (iOS Safari 가 뷰포트 메타를 되돌린 뒤에도 1280px 를 남기는 경우까지 방어)
    if (document.body.classList.contains('force-pc-view')) return false;
    if (document.body.classList.contains('mobile-view')) return true;
    return isMobileViewContext();
  }

  // 레이아웃 전환(리사이즈 · 모바일/PC 화면 보기 토글 · 초기화)
  function updateLayoutMode(opts) {
    const o = opts || {};
    const want = desiredMobileLayout();
    const now = document.body.classList.contains('bt-mobile');
    if (want === now && !o.force) { updateViewToggleUI(); return; }
    document.body.classList.toggle('bt-mobile', want);
    // 모바일 레이아웃(시안 A)에서는 PC 묶음 필터를 풀어 줍니다
    if (want && state.navGroup) state.navGroup = null;
    if (!want && navUi.sheetKey) closeGroupSheet();
    updateViewToggleUI();
    if (o.quiet) return;
    renderChips();
    renderFeed({ animate: false });
  }

  // 사이드바 접기/펼치기 (localStorage 유지)
  function readStoredSidebarCollapsed() {
    try { return localStorage.getItem(LS.sidebarCollapsed) === '1'; } catch (e) { return false; }
  }

  function applySidebarCollapsed(on) {
    const active = Boolean(on);
    document.body.classList.toggle('sb-collapsed', active);
    const btn = $('sbCollapseBtn');
    if (btn) {
      btn.setAttribute('aria-label', active ? '사이드바 펼치기' : '사이드바 접기');
      btn.title = active ? '사이드바 펼치기' : '사이드바 접기';
    }
  }

  function toggleSidebarCollapsed() {
    const next = !document.body.classList.contains('sb-collapsed');
    applySidebarCollapsed(next);
    try { localStorage.setItem(LS.sidebarCollapsed, next ? '1' : '0'); } catch (e) { /* 무시 */ }
  }

  function navIcon(key) {
    const name = NAV_ICON_FOR[key];
    if (name === 'baemin') return span('plat-sq plat-sq--baemin', '배');
    if (name === 'coupang') return span('plat-sq plat-sq--coupang', '쿠');
    const holder = document.createElement('span');
    holder.innerHTML = NAV_ICON_SVG[name] || NAV_ICON_SVG.board; // 정적 상수
    return holder.firstElementChild;
  }

  function nodeIsAdminOnly(key) {
    return NAV_ADMIN_ONLY.includes(key);
  }

  function navNodeOf(name) {
    const board = boardByName(name);
    const role = currentRole();
    const children = childrenOf(name)
      .filter((k) => k.name !== name && canAccessCategory(k.name, role))
      .map((k) => navNodeOf(k.name));
    return {
      key: name,
      label: labelOf(name),
      desc: board ? board.description : (FIXED_TAB_DESC[name] || ''),
      writable: board ? board.writable : null,
      isBoard: Boolean(board),
      children
    };
  }

  function navBoardRoots(role) {
    return topLevelBoards().filter((b) => !NAV_HANDLED_SET.has(b.name) && canAccessCategory(b.name, role));
  }

  // PC(시안 B) 사이드바 그룹
  function sidebarNavGroups(role) {
    if (role === 'guest') return [];
    const groups = [];
    if (canAccessCategory('전체', role)) {
      groups.push({ key: 'home', label: '', items: [navNodeOf('전체')] });
    }
    const ops = NAV_OPS_KEYS.filter((k) => canAccessCategory(k, role)).map((k) => navNodeOf(k));
    if (ops.length) groups.push({ key: 'ops', label: '운영 관리', items: ops });
    const money = NAV_MONEY_KEYS.filter((k) => canAccessCategory(k, role)).map((k) => navNodeOf(k));
    if (money.length) groups.push({ key: 'money', label: '매출·분석', items: money });
    const boards = navBoardRoots(role).map((b) => navNodeOf(b.name));
    if (canAccessCategory('자료실', role)) boards.push(navNodeOf('자료실'));
    if (boards.length) groups.push({ key: 'boards', label: '게시판', items: boards });
    return groups;
  }

  // 모바일(시안 A) 5개 그룹 탭
  function mobileNavGroups(role) {
    if (role === 'guest') return [];
    const groups = [];
    if (canAccessCategory('전체', role)) {
      groups.push({ key: 'home', label: '홈', direct: '전체', items: [navNodeOf('전체')] });
    }
    const ops = NAV_OPS_KEYS.filter((k) => canAccessCategory(k, role)).map((k) => navNodeOf(k));
    if (ops.length) groups.push({ key: 'ops', label: '운영 관리', items: ops });
    const money = NAV_MONEY_KEYS.filter((k) => canAccessCategory(k, role)).map((k) => navNodeOf(k));
    if (money.length) groups.push({ key: 'money', label: '매출·원가', items: money });
    const community = navBoardRoots(role).map((b) => navNodeOf(b.name));
    if (community.length) groups.push({ key: 'community', label: '커뮤니티', items: community });
    if (canAccessCategory('자료실', role)) {
      groups.push({ key: 'resources', label: '자료실', direct: '자료실', items: [navNodeOf('자료실')] });
    }
    return groups;
  }

  function nodeHasActive(node) {
    if (node.key === state.category) return true;
    return (node.children || []).some(nodeHasActive);
  }

  function buildSidebarNode(node, depth) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'sb-item'
      + (depth > 0 ? ` sb-item--child sb-depth-${Math.min(depth, 3)}` : '')
      + (node.key === state.category ? ' is-active' : '');
    btn.dataset.navKey = node.key;
    btn.title = node.label + (node.desc ? ` — ${node.desc}` : '');
    if (depth === 0) btn.append(navIcon(node.key));
    btn.append(span('sb-text', node.label));
    if (node.key === REVIEW_AUTO_TAB) btn.append(span('sub-tag', '구독권'));
    if (nodeIsAdminOnly(node.key)) btn.append(span('admin-tag', '관리자'));
    btn.addEventListener('click', () => selectCategory(node.key));
    return btn;
  }

  const SB_CHEVRON_SVG = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
  const SB_ALL_SVG = '<svg class="sb-groups-all-ic" viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m7 9 5-5 5 5"/><path d="m7 15 5 5 5-5"/></svg>';

  function buildSidebarGroupChevron(key, label) {
    const collapsed = sbGroupCollapsed(key);
    const chev = document.createElement('button');
    chev.type = 'button';
    chev.className = 'sb-group-chevron';
    chev.dataset.groupChevron = key;
    chev.dataset.groupLabel = label;
    chev.setAttribute('aria-controls', `sbGroupBody-${key}`);
    chev.setAttribute('aria-expanded', String(!collapsed));
    const verb = collapsed ? '펴기' : '접기';
    chev.setAttribute('aria-label', `${label} ${verb}`);
    chev.title = `${label} ${verb}`;
    chev.innerHTML = SB_CHEVRON_SVG;
    chev.addEventListener('click', () => setGroupCollapsed(key, !sbGroupCollapsed(key)));
    return chev;
  }

  function buildSidebarGroup(key, label, count, opts, buildItems) {
    const o = opts || {};
    const collapsed = sbGroupCollapsed(key);
    const sec = document.createElement('section');
    sec.className = 'sb-group' + (collapsed ? ' is-collapsed' : '');
    sec.dataset.sbGroup = key;
    const head = div('sb-group-head');
    const titleBtn = document.createElement('button');
    titleBtn.type = 'button';
    titleBtn.className = 'sb-group-title' + (o.active ? ' is-active' : '');
    titleBtn.dataset.groupKey = key;
    titleBtn.title = o.isAdmin
      ? '관리자 도구 접기·펴기'
      : (o.active ? `${label} 묶음 전체 보기` : `${label} 묶음만 보기 (누르면 이 묶음만 표시)`);
    titleBtn.append(span('sb-group-name', label));
    const badge = span('sb-group-count', String(count));
    badge.title = `메뉴 ${count}개`;
    titleBtn.append(badge);
    titleBtn.addEventListener('click', () => {
      if (o.isAdmin) setGroupCollapsed('admin', !sbGroupCollapsed('admin'));
      else selectGroup(key);
    });
    head.append(titleBtn, buildSidebarGroupChevron(key, label));
    sec.append(head);
    const body = div('sb-group-body');
    body.id = `sbGroupBody-${key}`;
    const inner = div('sb-group-inner');
    body.append(inner);
    buildItems(inner);
    sec.append(body);
    return sec;
  }

  function buildGroupsAllBtn() {
    const wrap = div('sb-groups-tools');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'sbGroupsAllBtn';
    btn.className = 'sb-groups-all';
    btn.innerHTML = SB_ALL_SVG;
    btn.append(span('sb-groups-all-text', '전체 접기'));
    btn.addEventListener('click', toggleAllSbGroups);
    wrap.append(btn);
    return wrap;
  }

  function adminToolItems() {
    return [
      { act: 'role', label: '회원 관리', iconKey: '회원 관리', title: '회원 관리 — 권한 주기·회수·추방' },
      { act: 'board', label: '게시판 관리', iconKey: '게시판 관리', title: '게시판 관리 — 추가·삭제·순서·이름' },
      { act: 'memo', label: '메모장', iconKey: '메모장', title: '메모장' }
    ].concat(isOwnerUser() ? [
      { act: 'trash', label: '휴지통', iconKey: '휴지통', title: '휴지통 — 삭제된 글 7일 보관·복원·영구삭제' }
    ] : []);
  }

  function buildAdminToolBtn(t) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'sb-item' + (t.act === 'trash' && state.category === TRASH_TAB ? ' is-active' : '');
    btn.dataset.navAction = t.act;
    btn.title = t.title;
    btn.append(navIcon(t.iconKey));
    btn.append(span('sb-text', t.label));
    if (t.act === 'trash') {
      const badge = span('sb-right sb-trash-badge', String(state.trashCount || 0));
      badge.dataset.trashCount = '1';
      badge.hidden = !(Number(state.trashCount) > 0);
      btn.append(badge);
    }
    btn.addEventListener('click', () => {
      if (t.act === 'role') openRoleModal();
      else if (t.act === 'board') openBoardModal();
      else if (t.act === 'trash') selectCategory(TRASH_TAB);
      else openMemoModal();
    });
    return btn;
  }

  /* ===================== v2.20.0 PC 사이드바 하위 메뉴 접기·펴기 =====================
     · 하위 메뉴가 있는 항목 오른쪽에 화살표 토글을 두고, 접힌 상태는 localStorage 에 기억합니다.
     · 지금 선택된 게시판이 하위에 있으면 그 부모는 항상 펼쳐 둡니다. */
  function readStoredSubCollapsed() {
    try {
      const raw = JSON.parse(localStorage.getItem(LS.sidebarSubCollapsed) || '[]');
      if (Array.isArray(raw)) return new Set(raw.map(String));
    } catch (e) { /* 무시 */ }
    return new Set();
  }
  function ensureSubCollapsed() {
    if (!navUi.subCollapsed) navUi.subCollapsed = readStoredSubCollapsed();
    return navUi.subCollapsed;
  }
  function sbSubCollapsed(key) {
    return ensureSubCollapsed().has(String(key));
  }
  function persistSubCollapsed() {
    try { localStorage.setItem(LS.sidebarSubCollapsed, JSON.stringify(Array.from(ensureSubCollapsed()))); } catch (e) { /* 무시 */ }
  }
  function applySbSubDom(key, collapsed) {
    Array.from(document.querySelectorAll('#sbNav .sb-node'))
      .filter((el) => el.dataset.sbNode === String(key))
      .forEach((wrap) => {
        wrap.classList.toggle('is-sub-collapsed', collapsed);
        const chev = wrap.querySelector('.sb-sub-chevron');
        if (chev) {
          const label = chev.dataset.subLabel || '';
          const verb = collapsed ? '펴기' : '접기';
          chev.setAttribute('aria-expanded', String(!collapsed));
          chev.setAttribute('aria-label', `${label} 하위 메뉴 ${verb}`);
          chev.title = `${label} 하위 메뉴 ${verb}`;
        }
      });
  }
  function setSbSubCollapsed(key, collapsed) {
    const set = ensureSubCollapsed();
    if (collapsed) set.add(String(key)); else set.delete(String(key));
    persistSubCollapsed();
    applySbSubDom(key, collapsed);
  }
  function buildSidebarNodeTree(node, depth) {
    const kids = node.children || [];
    const wrap = div('sb-node' + (depth > 0 ? ' sb-node--child' : ''));
    wrap.dataset.sbNode = node.key;
    const row = div('sb-node-row');
    row.append(buildSidebarNode(node, depth));
    let collapsed = false;
    if (kids.length) {
      const activeChild = kids.some(nodeHasActive);
      collapsed = !activeChild && sbSubCollapsed(node.key);
      const chev = document.createElement('button');
      chev.type = 'button';
      chev.className = 'sb-sub-chevron';
      chev.dataset.subChevron = node.key;
      chev.dataset.subLabel = node.label;
      chev.setAttribute('aria-expanded', String(!collapsed));
      const verb = collapsed ? '펴기' : '접기';
      chev.setAttribute('aria-label', `${node.label} 하위 메뉴 ${verb}`);
      chev.title = `${node.label} 하위 메뉴 ${verb}`;
      chev.innerHTML = SB_CHEVRON_SVG;
      chev.addEventListener('click', (event) => {
        event.stopPropagation();
        const nowCollapsed = wrap.classList.contains('is-sub-collapsed');
        setSbSubCollapsed(node.key, !nowCollapsed);
      });
      row.append(chev);
    }
    wrap.append(row);
    if (kids.length) {
      const box = div('sb-children');
      box.dataset.sbChildren = node.key;
      kids.forEach((c) => box.append(buildSidebarNodeTree(c, depth + 1)));
      wrap.append(box);
      if (collapsed) wrap.classList.add('is-sub-collapsed');
    }
    return wrap;
  }

  function renderSidebarNav() {
    const nav = $('sbNav');
    if (!nav) return;
    nav.textContent = '';
    const role = currentRole();
    const groups = sidebarNavGroups(role);
    if (role === 'guest') {
      nav.append(div('sb-empty', '로그인하면 등급에 맞는 메뉴가 열려요.'));
    }
    const filterKey = (state.navGroup && GROUP_META[state.navGroup] && groups.some((g) => g.key === state.navGroup))
      ? state.navGroup : null;
    const walk = (parent, node, depth) => {
      parent.append(buildSidebarNodeTree(node, depth));
    };
    let allBtnAdded = false;
    const addAllBtnOnce = () => {
      if (allBtnAdded) return;
      allBtnAdded = true;
      nav.append(buildGroupsAllBtn());
    };
    groups.forEach((g) => {
      if (!g.label) { g.items.forEach((it) => walk(nav, it, 0)); return; }
      addAllBtnOnce();
      nav.append(buildSidebarGroup(g.key, g.label, countNavNodes(g.items), { active: filterKey === g.key }, (inner) => {
        g.items.forEach((it) => walk(inner, it, 0));
      }));
    });
    if (role === 'admin') {
      addAllBtnOnce();
      const tools = adminToolItems();
      nav.append(buildSidebarGroup('admin', '관리자 도구', tools.length, { isAdmin: true }, (inner) => {
        tools.forEach((t) => inner.append(buildAdminToolBtn(t)));
      }));
    }
    updateSbGroupsAllBtn();
    // v2.25.0 📌 사이드바를 다시 그릴 때마다 안 읽은 새 글 배지 갱신
    updateUnreadBadges();
  }

  // 사이드바 그룹 이름 클릭 → 그 묶음만 펼치고 본문 · 필터 칩도 그 묶음으로 전환합니다
  function selectGroup(key) {
    const role = currentRole();
    if (role === 'guest' || !GROUP_META[key]) return;
    const groups = sidebarNavGroups(role);
    if (!groups.some((g) => g.key === key)) return;
    // 접혀 있던 그룹 이름을 누르면 먼저 펴서 메뉴가 보이게 합니다
    if (sbGroupCollapsed(key)) setGroupCollapsed(key, false);
    // v2.15.2: 글 상세를 보던 중 그룹 이름을 눌러도 상세를 닫고 묶음 목록으로 나옵니다
    const fromDetail = closeDetailForMenu();
    if (state.navGroup === key && state.category === '전체') {
      if (fromDetail) {
        renderChips();
        renderFeed({ animate: false });
        window.scrollTo(0, 0);
      } else {
        renderSidebarNav();
      }
      return;
    }
    state.navGroup = key;
    state.category = '전체';
    state.query = '';
    state.newPostsCount = 0;
    syncSearchInputs();
    renderChips();
    renderFeed({ animate: false });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function groupHasActive(g) {
    if (g.direct && g.direct === state.category) return true;
    return g.items.some(nodeHasActive);
  }

  function renderMobileNav() {
    const nav = $('btMobileNav');
    if (!nav) return;
    nav.textContent = '';
    const role = currentRole();
    const groups = mobileNavGroups(role);
    if (!groups.length) { nav.hidden = true; return; }
    nav.hidden = false;
    const overlayOpen = $('btGroupOverlay') && !$('btGroupOverlay').hidden;
    groups.forEach((g) => {
      const direct = Boolean(g.direct) && !(g.items[0] && g.items[0].children && g.items[0].children.length);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'bt-mnav-item' + (groupHasActive(g) ? ' is-active' : '');
      btn.dataset.groupKey = g.key;
      if (direct) {
        if (g.key === 'home') {
          // v2.14.1 모바일 홈 버튼 확대 — 집 아이콘 + 글자, 더 큰 터치 영역
          btn.classList.add('bt-mnav-item--home');
          const holder = document.createElement('span');
          holder.innerHTML = NAV_ICON_SVG.home; // 정적 상수
          const ic = holder.firstElementChild;
          ic.classList.add('bt-mnav-home-ic');
          btn.append(ic);
        }
        btn.append(document.createTextNode(g.label));
        if (groupHasActive(g)) btn.setAttribute('aria-current', 'page');
        btn.addEventListener('click', () => selectCategory(g.direct));
      } else {
        btn.append(document.createTextNode(g.label));
        const holder = document.createElement('span');
        holder.innerHTML = '<svg class="caret" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
        btn.append(holder.firstElementChild);
        btn.setAttribute('aria-haspopup', 'true');
        btn.setAttribute('aria-expanded', String(Boolean(overlayOpen && navUi.sheetKey === g.key)));
        btn.addEventListener('click', () => openGroupSheet(g.key));
      }
      nav.append(btn);
    });
    // v2.25.0 📌 모바일 그룹 탭 배지 갱신
    updateUnreadBadges();
  }

  function countNavNodes(items) {
    return (items || []).reduce((sum, n) => sum + 1 + countNavNodes(n.children), 0);
  }

  function buildGroupSheetItem(node, depth) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'submenu-item'
      + (node.key === state.category ? ' active' : '')
      + (depth > 0 ? ` submenu-item--depth submenu-item--depth${Math.min(depth, 3)}` : '');
    btn.dataset.subKey = node.key;
    btn.dataset.depth = String(depth);
    btn.setAttribute('role', 'menuitem');
    const main = div('bt-group-item-main');
    const iconBox = span('bt-group-item-ic');
    iconBox.append(navIcon(node.key));
    main.append(iconBox);
    const text = div('bt-group-item-text');
    const titleRow = div('submenu-item-titlerow');
    titleRow.append(span('submenu-item-title', node.label));
    if (depth > 0) titleRow.append(span('submenu-item-badge', `하위${depth}`));
    if (nodeIsAdminOnly(node.key)) titleRow.append(span('admin-tag', '관리자'));
    if (node.key === REVIEW_AUTO_TAB) titleRow.append(span('sub-tag', '구독권'));
    text.append(titleRow);
    const metaBits = [];
    if (node.desc) metaBits.push(node.desc);
    metaBits.push(`글 ${boardPostCount(node.key)}개`);
    if (node.writable === false) metaBits.push('읽기 전용');
    text.append(span('submenu-item-meta', metaBits.join(' · ')));
    main.append(text);
    const arrow = span('submenu-item-arrow', node.key === state.category ? '✓' : '›');
    arrow.setAttribute('aria-hidden', 'true');
    btn.append(main, arrow);
    btn.addEventListener('click', () => {
      closeGroupSheet();
      selectCategory(node.key);
    });
    return btn;
  }

  function openGroupSheet(key) {
    const overlay = $('btGroupOverlay');
    if (!overlay) return;
    const groups = mobileNavGroups(currentRole());
    const g = groups.find((x) => x.key === key);
    if (!g) return;
    navUi.sheetKey = key;
    const title = $('btGroupSheetTitle');
    if (title) title.textContent = g.label;
    const sub = $('btGroupSheetSubtitle');
    if (sub) sub.textContent = `${g.label} 메뉴 ${countNavNodes(g.items)}개`;
    const list = $('btGroupSheetList');
    if (!list) return;
    list.textContent = '';
    const walk = (node, depth) => {
      list.append(buildGroupSheetItem(node, depth));
      (node.children || []).forEach((c) => walk(c, depth + 1));
    };
    g.items.forEach((it) => walk(it, 0));
    openOverlay(overlay);
    renderMobileNav();
    // v2.25.0 📌 그룹 바텀 시트 게시판 목록에도 안 읽은 새 글 배지
    updateUnreadBadges();
  }

  function closeGroupSheet() {
    const overlay = $('btGroupOverlay');
    if (overlay && !overlay.hidden) closeOverlay(overlay);
    navUi.sheetKey = null;
    renderMobileNav();
  }

  function sidebarGroupLabelOf(cat) {
    if (cat === '전체') return '';
    if (cat === TRASH_TAB) return '관리자 도구';
    if (NAV_OPS_KEYS.includes(cat)) return '운영 관리';
    if (NAV_MONEY_KEYS.includes(cat)) return '매출·분석';
    return '게시판';
  }

  // v2.15.2 빵부스러기 그룹 이름 → 사이드바 묶음 키 (selectGroup 이동용 · 관리자 도구는 묶음 필터가 없어 null)
  function sidebarGroupKeyOf(cat) {
    if (cat === '전체' || cat === TRASH_TAB) return null;
    if (NAV_OPS_KEYS.includes(cat)) return 'ops';
    if (NAV_MONEY_KEYS.includes(cat)) return 'money';
    return 'boards';
  }

  function updatePageHead() {
    const head = $('btPageHead');
    if (!head) return;
    const guest = currentRole() === 'guest';
    head.hidden = guest;
    if (guest) return;
    const cat = state.category;
    const groupKey = activeNavGroup();
    const board = boardByName(cat);
    const titleEl = $('btPageTitle');
    const descEl = $('btPageDesc');
    if (titleEl) titleEl.textContent = groupKey ? GROUP_META[groupKey].label : labelOf(cat);
    if (descEl) {
      descEl.textContent = groupKey
        ? GROUP_META[groupKey].desc
        : cat === '전체'
          ? '모든 게시판 글 모아보기'
          : ((board && board.description) || FIXED_TAB_DESC[cat] || '');
    }
    renderStats();
  }

  function renderCrumbs() {
    const box = $('btCrumbs');
    if (!box) return;
    box.textContent = '';
    const homeBtn = document.createElement('button');
    homeBtn.type = 'button';
    homeBtn.className = 'bt-crumb-home';
    homeBtn.textContent = '홈';
    homeBtn.title = '메인으로';
    homeBtn.addEventListener('click', goHomeMain);
    box.append(homeBtn);
    if (currentRole() === 'guest') return;
    const cat = state.category;
    const sepEl = () => { const s = document.createElement('i'); s.className = 'sep-arrow'; s.textContent = '›'; return s; };
    // v2.15.2: 빵부스러기의 그룹 이름 · 현재 게시판 이름도 버튼으로 만들어 누르면 목록으로 복귀합니다
    const crumbBtn = (cls, text, title, onClick) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = cls;
      b.textContent = text;
      if (title) b.title = title;
      b.addEventListener('click', onClick);
      return b;
    };
    if (cat === '전체') {
      box.append(sepEl());
      const gk = activeNavGroup();
      if (gk) {
        box.append(crumbBtn('bt-crumb-link bt-crumb-current', GROUP_META[gk].label, `${GROUP_META[gk].label} 묶음 목록 보기`, () => selectGroup(gk)));
      } else {
        box.append(crumbBtn('bt-crumb-link bt-crumb-current', labelOf('전체'), '전체 글 목록 보기', () => selectCategory('전체')));
      }
      return;
    }
    const grp = sidebarGroupLabelOf(cat);
    if (grp) {
      box.append(sepEl());
      const grpKey = sidebarGroupKeyOf(cat);
      if (grpKey && GROUP_META[grpKey]) {
        box.append(crumbBtn('bt-crumb-link crumb-group', grp, `${grp} 묶음 목록 보기`, () => selectGroup(grpKey)));
      } else {
        box.append(span('crumb-group', grp));
      }
    }
    box.append(sepEl());
    box.append(crumbBtn('bt-crumb-link bt-crumb-current', labelOf(cat), `${labelOf(cat)} 목록 보기`, () => selectCategory(cat)));
  }

  function updateSidebarUser() {
    const userEl = $('sbUser');
    if (!userEl) return;
    const loggedIn = Boolean(state.session);
    userEl.hidden = !loggedIn;
    const loginBtn = $('sbLoginBtn');
    if (loginBtn) loginBtn.hidden = loggedIn;
    if (!loggedIn) return;
    const name = state.session.nickname || state.session.userId;
    const role = currentRole();
    const roleText = role === 'admin'
      ? (isOwnerId(state.session.userId) ? '최고 관리자' : '관리자')
      : role === 'vip' ? 'VIP' : '일반 회원';
    const nameEl = $('sbUserName');
    const roleEl = $('sbUserRole');
    const avEl = $('sbUserAvatar');
    if (nameEl) nameEl.textContent = name;
    if (roleEl) roleEl.textContent = roleText;
    if (avEl) {
      avEl.textContent = name.trim().charAt(0) || '?';
      avEl.style.background = role === 'admin'
        ? 'linear-gradient(140deg, #F5C76A, #E23744)'
        : role === 'vip'
        ? 'linear-gradient(140deg, #A78BFA, #60A5FA)'
        : `linear-gradient(140deg, ${avatarColor(name)}, ${avatarColor(name + 'x')})`;
    }
    userEl.setAttribute('aria-label', `${name}님 계정 열기 (${roleText})`);
  }

  function renderNavigation() {
    renderSidebarNav();
    renderMobileNav();
    updatePageHead();
    renderCrumbs();
    updateSidebarUser();
    // v2.25.0 📌 안 읽은 새 글 배지 (사이드바 · 상단 탭 · 모바일 목록)
    updateUnreadBadges();
  }

  function formatDateShort(iso) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${d.getFullYear()}-${mm}-${dd}`;
  }

  function miniAv(name) {
    const s = document.createElement('span');
    s.className = 'mini-av';
    s.setAttribute('aria-hidden', 'true');
    s.textContent = String(name || '?').trim().charAt(0) || '?';
    return s;
  }

  function rowExcerptText(post, parsedRecipe) {
    let text = '';
    if (parsedRecipe) {
      const r = parsedRecipe.recipe;
      text = `재료 ${r.items.length}개 · ${r.items.slice(0, 4).map((it) => recipeItemText(it, 1)).join(' · ')}`;
      if (r.memo) text += ` — ${r.memo.replace(/\s+/g, ' ').trim()}`;
    } else {
      text = String(post.body || '').replace(/\s+/g, ' ').trim();
    }
    if (post.file) text = `📎 ${post.file.file_name} · ${text}`;
    return text;
  }

  function buildRowHeader() {
    const head = div('bt-feed-cols');
    head.setAttribute('aria-hidden', 'true');
    ['게시판', '제목', '작성자', '작성일', '조회', '좋아요', '댓글'].forEach((t, i) => {
      head.append(span(i >= 4 ? 'c-stat' : '', t));
    });
    return head;
  }

  function buildPostRow(post, parsedRecipe) {
    const info = noticeInfoOf(post);
    const images = postImagesOf(post);
    const row = document.createElement('div');
    row.className = 'bt-row' + (info.pinned ? ' is-notice' : '') + (images.length ? ' bt-row--media' : '') + (images.length ? '' : ' bt-row--slim');
    row.setAttribute('role', 'button');
    row.tabIndex = 0;
    row.dataset.postId = String(post.id);
    row.setAttribute('aria-label', `${labelOf(post.category)} 글: ${info.title}`);
    row.addEventListener('click', () => navigateToPost(post.id));
    row.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        if (event.target && event.target !== row && event.target.closest && event.target.closest('a')) return;
        event.preventDefault();
        navigateToPost(post.id);
      }
    });

    const badgeCell = div('cell-badge');
    badgeCell.append(catBadge(post.category));
    if (info.pinned) badgeCell.append(span('note-line', '📌 상단 고정'));
    const privateBadge = buildPrivateBadge(post);
    if (privateBadge) badgeCell.append(privateBadge);
    const permBadges = buildPermBadges(post, 'perm-badges--row');
    if (permBadges) badgeCell.append(permBadges);
    const noticeToggle = buildNoticeToggle(post, 'row');
    if (noticeToggle) badgeCell.append(noticeToggle);

    const main = div('cell-main');
    const title = document.createElement('h3');
    title.className = 'row-title';
    title.textContent = info.title;
    const excerpt = document.createElement('p');
    excerpt.className = 'row-excerpt';
    excerpt.textContent = rowExcerptText(post, parsedRecipe);
    main.append(title, excerpt);
    // v2.22.0 📝 PC 일반 글(행)도 본문이 길면 한 줄로 접어 두고 '더보기 / 접기' (레시피 글 제외)
    if (!parsedRecipe) {
      const flatBody = String(post.body || '').replace(/\s+/g, ' ').trim();
      if (flatBody.length > 100) {
        row.classList.add('has-long-excerpt');
        excerpt.textContent = flatBody;
        const more = div('row-more');
        const moreBtn = document.createElement('button');
        moreBtn.type = 'button';
        moreBtn.className = 'row-more-btn';
        moreBtn.dataset.rowMore = String(post.id);
        moreBtn.setAttribute('aria-expanded', 'false');
        moreBtn.textContent = '더보기';
        moreBtn.setAttribute('aria-label', `${info.title} 본문 더보기`);
        ['click', 'keydown', 'pointerdown'].forEach((ev) => moreBtn.addEventListener(ev, (event) => event.stopPropagation()));
        moreBtn.addEventListener('click', (event) => {
          event.stopPropagation();
          const expanded = !row.classList.contains('is-expanded');
          row.classList.toggle('is-expanded', expanded);
          moreBtn.setAttribute('aria-expanded', String(expanded));
          moreBtn.textContent = expanded ? '접기' : '더보기';
          moreBtn.setAttribute('aria-label', `${info.title} 본문 ${expanded ? '접기' : '더보기'}`);
        });
        more.append(moreBtn);
        main.append(more);
      }
    }

    // v2.15.0: 이미지 글이면 PC 테이블 행에서도 썸네일이 바로 보입니다
    if (images.length) {
      const strip = div('row-thumbs');
      strip.setAttribute('aria-label', `이미지 ${images.length}장`);
      images.slice(0, 3).forEach((im, idx) => {
        const img = document.createElement('img');
        img.className = 'row-thumb';
        // v2.16.0: PC 테이블 행 썸네일도 가벼운 thumb 우선
        img.src = imageThumbOf(im);
        img.alt = `${info.title} 이미지 ${idx + 1}`;
        img.loading = 'lazy';
        img.decoding = 'async';
        strip.append(img);
      });
      if (images.length > 3) strip.append(span('row-thumbs-more', `+${images.length - 3}`));
      main.append(strip);
    }
    const shortcut = buildLinkShortcut(post, 'row');
    if (shortcut) main.append(shortcut);

    // v2.17.0 작성자 닉네임 클릭 → 그 작성자 글만 모아보기
    const author = document.createElement('button');
    author.type = 'button';
    author.className = 'cell-author author-link';
    author.dataset.authorFilter = String(post.author_id || post.nickname || '');
    author.setAttribute('aria-label', `${post.nickname || '작성자'}님 글만 모아보기`);
    author.title = `${post.nickname || '작성자'}님 글만 모아보기`;
    author.append(miniAv(post.nickname), span('author-name', post.nickname));
    author.addEventListener('click', (event) => {
      event.stopPropagation();
      event.preventDefault();
      toggleAuthorFilter(post);
    });
    author.addEventListener('keydown', (event) => event.stopPropagation());
    const date = div('cell-date', formatDateShort(post.created_at));
    const view = div('cell-stat cell-view');
    const viewNum = span('view-num', String(Number(post.viewCount) || 0));
    viewNum.dataset.viewPost = String(post.id);
    view.append(viewNum);
    const like = div('cell-stat', String(post.likeCount || 0));
    const comment = div('cell-stat', String(post.commentCount || 0));
    row.append(badgeCell, main, author, date, view, like, comment);
    return row;
  }

  function renderChips() {
    const box = $('categoryChips');
    if (!box) return;
    const hoverDesktop = isHoverDesktop();
    box.textContent = '';
    const role = currentRole();
    const allCats = categoriesForRole(role);
    if (!allCats.length) {
      const wrap = $('chipsWrap');
      if (wrap) wrap.hidden = true;
      updateWriteLabels();
      renderNavigation();
      return;
    }
    // PC(시안 B) 본문 필터 칩: 고정 기능 탭(매장 ON·OFF·배민·쿠팡·원가율 계산·리뷰 자동 답글)은 사이드바가 담당하므로
    // 게시판만 필터 칩으로 보여 줍니다 (전체 + 게시판 + 자료실 — 자료실은 맨 끝).
    // v2.14.1 사이드바 묶음(그룹) 필터가 켜져 있으면 그 묶음에 속한 메뉴 칩만 보여 줍니다.
    const chipGroup = (!isMobileLayout() && state.navGroup && GROUP_META[state.navGroup]) ? state.navGroup : null;
    let cats;
    if (chipGroup) {
      if (chipGroup === 'boards') {
        const roots = navBoardRoots(role).map((b) => b.name);
        cats = roots.concat(canAccessCategory('자료실', role) ? ['자료실'] : []);
      } else {
        cats = groupCategoryList(chipGroup, role);
      }
    } else {
      const filtered = allCats.filter((c) => c === '전체' || c === '자료실' || Boolean(boardByName(c)));
      cats = filtered.filter((c) => c !== '자료실').concat(filtered.filter((c) => c === '자료실'));
    }
    const wrapEl = $('chipsWrap');
    if (wrapEl) wrapEl.hidden = false;
    cats.forEach((cat) => {
      const label = labelOf(cat);
      const kids = hasChildren(cat) ? childrenOf(cat).filter((k) => canAccessCategory(k.name)) : [];
      const active = state.category === cat;
      const inGroup = descendantsOf(cat).some((k) => k.name === state.category);

      if (!kids.length) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'chip' + (active ? ' active' : '');
        btn.setAttribute('role', 'tab');
        btn.setAttribute('aria-selected', String(active));
        btn.dataset.tabKey = cat;
        btn.textContent = label;
        if (label !== cat) btn.title = `기본 이름: ${cat}`;
        btn.addEventListener('click', () => selectCategory(cat));
        box.append(btn);
        return;
      }

      const item = document.createElement('div');
      item.className = 'chip-item has-children' + ((active || inGroup) ? ' is-active-group' : '');
      item.dataset.chipParent = cat;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip chip--parent' + (active ? ' active' : '') + (!active && inGroup ? ' group-active' : '');
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', String(active));
      btn.setAttribute('aria-haspopup', 'true');
      btn.setAttribute('aria-expanded', 'false');
      btn.dataset.tabKey = cat;
      if (label !== cat) btn.title = `기본 이름: ${cat}`;
      const labelSpan = span('chip-label', label);
      const caret = span('chip-caret', '▾');
      caret.setAttribute('aria-hidden', 'true');
      btn.append(labelSpan, caret);
      btn.addEventListener('click', (event) => {
        const onCaret = event.target && event.target.closest && event.target.closest('.chip-caret');
        if (hoverDesktop) {
          if (onCaret) {
            toggleChipDropdown(item, cat);
            return;
          }
          selectCategory(cat);
          return;
        }
        openSubmenuSheet(cat);
      });

      const dropdown = div('chip-dropdown');
      dropdown.setAttribute('role', 'menu');
      dropdown.setAttribute('aria-label', `${label} 하위 메뉴`);
      kids.forEach((kid) => dropdown.append(buildDropdownItem(kid, 1)));

      item.append(btn, dropdown);

      if (hoverDesktop) {
        item.addEventListener('mouseenter', () => openChipDropdown(item, cat));
        item.addEventListener('mouseleave', () => {
          clearTimeout(chipUi.hoverCloseTimer);
          chipUi.hoverCloseTimer = setTimeout(() => {
            if (!item.matches(':hover') && !item.contains(document.activeElement)) closeChipDropdown(item);
          }, 180);
        });
        item.addEventListener('focusin', () => openChipDropdown(item, cat));
        item.addEventListener('focusout', () => {
          setTimeout(() => { if (!item.contains(document.activeElement)) closeChipDropdown(item); }, 20);
        });
      }
      box.append(item);
    });
    updateWriteLabels();
    renderNavigation();
  }

  /* ===================== v2.17.0 👤 작성자 글 모아보기 필터 =====================
     · 목록·상세의 작성자 닉네임을 누르면 그 작성자 글만 모아서 보고, 다시 누르거나 [해제]로 풉니다.
     · 기존 필터 칩(게시판) 위에 별도 칩(#authorFilterBar)을 보여 주고, 켜면 ‘전체’ 게시판 기준으로 봅니다. */
  function authorFilterMatches(post) {
    const af = state.authorFilter;
    if (!af || !post) return true;
    const afId = af.authorId ? normalizeUserId(af.authorId) : '';
    const pId = normalizeUserId(post.author_id || '');
    if (afId && pId) return afId === pId;
    return String(post.nickname || '') === String(af.nickname || '');
  }
  function authorFilterSameAsPost(post) {
    const af = state.authorFilter;
    if (!af || !post) return false;
    const afId = af.authorId ? normalizeUserId(af.authorId) : '';
    const pId = normalizeUserId(post.author_id || '');
    if (afId && pId) return afId === pId;
    return String(post.nickname || '') === String(af.nickname || '');
  }
  function updateAuthorFilterBar(count) {
    const bar = $('authorFilterBar');
    if (!bar) return;
    const show = Boolean(state.authorFilter);
    bar.hidden = !show;
    if (!show) return;
    const nameEl = $('authorFilterName');
    if (nameEl) nameEl.textContent = state.authorFilter.nickname || '알 수 없음';
    const countEl = $('authorFilterCount');
    if (countEl) countEl.textContent = count == null ? '' : `글 ${count}개`;
  }
  function clearAuthorFilter(silent) {
    if (!state.authorFilter) return;
    state.authorFilter = null;
    renderFeed({ animate: false });
    if (!silent) toast('작성자 필터를 해제했어요');
  }
  function toggleAuthorFilter(post, opts) {
    if (!post) return;
    const o = opts || {};
    if (authorFilterSameAsPost(post)) {
      clearAuthorFilter();
      return;
    }
    state.authorFilter = {
      nickname: String(post.nickname || '알 수 없음'),
      authorId: post.author_id ? String(post.author_id) : ''
    };
    state.category = '전체';
    state.navGroup = null;
    state.mineOnly = false;
    state.query = '';
    syncSearchInputs();
    if (o.fromDetail || isDetailViewOpen()) {
      state.returnFocusPostId = null;
      state.feedScrollY = 0;
      if (location.hash) history.replaceState(null, '', location.pathname + location.search);
      showFeedView();
      document.body.classList.remove('view-detail');
      const dv = $('detailView');
      if (dv) dv.hidden = true;
      const fv = $('feedView');
      if (fv) fv.hidden = false;
      state.currentPostId = null;
      state.detail = null;
    }
    if (document.querySelector('.chip-item.open')) closeChipDropdowns();
    renderChips();
    renderFeed({ animate: false });
    toast(`‘${state.authorFilter.nickname}’님 글만 보여드려요`);
    requestAnimationFrame(() => { try { scrollToFeedList(); } catch (e) { /* 무시 */ } });
  }
  // 작성자 닉네임을 누를 수 있는 버튼으로 만듭니다 (목록 카드·PC 행·레시피 카드·상세 공통)
  function buildAuthorButton(post, cls, avatarSize) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'author-link' + (cls ? ' ' + cls : '');
    btn.dataset.authorFilter = String(post.author_id || post.nickname || '');
    btn.setAttribute('aria-label', `${post.nickname || '작성자'}님 글만 모아보기`);
    btn.title = `${post.nickname || '작성자'}님 글만 모아보기`;
    btn.append(avatarEl(post.nickname, avatarSize || 24), span('author-name', post.nickname));
    if (post.author_id === ADMIN_ID) btn.append(span('author-badge', '관리자'));
    btn.addEventListener('click', (event) => {
      event.stopPropagation();
      event.preventDefault();
      toggleAuthorFilter(post, { fromDetail: Boolean(cls && cls.indexOf('detail') >= 0) });
    });
    btn.addEventListener('keydown', (event) => event.stopPropagation());
    return btn;
  }

  /* ===================== v2.17.0 🔥 조회수 =====================
     · 상세를 열면 api.incrementPostView 로 1 올리고 반환된 숫자를 목록·상세에 바로 반영
     · 같은 세션(탭)에서 같은 글은 sessionStorage 'bossTalk.viewedPosts.v1' 로 1회만 올림 */
  function readViewedPosts() {
    try {
      const arr = JSON.parse(sessionStorage.getItem(LS.viewedPosts) || '[]');
      return new Set((Array.isArray(arr) ? arr : []).map(Number).filter((n) => Number.isFinite(n)));
    } catch (e) { return new Set(); }
  }
  function saveViewedPosts(set) {
    try { sessionStorage.setItem(LS.viewedPosts, JSON.stringify(Array.from(set).slice(-500))); } catch (e) { /* 무시 */ }
  }
  function buildViewCount(post) {
    const n = Number(post && post.viewCount) || 0;
    const node = span('view-count');
    node.setAttribute('aria-label', `조회수 ${n}`);
    const ic = span('view-count-ic', '👁');
    ic.setAttribute('aria-hidden', 'true');
    const num = span('view-num', String(n));
    num.dataset.viewPost = String(post.id);
    node.append(ic, num);
    return node;
  }
  function applyViewCount(postId, count) {
    const id = Number(postId);
    const n = Number(count);
    if (!Number.isFinite(id) || !Number.isFinite(n)) return;
    state.posts = state.posts.map((p) => (p.id === id ? Object.assign({}, p, { viewCount: n }) : p));
    if (state.detail && state.detail.post && state.detail.post.id === id) state.detail.post.viewCount = n;
    document.querySelectorAll(`.view-num[data-view-post="${id}"]`).forEach((el) => { el.textContent = String(n); });
  }
  async function recordPostView(id) {
    const key = Number(id);
    if (!Number.isFinite(key)) return;
    const viewed = readViewedPosts();
    if (viewed.has(key)) return;
    viewed.add(key);
    saveViewedPosts(viewed);
    try {
      const count = await api.incrementPostView(key);
      if (count != null) applyViewCount(key, count);
    } catch (e) {
      /* 조회수 증가 실패는 화면에 영향을 주지 않습니다 */
      console.warn('[사장님 톡] 조회수 증가를 건너넸어요', e);
    }
  }

  /* ===================== v2.17.0 💬 댓글 @멘션 =====================
     · 댓글 본문의 @닉네임(2~12자)을 강조 표시
     · 내 닉네임이 멘션된 댓글은 알림 목록에 합쳐서 배지 숫자에 포함(기존 localStorage 읽음 방식 그대로) */
  function mentionRegex() {
    return /(^|[^A-Za-z0-9_@])@([A-Za-z0-9가-힣_]{2,12})/g;
  }
  function extractMentions(text) {
    const s = String(text || '');
    const out = [];
    const re = mentionRegex();
    let m;
    while ((m = re.exec(s))) out.push(m[2]);
    return out;
  }
  function bodyMentionsNickname(text, nickname) {
    const nick = String(nickname || '').trim().toLowerCase();
    if (!nick) return false;
    return extractMentions(text).some((n) => n.toLowerCase() === nick);
  }
  function renderCommentBody(text) {
    const s = String(text || '');
    const body = div('comment-body');
    const re = mentionRegex();
    let last = 0;
    let m;
    while ((m = re.exec(s))) {
      const at = m.index + m[1].length;
      if (at > last) body.append(document.createTextNode(s.slice(last, at)));
      const sp = span('mention', `@${m[2]}`);
      sp.dataset.mention = m[2];
      sp.title = `@${m[2]} 멘션`;
      body.append(sp);
      last = at + 1 + m[2].length;
      re.lastIndex = last;
    }
    if (last < s.length) body.append(document.createTextNode(s.slice(last)));
    return body;
  }

  /* ===================== v2.19.0 🖼️ 이미지로 공유 (canvas 카드 PNG + Web Share files) =====================
     · 🖼️ 이미지로 공유 버튼 → 이 글을 1080px 폭 카드 이미지로 직접 그려(canvas · 외부 라이브러리 없음)
       navigator.share({ files:[File(png)], title, text }) 로 보내 카톡 등에 이미지가 함께 가게 합니다.
     · navigator.canShare({files}) 미지원(데스크톱 등)이거나 이미지 생성 실패 → 기존처럼 링크 복사 + 토스트.
     · 글 사진은 dataUrl(base64) 이라 canvas taint 가 없습니다. http(s) 이미지가 오면 fetch → blob →
       createImageBitmap 으로 읽고, CORS 로 막히면 사진 없이 텍스트 카드로 그립니다. */
  const SHARE_FONT_STACK = "'Noto Sans KR','Noto Sans CJK KR','Apple SD Gothic Neo','Malgun Gothic','Nanum Gothic',sans-serif";
  function shareCardFont(weight, px) { return `${weight} ${px}px ${SHARE_FONT_STACK}`; }

  function shareCardDisplayUrl(id) {
    const host = String(location.hostname || '').toLowerCase();
    if (host === 'xn--pr3b17m6vb.com' || host === '역북점.com') return `https://역북점.com/#post/${id}`;
    return postShareUrl(id);
  }

  function shareRoundRectPath(ctx, x, y, w, h, r) {
    const rr = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.arcTo(x + w, y, x + w, y + rr, rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
    ctx.lineTo(x + rr, y + h);
    ctx.arcTo(x, y + h, x, y + h - rr, rr);
    ctx.lineTo(x, y + rr);
    ctx.arcTo(x, y, x + rr, y, rr);
    ctx.closePath();
  }

  // 캔버스 줄바꿈 — 공백 기준으로 접고, 한 단어가 너비를 넘으면 글자 단위로 자릅니다. maxLines 를 넘으면 마지막 줄에 …
  function wrapShareText(ctx, text, maxWidth, maxLines) {
    const src = String(text || '').replace(/\r\n?/g, '\n');
    const lines = [];
    src.split('\n').forEach((para) => {
      const raw = para.replace(/[ \t]+/g, ' ').trim();
      if (!raw) return;
      let line = '';
      raw.split(' ').forEach((word) => {
        const candidate = line ? `${line} ${word}` : word;
        if (ctx.measureText(candidate).width <= maxWidth) { line = candidate; return; }
        if (line) { lines.push(line); line = ''; }
        if (ctx.measureText(word).width <= maxWidth) { line = word; return; }
        let chunk = '';
        Array.from(word).forEach((ch) => {
          if (chunk && ctx.measureText(chunk + ch).width > maxWidth) { lines.push(chunk); chunk = ''; }
          chunk += ch;
        });
        line = chunk;
      });
      if (line) lines.push(line);
    });
    if (lines.length <= maxLines) return { lines, truncated: false };
    const kept = lines.slice(0, maxLines);
    let last = kept[maxLines - 1];
    while (last && ctx.measureText(`${last}…`).width > maxWidth) last = last.slice(0, -1);
    kept[maxLines - 1] = `${last.replace(/[\s.,!?~]+$/, '')}…`;
    return { lines: kept, truncated: true };
  }

  function shareBodyText(post) {
    let body = String((post && post.body) || '');
    body = body.replace(/<!--RECIPE_V1:[\s\S]*?-->/g, ' ').replace(/<!--[\s\S]*?-->/g, ' ');
    return body.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  }

  function shareLoadImageEl(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('share_image_load_failed'));
      img.src = src;
    });
  }

  // 글 사진 → 캔버스에 그릴 소스. dataUrl 은 그대로, http(s) 는 fetch(blob) → createImageBitmap 로 CORS taint 회피.
  async function shareLoadPhoto(im) {
    if (!im) return null;
    const src = String(im.dataUrl || im.thumb || '');
    if (!src) return null;
    try {
      if (/^data:image\//i.test(src)) {
        const img = await shareLoadImageEl(src);
        return { source: img, width: img.naturalWidth || img.width || 0, height: img.naturalHeight || img.height || 0 };
      }
      if (!/^https?:\/\//i.test(src)) return null;
      const res = await fetch(src, { mode: 'cors', credentials: 'omit' });
      if (!res.ok) return null;
      const blob = await res.blob();
      if (!/^image\//i.test(blob.type || '')) return null;
      if (typeof createImageBitmap === 'function') {
        const bmp = await createImageBitmap(blob);
        return { source: bmp, width: bmp.width || 0, height: bmp.height || 0 };
      }
      const url = URL.createObjectURL(blob);
      const img = await shareLoadImageEl(url);
      return { source: img, width: img.naturalWidth || 0, height: img.naturalHeight || 0 };
    } catch (e) {
      return null; // 사진 없이 텍스트 카드로
    }
  }

  async function buildShareCardCanvas(post) {
    if (!post) return null;
    try { if (document.fonts && document.fonts.ready) await document.fonts.ready; } catch (e) { /* 무시 */ }

    const images = postImagesOf(post);
    const photo = images.length ? await shareLoadPhoto(images[0]) : null;

    const W = 1080;
    const PAD = 64;
    const innerW = W - PAD * 2;
    const title = String(noticeInfoOf(post).title || '사장님 톡 글').trim() || '사장님 톡 글';
    const board = String(post.category || '').trim() || '사장님 톡';
    const author = String(post.nickname || '').trim() || '회원';
    const dateText = formatFullDate(post.created_at) || formatDateShort(post.created_at) || '';
    const url = shareCardDisplayUrl(post.id);
    const bodyText = shareBodyText(post);

    const measure = document.createElement('canvas').getContext('2d');
    if (!measure) return null;

    measure.font = shareCardFont(800, 62);
    const titleWrap = wrapShareText(measure, title, innerW, 3);
    measure.font = shareCardFont(400, 38);
    const bodyMaxLines = photo ? 6 : 10;
    const bodyWrap = bodyText ? wrapShareText(measure, bodyText, innerW, bodyMaxLines) : { lines: [], truncated: false };

    const TITLE_LH = 84;
    const BODY_LH = 56;
    const HEADER_H = 76;
    const META_H = 50;
    const PHOTO_H = 500;
    const GAP = 32;
    const FOOTER_H = 86;

    let H = PAD + HEADER_H + 36 + titleWrap.lines.length * TITLE_LH + 20 + META_H;
    if (photo) H += GAP + PHOTO_H;
    if (bodyWrap.lines.length) H += GAP + bodyWrap.lines.length * BODY_LH;
    H = Math.round(Math.max(920, H + GAP + FOOTER_H + PAD));

    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // 배경 (사이트와 같은 다크 + 포인트 주황)
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#12151c');
    bg.addColorStop(0.55, '#0c0f15');
    bg.addColorStop(1, '#19120b');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    const glow = ctx.createRadialGradient(W - 40, -80, 30, W - 40, -80, 640);
    glow.addColorStop(0, 'rgba(255,138,61,0.34)');
    glow.addColorStop(1, 'rgba(255,138,61,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, 660);
    ctx.fillStyle = '#FF8A3D';
    ctx.fillRect(0, 0, W, 10);

    ctx.textBaseline = 'middle';
    let y = PAD;

    // 헤더: 사이트 이름 + 게시판 배지
    ctx.textAlign = 'left';
    ctx.font = shareCardFont(800, 31);
    ctx.fillStyle = '#FF8A3D';
    ctx.fillText('김경영 요리연구소 · 사장님 톡', PAD, y + HEADER_H / 2);

    ctx.font = shareCardFont(800, 29);
    const badgeW = Math.min(innerW * 0.42, Math.max(96, ctx.measureText(board).width + 44));
    const badgeX = W - PAD - badgeW;
    shareRoundRectPath(ctx, badgeX, y + (HEADER_H - 54) / 2, badgeW, 54, 27);
    ctx.fillStyle = '#FF8A3D';
    ctx.fill();
    ctx.fillStyle = '#1b1206';
    ctx.textAlign = 'center';
    ctx.fillText(board, badgeX + badgeW / 2, y + HEADER_H / 2 + 1, badgeW - 20);
    ctx.textAlign = 'left';

    y += HEADER_H + 36;

    // 제목
    ctx.font = shareCardFont(800, 62);
    ctx.fillStyle = '#f7f9fc';
    titleWrap.lines.forEach((line, i) => {
      ctx.fillText(line, PAD, y + i * TITLE_LH + TITLE_LH / 2);
    });
    y += titleWrap.lines.length * TITLE_LH + 20;

    // 작성자 · 날짜
    ctx.font = shareCardFont(500, 31);
    ctx.fillStyle = '#aeb8c6';
    ctx.fillText(`${author} · ${dateText}`, PAD, y + META_H / 2);
    y += META_H;

    // 대표 사진 (첫 장)
    if (photo && photo.width > 0 && photo.height > 0) {
      y += GAP;
      ctx.save();
      shareRoundRectPath(ctx, PAD, y, innerW, PHOTO_H, 28);
      ctx.clip();
      const scale = Math.max(innerW / photo.width, PHOTO_H / photo.height);
      const dw = photo.width * scale;
      const dh = photo.height * scale;
      ctx.drawImage(photo.source, PAD + (innerW - dw) / 2, y + (PHOTO_H - dh) / 2, dw, dh);
      ctx.restore();
      y += PHOTO_H;
    }

    // 본문 앞부분
    if (bodyWrap.lines.length) {
      y += GAP;
      ctx.font = shareCardFont(400, 38);
      ctx.fillStyle = '#e7ebf1';
      bodyWrap.lines.forEach((line, i) => {
        ctx.fillText(line, PAD, y + i * BODY_LH + BODY_LH / 2);
      });
      y += bodyWrap.lines.length * BODY_LH;
    }

    // 하단 글 주소
    const footY = H - PAD - FOOTER_H;
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(PAD, footY);
    ctx.lineTo(W - PAD, footY);
    ctx.stroke();
    ctx.font = shareCardFont(600, 34);
    ctx.fillStyle = '#ffb37d';
    ctx.fillText(url, PAD, footY + FOOTER_H / 2 + 2, innerW);

    canvas.dataset.postId = String(post.id);
    canvas.dataset.cardHeight = String(H);
    return canvas;
  }

  function canvasToPngBlob(canvas) {
    return new Promise((resolve, reject) => {
      try {
        if (typeof canvas.toBlob === 'function') {
          canvas.toBlob((blob) => { if (blob) resolve(blob); else reject(new Error('to_blob_failed')); }, 'image/png');
          return;
        }
      } catch (e) { /* 아래 dataURL 경로 */ }
      try {
        const bin = atob(String(canvas.toDataURL('image/png')).split(',')[1] || '');
        const arr = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        resolve(new Blob([arr], { type: 'image/png' }));
      } catch (e) { reject(e); }
    });
  }

  async function buildShareCardFile(post) {
    const canvas = await buildShareCardCanvas(post);
    if (!canvas) return null;
    const blob = await canvasToPngBlob(canvas);
    return new File([blob], `boss-talk-post-${post.id}.png`, { type: 'image/png' });
  }

  async function shareCurrentPost() {
    const d = state.detail;
    if (!d || !d.post) return;
    const post = d.post;
    const title = noticeInfoOf(post).title || '사장님 톡 글';
    const url = postShareUrl(post.id);
    const text = `${title} · 김경영 요리연구소 · 사장님 톡\n${url}`;

    let file = null;
    try {
      file = await buildShareCardFile(post);
    } catch (e) {
      console.warn('[사장님 톡] 공유 이미지를 만들지 못했어요', e);
      file = null;
    }

    if (file && typeof navigator.share === 'function' && typeof navigator.canShare === 'function') {
      let canFileShare = false;
      try { canFileShare = Boolean(navigator.canShare({ files: [file] })); } catch (e) { canFileShare = false; }
      if (canFileShare) {
        try {
          // v2.20.0 (이용섭님 요청) — 링크 말고 이미지만 보냅니다: 파일 외의 title/text/url 은 넘기지 않아요
          await navigator.share({ files: [file] });
          return;
        } catch (err) {
          if (err && err.name === 'AbortError') return; // 사용자가 공유 시트를 닫은 경우
          console.warn('[사장님 톡] 이미지 공유 실패 — 링크 복사로 대체', err);
        }
      }
    }

    try {
      await copyTextToClipboard(url);
      toast('이 브라우저에서는 이미지 공유가 안 돼서 링크를 복사했어요! 카톡·문자에 붙여 넣으세요');
    } catch (e) {
      console.error('[사장님 톡] 공유 링크 복사 실패', e);
      toast('공유하지 못했어요. 주소를 길게 눌러 복사해 주세요.', 'error');
    }
  }

  /* ===================== v2.17.0 📅 홈 다음 입금 D-day 배지 (관리자 전용) =====================
     · dashboard.js 의 nextPayoutInfo(state.dashboardData) 로 배민·쿠팡 다음 입금일과 금액을 읽어
       홈 첫 화면(#homePayoutRow)에 ‘다음 입금 D-0 · 170,272원’ 배지를 그립니다. */
  /* ===================== v2.22.0 🏠 홈 화면 꾸미기 (카드 순서 바꾸기 · 숨기기) =====================
     · 홈(전체 탭)의 주요 카드 4종을 이 기기(localStorage 'bossTalk.homeLayout.v1')에 저장해
       ↑/↓ 로 순서를 바꾸고, 숨기기/다시 보이기로 접을 수 있습니다.
     · '최신 글 목록'(feed)은 항상 표시 — 순서만 바꿀 수 있고 숨김은 막습니다.
     · 카드 블록: 다음 입금 D-day(#homePayoutRow) · 최근 7일 판매(#mainSalesPanel) ·
       지금 매장 상태(#homeStoreCard) · 최신 글(#homeFeedBlock — 검색·목록 패널 전체를 감싼 블록) */
  const HOME_LAYOUT_KEY = 'bossTalk.homeLayout.v1';
  const HOME_CARD_DEFS = [
    { id: 'payout', label: '📅 다음 입금 D-day', hideable: true },
    { id: 'sales', label: '📊 배민 · 쿠팡 최근 7일 판매', hideable: true },
    { id: 'store', label: '🏪 지금 매장 상태', hideable: true },
    { id: 'feed', label: '📝 최신 글 목록', hideable: false }
  ];
  function defaultHomeLayout() {
    return { order: HOME_CARD_DEFS.map((d) => d.id), hidden: [] };
  }
  function readHomeLayout() {
    const def = defaultHomeLayout();
    try {
      const raw = localStorage.getItem(HOME_LAYOUT_KEY);
      if (!raw) return def;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return def;
      const ids = HOME_CARD_DEFS.map((d) => d.id);
      const order = [];
      (Array.isArray(parsed.order) ? parsed.order : []).forEach((id) => {
        if (ids.includes(id) && !order.includes(id)) order.push(id);
      });
      ids.forEach((id) => { if (!order.includes(id)) order.push(id); });
      const hidden = (Array.isArray(parsed.hidden) ? parsed.hidden : []).filter((id) => ids.includes(id) && id !== 'feed');
      return { order, hidden };
    } catch (e) { return def; }
  }
  function writeHomeLayout(layout) {
    const clean = {
      order: layout.order.slice(),
      hidden: layout.hidden.filter((id) => id !== 'feed')
    };
    try { localStorage.setItem(HOME_LAYOUT_KEY, JSON.stringify(clean)); } catch (e) { /* 무시 */ }
    return clean;
  }
  function ensureHomeFeedBlock() {
    if ($('homeFeedBlock')) return;
    const fv = $('feedView');
    if (!fv) return;
    const tools = fv.querySelector('.bt-list-tools');
    const empty = $('feedEmpty');
    if (!tools || !empty) return;
    // .bt-list-tools 부터 #feedEmpty 까지(검색·탭·패널·목록)를 하나의 '최신 글' 카드 블록으로 감쌉니다
    const nodes = [];
    let cur = tools;
    while (cur) {
      nodes.push(cur);
      if (cur === empty) break;
      cur = cur.nextElementSibling;
    }
    if (!nodes.includes(empty)) return;
    const block = document.createElement('div');
    block.id = 'homeFeedBlock';
    block.className = 'home-card-block home-card-block--feed';
    tools.parentNode.insertBefore(block, tools);
    nodes.forEach((n) => block.appendChild(n));
  }
  function homeCardBlocks() {
    const feedBlock = $('homeFeedBlock');
    return {
      payout: $('homePayoutRow') ? [$('homePayoutRow')] : [],
      sales: $('mainSalesPanel') ? [$('mainSalesPanel')] : [],
      store: $('homeStoreCard') ? [$('homeStoreCard')] : [],
      feed: feedBlock ? [feedBlock] : []
    };
  }
  function applyHomeLayout() {
    ensureHomeFeedBlock();
    const layout = readHomeLayout();
    const blocks = homeCardBlocks();
    const fv = $('feedView');
    const hero = fv ? fv.querySelector('.hero') : null;
    if (!fv || !hero) return;
    // 기준점: hero 바로 뒤에 guestGate → 홈 꾸미기 바 → 카드 블록 순서로 고정 배치
    const guestGate = $('guestGate');
    const bar = $('homeLayoutBar');
    let anchor = hero;
    const attCard = $('homeAttendanceCard');
    if (attCard && attCard.parentNode === fv) { anchor.after(attCard); anchor = attCard; }
    if (guestGate && guestGate.parentNode === fv) { anchor.after(guestGate); anchor = guestGate; }
    if (bar && bar.parentNode === fv) { anchor.after(bar); anchor = bar; }
    layout.order.forEach((id) => {
      (blocks[id] || []).forEach((el) => {
        anchor.after(el);
        anchor = el;
      });
    });
    HOME_CARD_DEFS.forEach((def) => {
      const hide = def.hideable && layout.hidden.includes(def.id);
      (blocks[def.id] || []).forEach((el) => el.classList.toggle('home-card-hidden', hide));
    });
  }
  function isHomeOnNow() {
    return isAdminUser() && currentRole() === 'admin' && state.category === '전체' && !state.navGroup && !state.authorFilter;
  }
  function renderHomeLayoutBar() {
    const bar = $('homeLayoutBar');
    if (!bar) return;
    const show = isHomeOnNow();
    if (!show) state.homeLayoutOpen = false;
    bar.hidden = !show;
    const btn = $('homeLayoutBtn');
    const panel = $('homeLayoutPanel');
    if (btn) btn.setAttribute('aria-expanded', String(Boolean(state.homeLayoutOpen)));
    if (panel) {
      panel.hidden = !(show && state.homeLayoutOpen);
      if (show && state.homeLayoutOpen) renderHomeLayoutPanel();
    }
  }
  function renderHomeLayoutPanel() {
    const panel = $('homeLayoutPanel');
    if (!panel) return;
    const layout = readHomeLayout();
    panel.textContent = '';
    const head = div('home-layout-head');
    const title = document.createElement('strong');
    title.className = 'home-layout-title';
    title.textContent = '🏠 홈 화면 꾸미기';
    head.append(title);
    panel.append(head);
    const note = document.createElement('p');
    note.className = 'home-layout-note';
    note.textContent = '↑ ↓ 로 카드 순서를 바꾸고 👁 로 숨기거나 다시 보여요. 이 기기에만 저장돼요.';
    panel.append(note);
    HOME_CARD_DEFS.forEach((def, idx) => {
      const hid = def.hideable && layout.hidden.includes(def.id);
      const item = div('home-layout-item' + (hid ? ' is-hidden-card' : ''));
      item.dataset.homeCardId = def.id;
      item.append(span('home-layout-item-name', def.label));
      const up = document.createElement('button');
      up.type = 'button';
      up.className = 'home-layout-move home-layout-up';
      up.dataset.homeCardMove = 'up';
      up.dataset.homeCard = def.id;
      up.textContent = '↑';
      up.disabled = idx === 0;
      up.title = '위로';
      up.setAttribute('aria-label', `${def.label} 위로 이동`);
      up.addEventListener('click', () => moveHomeCard(def.id, -1));
      const down = document.createElement('button');
      down.type = 'button';
      down.className = 'home-layout-move home-layout-down';
      down.dataset.homeCardMove = 'down';
      down.dataset.homeCard = def.id;
      down.textContent = '↓';
      down.disabled = idx === HOME_CARD_DEFS.length - 1;
      down.title = '아래로';
      down.setAttribute('aria-label', `${def.label} 아래로 이동`);
      down.addEventListener('click', () => moveHomeCard(def.id, 1));
      item.append(up, down);
      if (def.hideable) {
        const hb = document.createElement('button');
        hb.type = 'button';
        hb.className = 'home-layout-hide' + (hid ? ' is-hidden' : '');
        hb.dataset.homeCardHide = def.id;
        hb.textContent = hid ? '🙈' : '👁';
        hb.setAttribute('aria-pressed', String(Boolean(hid)));
        hb.title = hid ? '다시 보이기' : '카드 숨기기';
        hb.setAttribute('aria-label', hid ? `${def.label} 다시 보이기` : `${def.label} 카드 숨기기`);
        hb.addEventListener('click', () => toggleHomeCardHidden(def.id));
        item.append(hb);
      } else {
        item.append(span('home-layout-lock', '항상 표시'));
      }
      panel.append(item);
    });
    const foot = div('home-layout-foot');
    const reset = document.createElement('button');
    reset.type = 'button';
    reset.className = 'home-layout-reset';
    reset.id = 'homeLayoutReset';
    reset.textContent = '↺ 초기화';
    reset.setAttribute('aria-label', '홈 화면 카드 설정 초기화');
    reset.addEventListener('click', () => {
      try { localStorage.removeItem(HOME_LAYOUT_KEY); } catch (e) { /* 무시 */ }
      applyHomeLayout();
      renderHomeLayoutPanel();
      toast('홈 화면을 처음 상태로 되돌렸어요');
    });
    foot.append(reset);
    panel.append(foot);
  }
  function moveHomeCard(id, dir) {
    const layout = readHomeLayout();
    const idx = layout.order.indexOf(id);
    const next = idx + dir;
    if (idx < 0 || next < 0 || next >= layout.order.length) return;
    const arr = layout.order.slice();
    const tmp = arr[idx];
    arr[idx] = arr[next];
    arr[next] = tmp;
    writeHomeLayout({ order: arr, hidden: layout.hidden });
    applyHomeLayout();
    renderHomeLayoutPanel();
    setTimeout(() => {
      const b = document.querySelector(`.home-layout-move[data-home-card="${id}"][data-home-card-move="${dir < 0 ? 'up' : 'down'}"]`);
      if (b && !b.disabled) b.focus({ preventScroll: true });
    }, 10);
  }
  function toggleHomeCardHidden(id) {
    const def = HOME_CARD_DEFS.find((d) => d.id === id);
    if (!def || !def.hideable) return;
    const layout = readHomeLayout();
    const hidden = layout.hidden.includes(id)
      ? layout.hidden.filter((x) => x !== id)
      : layout.hidden.concat([id]);
    writeHomeLayout({ order: layout.order, hidden });
    applyHomeLayout();
    renderHomeLayoutPanel();
    toast(hidden.includes(id) ? `${def.label} 카드를 숨겼어요` : `${def.label} 카드를 다시 보여요`);
  }
  function toggleHomeLayoutPanel() {
    state.homeLayoutOpen = !state.homeLayoutOpen;
    renderHomeLayoutBar();
  }

  function renderHomePayoutBadge() {
    const row = $('homePayoutRow');
    const badge = $('homePayoutBadge');
    const detail = $('homePayoutDetail');
    if (!row || !badge) return;
    const admin = isAdminUser();
    const onHome = admin && currentRole() !== 'guest' && state.category === '전체' && !state.navGroup && !state.authorFilter;
    const apiDash = window.BOSS_DASHBOARD;
    let info = null;
    if (admin && apiDash && typeof apiDash.nextPayoutInfo === 'function' && state.dashboardData) {
      info = apiDash.nextPayoutInfo(state.dashboardData);
    }
    if (!onHome || !info) {
      row.hidden = true;
      return;
    }
    row.hidden = false;
    badge.dataset.payoutDday = String(info.dday);
    badge.dataset.payoutDate = info.date;
    badge.textContent = '';
    badge.append(span('home-payout-ic', '📅'));
    badge.append(document.createTextNode('다음 입금 '));
    badge.append(span('home-payout-dday', apiDash.payoutDdayText(info.dday)));
    badge.append(document.createTextNode(' · '));
    badge.append(span('home-payout-amt', formatWon(info.amount)));
    if (detail) {
      const parts = (info.parts || []).map((p) => `${p.label} ${apiDash.payoutShortMd(p.date)} ${formatWon(p.amount)} (${apiDash.payoutDdayText(p.dday)})`);
      detail.textContent = parts.join(' · ');
    }
  }
  window.__BT_RENDER_HOME_PAYOUT__ = renderHomePayoutBadge;

  /* ===================== v2.17.0 🏪 홈 첫 화면 매장 상태 카드 (관리자 전용) =====================
     · store-control.js 의 getHomeSummary() 를 읽어 8곳 상태를 카드로 표시
     · 영업중 / 브레이크(24시간 임시중지·마감 기간 진행 중) / 마감 · 마지막 저장 시각 */
  function fmtStoreShort(v) {
    if (!v) return '';
    const d = new Date(v);
    if (isNaN(d.getTime())) return '';
    return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }
  function fmtStoreStamp(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }
  function setHomeStoreFlash(text, stateName) {
    const flash = $('homeStoreFlash');
    if (!flash) return;
    if (!text) { flash.hidden = true; flash.textContent = ''; flash.removeAttribute('data-state'); return; }
    flash.hidden = false;
    flash.textContent = text;
    flash.dataset.state = stateName || 'saved';
  }

  /* v2.21.0 🏪 홈 매장 상태 카드에서 바로 영업 ON/OFF — store-control 자동 저장 경로 재사용 · 실패 시 롤백 안내 */
  async function onHomeStoreToggle(st, input) {
    const sc = window.BOSS_STORE_CONTROL;
    if (!sc || typeof sc.setStoreOpenFromHome !== 'function' || currentRole() !== 'admin') return;
    const next = Boolean(input.checked);
    input.disabled = true;
    setHomeStoreFlash(`${st.name} ${next ? '영업 ON' : '영업 OFF'} 저장 중…`, 'saving');
    let res = null;
    try { res = await sc.setStoreOpenFromHome(st.key, next); }
    catch (e) { res = { ok: false, error: '저장하지 못했어요. 잠시 후 다시 시도해 주세요.' }; }
    if (res && res.ok) {
      const dg = st.platform === 'ddangyo' ? ' · 땡겨요는 보안문자 로그인 때문에 자동 반영되지 않아요' : '';
      const msg = `${st.name} ${next ? '영업 ON' : '영업 OFF'} — 저장됨 · 5분 내 자동 반영${dg}`;
      setHomeStoreFlash(msg, 'saved');
      toast(msg);
    } else {
      const err = (res && res.error) || '저장하지 못했어요. 잠시 후 다시 시도해 주세요.';
      const msg = `${st.name} ${next ? '영업 ON' : '영업 OFF'} 저장 실패 — ${err} · 원래 상태(${next ? 'OFF' : 'ON'})로 되돌렸어요`;
      setHomeStoreFlash(msg, 'error');
      toast(msg, 'error');
    }
    try { renderHomeStoreCard(); } catch (e) { /* 무시 */ }
  }

  /* ===================== v2.23.0 ⚡ 홈 지금 매장 상태 카드 — 자주 쓰는 휴무 프리셋 =====================
     · store-control.js applyHolidayPreset(kind, target) — 선택한 매장 또는 전체 8곳에 한 번에 적용(force 저장).
     · 실패 시 롤백 없이 에러 안내(초안 유지). */
  function syncHomePresetTargets(sum) {
    const sel = $('homePresetTarget');
    if (!sel || !sum) return;
    const prev = sel.value || 'all';
    const stores = sum.stores || [];
    const want = JSON.stringify(stores.map((s) => s.key));
    if (sel.dataset.storeKeys === want) { sel.value = prev; return; }
    sel.textContent = '';
    const all = document.createElement('option');
    all.value = 'all';
    all.textContent = `전체 ${stores.length}곳`;
    sel.appendChild(all);
    stores.forEach((st) => {
      const op = document.createElement('option');
      op.value = st.key;
      op.textContent = `${st.platformLabel} · ${st.name}`;
      sel.appendChild(op);
    });
    sel.dataset.storeKeys = want;
    sel.value = Array.from(sel.options).some((o) => o.value === prev) ? prev : 'all';
  }

  async function onHomeHolidayPreset(kind, btn) {
    const sc = window.BOSS_STORE_CONTROL;
    if (!sc || typeof sc.applyHolidayPreset !== 'function' || currentRole() !== 'admin') return;
    const sel = $('homePresetTarget');
    const target = sel ? (sel.value || 'all') : 'all';
    const sum = typeof sc.getHomeSummary === 'function' ? sc.getHomeSummary() : null;
    let targetName = `전체 ${(sum && sum.stores && sum.stores.length) || 8}곳`;
    let tPlatform = '';
    if (target !== 'all' && sum && sum.stores) {
      const st = sum.stores.find((s) => s.key === target);
      if (st) { targetName = st.name; tPlatform = st.platform; }
    }
    const label = (btn && btn.textContent) || '';
    if (btn) btn.disabled = true;
    setHomeStoreFlash(`${targetName} — ${label} 적용 중…`, 'saving');
    let res = null;
    try { res = await sc.applyHolidayPreset(kind, target); }
    catch (e) { res = { ok: false, error: '저장하지 못했어요. 잠시 후 다시 시도해 주세요.' }; }
    if (btn) btn.disabled = false;
    if (res && res.ok) {
      const when = res.startAt ? ` (${fmtStoreShort(res.startAt)} ~ ${fmtStoreShort(res.endAt)})` : '';
      const dg = tPlatform === 'ddangyo' ? ' · 땡겨요는 보안문자 로그인 때문에 자동 반영되지 않아요' : '';
      const msg = `${targetName} — ${label}${when} 저장됨 · 5분 내 자동 반영${dg}`;
      setHomeStoreFlash(msg, 'saved');
      toast(msg);
    } else {
      const err = (res && res.error) || '저장하지 못했어요. 잠시 후 다시 시도해 주세요.';
      const msg = `${targetName} — ${label} 저장 실패 — ${err}`;
      setHomeStoreFlash(msg, 'error');
      toast(msg, 'error');
    }
    try { renderHomeStoreCard(); } catch (e) { /* 무시 */ }
  }

  /* ===================== v2.26.0 ⏰ 홈 '지금 매장 상태' 카드 — 다음 예약 배너 =====================
     · store-control.js getNextSchedule() — 가장 이른 pending 1건. 없으면 숨김.
     · 클릭 시 매장 ON·OFF 탭의 예약 섹션(#scSchedSection)으로 이동 */
  function syncHomeSchedBanner() {
    const el = $('homeSchedBanner');
    if (!el) return;
    const sc = window.BOSS_STORE_CONTROL;
    const next = sc && typeof sc.getNextSchedule === 'function' ? sc.getNextSchedule() : null;
    if (!next) { el.hidden = true; el.textContent = ''; el.removeAttribute('title'); return; }
    const text = `⏰ 다음 예약: ${next.whenShort} · ${next.label}`;
    el.hidden = false;
    el.textContent = text;
    if (next.memo) el.title = `${text} · 메모: ${next.memo}`; else el.title = text;
  }

  function renderHomeStoreCard() {
    const card = $('homeStoreCard');
    if (!card) return;
    const admin = isAdminUser();
    const onHome = admin && currentRole() !== 'guest' && state.category === '전체' && !state.navGroup && !state.authorFilter;
    if (!onHome) { card.hidden = true; return; }
    const sc = window.BOSS_STORE_CONTROL;
    if (!sc || typeof sc.getHomeSummary !== 'function') { card.hidden = true; return; }
    try { if (typeof sc.ensureHomeLoaded === 'function') sc.ensureHomeLoaded(); } catch (e) { /* 무시 */ }
    const sum = sc.getHomeSummary();
    const grid = $('homeStoreGrid');
    const updated = $('homeStoreUpdated');
    const note = $('homeStoreNote');
    card.hidden = false;
    syncHomeSchedBanner();
    if (!sum) {
      if (grid) grid.textContent = '';
      if (updated) updated.textContent = '매장 상태를 불러오는 중…';
      if (note) { note.hidden = false; note.textContent = '관리자로 로그인하면 배민·쿠팡이츠·땡겨요 8곳 매장의 지금 상태를 볼 수 있어요.'; }
      return;
    }
    const labelOfStatus = { open: '영업중', break: '브레이크', closed: '마감' };
    const savedText = sum.savedAt ? `마지막 저장 ${fmtStoreStamp(sum.savedAt)}` : '아직 저장된 설정이 없어 기본값이에요';
    const pauseText = sum.pause && sum.pause.active
      ? ` · 전체 24시간 중지${sum.pause.untilIso ? ` (~${fmtStoreShort(sum.pause.untilIso)})` : ''}` : '';
    if (updated) updated.textContent = `${savedText}${pauseText}`;
    if (note) {
      if (sum.loadError) { note.hidden = false; note.textContent = '매장 상태를 불러오지 못했어요. 새로고침을 눌러 다시 시도해 주세요.'; }
      else if (sum.dbMissing) { note.hidden = false; note.textContent = '지금은 이 브라우저(localStorage)에 저장된 매장 상태예요.'; }
      else { note.hidden = true; note.textContent = ''; }
    }
    syncHomePresetTargets(sum);
    if (!grid) return;
    grid.textContent = '';
    (sum.stores || []).forEach((st) => {
      const status = st.status === 'open' ? 'open' : st.status === 'break' ? 'break' : 'closed';
      const item = document.createElement('article');
      item.className = `home-store-item is-${status}`;
      item.dataset.storeKey = st.key;
      item.dataset.storeStatus = status;
      const top = div('home-store-item-top');
      top.append(span(`home-store-plat home-store-plat--${st.platform}`, st.platformLabel));
      const badge = span(`home-store-badge home-store-badge--${status}`, labelOfStatus[status]);
      top.append(badge);
      const nm = div('home-store-name', st.name);
      const meta = div('home-store-meta');
      const bits = [];
      if (st.startAt || st.endAt) {
        const s = st.startAt ? fmtStoreShort(st.startAt) : '지금';
        const e = st.endAt ? fmtStoreShort(st.endAt) : '오픈 시';
        bits.push(`${s} ~ ${e}`);
      }
      if (status === 'break' && sum.pause && sum.pause.active) bits.push('24시간 임시중지');
      if (st.memo) bits.push(st.memo);
      if (st.platform === 'ddangyo') bits.push('보안문자 로그인 · 자동 반영 안 됨');
      meta.textContent = bits.join(' · ');
      item.append(top, nm);
      if (bits.length) item.append(meta);

      /* v2.21.0 🏪 홈에서 바로 영업 ON/OFF — 관리자만 보이는 토글 (비관리자는 카드 자체가 숨김) */
      if (admin && currentRole() === 'admin') {
        const foot = div('home-store-foot');
        const swLabel = document.createElement('label');
        swLabel.className = 'home-store-toggle';
        if (st.platform === 'ddangyo') swLabel.title = '땡겨요는 보안문자 로그인 때문에 자동 반영되지 않아요';
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.className = 'home-store-check';
        cb.checked = Boolean(st.open);
        cb.setAttribute('role', 'switch');
        cb.setAttribute('aria-label', `${st.name} 영업 ON/OFF`);
        cb.dataset.homeStoreToggle = st.key;
        cb.addEventListener('change', () => onHomeStoreToggle(st, cb));
        const txt = span('home-store-toggle-text', st.open ? '영업 ON' : '영업 OFF');
        swLabel.append(cb, txt);
        foot.append(swLabel);
        item.append(foot);
      }

      item.dataset.storeOpen = st.open ? 'true' : 'false';
      item.title = `${st.platformLabel} · ${st.name} — ${labelOfStatus[status]}${st.memo ? ' · ' + st.memo : ''}`;
      grid.append(item);
    });
  }

  async function refreshPosts(options) {
    const opts = options || {};
    const silent = Boolean(opts.silent);
    if (!silent) {
      state.loading = true;
      state.loadError = false;
      renderFeed();
    }
    try {
      const posts = await api.listPosts(clientId);
      state.posts = posts;
      state.loading = false;
      state.loadError = false;
      state.dbNotReady = false;
      // v2.25.0: 목록을 새로 읽으면 대기 중인 새 글 배너는 초기화하고, 보고 있는 게시판은 본 것으로 기록합니다
      state.newPostsCount = 0;
      if (state.session && currentRole() !== 'guest') {
        ensureBoardSeenBaseline();
        if (state.category !== '전체') markBoardSeen(state.category);
      }
      renderFeed({ animate: !silent });
      // v2.16.0: 목록을 새로 읽을 때마다 내 글 새 댓글 알림도 함께 갱신
      await loadNotifications();
    } catch (err) {
      if (isSchemaMissingError(err)) {
        state.posts = [];
        state.loading = false;
        state.loadError = false;
        state.dbNotReady = true;
        renderFeed();
        return;
      }
      console.error('[사장님 톡] 글 목록을 불러오지 못했어요', err);
      if (!silent) {
        state.loading = false;
        state.loadError = true;
        renderFeed();
      }
    }
  }

  /* ===================== v2.25.0 편의 4종 (DB 스키마 변경 없음) =====================
     1) 🔄 최신 글 자동 새로고침 — 목록 화면에서 일정 간격으로 서버 최신 글을 확인해
        새 글이 생겼을 수 있으면 상단 배너('🔄 새 글 N건 · 새로고침')를 띄웁니다.
        · localStorage 'bossTalk.autoRefresh.v1' ('0' = 끔 · 기본 켜짐) · 백그라운드 탭/상세/글쓰기 중에는 보류
     2) 📌 안 읽은 새 글 배지 — 게시판별 마지막으로 본 시각(localStorage 'bossTalk.boardSeen.v1') 기준
     3) 🌙 방해금지 시간 — localStorage 'bossTalk.quietHours.v1' + sw.js isQuietHour (KST)
     4) 🔍 최근 검색어 — localStorage 'bossTalk.recentSearch.v1' (최대 8개) */

  const AUTO_REFRESH_DEFAULT_MS = 60000;
  const RECENT_SEARCH_MAX = 8;
  const QUIET_DEFAULTS = { enabled: false, start: '23:00', end: '08:00' };
  let autoRefreshIntervalMs = AUTO_REFRESH_DEFAULT_MS;
  let autoRefreshTimer = null;
  let autoRefreshChecking = false;
  let searchTimer = null;

  /* ----- 1) 🔄 최신 글 자동 새로고침 ----- */
  function readAutoRefreshEnabled() {
    try { return localStorage.getItem(LS.autoRefresh) !== '0'; } catch (e) { return true; }
  }
  function saveAutoRefreshEnabled(on) {
    try { localStorage.setItem(LS.autoRefresh, on ? '1' : '0'); } catch (e) { /* 무시 */ }
  }
  function isListCategoryNow() {
    if (!state.session || currentRole() === 'guest') return false;
    if (['배민', '쿠팡', COMBINED_TAB, '매장 ON·OFF', REVIEW_AUTO_TAB, TRASH_TAB].includes(state.category)) return false;
    const gk = activeNavGroup();
    if (gk === 'ops' || gk === 'money') return false;
    return true;
  }
  function canAutoRefreshNow() {
    if (!readAutoRefreshEnabled()) return false;
    if (!isListCategoryNow()) return false;
    if (document.hidden) return false;
    if (isDetailViewOpen()) return false;
    const fv = $('feedView');
    if (!fv || fv.hidden) return false;
    // 글쓰기 모달이 열려 있으면 보류
    for (const id of ['composeOverlay', 'resourceOverlay', 'recipeOverlay']) {
      const el = $(id);
      if (el && !el.hidden) return false;
    }
    // 글쓰기·댓글 입력칸에 커서가 있으면 보류 (검색창은 제외)
    const ae = document.activeElement;
    if (ae && ae.tagName === 'TEXTAREA') return false;
    if (ae && ae.tagName === 'INPUT') {
      const t = String(ae.type || '').toLowerCase();
      const inSearch = Boolean((ae.closest && ae.closest('.search-box')) || (ae.closest && ae.closest('.recipe-search')));
      if (!inSearch && (t === 'text' || t === 'search' || t === '')) return false;
    }
    return true;
  }
  function postInCurrentListScope(p) {
    const cat = normalizeCategory(p.category);
    if (state.category !== '전체') return cat === state.category;
    const gk = activeNavGroup();
    if (gk) return groupCategoryList(gk).includes(cat);
    return true;
  }
  function renderNewPostsBanner() {
    const banner = $('newPostsBanner');
    if (!banner) return;
    const n = Number(state.newPostsCount) || 0;
    const show = n > 0 && isListCategoryNow() && !isDetailViewOpen();
    banner.hidden = !show;
    if (show) {
      const btn = $('newPostsRefreshBtn');
      if (btn) btn.textContent = `🔄 새 글 ${n}건 · 새로고침`;
    }
  }
  async function checkNewPosts(opts) {
    const o = opts || {};
    if (!state.session || currentRole() === 'guest') return 0;
    if (!o.force && !canAutoRefreshNow()) return state.newPostsCount || 0;
    if (autoRefreshChecking) return state.newPostsCount || 0;
    autoRefreshChecking = true;
    state.autoRefreshBusy = true;
    try {
      const fresh = await api.listPosts(clientId);
      const known = new Set(state.posts.map((p) => String(p.id)));
      const count = fresh.filter((p) => !known.has(String(p.id)) && postInCurrentListScope(p)).length;
      state.newPostsCount = count;
      renderNewPostsBanner();
      return count;
    } catch (err) {
      console.warn('[사장님 톡] 새 글을 확인하지 못했어요', err);
      return state.newPostsCount || 0;
    } finally {
      autoRefreshChecking = false;
      state.autoRefreshBusy = false;
    }
  }
  async function applyNewPostsRefresh() {
    const keepY = window.scrollY || 0;
    state.newPostsCount = 0;
    renderNewPostsBanner();
    await refreshPosts({ silent: true });
    // 스크롤 위치 유지
    requestAnimationFrame(() => { try { window.scrollTo(0, keepY); } catch (e) { /* 무시 */ } });
    return true;
  }
  function scheduleAutoRefresh() {
    if (autoRefreshTimer) { clearInterval(autoRefreshTimer); autoRefreshTimer = null; }
    autoRefreshTimer = setInterval(() => {
      if (canAutoRefreshNow()) checkNewPosts();
    }, autoRefreshIntervalMs);
  }
  function setAutoRefreshInterval(ms) {
    const n = Number(ms);
    autoRefreshIntervalMs = (Number.isFinite(n) && n >= 200) ? Math.round(n) : AUTO_REFRESH_DEFAULT_MS;
    scheduleAutoRefresh();
    return autoRefreshIntervalMs;
  }
  function toggleAutoRefresh() {
    const next = !readAutoRefreshEnabled();
    saveAutoRefreshEnabled(next);
    if (!next) state.newPostsCount = 0;
    renderSortBar();
    renderNewPostsBanner();
    const secs = Math.round(autoRefreshIntervalMs / 1000);
    toast(next ? `자동 새로고침을 켰어요 · ${secs}초마다 새 글을 확인해요` : '자동 새로고침을 껐어요');
    if (next) checkNewPosts({ force: true });
    return next;
  }

  /* ----- 2) 📌 안 읽은 새 글 배지 ----- */
  const UNREAD_SKIP_TABS = ['전체', '매장 ON·OFF', REVIEW_AUTO_TAB, TRASH_TAB, COMBINED_TAB];

  function readBoardSeen() {
    try {
      const raw = localStorage.getItem(LS.boardSeen);
      const o = raw ? JSON.parse(raw) : null;
      return (o && typeof o === 'object' && !Array.isArray(o)) ? o : {};
    } catch (e) { return {}; }
  }
  function writeBoardSeen(map) {
    try { localStorage.setItem(LS.boardSeen, JSON.stringify(map || {})); } catch (e) { /* 무시 */ }
  }
  function ensureBoardSeenBaseline() {
    const map = readBoardSeen();
    if (!map.__baseline) {
      map.__baseline = new Date().toISOString();
      writeBoardSeen(map);
    }
    return map;
  }
  function markBoardSeen(name) {
    if (!name || UNREAD_SKIP_TABS.includes(name)) return;
    if (!state.session || currentRole() === 'guest') return;
    const map = ensureBoardSeenBaseline();
    map[name] = new Date().toISOString();
    writeBoardSeen(map);
  }
  function unreadCountForBoard(name, roleInput) {
    const role = roleInput || currentRole();
    if (!name || UNREAD_SKIP_TABS.includes(name)) return 0;
    if (!state.session || role === 'guest') return 0;
    if (!canAccessCategory(name, role)) return 0;
    if (state.category === name && !isDetailViewOpen()) return 0; // 지금 보고 있는 게시판은 항상 0
    const map = readBoardSeen();
    const cut = Date.parse(map[name] || map.__baseline || '');
    if (!Number.isFinite(cut)) return 0;
    let n = 0;
    state.posts.forEach((p) => {
      if (normalizeCategory(p.category) !== name) return;
      const t = Date.parse(p.created_at);
      if (Number.isFinite(t) && t > cut) n += 1;
    });
    return n;
  }
  function unreadCountForNode(node, roleInput) {
    if (!node) return 0;
    let n = unreadCountForBoard(node.key, roleInput);
    (node.children || []).forEach((c) => { n += unreadCountForNode(c, roleInput); });
    return n;
  }
  function unreadBadgeEl(count) {
    const b = document.createElement('span');
    b.className = 'unread-badge';
    b.dataset.unreadBadge = '1';
    b.textContent = count > 99 ? '99+' : String(count);
    b.setAttribute('aria-label', `안 읽은 새 글 ${count}개`);
    b.title = `안 읽은 새 글 ${count}개`;
    return b;
  }
  function upsertUnreadBadge(host, count, beforeEl) {
    if (!host) return;
    let el = host.querySelector(':scope > [data-unread-badge]');
    if (count > 0) {
      if (!el) {
        el = unreadBadgeEl(count);
        if (beforeEl && beforeEl.parentNode === host) host.insertBefore(el, beforeEl);
        else host.append(el);
      } else {
        el.textContent = count > 99 ? '99+' : String(count);
        el.setAttribute('aria-label', `안 읽은 새 글 ${count}개`);
        el.title = `안 읽은 새 글 ${count}개`;
      }
    } else if (el) {
      el.remove();
    }
  }
  function updateUnreadBadges() {
    const role = currentRole();
    if (!state.session || role === 'guest') return;
    // PC 사이드바
    const nav = $('sbNav');
    if (nav) {
      const counts = {};
      const walk = (node) => {
        counts[node.key] = unreadCountForNode(node, role);
        (node.children || []).forEach(walk);
      };
      sidebarNavGroups(role).forEach((g) => (g.items || []).forEach(walk));
      nav.querySelectorAll('.sb-item[data-nav-key]').forEach((btn) => {
        upsertUnreadBadge(btn, counts[btn.dataset.navKey] || 0, null);
      });
    }
    // 상단 필터 칩 (PC·모바일 공통)
    document.querySelectorAll('#categoryChips [data-tab-key]').forEach((btn) => {
      const cat = btn.dataset.tabKey;
      const count = UNREAD_SKIP_TABS.includes(cat) ? 0 : unreadCountForNode(navNodeOf(cat), role);
      upsertUnreadBadge(btn, count, btn.querySelector('.chip-caret'));
    });
    // 모바일 5개 그룹 탭 (그룹 전체 안 읽은 수)
    const groupCounts = {};
    mobileNavGroups(role).forEach((g) => {
      groupCounts[g.key] = (g.items || []).reduce((sum, n) => sum + unreadCountForNode(n, role), 0);
    });
    document.querySelectorAll('#btMobileNav .bt-mnav-item[data-group-key]').forEach((btn) => {
      upsertUnreadBadge(btn, groupCounts[btn.dataset.groupKey] || 0, null);
    });
    // 모바일 그룹 바텀 시트 · 게시판 하위 메뉴 시트 (게시판별)
    ['btGroupSheetList', 'submenuList'].forEach((listId) => {
      const list = $(listId);
      if (!list) return;
      list.querySelectorAll('.submenu-item[data-sub-key]').forEach((btn) => {
        upsertUnreadBadge(btn, unreadCountForBoard(btn.dataset.subKey, role), btn.querySelector('.submenu-item-arrow'));
      });
    });
  }

  /* ----- 3) 🌙 방해금지 시간 (KST 기준 · sw.js isQuietHour 와 같은 규칙) ----- */
  function normalizeHHMM(value, fallback) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(value == null ? '' : value).trim());
    if (!m) return fallback;
    const h = Number(m[1]);
    const mi = Number(m[2]);
    if (!(h >= 0 && h <= 23 && mi >= 0 && mi <= 59)) return fallback;
    return (h < 10 ? '0' : '') + h + ':' + (mi < 10 ? '0' : '') + mi;
  }
  function readQuietHours() {
    try {
      const raw = localStorage.getItem(LS.quietHours);
      const o = raw ? JSON.parse(raw) : null;
      return {
        enabled: Boolean(o && o.enabled === true),
        start: normalizeHHMM(o && o.start, QUIET_DEFAULTS.start),
        end: normalizeHHMM(o && o.end, QUIET_DEFAULTS.end)
      };
    } catch (e) { return Object.assign({}, QUIET_DEFAULTS); }
  }
  function saveQuietHours(cfg) {
    const next = {
      enabled: Boolean(cfg && cfg.enabled),
      start: normalizeHHMM(cfg && cfg.start, QUIET_DEFAULTS.start),
      end: normalizeHHMM(cfg && cfg.end, QUIET_DEFAULTS.end)
    };
    try { localStorage.setItem(LS.quietHours, JSON.stringify(next)); } catch (e) { /* 무시 */ }
    syncQuietHoursToServiceWorker(next);
    return next;
  }
  function syncQuietHoursToServiceWorker(cfg) {
    try {
      if (!('serviceWorker' in navigator)) return;
      const payload = { type: 'BT_QUIET_HOURS', config: cfg || readQuietHours() };
      if (navigator.serviceWorker.controller) {
        try { navigator.serviceWorker.controller.postMessage(payload); } catch (e) { /* 무시 */ }
      }
      if (navigator.serviceWorker.ready && navigator.serviceWorker.ready.then) {
        navigator.serviceWorker.ready.then((reg) => {
          try { if (reg && reg.active) reg.active.postMessage(payload); } catch (e) { /* 무시 */ }
        }).catch(() => undefined);
      }
    } catch (e) { /* 무시 */ }
  }
  function refreshQuietHoursUi() {
    const cfg = readQuietHours();
    const box = $('quietHoursEnabled');
    const start = $('quietStart');
    const end = $('quietEnd');
    const stateEl = $('quietHoursState');
    if (box) box.checked = cfg.enabled;
    if (start && document.activeElement !== start) start.value = cfg.start;
    if (end && document.activeElement !== end) end.value = cfg.end;
    if (stateEl) {
      stateEl.textContent = cfg.enabled ? `${cfg.start} ~ ${cfg.end}` : '꺼짐';
      stateEl.classList.toggle('is-on', cfg.enabled);
    }
    const desc = $('quietHoursDesc');
    if (desc) {
      desc.textContent = cfg.enabled
        ? `매일 ${cfg.start}~${cfg.end} (한국 시간)에는 휴대폰 알림이 울리지 않아요.`
        : '이 시간에는 휴대폰 알림이 울리지 않아요. (한국 시간 기준)';
    }
  }
  function onQuietHoursChanged() {
    const enabled = Boolean($('quietHoursEnabled') && $('quietHoursEnabled').checked);
    const start = $('quietStart') ? $('quietStart').value : QUIET_DEFAULTS.start;
    const end = $('quietEnd') ? $('quietEnd').value : QUIET_DEFAULTS.end;
    const next = saveQuietHours({ enabled, start, end });
    refreshQuietHoursUi();
    toast(next.enabled ? `🌙 방해금지 시간을 켰어요 (${next.start}~${next.end})` : '🌙 방해금지 시간을 껐어요');
  }

  /* ----- 4) 🔍 최근 검색어 ----- */
  function readRecentSearch() {
    try {
      const raw = localStorage.getItem(LS.recentSearch);
      const arr = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(arr)) return [];
      const out = [];
      arr.forEach((x) => {
        const v = String(x == null ? '' : x).trim();
        if (v && !out.some((y) => y.toLowerCase() === v.toLowerCase())) out.push(v);
      });
      return out.slice(0, RECENT_SEARCH_MAX);
    } catch (e) { return []; }
  }
  function writeRecentSearch(list) {
    try { localStorage.setItem(LS.recentSearch, JSON.stringify((Array.isArray(list) ? list : []).slice(0, RECENT_SEARCH_MAX))); } catch (e) { /* 무시 */ }
  }
  function addRecentSearch(q) {
    const v = String(q == null ? '' : q).trim();
    if (!v) return readRecentSearch();
    const next = [v].concat(readRecentSearch().filter((x) => x.toLowerCase() !== v.toLowerCase())).slice(0, RECENT_SEARCH_MAX);
    writeRecentSearch(next);
    renderRecentSearchPanel();
    return next;
  }
  function removeRecentSearch(q) {
    writeRecentSearch(readRecentSearch().filter((x) => x !== q));
    renderRecentSearchPanel();
  }
  function clearRecentSearch() {
    writeRecentSearch([]);
    renderRecentSearchPanel();
  }
  function renderRecentSearchPanel() {
    const panel = $('recentSearchPanel');
    const chips = $('recentSearchChips');
    if (!panel || !chips) return;
    const list = readRecentSearch();
    chips.textContent = '';
    list.forEach((q) => {
      const chip = document.createElement('span');
      chip.className = 'recent-chip';
      chip.dataset.recentQuery = q;
      const go = document.createElement('button');
      go.type = 'button';
      go.className = 'recent-chip-go';
      go.textContent = q;
      go.title = `‘${q}’ 다시 검색`;
      go.addEventListener('click', () => applyRecentSearchQuery(q));
      const x = document.createElement('button');
      x.type = 'button';
      x.className = 'recent-chip-x';
      x.textContent = '✕';
      x.setAttribute('aria-label', `최근 검색어 ‘${q}’ 삭제`);
      x.addEventListener('click', (event) => { event.stopPropagation(); removeRecentSearch(q); });
      chip.append(go, x);
      chips.append(chip);
    });
    if (!list.length && !panel.hidden) {
      panel.hidden = true;
      state.recentSearchOpen = false;
    }
  }
  function openRecentSearch() {
    const panel = $('recentSearchPanel');
    if (!panel) return;
    renderRecentSearchPanel();
    const list = readRecentSearch();
    panel.hidden = list.length === 0;
    state.recentSearchOpen = !panel.hidden;
  }
  function closeRecentSearch() {
    const panel = $('recentSearchPanel');
    if (panel) panel.hidden = true;
    state.recentSearchOpen = false;
  }
  function applyRecentSearchQuery(q) {
    const v = String(q == null ? '' : q).trim();
    if (searchTimer) { clearTimeout(searchTimer); searchTimer = null; }
    const main = $('searchInput');
    const rec = $('recipeSearchInput');
    if (main) main.value = v;
    if (rec) rec.value = v;
    if ($('searchClear')) $('searchClear').hidden = !v;
    if ($('recipeSearchClear')) $('recipeSearchClear').hidden = !v;
    addRecentSearch(v);
    closeRecentSearch();
    state.query = v;
    renderFeed({ animate: false });
  }

  /* ===================== v2.16.0 내 글 새 댓글 알림 (빨간 배지 N) =====================
     · 로그인 사용자가 쓴 글(myPosts)에 다른 사람이 단 댓글 중 아직 확인하지 않은(seen 아님) 개수
     · posts(listPosts) + comments(listCommentsForPosts) 는 이미 클라이언트가 읽는 권한 내 데이터만 사용
     · 본인이 단 댓글은 제외 · 읽음 표시는 localStorage 'bossTalk.seenComments.v1.{userId}' 에 댓글 id 목록으로 저장
     · DB 스키마 변경 없음 */
  function notifSeenKey(userId) {
    return LS.seenCommentsPrefix + normalizeUserId(userId || '');
  }
  function loadSeenCommentIds(userId) {
    const out = new Set();
    if (!userId) return out;
    try {
      const raw = localStorage.getItem(notifSeenKey(userId));
      const arr = raw ? JSON.parse(raw) : [];
      if (Array.isArray(arr)) arr.forEach((id) => { const n = Number(id); if (Number.isFinite(n)) out.add(n); });
    } catch (e) { /* 무시 */ }
    return out;
  }
  function saveSeenCommentIds(userId, set) {
    if (!userId) return;
    try {
      const arr = Array.from(set).map(Number).filter((n) => Number.isFinite(n));
      localStorage.setItem(notifSeenKey(userId), JSON.stringify(arr.slice(-1000)));
    } catch (e) { /* 무시 */ }
  }
  function myPostIdsForNotif() {
    if (!state.session) return [];
    const me = normalizeUserId(state.session.userId);
    if (!me) return [];
    return state.posts.filter((p) => normalizeUserId(p.author_id) === me).map((p) => Number(p.id));
  }
  function isOtherUsersComment(c) {
    if (!state.session || !c) return false;
    return normalizeUserId(c.author_id) !== normalizeUserId(state.session.userId);
  }
  function notifUnseenList() {
    if (!state.session) return [];
    const seen = state.notifSeen;
    return state.notifComments.filter((c) => !seen.has(Number(c.id)) && isOtherUsersComment(c));
  }
  async function loadNotifications() {
    if (!state.session || currentRole() === 'guest') {
      state.notifComments = [];
      state.notifSeen = new Set();
      renderNotifications();
      return;
    }
    const myIds = myPostIdsForNotif();
    const myNick = String(state.session.nickname || '').trim();
    state.notifSeen = loadSeenCommentIds(state.session.userId);
    if (!myIds.length && !myNick) {
      state.notifComments = [];
      renderNotifications();
      return;
    }
    if (state.notifBusy) return;
    state.notifBusy = true;
    try {
      // v2.17.0: 내 글의 새 댓글 + 내 닉네임(@멘션)이 들어간 댓글을 함께 모아 알림으로 표시
      const [rows, mentions, replies] = await Promise.all([
        myIds.length ? api.listCommentsForPosts(myIds) : Promise.resolve([]),
        (myNick && typeof api.listMentionComments === 'function')
          ? api.listMentionComments(myNick).catch(() => [])
          : Promise.resolve([]),
        (typeof api.listRepliesToMe === 'function')
          ? api.listRepliesToMe(state.session.userId).catch(() => [])
          : Promise.resolve([])
      ]);
      if (!state.session || normalizeUserId(state.session.userId) === '') return;
      const idSet = new Set(myIds.map((n) => Number(n)));
      const merged = new Map();
      (Array.isArray(rows) ? rows : []).forEach((c) => {
        if (idSet.has(Number(c.post_id)) && isOtherUsersComment(c)) merged.set(Number(c.id), c);
      });
      (Array.isArray(mentions) ? mentions : []).forEach((c) => {
        if (!isOtherUsersComment(c)) return;
        if (!bodyMentionsNickname(c.body, myNick)) return;
        const prev = merged.get(Number(c.id));
        merged.set(Number(c.id), Object.assign({}, prev || c, { mention: true }));
      });
      // v2.20.0 💬 내 댓글에 달린 답글도 알림으로
      (Array.isArray(replies) ? replies : []).forEach((c) => {
        if (!isOtherUsersComment(c)) return;
        const prev = merged.get(Number(c.id));
        merged.set(Number(c.id), Object.assign({}, prev || c, { reply: true }));
      });
      state.notifComments = Array.from(merged.values())
        .sort((a, b) => (new Date(b.created_at) - new Date(a.created_at)) || (Number(b.id) - Number(a.id)));
      renderNotifications();
    } catch (err) {
      console.warn('[사장님 톡] 새 댓글 알림을 불러오지 못했어요', err);
    } finally {
      state.notifBusy = false;
    }
  }
  function renderNotifications() {
    const unseen = notifUnseenList();
    const count = unseen.length;
    const label = count > 99 ? '99+' : String(count);
    const loggedIn = Boolean(state.session && currentRole() !== 'guest');
    [['notifBtnPc', 'notifBadgePc'], ['notifBtnMobile', 'notifBadgeMobile']].forEach(([btnId, badgeId]) => {
      const btn = $(btnId);
      const badge = $(badgeId);
      if (btn) {
        btn.hidden = !loggedIn;
        btn.classList.toggle('has-unseen', count > 0);
        btn.setAttribute('aria-label', count > 0 ? `새 댓글 알림 ${label}개` : '알림');
        btn.title = count > 0 ? `내 글에 새 댓글 ${label}개` : '알림';
      }
      if (badge) {
        badge.hidden = count <= 0;
        badge.textContent = label;
      }
    });
    if (state.notifPanelOpen) renderNotifPanel();
  }
  function notifPreviewText(text) {
    const s = String(text || '').replace(/\s+/g, ' ').trim();
    return s.length > 60 ? `${s.slice(0, 60)}…` : s;
  }
  function renderNotifPanel() {
    const list = $('notifList');
    const emptyEl = $('notifEmpty');
    const countEl = $('notifCount');
    const markAllBtn = $('notifMarkAll');
    if (!list) return;
    const unseen = notifUnseenList();
    const rows = state.notifComments.slice(0, 30);
    if (countEl) countEl.textContent = unseen.length ? `안 읽은 새 댓글 ${unseen.length}개` : '새 댓글이 없어요';
    if (markAllBtn) markAllBtn.disabled = unseen.length === 0;
    list.textContent = '';
    if (!rows.length) {
      if (emptyEl) emptyEl.hidden = false;
      return;
    }
    if (emptyEl) emptyEl.hidden = true;
    const postById = new Map(state.posts.map((p) => [Number(p.id), p]));
    rows.forEach((c) => {
      const post = postById.get(Number(c.post_id));
      const seen = state.notifSeen.has(Number(c.id));
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'notif-item' + (seen ? '' : ' is-unseen') + (c.mention ? ' notif-item--mention' : '') + (c.reply ? ' notif-item--reply' : '');
      item.dataset.notifComment = String(c.id);
      item.dataset.notifPost = String(c.post_id);
      if (c.mention) item.dataset.notifMention = '1';
      const top = div('notif-item-top');
      if (!seen) top.append(span('notif-dot'));
      top.append(span('notif-item-author', c.nickname || '회원'));
      if (c.mention) top.append(span('notif-mention-tag', '@멘션'));
      if (c.reply) top.append(span('notif-reply-tag', '↳ 답글'));
      top.append(timeEl(c.created_at));
      const title = div('notif-item-title', `📄 ${noticeInfoOf(post).title || '글'}`);
      const body = div('notif-item-body', notifPreviewText(c.body));
      item.append(top, title, body);
      item.addEventListener('click', () => openNotifComment(c));
      list.append(item);
    });
  }
  function openNotifPanel(btn) {
    const panel = $('notifPanel');
    if (!panel) return;
    state.notifPanelOpen = true;
    renderNotifPanel();
    // 위치: PC 는 누른 🔔 버튼 바로 아래 오른쪽 정렬 / 모바일은 CSS 로 화면 하단 시트
    if (!document.body.classList.contains('bt-mobile') && btn) {
      const r = btn.getBoundingClientRect();
      panel.style.top = `${Math.round(r.bottom + 8)}px`;
      panel.style.right = `${Math.max(8, Math.round(window.innerWidth - r.right))}px`;
    } else {
      panel.style.top = '';
      panel.style.right = '';
    }
    panel.hidden = false;
    void panel.offsetWidth;
    panel.classList.add('open');
    ['notifBtnPc', 'notifBtnMobile'].forEach((id) => {
      const b = $(id);
      if (b) b.setAttribute('aria-expanded', 'true');
    });
    // 패널을 열기만 해서는 읽음 처리하지 않습니다 — 항목을 누르거나 '모두 읽음'을 눌러야 읽음
    loadNotifications();
  }
  function closeNotifPanel() {
    const panel = $('notifPanel');
    state.notifPanelOpen = false;
    ['notifBtnPc', 'notifBtnMobile'].forEach((id) => {
      const b = $(id);
      if (b) b.setAttribute('aria-expanded', 'false');
    });
    if (!panel || panel.hidden) return;
    panel.classList.remove('open');
    panel.hidden = true;
  }
  function toggleNotifPanel(btn) {
    if (state.notifPanelOpen) closeNotifPanel();
    else openNotifPanel(btn);
  }
  function markCommentsSeen(ids) {
    if (!state.session) return;
    let changed = false;
    (Array.isArray(ids) ? ids : [ids]).forEach((id) => {
      const n = Number(id);
      if (!Number.isFinite(n)) return;
      if (!state.notifSeen.has(n)) { state.notifSeen.add(n); changed = true; }
    });
    if (changed) saveSeenCommentIds(state.session.userId, state.notifSeen);
  }
  function markAllNotificationsRead() {
    if (!state.session) return;
    markCommentsSeen(state.notifComments.map((c) => Number(c.id)));
    renderNotifications();
    renderNotifPanel();
    toast('새 댓글을 모두 읽음으로 표시했어요');
  }
  function markPostCommentsSeen(postId) {
    if (!state.session || !state.notifComments.length) return;
    const ids = state.notifComments.filter((c) => Number(c.post_id) === Number(postId)).map((c) => c.id);
    if (!ids.length) return;
    const before = state.notifSeen.size;
    markCommentsSeen(ids);
    if (state.notifSeen.size !== before) renderNotifications();
  }
  function focusPendingComment() {
    const p = state.pendingCommentFocus;
    if (!p || !state.detail || Number(state.detail.post.id) !== Number(p.postId)) return;
    state.pendingCommentFocus = null;
    const el = document.querySelector(`#detailContent .comment[data-comment-id="${p.commentId}"]`);
    if (!el) return;
    requestAnimationFrame(() => {
      try { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) { el.scrollIntoView(); }
      el.classList.add('comment-highlight');
      setTimeout(() => el.classList.remove('comment-highlight'), 2000);
    });
  }
  function openNotifComment(comment) {
    if (!comment) return;
    const postId = Number(comment.post_id);
    markCommentsSeen([comment.id]);
    closeNotifPanel();
    renderNotifications();
    state.pendingCommentFocus = { postId, commentId: Number(comment.id) };
    if (Number(state.currentPostId) === postId && !$('detailView').hidden) {
      focusPendingComment();
    } else {
      navigateToPost(postId);
    }
  }

  /* ===================== 좋아요 ===================== */
  function syncPostInState(post) {
    const listPost = state.posts.find((p) => p.id === post.id);
    if (listPost && listPost !== post) {
      listPost.liked = post.liked;
      listPost.likeCount = post.likeCount;
      listPost.commentCount = post.commentCount;
      if (post.reactions) listPost.reactions = post.reactions;
    }
    if (state.detail && state.detail.post && state.detail.post.id === post.id && state.detail.post !== post) {
      state.detail.post.liked = post.liked;
      state.detail.post.likeCount = post.likeCount;
      state.detail.post.commentCount = post.commentCount;
      if (post.reactions) state.detail.post.reactions = post.reactions;
    }
    renderStats();
  }

  function syncPostDom(post) {
    document.querySelectorAll(`[data-like-post="${post.id}"]`).forEach((btn) => {
      btn.classList.toggle('liked', Boolean(post.liked));
      btn.setAttribute('aria-pressed', String(Boolean(post.liked)));
      const count = btn.querySelector('.like-count');
      if (count) count.textContent = String(post.likeCount);
    });
    if (post.viewCount != null) {
      document.querySelectorAll(`.view-num[data-view-post="${post.id}"]`).forEach((el) => { el.textContent = String(Number(post.viewCount) || 0); });
    }
    document.querySelectorAll(`[data-comment-post="${post.id}"]`).forEach((el) => {
      el.textContent = String(post.commentCount);
    });
    const detailInfo = $('detailCommentInfo');
    if (detailInfo && state.detail && state.detail.post && state.detail.post.id === post.id) {
      detailInfo.textContent = `댓글 ${post.commentCount}개`;
    }
    const commentTotal = $('commentTotal');
    if (commentTotal && state.detail && state.detail.post && state.detail.post.id === post.id) {
      commentTotal.textContent = String(post.commentCount);
    }
    renderStats();
  }

  function pulseLikeButtons(postId) {
    document.querySelectorAll(`[data-like-post="${postId}"]`).forEach((btn) => {
      btn.classList.remove('pop');
      void btn.offsetWidth;
      btn.classList.add('pop');
      setTimeout(() => btn.classList.remove('pop'), 460);
    });
  }

  async function toggleLike(post) {
    if (!ensureActiveSession()) return;
    if (state.liking.has(post.id)) return;
    state.liking.add(post.id);

    const prev = { liked: post.liked, likeCount: post.likeCount };
    post.liked = !post.liked;
    post.likeCount = Math.max(0, post.likeCount + (post.liked ? 1 : -1));
    syncPostInState(post);
    syncPostDom(post);
    if (post.liked) pulseLikeButtons(post.id);

    try {
      const res = await api.toggleLike(post.id, clientId);
      post.liked = res.liked;
      post.likeCount = res.count;
      syncPostInState(post);
      syncPostDom(post);
    } catch (err) {
      console.error('[사장님 톡] 좋아요 처리 실패', err);
      post.liked = prev.liked;
      post.likeCount = prev.likeCount;
      syncPostInState(post);
      syncPostDom(post);
      toast('좋아요 처리에 실패했어요. 잠시 후 다시 시도해 주세요.', 'error');
    } finally {
      state.liking.delete(post.id);
    }
  }

  /* ===================== 파일 표시 / 다운로드 ===================== */
  function buildAttachmentCard(file) {
    const card = div('attachment-card');
    const ext = fileExt(file.file_name);
    const isImage = isImageFile(file);

    if (isImage) {
      const image = document.createElement('img');
      image.className = 'attachment-img';
      image.src = file.url || resolveFileHref(file);
      image.alt = file.file_name;
      image.loading = 'lazy';
      image.addEventListener('click', () => openFilePreview(file));
      card.append(image);
    }

    const row = div('attachment-row');
    row.append(extBadge(ext));

    const info = div('attachment-info');
    info.append(
      span('attachment-name', file.file_name),
      span('attachment-sub', `${ext.toUpperCase() || 'FILE'} · ${formatBytes(file.size_bytes)}`)
    );

    const actions = div('attachment-actions');
    const previewBtn = document.createElement('button');
    previewBtn.type = 'button';
    previewBtn.className = 'btn btn-quiet btn-xs';
    previewBtn.textContent = '미리보기';
    previewBtn.addEventListener('click', () => openFilePreview(file));
    const dlBtn = document.createElement('button');
    dlBtn.type = 'button';
    dlBtn.className = 'btn btn-primary btn-xs';
    dlBtn.textContent = '다운로드';
    dlBtn.addEventListener('click', () => downloadFile(file));
    actions.append(previewBtn, dlBtn);

    row.append(info, actions);
    card.append(row);
    return card;
  }

  function openFilePreview(file) {
    const href = resolveFileHref(file);
    if (!href) {
      toast('파일을 열 수 없어요.', 'error');
      return;
    }
    const win = window.open(href, '_blank', 'noopener');
    if (!win) toast('새 창이 차단됐어요. 다운로드 버튼으로 확인해 주세요.');
  }

  function downloadFile(file) {
    const href = resolveFileHref(file);
    if (!href) {
      toast('파일을 내려받을 수 없어요.', 'error');
      return;
    }
    const a = document.createElement('a');
    a.href = href;
    a.download = file.file_name || 'download';
    a.rel = 'noopener';
    document.body.append(a);
    a.click();
    a.remove();
    toast('다운로드를 시작했어요');
  }

  /* ===================== 상세 화면 ===================== */
  // v2.16.0 🔗 링크 복사 — 현재 origin + #post/{id} 주소를 클립보드에 복사 (실패 시 textarea fallback)
  function postShareUrl(id) {
    return `${location.origin}${location.pathname}#post/${id}`;
  }
  function fallbackCopyText(text) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      ta.style.left = '-1000px';
      ta.style.opacity = '0';
      document.body.append(ta);
      ta.focus();
      ta.select();
      try { ta.setSelectionRange(0, text.length); } catch (e) { /* 무시 */ }
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch (e) { return false; }
  }
  function copyTextToClipboard(text) {
    return new Promise((resolve, reject) => {
      const done = () => resolve(true);
      const fail = () => { if (fallbackCopyText(text)) done(); else reject(new Error('copy_failed')); };
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          navigator.clipboard.writeText(text).then(done, fail);
          return;
        }
      } catch (e) { /* fallback */ }
      fail();
    });
  }
  async function copyCurrentPostLink() {
    const d = state.detail;
    if (!d || !d.post) return;
    const url = postShareUrl(d.post.id);
    try {
      await copyTextToClipboard(url);
      toast('링크를 복사했어요! 카톡 등에 붙여 넣으세요');
    } catch (e) {
      console.error('[사장님 톡] 링크 복사 실패', e);
      toast('링크를 복사하지 못했어요. 주소를 길게 눌러 복사해 주세요.', 'error');
    }
  }
  function setCopyLinkVisible(show) {
    const btn = $('copyLinkBtn');
    if (btn) btn.hidden = !show;
    // v2.17.0 공유 버튼도 상세에서만 표시
    const shareBtn = $('sharePostBtn');
    if (shareBtn) shareBtn.hidden = !show;
  }

  function parsePostHash() {
    const m = location.hash.match(/^#post\/(\d+)$/);
    return m ? Number(m[1]) : null;
  }

  function navigateToPost(id) {
    state.feedScrollY = window.scrollY;
    history.pushState({ post: id }, '', `#post/${id}`);
    openDetail(id);
  }

  function goBackToFeed() {
    if (history.state && history.state.post != null) {
      history.back();
    } else {
      history.replaceState(null, '', location.pathname + location.search);
      showFeedView();
    }
  }

  /* ===================== v2.15.0 목록 보기: 방금 보던 글로 바로 이동 + 잠깐 강조 =====================
     · 상세의 '목록으로' · '목록 보기'(이전/다음 글 카드 안) · 브라우저 뒤로가기 →
       보던 게시판/필터 그대로 목록으로 돌아가 lastViewedPostId 행/카드를 가운데로 스크롤하고
       약 1.8초 동안 post-return-highlight 하이라이트를 켭니다. */
  function returnToList() {
    if (state.currentPostId != null) state.lastViewedPostId = state.currentPostId;
    state.returnFocusPostId = state.lastViewedPostId;
    goBackToFeed();
  }

  function highlightReturnPost(postId) {
    const id = postId != null ? postId : state.lastViewedPostId;
    const list = $('feedList');
    const el = (id != null && list) ? list.querySelector(`[data-post-id="${id}"]`) : null;
    if (!el) {
      window.scrollTo(0, state.feedScrollY || 0);
      return;
    }
    requestAnimationFrame(() => {
      const reduced = (() => {
        try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; }
      })();
      try { el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' }); }
      catch (e) { el.scrollIntoView(); }
      el.classList.remove('post-return-highlight');
      void el.offsetWidth;
      el.classList.add('post-return-highlight');
      clearTimeout(highlightReturnPost.timer);
      highlightReturnPost.timer = setTimeout(() => { el.classList.remove('post-return-highlight'); }, 1850);
    });
  }

  function showFeedView() {
    if ($('feedView').hidden === false && $('detailView').hidden === true) return;
    document.body.classList.remove('view-detail');
    $('detailView').hidden = true;
    $('feedView').hidden = false;
    $('detailContent').textContent = '';
    $('deletePostBtn').hidden = true;
    $('editPostBtn').hidden = true;
    setCopyLinkVisible(false);
    state.currentPostId = null;
    state.detail = null;
    document.title = BASE_TITLE;
    const focusId = state.returnFocusPostId;
    state.returnFocusPostId = null;
    if (focusId != null) highlightReturnPost(focusId);
    else window.scrollTo(0, state.feedScrollY || 0);
  }

  /* ===================== v2.15.2 상세 보기 → 메뉴 클릭 시 목록 복귀 =====================
     · 글 상세(#detailView)를 보던 중 사이드바 · 모바일 그룹 시트 · 칩 · 빵부스러기 등
       목록 메뉴를 누르면 같은 게시판이든 다른 게시판이든 상세를 닫고 해당 목록으로 전환 + 맨 위로 스크롤합니다.
     · '목록으로' · '목록 보기' · 브라우저 뒤로가기의 방금 본 글 강조 스크롤과는 별개입니다. */
  function isDetailViewOpen() {
    const dv = $('detailView');
    return Boolean((dv && !dv.hidden) || state.currentPostId != null || document.body.classList.contains('view-detail'));
  }

  function closeDetailForMenu() {
    if (!isDetailViewOpen()) return false;
    state.returnFocusPostId = null;
    state.feedScrollY = 0;
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    showFeedView();
    // showFeedView 가 early-return 하는 예외 상태까지 방어
    document.body.classList.remove('view-detail');
    const dv = $('detailView');
    if (dv) dv.hidden = true;
    const fv = $('feedView');
    if (fv) fv.hidden = false;
    state.currentPostId = null;
    state.detail = null;
    return true;
  }

  /* 상단 브랜드(김경영 요리연구소) · 대문 제목 클릭 → 현재 등급의 메인 화면으로
     · 검색어 초기화 · 열려 있는 상세/시트/모달 닫기 · 등급별 첫 탭으로 이동 · 맨 위로 스크롤 */
  function goHomeMain() {
    state.query = '';
    state.pendingAction = null;
    syncSearchInputs();
    closeChipDropdowns();
    if (!$('composeOverlay').hidden) closeCompose();
    if (!$('resourceOverlay').hidden) closeResource();
    if (!$('recipeOverlay').hidden) closeRecipeCompose();
    if (!$('submenuOverlay').hidden) closeSubmenuSheet();
    if (!$('confirmOverlay').hidden) closeConfirm();
    if (!$('authOverlay').hidden) closeAuth();
    ['accountOverlay', 'roleOverlay', 'boardOverlay', 'installOverlay', 'memoOverlay', 'compOverlay'].forEach((id) => {
      const el = $(id);
      if (el && !el.hidden) closeOverlay(el);
    });
    if (!$('detailView').hidden) {
      history.replaceState(null, '', location.pathname + location.search);
      showFeedView();
    }
    const role = currentRole();
    state.category = defaultCategoryForRole(role);
    state.navGroup = null;
    state.newPostsCount = 0;
    if (state.category !== '전체') markBoardSeen(state.category);
    renderChips();
    renderFeed({ animate: false });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* ===================== v2.14.7 통계 배지(글 · 댓글) 클릭 → 전체 보기 =====================
     · 히어로 카드(모바일)의 `N 글` · `M 댓글` 배지와 PC 본문 헤더의 글·댓글 통계 배지를 누르면
       지금 보고 있는 탭 · 묶음 필터 · 검색어 · 글 상세 화면을 벗어나 `전체`(모든 게시판 글)로 전환하고
       글 목록(`#feedToolbar` / `#feedList`)이 바로 보이는 지점까지 부드럽게 스크롤합니다. */
  function scrollToFeedList() {
    const toolbar = $('feedToolbar');
    const list = $('feedList');
    const target = (toolbar && !toolbar.hidden) ? toolbar : (list && !list.hidden ? list : null);
    if (!target) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    // sticky 상단 바(모바일: topbar + 5개 그룹 탭 · PC: 본문 상단 바)의 높이를 실측해서
    // 글 목록이 그 바로 아래(간격 10px)에 오도록 스크롤합니다.
    const sticky = isMobileLayout() ? document.querySelector('.topbar') : document.querySelector('.bt-topbar');
    const barBottom = sticky ? Math.max(0, sticky.getBoundingClientRect().bottom) : 0;
    const top = Math.max(0, target.getBoundingClientRect().top + window.scrollY - barBottom - 10);
    window.scrollTo({ top: top, behavior: 'smooth' });
  }

  function goAllPostsFromStats() {
    const role = currentRole();
    if (role === 'guest') return;
    if (!canAccessCategory('전체', role)) {
      toast('현재 등급에서는 볼 수 없는 메뉴예요', 'error');
      return;
    }
    state.query = '';
    state.pendingAction = null;
    syncSearchInputs();
    closeChipDropdowns();
    const groupOverlay = $('btGroupOverlay');
    if (groupOverlay && !groupOverlay.hidden) closeGroupSheet();
    if (!$('submenuOverlay').hidden) closeSubmenuSheet();
    if (!$('detailView').hidden) {
      history.replaceState(null, '', location.pathname + location.search);
      showFeedView();
    }
    state.category = '전체';
    state.navGroup = null;
    state.newPostsCount = 0;
    renderChips();
    renderFeed({ animate: false });
    requestAnimationFrame(() => {
      requestAnimationFrame(() => scrollToFeedList());
    });
  }

  function renderDetailLoading() {
    const wrap = $('detailContent');
    wrap.textContent = '';
    const box = div('detail-skeleton');
    box.setAttribute('aria-hidden', 'true');
    box.innerHTML =
      '<div class="sk sk-1"></div>' +
      '<div class="sk sk-2" style="height:26px"></div>' +
      '<div class="sk sk-3"></div>' +
      '<div class="sk sk-3"></div>' +
      '<div class="sk sk-4"></div>' +
      '<div class="sk sk-3"></div>';
    wrap.append(box);
  }

  function renderDetailError() {
    const wrap = $('detailContent');
    wrap.textContent = '';
    setCopyLinkVisible(false);
    const box = div('detail-error');
    const h = document.createElement('h2');
    h.textContent = '글을 불러오지 못했어요';
    const p = document.createElement('p');
    p.textContent = '잠시 후 다시 시도해 주세요.';
    const actions = document.createElement('div');
    actions.style.display = 'flex';
    actions.style.gap = '8px';
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'btn btn-primary';
    retry.textContent = '다시 시도';
    retry.addEventListener('click', () => { if (state.currentPostId != null) openDetail(state.currentPostId); });
    const back = document.createElement('button');
    back.type = 'button';
    back.className = 'btn btn-quiet';
    back.textContent = '목록으로';
    back.addEventListener('click', goBackToFeed);
    actions.append(retry, back);
    box.append(h, p, actions);
    wrap.append(box);
  }

  function renderDetailNotFound() {
    const wrap = $('detailContent');
    wrap.textContent = '';
    $('deletePostBtn').hidden = true;
    $('editPostBtn').hidden = true;
    setCopyLinkVisible(false);
    const box = div('detail-error');
    const h = document.createElement('h2');
    h.textContent = '글을 찾을 수 없어요';
    const p = document.createElement('p');
    p.textContent = '삭제되었거나 없는 글이에요.';
    const back = document.createElement('button');
    back.type = 'button';
    back.className = 'btn btn-primary';
    back.textContent = '목록으로';
    back.addEventListener('click', goBackToFeed);
    box.append(h, p, back);
    wrap.append(box);
  }

  // 현재 등급으로 볼 수 없는 게시판 글에 접근했을 때
  function renderDetailRestricted() {
    const wrap = $('detailContent');
    wrap.textContent = '';
    $('deletePostBtn').hidden = true;
    $('editPostBtn').hidden = true;
    setCopyLinkVisible(false);
    document.title = BASE_TITLE;
    const box = div('detail-error detail-restricted');
    const h = document.createElement('h2');
    h.textContent = '🔒 접근 권한이 없어요';
    const p = document.createElement('p');
    p.textContent = '이 글은 현재 등급에서 볼 수 없는 게시판에 있어요. 등급이 필요하면 관리자에게 요청해 주세요.';
    const back = document.createElement('button');
    back.type = 'button';
    back.className = 'btn btn-primary';
    back.textContent = '메인으로 돌아가기';
    back.addEventListener('click', goBackToFeed);
    box.append(h, p, back);
    wrap.append(box);
  }

  async function openDetail(id) {
    const wasDetail = !$('detailView').hidden;
    if (!wasDetail) state.feedScrollY = window.scrollY;
    state.currentPostId = id;
    state.detail = null;
    state.recipeScale = 1;
    state.replyTarget = null;
    state.editHistoryOpen = false;
    // v2.22.0: 다른 글로 이동하면 댓글 사진·비밀·수정 상태 초기화
    state.commentDraft = { images: [], isPrivate: false };
    state.replyDraft = { images: [], isPrivate: false };
    state.editingComment = null;
    document.body.classList.add('view-detail');
    $('feedView').hidden = true;
    $('detailView').hidden = false;
    $('deletePostBtn').hidden = true;
    $('editPostBtn').hidden = true;
    setCopyLinkVisible(false);
    renderDetailLoading();
    window.scrollTo(0, 0);

    try {
      const data = await api.getPost(id, clientId);
      if (state.currentPostId !== id) return; // 그 사이 다른 글로 이동
      if (!data) {
        renderDetailNotFound();
        return;
      }
      data.post.commentCount = data.comments.length;
      if (!canViewPost(data.post)) {
        state.detail = null;
        renderDetailRestricted();
        return;
      }
      state.detail = data;
      state.lastViewedPostId = data.post.id;
      // v2.25.0 📌 이 글의 게시판을 본 것으로 기록 → 안 읽은 새 글 배지 0
      markBoardSeen(normalizeCategory(data.post.category));
      updateUnreadBadges();

      const listPost = state.posts.find((p) => p.id === id);
      if (listPost) {
        listPost.likeCount = data.post.likeCount;
        listPost.liked = data.post.liked;
        listPost.commentCount = data.comments.length;
        if (data.post.viewCount != null) listPost.viewCount = data.post.viewCount;
      }

      document.title = `${data.post.title} · 김경영 요리연구소`;
      renderDetail();
      syncPostDom(data.post);
      // v2.20.0 🗂️ 수정 이력 — 작성자·관리자에게만 조용히 불러와 버튼을 추가합니다
      if (canDelete(data.post) && typeof api.listPostEdits === 'function') loadPostEdits(id);
      // v2.17.0: 조회수 1 증가 (같은 세션·같은 글은 1회만)
      recordPostView(id);
      // v2.16.0: 이 글을 열어 읽으면 그 글의 새 댓글은 확인한 것으로 처리 + 알림에서 온 댓글 위치로 스크롤
      markPostCommentsSeen(id);
      focusPendingComment();
    } catch (err) {
      console.error('[사장님 톡] 글을 불러오지 못했어요', err);
      if (state.currentPostId === id) renderDetailError();
    }
  }

  /* ===================== v2.22.0 📎 댓글 사진 · 🔒 비밀 댓글 · ✏️ 댓글 수정 UI ===================== */
  function commentImagesOf(comment) {
    const raw = comment && comment.images;
    if (!Array.isArray(raw)) return [];
    return raw.filter((im) => im && typeof im.dataUrl === 'string' && /^data:image\/[a-z0-9.+-]+;base64,/i.test(im.dataUrl));
  }

  function commentErrorText(reason, post) {
    switch (reason) {
      case 'comment_forbidden': return commentForbiddenText(post) || '🔒 댓글을 쓸 수 있는 등급이 아니에요';
      case 'invalid_body': return '댓글 내용을 입력해 주세요.';
      case 'invalid_parent': return '삭제된 댓글에는 답글을 달 수 없어요. 새로고침 후 다시 시도해 주세요.';
      case 'invalid_token': return '로그인이 만료됐어요. 다시 로그인해 주세요.';
      case 'invalid_image': return '이미지 파일만 붙일 수 있어요.';
      case 'too_many_images': return '사진은 최대 3장까지 붙일 수 있어요.';
      case 'image_too_large': return '사진 한 장의 용량이 너무 커요. 더 작은 사진으로 붙여 주세요.';
      case 'images_total_too_large': return '사진 전체 용량이 너무 커요. 사진 수를 줄여 주세요.';
      case 'db_setup': return '댓글 사진·비밀 댓글 저장소가 아직 없어요. 잠시 후 다시 시도해 주세요.';
      default: return '';
    }
  }

  function buildCommentImageThumb(im, idx, onRemove) {
    const cell = div('comment-attach-cell');
    const img = document.createElement('img');
    img.src = imageThumbOf(im);
    img.alt = `첨부 사진 ${idx + 1}`;
    cell.append(img);
    if (typeof onRemove === 'function') {
      const rm = document.createElement('button');
      rm.type = 'button';
      rm.className = 'comment-attach-remove';
      rm.textContent = '×';
      rm.dataset.commentImageRemove = String(idx);
      rm.setAttribute('aria-label', `${idx + 1}번째 사진 빼기`);
      rm.addEventListener('click', (event) => { event.preventDefault(); event.stopPropagation(); onRemove(idx); });
      cell.append(rm);
    }
    return cell;
  }

  // 댓글·답글·수정 폼 공용 사진 첨부 상자 (최대 3장 · 자동 압축)
  function buildCommentAttachBox(draft, kind, opts) {
    const o = opts || {};
    const wrap = div('comment-attach-box comment-attach-box--' + kind);
    const row = div('comment-attach-row');
    const list = div('comment-attach-list');
    list.id = `${kind}AttachList`;
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.multiple = true;
    input.className = 'file-input-hidden';
    input.id = `${kind}ImageInput`;
    input.dataset.commentImageInput = kind;
    const addLabel = document.createElement('label');
    addLabel.className = 'btn btn-quiet btn-sm comment-attach-add';
    addLabel.id = `${kind}AttachAdd`;
    addLabel.htmlFor = input.id;
    addLabel.textContent = '📎 사진 추가';
    const count = span('comment-attach-count', '');
    count.id = `${kind}AttachCount`;
    const err = document.createElement('p');
    err.className = 'field-error comment-attach-error';
    err.id = `${kind}ImageError`;
    err.setAttribute('role', 'alert');
    const refresh = () => {
      list.textContent = '';
      (draft.images || []).forEach((im, idx) => {
        list.append(buildCommentImageThumb(im, idx, (i) => {
          draft.images.splice(i, 1);
          err.textContent = '';
          refresh();
          if (typeof o.onChange === 'function') o.onChange();
        }));
      });
      const n = (draft.images || []).length;
      count.textContent = `${n} / ${COMMENT_IMAGE_LIMIT}장`;
      const full = n >= COMMENT_IMAGE_LIMIT;
      addLabel.classList.toggle('is-disabled', full);
      addLabel.setAttribute('aria-disabled', String(full));
      input.disabled = full;
    };
    input.addEventListener('change', async () => {
      err.textContent = '';
      const files = Array.from(input.files || []);
      if (!files.length) return;
      const room = COMMENT_IMAGE_LIMIT - (draft.images || []).length;
      if (room <= 0) {
        err.textContent = `사진은 최대 ${COMMENT_IMAGE_LIMIT}장까지 붙일 수 있어요.`;
        input.value = '';
        return;
      }
      const accepted = files.slice(0, room);
      input.disabled = true;
      for (const f of accepted) {
        if (!isImageLikeFile(f)) { err.textContent = '이미지 파일만 붙일 수 있어요.'; continue; }
        try {
          const im = await compressCommentImageFile(f);
          if ((draft.images || []).length >= COMMENT_IMAGE_LIMIT) break;
          draft.images.push(im);
          refresh();
        } catch (e) {
          err.textContent = postErrorText((e && e.reason) || 'invalid_image');
        }
      }
      if (files.length > room && !err.textContent) err.textContent = `사진은 최대 ${COMMENT_IMAGE_LIMIT}장까지 붙을 수 있어요.`;
      try { await fitImagesBudget(draft.images, COMMENT_IMAGES_TOTAL_MAX); } catch (e) { /* 무시 */ }
      input.value = '';
      refresh();
      if (typeof o.onChange === 'function') o.onChange();
    });
    row.append(addLabel, count);
    wrap.append(row, list, input, err);
    refresh();
    return wrap;
  }

  // 🔒 비밀 댓글 체크박스
  function buildCommentPrivateCheck(draft, kind) {
    const label = document.createElement('label');
    label.className = 'comment-private-check';
    label.htmlFor = `${kind}PrivateBox`;
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.id = `${kind}PrivateBox`;
    input.className = 'comment-private-box';
    input.dataset.commentPrivate = kind;
    input.checked = Boolean(draft.isPrivate);
    input.addEventListener('change', () => {
      draft.isPrivate = input.checked;
      label.classList.toggle('is-on', input.checked);
    });
    label.classList.toggle('is-on', input.checked);
    label.title = '비밀 댓글 — 댓글 작성자 본인 · 원글 작성자 · 관리자만 볼 수 있어요';
    label.append(input, span('comment-private-text', '🔒 비밀 댓글'));
    return label;
  }

  function buildCommentForm(draft) {
    if (!state.commentDraft || !Array.isArray(state.commentDraft.images)) state.commentDraft = { images: [], isPrivate: false };
    const cDraft = state.commentDraft;
    const form = document.createElement('form');
    form.className = 'comment-form';
    form.id = 'commentForm';
    form.noValidate = true;
    const lab = document.createElement('label');
    lab.className = 'sr-only';
    lab.htmlFor = 'commentBody';
    lab.textContent = '댓글 내용';
    const bodyEl = document.createElement('textarea');
    bodyEl.id = 'commentBody';
    bodyEl.className = 'input textarea comment-textarea';
    bodyEl.rows = 3;
    bodyEl.maxLength = 500;
    bodyEl.placeholder = '따뜻한 댓글을 남겨주세요.';
    const tools = div('comment-tools');
    tools.append(buildCommentAttachBox(cDraft, 'comment'), buildCommentPrivateCheck(cDraft, 'comment'));
    const foot = div('comment-form-foot');
    const writerEl = span('comment-writer', '');
    if (state.session) {
      const strong = document.createElement('strong');
      strong.textContent = state.session.nickname;
      writerEl.append(strong, document.createTextNode(' 님으로 작성돼요'));
    }
    const submit = document.createElement('button');
    submit.className = 'btn btn-primary comment-submit';
    submit.type = 'submit';
    submit.textContent = '등록';
    foot.append(writerEl, submit);
    const errEl = document.createElement('p');
    errEl.className = 'field-error comment-error';
    errEl.id = 'commentFormError';
    errEl.setAttribute('role', 'alert');
    form.append(lab, bodyEl, tools, foot, errEl);
    if (draft && draft.body) bodyEl.value = draft.body;

    bodyEl.addEventListener('input', () => {
      bodyEl.classList.remove('invalid');
      errEl.textContent = '';
    });
    bodyEl.addEventListener('keydown', (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
        event.preventDefault();
        form.requestSubmit();
      }
    });
    form.addEventListener('submit', handleCommentSubmit);
    return form;
  }

  function buildCommentLoginPrompt() {
    const box = div('comment-login-prompt');
    const p = document.createElement('p');
    p.textContent = '댓글을 남기려면 로그인이 필요해요.';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-primary';
    btn.textContent = '로그인하고 댓글 쓰기';
    btn.addEventListener('click', () => {
      requireLogin(() => {
        const ta = document.getElementById('commentBody');
        if (ta) ta.focus({ preventScroll: true });
      });
    });
    box.append(p, btn);
    return box;
  }

  function buildCommentImages(comment, images) {
    const title = comment && comment.nickname ? `${comment.nickname}님 댓글 사진` : '댓글 사진';
    const wrap = div('comment-images' + (images.length === 1 ? ' comment-images--one' : ''));
    wrap.setAttribute('role', 'group');
    wrap.setAttribute('aria-label', `댓글 사진 ${images.length}장`);
    images.forEach((im, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'comment-image-btn';
      btn.dataset.commentImage = String(idx);
      btn.setAttribute('aria-label', `${title} ${idx + 1} 크게 보기 (${idx + 1}/${images.length})`);
      const img = document.createElement('img');
      img.src = imageThumbOf(im);
      img.alt = `${title} ${idx + 1}`;
      img.loading = 'lazy';
      img.decoding = 'async';
      btn.append(img);
      btn.addEventListener('click', (event) => {
        event.stopPropagation();
        openLightbox(images, idx, title);
      });
      wrap.append(btn);
    });
    return wrap;
  }

  function buildCommentNode(comment, opts) {
    const o = opts || {};
    const isReply = Boolean(comment.parent_id) || Boolean(o.isReply);
    const deleted = Boolean(comment.deleted_at);
    // v2.22.0 🔒 비밀 댓글: 볼 수 없는 댓글은 masked=true 로 내려와 '🔒 비밀 댓글이에요' 로만 표시
    const masked = Boolean(comment.masked);
    const privVisible = Boolean(comment.is_private) && !masked && !deleted;
    const editing = Boolean(state.editingComment && Number(state.editingComment.id) === Number(comment.id)) && !deleted && !masked;
    const item = div('comment'
      + (isReply ? ' comment--reply' : '')
      + (deleted ? ' comment--deleted' : '')
      + (masked ? ' comment--masked comment--private' : '')
      + (privVisible ? ' comment--private-visible' : '')
      + (editing ? ' comment--editing' : ''));
    item.dataset.commentId = String(comment.id);
    if (comment.parent_id) item.dataset.commentParent = String(comment.parent_id);
    item.append(avatarEl(masked ? '🔒' : (deleted ? '삭제' : comment.nickname), isReply ? 26 : 30));

    const main = div('comment-main');
    const head = div('comment-head');
    if (masked) {
      head.append(span('comment-author comment-author--masked', '비밀 댓글'));
    } else if (!deleted) {
      head.append(span('comment-author', comment.nickname));
      if (comment.author_id === ADMIN_ID) head.append(span('author-badge', '관리자'));
      if (privVisible) {
        const pb = span('comment-private-badge', '🔒 비밀 댓글');
        pb.title = '비밀 댓글 — 댓글 작성자 본인 · 원글 작성자 · 관리자만 볼 수 있어요';
        head.append(pb);
      }
    }
    head.append(timeEl(comment.created_at));
    // v2.22.0 ✏️ 수정한 댓글은 시각 옆에 (수정됨)
    if (!deleted && !masked && comment.updated_at) {
      const ed = span('comment-edited', '(수정됨)');
      ed.title = `마지막 수정: ${formatEditDate(comment.updated_at)}`;
      head.append(ed);
    }

    if (!deleted && !masked && !editing) {
      if (canEditComment(comment)) {
        const edBtn = document.createElement('button');
        edBtn.type = 'button';
        edBtn.className = 'comment-edit-btn';
        edBtn.dataset.commentEdit = String(comment.id);
        edBtn.textContent = '수정';
        edBtn.setAttribute('aria-label', `${comment.nickname}님의 댓글 수정`);
        edBtn.addEventListener('click', () => openCommentEdit(comment));
        head.append(edBtn);
      }
      if (canDelete(comment)) {
        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'comment-delete';
        del.textContent = '삭제';
        del.setAttribute('aria-label', `${comment.nickname}님의 댓글 삭제`);
        del.addEventListener('click', () => requestDeleteComment(comment));
        head.append(del);
      }
    }

    main.append(head);
    if (editing) {
      main.append(buildCommentEditForm(comment));
    } else if (masked) {
      main.append(div('comment-body comment-body--masked', '🔒 비밀 댓글이에요'));
    } else if (deleted) {
      main.append(div('comment-body comment-body--deleted', '삭제된 댓글이에요'));
    } else {
      // v2.17.0: 댓글 본문의 @닉네임 강조 표시
      const body = renderCommentBody(comment.body);
      main.append(body);
      // v2.22.0 📎 댓글 사진 인라인 미리보기 (클릭 → 기존 라이트박스로 확대)
      const cImgs = commentImagesOf(comment);
      if (cImgs.length) main.append(buildCommentImages(comment, cImgs));

      // v2.20.0 👍 댓글 좋아요 · 💬 답글 버튼
      const actions = div('comment-actions');
      const likeBtn = document.createElement('button');
      likeBtn.type = 'button';
      likeBtn.className = 'comment-like' + (comment.liked ? ' liked' : '');
      likeBtn.dataset.commentLike = String(comment.id);
      likeBtn.setAttribute('aria-pressed', String(Boolean(comment.liked)));
      likeBtn.setAttribute('aria-label', `${comment.nickname}님 댓글 좋아요`);
      likeBtn.title = comment.liked ? '좋아요 취소' : '좋아요';
      likeBtn.append(span('comment-like-ic', '👍'), span('comment-like-count', String(Number(comment.likeCount) || 0)));
      likeBtn.addEventListener('click', () => toggleCommentLike(comment));
      const replyBtn = document.createElement('button');
      replyBtn.type = 'button';
      replyBtn.className = 'comment-reply-btn';
      replyBtn.dataset.commentReply = String(comment.id);
      replyBtn.textContent = '답글';
      replyBtn.setAttribute('aria-label', `${comment.nickname}님 댓글에 답글 달기`);
      replyBtn.addEventListener('click', () => openReplyForm(comment));
      actions.append(likeBtn, replyBtn);
      main.append(actions);

      // 답글 입력칸 (이 댓글에 답글을 다는 중일 때)
      if (state.replyTarget && Number(state.replyTarget.commentId) === Number(comment.id)) {
        main.append(buildReplyForm(comment));
      }
    }
    item.append(main);
    return item;
  }

  /* ----- v2.20.0 💬 대댓글(답글) 입력칸 — v2.22.0 📎 사진 · 🔒 비밀 댓글 ----- */
  function buildReplyForm(comment) {
    if (!state.replyDraft || !Array.isArray(state.replyDraft.images)) state.replyDraft = { images: [], isPrivate: false };
    const rDraft = state.replyDraft;
    const form = document.createElement('form');
    form.className = 'comment-reply-form';
    form.noValidate = true;
    const parentId = comment.parent_id || comment.id;
    const lab = document.createElement('label');
    lab.className = 'sr-only';
    lab.htmlFor = 'replyBody';
    lab.textContent = '답글 내용';
    const ta = document.createElement('textarea');
    ta.id = 'replyBody';
    ta.className = 'input textarea comment-textarea comment-reply-textarea';
    ta.rows = 2;
    ta.maxLength = 500;
    ta.placeholder = `${comment.nickname}님에게 답글을 남겨보세요.`;
    const tools = div('comment-tools');
    tools.append(buildCommentAttachBox(rDraft, 'reply'), buildCommentPrivateCheck(rDraft, 'reply'));
    const foot = div('comment-form-foot');
    const writer = span('comment-writer', `${state.session ? state.session.nickname : ''} 님으로 작성돼요`);
    const submit = document.createElement('button');
    submit.type = 'submit';
    submit.className = 'btn btn-primary btn-sm comment-reply-submit';
    submit.textContent = '답글 등록';
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'btn btn-quiet btn-sm comment-reply-cancel';
    cancel.textContent = '취소';
    foot.append(writer, submit, cancel);
    const err = document.createElement('p');
    err.className = 'field-error comment-error comment-reply-error';
    err.setAttribute('role', 'alert');
    form.append(lab, ta, tools, foot, err);
    ta.addEventListener('input', () => { ta.classList.remove('invalid'); err.textContent = ''; });
    ta.addEventListener('keydown', (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') { event.preventDefault(); form.requestSubmit(); }
    });
    cancel.addEventListener('click', () => {
      state.replyTarget = null;
      state.replyDraft = { images: [], isPrivate: false };
      renderDetail({ keepScroll: true, keepDraft: true });
    });
    form.addEventListener('submit', (event) => handleReplySubmit(event, parentId));
    return form;
  }

  function openReplyForm(comment) {
    if (!ensureActiveSession()) return;
    if (!state.session) { requireLogin(() => openReplyForm(comment)); return; }
    if (!state.detail || !comment || comment.deleted_at || comment.masked) return;
    if (!state.replyTarget || Number(state.replyTarget.commentId) !== Number(comment.id)) {
      state.replyDraft = { images: [], isPrivate: false };
    }
    state.editingComment = null;
    state.replyTarget = { commentId: comment.id, parentId: comment.parent_id || comment.id };
    renderDetail({ keepScroll: true, keepDraft: true });
    setTimeout(() => {
      const ta = document.getElementById('replyBody');
      if (ta) { try { ta.focus({ preventScroll: false }); } catch (e) { ta.focus(); } }
    }, 30);
  }

  /* ----- v2.22.0 ✏️ 댓글 수정 — 인라인 편집 폼 ----- */
  function buildCommentEditForm(comment) {
    const draft = state.editingComment;
    const form = document.createElement('form');
    form.className = 'comment-edit-form';
    form.id = 'commentEditForm';
    form.noValidate = true;
    const ta = document.createElement('textarea');
    ta.id = 'commentEditBody';
    ta.className = 'input textarea comment-textarea comment-edit-textarea';
    ta.rows = 3;
    ta.maxLength = 500;
    ta.value = draft && draft.body != null ? draft.body : comment.body;
    ta.setAttribute('aria-label', '댓글 수정 내용');
    const tools = div('comment-tools');
    tools.append(buildCommentAttachBox(draft, 'edit'), buildCommentPrivateCheck(draft, 'edit'));
    const foot = div('comment-form-foot');
    const writer = span('comment-writer', `${state.session ? state.session.nickname : ''} 님으로 수정돼요`);
    const save = document.createElement('button');
    save.type = 'submit';
    save.className = 'btn btn-primary btn-sm comment-edit-submit';
    save.textContent = '저장';
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'btn btn-quiet btn-sm comment-edit-cancel';
    cancel.textContent = '취소';
    foot.append(writer, save, cancel);
    const err = document.createElement('p');
    err.className = 'field-error comment-error comment-edit-error';
    err.setAttribute('role', 'alert');
    form.append(ta, tools, foot, err);
    ta.addEventListener('input', () => {
      draft.body = ta.value;
      ta.classList.remove('invalid');
      err.textContent = '';
    });
    ta.addEventListener('keydown', (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') { event.preventDefault(); form.requestSubmit(); }
    });
    cancel.addEventListener('click', () => {
      state.editingComment = null;
      renderDetail({ keepScroll: true, keepDraft: true });
    });
    form.addEventListener('submit', (event) => handleCommentEditSubmit(event, comment));
    return form;
  }

  function openCommentEdit(comment) {
    if (!ensureActiveSession()) return;
    if (!state.session) { requireLogin(() => openCommentEdit(comment)); return; }
    if (!comment || comment.deleted_at || comment.masked || !canEditComment(comment)) return;
    state.replyTarget = null;
    state.replyDraft = { images: [], isPrivate: false };
    state.editingComment = {
      id: comment.id,
      body: comment.body,
      images: commentImagesOf(comment).map((im) => Object.assign({}, im)),
      isPrivate: Boolean(comment.is_private)
    };
    renderDetail({ keepScroll: true, keepDraft: true });
    setTimeout(() => {
      const ta = document.getElementById('commentEditBody');
      if (ta) { try { ta.focus({ preventScroll: false }); } catch (e) { ta.focus(); } }
    }, 30);
  }

  async function handleCommentEditSubmit(event, comment) {
    event.preventDefault();
    if (!ensureActiveSession()) return;
    const draft = state.editingComment;
    if (!draft || state.commentEditBusy || !state.detail) return;
    const form = event.currentTarget;
    const ta = form.querySelector('#commentEditBody');
    const errEl = form.querySelector('.comment-edit-error');
    const submitBtn = form.querySelector('.comment-edit-submit');
    const body = String((ta && ta.value) || '').trim();
    errEl.textContent = '';
    ta.classList.remove('invalid');
    if (!body) {
      errEl.textContent = '댓글 내용을 입력해 주세요.';
      ta.classList.add('invalid');
      ta.focus();
      return;
    }
    draft.body = ta.value;
    state.commentEditBusy = true;
    submitBtn.disabled = true;
    submitBtn.textContent = '저장 중';
    try {
      const res = await api.updateComment(comment.id, { body, images: draft.images, is_private: Boolean(draft.isPrivate) });
      if (!res || !res.ok) {
        const reason = (res && res.reason) || 'unknown';
        const msg = commentErrorText(reason, state.detail && state.detail.post);
        if (msg) errEl.textContent = msg;
        else if (reason === 'forbidden') errEl.textContent = '본인 댓글만 수정할 수 있어요.';
        else if (reason === 'deleted') errEl.textContent = '삭제된 댓글은 수정할 수 없어요.';
        else errEl.textContent = '댓글을 수정하지 못했어요. 잠시 후 다시 시도해 주세요.';
        state.commentEditBusy = false;
        submitBtn.disabled = false;
        submitBtn.textContent = '저장';
        return;
      }
      const saved = res.comment || {};
      const target = state.detail ? state.detail.comments.find((c) => Number(c.id) === Number(comment.id)) : null;
      if (target) {
        target.body = saved.body != null ? saved.body : body;
        target.images = Array.isArray(saved.images) ? saved.images : draft.images;
        target.is_private = saved.is_private != null ? Boolean(saved.is_private) : Boolean(draft.isPrivate);
        target.updated_at = saved.updated_at || new Date().toISOString();
      }
      state.editingComment = null;
      state.commentEditBusy = false;
      renderDetail({ keepScroll: true, keepDraft: true });
      toast('댓글을 수정했어요');
    } catch (err) {
      console.error('[사장님 톡] 댓글 수정 실패', err);
      state.commentEditBusy = false;
      submitBtn.disabled = false;
      submitBtn.textContent = '저장';
      errEl.textContent = '댓글을 수정하지 못했어요. 잠시 후 다시 시도해 주세요.';
    }
  }

  /* ----- v2.20.0 👍 댓글 좋아요 토글 ----- */
  async function toggleCommentLike(comment) {
    if (!ensureActiveSession()) return;
    if (!state.session) { requireLogin(() => toggleCommentLike(comment)); return; }
    if (!comment || comment.deleted_at) return;
    if (state.commentLiking.has(comment.id)) return;
    if (typeof api.toggleCommentLike !== 'function') return;
    state.commentLiking.add(comment.id);
    try {
      const res = await api.toggleCommentLike(comment.id);
      if (!res || !res.ok) {
        const reason = res && res.reason;
        if (reason === 'invalid_token') toast('로그인이 만료됐어요. 다시 로그인해 주세요.', 'error');
        else if (reason === 'db_setup') toast('댓글 좋아요 저장소가 아직 없어요. 잠시 후 다시 시도해 주세요.', 'error');
        else toast('좋아요를 저장하지 못했어요. 잠시 후 다시 시도해 주세요.', 'error');
        return;
      }
      comment.liked = Boolean(res.liked);
      comment.likeCount = Number(res.count) || 0;
      document.querySelectorAll(`.comment-like[data-comment-like="${comment.id}"]`).forEach((btn) => {
        btn.classList.toggle('liked', comment.liked);
        btn.setAttribute('aria-pressed', String(comment.liked));
        btn.title = comment.liked ? '좋아요 취소' : '좋아요';
        const cnt = btn.querySelector('.comment-like-count');
        if (cnt) cnt.textContent = String(comment.likeCount);
      });
    } catch (err) {
      console.error('[사장님 톡] 댓글 좋아요 실패', err);
      toast('좋아요를 저장하지 못했어요. 잠시 후 다시 시도해 주세요.', 'error');
    } finally {
      state.commentLiking.delete(comment.id);
    }
  }

  /* ----- v2.22.0 😊 글 이모지 리액션 (👏 🔥 😂 👍 · 계정당 1개 · 다시 누르면 취소) ----- */
  function buildReactionBar(post) {
    const reactions = normalizeReactions(post && post.reactions);
    const bar = div('reaction-bar');
    bar.id = 'reactionBar';
    bar.setAttribute('role', 'group');
    bar.setAttribute('aria-label', '이모지 리액션');
    REACTION_EMOJIS.forEach((emoji) => {
      const st = reactions[emoji];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'reaction-btn' + (st.active ? ' active' : '');
      btn.dataset.reactionEmoji = emoji;
      btn.dataset.reactionPost = String(post.id);
      btn.setAttribute('aria-pressed', String(Boolean(st.active)));
      btn.setAttribute('aria-label', `${emoji} 리액션${st.active ? ' 취소' : ''} (${st.count}명)`);
      btn.title = st.active ? '리액션 취소' : `${emoji} 리액션`;
      btn.append(span('reaction-ic', emoji), span('reaction-count', String(st.count)));
      btn.addEventListener('click', () => togglePostReaction(post, emoji));
      bar.append(btn);
    });
    return bar;
  }

  function updateReactionBarDom(post) {
    const reactions = normalizeReactions(post && post.reactions);
    document.querySelectorAll(`.reaction-btn[data-reaction-post="${post.id}"]`).forEach((btn) => {
      const emoji = btn.dataset.reactionEmoji;
      const st = reactions[emoji] || { count: 0, active: false };
      btn.classList.toggle('active', Boolean(st.active));
      btn.setAttribute('aria-pressed', String(Boolean(st.active)));
      btn.setAttribute('aria-label', `${emoji} 리액션${st.active ? ' 취소' : ''} (${st.count}명)`);
      btn.title = st.active ? '리액션 취소' : `${emoji} 리액션`;
      const cnt = btn.querySelector('.reaction-count');
      if (cnt) cnt.textContent = String(st.count);
    });
  }

  async function togglePostReaction(post, emoji) {
    if (!ensureActiveSession()) return;
    if (!state.session) { requireLogin(() => togglePostReaction(post, emoji)); return; }
    if (!post || !REACTION_EMOJIS.includes(emoji)) return;
    if (typeof api.togglePostReaction !== 'function') return;
    const key = `${post.id}:${emoji}`;
    if (state.reacting.has(key)) return;
    state.reacting.add(key);
    try {
      const res = await api.togglePostReaction(post.id, emoji);
      if (!res || !res.ok) {
        const reason = res && res.reason;
        if (reason === 'invalid_token') toast('로그인이 만료됐어요. 다시 로그인해 주세요.', 'error');
        else if (reason === 'db_setup') toast('이모지 리액션 저장소가 아직 없어요. 잠시 후 다시 시도해 주세요.', 'error');
        else if (reason === 'not_found') toast('이 글에는 리액션을 남길 수 없어요.', 'error');
        else toast('리액션을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.', 'error');
        return;
      }
      const prev = normalizeReactions(post.reactions);
      const next = emptyReactions();
      const counts = (res && res.counts && typeof res.counts === 'object') ? res.counts : null;
      REACTION_EMOJIS.forEach((e) => {
        const cnt = counts ? (Number(counts[e]) || 0) : (e === emoji ? Number(res.count) || 0 : prev[e].count);
        next[e] = { count: cnt, active: e === emoji ? Boolean(res.active) : Boolean(prev[e].active) };
      });
      post.reactions = next;
      if (state.detail && state.detail.post && Number(state.detail.post.id) === Number(post.id)) state.detail.post.reactions = next;
      const listPost = state.posts.find((pp) => Number(pp.id) === Number(post.id));
      if (listPost) listPost.reactions = next;
      updateReactionBarDom(post);
    } catch (err) {
      console.error('[사장님 톡] 이모지 리액션 실패', err);
      toast('리액션을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.', 'error');
    } finally {
      state.reacting.delete(key);
    }
  }

  /* ----- v2.20.0 💬 답글 등록 ----- */
  async function handleReplySubmit(event, parentId) {
    event.preventDefault();
    if (!ensureActiveSession()) return;
    if (state.commenting || !state.detail || !state.session) return;
    const post = state.detail.post;
    const form = event.currentTarget;
    const bodyEl = form.querySelector('#replyBody');
    const errEl = form.querySelector('.comment-error');
    const submitBtn = form.querySelector('.comment-reply-submit');
    const body = bodyEl.value.trim();
    errEl.textContent = '';
    bodyEl.classList.remove('invalid');
    if (!body) {
      errEl.textContent = '답글 내용을 입력해 주세요.';
      bodyEl.classList.add('invalid');
      bodyEl.focus();
      return;
    }
    state.commenting = true;
    submitBtn.disabled = true;
    submitBtn.textContent = '등록 중';
    try {
      const rDraft = state.replyDraft || { images: [], isPrivate: false };
      const created = await api.createComment({
        post_id: post.id,
        body,
        parent_id: parentId,
        images: rDraft.images || [],
        is_private: Boolean(rDraft.isPrivate),
        nickname: state.session.nickname,
        author_id: state.session.userId
      });
      state.detail.comments.push(Object.assign({ parent_id: parentId, deleted_at: null, images: [], is_private: false, updated_at: null, masked: false, likeCount: 0, liked: false }, created));
      post.commentCount = state.detail.comments.length;
      state.replyTarget = null;
      state.replyDraft = { images: [], isPrivate: false };
      state.commenting = false;
      syncPostInState(post);
      renderDetail({ keepScroll: true });
      syncPostDom(post);
      toast('답글을 등록했어요');
      notifyPushForComment(created && created.id);
      refreshPosts({ silent: true });
    } catch (err) {
      console.error('[사장님 톡] 답글 등록 실패', err);
      state.commenting = false;
      submitBtn.disabled = false;
      submitBtn.textContent = '답글 등록';
      const reason = err && err.reason;
      const msg = commentErrorText(reason, post);
      if (reason === 'invalid_body') errEl.textContent = '답글 내용을 입력해 주세요.';
      else if (msg) errEl.textContent = msg;
      else errEl.textContent = '답글을 등록하지 못했어요. 잠시 후 다시 시도해 주세요.';
    }
  }

  /* ----- v2.20.0 🗂️ 수정 이력 (상세 · 작성자·관리자만) ----- */
  function formatEditDate(value) {
    const d = value ? new Date(value) : null;
    if (!d || isNaN(d.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}. ${pad(d.getMonth() + 1)}. ${pad(d.getDate())}. ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
  function renderPostEditHistoryButton() {
    const wrap = document.querySelector('#detailContent .post-full .post-actions');
    if (!wrap) return;
    const oldBtn = wrap.querySelector('.edit-history-btn');
    if (oldBtn) oldBtn.remove();
    const oldPanel = document.getElementById('postEditsPanel');
    if (oldPanel) oldPanel.remove();
    const d = state.detail;
    if (!d || !Array.isArray(d.edits) || !d.edits.length) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-quiet btn-sm edit-history-btn';
    btn.id = 'postEditsBtn';
    btn.setAttribute('aria-expanded', String(Boolean(state.editHistoryOpen)));
    btn.textContent = `🗂️ 수정 이력 ${d.edits.length}`;
    const panel = div('post-edits-panel');
    panel.id = 'postEditsPanel';
    panel.hidden = !state.editHistoryOpen;
    const h = document.createElement('strong');
    h.className = 'post-edits-title';
    h.textContent = `🗂️ 수정 이력 ${d.edits.length}건 — 수정 전 제목·본문`;
    panel.append(h);
    d.edits.forEach((e) => {
      const item = div('post-edit-item');
      const head = div('post-edit-head');
      head.append(span('post-edit-time', formatEditDate(e.created_at)));
      head.append(span('post-edit-by', `${e.edited_by_nickname || e.edited_by || '작성자'} 님이 수정`));
      const t = div('post-edit-title', e.title || '(제목 없음)');
      const flat = String(e.body || '').replace(/\s+/g, ' ').trim();
      const b = div('post-edit-body', flat.length > 160 ? `${flat.slice(0, 160)}…` : flat);
      item.append(head, t, b);
      panel.append(item);
    });
    btn.addEventListener('click', () => {
      state.editHistoryOpen = !state.editHistoryOpen;
      panel.hidden = !state.editHistoryOpen;
      btn.setAttribute('aria-expanded', String(state.editHistoryOpen));
    });
    wrap.append(btn);
    const article = wrap.closest('.post-full') || wrap.parentElement;
    article.insertBefore(panel, wrap.nextSibling);
  }
  async function loadPostEdits(postId) {
    if (!state.session || typeof api.listPostEdits !== 'function') return;
    try {
      const res = await api.listPostEdits(postId, state.session);
      if (!res || !res.ok) return;
      if (!state.detail || Number(state.detail.post.id) !== Number(postId)) return;
      state.detail.edits = Array.isArray(res.edits) ? res.edits : [];
      renderPostEditHistoryButton();
    } catch (err) {
      console.warn('[사장님 톡] 수정 이력을 불러오지 못했어요', err);
    }
  }

  /* ===================== v2.14.6 이전 글 · 다음 글 (제목 표시) =====================
     지금 보고 있던 목록(filteredPosts: 게시판/묶음 필터 · 검색어 · 공지 고정 · 최신순)을 그대로
     기준으로 바로 위 글(이전 글)과 바로 아래 글(다음 글)을 찾습니다. 목록 범위 밖의 글
     (주소로 바로 연 경우)은 현재 등급이 볼 수 있는 전체 글 기준으로 찾습니다.
     휴지통으로 삭제된 글이나 볼 수 없는 글은 state.posts에 없으므로 절대 노출되지 않습니다. */
  function detailNavNeighbors(post) {
    const empty = { prev: null, next: null };
    if (!post) return empty;
    const role = currentRole();
    if (role === 'guest') return empty;
    let list = filteredPosts();
    let idx = list.findIndex((p) => p.id === post.id);
    if (idx === -1) {
      list = state.posts
        .filter((p) => canViewPost(p, role))
        .slice()
        .sort((a, b) => Number(isNoticePost(b)) - Number(isNoticePost(a)));
      idx = list.findIndex((p) => p.id === post.id);
    }
    if (idx === -1) return empty;
    return { prev: list[idx - 1] || null, next: list[idx + 1] || null };
  }

  function buildPostNavRow(dir, target) {
    const isPrev = dir === 'prev';
    const dirLabel = isPrev ? '이전 글' : '다음 글';
    const row = document.createElement(target ? 'button' : 'div');
    if (target) row.type = 'button';
    row.className = `post-nav-row post-nav-${dir}` + (target ? '' : ' is-empty');
    row.dataset.navDir = dir;

    const main = span('post-nav-main');
    const head = span('post-nav-head');
    const label = span('post-nav-label');
    const arrow = span('post-nav-dir', isPrev ? '▲' : '▼');
    arrow.setAttribute('aria-hidden', 'true');
    label.append(arrow, document.createTextNode(' ' + dirLabel));
    head.append(label);

    let fullTitle = isPrev ? '이전 글이 없어요' : '다음 글이 없어요';
    if (target) {
      row.dataset.navPostId = String(target.id);
      fullTitle = noticeInfoOf(target).title;
      const meta = [target.nickname, formatRelative(target.created_at)].filter(Boolean).join(' · ');
      if (meta) head.append(span('post-nav-meta', meta));
    }
    const title = span('post-nav-title', fullTitle);
    title.title = fullTitle;
    main.append(head, title);

    const chev = span('post-nav-arrow', isPrev ? '‹' : '›');
    chev.setAttribute('aria-hidden', 'true');
    row.append(main, chev);

    if (target) {
      row.setAttribute('aria-label', `${dirLabel}: ${fullTitle}`);
      row.addEventListener('click', () => {
        navigateToPost(target.id);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
      });
    } else {
      row.setAttribute('aria-disabled', 'true');
    }
    return row;
  }

  function buildPostNav(post) {
    const nav = document.createElement('nav');
    nav.className = 'post-nav-card';
    nav.setAttribute('aria-label', '이전 글 · 다음 글 · 목록 보기');
    const near = detailNavNeighbors(post);
    nav.append(buildPostNavRow('prev', near.prev), buildPostNavRow('next', near.next));
    // v2.15.0 한 손으로도 쉽게 누르는 '목록 보기' — 방금 본 글로 바로 이동
    const listBtn = document.createElement('button');
    listBtn.type = 'button';
    listBtn.className = 'post-nav-list-btn';
    listBtn.dataset.navList = '1';
    listBtn.setAttribute('aria-label', '목록 보기 — 방금 본 글로 돌아가기');
    const ic = span('post-nav-list-ic', '☰');
    ic.setAttribute('aria-hidden', 'true');
    listBtn.append(ic, span('post-nav-list-text', '목록 보기'));
    listBtn.addEventListener('click', () => returnToList());
    nav.append(listBtn);
    return nav;
  }

  /* ===================== v2.15.0 글 상세: 링크 카드 · 이미지 라이트박스 ===================== */
  function buildDetailLinkCard(post) {
    const url = sanitizeLinkUrl(post && post.link_url);
    if (!url) return null;
    const card = div('detail-link-card');
    const info = div('detail-link-info');
    info.append(span('detail-link-host', `🔗 ${linkHostOf(url) || '링크'}`));
    info.append(span('detail-link-label', linkDisplayLabel(post)));
    const a = document.createElement('a');
    a.className = 'btn btn-primary detail-link-go';
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = '바로가기 ↗';
    a.setAttribute('aria-label', `${linkDisplayLabel(post)} 새 탭에서 열기`);
    card.append(info, a);
    return card;
  }

  function buildDetailImages(post, images) {
    const title = noticeInfoOf(post).title || '글';
    const wrap = div('detail-images' + (images.length === 1 ? ' detail-images--one' : ''));
    images.forEach((im, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'detail-image-btn';
      btn.setAttribute('aria-label', `${title} 이미지 ${idx + 1} 크게 보기 (${idx + 1}/${images.length})`);
      const img = document.createElement('img');
      img.src = im.dataUrl;
      img.alt = `${title} 이미지 ${idx + 1}`;
      img.loading = idx < 2 ? 'eager' : 'lazy';
      img.decoding = 'async';
      btn.append(img);
      btn.addEventListener('click', () => openLightbox(images, idx, title));
      wrap.append(btn);
    });
    return wrap;
  }

  function renderLightbox() {
    const lb = state.lightbox;
    const img = $('lightboxImg');
    if (!lb || !img) return;
    const cur = lb.images[lb.index] || {};
    img.src = cur.dataUrl || '';
    img.alt = `${lb.title || '이미지'} ${lb.index + 1}`;
    const count = $('lightboxCount');
    if (count) count.textContent = `${lb.index + 1} / ${lb.images.length}`;
    const cap = $('lightboxCaption');
    if (cap) cap.textContent = lb.title || '';
    const multi = lb.images.length > 1;
    const prev = $('lightboxPrev');
    const next = $('lightboxNext');
    if (prev) prev.hidden = !multi;
    if (next) next.hidden = !multi;
  }

  function openLightbox(images, index, title) {
    const list = (Array.isArray(images) ? images : []).filter((im) => im && typeof im.dataUrl === 'string' && /^data:image\//i.test(im.dataUrl));
    if (!list.length) return;
    state.lightbox = {
      images: list,
      index: Math.max(0, Math.min(list.length - 1, Number(index) || 0)),
      title: title || ''
    };
    renderLightbox();
    const overlay = $('lightboxOverlay');
    if (overlay) {
      overlay.hidden = false;
      document.body.classList.add('lightbox-open');
      const closeBtn = $('lightboxClose');
      if (closeBtn) closeBtn.focus({ preventScroll: true });
    }
  }

  function closeLightbox() {
    state.lightbox = null;
    const overlay = $('lightboxOverlay');
    if (overlay) overlay.hidden = true;
    document.body.classList.remove('lightbox-open');
  }

  function stepLightbox(dir) {
    const lb = state.lightbox;
    if (!lb || lb.images.length < 2) return;
    lb.index = (lb.index + dir + lb.images.length) % lb.images.length;
    renderLightbox();
  }

  /* ----- 채팅 게시판 한줄 전송 ----- */
  async function handleChatSend(event) {
    if (event) event.preventDefault();
    if (!ensureActiveSession()) return;
    if (state.chatSending || !state.session) return;
    const input = $('chatComposerInput');
    const errEl = $('chatComposerError');
    const body = String((input && input.value) || '').trim();
    if (errEl) errEl.textContent = '';
    if (!body) {
      if (errEl) errEl.textContent = '메시지를 입력해 주세요.';
      if (input) input.focus();
      return;
    }
    if (body.length < 2) {
      if (errEl) errEl.textContent = '두 글자 이상 입력해 주세요.';
      return;
    }
    state.chatSending = true;
    const btn = $('chatComposerSend');
    if (btn) { btn.disabled = true; btn.textContent = '보내는 중'; }
    try {
      const created = await api.createPost({
        category: state.category,
        title: '',
        body,
        nickname: state.session.nickname,
        author_id: state.session.userId,
        images: [],
        read_role: null,
        comment_role: null,
        link_url: null,
        link_label: null,
        file: null
      });
      state.posts = [created, ...state.posts.filter((p) => p.id !== created.id)];
      if (input) input.value = '';
      renderFeed({ animate: false });
      toast('메시지를 보냈어요');
      refreshPosts({ silent: true });
    } catch (err) {
      console.error('[사장님 톡] 채팅 전송 실패', err);
      if (errEl) errEl.textContent = postErrorText((err && err.reason) || 'unknown');
    } finally {
      state.chatSending = false;
      if (btn) { btn.disabled = false; btn.textContent = '보내기'; }
    }
  }

  function renderDetail(options) {
    const opts = options || {};
    const d = state.detail;
    if (!d) return;
    const wrap = $('detailContent');

    const prevScroll = window.scrollY;
    const oldBody = document.getElementById('commentBody');
    const draft = oldBody && opts.keepDraft ? { body: oldBody.value } : null;

    wrap.textContent = '';
    const post = d.post;
    const comments = d.comments;

    /* ----- 글 본문 ----- */
    const article = document.createElement('article');
    article.className = 'post-full';

    const top = div('card-top');
    const topLeft = div('card-top-left');
    topLeft.append(catBadge(post.category));
    const detailPrivateBadge = buildPrivateBadge(post);
    if (detailPrivateBadge) topLeft.append(detailPrivateBadge);
    const detailPermBadges = buildPermBadges(post, 'perm-badges--detail');
    if (detailPermBadges) topLeft.append(detailPermBadges);
    top.append(topLeft, timeEl(post.created_at));

    const title = document.createElement('h1');
    title.className = 'post-title';
    title.textContent = noticeInfoOf(post).title;

    const meta = div('post-meta');
    // v2.17.0 작성자 닉네임 클릭 → 그 작성자 글만 모아보기
    meta.append(buildAuthorButton(post, 'post-author-btn', 28));
    const viewMeta = span('post-view');
    const vIc = span('post-view-ic', '👁');
    vIc.setAttribute('aria-hidden', 'true');
    const vNum = span('view-num', String(Number(post.viewCount) || 0));
    vNum.dataset.viewPost = String(post.id);
    viewMeta.append(vIc, document.createTextNode(' 조회 '), vNum);
    meta.append(viewMeta);

    // 레시피 글이면 다크 재료·그램수 표 + 배수 환산 화면으로 보여 줍니다
    const parsedRecipe = parseRecipe(post.body);
    article.append(top, title, meta);
    // v2.15.0: 링크 카드 + 이미지 갤러리(클릭 시 라이트박스)
    const linkCard = buildDetailLinkCard(post);
    if (linkCard) article.append(linkCard);
    const detailImages = postImagesOf(post);
    if (detailImages.length) article.append(buildDetailImages(post, detailImages));
    if (parsedRecipe) article.append(buildRecipeView(post, parsedRecipe.recipe));
    else article.append(div('post-body', post.body));

    if (post.file) article.append(buildAttachmentCard(post.file));

    const actions = div('post-actions');
    actions.append(buildLikeButton(post));
    // v2.22.0 😊 글 이모지 리액션 (👏 🔥 😂 👍)
    actions.append(buildReactionBar(post));
    const info = span('detail-comment-info', `댓글 ${post.commentCount}개`);
    info.id = 'detailCommentInfo';
    actions.append(info);
    article.append(actions);

    /* ----- 댓글 ----- */
    const section = document.createElement('section');
    section.className = 'comments';
    section.setAttribute('aria-label', '댓글');

    const heading = document.createElement('h2');
    heading.className = 'comments-title';
    heading.append(document.createTextNode('댓글 '));
    const total = span('comment-total', String(comments.length));
    total.id = 'commentTotal';
    heading.append(total);
    section.append(heading);

    const list = div('comment-list');
    if (!comments.length) {
      list.append(div('comment-empty', '아직 댓글이 없어요. 첫 댓글을 남겨보세요.'));
    } else {
      // v2.20.0 💬 대댓글(답글) — 최상위 댓글 아래에 한 단계 들여쓴 답글 목록
      const byId = new Map(comments.map((c) => [Number(c.id), c]));
      const kidsOf = new Map();
      comments.forEach((c) => {
        if (c.parent_id && byId.has(Number(c.parent_id))) {
          const pid = Number(c.parent_id);
          if (!kidsOf.has(pid)) kidsOf.set(pid, []);
          kidsOf.get(pid).push(c);
        }
      });
      const roots = comments.filter((c) => !c.parent_id || !byId.has(Number(c.parent_id)));
      roots.forEach((c) => {
        list.append(buildCommentNode(c));
        (kidsOf.get(Number(c.id)) || []).forEach((r) => list.append(buildCommentNode(r, { isReply: true })));
      });
    }
    section.append(list);

    if (state.session) {
      const lockText = commentForbiddenText(post);
      if (lockText) {
        const lock = div('comment-locked');
        const ic = span('comment-locked-ic', '🔒');
        ic.setAttribute('aria-hidden', 'true');
        lock.append(ic, span('comment-locked-text', lockText.replace(/^🔒\s*/, '')));
        section.append(lock);
      } else {
        section.append(buildCommentForm(draft));
      }
    } else {
      section.append(buildCommentLoginPrompt());
    }

    /* ----- 이전 글 · 다음 글 (본문 카드와 댓글 사이) ----- */
    const postNav = buildPostNav(post);

    wrap.append(article, postNav, section);

    $('deletePostBtn').hidden = !canDelete(post);
    $('editPostBtn').hidden = !canDelete(post);
    setCopyLinkVisible(true);
    renderPostEditHistoryButton();

    if (opts.keepScroll) window.scrollTo(0, prevScroll);
    if (opts.focusComment) {
      const ta = document.getElementById('commentBody');
      if (ta) ta.focus({ preventScroll: true });
    }
  }

  /* ===================== 댓글 등록 ===================== */
  async function handleCommentSubmit(event) {
    event.preventDefault();
    if (!ensureActiveSession()) return;
    if (state.commenting || !state.detail || !state.session) return;

    const post = state.detail.post;
    const form = event.currentTarget;
    const bodyEl = form.querySelector('#commentBody');
    const errEl = form.querySelector('#commentFormError');
    const submitBtn = form.querySelector('.comment-submit');
    const body = bodyEl.value.trim();

    errEl.textContent = '';
    bodyEl.classList.remove('invalid');
    if (!body) {
      errEl.textContent = '댓글 내용을 입력해 주세요.';
      bodyEl.classList.add('invalid');
      bodyEl.focus();
      return;
    }

    state.commenting = true;
    submitBtn.disabled = true;
    submitBtn.textContent = '등록 중';
    try {
      const cDraft = state.commentDraft || { images: [], isPrivate: false };
      const created = await api.createComment({
        post_id: post.id,
        body,
        parent_id: null,
        images: cDraft.images || [],
        is_private: Boolean(cDraft.isPrivate),
        nickname: state.session.nickname,
        author_id: state.session.userId
      });
      state.detail.comments.push(Object.assign({ parent_id: null, deleted_at: null, images: [], is_private: false, updated_at: null, masked: false, likeCount: 0, liked: false }, created));
      post.commentCount = state.detail.comments.length;
      syncPostInState(post);
      state.commenting = false;
      state.commentDraft = { images: [], isPrivate: false };
      renderDetail({ keepScroll: true, focusComment: true });
      syncPostDom(post);
      toast(cDraft.isPrivate ? '🔒 비밀 댓글을 등록했어요' : '댓글을 등록했어요');
      notifyPushForComment(created && created.id);
      refreshPosts({ silent: true });
    } catch (err) {
      console.error('[사장님 톡] 댓글 등록 실패', err);
      state.commenting = false;
      submitBtn.disabled = false;
      submitBtn.textContent = '등록';
      const reason = err && err.reason;
      const msg = commentErrorText(reason, post);
      if (reason === 'invalid_body') errEl.textContent = '댓글 내용을 입력해 주세요.';
      else if (msg) errEl.textContent = msg;
      else errEl.textContent = '댓글을 등록하지 못했어요. 잠시 후 다시 시도해 주세요.';
    }
  }

  /* ===================== 삭제 확인 / 삭제 ===================== */
  function openConfirm(opts) {
    $('confirmTitle').textContent = opts.title || '삭제할까요?';
    $('confirmDesc').textContent = opts.desc || '삭제한 내용은 되돌릴 수 없어요.';
    $('confirmOk').textContent = opts.okText || '삭제하기';
    $('confirmOk').disabled = false;
    state.confirmAction = opts.onOk || null;
    openOverlay($('confirmOverlay'));
    setTimeout(() => {
      if (!$('confirmOverlay').hidden) $('confirmOk').focus({ preventScroll: true });
    }, 140);
  }

  function closeConfirm() {
    closeOverlay($('confirmOverlay'));
    state.confirmAction = null;
  }

  async function runConfirmAction() {
    const action = state.confirmAction;
    if (typeof action !== 'function') return;
    const btn = $('confirmOk');
    btn.disabled = true;
    try {
      await action();
    } catch (err) {
      console.error('[사장님 톡] 삭제 실패', err);
      toast('삭제하지 못했어요. 잠시 후 다시 시도해 주세요.', 'error');
    } finally {
      btn.disabled = false;
      closeConfirm();
    }
  }

  function requestDeletePost() {
    if (!ensureActiveSession()) return;
    const d = state.detail;
    if (!d) return;
    if (!state.session) {
      requireLogin(() => requestDeletePost());
      return;
    }
    if (!canDelete(d.post)) {
      toast('작성자만 삭제할 수 있어요.', 'error');
      return;
    }
    const postId = d.post.id;
    openConfirm({
      title: '이 글을 삭제할까요?',
      desc: '삭제한 글은 휴지통으로 이동하며 7일 후 자동 영구 삭제됩니다. 그동안 최고 관리자가 복원할 수 있어요.',
      okText: '휴지통으로 이동',
      onOk: async () => {
        const res = await api.deletePost(postId, state.session);
        if (!res.ok) {
          if (res.reason === 'forbidden') toast('작성자만 삭제할 수 있어요.', 'error');
          else if (res.reason === 'not_found') toast('이미 삭제된 글이에요.', 'error');
          else toast('삭제하지 못했어요. 잠시 후 다시 시도해 주세요.', 'error');
          return;
        }
        state.posts = state.posts.filter((p) => p.id !== postId);
        state.detail = null;
        state.currentPostId = null;
        renderFeed();
        toast('글을 휴지통으로 이동했어요');
        goBackToFeed();
        refreshPosts({ silent: true });
        if (isOwnerUser()) loadTrash({ silent: true });
      }
    });
  }

  function requestDeleteComment(comment) {
    if (!ensureActiveSession()) return;
    if (!state.session) {
      requireLogin(() => requestDeleteComment(comment));
      return;
    }
    if (!canDelete(comment)) {
      toast('작성자만 삭제할 수 있어요.', 'error');
      return;
    }
    openConfirm({
      title: '댓글을 삭제할까요?',
      desc: '삭제한 댓글은 되돌릴 수 없어요.',
      okText: '댓글 삭제',
      onOk: async () => {
        const res = await api.deleteComment(comment.id, state.session);
        if (!res.ok) {
          if (res.reason === 'forbidden') toast('작성자만 삭제할 수 있어요.', 'error');
          else if (res.reason === 'not_found') toast('이미 삭제된 댓글이에요.', 'error');
          else toast('삭제하지 못했어요. 잠시 후 다시 시도해 주세요.', 'error');
          return;
        }
        if (state.editingComment && Number(state.editingComment.id) === Number(comment.id)) state.editingComment = null;
        if (state.replyTarget && Number(state.replyTarget.commentId) === Number(comment.id)) {
          state.replyTarget = null;
          state.replyDraft = { images: [], isPrivate: false };
        }
        if (state.detail) {
          const target = state.detail.comments.find((c) => c.id === comment.id);
          const hasKids = state.detail.comments.some((c) => Number(c.parent_id) === Number(comment.id));
          if (target && hasKids) {
            // v2.20.0 답글이 남아 있으면 자리만 남기고 '삭제된 댓글이에요' 표시
            target.body = '삭제된 댓글이에요';
            target.deleted_at = target.deleted_at || new Date().toISOString();
            target.likeCount = 0;
            target.liked = false;
          } else {
            state.detail.comments = state.detail.comments.filter((c) => c.id !== comment.id);
            // 남은 답글이 없어진 삭제 표시 부모 댓글은 함께 정리
            if (target && target.parent_id) {
              const parent = state.detail.comments.find((c) => c.id === target.parent_id);
              if (parent && parent.deleted_at && !state.detail.comments.some((c) => Number(c.parent_id) === Number(parent.id))) {
                state.detail.comments = state.detail.comments.filter((c) => c.id !== parent.id);
              }
            }
          }
          state.detail.post.commentCount = state.detail.comments.length;
          syncPostInState(state.detail.post);
          renderDetail({ keepScroll: true, keepDraft: true });
          syncPostDom(state.detail.post);
        }
        toast('댓글을 삭제했어요');
        refreshPosts({ silent: true });
      }
    });
  }

  /* ===================== 메모장 (헤더 왼쪽 주황 말풍선 아이콘) =====================
     · 로그인 계정별로 분리 저장 (Supabase public.memos · SECURITY DEFINER RPC 4개,
       미리보기 모드는 localStorage 'bossTalk.memos.v1' 에 같은 모델로 저장)
     · 최고 관리자 dldydtjq159 : 모든 회원 메모 열람 + 작성자 배지 + 전체 | 내 메모 필터
     · 작성자 본인 · 최고 관리자만 수정·삭제 가능 (서버 RPC도 동일하게 검증) */
  const MEMO_TITLE_MAX = 80;
  const MEMO_BODY_MAX = 5000;

  function memoRoleIsOwner() {
    return Boolean(state.session && isOwnerId(state.session.userId));
  }

  function memoSetStatus(text) {
    const el = $('memoStatus');
    if (!el) return;
    if (text) {
      el.textContent = text;
      el.hidden = false;
    } else {
      el.textContent = '';
      el.hidden = true;
    }
  }

  function memoResetForm() {
    state.memoEditingId = null;
    const form = $('memoForm');
    if (form) form.hidden = true;
    const ti = $('memoTitleInput');
    const bi = $('memoBodyInput');
    if (ti) { ti.value = ''; ti.classList.remove('invalid'); }
    if (bi) { bi.value = ''; bi.classList.remove('invalid'); }
    const err = $('memoError');
    if (err) err.textContent = '';
    const save = $('memoSaveBtn');
    if (save) save.disabled = false;
    const ft = $('memoFormTitle');
    if (ft) ft.textContent = '새 메모';
  }

  function renderMemoModalChrome() {
    const owner = memoRoleIsOwner();
    const filter = $('memoFilter');
    if (filter) filter.hidden = !owner;
    const sub = $('memoSub');
    if (sub) {
      sub.textContent = owner
        ? '최고 관리자 화면 — 모든 회원의 메모를 볼 수 있고, 메모마다 작성자 배지와 전체 | 내 메모 필터가 있어요.'
        : '로그인한 계정에만 저장되는 메모예요. 언제든 수정·삭제할 수 있어요.';
    }
    updateMemoFilterUI();
  }

  function updateMemoFilterUI() {
    const owner = memoRoleIsOwner();
    const f = owner && state.memoFilter === 'mine' ? 'mine' : 'all';
    [
      ['memoFilterAll', f === 'all'],
      ['memoFilterMine', f === 'mine']
    ].forEach(([id, on]) => {
      const btn = $(id);
      if (!btn) return;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
    });
  }

  function formatMemoDate(value) {
    const d = value ? new Date(value) : null;
    if (!d || isNaN(d.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
    const now = new Date();
    if (d.toDateString() === now.toDateString()) return `오늘 ${hm}`;
    return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())} ${hm}`;
  }

  function renderMemoList() {
    const listEl = $('memoList');
    const emptyEl = $('memoEmpty');
    const countEl = $('memoCount');
    if (!listEl) return;
    listEl.textContent = '';
    const owner = memoRoleIsOwner();
    const me = state.session ? normalizeUserId(state.session.userId) : '';
    const filter = owner && state.memoFilter === 'mine' ? 'mine' : 'all';
    const all = Array.isArray(state.memos) ? state.memos : [];
    const list = filter === 'mine' ? all.filter((m) => normalizeUserId(m.owner_id) === me) : all;
    if (countEl) countEl.textContent = list.length ? `${list.length}개` : '';
    updateMemoFilterUI();

    if (!list.length) {
      if (emptyEl) {
        emptyEl.hidden = false;
        emptyEl.textContent = filter === 'mine'
          ? '내가 쓴 메모가 없어요. + 새 메모를 눌러 적어보세요.'
          : '아직 메모가 없어요. + 새 메모를 눌러 첫 메모를 적어보세요.';
      }
      return;
    }
    if (emptyEl) emptyEl.hidden = true;

    list.forEach((memo) => {
      const li = document.createElement('li');
      li.className = 'memo-item';
      li.dataset.memoId = String(memo.id || '');

      const top = div('memo-item-top');
      const titleWrap = div('memo-item-title-wrap');
      const title = div('memo-item-title', memo.title ? String(memo.title) : '제목 없음');
      if (!memo.title) title.classList.add('is-untitled');
      titleWrap.append(title);
      if (owner) {
        const isMine = normalizeUserId(memo.owner_id) === me;
        const nick = String(memo.owner_nickname || '').trim();
        const label = isMine ? '내 메모' : `@${memo.owner_id}${nick && nick !== memo.owner_id ? ' ' + nick : ''}`;
        titleWrap.append(span('memo-author-badge' + (isMine ? ' is-mine' : ''), label));
      }
      top.append(titleWrap);
      top.append(span('memo-item-date', formatMemoDate(memo.updated_at || memo.created_at)));

      const body = div('memo-item-body', String(memo.body || ''));

      const actions = div('memo-item-actions');
      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'memo-item-btn memo-item-btn--edit';
      editBtn.dataset.memoAction = 'edit';
      editBtn.dataset.memoId = String(memo.id || '');
      editBtn.textContent = '수정';
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'memo-item-btn memo-item-btn--delete';
      delBtn.dataset.memoAction = 'delete';
      delBtn.dataset.memoId = String(memo.id || '');
      delBtn.textContent = '삭제';
      actions.append(editBtn, delBtn);

      li.append(top, body, actions);
      listEl.append(li);
    });
  }

  function openMemoModal() {
    if (!ensureActiveSession()) return;
    if (!state.session) {
      openAuth('login');
      toast('로그인 후 메모장을 이용할 수 있어요');
      return;
    }
    state.memoFilter = 'all';
    state.memos = [];
    memoResetForm();
    memoSetStatus('');
    renderMemoModalChrome();
    renderMemoList();
    openOverlay($('memoOverlay'));
    loadMemos();
  }

  async function loadMemos() {
    if (!state.session) return;
    memoSetStatus('메모를 불러오는 중…');
    try {
      const res = await api.listMemos(state.session);
      if (!res || !res.ok) {
        state.memos = [];
        const reason = res && res.reason;
        if (reason === 'db_setup') memoSetStatus('메모장 DB가 아직 준비되지 않았어요. (public.memos 마이그레이션 필요)');
        else if (reason === 'invalid_token') memoSetStatus('로그인 정보가 만료됐어요. 다시 로그인해 주세요.');
        else memoSetStatus('메모를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.');
        renderMemoList();
        return;
      }
      state.memos = Array.isArray(res.memos) ? res.memos : [];
      memoSetStatus('');
      renderMemoList();
    } catch (err) {
      console.warn('[사장님 톡] 메모를 불러오지 못했어요', err);
      state.memos = [];
      memoSetStatus('메모를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.');
      renderMemoList();
    }
  }

  function startMemoForm(memo) {
    if (!state.session) return;
    state.memoEditingId = memo ? String(memo.id) : null;
    const ft = $('memoFormTitle');
    if (ft) ft.textContent = memo ? '메모 수정' : '새 메모';
    const ti = $('memoTitleInput');
    const bi = $('memoBodyInput');
    if (ti) { ti.value = memo && memo.title ? String(memo.title) : ''; ti.classList.remove('invalid'); }
    if (bi) { bi.value = memo ? String(memo.body || '') : ''; bi.classList.remove('invalid'); }
    const err = $('memoError');
    if (err) err.textContent = '';
    const form = $('memoForm');
    if (form) {
      form.hidden = false;
      if (form.scrollIntoView) form.scrollIntoView({ block: 'nearest' });
    }
    const save = $('memoSaveBtn');
    if (save) save.disabled = false;
    setTimeout(() => {
      const target = memo ? bi : (ti || bi);
      if (target && !$('memoOverlay').hidden) target.focus({ preventScroll: true });
    }, 60);
  }

  function findMemoById(id) {
    return (state.memos || []).find((m) => String(m.id) === String(id)) || null;
  }

  async function handleMemoSubmit(event) {
    event.preventDefault();
    if (!state.session || state.memoBusy) return;
    const title = $('memoTitleInput').value.trim();
    const body = $('memoBodyInput').value;
    const errEl = $('memoError');
    errEl.textContent = '';
    if (charLength(title) > MEMO_TITLE_MAX) {
      errEl.textContent = `제목은 ${MEMO_TITLE_MAX}자까지 쓸 수 있어요.`;
      $('memoTitleInput').classList.add('invalid');
      $('memoTitleInput').focus();
      return;
    }
    if (!body.trim()) {
      errEl.textContent = '메모 내용을 입력해 주세요.';
      $('memoBodyInput').classList.add('invalid');
      $('memoBodyInput').focus();
      return;
    }
    if (charLength(body) > MEMO_BODY_MAX) {
      errEl.textContent = `본문은 ${MEMO_BODY_MAX}자까지 쓸 수 있어요.`;
      return;
    }
    state.memoBusy = true;
    const btn = $('memoSaveBtn');
    if (btn) btn.disabled = true;
    try {
      const editingId = state.memoEditingId;
      const res = editingId
        ? await api.updateMemo(state.session, editingId, title, body)
        : await api.createMemo(state.session, title, body);
      if (!res || !res.ok) {
        const reason = res && res.reason;
        if (reason === 'invalid_title') errEl.textContent = `제목은 ${MEMO_TITLE_MAX}자까지 쓸 수 있어요.`;
        else if (reason === 'invalid_body') errEl.textContent = '메모 내용을 1~5000자로 입력해 주세요.';
        else if (reason === 'forbidden') errEl.textContent = '작성자 본인 또는 최고 관리자만 수정할 수 있어요.';
        else if (reason === 'not_found') errEl.textContent = '이미 삭제된 메모예요.';
        else if (reason === 'invalid_token') errEl.textContent = '로그인 정보가 만료됐어요. 다시 로그인해 주세요.';
        else if (reason === 'db_setup') errEl.textContent = '메모장 DB가 아직 준비되지 않았어요.';
        else errEl.textContent = '메모를 저장하지 못했어요. 잠시 후 다시 시도해 주세요.';
        return;
      }
      memoResetForm();
      toast(editingId ? '메모를 수정했어요' : '메모를 저장했어요');
      await loadMemos();
    } catch (err) {
      console.warn('[사장님 톡] 메모 저장 실패', err);
      errEl.textContent = '메모를 저장하지 못했어요. 잠시 후 다시 시도해 주세요.';
    } finally {
      state.memoBusy = false;
      if (btn) btn.disabled = false;
    }
  }

  function requestDeleteMemo(memo) {
    if (!state.session || !memo) return;
    const isOwn = normalizeUserId(memo.owner_id) === normalizeUserId(state.session.userId);
    const owner = memoRoleIsOwner();
    const memoId = String(memo.id);
    openConfirm({
      title: '메모를 삭제할까요?',
      desc: owner && !isOwn
        ? `@${memo.owner_id} ${memo.owner_nickname || ''}님이 쓴 메모예요. 삭제하면 되돌릴 수 없어요.`
        : '삭제한 메모는 되돌릴 수 없어요.',
      okText: '메모 삭제',
      onOk: async () => {
        const res = await api.deleteMemo(state.session, memoId);
        if (!res || !res.ok) {
          if (res && res.reason === 'forbidden') toast('작성자 본인 또는 최고 관리자만 삭제할 수 있어요.', 'error');
          else if (res && res.reason === 'not_found') toast('이미 삭제된 메모예요.', 'error');
          else toast('메모를 삭제하지 못했어요. 잠시 후 다시 시도해 주세요.', 'error');
          return;
        }
        if (state.memoEditingId === memoId) memoResetForm();
        toast('메모를 삭제했어요');
        await loadMemos();
      }
    });
  }

  /* ===================== 역북동 경쟁 매장 순위 팝업 (관리자 전용) =====================
     · competitor-ranking.json : 네이버 플레이스 공개 방문자 리뷰수 + 배민 연동 메뉴·가격
       (배민·쿠팡 실제 24시간 주문 건수는 비공개라 추정하지 않았습니다)
     · 관리자 로그인 시 자동으로 한 번 뜨고, '24시간 동안 보지 않기'를 누르면
       localStorage 'boss_talk_comp_hide_until' 에 시각을 저장해 그동안 자동으로 띄우지 않습니다.
     · '경쟁 매장 순위 다시 보기' 버튼은 숨김 상태에서도 바로 엽니다. */
  const COMP_HIDE_KEY = 'boss_talk_comp_hide_until';
  const COMP_CATEGORIES = ['김치찜', '찜닭', '분식', '치킨'];
  const COMP_HIDE_MS = 24 * 60 * 60 * 1000;
  let compAutoTimer = null;

  function compHiddenUntil() {
    try { return Number(localStorage.getItem(COMP_HIDE_KEY)) || 0; } catch (e) { return 0; }
  }

  function compIsHiddenNow() {
    return Date.now() < compHiddenUntil();
  }

  function loadCompetitorData() {
    if (state.compData) return Promise.resolve(state.compData);
    if (state.compLoading) return state.compLoading;
    state.compLoading = fetch('competitor-ranking.json', { cache: 'no-cache' })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data) => {
        state.compData = data || null;
        state.compLoading = null;
        return state.compData;
      })
      .catch((err) => {
        state.compLoading = null;
        throw err;
      });
    return state.compLoading;
  }

  function compDistanceText(m) {
    const n = Number(m) || 0;
    if (n <= 0) return '';
    return n < 1000 ? `${n}m` : `${(n / 1000).toFixed(1)}km`;
  }

  function renderCompetitorBody() {
    const bodyEl = $('compBody');
    if (!bodyEl) return;
    bodyEl.textContent = '';
    const data = state.compData;
    const cats = (data && data.categories) || {};
    const cat = COMP_CATEGORIES.includes(state.compCategory) ? state.compCategory : '김치찜';
    const rows = Array.isArray(cats[cat]) ? cats[cat] : [];

    const tabs = $('compTabs');
    if (tabs) {
      Array.from(tabs.querySelectorAll('.comp-tab')).forEach((btn) => {
        const on = btn.dataset.compCat === cat;
        btn.classList.toggle('is-active', on);
        btn.setAttribute('aria-selected', on ? 'true' : 'false');
      });
    }
    const meta = $('compMeta');
    if (meta) {
      meta.textContent = data && data.updated_at
        ? `공개 데이터 기준 ${data.updated_at} · ${data.area || '용인시 처인구 역북동'}`
        : '';
    }

    if (!rows.length) {
      bodyEl.append(div('comp-empty', '이 업종의 경쟁 매장 정보가 없어요.'));
      return;
    }

    const ul = document.createElement('ul');
    ul.className = 'comp-list';
    rows.forEach((store, idx) => {
      const li = document.createElement('li');
      li.className = 'comp-row' + (store.is_mine ? ' is-mine' : '');

      const rankNum = Number(store.rank) || (idx + 1);
      const rank = span('comp-rank' + (rankNum <= 3 ? ' comp-rank--top' : ''), String(rankNum));
      const main = div('comp-main');

      const nameRow = div('comp-name-row');
      nameRow.append(div('comp-name', String(store.store_name || '')));
      if (store.is_mine) nameRow.append(span('comp-my-badge', '내 매장'));
      if (store.platform) nameRow.append(span('comp-platform-badge', String(store.platform)));
      main.append(nameRow);

      const metaParts = [];
      const dist = compDistanceText(store.distance_m);
      if (dist) metaParts.push(dist);
      if (store.review_count != null) metaParts.push(`리뷰 ${Number(store.review_count).toLocaleString('ko-KR')}`);
      if (store.rating != null) metaParts.push(`★ ${Number(store.rating).toFixed(2)}`);
      main.append(div('comp-meta-row', metaParts.join(' · ')));

      const menus = Array.isArray(store.popular_menus) ? store.popular_menus.filter((m) => m && m.name) : [];
      const menuRow = div('comp-menus');
      if (menus.length) {
        const reps = menus.filter((m) => m.representative);
        const pick = (reps.length ? reps : menus).slice(0, 3);
        pick.forEach((m) => {
          const item = span('comp-menu-item');
          item.append(span('comp-menu-name', String(m.name)));
          if (m.price != null) item.append(span('comp-menu-price', ` ${Number(m.price).toLocaleString('ko-KR')}원`));
          menuRow.append(item);
        });
      } else if (store.menu_note) {
        menuRow.textContent = String(store.menu_note);
      } else {
        menuRow.textContent = '메뉴 미공개';
        menuRow.classList.add('is-muted');
      }
      main.append(menuRow);

      li.append(rank, main);
      ul.append(li);
    });
    bodyEl.append(ul);
  }

  async function openCompetitorPopup(opts) {
    const o = opts || {};
    if (currentRole() !== 'admin') {
      if (o.manual) toast('경쟁 매장 순위는 관리자만 볼 수 있어요.', 'error');
      return;
    }
    if (!o.manual && compIsHiddenNow()) return;
    state.compCategory = COMP_CATEGORIES.includes(state.compCategory) ? state.compCategory : '김치찜';
    openOverlay($('compOverlay'));
    const bodyEl = $('compBody');
    if (!state.compData && bodyEl) {
      bodyEl.textContent = '';
      bodyEl.append(div('comp-empty', '경쟁 매장 순위를 불러오는 중…'));
      const meta = $('compMeta');
      if (meta) meta.textContent = '';
    } else {
      renderCompetitorBody();
    }
    try {
      await loadCompetitorData();
    } catch (err) {
      console.warn('[사장님 톡] 경쟁 매장 순위를 불러오지 못했어요', err);
      if (bodyEl) {
        bodyEl.textContent = '';
        bodyEl.append(div('comp-empty', '경쟁 매장 순위를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.'));
      }
      return;
    }
    if (!$('compOverlay').hidden) renderCompetitorBody();
  }

  function closeCompetitorPopup() {
    closeOverlay($('compOverlay'));
  }

  function maybeAutoShowCompetitorPopup() {
    if (state.compAutoHandled) return;
    if (PREVIEW_MODE) return; // 미리보기 모드는 공개 데이터 fetch 없이 조용히 넘어감 (버튼으로는 열림)
    if (currentRole() !== 'admin') return;
    if (state.detail || !$('detailView').hidden) return;
    if (compIsHiddenNow()) { state.compAutoHandled = true; return; }
    state.compAutoHandled = true;
    clearTimeout(compAutoTimer);
    compAutoTimer = setTimeout(() => {
      if (currentRole() !== 'admin') return;
      if (!$('memoOverlay').hidden || !$('authOverlay').hidden || !$('compOverlay').hidden) return;
      openCompetitorPopup();
    }, 700);
  }

  /* ===================== PC 화면 ↔ 모바일 화면 전환 (v2.14.1) =====================
     · PC(넓은 화면): '모바일 화면으로 보기' → 가운데 430px 모바일 프레임 + 그림자
     · 모바일 기기(≤768px): 'PC 화면으로 보기' → body.force-pc-view + viewport width=1280 으로
       진짜 PC 레이아웃(시안 B: 좌측 사이드바 + 테이블)을 보여 주고, 다시 누르면 반응형 모바일(시안 A)로 복귀
     · 각 설정은 localStorage 에 저장해 새로고침해도 유지합니다 */
  const LS_MOBILE_VIEW = 'boss_talk_mobile_view';
  const LS_FORCE_PC_VIEW = 'boss_talk_force_pc_view';
  const VIEWPORT_DEFAULT_CONTENT = 'width=device-width, initial-scale=1, viewport-fit=cover';
  const VIEWPORT_PC_CONTENT = 'width=1280';

  function readViewFlag(key) {
    try { return localStorage.getItem(key) === '1'; } catch (e) { return false; }
  }

  function writeViewFlag(key, on) {
    try { localStorage.setItem(key, on ? '1' : '0'); } catch (e) { /* 무시 */ }
  }

  function readMobileView() { return readViewFlag(LS_MOBILE_VIEW); }
  function readForcePcView() { return readViewFlag(LS_FORCE_PC_VIEW); }

  function applyViewportContent(forcePc) {
    const meta = $('viewportMeta') || document.querySelector('meta[name="viewport"]');
    if (meta) meta.setAttribute('content', forcePc ? VIEWPORT_PC_CONTENT : VIEWPORT_DEFAULT_CONTENT);
  }

  // 푸터 버튼 문구·아이콘 — 지금 보이는 레이아웃의 반대쪽으로 가는 버튼
  function updateViewToggleUI() {
    const btn = $('mobileViewToggle');
    const label = $('mobileViewToggleLabel');
    const mobileLayoutNow = document.body.classList.contains('bt-mobile');
    if (label) label.textContent = mobileLayoutNow ? 'PC 화면으로 보기' : '모바일 화면으로 보기';
    if (btn) {
      btn.setAttribute('aria-pressed', mobileLayoutNow ? 'false' : 'true');
      btn.title = mobileLayoutNow
        ? 'PC 화면(좌측 사이드바 + 테이블)으로 보기'
        : '모바일 화면으로 보기';
    }
  }

  // 모바일 기기에서 PC 화면(시안 B) 강제 보기 켜기/끄기
  function applyForcePcView(on) {
    const active = Boolean(on);
    if (active) document.body.classList.remove('mobile-view');
    document.body.classList.toggle('force-pc-view', active);
    applyViewportContent(active);
    updateLayoutMode({ force: true });
  }

  // PC에서 430px 모바일 프레임 미리보기 켜기/끄기
  function applyMobileView(on) {
    const active = Boolean(on);
    if (active) {
      document.body.classList.remove('force-pc-view');
      applyViewportContent(false);
    }
    document.body.classList.toggle('mobile-view', active);
    updateLayoutMode({ force: true });
  }

  function toggleMobileView() {
    const body = document.body;
    // 모바일에서 'PC 화면으로 보기'를 켠 상태 → 다시 누르면 모바일 화면으로 복귀 (v2.14.2)
    //   · iOS Safari 는 뷰포트 메타를 런타임에 width=device-width 로 되돌려도 기존 1280px 레이아웃·
    //     252px 사이드바를 그대로 남기는 버그가 있어, 저장값을 깨끗이 지우고 location.reload() 로
    //     새 viewport(device-width) 에서 모바일 시안 A 로 다시 시작합니다.
    if (body.classList.contains('force-pc-view')) {
      try { localStorage.removeItem(LS_FORCE_PC_VIEW); } catch (e) { /* 무시 */ }
      document.body.classList.remove('force-pc-view');
      applyViewportContent(false);
      location.reload();
      return;
    }
    // 모바일 기기/좁은 화면 → PC 화면(시안 B) 강제 보기: 저장 후 새로고침으로 viewport 를 width=1280 으로
    if (isMobileViewContext()) {
      try { localStorage.setItem(LS_FORCE_PC_VIEW, '1'); } catch (e) { /* 무시 */ }
      applyViewportContent(true);
      location.reload();
      return;
    }
    // PC(넓은 화면): 430px 모바일 프레임 미리보기 ↔ PC 화면 (같은 화면에서 즉시 전환)
    const next = !body.classList.contains('mobile-view');
    applyMobileView(next);
    writeViewFlag(LS_MOBILE_VIEW, next);
  }

  function applyInitialViewMode() {
    if (isMobileViewContext()) {
      // 모바일: force-pc-view 저장값이 없으면 <meta name="viewport"> 를 깨끗한 device-width 로 시작
      document.body.classList.remove('mobile-view');
      if (readForcePcView()) {
        applyForcePcView(true);
      } else {
        document.body.classList.remove('force-pc-view');
        applyViewportContent(false);
        updateLayoutMode({ force: true });
      }
      return;
    }
    document.body.classList.remove('force-pc-view');
    applyViewportContent(false);
    applyMobileView(readMobileView());
  }

  /* ===================== 파일 선택 UI ===================== */
  function fileSlotFor(kind) {
    if (kind === 'resource') {
      return { picked: state.resourceFile, boxId: 'resourceFileSelected', inputId: 'resourceFileInput', errorId: 'resourceFileError' };
    }
    if (kind === 'recipe') {
      return { picked: state.recipeFile, boxId: 'recipeFileSelected', inputId: 'recipeFileInput', errorId: 'recipeFileError' };
    }
    return { picked: state.composeFile, boxId: 'composeFileSelected', inputId: 'composeFileInput', errorId: 'postFileError' };
  }

  function renderSelectedFile(kind) {
    const slot = fileSlotFor(kind);
    const picked = slot.picked;
    const box = $(slot.boxId);
    box.textContent = '';
    if (!picked) {
      box.hidden = true;
      return;
    }
    box.hidden = false;

    if (String(picked.mime || '').startsWith('image/') || IMAGE_EXTS.has(picked.ext)) {
      const img = document.createElement('img');
      img.className = 'file-thumb';
      img.src = picked.dataUrl;
      img.alt = picked.name;
      box.append(img);
    } else {
      box.append(extBadge(picked.ext));
    }

    const info = div('file-info');
    let subText = `${(picked.ext || 'file').toUpperCase()} · ${formatBytes(picked.size)}`;
    if (picked.originalName && picked.originalName !== picked.name) subText += ` · 원본 ${picked.originalName} ${formatBytes(picked.originalSize)} 에서 변환`;
    info.append(
      span('file-name', picked.name),
      span('file-sub', subText)
    );

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'file-remove';
    remove.setAttribute('aria-label', '첨부 파일 제거');
    remove.innerHTML = ICONS.x; // 정적 상수
    remove.addEventListener('click', () => {
      if (kind === 'resource') state.resourceFile = null;
      else if (kind === 'recipe') state.recipeFile = null;
      else state.composeFile = null;
      $(slot.inputId).value = '';
      $(slot.errorId).textContent = '';
      renderSelectedFile(kind);
    });

    box.append(info, remove);
  }

  function setPickedFile(kind, picked) {
    if (kind === 'resource') state.resourceFile = picked;
    else if (kind === 'recipe') state.recipeFile = picked;
    else state.composeFile = picked;
  }

  async function handleFilePicked(kind, fileList) {
    const file = fileList && fileList[0];
    if (!file) return;
    const slot = fileSlotFor(kind);
    $(slot.errorId).textContent = '';

    const ext = fileExt(file.name);
    const imageLike = isImageLikeFile(file);
    const failPick = (msg) => {
      $(slot.errorId).textContent = msg;
      $(slot.inputId).value = '';
      return undefined;
    };

    // 형식 검사: 허용 확장자이거나, MIME 이 image/* 이면(아이폰 HEIC 가 확장자 없이 올 때) 허용
    if (!ext || (!ALLOWED_EXTS.has(ext) && !/^image\//i.test(String(file.type || '')))) {
      return failPick(`지원하지 않는 파일 형식이에요. (${ALLOWED_LABEL})`);
    }
    if (file.size <= 0) {
      return failPick('빈 파일은 올릴 수 없어요.');
    }

    // v2.24.0 아이폰 HEIC/HEIF 사진 포함: 사진이면 기존 이미지 압축 경로(최대 1280px JPEG)로 변환해
    //  · HEIC 를 못 읽는 브라우저·미리보기에서도 저장·썸네일이 되게 하고
    //  · 아이폰 사진(수 MB)이 원본 용량 제한(미리보기 2MB)에 막히지 않게 합니다.
    //  · 브라우저가 사진을 디코딩하지 못하면(예: PC 브라우저에서 HEIC) 원본 그대로 첨부하되 기존 용량 제한을 적용합니다.
    if (imageLike) {
      try {
        const im = await compressImageFile(file);
        const baseName = String(file.name || 'photo').replace(/\.[A-Za-z0-9]+$/, '') || 'photo';
        const newName = `${baseName}.jpg`;
        const blob = dataUrlToFileObject(im.dataUrl, newName);
        const picked = {
          file: blob,
          name: newName,
          size: blob.size,
          mime: 'image/jpeg',
          ext: 'jpg',
          dataUrl: im.dataUrl,
          width: im.width,
          height: im.height,
          originalName: file.name,
          originalSize: file.size,
          originalExt: ext || 'image'
        };
        if (im.thumb) picked.thumb = im.thumb;
        setPickedFile(kind, picked);
        renderSelectedFile(kind);
        return undefined;
      } catch (e) {
        // 사진 압축 실패 → HEIC 는 원본 첨부로 시도(용량 제한 안내는 아래 validatePickedFile)
        if (!isHeicLikeFile(file)) return failPick(postErrorText((e && e.reason) || 'invalid_image'));
      }
    }

    const msg = validatePickedFile(file);
    if (msg) return failPick(msg);

    try {
      const dataUrl = await readFileAsDataUrl(file);
      const picked = {
        file,
        name: file.name,
        size: file.size,
        mime: file.type || guessMime(file.name),
        ext: fileExt(file.name),
        dataUrl
      };
      setPickedFile(kind, picked);
      renderSelectedFile(kind);
    } catch (err) {
      failPick('파일을 읽지 못했어요. 다른 파일로 시도해 주세요.');
    }
    return undefined;
  }

  function pickedToApiFile(picked) {
    if (!picked) return null;
    return {
      name: picked.name,
      size: picked.size,
      mime: picked.mime,
      ext: picked.ext,
      dataUrl: picked.dataUrl,
      blob: picked.file
    };
  }

  /* ===================== 카테고리 선택 UI ===================== */
  function renderCategoryPicker(boxId, selected, onSelect, includeResource) {
    const box = $(boxId);
    box.textContent = '';
    writeCategories(Boolean(includeResource)).forEach((cat) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cat-option';
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-checked', String(selected === cat));
      btn.dataset.tabKey = cat;
      btn.textContent = labelOf(cat);
      btn.addEventListener('click', () => onSelect(cat));
      box.append(btn);
    });
  }

  /* ===================== v2.14.1 새 글 모달 — 카테고리별 전용 입력 모드 =====================
     · 레시피를 고르면 모달 안에서 바로 기준·재료/소스 행·조리 내용 입력칸으로 바뀝니다.
     · 원가율 계산을 고르면 판매가·재료 원가 간단 계산 칸이 나타나 제목·본문을 채워 줍니다.
     · 식자재(및 하위 메뉴)는 작성 팁과 품목·구매처·참고 가격 안내 placeholder 로 바뀝니다. */
  const COMPOSE_RECIPE_CTX = { rowsBoxId: 'composeRecipeRows', itemsErrorId: 'composeRecipeItemsError' };
  const COMPOSE_CAT_UI = {
    [RECIPE_CATEGORY]: {
      titlePlaceholder: '예: 김치찜 양념 황금 비율 (10kg 기준)',
      bodyLabel: '조리 내용 / 비고',
      bodyPlaceholder: '조리 순서 · 불 조절 · 보관 팁을 적어주세요.',
      submitLabel: '레시피 등록',
      bannerTitle: '레시피 전용 입력',
      bannerDesc: '기준량(인분·용량)과 재료·소스 양(g·kg·ml·L)을 넣으면 배수(×0.5~×5)로 자동 환산돼요.',
      heading: '레시피 쓰기'
    },
    '원가율 계산': {
      titlePlaceholder: '예: 메뉴 원가율 32.5% · 총 원가 6,500원',
      bodyLabel: '계산 내용',
      bodyPlaceholder: '재료 원가·판매가·수수료 등 계산 내용을 적어주세요. 위 입력칸으로 자동 계산할 수도 있어요.',
      submitLabel: '등록하기',
      bannerTitle: '원가율 계산 전용 옵션',
      bannerDesc: '판매가와 재료 원가를 넣으면 원가율·남는 금액을 본문에 자동으로 채워 드려요.',
      heading: '원가율 계산 글 쓰기'
    },
    '식자재': {
      titlePlaceholder: '예: 배추 시세 · 미트박스 참고가 비교',
      bodyLabel: '본문',
      bodyPlaceholder: '품목 · 구매처 · 참고 가격 · 단가 변동을 적어주세요.',
      submitLabel: '등록하기',
      bannerTitle: '식자재 · 재료 이야기',
      bannerDesc: '품목·구매처·참고 가격을 함께 적으면 다른 사장님들이 보기 좋아요.',
      heading: '새 글 쓰기',
      tips: '품목 · 구매처 · 참고 가격 · 단가 변동을 함께 적어주세요.'
    }
  };

  function isUnderIngredientBoard(name) {
    let cur = boardByName(name);
    const seen = new Set([name]);
    while (cur) {
      const p = parentNameOf(cur);
      if (!p || seen.has(p)) break;
      seen.add(p);
      if (p === '식자재') return true;
      cur = boardByName(p);
    }
    return false;
  }

  function composeCatUi(cat) {
    if (COMPOSE_CAT_UI[cat]) return COMPOSE_CAT_UI[cat];
    const board = boardByName(cat);
    // 식자재 하위 메뉴(시세·도매·견적 등)는 식자재 안내 문구를 이어받습니다
    if (isUnderIngredientBoard(cat)) {
      const desc = board && board.description ? board.description : '식자재';
      return {
        titlePlaceholder: `예: ${desc} — 오늘 확인한 내용`,
        bodyLabel: '본문',
        bodyPlaceholder: `${desc} 관련 품목 · 구매처 · 참고 가격을 적어주세요.`,
        submitLabel: '등록하기',
        bannerTitle: `식자재 · ${labelOf(cat)}`,
        bannerDesc: '품목·구매처·참고 가격을 함께 적으면 다른 사장님들이 보기 좋아요.',
        heading: '새 글 쓰기',
        tips: '품목 · 구매처 · 참고 가격 · 단가 변동을 함께 적어주세요.'
      };
    }
    const desc = board && board.description ? board.description : '';
    return {
      titlePlaceholder: '예: 수수료 빼면 얼마 남으세요?',
      bodyLabel: '본문',
      bodyPlaceholder: '사장님들의 경험과 노하우를 나눠주세요.',
      submitLabel: '등록하기',
      bannerTitle: desc ? `${labelOf(cat)} · ${desc}` : labelOf(cat),
      bannerDesc: desc || '자유롭게 이야기를 나눠보세요.',
      heading: '새 글 쓰기',
      tips: ''
    };
  }

  function ensureComposeRecipeRows() {
    const box = $('composeRecipeRows');
    if (!box) return;
    if (!box.children.length) {
      for (let i = 0; i < 3; i++) box.append(createRecipeRow(null, COMPOSE_RECIPE_CTX));
    }
  }

  function resetComposeExtras() {
    const rows = $('composeRecipeRows');
    if (rows) rows.textContent = '';
    if ($('composeRecipeBase')) $('composeRecipeBase').value = '';
    if ($('composeRecipeSalePrice')) $('composeRecipeSalePrice').value = '';
    if ($('composeRecipeItemsError')) $('composeRecipeItemsError').textContent = '';
    if ($('composeCalcSale')) $('composeCalcSale').value = '';
    if ($('composeCalcCost')) $('composeCalcCost').value = '';
    updateComposeCalcSummary();
  }

  function readComposeCalc() {
    const sale = parseFloat(($('composeCalcSale') || {}).value) || 0;
    const cost = parseFloat(($('composeCalcCost') || {}).value) || 0;
    if (sale <= 0) return { sale, cost, ready: false };
    const rate = (cost / sale) * 100;
    return { sale, cost, ready: true, rate, net: sale - cost };
  }

  function updateComposeCalcSummary() {
    const el = $('composeCalcSummary');
    if (!el) return;
    const c = readComposeCalc();
    if (!c.ready) {
      el.textContent = '판매가와 재료 원가를 입력하면 원가율이 나와요.';
      el.classList.remove('is-ready');
      return;
    }
    el.textContent = `원가율 ${c.rate.toFixed(1)}% · 재료 원가 ${formatWon(c.cost)} · 남는 금액 ${formatWon(c.net)} (판매가 ${formatWon(c.sale)})`;
    el.classList.add('is-ready');
  }

  function fillComposeFromCalc() {
    const c = readComposeCalc();
    if (!c.ready) {
      toast('판매가를 먼저 입력해 주세요.', 'error');
      if ($('composeCalcSale')) $('composeCalcSale').focus();
      return;
    }
    const titleEl = $('postTitle');
    const bodyEl = $('postBody');
    if (titleEl) titleEl.value = `메뉴 원가율 ${c.rate.toFixed(1)}% · 총 원가 ${formatWon(c.cost)}`.slice(0, 80);
    if (bodyEl) {
      bodyEl.value = [
        `• 판매가: ${formatWon(c.sale)}`,
        `• 재료 원가: ${formatWon(c.cost)}`,
        `• 원가율: ${c.rate.toFixed(1)}%`,
        `• 남는 금액(원가 기준): ${formatWon(c.net)}`,
        '',
        '※ 재료 원가 기준 단순 계산이에요. 배민·쿠팡 수수료, 배달비, 인건비 등은 따로 확인해 주세요.'
      ].join('\n').slice(0, 5000);
    }
    updateCounters();
    const sum = $('composeCalcSummary');
    if (sum) { sum.textContent = '제목·본문에 채웠어요. 아래에서 내용을 다듬어 등록해 주세요.'; sum.classList.add('is-ready'); }
    toast('계산 결과를 제목·본문에 채웠어요');
  }

  // 카테고리에 맞게 모달 안 입력칸·안내 문구·버튼을 바꿉니다 (카테고리 칩 클릭·모달 열기 시 바로 호출)
  function syncComposeCategoryUI() {
    const cat = state.composeCategory;
    const ui = composeCatUi(cat);
    const isRecipe = cat === RECIPE_CATEGORY;
    const isCalc = cat === '원가율 계산';
    const isIngredient = !isRecipe && !isCalc && Boolean(ui.tips);

    const banner = $('composeCatBanner');
    if (banner) {
      banner.hidden = !cat;
      const ic = $('composeCatBannerIc');
      if (ic) { ic.textContent = ''; ic.append(navIcon(cat)); }
      const t = $('composeCatBannerTitle');
      if (t) t.textContent = ui.bannerTitle || '';
      const d = $('composeCatBannerDesc');
      if (d) d.textContent = ui.bannerDesc || '';
    }
    const calcOpen = $('composeCalcOpenBtn');
    if (calcOpen) calcOpen.hidden = !isCalc;

    const recipeExtra = $('composeRecipeExtra');
    if (recipeExtra) recipeExtra.hidden = !isRecipe;
    if (isRecipe) ensureComposeRecipeRows();

    const calcExtra = $('composeCalcExtra');
    if (calcExtra) calcExtra.hidden = !isCalc;
    if (isCalc) updateComposeCalcSummary();

    const ingExtra = $('composeIngredientExtra');
    if (ingExtra) {
      ingExtra.hidden = !isIngredient;
      const tip = $('composeIngredientTipText');
      if (tip && ui.tips) tip.textContent = ui.tips;
    }

    const titleInput = $('postTitle');
    if (titleInput) titleInput.placeholder = ui.titlePlaceholder || '';
    const bodyLabel = $('postBodyLabel');
    if (bodyLabel) bodyLabel.textContent = ui.bodyLabel || '본문';
    const bodyInput = $('postBody');
    if (bodyInput) bodyInput.placeholder = ui.bodyPlaceholder || '';
    const submit = $('composeSubmit');
    if (submit && !state.composing) submit.textContent = ui.submitLabel || '등록하기';
    const heading = $('composeTitle');
    if (heading) heading.textContent = ui.heading || '새 글 쓰기';

    /* ----- v2.15.0 게시판 유형별 전용 폼 ----- */
    const btype = boardTypeOf(cat);
    const isChat = btype === 'chat';
    const isImageBoard = btype === 'image';
    const isFilesBoard = btype === 'files' || cat === '자료실';
    const isLinkBoard = btype === 'link';
    const form = $('composeForm');
    if (form) {
      form.classList.toggle('compose-chat-mode', isChat);
      form.classList.toggle('compose-image-mode', isImageBoard);
      form.classList.toggle('compose-link-mode', isLinkBoard);
      form.classList.toggle('compose-files-mode', isFilesBoard);
      form.dataset.boardType = btype;
    }
    const titleField = $('composeTitleField');
    if (titleField) titleField.hidden = isChat;
    if (isChat) {
      if (bodyLabel) bodyLabel.textContent = '메시지';
      if (bodyInput) {
        bodyInput.rows = 2;
        bodyInput.placeholder = `${labelOf(cat)}에 한 줄로 가볍게 남겨보세요.`;
      }
      if (submit && !state.composing) submit.textContent = '보내기';
      if (heading) heading.textContent = `${labelOf(cat)} · 한줄 수다`;
    } else if (bodyInput) {
      bodyInput.rows = 6;
    }
    const linkExtra = $('composeLinkExtra');
    if (linkExtra) linkExtra.classList.toggle('is-emphasis', isLinkBoard);
    const linkOpt = $('composeLinkOpt');
    if (linkOpt) linkOpt.textContent = isLinkBoard ? '필수 · https://...' : '선택 · https://...';
    const imgBlock = $('composeImageBlock');
    if (imgBlock) {
      imgBlock.hidden = false;
      imgBlock.classList.toggle('is-emphasis', isImageBoard);
    }
    renderComposeImages();
    const fileField = $('composeFileField');
    if (fileField) {
      const allow = boardAllowFiles(cat);
      fileField.hidden = !allow;
      fileField.classList.toggle('is-emphasis', isFilesBoard);
      const fzSub = fileField.querySelector('#composeFileZone small');
      if (fzSub) fzSub.textContent = `이미지·문서 첨부 · 최대 ${maxFileMB()}MB · 1개`;
    }
    const calcOpenBtn = $('composeCalcOpenBtn');
    if (calcOpenBtn) calcOpenBtn.hidden = !isCalc;
    syncComposePermissionUI();
    syncComposeLinkSummary();
    if (state.composeEditing) {
      if (heading) heading.textContent = '글 수정';
      if (submit && !state.composing) submit.textContent = '수정 저장';
    }
  }

  function renderComposeCategories() {
    if (state.composeEditing) {
      const box = $('composeCategories');
      box.textContent = '';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cat-option active';
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-checked', 'true');
      btn.dataset.tabKey = state.composeCategory;
      btn.textContent = labelOf(state.composeCategory);
      btn.disabled = true;
      box.append(btn);
      syncComposeCategoryUI();
      hideComposeDraftBanner();
      return;
    }
    renderCategoryPicker('composeCategories', state.composeCategory, (cat) => {
      if (state.composeDraftTimer) { clearTimeout(state.composeDraftTimer); state.composeDraftTimer = null; }
      const prevCat = state.composeCategory;
      if (prevCat === cat) return;
      // v2.17.0: 입력 중인 내용이 있으면 새 게시판 초안으로 이어서 씁니다 (돌아오면 옛 초안은 정리)
      const cur = collectComposeDraft();
      const moveContent = !cur.empty;
      if (moveContent) deleteComposeDraft(prevCat);
      state.composeCategory = cat;
      $('postCategoryError').textContent = '';
      syncComposeLinkOpenForCategory();
      renderComposeCategories();
      if (moveContent) scheduleComposeDraftSave();
    });
    syncComposeCategoryUI();
    // v2.17.0: 이 게시판에 임시저장한 글이 있으면 ‘이어서 쓰기 / 새로 쓰기’ 안내
    if (state.composeEditing) hideComposeDraftBanner();
    else maybeShowComposeDraftPrompt();
  }

  /* ===================== v2.15.0 글쓰기: 이미지 다중 업로더 · 링크 · 개별 권한 ===================== */
  function composeImageCap() {
    return boardMaxImages(state.composeCategory);
  }
  function renderComposeImages() {
    const listBox = $('composeImageList');
    if (!listBox) return;
    const cap = composeImageCap();
    listBox.textContent = '';
    // v2.17.0 대표사진 선택 · 사진 순서 바꾸기 — 첫 장이 대표(목록 썸네일·갤러리 첫 사진)
    state.composeImages.forEach((im, idx) => {
      const total = state.composeImages.length;
      const cell = div('compose-image-item' + (idx === 0 ? ' is-main' : ''));
      cell.dataset.imageIndex = String(idx);
      const img = document.createElement('img');
      img.src = im.dataUrl;
      img.alt = im.name || `이미지 ${idx + 1}`;
      img.loading = 'lazy';
      const num = span('compose-image-num', idx === 0 ? '대표' : String(idx + 1));
      if (idx === 0) num.classList.add('compose-image-num--main');

      const ctrls = div('compose-image-ctrls');
      const swap = (a, b) => {
        const arr = state.composeImages;
        if (a < 0 || b < 0 || a >= arr.length || b >= arr.length) return;
        const tmp = arr[a]; arr[a] = arr[b]; arr[b] = tmp;
        const err = $('composeImageError');
        if (err) err.textContent = '';
        renderComposeImages();
        scheduleComposeDraftSave();
      };
      const left = document.createElement('button');
      left.type = 'button';
      left.className = 'compose-image-move compose-image-left';
      left.textContent = '←';
      left.disabled = idx === 0;
      left.setAttribute('aria-label', `${idx + 1}번째 이미지 앞으로`);
      left.title = '앞으로';
      left.addEventListener('click', () => swap(idx, idx - 1));

      const mainBtn = document.createElement('button');
      mainBtn.type = 'button';
      mainBtn.className = 'compose-image-main-btn';
      mainBtn.textContent = idx === 0 ? '★ 대표' : '대표로';
      mainBtn.disabled = idx === 0;
      mainBtn.setAttribute('aria-label', idx === 0 ? '지금 대표사진이에요' : `${idx + 1}번째 이미지를 대표사진으로`);
      mainBtn.title = idx === 0 ? '대표사진' : '대표사진으로 (첫 장으로)';
      mainBtn.addEventListener('click', () => {
        if (idx <= 0) return;
        const arr = state.composeImages;
        const picked = arr.splice(idx, 1)[0];
        arr.unshift(picked);
        renderComposeImages();
        scheduleComposeDraftSave();
      });

      const right = document.createElement('button');
      right.type = 'button';
      right.className = 'compose-image-move compose-image-right';
      right.textContent = '→';
      right.disabled = idx === total - 1;
      right.setAttribute('aria-label', `${idx + 1}번째 이미지 뒤로`);
      right.title = '뒤로';
      right.addEventListener('click', () => swap(idx, idx + 1));

      ctrls.append(left, mainBtn, right);

      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'compose-image-remove';
      del.setAttribute('aria-label', `${idx + 1}번째 이미지 빼기`);
      del.textContent = '×';
      del.addEventListener('click', () => {
        state.composeImages.splice(idx, 1);
        const err = $('composeImageError');
        if (err) err.textContent = '';
        renderComposeImages();
        scheduleComposeDraftSave();
      });
      cell.append(img, num, ctrls, del);
      listBox.append(cell);
    });
    const countEl = $('composeImageCount');
    if (countEl) countEl.textContent = `${state.composeImages.length} / ${cap}장`;
    const optEl = $('composeImageOpt');
    if (optEl) optEl.textContent = `최대 ${cap}장 · 자동 리사이즈/압축(JPEG ~1280px)`;
    const addLabel = $('composeImageAddLabel');
    if (addLabel) {
      addLabel.classList.toggle('is-disabled', state.composeImages.length >= cap);
      addLabel.setAttribute('aria-disabled', String(state.composeImages.length >= cap));
    }
    const input = $('composeImageInput');
    if (input) input.disabled = state.composeImages.length >= cap;
  }
  async function handleComposeImagesPicked(fileList) {
    const files = Array.from(fileList || []);
    const errEl = $('composeImageError');
    if (!files.length) return;
    if (errEl) errEl.textContent = '';
    const cap = composeImageCap();
    const room = cap - state.composeImages.length;
    if (room <= 0) {
      if (errEl) errEl.textContent = `이미지는 최대 ${cap}장까지 올릴 수 있어요.`;
      return;
    }
    const accepted = files.slice(0, room);
    const overflow = files.length > room;
    for (const file of accepted) {
      if (!/^image\//i.test(String(file.type || ''))) {
        if (errEl) errEl.textContent = '이미지 파일만 올릴 수 있어요.';
        continue;
      }
      try {
        const img = await compressImageFile(file);
        if (state.composeImages.length >= composeImageCap()) {
          if (errEl) errEl.textContent = `이미지는 최대 ${composeImageCap()}장까지 올릴 수 있어요.`;
          break;
        }
        state.composeImages.push(img);
      } catch (e) {
        if (errEl) errEl.textContent = postErrorText((e && e.reason) || 'invalid_image');
      }
    }
    if (overflow && errEl && !errEl.textContent) errEl.textContent = `최대 ${cap}장까지만 올라갔어요.`;
    // v2.16.0: dataUrl + thumb 전체가 너무 커지면 큰 사진부터 자동으로 다시 압축합니다
    await fitComposeImagesBudget();
    const input = $('composeImageInput');
    if (input) input.value = '';
    renderComposeImages();
    scheduleComposeDraftSave();
  }
  function fillRoleOptions(sel, placeholderText, roles) {
    if (!sel) return;
    const prev = sel.value;
    sel.textContent = '';
    const first = document.createElement('option');
    first.value = '';
    first.textContent = placeholderText;
    sel.append(first);
    roles.forEach((r) => {
      const o = document.createElement('option');
      o.value = r;
      o.textContent = BT_ROLE_LABEL[r] || r;
      sel.append(o);
    });
    sel.value = roles.includes(prev) ? prev : '';
  }
  function syncComposePermissionUI() {
    const cat = state.composeCategory;
    const readDefault = boardReadRole(cat);
    const commentDefault = boardCommentRole(cat);
    fillRoleOptions($('composeReadRole'), `게시판 설정 따름 (${BT_ROLE_LABEL[readDefault] || readDefault})`, BT_READ_ROLES);
    fillRoleOptions($('composeCommentRole'), `게시판 설정 따름 (${BT_ROLE_LABEL[commentDefault] || commentDefault})`, BT_WRITE_ROLES);
    const readSel = $('composeReadRole');
    const commentSel = $('composeCommentRole');
    if (readSel) readSel.value = BT_READ_ROLES.includes(state.composeReadRole) ? state.composeReadRole : '';
    if (commentSel) commentSel.value = BT_WRITE_ROLES.includes(state.composeCommentRole) ? state.composeCommentRole : '';
    const st = $('composePermsState');
    if (st) {
      const r = state.composeReadRole ? BT_ROLE_LABEL[state.composeReadRole] : '게시판 따름';
      const c = state.composeCommentRole ? BT_ROLE_LABEL[state.composeCommentRole] : '게시판 따름';
      st.textContent = `읽기 ${r} · 댓글 ${c}`;
    }
  }
  /* v2.15.1: 링크 입력칸은 기본 접힘 — link 게시판·기존 링크가 있는 수정 글만 자동으로 펼침 */
  function setComposeLinkOpen(open) {
    const box = $('composeLinkExtra');
    if (box && 'open' in box) box.open = !!open;
  }
  function composeLinkHasValue() {
    const url = sanitizeLinkUrl(String(($('composeLinkUrl') || {}).value || '').trim());
    const label = String(($('composeLinkLabel') || {}).value || '').trim();
    return !!(url || label);
  }
  function syncComposeLinkOpenForCategory() {
    setComposeLinkOpen(boardTypeOf(state.composeCategory) === 'link' || composeLinkHasValue());
  }
  function syncComposeLinkSummary() {
    const isLinkBoard = boardTypeOf(state.composeCategory) === 'link';
    const reqEl = $('composeLinkReq');
    if (reqEl) reqEl.textContent = isLinkBoard ? '(필수)' : '(선택)';
    const badge = $('composeLinkBadge');
    if (!badge) return;
    const url = sanitizeLinkUrl(String(($('composeLinkUrl') || {}).value || '').trim());
    const label = String(($('composeLinkLabel') || {}).value || '').trim();
    if (url) {
      badge.textContent = `입력됨 · ${linkHostOf(url) || '링크'}`;
      badge.hidden = false;
    } else if (label) {
      badge.textContent = '입력됨';
      badge.hidden = false;
    } else {
      badge.textContent = '';
      badge.hidden = true;
    }
  }
  function updateComposeLinkPreview() {
    syncComposeLinkSummary();
    const box = $('composeLinkPreview');
    if (!box) return;
    const raw = String(($('composeLinkUrl') || {}).value || '').trim();
    const url = sanitizeLinkUrl(raw);
    if (!url) { box.hidden = true; box.textContent = ''; return; }
    const label = String(($('composeLinkLabel') || {}).value || '').trim() || linkHostOf(url);
    box.hidden = false;
    box.textContent = `🔗 ${label} · 바로가기 ↗`;
  }

  function renderResourceCategories() {
    renderCategoryPicker('resourceCategories', state.resourceCategory, (cat) => {
      state.resourceCategory = cat;
      $('resourceCategoryError').textContent = '';
      renderResourceCategories();
    }, true);
  }

  /* ===================== 글쓰기 시트 ===================== */
  function updateCounters() {
    $('postTitleCount').textContent = `${$('postTitle').value.length}/80`;
    $('postBodyCount').textContent = `${$('postBody').value.length}/5000`;
  }

  function clearComposeErrors() {
    ['postTitle', 'postBody'].forEach((id) => {
      const err = $(`${id}Error`);
      if (err) err.textContent = '';
      const input = $(id);
      if (input) input.classList.remove('invalid');
    });
    $('postCategoryError').textContent = '';
    $('postFileError').textContent = '';
    const rItems = $('composeRecipeItemsError');
    if (rItems) rItems.textContent = '';
    document.querySelectorAll('#composeRecipeRows .invalid').forEach((el) => el.classList.remove('invalid'));
  }

  /* ===================== v2.17.0 📝 글 임시저장 =====================
     · 새 글 쓰기 모달에서 입력을 멈추고 0.8초 뒤 제목·본문·카테고리·이미지·링크·권한·레시피 입력을
       localStorage 'bossTalk.composeDrafts.v1' (게시판별) 에 자동 저장
     · 다시 열면 ‘이어서 쓰기 / 새로 쓰기’ 안내 · 등록하거나 취소하면 그 게시판 초안 삭제 */
  function readComposeDrafts() {
    try {
      const raw = JSON.parse(localStorage.getItem(LS.composeDrafts) || '{}');
      return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    } catch (e) { return {}; }
  }
  function writeComposeDrafts(map) {
    try { localStorage.setItem(LS.composeDrafts, JSON.stringify(map)); return true; } catch (e) { return false; }
  }
  function deleteComposeDraft(cat) {
    const c = normalizeCategory(cat || '');
    if (!c) return;
    const map = readComposeDrafts();
    if (map[c]) { delete map[c]; writeComposeDrafts(map); }
  }
  function hideComposeDraftBanner() {
    const b = $('composeDraftBanner');
    if (b) b.hidden = true;
    state.composeDraftPrompt = null;
  }
  function collectComposeDraft() {
    const cat = state.composeCategory;
    const title = ($('postTitle') || {}).value || '';
    const body = ($('postBody') || {}).value || '';
    const images = (state.composeImages || []).map((im) => Object.assign(
      { name: im.name || '', dataUrl: im.dataUrl, width: im.width || 0, height: im.height || 0 },
      typeof im.thumb === 'string' && im.thumb ? { thumb: im.thumb } : {}
    ));
    const linkUrl = ($('composeLinkUrl') || {}).value || '';
    const linkLabel = ($('composeLinkLabel') || {}).value || '';
    let recipe = null;
    if (cat === RECIPE_CATEGORY) {
      const rows = [];
      document.querySelectorAll('#composeRecipeRows .recipe-row').forEach((row) => {
        const q = (sel) => row.querySelector(sel);
        rows.push({
          name: q('.recipe-item-name') ? q('.recipe-item-name').value : '',
          amount: q('.recipe-item-amount') ? q('.recipe-item-amount').value : '',
          unitChoice: q('.recipe-item-unit') ? q('.recipe-item-unit').value : 'g',
          customUnit: q('.recipe-item-unit-custom') ? q('.recipe-item-unit-custom').value : '',
          price: q('.recipe-item-price') ? q('.recipe-item-price').value : ''
        });
      });
      recipe = {
        base: ($('composeRecipeBase') || {}).value || '',
        salePrice: ($('composeRecipeSalePrice') || {}).value || '',
        rows
      };
    }
    const recipeEmpty = !recipe || (!String(recipe.base).trim() && !String(recipe.salePrice).trim()
      && !recipe.rows.some((r) => String(r.name).trim() || String(r.amount).trim() || String(r.price).trim()));
    const empty = !String(title).trim() && !String(body).trim() && !images.length
      && !String(linkUrl).trim() && !String(linkLabel).trim() && recipeEmpty;
    return {
      category: cat,
      title, body, images,
      linkUrl, linkLabel,
      readRole: state.composeReadRole || '',
      commentRole: state.composeCommentRole || '',
      isPrivate: Boolean($('postPrivateBox') && $('postPrivateBox').checked),
      recipe,
      savedAt: Date.now(),
      empty
    };
  }
  function saveComposeDraftNow() {
    state.composeDraftTimer = null;
    if (state.composeEditing || state.composing) return;
    const overlay = $('composeOverlay');
    if (!overlay || overlay.hidden) return;
    const cat = state.composeCategory;
    if (!cat) return;
    const d = collectComposeDraft();
    const map = readComposeDrafts();
    if (d.empty) {
      if (map[cat]) { delete map[cat]; writeComposeDrafts(map); }
      return;
    }
    const payload = Object.assign({}, d);
    delete payload.empty;
    map[cat] = payload;
    if (!writeComposeDrafts(map)) {
      // 저장 용량(5MB)이 부족하면 사진을 빼고 다시 시도합니다
      payload.images = [];
      map[cat] = payload;
      writeComposeDrafts(map);
    }
    state.composeDraftCat = cat;
  }
  function scheduleComposeDraftSave() {
    if (state.composeEditing || state.composing) return;
    // ‘이어서/새로’ 안내에 답하지 않고 입력을 시작하면 그 입력을 새 초안으로 봅니다
    if (state.composeDraftPrompt) hideComposeDraftBanner();
    if (state.composeDraftTimer) clearTimeout(state.composeDraftTimer);
    state.composeDraftTimer = setTimeout(saveComposeDraftNow, COMPOSE_DRAFT_DELAY);
  }
  function draftStamp(ts) {
    const d = new Date(Number(ts) || Date.now());
    const p2 = (n) => String(n).padStart(2, '0');
    return `${d.getMonth() + 1}/${d.getDate()} ${p2(d.getHours())}:${p2(d.getMinutes())}`;
  }
  function showComposeDraftBanner(draft) {
    const banner = $('composeDraftBanner');
    const info = $('composeDraftInfo');
    if (!banner) return;
    state.composeDraftPrompt = draft;
    if (info) {
      const bits = [`${draftStamp(draft.savedAt)} 저장`];
      const t = String(draft.title || '').trim();
      if (t) bits.push(`‘${t.length > 18 ? t.slice(0, 18) + '…' : t}’`);
      const imgN = Array.isArray(draft.images) ? draft.images.length : 0;
      if (imgN) bits.push(`사진 ${imgN}장`);
      info.textContent = bits.join(' · ');
    }
    banner.hidden = false;
  }
  function maybeShowComposeDraftPrompt() {
    if (state.composeEditing || state.composing) { hideComposeDraftBanner(); return; }
    const cat = state.composeCategory;
    const drafts = readComposeDrafts();
    const d = drafts[cat];
    if (!d) { hideComposeDraftBanner(); return; }
    const cur = collectComposeDraft();
    if (!cur.empty) { hideComposeDraftBanner(); return; }
    showComposeDraftBanner(d);
  }
  function applyComposeDraft(d) {
    if (!d) return;
    hideComposeDraftBanner();
    if ($('postTitle')) $('postTitle').value = String(d.title || '').slice(0, 80);
    if ($('postBody')) $('postBody').value = String(d.body || '').slice(0, 5000);
    state.composeImages = (Array.isArray(d.images) ? d.images : [])
      .filter((im) => im && typeof im.dataUrl === 'string' && validImageDataUrl(im.dataUrl))
      .slice(0, composeImageCap())
      .map((im) => Object.assign(
        { name: im.name || '', dataUrl: im.dataUrl, width: im.width || 0, height: im.height || 0 },
        typeof im.thumb === 'string' && im.thumb ? { thumb: im.thumb } : {}
      ));
    if ($('composeLinkUrl')) $('composeLinkUrl').value = String(d.linkUrl || '');
    if ($('composeLinkLabel')) $('composeLinkLabel').value = String(d.linkLabel || '');
    state.composeReadRole = BT_READ_ROLES.includes(d.readRole) ? d.readRole : '';
    state.composeCommentRole = BT_WRITE_ROLES.includes(d.commentRole) ? d.commentRole : '';
    if ($('postPrivateBox')) $('postPrivateBox').checked = Boolean(d.isPrivate);
    if (state.composeCategory === RECIPE_CATEGORY) {
      const r = d.recipe || {};
      if ($('composeRecipeBase')) $('composeRecipeBase').value = String(r.base || '');
      if ($('composeRecipeSalePrice')) $('composeRecipeSalePrice').value = String(r.salePrice || '');
      const box = $('composeRecipeRows');
      if (box) {
        box.textContent = '';
        const rows = Array.isArray(r.rows) ? r.rows : [];
        rows.forEach((rr) => {
          const unit = rr.unitChoice === RECIPE_CUSTOM_UNIT ? (String(rr.customUnit || '').trim() || 'g') : cleanRecipeUnit(rr.unitChoice, 'g');
          const item = { name: rr.name || '', amount: rr.amount === '' || rr.amount == null ? null : Number(rr.amount), unit };
          if (rr.price !== '' && rr.price != null && Number.isFinite(Number(rr.price))) item.price = Number(rr.price);
          box.append(createRecipeRow(item, COMPOSE_RECIPE_CTX));
        });
        if (!box.children.length) ensureComposeRecipeRows();
      }
    }
    syncComposeCategoryUI();
    updateCounters();
    updateComposeLinkPreview();
    syncComposePermissionUI();
    syncComposeLinkOpenForCategory();
    scheduleComposeDraftSave();
  }
  function discardComposeDraft() {
    const cat = state.composeDraftPrompt && state.composeDraftPrompt.category ? state.composeDraftPrompt.category : state.composeCategory;
    hideComposeDraftBanner();
    deleteComposeDraft(cat);
    if (state.composeDraftTimer) { clearTimeout(state.composeDraftTimer); state.composeDraftTimer = null; }
    if ($('postTitle')) $('postTitle').value = '';
    if ($('postBody')) $('postBody').value = '';
    state.composeImages = [];
    if ($('composeLinkUrl')) $('composeLinkUrl').value = '';
    if ($('composeLinkLabel')) $('composeLinkLabel').value = '';
    state.composeReadRole = '';
    state.composeCommentRole = '';
    if ($('postPrivateBox')) $('postPrivateBox').checked = false;
    if (state.composeCategory === RECIPE_CATEGORY) resetComposeExtras();
    syncComposeCategoryUI();
    updateCounters();
    updateComposeLinkPreview();
    syncComposePermissionUI();
    toast('새로 쓰기 시작 — 임시저장을 지웠어요');
  }

  function openCompose(draft) {
    if (!ensureActiveSession()) return;
    const d = draft && typeof draft === 'object' ? draft : null;
    const editPost = d && d.editPost ? d.editPost : null;
    if (!state.session) {
      requireLogin(() => openCompose(d));
      return;
    }
    if (!editPost && !writeCategories().length && currentRole() !== 'admin') {
      toast('글을 쓸 수 있는 게시판이 없어요. 등급을 확인해 주세요.', 'error');
      return;
    }
    clearComposeErrors();
    state.composeEditing = editPost ? {
      id: editPost.id,
      category: normalizeCategory(editPost.category),
      created_at: editPost.created_at,
      author_id: editPost.author_id,
      nickname: editPost.nickname
    } : null;
    if (editPost) {
      state.composeCategory = normalizeCategory(editPost.category);
      $('postTitle').value = String(editPost.title || '').slice(0, 80);
      $('postBody').value = String(editPost.body || '').slice(0, 5000);
      state.composeImages = postImagesOf(editPost).map((im) => Object.assign(
        { name: im.name || '', dataUrl: im.dataUrl, width: im.width || 0, height: im.height || 0 },
        typeof im.thumb === 'string' && im.thumb ? { thumb: im.thumb } : {}
      ));
      state.composeReadRole = validRole(editPost.read_role, true) || '';
      state.composeCommentRole = validRole(editPost.comment_role, false) || '';
      $('composeLinkUrl').value = sanitizeLinkUrl(editPost.link_url) || '';
      $('composeLinkLabel').value = String(editPost.link_label || '').slice(0, LINK_LABEL_MAX);
      if ($('postPrivateBox')) $('postPrivateBox').checked = Boolean(editPost.is_private);
    } else {
      $('postTitle').value = d && d.title ? String(d.title).slice(0, 80) : '';
      $('postBody').value = d && d.body ? String(d.body).slice(0, 5000) : '';
      state.composeImages = [];
      state.composeReadRole = '';
      state.composeCommentRole = '';
      $('composeLinkUrl').value = '';
      $('composeLinkLabel').value = '';
      if ($('postPrivateBox')) $('postPrivateBox').checked = false;
      if (d && writeCategories().includes(d.category)) {
        state.composeCategory = d.category;
      } else if (state.category !== '전체' && state.category !== '자료실' && writeCategories().includes(state.category)) {
        state.composeCategory = state.category;
      } else {
        state.composeCategory = defaultWriteCategory();
      }
    }
    $('composeFileInput').value = '';
    state.composeFile = null;
    state.composeDraftCat = state.composeCategory;
    state.composeDraftActive = !editPost;
    hideComposeDraftBanner();
    renderSelectedFile('compose');
    resetComposeExtras();
    renderComposeCategories();
    updateCounters();
    updateComposeLinkPreview();
    setComposeLinkOpen(boardTypeOf(state.composeCategory) === 'link' || composeLinkHasValue());
    const pinRow = $('composePinRow');
    const pinBox = $('postPinNotice');
    if (pinRow && pinBox) {
      const canPin = !editPost && currentRole() === 'admin' && isOwnerId(state.session.userId);
      pinRow.hidden = !canPin;
      pinBox.checked = false;
    }
    $('composeWriter').textContent = editPost
      ? `${state.session.nickname}(${state.session.userId}) 님의 글을 수정해요.`
      : `${state.session.nickname}(${state.session.userId}) 님으로 작성돼요.`;
    openOverlay($('composeOverlay'));
    setTimeout(() => {
      if (!$('composeOverlay').hidden) {
        const t = $('postTitle');
        if (t && $('composeTitleField') && !$('composeTitleField').hidden) t.focus({ preventScroll: true });
        else if ($('postBody')) $('postBody').focus({ preventScroll: true });
      }
    }, 150);
  }

  function closeCompose() {
    if (state.composeDraftTimer) { clearTimeout(state.composeDraftTimer); state.composeDraftTimer = null; }
    // v2.17.0: 새 글 모달을 취소·닫기·등록 완료하면 그 게시판 임시저장을 지웁니다 (수정 모달은 건드리지 않음)
    if (state.composeDraftActive) {
      const cat = state.composeDraftCat || state.composeCategory;
      if (cat) deleteComposeDraft(cat);
      deleteComposeDraft(state.composeCategory);
    }
    hideComposeDraftBanner();
    state.composeDraftCat = null;
    state.composeDraftActive = false;
    state.composeEditing = null;
    closeOverlay($('composeOverlay'));
  }

  async function handleComposeSubmit(event) {
    event.preventDefault();
    if (!ensureActiveSession()) return;
    if (state.composing) return;
    if (!state.session) {
      closeCompose();
      requireLogin(() => openCompose());
      return;
    }

    clearComposeErrors();
    const editing = state.composeEditing;
    const category = editing ? editing.category : state.composeCategory;
    const btype = boardTypeOf(category);
    const isRecipe = category === RECIPE_CATEGORY;
    const isChat = btype === 'chat';
    const title = $('postTitle').value.trim();
    const rawBody = $('postBody').value.replace(/\r\n/g, '\n').trim();
    let body = rawBody;

    let firstInvalid = null;
    const fail = (inputId, errorId, message) => {
      $(errorId).textContent = message;
      if (inputId) {
        $(inputId).classList.add('invalid');
        if (!firstInvalid) firstInvalid = $(inputId);
      }
    };

    if (!editing && !writeCategories().includes(category)) {
      fail(null, 'postCategoryError', isWriteBlocked(category)
        ? '이 게시판은 읽기 전용이에요. 글쓰기가 허용된 게시판을 선택해 주세요.'
        : '카테고리를 선택해 주세요.');
    }
    if (!isChat) {
      if (title.length < 2) fail('postTitle', 'postTitleError', '제목은 2자 이상 입력해 주세요.');
      else if (title.length > 80) fail('postTitle', 'postTitleError', '제목은 80자까지 입력할 수 있어요.');
    }
    const pinBox = $('postPinNotice');
    const pinNotice = Boolean(!editing && pinBox && pinBox.checked && currentRole() === 'admin' && isOwnerId(state.session.userId));
    if (pinNotice && title.length > 75) fail('postTitle', 'postTitleError', '공지로 고정할 때는 제목을 75자까지 입력할 수 있어요.');

    if (isRecipe) {
      // 레시피 모드: 재료/소스 행을 검증하고 레시피 본문으로 직렬화합니다
      const collected = collectRecipeItems(COMPOSE_RECIPE_CTX);
      if (collected.error) {
        $('composeRecipeItemsError').textContent = collected.error;
        if (!firstInvalid) {
          const bad = document.querySelector('#composeRecipeRows .invalid');
          if (bad) firstInvalid = bad;
        }
      } else {
        const base = $('composeRecipeBase') ? $('composeRecipeBase').value.trim().slice(0, 20) : '';
        // v2.17.0 선택 판매가(원)
        let composeSalePrice = null;
        const composeSaleEl = $('composeRecipeSalePrice');
        const composeSaleRaw = composeSaleEl ? String(composeSaleEl.value).trim() : '';
        if (composeSaleRaw !== '') {
          const sp = Number(composeSaleRaw);
          if (Number.isFinite(sp) && sp > 0) composeSalePrice = sp;
        }
        body = serializeRecipeBody({ base, items: collected.items, memo: rawBody, salePrice: composeSalePrice });
        if (body.length > RECIPE_BODY_MAX) {
          fail('postBody', 'postBodyError', '레시피 내용이 너무 길어요(5000자 제한). 재료/소스나 조리 내용을 조금 줄여 주세요.');
        }
      }
    } else if (body.length < 2) {
      fail('postBody', 'postBodyError', isChat ? '메시지를 입력해 주세요.' : '본문을 입력해 주세요.');
    }

    // 이미지 개수 (게시판 max_images)
    const imgCap = composeImageCap();
    if (state.composeImages.length > imgCap) {
      const err = $('composeImageError');
      if (err) err.textContent = postErrorText('too_many_images');
      if (!firstInvalid) firstInvalid = $('composeImageAddLabel');
    }

    // 링크 (http/https 만)
    const linkRaw = String(($('composeLinkUrl') || {}).value || '').trim();
    const linkLabelRaw = String(($('composeLinkLabel') || {}).value || '').trim();
    let linkUrl = '';
    if (linkRaw) {
      linkUrl = sanitizeLinkUrl(linkRaw);
      if (!linkUrl) fail('composeLinkUrl', 'composeLinkUrlError', postErrorText('invalid_link_url'));
      if (linkLabelRaw.length > LINK_LABEL_MAX) fail('composeLinkLabel', 'composeLinkLabelError', postErrorText('invalid_link_label'));
    } else if (btype === 'link') {
      fail('composeLinkUrl', 'composeLinkUrlError', '링크 게시판에는 http:// 또는 https:// 주소를 넣어 주세요.');
    }

    if (firstInvalid) {
      if (firstInvalid.focus) { try { firstInvalid.focus(); } catch (e) { /* 무시 */ } }
      return;
    }

    state.composing = true;
    const btn = $('composeSubmit');
    const prevLabel = btn.textContent;
    btn.disabled = true;
    btn.textContent = editing ? '저장 중…' : '등록 중…';

    const imagesPayload = state.composeImages.map((im) => Object.assign(
      { name: im.name, dataUrl: im.dataUrl, width: im.width || 0, height: im.height || 0 },
      typeof im.thumb === 'string' && im.thumb ? { thumb: im.thumb } : {}
    ));
    const isPrivateChecked = Boolean($('postPrivateBox') && $('postPrivateBox').checked);
    const readRolePayload = BT_READ_ROLES.includes(state.composeReadRole) ? state.composeReadRole : null;
    const commentRolePayload = BT_WRITE_ROLES.includes(state.composeCommentRole) ? state.composeCommentRole : null;
    const allowFile = boardAllowFiles(category);

    try {
      if (editing) {
        if (state.composeDraftTimer) { clearTimeout(state.composeDraftTimer); state.composeDraftTimer = null; }
        const res = await api.updatePost(editing.id, {
          title,
          body,
          images: imagesPayload,
          read_role: readRolePayload,
          comment_role: commentRolePayload,
          link_url: linkUrl || '',
          link_label: linkUrl ? (linkLabelRaw || '') : '',
          is_private: isPrivateChecked
        }, state.session);
        if (!res || !res.ok) {
          const reason = (res && res.reason) || 'unknown';
          state.composing = false;
          btn.disabled = false;
          btn.textContent = prevLabel;
          if (reason === 'invalid_link_url') fail('composeLinkUrl', 'composeLinkUrlError', postErrorText(reason));
          else if (reason === 'too_many_images' || reason === 'invalid_image' || reason === 'image_too_large' || reason === 'invalid_image') {
            const err = $('composeImageError');
            if (err) err.textContent = postErrorText(reason);
          } else if (reason === 'invalid_title') fail('postTitle', 'postTitleError', postErrorText(reason));
          else if (reason === 'invalid_body') fail('postBody', 'postBodyError', postErrorText(reason));
          else toast(postErrorText(reason), 'error');
          return;
        }
        const patch = {
          title: res.title,
          body: res.body,
          images: Array.isArray(res.images) ? res.images : [],
          read_role: validRole(res.read_role, true),
          comment_role: validRole(res.comment_role, false),
          link_url: sanitizeLinkUrl(res.link_url) || null,
          link_label: sanitizeLinkUrl(res.link_url) ? (String(res.link_label || '').trim() || null) : null,
          is_private: res.is_private === undefined ? isPrivateChecked : Boolean(res.is_private)
        };
        state.posts = state.posts.map((p) => (p.id === editing.id ? Object.assign({}, p, patch) : p));
        if (state.detail && state.detail.post && state.detail.post.id === editing.id) {
          state.detail.post = Object.assign({}, state.detail.post, patch);
        }
        state.composeEditing = null;
        state.composeImages = [];
        state.composeReadRole = '';
        state.composeCommentRole = '';
        state.composing = false;
        btn.disabled = false;
        btn.textContent = '등록하기';
        closeCompose();
        if (state.detail && state.detail.post && state.detail.post.id === editing.id && !$('detailView').hidden) {
          renderDetail();
          // v2.20.0 🗂️ 수정 이력 버튼 갱신
          if (typeof api.listPostEdits === 'function') loadPostEdits(editing.id);
        }
        renderFeed({ animate: false });
        toast('글을 수정했어요');
        refreshPosts({ silent: true });
        return;
      }

      const created = await api.createPost({
        category,
        title: isChat ? '' : (pinNotice ? `[공지] ${title}` : title),
        body,
        nickname: state.session.nickname,
        author_id: state.session.userId,
        file: allowFile ? pickedToApiFile(state.composeFile) : null,
        images: imagesPayload,
        read_role: readRolePayload,
        comment_role: commentRolePayload,
        link_url: linkUrl || null,
        link_label: linkUrl ? (linkLabelRaw || null) : null,
        is_private: isPrivateChecked
      });

      // v2.17.0: 등록 완료 → 이 게시판 임시저장 삭제
      if (state.composeDraftTimer) { clearTimeout(state.composeDraftTimer); state.composeDraftTimer = null; }
      deleteComposeDraft(category);
      state.composeDraftCat = null;
      state.composeDraftActive = false;
      state.posts = [created, ...state.posts.filter((p) => p.id !== created.id)];
      if (isRecipe) {
        state.category = RECIPE_CATEGORY;
        if (state.navGroup && !groupCategoryList(state.navGroup).includes(RECIPE_CATEGORY)) state.navGroup = null;
      } else if (btype === 'chat') {
        state.category = category;
        state.navGroup = null;
      } else {
        state.category = currentRole() === 'admin' ? '전체' : (canAccessCategory(category) ? category : defaultCategoryForRole(currentRole()));
        state.navGroup = null;
      }
      state.query = '';
      $('searchInput').value = '';
      $('searchClear').hidden = true;

      $('postTitle').value = '';
      $('postBody').value = '';
      $('composeFileInput').value = '';
      $('composeLinkUrl').value = '';
      $('composeLinkLabel').value = '';
      if (pinBox) pinBox.checked = false;
      if ($('postPrivateBox')) $('postPrivateBox').checked = false;
      state.composeFile = null;
      state.composeImages = [];
      state.composeReadRole = '';
      state.composeCommentRole = '';
      renderSelectedFile('compose');
      renderComposeImages();
      resetComposeExtras();
      updateCounters();
      updateComposeLinkPreview();

      state.composing = false;
      btn.disabled = false;
      btn.textContent = prevLabel;
      closeCompose();
      renderChips();
      renderFeed();
      toast(isRecipe ? '레시피를 등록했어요' : isChat ? '메시지를 보냈어요' : '글을 등록했어요');
      requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
      refreshPosts({ silent: true });
    } catch (err) {
      console.error('[사장님 톡] 글 등록 실패', err);
      state.composing = false;
      btn.disabled = false;
      btn.textContent = prevLabel;
      if (err && err.code === 'QUOTA') {
        toast('브라우저 저장 공간이 부족해요. 더 작은 파일로 다시 시도해 주세요.', 'error');
      } else if (err && err.reason && err.reason !== 'unknown') {
        const reason = err.reason;
        if (reason === 'invalid_link_url') fail('composeLinkUrl', 'composeLinkUrlError', postErrorText(reason));
        else if (reason === 'too_many_images' || reason === 'invalid_image' || reason === 'image_too_large') {
          const ierr = $('composeImageError');
          if (ierr) ierr.textContent = postErrorText(reason);
        } else if (reason === 'write_forbidden' || reason === 'invalid_token' || reason === 'forbidden_read_role' || reason === 'forbidden_comment_role' || reason === 'invalid_role') {
          toast(postErrorText(reason), 'error');
        } else toast(postErrorText(reason), 'error');
      } else {
        toast(editing ? '글을 수정하지 못했어요. 잠시 후 다시 시도해 주세요.' : '글을 등록하지 못했어요. 잠시 후 다시 시도해 주세요.', 'error');
      }
    }
  }

  /* ===================== 자료실 전용 업로드 시트 ===================== */
  function updateResourceCounters() {
    $('resourceTitleCount').textContent = `${$('resourceTitleInput').value.length}/80`;
    $('resourceDescCount').textContent = `${$('resourceDesc').value.length}/500`;
  }

  function clearResourceErrors() {
    $('resourceTitleError').textContent = '';
    $('resourceDescError').textContent = '';
    $('resourceFileError').textContent = '';
    $('resourceCategoryError').textContent = '';
    $('resourceTitleInput').classList.remove('invalid');
    $('resourceDesc').classList.remove('invalid');
  }

  function openResourceCompose() {
    if (!ensureActiveSession()) return;
    if (!state.session) {
      requireLogin(() => openResourceCompose());
      return;
    }
    clearResourceErrors();
    $('resourceTitleInput').value = '';
    $('resourceDesc').value = '';
    $('resourceFileInput').value = '';
    state.resourceFile = null;
    renderSelectedFile('resource');
    state.resourceCategory = writeCategories(true).includes(state.category) ? state.category : defaultWriteCategory();
    renderResourceCategories();
    updateResourceCounters();
    $('resourceWriter').textContent = `${state.session.nickname}(${state.session.userId}) 님으로 올라가요.`;
    openOverlay($('resourceOverlay'));
  }

  function closeResource() {
    closeOverlay($('resourceOverlay'));
  }

  async function handleResourceSubmit(event) {
    event.preventDefault();
    if (!ensureActiveSession()) return;
    if (state.resourcing) return;
    if (!state.session) {
      closeResource();
      requireLogin(() => openResourceCompose());
      return;
    }

    clearResourceErrors();
    const title = $('resourceTitleInput').value.trim();
    const desc = $('resourceDesc').value.trim();
    const category = state.resourceCategory;

    let firstInvalid = null;
    const fail = (inputId, errorId, message) => {
      $(errorId).textContent = message;
      if (inputId) {
        $(inputId).classList.add('invalid');
        if (!firstInvalid) firstInvalid = $(inputId);
      }
    };

    if (!state.resourceFile) fail(null, 'resourceFileError', '올릴 파일을 선택해 주세요.');
    if (title.length < 2) fail('resourceTitleInput', 'resourceTitleError', '제목은 2자 이상 입력해 주세요.');
    else if (title.length > 80) fail('resourceTitleInput', 'resourceTitleError', '제목은 80자까지 입력할 수 있어요.');
    if (desc.length < 2) fail('resourceDesc', 'resourceDescError', '설명을 2자 이상 입력해 주세요.');
    else if (desc.length > 500) fail('resourceDesc', 'resourceDescError', '설명은 500자까지 입력할 수 있어요.');
    if (!writeCategories(true).includes(category)) fail(null, 'resourceCategoryError', '카테고리를 선택해 주세요.');

    if (firstInvalid) {
      firstInvalid.focus();
      return;
    }

    state.resourcing = true;
    const btn = $('resourceSubmit');
    const prevLabel = btn.textContent;
    btn.disabled = true;
    btn.textContent = '올리는 중…';

    try {
      const created = await api.createPost({
        category,
        title,
        body: desc,
        nickname: state.session.nickname,
        author_id: state.session.userId,
        file: pickedToApiFile(state.resourceFile)
      });

      state.posts = [created, ...state.posts.filter((p) => p.id !== created.id)];
      state.category = '자료실';
      state.query = '';
      $('searchInput').value = '';
      $('searchClear').hidden = true;

      $('resourceTitleInput').value = '';
      $('resourceDesc').value = '';
      $('resourceFileInput').value = '';
      state.resourceFile = null;
      renderSelectedFile('resource');
      updateResourceCounters();

      state.resourcing = false;
      btn.disabled = false;
      btn.textContent = prevLabel;
      closeResource();
      renderChips();
      renderFeed();
      toast('자료를 올렸어요');
      requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
      refreshPosts({ silent: true });
    } catch (err) {
      console.error('[사장님 톡] 자료 업로드 실패', err);
      state.resourcing = false;
      btn.disabled = false;
      btn.textContent = prevLabel;
      if (err && err.code === 'QUOTA') {
        toast('브라우저 저장 공간이 부족해요. 더 작은 파일로 다시 시도해 주세요.', 'error');
      } else {
        toast('자료를 올리지 못했어요. 잠시 후 다시 시도해 주세요.', 'error');
      }
    }
  }

  function primaryWriteAction() {
    if (currentRole() === 'guest') {
      openAuth('login');
      return;
    }
    if (isWriteBlocked(state.category) || !canAccessCategory(state.category) || !canWriteBoard(state.category)) {
      const need = boardWriteRole(state.category);
      toast(isWriteBlocked(state.category) || !canAccessCategory(state.category)
        ? '이 게시판은 읽기 전용이에요. 글쓰기가 허용된 게시판에 글을 써 주세요.'
        : `이 게시판은 ${BT_ROLE_LABEL[need] || need} 이상만 글을 쓸 수 있어요.`, 'error');
      return;
    }
    if (state.category === '자료실') openResourceCompose();
    else if (state.category === RECIPE_CATEGORY) openRecipeCompose();
    else openCompose();
  }

  /* ===================== 원가율 계산기 ===================== */
  function formatWon(value) {
    const n = Math.round(Number(value) || 0);
    return `${n.toLocaleString('ko-KR')}원`;
  }

  // 원가율 계산기 — 플랫폼별 수수료 반영(체크한 플랫폼만 표시·계산)
  const CALC_PLATFORMS = [
    {
      key: 'baemin',
      name: '배민',
      toggleId: 'calcPlatBaemin',
      cardId: 'calcBaeminCard',
      feeId: 'calcBaeminFee',
      discountId: 'calcBaeminDiscount',
      deliveryId: 'calcBaeminDelivery',
      resultId: 'calcBaeminResult',
      marginId: 'calcBaeminMargin',
      noteId: 'calcBaeminNote',
      netId: 'calcBaeminNet',
      commissionId: 'calcBaeminCommission',
      deductId: 'calcBaeminDeduct',
      formulaId: 'calcBaeminFormula',
      defaults: { fee: 7.8, discount: 0, delivery: 3400 }
    },
    {
      key: 'coupang',
      name: '쿠팡이츠',
      toggleId: 'calcPlatCoupang',
      cardId: 'calcCoupangCard',
      feeId: 'calcCoupangFee',
      discountId: 'calcCoupangDiscount',
      deliveryId: 'calcCoupangDelivery',
      resultId: 'calcCoupangResult',
      marginId: 'calcCoupangMargin',
      noteId: 'calcCoupangNote',
      netId: 'calcCoupangNet',
      commissionId: 'calcCoupangCommission',
      deductId: 'calcCoupangDeduct',
      formulaId: 'calcCoupangFormula',
      defaults: { fee: 7.8, discount: 0, delivery: 3400 }
    }
  ];

  function createCalcRow() {
    const row = document.createElement('div');
    row.className = 'calc-row';
    row.innerHTML =
      '<label class="calc-cell calc-cell-name"><span>재료명</span>' +
        '<input class="input calc-input calc-name" type="text" maxlength="30" placeholder="예: 닭다리살" autocomplete="off">' +
      '</label>' +
      '<label class="calc-cell"><span>100g당 가격(원)</span>' +
        '<input class="input calc-input calc-price" type="number" inputmode="numeric" min="0" step="any" placeholder="예: 1200">' +
      '</label>' +
      '<label class="calc-cell"><span>사용량(g)</span>' +
        '<input class="input calc-input calc-usage" type="number" inputmode="decimal" min="0" step="any" value="100" placeholder="100">' +
      '</label>' +
      '<div class="calc-cell calc-cell-cost"><span>원가</span><strong class="calc-cost-val">= 0원</strong></div>' +
      '<button type="button" class="calc-row-del" aria-label="재료 삭제" title="재료 삭제"></button>';
    row.querySelector('.calc-row-del').innerHTML = ICONS.x; // 정적 상수
    return row;
  }

  function addCalcRow(focusName) {
    const row = createCalcRow();
    $('calcRows').append(row);
    recalcCalc();
    if (focusName) {
      const input = row.querySelector('.calc-name');
      if (input) input.focus({ preventScroll: true });
    }
  }

  function readCalcSummary() {
    const rows = Array.from($('calcRows').children);
    let ingredientTotal = 0;
    const items = [];
    rows.forEach((row) => {
      const name = row.querySelector('.calc-name').value.trim();
      const priceRaw = parseFloat(row.querySelector('.calc-price').value);
      const usageRaw = parseFloat(row.querySelector('.calc-usage').value);
      const price = isFinite(priceRaw) && priceRaw > 0 ? priceRaw : 0;
      const usage = isFinite(usageRaw) && usageRaw > 0 ? usageRaw : 0;
      const cost = price > 0 && usage > 0 ? Math.round((price / 100) * usage) : 0;
      row.querySelector('.calc-cost-val').textContent = `= ${formatWon(cost)}`;
      ingredientTotal += cost;
      items.push({ name, price, usage, cost });
    });
    const extraRaw = parseFloat($('calcExtraCost').value);
    const extra = isFinite(extraRaw) && extraRaw > 0 ? Math.round(extraRaw) : 0;
    const totalCost = ingredientTotal + extra;
    const saleRaw = parseFloat($('calcSalePrice').value);
    const sale = isFinite(saleRaw) && saleRaw > 0 ? Math.round(saleRaw) : 0;
    const rate = sale > 0 ? (totalCost / sale) * 100 : null;
    const net = sale > 0 ? sale - totalCost : null;
    return { items, ingredientTotal, extra, totalCost, sale, rate, net };
  }

  function calcLevel(rate) {
    if (rate == null) return { level: 'none', note: '판매가를 입력하면 원가율이 나와요' };
    if (rate <= 30) return { level: 'good', note: '30% 이하 · 여유 있어요' };
    if (rate <= 40) return { level: 'warn', note: '30~40% · 조금 빠듯해요' };
    return { level: 'high', note: '40% 초과 · 원가 점검이 필요해요' };
  }

  function calcMarginLevel(margin) {
    if (margin == null) return { level: 'none', note: '판매가를 입력하면 마진율이 나와요' };
    if (margin >= 25) return { level: 'good', note: '25% 이상 · 여유 있어요' };
    if (margin >= 10) return { level: 'warn', note: '10~25% · 조금 빠듯해요' };
    return { level: 'high', note: '10% 미만 · 수수료·원가 점검이 필요해요' };
  }

  function readPlatformCalc(p, sale, totalCost) {
    const feeRaw = parseFloat($(p.feeId).value);
    const feePct = isFinite(feeRaw) && feeRaw > 0 ? Math.min(feeRaw, 100) : 0;
    const discountRaw = parseFloat($(p.discountId).value);
    const discount = isFinite(discountRaw) && discountRaw > 0 ? Math.round(discountRaw) : 0;
    const deliveryRaw = parseFloat($(p.deliveryId).value);
    const delivery = isFinite(deliveryRaw) && deliveryRaw > 0 ? Math.round(deliveryRaw) : 0;
    const commission = sale > 0 ? Math.round(sale * (feePct / 100)) : 0;
    const deduct = commission + discount + delivery;
    const net = sale > 0 ? sale - totalCost - deduct : null;
    const margin = sale > 0 ? (net / sale) * 100 : null;
    return { feePct, discount, delivery, commission, deduct, net, margin };
  }

  function getPlatformCalcRows(s) {
    return CALC_PLATFORMS.map((p) => {
      const toggle = $(p.toggleId);
      const checked = Boolean(toggle && toggle.checked);
      return Object.assign({ platform: p, checked }, readPlatformCalc(p, s.sale, s.totalCost));
    });
  }

  function updatePlatformCalc(s) {
    let anyChecked = false;
    CALC_PLATFORMS.forEach((p) => {
      const toggle = $(p.toggleId);
      const checked = Boolean(toggle && toggle.checked);
      if (checked) anyChecked = true;
      const label = toggle ? toggle.closest('.plat-toggle') : null;
      if (label) label.classList.toggle('is-on', checked);
      const card = $(p.cardId);
      if (card) card.hidden = !checked;
      if (!checked) return;
      const r = readPlatformCalc(p, s.sale, s.totalCost);
      const info = calcMarginLevel(r.margin);
      const res = $(p.resultId);
      if (res) res.dataset.level = info.level;
      $(p.commissionId).textContent = formatWon(r.commission);
      $(p.deductId).textContent = formatWon(r.deduct);
      $(p.noteId).textContent = info.note;
      if (r.margin == null) {
        $(p.marginId).textContent = '-';
        $(p.netId).textContent = '-';
        $(p.formulaId).textContent = '판매가를 입력하면 계산돼요';
      } else {
        const netText = r.net < 0 ? `-${formatWon(Math.abs(r.net))}` : formatWon(r.net);
        $(p.marginId).textContent = `${r.margin.toFixed(1)}%`;
        $(p.netId).textContent = netText;
        $(p.formulaId).textContent = `${formatWon(s.sale)} − 재료·포장 ${formatWon(s.totalCost)} − 공제 ${formatWon(r.deduct)} = ${netText}`;
      }
    });
    // 체크된 플랫폼이 있으면 상세 영역을 접어 두지 않고 펼쳐서 결과를 보여 줍니다
    const details = $('calcDetails');
    if (details && anyChecked) details.open = true;
  }

  function resetPlatformCalc() {
    CALC_PLATFORMS.forEach((p) => {
      const toggle = $(p.toggleId);
      if (toggle) toggle.checked = false;
      $(p.feeId).value = String(p.defaults.fee);
      $(p.discountId).value = String(p.defaults.discount);
      $(p.deliveryId).value = String(p.defaults.delivery);
    });
  }

  function recalcCalc() {
    const s = readCalcSummary();
    $('calcTotalCost').textContent = formatWon(s.totalCost);
    const info = calcLevel(s.rate);
    $('calcResult').dataset.level = info.level;
    if (s.rate == null) {
      $('calcRate').textContent = '-';
      $('calcNet').textContent = '-';
    } else {
      $('calcRate').textContent = `${s.rate.toFixed(1)}%`;
      $('calcNet').textContent = s.net < 0 ? `-${formatWon(Math.abs(s.net))}` : formatWon(s.net);
    }
    $('calcRateNote').textContent = info.note;
    // 자주 쓰는 판매가 칩 강조
    document.querySelectorAll('.calc-quick').forEach((chip) => {
      chip.classList.toggle('is-active', s.sale > 0 && Number(chip.dataset.quickPrice) === s.sale);
    });
    updatePlatformCalc(s);
    return s;
  }

  function resetCalc() {
    $('calcRows').textContent = '';
    addCalcRow(false);
    $('calcSalePrice').value = '';
    $('calcExtraCost').value = '';
    resetPlatformCalc();
    const details = $('calcDetails');
    if (details) details.open = false;
    recalcCalc();
  }

  function buildCalcDraft() {
    const s = recalcCalc();
    const rateNote = calcLevel(s.rate).note;
    const lines = [];
    lines.push('🧮 원가율 계산 결과');
    lines.push('');
    lines.push('[재료]');
    s.items.forEach((item, i) => {
      const label = item.name || `재료 ${i + 1}`;
      const priceText = item.price > 0 ? formatWon(item.price) : '미입력';
      const usageText = item.usage > 0 ? `${item.usage}g` : '0g';
      lines.push(`• ${label} — 100g당 ${priceText} × ${usageText} = ${formatWon(item.cost)}`);
    });
    lines.push('');
    lines.push('[원가]');
    lines.push(`• 재료 원가 합계: ${formatWon(s.ingredientTotal)}`);
    lines.push(`• 포장/기타 비용: ${formatWon(s.extra)}`);
    lines.push(`• 총 원가: ${formatWon(s.totalCost)}`);
    lines.push('');
    if (s.sale > 0) {
      lines.push('[판매]');
      lines.push(`• 메뉴 판매가: ${formatWon(s.sale)}`);
      lines.push(`• 원가율: ${s.rate.toFixed(1)}% (${rateNote})`);
      lines.push(`• 남는 금액: ${s.net < 0 ? `-${formatWon(Math.abs(s.net))}` : formatWon(s.net)}`);
      lines.push('');
    }
    const checkedPlatforms = getPlatformCalcRows(s).filter((r) => r.checked);
    checkedPlatforms.forEach((r) => {
      lines.push(`[${r.platform.name} 수수료 반영]`);
      if (r.margin == null) {
        lines.push('• 판매가를 입력하면 수수료 반영 마진율이 계산돼요.');
        lines.push('');
        return;
      }
      const pInfo = calcMarginLevel(r.margin);
      const pNetText = r.net < 0 ? `-${formatWon(Math.abs(r.net))}` : formatWon(r.net);
      lines.push(`• 중개수수료(${r.feePct}%): ${formatWon(r.commission)}`);
      lines.push(`• 즉시할인: ${formatWon(r.discount)}`);
      lines.push(`• 배달비 부담: ${formatWon(r.delivery)}`);
      lines.push(`• 총 플랫폼 공제: ${formatWon(r.deduct)}`);
      lines.push(`• 최종 남는 금액: ${pNetText}`);
      lines.push(`• 최종 마진율: ${r.margin.toFixed(1)}% (${pInfo.note})`);
      lines.push('');
    });
    lines.push(checkedPlatforms.length
      ? '※ 플랫폼 수수료·즉시할인·배달비는 입력한 기준값으로 계산한 예상치예요. 실제 정산 금액과 다를 수 있어요.'
      : '※ 재료 원가 기준 단순 계산이에요. 배민·쿠팡 수수료, 배달비, 인건비 등은 따로 확인해 주세요.');
    const baseTitle = s.sale > 0
      ? `메뉴 원가율 ${s.rate.toFixed(1)}% · 총 원가 ${formatWon(s.totalCost)}`
      : `재료 원가 계산 · 총 원가 ${formatWon(s.totalCost)}`;
    const platformTitle = checkedPlatforms
      .filter((r) => r.margin != null)
      .map((r) => `${r.platform.name} 마진 ${r.margin.toFixed(1)}%`)
      .join(' · ');
    const title = platformTitle ? `${baseTitle} · ${platformTitle}` : baseTitle;
    return { category: '원가율 계산', title, body: lines.join('\n') };
  }

  function handleCalcPost() {
    const s = readCalcSummary();
    if (s.totalCost <= 0 && s.sale <= 0) {
      toast('재료 가격이나 판매가를 먼저 입력해 주세요.', 'error');
      return;
    }
    const openDraft = () => openCompose(buildCalcDraft());
    if (!ensureActiveSession()) return;
    if (!state.session) {
      requireLogin(openDraft);
      return;
    }
    openDraft();
  }

  function initCalc() {
    if (!$('calcPanel')) return;
    addCalcRow(false);
    $('calcAddBtn').addEventListener('click', () => addCalcRow(true));
    // 자주 쓰는 판매가 칩 — 탭 한 번으로 판매가를 채웁니다
    const quickBox = $('calcQuickPrices');
    if (quickBox) {
      quickBox.addEventListener('click', (event) => {
        const chip = event.target.closest('.calc-quick');
        if (!chip) return;
        $('calcSalePrice').value = String(Number(chip.dataset.quickPrice) || '');
        recalcCalc();
      });
    }
    $('calcRows').addEventListener('input', recalcCalc);
    $('calcRows').addEventListener('click', (event) => {
      const del = event.target.closest('.calc-row-del');
      if (!del) return;
      const row = del.closest('.calc-row');
      if (!row) return;
      if ($('calcRows').children.length <= 1) {
        // 마지막 한 줄은 지우지 않고 빈 값으로 되돌린다
        row.querySelector('.calc-name').value = '';
        row.querySelector('.calc-price').value = '';
        row.querySelector('.calc-usage').value = '100';
      } else {
        row.remove();
      }
      recalcCalc();
    });
    $('calcSalePrice').addEventListener('input', recalcCalc);
    $('calcExtraCost').addEventListener('input', recalcCalc);
    $('calcPlatform').addEventListener('input', recalcCalc);
    $('calcPlatform').addEventListener('change', recalcCalc);
    $('calcResetBtn').addEventListener('click', resetCalc);
    $('calcPostBtn').addEventListener('click', handleCalcPost);
    recalcCalc();
  }

  /* ===================== 상단 탭 스크롤러 보조 (PC/웹) =====================
     · 좌우 이동 버튼(넘칠 때만 표시) · 세로 휠→가로 스크롤 · 마우스 드래그 스크롤
     · 모바일 터치는 기존 네이티브 가로 스와이프를 그대로 사용합니다. */
  function setupChipScroller() {
    const scroller = $('categoryChips');
    const prevBtn = $('chipsPrevBtn');
    const nextBtn = $('chipsNextBtn');
    if (!scroller || !prevBtn || !nextBtn) return;

    const updateChipNav = () => {
      const max = scroller.scrollWidth - scroller.clientWidth;
      if (max <= 2) {
        prevBtn.hidden = true;
        nextBtn.hidden = true;
        return;
      }
      // 두 버튼 자리를 항상 같은 크기로 유지해(비활성만 흐리게) 한 번 클릭으로 끝까지 이동하게 함
      const atStart = scroller.scrollLeft <= 1;
      const atEnd = scroller.scrollLeft >= max - 1;
      prevBtn.hidden = false;
      nextBtn.hidden = false;
      prevBtn.disabled = atStart;
      nextBtn.disabled = atEnd;
      prevBtn.setAttribute('aria-disabled', String(atStart));
      nextBtn.setAttribute('aria-disabled', String(atEnd));
    };

    const scrollStep = (dir) => {
      const step = Math.max(140, Math.round(scroller.clientWidth * 0.6));
      if (typeof scroller.scrollBy === 'function') {
        try { scroller.scrollBy({ left: dir * step, behavior: 'smooth' }); return; } catch (e) { /* 무시 */ }
      }
      scroller.scrollLeft += dir * step;
    };
    prevBtn.addEventListener('click', () => scrollStep(-1));
    nextBtn.addEventListener('click', () => scrollStep(1));
    scroller.addEventListener('scroll', updateChipNav, { passive: true });
    window.addEventListener('resize', updateChipNav);
    window.addEventListener('orientationchange', () => setTimeout(updateChipNav, 120));

    /* 세로 휠 → 가로 스크롤 (스크롤 가능할 때만 가로채기) */
    scroller.addEventListener('wheel', (event) => {
      if (event.ctrlKey) return;
      const max = scroller.scrollWidth - scroller.clientWidth;
      if (max <= 2) return;
      const delta = Math.abs(event.deltaY) > Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
      if (!delta) return;
      const before = scroller.scrollLeft;
      scroller.scrollLeft = Math.max(0, Math.min(max, before + delta));
      if (scroller.scrollLeft !== before) event.preventDefault();
    }, { passive: false });

    /* 마우스 포인터 드래그 스크롤 (드래그 뒤 클릭은 오클릭 방지로 무시) */
    let drag = null;
    let suppressClick = false;
    scroller.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'touch') return; // 터치는 네이티브 스와이프 사용
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      const max = scroller.scrollWidth - scroller.clientWidth;
      if (max <= 2) return;
      drag = { pointerId: event.pointerId, startX: event.clientX, startLeft: scroller.scrollLeft, moved: false };
    });
    scroller.addEventListener('pointermove', (event) => {
      if (!drag || event.pointerId !== drag.pointerId) return;
      const dx = event.clientX - drag.startX;
      if (!drag.moved && Math.abs(dx) < 6) return;
      if (!drag.moved) {
        drag.moved = true;
        scroller.classList.add('is-dragging');
        try { scroller.setPointerCapture(event.pointerId); } catch (e) { /* 무시 */ }
      }
      scroller.scrollLeft = drag.startLeft - dx;
      event.preventDefault();
    });
    const endDrag = (event) => {
      if (!drag) return;
      if (event && drag.pointerId != null && event.pointerId !== drag.pointerId) return;
      const moved = drag.moved;
      try { scroller.releasePointerCapture(drag.pointerId); } catch (e) { /* 무시 */ }
      drag = null;
      scroller.classList.remove('is-dragging');
      if (moved) {
        suppressClick = true;
        setTimeout(() => { suppressClick = false; }, 0);
      }
    };
    scroller.addEventListener('pointerup', endDrag);
    scroller.addEventListener('pointercancel', endDrag);
    scroller.addEventListener('pointerleave', (event) => { if (drag && !drag.moved) endDrag(event); });
    scroller.addEventListener('click', (event) => {
      if (!suppressClick) return;
      event.preventDefault();
      event.stopPropagation();
    }, true);

    /* 칩 목록이 다시 그려질 때마다 화살표 표시 상태 갱신 */
    if (typeof MutationObserver === 'function') {
      const mo = new MutationObserver(() => {
        if (typeof requestAnimationFrame === 'function') requestAnimationFrame(updateChipNav);
        else setTimeout(updateChipNav, 30);
      });
      mo.observe(scroller, { childList: true });
    }
    updateChipNav();
    setTimeout(updateChipNav, 140);
  }

  /* ===================== 폰 앱 설치 (PWA) =====================
     · Android Chrome·삼성 인터넷: beforeinstallprompt 를 잡아 두었다가 버튼 클릭 시 네이티브 설치 창을 띄웁니다.
     · iOS Safari·기타: 버튼 클릭 시 단계별 안내 모달을 보여 줍니다.
     · 이미 standalone(홈 화면 앱)으로 열려 있으면 버튼을 자동으로 숨깁니다. */
  const installState = { promptEvent: null };

  function isStandaloneApp() {
    try {
      if (window.matchMedia && (window.matchMedia('(display-mode: standalone)').matches || window.matchMedia('(display-mode: minimal-ui)').matches)) return true;
    } catch (e) { /* 무시 */ }
    return Boolean(window.navigator && window.navigator.standalone === true);
  }

  function detectInstallPlatform() {
    const ua = String(navigator.userAgent || '');
    const iOS = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && 'ontouchend' in document);
    const android = /Android/i.test(ua);
    return { iOS, android };
  }

  function updateInstallButton() {
    const hide = isStandaloneApp();
    ['installBtn', 'installPill'].forEach((id) => {
      const el = $(id);
      if (el) el.hidden = hide;
    });
  }

  function setupInstallUI() {
    updateInstallButton();
    ['installBtn', 'installPill'].forEach((id) => {
      const el = $(id);
      if (el) el.addEventListener('click', handleInstallClick);
    });
    const closeBtn = $('installClose');
    if (closeBtn) closeBtn.addEventListener('click', () => closeOverlay($('installOverlay')));
    window.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      installState.promptEvent = event;
      updateInstallButton();
    });
    window.addEventListener('appinstalled', () => {
      installState.promptEvent = null;
      updateInstallButton();
      toast('홈 화면에 ‘사장님 톡’을 추가했어요');
    });
  }

  async function handleInstallClick() {
    if (isStandaloneApp()) return;
    const promptEvent = installState.promptEvent;
    if (promptEvent) {
      installState.promptEvent = null;
      try {
        promptEvent.prompt();
        const choice = await promptEvent.userChoice;
        if (choice && choice.outcome === 'accepted') toast('앱으로 설치하고 있어요…');
        else toast('설치는 언제든 다시 누를 수 있어요');
      } catch (e) {
        openInstallGuide();
      }
      updateInstallButton();
      return;
    }
    openInstallGuide();
  }

  function openInstallGuide() {
    const overlay = $('installOverlay');
    const stepsEl = $('installSteps');
    const subEl = $('installSubtitle');
    if (!overlay || !stepsEl) return;
    const p = detectInstallPlatform();
    stepsEl.textContent = '';
    const addStep = (num, html) => {
      const li = document.createElement('li');
      li.className = 'install-step';
      const n = span('install-step-num', String(num));
      const t = span('install-step-text');
      t.innerHTML = html; // 정적 안내 문구만 사용
      li.append(n, t);
      stepsEl.append(li);
    };
    if (p.iOS) {
      if (subEl) subEl.textContent = 'Safari 하단의 공유 버튼을 누르면 홈 화면에 추가할 수 있어요.';
      addStep(1, '하단 <b>공유(↑)</b> 버튼을 누르세요.');
      addStep(2, '메뉴에서 <b>“홈 화면에 추가”</b>를 선택하세요.');
      addStep(3, '오른쪽 위 <b>“추가”</b>를 누르면 폰에 앱처럼 설치돼요.');
      stepsEl.append(div('install-guide-note', '카카오톡·네이버 같은 앱 안 브라우저라면 오른쪽 위 메뉴에서 “Safari로 열기”를 먼저 눌러 주세요.'));
    } else if (p.android) {
      if (subEl) subEl.textContent = '크롬·삼성 인터넷 오른쪽 위 메뉴에서 홈 화면에 추가할 수 있어요.';
      addStep(1, '오른쪽 위 <b>⋮ (메뉴)</b>를 누르세요.');
      addStep(2, '<b>“앱 설치”</b> 또는 <b>“홈 화면에 추가”</b>를 선택하세요.');
      addStep(3, '<b>“설치”</b>를 누르면 폰에 앱처럼 설치돼요.');
    } else {
      if (subEl) subEl.textContent = '크롬·엣지 주소창 오른쪽의 설치 버튼으로 PC·폰에 설치할 수 있어요.';
      addStep(1, '주소창 오른쪽의 <b>설치 아이콘</b>(모니터+화살표)을 누르세요.');
      addStep(2, '또는 브라우저 <b>⋮ 메뉴 → “앱 설치”</b>를 선택하세요.');
      addStep(3, '<b>“설치”</b>를 누르면 독립 앱처럼 열려요. 폰에서는 이 사이트를 열고 <b>폰 바로가기</b>를 다시 눌러 주세요.');
    }
    openOverlay(overlay);
  }

  /* ===================== v2.16.0 새 버전 자동 알림 배너 (sw.js 감지) =====================
     · 배포된 index.html 의 `app.js?v=x.y.z` 버전을 no-store 로 읽어 지금 실행 중인 APP_VERSION 과 비교
     · 서비스워커가 새 버전으로 교체(controllerchange)되거나 waiting 상태가 되면 바로 배너를 띄웁니다
     · [지금 새로고침] → 새 SW skipWaiting + 구버전 boss-talk-* 캐시 삭제 후 location.reload()
     · v2.15.0 때처럼 구버전 캐시 때문에 글 등록이 튕기는 문제를 미리 알려 새로고침하게 합니다 */
  let updateCheckBusy = false;
  let updateCheckTimer = null;
  function parseDeployedVersion(html) {
    const text = String(html || '');
    const m = text.match(/app\.js\?v=([0-9]+(?:\.[0-9]+)+)/);
    if (m) return m[1];
    const m2 = text.match(/CACHE_NAME\s*=\s*['"]boss-talk-v([0-9]+(?:\.[0-9]+)+)['"]/);
    return m2 ? m2[1] : '';
  }
  function showUpdateBanner(version) {
    const banner = $('updateBanner');
    if (!banner) return;
    state.updateReady = version || 'new';
    const txt = $('updateBannerText');
    if (txt) txt.textContent = version ? `새 버전(v${version})이 업데이트됐어요` : '새 버전이 업데이트됐어요';
    banner.hidden = false;
    void banner.offsetWidth;
    banner.classList.add('is-on');
  }
  function hideUpdateBanner() {
    const banner = $('updateBanner');
    if (!banner) return;
    banner.classList.remove('is-on');
    banner.hidden = true;
  }
  async function checkForUpdate() {
    if (updateCheckBusy) return '';
    updateCheckBusy = true;
    try {
      const res = await fetch(`./index.html?vc=${Date.now()}`, { cache: 'no-store' });
      if (!res || !res.ok) return '';
      const html = await res.text();
      const latest = parseDeployedVersion(html);
      if (!latest) return '';
      if (latest !== APP_VERSION) {
        showUpdateBanner(latest);
        return latest;
      }
      return '';
    } catch (e) { return ''; }
    finally { updateCheckBusy = false; }
  }
  async function applyUpdateReload() {
    const btn = $('updateReloadBtn');
    if (btn) { btn.disabled = true; btn.textContent = '새 버전 준비 중…'; }
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations().catch(() => []);
        await Promise.all((regs || []).map(async (reg) => {
          try { await reg.update(); } catch (e) { /* 무시 */ }
          if (reg.waiting) { try { reg.waiting.postMessage({ type: 'SKIP_WAITING' }); } catch (e) { /* 무시 */ } }
        }));
      }
    } catch (e) { /* 무시 */ }
    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.filter((k) => k.startsWith('boss-talk-')).map((k) => caches.delete(k)));
      }
    } catch (e) { /* 무시 */ }
    location.reload();
  }
  function startUpdateWatcher() {
    checkForUpdate();
    if (updateCheckTimer) clearInterval(updateCheckTimer);
    updateCheckTimer = setInterval(() => {
      if (document.hidden) return;
      checkForUpdate();
    }, 60000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) checkForUpdate(); });
    window.addEventListener('focus', () => checkForUpdate());
  }

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    if (location.protocol !== 'https:' && location.hostname !== 'localhost') return;
    // v2.16.0: 새 서비스워커로 교체되는 순간(첫 설치 제외) 새 버전 배너를 띄웁니다
    let hadController = Boolean(navigator.serviceWorker.controller);
    try {
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!hadController) { hadController = true; return; }
        showUpdateBanner('');
      });
    } catch (e) { /* 무시 */ }
    const doRegister = () => {
      navigator.serviceWorker.register('./sw.js').then((reg) => {
        if (reg && reg.waiting) showUpdateBanner('');
        if (reg && reg.addEventListener) {
          reg.addEventListener('updatefound', () => {
            const sw = reg.installing;
            if (!sw) return;
            sw.addEventListener('statechange', () => {
              if (sw.state === 'installed' && navigator.serviceWorker.controller) showUpdateBanner('');
            });
          });
        }
      }).catch((err) => {
        console.warn('[사장님 톡] 서비스 워커를 등록하지 못했어요', err);
      });
    };
    // init() 이 네트워크 응답을 기다리는 사이 load 이벤트가 이미 끝났을 수 있으므로
    // readyState 를 확인해 바로 등록하거나 load 를 기다립니다.
    if (document.readyState === 'complete') doRegister();
    else window.addEventListener('load', doRegister);
  }

  /* ===================== 이벤트 연결 ===================== */
  function wireEvents() {
    /* 테마 */
    $('themeToggle').addEventListener('click', toggleTheme);
    const mtThemeToggle = $('mtThemeToggle');
    if (mtThemeToggle) mtThemeToggle.addEventListener('click', toggleTheme);

    /* ---------- v2.17.0 슼 🌴 보기 설정(글자 크기 · 포인트 색상) · 작성자 필터 · 공유 · 매장 상태 카드 · 임시저장 ---------- */
    const displayBtnPc = $('displayBtnPc');
    if (displayBtnPc) displayBtnPc.addEventListener('click', (event) => { event.stopPropagation(); toggleDisplayPanel(displayBtnPc); });
    const displayBtnMobile = $('displayBtnMobile');
    if (displayBtnMobile) displayBtnMobile.addEventListener('click', (event) => { event.stopPropagation(); toggleDisplayPanel(displayBtnMobile); });
    const displayClose = $('displayClose');
    if (displayClose) displayClose.addEventListener('click', closeDisplayPanel);
    const fontSizeDown = $('fontSizeDown');
    if (fontSizeDown) fontSizeDown.addEventListener('click', () => stepFontSize(-1));
    const fontSizeUp = $('fontSizeUp');
    if (fontSizeUp) fontSizeUp.addEventListener('click', () => stepFontSize(1));
    document.querySelectorAll('#fontSizeSteps [data-font-step]').forEach((btn) => {
      btn.addEventListener('click', () => setFontSize(Number(btn.dataset.fontStep)));
    });
    document.querySelectorAll('#accentPalette [data-accent]').forEach((btn) => {
      btn.addEventListener('click', () => setAccentTheme(btn.dataset.accent));
    });
    const displayPanelEl = $('displayPanel');
    if (displayPanelEl) displayPanelEl.addEventListener('click', (event) => event.stopPropagation());
    document.addEventListener('click', (event) => {
      const panel = $('displayPanel');
      if (!panel || panel.hidden) return;
      const t = event.target;
      if (t && t.closest && (t.closest('#displayPanel') || t.closest('#displayBtnPc') || t.closest('#displayBtnMobile'))) return;
      closeDisplayPanel();
    });
    const authorFilterClear = $('authorFilterClear');
    if (authorFilterClear) authorFilterClear.addEventListener('click', () => clearAuthorFilter());
    const sharePostBtn = $('sharePostBtn');
    if (sharePostBtn) sharePostBtn.addEventListener('click', shareCurrentPost);
    const homeStoreRefreshBtn = $('homeStoreRefreshBtn');
    if (homeStoreRefreshBtn) homeStoreRefreshBtn.addEventListener('click', () => {
      setHomeStoreFlash('');
      if (window.BOSS_STORE_CONTROL && typeof window.BOSS_STORE_CONTROL.reload === 'function') window.BOSS_STORE_CONTROL.reload();
      setTimeout(() => { try { renderHomeStoreCard(); } catch (e) { /* 무시 */ } }, 60);
    });
    const homeStoreGoBtn = $('homeStoreGoBtn');
    if (homeStoreGoBtn) homeStoreGoBtn.addEventListener('click', () => selectCategory('매장 ON·OFF'));
    /* v2.26.0 ⏰ 홈 다음 예약 배너 — 클릭 시 매장 ON·OFF 탭 예약 섹션으로 이동 */
    const homeSchedBannerEl = $('homeSchedBanner');
    if (homeSchedBannerEl) homeSchedBannerEl.addEventListener('click', () => {
      try { selectCategory('매장 ON·OFF'); } catch (e) { /* 무시 */ }
      setTimeout(() => {
        const det = $('scSchedDetails');
        if (det) det.open = true;
        const sec = $('scSchedSection');
        if (sec && typeof sec.scrollIntoView === 'function') sec.scrollIntoView({ block: 'start', behavior: 'smooth' });
      }, 140);
    });
    /* v2.23.0 ⚡ 홈 지금 매장 상태 카드 — 자주 쓰는 휴무 프리셋 버튼 */
    const homeStorePresetsEl = $('homeStorePresets');
    if (homeStorePresetsEl) homeStorePresetsEl.addEventListener('click', (event) => {
      const btn = event.target && event.target.closest ? event.target.closest('[data-home-preset]') : null;
      if (!btn) return;
      onHomeHolidayPreset(btn.dataset.homePreset, btn);
    });
    const composeDraftResume = $('composeDraftResume');
    if (composeDraftResume) composeDraftResume.addEventListener('click', () => applyComposeDraft(state.composeDraftPrompt));
    const composeDraftDiscard = $('composeDraftDiscard');
    if (composeDraftDiscard) composeDraftDiscard.addEventListener('click', discardComposeDraft);
    const composeFormEl = $('composeForm');
    if (composeFormEl) {
      const onDraftInput = () => scheduleComposeDraftSave();
      composeFormEl.addEventListener('input', onDraftInput);
      composeFormEl.addEventListener('change', onDraftInput);
    }

    /* ---------- v2.14.0 사이드바(시안 B) · 모바일 그룹 탭(시안 A) ---------- */
    const sbCollapseBtn = $('sbCollapseBtn');
    if (sbCollapseBtn) sbCollapseBtn.addEventListener('click', toggleSidebarCollapsed);
    const sbWriteBtn = $('sbWriteBtn');
    if (sbWriteBtn) sbWriteBtn.addEventListener('click', primaryWriteAction);
    const mtWriteBtn = $('mtWriteBtn');
    if (mtWriteBtn) mtWriteBtn.addEventListener('click', primaryWriteAction);
    const sbBrandHome = $('sbBrandHome');
    if (sbBrandHome) {
      sbBrandHome.addEventListener('click', (event) => {
        if (event.target && event.target.closest && event.target.closest('#sbMemoBtn')) {
          event.preventDefault();
          openMemoModal();
          return;
        }
        event.preventDefault();
        goHomeMain();
      });
    }
    const sbMemoBtn = $('sbMemoBtn');
    if (sbMemoBtn) {
      sbMemoBtn.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          event.stopPropagation();
          openMemoModal();
        }
      });
    }
    const sbInstallBtn = $('sbInstallBtn');
    if (sbInstallBtn) sbInstallBtn.addEventListener('click', () => { const p = $('installPill'); if (p) p.click(); });
    const sbLoginBtn = $('sbLoginBtn');
    if (sbLoginBtn) sbLoginBtn.addEventListener('click', () => openAuth('login'));
    const sbUser = $('sbUser');
    if (sbUser) {
      sbUser.addEventListener('click', () => { if (state.session) openAccount(); });
      sbUser.addEventListener('keydown', (event) => {
        if ((event.key === 'Enter' || event.key === ' ') && state.session) {
          event.preventDefault();
          openAccount();
        }
      });
    }
    const sbLogoutBtn = $('sbLogoutBtn');
    if (sbLogoutBtn) sbLogoutBtn.addEventListener('click', (event) => { event.stopPropagation(); logout(); });
    const groupClose = $('btGroupSheetClose');
    if (groupClose) groupClose.addEventListener('click', closeGroupSheet);
    const groupOverlay = $('btGroupOverlay');
    if (groupOverlay) {
      groupOverlay.addEventListener('click', (event) => {
        if (event.target === groupOverlay) closeGroupSheet();
      });
    }
    let layoutResizeTimer = null;
    window.addEventListener('resize', () => {
      clearTimeout(layoutResizeTimer);
      layoutResizeTimer = setTimeout(() => updateLayoutMode(), 120);
    });

    /* 상단 탭 가로 스크롤 보조 */
    setupChipScroller();

    /* 하위 메뉴 드롭다운: 바깥을 누르면 닫기 */
    document.addEventListener('pointerdown', (event) => {
      if (event.target && event.target.closest && event.target.closest('.chip-item')) return;
      closeChipDropdowns();
    });

    /* 인증 */
    $('authBtn').addEventListener('click', () => openAuth('login'));
    $('userChip').addEventListener('click', openAccount);
    $('authClose').addEventListener('click', closeAuth);
    $('authTabLogin').addEventListener('click', () => setAuthMode('login'));
    $('authTabSignup').addEventListener('click', () => setAuthMode('signup'));
    $('goSignup').addEventListener('click', () => setAuthMode('signup'));
    $('goLogin').addEventListener('click', () => setAuthMode('login'));
    /* 비밀번호 보기/숨기기(눈 아이콘) 토글 — 버튼이 나중에 추가돼도 동작하도록 위임 */
    document.addEventListener('mousedown', (event) => {
      const toggle = event.target && event.target.closest ? event.target.closest('.pw-toggle') : null;
      if (toggle) event.preventDefault(); // 클릭해도 입력칸 포커스가 풀리지 않게
    });
    document.addEventListener('click', (event) => {
      const toggle = event.target && event.target.closest ? event.target.closest('.pw-toggle') : null;
      if (!toggle) return;
      togglePasswordField(toggle, event.detail > 0);
    });
    $('loginForm').addEventListener('submit', handleLoginSubmit);
    $('signupForm').addEventListener('submit', handleSignupSubmit);
    $('secondPwModalForm').addEventListener('submit', handleSecondPwSubmit);
    $('secondPwCancel').addEventListener('click', () => closeSecondPwModal(true));
    $('secondPwInput').addEventListener('input', () => {
      $('secondPwError').textContent = '';
      $('secondPwInput').classList.remove('invalid');
    });
    $('loginId').addEventListener('input', () => { $('loginError').textContent = ''; $('loginId').classList.remove('invalid'); });
    $('loginPassword').addEventListener('input', () => { $('loginError').textContent = ''; $('loginPassword').classList.remove('invalid'); });
    const autoLoginBox = $('loginAutoLogin');
    if (autoLoginBox) {
      autoLoginBox.addEventListener('change', () => writeAutoLoginPref(Boolean(autoLoginBox.checked)));
    }
    ['signupId', 'signupNickname', 'signupPassword', 'signupPasswordConfirm', 'signupSecondPassword'].forEach((id) => {
      $(id).addEventListener('input', () => {
        $(id).classList.remove('invalid');
        if (id === 'signupSecondPassword') $('signupSecondPasswordError').textContent = '';
      });
    });
    $('signupInviteCode').addEventListener('input', () => {
      $('signupInviteCode').classList.remove('invalid');
      $('signupInviteCodeError').textContent = '';
      $('signupError').textContent = '';
    });
    $('accountClose').addEventListener('click', () => closeOverlay($('accountOverlay')));
    $('accountLogout').addEventListener('click', logout);
    /* v2.14.3 컴팩트 프로필 — '비밀번호 설정' ↔ '프로필로 돌아가기' 뷰 전환 */
    const openSecurityBtn = $('openSecurityBtn');
    if (openSecurityBtn) {
      openSecurityBtn.addEventListener('click', () => {
        setAccountSecurityView(true);
        loadAccountSecurityStatus();
        setTimeout(() => { if (!$('accountOverlay').hidden && !$('accountSecurityView').hidden) $('pwCurrent').focus({ preventScroll: true }); }, 120);
      });
    }
    const securityBackBtn = $('securityBackBtn');
    if (securityBackBtn) securityBackBtn.addEventListener('click', () => setAccountSecurityView(false));
    /* v2.14.2 프로필 보안 설정 */
    const pushEnableBtn = $('pushEnableBtn');
    if (pushEnableBtn) pushEnableBtn.addEventListener('click', enablePushNotifications);
    const pushDisableBtn = $('pushDisableBtn');
    if (pushDisableBtn) pushDisableBtn.addEventListener('click', disablePushNotifications);
    const pushPrefComments = $('pushPrefComments');
    if (pushPrefComments) pushPrefComments.addEventListener('change', updatePushPrefsFromToggles);
    const pushPrefMentions = $('pushPrefMentions');
    if (pushPrefMentions) pushPrefMentions.addEventListener('change', updatePushPrefsFromToggles);
    $('pwChangeForm').addEventListener('submit', handlePwChangeSubmit);
    $('secondPwForm').addEventListener('submit', handleSecondPwSave);
    $('secondPwClear').addEventListener('click', handleSecondPwClear);
    ['pwCurrent', 'pwNew', 'pwNewConfirm'].forEach((id) => {
      $(id).addEventListener('input', () => {
        $(id).classList.remove('invalid');
        $('pwChangeError').textContent = '';
      });
    });
    ['secondPwCurrent', 'secondPwNew'].forEach((id) => {
      $(id).addEventListener('input', () => {
        $(id).classList.remove('invalid');
        $('secondPwFormError').textContent = '';
      });
    });

    /* 회원 · 권한 관리 */
    $('roleManageBtn').addEventListener('click', openRoleModal);
    const adminBarBtn = $('adminBarBtn');
    if (adminBarBtn) adminBarBtn.addEventListener('click', openRoleModal);
    $('accountRoleBtn').addEventListener('click', () => {
      closeOverlay($('accountOverlay'));
      openRoleModal();
    });
    $('roleClose').addEventListener('click', () => closeOverlay($('roleOverlay')));
    const roleRefreshBtn = $('roleRefreshBtn');
    if (roleRefreshBtn) {
      roleRefreshBtn.addEventListener('click', () => {
        if (PREVIEW_MODE) renderRoleList();
        else loadAccountsFromServer();
      });
    }
    const roleSearchInput = $('roleSearchInput');
    if (roleSearchInput) {
      roleSearchInput.addEventListener('input', (event) => {
        state.roleQuery = event.target.value || '';
        renderRoleList();
      });
    }
    $('roleAddForm').addEventListener('submit', handleRoleAddSubmit);
    $('roleAddInput').addEventListener('input', () => {
      $('roleAddError').textContent = '';
      $('roleAddInput').classList.remove('invalid');
    });
    $('roleList').addEventListener('click', async (event) => {
      const btn = event.target.closest('button[data-role-action]');
      if (!btn || btn.disabled) return;
      const userId = btn.dataset.userId;
      const action = btn.dataset.roleAction;
      btn.disabled = true;
      try {
        if (action === 'set') {
          const res = await changeRoleAction(userId, btn.dataset.roleValue || 'member');
          if (!res.ok) toast(roleFailureMessage(res.reason), 'error');
        } else if (action === 'grant') {
          const res = await grantAdminRole(userId);
          if (!res.ok) toast(roleFailureMessage(res.reason), 'error');
        } else if (action === 'revoke') {
          const res = await revokeAdminRole(userId);
          if (!res.ok) toast(roleFailureMessage(res.reason), 'error');
        } else if (action === 'kick') {
          requestKickAccount(userId, btn.dataset.nickname || '');
        } else if (action === 'sub-save' || action === 'sub-extend' || action === 'sub-expire') {
          await handleSubscriptionAction(action, btn);
        } else if (action === 'note-edit') {
          state.adminNoteEditing = state.adminNoteEditing === userId ? null : userId;
          renderRoleList();
        } else if (action === 'note-cancel') {
          state.adminNoteEditing = null;
          renderRoleList();
        } else if (action === 'note-save') {
          await saveAdminNote(userId);
        } else if (action === 'payroll-save') {
          await saveAdminPayroll(userId, btn);
        } else if (action === 'payslip') {
          openAdminPayslip(userId);
        } else if (action === 'att-toggle') {
          state.adminAttOpen = state.adminAttOpen === userId ? null : userId;
          setAttCalOpenPref('memberOpen', state.adminAttOpen || '');
          if (state.adminAttOpen) {
            const cur = adminMemberCalOf(userId);
            const ym = (cur && cur.ym) || attCalNowYm();
            if (!cur || cur.ym !== ym || (!cur.loaded && !cur.loading)) await loadAdminMemberCalendar(userId, ym);
            else renderRoleList();
          } else {
            renderRoleList();
          }
        } else if (action === 'sessions-toggle') {
          if (state.adminSessions[userId]) {
            const next = Object.assign({}, state.adminSessions);
            delete next[userId];
            state.adminSessions = next;
            renderRoleList();
          } else {
            await loadAdminSessions(userId);
          }
        } else if (action === 'session-revoke') {
          await revokeAdminSession(userId, btn.dataset.sessionId, btn.dataset.device || '');
        } else if (action === 'sessions-revoke-all') {
          requestRevokeAllAdminSessions(userId, btn.dataset.nickname || '');
        }
      } finally {
        btn.disabled = false;
      }
    });
    /* v2.24.0 ⏱️ 출퇴근 · 🛡️ 로그인 기기 · 🎟️ 가입코드 · 📣 전체 공지 */
    document.querySelectorAll('[data-att-toggle]').forEach((b) => b.addEventListener('click', () => toggleAttendance(b)));
    /* v2.27.0 📅 출퇴근 달력 — 홈 토글 · 전체 출퇴근 접이식 섹션 · 달력 월 이동/날짜 선택 */
    const homeAttCalToggle = $('homeAttCalToggle');
    if (homeAttCalToggle) {
      homeAttCalToggle.addEventListener('click', () => {
        state.attCalHomeOpen = !state.attCalHomeOpen;
        setAttCalOpenPref('home', state.attCalHomeOpen);
        if (state.attCalHomeOpen) {
          const curYm = attCalNowYm();
          const cal = state.attCal || {};
          if (!cal.ym || !cal.loaded || cal.ym !== curYm) {
            if (!cal.ym || cal.ym !== curYm) {
              state.attCal = { ym: curYm, selected: kstTodayStr(), items: [], loading: false, error: '', loaded: false };
            }
            loadSelfAttCalendar(curYm);
          } else {
            renderAttCalendars();
          }
        } else {
          renderAttCalendars();
        }
      });
    }
    const profAttCalToggle = $('profileAttCalToggle');
    if (profAttCalToggle) {
      profAttCalToggle.addEventListener('click', () => {
        state.attCalProfileOpen = !(state.attCalProfileOpen !== false);
        setAttCalOpenPref('profile', state.attCalProfileOpen);
        if (state.attCalProfileOpen) {
          const cal = state.attCal || {};
          if (!cal.ym) {
            state.attCal = { ym: attCalNowYm(), selected: kstTodayStr(), items: [], loading: true, error: '', loaded: false, payroll: (state.attendance && state.attendance.payroll) || null };
            loadSelfAttCalendar(attCalNowYm());
          } else if (!cal.loaded && !cal.loading) {
            loadSelfAttCalendar(cal.ym);
          } else {
            renderAttCalendars();
          }
        } else {
          renderAttCalendars();
        }
      });
    }
    const adminAllAttSec = $('adminAllAttSection');
    if (adminAllAttSec) {
      adminAllAttSec.addEventListener('toggle', () => {
        state.adminAllAtt.open = adminAllAttSec.open;
        setAttCalOpenPref('adminAll', adminAllAttSec.open);
        if (!adminAllAttSec.open) { updateAdminAllAttSummary(); return; }
        if (!state.session || !isAdminUser()) return;
        ensureAdminAllCalendarLoaded();
      });
    }
    document.addEventListener('click', (event) => {
      const el = event.target && event.target.closest
        ? event.target.closest('[data-att-cal-nav],[data-att-cal-today],[data-att-cal-day]') : null;
      if (!el || el.disabled) return;
      const scope = el.dataset.attCalScope || '';
      const userId = el.dataset.attCalUser || '';
      const curYmNow = attCalNowYm();
      if (el.dataset.attCalNav) {
        const delta = Number(el.dataset.attCalNav) || 0;
        if (!delta) return;
        if (scope === 'self') {
          const curYm = (state.attCal && state.attCal.ym) || curYmNow;
          const nextYm = attCalYmAdd(curYm, delta);
          if (nextYm > curYmNow) return;
          state.attCal = Object.assign({}, state.attCal, { ym: nextYm, selected: nextYm === curYmNow ? kstTodayStr() : null });
          loadSelfAttCalendar(nextYm);
        } else if (scope === 'adminAll') {
          const curYm = state.adminAllAtt.ym || curYmNow;
          const nextYm = attCalYmAdd(curYm, delta);
          if (nextYm > curYmNow) return;
          state.adminAllAtt = Object.assign({}, state.adminAllAtt, { ym: nextYm, selected: nextYm === curYmNow ? kstTodayStr() : null });
          loadAdminAllCalendar(nextYm);
        } else if (scope === 'adminMember' && userId) {
          const cur = adminMemberCalOf(userId) || {};
          const curYm = cur.ym || curYmNow;
          const nextYm = attCalYmAdd(curYm, delta);
          if (nextYm > curYmNow) return;
          state.adminAttCal = Object.assign({}, state.adminAttCal, { [userId]: Object.assign({}, cur, { ym: nextYm, selected: nextYm === curYmNow ? kstTodayStr() : null, items: [], loading: true, error: '', loaded: false }) });
          loadAdminMemberCalendar(userId, nextYm);
        }
        return;
      }
      if (el.dataset.attCalToday) {
        if (scope === 'self') {
          if (((state.attCal && state.attCal.ym) || curYmNow) === curYmNow) {
            state.attCal = Object.assign({}, state.attCal, { ym: curYmNow, selected: kstTodayStr() });
            renderAttCalendars();
          } else {
            state.attCal = Object.assign({}, state.attCal, { ym: curYmNow, selected: kstTodayStr(), items: [], loading: true, error: '', loaded: false });
            loadSelfAttCalendar(curYmNow);
          }
        } else if (scope === 'adminAll') {
          if ((state.adminAllAtt.ym || curYmNow) === curYmNow) {
            state.adminAllAtt = Object.assign({}, state.adminAllAtt, { selected: kstTodayStr() });
            renderAdminAllCalendar();
          } else {
            state.adminAllAtt = Object.assign({}, state.adminAllAtt, { ym: curYmNow, selected: kstTodayStr(), items: [], loading: true, error: '', loaded: false });
            loadAdminAllCalendar(curYmNow);
          }
        } else if (scope === 'adminMember' && userId) {
          const cur = adminMemberCalOf(userId) || {};
          if ((cur.ym || curYmNow) === curYmNow) {
            state.adminAttCal = Object.assign({}, state.adminAttCal, { [userId]: Object.assign({}, cur, { selected: kstTodayStr() }) });
            renderRoleList();
          } else {
            state.adminAttCal = Object.assign({}, state.adminAttCal, { [userId]: Object.assign({}, cur, { ym: curYmNow, selected: kstTodayStr(), items: [], loading: true, error: '', loaded: false }) });
            loadAdminMemberCalendar(userId, curYmNow);
          }
        }
        return;
      }
      if (el.dataset.attCalDay) {
        const dateStr = el.dataset.attCalDay;
        if (scope === 'self') {
          state.attCal = Object.assign({}, state.attCal, { selected: dateStr });
          renderAttCalendars();
        } else if (scope === 'adminAll') {
          state.adminAllAtt = Object.assign({}, state.adminAllAtt, { selected: dateStr });
          renderAdminAllCalendar();
        } else if (scope === 'adminMember' && userId) {
          const cur = adminMemberCalOf(userId) || {};
          state.adminAttCal = Object.assign({}, state.adminAttCal, { [userId]: Object.assign({}, cur, { selected: dateStr }) });
          renderRoleList();
        }
      }
    });
    /* v2.28.0 💰 출퇴근 기록 수정/삭제/추가 · CSV · 급여명세서 버튼 */
    document.addEventListener('click', (event) => {
      const el = event.target && event.target.closest
        ? event.target.closest('[data-att-edit],[data-att-del],[data-att-add],[data-att-csv]') : null;
      if (!el || el.disabled) return;
      const scope = el.dataset.attScope || el.dataset.attCalScope || 'adminAll';
      const userId = el.dataset.attCalUser || '';
      if (el.dataset.attCsv) { downloadAttCsv(); return; }
      if (el.dataset.attAdd) { openAttEdit('add', { scope, userId, date: el.dataset.attAdd }); return; }
      if (el.dataset.attEdit) {
        const rec = findAttRecord(scope, userId, el.dataset.attEdit);
        if (rec) openAttEdit('edit', { scope, userId, date: el.dataset.attDate || rec.work_date, record: rec });
        return;
      }
      if (el.dataset.attDel) {
        const rec = findAttRecord(scope, userId, el.dataset.attDel);
        if (rec) requestDeleteAttendance(scope, userId, rec);
      }
    });
    const attEditFormEl = $('attEditForm');
    if (attEditFormEl) attEditFormEl.addEventListener('submit', handleAttEditSubmit);
    ['attEditClose', 'attEditCancel'].forEach((id) => {
      const b = $(id);
      if (b) b.addEventListener('click', closeAttEdit);
    });
    const payslipCloseEl = $('payslipClose');
    if (payslipCloseEl) payslipCloseEl.addEventListener('click', () => closeOverlay($('payslipOverlay')));
    const payslipPrintEl = $('payslipPrintBtn');
    if (payslipPrintEl) payslipPrintEl.addEventListener('click', () => { try { window.print(); } catch (e) { /* 무시 */ } });
    const profilePayslipBtnEl = $('profilePayslipBtn');
    if (profilePayslipBtnEl) profilePayslipBtnEl.addEventListener('click', openSelfPayslip);
    const revokeOtherBtn = $('revokeOtherSessionsBtn');
    if (revokeOtherBtn) revokeOtherBtn.addEventListener('click', revokeOtherSessions);
    const mySessionsListEl = $('mySessionsList');
    if (mySessionsListEl) {
      mySessionsListEl.addEventListener('click', (event) => {
        const b = event.target.closest('button[data-session-action]');
        if (!b) return;
        if (b.dataset.sessionAction === 'logout-current') { logout(); return; }
        if (b.dataset.sessionAction === 'revoke') revokeMySession(b.dataset.sessionId, b.dataset.device || '');
      });
    }
    const roleTabsEl = $('roleTabs');
    if (roleTabsEl) {
      roleTabsEl.addEventListener('click', (event) => {
        const b = event.target.closest('.role-tab[data-role-tab]');
        if (!b) return;
        setRoleTab(b.dataset.roleTab);
      });
    }
    const signupCodeFormEl = $('signupCodeForm');
    if (signupCodeFormEl) signupCodeFormEl.addEventListener('submit', createSignupCodeFromForm);
    const signupCodeGenBtn = $('signupCodeGenBtn');
    if (signupCodeGenBtn) signupCodeGenBtn.addEventListener('click', () => { const i = $('signupCodeInput'); if (i) i.value = genNumericCode(6); });
    const signupCodeInputEl = $('signupCodeInput');
    if (signupCodeInputEl) signupCodeInputEl.addEventListener('input', () => { const e = $('signupCodeError'); if (e) e.textContent = ''; });
    const signupCodeCopyBtn = $('signupCodeCopyBtn');
    if (signupCodeCopyBtn) signupCodeCopyBtn.addEventListener('click', async () => {
      const v = state.signupCodeCreated || '';
      if (!v) return;
      try { await navigator.clipboard.writeText(v); toast('가입코드를 복사했어요'); }
      catch (e) { toast('복사하지 못했어요. 코드를 직접 적어 주세요.', 'error'); }
    });
    const signupCodeListEl = $('signupCodeList');
    if (signupCodeListEl) signupCodeListEl.addEventListener('click', (event) => {
      const b = event.target.closest('button[data-code-action="delete"]');
      if (!b) return;
      deleteSignupCode(b.dataset.codeId, b.dataset.codePreview || '');
    });
    const siteNoticeFormEl = $('siteNoticeForm');
    if (siteNoticeFormEl) siteNoticeFormEl.addEventListener('submit', saveSiteNoticeFromForm);
    const siteNoticeResetBtn = $('siteNoticeResetBtn');
    if (siteNoticeResetBtn) siteNoticeResetBtn.addEventListener('click', noticeFormReset);
    const siteNoticeBodyEl = $('siteNoticeBody');
    if (siteNoticeBodyEl) siteNoticeBodyEl.addEventListener('input', () => { const e = $('siteNoticeError'); if (e) e.textContent = ''; });
    const siteNoticeListEl = $('siteNoticeList');
    if (siteNoticeListEl) siteNoticeListEl.addEventListener('click', (event) => {
      const b = event.target.closest('button[data-notice-action]');
      if (!b) return;
      if (b.dataset.noticeAction === 'edit') editSiteNotice(b.dataset.noticeId);
      else if (b.dataset.noticeAction === 'delete') deleteSiteNoticeById(b.dataset.noticeId);
    });
    const noticePopupOkEl = $('noticePopupOk');
    if (noticePopupOkEl) noticePopupOkEl.addEventListener('click', ackNotice);

    $('baeminLockLogin').addEventListener('click', () => openAuth('login'));
    $('coupangLockLogin').addEventListener('click', () => openAuth('login'));

    /* 리뷰 자동 답글 (구독권) */
    const reviewTonesEl = $('reviewTones');
    if (reviewTonesEl) {
      reviewTonesEl.addEventListener('click', (event) => {
        const b = event.target && event.target.closest ? event.target.closest('.review-tone-btn') : null;
        if (!b) return;
        reviewTonesEl.querySelectorAll('.review-tone-btn').forEach((x) => {
          const on = x === b;
          x.classList.toggle('is-active', on);
          x.setAttribute('aria-checked', String(on));
        });
      });
    }
    const reviewEnabledEl = $('reviewAutoEnabled');
    if (reviewEnabledEl) reviewEnabledEl.addEventListener('change', updateReviewSwitchUI);
    const reviewAccountListEl = $('reviewAccountList');
    if (reviewAccountListEl) {
      reviewAccountListEl.addEventListener('click', (event) => {
        const del = event.target && event.target.closest ? event.target.closest('[data-review-account-del]') : null;
        if (del) { removeReviewAccountRow(del); return; }
        const fetchBtn = event.target && event.target.closest ? event.target.closest('[data-review-account-fetch]') : null;
        if (fetchBtn) {
          fetchStoresFromWorker(fetchBtn.closest('[data-review-account]'));
          return;
        }
      });
      reviewAccountListEl.addEventListener('change', (event) => {
        const t = event.target;
        if (!t) return;
        if (t.matches && t.matches('[data-review-account-sis], [data-review-account-platform]')) updateReviewAccountUI();
      });
      reviewAccountListEl.addEventListener('input', (event) => {
        const t = event.target;
        if (!t) return;
        const row = t.closest ? t.closest('[data-review-account]') : null;
        if (row) row.classList.remove('is-invalid');
      });
    }
    const reviewAccountAddBtnEl = $('reviewAccountAddBtn');
    if (reviewAccountAddBtnEl) reviewAccountAddBtnEl.addEventListener('click', addReviewAccountRow);
    const reviewConsentOpenBtnEl = $('reviewConsentOpenBtn');
    if (reviewConsentOpenBtnEl) reviewConsentOpenBtnEl.addEventListener('click', openConsentModal);
    const consentCloseBtnEl = $('consentCloseBtn');
    if (consentCloseBtnEl) consentCloseBtnEl.addEventListener('click', closeConsentModal);
    const consentAgreeBtnEl = $('consentAgreeBtn');
    if (consentAgreeBtnEl) {
      consentAgreeBtnEl.addEventListener('click', () => {
        const cb = $('reviewConsentAgree');
        if (cb) cb.checked = true;
        hideConsentError();
        closeConsentModal();
        toast('계정 연동 및 유의사항에 동의했어요');
      });
    }
    const reviewConsentAgreeEl = $('reviewConsentAgree');
    if (reviewConsentAgreeEl) {
      reviewConsentAgreeEl.addEventListener('change', () => {
        if (reviewConsentAgreeEl.checked) hideConsentError();
      });
    }
    const reviewSaveBtnEl = $('reviewAutoSaveBtn');
    if (reviewSaveBtnEl) reviewSaveBtnEl.addEventListener('click', () => saveReviewAutoSettings());
    const subCloseBtnEl = $('subCloseBtn');
    if (subCloseBtnEl) subCloseBtnEl.addEventListener('click', () => closeOverlay($('subOverlay')));
    const subGoBtnEl = $('subGoBtn');
    if (subGoBtnEl) subGoBtnEl.addEventListener('click', () => closeOverlay($('subOverlay')));
    const combinedLockLogin = $('combinedLockLogin');
    if (combinedLockLogin) combinedLockLogin.addEventListener('click', () => openAuth('login'));

    /* 게시판 관리 (관리자) */
    const boardManageBtn = $('boardManageBtn');
    if (boardManageBtn) boardManageBtn.addEventListener('click', openBoardModal);
    const adminBarBoardBtn = $('adminBarBoardBtn');
    if (adminBarBoardBtn) adminBarBoardBtn.addEventListener('click', openBoardModal);
    /* v2.14.3 휴지통 (최고 관리자 전용) */
    const adminBarTrashBtn = $('adminBarTrashBtn');
    if (adminBarTrashBtn) adminBarTrashBtn.addEventListener('click', () => selectCategory(TRASH_TAB));
    const trashEmptyBtn = $('trashEmptyBtn');
    if (trashEmptyBtn) trashEmptyBtn.addEventListener('click', requestEmptyTrash);
    $('boardClose').addEventListener('click', () => closeOverlay($('boardOverlay')));
    const submenuCloseBtn = $('submenuClose');
    if (submenuCloseBtn) submenuCloseBtn.addEventListener('click', closeSubmenuSheet);
    $('boardRefreshBtn').addEventListener('click', () => loadBoards({ spinner: true }));
    $('boardAddForm').addEventListener('submit', handleBoardAddSubmit);
    $('boardNameInput').addEventListener('input', () => {
      $('boardAddError').textContent = '';
      $('boardNameInput').classList.remove('invalid');
    });
    $('boardDescInput').addEventListener('input', () => {
      $('boardAddError').textContent = '';
    });
    /* v2.15.0 게시판 추가 폼: 최대 이미지 개수 스테퍼 */
    ['boardMaxImagesMinus', 'boardMaxImagesPlus'].forEach((id) => {
      const b = $(id);
      if (!b) return;
      b.addEventListener('click', () => {
        const input = $('boardMaxImagesInput');
        if (!input || input.disabled) return;
        const cur = Number(input.value) || 5;
        input.value = String(Math.max(1, Math.min(MAX_BOARD_IMAGES, cur + (id === 'boardMaxImagesPlus' ? 1 : -1))));
        $('boardAddError').textContent = '';
      });
    });
    const boardMaxInput = $('boardMaxImagesInput');
    if (boardMaxInput) boardMaxInput.addEventListener('input', () => { $('boardAddError').textContent = ''; });
    ['boardReadRoleInput', 'boardWriteRoleInput', 'boardCommentRoleInput'].forEach((id) => {
      const el = $(id);
      if (el) el.addEventListener('change', () => { $('boardAddError').textContent = ''; });
    });
    $('boardList').addEventListener('click', handleBoardListClick);
    $('boardList').addEventListener('change', (event) => {
      const sel = event.target && event.target.closest ? event.target.closest('select[data-board-parent]') : null;
      if (!sel || sel.disabled) return;
      changeBoardParent(sel.dataset.boardParent, sel.value);
    });
    const boardFixedList = $('boardFixedList');
    if (boardFixedList) boardFixedList.addEventListener('click', handleBoardListClick);
    const boardOverlayEl = $('boardOverlay');
    if (boardOverlayEl) {
      boardOverlayEl.addEventListener('submit', handleBoardRenameSubmit);
      boardOverlayEl.addEventListener('submit', handleBoardSettingsSubmit);
      boardOverlayEl.addEventListener('input', (event) => {
        const t = event.target;
        if (!t || !t.classList || !t.classList.contains('board-rename-input')) return;
        t.classList.remove('invalid');
        const form = t.closest('.board-rename-form');
        const err = form && form.querySelector('[data-board-rename-error]');
        if (err) err.textContent = '';
      });
    }

    /* 검색 (일반 검색창 · 레시피 전용 검색창은 같은 검색어를 공유) */
    // v2.25.0: searchTimer 는 🔍 최근 검색어 칩 클릭 때도 취소할 수 있게 바깥 스코프 변수를 씁니다
    searchTimer = null;
    const setQueryNow = (value) => {
      state.query = value;
      renderFeed({ animate: false });
    };
    const scheduleQuery = (value) => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => setQueryNow(value), 110);
    };
    const mirrorSearchValue = (value) => {
      const main = $('searchInput');
      const rec = $('recipeSearchInput');
      if (main && main.value !== value) main.value = value;
      if (rec && rec.value !== value) rec.value = value;
      $('searchClear').hidden = !value;
      $('recipeSearchClear').hidden = !value;
    };
    $('searchInput').addEventListener('input', (event) => {
      const value = event.target.value;
      mirrorSearchValue(value);
      scheduleQuery(value);
    });
    $('searchClear').addEventListener('click', () => {
      clearTimeout(searchTimer);
      mirrorSearchValue('');
      setQueryNow('');
      $('searchInput').focus();
      openRecentSearch();
    });
    $('recipeSearchInput').addEventListener('input', (event) => {
      const value = event.target.value;
      mirrorSearchValue(value);
      scheduleQuery(value);
    });
    $('recipeSearchClear').addEventListener('click', () => {
      clearTimeout(searchTimer);
      mirrorSearchValue('');
      setQueryNow('');
      $('recipeSearchInput').focus();
      openRecentSearch();
    });

    /* ---------- v2.25.0 🔍 최근 검색어 (최대 8개 · localStorage 'bossTalk.recentSearch.v1') ----------
       · 검색창에 포커스하면 최근 검색어 칩(개별 ✕ · 전체 삭제) 표시
       · 검색 실행(Enter) 시 저장(중복 제거 · 최신 순) · 칩을 누르면 즉시 그 검색어로 검색 */
    const recentPanel = $('recentSearchPanel');
    const anchorRecentPanel = (input) => {
      if (!recentPanel || !input) return;
      const host = (input.closest && (input.closest('.recipe-search') || input.closest('.search-box'))) || null;
      if (host && recentPanel.parentNode !== host) host.append(recentPanel);
    };
    ['searchInput', 'recipeSearchInput'].forEach((id) => {
      const input = $(id);
      if (!input) return;
      input.addEventListener('focus', () => { anchorRecentPanel(input); openRecentSearch(); });
      input.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          const v = String(input.value || '');
          clearTimeout(searchTimer);
          mirrorSearchValue(v);
          addRecentSearch(v);
          closeRecentSearch();
          setQueryNow(v);
        } else if (event.key === 'Escape') {
          closeRecentSearch();
        }
      });
      input.addEventListener('search', () => {
        const v = String(input.value || '').trim();
        if (v) addRecentSearch(v);
      });
    });
    if (recentPanel) recentPanel.addEventListener('mousedown', (event) => event.preventDefault());
    const recentClearAll = $('recentSearchClearAll');
    if (recentClearAll) recentClearAll.addEventListener('click', () => { clearRecentSearch(); });
    document.addEventListener('click', (event) => {
      if (!state.recentSearchOpen) return;
      const t = event.target;
      if (t && t.closest && (t.closest('#recentSearchPanel') || t.closest('.search-box') || t.closest('.recipe-search'))) return;
      closeRecentSearch();
    });

    /* ---------- v2.25.0 🔄 자동 새로고침 토글 · 배너 · 🌙 방해금지 시간 입력 ---------- */
    const autoRefreshToggleBtn = $('autoRefreshToggle');
    if (autoRefreshToggleBtn) autoRefreshToggleBtn.addEventListener('click', () => toggleAutoRefresh());
    const newPostsRefreshBtn = $('newPostsRefreshBtn');
    if (newPostsRefreshBtn) newPostsRefreshBtn.addEventListener('click', () => { applyNewPostsRefresh(); });
    ['quietHoursEnabled', 'quietStart', 'quietEnd'].forEach((id) => {
      const el = $(id);
      if (!el) return;
      el.addEventListener('change', onQuietHoursChanged);
    });
    $('recipeWriteBtn').addEventListener('click', () => openRecipeCompose());

    /* 글쓰기 / 자료실 진입 */
    $('headerWriteBtn').addEventListener('click', primaryWriteAction);
    $('fabWrite').addEventListener('click', primaryWriteAction);
    $('emptyWriteBtn').addEventListener('click', primaryWriteAction);
    $('resourceOpenBtn').addEventListener('click', openResourceCompose);

    /* 글쓰기 시트 */
    $('composeClose').addEventListener('click', closeCompose);
    $('composeCancel').addEventListener('click', closeCompose);
    $('composeForm').addEventListener('submit', handleComposeSubmit);
    $('composeFileInput').addEventListener('change', (event) => handleFilePicked('compose', event.target.files));
    /* v2.15.0: 다중 이미지 업로더 · 링크 · 개별 권한 */
    const composeImageInput = $('composeImageInput');
    if (composeImageInput) composeImageInput.addEventListener('change', (event) => handleComposeImagesPicked(event.target.files));
    const composeImageAddLabel = $('composeImageAddLabel');
    if (composeImageAddLabel) {
      composeImageAddLabel.addEventListener('click', (event) => {
        if (state.composeImages.length >= composeImageCap()) {
          event.preventDefault();
          const err = $('composeImageError');
          if (err) err.textContent = `이미지는 최대 ${composeImageCap()}장까지 올릴 수 있어요.`;
        }
      });
    }
    const composeReadSel = $('composeReadRole');
    if (composeReadSel) composeReadSel.addEventListener('change', () => {
      state.composeReadRole = composeReadSel.value || '';
      syncComposePermissionUI();
    });
    const composeCommentSel = $('composeCommentRole');
    if (composeCommentSel) composeCommentSel.addEventListener('change', () => {
      state.composeCommentRole = composeCommentSel.value || '';
      syncComposePermissionUI();
    });
    ['composeLinkUrl', 'composeLinkLabel'].forEach((id) => {
      const el = $(id);
      if (!el) return;
      el.addEventListener('input', () => {
        el.classList.remove('invalid');
        const err = $(id === 'composeLinkUrl' ? 'composeLinkUrlError' : 'composeLinkLabelError');
        if (err) err.textContent = '';
        updateComposeLinkPreview();
      });
    });
    /* v2.15.0: 채팅 게시판 한줄 전송 */
    const chatComposerForm = $('chatComposer');
    if (chatComposerForm) chatComposerForm.addEventListener('submit', handleChatSend);
    /* v2.15.0: 이미지 라이트박스 */
    const lightboxEl = $('lightboxOverlay');
    if (lightboxEl) {
      $('lightboxClose').addEventListener('click', closeLightbox);
      $('lightboxPrev').addEventListener('click', (event) => { event.stopPropagation(); stepLightbox(-1); });
      $('lightboxNext').addEventListener('click', (event) => { event.stopPropagation(); stepLightbox(1); });
      lightboxEl.addEventListener('click', (event) => {
        if (event.target === lightboxEl) closeLightbox();
      });
      const lbStage = $('lightboxStage');
      if (lbStage) lbStage.addEventListener('click', (event) => { if (event.target === lbStage) closeLightbox(); });
    }
    /* v2.15.0: 메인 히어로 문구 수정 (관리자 전용) */
    ['heroEditBtn', 'heroEditBtnPc'].forEach((id) => {
      const b = $(id);
      if (b) b.addEventListener('click', (event) => { event.stopPropagation(); openSiteSettings(); });
    });
    const ssClose = $('ssClose');
    if (ssClose) ssClose.addEventListener('click', () => closeOverlay($('siteSettingsOverlay')));
    const ssCancel = $('ssCancel');
    if (ssCancel) ssCancel.addEventListener('click', () => closeOverlay($('siteSettingsOverlay')));
    const ssSave = $('ssSave');
    if (ssSave) ssSave.addEventListener('click', saveSiteSettingsFromModal);
    const ssDefaults = $('ssDefaults');
    if (ssDefaults) ssDefaults.addEventListener('click', () => { fillSiteSettingsDefaults(); saveSiteSettingsFromModal(); });
    ['ssEyebrow', 'ssTitle', 'ssAccent', 'ssRest', 'ssDesc'].forEach((id) => {
      const el = $(id);
      if (el) el.addEventListener('input', () => { const err = $('ssError'); if (err) err.textContent = ''; });
    });
    $('postTitle').addEventListener('input', () => {
      $('postTitle').classList.remove('invalid');
      $('postTitleError').textContent = '';
      updateCounters();
    });
    $('postBody').addEventListener('input', () => {
      $('postBody').classList.remove('invalid');
      $('postBodyError').textContent = '';
      updateCounters();
    });
    /* v2.14.1 글쓰기 모달 — 카테고리별 전용 입력(레시피 행 · 원가율 간단 계산) */
    const composeRecipeAdd = $('composeRecipeAddRow');
    if (composeRecipeAdd) composeRecipeAdd.addEventListener('click', () => addRecipeRow(null, COMPOSE_RECIPE_CTX));
    const composeCalcFill = $('composeCalcFillBtn');
    if (composeCalcFill) composeCalcFill.addEventListener('click', fillComposeFromCalc);
    ['composeCalcSale', 'composeCalcCost'].forEach((id) => {
      const el = $(id);
      if (el) el.addEventListener('input', updateComposeCalcSummary);
    });
    const composeCalcOpen = $('composeCalcOpenBtn');
    if (composeCalcOpen) {
      composeCalcOpen.addEventListener('click', () => {
        closeCompose();
        selectCategory('원가율 계산');
      });
    }

    /* 자료실 업로드 시트 */
    $('resourceClose').addEventListener('click', closeResource);
    $('resourceCancel').addEventListener('click', closeResource);
    $('resourceForm').addEventListener('submit', handleResourceSubmit);
    $('resourceFileInput').addEventListener('change', (event) => handleFilePicked('resource', event.target.files));
    $('resourceTitleInput').addEventListener('input', () => {
      $('resourceTitleInput').classList.remove('invalid');
      $('resourceTitleError').textContent = '';
      updateResourceCounters();
    });
    $('resourceDesc').addEventListener('input', () => {
      $('resourceDesc').classList.remove('invalid');
      $('resourceDescError').textContent = '';
      updateResourceCounters();
    });

    /* 레시피 쓰기 / 수정 시트 */
    $('recipeClose').addEventListener('click', closeRecipeCompose);
    $('recipeCancel').addEventListener('click', closeRecipeCompose);
    $('recipeForm').addEventListener('submit', handleRecipeSubmit);
    $('recipeAddRow').addEventListener('click', () => addRecipeRow());
    $('recipeFileInput').addEventListener('change', (event) => handleFilePicked('recipe', event.target.files));
    $('recipeTitle').addEventListener('input', () => {
      $('recipeTitle').classList.remove('invalid');
      $('recipeTitleError').textContent = '';
      updateRecipeCounters();
    });
    $('recipeMemo').addEventListener('input', () => {
      $('recipeMemo').classList.remove('invalid');
      $('recipeMemoError').textContent = '';
      updateRecipeCounters();
    });
    $('recipeRows').addEventListener('input', (event) => {
      const t = event.target;
      if (t && t.classList) t.classList.remove('invalid');
      $('recipeItemsError').textContent = '';
    });
    $('recipeRows').addEventListener('change', () => { $('recipeItemsError').textContent = ''; });

    /* 상세 화면 */
    $('backBtn').addEventListener('click', returnToList);
    $('deletePostBtn').addEventListener('click', requestDeletePost);
    $('editPostBtn').addEventListener('click', () => {
      const d = state.detail;
      if (!d || !d.post) return;
      if (!state.session) {
        requireLogin(() => openRecipeCompose({ editId: d.post.id }));
        return;
      }
      if (!canDelete(d.post)) {
        toast('작성자만 수정할 수 있어요.', 'error');
        return;
      }
      if (isRecipePost(d.post)) {
        openRecipeCompose({ post: d.post });
      } else {
        // v2.15.0: 일반·이미지·링크·채팅 글도 글쓰기 모달에서 수정 (이미지·링크·개별 권한 포함)
        openCompose({ editPost: d.post });
      }
    });

    /* 삭제 확인 */
    $('confirmCancel').addEventListener('click', closeConfirm);
    $('confirmOk').addEventListener('click', runConfirmAction);

    /* 오버레이 바깥 클릭 */
    [
      ['composeOverlay', closeCompose],
      ['resourceOverlay', closeResource],
      ['recipeOverlay', closeRecipeCompose],
      ['authOverlay', closeAuth],
      ['secondPwOverlay', () => closeSecondPwModal(true)],
      ['accountOverlay', () => closeOverlay($('accountOverlay'))],
      ['roleOverlay', () => closeOverlay($('roleOverlay'))],
      ['boardOverlay', () => closeOverlay($('boardOverlay'))],
      ['submenuOverlay', closeSubmenuSheet],
      ['installOverlay', () => closeOverlay($('installOverlay'))],
      ['memoOverlay', () => closeOverlay($('memoOverlay'))],
      ['compOverlay', closeCompetitorPopup],
      ['subOverlay', () => closeOverlay($('subOverlay'))],
      ['consentOverlay', closeConsentModal],
      ['siteSettingsOverlay', () => closeOverlay($('siteSettingsOverlay'))],
      ['confirmOverlay', closeConfirm]
    ].forEach(([id, fn]) => {
      $(id).addEventListener('click', (event) => {
        if (event.target === $(id)) fn();
      });
    });

    /* 브랜드 홈(김경영 요리연구소) · 대문 제목 → 현재 등급의 메인 화면으로
       · 단, 왼쪽 주황 말풍선 아이콘(.brand-mark)은 메모장 모달 오픈 */
    $('brandHome').addEventListener('click', (event) => {
      if (event.target && event.target.closest && event.target.closest('#brandMemoBtn')) {
        event.preventDefault();
        openMemoModal();
        return;
      }
      event.preventDefault();
      goHomeMain();
    });
    const brandMemoBtn = $('brandMemoBtn');
    if (brandMemoBtn) {
      brandMemoBtn.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          event.stopPropagation();
          openMemoModal();
        }
      });
    }

    /* 메모장 모달 */
    const memoOverlayEl = $('memoOverlay');
    if (memoOverlayEl) {
      $('memoClose').addEventListener('click', () => closeOverlay(memoOverlayEl));
      $('memoCancelBtn').addEventListener('click', memoResetForm);
      $('memoNewBtn').addEventListener('click', () => startMemoForm(null));
      $('memoForm').addEventListener('submit', handleMemoSubmit);
      $('memoTitleInput').addEventListener('input', () => {
        $('memoTitleInput').classList.remove('invalid');
        $('memoError').textContent = '';
      });
      $('memoBodyInput').addEventListener('input', () => {
        $('memoBodyInput').classList.remove('invalid');
        $('memoError').textContent = '';
      });
      $('memoFilter').addEventListener('click', (event) => {
        const chip = event.target && event.target.closest ? event.target.closest('[data-memo-filter]') : null;
        if (!chip || !memoRoleIsOwner()) return;
        state.memoFilter = chip.dataset.memoFilter === 'mine' ? 'mine' : 'all';
        renderMemoList();
      });
      $('memoList').addEventListener('click', (event) => {
        const btn = event.target && event.target.closest ? event.target.closest('[data-memo-action]') : null;
        if (!btn) return;
        const memo = findMemoById(btn.dataset.memoId);
        if (!memo) return;
        if (btn.dataset.memoAction === 'edit') startMemoForm(memo);
        else if (btn.dataset.memoAction === 'delete') requestDeleteMemo(memo);
      });
    }

    /* 경쟁 매장 순위 팝업 */
    const compOverlayEl = $('compOverlay');
    if (compOverlayEl) {
      $('compCloseX').addEventListener('click', closeCompetitorPopup);
      $('compCloseBtn').addEventListener('click', closeCompetitorPopup);
      $('compHideBtn').addEventListener('click', () => {
        try { localStorage.setItem(COMP_HIDE_KEY, String(Date.now() + COMP_HIDE_MS)); } catch (e) { /* 무시 */ }
        state.compAutoHandled = true;
        closeCompetitorPopup();
        toast('24시간 동안 이 팝업을 다시 띄우지 않아요');
      });
      $('compTabs').addEventListener('click', (event) => {
        const tab = event.target && event.target.closest ? event.target.closest('[data-comp-cat]') : null;
        if (!tab) return;
        const cat = tab.dataset.compCat;
        if (!COMP_CATEGORIES.includes(cat) || cat === state.compCategory) return;
        state.compCategory = cat;
        renderCompetitorBody();
      });
    }
    const compRankBtn = $('compRankBtn');
    if (compRankBtn) {
      compRankBtn.addEventListener('click', () => openCompetitorPopup({ manual: true }));
    }

    /* 하단 푸터: 모바일 화면으로 보기 ↔ PC 화면으로 보기 */
    const mobileViewToggle = $('mobileViewToggle');
    if (mobileViewToggle) mobileViewToggle.addEventListener('click', toggleMobileView);

    const mainSalesToggleBtn = $('mainSalesToggle');
    if (mainSalesToggleBtn) mainSalesToggleBtn.addEventListener('click', toggleMainSalesCollapsed);

    const heroHomeTitle = $('heroHomeTitle');
    if (heroHomeTitle) {
      heroHomeTitle.addEventListener('click', () => goHomeMain());
      heroHomeTitle.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          goHomeMain();
        }
      });
    }

    /* v2.14.7 통계 배지(글·댓글) 클릭 → 전체 보기 + 글 목록으로 스크롤 (히어로 카드 · PC 본문 헤더) */
    ['heroStatPostsBtn', 'heroStatCommentsBtn', 'pageStatPostsBtn', 'pageStatCommentsBtn'].forEach((id) => {
      const el = $(id);
      if (el) el.addEventListener('click', goAllPostsFromStats);
    });

    /* 비회원 로그인 안내 카드 버튼 */
    const guestLoginBtn = $('guestLoginBtn');
    if (guestLoginBtn) guestLoginBtn.addEventListener('click', () => openAuth('login'));
    const guestSignupBtn = $('guestSignupBtn');
    if (guestSignupBtn) guestSignupBtn.addEventListener('click', () => openAuth('signup'));

    /* v2.16.0 목록 정렬(최신순/좋아요순/댓글 많은순) · 내 글만 토글 (이벤트 위임) */
    const feedSortEl = $('feedSort');
    if (feedSortEl) {
      feedSortEl.addEventListener('click', (event) => {
        const sortBtn = event.target && event.target.closest ? event.target.closest('[data-sort-mode]') : null;
        if (sortBtn) { setSortMode(sortBtn.dataset.sortMode); return; }
        const mineBtn = event.target && event.target.closest ? event.target.closest('#mineOnlyBtn') : null;
        if (mineBtn) toggleMineOnly();
      });
    }

    /* v2.16.0 🔗 링크 복사 */
    const copyLinkBtn = $('copyLinkBtn');
    if (copyLinkBtn) copyLinkBtn.addEventListener('click', copyCurrentPostLink);

    /* v2.16.0 🔔 내 글 새 댓글 알림 (PC 상단 바 · 모바일 상단 헤더) */
    const notifPc = $('notifBtnPc');
    if (notifPc) notifPc.addEventListener('click', (event) => { event.stopPropagation(); toggleNotifPanel(notifPc); });
    const notifMo = $('notifBtnMobile');
    if (notifMo) notifMo.addEventListener('click', (event) => { event.stopPropagation(); toggleNotifPanel(notifMo); });
    const notifCloseBtn = $('notifClose');
    if (notifCloseBtn) notifCloseBtn.addEventListener('click', closeNotifPanel);
    const notifMarkAllBtn = $('notifMarkAll');
    if (notifMarkAllBtn) notifMarkAllBtn.addEventListener('click', markAllNotificationsRead);
    document.addEventListener('click', (event) => {
      if (!state.notifPanelOpen) return;
      const panel = $('notifPanel');
      if (panel && panel.contains(event.target)) return;
      if (event.target && event.target.closest && event.target.closest('#notifBtnPc, #notifBtnMobile')) return;
      closeNotifPanel();
    });

    /* v2.16.0 새 버전 업데이트 배너 */
    const updateReloadBtn = $('updateReloadBtn');
    if (updateReloadBtn) updateReloadBtn.addEventListener('click', applyUpdateReload);
    const updateDismissBtn = $('updateDismissBtn');
    if (updateDismissBtn) updateDismissBtn.addEventListener('click', hideUpdateBanner);

    /* 메인 좌 배민 / 우 쿠팡 7일 판매 그래프 — 새로고침 버튼 */
    const mainSalesRefreshBtn = $('mainSalesRefreshBtn');    if (mainSalesRefreshBtn) {
      mainSalesRefreshBtn.addEventListener('click', async () => {
        if (currentRole() !== 'admin') return;
        if (!ensureActiveSession()) return;
        mainSalesRefreshBtn.disabled = true;
        mainSalesRefreshBtn.classList.add('spinning');
        try {
          await loadDashboardData(true);
          if (state.dashboardStatus === 'ready') toast('최신 매출 데이터로 새로고침했어요');
          else if (state.dashboardStatus === 'empty') toast('아직 등록된 정산 데이터가 없어요');
          else if (state.dashboardStatus === 'error' || state.dashboardStatus === 'setup') toast('매출 데이터를 불러오지 못했어요', 'error');
        } finally {
          mainSalesRefreshBtn.disabled = false;
          mainSalesRefreshBtn.classList.remove('spinning');
        }
      });
    }

    window.addEventListener('popstate', () => {
      const id = parsePostHash();
      if (id != null) {
        openDetail(id);
      } else {
        // 브라우저 뒤로가기로 상세를 벗어날 때도 방금 보던 글로 돌아가 강조합니다.
        if (state.currentPostId != null && !$('detailView').hidden) {
          state.lastViewedPostId = state.currentPostId;
          state.returnFocusPostId = state.currentPostId;
        }
        showFeedView();
      }
    });

    document.addEventListener('keydown', (event) => {
      // v2.15.0 이미지 라이트박스: ←/→ 넘기기 · Esc 닫기
      if (state.lightbox && $('lightboxOverlay') && !$('lightboxOverlay').hidden) {
        if (event.key === 'ArrowLeft') { event.preventDefault(); stepLightbox(-1); return; }
        if (event.key === 'ArrowRight') { event.preventDefault(); stepLightbox(1); return; }
        if (event.key === 'Escape') { event.preventDefault(); closeLightbox(); return; }
      }
      if (event.key !== 'Escape') return;
      if (state.notifPanelOpen) { closeNotifPanel(); return; }
      if ($('displayPanel') && !$('displayPanel').hidden) { closeDisplayPanel(); return; }
      if (document.querySelector('.chip-item.open')) {
        closeChipDropdowns();
      } else if (!$('btGroupOverlay').hidden) closeGroupSheet();
      else if ($('noticeOverlay') && !$('noticeOverlay').hidden) ackNotice();
      else if (!$('consentOverlay').hidden) closeConsentModal();
      else if (!$('subOverlay').hidden) closeOverlay($('subOverlay'));
      else if (!$('submenuOverlay').hidden) closeSubmenuSheet();
      else if (!$('installOverlay').hidden) closeOverlay($('installOverlay'));
      else if (!$('confirmOverlay').hidden) closeConfirm();
      else if (!$('memoOverlay').hidden) closeOverlay($('memoOverlay'));
      else if (!$('compOverlay').hidden) closeCompetitorPopup();
      else if (!$('boardOverlay').hidden) closeOverlay($('boardOverlay'));
      else if (!$('roleOverlay').hidden) closeOverlay($('roleOverlay'));
      else if (!$('secondPwOverlay').hidden) closeSecondPwModal(true);
      else if (!$('accountOverlay').hidden) closeOverlay($('accountOverlay'));
      else if (!$('authOverlay').hidden) closeAuth();
      else if (!$('resourceOverlay').hidden) closeResource();
      else if (!$('recipeOverlay').hidden) closeRecipeCompose();
      else if (!$('composeOverlay').hidden) closeCompose();
    });

    /* 미리보기 초기화 */
    $('resetPreviewBtn').addEventListener('click', () => {
      if (!PREVIEW_MODE) return;
      if (!window.confirm('예시 데이터를 처음 상태로 되돌릴까요? 지금까지 쓴 글·댓글·파일은 사라지고, 가입한 계정과 로그인 상태는 유지돼요.')) return;
      try { previewDb.reset(); } catch (e) { toast('초기화하지 못했어요.', 'error'); return; }
      state.category = defaultCategoryForRole(currentRole());
      state.query = '';
      syncSearchInputs();
      loadBoards();
      renderChips();
      refreshPosts().then(() => toast('예시 데이터를 초기화했어요'));
    });
  }

  /* ===================== 초기화 ===================== */
  async function init() {
    state.session = loadStoredSession();
    // v2.25.0 📌 안 읽은 새 글 배지 기준 시각(처음 한 번만 기록 · 이전 글은 안 읽음으로 보지 않음)
    ensureBoardSeenBaseline();
    const autoExpired = Boolean(state.sessionAutoExpired);
    state.sessionAutoExpired = false;
    scheduleSessionExpiryTimer();
    // v2.14.2: 뷰포트/레이아웃 모드는 서버 응답(loadTabLabels)을 기다리지 않고 첫 렌더 전에 먼저 적용합니다.
    applyStoredTheme();
    // v2.17.0: 글자 크기 · 포인트 색상 설정 복원
    applyFontSize(readStoredFontSize());
    applyAccentTheme(readStoredAccent());
    applySidebarCollapsed(readStoredSidebarCollapsed());
    applyMainSalesCollapsed(readMainSalesCollapsed());
    applyInitialViewMode();
    await loadTabLabels();
    await loadSiteSettings();
    if (window.BOSS_STORE_CONTROL) {
      window.BOSS_STORE_CONTROL.mount({
        getSession: () => state.session,
        isAdmin: () => isAdminUser(),
        isPreview: () => PREVIEW_MODE,
        supabaseUrl: SUPABASE_URL,
        supabaseKey: SUPABASE_KEY,
        toast: toast,
        // v2.17.0: 홈 첫 화면 매장 상태 카드가 최신 상태를 다시 그리도록
        onChange: () => { try { renderHomeStoreCard(); } catch (e) { /* 무시 */ } }
      });
    }
    updateAuthUI();
    setupModeUI();
    // v2.22.0 🏠 홈 카드 순서·숨김 복원 + 홈 꾸미기 버튼
    applyHomeLayout();
    const homeLayoutBtnEl = $('homeLayoutBtn');
    if (homeLayoutBtnEl) homeLayoutBtnEl.addEventListener('click', toggleHomeLayoutPanel);
    applyRoleView({ resetCategory: true });
    updateCounters();
    updateResourceCounters();
    updateRecipeCounters();
    initCalc();
    setupInstallUI();
    registerServiceWorker();
    // v2.16.0 새 버전 감시(주기·포커스·탭 복귀) + 내 글 새 댓글 알림 주기 확인
    startUpdateWatcher();
    setInterval(() => {
      if (document.hidden || !state.session) return;
      loadNotifications();
    }, 60000);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && state.session) loadNotifications();
      // v2.25.0 🔄 탭으로 다시 돌아오면 새 글도 바로 확인
      if (!document.hidden && state.session && canAutoRefreshNow()) checkNewPosts();
    });
    enhancePasswordInputs();
    wireEvents();
    state.loading = true;
    renderFeed();

    // 저장된 자동 로그인의 24시간이 지났으면 로그인 모달 + 안내 토스트
    if (autoExpired) setTimeout(() => handleAutoLoginExpired(), 300);

    // Supabase 모드: 저장된 세션이 일반 회원이면 서버 기준으로 관리자 승격 여부 확인
    if (state.session && state.session.role !== 'admin') {
      refreshSessionRoleFromServer();
    }

    await loadBoards();
    await refreshPosts();
    // v2.25.0 🔄 최신 글 자동 새로고침 타이머 · 🌙 방해금지 시간을 서비스 워커에 전달
    scheduleAutoRefresh();
    syncQuietHoursToServiceWorker();

    // 메인 좌 배민 / 우 쿠팡 7일 판매 그래프 — 관리자가 '전체' 메인을 보고 있을 때 60초마다 실시간 갱신
    setInterval(() => {
      if (PREVIEW_MODE) return;
      if (currentRole() !== 'admin') return;
      if (state.category !== '전체') return;
      if (state.dashboardStatus === 'loading') return;
      if (document.hidden) return;
      if (!$('detailView').hidden) return;
      const panel = $('mainSalesPanel');
      if (panel && panel.hidden) return;
      loadDashboardData(true);
    }, 60000);

    // 탭을 다시 활성화하거나 포커스를 받을 때도 24시간 만료를 확인합니다.
    ['focus', 'pageshow'].forEach((ev) => window.addEventListener(ev, () => {
      if (state.session && isSessionExpired(state.session)) handleAutoLoginExpired();
    }));
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && state.session && isSessionExpired(state.session)) handleAutoLoginExpired();
    });

    const initialId = parsePostHash();
    if (initialId != null) openDetail(initialId);

    // 관리자 로그인 상태이면 경쟁 매장 순위 팝업을 자동으로 한 번 띄웁니다 (24시간 숨김 저장 시 생략)
    maybeAutoShowCompetitorPopup();
    // v2.24.0 ⏱️ 출퇴근 현황 · 📣 로그인 회원 전체 공지 팝업
    if (state.session) {
      loadMyAttendance();
      setTimeout(() => { try { checkActiveNotice(); } catch (e) { /* 무시 */ } }, 650);
    }
    state.initDone = true;
  }

  // 디버그/테스트용 핸들 (앱 동작에는 영향 없음, 민감 정보 없음)
  window.__BOSS_TALK__ = {
    openCompose: (d) => openCompose(d),
    closeCompose: () => closeCompose(),
    mode: PREVIEW_MODE ? 'preview' : 'supabase',
    errors: runtimeErrors,
    sha256Hex,
    sha256Fallback,
    makePasswordHash,
    getSession: () => state.session,
    sessionRemember: () => state.sessionRemember,
    boards: () => state.boards.map((b) => Object.assign({}, b)),
    boardFallback: () => state.boardFallback,
    loadBoards: () => loadBoards({ spinner: true }),
    tabLabels: () => Object.assign({}, state.tabLabels),
    labelOf: (key) => labelOf(key),
    tabLabelsFallback: () => state.tabLabelsFallback,
    dashboardStatus: () => state.dashboardStatus,
    hasDashboardData: () => Boolean(state.dashboardData),
    reloadDashboard: () => loadDashboardData(true),
    role: () => currentRole(),
    category: () => state.category,
    goHome: () => goHomeMain(),
    goAllPosts: () => goAllPostsFromStats(),
    parseRecipe,
    serializeRecipeBody,
    recipeScale: () => state.recipeScale,
    openMemo: () => openMemoModal(),
    memos: () => (state.memos || []).map((m) => Object.assign({}, m)),
    openCompetitor: () => openCompetitorPopup({ manual: true }),
    compHiddenUntil: () => compHiddenUntil(),
    compCategory: () => state.compCategory,
    mobileView: () => document.body.classList.contains('mobile-view'),
    forcePcView: () => document.body.classList.contains('force-pc-view'),
    navGroup: () => state.navGroup,
    selectGroup: (key) => selectGroup(key),
    syncComposeCategoryUI: () => syncComposeCategoryUI(),
    toggleMobileView,
    reviewLocked: () => Boolean(reviewUi.locked),
    reviewSub: () => (reviewUi.sub ? Object.assign({}, reviewUi.sub) : null),
    reviewSettings: () => (reviewUi.settings ? Object.assign({}, reviewUi.settings) : null),
    loadReviewTab: () => loadReviewAutoTab({ showPopup: true }),
    openSubPopup: () => openSubscriptionPopup(),
    reviewAccounts: () => collectReviewAccountRows().filter((r) => r.account_id),
    consentAgreed: () => Boolean($('reviewConsentAgree') && $('reviewConsentAgree').checked),
    openConsentModal: () => openConsentModal(),
    layout: () => (isMobileLayout() ? 'mobile' : 'desktop'),
    sidebarCollapsed: () => document.body.classList.contains('sb-collapsed'),
    toggleSidebar: () => toggleSidebarCollapsed(),
    updateLayout: () => updateLayoutMode({ force: true }),
    mobileGroups: () => mobileNavGroups(currentRole()).map((g) => ({ key: g.key, label: g.label, items: countNavNodes(g.items) })),
    sidebarGroups: () => sidebarNavGroups(currentRole()).map((g) => ({ key: g.key, label: g.label, items: countNavNodes(g.items) })),
    // v2.16.0 테스트·디버그용 핸들 (민감 정보 없음)
    sortMode: () => state.sortMode,
    mineOnly: () => state.mineOnly,
    setSortMode: (m) => setSortMode(m),
    toggleMineOnly: () => toggleMineOnly(),
    shareUrl: (id) => postShareUrl(id),
    // v2.17.0 테스트·디버그용 핸들 (민감 정보 없음)
    fontSize: () => state.fontSize,
    setFontSize: (n) => setFontSize(n, { toast: false }),
    accentTheme: () => state.accentTheme,
    setAccentTheme: (id) => setAccentTheme(id),
    openDisplayPanel,
    closeDisplayPanel,
    authorFilter: () => (state.authorFilter ? Object.assign({}, state.authorFilter) : null),
    clearAuthorFilter: () => clearAuthorFilter(true),
    toggleAuthorFilter: (post) => toggleAuthorFilter(post),
    composeDrafts: () => readComposeDrafts(),
    saveComposeDraftNow,
    homePayout: () => (window.BOSS_DASHBOARD && state.dashboardData ? window.BOSS_DASHBOARD.nextPayoutInfo(state.dashboardData) : null),
    renderHomeStoreCard, onHomeStoreToggle, shareCurrentPost,
    // v2.23.0 테스트·디버그용 핸들 (민감 정보 없음)
    homeHolidayPreset: onHomeHolidayPreset,
    // v2.22.0 테스트·디버그용 핸들 (민감 정보 없음)
    homeLayout: () => readHomeLayout(),
    applyHomeLayout: () => applyHomeLayout(),
    openCommentEdit: (id) => {
      if (!state.detail) return false;
      const c = state.detail.comments.find((x) => Number(x.id) === Number(id));
      if (!c) return false;
      openCommentEdit(c);
      return true;
    },
    // v2.19.0 테스트·디버그용 핸들 — 공유 카드 canvas 를 그려 PNG dataURL 로 돌려줍니다 (민감 정보 없음)
    shareCard: async (postId) => {
      const id = Number(postId);
      let post = (state.detail && state.detail.post && state.detail.post.id === id) ? state.detail.post : null;
      if (!post) post = state.posts.find((p) => p.id === id) || null;
      if (!post) return null;
      try {
        const canvas = await buildShareCardCanvas(post);
        if (!canvas) return null;
        return { width: canvas.width, height: canvas.height, dataUrl: canvas.toDataURL('image/png') };
      } catch (e) { return null; }
    },
    openDetail: (id) => navigateToPost(id),
    notifications: () => ({
      unseen: notifUnseenList().length,
      total: state.notifComments.length,
      comments: state.notifComments.slice(0, 30).map((c) => Object.assign({}, c))
    }),
    refreshNotifications: () => loadNotifications(),
    openNotif: () => openNotifPanel($('notifBtnPc') || $('notifBtnMobile')),
    closeNotif: () => closeNotifPanel(),
    markAllRead: () => markAllNotificationsRead(),
    updateReady: () => state.updateReady,
    checkForUpdate: () => checkForUpdate(),
    showUpdateBanner: (v) => showUpdateBanner(v),
    mainSalesCollapsed: () => isMainSalesCollapsed(),
    toggleMainSales: () => toggleMainSalesCollapsed(),
    showMainSalesPanel: () => { const p = $('mainSalesPanel'); if (p) p.hidden = false; },
    imageThumbOf,
    compressImageFile,
    // v2.24.0 테스트·디버그용 핸들 (민감 정보 없음)
    attendance: () => (state.attendance ? JSON.parse(JSON.stringify(state.attendance)) : null),
    toggleAttendance: () => toggleAttendance(),
    loadMyAttendance: () => loadMyAttendance(),
    // v2.27.0 📅 출퇴근 달력 테스트·디버그용 핸들 (민감 정보 없음)
    attCal: () => JSON.parse(JSON.stringify(state.attCal || null)),
    adminMemberAttCal: (userId) => JSON.parse(JSON.stringify(adminMemberCalOf(userId))),
    adminAllAtt: () => JSON.parse(JSON.stringify(state.adminAllAtt || null)),
    loadSelfAttCalendar: (ym) => loadSelfAttCalendar(ym),
    // v2.28.0 💰 급여 계산·접기 상태 테스트·디버그용 핸들 (민감 정보 없음)
    calcAttPayrollOne: (items, payroll) => calcAttPayrollOne(items, payroll),
    calcAttPayrollByAccount: (items, payrollMap, ym) => calcAttPayrollByAccount(items, payrollMap, ym),
    attCalOpenPrefs: () => readAttCalOpenPrefs(),
    buildAttCsvText: (ym, items, payrollMap) => buildAttCsvText(ym, items, payrollMap),
    mySessions: () => (state.mySessions ? JSON.parse(JSON.stringify(state.mySessions)) : null),
    loadMySessions: () => loadMySessions(),
    roleTab: () => state.roleTab,
    setRoleTab: (t) => setRoleTab(t),
    adminAttendance: () => (state.adminAttendance ? JSON.parse(JSON.stringify(state.adminAttendance)) : null),
    signupCodes: () => (state.signupCodes ? JSON.parse(JSON.stringify(state.signupCodes)) : null),
    siteNotices: () => (state.siteNotices ? JSON.parse(JSON.stringify(state.siteNotices)) : null),
    noticePopup: () => (state.noticePopup ? JSON.parse(JSON.stringify(state.noticePopup.notice)) : null),
    checkActiveNotice: () => checkActiveNotice(),
    // v2.25.0 테스트·디버그용 핸들 (민감 정보 없음)
    checkNewPosts: (force) => checkNewPosts({ force: force !== false }),
    applyNewPostsRefresh: () => applyNewPostsRefresh(),
    newPostsCount: () => Number(state.newPostsCount) || 0,
    autoRefreshEnabled: () => readAutoRefreshEnabled(),
    setAutoRefreshInterval: (ms) => setAutoRefreshInterval(ms),
    boardSeen: () => readBoardSeen(),
    markBoardSeen: (name) => { markBoardSeen(name); updateUnreadBadges(); },
    unreadCounts: () => {
      const out = {};
      categoriesForRole(currentRole()).forEach((c) => {
        if (!UNREAD_SKIP_TABS.includes(c)) out[c] = unreadCountForBoard(c, currentRole());
      });
      return out;
    },
    quietHours: () => readQuietHours(),
    saveQuietHours: (cfg) => { const next = saveQuietHours(cfg); refreshQuietHoursUi(); return next; },
    recentSearch: () => readRecentSearch(),
    openRecentSearch,
    closeRecentSearch,
    version: APP_VERSION
  };

  init().catch((err) => {
    console.error('[사장님 톡] 초기화 실패', err);
    runtimeErrors.push(String(err));
    state.loading = false;
    state.loadError = true;
    renderFeed();
  });
})();
