/**
 * ============================================================================
 *  🎅 산타 프로젝트 빙고 DB API  v1.8
 *  Google Apps Script 웹앱 (doGet / doPost)
 *  v1.8 · 병목 제거 — 쓰기가 없는 읽기 전용 액션(ping · state · board · adminData)은 LockService.getScriptLock() 밖에서 실행.
 *         verifyMatch(인증 사진 업로드 포함)는 2단계 분리 — 사전 검증(정답 이름 매칭)과 Drive 사진 업로드(가장 느린 2~4초)는
 *         락 밖에서 병렬로, 락 안에서는 시트 재검증(중복 · maxClaims 6명 선착순 마감) + claims 행 기록(0.2초)만.
 *         락 진입 직전에 마감(closed)으로 바뀌었으면 방금 올린 고아 사진을 file.setTrashed(true) 로 정리하고 정상 closed 응답.
 *  v1.7 · 자기소개 30초 타이머 — 사람 지정 없이 순수 카운트다운 무한 반복.
 *         talk(introDuration초) → gap(introGap초) → talk … 을 introStop 할 때까지 무한 반복(자동 done 없음 · 참가자 0명도 동작).
 *         intro 객체의 id·name·nextName 은 빈 문자열, 몇 번째인지는 index(=round) 로 전달.
 *         진행자 액션 introStart · introNext · introPrev · introPause · introResume · introStop · introSetIndex · introReset (pin 필수).
 *  v1.6 · 자기소개 30초 타이머 — ping·board·adminData 응답에 intro 객체 추가(기존 필드는 그대로).
 *  v1.5 · config.presetTeams — 단체 인원 이름만 미리 적어 두면 체크인(register) · 팀 공개(assignTeam) 때
 *         그 사람의 H열(team)에 같은 조를 자동 배정한다 (H열에 이미 적힌 팀은 절대 덮어쓰지 않음).
 * ----------------------------------------------------------------------------
 *  [설치 방법]
 *   1. https://script.google.com → 새 프로젝트
 *   2. 이 파일 내용 전체를 Code.gs 에 붙여넣기 (기존 내용 지우고)
 *   3. 저장 → 배포 → 새 배포 → 유형 "웹 앱"
 *        · 설명: santa-bingo v1.5
 *        · 다음 사용자로 실행: 나 (whi2hn@gmail.com)
 *        · 액세스 권한: 모든 사용자  ← 현장에서 QR로 들어온 참가자가 쓸 수 있어야 함
 *   4. 배포 후 나오는 웹 앱 URL(…/exec)을 복사
 *   5. https://heman-hiker.github.io/He-Man/santa-bingo/?admin=1 진행자 보드의
 *      "Apps Script URL 연결" 칸에 붙여넣거나, index.html 상단 API_URL 상수에 넣고 푸시
 *   6. 코드를 고칠 때마다 배포 → 배포 관리 → 수정(새 버전)으로 버전을 올려야 반영됩니다.
 *
 *  [시트]  SPREADSHEET_ID 스프레드시트의 participants / bingos / config / claims 탭을 씁니다.
 *    · participants : id | name | keyword | createdAt | hobby | best2026 | goal2027 | team
 *                     · team     = v1.3 팀(조) 번호 1~5 (최소 5칸 오픈 시 자동 배정 · 빈 칸 = 미배정)
 *                     · hobby    = 1. 취미
 *                     · best2026 = 2. 2026년 가장 잘 한 일(기억에 남는 일)
 *                     · goal2027 = 3. 2027 목표(하고 싶은 것)
 *                     · keyword  = “1. 취미\n2. 2026년 가장 잘 한 일\n3. 2027 목표” 합본 · 기존 1칸 참가자는 keyword 하나만 있어도 그대로 읽힘
 *                     · v1.1 시트 헤더(… , hobby, goal2027, greeting)는 첫 요청 때 헤더 이름만
 *                       (… , hobby, best2026, goal2027)로 바뀝니다. 셀 데이터는 건드리지 않습니다.
 *    · bingos       : name | lines | completedAt
 *    · claims       : targetId | targetName | claimantId | claimantName | claimedAt | photo | photoId
 *                     · v1.1 정답 인정 기록 · v1.4 인증 사진(photo = 드라이브 보기 링크, photoId = 파일 ID) 추가
 *                     · v1.4: 이름을 맞혀도 인증 사진이 없으면 claim 을 기록하지 않는다(needPhoto 응답)
 *                     · 사진 파일은 드라이브 폴더 "산타 프로젝트 빙고 인증사진" 에 저장(없으면 자동 생성 · 링크 공개 시도)
 *    · config       : key | value | updatedAt
 *        - status    : collecting(키워드 수집 중) | playing(빙고 진행 중)
 *        - goalLines : 목표 빙고 줄 수 (기본 2)
 *        - title / subtitle : 화면 제목 · 안내 문구
 *        - hints     : 힌트 칩 목록 — 한 줄에 "제목 | 예시" (최대 6줄)
 *        - adminPin  : 진행자 PIN (기본 1225)
 *        - nameSalt  : 이름 해시용 솔트 (자동 생성 · 바꾸지 마세요)
 *        - epoch     : 초기화 세대 번호 (resetAll 때마다 +1)
 *        - maxClaims : 한 사람의 키워드가 정답으로 인정되는 최대 인원 (기본 6 · 0 = 제한 없음 · 1~50)
 *        - teamCount : v1.3 팀(조) 수 (기본 5 · 2~10 · 시트에서 바꿀 수 있음)
 *        - introEnabled : v1.6 자기소개 타이머 사용 (기본 1 · 0 이면 참가자 위젯 숨김)
 *        - introDuration : v1.6 자기소개 시간 초 (기본 30 · 3~180)
 *        - introGap : v1.6 다음 사람 준비 카운트다운 초 (기본 3 · 1~20)
 *        - introStatus / introIndex / introPhase / introPhaseStart / introPausedRemainMs : v1.6 타이머 런타임 상태 (서버가 자동 관리)
 *            · introStatus = idle | running | paused | done · introIndex = 1부터 · introPhase = talk | gap
 *            · introPhaseStart = 현재 단계 시작 시각(ms:로 시작하는 epoch ms) · introPausedRemainMs = 일시정지 시 남은 ms
 *        - presetTeams : v1.5 단체 인원 자동 팀 배정 명단 (기본 "" = 사용 안 함 · 재배포 없이 시트에서 고칠 수 있음)
 *            · 이름:조      예) 김민수:3, 이서연:3, 박지은:3   /   김민수=3   /   김민수: 당근
 *            · 조: 이름들   예) 3: 김민수, 이서연, 박지은   /   당근: 김민수, 이서연   (1=콩나물 2=시금치 3=당근 4=느타리버섯 5=애호박 · "3조"·"당근조" 도 가능)
 *            · 풀네임이 정확히 일치하면 매칭. 3글자 이상 한글 풀네임은 성을 뗀 이름(김민수→민수)도 매칭하되
 *              명단 전체에서 그 이름이 유일할 때만(김지은·박지은 이 있으면 "지은" 은 매칭하지 않음).
 *    탭·헤더·기본값이 없으면 첫 요청 때 자동으로 만듭니다. 헤더(1행)는 바꾸지 마세요.
 *
 *  [API]  (GET 은 읽기 전용 action 만 허용)
 *    GET/POST  action=ping&id=…     버전 · 상태 · 참여자 수 · epoch · maxClaims · closed(마감된 id 목록) · teamCount · teamMinOpened · (id 있으면) team
 *    GET/POST  action=state&id=…    v1.8 ping 과 동일한 읽기 전용 별칭 (락 없이 실행)
 *    GET/POST  action=board&id=…    다른 참가자 문답 목록 {id, keyword, h, closed, answers:[취미, 2026년 가장 잘 한 일, 2027 목표]} — 이름은 안 내려감
 *                                   + teamCount · teamMinOpened · (id 본인의) team
 *    GET/POST  action=verifyMatch&id=…&guess=…[&claimantId=…][&photo=dataURL]  정답이면 이름 반환 + 정답 인정 1회 기록
 *              · v1.8: POST 는 2단계 분리 — 사전 검증 · 사진 업로드는 락 밖(병렬) → 락 안에서 중복 · maxClaims 재검증 후 기록만
 *                      (마감 직전에 밀리면 올린 사진은 휴지통으로 정리 · GET 은 락 없이 읽기만)
 *              · v1.4: POST 에 photo(data:image/jpeg;base64,…) 가 없으면 기록하지 않고 {ok:true, correct:true, needPhoto:true, code:"need_photo"}
 *              · photo 가 있으면 드라이브에 저장 후 claims 행에 photo · photoId 기록, 응답에 photo · photoId 포함
 *              · (선착순 maxClaims명이 이미 맞혔으면 {ok:true, correct:false, closed:true} 반환 · GET 은 기록하지 않음)
 *    GET/POST  action=adminData&pin=…            전체 이름+문답(3개)+정답 인정 횟수+팀 · 빙고 달성 순위표 · teamSummary(1~teamCount조 명단·인원수, unassigned)
 *                                              · v1.4 photos(인증 사진 목록 {targetId,targetName,claimantId,claimantName,claimedAt,photo,photoId}) · photoFolderUrl
 *    POST assignTeam  {id, name?, openedCount}  v1.3 최소 5칸 오픈 확인 후 팀(1~teamCount) 배정 — 이미 있으면 기존 팀 반환
 *                                              {ok, team, teamLabel, already, teamCount} · 5칸 미만이면 {ok:false, code:"need_opened"}
 *                                              v1.5: 팀이 비어 있으면 랜덤 배정 전에 config.presetTeams 명단을 먼저 확인 → 매칭되면 그 팀 저장(preset:true)
 *    POST register    {id?, name, hobby, best2026, goal2027}  등록/수정
 *                     (v1.5: 등록하거나 team 이 빈 참가자가 다시 등록할 때 presetTeams 에 매칭되면 H열(team)에 바로 저장 · 이미 적힌 팀은 유지)
 *                     (v1.1 클라이언트의 {hobby, goal2027, greeting} 은 예전 자리 순서 그대로 받아
 *                      [취미, 2026년 가장 잘 한 일, 2027 목표] 로 저장 · 예전 단일 keyword 도 계속 허용)
 *    POST reportBingo {id?, name, lines}         빙고 줄 수 기록 · 목표 첫 달성 시각 저장
 *    POST setStatus   {pin, status}              collecting ↔ playing
 *    POST resetAll    {pin}                      참가자·빙고·정답 인정 기록 전체 삭제 (설정은 유지)
 *    POST saveConfig  {pin, title?, subtitle?, hintsText?, goalLines?, maxClaims?, adminPin?, presetTeams?, introDuration?, introGap?, introEnabled?}
 *    POST introStart {pin[, index?, restart?]}  v1.7 자기소개 시작 (idle·done → index(기본 1)부터 · paused → 재개 · running → 그대로 · 참가자 0명도 시작)
 *    POST introNext  {pin}                      다음 talk 로 (gap 중이면 그 회차 talk 바로 · talk 중이면 다음 회차 talk · idle·done 이면 1회차부터)
 *    POST introPrev  {pin}                      이전 회차 talk 로 (index > 1 이면 index-1 · 1이면 1회차 머리로)
 *    POST introPause {pin}                      일시정지 (남은 시간 보존)
 *    POST introResume {pin}                     이어서 재개
 *    POST introStop  {pin}                      종료 (introStatus=done → 참가자 위젯 사라짐)
 *    POST introSetIndex {pin, index}            지정한 회차 talk 로 이동(진행 중 · 1~9999)
 *    POST introReset {pin}                      상태 완전 초기화(idle · index 0)
 *      · 위 intro 액션들은 모두 {ok:true, intro:{…}} 로 현재 intro 상태를 돌려준다.
 *    공개 intro 객체(v1.7): {enabled, status, phase, index, round, total, id:"", name:"", nextName:"", remainMs, duration, gap, serverNowMs}
 *
 *  [정답 확인 방식]
 *    board 는 이름 대신 해시(h = SHA-256(nameSalt + "|" + 정규화한 이름))만 내려줍니다.
 *    참가자 앱은 입력한 이름을 같은 방식으로 해시해 즉시 비교(지연 0)하고,
 *    정답일 때만 verifyMatch 로 실제 표시 이름을 받아 옵니다.
 *    정규화 = 공백 제거 · 대소문자 무시 · 유니코드 NFC.
 * ============================================================================
 */

