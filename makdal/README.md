# 남산 막달리기 · 출결 대시보드 v2.0 (실서비스)

- 화면: https://heman-hiker.github.io/He-Man/makdal/
- DB(구글 시트): **막달리기 출결 DB** — https://docs.google.com/spreadsheets/d/1yU9cbwZiFUgHrGobvP5lAAPqJ7lQTNilumEs8AYTCN4/edit
  (시트 ID `1yU9cbwZiFUgHrGobvP5lAAPqJ7lQTNilumEs8AYTCN4`)
- API: `apps-script.js` (Google Apps Script 웹앱)

## 구조

| 파일 | 역할 |
| --- | --- |
| `index.html` | 화면(단일 파일). 상단 `API_URL` 이 비어 있으면 로컬 모드, 채우면 서버 모드 |
| `apps-script.js` | Apps Script 웹앱 코드 (`doGet` / `doPost`) |

시트 탭: `members` · `pending` · `events` · `rsvps` · `attendance` · `regNotes` · `config`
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
