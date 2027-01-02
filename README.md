# 김경영 요리연구소 · 사장님 톡

배달·자영업 사장님들이 **매출·정산, 배민, 쿠팡, 식자재, 리뷰 대응·리뷰 자동 답글, 질문, 자료실**을 편하게 나누는 웹 커뮤니티입니다.
설치할 앱 없이 **URL 하나로 누구나 접속**하고, 회원가입·로그인 후 글쓰기·댓글·좋아요·파일 첨부·자료실 업로드까지 바로 됩니다.

- **기본 디자인**: 세련된 **다크 블랙**(`#0D0E11` 배경 · `#16181D` 카드 · `#262A33` 테두리 + 크림슨/골드 포인트)
- **대문(히어로)**: `김경영 요리연구소` — 명함과 같은 블랙 + 크림슨/골드 스타일
- **라이트 모드**: 상단 해/달 버튼으로 전환 (기본은 블랙)
- **지금 바로 미리보기**: Supabase 키 없이 `localStorage` 기반 **미리보기 모드**로 100% 동작 (상단에 `미리보기 모드 · DB 연결 전` 배지)
- **실제 서비스**: GitHub Pages + Supabase(REST + Storage) 연결

---

## 1. 파일 구성

| 파일 | 설명 |
| --- | --- |
| `index.html` | 페이지 뼈대 (모바일 우선, 뷰포트, Pretendard, 대문·로그인·자료실·작성 시트) |
| `style.css` | 다크 블랙 기본 테마, 라이트 모드, 카드·칩·시트·댓글·첨부·애니메이션·토스트 |
| `config.js` | Supabase 연결 설정 + 관리자 계정(랜덤 솔트 + SHA-256 해시) + 업로드 설정 |
| `dashboard.js` | 배민·쿠팡 탭 인라인 대시보드 렌더러 — 관리자 토큰으로 Supabase RPC에서 받은 데이터만 메모리에서 렌더(매출 데이터는 저장소에 없음) |
| `store-control.js` | 관리자 전용 `매장 ON·OFF` 탭 — 매장별 영업 ON/OFF · 전체 24시간 임시중지 · 휴무 메모 · 메뉴·옵션 품절 · **누르면 0.8초 디바운스 자동 저장**(`save_store_controls_as_admin` RPC, 상단 상태 바 `자동 저장 중…` / `저장됨 · 5분 내 자동 반영` / `자동 저장 실패 · 다시 시도`, 없으면 localStorage 폴백) · `전체 마감`은 마감 기간(지금~다음 10:00)을 새로 채우고 `updatedAt` 갱신 후 강제 저장(v2.16.1) · 요청 문구 복사 |
| `store-control.css` | `매장 ON·OFF` 패널 전용 스타일 |
| `layout-v2140.css` | v2.14.x 레이아웃 — PC(시안 B) 접이식 좌측 사이드바·본문 상단 바·테이블 행 리스트 · 모바일(시안 A) 5개 그룹 한 줄 탭·그룹 바텀 시트·슬림 히어로·1열 카드 · v2.14.1 사이드바 묶음 필터·홈 버튼 확대·모바일 PC 화면 보기·글쓰기 모달 카테고리별 입력 |
| `app.js` | 화면 동작 전체 — 인증, 관리자 권한(role), 게시글, 댓글, 좋아요, 파일 첨부, 자료실, 메모장(public.memos), 경쟁 매장 순위 팝업, 모바일 화면 보기, Supabase 연동 |
| `competitor-ranking.json` | 역북동 경쟁 매장 순위 공개 데이터(네이버 플레이스 공개 리뷰수·별점 + 배민 연동 메뉴·가격, 4개 업종 32곳) — 관리자 경쟁 매장 순위 팝업에서 사용. 매출·주문건수 등 비공개 정보 없음 |
| `schema.sql` | Supabase SQL Editor에 붙여넣는 테이블·권한·RLS·RPC·Storage 정책·시드 (대시보드 스냅샷 테이블·관리자 RPC·하위 메뉴 `boards.parent_name` 포함) |
| `manifest.webmanifest` | PWA 앱 매니페스트 (`사장님 톡` 이름·아이콘·standalone 설정) |
| `sw.js` | 서비스 워커 — 같은 출처 정적 파일만 네트워크 우선 캐시(오프라인 폴백), Supabase API는 가로채지 않음 |
| `icons/` | 앱 아이콘 (`icon-192.png`·`icon-512.png`·maskable·`apple-touch-icon-180.png`) |
| `.nojekyll` | GitHub Pages가 파일을 그대로 서빙하도록 하는 빈 파일 |

---

## 2. GitHub Pages 배포 (3분)

1. GitHub에서 **새 공개(Public) 저장소**를 만듭니다. (예: `boss-talk`)
2. 이 폴더의 파일 전부를 저장소 `main` 브랜치에 올립니다.
   - GitHub 웹: 저장소 → **Add file → Upload files** → 파일 드래그 → **Commit changes**
   - 또는 터미널:
     ```bash
     git clone https://github.com/<아이디>/boss-talk.git
     cp -r boss-community/* boss-talk/
     cd boss-talk && git add -A && git commit -m "김경영 요리연구소 · 사장님 톡 첫 배포" && git push
     ```
3. 저장소 → **Settings → Pages** → Branch에서 `main` / `/(root)` 선택 → **Save**
4. 1~2분 뒤 `https://<아이디>.github.io/boss-talk/` 에 접속하면 끝!

> 💡 처음 올린 상태에서도 미리보기 모드로 바로 동작합니다. 실제 DB 저장·파일 업로드는 아래 3단계를 이어서 하세요.

---

## 3. Supabase 무료 연결 3단계