var SPREADSHEET_ID = "1QhhaeI_nPm_x1TMOTCZmRFaKHRZmtHJztIL4mdzTvsc";
var API_VERSION = "1.8";
var TZ = "Asia/Seoul";

var SHEETS = {
  participants: ["id", "name", "keyword", "createdAt", "hobby", "best2026", "goal2027", "team"],
  bingos: ["name", "lines", "completedAt"],
  claims: ["targetId", "targetName", "claimantId", "claimantName", "claimedAt", "photo", "photoId"],
  config: ["key", "value", "updatedAt"]
};

/* v1.4 · 인증 사진 저장소 (드라이브 폴더) */
var PHOTO_FOLDER_NAME = "산타 프로젝트 빙고 인증사진";
var PHOTO_MAX_BYTES = 4 * 1024 * 1024;   // 저장 허용 최대(원본 바이트) — 클라이언트는 250KB 내외로 압축해 보냄
var PHOTO_FOLDER_PROP = "SANTA_BINGO_PHOTO_FOLDER_ID";

var DEFAULT_HINTS = [
  "올해 제일 잘한 소비나 경험 | 예: 첫 등산화, 제주 여행, 안마의자",
  "나의 소소한 TMI · 특기 | 예: 커피 하루 3잔, 식물 20개 키우기, 노래방 100점",
  "내년 꼭 해보고 싶은 것 | 예: 해외여행, 10km 완주, 요리 배우기",
  "오늘 내가 착용한 포인트 | 예: 빨간 비니, 새 운동화, 산타 양말"
].join("\n");

var DEFAULT_SUBTITLE = "이름과 세 가지 질문에 짧게 답해 주세요 (취미 · 2026년 가장 잘 한 일 · 2027 목표)";

/* 예전 기본 안내 문구(v1.0 · v1.1) — 시트에 이 값이 남아 있으면 새 문구로 바꿔 내려준다 */
var LEGACY_SUBTITLES = {
  "이름과 나를 소개하는 키워드 하나만 적어 주세요": true,
  "이름과 세 가지 질문에 짧게 답해 주세요 (취미 · 2027 목표 · 인사 한마디)": true
};

var DEFAULT_MAX_CLAIMS = 6; // 한 사람당 정답 인정 제한 기본값 (히맨 님 결정 2026-12-24 4→6 · 0 = 제한 없음)
var DEFAULT_TEAM_COUNT = 5; // v1.3 팀(조) 수 기본값
var TEAM_COUNT_MIN = 2, TEAM_COUNT_MAX = 10;
var TEAM_MIN_OPENED = 5;    // 팀 공개 최소 오픈 칸 수 (v1.3)

var DEFAULT_CONFIG = {
  status: "collecting",
  goalLines: "2",
  maxClaims: String(DEFAULT_MAX_CLAIMS),
  teamCount: String(DEFAULT_TEAM_COUNT),
  title: "산타 프로젝트 빙고",
  subtitle: DEFAULT_SUBTITLE,
  hints: DEFAULT_HINTS,
  adminPin: "1225",
  nameSalt: "",
  epoch: "1",
  presetTeams: "",  /* v1.5 단체 인원 자동 팀 배정 명단 (비어 있으면 기존 랜덤 배정 그대로) */
  /* v1.6 자기소개 타이머 */
  introEnabled: "1",
  introDuration: "30",
  introGap: "3",
  introStatus: "idle",
  introIndex: "0",
  introPhase: "talk",
  introPhaseStart: "0",
  introPausedRemainMs: "0"
};

var INTRO_DURATION_DEFAULT = 30, INTRO_DURATION_MIN = 3, INTRO_DURATION_MAX = 180;
var INTRO_GAP_DEFAULT = 3, INTRO_GAP_MIN = 1, INTRO_GAP_MAX = 20;
var INTRO_MS_PREFIX = "ms:";   /* epoch ms 를 시트에서 숫자로 변환되지 않게 문자열로 적는다 */

var NAME_MAX = 20;      // 이름 최대 글자 수(코드 포인트 기준)
var KEYWORD_MAX = 30;   // 키워드 최대 글자 수 (예전 1칸 방식 호환)
var HOBBY_MAX = 20;     // 1. 취미
var BEST2026_MAX = 28;  // 2. 2026년 가장 잘 한 일(기억에 남는 일)
var GOAL2027_MAX = 28;  // 3. 2027 목표(하고 싶은 것)
var LEGACY_SLOT_MAX = 24; // v1.1 클라이언트가 보내는 예전 칸(goal2027 · greeting) 상한
var HINTS_MAX_LINES = 6;
var MAX_CLAIMS_MAX = 50; // maxClaims 상한 (0 = 제한 없음)
var TEAM_COL = 8;       // participants 탭 team 열 (id name keyword createdAt hobby best2026 goal2027 team)

/* v1.8 · LockService.getScriptLock() 을 잡지 않고 실행하는 쓰기 없는(읽기 전용) 액션 */
var LOCKLESS_ACTIONS = { ping: true, state: true, board: true, adminData: true };

/* ─────────────────────────────  진입점  ───────────────────────────── */

function doGet(e) {
  try {
    var p = (e && e.parameter) || {};
    var action = String(p.action || "");
    if (action !== "ping" && action !== "state" && action !== "board" && action !== "verifyMatch" && action !== "adminData") {
      return json_({ ok: false, error: "GET 은 읽기 전용 action(ping · state · board · verifyMatch · adminData)만 됩니다", code: "get_only" });
    }
    return json_(route_(action, p, true));
  } catch (err) {
    return json_({ ok: false, error: String((err && err.message) || err), code: "exception" });
  }
}

function doPost(e) {
  try {
    var body = {};
    if (e && e.postData && e.postData.contents) {
      try { body = JSON.parse(e.postData.contents); } catch (pe) { body = {}; }
    }
    var p = (e && e.parameter) || {};
    if (!body.action && p.action) body.action = p.action;
    var action = String(body.action || "");

    /* v1.8 · 읽기 전용 액션은 락 없이 바로 실행 — 사진 업로드·쓰기 락이 잡혀 있어도 대기열에 서지 않는다 */
    if (LOCKLESS_ACTIONS[action]) return json_(route_(action, body, false));

    /* v1.8 · verifyMatch 는 2단계 분리 — 사전검증 · 사진 업로드(락 밖) → 락 안에서 시트 재검증 + 기록만 */
    if (action === "verifyMatch") return json_(actVerifyMatchV18_(body));

    var lock = LockService.getScriptLock();
    var locked = false;
    try {
      locked = lock.tryLock(20000);
      if (!locked) lock.waitLock(10000);
    } catch (le) { locked = false; }

    var res;
    try {
      res = route_(action, body, false);
    } finally {
      if (locked) { try { lock.releaseLock(); } catch (re) {} }
    }
    return json_(res);
  } catch (err) {
    return json_({ ok: false, error: String((err && err.message) || err), code: "exception" });
  }
}

function route_(action, b, readOnly) {
  switch (action) {
    case "ping":         return actPing_(b.id);
    case "state":        return actPing_(b.id);   /* v1.8 ping 읽기 전용 별칭 */
    case "board":        return actBoard_(b.id);
    case "verifyMatch":  return actVerifyMatch_(b.id, b.guess, b.claimantId, readOnly, b.photo);
    case "adminData":    return actAdminData_(b.pin);
    case "assignTeam":   return actAssignTeam_(b);
    case "register":     return actRegister_(b);
    case "reportBingo":  return actReportBingo_(b);
    case "setStatus":    return actSetStatus_(b);
    case "resetAll":     return actResetAll_(b);
    case "saveConfig":   return actSaveConfig_(b);
    case "introStart":   return actIntroStart_(b);
    case "introNext":    return actIntroNext_(b);
    case "introPrev":    return actIntroPrev_(b);
    case "introPause":   return actIntroPause_(b);
    case "introResume":  return actIntroResume_(b);
    case "introStop":    return actIntroStop_(b);
    case "introSetIndex": return actIntroSetIndex_(b);
    case "introReset":   return actIntroReset_(b);
    default:
      return { ok: false, error: "unknown action: " + action, code: "action" };
  }
}

/* ─────────────────────────────  동작  ───────────────────────────── */

function actPing_(id) {
  var cfg = readConfig_();
  var list = readParticipants_();
  var counts = claimCounts_();
  var res = {
    ok: true, version: API_VERSION, status: cfg.status, count: list.length, goalLines: cfg.goalLines,
    title: cfg.title, epoch: cfg.epoch, maxClaims: cfg.maxClaims,
    teamCount: cfg.teamCount, teamMinOpened: TEAM_MIN_OPENED,
    closed: closedIds_(counts, cfg.maxClaims), sheetTimeZone: sheetTimeZone_(), serverTime: nowStr_()
  };
  var sid = String(id == null ? "" : id).trim();
  if (sid) {
    res.team = 0;
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === sid) { res.team = parseInt(list[i].team, 10) || 0; break; }
    }
  }
  /* v1.6 자기소개 타이머 — 조회 시점 기준으로 자동 전이(talk→gap→다음 사람→done)를 반영해 내려준다 */
  res.intro = introPayload_(cfg, list, nowMs_());
  return res;
}

function actBoard_(id) {
  var cfg = readConfig_();
  var list = readParticipants_();
  var counts = claimCounts_();
  var sid = String(id == null ? "" : id);
  var items = [];
  var myTeam = 0;
  for (var i = 0; i < list.length; i++) {
    var p = list[i];
    if (sid && p.id === sid) { myTeam = parseInt(p.team, 10) || 0; continue; }
    var c = counts[p.id] || 0;
    items.push({ id: p.id, keyword: p.keyword, h: hashName_(p.name, cfg.nameSalt), closed: isClosed_(c, cfg.maxClaims), answers: p.answers });
  }
  return {
    ok: true, version: API_VERSION, status: cfg.status, count: list.length, goalLines: cfg.goalLines,
    title: cfg.title, subtitle: cfg.subtitle, hints: hintsParse_(cfg.hints), epoch: cfg.epoch,
    maxClaims: cfg.maxClaims, closed: closedIds_(counts, cfg.maxClaims),
    teamCount: cfg.teamCount, teamMinOpened: TEAM_MIN_OPENED, team: myTeam,
    salt: cfg.nameSalt, items: items, serverTime: nowStr_(),
    intro: introPayload_(cfg, list, nowMs_())
  };
}

/*
 * 팀(조) 배정 (v1.3)
 *  - 최소 TEAM_MIN_OPENED(5)칸을 오픈(정답 인정)한 참가자에게 팀을 영구 배정한다.
 *  - 이미 team 이 있으면 다시 요청해도 바뀌지 않고 기존 팀을 돌려준다.
 *  - 현재 참가자들의 팀 분포를 세어 가장 인원이 적은 팀(들) 중 하나를 랜덤으로 뽑는다
 *    → 전체 인원을 몰라도 팀별 인원 차이가 항상 최대 1명 이내로 유지된다.
 *  - 오픈 칸 수는 claims 탭에서 claimantId = 나, targetId 가 중복되지 않는 건수로 서버가 직접 센다.
 *    (claims 에 claimantId 가 하나도 없는 아주 예전 데이터일 때만 클라이언트 openedCount 로 대체 확인)
 */
