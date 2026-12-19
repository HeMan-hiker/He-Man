# 🎅 산타 프로젝트 빙고 (santa-bingo) · v1.1

25명 규모 오프라인 모임용 **실시간 모바일 3×3 아이스브레이킹 빙고** 웹앱.

- 라이브 주소: https://heman-hiker.github.io/He-Man/santa-bingo/
- 진행자 보드: https://heman-hiker.github.io/He-Man/santa-bingo/?admin=1 (PIN 기본 `1225`)
- 채워진 데모 체험: https://heman-hiker.github.io/He-Man/santa-bingo/?demo=1
- 구글 시트 DB: `산타 프로젝트 빙고 DB` — https://docs.google.com/spreadsheets/d/1QhhaeI_nPm_x1TMOTCZmRFaKHRZmtHJztIL4mdzTvsc/edit

## v1.1 변경점 (2026-12-19)

1. **세 가지 질문 문답** — 입장 화면에서 이름 + ① 취미 ② 2027 목표(하고 싶은 것) ③ 인사 한마디를 입력합니다.
   빙고판 칸에는 상대의 세 답변이 `1. 답변 / 2. 답변 / 3. 답변` 순서로 줄바꿈돼 보이고(한 줄은 넘치면 말줄임),
   칸을 탭하면 열리는 이름 입력 모달에서 전체 문답을 그대로 보여 줍니다. 진행자 보드의 문답 월에도 3개가 나란히 보입니다.
2. **한 사람당 선착순 2명 정답 제한** — 한 사람의 문답은 **전체 참가자 통틀어 최대 2명(`maxClaims`, 기본 2)**까지만 정답으로 인정됩니다.
   정원이 다 차면 그 칸은 `closed`(선착순 2명 마감)가 되고, 참가자 화면에서는 **자동으로 다른 참가자의 남은 문답으로 교체**됩니다.
   바꿀 수 있는 문답이 없으면 마감 표시만 남습니다. 진행자 보드에 사람별 `0/2 · 1/2 · 2/2 마감`이 보이고,
   설정에서 숫자를 바꾸거나 `0`(제한 없음)으로 끌 수 있습니다. `테스트 데이터 전체 초기화` 때 정답 인정 기록도 함께 지워집니다.

> ⚠️ 25명이 3×3(9칸) 빙고를 하면 전체 칸이 225칸이라 "칸 배정 자체를 사람당 2번으로" 제한하는 것은 수학적으로 불가능합니다.
> 그래서 **정답 인정(claim) 시점의 선착순 2명 제한 + 마감 칸 자동 교체** 방식으로 구현했습니다.

### 실서버에 반영하려면

`apps-script.js`를 고쳤으므로 **구글 시트 → 확장 프로그램 → Apps Script에 `apps-script.js` 전체를 다시 붙여넣고
`배포 → 배포 관리 → 수정(새 버전)`으로 재배포**해야 v1.1(문답 3개 · 선착순 2명 제한)이 실서버에 적용됩니다.
재배포 전에도 앱은 v1.0 서버 응답에 맞춰 우아하게 동작합니다(단일 키워드 표시, 제한 표시 없음, 진행자 보드에 재배포 안내 문구).
새 버전이 처음 실행되면 `participants` 시트의 빈 새 열(`hobby`, `goal2027`, `greeting`)과 `claims` 탭이 자동으로 생깁니다(기존 데이터 보존).

## 흐름 (20~25분)

1. **입장 (0~3분)** — QR/단축링크로 접속 → `이름` + 세 가지 질문(① 취미 ② 2027 목표(하고 싶은 것) ③ 인사 한마디)에 짧게 답합니다.
   글자 수: 이름 20자 · 취미 20자 · 2027 목표 24자 · 인사 한마디 24자.
2. **대기** — "지금 N명 참여 중!" 실시간 카운트, 내가 낸 세 문답 표시. 참여 10명 이상이면 진행자가 시작하거나, 개인별 `내 빙고판 바로 만들기`로 먼저 시작할 수 있어요.
3. **빙고 (3~17분)** — 내 폰에 다른 참가자들의 문답 9개가 랜덤 배치. 돌아다니며 주인을 찾고, 칸을 탭 → 이름 입력.
   - 공백 제거·대소문자 무시 일치 → 녹색 체크 + 주인 이름 뱃지 / 오답 → "다른 분인 것 같아요!"
   - 정답이면 서버에 정답 인정 1회가 기록됨(선착순 2명까지). 이미 2명이 맞힌 칸은 "선착순 2명 마감" 안내 후 다른 문답으로 자동 교체.
   - 가로·세로·대각선 줄 완성 시 골드 하이라이트, 상단 `현재 N줄 빙고`, 목표(기본 2줄) 달성 시 축하 배너 + 달성 시각 + 선착순 순위.
4. **진행자 보드 (`?admin=1`, PIN 1225)** — 전체 참여자 수, `빙고 시작`/`수집으로 되돌리기`, **참가자 문답 월**(1.취미·2.2027 목표·3.인사 + `정답 0/2·1/2·2/2 마감` 배지), 빙고 달성 선착순 순위표, 테스트 데이터 초기화, 안내 문구·설정 편집(목표 줄 수, 한 사람당 정답 인정 수, PIN), Apps Script URL 연결.

