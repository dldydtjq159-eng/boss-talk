# 김경영 요리연구소 · 사장님 톡

배달·자영업 사장님들이 **매출·정산, 배민, 쿠팡, 식자재, 리뷰·CS, 질문, 자료실**을 편하게 나누는 웹 커뮤니티입니다.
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
| `store-control.js` | 관리자 전용 `매장 ON·OFF` 탭 — 매장별 영업 ON/OFF · 전체 24시간 임시중지 · 휴무 메모 · 요청 문구 복사 (Supabase `store_controls` RPC, 없으면 localStorage 폴백) |
| `store-control.css` | `매장 ON·OFF` 패널 전용 스타일 |
| `app.js` | 화면 동작 전체 — 인증, 관리자 권한(role), 게시글, 댓글, 좋아요, 파일 첨부, 자료실, Supabase 연동 |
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
  - 테이블: `posts`, `comments`, `post_likes`, `files`, `boards`, `accounts`, `dashboard_snapshots`, `store_controls`, `signup_config`
  - 권한·RLS·삭제 RPC(`delete_post_as`, `delete_comment_as`), 가입/로그인 RPC(`register_account`, `login_account`, `get_account_salt`)
  - 관리자 대시보드·권한 RPC(`get_dashboard_snapshot`, `list_accounts_as_admin`, `set_account_role_as_admin`)
  - 관리자 게시판 관리 RPC(`add_board_as_admin`, `delete_board_as_admin`, `reorder_boards_as_admin`) + 기본 게시판 시드(자유·식자재·리뷰·CS·질문·매출·정산)
  - 관리자 매장 ON·OFF RPC(`get_store_controls_as_admin`, `save_store_controls_as_admin`)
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

- **대문**: `김경영 요리연구소` (블랙 + 크림슨/골드 명함 스타일, 라이트/다크 전환)
- **카테고리**: 고정 탭 전체 / **원가율 계산** / **매장 ON·OFF** / **배민** / **쿠팡** / **자료실** + 일반 게시판 자유 / 식자재 / 레시피 / 리뷰·CS / 질문 / 매출·정산(읽기 전용 · 관리자에게는 통합 매출·정산 대시보드 탭)
- **레시피 게시판**: 소스·재료를 `이름 · 양 · 단위(g/ml/큰술/작은술/개/팩/봉/적당량)` 행으로 입력해 글을 쓰면, 상세 화면에서 다크 재료·그램수 표와 `×0.5 / ×1 / ×2 / ×3 / ×5` 배수 스케일러로 모든 용량을 즉시 환산해 볼 수 있습니다.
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
- **매장 ON·OFF(관리자 전용)**: `매장 ON·OFF` 탭에서 배민 4곳 · 쿠팡이츠 5곳 · 땡겨요 1곳을 한 화면에서 관리
  - 전체 24시간 임시중지 토글 + 원클릭 `전체 오픈` / `전체 마감`
  - 매장별 영업 ON/OFF 스위치 + 휴무 날짜·시간 메모
  - `저장 및 반영 요청` → 변경 매장 `적용 대기` 배지 + 피클에게 보낼 요청 문구 원클릭 복사
  - 배민·쿠팡은 공개 API가 없어 DB(`store_controls`)에 저장한 뒤 피클에게 요청 문구를 보내면 실제 매장에 적용됩니다. 비로그인·일반 회원에게는 잠금 카드 표시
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
- **관리자 권한 관리**: 최고 관리자로 로그인하면 헤더·내 계정에 `권한 관리` 버튼이 생깁니다.
  - 일반 회원에게 `관리자 부여`, 일반 관리자에게 `권한 회수`, 아직 가입 전 아이디도 `아이디로 관리자 사전 지정`으로 미리 지정할 수 있습니다. 최고 관리자는 본인 권한을 회수할 수 없습니다.
  - Supabase 모드에서는 `list_accounts_as_admin` / `set_account_role_as_admin` RPC로 서버 DB `accounts.role`에 실시간 반영됩니다. (미리보기 모드에서는 이 브라우저의 `localStorage` `bossTalk.adminGrants.v1`에 저장)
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
- [x] 사용자 입력은 전부 `textContent`로만 출력 (XSS 방지)
- [x] 콘솔 오류 0건