function actAssignTeam_(b) {
  var cfg = readConfig_();
  var tc = cfg.teamCount;
  var list = readParticipants_();
  var sid = String(b.id == null ? "" : b.id).trim();
  var who = null;
  for (var i = 0; i < list.length; i++) if (list[i].id === sid) { who = list[i]; break; }
  if (!who && b.name) {
    var nN = normName_(b.name);
    for (var j = 0; j < list.length; j++) if (normName_(list[j].name) === nN) { who = list[j]; break; }
  }
  if (!who) return { ok: false, code: "noid", error: "등록된 참가자를 찾을 수 없어요" };

  var cur = parseInt(who.team, 10) || 0;
  if (cur >= 1 && cur <= tc) {
    return { ok: true, team: cur, teamLabel: cur + "조", already: true, teamCount: tc };
  }

  var claims = readClaims_();
  var seen = {}, opened = 0, anyClaimant = false;
  for (var k = 0; k < claims.length; k++) {
    var cid = claims[k].claimantId, tid = claims[k].targetId;
    if (cid) anyClaimant = true;
    if (cid === who.id && tid && !seen[tid]) { seen[tid] = true; opened++; }
  }
  var clientOpened = parseInt(b.openedCount, 10) || 0;
  var enough = (opened >= TEAM_MIN_OPENED) || (clientOpened >= TEAM_MIN_OPENED && !anyClaimant);
  if (!enough) {
    return {
      ok: false, code: "need_opened",
      error: "최소 " + TEAM_MIN_OPENED + "칸을 오픈하면 팀이 공개돼요",
      opened: opened, need: TEAM_MIN_OPENED, teamCount: tc
    };
  }

  /* v1.5 · 단체 인원 자동 배정 — 팀이 비어 있으면 랜덤 배정 직전에 config.presetTeams 명단부터 확인한다.
     (체크인 후에 시트에 명단을 채워 넣어도 5칸을 여는 순간 여기서 잡힌다.) */
  var presetMap = presetParse_(cfg.presetTeams, tc);
  var presetTeam = matchPresetTeam_(who.name, presetMap);
  if (presetTeam) {
    sheet_("participants").getRange(who.row, TEAM_COL, 1, 1).setValues([[presetTeam]]);
    who.team = presetTeam;
    return { ok: true, team: presetTeam, teamLabel: presetTeam + "조", already: false, teamCount: tc,
             opened: opened, preset: true };
  }

  var counts = {};
  for (var t = 1; t <= tc; t++) counts[t] = 0;
  for (var m = 0; m < list.length; m++) {
    var pt = parseInt(list[m].team, 10) || 0;
    if (pt >= 1 && pt <= tc) counts[pt]++;
  }
  var min = Infinity;
  for (var t1 = 1; t1 <= tc; t1++) if (counts[t1] < min) min = counts[t1];
  var cands = [];
  for (var t2 = 1; t2 <= tc; t2++) if (counts[t2] === min) cands.push(t2);
  var team = cands[Math.floor(Math.random() * cands.length)];

  sheet_("participants").getRange(who.row, TEAM_COL, 1, 1).setValues([[team]]);
  who.team = team;
  return { ok: true, team: team, teamLabel: team + "조", already: false, teamCount: tc, opened: opened, counts: counts };
}

/* 진행자 보드용 팀 배정 현황 (1~teamCount조 명단·인원수 + 미배정 명단) */
function buildTeamSummary_(list, tc) {
  var teams = [];
  for (var t = 1; t <= tc; t++) teams.push({ team: t, label: t + "조", count: 0, members: [] });
  var unassigned = [];
  var assigned = 0;
  for (var i = 0; i < list.length; i++) {
    var p = list[i];
    var pt = parseInt(p.team, 10) || 0;
    if (pt >= 1 && pt <= tc) {
      teams[pt - 1].members.push({ id: p.id, name: p.name });
      teams[pt - 1].count++;
      assigned++;
    } else {
      unassigned.push({ id: p.id, name: p.name });
    }
  }
  return {
    teamCount: tc, minOpened: TEAM_MIN_OPENED, teams: teams, unassigned: unassigned,
    assignedCount: assigned, unassignedCount: unassigned.length
  };
}

/* ─────────────────────────  v1.6 · 자기소개 30초 타이머 (v1.7 무한 반복 · 사람 지정 없음)  ───────────────────────── */
/*
 * 상태 기계 (config 시트의 intro* 키에 저장) — v1.7
 *   idle ──introStart──▶ running talk(index=1) ──(introDuration초)──▶ gap(index+1) ──(introGap초)──▶ talk(index) → gap → talk …
 *   참가자 등록 순서·사람 이름과 무관하게 introStop 할 때까지 무한 반복한다 (자동 done 없음 · 참가자 0명도 동작).
 *   gap 단계의 index 는 「곧 시작할 다음 회차」 번호다 (talk 단계의 index 는 지금 진행 중인 회차 · 회차는 1부터 무한).
 *   paused 는 남은 시간(introPausedRemainMs)을 얼려 두고 introResume 에서 이어 간다.
 *   시간은 모두 서버 epoch ms(Date.now) — 참가자 폰은 serverNowMs 로 기기 시계 오차를 보정한다.
 */

function introMs_(v) {
  var n = parseInt(String(v == null ? "0" : v).replace(/[^0-9]/g, ""), 10);
  return (isNaN(n) || n < 0) ? 0 : n;
}

function introStoreMs_(ms) { return INTRO_MS_PREFIX + String(Math.max(0, Math.round(ms))); }

/* intro 상태를 config 시트에 적는다 (바뀔 때만 호출) */
function introSave_(st) {
  var now = nowStr_();
  setConfigValue_("introStatus", st.status, now);
  setConfigValue_("introIndex", String(st.index || 0), now);
  setConfigValue_("introPhase", st.phase === "gap" ? "gap" : "talk", now);
  setConfigValue_("introPhaseStart", introStoreMs_(st.phaseStart || 0), now);
  setConfigValue_("introPausedRemainMs", String(Math.max(0, Math.round(st.pausedRemainMs || 0))), now);
}

/* 상태를 nowMs 기준으로 계산만 한다 (저장 안 함). 지난 단계는 다음 단계로 자동 전이 — 상한 없이 무한 반복 */
function introAdvance_(cfg, list, nowMs) {
  var st = {
    status: cfg.intro.status, index: cfg.intro.index, phase: cfg.intro.phase === "gap" ? "gap" : "talk",
    phaseStart: cfg.intro.phaseStart, pausedRemainMs: cfg.intro.pausedRemainMs
  };
  var changed = false;
  var durMs = cfg.introDuration * 1000, gapMs = cfg.introGap * 1000;
  if (!(durMs > 0)) durMs = INTRO_DURATION_DEFAULT * 1000;
  if (!(gapMs > 0)) gapMs = INTRO_GAP_DEFAULT * 1000;
  if (st.status !== "running") {
    /* paused 면 남은 시간 그대로, idle·done 이면 0 */
    var frozen = (st.status === "paused") ? Math.min(gapMs > durMs ? gapMs : durMs, Math.max(0, st.pausedRemainMs || 0)) : 0;
    return { st: st, changed: false, remainMs: frozen };
  }
  if (!(st.index >= 1)) { st.index = 1; changed = true; }
  if (!st.phaseStart) { st.phaseStart = nowMs; changed = true; }
  var remain = 0;
  var guard = 0, cyc = durMs + gapMs;
  while (true) {
    var len = (st.phase === "gap") ? gapMs : durMs;
    var endAt = st.phaseStart + len;
    if (nowMs < endAt) { remain = endAt - nowMs; break; }
    /* talk 끝 → gap(index+1) · gap 끝 → talk(index 유지) — 무한 반복 */
    if (st.phase === "talk") { st.phase = "gap"; st.phaseStart = endAt; st.index = st.index + 1; }
    else { st.phase = "talk"; st.phaseStart = endAt; }
    changed = true;
    if (++guard > 2000) {
      /* 오래 지난 상태는 통째로 사이클 단위로 건너뛴다 (talk·gap 어느 쪽에서 출발해도 1사이클에 index +1) */
      var skip = Math.floor((nowMs - st.phaseStart) / cyc);
      if (skip > 0) { st.phaseStart += skip * cyc; st.index += skip; guard = 0; }
    }
  }
  if (remain < 0) remain = 0;
  return { st: st, changed: changed, remainMs: remain };
}

/* 자동 전이가 있었으면 LockService 안에서 최신 상태를 다시 읽어 저장한다 (조회 요청 경합 보호) */
function introAdvanceAndSave_(cfg, list, nowMs) {
  var r = introAdvance_(cfg, list, nowMs);
  if (!r.changed) return r;
  var lock = null, locked = false;
  try { lock = LockService.getScriptLock(); locked = lock.tryLock(4000); } catch (e) { locked = false; }
  if (!locked) return r;   /* 쓰기 경합 중 — 읽기 결과만 그대로 내려준다(다음 요청이 저장) */
  try {
    var cfg2 = readConfig_();
    var r2 = introAdvance_(cfg2, list, nowMs);
    if (r2.changed) introSave_(r2.st);
    return r2;
  } finally {
    try { lock.releaseLock(); } catch (e2) {}
  }
}

/* 공개용 intro 객체 (ping · board · adminData 공통) — v1.7 사람 이름 없음 · 회차(index = round)만 */
function introPayload_(cfg, list, nowMs) {
  var r = introAdvanceAndSave_(cfg, list, nowMs);
  var st = r.st;
  var active = (st.status === "running" || st.status === "paused");
  var idx = active ? st.index : (st.status === "done" ? st.index : 0);
  if (!(idx >= 1)) idx = 0;
  return {
    enabled: cfg.introEnabled !== false,
    status: st.status,
    phase: active ? (st.phase === "gap" ? "gap" : "talk") : "",
    index: idx,
    round: idx,
    total: list.length,
    id: "",
    name: "",
    nextName: "",
    remainMs: active ? Math.max(0, Math.round(r.remainMs)) : 0,
    duration: cfg.introDuration,
    gap: cfg.introGap,
    serverNowMs: nowMs
  };
}

function introPinErr_(b, cfg) {
  if (String(b.pin == null ? "" : b.pin).trim() !== String(cfg.adminPin)) {
    return { ok: false, code: "pin", error: "PIN이 맞지 않아요" };
  }
  return null;
}

function introReply_(list, nowMs) {
  var cfg = readConfig_();
  return { ok: true, intro: introPayload_(cfg, list, nowMs) };
}

function introParseRound_(v) {
  var n = parseInt(v, 10);
  return (n >= 1 && n <= 9999) ? n : 0;
}

/* 자기소개 시작 — idle·done 이면 index(기본 1)부터 · paused 면 재개 · running 이면 그대로 · restart:true 면 1회차부터 다시 · 0명도 시작 */
function actIntroStart_(b) {
  var cfg = readConfig_();
  var bad = introPinErr_(b, cfg); if (bad) return bad;
  var list = readParticipants_();
  var nowMs = nowMs_();
  var cur = introAdvance_(cfg, list, nowMs);
  var st = cur.st;
  var hasIndex = (b.index !== undefined && b.index !== null && b.index !== "");
  if (st.status === "paused" && !hasIndex && b.restart !== true) return actIntroResume_(b);
  if (st.status === "running" && !hasIndex && b.restart !== true) return introReply_(list, nowMs);
  var idx = introParseRound_(b.index);
  if (!idx) idx = 1;
  introSave_({ status: "running", index: idx, phase: "talk", phaseStart: nowMs, pausedRemainMs: 0 });
  return introReply_(list, nowMs);
}

/* 다음 talk 로 — gap 중이면 그 회차 talk 바로 · talk 중이면 다음 회차 talk · idle·done 이면 1회차부터 */
function actIntroNext_(b) {
  var cfg = readConfig_();
  var bad = introPinErr_(b, cfg); if (bad) return bad;
  var list = readParticipants_();
  var nowMs = nowMs_();
  var cur = introAdvance_(cfg, list, nowMs);
  var st = cur.st;
  if (st.status === "idle" || st.status === "done") {
    introSave_({ status: "running", index: 1, phase: "talk", phaseStart: nowMs, pausedRemainMs: 0 });
    return introReply_(list, nowMs);
  }
  var target = (st.phase === "gap") ? st.index : (st.index + 1);
  if (target < 1) target = 1;
  introSave_({ status: "running", index: target, phase: "talk", phaseStart: nowMs, pausedRemainMs: 0 });
  return introReply_(list, nowMs);
}

/* 이전 회차 talk 로 (index > 1 이면 index-1 · 1 이면 1회차 머리로) */
function actIntroPrev_(b) {
  var cfg = readConfig_();
  var bad = introPinErr_(b, cfg); if (bad) return bad;
  var list = readParticipants_();
  var nowMs = nowMs_();
  var cur = introAdvance_(cfg, list, nowMs);
  var st = cur.st;
  if (st.status === "idle") return introReply_(list, nowMs);
  var target = st.index - 1;
  if (target < 1) target = 1;
  introSave_({ status: "running", index: target, phase: "talk", phaseStart: nowMs, pausedRemainMs: 0 });
  return introReply_(list, nowMs);
}

