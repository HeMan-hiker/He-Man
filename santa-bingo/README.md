# 🎅 산타 프로젝트 빙고 (santa-bingo)

25명 규모 오프라인 모임용 **실시간 모바일 3×3 아이스브레이킹 빙고** 웹앱.

- 라이브 주소: https://heman-hiker.github.io/He-Man/santa-bingo/
- 진행자 보드: https://heman-hiker.github.io/He-Man/santa-bingo/?admin=1 (PIN 기본 `1225`)
- 구글 시트 DB: `산타 프로젝트 빙고 DB` — https://docs.google.com/spreadsheets/d/1QhhaeI_nPm_x1TMOTCZmRFaKHRZmtHJztIL4mdzTvsc/edit

## 흐름 (20~25분)

1. **입장 (0~3분)** — QR/단축링크로 접속 → `이름` + `나를 소개하는 키워드 1개`(최대 30자) 입력.
   막막하면 힌트 칩 4개(올해 제일 잘한 소비나 경험 · 소소한 TMI·특기 · 내년 꼭 하고 싶은 것 · 오늘의 착용 포인트)를 눌러 예시를 봅니다.
2. **대기** — "지금 N명 참여 중!" 실시간 카운트. 참여 10명 이상이 되면 진행자가 시작하거나, 개인별 `내 빙고판 바로 만들기`로 먼저 시작할 수 있어요.
3. **빙고 (3~17분)** — 내 폰에 다른 참가자들의 키워드 9개가 랜덤 배치. 돌아다니며 주인을 찾고, 칸을 탭 → 이름 입력.
   - 공백 제거·대소문자 무시 일치 → 녹색 체크 + 주인 이름 뱃지 / 오답 → "다른 분인 것 같아요!"
   - 가로·세로·대각선 줄 완성 시 골드 하이라이트, 상단 `현재 N줄 빙고`, 목표(기본 2줄) 달성 시 축하 배너 + 달성 시각 + 선착순 순위.
4. **진행자 보드 (`?admin=1`, PIN 1225)** — 전체 키워드 월(이름+키워드), 참여자 수, `빙고 시작`/`수집으로 되돌리기`, 빙고 달성 선착순 순위표, 테스트 데이터 초기화, 안내 문구 편집, Apps Script URL 연결.

## 실전 연결 방법 (Apps Script 웹앱 배포)

시트·탭·기본값은 이미 만들어져 있습니다. 남은 건 Apps Script 배포 한 번입니다.

1. 위 **구글 시트** → `확장 프로그램` → `Apps Script`
2. `Code.gs` 내용을 지우고 이 폴더의 **`apps-script.js` 전체**를 붙여넣기 → 저장
3. `배포` → `새 배포` → 유형 **웹 앱**
   - 다음 사용자로 실행: **나 (whi2hn@gmail.com)**
   - 액세스 권한: **모든 사용자** (참가자 폰에서 호출해야 함)
4. 나오는 **웹 앱 URL (`…/exec`)** 복사
5. `index.html` 상단의 아래 줄에 URL을 넣고 커밋·푸시:
   ```js
   var API_URL = "https://script.google.com/macros/s/…/exec";
   ```
   → 참가자 모두가 자동으로 실서버(구글 시트)에 연결됩니다.
   (임시로는 `?admin=1` 진행자 보드 → `Apps Script 연결 설정`에 붙여넣어 이 브라우저만 연결해 시험할 수 있어요.)

> 코드를 고칠 때마다 `배포` → `배포 관리` → 수정(새 버전)으로 버전을 올려야 반영됩니다.

**`API_URL`이 비어 있으면 로컬 데모 모드**로 열립니다 — 샘플 12명이 들어 있어 혼자서도 입장→빙고→진행자 보드 흐름을 전부 시연할 수 있어요(이 기기 localStorage에만 저장).

## 구글 시트 구성 (`산타 프로젝트 빙고 DB`)

| 탭 | 열 | 설명 |
| --- | --- | --- |
| `participants` | id, name, keyword, createdAt | 참가자. 같은 이름(공백·대소문자 무시)으로 다시 등록하면 기존 행을 갱신 |
| `bingos` | name, lines, completedAt | 빙고 줄 수와 목표 첫 달성 시각(선착순 순위 기준) |
| `config` | key, value, updatedAt | 아래 설정 |

`config` 주요 key — 시트에서 직접 고쳐도 즉시 반영됩니다:

| key | 기본값 | 설명 |
| --- | --- | --- |
| `status` | `collecting` | `collecting`(키워드 수집 중) / `playing`(빙고 진행 중) |
| `goalLines` | `2` | 목표 빙고 줄 수 (1~8) |
| `title` | `산타 프로젝트 빙고` | 화면 제목 |
| `subtitle` | `이름과 나를 소개하는 키워드 하나만 적어 주세요` | 입장 화면 안내 문구 |
| `hints` | 4줄 | 힌트 칩 — 한 줄에 `제목 \| 예시` (최대 6줄) |
| `adminPin` | `1225` | 진행자 보드 PIN (숫자 4자리) |
| `nameSalt` | 자동 생성 | 이름 해시용 솔트 — 바꾸지 마세요 |
| `epoch` | `1` | 초기화 세대 번호 — `resetAll` 때마다 +1, 참가자 폰이 자동 감지해 입장 화면으로 복귀 |

## API 요약 (`apps-script.js`)

- `GET/POST ?action=ping` — 버전·상태·참여자 수·epoch
- `GET/POST ?action=board&id=…` — 다른 참가자 키워드 목록 `{id, keyword, h}` + 설정(제목·힌트·goalLines·salt). **이름은 내려가지 않음**
- `POST register {id?, name, keyword}` — 등록/수정 (동일 이름 갱신, 중복 방지)
- `POST verifyMatch {id, guess}` — 정답이면 실제 표시 이름 반환 (정규화: 공백 제거·소문자·NFC)
- `POST reportBingo {id?, name, lines}` — 줄 수 기록, 목표 첫 달성 시각·선착순 순위 반환
- `POST adminData {pin}` — 전체 이름+키워드, 달성 순위, 진행 중 목록
- `POST setStatus {pin, status}` — `collecting` ↔ `playing`
- `POST resetAll {pin}` — 참가자·빙고 기록 전체 삭제(설정 유지, epoch +1)
- `POST saveConfig {pin, title?, subtitle?, hintsText?, goalLines?, adminPin?}`

정답 확인은 `h = SHA-256(nameSalt + "|" + 정규화한 이름)` 해시로 클라이언트에서 즉시 비교하고, 맞힌 경우에만 `verifyMatch`로 표시 이름을 받아옵니다.
