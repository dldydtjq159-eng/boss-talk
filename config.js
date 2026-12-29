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
  SUPABASE_URL: '',        // 예: 'https://abcdefghijklmnop.supabase.co'
  SUPABASE_ANON_KEY: '',   // 예: 'eyJhbGciOi...' 또는 'sb_publishable_...'
  DEMO_MODE_WHEN_EMPTY: true,

  // 관리자 계정 (아이디는 공개 가능, 비밀번호는 랜덤 솔트 + SHA-256 해시만 저장)
  adminAccount: {
    id: 'dldydtjq159',
    role: 'admin',
    nickname: '관리자',
    salt: '138b96804be28f198f2d87163abce844',
    passwordHash: '80e77c99c99082f8e51aa3d20e365df5247f5fc70074eb4951a5fa1dc7e25850'
  },

  // 파일 업로드 설정
  upload: {
    bucket: 'boss-talk-files', // Supabase Storage 버킷 이름 (Public 권장)
    previewMaxMB: 2,           // 미리보기 모드(localStorage) 최대 용량
    supabaseMaxMB: 10          // Supabase Storage 모드 최대 용량
  }
};