/* 일시정지 — 지금 단계의 남은 시간을 얼려 둔다 */
function actIntroPause_(b) {
  var cfg = readConfig_();
  var bad = introPinErr_(b, cfg); if (bad) return bad;
  var list = readParticipants_();
  var nowMs = nowMs_();
  var cur = introAdvance_(cfg, list, nowMs);
  var st = cur.st;
  if (st.status !== "running") return introReply_(list, nowMs);
  var len = (st.phase === "gap") ? cfg.introGap * 1000 : cfg.introDuration * 1000;
  var remain = Math.max(0, Math.min(len, st.phaseStart + len - nowMs));
  introSave_({ status: "paused", index: st.index, phase: st.phase, phaseStart: st.phaseStart, pausedRemainMs: remain });
  return introReply_(list, nowMs);
}

/* 재개 — 얼려 둔 남은 시간부터 이어 간다 */
function actIntroResume_(b) {
  var cfg = readConfig_();
  var bad = introPinErr_(b, cfg); if (bad) return bad;
  var list = readParticipants_();
  var nowMs = nowMs_();
  var cur = introAdvance_(cfg, list, nowMs);
  var st = cur.st;
  if (st.status !== "paused") return actIntroStart_(b);
  var len = (st.phase === "gap") ? cfg.introGap * 1000 : cfg.introDuration * 1000;
  var remain = Math.max(0, Math.min(len, st.pausedRemainMs || 0));
  introSave_({ status: "running", index: st.index, phase: st.phase, phaseStart: nowMs - (len - remain), pausedRemainMs: 0 });
  return introReply_(list, nowMs);
}

/* 종료 → done (참가자 위젯·큰 화면 타이머가 멈추고 '종료' 표시) */
function actIntroStop_(b) {
  var cfg = readConfig_();
  var bad = introPinErr_(b, cfg); if (bad) return bad;
  var list = readParticipants_();
  var nowMs = nowMs_();
  var cur = introAdvance_(cfg, list, nowMs);
  var st = cur.st;
  var idx = (st.index >= 1) ? st.index : 0;
  introSave_({ status: "done", index: idx, phase: "talk", phaseStart: nowMs, pausedRemainMs: 0 });
  return introReply_(list, nowMs);
}

/* 지정한 회차 talk 로 이동 (idle·done 에서 불러도 그 회차부터 시작) */
function actIntroSetIndex_(b) {
  var cfg = readConfig_();
  var bad = introPinErr_(b, cfg); if (bad) return bad;
  var list = readParticipants_();
  var idx = introParseRound_(b.index);
  if (!idx) return { ok: false, code: "index", error: "회차는 1~9999 사이로 정해 주세요" };
  var nowMs = nowMs_();
  introSave_({ status: "running", index: idx, phase: "talk", phaseStart: nowMs, pausedRemainMs: 0 });
  return introReply_(list, nowMs);
}

/* 상태 완전 초기화 (idle · index 0) */
function actIntroReset_(b) {
  var cfg = readConfig_();
  var bad = introPinErr_(b, cfg); if (bad) return bad;
  var nowMs = nowMs_();
  introSave_({ status: "idle", index: 0, phase: "talk", phaseStart: 0, pausedRemainMs: 0 });
  return { ok: true, intro: introPayload_(readConfig_(), readParticipants_(), nowMs) };
}

/* ─────────────────────────  v1.5 · 단체 인원 자동 팀 배정 (presetTeams)  ───────────────────────── */

/* 조 번호 ↔ 비빔밥 재료 이름 (1=콩나물, 2=시금치, 3=당근, 4=느타리버섯, 5=애호박) */
var TEAM_FOOD_NAMES = { "콩나물": 1, "시금치": 2, "당근": 3, "느타리버섯": 4, "느타리": 4, "애호박": 5 };

/* "3" · "3조" · "당근" · "당근조" → 조 번호(1~teamCount). 범위 밖이거나 깨진 값이면 null */
function parseTeamSpec_(s, teamCount) {
  var t = String(s == null ? "" : s).normalize("NFC").replace(/\s+/g, "");
  if (!t) return null;
  t = t.replace(/조$/, "");
  if (/^\d+$/.test(t)) {
    var n = parseInt(t, 10);
    return (n >= 1 && n <= teamCount) ? n : null;
  }
  var ing = TEAM_FOOD_NAMES.hasOwnProperty(t) ? TEAM_FOOD_NAMES[t] : 0;
  return (ing >= 1 && ing <= teamCount) ? ing : null;
}

/* 명단에 이름 하나를 넣는다(정규화 키). 같은 이름이 서로 다른 조로 두 번 나오면 모호하므로 지운다. */
function presetAddName_(map, rawName, team) {
  var nm = String(rawName == null ? "" : rawName).replace(/\s+/g, " ").trim();
  var key = normName_(nm);
  if (!key || charLen_(key) < 2) return;   /* 빈 이름·1글자·숫자만 남는 토큰은 깨진 것으로 보고 무시 */
  if (/^\d+$/.test(key)) return;
  if (map.conflictKeys[key]) return;
  if (map.teams.hasOwnProperty(key)) {
    if (map.teams[key] !== team) {
      map.conflicts.push({ name: nm, firstTeam: map.teams[key], secondTeam: team });
      delete map.teams[key];
      map.conflictKeys[key] = true;
    }
    return;
  }
  map.teams[key] = team;
}

/*
 * config.presetTeams 문자열 → 명단 맵 (v1.5)
 *  지원 형식 (쉼표 · 세미콜론 · 줄바꿈으로 구분. 조 그룹은 한 줄에 적는다)
 *    · 이름:조    김민수:3, 이서연:3, 박지은:3   /   김민수=3   /   김민수: 당근
 *    · 조: 이름들  3: 김민수, 이서연, 박지은   /   당근: 김민수, 이서연   (1=콩나물 2=시금치 3=당근 4=느타리버섯 5=애호박 · "3조"·"당근조" 도 가능)
 *  토큰 규칙 — "A:B" 꼴에서 B 가 조(번호·재료명)이면 이름→조 쌍, B 가 조가 아니고 A 가 조이면 그 조 그룹의 시작
 *              (같은 줄의 뒤따르는 이름 토큰은 그 조). 1~teamCount 밖의 조 번호·알 수 없는 조 이름·깨진 토큰은 조용히 무시.
 *  결과: { teams:{정규화이름:조}, given:{성뗀정규화이름:{team,full,ambiguous,names}}, conflicts:[], count }
 */
function presetParse_(text, teamCount) {
  var tc = teamCount || DEFAULT_TEAM_COUNT;
  var map = { teams: {}, given: {}, conflicts: [], conflictKeys: {}, count: 0 };
  var raw = String(text == null ? "" : text).replace(/\u00a0/g, " ").replace(/\r/g, "");
  var lines = raw.split("\n");
  for (var li = 0; li < lines.length; li++) {
    var tokens = lines[li].split(/[,;，、]+/);
    var curTeam = 0;
    for (var ti = 0; ti < tokens.length; ti++) {
      var tk = tokens[ti].trim();
      if (!tk) continue;
      var cut = tk.search(/[:=：＝]/);
      if (cut >= 0) {
        var lhs = tk.slice(0, cut).trim(), rhs = tk.slice(cut + 1).trim();
        if (!lhs || !rhs) { curTeam = 0; continue; }
        var rspec = parseTeamSpec_(rhs, tc);
        if (rspec) { presetAddName_(map, lhs, rspec); curTeam = 0; continue; }   /* 김민수:3 */
        var lspec = parseTeamSpec_(lhs, tc);
        if (lspec) { curTeam = lspec; presetAddName_(map, rhs, lspec); continue; } /* 3: 김민수 */
        curTeam = 0;   /* 깨진 토큰(범위 밖 조 등)은 무시 */
        continue;
      }
      if (curTeam) presetAddName_(map, tk, curTeam);   /* "3: 김민수, 이서연" 의 뒤따르는 이름 */
    }
  }
  /* 2순위 매칭용 — 3글자 이상 한글 풀네임에서 앞 1글자(성)를 뗀 이름. 명단 전체에서 유일할 때만 매칭한다. */
  for (var k in map.teams) {
    if (!map.teams.hasOwnProperty(k)) continue;
    map.count++;
    if (charLen_(k) < 3 || !/^[가-힣]+$/.test(k)) continue;
    var given = k.slice(1);
    if (charLen_(given) < 2) continue;
    if (!map.given.hasOwnProperty(given)) {
      map.given[given] = { team: map.teams[k], full: k, ambiguous: false, names: [k] };
    } else {
      map.given[given].ambiguous = true;
      map.given[given].names.push(k);
    }
  }
  return map;
}

/*
 * 이름 → 미리 정해 둔 조 번호 (없으면 null)  (v1.5)
 *  1순위 — 정규화(앞뒤·내부 공백 제거 · 소문자 · NFC)한 입력이 명단 풀네임과 정확히 일치
 *  2순위 — 명단의 3글자 이상 한글 이름에서 성 1글자를 뗀 이름과 일치(입력 2글자 이상),
 *          단 명단 전체에서 그 성 뗀 이름이 유일(중복 없음)할 때만
 *  동명이인(김지은·박지은 → "지은")이나 명단에 없는 부분일치는 null → 랜덤/미배정으로 넘어간다.
 */
function matchPresetTeam_(name, presetMap) {
  if (!presetMap || !presetMap.teams) return null;
  var key = normName_(name);
  if (!key) return null;
  if (presetMap.teams.hasOwnProperty(key)) return presetMap.teams[key];
  if (charLen_(key) >= 2 && presetMap.given && presetMap.given.hasOwnProperty(key)) {
    var g = presetMap.given[key];
    if (g && !g.ambiguous) return g.team;
  }
  return null;
}

/* 진행자 보드 안내용 — 동명이인(성 뗀 이름 중복)·같은 이름 다른 조 충돌 목록 */
function presetConflicts_(pmap) {
  var out = [];
  if (!pmap) return out;
  for (var gk in pmap.given) {
    if (!pmap.given.hasOwnProperty(gk)) continue;
    if (pmap.given[gk] && pmap.given[gk].ambiguous) {
      out.push({ type: "given", input: gk, names: pmap.given[gk].names });
    }
  }
  for (var i = 0; i < pmap.conflicts.length; i++) {
    var c = pmap.conflicts[i];
    out.push({ type: "team", name: c.name, teams: [c.firstTeam, c.secondTeam] });
  }
  return out;
}

/*
 * 정답 확인 + 선착순 정답 인정(v1.1 → v1.4 인증 사진 필수 → v1.8 2단계 분리)
 *  - 한 사람(대상 id)의 키워드는 전체 통틀어 최대 maxClaims명까지만 정답 인정된다.
 *  - v1.4: 이름이 맞아도 인증 사진(photo, dataURL)이 없으면 claim 을 올리지 않고
 *          {ok:true, correct:true, needPhoto:true, code:"need_photo"} 로 응답한다.
 *          사진을 받으면 드라이브 폴더에 저장하고 claims 행(photo · photoId)에 기록한다.
 *  - 이미 정원이 찾은 칸은 correct:false + closed:true 로 응답한다(WRONG 과 구분).
 *  - 같은 사람이 같은 대상을 다시 확인하면 중복 기록 없이 correct:true.
 *  - GET(readOnly)은 정답 여부·마감 여부·사진 필요 여부만 확인하고 기록하지 않는다.
 *
 * v1.8 2단계 분리 (병목 제거)
 *  1) 사전 점검(락 밖 · verifyPrecheck_) — 입력 검증 · 정답 이름 매칭 · 중복/마감 확인.
 *     틀리거나 사진이 없으면 여기서 바로 끝난다 (사진 업로드조차 하지 않음).
 *  2) 사진 업로드(락 밖 · actVerifyMatchV18_) — DriveApp.createFile + setSharing (가장 느린 2~4초 구간).
 *     락을 잡지 않으므로 여러 명이 동시에 올려도 병렬로 진행된다.
 *  3) 기록(락 안, 0.2초) — claims 시트를 다시 읽어 중복 · maxClaims 재검증 → 통과할 때만 appendRow.
 *     락 진입 직전 다른 사람이 마지막 자리를 채워 마감(closed)됐다면 방금 올린 고아 사진을
 *     file.setTrashed(true) 로 정리하고 정상 closed 응답을 돌려준다 (같은 사람 중복 요청도 동일).
 */

