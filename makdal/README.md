# 남산 막달리기 · 출결 대시보드 v2.5 (실서비스)

- 화면: https://heman-hiker.github.io/He-Man/makdal/
- DB(구글 시트): **막달리기 출결 DB** — https://docs.google.com/spreadsheets/d/1yU9cbwZiFUgHrGobvP5lAAPqJ7lQTNilumEs8AYTCN4/edit
  (시트 ID `1yU9cbwZiFUgHrGobvP5lAAPqJ7lQTNilumEs8AYTCN4`)
- API: `apps-script.js` (Google Apps Script 웹앱)

## 구조

| 파일 | 역할 |
| --- | --- |
| `index.html` | 화면(단일 파일). 상단 `API_URL` 이 비어 있으면 로컬 모드, 채우면 서버 모드 |
| `apps-script.js` | Apps Script 웹앱 코드 (`doGet` / `doPost`) |

시트 탭: `members` · `pending` · `events` · `rsvps` · `attendance` · `regNotes` · `config` · `comments` · `photos` · `likes`
(1행 헤더는 바꾸지 마세요. 2행부터 데이터입니다.)

## 배포 순서 (처음 한 번)

1. https://script.google.com → 새 프로젝트 → `apps-script.js` 내용 전체를 `Code.gs` 에 붙여넣기 → 저장
2. **배포 → 새 배포 → 웹 앱**
   - 실행: **나(whi2hn@gmail.com)**
   - 액세스: **모든 사용자** (카톡 링크로 들어온 사람이 써야 함)
3. 나온 **웹 앱 URL(…/exec)** 복사
4. `index.html` 상단의 `var API_URL = "";` 안에 붙여넣고 커밋 → 방문자 모두 자동 연결
   (급하면 사이트 주소에 `?api=<웹앱 URL>` 을 한 번 붙여 열어도 그 기기에 저장됩니다.)
5. 운영자 콘솔 → **☁ 서버 연결** 카드에서 `연결 테스트`로 확인

코드를 고칠 때마다 **배포 → 배포 관리 → 수정 → 새 버전**으로 올려야 반영됩니다.

## v2.5 — 운영 콘솔 게스트 삭제 🗑 + 모임·댓글 좋아요 ♡❤️

**`apps-script.js`(API 2.5)를 새 버전으로 다시 배포해야 아래 기능이 동작합니다.**
재배포 전 서버에서는 화면이 `🛠 … Apps Script 새 버전 배포가 필요해요` 토스트로 알려 주고, 바꾼 내용을 되돌립니다.

### 🗑 게스트 삭제 (운영자만)
- 운영 콘솔 `🗂 막달러 명단` → **게스트** 탭의 각 행 오른쪽 `🗑`, 또는 게스트 상세 시트의 **명단에서 삭제** 버튼.
- 확인창: `이 게스트 ID(이름)를 명단에서 삭제할까요? 출석·신청 기록도 함께 지워집니다.`
- 서버 `deleteGuest`: `members` 행 + 그 사람의 `rsvps`·`attendance` 행 + 승격 스탬프 `config.approval:<아이디>`, 그 사람이 누른 `likes` 행을 함께 지웁니다(고아 데이터 방지).
- **막달러(`role=member`)·운영자는 지울 수 없습니다** — 화면에서 버튼을 숨기고 서버에서도 `deny` 로 막습니다.
- `actApprovePending_` 보정: 이미 명단에 있는 게스트가 비밀번호를 정해 막달러 등록을 신청하면, 승인 시 `pwHash/salt` 와 함께 **`role=member`·`joinedAt` 도 갱신**해 막달러 탭에서 로그인할 수 있게 했습니다(예전에는 게스트로 남아 로그인이 막혔습니다).

### ♡❤️ 좋아요 (`likes` 탭 · `toggleLike`)
- `likes` 탭: `targetType`(`comment`|`event`) · `targetId`(commentId 또는 eventKey) · `memberId` · `createdAt`.
  탭이 없으면 `setupMakdal()` 이 만들고, `toggleLike` 때도 없으면 자동으로 만듭니다(예전 배포본 대비).
- 누를 수 있는 곳: **모임 상세**(제목 아래 `❤️ 좋아요 N`), **RUN 탭 일정 카드**(발치의 `♡ N`), **댓글마다**(삭제 버튼 옆 `♡ N`).
- 로그인한 사람(막달러·운영자·게스트) 모두 가능. 화면에 바로 반영한 뒤 서버로 보내고, 서버가 거절하면 되돌립니다.
- `fullState_().likes = { comment: { 댓글ID: [회원ID…] }, event: { eventKey: [회원ID…] } }`, `?action=config` 카운트에도 `likes` 추가.
- 댓글 삭제 · 모임 삭제 · 게스트 삭제 때 해당 좋아요 행도 함께 정리합니다.

## v2.4 — 정기런 장소 '안씨막걸리' + 장소 → 지도 앱 연결 + 모바일 키보드 '다음'

- 정기런 기본 장소를 `남산 남측순환로 · 안씨막걸리` → **`안씨막걸리`** 로 바꿨습니다.
  시트 `config` 탭 `regularPlace` 도 같은 값으로 갱신했고(2026-12-16),
  `index.html` `REGULAR_DEFAULT` · `apps-script.js` 기본값/`setup` 시드도 함께 고쳤습니다.
  예전 문자열이 저장된 기기·시트에는 그대로 남지 않도록 `OLD_REGULAR_PLACE` 마이그레이션을 넣었습니다.