## 실전 연결 방법 (Apps Script 웹앱 배포)

시트·탭·기본값은 이미 만들어져 있습니다.

1. 위 **구글 시트** → `확장 프로그램` → `Apps Script`
2. `Code.gs` 내용을 지우고 이 폴더의 **`apps-script.js` 전체**를 붙여넣기 → 저장
3. `배포` → `새 배포`(이미 있으면 `배포 관리` → 수정 → 새 버전) → 유형 **웹 앱**
   - 다음 사용자로 실행: **나 (whi2hn@gmail.com)**
   - 액세스 권한: **모든 사용자**
4. 나오는 **웹 앱 URL (`…/exec`)** 복사
5. `index.html` 상단의 아래 줄에 URL을 넣고 커밋·푸시:
   ```js
   var API_URL = "https://script.google.com/macros/s/…/exec";
   ```

**`API_URL`이 비어 있으면 로컬 데모 모드**, `?demo=1`이면 실서버와 완전히 분리된 **채워진 데모 체험**으로 열립니다(이 기기 localStorage에만 저장, 샘플 12명 + 히맨).

## 구글 시트 구성 (`산타 프로젝트 빙고 DB`)

| 탭 | 열 | 설명 |
| --- | --- | --- |
| `participants` | id, name, keyword, createdAt, hobby, goal2027, greeting | 참가자. 같은 이름(공백·대소문자 무시)으로 다시 등록하면 기존 행 갱신. `keyword`는 세 문답 합본(`1. …\n2. …\n3. …`)·예전 1칸 참가자 호환용 |
| `bingos` | name, lines, completedAt | 빙고 줄 수와 목표 첫 달성 시각(선착순 순위 기준) |
| `claims` | targetId, targetName, claimantId, claimantName, claimedAt | v1.1 정답 인정 기록 — 한 대상당 최대 `maxClaims`행까지 인정 |
| `config` | key, value, updatedAt | 아래 설정 |

`config` 주요 key — 시트에서 직접 고쳐도 즉시 반영됩니다:

| key | 기본값 | 설명 |
| --- | --- | --- |
| `status` | `collecting` | `collecting`(문답 수집 중) / `playing`(빙고 진행 중) |
| `goalLines` | `2` | 목표 빙고 줄 수 (1~8) |
| `maxClaims` | `2` | v1.1 한 사람당 정답 인정 최대 인원 (0 = 제한 없음, 1~50) |
| `title` | `산타 프로젝트 빙고` | 화면 제목 |
| `subtitle` | `이름과 세 가지 질문에 짧게 답해 주세요 …` | 입장 화면 안내 문구 |
| `hints` | 4줄 | 예전 힌트 칩용(현재 화면에서는 미사용) |
| `adminPin` | `1225` | 진행자 보드 PIN (숫자 4자리) |
| `nameSalt` | 자동 생성 | 이름 해시용 솔트 — 바꾸지 마세요 |
| `epoch` | `1` | 초기화 세대 번호 — `resetAll` 때마다 +1, 참가자 폰이 자동 감지해 입장 화면으로 복귀 |

## API 요약 (`apps-script.js` v1.1)

- `GET/POST ?action=ping` — 버전·상태·참여자 수·epoch·`maxClaims`·`closed`(마감된 id 목록)
- `GET/POST ?action=board&id=…` — 다른 참가자 문답 목록 `{id, keyword, h, closed, answers:[취미, 목표, 인사]}` + 설정(제목·부제·goalLines·`maxClaims`·salt). **이름은 내려가지 않음**
- `POST register {id?, name, hobby, goal2027, greeting}` — 등록/수정 (동일 이름 갱신, 중복 방지). 예전 `{name, keyword}`도 계속 허용
- `POST verifyMatch {id, guess, claimantId}` — 정답이면 실제 표시 이름 반환 + 정답 인정 기록. 이미 정원(`maxClaims`)이 맞혔으면 `{ok:true, correct:false, closed:true}`. 같은 사람 재확인은 중복 기록 없음. `GET`은 기록하지 않음
- `POST reportBingo {id?, name, lines}` — 줄 수 기록, 목표 첫 달성 시각·선착순 순위 반환
- `POST adminData {pin}` — 전체 참가자(이름 + 3문답 + `claims`/`closed`), 달성 순위, 진행 중 목록, `maxClaims`, `claimCount`
- `POST setStatus {pin, status}` — `collecting` ↔ `playing`
- `POST resetAll {pin}` — 참가자·빙고·정답 인정 기록 전체 삭제(설정 유지, epoch +1)
- `POST saveConfig {pin, title?, subtitle?, hintsText?, goalLines?, maxClaims?, adminPin?}`

정답 확인은 `h = SHA-256(nameSalt + "|" + 정규화한 이름)` 해시로 클라이언트에서 즉시 비교하고, 맞힌 경우에만 `verifyMatch`로 표시 이름을 받아옵니다(이때 서버가 정답 인정 횟수를 기록·검증).