/* 사전 점검 — 시트를 쓰지 않으므로 락 없이 실행한다. stop 이 있으면 그 응답으로 바로 반환. */
function verifyPrecheck_(id, guess, claimantId) {
  var sid = String(id == null ? "" : id);
  if (!sid) return { stop: { ok: false, code: "noid", error: "칸 정보가 없어요" } };
  var cfg = readConfig_();
  var list = readParticipants_();
  var p = null;
  for (var i = 0; i < list.length; i++) if (list[i].id === sid) { p = list[i]; break; }
  if (!p) return { stop: { ok: false, code: "noid", error: "이미 초기화된 참가자예요" } };

  var max = cfg.maxClaims;
  var cid = String(claimantId == null ? "" : claimantId).trim();
  var claims = readClaims_();
  var count = 0, already = false, alreadyPhoto = "", alreadyPhotoId = "";
  for (var j = 0; j < claims.length; j++) {
    if (claims[j].targetId !== sid) continue;
    count++;
    if (cid && claims[j].claimantId === cid) {
      already = true;
      if (!alreadyPhoto && (claims[j].photo || claims[j].photoId)) {
        alreadyPhoto = claims[j].photo || "";
        alreadyPhotoId = claims[j].photoId || "";
      }
    }
  }

  if (already) {
    return { stop: { ok: true, correct: true, name: p.name, already: true, claims: count, maxClaims: max,
                     photo: alreadyPhoto, photoId: alreadyPhotoId } };
  }
  if (max > 0 && count >= max) {
    return { stop: {
      ok: true, correct: false, closed: true, code: "closed",
      error: "이미 선착순 " + max + "명이 먼저 맞혀 마감된 칸이에요",
      claims: count, maxClaims: max
    } };
  }

  var ok = normName_(guess) === normName_(p.name) && normName_(guess) !== "";
  if (!ok) return { stop: { ok: true, correct: false, claims: count, maxClaims: max } };

  var remaining = max > 0 ? Math.max(0, max - (count + 1)) : null;
  var cname = "";
  if (cid) {
    for (var k = 0; k < list.length; k++) if (list[k].id === cid) { cname = list[k].name; break; }
  }
  return { sid: sid, p: p, cfg: cfg, max: max, cid: cid, cname: cname, count: count, remaining: remaining };
}

/* GET(읽기 전용) verifyMatch — 기록·업로드 없이 정답/마감/사진 필요 여부만 확인한다. POST 는 actVerifyMatchV18_ 로 간다 */
function actVerifyMatch_(id, guess, claimantId, readOnly, photo) {
  var pre = verifyPrecheck_(id, guess, claimantId);
  if (pre.stop) return pre.stop;
  return { ok: true, correct: true, name: pre.p.name, claims: pre.count, maxClaims: pre.max,
           remaining: pre.remaining, readonly: true, needPhoto: true };
}

/* v1.8 · POST verifyMatch — 2단계 분리(사전검증·사진 업로드 락 밖 → 시트 재검증·기록만 락 안) */
function actVerifyMatchV18_(b) {
  var id = b.id, guess = b.guess, claimantId = b.claimantId;
  var photoStr = (b.photo == null) ? "" : String(b.photo).trim();

  /* 1단계 (락 밖) — 입력 검증 · 정답 이름 매칭. 빠른 실패면 사진 업로드조차 하지 않는다. */
  var pre = verifyPrecheck_(id, guess, claimantId);
  if (pre.stop) return pre.stop;

  /* v1.4 인증 사진 필수 — 사진이 없으면 claim 을 올리지 않는다 (프론트만 우회해도 인정되지 않음) */
  if (!photoStr) {
    return { ok: true, correct: true, needPhoto: true, code: "need_photo", name: pre.p.name,
             claims: pre.count, maxClaims: pre.max, remaining: pre.remaining,
             error: "인증 사진을 올려야 정답으로 인정돼요" };
  }

  /* 2단계 (락 밖) — 인증 사진 Drive 업로드. 가장 느린 구간을 다른 요청과 병렬로 보낸다. */
  var saved = saveClaimPhoto_(photoStr, pre.p.name, pre.cname || pre.cid);
  if (!saved.ok) return { ok: false, code: "photo", error: saved.error || "인증 사진을 저장하지 못했어요. 다시 시도해 주세요" };

  /* 3단계 (락 안) — 최신 시트로 중복 · maxClaims(선착순 마감)를 다시 확인하고 통과할 때만 claims 행 기록 */
  var lock = LockService.getScriptLock();
  var locked = false;
  try {
    locked = lock.tryLock(20000);
    if (!locked) lock.waitLock(10000);
  } catch (le) { locked = false; }
  if (!locked) {
    trashClaimPhoto_(saved);
    return { ok: false, code: "busy", error: "지금 접속이 몰려요. 잠시 후 다시 시도해 주세요" };
  }
  try {
    var cfg2 = readConfig_();
    var list2 = readParticipants_();
    var p2 = null;
    for (var i = 0; i < list2.length; i++) if (list2[i].id === pre.sid) { p2 = list2[i]; break; }
    if (!p2) {
      trashClaimPhoto_(saved);
      return { ok: false, code: "noid", error: "이미 초기화된 참가자예요" };
    }
    var max2 = cfg2.maxClaims;
    var cid2 = pre.cid;
    var claims2 = readClaims_();
    var count2 = 0, already2 = false, alreadyPhoto2 = "", alreadyPhotoId2 = "";
    for (var j = 0; j < claims2.length; j++) {
      if (claims2[j].targetId !== pre.sid) continue;
      count2++;
      if (cid2 && claims2[j].claimantId === cid2) {
        already2 = true;
        if (!alreadyPhoto2 && (claims2[j].photo || claims2[j].photoId)) {
          alreadyPhoto2 = claims2[j].photo || "";
          alreadyPhotoId2 = claims2[j].photoId || "";
        }
      }
    }
    if (already2) {
      trashClaimPhoto_(saved);
      return { ok: true, correct: true, name: p2.name, already: true, claims: count2, maxClaims: max2,
               photo: alreadyPhoto2, photoId: alreadyPhotoId2 };
    }
    if (max2 > 0 && count2 >= max2) {
      trashClaimPhoto_(saved);
      return {
        ok: true, correct: false, closed: true, code: "closed",
        error: "이미 선착순 " + max2 + "명이 먼저 맞혀 마감된 칸이에요",
        claims: count2, maxClaims: max2
      };
    }
    if (!(normName_(guess) === normName_(p2.name) && normName_(guess) !== "")) {
      trashClaimPhoto_(saved);
      return { ok: true, correct: false, claims: count2, maxClaims: max2 };
    }
    var cname2 = "";
    if (cid2) {
      for (var k = 0; k < list2.length; k++) if (list2[k].id === cid2) { cname2 = list2[k].name; break; }
    }
    sheet_("claims").appendRow([pre.sid, p2.name, cid2, cname2, cellNow_(), saved.photo, saved.photoId]);
    var remaining2 = max2 > 0 ? Math.max(0, max2 - (count2 + 1)) : null;
    return { ok: true, correct: true, name: p2.name, claims: count2 + 1, maxClaims: max2, remaining: remaining2,
             photo: saved.photo, photoId: saved.photoId, photoShared: saved.shared };
  } catch (err) {
    trashClaimPhoto_(saved);
    return { ok: false, code: "exception", error: String((err && err.message) || err) };
  } finally {
    try { lock.releaseLock(); } catch (re) {}
  }
}

/* v1.8 · 락 진입 직전에 밀려난 요청이 올린 고아(참조 안 되는) 인증 사진을 휴지통으로 보낸다 */
function trashClaimPhoto_(saved) {
  if (!saved) return;
  try {
    if (saved.file && typeof saved.file.setTrashed === "function") { saved.file.setTrashed(true); return; }
    if (saved.photoId) DriveApp.getFileById(saved.photoId).setTrashed(true);
  } catch (e) {}
}

function actRegister_(b) {
  var name = cleanName_(b.name);
  if (!name) return { ok: false, code: "name", error: "이름을 입력해 주세요" };
  if (charLen_(name) > NAME_MAX) return { ok: false, code: "name_long", error: "이름은 " + NAME_MAX + "자 이하로 적어 주세요" };

  /* v1.2 문답 3개(1. 취미 · 2. 2026년 가장 잘 한 일 · 3. 2027 목표).
     · 새 클라이언트: {hobby, best2026, goal2027}
     · v1.1 클라이언트: {hobby, goal2027, greeting} — 예전 자리 순서 그대로 받아 [취미, 2026년 가장 잘 한 일, 2027 목표] 로 저장
     · v1.0 클라이언트: {keyword} 하나만 보내는 요청도 계속 받아 준다. */
  var legacyTuple = (b.best2026 === undefined && b.greeting !== undefined);
  var isNew = !legacyTuple && (b.hobby !== undefined || b.best2026 !== undefined || b.goal2027 !== undefined);
  var hobby = "", best = "", goal = "", keyword = "";
  if (isNew) {
    hobby = cleanKeyword_(b.hobby);
    best = cleanKeyword_(b.best2026);
    goal = cleanKeyword_(b.goal2027);
    if (!hobby) return { ok: false, code: "hobby", error: "1. 취미를 입력해 주세요" };
    if (!best) return { ok: false, code: "best2026", error: "2. 2026년 가장 잘 한 일(기억에 남는 일)을 입력해 주세요" };
    if (!goal) return { ok: false, code: "goal2027", error: "3. 2027 목표(하고 싶은 것)를 입력해 주세요" };
    if (charLen_(hobby) > HOBBY_MAX) return { ok: false, code: "hobby_long", error: "취미는 " + HOBBY_MAX + "자 이하로 적어 주세요" };
    if (charLen_(best) > BEST2026_MAX) return { ok: false, code: "best2026_long", error: "2026년 가장 잘 한 일은 " + BEST2026_MAX + "자 이하로 적어 주세요" };
    if (charLen_(goal) > GOAL2027_MAX) return { ok: false, code: "goal2027_long", error: "2027 목표는 " + GOAL2027_MAX + "자 이하로 적어 주세요" };
    keyword = composeKeyword_(hobby, best, goal);
  } else if (legacyTuple) {
    hobby = cleanKeyword_(b.hobby);
    best = cleanKeyword_(b.goal2027);
    goal = cleanKeyword_(b.greeting);
    if (!hobby) return { ok: false, code: "hobby", error: "1. 취미를 입력해 주세요" };
    if (!best) return { ok: false, code: "best2026", error: "2. 2026년 가장 잘 한 일(기억에 남는 일)을 입력해 주세요" };
    if (!goal) return { ok: false, code: "goal2027", error: "3. 2027 목표(하고 싶은 것)를 입력해 주세요" };
    if (charLen_(hobby) > HOBBY_MAX) return { ok: false, code: "hobby_long", error: "취미는 " + HOBBY_MAX + "자 이하로 적어 주세요" };
    if (charLen_(best) > LEGACY_SLOT_MAX) return { ok: false, code: "best2026_long", error: "2026년 가장 잘 한 일은 " + LEGACY_SLOT_MAX + "자 이하로 적어 주세요" };
    if (charLen_(goal) > LEGACY_SLOT_MAX) return { ok: false, code: "goal2027_long", error: "2027 목표는 " + LEGACY_SLOT_MAX + "자 이하로 적어 주세요" };
    keyword = composeKeyword_(hobby, best, goal);
  } else {
    keyword = cleanKeyword_(b.keyword);
    if (!keyword) return { ok: false, code: "keyword", error: "키워드를 입력해 주세요" };
    if (charLen_(keyword) > KEYWORD_MAX) return { ok: false, code: "keyword_long", error: "키워드는 " + KEYWORD_MAX + "자 이하로 적어 주세요" };
  }

  var cfg = readConfig_();
  var list = readParticipants_();
  var sh = sheet_("participants");
  var now = nowStr_();
  var wantId = String(b.id == null ? "" : b.id);
  var nN = normName_(name);

  var byId = null, byName = null;
  for (var i = 0; i < list.length; i++) {
    if (wantId && list[i].id === wantId) byId = list[i];
    if (normName_(list[i].name) === nN) byName = list[i];
  }

  var target = byId || byName;
  /* 내 id 로 들어왔는데 이름을 이미 있는 다른 사람 이름으로 바꾼 경우 → 그 이름의 행을 쓴다(중복 방지) */
  if (byId && byName && byName.id !== byId.id) target = byName;

  var out = { ok: true, name: name, keyword: keyword, hobby: hobby, best2026: best, goal2027: goal,
              answers: ((isNew || legacyTuple) ? [hobby, best, goal] : []), epoch: cfg.epoch };
  if (target) {
    sh.getRange(target.row, 2, 1, 2).setValues([[name, keyword]]);
    sh.getRange(target.row, 5, 1, 3).setValues([[hobby, best, goal]]);
    /* v1.5 · team 이 비어 있으면 presetTeams 로 자동 배정. H열에 이미 적힌 팀(수동 지정 포함)은 절대 덮어쓰지 않는다. */
    var curTeam = parseInt(target.team, 10) || 0;
    if (!(curTeam >= 1 && curTeam <= cfg.teamCount)) {
      var presetTeam = matchPresetTeam_(name, presetParse_(cfg.presetTeams, cfg.teamCount));
      if (presetTeam) {
        sh.getRange(target.row, TEAM_COL, 1, 1).setValues([[presetTeam]]);
        curTeam = presetTeam;
        out.preset = true;
      }
    }
    out.id = target.id; out.updated = true; out.createdAt = target.createdAt; out.count = list.length;
    out.team = curTeam;
    return out;
  }

  var id = "p" + Date.now().toString(36) + Math.floor(Math.random() * 46656).toString(36);
  /* v1.5 · 신규 등록 — presetTeams 에 매칭되면 H열(team)에 바로 저장 */
  var newTeam = matchPresetTeam_(name, presetParse_(cfg.presetTeams, cfg.teamCount)) || 0;
  sh.appendRow([id, name, keyword, cellNow_(), hobby, best, goal, newTeam ? newTeam : ""]);
  out.id = id; out.updated = false; out.createdAt = now; out.count = list.length + 1;
  out.team = newTeam;
  if (newTeam) out.preset = true;
  return out;
}