- 일정 카드 · 날짜 팝오버에서 들어가는 모임 상세(`#mdetail`) · 출석 체크의 모임 요약에서
  **장소가 지도 링크**가 됩니다(`target="_blank" rel="noopener noreferrer"`).
  - `안씨막걸리` → 네이버 지도 **장소** 페이지 (한국술집 안씨막걸리 · 용산구 회나무로 3 · 장소 ID `37704375`)
    `https://map.naver.com/p/entry/place/37704375`
  - 그 밖의 장소 → `https://map.naver.com/p/search/<장소명>`(‘A · B’면 앞 장소로 검색)
  - 카드 전체가 모임 상세로 들어가는 구조라 링크에 `data-act="place-map"` + `e.stopPropagation()` 을 걸어
    지도만 열리고 상세로 넘어가지 않습니다.
- 모바일 키보드: 게이트 로그인·막달러 등록 입력칸에 `enterkeyhint`(next/go)를 두고,
  Enter로 다음 칸 이동 — 막달러 `inId→inPw→로그인`, 게스트 `inId→inName→inCode→입장`,
  등록 `reqId→reqName→reqPw→reqPw2→등록`. 마지막 칸 Enter는 그 화면의 제출 버튼을 누릅니다.
- 운영 콘솔 섹션 재배치
  - `☁ 서버 연결` 카드를 운영 콘솔 **맨 아래**(운영진 내부 심사 아래, `.foot` 바로 위)로 내렸습니다.
  - `운영자 계정 설정` 카드를 콘솔에서 빼고 ☰ **계정 설정** 오버레이 맨 아래(운영자 로그인 시)로 옮겼습니다.
    프로필 카드의 예전 '운영자 계정 설정 열기' 버튼은 지우고 '이 화면 아래에서 바꿉니다' 안내로 바꿨습니다.
  - 콘솔의 `⚡ 출석 체크` 카드는 `ui.adminCheckOpen`(기본 `false`)로 **기본 접힘** —
    한 줄 색인 카드의 `펼치기 ▼`/`접기 ▲`로 열고 닫으며, 모임 상세·일정 카드의 ⚡로 들어가는
    전체화면 출석 체크는 그대로 펼쳐서 열립니다.

## v2.3.1 — 게이트(미로그인) 막달러 등록이 서버로 안 가던 버그 수정

- 게이트 `막달러 등록`은 로그인 전 신청이라 세션 토큰이 없는데, 기존 코드가 `syncPush()`(토큰 필수)를
  거쳐 `registerPending` 이 **서버로 전송되지 않고 이 기기에만** 남았습니다.
- 이제 `submitRequest()` 가 `apiPost("registerPending", …)` 를 토큰 없이 직접 호출합니다
  (서버 `actRegisterPending_` 는 원래 토큰을 요구하지 않습니다 · `apps-script.js` 변경 없음).
- 응답이 `ok:true` 면 접수 완료 화면 유지, `ok:false`·연결 실패면 방금 넣은 로컬 요청을 되돌리고
  입력 화면으로 돌아가 서버가 준 오류를 보여 줍니다(버튼은 응답이 올 때까지 '보내는 중…').

## v2.3 — 모임 상세 📸 단체사진 (드라이브 저장)

- 모임 상세(`#mdetail`)의 진행 내용·버튼 아래, 참석자 명단 위에 **📸 단체사진** 섹션이 있습니다.
  한 모임에 한 장이고, 올리면 모두에게 같은 사진이 보입니다(누르면 크게 보기).
- 등록은 **막달러(정식 멤버)·운영자**, 삭제는 **올린 본인·운영자**만 할 수 있습니다.
  올리기 전 브라우저에서 **가로 1200px · JPEG 품질 0.82**로 줄여 보냅니다(보통 150~250KB).
- 사진 파일은 드라이브 루트의 **`막달리기 단체사진`** 폴더에 저장되고(폴더 ID는 `config.photoFolderId`에 캐시),
  시트 `photos` 탭에는 `eventKey · fileId · imageUrl · uploaderId · uploaderName · updatedAt` 한 줄만 남습니다.
  같은 모임에 새 사진을 올리면 이전 드라이브 파일은 자동으로 휴지통으로 갑니다.
- **v2.3 재배포 시 DriveApp 권한 승인이 필요합니다.** 배포 → 새 버전 → 승인 화면에서
  `고급 → 안전하지 않음으로 이동 → 허용`(내 드라이브의 파일 만들기·공유)을 한 번 눌러 주세요.
  승인 전에는 `uploadEventPhoto` 가 실패하고 화면에 배포 안내 토스트가 뜹니다.

## 계정

- 운영자 2명만 시트에 들어 있습니다: `heman` / 코드 **HEMAN**, `ahn` / 코드 **AHN30**
  (둘 다 `isAdmin=TRUE`. 첫 로그인 뒤 운영자 콘솔에서 코드를 바꾸세요.)
- 비밀번호는 `salt + SHA-256` 해시로만 저장되고, 화면·API 응답에는 해시도 내려가지 않습니다.
- 로그인은 Apps Script 가 검증하고 30일 토큰을 발급합니다.

## 데이터 규칙

- 정기런은 **매주 월요일 자동 생성**(오늘 기준 향후 6주)이고 시트에는 저장하지 않습니다.
  진행 내용(특이사항)만 `regNotes` 에 날짜별로 남습니다.
- 참석 신청 = `rsvps`, 출석 = `attendance`. 자격에 반영되는 모임(정기런·countForQual 이벤트)은
  `members.visitsJson` 에도 함께 기록됩니다.
- 게스트 3회 → 승격 대기 → 운영진 두 사람(히맨·안상현) 스탬프 2개 → 막달러 전환.
  승인 스탬프는 `config` 의 `approval:<아이디>` 키에 남습니다.
