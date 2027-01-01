# 김경영 요리연구소 · 사장님 톡 — 변경 기록 (changelog)

- `v2.31.1` — ⏰ 출퇴근·일당 한눈에 표에 오늘 출근·퇴근 시간 추가:
  - `#adminPaySummarySection` 표 열 순서 `회원 | 오늘 | 출근 | 퇴근 | 출근 일수 | 근무시간 | 예상 급여 | 가불 | 실수령 예상`(9칸). `출근`·`퇴근` 칸은 **오늘** 기록 기준 KST 24시간제 `HH:MM`(`fmtAttClock`) — 근무 중이면 퇴근 칸 `근무 중`, 출근 전·오늘 기록 없음이면 둘 다 `—`, 다른 달을 볼 때도 오늘 상태와 같은 출처(`state.adminAttendance`).
  - `computeAdminPaySummary` 행에 `todayState`·`todayClockIn`·`todayClockOut`(같은 날 여러 기록이면 가장 이른 출근·가장 늦은 퇴근) · `buildAdminPaySummaryRow` `data-ap-sum-clock-in/clock-out/clock-state` · `aria-label` 시각 포함 · 전체 합계 행은 기존 합계 유지(시각 열 `—`).
  - `.ap-sum-clock`·`.ap-sum-working` 스타일 · PC 표 `min-width: 740px`(900px 다이얼로그 안에서 가로 넘침 없음) · 모바일 표 `min-width: 640px`(섹션 안 가로 스크롤 · 첫 열 sticky 유지).
  - DB 스키마 변경 없음(`schema.sql` 무수정 · 기존 `list_attendance_as` 응답만 사용) · `APP_VERSION 2.31.1` · `?v=2.31.1` · `sw.js` `boss-talk-v2.31.1` · `dashboard.js` 2.31.1 · `store-control.js` 2.31.1 · `PATCH_NOTES` v2.31.1 추가(v2.31.0 `latest:false`).
- `v2.31.0` — ⏱️ 출퇴근 확인 팝업 · 💰 출퇴근·일당 한눈에:
  - **⏱️ 출퇴근 확인 팝업**: 홈 `#homeAttToggleBtn` · 프로필 `#profileAttToggleBtn` 을 누르면 곧바로 찍지 않고 `#attConfirmOverlay` 확인 모달이 먼저 열림 — 지금 시각(KST `오전/오후 h:mm`) · `⏱️ 출근하시겠어요?`/`🌙 퇴근하시겠어요?` · 입력해 둔 메모 · `취소` / `출근 확인`·`퇴근 확인`. **확인을 눌렀을 때만** 기존 `attendanceToggle`(`attendance_toggle_as`) 호출, 취소·바깥 클릭·`Esc` 는 미호출, 처리 중 `busy` 로 중복 호출 차단. 두 버튼 모두 같은 확인 로직(`requestAttendanceToggle` → `confirmAttendanceToggle`).
  - **💰 출퇴근·일당 한눈에**: 회원 관리 맨 위 `#adminPaySummarySection` 요약 표(관리자 전용) — 이 달 기준 회원별 오늘 상태(근무 중/퇴근/출근 전) · 등급 배지 · 출근 일수 · 총 근무시간 · 예상 급여(시급·주휴수당 반영 · 3.3% 공제 안내) · 가불 합계 · 실수령 예상액 + 맨 아래 전체 합계 행. 월 이동(`<` `>` `이번 달`) · 접기/펼치기(`paySummary` pref) · 회원 행 클릭 시 기존 회원별 출퇴근 달력 열림. `list_attendance_as` · `payroll_advances` · `calcAttPayrollOne` 재사용, DB 스키마 변경 없음.
  - PC 회원 관리 다이얼로그 `min(900px, 100%)` 확장(모바일 레이아웃은 그대로 · 표는 섹션 안 가로 스크롤 · 첫 열 고정).
  - `?v=2.31.0` · `APP_VERSION 2.31.0` · `sw.js` `boss-talk-v2.31.0` · `dashboard.js` 2.31.0 · `store-control.js` 2.31.0 · `PATCH_NOTES` v2.31.0 항목 추가.
- `v2.30.0` (`6939091`) — 🔐 자료실 권한 · 🧑‍🍳 알바·직원 등급 · ✏️ 회원 닉네임 변경: `tab_roles`(RLS 잠금 · `자료실` admin/admin/admin 시드 · `get_tab_roles_as` / `save_tab_role_as_admin`) · 등급 서열 guest(0) < alba(1) < staff(2) < member(3) < vip(4) < admin(5) · `bt_board_read/write/comment_role` boards→tab_roles→기본값 · `bt_post_readable` 읽기 OR 쓰기 · 게시판 관리 `📁 자료실 (고정 탭)` 권한 UI · `canAccessCategory` 읽기 OR 쓰기 · 탭 없으면 리뷰 자동 답글 안내 화면 · `admin_set_account_nickname_as_admin`(accounts·posts·comments 닉네임 함께 · 1~20자) · `get_my_profile_as` 새로고침 반영 · ✏️ 닉네임 변경 입력줄+확인 다이얼로그 · `?v=2.30.0`·`boss-talk-v2.30.0`.