function actReportBingo_(b) {
  var cfg = readConfig_();
  var goal = cfg.goalLines;
  var list = readParticipants_();
  var who = null;
  var wantId = String(b.id == null ? "" : b.id);
  var nN = normName_(b.name);
  for (var i = 0; i < list.length; i++) {
    if (wantId && list[i].id === wantId) { who = list[i]; break; }
  }
  if (!who && nN) {
    for (var j = 0; j < list.length; j++) if (normName_(list[j].name) === nN) { who = list[j]; break; }
  }
  if (!who) return { ok: false, code: "noid", error: "등록된 참가자를 찾을 수 없어요" };

  var lines = Math.max(0, Math.min(8, parseInt(b.lines, 10) || 0));
  var sh = sheet_("bingos");
  var last = sh.getLastRow();
  var rows = last >= 2 ? sh.getRange(2, 1, last - 1, 3).getValues() : [];
  var targetRow = 0, curLines = 0, curDone = "";
  var whoNorm = normName_(who.name);
  for (var r = 0; r < rows.length; r++) {
    if (normName_(rows[r][0]) === whoNorm) {
      targetRow = r + 2;
      curLines = parseInt(rows[r][1], 10) || 0;
      curDone = fmtTime_(rows[r][2]);
      break;
    }
  }

  var now = nowStr_();
  var newLines = Math.max(lines, curLines);
  var done = curDone;
  if (!done && newLines >= goal) done = now;
  var doneCell = done ? (CELL_TS_PREFIX + done) : "";
  if (targetRow) sh.getRange(targetRow, 1, 1, 3).setValues([[who.name, newLines, doneCell]]);
  else sh.appendRow([who.name, newLines, doneCell]);

  /* 달성 순위(선착순) — completedAt 오름차순, 같으면 시트 행 순서 */
  var last2 = sh.getLastRow();
  var rows2 = last2 >= 2 ? sh.getRange(2, 1, last2 - 1, 3).getValues() : [];
  var achievers = [];
  for (var k = 0; k < rows2.length; k++) {
    var dn = fmtTime_(rows2[k][2]);
    if (!dn) continue;
    achievers.push({ name: String(rows2[k][0] || ""), done: dn, _i: k });
  }
  achievers.sort(function (a, c) { return a.done < c.done ? -1 : a.done > c.done ? 1 : a._i - c._i; });
  var rank = 0;
  for (var q = 0; q < achievers.length; q++) if (normName_(achievers[q].name) === whoNorm) { rank = q + 1; break; }

  return {
    ok: true, name: who.name, lines: newLines, goalLines: goal,
    completedAt: done, rank: rank, achievers: achievers.length
  };
}

function actAdminData_(pin) {
  var cfg = readConfig_();
  if (String(pin == null ? "" : pin).trim() !== String(cfg.adminPin)) {
    return { ok: false, code: "pin", error: "PIN이 맞지 않아요" };
  }
  var list = readParticipants_();
  var counts = claimCounts_();
  var claims = readClaims_();
  var participants = [];
  for (var i = 0; i < list.length; i++) {
    var c = counts[list[i].id] || 0;
    participants.push({
      id: list[i].id, name: list[i].name, keyword: list[i].keyword, createdAt: list[i].createdAt,
      hobby: list[i].hobby, best2026: list[i].best2026, goal2027: list[i].goal2027, answers: list[i].answers,
      claims: c, closed: isClosed_(c, cfg.maxClaims), team: parseInt(list[i].team, 10) || 0
    });
  }
  var bsh = sheet_("bingos");
  var last = bsh.getLastRow();
  var rows = last >= 2 ? bsh.getRange(2, 1, last - 1, 3).getValues() : [];
  var achievers = [], progress = [];
  for (var r = 0; r < rows.length; r++) {
    var nm = String(rows[r][0] == null ? "" : rows[r][0]).trim();
    if (!nm) continue;
    var ln = parseInt(rows[r][1], 10) || 0;
    var dn = fmtTime_(rows[r][2]);
    if (dn) achievers.push({ name: nm, lines: ln, completedAt: dn, _i: r });
    else progress.push({ name: nm, lines: ln });
  }
  achievers.sort(function (a, b) { return a.completedAt < b.completedAt ? -1 : a.completedAt > b.completedAt ? 1 : a._i - b._i; });
  for (var k = 0; k < achievers.length; k++) { achievers[k].rank = k + 1; delete achievers[k]._i; }
  progress.sort(function (a, b) { return b.lines - a.lines; });

  /* v1.4 · 인증 사진 목록 (사진을 남긴 정답 인정 기록) + 드라이브 폴더 링크 */
  var photos = [];
  for (var ci = 0; ci < claims.length; ci++) {
    var cl = claims[ci];
    if (!cl.photo && !cl.photoId) continue;
    photos.push({
      targetId: cl.targetId, targetName: cl.targetName, claimantId: cl.claimantId,
      claimantName: cl.claimantName, claimedAt: cl.claimedAt, photo: cl.photo, photoId: cl.photoId
    });
  }
  var pf = photoFolderInfo_();

  /* v1.5 · 단체 인원 자동 배정 현황 (기존 필드는 그대로, 새 필드만 추가) */
  var presetMap = presetParse_(cfg.presetTeams, cfg.teamCount);

  return {
    ok: true, version: API_VERSION, status: cfg.status, count: list.length, goalLines: cfg.goalLines,
    maxClaims: cfg.maxClaims, claimCount: claims.length,
    teamCount: cfg.teamCount, teamMinOpened: TEAM_MIN_OPENED,
    teamSummary: buildTeamSummary_(list, cfg.teamCount),
    title: cfg.title, subtitle: cfg.subtitle, hints: hintsParse_(cfg.hints), hintsText: cfg.hints,
    epoch: cfg.epoch, participants: participants, achievers: achievers, progress: progress,
    photos: photos, photoFolderUrl: pf.photoFolderUrl, photoFolderId: pf.photoFolderId,
    presetTeams: cfg.presetTeams, presetCount: presetMap.count, presetConflicts: presetConflicts_(presetMap),
    intro: introPayload_(cfg, list, nowMs_()),
    serverTime: nowStr_()
  };
}

function actSetStatus_(b) {
  var cfg = readConfig_();
  if (String(b.pin == null ? "" : b.pin).trim() !== String(cfg.adminPin)) {
    return { ok: false, code: "pin", error: "PIN이 맞지 않아요" };
  }
  var st = String(b.status || "").trim();
  if (st !== "collecting" && st !== "playing") return { ok: false, code: "status", error: "status 는 collecting 또는 playing" };
  var now = nowStr_();
  setConfigValue_("status", st, now);
  return { ok: true, status: st, updatedAt: now };
}

function actResetAll_(b) {
  var cfg = readConfig_();
  if (String(b.pin == null ? "" : b.pin).trim() !== String(cfg.adminPin)) {
    return { ok: false, code: "pin", error: "PIN이 맞지 않아요" };
  }
  var psh = sheet_("participants");
  var pLast = psh.getLastRow();
  var nP = readParticipants_().length;
  if (pLast >= 2) psh.getRange(2, 1, pLast - 1, SHEETS.participants.length).clearContent();
  var bsh = sheet_("bingos");
  var bLast = bsh.getLastRow();
  var nB = 0;
  if (bLast >= 2) {
    var bvals = bsh.getRange(2, 1, bLast - 1, 1).getValues();
    for (var bi = 0; bi < bvals.length; bi++) if (String(bvals[bi][0] || "").trim()) nB++;
    bsh.getRange(2, 1, bLast - 1, SHEETS.bingos.length).clearContent();
  }

  var epoch = String((parseInt(cfg.epoch, 10) || 1) + 1);
  var now = nowStr_();
  /* 정답 인정 기록도 함께 초기화 (epoch 상승으로 참가자 폰도 새 판으로 복귀) */
  var csh = sheet_("claims");
  var cLast = csh.getLastRow();
  var nC = readClaims_().length;
  if (cLast >= 2) csh.getRange(2, 1, cLast - 1, SHEETS.claims.length).clearContent();
  setConfigValue_("epoch", epoch, now);
  setConfigValue_("status", "collecting", now);
  /* v1.6 자기소개 타이머도 처음 상태로 */
  introSave_({ status: "idle", index: 0, phase: "talk", phaseStart: 0, pausedRemainMs: 0 });
  return { ok: true, clearedParticipants: nP, clearedBingos: nB, clearedClaims: nC, epoch: epoch, status: "collecting" };
}

