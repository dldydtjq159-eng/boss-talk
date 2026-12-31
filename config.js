/* =========================================================
   김경영 요리연구소 · 사장님 톡 — Supabase / 관리자 설정
   ---------------------------------------------------------
   · SUPABASE_URL / SUPABASE_ANON_KEY 를 비워 두면
     브라우저 localStorage 기반 '미리보기 모드'로 바로 동작합니다.
   · Supabase 무료 프로젝트를 만든 뒤 두 값을 채우면
     자동으로 Supabase REST API(/rest/v1/...) + Storage 에 연결됩니다.

   ※ anon(public) 키만 넣으세요. service_role 키는 절대 넣지 마세요!

   [관리자 계정 보안]
   · 비밀번호는 평문으로 저장하지 않습니다.
   · salt = 랜덤 32자리 hex
   · passwordHash = SHA-256( salt + ':' + 비밀번호 ) 결과 64자리 hex
   · 새 비밀번호로 바꾸려면 브라우저 콘솔에서
       await __BOSS_TALK__.makePasswordHash('새 비밀번호')
     실행 후 나온 salt / passwordHash 를 아래에 붙여넣으세요.
     (Supabase 모드라면 schema.sql 의 accounts 관리자 행도 함께 갱신하세요.)
   ========================================================= */
window.BOSS_TALK_CONFIG = {
  SUPABASE_URL: 'https://guawkpivpccpjdrcvwve.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable_2TaR6L-MER7uM8PUV6A31g_WnwSMSmK',
  DEMO_MODE_WHEN_EMPTY: true,

  // 매장 자동 불러오기 연동 서버 주소 (boss-talk-worker, 예: 'https://worker.example.com')
  // · 비워 두면 리뷰 자동 답글 탭에서 '연동 서버 주소가 아직 연결되지 않았어요' 안내만 표시합니다.
  // · 설정하면 계정 행의 '매장 자동 불러오기' 버튼이 이 주소의 /api/stores/discover 로만
  //   아이디·비밀번호를 HTTPS 전송합니다(비밀번호는 DB·브라우저 저장소에 저장되지 않음).
  WORKER_API_URL: 'https://boss-talk-worker.fly.dev',

  // v2.18.0 휴대폰 웹 푸시 — VAPID 공개 키(applicationServerKey). 짝이 되는 비공개 키는
  // 워커(Fly.io)의 VAPID_PRIVATE_KEY 비밀값에만 있습니다.
  VAPID_PUBLIC_KEY: 'BIg_fKhhWmUiS2O9YZ4iXR5XMRI1Vd9MMnfr4foRiZNf0Fomgczgotgl8Wsp8LrX9XU7iIrgwopWIFmPKHQrL9Q',

  // 관리자 계정 (아이디는 공개 가능, 비밀번호는 랜덤 솔트 + SHA-256 해시만 저장)
  adminAccount: {
    id: 'dldydtjq159',
    role: 'admin',
    nickname: '관리자',
    salt: '138b96804be28f198f2d87163abce844',
    passwordHash: '80e77c99c99082f8e51aa3d20e365df5247f5fc70074eb4951a5fa1dc7e25850'
  },

  // 회원가입 가입코드 (평문 없음 · salt + ':' + 코드 의 SHA-256 해시만 저장)
  // · Supabase 연결 시: 서버 DB(public.signup_config)의 해시로 서버가 검증합니다.
  // · 미리보기 모드(localStorage)에서만 아래 해시로 브라우저에서 비교합니다.
  // · 실제 가입코드/솔트/해시는 공개 저장소가 아닌 운영 DB에만 보관하세요.
  signupInvite: {
    salt: '1cb89abb9e4403ca1b5295a0230d77f1',
    codeHash: 'fea56b8a0f8516680982e4ec9cb47cef4739480a794cff122d5841ee2b100141'
  },

  // 파일 업로드 설정
  upload: {
    bucket: 'boss-talk-files', // Supabase Storage 버킷 이름 (Public 권장)
    previewMaxMB: 2,           // 미리보기 모드(localStorage) 최대 용량
    supabaseMaxMB: 10          // Supabase Storage 모드 최대 용량
  }
};