### 1단계. 프로젝트 만들기
- [supabase.com](https://supabase.com) 가입 → **New project** → 이름·비밀번호·지역(Seoul) 선택 → **Create** (무료 플랜으로 충분)

### 2단계. `schema.sql` 붙여넣고 실행
- 왼쪽 메뉴 **SQL Editor → New query**
- 이 저장소의 `schema.sql` **전체 내용을 복사해서 붙여넣고 [Run]**
- `Success`가 뜨면 아래가 한 번에 만들어집니다.
- **이미 운영 중인 프로젝트라면**: 등급제(`vip`)를 쓰려면 `boss-talk-tier-migration.sql`을, 메모장(public.memos)을 쓰려면 `boss-talk-memo-migration.sql`을 한 번 더 실행하세요(이번 `schema.sql`에도 반영됨). `accounts.role` 체크 제약에 `'vip'` 추가 + `set_account_role_as_admin` 3단계 허용 + `get_my_role` RPC, 그리고 메모장 테이블 `public.memos` + RPC 4개(`list_memos_as`·`create_memo_as`·`update_memo_as`·`delete_memo_as`)가 들어 있고, 여러 번 실행해도 안전합니다. (`schema.sql`·`boss-talk-supabase-setup.sql`에도 이미 반영되어 있어 새로 만드는 프로젝트는 따로 실행할 필요가 없습니다.)
  - 테이블: `posts`, `comments`, `post_likes`, `files`, `boards`, `accounts`, `dashboard_snapshots`, `store_controls`, `signup_config`, `memos`
  - 권한·RLS·삭제 RPC(`delete_post_as`, `delete_comment_as`), 가입/로그인 RPC(`register_account`, `login_account`, `get_account_salt`)
  - 관리자 대시보드·권한 RPC(`get_dashboard_snapshot`, `list_accounts_as_admin`, `set_account_role_as_admin`, `get_my_role`)
  - 관리자 게시판 관리 RPC(`add_board_as_admin`, `delete_board_as_admin`, `reorder_boards_as_admin`) + 기본 게시판 시드(자유·식자재·리뷰·CS·질문·매출·정산)
  - 관리자 매장 ON·OFF RPC(`get_store_controls_as_admin`, `save_store_controls_as_admin`)
  - 메모장 RPC(`list_memos_as`, `create_memo_as`, `update_memo_as`, `delete_memo_as`) — `public.memos`는 RLS 잠금, 계정별 분리, 최고 관리자 `dldydtjq159`는 전체 열람·수정·삭제
  - 회원가입 가입코드 검증: `signup_config`(RLS 잠금, 랜덤 솔트 + SHA-256 해시만 저장) + `register_account(p_invite_code)` — 가입코드가 비었거나 해시가 다르면 `invalid_invite_code`로 가입 차단
  - 관리자 계정 시드(`dldydtjq159`, 해시만 저장)
  - Storage 버킷 `boss-talk-files` 생성 시도 + 정책
  - 예시 글 정리 (`author_id = 'seed'` 예시 글이 남아 있으면 삭제 — 빈 게시판으로 시작)

> 🔐 **초기 대시보드 스냅샷 데이터(실제 매출 숫자)는 공개 저장소에 넣지 않습니다.** `dashboard_snapshots` 테이블은 관리자 토큰을 검증하는 RPC로만 조회되며, 초기 데이터는 관리자에게 별도로 전달되는 전용 SQL을 SQL Editor에서 한 번 실행해 적재합니다.

### 3단계. `config.js`에 키 넣기
- Supabase → **Project Settings → API (또는 API Keys)** 에서 두 값을 복사
  - **Project URL** (예: `https://abcdefghijk.supabase.co`)
  - **anon / public key** (예: `eyJhbGciOi...` 또는 `sb_publishable_...`)
- `config.js`를 열어 아래처럼 채우고 저장합니다. (`adminAccount` 부분은 그대로 두세요.)

```js
window.BOSS_TALK_CONFIG = {
  SUPABASE_URL: 'https://abcdefghijk.supabase.co',
  SUPABASE_ANON_KEY: 'eyJhbGciOi...(anon public key)',
  DEMO_MODE_WHEN_EMPTY: true,
  adminAccount: { /* 그대로 유지 */ },
  upload: { bucket: 'boss-talk-files', previewMaxMB: 2, supabaseMaxMB: 10 }
};
```

- GitHub에 다시 커밋·푸시 → 페이지 새로고침 → 상단 배지가 사라지고 **실제 DB·Storage에 저장**됩니다.

### Storage 버킷 확인
- Dashboard → **Storage** 에 `boss-talk-files` 버킷이 **Public**으로 있는지 확인하세요.
- 자동 생성이 안 됐다면 **New bucket** → 이름 `boss-talk-files` → **Public bucket** 체크 → Create.
- 버킷 Policies에서 `SELECT`·`INSERT`(anon 허용)가 없으면 추가하세요. (`schema.sql` 7번이 자동 생성합니다.)

> ⚠️ **anon/public key만 넣으세요.** `service_role` 키는 절대 넣지 마세요.

---

## 4. 기능 요약

- **v2.33.8 — 🍽️ 음식사진 마커 숨김 · 🤖 AI 칼로리 카드 (`kky-community` 연동 · DB 변경 없음)**: 새 커뮤니티 음식사진 글 본문 끝의 `<!--FOOD_TIME:{...}-->`·`<!--FOOD_AI:{...}-->` 마커를 `extractFoodAi`·`extractFoodTime`·`stripFoodMarkers`·`parseFoodMeta(body)` → `{time, ai, cleanBody}` 로 해석하고, 목록 미리보기·검색·상세 본문·`커뮤니티 연동` 목록/상세·수정 입력칸·수정 이력 어디에도 마커를 보이지 않게 지웁니다(`stripBodyMarkers` = 연동 마커 + 음식사진 마커 제거).
  - **골드 시간 배지**: `foodTimeBadgeEl(ft)` → `.food-time-badge` — `📷 YYYY.MM.DD HH:mm 촬영`(EXIF) 또는 `🕒 YYYY.MM.DD HH:mm 올림`(업로드) · 카드 상단·PC 목록 행(`.row-food-meta`)·글 상세 상단에 표시.
  - **🤖 AI 칼로리 카드**: `foodAiCardEl(ai, {compact})` → `.food-ai-card` — 음식명 · 예상 kcal(`1,450 kcal`) · 범위(`1300~1600kcal`) · 탄/단/지 배지 · 분량 · 목표 적합도(`적합`/`보통`/`주의` `goal_fit`) · 하루 권장 대비 %(`meal_ratio_pct`·`daily_target_kcal`) · 맞춤 조언(`goal_advice`) · 요약(`summary`) · 신뢰도 · `AI 추정 참고치입니다.` · `is_food:false` 는 `사진에서 음식을 찾지 못했어요.` 카드. 글 상세 사진 아래 + 목록 카드 사진 아래(compact)에 렌더링, 목록·커뮤니티 연동 목록에는 `🤖 1,450 kcal` 짧은 배지(`.food-kcal-chip`).
  - **수정 보존**: 음식사진 글을 고쳐 저장해도 마커(`foodMarkerLines` → `appendFoodMarkers`)를 본문 끝에 그대로 다시 붙이고, `<!--OPS_SYNC:1-->` 는 맨 끝에 유지. 사진+마커만 있는 글은 본문 글이 비어도 저장 허용.
  - **스타일(`layout-v2140.css` v2.33.8)**: `.food-time-badge`(골드) · `.food-kcal-chip` · `.food-ai-card`(브랜드 틴트) · `.fai-*`(태그·신뢰도·음식명·kcal·탄단지·분량·목표·비율·조언·요약·안내) · `.row-food-meta` — 다크·라이트 모두 대비 확보 · PC 1280 · 모바일 390/360/320px 가로 넘침 0.
  - 앱 버전 `v2.33.8` · `?v=2.33.8` · 푸터·사이드바·업데이트 버튼 `v2.33.8` · `sw.js` `CACHE_NAME = 'boss-talk-v2.33.8'` · `dashboard.js` `2.33.8` · `store-control.js` `version: '2.33.8'` · `PATCH_NOTES` v2.33.8(`latest:true`, 쉬운 한국어 2줄 · v2.33.7 `latest:false`) · **DB 변경 없음**.
- **v2.33.7 — 📥 사진 1장 저장 · 전체 저장(일괄)**: 라이트박스(`#lightboxOverlay`) 하단 `.lightbox-foot` 에 `📥 저장` 버튼(`#lightboxSave` · `.lightbox-save` · `data-idle-label="📥 저장"`) — 지금 보고 있는 사진 원본(`imageFullOf` → `dataUrl`)을 `{글제목 또는 photo}-{번호}.jpg` 로 저장하고 버튼이 1.5초 동안 `✅ 저장됨`. 글 상세 사진 영역(`buildDetailImages`)은 `.detail-images-box` 안에 사진 그리드 + `.detail-save-bar` 를 두고, 사진 1장이면 `📥 사진 저장`(`#detailSaveImages` · `.detail-save-btn--one`), 2장 이상이면 `📥 전체 저장 (N장)`(`.detail-save-btn--all` · `data-save-count="N"`) 버튼 — 누르면 `saveDetailImages()` 가 `250ms` 간격으로 한 장씩 차례로 저장하며 진행 토스트 `📥 사진 저장 중 (1/N)`(`[data-image-save-progress]` 하나만 갱신) · 버튼 `📥 저장 중… (1/N)` → `✅ 사진 N장 저장 완료`. `imageDataUrlToBlob()` → `URL.createObjectURL()` + `<a download>` 방식, 파일 이름은 `imageSaveName(title, index)`(`[공지] ` 접두어 · 파일명 금지 문자 제거 · 40자 제한 · 빈 제목 `photo`).
  - **스타일(`layout-v2140.css` v2.33.7)**: `.lightbox-foot` 줄바꿈 정렬 · `.lightbox-save`(다크 알약 · `.is-saved` 초록 · `.is-failed` 빨강) · `.detail-images-box` · `.detail-save-bar` · `.detail-save-btn` · `.detail-save-hint` · 420px 이하 버튼 전체 폭 46px → 모바일 390/360/320 가로 넘침 0.
  - 앱 버전 `v2.33.7` · `?v=2.33.7` · 푸터·사이드바 · 업데이트 버튼 `v2.33.7` · `sw.js` `CACHE_NAME = 'boss-talk-v2.33.7'` · `dashboard.js` `2.33.7` · `store-control.js` `version: '2.33.7'` · `PATCH_NOTES` v2.33.7(`latest:true`, 쉬운 한국어 2줄 · v2.33.6 `latest:false`) · **DB 변경 없음**.
- **v2.33.6 — 💬 새 커뮤니티 바로가기 버튼 (`kky-community`)**: PC 사이드바 하단(`.sb-foot-links`) QR 메뉴판 바로 위에 `#sbCommLink`(`<a class="sb-item sb-item--sm">` · 말풍선 SVG + `커뮤니티` 라벨), 모바일 유틸 바(`.mode-actions`) QR 메뉴판 바로 옆에 `#commMenuLink`(`.qr-menu-pill` 알약 · 말풍선 SVG + `커뮤니티` 라벨). 둘 다 `href="https://dldydtjq159-eng.github.io/kky-community/"` · `target="_blank"` · `rel="noopener noreferrer"` · 새 창에서 열림. 모바일은 알약이 4개가 되어 `layout-v2140.css` v2.33.6 규칙으로 430px 이하 여백·글자 축소 + 업데이트 알약 버전 칩 접기(한 줄 유지), 389px 이하(375·360·320)는 `.mode-actions` 2×2 그리드(`grid-template-columns: auto auto` · 오른쪽 정렬 — 1줄: 업데이트·폰으로 바로가기 / 2줄: QR 메뉴판·커뮤니티)로 넘침 0. 모든 알약 높이 34px 통일.
  - **목록·모바일 카드 사진 화질 개선**: `imageFullOf(im)` 추가(`dataUrl` 이 `data:image/*;base64,` 이면 그대로, 없으면 `imageThumbOf(im)` 썸네일 폴백) — `buildImageGallery` 에서 단일 사진(`gallery--one`)과 3장 이상의 큰 사진(`.gallery-big`)은 `imageFullOf`(원본 고화질) 로 렌더링(`img.dataset.imgRes = 'full'`), 2장 나란히(`gallery--two`)·작은 칸(`.gallery-cell`)·PC 행 썸네일(`.row-thumb`)·댓글 사진은 기존 480px `thumb` 유지. 480px 썸네일을 크게 늘려 글자가 흐럿하던 문제 해결.
  - **모바일 `🔄 자동 새로고침` 버튼 오른쪽 잘림 수정**: `body.bt-mobile #feedSort` 를 `flex-wrap: nowrap; overflow-x: auto;` → `flex-wrap: wrap; overflow-x: visible; row-gap: 6px;` 로 바꿔 정렬 칩 줄이 줄바꿈되게 하고, 모바일에서 `.fs-sep` 숨김 · `.fs-chip` `padding: 0 10px; font-size: 12px;` 로 390/360/320px 모두 자동 새로고침 칩이 온전히 보임.
  - 앱 버전 `v2.33.6` · `?v=2.33.6` · 푸터·사이드바 · 업데이트 버튼 `v2.33.6` · `sw.js` `CACHE_NAME = 'boss-talk-v2.33.6'` · `dashboard.js` `2.33.6` · `store-control.js` `version: '2.33.6'` · `PATCH_NOTES` v2.33.6(`latest:true`, 쉬운 한국어 4줄 · v2.33.5 `latest:false`) · **DB 변경 없음**.
- **v2.33.5 — 👑 닉네임만 표시(로그인 아이디 숨김) · 등급별 움직이는 알약 마크 (왕관은 사장님 본인 전용)**: `authorDisplayName()`(닉네임이 비어 있으면 아이디로 폴백하지 않고 `회원`) · `gradeKindOfRole(role)` · `authorRoleMap()` · `authorGrade(authorId)` · `gradeBadgeEl(kind)` · `authorGradeBadge(authorId)` · `loadAuthorRoleAccounts()`(관리자 로그인·첫 화면에서 `list_accounts_as_admin` 으로 회원 등급을 미리 받아 둠). 글 목록(PC 행 `buildPostRow` · 모바일 카드 · 레시피 카드 `buildAuthorButton`)·글 상세·댓글·대댓글 · `🔗 커뮤니티 연동` 목록 · 이전/다음 글 메타 · 댓글 알림 모두 **닉네임만** 보여 주고, 닉네임 바로 옆에 등급 알약 마크(`.grade-badge`)가 붙습니다.
  - **👑 관리자 = 사장님 본인(`dldydtjq159`) 전용**: `authorGrade()` 가 `dldydtjq159` 일 때만 `owner` — `.grade-badge--owner.owner-crown-badge`(`role="img"` · `aria-label="관리자"` · `data-owner-badge="1"`), 황금 그라데이션 왕관 SVG(`#ownerCrownGoldGrad`) + `관리자` 글씨 + 골드 빛 스윙(`ownerCrownShine` 2.8s) + 살짝 뜨고 빛나는 `ownerCrownFloat` 2.8s. 다른 `admin` 계정은 이 마크가 절대 붙지 않습니다(실제 기능 권한 `role === 'admin'` 은 그대로).
  - **다른 등급 = 왕관 없이 등급 색 움직이는 글씨 알약**: `vip`(와 `dldydtjq159` 가 아닌 `admin` 계정) → `💎 VIP`(블루·퍼플, `gradeBadgeGlowVip` + `gradeBadgeFlow`), `member` → `⭐ 일반`(에메랄드, `gradeBadgeTwinkle`), `staff` → `🛡️ 직원`(틸, `gradeBadgePulse`), `alba` → `✨ 알바`(앰버, `gradeBadgeBounce`). 모두 `inline-flex` · `white-space: nowrap` · `flex-shrink: 0` · 2.6~3.4초 주기 · 밝은 테마 색 보정 · `@media (prefers-reduced-motion: reduce)` 정지.
  - **글쓰기/수정/자료실 작성자 표시**: `#composeWriter`·`#recipeWriter`·`#resourceWriter` 에서 `닉네임(아이디)` → `닉네임` 만. 댓글 작성자 표시·수정 이력(`edited_by_nickname` 없으면 `회원`)·작성자 필터 칩·`aria-label`/`title` 도 같은 표시 이름 사용.
  - **레이아웃**: `layout-v2140.css` PC `.bt-feed-cols, .bt-row` 작성자 칸 108→136px · 모바일 슬림 카드 알약 16px(`.post-card--slim .grade-badge`) · 행 17px · 댓글 18px · 상세 20px.
  - 앱 버전 `v2.33.5` · `?v=2.33.5` · 푸터·사이드바 `v2.33.5` · `sw.js` `CACHE_NAME = 'boss-talk-v2.33.5'` · `dashboard.js` `2.33.5` · `store-control.js` `version: '2.33.5'` · `PATCH_NOTES` v2.33.5(v2.33.4 `latest:false`) · **DB 변경 없음**.
- **v2.33.4 — 🧹 자유·갤러리 게시판을 화면에서 숨김 · 🔗 관리자 전용 커뮤니티 연동**: `HIDDEN_BOARDS_IN_OPS = ['자유', '갤러리']` · `isHiddenBoardInOps()`(이름에 `자유`·`갤러리` 포함 또는 `board_type === 'image'`)로 `자유`·`갤러리` 게시판을 boss-talk 화면에서만 걸러냄 — `canAccessCategory`·`canViewPost`·`allCategories`·`writeCategories`·`defaultWriteCategory`·`postInCurrentListScope` 수정으로 PC 사이드바 · 모바일 그룹 탭/시트 · 게시판 필터 칩 · 글쓰기/자료실 카테고리 선택지 · `전체` 목록 · 검색 · 이전/다음 글 · 새 글 배너 · 안 읽은 배지에서 빠짐. `state.composeCategory`/`resourceCategory` 초기값은 빈 값 → 글쓰기 열 때 첫 접근 가능 탭으로 폴백. **DB(`public.boards`·`public.posts`) 행은 삭제·수정 없이 그대로 보존**(`kky-community` 와 공유) · `PATCH_NOTES` v2.33.4 추가(v2.33.3 `latest:false`) · DB 변경 없음 · 모바일 390/320px 가로 넘침 0.
  - **🔗 커뮤니티 연동 (관리자 전용)**: `OPS_SYNC_TAB = '커뮤니티 연동'` · `OPS_SYNC_MARKER = '<!--OPS_SYNC:1-->'` · `hasOpsSyncMarker`/`stripOpsSyncMarker`/`addOpsSyncMarker` — 새 커뮤니티 사이트(`kky-community`)가 연동 체크한 글의 본문 끝 마커를 읽어 마커 글이 붙은 글만 한 번에 모아 보여 줌. `canAccessCategory` (`role === 'admin'` 만 true) · `canViewPost` (연동 글은 관리자만, `자유`·`갤러리` 연동 글도 관리자에게만) · `filteredPosts` `opsTab` 분기 · `postInCurrentListScope` · `boardPostCount`(연동 글 수) · PC 사이드바/모바일 그룹 탭·시트 `🔗 커뮤니티 연동`(관리자 태그·link 아이콘·읽기 전용) · `전체` 목록에서는 `자유`·`갤러리` 글 숨김 · 카드/행/상세 `🔗 연동` 배지(`.ops-sync-badge`) + 원래 게시판 배지 · 본문·미리보기·요약·휴지통·수정칸에서 마커 제거(수정 저장 시 재부착) · 빈 화면 안내.
  - 앱 버전 `v2.33.4` · `?v=2.33.4` · 푸터·사이드바 `v2.33.4` · `sw.js` `CACHE_NAME = 'boss-talk-v2.33.4'` · `dashboard.js` `2.33.4` · `store-control.js` `version: '2.33.4'`.
- **v2.33.3 — ✨ 업데이트 내역 버튼 · 누구나 읽기 쉬운 패치노트**: PC 본문 상단 바에 `✨ 업데이트 v2.33.3`(`#updateBtnPc` · `.updates-btn`), 모바일 헤더 바로 아래 유틸 바에 `✨ 업데이트 v2.33.3` 알약(`#updateBtnMobile` · `.updates-pill`)을 추가해 누르면 `#patchNotesOverlay`(`openPatchNotes()`)가 열림 — 기존 사이드바 `#sbVer`·푸터 `#footerVersion` 도 `📋 변경 내역 보기 · v2.33.3` 버튼으로 다듬어 클릭 가능함이 분명히 보임. 모달 상단에 안내(`#patchNotesHint` — `최신 업데이트부터 보여 드려요 · 누르거나 바깥을 탭하면 닫혀요`), 최신 카드 `최신` 배지. `PATCH_NOTES` 는 v2.33.3(`latest:true`)을 맨 위에 추가하고 v2.33.2(`latest:false`)~v2.22.0 전 버전을 개발 용어 없이 쉬운 한국어 한 줄 제목 + 핵심 2~4줄로 다시 씀. 글자 크기 상향(PC 12.5px · 모바일 12px). **DB 변경 없음**. 모바일 390/320px 가로 넘침 0.
  - 앱 버전 `v2.33.3` · `?v=2.33.3` · 푸터·사이드바 `v2.33.3` · `sw.js` `CACHE_NAME = 'boss-talk-v2.33.3'` · `dashboard.js` `2.33.3` · `store-control.js` `version: '2.33.3'`.
- **v2.33.2 — ⏳ 품절 7일 안내 · 🔥 지금 품절 한눈에 보기**: `메뉴 · 옵션 품절` 탭 안내 문구(`#scSoPeriodHint` · `.sc-so-hint`)에 `⏳ 기본 7일` 배지와 `배민 기본 품절 기간 7일(1주일) · 쿠팡이츠는 품절 시 숨김 / 해제 시 숨김 해제(판매 중)`(`SO_PERIOD_NOTE`)을 표시하고, 요청 문구(`buildRequestText`)의 `[메뉴 · 옵션 품절] 배민 4곳` 아래에도 `· 기본 품절 기간: …` 한 줄을 넣음. `품절만` 목록의 🍽️ 품절 메뉴 섹션 헤더(`.sc-so-sec-period`)와 `#scSoNowBar` 에도 `⏳ 기본 7일` 작은 배지. **`#scSoNowBar`(지금 품절 요약 바)** — `#scSoSummary` 바로 아래에 두고 현재 매장 필터 기준 품절 항목이 1개 이상일 때만 표시(0건이면 `hidden`). `🔥 지금 품절 N` · `⏳ 기본 7일` · `품절만 보기 →`(`#scSoNowGo`) 머리글과 품절 메뉴·옵션 이름 칩(`.sc-now-chip[data-sc-now-key]`, 🍽️/🧩)을 나열. 칩을 누르면 v2.33.0 `performSoldOutJump(kind, key)`로 해당 행 스크롤·강조, `품절만 보기 →`는 `showSoldOutOnly()`로 `state.soUi.mode='soldout'` 전환 + `#scSoList` 맨 위로 이동(필터·검색어 때문에 품절만 목록이 0건이면 필터 자동 초기화). 5개 초과면 `외 N건 더보기 ▾`(`#scSoNowFold`)로 접고 펼침(`.is-open` max-height 122px 세로 스크롤). 품절 토글(판매중 → 품절) 직후 `notifySoldOutApplied()`가 `#scSoNowBar`를 즉시 갱신·1.8초 강조(`.is-flash`)하고 토스트(`🍽️ '메뉴' 품절 적용 — 현재 품절 메뉴 N · 옵션 M`)에 **`품절만 보기 →` 액션 버튼**(`notify` 3번째 인자 → app.js `toast(message, variant, action)` · `.toast.has-action` · `.toast-action`, 5.2초 유지)을 붙임. v2.33.0/2.33.1 기능(3단 탭 · 칩 이동 · 새로고침 · 품절만 섹션 · 빈 상태 · 전체 판매중) 그대로. **DB 변경 없음**. 모바일 390/320px 가로 넘침 0.
  - 앱 버전 `v2.33.2` · `?v=2.33.2` · 푸터·사이드바 `v2.33.2` · `sw.js` `CACHE_NAME = 'boss-talk-v2.33.2'` · `dashboard.js` `2.33.2` · `store-control.js` `version: '2.33.2'`.
- **v2.33.1 — 🗂️ 품절 메뉴·옵션 모아보기 (품절만)**: `메뉴 · 옵션 품절` 탭의 모드 탭을 `메뉴 | 옵션 | 품절만 N` 3단으로 확장(`#scSoModeMenus` · `#scSoModeOptions` · `#scSoModeSoldOut` · `#scSoModeSoldOutNum`, `role="tab"` · `aria-selected` · `.is-active`). `state.soUi.mode = 'soldout'`이면 판매중 항목은 숨기고 품절된 것만 `🍽️ 품절 메뉴 (N)` · `🧩 품절 옵션 (N)` 두 섹션(`.sc-so-soldout-sec`)으로 모아 렌더링 — 각 행(`.sc-so-row`)은 매장명(옵션은 옵션그룹명) 태그(`.sc-so-tag`)·가격·`적용 대기` 배지·자동 해제 시각·토글 스위치 그대로이고, 토글을 끄면 즉시 목록에서 빠지고 `품절만 N` 카운트가 갱신. 매장 필터(`#scSoChips`)·검색어(`#scSoSearch`)가 그대로 적용되고, 0건이면 `지금 품절된 메뉴·옵션이 없어요.` / 필터·검색 불일치 시 `선택한 조건에 맞는 품절 항목이 없어요.` + `필터 초기화` 버튼(`data-sc-so-reset`). `전체 판매중`(`soldOutAllOn`)은 품절만 모드에서 보이는 품절 메뉴·옵션만 판매중으로. v2.33.0 호환 — 요약 칩·`#scSoldOutDigest` 클릭 시 품절만 모드에서 해당 품절 항목이 보이면 그대로 이동·강조, 아니면 기존처럼 메뉴/옵션 모드로 전환해 이동. `🔄 새로고침` 동일 동작. **DB 변경 없음**(`store_controls.updated_at` 불변).
  - 앱 버전 `v2.33.1` · `?v=2.33.1` · 푸터·사이드바 `v2.33.1` · `sw.js` `CACHE_NAME = 'boss-talk-v2.33.1'` · `dashboard.js` `2.33.1` · `store-control.js` `version: '2.33.1'`.
- **v2.33.0 — 🔎 품절 칩 이동 · 🔄 새로고침으로 반영 확인**:
  - **🔎 품절 칩 클릭 → 해당 메뉴/옵션으로 이동**: `메뉴·옵션 품절` 탭 상단 `#scSoSummary`의 `품절 메뉴 N` · `품절 옵션 N` · `적용 대기 N건` 칩이 `<button type="button" class="sc-sum sc-sum-btn" data-sc-so-jump="menus|options|pending">`이 되어 눌리면 `performSoldOutJump(kind)`가 해당 모드로 전환하고 첫 품절 항목 행으로 스크롤 이동(`scrollIntoView({block:'center'})`) + 1.9초 강조(`.sc-so-row.is-jump-target`). 현재 매장 필터·검색어로 그 항목이 안 보이면 검색어를 비우고 `전체 N곳`으로 자동 전환, 옵션 그룹은 펼침. 품절 항목이 0개면 이동 없이 토스트(`품절된 메뉴가 없어요` · `품절된 옵션이 없어요` · `적용 대기 중인 항목이 없어요`). 같은 칩을 다시 누르면 다음 품절 항목으로 순환(`state.soJump`). `#scSoldOutDigest`의 `.sc-digest-item`(`data-digest-key`)을 눌러도 같은 이동 헬퍼로 이동(입력·버튼 클릭은 제외).
  - **🔄 새로고침(`#scSoRefresh`)**: `전체 판매중` · `변경 되돌리기` 옆에 추가 — 저장 안 된 변경(0.8초 자동 저장 디바운스 포함)을 먼저 flush(`flushBeforeSoRefresh` → `runAutosave`)하고 `get_store_controls_as_admin`을 다시 읽어 최신 `soldOutMenus/Options`·`appliedSoldOutMenus/Options`를 반영·재렌더. 결과를 `#scSoRefreshStatus` 한 줄(`data-state="done|pending|latest|error"`)과 토스트로 안내 — `✅ 방금 바뀐 N건이 실제로 반영됐어요!` / `⏳ 아직 반영 대기 N건 — 5분 자동 반영 후 다시 눌러 확인해 주세요` / `최신 상태예요 — 적용 대기 없음` / 실패 시 현재 화면 유지 + 실패 토스트. 누르는 동안 버튼 `🔄 불러오는 중…` · `disabled` · `aria-busy`, 품절 토글·전체 판매중·되돌리기 잠금(중복·자동 저장 충돌 방지). 미리보기 모드에서는 `localStorage`를 다시 읽음. **DB 스키마 변경 없음**(`store_controls.updated_at` 불변).
  - 앱 버전 `v2.33.0` · `?v=2.33.0` · 푸터·사이드바 `v2.33.0` · `sw.js` `CACHE_NAME = 'boss-talk-v2.33.0'` · `dashboard.js` `2.33.0` · `store-control.js` `version: '2.33.0'`.
- **v2.32.1 — 🏦 급여명세서 계좌 표시 · 📤 이미지로 공유**:
  - **🏦 급여명세서에 입금 계좌**: `#payslipOverlay` 명세서(관리자 회원별·본인 프로필 양쪽)의 지급/공제 요약 아래 `#payslipBank` 박스에 **은행명 · 계좌번호 전체 · 예금주**가 보임(예 `국민 1101-2345-6789 예금주 김알바`). 계좌가 없으면 `계좌 미등록`. 관리자는 기존 `state.adminBankInfo`(`get_account_bank_info_as_admin`), 알바·직원 본인은 **새 본인용 RPC `get_my_bank_info_as(p_token)`**(`api.getMyBankInfo` → `loadMyBankInfo` → `state.myBankInfo`) 로 본인 계좌 1건만 받아 표시 — 타인 계좌는 조회·노출되지 않음(비관리자 `openAdminPayslip` 차단 유지).
  - **📤 이미지로 공유**: 명세서 툴바의 `📤 이미지로 공유`(`#payslipShareBtn`, 🖨️ 옆) → 명세서 내용을 1080px 폭 PNG 로 canvas 직접 렌더링(`buildPayslipImageCanvas` · 외부 라이브러리 없음 · 기존 공유 카드 다크/오렌지 스타일·`Noto Sans KR` 재사용). 이미지에 이름·지급월·시급/주휴/3.3%/4대보험·출근 일수·총 근무시간·기본급·주휴수당·지급 합계·공제(3.3% 사업소득 또는 4대보험 항목별)·가불·실수령 예상액·입금 계좌·발급일(오늘 KST)·역북점.com 포함. `navigator.share({ files:[File] })` 지원 기기는 공유 시트(이미지만 · 토스트 `📤 급여명세서 이미지를 공유했어요`), 미지원/실패 시 PNG 다운로드(토스트 `💾 급여명세서 이미지를 저장했어요`), 공유 취소(AbortError)는 아무 것도 안 함. 관리자 모드·본인 모드 둘 다 동작하고 기존 🖨️ PDF 저장/인쇄는 그대로.
  - **DB**: `get_my_bank_info_as(p_token text)` 본인 계좌 1건 조회 RPC 추가(멱등 · `/workspace/boss-talk-v2321-my-bank-migration.sql` · `schema.sql`·`boss-talk-supabase-setup.sql` 동기화 · `store_controls.updated_at` 불변 · 관리자용 RPC·`account_bank_info` RLS 잠금 유지).
  - 앱 버전 `v2.32.1` · `?v=2.32.1` · 푸터·사이드바 `v2.32.1` · `sw.js` `CACHE_NAME = 'boss-talk-v2.32.1'` · `dashboard.js` `2.32.1` · `store-control.js` `version: '2.32.1'`.
- **v2.32.0 — 🏦 급여 계좌 복사 · 💰 입금할 금액 · 🛡️ 4대보험 공제**:
  - **🏦 급여 계좌 · 💰 입금할 금액 열**: 회원 관리 맨 위 `#adminPaySummarySection` 요약 표가 `회원 | 오늘 | 출근 | 퇴근 | 출근 일수 | 근무시간 | 예상 급여 | 가불 | 입금할 금액 | 급여 계좌` 10칸으로 늘어남. `실수령 예상` → **`입금할 금액`**(= 예상 급여 − 공제 − 가불 · 0원 이하면 ⚠️). `급여 계좌` 칸은 은행명 + 계좌번호 끝 4자리 마스킹(`국민 ****-**-**6789`)이고, `📋 계좌`(계좌번호 전체를 숫자만 복사) · `📋 계좌+금액`(두 줄: `은행 계좌번호` / `금액`) · 입금할 금액 칸 `📋 금액`(숫자만) 버튼이 붙음. 계좌 미등록 회원은 `계좌 없음`, 합계 행은 `계좌 N/M명`. 계좌 등록·수정·삭제 직후 표에 바로 반영(관리자 전용 `state.adminBankInfo` 재사용 · 일반 회원 미노출).
  - **🛡️ 4대보험 공제 체크박스**: 회원별 `💰 시급·급여` 박스에 `4대보험` 체크박스 추가(`data-payroll-ins`). 체크하면 지급 총액(기본급+주휴수당) 기준으로 국민연금 5.0% · 건강보험 3.595% · 장기요양(건강보험료 × 13.90%) · 고용보험 0.9%(합계 약 9.99% · 산재보험 제외 · 2027년 요율 기준 참고용)가 자동 공제되어 표·합계 행·급여명세서·CSV·프로필 본인 예상 급여·달력 요약에 모두 반영됨. **3.3% 원천징수와는 상호 배타**(한쪽을 체크하면 다른 쪽 자동 해제, 서버에서도 `p_insurance_4` 우선으로 저장).
  - **DB**: `accounts.insurance_4 boolean not null default false` · `set_account_payroll_as_admin` 6인자 재정의(5인자 함수 drop · 옛 호출 하위 호환) · `list_my_attendance_as`·`attendance_toggle_as`·`list_attendance_as`·`list_accounts_as_admin` 에 `insurance_4` 추가 · 마이그레이션 `/workspace/boss-talk-v2320-insurance-migration.sql`(멱등) · `schema.sql`·`boss-talk-supabase-setup.sql` 동기화 · `store_controls.updated_at` 불변.
  - 앱 버전 `v2.32.0` · `?v=2.32.0` · 푸터·사이드바 `v2.32.0` · `sw.js` `CACHE_NAME = 'boss-talk-v2.32.0'` · `dashboard.js` `2.32.0` · `store-control.js` `version: '2.32.0'`.
- **v2.31.1 — ⏰ 출퇴근·일당 한눈에에 오늘 출근·퇴근 시각 추가**:
  - **⏰ 오늘 출근·퇴근 시각 열**: 회원 관리 맨 위 `#adminPaySummarySection` 요약 표의 열 순서가 `회원 | 오늘 | 출근 | 퇴근 | 출근 일수 | 근무시간 | 예상 급여 | 가불 | 실수령 예상` 9칸으로 늘어남. `출근`·`퇴근` 칸은 **오늘(today)** 기록 기준 KST 24시간제 `HH:MM`(기존 `fmtAttClock` 표기와 동일)이고, 근무 중이면 퇴근 칸에 `근무 중`, 출근 전이거나 오늘 기록이 없으면 둘 다 `—`. 지난달처럼 다른 달을 볼 때도 오늘 상태와 같은 출처(`state.adminAttendance` · 없으면 불러오지 못한 상태로 `—`)를 씀.
  - **데이터**: 기존 `list_attendance_as` 응답(`items`·`by_account`)만 재사용 — **DB 스키마 변경 없음**(`schema.sql` 무수정 · `store_controls.updated_at` 불변). 행 `data-ap-sum-clock-in/clock-out/clock-state` · `aria-label`에 시각 포함 · 전체 합계 행은 기존 합계 유지(시각 열은 `—`).
  - **레이아웃**: PC 다이얼로그 900px 안에서 표 `min-width: 740px`로 조정해 9칸도 가로 넘침 없음, 모바일은 표 `min-width: 640px`로 섹션 안 가로 스크롤·첫 열 sticky 유지.
  - 앱 버전 `v2.31.1` · `?v=2.31.1` · 푸터·사이드바 `v2.31.1` · `sw.js` `CACHE_NAME = 'boss-talk-v2.31.1'` · `dashboard.js` `2.31.1` · `store-control.js` `version: '2.31.1'`.
- **v2.31.0 — ⏱️ 출퇴근 확인 팝업 · 💰 출퇴근·일당 한눈에**:
  - **⏱️ 출퇴근 확인 팝업 (`#attConfirmOverlay`)**: 홈 `⏱️ 오늘 출퇴근` 카드의 `#homeAttToggleBtn`과 프로필의 `#profileAttToggleBtn`(둘 다 `data-att-toggle`)을 누르면 곧바로 찍지 않고 확인 모달을 먼저 띄움. 모달에는 지금 시각(KST `오전/오후 h:mm` · `#attConfirmTime`) · 하려는 동작(`⏱️ 출근하시겠어요?` / `🌙 퇴근하시겠어요?`) · 입력해 둔 메모(`#attConfirmMemo`, 있으면) · `취소` / `출근 확인`·`퇴근 확인` 버튼이 있고, **확인을 눌렀을 때만** 기존 `attendanceToggle`(`attendance_toggle_as` RPC)을 호출함. 취소 · 바깥 클릭 · `Esc` 로 닫으면 아무것도 기록하지 않으며, 처리 중에는 버튼을 잠가(`busy`) 두 번 눌러도 한 번만 기록됨. 두 버튼 모두 `requestAttendanceToggle` → `confirmAttendanceToggle` 같은 확인 로직을 탄다.
  - **💰 출퇴근·일당 한눈에 (`#adminPaySummarySection` · 회원 관리 맨 위 · 관리자 전용)**: 이 달(월 이동 `<` `>` `이번 달` · 지난달 정산도 가능)의 회원별 **오늘 상태**(🟢 근무 중 / 🌙 퇴근 / ⚪ 출근 전) · **등급 배지** · **출근 일수** · **총 근무시간** · **예상 급여**(시급·주휴수당 반영 · 3.3% 원천징수 공제 안내) · **가불 합계** · **실수령 예상액**(= 예상 급여 − 공제 − 가불, 0원 이하면 ⚠️)을 한 표로 보여 주고, 맨 아래 **전체 합계 행**(총 일수·총 시간·총 예상 급여·총 공제·총 가불·총 실수령 · 인원/근무 중 인원)을 붙임. 기존 `list_attendance_as`(`items`·`by_account`) · `payroll_advances`(`state.adminAdvances`) · `calcAttPayrollOne` 재사용, **DB 스키마 변경 없음**(`store_controls.updated_at` 등 무변경). 접힌 헤더 `#adminPaySummarySub` 에 한 줄 요약 · 접기/펼치기 상태 `bossTalk.attCalOpen.v1` `paySummary` · 표의 회원 행을 누르면(키보드 Enter/Space) 그 회원의 기존 출퇴근 달력(`adminMember`)이 바로 열림 · `renderRoleList` 마다 다시 계산되어 시급·가불·출퇴근 수정이 즉시 반영 · 관리자만 보고 일반 회원·알바·직원에게는 섹션·숫자가 보이지 않음(roleOverlay + 관리자 토큰 RPC).
  - **PC 회원 관리 다이얼로그 확장**: 표가 한눈에 들어오도록 PC 레이아웃에서만 `.role-dialog` 를 `min(900px, 100%)` 로 넓힘(모바일 레이아웃은 기존 그대로, 표는 섹션 안에서 가로 스크롤 · 첫 열 고정).
  - 앱 버전 `v2.31.0` · `?v=2.31.0` · 푸터·사이드바 `v2.31.0` · `sw.js` `CACHE_NAME = 'boss-talk-v2.31.0'` · `dashboard.js` `2.31.0` · `store-control.js` `version: '2.31.0'`.
- **v2.30.0 — 🔐 자료실 권한 · 🧑‍🍳 알바·직원 등급 · ✏️ 회원 닉네임 변경**:
  - **DB (`boss-talk-v2300-tab-roles-migration.sql` · 멱등)**: 새 잠금 테이블 `public.tab_roles`(`target_key` PK · `read_role`·`write_role`·`comment_role` CHECK · `updated_at`·`updated_by` · RLS enable + anon/authenticated 직접 권한 전면 회수 · `자료실` 행 `admin/admin/admin` 시드).
  - **RPC (SECURITY DEFINER · `search_path=public`)**: `get_tab_roles_as(p_token)`(로그인 회원 누구나 · `{ok, roles}` · 잘못된 토큰 `invalid_token`) · `save_tab_role_as_admin(p_token, p_target_key, p_read_role, p_write_role, p_comment_role)`(관리자만 · 지금은 `자료실` 만 · `forbidden`/`invalid_target`/`invalid_role`) · `admin_set_account_nickname_as_admin(p_token, p_user_id, p_nickname)`(관리자만 · `accounts.nickname` + 같은 `author_id` 의 `posts.nickname`·`comments.nickname` 함께 UPDATE · 1~20자·제어문자 금지 → `invalid_nickname`) · `get_my_profile_as(p_token)`(로그인한 본인 닉네임·등급 — 새로고침 반영).
  - **서버 판정**: `bt_board_read_role`/`bt_board_write_role`/`bt_board_comment_role` 이 `boards` 행 → `tab_roles` 행 → 기존 기본값 순서로 반환 · `bt_post_readable` 은 **읽기 등급 이상 또는 쓰기 등급 이상**이면 열람 허용 · `create_post_as` 등 게시판 RPC 가 `tab_roles`·새 등급을 따름.
  - **등급 2종 추가 — 알바(`alba`) · 직원(`staff`)**: 서열 `guest(0) < alba(1) < staff(2) < member(3) < vip(4) < admin(5)`. `BT_ROLE_RANK`·`bt_role_rank`·`accounts.role`·`boards`/`posts`/`site_notices` CHECK·`validRole`/`normalizeRole`/`ROLE_LABEL`·게시판 RPC·회원 등급 변경 RPC·`get_my_role`·회원 관리 등급 버튼(알바·직원·일반·VIP·관리자)·배지·요약·게시판 등급 드롭다운·공지 대상 등급에 반영. 닉네임 CHECK 는 1~20자로 확장(회원가입 검증은 2~12자 유지).
  - **🔐 자료실 화면**: `canAccessCategory` 는 **읽기 권한 또는 쓰기 권한**이 있으면 접근 허용. 자료실 탭·배너(`#resourceBanner`)·`자료 올리기`·필터 칩·전체 글 목록·검색 결과가 모두 `tab_roles` 기준으로 바뀌며, 접근 가능한 탭이 없으면(일반·알바·직원) 빈 화면 없이 `리뷰 자동 답글` 안내 화면으로 대체됩니다(`defaultCategoryForRole`). 게시판 관리 모달의 `📁 자료실 (고정 탭)` 섹션에서 읽기·글쓰기·댓글 등급을 골라 저장하면 즉시 화면에 반영됩니다.
  - **✏️ 회원 닉네임 변경**: 회원 관리 회원 행 `✏️ 닉네임` → 현재 닉네임을 보여 주는 입력줄 → 확인 다이얼로그 → 저장. `accounts.nickname`·글·댓글 닉네임 스냅샷이 함께 바뀌고, 그 회원이 새로고침하면 `get_my_profile_as` 로 새 닉네임·등급이 반영됩니다. `📝 메모` 의 `관리자 별명(관리자만 보임)`과는 별개입니다.
  - 앱 버전 `v2.30.0` · `?v=2.30.0` · 푸터·사이드바 `v2.30.0` · `sw.js` `CACHE_NAME = 'boss-talk-v2.30.0'` · `dashboard.js` `2.30.0` · `store-control.js` `version: '2.30.0'` · `schema.sql` · `boss-talk-supabase-setup.sql`.
- **v2.29.0 — 🏦 급여 계좌 · 💸 가불/선지급 · 📅 공휴일·대체공휴일 자동 표시 · 📋 패치노트**:
  - **DB (`boss-talk-v2290-account-advances-migration.sql`)**: `public.account_bank_info`(accounts 와 분리된 급여 계좌 테이블 — `account_id` PK → `accounts(user_id)` ON DELETE CASCADE · `bank_name`·`account_number`·`account_holder`·`note`·`updated_at`·`updated_by` · RLS enable + anon/authenticated 직접 SELECT/INSERT/UPDATE/DELETE 전면 REVOKE, 허용 정책 없음) · `public.payroll_advances`(`id`·`account_id`→`accounts(user_id)` cascade · `advance_date`·`amount` CHECK(0 < amount ≤ 100,000,000)·`memo`·`created_at`·`created_by` · RLS 잠금).
  - **관리자 RPC (SECURITY DEFINER · search_path=public · 관리자 토큰 검증, 미권한 `forbidden`)**: `get_account_bank_info_as_admin(p_token, p_account_id default null)` · `set_account_bank_info_as_admin(p_token, p_account_id, p_bank_name, p_account_number, p_account_holder, p_note default '')`(계좌번호 숫자만 정규화 6~20자리 · 은행명 필수 → `invalid_bank_name`/`invalid_account_number`) · `delete_account_bank_info_as_admin(p_token, p_account_id)` · `list_payroll_advances_as_admin(p_token, p_month default null, p_account_id default null)`(월 `YYYY-MM`·`invalid_month` · `{items, by_account, total}`) · `add_payroll_advance_as_admin(p_token, p_account_id, p_advance_date, p_amount, p_memo default '')`(`invalid_date`/`invalid_amount`) · `delete_payroll_advance_as_admin(p_token, p_id)` · 본인용 `list_my_payroll_advances_as(p_token, p_month default null)`(본인 계정의 해당 월 내역만 · 월 생략 시 이번 달 KST).
  - **🏦 급여 계좌 (관리자 `회원 관리` 회원 행 `💰 시급·급여` 박스 안)**: 접기/펼치기 `🏦 급여 계좌` 버튼(기본 접힘 · 등록 시 `등록됨` 배지). 펼치면 `국민 ****-**-**6789`처럼 **끝 4자리만 마스킹**한 저장 줄 + `👁️ 보기`/`🙈 숨기기`(누를 때만 전체 표시 · 입력칸도 password↔text 전환) + `📋 복사`(숫자만 클립보드) + 은행·계좌번호·예금주·메모 입력칸 + `저장`/`삭제`. 계좌는 `accounts` 행이 아닌 별도 잠금 테이블에만 저장되어 일반 회원·anon 에게 노출되지 않습니다. **급여명세서에는 관리자 보기일 때도 계좌를 표시하지 않습니다.**
  - **💸 가불/선지급 (회원 행)**: 접기/펼치기 `💸 가불/선지급` 버튼 + 이번 달 월 합계 배지(`가불 -60,000원`) · 날짜/금액/메모 입력 → `추가` · 목록에서 `삭제`(확인 다이얼로그). 해당 월 가불 합계가 **실수령 예상액에서 자동 차감**됩니다.
  - **실수령액 자동 차감 (`calcAttPayrollOne`/`calcAttPayrollByAccount` 세 번째 인자 `advances`)**: 회원 행 월 요약 · 관리자 `📅 전체 출퇴근 달력` 월 요약(접힌 헤더 포함) · 회원별 달력 · 프로필 본인 예상 급여 · **급여명세서** 모두에서 `기본급 + 주휴수당 = 지급 합계` → `공제(3.3%)`(적용 시) → `선지급·가불 차감 (-X원)`(있을 때만) → **`실수령 예상액 = 지급 합계 − 공제 − 가불 합계`**. 0원보다 작으면 마이너스 금액을 그대로 표시하고 `⚠️ 0원 이하`·초과 차감 경고를 붙입니다. 급여명세서 하단에는 `선지급·가불 내역`(일자·금액·메모·합계)이 추가되고, `📥 CSV`에는 `[월 합계 요약 · 공제·가불 반영]`(이름·지급 합계·공제(3.3%)·가불 차감·실수령 예상액)과 `[선지급·가불 내역]`이 뒤에 붙습니다(기존 헤더·행 유지).
  - **📅 공휴일 · 대체공휴일 자동 표시 (`window.getKrHoliday(dateStr)`)**: 2026·2027·2028년 한국 법정 공휴일·대체공휴일·선거일을 `dashboard.js`의 `KR_HOLIDAYS` 표에 수록(2026년 개정으로 공휴일이 된 노동절 5/1·제헌절 7/17과 그 대체공휴일 포함 · 설/추석 연휴 · 부처님오신날 · 2028-10-05 추석 대체공휴일 등). 출퇴근 달력(전체·프로필·홈·회원별)과 매출 달력은 날짜 숫자를 빨간색으로, 칸에 짧은 이름 태그(`신정`·`설`·`추석`·`대체`)를, `title`/`aria-label`/날짜 상세 카드에 공휴일 이름 배지(`신정`·`설날`·`대체공휴일 (설날)`)를 표시합니다. `매장 ON·OFF` 예약 마감·오픈의 시각 입력 옆과 예약 목록 줄에도 빨간 배지(`🔴 설날`)가 붙습니다.
  - **📋 업데이트 변경 내역(패치노트)**: 사이드바(`#sbVer`)·푸터(`#footerVersion`)의 버전 배지를 클릭 가능한 `button`으로 바꾸고, 누르면 `#patchNotesOverlay` 모달이 열려 `v2.29.0`~`v2.22.0` 9개 버전의 핵심 변경을 날짜·태그와 함께 보여 줍니다(내장 배열 `PATCH_NOTES` · 추가 DB·네트워크 호출 0 · Esc/바깥 클릭/✕ 닫기).
  - 앱 버전 `v2.29.0` · `?v=2.29.0` · 푸터·사이드바 `v2.29.0` · `sw.js` `CACHE_NAME = 'boss-talk-v2.29.0'` · `dashboard.js` `2.29.0` · `store-control.js` `version: '2.29.0'` · `schema.sql` · `boss-talk-supabase-setup.sql`.
- **v2.28.1 — 💰 달력 날짜 칸 일당 · 🧾 날짜 상세 당일 총 일당**:
  - **날짜 칸 일당(`.att-cal-pay` · `attCalDayPay`)**: 공용 달력 `buildAttCalendar` 의 모든 날짜 칸(`.att-cal-cell`)에 그 날 일당을 날짜·배지 아래 한 줄로 표시 — 관리자 `📅 전체 출퇴근 달력` 은 그날 근무한 인원 중 시급이 설정된 사람들의 **당일 기본급 합계**(`round(분/60 × 시급)` 합계 · 예 `65,195원`), 프로필(본인)·회원별 달력은 해당 회원의 **당일 급여**(`• 6.5h` 배지와 함께). 시급이 아무도 설정되지 않은 날은 기존처럼 `N명`/시간 배지만 표시합니다.
  - **좁은 화면 축약(`fmtAttPayShort`)**: 모바일 390/320px(및 `body.bt-mobile`)에서는 `.att-cal-pay-short` 로 `6.5만`·`5천` 처럼 만/천 단위로 축약하고(PC 는 `.att-cal-pay-full` 정확한 `65,195원`) 넘침 0 · 셀 높이 유지 · `title` 속성과 `aria-label` 에는 정확한 원 단위 금액을 포함합니다(`당일 일당 합계 65,195원`).
  - **날짜 클릭 상세 헤더 강조(`.att-cal-total-pay`)**: 상세 카드 상단에 `당일 총 일당 ○○,○○○원`(시급 설정 인원 기준 기본급 합계 · 주휴수당 적용 인원이 있으면 `(주휴 별도)`)을 한눈에 보이게 표시합니다. DB 변경 없음.
  - 앱 버전 `v2.28.1` · `?v=2.28.1` · 푸터·사이드바 `v2.28.1` · `sw.js` `CACHE_NAME = 'boss-talk-v2.28.1'` · `dashboard.js` `2.28.1` · `store-control.js` `version: '2.28.1'`.
- **v2.28.0 — 💰 출퇴근 수정·시급·주휴수당·급여명세서·CSV · 📅 달력 접기/펼치기**:
  - **DB (`boss-talk-v2280-payroll-migration.sql`)**: `accounts.hourly_wage`(0~1,000,000) · `weekly_holiday_pay` · `tax_withhold` · `attendance.edit_reason`/`updated_at`/`updated_by` · RPC `set_account_payroll_as_admin` · `update_attendance_as_admin`(work_date=clock_in KST 날짜 재계산 · `clock_out < clock_in` → `invalid_time`) · `create_attendance_as_admin` · `delete_attendance_as_admin` · `list_accounts_as_admin`/`list_attendance_as`/`list_my_attendance_as`/`attendance_toggle_as` 에 급여 설정 필드 추가(하위 호환) · `bt_attendance_row_json` 에 수정 이력 추가.
  - **급여 계산(`calcAttPayrollOne` · `calcAttPayrollByAccount`)**: 기본급 `round(분/60 × 시급)` · 주휴수당은 `weekly_holiday_pay` 이고 주(월~일 KST) 15시간 이상일 때 `min(주간시간, 40)/40 × 8시간 × 시급`(최대 8시간) · 3.3% 원천징수 `round(합계 × 0.033)` · 실수령 = 합계 − 공제 · 월 경계 주는 그 달 기록만 합산 · 주별 내역 접기/펼치기(`.att-cal-weeks`).
  - **날짜 클릭 상세 강화**: 사람별 이름 · 출근/퇴근 HH:MM · `N시간 N분 (총 M분)` · 메모 · `수정됨` 배지 + 수정 사유 · 시급 설정 시 `당일 급여 X원`(주휴 적용 시 `주휴 별도`) · 관리자 화면 각 기록 `✏️ 수정`/`🗑️ 삭제` + 하단 `＋ 이 날 기록 추가`(`#attEditOverlay` — 출근/퇴근 datetime-local KST · 메모 · 수정 사유 · 회원 선택).
  - **회원 행 `💰 시급·급여` 박스**(`buildRolePayrollBox`): 시급 입력 · `주휴수당 적용` · `3.3% 원천징수` 체크 · `저장`(`set_account_payroll_as_admin`) · `📄 급여명세서` · 월 요약 `⏱️ 이번 달 N일 · N시간 N분 · 예상 급여 X원 (기본 A + 주휴 B)`.
  - **전체 출퇴근 달력**: 월 요약 `총 N명 · M건 · H시간 M분 · 총 예상 급여 X원 (기본 A + 주휴 B)` · 우측 상단 `📥 CSV 다운로드`(UTF-8 BOM `\uFEFF` · `날짜,이름,출근,퇴근,근무(분),근무시간,시급,기본급,주휴수당,합계,메모,수정사유`) · 접힌 헤더에 `총 N명 · 이번 달 N시간 N분 · 예상 급여 X원` 한 줄 요약.
  - **📄 급여명세서**(`#payslipOverlay` · `renderPayslip`): A4 한 장 미리보기(성명 · 지급월 · 시급 · 주휴수당/원천징수 적용 여부 · 근무일수 · 총 근무시간/분 · 기본급 · 주휴수당 · 합계 · 공제 · 실수령 예상액 · 주별 내역 · 일자별 상세) + `🖨️ PDF 저장 / 인쇄`(`window.print()` · `@media print` 로 명세서만 출력).
  - **회원 본인 화면(프로필)**: 시급이 설정되면 `#profileAttPay` 에 이번 달 예상 급여 · `📄 급여명세서` 버튼 · 날짜 클릭 상세에 본인 당일 급여 표시.
  - **📅 달력 접기/펼치기(상태 `localStorage 'bossTalk.attCalOpen.v1'` 기억)**: 프로필 `#profileAttCalToggle`(`📅 달력 보기`/`📅 달력 접기`) · 홈 `#homeAttCalToggle`(`📅 달력`/`📅 달력 접기`) · 관리자 `#adminAllAttSection`(`<details>` 토글 · 접힌 요약 한 줄) · 회원별 달력 패널 열림 상태(`memberOpen`).
  - 앱 버전 `v2.28.0` · `?v=2.28.0` · 푸터·사이드바 `v2.28.0` · `sw.js` `CACHE_NAME = 'boss-talk-v2.28.0'` · `dashboard.js` `2.28.0` · `store-control.js` `version: '2.28.0'` · `schema.sql` · `boss-talk-supabase-setup.sql`.
- **v2.27.0 — 📅 출퇴근 달력 보기**:
  - **📅 출퇴근 달력 컴포넌트(`.att-cal` · `buildAttCalendar`)**: 월 이동 `<` / `YYYY년 M월` / `>` + `오늘` 버튼 · 월간 요약(`N일 출근 · 총 N시간 N분`) · 요일 헤더 `일 월 화 수 목 금 토`(일 빨강·토 파랑) · 날짜 칸에 상태 점/배지와 짧은 근무시간(`6.5h`, `근무중`) · 오늘 날짜 테두리 강조 · 선택된 날짜 강조. 날짜를 누르면 달력 바로 아래 상세 카드에 `출근 HH:MM` · `퇴근 HH:MM`(미퇴근이면 `근무 중`) · `근무 N시간 N분` · `메모` 표시(기록이 없으면 `이 날 출퇴근 기록이 없어요`).
  - **회원 화면**: 프로필 `⏱️ 오늘 출퇴근` 아래 `#profileAttCalendar` 에 이번 달 달력을 기본 표시 · 홈 `#homeAttendanceCard` 의 `📅 달력` 토글(`#homeAttCalToggle`)을 누르면 `#homeAttCalendar` 가 카드 안에 펼쳐짐. 달을 옮기면 `list_my_attendance_as(p_token, p_from, p_to)` 를 KST 월초~월말 날짜로 호출하고, 출근/퇴근을 누르면 달력에도 바로 반영됩니다.
  - **관리자 화면**: `회원 관리` 맨 위 접이식 `📅 전체 출퇴근 달력`(`#adminAllAttSection` · 날짜 칸에 `N명` 배지 · 날짜 클릭 시 그날 출근한 모든 회원의 이름·출근·퇴근·근무시간·메모) · 회원 행 `⏱️ 출퇴근 기록` 패널은 그 회원의 월별 달력(날짜 클릭 상세) + 하단 최근 기록 요약(`list_attendance_as(p_token, p_from, p_to, p_account_id)`).
  - **DB 변경 없음** — 기존 `public.attendance` 테이블과 `list_my_attendance_as` / `list_attendance_as` RPC 를 그대로 사용합니다. 앱 버전 `v2.27.0` · `?v=2.27.0` · 푸터·사이드바 `v2.27.0` · `sw.js` `CACHE_NAME = 'boss-talk-v2.27.0'` · `dashboard.js` `2.27.0` · `store-control.js` `version: '2.27.0'`.
- **v2.26.0 — ⏰ 예약 마감·오픈**:
  - **⏰ 예약 마감·오픈**: `매장 ON·OFF` 탭 `영업 ON·OFF` 안의 접이식 섹션 `#scSchedSection`(기본 펼침) — 대상(`전체 8곳` + 매장 8곳) · 동작(`마감`/`오픈`) · 시각(`datetime-local`, 기본 지금+1시간 KST) · 메모(선택) → `＋ 예약 추가`(`#scSchedAdd`). 목록은 `⏰ 1/1 (금) 오전 10:00 · 전체 8곳 · 오픈 · [예정]` 형식 + 예정만 `취소` 버튼, 완료/실패/취소 상태 배지와 결과 한 줄 · 최근 30일 기록(`#scSchedHistory`). 예정이 없으면 `예약된 마감·오픈이 없어요`. 홈 `지금 매장 상태` 카드 상단에 다음 예정 1건 배너 `#homeSchedBanner`(`⏰ 다음 예약: 1/1 10:00 · 전체 8곳 오픈`, 없으면 숨김, 클릭 시 예약 섹션으로 이동).
  - **DB**: `public.store_schedules`(RLS 잠금 · anon/authenticated 직접 접근 불가) + SECURITY DEFINER RPC — `list_store_schedules_as(p_token)` · `create_store_schedule_as(p_token, p_run_at, p_action, p_targets, p_memo)` · `cancel_store_schedule_as(p_token, p_id)` · `complete_store_schedule_as(p_token, p_id, p_status, p_result)`(실행기용 · done/failed · 이미 처리됐으면 `already_done`) · `get_due_store_schedules(p_now default now())`(anon 실행 허용 · 실행기 check.sh 용 · `{count, ids, rows}` · due 최대 20건). 검증 오류 코드 `forbidden`/`invalid_time`/`invalid_action`/`invalid_targets`/`not_found`/`not_pending`/`invalid_status`. 미리보기/DB 미설치 시 `localStorage 'bossTalk.storeSchedules.v1'` 폴백. 사이트는 예약 목록만 관리하고 실제 매장 반영은 5분 자동 반영 스케줄이 처리합니다.
  - 앱 버전 `v2.26.0` · `?v=2.26.0` · 푸터·사이드바 `v2.26.0` · `sw.js` `CACHE_NAME = 'boss-talk-v2.26.0'` · `dashboard.js` `2.26.0` · `store-control.js` `version: '2.26.0'` · `schema.sql` · `boss-talk-supabase-setup.sql`.
- **v2.25.0 — 🔄 최신 글 자동 새로고침 · 📌 안 읽은 새 글 배지 · 🌙 방해금지 시간 · 🔍 최근 검색어**:
  - **🔄 최신 글 자동 새로고침**: 목록 화면(`전체` · 게시판 목록)에서 60초마다 서버 최신 글을 확인(`checkNewPosts`)해 새 글이 생겼을 수 있으면 글 목록 위에 배너 `#newPostsBanner` (`🔄 새 글 N건 · 새로고침`)를 띄웁니다. 누르면 `applyNewPostsRefresh` → `refreshPosts({silent:true})` 로 목록만 갱신하고 **스크롤 위치를 유지**합니다(자동 삽입 없음). 백그라운드 탭(`document.hidden`) · 글 상세 · 글쓰기 모달 · 글쓰기/댓글 입력칸에 커서가 있으면 보류합니다. 목록 정렬 줄의 `🔄 자동 새로고침` 토글(`#autoRefreshToggle`, role=switch · 기본 켜짐 · `localStorage 'bossTalk.autoRefresh.v1'`, `'0'`=끔)로 끄고 켤 수 있습니다.
  - **📌 안 읽은 새 글 배지**: 게시판별 마지막으로 본 시각(`localStorage 'bossTalk.boardSeen.v1'` — `{ 게시판: ISO시각, __baseline: 첫 방문 시각 }`) 기준으로 안 읽은 새 글 개수를 PC 사이드바(`.sb-item .unread-badge`) · 상단 필터 칩(`#categoryChips`) · 모바일 5개 그룹 탭(`#btMobileNav`) · 그룹/게시판 바텀 시트(`#btGroupSheetList`·`#submenuList`)에 빨간 배지로 표시합니다. 해당 게시판을 열면(`selectCategory` · `openDetail` · 목록 갱신) 그 게시판 시각을 지금으로 저장해 0으로 초기화됩니다. 현재 등급이 볼 수 있는 게시판(`canAccessCategory`)만 · 상위 게시판 배지는 하위 게시판 합계 · 첫 방문 이전 글은 `__baseline` 으로 안 읽음에서 제외 · 최대 `99+`.
  - **🌙 방해금지 시간**: 프로필의 `📱 휴대폰 알림` 섹션 안 `#quietHoursBox` — `🌙 방해금지 시간` 토글(`#quietHoursEnabled`) + 시작/종료 시각(`#quietStart`·`#quietEnd`, 기본 `23:00`~`08:00`) · 상태 배지 `#quietHoursState` · 저장은 `localStorage 'bossTalk.quietHours.v1'` (`{ enabled, start, end }`). 저장할 때마다 `navigator.serviceWorker` 로 `{ type: 'BT_QUIET_HOURS', config }` 메시지를 보내 `sw.js` 가 Cache Storage(`bt-prefs-quiet-v1`)에 미러링(서비스 워커는 localStorage 를 읽을 수 없음) → `push` 이벤트에서 KST 기준 `isQuietHour(now, cfg)` 가 참이면 **알림을 표시하지 않습니다**(자정 넘는 구간·같은 날 구간 모두 지원 · 시작=종료면 방해금지 없음 · 꺼짐이면 그대로 표시). `sw.js` 에 `normalizeQuietConfig`·`quietMinutesOf`·`kstMinutesOf`·`isQuietHour`·`readQuietConfig`·`writeQuietConfig` 와 테스트용 `self.__btQuiet` 노출.
  - **🔍 최근 검색어**: 검색창(`#searchInput` · 레시피 `#recipeSearchInput`)에 포커스하면 최근 검색어 패널 `#recentSearchPanel`(`🕘 최근 검색어` · 칩 `#recentSearchChips` · 개별 `✕` 삭제 · `전체 삭제` `#recentSearchClearAll`)가 검색창 아래에 표시됩니다. 검색 실행(Enter) 때 저장 — `localStorage 'bossTalk.recentSearch.v1'` 최대 8개 · 중복 제거 · 최신 순. 칩을 누르면 즉시 그 검색어로 검색하고 목록을 갱신합니다. 패널은 포커스한 검색창(일반/레시피)으로 옮겨 붙어 모바일·PC 동일하게 동작합니다.
  - DB 스키마 변경 없음(브라우저 `localStorage` + `sw.js` 만 사용). 앱 버전 `v2.25.0` · `?v=2.25.0` · 푸터·사이드바 `v2.25.0` · `sw.js` `CACHE_NAME = 'boss-talk-v2.25.0'` · `dashboard.js` `2.25.0` · `store-control.js` `version: '2.25.0'`.
- **v2.23.0 — ⚡ 자주 쓰는 휴무 프리셋 · ⏰ 브레이크타임 원터치 토글 · 📢 품절 메뉴 한눈 모음 · ⏳ 품절 자동 해제 시각 · 🏦 입금 완료 체크·메모**:
  - **⚡ 자주 쓰는 휴무 프리셋**: `매장 ON·OFF` 탭 상단(`#scHolidayPresets`)과 홈 `지금 매장 상태` 카드(`#homeStorePresets`)에 `1시간 쉬기` · `3시간 쉬기` · `오늘 마감(내일 10:00까지)` · `지금 바로 오픈` 원터치 버튼 + 적용 대상 선택(`전체 8곳` 또는 매장별). 기존 자동 저장 경로(`save_store_controls_as_admin` RPC + `force`)로 한 번에 적용해 `updated_at`을 갱신하고, 실패 시 롤백 없이 에러만 안내합니다.
  - **⏰ 브레이크타임 원터치 토글**: 배민 4곳 카드에 `⏰ 브레이크타임` 스위치 + 시간 입력(기본 18:00~21:00). payload 확장 필드 `breakTimes[shopKey] = { enabled, start, end }` · 적용 기준 `appliedBreakTimes[shopKey]`(없으면 아무것도 안 함). 저장값이 없거나 `appliedBreakTimes`와 같으면 자동 감지 스케줄은 건드리지 않습니다.
  - **📢 품절 메뉴 한눈 모음**: `매장 ON·OFF` 탭 상단 `#scSoldOutDigest` 카드가 `soldOutMenus`·`soldOutOptions` 의 현재 품절 항목을 매장명·플랫폼·메뉴/옵션명으로 모아 보여 줍니다(없으면 `지금 품절된 메뉴가 없어요`).
  - **⏳ 품절 자동 해제 시각**: 선택 확장 필드 `soldOutUntil[shopId][메뉴명] = 'YYYY-MM-DDTHH:mm'` — 품절 항목에 `⏳ HH:MM 자동 해제 · 남은 ○분` 표시, 기한이 지나도 `soldOutMenus`에 남아 있으면 `⏳ 기한 지남`으로 강조(자동 삭제 없음). 품절 모음 카드에서 자동 해제 시각을 입력·지우기 할 수 있습니다.
  - **🏦 입금 완료 체크·메모**: 대시보드(`dashboard.js`)의 `다음 입금 D-day` 배지와 입금 예정 목록(배민·쿠팡 예정일별 금액) 각 건에 `입금 확인` 체크박스 + 한 줄 메모. 기기별 `localStorage 'bossTalk.depositChecks.v1'`(키: 플랫폼+날짜+금액) · 체크된 건 흐리게 + `확인 완료` 배지 · 스냅샷이 갱신돼도 유지 · 관리자만 표시.
  - DB 스키마 변경 없음(`save_store_controls_as_admin` RPC 가 payload 를 그대로 저장 — 실서버 RPC 확인 완료 · 50,000바이트 상한 안). 앱 버전 `v2.23.0` · `?v=2.23.0` · 푸터·사이드바 `v2.23.0` · `sw.js` `CACHE_NAME = 'boss-talk-v2.23.0'` · `dashboard.js` `2.23.0` · `store-control.js` `version: '2.23.0'`.
- **v2.24.0 — ⏱️ 알바 출퇴근 체크 · 🛡️ 로그인 기기 목록·강제 로그아웃 · 🎟️ 가입코드 일회용·만료 설정 · 👤 회원별 닉네임·메모 · 📣 전체 공지 팝업**:
  - **⏱️ 알바 출퇴근 체크**: 로그인한 회원 누구나 홈 `#homeAttendanceCard`(메모 입력 + `⏱️ 출근` 버튼 → 누르면 `🌙 퇴근` 토글)과 프로필 `#profileAttendanceSection` 에서 한 번에 출근·퇴근 기록. 오늘 출근 시각·근무 시간, `이번 달 N일 · N시간 N분` 요약. DB `public.attendance(id, account_id, work_date, clock_in, clock_out, memo, created_at)`(KST 날짜 · RLS 잠금) + RPC `attendance_toggle_as(p_token, p_memo default null)`·`list_my_attendance_as(p_token, p_from, p_to)`(본인 것만) · 관리자 `list_attendance_as(p_token, p_from, p_to, p_account_id default null)` 로 전체 조회. `회원 관리` 회원 행에 `⏱️ 이번 달 N일 · N시간` 요약 + `⏱️ 출퇴근 기록` 펼치기(최근 8건). 퇴근을 찍지 않은 전날 기록은 다음날 출근 시 그날 24:00(KST) 자동 마감.
  - **🛡️ 로그인 기기 목록·강제 로그아웃**: 프로필 보안 화면(`#mySessionsSection`)에 내 활성 세션 목록(기기 이름·브라우저 `user_agent` 요약, 로그인·마지막 사용·만료 시각, `현재 기기` 표시) + 기기별 `로그아웃`·`이 기기 로그아웃`·`다른 기기 모두 로그아웃`. `account_sessions.user_agent` 추가 · RPC `list_my_sessions_as(p_token)`(토큰 원문 대신 `md5(token)` session_id)·`revoke_session_as(p_token, p_session_id)`(현재 세션 보호 `cannot_revoke_current`)·`revoke_other_sessions_as(p_token)`. 관리자 `회원 관리` 의 `🛡️ 기기` 패널에서 회원의 세션 목록·`강제 로그아웃`·`모두 강제 로그아웃`(`list_account_sessions_as_admin`·`revoke_account_session_as_admin`·`revoke_all_account_sessions_as_admin`, 최고 관리자·본인 계정 보호). `login_account`·`verify_second_password`·`register_account` 에 `p_user_agent`(선택, 하위 호환) 추가 · `get_my_role` 이 `last_seen_at` 갱신.
  - **🎟️ 가입코드 일회용·만료 설정**: `회원 관리` 의 `🎟️ 가입코드` 탭 — 새 코드 생성 시 `일회용(1회 사용 후 소멸)` 체크박스(기본 ON) · `만료 일시(선택)` · `메모` · 코드 직접 입력 또는 `🎲 자동`(6자리 숫자). 생성 직후 코드 평문을 한 번만 보여 주고 DB `public.signup_codes` 에는 랜덤 솔트 + SHA-256 해시만 저장. 목록에 상태(`사용 가능`/`사용됨`/`만료됨`) · `일회용`/`기간 내 여러 번` · 만료일 · 사용한 회원 · 삭제. 서버 `register_account` 가 `invite_code_used`·`invite_code_expired` 로 거부하고, 기존 고정 가입코드(`signup_config`)는 그대로 유효. RPC `list_signup_codes_as_admin`·`create_signup_code_as_admin`·`delete_signup_code_as_admin`.
  - **👤 회원별 닉네임·메모(관리자)**: `accounts.admin_note`(메모) · `accounts.admin_alias`(관리자 전용 별명) — 회원 행의 `📝 메모` 인라인 편집(별명 + 메모 한 줄) · 저장은 `set_account_admin_note_as(p_token, p_account_id, p_note, p_alias default null)`(admin 전용) · `list_accounts_as_admin` 에 포함 · 회원 본인 화면·본인 RPC 에는 노출되지 않음.
  - **📣 전체 공지 팝업(관리자)**: `회원 관리` 의 `📣 전체 공지` 탭에서 문구 · 시작/종료 일시 · 대상(전체 회원/VIP 이상/관리자만) · `사용(켬)` 설정. 로그인한 회원이 앱을 열 때 대상에 맞는 공지 1개를 `#noticeOverlay` 팝업으로 한 번 보여 주고 `확인` 을 누르면 `localStorage 'bossTalk.noticeAck.v1.{userId}'` 에 기록해 다시 안 뜸(문구·기간이 바뀌면 다시 표시). DB `public.site_notices` + RPC `get_active_notice_as(p_token)`·`list_site_notices_as_admin`·`set_site_notice_as(p_token, p_body, p_starts_at, p_ends_at, p_min_role, p_active, p_id)`·`delete_site_notice_as_admin`.
  - **📷 아이폰 HEIC 사진 첨부 수정(실기기 제보)**: `자료실 → 자료 올리기` 등 파일 입력 3개(`resourceFileInput`·`composeFileInput`·`recipeFileInput`)의 `accept`를 `image/*,application/pdf,.heic,.heif,.jpg,…` 로 바꿔 아이폰 사진 보관함(HEIC)에서 사진이 뜨지 않던 문제를 고쳤습니다. `IMAGE_EXTS` 에 `heic`·`heif` 추가 + `isImageLikeFile`/`isHeicLikeFile` 헬퍼 — 사진이면(빈 MIME 포함) 기존 이미지 압축 경로(최대 1280px JPEG + 썸네일)로 변환해 `IMG_1234.jpg` 로 첨부하고 `원본 IMG_1234.HEIC … 에서 변환` 표시(미리보기 2MB 제한에 막히지 않음) · 브라우저가 HEIC 를 디코딩하지 못하면 원본 그대로 첨부(허용 형식·용량 제한 유지) · 댓글 사진 첨부도 빈 MIME 사진 허용 · 자료실 첨부 안내 `jpg · heic · png … (사진은 자동 압축)`.
  - 마이그레이션 `/workspace/boss-talk-v2240-attendance-sessions-codes-migration.sql` · `schema.sql` · `boss-talk-supabase-setup.sql` 반영. 앱 버전 `v2.24.0` · `?v=2.24.0` · `sw.js` `CACHE_NAME = 'boss-talk-v2.24.0'` · `dashboard.js` `2.24.0` · `store-control.js` `version: '2.24.0'`.
- **v2.22.0 — 😊 글 이모지 리액션 · 📎 댓글 사진 · 🔒 비밀 댓글 · ✏️ 댓글 수정 · 📝 긴 글 접기 · 🏠 홈 꾸미기**:
  - **😊 글 이모지 리액션**: 상세 `post-actions` 아래 `👏 🔥 😂 👍` 4개 리액션 버튼(`.reaction-btn`, `data-reaction-emoji`) — 계정당 글·이모지 1개, 다시 누르면 취소. `public.post_reactions(post_id, account_id, emoji, created_at)` PK `(post_id, account_id, emoji)` · 이모지 4종 CHECK · RLS 읽기(`bt_post_id_readable`) · 쓰기는 `toggle_post_reaction_as(p_token, p_post_id, p_emoji)` RPC 전용(응답 `active`·`count`·`counts`). 상세를 열면 `post_reactions?post_id=eq.id` 로 개수·내가 누른 것을 불러옵니다.
  - **📎 댓글 사진**: 댓글·답글·수정 폼에 `📎 사진 추가`(`#commentImageInput` · 최대 3장 · 자동 압축 900px JPEG + 480px thumb). `comments.images jsonb not null default '[]'` · `create_comment_as(p_token, p_post_id, p_body, p_parent_id default null, p_images default '[]', p_is_private default false)`(기존 3·4인자 호출 하위 호환). 댓글 목록에 인라인 썸네일(`.comment-image-btn`) → 클릭 시 기존 라이트박스로 확대.
  - **🔒 비밀 댓글**: 댓글·답글·수정 폼의 `🔒 비밀 댓글` 체크박스(`#commentPrivateBox`). `comments.is_private boolean not null default false`. 댓글 작성자 본인 · 원글 작성자 · 관리자(admin)만 열람 — `comments_select_anon` RLS 와 `bt_comment_readable` 에서 다른 회원은 행 자체 차단 · 목록은 `list_comments_as(p_token, p_post_id)` RPC 가 마스킹(`masked:true` · body '' · nickname '' · images [] · like_count 0)해서 `"🔒 비밀 댓글이에요"` 로만 표시(사진·좋아요·답글·수정 숨김). 비밀 댓글 좋아요/답글은 볼 수 있는 사람만 · 푸시 알림은 원글 작성자·관리자에게만(본문 마스킹).
  - **✏️ 댓글 수정**: 본인 댓글(삭제 표시 안 된 것)에 `수정` 버튼(`.comment-edit-btn`) → 인라인 편집 폼(내용·사진·비밀 댓글) + `저장`/`취소`. `update_comment_as(p_token, p_comment_id, p_body, p_images default null, p_is_private default null)`(null 이면 기존 값 유지 · 본인 또는 관리자만) · `comments.updated_at` 추가 · 수정 후 `(수정됨)` 표시.
  - **📝 긴 글 접기·더보기**: 모바일 카드(`.card-body--preview.is-clamped`)와 PC 일반 글 행(`.bt-row.has-long-excerpt`)에서 본문이 길면 접어 두고 `더보기`/`접기`(`.card-more-btn` · `.row-more-btn`). 이미지 갤러리 카드·레시피 카드는 기존 그대로.
  - **🏠 홈 화면 꾸미기**: 홈(전체 탭 · 관리자)의 `🏠 홈 꾸미기` 버튼(`#homeLayoutBtn`) → 패널에서 `다음 입금 D-day` · `배민 · 쿠팡 최근 7일 판매` · `지금 매장 상태` · `최신 글 목록` 카드의 순서(↑/↓)와 숨기기/다시 보이기(👁) 설정. `localStorage 'bossTalk.homeLayout.v1'` · `초기화` 버튼 · `최신 글 목록`은 항상 표시(숨김 불가).
  - 마이그레이션 `/workspace/boss-talk-v2220-reactions-comments-migration.sql` · `schema.sql` · `boss-talk-supabase-setup.sql` 반영. 앱 버전 `v2.22.0` · `?v=2.22.0` · `sw.js` `CACHE_NAME = 'boss-talk-v2.22.0'` · `dashboard.js` `2.22.0`.
- **v2.21.0 — 💰 매출 예상 입금액 (배민 54% · 쿠팡 56%)**:
  - **예상 입금률 계산 (`dashboard.js`)**: `estRateOf(platform, d)` 가 스냅샷의 최근 14일 입금 완료(`recentPaid.total ÷ recentPaid.orderTotal`, 없으면 `total_recent_paid ÷ total_recent_order_amount`)에서 실제 입금률을 계산하고 0.2~0.9 범위로 클램프합니다. 값이 없거나 0이면 기본값 **배민 53.8% · 쿠팡 55.8%** (2026-12-31 최근 14일 실데이터: 배민 2,328,452 ÷ 4,325,500 → 53.8%, 쿠팡이츠 530,420 ÷ 949,900 → 55.8%). `estDeposit(platform, amount, d)` 는 판매금액 × 입금률을 100원 단위로 반올림합니다.
  - **표시 위치**: 홈 `배민 · 쿠팡 최근 7일 판매` 카드 하단 `예상 입금 약 ○○원 · 입금률 ○%`(접힌 한 줄 요약에도 각 플랫폼 `예상 약 ○○원` + `예상 입금 합계 약 ○○원`) · 안내 문구 `#mainSalesEstNote` · `배민`·`쿠팡` 탭 최근 7일 판매금액 옆 `예상 입금 약 ○○원 (입금률 ○%)` · `매출·정산` 통합 요약 카드 `통합 최근 7일 판매금액` 아래 `예상 입금 합계 약 ○○원`(배민 약·쿠팡 약 금액) · 통합 그래프 합계 · 날짜별 상세 내역(행·플랫폼별) · 매출 달력 `이 달 합계` 옆 `예상 입금 약 ○○원` · 날짜 칸 클릭 상세 `배민 7건 107,400원(예상 ~57,800원) · 쿠팡 0건 0원` / `합계 7건 107,400원 · 예상 입금 약 57,800원` (0원인 날은 `예상 입금 0원`).
  - **안내 문구**: `최근 14일 실제 정산 입금률(중개수수료·배달비·결제수수료·고객할인·부가세 반영)` 기준 — 배민 ○○% · 쿠팡 ○○% 기준이며 실제 정산액과 조금 다를 수 있어요.
  - **🏪 홈 `지금 매장 상태` 카드에서 바로 영업 ON/OFF (추가 요청)**: 8곳 매장 타일마다 관리자 전용 토글 스위치(`.home-store-check` · `data-home-store-toggle=key`) — 켜면 즉시 영업(`open:true` · `startAt/endAt` 비움), 끄면 `closingWindow()`(지금 KST ~ 다음 10:00)로 마감 기간을 채우고 `force` 저장해 `updated_at` 갱신(`store-control.js` `setStoreOpenFromHome` → 기존 `save_store_controls_as_admin` RPC). 성공 시 `#homeStoreFlash`·토스트 `저장됨 · 5분 내 자동 반영`, 실패 시 에러 안내 후 원래 상태로 롤백. 비관리자는 카드 자체가 숨김. 땡겨요 타일은 `보안문자 로그인 · 자동 반영 안 됨` 안내 유지.
  - DB 스키마 변경 없음(프론트엔드 표시 계산 + 홈 토글만 추가). 앱 버전 `v2.21.0` · `?v=2.21.0` · 푸터·사이드바 `v2.21.0` · `sw.js` `CACHE_NAME = 'boss-talk-v2.21.0'` · `dashboard.js` `2.21.0`.
- **v2.20.0 — 🔒 비밀글 · 🗂️ 수정 이력 · 👍 댓글 좋아요 · 💬 대댓글 + 게시판 유형별 이미지 칸 · PC 하위 메뉴 접기**:
  - **이미지 개수 칸은 '이미지 갤러리' 유형일 때만**: `게시판 관리`의 새 게시판 추가 폼(`renderBoardAddTypePicker` / `state.boardAddType`)과 게시판 상세 설정(`⚙ 설정` · `#boardSettingsType`)에서 `최대 이미지 개수 (1~20장)` 칸을 게시판 유형이 `image` 일 때만 보여 주고, 다른 유형을 고르면 즉시 숨깁니다. 숨겨진 상태에서도 저장값(기본 5 · 기존 값)은 그대로 유지합니다 (`syncBoardAddMaxImagesVisibility` · `syncSettingsMaxField`).
  - **PC 사이드바 하위 메뉴 접기·펴기**: 하위 메뉴가 있는 사이드바 항목 오른쪽에 화살표 토글(`.sb-sub-chevron` · `buildSidebarNodeTree`) — 접힌 상태는 `localStorage` `bossTalk.sbSubCollapsed.v1` 에 기억하고, 지금 선택된 게시판이 하위에 있으면 그 부모는 항상 펼쳐 둡니다. `게시판 관리` 목록에서도 상위 게시판의 하위 메뉴 행을 같은 방식(`.board-child-toggle`)으로 접고 펼 수 있습니다.
  - **🔒 비밀글**: 글쓰기 모달(·레시피 모달)의 `🔒 비밀글 (나만 보기)` 체크박스(`#postPrivateBox` · `#recipePrivateBox`) → `posts.is_private boolean not null default false`. RLS `posts_select_anon` · `bt_post_id_readable` · `bt_comment_readable` 이 **작성자 본인과 관리자(admin)만** 열람하도록 막아 목록·검색·조회수(`increment_post_view`)·댓글·좋아요·알림·파일 어디에도 다른 회원에게 보이지 않습니다. 목록 카드·PC 행·레시피 카드·상세에 `🔒 비밀글` 배지(`.private-badge`). `create_post_as` · `update_post_as` 에 `p_is_private` 추가.
  - **🗂️ 수정 이력**: `update_post_as` 가 제목·본문이 실제로 바뀔 때만 수정 전 내용을 `public.post_edits`(RLS 잠금)에 스냅샷으로 남기고, 상세에서 `🗂️ 수정 이력 N` 버튼(`#postEditsBtn`)을 누르면 `#postEditsPanel` 에 이전 제목·본문 요약을 시간순(최신 먼저)으로 보여 줍니다. 조회는 작성자·관리자만 (`list_post_edits_as(p_token, p_post_id)`).
  - **👍 댓글 좋아요**: 댓글마다 `👍 N` 버튼(`.comment-like`) — 계정당 1개, 다시 누르면 취소. `public.comment_likes(comment_id, account_id, created_at)` + `toggle_comment_like_as(p_token, p_comment_id)` RPC · 읽기는 `comment_likes_select_anon` RLS(읽을 수 있는 댓글만).
  - **💬 대댓글(답글)**: 댓글의 `답글` 버튼 → 그 댓글 아래 한 단계 들여쓴 답글(`comments.parent_id` · `.comment--reply`). 답글의 답글은 최상위 부모 댓글에 붙습니다(`create_comment_as(p_token, p_post_id, p_body, p_parent_id)`). 답글이 남아 있는 부모 댓글을 삭제하면 `삭제된 댓글이에요` 자리(`comments.deleted_at` · `.comment--deleted`)로 남고, 마지막 답글까지 지우면 부모 댓글도 정리됩니다. 앱 알림에 `↳ 답글`(`listRepliesToMe`), 푸시 `push_targets_for_comment` 는 부모 댓글 작성자(`reply`)에게도 발송하고 비밀글에서는 `@멘션` 대상을 제외합니다.
  - **🖼️ 이미지로 공유(변경)**: `navigator.share({ files: [file] })` — 링크 말고 **이미지 파일만** 보냅니다(카드 안의 글 주소는 유지, 미지원/실패 시 링크 복사 폴백 그대로).
  - 마이그레이션 `/workspace/boss-talk-v2200-private-edits-comments-migration.sql` · `schema.sql` · `boss-talk-supabase-setup.sql` 반영.
  - 앱 버전 `v2.20.0` · `?v=2.20.0` · 푸터·사이드바 `v2.20.0` · `sw.js` `CACHE_NAME = 'boss-talk-v2.20.0'` · `dashboard.js` `2.20.0`.
- **v2.19.0 — 🖼️ 이미지로 공유 + 🗓️ 매출 달력**:
  - **🖼️ 이미지로 공유**: 글 상세 상단 `🖼️ 이미지로 공유` 버튼(`#sharePostBtn`)을 누르면 그 글을 **1080px 폭 이미지 카드**로 canvas에 직접 그려(외부 라이브러리 없음) `navigator.share({ files:[File(png)], title, text, url })` 로 보냅니다 — 카카오톡에 제목 링크만 뜨던 것이 **이미지가 함께** 가게 됩니다. 카드 구성: `김경영 요리연구소 · 사장님 톡` + 게시판 배지(레시피/자유 등) + 제목(최대 3줄) + 작성자·날짜 + 본문 앞부분(넘치면 …) + 글의 첫 사진(16:9 crop · 없으면 생략) + 하단 글 주소(`https://역북점.com/#post/{id}`), 높이는 내용에 따라 달라집니다(최소 920px). 사진은 글 `images[].dataUrl` 이라 canvas taint 가 없고, http(s) 이미지는 `fetch` → blob → `createImageBitmap` 으로 읽어 CORS로 막히면 사진 없이 텍스트 카드로 그립니다. `navigator.canShare({files})` 미지원(데스크톱 등)이거나 이미지 생성 실패 시 기존처럼 링크 복사 + 토스트. `app.js` `buildShareCardCanvas` · `buildShareCardFile` · `shareCurrentPost`, 테스트 핸들 `__BOSS_TALK__.shareCard(postId)`.
  - **🗓️ 매출 달력 (관리자 전용)**: `매출·정산` 통합 대시보드 안에 월 달력(`#salesCalendarBlock`) — Supabase 새 테이블 `public.sales_daily`(영업일 하루 1행 · `date` PK · `baemin_amount`/`baemin_orders` · `coupang_amount`/`coupang_orders` · `updated_at` · RLS 잠금)와 관리자 RPC `get_sales_calendar_as(p_token)`(최근 62일 반환 · invalid_token/forbidden · `/workspace/boss-talk-v2190-sales-calendar-migration.sql` · `schema.sql` · `boss-talk-supabase-setup.sql` 반영)로 불러옵니다. 월 이동 `◀ ▶`(`#salesCalPrev`·`#salesCalNext`)·`오늘`(`#salesCalTodayBtn`)·이 달 합계(`#salesCalMonthSum`), 날짜 칸에는 그날 합계(배민+쿠팡, 만원 단위 축약 예: `17.4만`)와 배민/쿠팡 비중 막대, 오늘 표시, 기록 없는 날은 비움. 칸을 누르면 아래 `#salesCalDetail` 에 `배민 N건 ○○원 · 쿠팡 N건 ○○원` + 합계 요약. 초기 시드는 2026-12-23 ~ 2026-12-31 영업일(오전 10시 경계 · 12-25~31 `daily_7d.json`, 12-23~24 `_scratch` 주문 원본). 매일 갱신용 헬퍼 `/workspace/settlement-dashboard/upsert_sales_daily.py`.
  - 앱 버전 `v2.19.0` · `?v=2.19.0` · 푸터·사이드바 `v2.19.0` · `sw.js` `CACHE_NAME = 'boss-talk-v2.19.0'` · `dashboard.js` `2.19.0`.
- **v2.18.0 — 📱 휴대폰 웹 푸시 + 회원가입 휴대폰 번호(선택)**:
  - **회원가입 휴대폰 번호(선택)**: 회원가입 모달에 `휴대폰 번호 (선택 · 알림용)` 칸(`#signupPhone`) — 형식은 관대하게(하이픈·공백·괄호 제거 후 숫자 7~15자리, `+` 국가번호 허용 · 빈 값 OK). DB `accounts.phone text` + `register_account(..., p_phone text default null)` 7인자 RPC(기존 5·6인자 호출 호환 · `/workspace/boss-talk-v2180-push-migration.sql` · `schema.sql` · `boss-talk-supabase-setup.sql` 반영). 프로필(`#profilePhoneStatus`, 본인만)과 `회원 · 권한 관리` 목록(`.role-row-phone`, 관리자만)에 표시, `get_my_security_status_as`·`list_accounts_as_admin` 응답에 `phone` 추가.
  - **📱 휴대폰 알림(웹 푸시) 설정**: 프로필 모달 `#pushSetupSection` 의 `📱 휴대폰 알림 받기`(`#pushEnableBtn`) → `Notification.requestPermission()` → `serviceWorker.ready` → `pushManager.subscribe({userVisibleOnly:true, applicationServerKey: VAPID 공개 키})` → `save_push_subscription_as` RPC로 `push_subscriptions` 저장. `알림 끄기`(`#pushDisableBtn`) → `unsubscribe()` + `delete_push_subscription_as`. 알림 종류 토글 `새 댓글`/`@멘션`(기본 모두 ON · `localStorage 'bossTalk.pushPrefs.v1.{userId}'` + 구독 행 `notify_comments`/`notify_mentions`). 미지원 브라우저·iOS 홈 화면 미추가(standalone 아님)면 `아이폰은 공유 → 홈 화면에 추가 후 앱에서 알림을 허용해 주세요.` 안내(`#pushGuide`) 표시. `config.js` `VAPID_PUBLIC_KEY`(공개 키) · 비공개 키는 워커 `VAPID_PRIVATE_KEY`.
  - **서비스워커 `sw.js`**: `push` 이벤트 → `showNotification(title, {body, icon, badge, tag, data:{url}})` · `notificationclick` → 열린 창 포커스 또는 `/#post/{id}` 열기. `CACHE_NAME = 'boss-talk-v2.18.0'`.
  - **발송 워커(boss-talk-worker v1.1.0)**: `POST /api/push/notify` — 헤더 `x-bt-token`(댓글 작성자 본인 세션 토큰) + `{comment_id}`. 워커가 Supabase `push_targets_for_comment(p_token, p_secret, p_comment_id)` RPC(작성자 토큰 + 워커 공유 시크릿 `PUSH_NOTIFY_SECRET` 해시 대조)로 수신자(글 작성자 `comment` + `@닉네임` 멘션된 회원 `mention`, 댓글 작성자 제외, 각 구독의 알림 종류 설정 존중, 댓글 등록 10분 이내)를 받아 `pywebpush`(VAPID, aes128gcm)로 발송, 404/410 만료 구독은 `push_prune_dead_subscription`으로 정리. 댓글 등록 성공 직후 클라이언트가 fire-and-forget 호출(실패해도 댓글 등록 영향 없음). 기존 사이트 안 알림 배지·@멘션 강조는 그대로 유지.
  - 앱 버전 `v2.18.0` · `?v=2.18.0` · 푸터·사이드바 `v2.18.0` · `sw.js` `CACHE_NAME = 'boss-talk-v2.18.0'` · `dashboard.js` `2.18.0`.
- **v2.17.0 — 편의 기능 11종**:
  - **📝 글 임시저장**: 새 글 쓰기 모달 입력을 멈추고 0.8초(`COMPOSE_DRAFT_DELAY`) 뒤 제목·본문·카테고리·이미지·링크·권한·레시피 입력(기준·판매가·재료 행)을 `localStorage 'bossTalk.composeDrafts.v1'` 에 **게시판별**로 자동 저장. 다시 열면 `📝 임시저장한 글이 있어요 · 저장 시각·제목·사진 N장` 배너의 `이어서 쓰기` / `새로 쓰기` 선택. 등록·취소·닫기 시 그 게시판 초안 삭제(수정 모달은 건드리지 않음). 사진이 커서 저장이 넘치면 사진을 빼고 다시 저장.
  - **🔥 조회수**: `posts.view_count integer not null default 0` + `increment_post_view(p_post_id bigint)` SECURITY DEFINER RPC(`/workspace/boss-talk-v2170-views-migration.sql` · `schema.sql` · `boss-talk-supabase-setup.sql` 반영). 글 상세를 열면 1 증가하고 같은 세션(탭)에서는 `sessionStorage 'bossTalk.viewedPosts.v1'` 로 글당 1회만 증가. 목록 카드·레시피 카드·PC 행 `조회` 컬럼·상세 메타에 `👁 N` 표시, 응답 숫자로 즉시 갱신.
  - **📅 정산 입금 D-day 배지**: `get_dashboard_snapshot` 의 `baemin.scheduled.items` · `coupang.scheduled.payoutSchedule` 에서 오늘(KST) 이후 가장 이른 입금일을 골라 홈(`#homePayoutBadge`, 관리자 전용)과 `배민`·`쿠팡`·`매출·정산` 대시보드에 `📅 다음 입금 D-3 · 170,272원` 배지 + 플랫폼별 상세(`배민 12/31 170,272원 (D-0) · 쿠팡이츠 1/4 11,504원 (D-4)`). `dashboard.js` `nextPayoutInfo()` · `payoutInfoFor()` · `ddayFromToday()`.
  - **🔤 글자 크기 A- / A+**: 상단 `Aa` 보기 설정 패널에서 90% · 100% · 115% · 130% 4단계(`#fontSizeDown`·`#fontSizeUp`·`#fontSizeSteps`, `:root[data-fontsize]` + `--read-scale`). 상세 본문·제목·댓글·레시피 표·목록 카드 글자가 함께 조절되고 `localStorage 'bossTalk.fontSize.v1'` 에 기억.
  - **🔗 카카오톡·문자 공유**: 상세 상단 `📤 공유` 버튼(`#sharePostBtn`) → Web Share API 지원 시 `navigator.share({title, text, url})` 네이티브 공유 시트(카톡·문자 선택), 미지원·실패 시 `#post/{id}` 링크 복사 + 토스트.
  - **🏪 매장 상태 카드**: 관리자 홈 첫 화면 `#homeStoreCard` 에 `store_controls` 8곳(배민 4·쿠팡이츠 3·땡겨요 1)을 카드로 — `영업중`(open) / `브레이크`(pause.active · 마감 기간 진행 중) / `마감`, 시작~종료 시각·메모·마지막 저장 시각, `새로고침` · `매장 ON·OFF 열기`. `store-control.js` `getHomeSummary()` · `ensureHomeLoaded()` · `ctx.onChange` 훅 재사용.
  - **🧮 레시피 원가 자동 계산**: 레시피 재료 행에 선택 입력 `단가(원)`(1g·1ml·1개당 · `적당량`은 입력값 그대로 원가), 글에 `판매가(원)` 를 넣으면 상세에 `단가` 컬럼 + `재료 원가 합계 / 판매가 / 원가율` 요약(`#recipeCostBox`)을 자동 표시하고 `×0.5~×5` 배수 환산에도 함께 다시 계산. 단가·판매가가 없으면 기존 2열 표 그대로(JSON 형식도 동일 — 하위 호환).
  - **💬 댓글 @멘션**: 댓글 본문의 `@닉네임`(2~12자)을 `.mention` 으로 강조 표시, 내 계정 닉네임이 멘션된 댓글은 `api.listMentionComments(nickname)` 으로 모아 기존 알림 배지·패널(`localStorage 'bossTalk.seenComments.v1.{userId}'`)에 `@멘션` 태그로 합쳐 표시.
  - **👤 작성자 글 모아보기**: 목록 카드·레시피 카드·PC 행·상세 메타의 작성자 닉네임(`button.author-link`)을 누르면 `state.authorFilter` 로 그 작성자 글만 필터(전체 게시판 기준) + `👤 작성자 ○○ 글 N개 ✕ 해제` 필터 칩(`#authorFilterBar`). 상세에서 눌러도 목록으로 돌아가 필터 적용, 같은 작성자를 다시 누르면 해제.
  - **🖼️ 대표사진 선택 · 사진 순서 바꾸기**: 글쓰기 이미지 타일마다 `←` / `→` 이동, `대표로`(첫 장으로) 버튼, 첫 장에 `대표` 배지(`.compose-image-item.is-main`). 첫 장이 목록 썸네일·갤러리 첫 사진 — 순서는 저장되는 이미지 배열 순서 그대로.
  - **🎨 포인트 색상 테마**: 보기 설정 패널의 6색 팔레트(기본 크림슨 · 주황 · 초록 · 파랑 · 보라 · 분홍)를 고르면 `--brand`·`--brand-strong`·`--brand-soft`·`--brand-ink`(다크/라이트 각각)를 CSS 변수로 즉시 적용, `localStorage 'bossTalk.accentTheme.v1'` 에 기억. 기본값은 기존 크림슨 그대로.
  - 앱 버전 `v2.17.0` · `?v=2.17.0` · 푸터·사이드바 `v2.17.0` · `sw.js` `CACHE_NAME = 'boss-talk-v2.17.0'` · `dashboard.js` `2.17.0`.
- **v2.16.1 — `전체 마감` 자동 저장 버그 수정**:
  - **원인**: 이미 마감 OFF이고 마감 기간(`startAt`/`endAt`)이 지난 상태에서 `전체 마감`을 누르면 `open`만 `false`로 바꾸고 마감 기간을 새로 잡지 않아 `isDirty() === false`가 됐고, `scheduleAutosave()`가 `save_store_controls_as_admin` RPC를 아예 호출하지 않았습니다. 화면엔 “자동으로 저장돼요” 토스트만 뜨고 `store_controls.updated_at`은 그대로여서 5분 자동 감지(`check.sh`)가 깨어나지 않았습니다.
  - **수정(`전체 마감`)**: 모든 매장 `open: false` + `startAt` = 지금(KST, 분 단위) + `endAt` = 다음 10:00 오픈 시각(`closingWindow()` — `00:00~05:59` 야간 마감은 당일 10:00, 10:00 전이면 당일 10:00·지났으면 다음 날 10:00)으로 마감 기간을 새로 채우고, 매장별 `updatedAt`을 갱신한 뒤 `scheduleAutosave({ force: true })`로 **`isDirty()`가 false여도 무조건 `save_store_controls_as_admin` RPC를 호출**합니다. 같은 분에 다시 눌러 값이 같아져도 저장돼 `store_controls.updated_at`이 갱신됩니다(5분 자동 감지가 깨어남). 토스트에는 새 마감 기간(`M/D HH:mm ~ M/D HH:mm`)을 함께 표시합니다.
  - **`전체 오픈`**: 지난 마감 기간(`startAt`/`endAt`)을 비우고(`지금 바로 오픈`과 동일) 바뀐 내용이 있을 때만 저장합니다.
  - **거짓 “자동으로 저장돼요” 토스트 제거**: `전체 오픈` · `지금 바로 오픈` · `오늘 마감~내일 10시` · `24시간 중지` · `전체 N곳에 일괄 적용` · `전체 판매중`은 `scheduleAutosave()`가 실제로 저장을 예약한 경우에만 `— 자동으로 저장돼요`를 표시하고, 저장할 변경이 없으면 `… — 저장할 변경이 없어요.`로 안내합니다. `오늘 마감~내일 10시` 프리셋도 같은 `closingWindow()`를 씁니다.
  - **상태 바(`#scAutoBar`)**: 실제 전송 상태만 표시합니다 — 저장 예약 `자동 저장 중…` → 성공 `저장됨 · 5분 내 자동 반영 · HH:MM:SS 저장` → 실패 `자동 저장 실패 · 다시 시도`(+ `다시 시도` 버튼, force 저장이 실패해도 재시도에서 그대로 다시 전송).
  - DB 스키마 변경 없음. 앱 버전 `v2.16.1` · `?v=2.16.1` · 푸터·사이드바 `v2.16.1` · `sw.js` `CACHE_NAME = 'boss-talk-v2.16.1'` · `dashboard.js` `2.16.1`.
- **v2.16.0 — 정렬 · 내 글만 · 🔗 링크 복사 · 이미지 썸네일 분리 · 🔔 새 댓글 알림 · 새 버전 업데이트 배너**:
  - **목록 정렬**: 목록 상단 `#feedToolbar` 에 `최신순`(기본) · `좋아요순` · `댓글 많은순` 칩과 `내 글만` 토글(로그인 시에만). `[공지]`·📌 상단 고정 글은 **어떤 정렬에서도 맨 위 유지**, 같은 값(동점)은 원래 순서(최신 글 먼저) 유지. PC 는 제목 옆 한 줄, 모바일은 칩 한 줄 가로 스크롤. `내 글만`은 `post.author_id === 내 userId` 만 표시하고 내 글이 없으면 “내가 쓴 글이 없어요” 빈 안내. 전부 프론트엔드 처리(DB 변경 없음).
  - **🔗 링크 복사**: 글 상세 상단 액션 바의 `🔗 링크 복사` → `{origin}{path}#post/{id}` 를 `navigator.clipboard.writeText`(실패 시 textarea+execCommand fallback)로 복사 후 토스트 `링크를 복사했어요! 카톡 등에 붙여 넣으세요`. `#post/{id}` 주소로 바로 접속하면 해당 글 상세가 바로 열립니다(기존 해시 복원 그대로).
  - **이미지 썸네일 분리**: 업로드 시 상세/라이트박스용 `dataUrl`(최대 1280px JPEG, 1.4M자 이하로 단계적 품질 하향)에 더해 목록용 `thumb`(최대 480px JPEG · 품질 0.68 · 300K자 이하)을 canvas로 함께 생성합니다. 목록 카드·PC 테이블 행·PC 갤러리 카드는 `img.thumb || img.dataUrl` + `loading="lazy" decoding="async"`, 글 상세·라이트박스는 원본 `dataUrl`. 수정 시에도 `thumb` 유지, 글 하나의 `images` 전체(dataUrl+thumb)가 5.2M자를 넘으면 큰 사진부터 자동 재압축(`fitComposeImagesBudget`). 서버 `bt_clean_images` 는 선택 필드 `thumb`(올바른 data:image/…·400000자 이하)만 보존하도록 멱등 교체(**테이블·컬럼 변경 없음**, `/workspace/boss-talk-v2160-thumb-migration.sql` · `schema.sql`·`boss-talk-supabase-setup.sql` 반영).
  - **🔔 내 글 새 댓글 알림**: PC 본문 상단 바(`#notifBtnPc`)·모바일 상단 헤더(`#notifBtnMobile`)의 🔔 버튼에 다른 사람이 내 글에 단 댓글 중 아직 확인하지 않은 개수를 빨간 배지(`N`, 최대 `99+`)로 표시. 누르면 PC 드롭다운/모바일 하단 시트 패널에 최근 댓글(작성자·한 줄 내용·시간·글 제목)이 보이고 항목을 누르면 해당 글 상세 + 그 댓글 위치로 스크롤·강조(`comment-highlight`) + 읽음 처리, `모두 읽음` 버튼 제공. 본인이 단 댓글·남의 글 댓글은 제외, 글 상세를 열면 그 글 댓글은 자동 읽음. 읽음은 `localStorage 'bossTalk.seenComments.v1.{userId}'` 에 저장(DB 스키마 변경 없음 · 댓글은 `listCommentsForPosts` 로 내 글들만 조회).
  - **새 버전 업데이트 배너(`sw.js` 감지)**: `index.html` 을 `no-store` 로 읽어 배포된 `app.js?v=x.y.z` 와 실행 중 버전(`APP_VERSION`)을 비교(진입·60초마다·포커스·탭 복귀 시)하고, 서비스워커 `controllerchange`/`waiting` 도 감지해 화면 하단 슬림 배너 `새 버전(v… )이 업데이트됐어요 · [지금 새로고침]` 표시. 누르면 새 SW `skipWaiting`(`SKIP_WAITING` 메시지) + 구버전 `boss-talk-*` 캐시 삭제 후 `location.reload()` → 구버전 캐시로 글 등록이 튕기는 문제를 미리 방지.
  - **컴팩트 ‘최신 글’ 목록(2차 요청)**: 사진이 없는 일반 글·레시피 글은 슬림 목록으로 표시합니다 — 모바일 2줄 카드 `약 62~65px`(1줄: 게시판 배지 · `📌` 토글 · 등급 배지 · 시간 / 2줄: 제목 1줄 · 작성자 · 좋아요·댓글), PC 테이블 행 `42px`(배지·제목·작성자·작성일·좋아요·댓글 한 줄, 발췌문 숨김). iPhone 390×844 한 화면에 슬림 글 **10~11개**, PC 900px 화면에 **10개 이상**이 보입니다. 사진이 있는 글·이미지 게시판은 기존 큰 미리보기(갤러리·행 썸네일) 그대로입니다. `📌 공지` 인라인 체크박스·`🔗 바로가기 ↗`·`🔒 VIP 이상` 배지는 슬림 크기로 유지되고 클릭해도 상세가 열리지 않습니다(`stopPropagation`).
  - **‘배민 · 쿠팡 최근 7일 판매’ 접기/펼치기(2차 요청)**: 섹션 헤더 오른쪽 `접기 ▾` / `펼치기 ▸` 버튼(`localStorage 'bossTalk.mainSalesCollapsed.v1'`, 기본 펼침). 접으면 7일 막대 그래프·카드 본문을 숨기고 한 줄 요약 `배민 96,000원(6건) · 쿠팡 36,800원(2건)`(dashboard.js `renderMainSummary()`가 최신 판매일 기준으로 계산)만 남깁니다. `새로고침`·`🏆 경쟁 매장 순위 다시 보기` 버튼은 접힌 상태에서도 그대로 동작합니다.
  - 앱 버전 `v2.16.0` · `?v=2.16.0` · 푸터·사이드바 `v2.16.0` · `sw.js` `CACHE_NAME = 'boss-talk-v2.16.0'` · `dashboard.js` `2.16.0`.
- **v2.15.2 — 상세에서 같은 메뉴를 눌러도 목록 복귀 · 최신 글 인라인 `📌 공지` 체크박스**:
  - **상세 → 목록 복귀**: 글 상세(`#detailView`)를 보는 중 PC 좌측 사이드바 항목 · 사이드바 그룹 이름 · 모바일 상단 그룹 시트 항목 · 본문 카테고리 필터 칩(부모 칩 포함) · `전체`/`홈` · 상단 빵부스러기(`홈 › 게시판 › 레시피`) 중 어디를 눌러도 **같은 게시판이든 다른 게시판이든** 상세를 닫고(`closeDetailForMenu()`) 해당 게시판 목록으로 즉시 전환 + 맨 위로 스크롤합니다. 기존 `if (state.category === cat) return;` early-return 은 상세가 열려 있을 때 건너뜁니다. 빵부스러기의 그룹 이름(`게시판`)과 현재 게시판 이름(`레시피`)도 `<button class="bt-crumb-link">` 로 클릭 가능합니다. `목록으로` · `목록 보기` · 브라우저 뒤로가기의 방금 본 글 강조 스크롤(`post-return-highlight`)은 그대로 유지됩니다.
  - **최신 글 인라인 `📌 공지` 체크박스**: 최고 관리자(`dldydtjq159`) 로그인 + 원 글 작성자도 최고 관리자인 글에만, 목록(PC 테이블 행 · 모바일 카드 · 이미지 갤러리 카드 · 레시피 카드)에 작은 `📌 공지` 체크박스가 붙습니다(일반·VIP·비회원·부관리자 미노출). 클릭은 `stopPropagation()` 으로 상세를 열지 않고, 체크 ON → `update_post_as` 로 제목 앞 `[공지] ` 접두어 저장 → 목록 맨 위 `📌 상단 고정`으로 이동 / 체크 OFF → 접두어 제거 후 원래 위치로 복귀. 토글 중 `disabled` + 성공·실패 토스트, 제목 75자 초과·본문 없음은 안내 후 되돌립니다. DB 스키마 변경 없음.
  - 앱 버전 `v2.15.2` · `?v=2.15.2` · 푸터·사이드바 `v2.15.2` · `sw.js` `CACHE_NAME = 'boss-talk-v2.15.2'` · `dashboard.js` `2.15.2`.
- **v2.15.1 — 글쓰기 링크 입력칸 기본 접힘**: 글쓰기·글 수정 모달의 `🔗 링크 추가 (선택)` 칸이 `<details>` 접이식이 되어 평소에는 접혀 있고, 헤더를 누르면 `링크 주소` · `링크 이름` · 미리보기가 펼쳐집니다. `🔗 링크(바로가기)` 게시판은 필수라 자동으로 펼쳐지고(`(필수)` 표시), 기존 `link_url` 이 있는 글을 수정할 때도 자동으로 펼쳐집니다. 값이 들어 있으면 접힌 상태에서도 헤더 옆 배지에 `입력됨 · 도메인` 이 표시됩니다. 앱 버전 `v2.15.1` · `?v=2.15.1` · 푸터·사이드바 `v2.15.1` · `sw.js` `CACHE_NAME = 'boss-talk-v2.15.1'` · `dashboard.js` `2.15.1`.
- **v2.15.0 — 게시판 상세 설정 · 이미지 갤러리 · 링크 · 채팅 · 개별 권한 · 메인 문구 수정 · 목록 복귀**:
  - **게시판 상세 설정(추가·수정 모두)**: 게시판마다 `게시판 유형`(`일반 글` · `🍳 레시피 전용` · `🧮 원가율 계산` · `📁 자료실(파일 첨부)` · `🖼️ 이미지 갤러리` · `💬 채팅·한줄 수다` · `🥬 식자재` · `🔗 링크(바로가기)`), `최대 이미지 개수`(1~20장 스테퍼), `파일 첨부 허용`(자료실 선택 시 자동 ON), `읽기 가능 등급`(`전체(비회원)`·`일반 회원`·`VIP`·`관리자`), `글쓰기 가능 등급`, `댓글쓰기 가능 등급`을 정합니다. 게시판 목록에 유형 배지(`🖼️ 이미지 · 최대 10장` 등)와 권한 요약 한 줄, `⚙ 설정` 인라인 편집 폼이 추가됐습니다.
  - **DB 마이그레이션(멱등 · Additive)**: `boards.board_type/max_images/allow_files/read_role/write_role/comment_role`, `posts.images(jsonb)/read_role/comment_role/link_url/link_label`, `site_settings`(히어로 문구). 기존 게시판은 지금 등급 정책과 같게 매핑(레시피·식자재 VIP / 자료실 일반 / 그 외 관리자 · 기존 파일 첨부 유지). SQL: `/workspace/boss-talk-board-image-perm-migration.sql`, `schema.sql`·`boss-talk-supabase-setup.sql` 동기화.
  - **서버 권한 검증**: 클라이언트가 모든 Supabase 요청에 세션 토큰을 `x-bt-token` 헤더로 보내고, RLS 가 `coalesce(post.read_role, board.read_role)` 등급으로 읽기를 차단합니다(권한 미달 글은 제목·본문·이미지·링크·댓글 모두 비노출). 글·댓글 직접 INSERT 권한을 회수하고 `create_post_as`(write_role · max_images · http(s) 링크 · 개별 등급 검증) · `create_comment_as`(comment_role 미달 시 `comment_forbidden`) · `update_post_as` 확장 · `add_board_as_admin` 확장 · `update_board_as_admin` · `get_site_settings` · `save_site_settings_as_admin` RPC 를 추가했습니다.
  - **이미지 다중 업로드 · 목록 미리보기**: 글쓰기 모달에 `+ 이미지 추가`(다중 선택 · 개별 삭제 · 순서 번호 · `N / 최대장`) — 업로드 사진은 최대 1280px JPEG(≈0.74)로 자동 리사이즈·압축해 `posts.images` 에 저장합니다. 이미지 게시판이거나 이미지가 있는 글은 **글을 누르지 않아도** 모바일 카드·PC 갤러리 그리드에서 바로 크게 보이고(1장 풀폭 · 2장 2열 · 3장 이상 큰 대표 + `+N` 오버레이), PC 테이블 행에도 썸네일이 붙습니다. 글 상세에서는 모든 이미지를 크게 보고 누르면 **라이트박스**(확대 · 좌우 넘기기 · Esc/←→ · `2 / 5` 카운터)가 열립니다.
  - **개별 글 권한**: 글쓰기/글 수정 모달의 `🔒 글 권한 설정` 접이식 칸에서 `읽기 가능 등급`·`댓글쓰기 가능 등급`을 게시판 설정과 다르게 정할 수 있고(게시판 기본보다 낮거나 내 등급보다 높은 등급은 서버·화면 모두 거부), 카드·상세에 `🔒 VIP 이상` · `💬 관리자 댓글` 배지가 붙습니다. 등급 미달이면 댓글 입력창 자리에 `🔒 VIP 이상만 댓글을 작성할 수 있어요` 안내가 뜹니다.
  - **링크 게시판 · 바로가기**: `🔗 링크(바로가기)` 유형과 모든 글의 선택 `링크 주소` + `링크 이름` 칸. `http://`·`https://` 만 허용(JS `new URL` + DB CHECK/RPC 이중 차단 — `javascript:` 등 거부). 목록 카드/PC 행에는 `{링크 이름 또는 도메인} · 바로가기 ↗` 버튼(`target="_blank" rel="noopener noreferrer"`, 클릭 시 상세로 이동하지 않고 새 탭만 열림), 상세에는 링크 카드 + `바로가기 ↗` 버튼이 표시됩니다.
  - **채팅 게시판**: `💬 채팅 · 한줄 수다` 유형은 제목 없이 한 줄 입력(자동 제목) + 목록 위 한줄 입력창(`보내기`)으로 메신저처럼 바로 전송됩니다.
  - **메인 히어로 문구 수정(관리자 전용)**: 히어로 배너(모바일)·PC 페이지 헤드의 `✏️ 문구 수정` 버튼 → 영문 소제목 · 제목 · 강조 이름 · 뒤 설명 · 소개 문구 4줄을 고쳐 저장하면 즉시 PC·모바일 반영·새로고침 유지, `기본값으로 되돌리기` 버튼. `public.site_settings`(RLS 잠금 · RPC 로만 읽기/쓰기 · `textContent` 렌더링). 일반 회원·비회원은 버튼 숨김 + RPC `forbidden`.
  - **목록 보기 복귀 UX**: 상세의 `목록으로` · `.post-nav-card` 안의 `목록 보기` 버튼 · 브라우저 뒤로가기를 누르면 보던 게시판/필터 그대로 `lastViewedPostId` 글을 가운데로 `scrollIntoView({ behavior:'smooth', block:'center' })` + 약 1.8초 `post-return-highlight` 강조. `이전 글`/`다음 글`은 해당 상세를 열고 맨 위로 스크롤합니다.
  - 앱 버전 `v2.15.0` · `?v=2.15.0` · 푸터·사이드바 `v2.15.0` · `sw.js` `CACHE_NAME = 'boss-talk-v2.15.0'` · `dashboard.js` `2.15.0`.
- **v2.14.8 — 모바일 유틸 바 정리 (역북점.com 상단 정렬·간격 다듬기)**:
  - **1줄째 — 상태 + 외부 링크 좌우 끝 정렬**: 왼쪽은 알약 테두리·배경을 뺀 은은한 상태 표시 `● 연결됨`(초록 점 + 짧은 글자, `preview` 모드면 `● 미리보기`, DB 키 없음이면 `● 연결 필요`)으로 바꾸고 전체 문구(`Supabase 연결됨` · `미리보기 모드 · DB 연결 전` · `DB 연결 필요 · config.js에 Supabase 키를 넣어주세요`)는 `title`·`aria-label`에 그대로 남겼습니다. 오른쪽은 `QR 메뉴판`(높이 34px · 다크 서페이스 + 얇은 보더 알약)과 `폰으로 바로가기`(은은한 보조 버튼, 홈 화면에 추가 문구 숨김) 버튼이 나란히 붙습니다.
  - **2줄째 — 관리자 도구 3종 전체 폭 3등분 균등 그리드**: `회원 관리` · `게시판 관리` · `휴지통`(최고 관리자 로그인 시에만 표시)을 `grid-template-columns: repeat(3, minmax(0, 1fr))` · gap 7px로 왼쪽~오른쪽 딱 맞게 **동일 너비 · 동일 높이 36px**로 정렬했습니다. 오른쪽 쏠림·들쑥날쑥한 알약 너비를 없애고, 노란/빨간 두꺼운 알약 대신 차분한 서페이스 + 은은한 아이콘 색(회원 관리·게시판 관리)과 살짝 붉은 포인트(휴지통)로 통일했습니다. `휴지통` 삭제 글 개수 배지는 버튼 오른쪽 위 모서리에 작은 숫자 배지로 얹어 레이아웃(균등 너비·높이)을 건드리지 않습니다. 휴지통 버튼이 없는 부관리자는 남은 2버튼이 전체 폭 2등분으로 펼쳐집니다.
  - **여백·구분선**: 유틸 바는 `padding: 8px 12px` · 은은한 하단 구분선, 1줄째와 2줄째 사이 8px. 320px 초소형 화면에서도 줄바꿈·잘림·가로 넘침 0px.
  - **무손상**: `QR 메뉴판` 링크(kky-meun, 새 창), `회원 관리` · `게시판 관리` · `휴지통` 동작, PC(시안 B) 사이드바(v2.14.5) · 이전·다음 글(v2.14.6) · 글·댓글 통계 배지 전체 보기(v2.14.7) 모두 그대로입니다. PC는 `.mode-bar` 자체가 숨겨져 변화 없음.
  - 앱 버전 `v2.14.8` · `?v=2.14.8` · 푸터·사이드바 `v2.14.8` · `sw.js` `CACHE_NAME = 'boss-talk-v2.14.8'`. DB 스키마 변경 없음.
- **v2.14.7 — 글·댓글 숫자 배지 클릭 → `전체` 보기 바로가기**:
  - **누를 수 있는 통계 배지**: 모바일(시안 A) 히어로 카드의 `N 글` · `M 댓글` 알약 배지와 PC(시안 B) 본문 헤더 오른쪽의 `N 글` · `M 댓글` 통계 배지를 `<button type="button">`으로 바꿔 누르면 `전체` 보기로 이동합니다. `aria-label="전체 글 보기"` / `"전체 댓글·글 보기"`, `cursor: pointer`, 은은한 hover/active 강조, 글자 크기는 그대로 두고 padding과 같은 크기의 음수 margin으로 알약 모양은 유지하면서 터치 영역만 넓쉽습니다(모바일 배지 높이 40px).
  - **어느 화면에서든 `전체`로**: `매장 ON·OFF` · `레시피` · `매출·정산` 탭이나 PC 사이드바 묶음 필터(운영 관리·매출·분석·게시판), 검색어를 입력한 상태, 글 상세 화면에 있더라도 묶음 필터·검색어를 지우고 `전체`(모든 게시판 글 모아보기 · 공지 고정 · 최신순) 목록으로 전환합니다. 모바일에서 열려 있는 그룹 바텀 시트·하위 메뉴 시트도 함께 닫습니다.
  - **글 목록으로 바로 스크롤**: 전환 뒤 맨 위(대문 히어로)가 아니라 실제 글 목록(#feedToolbar / #feedList)이 sticky 상단 바(모바일 topbar + 5개 그룹 탭 ≈ 104px · PC 본문 상단 바 54px) 높이를 실측해 그 바로 아래(10px 간격)에 오도록 `window.scrollTo({ behavior: 'smooth' })`로 부드럽게 이동합니다.
  - **등급 범위**: `전체`는 관리자 전용 보기이므로 그 외 등급(일반·VIP)이 배지를 누르면 기존 탭 이동과 같은 안내(`현재 등급에서는 볼 수 없는 메뉴예요`)만 띄우고 화면은 그대로 둡니다. 비회원은 배지 자체가 보이지 않습니다.
  - **무손상**: 사이드바 접기·펴기, 이전·다음 글 제목, 휴지통, 2차 비밀번호, 자동 저장, 실시간 매출 대시보드 등 기존 기능은 그대로입니다.
  - 앱 버전 `v2.14.7` · `?v=2.14.7` · 푸터·사이드바 `v2.14.7` · `sw.js` `CACHE_NAME = 'boss-talk-v2.14.7'`. DB 스키마 변경 없음.
- **v2.14.6 — 이전 글 · 다음 글 (실제 제목 표시) 네비게이션**:
  - **글 상세 화면에 이전·다음 글 제목 카드**: 게시글을 열면 본문(좋아요·댓글 수) 카드 바로 아래 · 댓글 영역 바로 위에 `.post-nav-card` 2줄 카드가 나옵니다. 윗줄은 `▲ 이전 글` + **이전 게시글의 실제 제목**(한 줄 말줄임, 오른쪽에 작성자 · 작성 시각 보조 표기), 아랫줄은 `▼ 다음 글` + **다음 게시글의 실제 제목**입니다. `[공지] ` 접두어는 목록처럼 떼고 보여 줍니다.
  - **누르면 바로 이동**: 이전/다음 줄을 누르면 해당 게시글 상세로 즉시 이동하고 스크롤을 맨 위로 올립니다. 터치 높이 58px(≥44px) · 데스크톱 hover 하이라이트 · 다크/라이트 모두 대비 확보.
  - **첫 글 / 마지막 글**: 해당 글이 없으면 `이전 글이 없어요` / `다음 글이 없어요`로 차분하게 표시하고 누를 수 없게 비활성화(`aria-disabled`)합니다. 글이 1개뿐이면 양쪽 다 비활성화됩니다.
  - **목록 순서 그대로**: 지금 보고 있던 목록(게시판 필터 · PC 묶음 필터 · 검색어 · 공지 고정 · 최신순)을 기준으로 이전/다음 글을 찾습니다. 휴지통으로 삭제된 글이나 현재 등급이 볼 수 없는 글은 노출되지 않으며, 주소로 바로 연 글처럼 목록 범위 밖이면 현재 등급이 볼 수 있는 전체 글 기준으로 찾습니다.
  - 앱 버전 `v2.14.6` · `?v=2.14.6` · 푸터·사이드바 `v2.14.6` · `sw.js` `CACHE_NAME = 'boss-talk-v2.14.6'`. DB 스키마 변경 없음.
- **v2.14.5 — PC 사이드바 그룹 접기·펴기 개선**:
  - **누르기 쉬운 그룹 헤더 + 화살표 분리**: PC 좌측 사이드바의 `운영 관리` · `매출·분석` · `게시판` · `관리자 도구` 그룹 헤더를 높이 40px 전체 줄 버튼으로 키우고(라운드 hover 배경), 오른쪽에 또렷한 화살표 셰브런 버튼(**36×36px** 클릭 영역 · `aria-expanded` 연동 · 펼침 `▾` ↔ 접힘 `▸` 0.2초 회전)을 분리했습니다. **화살표를 누르면 필터 이동 없이 그 그룹만 접히고 펴지며**, 그룹 이름 줄을 누르면 기존처럼 그 묶음만 필터링됩니다(접혀 있던 그룹은 누르면 펴서 보여 줌).
  - **메뉴 개수 배지**: 그룹 이름 옆에 그룹 안 메뉴 개수(하위 메뉴 포함, 예: `매출·분석` 4 · `운영 관리` 2)를 작은 숫자 배지로 표시합니다. 접혀 있을 때는 배지가 브랜드 색으로 강조돼 접어 둔 상태에서도 안에 메뉴가 몇 개인지 한눈에 알 수 있습니다.
  - **부드러운 열림/닫힘 애니메이션**: `display:none` 대신 CSS `grid-template-rows 0fr ↔ 1fr` + opacity·visibility 전환(0.22초)이라 뚝 끊기지 않고 부드럽게 접히고 펴집니다.
  - **`전체 접기` ↔ `전체 펴기` 버튼**: 첫 그룹 헤더 위 오른쪽에 작은 알약 버튼을 두었습니다. 모든 그룹이 접히면 `전체 펴기`로 바뀌고(아이콘 180° 회전), 다시 누르면 전부 펴집니다.
  - **접힘 상태 기억(localStorage)**: 접거나 편 그룹 상태를 `bossTalk.sbGroupsCollapsed.v1`에 저장해 새로고침해도 그대로 유지됩니다. 접힌 아이콘 레일(68px)·모바일(시안 A) 5개 그룹 탭+바텀 시트·휴지통 배지·등급별 메뉴 숨김은 그대로입니다(레일에서는 접힘 상태와 무관하게 아이콘 메뉴가 모두 보입니다).
  - 앱 버전 `v2.14.5` · `?v=2.14.5` · 푸터·사이드바 `v2.14.5` · `sw.js` `CACHE_NAME = 'boss-talk-v2.14.5'`. DB 스키마 변경 없음.
- **v2.14.4 — 매장 ON·OFF 자동 저장 · 쿠팡이츠 찜닭연구소 2곳 제거**:
  - **자동 저장**: `매장 ON·OFF` 탭에서 매장 스위치·전체 24시간 임시중지·전체 일괄 적용·메뉴·옵션 품절·시작/종료 시간·메모를 바꾸면 **저장 버튼을 누르지 않아도 약 0.8초 디바운스 뒤 자동으로 `save_store_controls_as_admin` RPC 로 Supabase DB 에 저장**됩니다. 상단 상태 바에 변경 직후 `자동 저장 중…` → 성공 시 `저장됨 · 5분 내 자동 반영 · HH:MM:SS 저장` → 실패 시 `자동 저장 실패 · 다시 시도` + `다시 시도` 버튼을 보여 줍니다. 연속으로 여러 스위치를 빠르게 눌러도 마지막 상태만 한 번에 저장되고, 저장 요청 중 추가 변경이 있으면 직전 요청이 끝난 뒤 자동으로 다시 저장합니다. 시작·종료 시간이 한쪽만 입력된 경우에는 실패로 표시하지 않고 `자동 저장 보류 · …` 로 안내합니다. 하단에는 `되돌리기` · `지금 바로 저장` 보조 버튼이 남고, 안내 문구는 `누르면 자동으로 저장되며, 실제 배민·쿠팡 매장은 5분 주기 자동 감지로 반영됩니다.` 입니다.
  - **쿠팡이츠 미승인 찜닭연구소 2곳 제거**: 매장 목록에서 `coupang:1073564`(김경영 찜닭 연구소)·`coupang:1080322`(김경영찜닭연구소)를 제거해 **배민 4곳**(`14965894`·`14965895`·`14843749`·`14998861`) · **쿠팡이츠 3곳**(`967890`·`1072121`·`1095076`) · **땡겨요 1곳** = **총 8곳**만 표시합니다. 배민 `김경영 찜닭연구소(14965895)`는 그대로 유지합니다. DB `store_controls.payload` 에 옛 키가 남아 있어도 매장 목록 기준으로만 읽어 안전하게 무시합니다.
  - 앱 버전 `v2.14.4` · `?v=2.14.4` · 푸터·사이드바 `v2.14.4` · `sw.js` `CACHE_NAME = 'boss-talk-v2.14.4'`. DB 스키마 변경 없음.
- **v2.14.3 — 휴지통(Soft Delete · 7일 보관 · 삭제자 ID) · 레시피 kg 단위 · 컴팩트 프로필**:
  - **휴지통 (최고 관리자 `dldydtjq159` 전용)**: 글을 삭제하면 실제로 지우지 않고 `posts.deleted_at`·`deleted_by_user_id`·`deleted_by_nickname` 을 기록해 **휴지통으로 이동**합니다. PC 좌측 사이드바 `관리자 도구` 안에 `휴지통` 메뉴(삭제된 글 개수 배지) · 모바일 상단 관리 알약 바에 `휴지통` 버튼을 추가했고, 화면에는 안내 문구(`삭제된 글은 7일 동안 보관된 뒤 자동으로 영구 삭제됩니다. (최고 관리자 전용)`) · 원래 게시판·제목·작성자 `닉네임 (아이디)` · **삭제자 배지 `삭제: 닉네임 (아이디)`** · 삭제 시각 · 남은 보관일 `D-7 ~ D-1` · 레시피/첨부 정보 · `복원`/`영구삭제` 버튼을 보여 줍니다. `휴지통 비우기`도 제공합니다. 글 삭제 확인 문구는 `이 글을 삭제할까요? 삭제한 글은 휴지통으로 이동하며 7일 후 자동 영구 삭제됩니다.`로 바뀌었습니다.
  - **DB (마이그레이션 `boss-talk-trash-migration.sql`)**: `posts` 에 `deleted_at`·`deleted_by_user_id`·`deleted_by_nickname` 추가. `purge_expired_trash()`(7일 지난 휴지통 글 영구 삭제 · 댓글·좋아요·첨부 cascade · 내부 전용) · `post_is_live()` RLS helper → `posts` SELECT 정책 `deleted_at is null`, `comments`/`files`/`post_likes` SELECT·INSERT 정책도 삭제되지 않은 글만 허용. `delete_post_as`는 소프트 삭제로 전환(작성자 본인 또는 관리자 검증 유지). 최고 관리자 전용 RPC 4종: `list_trash_posts_as`(호출 시 만료 글 자동 정리 · `days_left`/`expires_at`/삭제자/첨부 포함) · `restore_post_as`(원래 게시판·내용·첨부·작성 시각 그대로 복원) · `permanently_delete_post_as` · `empty_trash_as`. 일반·VIP·다른 관리자는 모두 `forbidden`.
  - **레시피 단위 드롭다운**: 레시피 전용 시트와 새 글 모달 레시피 블록 **둘 다**에서 재료·소스 단위를 드롭다운(`g · kg · ml · L · 개 · 통 · 큰술 · 작은술 · 컵 · 봉 · 포 · 장 · 적당량`)으로 고르고, `직접 입력`을 고르면 옆에 텍스트 입력칸이 열립니다. 기존 저장 레시피의 커스텀 단위(예: `박스`)는 수정 시 `직접 입력`에 자동 매핑되고, `×0.5 ~ ×5` 배수 환산도 `kg`·`L`·커스텀 단위까지 그대로 동작합니다.
  - **컴팩트 프로필**: 내 계정 모달을 열면 프로필 정보·2차 비밀번호 상태 배지(`설정됨`/`미설정`)·**`비밀번호 설정` 버튼**·`로그아웃`/`닫기`만 표시합니다. `비밀번호 설정`을 누르면 같은 모달 안에서 `← 프로필로 돌아가기`가 있는 보안 설정 뷰로 전환되어 기존 `비밀번호 변경`·`2차 비밀번호` 설정·변경·해제 입력칸이 그대로 열립니다(기능·RPC 동일).
  - 앱 버전 `v2.14.3` · `?v=2.14.3` · 푸터·사이드바 `v2.14.3` · `sw.js` `CACHE_NAME = 'boss-talk-v2.14.3'`.
- **v2.14.2 — 비밀번호 변경 · 선택형 2차 비밀번호 · iOS Safari PC↔모바일 복귀 수정**:
  - **프로필 비밀번호 변경**: 사이드바 하단(PC)·상단(모바일) 프로필을 누르면 열리는 내 계정 모달에 `비밀번호 변경` 섹션을 추가했습니다. 현재 비밀번호 / 새 비밀번호 / 새 비밀번호 확인(모두 `.pw-field` 눈표시 토글) → 서버 RPC `change_my_password_as` 가 현재 비밀번호를 확인한 뒤 새 랜덤 솔트 + SHA-256 해시로 갱신합니다. 기존 로그인 세션(다른 기기 포함)은 그대로 유지되고, 다음 로그인부터 새 비밀번호를 씁니다. 서버 검증: 틀린 현재 비번 `invalid_current_password`, 새 비번 6~64자.
  - **선택형 2차 비밀번호**: 회원가입 폼에 `2차 비밀번호 (선택)` 입력칸(+ 눈표시 토글, 안내 문구 `선택 사항 · 설정하면 로그인 시 2차 비밀번호를 한 번 더 확인해요`)을 추가했습니다. 비워 두면 가입 성공(미설정), 입력하면(4~64자) 서버가 랜덤 솔트 + SHA-256 해시(`accounts.second_pw_hash`·`second_pw_salt`)로 저장합니다 — 평문은 DB·브라우저 어디에도 저장하지 않습니다.
  - **로그인 2단계 팝업**: 아이디·1차 비밀번호가 맞을 때 ① 2차 비밀번호 미설정이면 기존과 똑같이 즉시 세션 발급 ② 설정돼 있으면 `login_account` 가 **세션 토큰을 발급하지 않고** 5분 만료 챌린지 토큰만 돌려주고 → 앱이 `2차 비밀번호 확인` 팝업(눈표시 토글 · `로그인 확인` · `취소`)을 띄웁니다. `verify_second_password` 가 일치하면 챌린지를 1회용으로 폐기하고 실제 세션을 발급하며, 틀리면 `남은 시도 N회`(챌린지당 5회 제한, 5회 실패 시 폐기·재로그인)를 보여 주고 팝업을 유지합니다. `취소`하면 로그인되지 않고 세션도 저장되지 않습니다. 자동 로그인(24시간) 옵션과 연동됩니다(localStorage ↔ sessionStorage).
  - **프로필 2차 비밀번호 관리**: 내 계정 모달에 `2차 비밀번호` 섹션(상태 배지 `설정됨`/`미설정`, 현재 로그인 비밀번호 확인 + 새 2차 비밀번호 + `설정/변경`·`해제` 버튼)을 추가했습니다. 서버 RPC `set_my_second_password_as`(현재 1차 비밀번호 확인 필수 · 빈 값이면 해제) · `get_my_security_status_as`(설정 여부만 반환, 해시·솔트는 절대 미노출).
  - **DB (마이그레이션 `boss-talk-account-security-migration.sql`)**: `accounts` 에 `second_pw_hash`·`second_pw_salt`(기본 NULL · 둘 다 있거나 둘 다 없거나 체크 제약), `public.login_challenges`(RLS 켜고 정책 0개 · anon/authenticated 권한 회수 · 5분 만료 · 1회용 · 5회 제한 · 계정 삭제 시 cascade) 추가. `register_account` 는 기존 5인자 호출과 호환되는 6인자(`p_second_password text default null`).
  - **iOS Safari PC↔모바일 복귀 버그 수정**: 아이폰에서 `PC 화면으로 보기` 후 `모바일 화면으로 보기`를 누르면 252px 사이드바가 남고 본문이 세로 1자로 찌그러지던 문제를 수정했습니다. 이제 전환 시 `localStorage 'boss_talk_force_pc_view'` 저장/제거 후 `location.reload()` 로 새 viewport 로 다시 시작하고(초기 로드 시 꺼져 있으면 `<meta name="viewport">` 는 처음부터 `width=device-width, initial-scale=1, viewport-fit=cover`), `force-pc-view` 가 아닌 ≤768px 모바일에서는 사이드바를 `display: none !important` 로 확실히 숨기며 `min-width: 0` 을 보장합니다. `PC 화면으로 보기` 상태에서는 `<meta name="viewport" content="width=1280">` + `body.force-pc-view` 로 PC 시안 B를 유지합니다.
  - 앱 버전 `v2.14.2` · `?v=2.14.2` · 푸터·사이드바 `v2.14.2` · `sw.js` `CACHE_NAME = 'boss-talk-v2.14.2'`.
- **v2.14.1 — 홈 버튼 확대 · PC 사이드바 묶음 필터 · 모바일 PC 화면 보기 · 글쓰기 모달 카테고리별 입력**:
  - **모바일 `홈` 버튼 확대**: 5개 그룹 한 줄 탭 맨 앞 `홈` 버튼에 집 아이콘 + 글자를 넣고 높이 42px(≤380px 40px · ≤340px 38px), 넓은 터치 영역으로 키웠습니다. 390·360·320px 모두 한 줄 유지·가로 넘침 0px.
  - **PC 사이드바 그룹 클릭 → 해당 묶음만**: 사이드바 그룹 헤더(`운영 관리` · `매출·분석` · `게시판` · `관리자 도구`)가 클릭 가능한 버튼이 됩니다. 묶음을 누르면 ① 사이드바에서 그 묶음만 펼쳐지고 ② 본문 글 목록도 그 묶음 게시판 글만 필터되며 ③ 상단 필터 칩도 그 묶음 메뉴만 남습니다(게시판 → `레시피·자유·식자재(+하위)·자료실`, 매출·분석 → `매출·정산·배민·쿠팡·원가율 계산` 바로가기 카드, 운영 관리 → `매장 ON·OFF·리뷰 자동 답글` 선택 카드). `전체`를 누르면 묶음 필터가 풀리고 기본 화면(전체 글·기본 칩)으로 돌아갑니다. `관리자 도구`는 펼치기/접기만 합니다. VIP·일반 등급에서도 권한 있는 묶음만 보입니다.
  - **모바일에서 `PC 화면으로 보기 ↔ 모바일 화면으로 보기`**: 푸터의 화면 전환 버튼을 모바일(≤640px)에서도 항상 보이게 열고(높이 44px), 누르면 `body.force-pc-view` + `<meta name="viewport" content="width=1280">` 로 전환해 아이폰에서도 진짜 PC 레이아웃(시안 B 좌측 사이드바 + 테이블)을 보여 줍니다. 다시 누르면 `width=device-width, initial-scale=1, viewport-fit=cover` 로 복귀해 반응형 모바일(시안 A)로 돌아옵니다. 설정은 `localStorage 'boss_talk_force_pc_view'`에 저장되어 새로고침해도 유지됩니다. PC(넓은 화면)에서는 기존 430px 모바일 프레임 토글이 그대로 동작합니다(`boss_talk_mobile_view`).
  - **새 글 쓰기 모달 — 카테고리 칩을 누르면 폼이 바로 전용 UI로 전환**: `레시피` → 제목·기준(1회 기준/10kg 기준)·재료/소스 행(이름·양·단위 g/ml/큰술…, `+ 재료/소스 추가`, 행 삭제)·조리 내용/비고 + 레시피 전용 placeholder (`예: 김치찜 양념 황금 비율 (10kg 기준)`, `조리 순서 · 불 조절 · 보관 팁을 적어주세요.`). 등록하면 레시피 형식(`RECIPE_V1`)으로 저장됩니다. `원가율 계산` → 판매가·재료 원가 합계 간단 계산(원가율·남는 금액 미리보기, `계산 결과 제목·본문에 채우기`, `원가율 계산기 열기`). `식자재`(및 하위 시세·도매·견적) → 작성 팁 + 품목·구매처·참고 가격 placeholder. `자유` 등 → 기본 글쓰기로 복귀. 현재 보고 있는 게시판(원가율 계산·식자재 등)에서 글쓰기를 열면 처음부터 그 전용 폼이 렌더링됩니다(레시피 게시판에서 열면 기존 레시피 전용 시트).
  - 앱 버전 `v2.14.1` · `?v=2.14.1` · 푸터·사이드바 `v2.14.1` · `sw.js` `CACHE_NAME = 'boss-talk-v2.14.1'`.
- **PC(시안 B) · 모바일(시안 A) 레이아웃 (v2.14.0)**:
  - **PC(넓은 화면, >768px) — 시안 B**: 접이식 좌측 사이드바(252px ↔ `«` 68px 아이콘 레일, `localStorage 'bossTalk.sbCollapsed.v1'` 유지) + 본문 상단 바(빵부스러기 `홈 › 전체`, 라이트/다크 토글, `글쓰기`) + 페이지 헤드(제목·설명·글/댓글 수) + 검색바·게시판 필터 칩 + **테이블 행 리스트**(게시판 / 제목+요약 / 작성자 / 작성일 / 좋아요 / 댓글). 사이드바 그룹: `홈·전체` · `운영 관리`(매장 ON·OFF·리뷰 자동 답글) · `매출·분석`(매출·정산·배민·쿠팡·원가율 계산) · `게시판`(자유·식자재·레시피·자료실 + 관리자가 추가한 게시판·하위 1~3단계 트리) · `관리자 도구`(회원 관리·게시판 관리·메모장) + 하단 유틸(QR 메뉴판·폰으로 바로가기·연결 상태·계정·로그아웃·버전).
  - **모바일(≤768px 또는 `body.mobile-view` 430px 프레임) — 시안 A**: 슬림 상단 헤더(주황 말풍선=메모장, 브랜드=홈, 테마, 프로필, 글쓰기) + **5개 그룹 한 줄 탭**(`홈` / `운영 관리 ▾` / `매출·원가 ▾` / `커뮤니티 ▾` / `자료실`) + 그룹 바텀 시트(하위 1~3단계 게시판까지 들여쓰기) + 유틸/관리 알약 바 + 슬림 히어로 + 1열 카드 목록. 390·360·320px에서도 한 줄 유지·가로 넘침 0px.
  - **등급별 자동 숨김**: 비회원(메뉴 숨김), 일반(`자료실` + `리뷰 자동 답글`), VIP(`원가율 계산·식자재·레시피·자료실` + `리뷰 자동 답글`), 관리자(전체) — 사이드바와 모바일 그룹 탭/시트 모두 볼 수 없는 그룹은 자동으로 숨겨집니다.
  - **공지 상단 고정 (DB 스키마 변경 없음)**: `posts` 테이블에 pin 컬럼을 추가하지 않고, 최고 관리자가 글쓰기에서 `📌 공지로 상단 고정`을 체크하면 제목 앞에 `[공지] ` 접두어를 붙여 저장합니다. 목록(테이블 행·카드·상세)에서는 접두어를 떼고 보여 주고 `📌 상단 고정` 배지와 함께 맨 위에 정렬합니다. 최고 관리자(`dldydtjq159`)가 쓴 글의 `[공지]` 접두어만 공지로 인정해 일반/VIP 회원이 제목으로 흉내 낼 수 없습니다(추후 DB에 `pinned` 불리언 컬럼을 추가하면 그대로 확장 가능).
  - **기존 기능 유지**: Supabase 연결 상태 배지 · QR 메뉴판 · 폰으로 바로가기(PWA) · 라이트/다크 · 말풍선 메모장 · 실시간 매출(관리자, `전체`) · 매장 ON·OFF · 리뷰 자동 답글 · 원가율 계산 · 레시피(×0.5~×5) · 배민·쿠팡·매출·정산 대시보드 · 자료실 · 회원 관리 · 게시판 관리(3단계·이름·순서·추가/삭제) · 멀티 로그인(24시간) · 비밀번호 눈 토글 · 푸터 `모바일 화면으로 보기 ↔ PC 화면으로 보기`(430px 프레임에서 시안 A 모바일 레이아웃).
  - 앱 버전 `v2.14.0` · `?v=2.14.0` · 푸터 `v2.14.0` · `sw.js` `CACHE_NAME = 'boss-talk-v2.14.0'`(+ `layout-v2140.css` 프리캐시).
- **멀티 기기 로그인 (v2.13.2)**:
  - **왜 필요했나**: 예전에는 `public.accounts.token` 한 칸만 새 토큰으로 덮어써서, PC에서 로그인하면 폰(사파리·네이버 앱·홈 화면 PWA)이 바로 로그아웃됐습니다.
  - **새 테이블 `public.account_sessions`** (RLS 켜고 정책 0개 · anon/authenticated 직접 접근 불가): `token`(PK) · `user_id`(→ `accounts` on delete cascade) · `created_at` · `expires_at`(기본 24시간) · `last_seen_at`. `(user_id)` · `(expires_at)` 인덱스.
  - **로그인**: 기기·브라우저마다 새 세션 행을 추가합니다(24시간 유효). 이미 로그인한 다른 기기는 그대로 유지됩니다. 본인의 만료 세션은 정리하고, 활성 세션은 최근 10개까지만 남깁니다. `accounts.token`은 최신 토큰(하위 호환용)으로만 갱신하고 실제 인증에는 쓰지 않습니다.
  - **로그아웃**: `logout_account(p_token)` RPC가 **그 기기의 토큰 행만** 삭제합니다. 다른 기기 로그인은 유지됩니다. `app.js`의 `logout()`이 화면을 즉시 정리한 뒤 이 RPC를 조용히 호출합니다.
  - **토큰 인증 23개 RPC 일괄 교체**: `get_my_role` · `get_my_subscription` · `get_dashboard_snapshot` · `list_accounts_as_admin` · `delete_account_as_admin` · 게시판·메모·리뷰 자동 답글·매장 ON·OFF RPC 등이 모두 내부 함수 `resolve_account_by_token(p_token)`(세션 토큰 일치 + `expires_at > now()`)로 계정을 찾습니다. 그래서 로그아웃한 기기의 토큰과 24시간이 지난 토큰은 어떤 RPC에서도 거부됩니다.
  - **기존 로그인 유지**: 마이그레이션이 현재 `accounts.token` 값을 `account_sessions`에 시딩하므로, 배포 시점에 로그인해 있던 기기는 끊기지 않습니다.
  - **회원 추방**: `accounts` 행이 지워지면 `on delete cascade`로 그 계정의 모든 세션이 함께 삭제됩니다.
  - 앱 버전 `v2.13.2` · `?v=2.13.2` · 푸터 `v2.13.2` · `sw.js` `CACHE_NAME = 'boss-talk-v2.13.2'`.
- **버그·UX 다듬기 (v2.13.1)**:
  - **리뷰 사진 배지**: 리뷰 데이터에 사진 배열·개수(`photoCount` 등)가 없고 불리언 `hasPhoto` / `has_photo`(`true` / `'true'` / `1` / `'1'`)만 있을 때도 사진이 있는 리뷰로 인식해 `📷 사진 있음` 배지를 표시합니다. 실제 개수(배열 길이나 숫자)가 있을 때만 `📷 사진 N장`으로 표시합니다.
  - **캐시 무효화·버전 일치**: 앱 버전을 `v2.13.1`로 올리고 `index.html`의 모든 정적 자산(`style.css` · `store-control.css` · `config.js` · `dashboard.js` · `menu-catalog.js` · `store-control.js` · `app.js`)에 `?v=2.13.1`을 붙였습니다(`config.js`는 `2.6.4`에 멈춰 있던 것도 정리). 푸터 `footer-brand` 옆에 작은 `v2.13.1` 배지를 표시합니다. `sw.js`는 `CACHE_NAME = 'boss-talk-v2.13.1'`로 올리고 설치 시 `new Request(url, { cache: 'no-cache' })`로 최신 파일을 받으며, 활성화 시 `boss-talk-` 접두사의 이전 캐시를 삭제합니다.
  - **리뷰 자동 답글 문구 정직화**: `새 리뷰가 들어오면 자동으로 답글을 달아요` 같은 약속 문구를 현재 단계에 맞게 수정했습니다 — 매장 자동 불러오기는 연동 서버가 연결되면 바로 동작하고, **자동 리뷰 답글 실행은 연동 요청(준비) 단계**임을 안내합니다. `POST /api/stores/discover`가 `subscription_required`(403)를 돌려주면 인라인 안내와 함께 구독권·오픈카톡 팝업(`openSubscriptionPopup()`)도 바로 띄웁니다.
  - **모바일·데스크톱 UX**: ≤420px 로그인 창에서 `자동 로그인 (24시간 유지)` 라벨과 안내 문구가 겹치지 않게 안내 문구를 둘째 줄로 내렸고(≤340px에서는 숨김), `mode-bar` 알약(`QR 메뉴판` · `폰으로 바로가기`)과 푸터 보기 토글, 상단 테마 토글을 40px 터치 타깃으로 키웠습니다. ≤640px 실제 모바일 화면에서는 PC 미리보기 `모바일 화면으로 보기` 버튼을 숨깁니다.
  - **오래된 문구 정리**: 삭제된 `리뷰·CS` 게시판 이름을 메타 설명·README에서 `리뷰 대응·리뷰 자동 답글`로 교체했습니다.
- **매장 자동 불러오기 — 비밀번호 눈 아이콘 + 암호화 연동 서버 (v2.13.0)**:
  - `리뷰 자동 답글` 계정 행마다 **`비밀번호` 입력칸**(`type="password"`, `autocomplete="off"`, 눈 아이콘 보기/숨기기 `.pw-field` 토글)과 **`매장 자동 불러오기`** 버튼, 안내문 *“비밀번호는 DB·브라우저에 저장되지 않고 매장 조회 시 연동 서버로만 전송됩니다.”* 가 추가되었습니다.
  - `config.js` 에 **`WORKER_API_URL: ''`** 설정을 추가했습니다. 비어 있으면 버튼을 눌렀을 때 성공으로 꾸미지 않고 *“연동 서버 주소가 아직 연결되지 않았어요. 배포된 서버 주소를 config.js의 WORKER_API_URL에 입력하면 자동으로 매장을 불러옵니다.”* 라는 정직 안내를 보여 줍니다.
  - 주소가 설정되어 있으면 `POST ${WORKER_API_URL}/api/stores/discover` 로 `Authorization: Bearer <boss-talk 세션 토큰>` 과 `{platform, login_id, password}` 를 HTTPS 전송합니다. 로딩 스피너 → 성공 시 `매장명` 자동 입력, 매장이 2곳 이상이면 **`샵인샵(다중 매장)` 자동 체크**와 `샵인샵 매장 목록 · 개수` 입력(`매장명1, 매장명2 — 2곳`), 초록 배지 **`매장 N곳 자동 조회 완료`**, 그리고 **비밀번호 입력칸을 즉시 비우고 다시 가림** 상태로 되돌립니다. `captcha_required` · `invalid_credentials` · `subscription_required` · 네트워크 오류는 한국어 배지로 안내합니다.
  - **보안 보장**: 입력한 비밀번호는 화면 메모리에서만 쓰이고 **Supabase RPC · 미리보기 `localStorage` · `sessionStorage` · 콘솔 로그 · 저장 페이로드 어디에도 들어가지 않습니다**(저장 시 `collectReviewAccountRows()` 는 비밀번호를 읽지 않음). 탭을 벗어나거나 설정을 다시 불러오면 화면에 남은 비밀번호도 비워집니다.
  - 연동 서버 패키지: `/workspace/boss-talk-worker/` (`boss-talk-worker-v1.0.0.zip`) — FastAPI + Playwright + AES-256-GCM + Supabase 구독권 검증. 배포 방법은 `boss-talk-worker/README_DEPLOY.md` 참고.
- **리뷰 자동 답글 다중 계정·매장 + 동의서 (v2.12.0)**:
  - `리뷰 자동 답글` 탭의 단일 배민/쿠팡 아이디 입력칸을 **동적으로 추가·삭제하는 계정·매장 행**으로 바꿨습니다. 행마다 **플랫폼 선택(`배민` / `쿠팡이츠`) · 아이디 · 매장명(선택) · `샵인샵(다중 매장)` 체크박스**(체크하면 퍼플 `샵인샵 감지` 박스와 `샵인샵 매장 목록 · 개수 입력`이 나타남) · `삭제` 버튼이 있고, **`+ 계정 · 매장 추가`** 버튼으로 **최대 20개**까지 행을 늘립니다(마지막 한 행을 지우면 빈 행 1개로 깔끔하게 비워짐). 상단 배지에 `계정 3개 · 배민 2 · 쿠팡 1` 요약이 표시됩니다.
  - 전체 배열은 `review_auto_settings.linked_accounts`(JSONB `[{platform, account_id, store_name, shop_in_shop, shop_in_shop_stores}]`)에 저장하고, 저장할 때 **첫 배민/쿠팡 행을 기존 단일 컬럼**(`baemin_id` · `coupang_id`)에, 매장명·샵인샵 정보를 `store_names` · `is_shop_in_shop` · `shop_in_shop_stores`에 함께 동기화해 **예전 데이터·RPC 호출과 그대로 호환**됩니다.
  - 저장 버튼 바로 위에 **`[필수] 계정 연동 및 유의사항에 동의합니다.`** 체크박스와 **`전문 보기`** 버튼이 있습니다. `전문 보기`를 누르면 다크/라이트 대응 **동의서 전문 모달**(목적 · 수집·이용 항목 · 보관 및 보안 원칙 · 이용 제한 및 유의사항 · 해지 및 동의 철회 · 동의서 버전 `2026-12-30`)이 열리고, **`동의하고 닫기`**를 누르면 체크박스가 자동으로 체크됩니다.
  - **계정 아이디를 하나라도 입력한 저장은 동의 체크가 필수**입니다 — 체크하지 않으면 인라인 오류(`계정을 등록하려면 [필수] 계정 연동 및 유의사항에 동의해 주세요.`)와 토스트로 막고, 서버 RPC도 `{ ok:false, error:'consent_required' }`로 거절합니다. 동의 기록은 `consent_agreed` · `consent_agreed_at` · `consent_version`에 저장되고, 저장 후 동의 체크 옆에 **`동의 완료 (YYYY-MM-DD HH:MM)`** 배지가 표시됩니다(다시 불러와도 체크·배지 유지).
  - 관리자 `회원 · 권한 관리` 모달의 회원 행에 **`배민 2 · 쿠팡 1` 요약 배지**, **`동의 완료` / `미동의` 배지**, 계정마다 `배민`/`쿠팡이츠` 플랫폼 배지 · 아이디 · 매장명 · `샵인샵` 배지(샵인샵 매장 목록 줄)와 동의 시각 · 동의서 버전이 모바일에서도 깔끔하게 표시됩니다.
  - DB 마이그레이션: `/workspace/boss-talk-review-multi-consent-migration.sql` (멱등 · `schema.sql` 과 `boss-talk-supabase-setup.sql` 에도 반영 · `get_review_auto_settings_as` · `save_review_auto_settings_as` · `list_accounts_as_admin` 교체)
- **대문**: `김경영 요리연구소` (블랙 + 크림슨/골드 명함 스타일, 라이트/다크 전환). **대문 제목·상단 `김경영 요리연구소` 로고를 누르면 현재 등급의 메인 화면으로 이동**합니다(검색어 초기화 · 열린 창 닫기 · 맨 위로).
- **메모장 (v2.10.0)**: 헤더 왼쪽의 **주황 말풍선 아이콘**(`.brand-mark`)을 누르면 `메모장` 모달이 열립니다(옆의 `김경영 요리연구소` 글자는 기존처럼 메인 이동). 메모는 **로그인 계정마다 따로** 저장되고(`public.memos` · RPC 4개, 미리보기 모드는 localStorage), 목록에서 `수정` · `삭제`가 됩니다. **최고 관리자 `dldydtjq159`**는 모든 회원의 메모를 볼 수 있고, 메모마다 작성자 배지(`내 메모` / `@아이디 닉네임`)와 `전체 | 내 메모` 필터가 표시됩니다. 다른 관리자(`admin`)·VIP·일반은 본인 메모만 보이고, 수정·삭제는 작성자 본인 또는 최고 관리자만 가능합니다.
- **역북동 경쟁 매장 순위 팝업 (v2.10.0)**: 관리자 로그인 시 `🏆 역북동 경쟁 매장 순위` 팝업이 자동으로 한 번 뜹니다(공개 리뷰수·인기 메뉴 기준, 24시간 주문건수는 비공개 안내). `김치찜 | 찜닭 | 분식 | 치킨` 탭 전환, 순위·매장명(`내 매장` 배지)·거리·리뷰수·별점·대표 메뉴·가격을 보여 주고, 하단 `24시간 동안 보지 않기`(`localStorage 'boss_talk_comp_hide_until'`) · `닫기` 버튼이 있습니다. 숨김 중에도 메인 화면의 `🏆 경쟁 매장 순위 다시 보기` 버튼으로 바로 열 수 있습니다.
- **모바일 화면으로 보기 (v2.10.0)**: 하단 푸터의 `모바일 화면으로 보기` 버튼을 누르면 사이트 전체가 가운데 **430px 모바일 프레임 + 그림자**로 전환되고 문구가 `PC 화면으로 보기`로 바뀝니다(`localStorage 'boss_talk_mobile_view'` 저장으로 새로고침해도 유지).
- **비밀번호 눈 아이콘 보기/숨기기 (v2.11.1)**: 로그인·회원가입 창의 모든 `input[type="password"]`(로그인 비밀번호 · 가입코드 · 가입 비밀번호 · 비밀번호 확인) 오른쪽에 **눈 모양 토글 버튼**(`aria-label="비밀번호 보기"` ↔ `"비밀번호 숨기기"`, `aria-pressed`)이 붙습니다. 누르면 입력칸 `type`이 `password` ↔ `text`로 바뀌며 값과 입력 포커스는 그대로이고, 아이콘이 눈 ↔ 빗금 친 눈으로 바뀝니다. 로그인 창을 닫거나 `로그인` ↔ `회원가입` 탭을 바꾸면 보이던 비밀번호는 다시 가려집니다.
- **구독권 관리 · 리뷰 자동 답글 · 오픈카톡 안내 팝업 (v2.11.0)**:
  - `회원 · 권한 관리` 모달의 각 회원 행에 **구독 상태 배지**(`구독중 · D-N (YYYY-MM-DD까지)` 초록 / `만료 (YYYY-MM-DD)` 빨강 / `미구독` 회색 / 최고 관리자 `관리자 기본 활성`)와 **리뷰 연동 배지**(`연동 대기` · `연동 완료` · `미연동`, `샵인샵`, `자동 답글 ON`) · 배민/쿠팡 아이디 · 매장명이 보입니다. 행마다 날짜 선택 + `저장` · `+30일 연장` · `만료 처리` 버튼으로 `accounts.subscription_expires_at` 을 바로 저장합니다(`set_account_subscription_as_admin` RPC · 관리자만).
  - 상단 탭 맨 끝에 **`리뷰 자동 답글`** 탭이 로그인한 admin · vip · member 모두에게 보입니다(비회원은 숨김). 최고 관리자 `dldydtjq159` 는 만료일과 관계없이 항상 활성(`관리자 기본 활성`)이고, 구독권이 유효한 회원은 자동 답글 ON/OFF · 답글 말투(`담백·따뜻한 톤(추천)` / `정중·격식체` / `짧고 간결`) · 불만 리뷰 정성 답글 체크 · 연동 요청 매장명 · **배민 아이디 · 쿠팡이츠 아이디** · **샵인샵(다중 매장) 운영 중** 체크(샵인샵 매장 목록·개수 입력)를 저장합니다 — **v2.12.0부터는 `+ 계정 · 매장 추가` 다중 계정·매장 행과 동의서 체크로 확장**되었습니다(`public.review_auto_settings` · `get_review_auto_settings_as` / `save_review_auto_settings_as` RPC 가 **서버에서도 구독권을 검증**해 미구독/만료면 `{ ok:false, error:'subscription_required' }`).
  - 아이디를 저장하면 연동 상태가 자동으로 `pending`(`연동 대기 · 샵인샵 확인 중`)이 되고, 상단 배지와 관리자 회원 행에 바로 표시됩니다. v2.12.0까지는 비밀번호 입력칸이 없었고, **v2.13.0에서 추가된 비밀번호 입력칸도 DB·브라우저 어디에도 저장하지 않습니다**(매장 자동 불러오기 때만 연동 서버로 전송).
  - 구독권이 없거나 만료된 회원이 `리뷰 자동 답글` 탭을 누르면 `🔒 구독권이 필요해요` 다크 팝업이 즉시 뜨고(오픈카톡 `https://open.kakao.com/o/sHKAKH3i` 로 `이동` / `닫기`), 탭 본문에도 잠금 카드와 `구독권 문의하기 (오픈카톡)` 버튼이 보입니다.
  - DB 마이그레이션: `/workspace/boss-talk-subscription-migration.sql` (멱등 · `schema.sql` 과 `boss-talk-supabase-setup.sql` 에도 반영)
- **QR 메뉴판 바로가기 · 화면 다듬기 (v2.10.1)**: 상단 `mode-bar` 오른쪽에 `QR 메뉴판` 버튼(`https://dldydtjq159-eng.github.io/kky-meun/`, 새 탭)이 `폰으로 바로가기` 옆에 추가됩니다(비회원 포함 모든 방문자). 대문은 영문 라벨 위·`김경영 요리연구소` 제목 아래의 세로 스택으로 정리하고, 데스크톱(1280px)에서 카테고리 탭 10개가 한 줄에 들어가도록 다듬었으며, 모바일·모바일 화면 보기의 프로필 닉네임 잘림과 `배민 · 쿠팡 최근 7일 판매` 헤더 버튼 줄바꿈·섹션 간격을 정돈했습니다.
- **회원 등급제 (v2.9.0)** — 등급에 따라 보이는 메뉴가 다르고, 없는 메뉴는 새어 나오지 않습니다.
  | 등급 | 보이는 메뉴 |
  | --- | --- |
  | **비회원**(로그아웃) | 메뉴 탭 전부 숨김 + 로그인 안내 카드(로그인 · 회원가입) |
  | **일반(`member`)** | `자료실` 1개 (기본 진입도 자료실, 다른 탭 접근 시 자료실로) |
  | **VIP(`vip`)** | `원가율 계산` · `식자재` · `레시피` · `자료실` 4개 |
  | **관리자(`admin`)** | 전체 메뉴 + 메인 `좌 배민 / 우 쿠팡` 7일 판매 그래프 · 정산 대시보드 |
  - `회원 · 권한 관리` 모달에서 회원마다 **`일반` / `VIP` / `관리자` 세그먼트 버튼 한 번으로 등급 변경**(토스트 안내), 행마다 `관리자` 골드 · `VIP` 퍼플 · `일반` 그레이 배지, 요약줄에 등급별 인원 표시.
  - 등급은 서버 DB `accounts.role`(`'member'` | `'vip'` | `'admin'`)에 저장되며, 관리자가 등급을 바꾸면 본인 화면은 `get_my_role` RPC로 새로고침만으로 반영됩니다. 최고 관리자(`dldydtjq159`)는 등급 변경 불가.
  - 매출 스냅샷(`get_dashboard_snapshot`)은 **admin 토큰에만** 내려가므로 vip·member·비회원은 매출 숫자를 아예 받지 못합니다(화면 DOM에도 없음).
- **메인 화면 매출 그래프 (관리자 + `전체` 탭)**: 왼쪽 **배민**(민트/청록) · 오른쪽 **쿠팡이츠**(스카이/블루) 카드에 최근 7일 판매 막대 그래프(날짜 · 금액 · 건수)와 **최근 판매일 금액·건수**, **전일 대비 `+/-` 금액·% 배지**(상승 초록 `▲` / 하락 크림슨 `▼` / `0원 변동 없음`), `기준 시각` + `새로고침` 버튼, 60초 자동 갱신을 표시합니다. 휴무일은 0원·"휴무"로 표시하고, 전일이 휴무면 **직전 영업일**과 비교해 그 사실을 문구로 알려 줍니다(예: `12/28 휴무 제외`). 모바일(`≤768px`)은 세로 1열로 쌓입니다.
- **원가율 계산기(간단 모드)**: `① 판매가`(큰 입력 + `15,000`·`19,900`·`22,900`·`25,900` 한 번에 채우는 칩) → `② 재료 원가`(재료명 · 100g당 가격 · 사용량 → 오른쪽에 `= 2,400원` 즉시 표시) → `③ 결과 요약 카드`(`총 원가` / `원가율` / `남는 금액` 3개 + 신호등 색: 30% 이하 초록 · 30~40% 골드 · 40% 초과 크림슨). 포장비와 배민·쿠팡이츠 수수료·즉시할인·배달비는 **`포장비 · 배민/쿠팡 수수료 계산` 접이식 상세**(기본 접힘, 플랫폼 체크 시 자동 펼침)로 옮겼고 계산 결과는 요약 카드에 실시간 반영됩니다. `계산 결과 글로 올리기`는 그대로 유지됩니다.
- **카테고리**: 고정 탭 전체 / **원가율 계산** / **매장 ON·OFF** / **배민** / **쿠팡** / **자료실** + 일반 게시판 자유 / 식자재 / 레시피 / 리뷰 대응·리뷰 자동 답글 / 질문 / 매출·정산(읽기 전용 · 관리자에게는 통합 매출·정산 대시보드 탭)
- **레시피 게시판**: 소스·재료를 `이름 · 양 · 단위(g/kg/ml/L/개/통/큰술/작은술/컵/봉/포/장/적당량/직접 입력)` 행으로 입력해 글을 쓰면, 상세 화면에서 다크 재료·그램수 표와 `×0.5 / ×1 / ×2 / ×3 / ×5` 배수 스케일러로 모든 용량을 즉시 환산해 볼 수 있습니다.
  - 상단 레시피 전용 검색창(제목 · 내용 · 재료/소스명 실시간 검색 + 검색 결과 건수)과 `+ 레시피 쓰기` 버튼
  - 구조화 데이터는 기존 `posts.body` 안의 안전 마커(`<!--RECIPE_V1:{...}-->`)로 저장되고, 사람이 읽는 일반 텍스트도 함께 저장됩니다
  - 레시피 글 수정은 작성자·관리자만(`update_post_as` RPC, 제목·본문), 삭제는 기존 `delete_post_as` RPC 그대로
- **하위 메뉴(게시판 최대 3단계 계층)**: `게시판 관리`에서 새 게시판을 추가할 때 `상위 메뉴 (선택)`을 고르거나, 기존 게시판 행의 `상위 메뉴` 선택으로 다른 게시판 아래로 옮길 수 있습니다. 최상위(레벨 0) → 하위 1→2→3단계까지 최대 3단계 하위 메뉴를 만들 수 있고, 4단계가 되는 추가·이동은 거부(`max_depth_exceeded`)됩니다.
  - `상위 메뉴` 드롭다운에는 레벨 0~2 게시판이 `↳` 들여쓰기로 표시되고, 각 게시판 행은 자기 자신·자기 자손·깊이 초과 대상을 뺀 부모로 자유롭게 이동할 수 있습니다(하위 메뉴가 있어도 깊이만 맞으면 이동 가능).
  - 게시판 관리 목록은 트리 순서로 단계별 `padding-left` 들여쓰기 + `하위1`/`하위2`/`하위3` 배지로 표시되고, `↑`/`↓`는 같은 부모(형제) 안에서만 이동합니다.
  - 상단 탭에는 최상위 메뉴만 보이고, 하위 메뉴가 있는 탭에는 `▾` 배지가 붙습니다.
  - **PC(마우스)**: 탭에 마우스를 올리면 아래로 다크 드롭다운이 열리고, 하위 메뉴가 또 있는 항목(`▸`)에 마우스를 올리면 오른쪽으로 계단식 플라이아웃(하위2 → 하위3)이 펼쳐집니다. 화면 오른쪽 끝을 넘으면 왼쪽으로 자동 플립합니다.
  - **모바일(터치)**: 부모 탭을 누르면 아래에서 하위 메뉴 시트가 펼쳐지고, 상위 게시판부터 하위 1→2→3단계까지 트리 들여쓰기로 한 번에 탭 이동할 수 있습니다.
  - 하위 메뉴가 있는 게시판은 삭제가 막히고 안내 문구가 뜹니다(실수로 글까지 지워지지 않게).
  - Supabase `public.boards.parent_name` + 재귀 CTE 기반 RPC `add_board_as_admin(…, p_parent_name)` · `set_board_parent_as_admin` · `delete_board_as_admin`(하위 메뉴 있으면 거부)
- **폰 바로가기(앱 설치 · PWA)**: 상단의 `폰으로 바로가기 · 홈 화면에 추가` 배지로 홈 화면에 추가해 앱처럼 열 수 있습니다(이미 앱으로 열려 있으면 자동 숨김).
  - Android Chrome·삼성 인터넷: 배지를 누르면 브라우저 설치 창이 바로 뜹니다.
  - iPhone(iOS Safari)·기타: 배지를 누르면 단계별 안내(공유 → 홈 화면에 추가 → 추가)가 뜹니다.
- **상단 탭 스크롤(PC/웹)**: 탭이 넘칠 때 좌우 `‹` / `›` 버튼이 자동으로 나타나고, 마우스 세로 휠로 가로 스크롤, 마우스 드래그로도 넘길 수 있습니다. 데스크톱(`768px` 이상)에서는 탭이 줄바꿈되어 모든 탭(맨 오른쪽 `매출·정산` 포함)이 잘리지 않고 한 번에 보입니다. 모바일 터치 스와이프는 그대로 동작합니다.
- **매장 ON·OFF(관리자 전용)**: `매장 ON·OFF` 탭에서 배민 4곳 · 쿠팡이츠 3곳 · 땡겨요 1곳 = 8곳을 한 화면에서 관리
  - 전체 24시간 임시중지 토글 + 원클릭 `전체 오픈` / `전체 마감`
  - 매장별 영업 ON/OFF 스위치 + 휴무 날짜·시간 메모
  - **누르면 자동 저장(v2.14.4)** — 0.8초 디바운스 뒤 `save_store_controls_as_admin` RPC로 DB 저장, 상단 바에 `자동 저장 중…` / `저장됨 · 5분 내 자동 반영 · 시각` / `자동 저장 실패 · 다시 시도` 표시. 수동 `지금 바로 저장` 보조 버튼 + `요청 문구 복사` 유지
  - 5분 주기 자동 감지 스케줄이 DB(`store_controls`)의 적용 대기 변경을 실제 매장에 반영합니다. 비로그인·일반 회원에게는 잠금 카드 표시
- **게시판 관리(관리자)**: 헤더의 `게시판 관리` 버튼(모바일은 상단 `게시판 관리` 바 버튼) → 모달에서
  - 고정 탭(`전체`·`원가율 계산`·`배민`·`쿠팡`·`자료실`)은 `고정` 배지로 표시되고 삭제 불가
  - 일반 게시판: 이름(1~12자) · 한 줄 설명(선택) · `글쓰기 허용` 체크 → `추가`, 각 행의 `↑`/`↓` 순서 이동 버튼과 `삭제` 버튼(확인 후 글까지 함께 삭제)
  - `↑`/`↓` 클릭 즉시 상단 카테고리 칩 순서까지 바로 바뀌고 DB(`reorder_boards_as_admin`)에 저장(실패 시 원래 순서로 롤백)
  - 추가·삭제 즉시 상단 카테고리 칩과 글쓰기 카테고리 선택이 새로고침 없이 갱신
  - DB(Supabase) 또는 미리보기 모드(localStorage) 모두 지원, `boards` 테이블이 없으면 기본 게시판으로 안전 폴백
- **탭·게시판 이름 수정(관리자)**: `게시판 관리` 모달에서 고정 탭 6개(`전체`·`원가율 계산`·`매장 ON·OFF`·`배민`·`쿠팡`·`자료실`)와 일반 게시판 모두 `이름 수정` 버튼으로 화면에 보이는 이름을 바꿀 수 있습니다.
  - 내부 키/라우팅은 그대로 두고 표시 이름만 바꾸므로 기존 글·권한·기능·매출 대시보드가 깨지지 않습니다. 이름은 1~16자, 칸을 비우고 저장하면 기본 이름으로 복원됩니다.
  - Supabase `public.site_tab_labels`(공개 SELECT, 쓰기는 관리자 RPC `rename_board_as_admin`)에 저장되고 상단 칩·모달·글쓰기 선택에 즉시 반영됩니다. 미리보기 모드(localStorage)도 동일합니다.
- **매출·정산 통합 대시보드(관리자 전용)**: `매출·정산` 탭에서 배민 + 쿠팡이츠 통합 대시보드를 표시합니다(비로그인·일반 회원은 잠금 카드).
  - 통합 요약: 통합 입금 예정 · 통합 최근 7일 판매금액(오픈~마감 영업일 기준·건수) · 통합 최근 14일 입금 완료 · 배민 vs 쿠팡 비중 바
  - 통합 최근 7일 일별 판매금액 막대 그래프(아래 민트=배민, 위 파랑=쿠팡)와 최신순 날짜별 상세(펼치면 매장별 내역)를 보여 줍니다.
  - 배민은 즉시할인 차감 후 결제금액, 쿠팡은 할인 전 매출액(주문취소 제외), 쿠팡 미승인 2곳 제외 등 기준을 안내 문구로 표시합니다. 개별 `배민`·`쿠팡` 탭의 정산·매출·리뷰 기능은 그대로 유지됩니다.
- **배민 · 쿠팡 전용 게시판**: 각 탭 상단에 플랫폼 배지·안내 헤더 표시
  - 배민: 민트/청록 포인트 — `배달의민족 매장 운영·노하우·공지 게시판`
  - 쿠팡: 블루/스카이 포인트 — `쿠팡이츠 매장 운영·노하우·공지 게시판`
  - 매출·정산 금액 같은 민감한 정보는 공개 게시판에 올리지 않도록 안내(정산 입금액은 비공개 미니앱에서 따로 관리)
- **원가율 계산기**: `원가율 계산` 탭 상단에서 로그인 없이 바로 사용
  - 재료별 `100g당 가격(원)` × `사용량(g)` → `원가(원)` 실시간 계산, `+ 재료 추가`로 여러 재료
  - `메뉴 판매가(원)`, `포장/기타 비용(원)` → **총 원가 · 원가율(%) · 남는 금액** 실시간 표시
  - 원가율 색상: 30% 이하 초록 / 30~40% 골드 / 40% 초과 크림슨
  - `계산 결과 글로 올리기` → `원가율 계산` 카테고리 글쓰기 폼에 제목·본문 자동 입력(로그인 필요)
- **회원**: 회원가입 / 로그인 / 로그아웃
  - **자동 로그인 (24시간 유지)** 체크박스(기본 ON): ON이면 세션 토큰을 `expiresAt = 로그인 시각 + 24시간`과 함께 `localStorage`에 저장해 앱·브라우저를 닫았다 다시 열어도 24시간 동안 로그인이 유지되고, OFF면 `sessionStorage`에만 저장해 탭을 닫으면 자동 로그아웃됩니다. 만료 시각이 지나면 앱 초기 로드·보호 액션·탭 복귀 시 두 저장소를 즉시 비우고 자동 로그아웃 + `24시간이 지나 자동 로그아웃됐어요. 다시 로그인해 주세요.` 안내를 띄웁니다. 로그아웃·토큰 만료·추방 시에도 두 저장소에서 즉시 삭제합니다. 비밀번호·해시는 어느 저장소에도 저장하지 않습니다.
  - 로그인 폼(`method="post"` · `name="username"` · `autocomplete="username"` / `type="password"` · `name="password"` · `autocomplete="current-password"`)과 회원가입 폼(`autocomplete="new-password"`)으로 iOS Safari·Chrome·Face ID 비밀번호 자동완성/저장을 지원합니다.
- **글쓰기**: 로그인 후 카테고리·제목·본문 + **파일 첨부(선택, 1개)** — 이미지·문서
- **자료실**: 파일 업로드 전용 폼(파일 선택 · 제목 · 설명 · 카테고리)과 전용 탭
  - 이미지 미리보기 + **미리보기 / 다운로드** 버튼
  - 파일명 · 확장자 · 용량 표시
- **조회/검색**: 제목·본문·닉네임·파일명 검색, 카테고리 필터, 좋아요/댓글 수
- **좋아요**: 글마다 토글(브라우저별 1회), 하트 팝 애니메이션
- **댓글**: 로그인 후 작성, 작성자 본인/관리자만 삭제
- **삭제**: 글·댓글 작성자 본인 또는 관리자만 가능 (확인 다이얼로그 후 삭제)
  - 미리보기 모드: `localStorage`의 `author_id`와 세션 비교
  - Supabase 모드: 로그인 시 발급된 **세션 토큰**을 `delete_post_as` / `delete_comment_as` RPC에서 검증
- **파일 업로드**
  - 미리보기 모드: 파일을 Data URL로 `localStorage`에 저장 (최대 **2MB**, 용량 초과 시 안내)
  - Supabase 모드: Storage 버킷 **`boss-talk-files`** 에 업로드 후 `files` 테이블에 메타데이터 저장 (최대 **10MB**)
  - 허용 확장자: jpg · jpeg · png · gif · webp · pdf · doc · docx · xls · xlsx · ppt · pptx · hwp · hwpx · txt · csv · zip

---

## 5. 로그인 · 보안 안내 (중요)

- **관리자 계정**: 아이디 `dldydtjq159` (role = `admin`, 최고 관리자)
  - 비밀번호는 **평문으로 저장하지 않습니다.**
  - `config.js`의 `adminAccount`와 `schema.sql`의 `accounts` 시드에 **랜덤 솔트(32자리 hex) + SHA-256(salt + ':' + 비밀번호) 해시(64자리 hex)**만 들어 있습니다.
- **관리자 권한 관리**: 최고 관리자로 로그인하면 헤더·내 계정에 `회원 · 권한 관리` 버튼이 생깁니다.
  - 회원마다 `일반` / `VIP` / `관리자` 세그먼트를 눌러 바로 등급 변경(확인 토스트), 아직 가입 전 아이디는 `아이디로 관리자 사전 지정`으로 미리 지정할 수 있습니다. 최고 관리자는 본인 등급을 바꿀 수 없습니다.
  - Supabase 모드에서는 `list_accounts_as_admin` / `set_account_role_as_admin`(admin · vip · member 3단계) RPC로 서버 DB `accounts.role`에 실시간 반영됩니다. (미리보기 모드에서는 이 브라우저의 `localStorage` `bossTalk.adminGrants.v1` + 가입 계정 role에 저장)
  - **VIP 등급은 `boss-talk-tier-migration.sql`을 Supabase SQL Editor에서 한 번 실행해야 쓸 수 있습니다**(`accounts.role` 체크 제약에 `'vip'` 추가 + `get_my_role` RPC 생성, 여러 번 실행해도 안전). 실행 전에는 등급 변경 시 "서버 DB에 VIP 등급이 아직 없어요…" 안내가 뜹니다.
  - **회원 추방(삭제)**: 각 회원 행의 `추방` 버튼 → 확인 후 `delete_account_as_admin(p_token, p_user_id)` RPC 실행. `accounts` 행이 삭제되어 **세션 토큰도 즉시 무효(강제 로그아웃)** 되고 복구할 수 없습니다. 최고 관리자(`dldydtjq159`)와 본인 계정은 추방할 수 없으며, 작성한 글·댓글은 그대로 남습니다(`author_id` 는 외래키가 아님). 미리보기 모드도 동일하게 동작합니다.
  - **배민·쿠팡 정산 대시보드는 관리자 권한이 있는 계정에만 보입니다.** 비로그인·일반 회원에게는 잠금 카드가 표시됩니다.
  - 매출·정산 데이터는 공개 저장소에 저장하지 않습니다. Supabase `dashboard_snapshots` 테이블(RLS 켜고 직접 접근 정책 없음)에만 보관하며, 관리자 로그인 토큰을 검증하는 `get_dashboard_snapshot` RPC를 통과한 경우에만 메모리로 내려받아 렌더합니다. 로그아웃·일반 회원·권한 회수 시 메모리와 화면에서 즉시 지웁니다.
- **일반 회원**: 회원가입 시에도 같은 방식(랜덤 솔트 + SHA-256 해시)으로만 저장합니다.
  - 미리보기 모드: 가입 계정은 이 브라우저의 `localStorage`에만 저장됩니다.
  - Supabase 모드: `accounts` 테이블에 저장되며, `accounts`는 anon이 직접 조회할 수 없고 `SECURITY DEFINER` RPC로만 접근합니다.
- **회원가입 가입코드**: 회원가입 시 운영자가 전달한 **가입코드**를 입력해야 가입됩니다.
  - 가입코드 평문은 공개 저장소(`app.js`, `index.html`, `schema.sql`, `README.md`, 커밋 메시지) 어디에도 남기지 않습니다.
  - Supabase 모드: `public.signup_config`(RLS 켜고 정책 0개 → anon/authenticated 직접 조회 401)에 **랜덤 솔트 + SHA-256(솔트 + ':' + 코드) 해시**만 저장하고, `register_account` RPC 안에서만 비교합니다. 실제 해시는 관리자 전용 별도 SQL로 운영 DB에만 적재합니다.
  - 미리보기 모드: `config.js`의 `signupInvite` 해시로 브라우저에서 비교합니다(평문 없음).
  - 입력칸이 비면 `가입코드를 입력해 주세요`, 서버가 거부하면 `가입코드가 맞지 않아요. 다시 확인해 주세요.`를 표시합니다.

### ⚠️ 실운영 전 꼭 읽어주세요
- 이 페이지의 로그인은 서버가 없는 정적 사이트용 **클라이언트 측 해시 방식**입니다. 공개 저장소에 해시가 놓이면 **오프라인 무차별 대입/레인보우 테이블 공격**에 노출될 수 있고, Supabase 모드의 세션 토큰도 브라우저에 저장됩니다.
- **실제 운영 시에는 반드시 다음 중 하나를 적용하세요.**
  1. **Supabase Auth(이메일/비밀번호 로그인)** 로 전환하고 RLS를 `auth.uid()` 기준으로 강화
  2. 또는 최소한 관리자/회원 **비밀번호를 주기적으로 변경**하고 충분히 길고 복잡한 비밀번호를 사용

### 비밀번호(관리자) 바꾸는 방법
1. 브라우저 콘솔에서 새 비밀번호로 해시 생성:
   ```js
   await __BOSS_TALK__.makePasswordHash('새로운비밀번호')
   // → { salt: '...', passwordHash: '...' }
   ```
2. `config.js`의 `adminAccount.salt` / `adminAccount.passwordHash`에 붙여넣기
3. Supabase 모드라면 SQL Editor에서 계정 행도 함께 갱신:
   ```sql
   update public.accounts
   set salt = '새 salt', password_hash = '새 passwordHash'
   where user_id = 'dldydtjq159';
   ```
4. GitHub에 다시 커밋 → 배포 (이전 세션 토큰은 로그인 시 새로 발급됩니다.)

> 💡 평문 비밀번호를 코드·README·커밋 메시지·스크린샷 어디에도 남기지 마세요.

---

## 6. 참고 / 커스터마이징

- **예시 글**: 기본은 빈 게시판입니다(`app.js`의 `SEED_POSTS`는 빈 배열 `[]`, `schema.sql` 8번은 예시 글 삭제만 수행). 예시 글을 다시 넣으려면 두 곳에 데이터를 추가하면 됩니다.
  - 구버전 미리보기 저장값(`bossTalk.preview.v2`)은 첫 실행 때 예시 글(`author_id = 'seed'`)만 걷어내고 `bossTalk.preview.v3`로 옮겨집니다.
- **카테고리 추가**: 일반 게시판은 관리자 `게시판 관리` 모달에서 추가·삭제합니다(`public.boards` 테이블, 이름 1~12자). `schema.sql`의 `posts.category` 체크 제약도 1~12자면 모두 허용합니다. 새 색상 배지가 필요하면 `app.js`의 `CATEGORY_CLASS`와 `style.css`의 `.cat-...`에 추가하세요.
- **이전 카테고리 호환**: 예전 통합 `배민·쿠팡` 카테고리 글은 `app.js`의 `normalizeCategory()`가 `배민`으로 읽어들이고, `schema.sql`을 다시 실행하면 `update`로 `배민`으로 옮겨 보존합니다(지우지 않음, 빈 게시판이면 변경 없음).
- **디자인 색상**: `style.css` 최상단 `:root` 변수(`--bg`, `--surface`, `--line`, `--brand`, `--gold` 등)만 바꾸면 전체 테마가 바뀝니다.
- **데이터 초기화**: 미리보기 모드에서만 페이지 하단 `예시 데이터 초기화` 버튼이 보입니다. (글·댓글·파일만 초기화, 가입 계정·로그인은 유지)

---

## 7. 동작 확인 체크리스트

- [x] 기본 다크 블랙 테마 + 라이트 모드 전환
- [x] 대문 `김경영 요리연구소` (크림슨/골드 명함 스타일)
- [x] 모바일 360px ~ 데스크톱 1280px 반응형 (중앙 최대 720px 피드)
- [x] 로그인 / 회원가입 / 로그아웃, 관리자 로그인(해시 검증) — 평문 비밀번호 파일 없음
- [x] 회원가입 가입코드 필수 검증(서버 DB `signup_config` 랜덤 솔트 + SHA-256 해시, 평문 없음)
- [x] 모바일 최적화(iPhone 375·390px): 가로 넘침 0 · 입력칸 16px(iOS 자동 확대 방지) · 터치 타깃 확대 · safe-area 여백
- [x] 글쓰기(파일 첨부 선택), 댓글, 좋아요, 검색, 카테고리 필터, 삭제
- [x] `원가율 계산` 탭 · 실시간 원가율 계산기(다중 재료 · 원가율 색상 구간 · 결과 글로 올리기)
- [x] `배민` · `쿠팡` 전용 게시판 탭 분리 + 플랫폼 배지·안내 헤더(민트/청록 · 블루/스카이), 민감 금액 안내
- [x] `배민` · `쿠팡` 빈 게시판 문구(`아직 배민 게시판 글이 없어요` / `아직 쿠팡 게시판 글이 없어요`)
- [x] 빈 게시판 시작(예시 글 0개, 빈 안내 문구)
- [x] 자료실 전용 탭 + 파일 업로드 폼 + 이미지 미리보기 / 다운로드 / 용량·확장자 표시
- [x] 미리보기 모드(localStorage 2MB 제한 안내) / Supabase 모드(Storage `boss-talk-files`) 연동
- [x] Supabase 실서버 연결(`config.js`에 Project URL + publishable key)
- [x] 매출·정산 대시보드 데이터 공개 저장소 제거 → 관리자 토큰 RPC(`get_dashboard_snapshot`)로만 로드·메모리 렌더
- [x] 관리자 권한 관리 Supabase DB 실시간 반영(`list_accounts_as_admin` / `set_account_role_as_admin`)
- [x] 관리자 회원 추방·삭제(`delete_account_as_admin` — 강제 로그아웃, 최고 관리자·본인 삭제 불가, 확인 모달)
- [x] 관리자 게시판 추가·삭제·순서 변경(`boards` + `add_board_as_admin` / `delete_board_as_admin` / `reorder_boards_as_admin`, 고정 탭 삭제 불가, 추가·삭제·↑↓ 순서 즉시 칩·글쓰기 카테고리 반영)
- [x] `레시피` 게시판 — 재료/소스 그램수 입력 행 · 배수(×0.5~×5) 환산 · 다크 재료표 · 레시피 전용 검색 · 작성자/관리자 수정(`update_post_as` RPC)
- [x] `매장 ON·OFF` 탭(관리자 전용) — 매장별 ON/OFF · 전체 24시간 임시중지 · 전체 오픈/마감 · 휴무 메모 · 적용 대기 배지 · 요청 문구 복사(`store_controls` + `get_store_controls_as_admin` / `save_store_controls_as_admin`, 없으면 localStorage 폴백)
- [x] 회원 등급제(v2.9.0) — 비회원 메뉴 전체 숨김 · 일반 `자료실`만 · VIP `원가율 계산·식자재·레시피·자료실` · 관리자 전체. `회원·권한 관리`에서 등급 세그먼트로 즉시 변경(DB `accounts.role` = `member`|`vip`|`admin`, `get_my_role` 로 새로고침 반영)
- [x] 메인 화면 좌 배민 / 우 쿠팡 최근 7일 판매 막대 그래프 + 최근 판매일 금액·건수 + 전일 대비 `+/-` 금액·% 배지 + 기준 시각·새로고침(관리자 전용, 60초 자동 갱신, 휴무일 제외 비교)
- [x] 원가율 계산기 간단 모드 — 판매가(큰 입력·금액 칩) → 재료 원가(행마다 `= X원`) → `총 원가/원가율/남는 금액` 요약 카드(신호등 색), 포장비·플랫폼 수수료는 접이식 상세로
- [x] 대문 제목·상단 로고 클릭 → 현재 등급의 메인 화면으로 이동
- [x] 메모장(v2.10.0) — 헤더 말풍선 아이콘 → 계정별 메모 작성·수정·삭제, 최고 관리자 전체 열람·작성자 배지·`전체 | 내 메모` 필터(`public.memos` + `list/create/update/delete_memo_as` RPC)
- [x] 역북동 경쟁 매장 순위 팝업(v2.10.0) — 관리자 자동 표시 · 4업종 탭 · `24시간 동안 보지 않기` · `다시 보기` 버튼
- [x] 모바일 화면으로 보기 ↔ PC 화면으로 보기(v2.10.0) — 430px 중앙 프레임, `localStorage` 유지
- [x] `매장 ON·OFF` 메뉴·옵션 품절 안내에 `배민 4곳 + 쿠팡이츠 승인 3곳 동시 반영` 표기
- [x] PC(시안 B)·모바일(시안 A) 레이아웃(v2.14.0) — 접이식 좌측 사이드바(252↔68px·localStorage 유지) · 본문 상단 바·테이블 행 리스트 · 모바일 5개 그룹 한 줄 탭·그룹 바텀 시트·1열 카드 · 등급별 그룹 자동 숨김 · 공지 `[공지] ` 접두어 상단 고정(스키마 무변경) · `?v=2.14.0`·`sw.js` `boss-talk-v2.14.0`
- [x] v2.14.1 — 모바일 홈 버튼 확대(42/40/38px·집 아이콘) · PC 사이드바 그룹 클릭 묶음 필터(사이드바·본문·필터 칩·바로가기 카드) · 모바일 푸터 `PC 화면으로 보기 ↔ 모바일 화면으로 보기`(force-pc-view + viewport 1280 · localStorage 유지) · 새 글 쓰기 모달 카테고리별 전용 UI(레시피 입력 행·원가율 간단 계산·식자재 팁/placeholder) · `?v=2.14.1`·`boss-talk-v2.14.1`
- [x] v2.33.8 — 🍽️ 음식사진 마커 숨김 · 🤖 AI 칼로리 카드: `parseFoodMeta`(`extractFoodAi`·`extractFoodTime`·`stripFoodMarkers`) · `stripBodyMarkers` 로 목록·검색·상세·커뮤니티 연동 목록/상세·수정칸·수정 이력 마커 0건 · `.food-time-badge` 골드 배지(`📷/🕒 YYYY.MM.DD HH:mm 촬영/올림`) · `.food-ai-card`(`1,450 kcal`·범위·탄/단/지·분량·목표 적합도·하루 권장 %·조언·신뢰도·`AI 추정 참고치입니다.`) · `.food-kcal-chip` 짧은 배지 · 수정 저장 시 `appendFoodMarkers` 재부착 · `?v=2.33.8`·`boss-talk-v2.33.8` · DB 변경 없음
- [x] v2.33.7 — 📥 사진 1장 저장 · 전체 저장(일괄): 라이트박스 하단 `#lightboxSave`(`📥 저장` · `.lightbox-save`) → 현재 사진 원본 저장 · 버튼 `✅ 저장됨` 1.5초 · `renderLightbox` `data-file-name`/`aria-label`/`title` 갱신 · 글 상세 `buildDetailImages` = `.detail-images-box` + `.detail-save-bar` — 1장 `📥 사진 저장` / 2장 이상 `📥 전체 저장 (N장)`(`#detailSaveImages` · `data-save-count`) · `saveDetailImages` 250ms 순차 저장 · 진행 토스트 `📥 사진 저장 중 (1/N)` · 완료 `✅ 사진 N장 저장 완료` · 중복 클릭 차단(`state.imageSaving` · `disabled`) · `imageSaveName` = `{제목 또는 photo}-{번호}.jpg` · `imageDataUrlToBlob` → objectURL + `<a download>` · DB 변경 없음 · `?v=2.33.7`·`boss-talk-v2.33.7`
- [x] v2.33.6 — 💬 새 커뮤니티 바로가기 · 목록 사진 화질 개선 · 모바일 자동 새로고침 잘림 수정: PC 사이드바 `#sbCommLink`(QR 메뉴판 바로 위) · 모바일 `.mode-actions` `#commMenuLink`(`.qr-menu-pill` · QR 메뉴판 옆) → `https://dldydtjq159-eng.github.io/kky-community/` (`target="_blank"` · `rel="noopener noreferrer"` · 말풍선 SVG) · 모바일 4알약 대응 430px 축소·버전칩 숨김 / 389px 이하 2×2 그리드 · 단일/큰 카드 사진 `imageFullOf()`(`dataUrl || thumb`) · `#feedSort` 줄바꿈으로 자동 새로고침 칩 안 잘림 · 버전·캐시 2.33.6 · DB 변경 없음
- [x] v2.33.5 — 👑 닉네임만 표시(아이디 숨김) · 등급별 움직이는 알약 마크(왕관은 사장님 본인 전용): `authorDisplayName`(빈 닉네임 → `회원`) · `gradeKindOfRole`/`authorRoleMap`/`authorGrade`/`gradeBadgeEl`/`authorGradeBadge` · `.grade-badge` 5종(`owner` 👑 관리자 = `dldydtjq159` 전용 `owner-crown-badge` + `ownerCrownShine`/`ownerCrownFloat` 2.8s · `vip` VIP(다른 admin 포함) · `member` 일반 · `staff` 직원 · `alba` 알바 — 왕관 없이 등급 색 움직이는 글씨 알약) · PC 행·모바일 카드(슬림 포함)·레시피 카드·글 상세·댓글·대댓글·커뮤니티 연동 목록 · 글쓰기/수정/자료실 작성자 표시 `닉네임(아이디)` → `닉네임` · `prefers-reduced-motion: reduce` 정지 · PC 작성자 칸 136px · DB 변경 없음
- [x] v2.33.4 — 🧹 자유·갤러리 게시판 화면 숨김 · 🔗 관리자 전용 커뮤니티 연동(`<!--OPS_SYNC:1-->` 마커 글 모아보기 · `canAccessCategory`/`canViewPost` admin 전용 · 연동 배지·마커 제거): `HIDDEN_BOARDS_IN_OPS`·`isHiddenBoardInOps`(이름/`board_type==='image'`) · `canAccessCategory`·`canViewPost` 차단 → 사이드바·모바일 그룹·필터 칩·글쓰기/자료실 선택지·`전체` 목록·검색·새 글·안 읽은 배지 제외 · `defaultWriteCategory` 폴백 · DB 행 무수정(레시피·식자재·자료실 유지) · `PATCH_NOTES` v2.33.4 · `?v=2.33.4`·`boss-talk-v2.33.4`
- [x] v2.33.3 — ✨ 업데이트 내역 버튼 · 쉬운 패치노트: `#updateBtnPc`(PC `.bt-topbar-actions` · `.updates-btn`) · `#updateBtnMobile`(모바일 `.mode-actions` · `.updates-pill`) → `openPatchNotes()` · `#sbVer`/`#footerVersion` → `📋 변경 내역 보기 · v2.33.3` 버튼 스타일 · `#patchNotesHint`(`최신 업데이트부터 보여 드려요 · 누르거나 바깥을 탭하면 닫혀요`) · `PATCH_NOTES` v2.33.3(`latest:true`) 추가 + 전 버전 쉬운 말로 재작성 · DB 변경 없음 · `?v=2.33.3`·`boss-talk-v2.33.3`
- [x] v2.33.2 — ⏳ 품절 7일 안내 · 🔥 지금 품절 한눈에 보기: `.sc-so-hint`·요청 문구 `기본 품절 기간 7일(1주일)` 안내(`SO_PERIOD_NOTE`) · `#scSoNowBar`(품절 1개 이상일 때만 · 현재 매장 필터 기준 칩 · 칩 클릭 `performSoldOutJump` 이동 · `#scSoNowGo` `품절만 보기 →` → `showSoldOutOnly` 모드 전환+목록 맨 위 · 5개 초과 `#scSoNowFold` `외 N건 더보기`) · 품절 토글 직후 토스트 액션 `품절만 보기 →`(`toast(message, variant, action)` · `.toast-action`) + `.is-flash` 강조 · `품절만` 섹션 헤더 `기본 7일` · DB 변경 없음 · `?v=2.33.2`·`boss-talk-v2.33.2`
- [x] v2.33.1 — 🗂️ 품절 메뉴·옵션 모아보기: `메뉴 | 옵션 | 품절만 N` 3단 모드 탭(`#scSoModeSoldOut`·`#scSoModeSoldOutNum`) · `state.soUi.mode='soldout'` → `collectFilteredSoldOut`(매장 필터·검색어 적용) · `renderSoldOutOnlyList`(`🍽️ 품절 메뉴 (N)`·`🧩 품절 옵션 (N)` 두 섹션 · `.sc-so-tag` 매장·옵션그룹 태그 · 행 토글 → `soldOutOnlyToggle` 즉시 목록 제거+카운트 갱신) · 빈 상태(`지금 품절된 메뉴·옵션이 없어요.` / `선택한 조건에 맞는 품절 항목이 없어요.` + `필터 초기화` `data-sc-so-reset`) · `soldOutAllOn` soldout 모드에서 품절 메뉴+옵션 모두 판매중 · `performSoldOutJump` soldout 모드 유지 이동 · `🔎/📢` 이동·`🔄 새로고침` 호환 · DB 변경 없음 · `?v=2.33.1`·`boss-talk-v2.33.1`
- [x] v2.33.0 — 🔎 품절 칩 이동 · 🔄 새로고침으로 반영 확인: `sc-sum-btn` 버튼 칩(`data-sc-so-jump=menus|options|pending`) → `performSoldOutJump`(모드 전환 · 필터/검색 자동 해제 · 옵션 그룹 펼침 · `scrollIntoView({block:'center'})` · `.is-jump-target` 1.9초 강조 · 같은 칩 재클릭 순환 · 0건 토스트) · `#scSoldOutDigest .sc-digest-item[data-digest-key]` 클릭 이동 · `#scSoRefresh` → `flushBeforeSoRefresh`(디바운스 flush · 실패 시 중단) → `get_store_controls_as_admin` 재조회 → `#scSoRefreshStatus`(`done|pending|latest|error`) + 토스트(`✅ 방금 바뀐 N건이 실제로 반영됐어요!` · `⏳ 아직 반영 대기 N건 — 5분 자동 반영 후 다시 눌러 확인해 주세요` · `최신 상태예요 — 적용 대기 없음`) · `🔄 불러오는 중…` disabled · DB 변경 없음 · `?v=2.33.0`·`boss-talk-v2.33.0`
- [x] v2.32.1 — 🏦 급여명세서 계좌 표시 · 📤 이미지로 공유: `#payslipBank`(은행·전체 계좌번호·예금주 · 미등록 `계좌 미등록` · `data-ps-bank`·`data-ps-bank-number`) · 관리자 `state.adminBankInfo` / 본인 `get_my_bank_info_as`→`state.myBankInfo` · `#payslipShareBtn` → `buildPayslipImageCanvas`(1080px PNG · `shareRoundRectPath`·`canvasToPngBlob` 재사용) → `navigator.share({files})` / PNG 다운로드 fallback · 토스트 `📤`/`💾` · `v2.32.1`·`boss-talk-v2.32.1`
- [x] v2.32.0 — 🏦 급여 계좌 복사 · 💰 입금할 금액 · 🛡️ 4대보험 공제: `#adminPaySummarySection` 10칸(`회원|오늘|출근|퇴근|출근 일수|근무시간|예상 급여|가불|입금할 금액|급여 계좌`) · 급여 계좌 마스킹(`국민 ****-**-**6789`) · `📋 계좌`/`📋 계좌+금액`/`📋 금액` 복사(`data-ap-sum-copy` · 행 클릭과 분리) · `계좌 없음` · `입금할 금액` 라벨+⚠️ · 합계 행 `계좌 N/M명` · `accounts.insurance_4` · `set_account_payroll_as_admin` 6인자(p_insurance_4 기본 false · 4대보험 우선) · `calcAttInsurance4`(국민연금 5.0% · 건강보험 3.595% · 장기요양 건강보험료×13.9% · 고용보험 0.9%) · `calcAttPayrollOne` `withholdingKind/taxWithholding/insurance4/insuranceTotal` · 4대보험 체크박스(`data-payroll-ins`) 3.3%와 상호 배타 · 명세서·CSV·프로필·달력 반영 · PC `min-width:820px`·모바일 `760px` · `?v=2.32.0`·`boss-talk-v2.32.0`
- [x] v2.31.1 — ⏰ 관리자 요약 표에 오늘 출근·퇴근 시간: `computeAdminPaySummary` `todayState/todayClockIn/todayClockOut`(오늘 기록 기준 KST `HH:MM` · 근무 중 `근무 중` · 출근 전·기록 없음 `—`) · `buildAdminPaySummaryRow` 출근·퇴근 칸+`data-ap-sum-clock-*` · 헤더 9칸(`회원|오늘|출근|퇴근|출근 일수|근무시간|예상 급여|가불|실수령 예상`) · 합계 행 유지 · `.ap-sum-clock`·`.ap-sum-working` · PC `min-width:740px`·모바일 `640px` · DB 변경 없음 · `?v=2.31.1`·`boss-talk-v2.31.1`
- [x] v2.31.0 — ⏱️ 출퇴근 확인 팝업 · 💰 출퇴근·일당 한눈에: `#attConfirmOverlay`(지금 시각 `오전/오후 h:mm` · `출근하시겠어요?`/`퇴근하시겠어요?` · 메모 · `취소`/`출근 확인`·`퇴근 확인` · 확인 전 미호출 · 취소·Esc·바깥 클릭 미호출 · `busy` 중복 차단) · `requestAttendanceToggle`/`confirmAttendanceToggle`/`closeAttConfirm` · 홈·프로필 `data-att-toggle` 동일 로직 · `#adminPaySummarySection`(회원별 오늘 상태·등급 배지·출근 일수·총 근무시간·예상 급여(시급·주휴·공제)·가불·실수령 · 전체 합계 행 · 월 이동 · 행 클릭 → 회원별 달력 · `paySummary` pref) · `computeAdminPaySummary`/`renderAdminPaySummary`/`loadAdminPaySummary` · DB 변경 없음 · `?v=2.31.0`·`boss-talk-v2.31.0`
- [x] v2.30.0 — 🔐 자료실 권한 · 🧑‍🍳 알바·직원 등급 · ✏️ 회원 닉네임 변경: `boss-talk-v2300-tab-roles-migration.sql`(`tab_roles` RLS 잠금 · `get_tab_roles_as`/`save_tab_role_as_admin` · `admin_set_account_nickname_as_admin` · `get_my_profile_as` · `bt_role_rank` guest0<alba1<staff2<member3<vip4<admin5 · `bt_board_*` boards→tab_roles→기본값 · `bt_post_readable` 읽기 OR 쓰기) · `loadTabRoles`/`boardTabRoleList`(📁 자료실 고정 탭 읽기·쓰기·댓글 등급 저장) · `canAccessCategory` 읽기 OR 쓰기 · `defaultCategoryForRole` 빈 탭 → 리뷰 자동 답글 · `ROLE_SEG_LIST`(알바·직원·일반·VIP·관리자) · `admin-nick-form` ✏️ 닉네임 변경(확인 다이얼로그 · 글·댓글 함께) · `get_my_profile_as` 새로고침 반영 · `?v=2.30.0`·`boss-talk-v2.30.0`
- [x] v2.29.0 — 🏦 급여 계좌 · 💸 가불/선지급 · 📅 공휴일 · 📋 패치노트: `boss-talk-v2290-account-advances-migration.sql`(`account_bank_info` RLS 잠금 · `payroll_advances` · `get/set/delete_account_bank_info_as_admin` · `list/add/delete_payroll_advances_as_admin` · `list_my_payroll_advances_as`) · `buildRoleBankSection`(마스킹 `****-**-**6789` · 👁️ 보기/📋 복사/저장/삭제) · `buildRoleAdvanceSection`(월 합계 배지 · 추가/삭제) · `calcAttPayrollOne` 가불 차감·`실수령 = 지급 − 공제 − 가불`(음수 표시) · 명세서 `선지급·가불 차감`+`선지급·가불 내역` · CSV 월 합계 요약 · `KR_HOLIDAYS`/`getKrHoliday`(2026~2028 · 매출·출퇴근·예약 달력 빨간날) · `PATCH_NOTES` `#patchNotesOverlay` · `?v=2.29.0`·`boss-talk-v2.29.0`
- [x] v2.28.1 — 💰 달력 날짜 칸 일당 · 날짜 상세 당일 총 일당: `.att-cal-pay`(전체 달력 = 시급 설정 인원 당일 기본급 합계 · 프로필/회원별 = 본인 당일 급여) · `.att-cal-pay-short`(모바일 390/320px `6.5만`/`5천` 축약 · `title` 정확 금액) · `.att-cal-total-pay`(`당일 총 일당 ○○,○○○원` · 주휴 적용 시 `(주휴 별도)`) · `fmtAttPayShort`/`attCalDayPay` · DB 변경 없음 · `?v=2.28.1`·`boss-talk-v2.28.1`
- [x] v2.28.0 — 💰 출퇴근 수정·시급·주휴수당·급여명세서·CSV · 📅 달력 접기/펼치기: `boss-talk-v2280-payroll-migration.sql`(`accounts.hourly_wage`/`weekly_holiday_pay`/`tax_withhold` · `attendance.edit_reason`/`updated_at`/`updated_by` · `set_account_payroll_as_admin`/`update_attendance_as_admin`/`create_attendance_as_admin`/`delete_attendance_as_admin`) · `calcAttPayrollOne`/`calcAttPayrollByAccount`(기본급·주휴 `min(주간,40)/40×8h`·3.3% 공제·실수령) · 날짜 상세 사람별 출퇴근·`N시간 N분 (총 M분)`·`수정됨`·당일 급여 · 관리자 `✏️ 수정`/`🗑️ 삭제`/`＋ 이 날 기록 추가` · 회원 행 `💰 시급·급여` 박스 · 전체 달력 `총 N명 · M건`+`📥 CSV 다운로드`(UTF-8 BOM) · `📄 급여명세서` A4 `@media print` · 프로필 `#profileAttPay`/`#profilePayslipBtn` · 달력 접기/펼치기 `bossTalk.attCalOpen.v1` · `?v=2.28.0`·`boss-talk-v2.28.0`
- [x] v2.27.0 — 📅 출퇴근 달력 보기: `.att-cal` 공용 컴포넌트(`<`·`YYYY년 M월`·`>`·`오늘` · 월간 요약 · 요일 헤더 · 상태 점/배지 `근무중`·`6.5h` · 오늘·선택 강조 · 날짜 클릭 상세 · `이 날 출퇴근 기록이 없어요`) · 프로필 `#profileAttCalendar` 기본 표시 · 홈 `#homeAttCalToggle`→`#homeAttCalendar` · 관리자 `#adminAllAttSection`(`N명` 배지·전체 회원 상세) · 회원별 달력 패널 + 최근 기록 요약 · `list_my_attendance_as`/`list_attendance_as` KST 월초~월말 · DB 변경 없음 · `?v=2.27.0`·`boss-talk-v2.27.0`
- [x] v2.26.0 — ⏰ 예약 마감·오픈: `store_schedules`(RLS 잠금) · `list_store_schedules_as`/`create_store_schedule_as`/`cancel_store_schedule_as`/`complete_store_schedule_as`/`get_due_store_schedules`(`{count, ids, rows}` · anon 실행 허용 · due 20건) · `#scSchedSection`(접이식 · 기본 펼침 · 대상/동작/시각/메모 · `＋ 예약 추가` · 취소 · 배지 `[예정]/[완료]/[실패]/[취소]` · 결과 한 줄 · `예약된 마감·오픈이 없어요`) · `#homeSchedBanner`(`⏰ 다음 예약: 1/1 10:00 · 전체 8곳 오픈`) · `bossTalk.storeSchedules.v1` 로컬 폴백 · `?v=2.26.0`·`boss-talk-v2.26.0`
- [x] v2.25.0 — 🔄 최신 글 자동 새로고침 · 📌 안 읽은 새 글 배지 · 🌙 방해금지 시간 · 🔍 최근 검색어: `#newPostsBanner`·`#newPostsRefreshBtn`(`checkNewPosts`·`applyNewPostsRefresh` · 60초 · `bossTalk.autoRefresh.v1` · 백그라운드/상세/글쓰기 중 보류 · 스크롤 유지) · `.unread-badge`(`bossTalk.boardSeen.v1` · `__baseline` · 사이드바·상단 칩·모바일 그룹 탭·바텀 시트 · `selectCategory`/`openDetail` 시 0) · `#quietHoursBox`(`quietHoursEnabled`/`quietStart`/`quietEnd` · `bossTalk.quietHours.v1` · `BT_QUIET_HOURS` → sw.js Cache `bt-prefs-quiet-v1` · `isQuietHour` KST 23:00~08:00) · `#recentSearchPanel`(`bossTalk.recentSearch.v1` 최대 8개 · ✕/전체 삭제 · Enter 저장 · 칩 즉시 검색) · DB 변경 없음 · `?v=2.25.0`·`boss-talk-v2.25.0`
- [x] v2.24.0 — ⏱️ 알바 출퇴근 체크 · 🛡️ 로그인 기기 목록·강제 로그아웃 · 🎟️ 가입코드 일회용·만료 설정 · 👤 회원별 닉네임·메모 · 📣 전체 공지 팝업: `attendance` + `attendance_toggle_as`/`list_my_attendance_as`/`list_attendance_as`(홈·프로필 ⏱️ 출근/퇴근 토글 · 이번 달 근무일수·누적 시간 · 관리자 회원별 기록) · `account_sessions.user_agent` + `list_my_sessions_as`/`revoke_session_as`/`revoke_other_sessions_as` + 관리자 `list/revoke/revoke_all_account_sessions_as_admin`(현재 세션 보호 · md5 session_id) · `signup_codes` + `list/create/delete_signup_code_as_admin` + `register_account` 일회용·만료 검증(`invite_code_used`/`invite_code_expired` · 기존 코드 하위 호환) · `accounts.admin_note/admin_alias` + `set_account_admin_note_as` · `site_notices` + `get_active_notice_as`/`list_site_notices_as_admin`/`set_site_notice_as`/`delete_site_notice_as_admin` + `bossTalk.noticeAck.v1.{userId}` 팝업 · 📷 아이폰 HEIC 파일 입력 `accept`(`image/*,application/pdf,.heic,.heif,…` ×3) + HEIC 사진 JPEG 자동 압축(`isImageLikeFile`/`isHeicLikeFile`/`dataUrlToFileObject`) · `?v=2.24.0`·`boss-talk-v2.24.0`·`schema.sql`·`boss-talk-supabase-setup.sql`
- [x] v2.23.0 — ⚡ 자주 쓰는 휴무 프리셋 · ⏰ 브레이크타임 원터치 토글 · 📢 품절 메뉴 한눈 모음 · ⏳ 품절 자동 해제 시각 · 🏦 입금 완료 체크·메모: `#scHolidayPresets`·`#homeStorePresets`(1시간/3시간/오늘 마감~내일 10:00/지금 바로 오픈 · 대상 선택 · `applyHolidayPreset` → `save_store_controls_as_admin` force · 실패 시 롤백 없음) · `breakTimes`/`appliedBreakTimes`(배민 4곳 · 기본 18:00~21:00 · `appliedBreakTimes` 없으면 무시) · `#scSoldOutDigest`(품절 메뉴·옵션 모음 · 빈 문구 `지금 품절된 메뉴가 없어요`) · `soldOutUntil[shopId][메뉴명]`(HH:MM 자동 해제·남은 시간·`기한 지남` 강조 · 자동 삭제 없음) · `bossTalk.depositChecks.v1`(입금 확인 체크+메모 · 확인 완료 배지 · 흐리게 · 스냅샷 갱신 유지) · `?v=2.23.0`·`boss-talk-v2.23.0`
- [x] v2.22.0 — 😊 글 이모지 리액션 · 📎 댓글 사진 · 🔒 비밀 댓글 · ✏️ 댓글 수정 · 📝 긴 글 접기 · 🏠 홈 꾸미기: `post_reactions`(👏🔥😂👍 · RLS · `toggle_post_reaction_as`) · `comments.images`(최대 3장 · 압축 · 인라인 썸네일→라이트박스) · `comments.is_private`(RLS+`list_comments_as` 마스킹 '🔒 비밀 댓글이에요' · 작성자·원글 작성자·관리자만) · `comments.updated_at`+`update_comment_as`+인라인 수정폼+(수정됨) · `create_comment_as` p_images/p_is_private(3·4인자 호환) · 목록 카드/PC 행 긴 글 더보기·접기 · 홈 카드 순서/숨기기(`bossTalk.homeLayout.v1` · `#homeLayoutBar` · 최신 글 숨김 불가 · 초기화) · `?v=2.22.0`·`boss-talk-v2.22.0`
- [x] v2.21.0 — 💰 매출 예상 입금액(배민 54% · 쿠팡 56%) + 🏪 홈 매장 상태 바로 영업 ON/OFF 토글: `dashboard.js` `estRateOf`/`estDeposit`(최근 14일 `recentPaid.total ÷ recentPaid.orderTotal` · 0.2~0.9 클램프 · 기본 배민 0.538·쿠팡 0.558 · 100원 반올림) · 홈 판매 카드·접힌 한 줄 요약(각 예상 약 + 예상 입금 합계 약) · 배민/쿠팡 탭 `예상 입금 약 ○○원 (입금률 ○%)` · 통합 요약 카드·그래프 합계·날짜별 상세 내역 · 매출 달력 이 달 합계·날짜 칸 클릭 상세(예상 ~○○원, 0원인 날 예상 입금 0원) · 안내 문구 · 홈 `지금 매장 상태` 8곳 타일 관리자 전용 ON/OFF 토글(`setStoreOpenFromHome` → `save_store_controls_as_admin` · 켜면 즉시 영업/끄면 `closingWindow` 마감 기간+force · 성공 `저장됨 · 5분 내 자동 반영`·실패 롤백) · `?v=2.21.0`·`boss-talk-v2.21.0`
- [x] v2.20.0 — 🔒 비밀글 · 🗂️ 수정 이력 · 👍 댓글 좋아요 · 💬 대댓글 + 이미지 칸 조건 · 하위 메뉴 접기: 이미지 개수 칸은 이미지 갤러리 유형일 때만(`syncBoardAddMaxImagesVisibility`·`syncSettingsMaxField`, 값 유지) · PC 사이드바/게시판 관리 하위 메뉴 접기·펴기(`bossTalk.sbSubCollapsed.v1`, 선택된 하위 있으면 펼침) · `posts.is_private` RLS(작성자·관리자만)+🔒 배지+글쓰기/레시피 체크박스 · `post_edits`+`list_post_edits_as`+`🗂️ 수정 이력 N` 패널 · `comment_likes`+`toggle_comment_like_as` 👍 토글 · `comments.parent_id`/`deleted_at` 대댓글(답글의 답글은 부모에 · 삭제 표시) + 알림 `↳ 답글`·푸시 `reply` · 공유는 `navigator.share({files:[file]})` 이미지만 · `?v=2.20.0`·`boss-talk-v2.20.0`
- [x] v2.19.0 — 🖼️ 이미지로 공유 + 🗓️ 매출 달력: 상세 `🖼️ 이미지로 공유`(canvas 1080px 카드 PNG: 사이트명·게시판 배지·제목·작성자·날짜·본문 앞부분·첫 사진·글 주소 · `navigator.share({files})` · 미지원 시 링크 복사 폴백) · `매출·정산` 통합 대시보드 안 관리자 `🗓️ 매출 달력`(`sales_daily` 테이블 + `get_sales_calendar_as` RPC · 월 이동 ◀▶·오늘·이 달 합계·날짜별 합계 축약·배민/쿠팡 비중 막대·칸 클릭 `배민 N건 ○○원 · 쿠팡 N건 ○○원` 요약·오늘 표시·기록 없는 날 비움 · 2026-12-23~31 시드) · `?v=2.19.0`·`boss-talk-v2.19.0`
- [x] v2.18.0 — 📱 휴대폰 웹 푸시 + 회원가입 휴대폰 번호(선택): 회원가입 `휴대폰 번호 (선택 · 알림용)`(`accounts.phone` · `register_account` 7인자 · 프로필 본인 표시 · 회원 관리 목록 표시) · 프로필 `📱 휴대폰 알림`(권한 요청 → `pushManager.subscribe` VAPID → `push_subscriptions` 저장 · 새 댓글/@멘션 토글 · 끄기 · 아이폰 홈 화면 안내) · `sw.js` push/notificationclick · 워커 `POST /api/push/notify`(x-bt-token + 공유 시크릿 · `push_targets_for_comment` · pywebpush · 만료 구독 정리) · 댓글 등록 직후 발송 요청(실패해도 등록 무관) · `?v=2.18.0`·`boss-talk-v2.18.0`
- [x] v2.17.0 — 편의 기능 11종: 📝 글 임시저장(게시판별 · 0.8초 디바운스 · 이어쓰기/새로쓰기 · 등록·취소 시 삭제) · 🔥 조회수(`posts.view_count` + `increment_post_view` RPC · 세션당 1회 · 목록/상세 표시) · 📅 다음 입금 D-day 배지(홈 + 배민·쿠팡·통합 대시보드) · 🔤 글자 크기 90/100/115/130%(`Aa` 패널 · localStorage) · 📤 공유(Web Share API + 링크 복사 폴백) · 🏪 홈 매장 상태 카드(8곳 · 영업중/브레이크/마감 · 마지막 저장) · 🧮 레시피 단가·판매가 원가율 자동 계산(배수 연동 · 하위 호환) · 💬 댓글 @멘션 강조 + 멘션 알림 · 👤 작성자 글 모아보기 필터 · 🖼️ 대표사진·사진 순서 바꾸기 · 🎨 포인트 색상 6색 테마 · `?v=2.17.0`·`boss-talk-v2.17.0`
- [x] v2.16.1 — `매장 ON·OFF` `전체 마감` 자동 저장 버그 수정(마감 기간 지금~다음 10:00 `closingWindow()` + `updatedAt` 갱신 + `scheduleAutosave({force:true})` 로 `isDirty()` false여도 `save_store_controls_as_admin` RPC 호출 · `전체 오픈`은 마감 기간 비움 · 저장 예약 없을 때 `자동으로 저장돼요` 거짓 토스트 제거 · `#scAutoBar` `자동 저장 중…`→`저장됨 · 5분 내 자동 반영`→`자동 저장 실패 · 다시 시도` + force 실패 재시도) · DB 변경 없음 · `?v=2.16.1`·`boss-talk-v2.16.1`
- [x] v2.16.0 — 목록 정렬(`최신순`·`좋아요순`·`댓글 많은순`, 공지 상단 고정 유지) + `내 글만` 토글 + 상세 `🔗 링크 복사`(`#post/{id}`·토스트) · 이미지 `thumb`(480px JPEG) 목록 분리/상세 `dataUrl` 유지·업로드 자동 생성·전체 용량 자동 재압축 · 🔔 내 글 새 댓글 배지/패널/모두 읽음/본인 댓글 제외(`bossTalk.seenComments.v1.{userId}`) · 새 버전 업데이트 배너(`no-store` 버전 확인 + SW `controllerchange`/`SKIP_WAITING` + 캐시 삭제 후 새로고침) · `bt_clean_images` 선택 `thumb` 보존(테이블 변경 없음) · **컴팩트 최신 글 목록**(모바일 62~65px·PC 행 42px, 사진 글은 기존 큰 미리보기 유지) · **`배민 · 쿠팡 최근 7일 판매` 접기/펼치기**(`bossTalk.mainSalesCollapsed.v1`·접힘 한 줄 요약) · `?v=2.16.0`·`boss-talk-v2.16.0`
- [x] v2.15.2 — 상세에서 같은/다른 메뉴(PC 사이드바·그룹·모바일 그룹 시트·카테고리 칩·빵부스러기·홈/전체) 클릭 시 목록 복귀 + 상단 스크롤 · 빵부스러기 그룹·게시판 이름 버튼화 · 최신 글 인라인 `📌 공지` 체크박스(최고 관리자 본인 글 전용 · `update_post_as` `[공지] ` 접두어 토글 · 상세 열림 방지 `stopPropagation` · 중복 클릭 방지 · 성공/실패 토스트 · DB 변경 없음) · `?v=2.15.2`·`boss-talk-v2.15.2`
- [x] v2.15.0 — 게시판 상세 설정(유형 8종·최대 이미지 1~20장·파일 첨부·읽기/쓰기/댓글 등급 · ⚙ 설정 인라인 편집 · 유형 배지·권한 요약) · 이미지 다중 업로드(자동 리사이즈·JPEG 압축)와 목록 미리보기(모바일 카드·PC 갤러리 그리드·`+N`·PC 행 썸네일)·라이트박스 · 개별 글 읽기/댓글 등급·배지·댓글 잠금 · 링크 게시판·`바로가기 ↗`(http/https 만) · 채팅 게시판 한줄 입력 · 메인 히어로 문구 수정(관리자 전용·`site_settings`) · 목록 보기 복귀 스크롤+하이라이트 · RLS `x-bt-token` 등급 차단과 `create_post_as`/`create_comment_as`/`update_board_as_admin`/`get_site_settings` RPC · `?v=2.15.0`·`boss-talk-v2.15.0`
- [x] v2.14.8 — 모바일 유틸 바 정리(1줄째 `● 연결됨`/`● 미리보기` 은은한 상태 표시 + `QR 메뉴판`·`폰으로 바로가기` 좌우 끝 정렬 · 2줄째 `회원 관리`·`게시판 관리`·`휴지통` 전체 폭 3등분 균등 그리드(동일 너비·36px·gap 7px) · 휴지통 개수 배지 모서리 표시 · 차분한 서페이스 + 은은한 아이콘 · 살짝 붉은 휴지통 · `padding: 8px 12px` · 320px까지 넘침 0 · PC 사이드바 무손상) · `?v=2.14.8`·`boss-talk-v2.14.8`
- [x] v2.14.7 — 글·댓글 숫자 배지 클릭 → `전체` 보기(히어로 카드 `N 글`·`M 댓글` 배지 + PC 본문 헤더 `page-stats` 배지를 `<button>`으로 · `aria-label` `전체 글 보기`/`전체 댓글·글 보기` · 어느 탭·묶음 필터·검색어·상세 화면에서도 필터 해제 후 `전체` 전환 · 열린 시트 닫기 · `#feedToolbar`/`#feedList`로 부드럽게 스크롤(sticky 상단 바 높이 실측 보정 · 바 + 10px 아래) · 알약 크기 유지 + 터치 40px · 관리자 외 등급은 안내 토스트) · `?v=2.14.7`·`boss-talk-v2.14.7`
- [x] v2.14.6 — 글 상세 이전 글 · 다음 글 제목 표시(본문 카드와 댓글 사이 `.post-nav-card` 2줄 카드 · `▲ 이전 글`/`▼ 다음 글` + 실제 제목 한 줄 말줄임 + 작성자·작성 시각 · 누르면 해당 글로 이동 + 맨 위로 스크롤 · 첫/마지막 글 `이전 글이 없어요`/`다음 글이 없어요` 비활성 · 현재 목록(게시판·묶음 필터·검색어·공지 고정·최신순) 기준 · 휴지통·권한 없는 글 제외 · 모바일 320~390px 터치 58px·넘침 0 · 다크/라이트) · `?v=2.14.6`·`boss-talk-v2.14.6`
- [x] v2.14.5 — PC 사이드바 그룹 접기·펴기 개선(그룹 헤더 40px 전체 줄 · 화살표 버튼 36×36 분리(필터 이동 없이 순수 접기/펴기) · 메뉴 개수 배지 · grid 0fr↔1fr 부드러운 애니메이션 · `전체 접기`↔`전체 펴기` 버튼 · `bossTalk.sbGroupsCollapsed.v1` localStorage 유지 · 68px 레일·모바일 무손상) · `?v=2.14.5`·`boss-talk-v2.14.5`
- [x] v2.14.4 — `매장 ON·OFF` 자동 저장(스위치·임시중지·일괄·품절·시간·메모 변경 시 0.8초 디바운스 `save_store_controls_as_admin` RPC · 상단 상태 바 `자동 저장 중…` → `저장됨 · 5분 내 자동 반영 · 시각` / `자동 저장 실패 · 다시 시도` + 재시도 · 저장 중 추가 변경 자동 재저장 · `지금 바로 저장` 보조 버튼) · 쿠팡이츠 미승인 찜닭연구소 2곳(`1073564`·`1080322`) 제거 → 배민 4·쿠팡이츠 3·땡겨요 1 = 8곳(배민 찜닭 `14965895` 유지) · `?v=2.14.4`·`boss-talk-v2.14.4`
- [x] v2.14.3 — 휴지통(소프트 삭제 · 7일 보관 · 삭제자 ID · 복원 · 영구삭제 · 비우기 · 최고 관리자 전용 RPC 4종 + `purge_expired_trash`/`post_is_live` RLS · 만료 자동 삭제) · 레시피 단위 드롭다운(`g·kg·ml·L·개·통·큰술·작은술·컵·봉·포·장·적당량·직접 입력`) · 컴팩트 프로필(`비밀번호 설정` 버튼 → 보안 설정 뷰 `← 프로필로 돌아가기`) · `?v=2.14.3`·`boss-talk-v2.14.3`
- [x] v2.14.2 — 프로필 `비밀번호 변경`(현재 비번 확인 · 랜덤 솔트 + SHA-256 · 세션 유지) · 회원가입 `2차 비밀번호 (선택)`(눈표시 토글 · 미입력 시 NULL · 서버 해시 저장) · 로그인 2단계 `2차 비밀번호 확인` 팝업(세션 미발급 챌린지 → `verify_second_password` 성공 시 세션 발급 · 실패 5회 제한 · 취소 시 미로그인 · 자동 로그인 연동) · 프로필 `2차 비밀번호` 설정/변경/해제(현재 비번 확인 · 상태 배지) · DB `accounts.second_pw_hash/second_pw_salt` + `login_challenges`(RLS·정책 0개·anon 권한 회수) · iOS Safari PC→모바일 복귀 reload 전환 + 사이드바 `display:none !important` · `?v=2.14.2`·`boss-talk-v2.14.2`
- [x] 멀티 기기 로그인(v2.13.2) — `public.account_sessions`(기기별 세션 · 24시간 · 최근 10개 유지 · RLS 잠금) · `login_account` 세션 추가 · `logout_account` 이 기기만 로그아웃 · 토큰 인증 RPC 23종 `resolve_account_by_token` 교체 · 기존 `accounts.token` 시딩으로 로그인 유지 · 추방 시 세션 cascade 삭제 · `v2.13.2`
- [x] 버그·UX 다듬기(v2.13.1) — `hasPhoto`·`has_photo` 불리언 사진 배지(`📷 사진 있음` ↔ `📷 사진 N장`) · `?v=2.13.1` 버전 일치(`window.__BOSS_TALK__.version` · `config.js` 포함) · 푸터 `v2.13.1` · `sw.js` `boss-talk-v2.13.1` + `cache:'no-cache'` 설치 + 이전 캐시 삭제 · 리뷰 자동 답글 문구 정직화 + `subscription_required` 시 구독 팝업 · ≤420px 로그인 자동 로그인 줄바꿈 · 40px 터치 타깃 · 모바일에서 PC 미리보기 토글 숨김 · `리뷰·CS` 문구 정리
- [x] 매장 자동 불러오기 · 비밀번호 눈 아이콘(v2.13.0) — 계정 행 `비밀번호` 입력칸(`type="password"` · `.pw-field` 눈 토글 · `autocomplete="off"`) + `매장 자동 불러오기` 버튼(로딩 스피너 · 미설정 시 정직 안내 · `WORKER_API_URL` 설정 시 `/api/stores/discover` HTTPS 호출 · 매장명 자동 입력 · 2곳 이상 샵인샵 자동 체크/목록 · `매장 N곳 자동 조회 완료` 배지 · 성공 시 비밀번호 즉시 비움) · 비밀번호는 Supabase/localStorage/sessionStorage/콘솔/저장 페이로드에 절대 미포함
- [x] 리뷰 자동 답글 다중 계정·매장(v2.12.0) — `+ 계정 · 매장 추가`(최대 20개 · 플랫폼/아이디/매장명/샵인샵 감지/삭제) · `linked_accounts` JSONB + 기존 단일 컬럼 동기화 · `[필수] 계정 연동 및 유의사항 동의` + `전문 보기` 모달(`동의하고 닫기`) · 서버 `consent_required` 검증 · `동의 완료 (YYYY-MM-DD HH:MM)` 배지 · 관리자 회원 행 요약 배지(`배민 2 · 쿠팡 1`)·`동의 완료`/`미동의`
- [x] QR 메뉴판 바로가기(v2.10.1) — 상단 `mode-bar` 오른쪽 `QR 메뉴판` 버튼(새 탭, `https://dldydtjq159-eng.github.io/kky-meun/`), 대문 제목 세로 스택·카테고리 탭 한 줄·모바일 상단바·매출 헤더 버튼 정렬
- [x] 사용자 입력은 전부 `textContent`로만 출력 (XSS 방지)
- [x] 콘솔 오류 0건