function actSaveConfig_(b) {
  var cfg = readConfig_();
  if (String(b.pin == null ? "" : b.pin).trim() !== String(cfg.adminPin)) {
    return { ok: false, code: "pin", error: "PIN이 맞지 않아요" };
  }
  var now = nowStr_();
  var out = {};

  if (b.title !== undefined) {
    var t = cleanKeyword_(b.title);
    if (!t) return { ok: false, code: "title", error: "제목을 비울 수 없어요" };
    if (charLen_(t) > 40) return { ok: false, code: "title_long", error: "제목은 40자 이하로 적어 주세요" };
    setConfigValue_("title", t, now); out.title = t;
  }
  if (b.subtitle !== undefined) {
    var st = cleanKeyword_(b.subtitle);
    if (charLen_(st) > 80) return { ok: false, code: "subtitle_long", error: "안내 문구는 80자 이하로 적어 주세요" };
    setConfigValue_("subtitle", st, now); out.subtitle = st;
  }
  if (b.hintsText !== undefined) {
    var lines = String(b.hintsText == null ? "" : b.hintsText).replace(/\r/g, "").split("\n");
    var clean = [];
    for (var i = 0; i < lines.length; i++) {
      var ln = lines[i].trim();
      if (!ln) continue;
      if (charLen_(ln) > 90) return { ok: false, code: "hints_long", error: "힌트 한 줄은 90자 이하로 적어 주세요" };
      clean.push(ln);
    }
    if (clean.length > HINTS_MAX_LINES) clean = clean.slice(0, HINTS_MAX_LINES);
    var ht = clean.join("\n") || DEFAULT_HINTS;
    setConfigValue_("hints", ht, now); out.hintsText = ht; out.hints = hintsParse_(ht);
  }
  if (b.goalLines !== undefined) {
    var g = parseInt(b.goalLines, 10);
    if (!(g >= 1 && g <= 8)) return { ok: false, code: "goal", error: "목표 줄 수는 1~8 사이로 정해 주세요" };
    setConfigValue_("goalLines", String(g), now); out.goalLines = g;
  }
  if (b.maxClaims !== undefined) {
    var mc = parseInt(b.maxClaims, 10);
    if (isNaN(mc) || mc < 0 || mc > MAX_CLAIMS_MAX) return { ok: false, code: "maxClaims", error: "한 사람당 정답 인정 횟수는 0~" + MAX_CLAIMS_MAX + " 사이로 정해 주세요 (0 = 제한 없음)" };
    setConfigValue_("maxClaims", String(mc), now); out.maxClaims = mc;
  }
  if (b.adminPin !== undefined) {
    var pn = String(b.adminPin == null ? "" : b.adminPin).trim();
    if (!/^\d{4}$/.test(pn)) return { ok: false, code: "pin_format", error: "PIN은 숫자 4자리로 정해 주세요" };
    setConfigValue_("adminPin", pn, now); out.adminPin = pn;
  }
  if (b.presetTeams !== undefined) {
    /* v1.5 · 단체 인원 자동 팀 배정 명단 (줄바꿈 유지 · 빈 문자열이면 해제) */
    var ptx = String(b.presetTeams == null ? "" : b.presetTeams).replace(/\r/g, "").trim();
    if (charLen_(ptx) > 5000) return { ok: false, code: "presetTeams_long", error: "presetTeams 는 5000자 이하로 적어 주세요" };
    setConfigValue_("presetTeams", ptx, now); out.presetTeams = ptx;
  }
  /* v1.6 · 자기소개 타이머 설정 */
  if (b.introDuration !== undefined) {
    var idur = parseInt(b.introDuration, 10);
    if (isNaN(idur) || idur < INTRO_DURATION_MIN || idur > INTRO_DURATION_MAX) return { ok: false, code: "introDuration", error: "자기소개 시간은 " + INTRO_DURATION_MIN + "~" + INTRO_DURATION_MAX + "초로 정해 주세요" };
    setConfigValue_("introDuration", String(idur), now); out.introDuration = idur;
  }
  if (b.introGap !== undefined) {
    var igap = parseInt(b.introGap, 10);
    if (isNaN(igap) || igap < INTRO_GAP_MIN || igap > INTRO_GAP_MAX) return { ok: false, code: "introGap", error: "다음 사람 준비 시간은 " + INTRO_GAP_MIN + "~" + INTRO_GAP_MAX + "초로 정해 주세요" };
    setConfigValue_("introGap", String(igap), now); out.introGap = igap;
  }
  if (b.introEnabled !== undefined) {
    var ies = String(b.introEnabled).trim().toLowerCase();
    var ie = (b.introEnabled === true || ies === "1" || ies === "true" || ies === "on") ? "1" : "0";
    setConfigValue_("introEnabled", ie, now); out.introEnabled = (ie === "1");
  }
  return { ok: true, config: out };
}

/* ─────────────────────────────  시트 유틸  ───────────────────────────── */

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function nowStr_() {
  return Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd HH:mm:ss");
}

/* 시트에 시각을 적을 때 앞에 붙이는 보이지 않는 문자(U+200B).
   시트 시간대가 Etc/GMT 라 "2026-12-24 14:43:42" 문자열을 날짜로 자동 변환해 버리는 문제를 막는다.
   (날짜로 바뀌면 읽을 때 시간대 계산으로 +9시간 밀림) fmtTime_ 이 앞의 문자를 떼고 돌려준다. */
var CELL_TS_PREFIX = "\u200B";
function cellNow_() { return CELL_TS_PREFIX + nowStr_(); }

/* 시트에 "yyyy-MM-dd HH:mm:ss" 문자열로 적은 시각은 그대로 읽으면 문자열이지만,
   시트가 날짜로 자동 인식하면 Date 로 돌아온다. 이때 시트 시간대(예: Etc/GMT)로 다시 포맷하면
   적어 둔 문자열 그대로 복원된다. (Asia/Seoul 로 포맷하면 시트 시간대에 따라 +9시간 밀림) */
var __sheetTz = "";
function sheetTimeZone_() {
  if (!__sheetTz) { try { __sheetTz = ss_().getSpreadsheetTimeZone() || TZ; } catch (e) { __sheetTz = TZ; } }
  return __sheetTz;
}

function fmtTime_(v) {
  if (v === null || v === undefined || v === "") return "";
  if (Object.prototype.toString.call(v) === "[object Date]") {
    return Utilities.formatDate(v, sheetTimeZone_(), "yyyy-MM-dd HH:mm:ss");
  }
  var s = String(v).trim();
  if (s.charAt(0) === CELL_TS_PREFIX) s = s.slice(1);
  return s;
}

function charLen_(s) {
  return Array.from(String(s == null ? "" : s)).length;
}

function cleanName_(s) {
  return String(s == null ? "" : s).replace(/\s+/g, " ").trim();
}

function cleanKeyword_(s) {
  return String(s == null ? "" : s).replace(/\s+/g, " ").trim();
}

function normName_(s) {
  return String(s == null ? "" : s).normalize("NFC").toLowerCase().replace(/\s+/g, "");
}

function hashName_(name, salt) {
  var raw = String(salt) + "|" + normName_(name);
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, raw, Utilities.Charset.UTF_8);
  var hex = "";
  for (var i = 0; i < bytes.length; i++) {
    var b = bytes[i] & 0xff;
    hex += (b < 16 ? "0" : "") + b.toString(16);
  }
  return hex;
}

function randomSalt_() {
  var chars = "0123456789abcdef";
  var s = "";
  for (var i = 0; i < 32; i++) s += chars.charAt(Math.floor(Math.random() * 16));
  return s;
}

function ss_() { return SpreadsheetApp.openById(SPREADSHEET_ID); }

function sheet_(name) {
  var ss = ss_();
  var sh = ss.getSheetByName(name);
  if (sh) return sh;
  sh = ss.insertSheet(name);
  var hs = (SHEETS[name] || []).slice();
  if (hs.length) {
    sh.getRange(1, 1, 1, hs.length).setValues([hs]);
    sh.getRange(1, 1, 1, hs.length).setFontWeight("bold");
    sh.setFrozenRows(1);
  }
  return sh;
}

function configRows_() {
  var sh = sheet_("config");
  var last = sh.getLastRow();
  if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, 3).getValues();
}

function ensureAllSheets_() {
  sheet_("participants");
  sheet_("bingos");
  sheet_("config");
  sheet_("claims");
  ensureClaimsHeader_();
}

/* config 탭을 key → value 맵으로 읽고, 빠진 기본값은 채워 넣는다. */
function readConfig_() {
  ensureAllSheets_();
  var sh = sheet_("config");
  var rows = configRows_();
  var map = {}, rowOf = {};
  for (var i = 0; i < rows.length; i++) {
    var k = String(rows[i][0] == null ? "" : rows[i][0]).trim();
    if (!k) continue;
    map[k] = String(rows[i][1] == null ? "" : rows[i][1]);
    rowOf[k] = i + 2;
  }
  var now = nowStr_();
  var needWrite = [];
  for (var dk in DEFAULT_CONFIG) {
    if (!DEFAULT_CONFIG.hasOwnProperty(dk)) continue;
    var missing = (map[dk] === undefined);
    if (dk === "nameSalt" && !map[dk]) missing = true;
    if (dk === "hints" && !map[dk]) missing = true;
    if (dk === "status" && map[dk] !== "collecting" && map[dk] !== "playing") missing = true;
    if (missing) {
      var v = DEFAULT_CONFIG[dk];
      if (dk === "nameSalt") v = map[dk] || randomSalt_();
      map[dk] = v;
      needWrite.push([dk, v]);
    }
  }
  for (var w = 0; w < needWrite.length; w++) {
    var key = needWrite[w][0], val = needWrite[w][1];
    if (rowOf[key]) sh.getRange(rowOf[key], 2, 1, 2).setValues([[val, now]]);
    else sh.appendRow([key, val, now]);
  }

  var goal = parseInt(map.goalLines, 10);
  if (!(goal >= 1 && goal <= 8)) goal = 2;
  var maxClaims = parseInt(map.maxClaims, 10);
  if (isNaN(maxClaims) || maxClaims < 0 || maxClaims > MAX_CLAIMS_MAX) maxClaims = DEFAULT_MAX_CLAIMS;
  var teamCount = parseInt(map.teamCount, 10);
  if (isNaN(teamCount) || teamCount < TEAM_COUNT_MIN || teamCount > TEAM_COUNT_MAX) teamCount = DEFAULT_TEAM_COUNT;
  var subtitle = map.subtitle === undefined ? DEFAULT_SUBTITLE : map.subtitle;
  /* 예전 기본 안내 문구(v1.0 · v1.1)는 시트 값을 건드리지 않고 새 문구로 바꿔 내린다 */
  if (LEGACY_SUBTITLES[String(subtitle).trim()]) subtitle = DEFAULT_SUBTITLE;
  /* v1.6 자기소개 타이머 설정 · 런타임 상태 */
  var iDur = parseInt(map.introDuration, 10);
  if (isNaN(iDur) || iDur < INTRO_DURATION_MIN || iDur > INTRO_DURATION_MAX) iDur = INTRO_DURATION_DEFAULT;
  var iGap = parseInt(map.introGap, 10);
  if (isNaN(iGap) || iGap < INTRO_GAP_MIN || iGap > INTRO_GAP_MAX) iGap = INTRO_GAP_DEFAULT;
  var iEnRaw = String(map.introEnabled == null ? "1" : map.introEnabled).trim().toLowerCase();
  var iStatus = String(map.introStatus == null ? "idle" : map.introStatus).trim();
  if (iStatus !== "running" && iStatus !== "paused" && iStatus !== "done") iStatus = "idle";
  var iPhase = String(map.introPhase == null ? "talk" : map.introPhase).trim() === "gap" ? "gap" : "talk";
  var iIndex = parseInt(String(map.introIndex == null ? "0" : map.introIndex).replace(/[^0-9]/g, ""), 10);
  if (isNaN(iIndex) || iIndex < 0) iIndex = 0;
  var iStart = parseInt(String(map.introPhaseStart == null ? "0" : map.introPhaseStart).replace(/[^0-9]/g, ""), 10);
  if (isNaN(iStart) || iStart < 0) iStart = 0;
  var iPaused = parseInt(String(map.introPausedRemainMs == null ? "0" : map.introPausedRemainMs).replace(/[^0-9]/g, ""), 10);
  if (isNaN(iPaused) || iPaused < 0) iPaused = 0;
  return {
    status: map.status === "playing" ? "playing" : "collecting",
    goalLines: goal,
    maxClaims: maxClaims,
    teamCount: teamCount,
    title: map.title || DEFAULT_CONFIG.title,
    subtitle: subtitle,
    hints: map.hints || DEFAULT_HINTS,
    adminPin: String(map.adminPin || DEFAULT_CONFIG.adminPin),
    nameSalt: String(map.nameSalt || ""),
    epoch: String(map.epoch || "1"),
    presetTeams: String(map.presetTeams == null ? "" : map.presetTeams),
    introEnabled: !(iEnRaw === "0" || iEnRaw === "false" || iEnRaw === "off"),
    introDuration: iDur,
    introGap: iGap,
    intro: { status: iStatus, index: iIndex, phase: iPhase, phaseStart: iStart, pausedRemainMs: iPaused }
  };
}

function nowMs_() { return Date.now(); }

function setConfigValue_(key, value, now) {
  var sh = sheet_("config");
  var rows = configRows_();
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][0] == null ? "" : rows[i][0]).trim() === key) {
      sh.getRange(i + 2, 2, 1, 2).setValues([[value, now || nowStr_()]]);
      return;
    }
  }
  sh.appendRow([key, value, now || nowStr_()]);
}

function readParticipants_() {
  ensureParticipantHeader_();
  var sh = sheet_("participants");
  var last = sh.getLastRow();
  if (last < 2) return [];
  var vals = sh.getRange(2, 1, last - 1, SHEETS.participants.length).getValues();
  var out = [];
  for (var i = 0; i < vals.length; i++) {
    var id = String(vals[i][0] == null ? "" : vals[i][0]).trim();
    var name = String(vals[i][1] == null ? "" : vals[i][1]).trim();
    var keyword = String(vals[i][2] == null ? "" : vals[i][2]).trim();
    if (!id && !name && !keyword) continue;
    /* v1.2 문답 3열(hobby · best2026 · goal2027) — 예전 1칸 행은 비어 있어서 answers=[] (keyword 로 표시) */
    var hobby = String(vals[i][4] == null ? "" : vals[i][4]).trim();
    var best = String(vals[i][5] == null ? "" : vals[i][5]).trim();
    var goal = String(vals[i][6] == null ? "" : vals[i][6]).trim();
    var answers = (hobby || best || goal) ? [hobby, best, goal] : [];
    /* v1.3 team 열 — 숫자면 팀 번호, 빈 칸이면 0(미배정) */
    var team = parseInt(vals[i][7], 10) || 0;
    out.push({
      row: i + 2, id: id, name: name, keyword: keyword, createdAt: fmtTime_(vals[i][3]),
      hobby: hobby, best2026: best, goal2027: goal, answers: answers, team: team
    });
  }
  return out;
}

/* v1.2 문답 합본 문자열 — keyword 열·예전 client 표시용 */
function composeKeyword_(hobby, best, goal) {
  return "1. " + hobby + "\n2. " + best + "\n3. " + goal;
}

/* 1행 헤더를 v1.3 형식으로 맞춘다. 셀 데이터는 건드리지 않는다.
   · 기존 4열 시트(v1.0: id·name·keyword·createdAt) → 빈 5~8열 헤더 추가
   · v1.1 시트(… hobby · goal2027 · greeting) → 6열 goal2027→best2026, 7열 greeting→goal2027 로 이름만 교체
   · 8열 team 헤더가 없으면 추가 (기존 7열 시트의 team 셀은 비어 있어 미배정으로 읽힘) */
var __participantHeaderChecked = false;
function ensureParticipantHeader_() {
  if (__participantHeaderChecked) return;
  __participantHeaderChecked = true;
  var hs = SHEETS.participants;
  var sh = sheet_("participants");
  var cur = sh.getRange(1, 1, 1, hs.length).getValues()[0];
  var need = false, write = [];
  for (var i = 0; i < hs.length; i++) {
    var v = String(cur[i] == null ? "" : cur[i]).trim();
    if (!v) { write.push(hs[i]); need = true; continue; }
    if (i === 5 && v === "goal2027") { write.push("best2026"); need = true; continue; }
    if (i === 6 && v === "greeting") { write.push("goal2027"); need = true; continue; }
    write.push(cur[i]);
  }
  if (!need) return;
  sh.getRange(1, 1, 1, hs.length).setValues([write]);
  sh.getRange(1, 1, 1, hs.length).setFontWeight("bold");
}

/* ─────────────────────────────  정답 인정 기록 (v1.1 · v1.4 인증 사진)  ───────────────────────────── */

/* claims 1행 헤더를 v1.4 형식(photo · photoId)으로 맞춘다. 기존 5열 시트에는 빈 6~7열 헤더만 추가한다. */
var __claimsHeaderChecked = false;
function ensureClaimsHeader_() {
  if (__claimsHeaderChecked) return;
  __claimsHeaderChecked = true;
  var hs = SHEETS.claims;
  var sh = sheet_("claims");
  var cur = sh.getRange(1, 1, 1, hs.length).getValues()[0];
  var need = false, write = [];
  for (var i = 0; i < hs.length; i++) {
    var v = String(cur[i] == null ? "" : cur[i]).trim();
    if (!v) { write.push(hs[i]); need = true; continue; }
    write.push(cur[i]);
  }
  if (!need) return;
  sh.getRange(1, 1, 1, hs.length).setValues([write]);
  sh.getRange(1, 1, 1, hs.length).setFontWeight("bold");
}

function readClaims_() {
  ensureClaimsHeader_();
  var sh = sheet_("claims");
  var last = sh.getLastRow();
  if (last < 2) return [];
  var vals = sh.getRange(2, 1, last - 1, SHEETS.claims.length).getValues();
  var out = [];
  for (var i = 0; i < vals.length; i++) {
    var tid = String(vals[i][0] == null ? "" : vals[i][0]).trim();
    var cid = String(vals[i][2] == null ? "" : vals[i][2]).trim();
    if (!tid && !cid) continue;
    out.push({
      targetId: tid, targetName: String(vals[i][1] == null ? "" : vals[i][1]).trim(),
      claimantId: cid, claimantName: String(vals[i][3] == null ? "" : vals[i][3]).trim(),
      claimedAt: fmtTime_(vals[i][4]),
      photo: String(vals[i][5] == null ? "" : vals[i][5]).trim(),
      photoId: String(vals[i][6] == null ? "" : vals[i][6]).trim()
    });
  }
  return out;
}

/* ─────────────────────────────  인증 사진 저장 (v1.4 · Google Drive)  ───────────────────────────── */

/* 드라이브 폴더 "산타 프로젝트 빙고 인증사진" 을 찾거나 만들고(스크립트 속성에 ID 저장) 반환 */
function ensurePhotoFolder_() {
  var props = null, id = "";
  try { props = PropertiesService.getScriptProperties(); id = props.getProperty(PHOTO_FOLDER_PROP) || ""; } catch (e) {}
  if (id) {
    try { var f0 = DriveApp.getFolderById(id); if (f0 && !f0.isTrashed()) return f0; } catch (e) {}
  }
  var it = DriveApp.getFoldersByName(PHOTO_FOLDER_NAME);
  var folder = it.hasNext() ? it.next() : DriveApp.createFolder(PHOTO_FOLDER_NAME);
  try { folder.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) {}
  try { if (props) props.setProperty(PHOTO_FOLDER_PROP, folder.getId()); } catch (e) {}
  return folder;
}

/* 진행자 보드용 드라이브 폴더 링크 (사진이 아직 없어도 폴더를 찾을 수 있으면 링크 제공) */
function photoFolderInfo_() {
  try {
    var props = PropertiesService.getScriptProperties();
    var id = props.getProperty(PHOTO_FOLDER_PROP) || "";
    if (id) {
      try { var f0 = DriveApp.getFolderById(id); if (f0 && !f0.isTrashed()) return { photoFolderId: id, photoFolderUrl: f0.getUrl() }; } catch (e) {}
    }
    var it = DriveApp.getFoldersByName(PHOTO_FOLDER_NAME);
    if (it.hasNext()) { var f = it.next(); return { photoFolderId: f.getId(), photoFolderUrl: f.getUrl() }; }
  } catch (e) {}
  return { photoFolderId: "", photoFolderUrl: "" };
}

/* dataURL(data:image/jpeg;base64,…) → 드라이브에 파일 저장 · 공유(링크 보기) 시도 → { ok, photo, photoId, shared } */
function saveClaimPhoto_(dataUrl, targetName, byName) {
  var m = /^data:image\/(jpeg|jpg|png|webp);base64,([\s\S]+)$/i.exec(String(dataUrl || "").trim());
  if (!m) return { ok: false, error: "인증 사진 형식이 올바르지 않아요" };
  var ext = m[1].toLowerCase(); if (ext === "jpeg") ext = "jpg";
  var b64 = String(m[2]).replace(/\s+/g, "");
  var bytes;
  try { bytes = Utilities.base64Decode(b64); } catch (e) { return { ok: false, error: "인증 사진을 읽지 못했어요" }; }
  if (!bytes || bytes.length < 400) return { ok: false, error: "인증 사진이 너무 작아요" };
  if (bytes.length > PHOTO_MAX_BYTES) return { ok: false, error: "인증 사진이 너무 커요 (4MB 이하로 올려 주세요)" };

  var folder;
  try { folder = ensurePhotoFolder_(); } catch (e) { return { ok: false, error: "드라이브 폴더를 열지 못했어요" + (e && e.message ? (" (" + String(e.message).slice(0, 90) + ")") : "") }; }
  var safeT = String(targetName || "").replace(/[\\/:*?"<>|#\s]+/g, "").slice(0, 12) || "target";
  var safeB = String(byName || "").replace(/[\\/:*?"<>|#\s]+/g, "").slice(0, 12) || "me";
  var stamp = Utilities.formatDate(new Date(), TZ, "yyyyMMdd-HHmmss");
  var fname = stamp + "_" + safeT + "_by_" + safeB + "." + ext;
  var mime = (ext === "jpg") ? "image/jpeg" : ("image/" + ext);
  var file = folder.createFile(Utilities.newBlob(bytes, mime, fname));
  var shared = false;
  try { file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); shared = true; } catch (e) {}
  var id = file.getId();
  /* v1.8 · file 객체는 내부용(마감 직전 락에서 밀렸을 때 file.setTrashed(true) 로 정리). 응답 JSON 에는 넣지 않는다 */
  return { ok: true, photoId: id, photo: "https://drive.google.com/file/d/" + id + "/view", shared: shared, file: file };
}

/* targetId → 정답 인정 횟수 맵 */
function claimCounts_() {
  var claims = readClaims_();
  var m = {};
  for (var i = 0; i < claims.length; i++) {
    var t = claims[i].targetId;
    if (!t) continue;
    m[t] = (m[t] || 0) + 1;
  }
  return m;
}

function isClosed_(count, maxClaims) {
  return maxClaims > 0 && count >= maxClaims;
}

/* 마감된 대상 id 목록 (maxClaims = 0 이면 항상 빈 배열) */
function closedIds_(counts, maxClaims) {
  var out = [];
  if (!(maxClaims > 0)) return out;
  for (var k in counts) {
    if (!counts.hasOwnProperty(k)) continue;
    if (counts[k] >= maxClaims) out.push(k);
  }
  return out;
}

function hintsParse_(text) {
  var lines = String(text == null ? "" : text).replace(/\r/g, "").split("\n");
  var out = [];
  for (var i = 0; i < lines.length && out.length < HINTS_MAX_LINES; i++) {
    var ln = lines[i].trim();
    if (!ln) continue;
    var cut = ln.search(/[|｜]/);
    var title = cut >= 0 ? ln.slice(0, cut).trim() : ln;
    var example = cut >= 0 ? ln.slice(cut + 1).trim() : "";
    if (!title) continue;
    out.push({ title: title, example: example });
  }
  if (!out.length) return hintsParse_(DEFAULT_HINTS);
  return out;
}

/* ─────────────────────────────  최초 1회 점검용  ───────────────────────────── */
/**
 * Apps Script 편집기에서 이 함수를 한 번 실행하면 participants / bingos / config 탭과
 * 헤더, config 기본값을 채워 넣습니다. (이미 값이 있는 칸은 건드리지 않습니다.)
 */
function setupSantaBingo() {
  var names = Object.keys(SHEETS);
  for (var i = 0; i < names.length; i++) sheet_(names[i]);
  var cfg = readConfig_();
  Logger.log("산타 프로젝트 빙고 준비 완료 · status=" + cfg.status + " · goalLines=" + cfg.goalLines + " · epoch=" + cfg.epoch);
  return cfg;
}

/**
 * v1.4 · 인증 사진 드라이브 서비스 권한 승인 + 폴더 만들기.
 * Apps Script 편집기에서 이 함수를 한 번 실행해 두면 첫 사진 저장부터 바로 됩니다.
 * (처음 쓰는 계정이면 Drive 권한 승인 화면이 한 번 뜨고, 승인하면 폴더 "산타 프로젝트 빙고 인증사진" 이 만들어집니다.)
 */
function setupSantaBingoPhotoFolder() {
  var f = ensurePhotoFolder_();
  Logger.log("인증 사진 폴더: " + f.getName() + " · " + f.getUrl());
  return f.getUrl();
}
