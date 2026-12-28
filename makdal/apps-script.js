/**
 * ============================================================================
 *  남산 막달리기 · 출결 DB API  v2.13
 *  Google Apps Script 웹앱 (doGet / doPost)
 * ----------------------------------------------------------------------------
 *  [설치 방법]
 *   1. https://script.google.com → 새 프로젝트
 *   2. 이 파일 내용 전체를 Code.gs 에 붙여넣기 (기존 내용 지우고)
 *   3. 저장 → 배포 → 새 배포 → 유형 "웹 앱"
 *        · 설명: makdal v2.0
 *        · 다음 사용자로 실행: 나 (whi2hn@gmail.com)
 *        · 액세스 권한: 모든 사용자  ← 카톡 링크로 들어온 사람이 쓸 수 있어야 함
 *   4. 배포 후 나오는 웹 앱 URL(…/exec)을 복사
 *   5. makdal/index.html 상단의  const API_URL = "…"  에 붙여넣고 푸시
 *      (또는 사이트 주소에 ?api=<웹앱 URL> 로 한 번 열어 연결)
 *   6. 코드를 고칠 때마다 배포 → 새 배포(또는 기존 배포 수정)로 버전을 올려야 반영됩니다.
 *
 *  [시트]
 *   SPREADSHEET_ID 아래 스프레드시트의 members / pending / events / rsvps /
 *   attendance / regNotes / config / comments 탭을 그대로 씁니다. 헤더(1행)는 바꾸지 마세요.
 *   (v2.1 — 모임 상세 댓글: comments 탭 · addComment / deleteComment)
 *   (v2.3 — 모임 상세 단체사진: photos 탭 · uploadEventPhoto / deleteEventPhoto,
 *           사진 파일은 구글 드라이브 '막달리기 단체사진' 폴더에 저장하고 링크로 봅니다)
 *   (v2.5 — 운영 콘솔 게스트 삭제: deleteGuest · members 행과 그 사람의 rsvps/attendance
 *           행을 함께 지웁니다. 운영자·막달러는 서버에서도 삭제를 막습니다.)
 *   (v2.5 — 좋아요: likes 탭 · toggleLike. 모임(eventKey)·댓글(commentId)에 사람마다 1개씩,
 *           다시 누르면 취소. 지워진 모임·댓글·게스트의 좋아요 행도 함께 정리합니다.)
 *   (v2.6 — 막달러 삭제: deleteMember. 운영자만, 운영자 계정·본인은 막습니다. members 행과
 *           rsvps/attendance/likes/pending/approval 스탬프를 함께 정리합니다.)
 *   (v2.6 — 단체사진 권한: DriveApp 승인이 안 되어 있으면 403 오류가 나므로 code:"driveperm" 으로
 *           돌려주고, 편집기에서 setupDrivePermission() 을 한 번 실행하면 승인 창이 뜽니다.)
 *   (v2.6 — 시간 표기: events.time 문자열이 시트에서 1899-12-30 Date 로 바뀌어
 *           "Sat Dec 30 1899 18:27:52 GMT+0827" 처럼 내려오던 문제. 읽기는 timeStr_ 로 "HH:mm" 보정,
 *           쓰기는 time / regularTime 칸을 텍스트 서식(@)으로 바꾼 뒤 "HH:mm" 문자열로 저장합니다.)
 *   (v2.8 — 일정 코스: courses 탭 · saveEventCourse / deleteEventCourse.
 *           일정마다 코스 한 벌(파일명 · 거리 · 상승고도 · 단순화한 좌표 JSON)을 저장합니다.
 *           courses 탭이 없으면 처음 저장할 때 이 파일이 자동으로 만들고, 글자 수는 셀 한도
 *           (50,000자) 안으로 제한합니다. 정기런 기본 코스는 앱(index.html)에 들어 있어 저장하지 않습니다.)
 *   (v2.9 — 코스 수정 권한: 정기런=히맨 · 그 밖의 일정=개설자·운영자만 saveEventCourse/deleteEventCourse.)
 *   (v2.10 — 댓글 대댓글(답글): comments 탭 끝에 parentId 열을 덧붙입니다(기존 행은 빈 값 =
 *           최상위 댓글). addComment 의 선택 파라미터 parentId 는 같은 일정의 실제 댓글인지 확인하고,
 *           깊이 1단계로 제한합니다(답글에 답글을 달면 최상위 부모에 붙임).
 *           deleteComment 는 최상위 댓글을 지울 때 그 답글과 좋아요까지 함께 지웁니다.)
 *   (v2.11 — 댓글 시각: comments.createdAt 칸이 일반 서식이라 시트가 날짜값(Date)으로 바꿔 저장,
 *           읽을 때("Mon Dec 28 2026 08:15:00 GMT+0900 …") 스크립트 시간대(Asia/Seoul)와 시트
 *           시간대(Etc/GMT) 차이 +9시간이 밀려 나오던 문제. stampStr_ 로 시트 시간대 기준
 *           "YYYY-MM-DD HH:mm" 으로 돌려주고, 쓰기 시 그런 시각 칸을 텍스트 서식(@)으로 고정합니다.
 *           (기존 행은 그대로 두어도 읽기에서 바로 보정됩니다. 화면(v2.11)은 새 서버 없이도
 *           같은 보정을 직접 합니다. → 서버 재배포는 필수가 아닙니다.)
 *   (v2.13 — 비밀번호 분실: requestPwReset. 아이디+등록 이메일이 일치하는 막달러/운영자에게
 *           MailApp 으로 임시 비밀번호(makdal+4자리)를 메일 발송하고 mustChangePw=TRUE 로 표시합니다.
 *           응답 문구는 일치 여부와 관계없이 항상 같습니다(계정 존재 여부를 노출하지 않음).
 *           5분 간격 제한(CacheService). members 탭 끝에 email·mustChangePw 열을 자동으로 덧붙입니다.
 *           email 은 로그인한 본인에게만 내려가고, 다른 사람에게는 hasEmail(true/false)만 보입니다.
 *           MailApp.sendEmail 은 소비자 Gmail 에서 noReply:true 가 거부될 수 있어 name+noReply 로 먼저 보내고
 *           실패하면 name 만 붙여 다시 보냅니다. 편집기에서 setupMailPermission() 을 한 번 실행하면
 *           메일 발송 권한 승인 창이 뜹니다.
 *   (v2.13 — 속도: ss_() 메모 · readTable_ 1회 getValues · fullState_ CacheService 300초 캐시
 *           (JSON 90KB 미만일 때만 저장, 모든 POST 쓰기 요청 시작 시 무효화).
 *
 *  [v2.13 재배포 시]  MailApp 권한(script.send_mail) 승인이 새로 필요합니다.
 *   편집기에서 setupMailPermission() 을 한 번 실행 → '승인 필요' → 허용,
 *   또는 배포 → 새 버전 → 승인 화면에서 '고급 → 안전하지 않음으로 이동 → 허용'.
 *
 *  [v2.3 배포 시]  DriveApp 권한(내 드라이브의 파일 만들기·공유) 승인이 새로 필요합니다.
 *   배포 → 새 버전 → 승인 화면에서 '고급 → 안전하지 않음으로 이동 → 허용'을 한 번 눌러 주세요.
 *
 *  [보안]
 *   · 비밀번호는 salt + SHA-256 해시로만 저장하고, sync 응답에는 해시·salt를 담지 않습니다.
 *   · 로그인(login/guestEnter)이 서버에서 비밀번호를 검증하고 30일짜리 토큰을 발급합니다.
 *   · 모든 변경 요청은 토큰이 있어야 하며, 운영자 전용 동작은 isAdmin 을 서버에서 확인합니다.
 * ============================================================================
 */

var SPREADSHEET_ID = "1yU9cbwZiFUgHrGobvP5lAAPqJ7lQTNilumEs8AYTCN4";
var API_VERSION = "2.13";  // 2.13 임시 비번 메일 재설정·fullState 캐시·readTable 1회 읽기 · 2.11 댓글 시각 보정 · 2.10 댓글 대댓글 · 2.9 코스 수정 권한
var PHOTO_FOLDER_NAME = "막달리기 단체사진";   // 구글 드라이브 루트의 사진 폴더
var PHOTO_MAX_BASE64 = 4000000;               // 이미지 base64 최대 길이(약 3MB 원본) — 화면은 1200px·JPEG 0.82로 줄여 보냅니다
var TOKEN_DAYS = 30;
var SESSION_PROP = "MAKDAL_SESSIONS_V2";
var TZ = "Asia/Seoul";
var AVATAR_MAX_CHARS = 45000;          // 셀 1개 한도(50,000자) 안전 여유
var STAMP_RE_ = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/;   // v2.11 — 'YYYY-MM-DD HH:mm' 시각 문자열 → 텍스트 서식(@)으로 저장
var EMAIL_RE_ = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i;   // v2.13 — 등록 이메일 형식
var MAIL_FROM_NAME = "막달리기 (발신전용)";             // v2.13 — 임시 비번 메일 발신자 이름
var MAKDAL_APP_URL = "https://is.gd/makdal";              // v2.13 — 앱 단축 주소(메일 본문용)
var PW_RESET_COOLDOWN = 300;                              // v2.13 — 아이디·이메일당 5분 간격
var PW_RESET_MSG = "입력한 정보와 일치하는 계정이 있으면 임시 비밀번호를 이메일로 발송했습니다. (메일함·스팸함을 확인해 주세요.)";
var FULLSTATE_CACHE_KEY = "makdal_fullstate_v213";        // v2.13 — fullState_ 캐시
var FULLSTATE_CACHE_TTL = 300;                            // 300초
var FULLSTATE_CACHE_MAX = 90000;                          // JSON 이 이보다 작을 때만 캐시 저장(CacheService 100KB 제한)
var __SS_MEMO_ = null;                                   // v2.13 — 한 실행 안에서 SpreadsheetApp.openById 1회만
var __SH_MEMO_ = {};                                     // v2.13 — 한 실행 안에서 시트 객체 재사용

var SHEETS = {
  members:    ["id", "name", "role", "pwHash", "salt", "isAdmin", "isCaptain", "joinedAt", "avatar", "visitsJson", "updatedAt", "email", "mustChangePw"],
  pending:    ["id", "name", "pwHash", "salt", "requestedAt", "status", "email"],
  events:     ["id", "type", "title", "date", "time", "place", "target", "note", "countForQual", "creatorId", "closed", "createdAt", "updatedAt"],
  rsvps:      ["eventKey", "memberId", "createdAt"],
  attendance: ["eventKey", "memberId", "roleAtVisit", "checkedAt", "checkedBy"],
  regNotes:   ["date", "note", "updatedAt", "updatedBy"],
  config:     ["key", "value", "updatedAt"],
  comments:   ["id", "eventKey", "authorId", "authorName", "authorRole", "body", "createdAt", "parentId"],
  photos:     ["eventKey", "fileId", "imageUrl", "uploaderId", "uploaderName", "updatedAt"],
  likes:      ["targetType", "targetId", "memberId", "createdAt"],
  courses:    ["eventKey", "fileName", "distKm", "gainM", "ptsJson", "uploaderId", "uploaderName", "updatedAt"]
};

var COMMENT_MAX = 500;   // 댓글 1건 최대 글자 수

/* ─────────────────────────────  진입점  ───────────────────────────── */

function doGet(e) {
  try {
    var p = (e && e.parameter) || {};
    var action = String(p.action || "");
    if (action === "ping") {
      return json_({ ok: true, version: API_VERSION, serverTime: now_(), spreadsheetId: SPREADSHEET_ID, mailReset: true });
    }
    if (action === "sync") {
      var who = requireToken_(p.token);
      if (!who.ok) return json_({ ok: false, error: who.error, code: who.code });
      var st = fullState_(who.id);
      return json_({ ok: true, version: API_VERSION, serverTime: now_(), you: who.id, state: st });
    }
    if (action === "config") {
      /* 헤더 점검용 — 민감정보 없이 탭별 행 수만 반환 */
      return json_({ ok: true, version: API_VERSION, counts: {
        members: readTable_("members").length,
        pending: readTable_("pending").length,
        events: readTable_("events").length,
        rsvps: readTable_("rsvps").length,
        attendance: readTable_("attendance").length,
        regNotes: readTable_("regNotes").length,
        config: readTable_("config").length,
        comments: commentsRows_().length,
        photos: photosRows_().length,
        likes: likesRows_().length,
        courses: coursesRows_().length
      } });
    }
    /* v2.6 — 진단: 시트·드라이브 권한이 지금 어떤 상태인지(민감정보 없이) */
    if (action === "diag") {
      var rep = { ok: true, version: API_VERSION, spreadsheet: null, drive: null, photoFolder: null };
      try { rep.spreadsheet = "ok:" + SpreadsheetApp.openById(SPREADSHEET_ID).getName(); }
      catch (e1) { rep.spreadsheet = "err:" + String((e1 && e1.message) || e1); }
      try {
        var df = photoFolder_();
        rep.drive = "ok";
        rep.photoFolder = df.getName() + " (" + df.getId() + ")";
      } catch (e2) {
        rep.drive = isDrivePermError_(e2) ? "perm" : ("err:" + String((e2 && e2.message) || e2));
      }
      return json_(rep);
    }
    return json_({ ok: false, error: "unknown action: " + action, code: "action" });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err), code: "exception" });
  }
}

function doPost(e) {
  try {
    var body = {};
    if (e && e.postData && e.postData.contents) {
      body = JSON.parse(e.postData.contents);
    }
    var action = String(body.action || (e && e.parameter && e.parameter.action) || "");
    var lock = LockService.getScriptLock();
    var locked = false;
    try {
      locked = lock.tryLock(25000);
      if (!locked) lock.waitLock(10000);
    } catch (le) { locked = false; }

    var res;
    try {
      /* v2.13 — 쓰기 요청은 시트를 바꿀 수 있으므로 시작할 때 fullState_ 캐시를 먼저 비웁니다.
         (각 동작이 마지막에 fullState_(who.id) 를 만들 때 최신 시트 내용으로 새로 캐시됩니다) */
      invalidateCache_();
      res = routePost_(action, body);
    } finally {
      if (locked) { try { lock.releaseLock(); } catch (re) {} }
    }
    return json_(res);
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err), code: "exception" });
  }
}

function routePost_(action, b) {
  switch (action) {
    case "login":            return actLogin_(b);
    case "guestEnter":       return actGuestEnter_(b);
    case "logout":           return actLogout_(b);
    case "requestPwReset":   return actRequestPwReset_(b);
    case "registerPending":  return actRegisterPending_(b);
    case "approvePending":   return actApprovePending_(b);
    case "rejectPending":    return actRejectPending_(b);
    case "toggleRsvp":       return actToggleRsvp_(b);
    case "toggleAttendance": return actToggleAttendance_(b);
    case "bulkAttendance":   return actBulkAttendance_(b);
    case "saveEvent":        return actSaveEvent_(b);
    case "toggleCloseEvent": return actToggleCloseEvent_(b);
    case "deleteEvent":      return actDeleteEvent_(b);
    case "deleteGuest":      return actDeleteGuest_(b);
    case "deleteMember":     return actDeleteMember_(b);
    case "saveRegNote":      return actSaveRegNote_(b);
    case "updateProfile":    return actUpdateProfile_(b);
    case "updateAdminConfig":return actUpdateAdminConfig_(b);
    case "setApproval":      return actSetApproval_(b);
    case "addWalkIn":        return actAddWalkIn_(b);
    case "addComment":       return actAddComment_(b);
    case "deleteComment":    return actDeleteComment_(b);
    case "uploadEventPhoto": return actUploadEventPhoto_(b);
    case "deleteEventPhoto": return actDeleteEventPhoto_(b);
    case "saveEventCourse":  return actSaveEventCourse_(b);
    case "deleteEventCourse": return actDeleteEventCourse_(b);
    case "toggleLike":       return actToggleLike_(b);
    default:
      return { ok: false, error: "unknown action: " + action, code: "action" };
  }
}

/* ─────────────────────────────  시트 유틸  ───────────────────────────── */

function ss_() {
  /* v2.13 — 한 실행 안에서는 스프레드시트 객체를 한 번만 엽니다(헤더·표 읽기·쓰기가 같은 객체 재사용). */
  if (!__SS_MEMO_) __SS_MEMO_ = SpreadsheetApp.openById(SPREADSHEET_ID);
  return __SS_MEMO_;
}

/* v2.13 — fullState_ 캐시 무효화 (쓰기 요청 시작 때마다 호출) */
function invalidateCache_() {
  try { CacheService.getScriptCache().remove(FULLSTATE_CACHE_KEY); } catch (e) {}
}

/* v2.13 — 시트 1행(헤더) 끝에 필요한 열이 없으면 덧붙입니다(기존 데이터 행은 건드리지 않습니다).
   members 의 email·mustChangePw, pending 의 email 처럼 나중에 생긴 열을 안전하게 추가할 때 씁니다. */
function ensureSheetCols_(name, cols) {
  var sh = sheet_(name);
  var last = sh.getLastColumn();
  if (last < 1) return false;
  var hs = sh.getRange(1, 1, 1, last).getValues()[0];
  var have = {}, i;
  for (i = 0; i < hs.length; i++) have[str_(hs[i]).toLowerCase()] = true;
  var add = [];
  for (i = 0; i < cols.length; i++) {
    if (!have[String(cols[i]).toLowerCase()] && add.indexOf(cols[i]) < 0) add.push(cols[i]);
  }
  if (!add.length) return false;
  sh.getRange(1, last + 1, 1, add.length).setValues([add]);
  return true;
}

/* v2.13 — members/pending 새 열(email·mustChangePw)을 확보합니다. */
function ensureEmailCols_(name) {
  if (name === "members") return ensureSheetCols_("members", ["email", "mustChangePw"]);
  if (name === "pending") return ensureSheetCols_("pending", ["email"]);
  return false;
}

function sheet_(name) {
  if (__SH_MEMO_ && __SH_MEMO_[name]) return __SH_MEMO_[name];
  var sh = ss_().getSheetByName(name);
  if (sh) { __SH_MEMO_[name] = sh; return sh; }
  /* v2.8 — courses(일정 코스) 탭은 아직 없을 수 있어, 처음 쓸 때 자동으로 만들어 둡니다. */
  if (name === "courses") return ensureSheet_(name);
  throw new Error("시트를 찾을 수 없습니다: " + name + " (탭 이름을 확인하세요)");
}

/* v2.10 — comments 탭 끝에 parentId 열을 추가합니다. 이미 있으면 아무것도 하지 않고,
   기존 댓글 행은 빈 값으로 남아 최상위 댓글로 그대로 호환됩니다. */
function ensureCommentParentCol_() {
  var sh = sheet_("comments");
  var last = Math.max(sh.getLastColumn(), 1);
  var hs = sh.getRange(1, 1, 1, last).getValues()[0];
  if (sh.getLastRow() < 1 || !str_(hs[0])) {
    sh.getRange(1, 1, 1, SHEETS.comments.length).setValues([SHEETS.comments]);
    return;
  }
  for (var i = 0; i < hs.length; i++) if (str_(hs[i]).toLowerCase() === "parentid") return;
  var ci = last + 1;
  for (var j = 0; j < hs.length; j++) if (!str_(hs[j])) { ci = j + 1; break; }
  sh.getRange(1, ci).setValue("parentId");
}

/* 탭이 없으면 헤더(1행)까지 만들어 줍니다 — 사용자가 시트를 직접 만들 필요가 없습니다. */
function ensureSheet_(name) {
  var ss = ss_(), sh = ss.getSheetByName(name);
  if (sh) { __SH_MEMO_[name] = sh; return sh; }
  sh = ss.insertSheet(name);
  var hs = (SHEETS[name] || []).slice();
  if (hs.length) {
    sh.getRange(1, 1, 1, hs.length).setValues([hs]);
    sh.getRange(1, 1, 1, hs.length).setFontWeight("bold");
    sh.setFrozenRows(1);
  }
  __SH_MEMO_[name] = sh;
  return sh;
}

function headers_(name) {
  var sh = sheet_(name);
  var last = sh.getLastColumn();
  if (last < 1) return SHEETS[name].slice();
  var row = sh.getRange(1, 1, 1, last).getValues()[0];
  var out = [];
  for (var i = 0; i < row.length; i++) {
    var h = String(row[i] == null ? "" : row[i]).trim();
    out.push(h);
  }
  return out;
}

function readTable_(name, dispCols) {
  /* v2.13 — 시트 호출 절약: getDataRange().getValues() 한 번으로 헤더(1행)와 데이터를 모두 읽습니다.
     (예전에는 tab 마다 getLastRow·getLastColumn·header용 getValues·데이터 getValues 로 여러 번 호출) */
  var sh = sheet_(name);
  var rng = sh.getDataRange();
  var values = rng.getValues();
  if (!values || values.length < 2) return [];
  var hrow = values[0] || [];
  var hs = [];
  for (var h = 0; h < hrow.length; h++) hs.push(String(hrow[h] == null ? "" : hrow[h]).trim());
  var hasHeader = false;
  for (var hh = 0; hh < hs.length; hh++) if (hs[hh]) { hasHeader = true; break; }
  if (!hasHeader) return [];
  /* dispCols 를 주면 그 열의 시트 표시 문자열(getDisplayValues)도 함께 읽습니다.
     (시간 칸이 1899-12-30 기준 Date 로 읽힐 때 원래 시트에 보이는 시:분을 우선 쓰기 위함) */
  var disps = dispCols && dispCols.length ? rng.getDisplayValues() : null;
  var out = [];
  for (var r = 1; r < values.length; r++) {
    var row = values[r];
    var obj = { __row: r + 1 };
    var empty = true;
    for (var c = 0; c < hs.length; c++) {
      if (!hs[c]) continue;
      obj[hs[c]] = row[c];
      if (row[c] !== "" && row[c] !== null && row[c] !== undefined) empty = false;
    }
    if (empty) continue;
    if (disps) {
      obj.__disp = {};
      for (var d = 0; d < hs.length; d++) {
        if (hs[d] && dispCols.indexOf(hs[d]) >= 0) obj.__disp[hs[d]] = disps[r][d];
      }
    }
    out.push(obj);
  }
  return out;
}

function writeRow_(name, obj, rowNo) {
  var sh = sheet_(name);
  var hs = headers_(name);
  var vals = [];
  for (var i = 0; i < hs.length; i++) {
    var v = obj[hs[i]];
    vals.push(v === undefined || v === null ? "" : v);
  }
  /* 시간 칸(events.time · config.regularTime)은 시트가 "19:00" 을 시간 값(1899-12-30 Date)으로
     바꿔 저장하지 않도록, 쓰기 전에 텍스트 서식(@)으로 바꾸고 "HH:mm" 문자열로 넣습니다. */
  var textCols = [];
  if (name === "events") textCols.push("time");
  else if (name === "config" && str_(obj.key) === "regularTime") textCols.push("value");
  /* v2.11 — 'YYYY-MM-DD HH:mm' 시각 문자열(댓글·좋아요·사진 등의 createdAt/updatedAt)도 텍스트 서식(@)으로
     저장합니다. 일반 서식 칸이면 시트가 날짜값(Date)으로 바꿔, 읽을 때 Date 문자열로 나오고 시트 시간대
     (Etc/GMT)와 스크립트 시간대(Asia/Seoul) 차이(+9h)만큼 밀려 보였습니다. */
  var rowN = rowNo || (sh.getLastRow() + 1);
  for (var t = 0; t < textCols.length; t++) {
    var ci = hs.indexOf(textCols[t]);
    if (ci < 0) continue;
    vals[ci] = hm24_(vals[ci]) || str_(vals[ci]) || (textCols[t] === "time" ? "19:00" : "");
    sh.getRange(rowN, ci + 1).setNumberFormat("@");
  }
  /* v2.13 — 시각 문자열 칸도 setValues 보다 먼저 텍스트 서식(@)으로 바꿔 둡니다.
     (일반 서식인 채로 먼저 쓰면 시트가 그 순간 Date 로 바꿔 버려 뒤늦은 @ 지정으로는 되돌리기 어렵습니다) */
  for (var k = 0; k < hs.length; k++) {
    if (!hs[k]) continue;
    if (typeof vals[k] !== "string" || !STAMP_RE_.test(vals[k])) continue;
    if (textCols.indexOf(hs[k]) >= 0) continue;   /* 위에서 이미 텍스트 서식으로 바꾼 칸 */
    sh.getRange(rowN, k + 1).setNumberFormat("@");
  }
  if (rowNo) sh.getRange(rowNo, 1, 1, hs.length).setValues([vals]);
  else sh.getRange(rowN, 1, 1, hs.length).setValues([vals]);
}

function findRow_(name, col, val) {
  var rows = readTable_(name);
  var want = String(val == null ? "" : val);
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][col] == null ? "" : rows[i][col]) === want) return rows[i];
  }
  return null;
}

function deleteRow_(name, rowNo) {
  sheet_(name).deleteRow(rowNo);
}

function deleteRows_(name, pred) {
  var rows = readTable_(name);
  var nums = [];
  for (var i = 0; i < rows.length; i++) if (pred(rows[i])) nums.push(rows[i].__row);
  nums.sort(function (a, b) { return b - a; });
  var sh = sheet_(name);
  for (var j = 0; j < nums.length; j++) sh.deleteRow(nums[j]);
  return nums.length;
}

/* ─────────────────────────────  값 정규화  ───────────────────────────── */

function truthy_(v) {
  if (v === true) return true;
  var s = String(v == null ? "" : v).trim().toLowerCase();
  return s === "true" || s === "1" || s === "y" || s === "yes" || s === "t";
}

function str_(v) { return String(v == null ? "" : v).trim(); }

function dateStr_(v) {
  if (!v) return "";
  if (Object.prototype.toString.call(v) === "[object Date]") return Utilities.formatDate(v, TZ, "yyyy-MM-dd");
  var s = str_(v);
  var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) return m[1] + "-" + m[2] + "-" + m[3];
  return s;
}

function pad2_(n) { return (n < 10 ? "0" : "") + n; }

/* 시간 표기를 "HH:mm" 24시간제 문자열로 맞춥니다. 읽지 못하면 "".
   · JS Date 문자열: "Sat Dec 30 1899 18:27:52 GMT+0827 (한국 표준시)"
     — 구글 시트가 "19:00" 을 시간 값(1899-12-30 기준 Date)으로 저장하고 GAS 가 읽으면 이렇게 나옵니다.
       1899년 서울 지방시는 LMT(+08:27:52)라서 +09:00(KST) 기준 시각보다 32분 8초가 모자랍니다 → 보정.
   · ISO 문자열: "2026-12-16T19:00:00+09:00" · "2026-12-16T10:00:00Z" · "1899-12-30T10:00:00.000Z"
   · 사람 입력: "19:00" · "1900" · "오후 7시" · "7시 반" · "7:00 PM" */
function hm24_(v) {
  if (v === null || v === undefined) return "";
  var s = str_(v).replace(/[\u00a0\u200b]/g, " ").trim();
  if (!s) return "";
  var m;
  m = /^([01]?\d|2[0-3])\s*[:：.]\s*([0-5]\d)(?:\s*[:：.]\s*[0-5]\d)?$/.exec(s);
  if (m) return pad2_(+m[1]) + ":" + m[2];
  m = /^(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*\s+[A-Za-z]{3}\s+\d{1,2}\s+(\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(s);
  if (m) {
    var sec = (+m[2]) * 3600 + (+m[3]) * 60 + (+(m[4] || 0));
    if (+m[1] === 1899) sec += 32 * 60 + 8;
    sec = ((sec % 86400) + 86400) % 86400;
    return pad2_(Math.floor(sec / 3600)) + ":" + pad2_(Math.floor((sec % 3600) / 60));
  }
  m = /^(\d{4})-(\d{2})-(\d{2})[T\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?\s*(Z|[+-]\d{2}:?\d{2})?$/i.exec(s);
  if (m) {
    if (!m[7]) {
      if (+m[4] <= 23 && +m[5] <= 59) return pad2_(+m[4]) + ":" + m[5];
    } else {
      var iso = s.replace(" ", "T").replace(/([+-]\d{2})(\d{2})$/, "$1:$2");
      var ms = Date.parse(iso);
      if (!isNaN(ms)) {
        var k = new Date(ms + 9 * 3600 * 1000);
        return pad2_(k.getUTCHours()) + ":" + pad2_(k.getUTCMinutes());
      }
    }
  }
  var t = s.toLowerCase().replace(/\s+/g, " ").trim();
  var ap = "";
  if (/오전|새벽|아침/.test(t)) ap = "am";
  if (/오후|저녁|밤|낮/.test(t)) ap = "pm";
  t = t.replace(/오전|오후|새벽|아침|저녁|밤|낮/g, " ")
       .replace(/(^|[^a-z])a\.?\s?m\.?(?![a-z])/g, "$1 am ")
       .replace(/(^|[^a-z])p\.?\s?m\.?(?![a-z])/g, "$1 pm ")
       .replace(/반/g, " 30분 ")
       .replace(/[시분]/g, " ")
       .replace(/[()]/g, " ")
       .replace(/\s+/g, " ").trim();
  if (/(^| )am( |$)/.test(t)) ap = ap || "am";
  if (/(^| )pm( |$)/.test(t)) ap = ap || "pm";
  t = t.replace(/\b(am|pm)\b/g, " ").replace(/\s+/g, " ").trim();
  var h = -1, mi = 0;
  m = /^(\d{1,2})\s*[:：.]\s*(\d{2})$/.exec(t) || /^(\d{1,2})\s+(\d{1,2})$/.exec(t);
  if (m) { h = +m[1]; mi = +m[2]; }
  else if ((m = /^(\d{2})(\d{2})$/.exec(t))) { h = +m[1]; mi = +m[2]; }
  else if ((m = /^(\d{1,2})$/.exec(t))) { h = +m[1]; mi = 0; }
  else return "";
  if (ap && (h < 1 || h > 12)) return "";
  if (ap === "pm" && h < 12) h += 12;
  if (ap === "am" && h === 12) h = 0;
  if (h < 0 || h > 23 || mi < 0 || mi > 59) return "";
  return pad2_(h) + ":" + pad2_(mi);
}

/* 시트의 시간 칸 값 → "HH:mm".
   Date(1899-12-30 기준)면 시트 표시 문자열(disp)을 우선 쓰고, 없으면 UTC+9(KST)로 환산합니다.
   문자열이면 hm24_ 로 맞추고, 읽지 못하면 원래 문자열 그대로 돌려줍니다. */
function timeStr_(v, disp) {
  if (Object.prototype.toString.call(v) === "[object Date]") {
    var d = hm24_(disp);
    if (d) return d;
    var k = new Date(v.getTime() + 9 * 3600 * 1000);
    return pad2_(k.getUTCHours()) + ":" + pad2_(k.getUTCMinutes());
  }
  var s = str_(v);
  if (!s) return "";
  return hm24_(s) || s;
}

function now_() { return Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd HH:mm"); }
function today_() { return Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd"); }

/* v2.11 — 시각 칸 → 'YYYY-MM-DD HH:mm' (한국 시각).
   시트가 날짜값(Date)으로 바꿔 저장한 옛 행(comments.createdAt 등)은 시트 시간대(Etc/GMT) 벽시계가
   곧 한국 시각이라, 스크립트 시간대(Asia/Seoul)로 찍으면 +9시간 밀립니다 → 시트 시간대 기준으로 표시. */
function stampStr_(v) {
  if (Object.prototype.toString.call(v) === "[object Date]") {
    var tz = TZ;
    try { tz = ss_().getSpreadsheetTimeZone() || TZ; } catch (e) {}
    return Utilities.formatDate(v, tz, "yyyy-MM-dd HH:mm");
  }
  var s = str_(v);
  var m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(s);
  if (m) return m[1] + "-" + m[2] + "-" + m[3] + " " + m[4] + ":" + m[5];
  return s;
}

function normId_(v) { return str_(v).replace(/\s+/g, "").toLowerCase(); }
function normEmail_(v) { return str_(v).toLowerCase(); }          /* v2.13 — 이메일은 소문자·앞뒤 공백 제거 */
function emailValid_(v) { var s = normEmail_(v); return s.length > 0 && s.length <= 100 && EMAIL_RE_.test(s); }
function normName_(v) { return str_(v).replace(/\s+/g, ""); }
function normCode_(v) { return str_(v).replace(/\s+/g, "").toUpperCase(); }

function hex_(bytes) {
  var s = "";
  for (var i = 0; i < bytes.length; i++) {
    var b = (bytes[i] + 256) % 256;
    s += (b < 16 ? "0" : "") + b.toString(16);
  }
  return s;
}

/** 프론트엔드(makdal/index.html)와 완전히 같은 해시: hex(sha256(salt + ":" + password)) */
function hashPw_(password, salt) {
  var raw = String(salt || "") + ":" + String(password == null ? "" : password);
  return hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, raw, Utilities.Charset.UTF_8));
}

function salt_() {
  var b = [], i;
  for (i = 0; i < 16; i++) b.push(Math.floor(Math.random() * 256));
  return hex_(b);
}

/* ─────────────────────────────  행 → 화면 모델  ───────────────────────────── */

function configMap_() {
  var rows = readTable_("config");
  var map = {};
  for (var i = 0; i < rows.length; i++) {
    var k = str_(rows[i].key);
    if (!k) continue;
    map[k] = str_(rows[i].value);
  }
  return map;
}

function parseVisits_(raw) {
  var arr = [];
  try { arr = JSON.parse(String(raw || "[]")) || []; } catch (e) { arr = []; }
  var out = [];
  for (var i = 0; i < arr.length; i++) {
    var v = arr[i];
    var d = typeof v === "string" ? v : (v && v.d ? String(v.d) : "");
    d = dateStr_(d);
    if (!d) continue;
    var role = (v && v.role === "member") ? "member" : (v && v.role === "guest" ? "guest" : "");
    out.push({ d: d, role: role });
  }
  out.sort(function (a, b) { return a.d < b.d ? -1 : (a.d > b.d ? 1 : 0); });
  return out;
}

function memberOut_(r, cfg) {
  var id = str_(r.id);
  if (!id) return null;
  var visits = parseVisits_(r.visitsJson);
  var joined = dateStr_(r.joinedAt);
  var role = str_(r.role) === "member" ? "member" : "guest";
  for (var i = 0; i < visits.length; i++) {
    if (!visits[i].role) visits[i].role = roleForDate_({ role: role, isAdmin: truthy_(r.isAdmin), joinedAt: joined }, visits[i].d);
  }
  var av = str_(r.avatar);
  if (av && !/^data:image\/(jpeg|png|webp);base64,/.test(av)) av = "";
  var appr = { heman: false, ahn: false };
  var raw = (cfg || {})["approval:" + normId_(id)];
  if (raw) {
    try {
      var o = JSON.parse(raw);
      appr.heman = !!o.heman;
      appr.ahn = !!o.ahn;
    } catch (e) {}
  }
  return {
    id: id,
    nickname: id,
    name: str_(r.name),
    role: role,
    isAdmin: truthy_(r.isAdmin),
    captain: truthy_(r.isCaptain),
    memberSince: joined || null,
    avatar: av || null,
    visits: visits,
    approvals: appr,
    code: "",
    expiredAt: null,
    rsvps: [],
    /* v2.13 — 이메일 주소 자체는 본인(로그인한 사람)에게만 내려보냅니다.
       다른 사람에게는 등록 여부(hasEmail)만 보입니다. */
    hasEmail: !!normEmail_(r.email)
  };
}

function roleForDate_(m, date) {
  if (!m) return "guest";
  var admin = m.isAdmin === true || truthy_(m.isAdmin);
  if (admin || str_(m.role) === "member") {
    if (admin) return "member";
    if (m.joinedAt && date < dateStr_(m.joinedAt)) return "guest";
    return "member";
  }
  return "guest";
}

function eventOut_(r) {
  var id = str_(r.id);
  if (!id) return null;
  var type = str_(r.type) || "event";
  if (!/^(regular|event|trail|race)$/.test(type)) type = "event";
  return {
    id: id,
    cat: type,
    title: str_(r.title) || "새 일정",
    date: dateStr_(r.date),
    time: timeStr_(r.time, r.__disp && r.__disp.time) || "19:00",
    location: str_(r.place),
    note: str_(r.note),
    target: str_(r.target) === "member" ? "member" : "all",
    countForQual: truthy_(r.countForQual),
    closed: truthy_(r.closed),
    creatorId: str_(r.creatorId)
  };
}

/* comments 탭이 아직 없거나 헤더가 비어 있어도 sync 전체가 깨지지 않게 합니다. */
function commentsRows_() {
  try { return readTable_("comments"); } catch (e) { return []; }
}

/* ─────────────────────────────  단체사진 (v2.3)  ─────────────────────────────
   사진은 구글 드라이브의 '막달리기 단체사진' 폴더에 파일로 올리고, 시트(photos)에는
   eventKey · fileId · imageUrl 만 남깁니다. 한 모임에 한 장만 유지하며(새로 올리면 기존 파일은 휴지통),
   지울 때도 드라이브 파일을 휴지통으로 보내 용량을 낭비하지 않습니다. */

/* photos 탭이 아직 없거나 헤더가 비어 있어도 sync 전체가 깨지지 않게 합니다. */
function photosRows_() {
  try { return readTable_("photos"); } catch (e) { return []; }
}

function photoOut_(r) {
  if (!r) return null;
  var key = str_(r.eventKey);
  if (!key) return null;
  var url = str_(r.imageUrl);
  if (!url) {
    var fid = str_(r.fileId);
    if (fid) url = "https://lh3.googleusercontent.com/d/" + fid + "=w1200";
  }
  if (!url) return null;
  return {
    eventKey: key,
    fileId: str_(r.fileId),
    imageUrl: url,
    uploaderId: str_(r.uploaderId),
    uploaderName: str_(r.uploaderName),
    updatedAt: stampStr_(r.updatedAt)
  };
}

/* 드라이브 루트의 사진 폴더 — 폴더 ID를 config(photoFolderId)에 캐싱해 다시 찾지 않습니다. */
function photoFolder_() {
  var cached = getConfig_("photoFolderId", "");
  if (cached) {
    try {
      var f = DriveApp.getFolderById(cached);
      if (f) return f;
    } catch (e) { /* 삭제·이동된 폴더 — 아래에서 다시 만듭니다 */ }
  }
  var it = DriveApp.getFoldersByName(PHOTO_FOLDER_NAME);
  var folder = null;
  if (it.hasNext()) folder = it.next();
  else folder = DriveApp.createFolder(PHOTO_FOLDER_NAME);
  setConfig_("photoFolderId", folder.getId());
  return folder;
}

/* 드라이브 권한 오류인지 판별 — 403/권한 없음이면 화면에 '권한 승인 필요'로 알려 줍니다. */
function isDrivePermError_(err) {
  var msg = String((err && err.message) || err || "");
  return /DriveApp|drive\.readonly|auth\/drive|권한|permission|not authorized|Access denied|403/i.test(msg);
}

/* 편집기에서 한 번 실행하면 Drive 권한 승인 창이 뜸니다 — 배포 전에 이것만 돌리면 됩니다. */
function setupDrivePermission() {
  var sh = SpreadsheetApp.openById(SPREADSHEET_ID);   // 시트 권한 확인
  var folder = photoFolder_();                        // Drive 권한 확인(여기서 승인 창)
  var out = {
    ok: true,
    spreadsheet: sh.getName(),
    folderName: folder.getName(),
    folderId: folder.getId(),
    folderUrl: folder.getUrl()
  };
  Logger.log(JSON.stringify(out));
  return out;
}

/* v2.13 — 편집기에서 한 번 실행하면 Gmail 발송 권한(script.send_mail) 승인 창이 뜽니다.
   남은 일일 발송 한도(MailApp.getRemainingDailyQuota)를 돌려주고 로그에 남깁니다. */
function setupMailPermission() {
  var quota = MailApp.getRemainingDailyQuota();
  var out = { ok: true, mailQuota: quota };
  try { out.sender = Session.getEffectiveUser().getEmail(); } catch (e) {}
  Logger.log(JSON.stringify(out));
  return out;
}

function actUploadEventPhoto_(b) {
  var who = actorRow_(b);
  if (!who.ok) return { ok: false, error: who.error, code: who.code };
  var key = str_(b.eventKey);
  if (!key) return { ok: false, error: "일정을 찾을 수 없습니다.", code: "notfound" };
  if (!meetingByKey_(key)) return { ok: false, error: "일정을 찾을 수 없습니다.", code: "notfound" };

  var data = String(b.base64 == null ? "" : b.base64).replace(/^data:image\/[a-z]+;base64,/i, "").replace(/\s+/g, "");
  if (!data) return { ok: false, error: "사진 데이터가 없습니다.", code: "photo" };
  if (data.length > PHOTO_MAX_BASE64) return { ok: false, error: "사진 용량이 너무 큽니다. 더 작은 사진으로 시도해 주세요.", code: "photo" };

  var bytes;
  try { bytes = Utilities.base64Decode(data); } catch (e) { return { ok: false, error: "사진 데이터를 읽지 못했습니다.", code: "photo" }; }
  if (!bytes || !bytes.length) return { ok: false, error: "사진 데이터를 읽지 못했습니다.", code: "photo" };

  var folder;
  try {
    folder = photoFolder_();
  } catch (fe) {
    if (isDrivePermError_(fe)) {
      return { ok: false, code: "driveperm", error: "구글 드라이브 권한 승인이 필요합니다. 운영자가 Apps Script 편집기에서 setupDrivePermission 을 한 번 실행한 뒤 새 버전으로 배포해 주세요." };
    }
    return { ok: false, code: "drive", error: "드라이브 폴더를 준비하지 못했습니다: " + String((fe && fe.message) || fe) };
  }
  var safeKey = key.replace(/[^0-9A-Za-z]+/g, "_");
  var fileName = "makdal_" + safeKey + "_" + Utilities.formatDate(new Date(), TZ, "yyyyMMdd_HHmmss") + ".jpg";
  var file;
  try {
    file = folder.createFile(Utilities.newBlob(bytes, "image/jpeg", fileName));
  } catch (ce) {
    if (isDrivePermError_(ce)) {
      return { ok: false, code: "driveperm", error: "구글 드라이브 저장 권한이 없습니다. 운영자가 setupDrivePermission 을 실행해 주세요." };
    }
    return { ok: false, code: "drive", error: "사진을 저장하지 못했습니다: " + String((ce && ce.message) || ce) };
  }
  var fileId = file.getId();
  /* 링크를 아는 사람이면 보기 가능 — 실패해도 등록은 계속합니다(그림이 안 보일 뿐). */
  try { file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (se) {}

  var imageUrl = "https://lh3.googleusercontent.com/d/" + fileId + "=w1200";
  var uploaderName = str_(who.row.name) || who.id;
  var prev = findRow_("photos", "eventKey", key);

  if (prev) {
    var oldId = str_(prev.fileId);
    if (oldId && oldId !== fileId) {
      try { DriveApp.getFileById(oldId).setTrashed(true); } catch (e2) {}
    }
    prev.fileId = fileId;
    prev.imageUrl = imageUrl;
    prev.uploaderId = who.id;
    prev.uploaderName = uploaderName;
    prev.updatedAt = now_();
    writeRow_("photos", prev, prev.__row);
  } else {
    writeRow_("photos", {
      eventKey: key, fileId: fileId, imageUrl: imageUrl,
      uploaderId: who.id, uploaderName: uploaderName, updatedAt: now_()
    });
  }

  return { ok: true, eventKey: key, photo: photoOut_(findRow_("photos", "eventKey", key)), you: who.id, state: fullState_(who.id) };
}

function actDeleteEventPhoto_(b) {
  var who = actorRow_(b);
  if (!who.ok) return { ok: false, error: who.error, code: who.code };
  var key = str_(b.eventKey);
  if (!key) return { ok: false, error: "일정을 찾을 수 없습니다.", code: "notfound" };
  var row = findRow_("photos", "eventKey", key);
  if (!row) return { ok: false, error: "등록된 단체사진이 없습니다.", code: "notfound" };

  var mine = normId_(str_(row.uploaderId)) === normId_(who.id);
  if (!mine && !isAdminRow_(who.row)) {
    return { ok: false, error: "올린 사람과 운영자만 삭제할 수 있습니다.", code: "deny" };
  }
  var fid = str_(row.fileId);
  if (fid) {
    try { DriveApp.getFileById(fid).setTrashed(true); } catch (e) {}
  }
  deleteRow_("photos", row.__row);
  return { ok: true, eventKey: key, you: who.id, state: fullState_(who.id) };
}

/* ─────────────────────────────  일정 코스 (v2.8)  ─────────────────────────────
   일정 상세의 [GPX 업로드]. 앱이 GPX 를 읽어 거리·상승고도를 계산하고 그리기용 좌표
   (최대 220점)로 줄여 보냅니다. 서버는 courses 탭에 일정마다 한 벌만 유지합니다.

   · 등록·삭제 권한 (v2.9, 화면과 같은 규칙을 서버에서도 확인합니다)
       - 정기런 코스 : 히맨 한 사람만 (다른 운영진·막달러·게스트는 내려받기만)
       - 그 밖의 일정 : 그 일정 개설자(events.creatorId) 또는 운영자(isAdmin)
   · 정기런 기본 코스(남산 막달리기)는 앱에 들어 있어 저장하지 않습니다.
     정기런 날짜에 다른 코스를 올리면 그 날짜만 업로드한 코스를 씁니다. */

/* v2.9 — 코스 수정 권한 (화면과 같은 규칙)
   · 히맨 판별은 운영자(isAdmin) 가운데 아이디가 'heman'/'히맨' 이거나 이름이 '김희남'.
     (히맨 님이 아이디를 '히맨'으로 바꿔도 members 시트의 name 은 '김희남' 으로 남아 있습니다.)
   · 정기런은 히맨만, 그 밖의 일정은 개설자(creatorId) 또는 운영자. */
function isHemanRow_(who) {
  if (!who || !who.ok || !isAdminRow_(who.row)) return false;
  var hemanId = normId_("히맨");
  var a = normId_(str_(who.id)), b = normId_(str_(who.row.id));
  if (a === "heman" || a === hemanId) return true;
  if (b === "heman" || b === hemanId) return true;
  return normName_(str_(who.row.name)) === normName_("김희남");
}
function canEditCourse_(who, mt) {
  if (!who || !who.ok || !mt) return false;
  if (mt.kind === "regular") return isHemanRow_(who);
  if (isAdminRow_(who.row)) return true;
  return !!mt.creatorId && normId_(str_(mt.creatorId)) === normId_(str_(who.id));
}

function courseOut_(r) {
  if (!r) return null;
  var key = str_(r.eventKey);
  if (!key) return null;
  var pts = [];
  try { pts = JSON.parse(String(r.ptsJson || "[]")) || []; } catch (e) { pts = []; }
  if (!pts.length) return null;
  return {
    eventKey: key,
    fileName: str_(r.fileName) || "course.gpx",
    distKm: Math.round(numOr_(r.distKm, 0) * 100) / 100,
    gainM: Math.round(numOr_(r.gainM, 0)),
    pts: pts,
    uploaderId: str_(r.uploaderId),
    uploaderName: str_(r.uploaderName),
    updatedAt: stampStr_(r.updatedAt)
  };
}

function numOr_(v, dflt) {
  var n = parseFloat(v);
  return isFinite(n) ? n : (dflt === undefined ? 0 : dflt);
}

function coursesRows_() {
  try { return readTable_("courses"); } catch (e) { return []; }
}

function actSaveEventCourse_(b) {
  var who = actorRow_(b);
  if (!who.ok) return { ok: false, error: who.error, code: who.code };

  var key = str_(b.eventKey);
  var mt = meetingByKey_(key);
  if (!mt) return { ok: false, error: "일정을 찾을 수 없습니다.", code: "notfound" };
  if (!canEditCourse_(who, mt)) {
    return { ok: false, error: mt.kind === "regular"
      ? "정기런 코스는 히맨만 바꿀 수 있습니다."
      : "이 일정의 코스는 개설자와 운영진만 바꿀 수 있습니다.", code: "deny" };
  }

  var c = b.course || {};
  var raw = c.pts || [];
  if (Object.prototype.toString.call(raw) !== "[object Array]" || raw.length < 2) {
    return { ok: false, error: "코스 좌표가 없습니다.", code: "pts" };
  }
  if (raw.length > 600) return { ok: false, error: "코스 좌표가 너무 많습니다.", code: "pts" };

  var pts = [];
  for (var i = 0; i < raw.length; i++) {
    var p = raw[i];
    if (!p || p.length < 2) continue;
    var la = numOr_(p[0], 999), lo = numOr_(p[1], 999);
    if (Math.abs(la) > 90 || Math.abs(lo) > 180) continue;
    var el = (p.length > 2 && p[2] !== null && p[2] !== "" && isFinite(parseFloat(p[2]))) ? Math.round(parseFloat(p[2])) : null;
    pts.push(el === null ? [Math.round(la * 1e6) / 1e6, Math.round(lo * 1e6) / 1e6]
                         : [Math.round(la * 1e6) / 1e6, Math.round(lo * 1e6) / 1e6, el]);
  }
  if (pts.length < 2) return { ok: false, error: "코스 좌표가 없습니다.", code: "pts" };

  var json = JSON.stringify(pts);
  if (json.length > AVATAR_MAX_CHARS) {
    return { ok: false, error: "코스 좌표가 너무 깁니다. 더 짧은 구간으로 나눠 올려 주세요.", code: "size" };
  }

  var rec = {
    eventKey: key,
    fileName: str_(c.fileName) || "course.gpx",
    distKm: Math.round(numOr_(c.distKm, 0) * 100) / 100,
    gainM: Math.round(numOr_(c.gainM, 0)),
    ptsJson: json,
    uploaderId: who.id,
    uploaderName: str_(who.row.name) || who.id,
    updatedAt: now_()
  };
  var prev = findRow_("courses", "eventKey", key);
  if (prev) writeRow_("courses", rec, prev.__row);
  else writeRow_("courses", rec);

  return { ok: true, eventKey: key, course: courseOut_(findRow_("courses", "eventKey", key)), you: who.id, state: fullState_(who.id) };
}

function actDeleteEventCourse_(b) {
  var who = actorRow_(b);
  if (!who.ok) return { ok: false, error: who.error, code: who.code };
  var key = str_(b.eventKey);
  var row = findRow_("courses", "eventKey", key);
  if (!row) return { ok: false, error: "등록된 코스가 없습니다.", code: "notfound" };
  var mtc = meetingByKey_(key);
  if (!canEditCourse_(who, mtc)) {
    return { ok: false, error: mtc && mtc.kind === "regular"
      ? "정기런 코스는 히맨만 지울 수 있습니다."
      : "이 일정의 코스는 개설자와 운영진만 지울 수 있습니다.", code: "deny" };
  }
  deleteRow_("courses", row.__row);
  return { ok: true, eventKey: key, you: who.id, state: fullState_(who.id) };
}

function commentOut_(r) {
  var id = str_(r.id);
  if (!id) return null;
  var role = str_(r.authorRole);
  if (role !== "admin" && role !== "member" && role !== "guest") role = "guest";
  return {
    id: id,
    eventKey: str_(r.eventKey),
    authorId: str_(r.authorId),
    authorName: str_(r.authorName),
    authorRole: role,
    body: String(r.body == null ? "" : r.body),
    createdAt: stampStr_(r.createdAt),
    parentId: str_(r.parentId)
  };
}

/* v2.13 — fullState_ 결과를 CacheService(스크립트 캐시)에 300초 저장합니다.
   · 캐시에는 이메일 비공개 표시(hasEmail)만 있고, 본인 이메일·mustChangePw 는 _priv 에 따로 담아
     캐시한 뒤 응답을 만들 때 해당 뷰어에게만 붙입니다. (_priv 는 캐시에만 있고 응답에는 나가지 않습니다)
   · JSON 이 FULLSTATE_CACHE_MAX(90KB)보다 크면 캐시에 넣지 않습니다(CacheService 100KB 제한).
   · 모든 POST 요청 시작 때 invalidateCache_() 로 비우므로 쓰기 뒤에는 항상 새로 읽습니다. */
function fullState_(viewerId) {
  var st = null, cache = null, raw = null;
  try {
    cache = CacheService.getScriptCache();
    raw = cache.get(FULLSTATE_CACHE_KEY);
  } catch (e) { cache = null; }
  if (raw) {
    try { st = JSON.parse(raw); } catch (e2) { st = null; }
  }
  if (!st) {
    st = buildFullState_();
    if (cache) {
      try {
        var js = JSON.stringify(st);
        if (js.length < FULLSTATE_CACHE_MAX) cache.put(FULLSTATE_CACHE_KEY, js, FULLSTATE_CACHE_TTL);
      } catch (e3) {}
    }
  }
  var priv = (st && st._priv) || {};
  if (st && st._priv !== undefined) { try { delete st._priv; } catch (e4) { st._priv = undefined; } }
  attachViewer_(st, viewerId, priv);
  return st;
}

/* 본인에게만: 등록 이메일(email)과 임시 비밀번호 사용 여부(mustChangePw)를 붙입니다. */
function attachViewer_(st, viewerId, priv) {
  if (!st || !st.members || !viewerId) return;
  var want = normId_(viewerId);
  if (!want) return;
  for (var i = 0; i < st.members.length; i++) {
    var m = st.members[i];
    if (normId_(str_(m.id)) !== want) continue;
    var p = priv[str_(m.id)] || priv[String(i)] || {};
    m.email = p.email || "";
    m.mustChangePw = !!p.mustChangePw;
    return;
  }
}

function buildFullState_() {
  var cfg = configMap_();
  var mrows = readTable_("members");
  var members = [];
  var priv = {};
  for (var i = 0; i < mrows.length; i++) {
    var m = memberOut_(mrows[i], cfg);
    if (m) {
      members.push(m);
      priv[str_(m.id)] = { email: normEmail_(mrows[i].email), mustChangePw: truthy_(mrows[i].mustChangePw) };
    }
  }

  var prows = readTable_("pending");
  var pending = [];
  for (var p = 0; p < prows.length; p++) {
    var st = str_(prows[p].status) || "pending";
    if (st !== "pending") continue;
    var pid = str_(prows[p].id);
    if (!pid) continue;
    pending.push({
      id: pid,
      nickname: pid,
      name: str_(prows[p].name),
      at: str_(prows[p].requestedAt)
    });
  }

  var erows = readTable_("events", ["time"]);
  var events = [];
  for (var e = 0; e < erows.length; e++) {
    var ev = eventOut_(erows[e]);
    if (ev) events.push(ev);
  }

  var rrs = readTable_("rsvps");
  var rsvps = {};
  for (var r = 0; r < rrs.length; r++) {
    var ek = str_(rrs[r].eventKey), mid = str_(rrs[r].memberId);
    if (!ek || !mid) continue;
    rsvps[ek] = rsvps[ek] || [];
    if (rsvps[ek].indexOf(mid) < 0) rsvps[ek].push(mid);
  }
  for (var rk in rsvps) if (rsvps.hasOwnProperty(rk)) rsvps[rk].sort();

  var arows = readTable_("attendance");
  var attended = {};
  for (var a = 0; a < arows.length; a++) {
    var ak = str_(arows[a].eventKey), am = str_(arows[a].memberId);
    if (!ak || !am) continue;
    attended[ak] = attended[ak] || [];
    if (attended[ak].indexOf(am) < 0) attended[ak].push(am);
  }
  for (var akk in attended) if (attended.hasOwnProperty(akk)) attended[akk].sort();

  var nrows = readTable_("regNotes");
  var regNotes = {};
  for (var n = 0; n < nrows.length; n++) {
    var nd = dateStr_(nrows[n].date);
    if (!nd) continue;
    regNotes[nd] = str_(nrows[n].note);
  }

  /* 댓글 — 오래된 순(작성 순서). 같은 시각이면 시트에 먼저 들어온 행이 앞입니다. */
  var crows = commentsRows_();
  var comments = [];
  for (var c = 0; c < crows.length; c++) {
    var cm = commentOut_(crows[c]);
    if (cm && cm.eventKey) comments.push(cm);
  }
  comments.sort(function (a, b) {
    if (a.createdAt === b.createdAt) return 0;
    return a.createdAt < b.createdAt ? -1 : 1;
  });

  /* 좋아요 — { comment: { 댓글ID: [회원ID…] }, event: { eventKey: [회원ID…] } }
     likes 탭이 없거나 비어 있어도 sync 전체가 깨지지 않습니다. */
  var likes = likesMap_();

  /* 단체사진 — eventKey → 사진 1장 (photos 탭이 없어도 빈 맵으로 동작) */
  var phrows = photosRows_();
  var photos = {};
  for (var ph = 0; ph < phrows.length; ph++) {
    var pf = photoOut_(phrows[ph]);
    if (pf) photos[pf.eventKey] = pf;
  }

  /* 코스 — eventKey → 코스 한 벌. courses 탭이 없거나 비어 있어도 sync 는 그대로 동작합니다. */
  var courses = {};
  var corows = coursesRows_();
  for (var co = 0; co < corows.length; co++) {
    var cs = courseOut_(corows[co]);
    if (cs) courses[cs.eventKey] = cs;
  }

  var config = {
    guestCode: cfg.guestCode || "RUN2027",
    guestCodePeriod: cfg.guestCodePeriod || "monthly",
    guestCodeChangedAt: cfg.guestCodeChangedAt || today_(),
    regularTitle: cfg.regularTitle || "막달리기 정기런",
    regularTime: hm24_(cfg.regularTime) || cfg.regularTime || "19:30",
    regularPlace: cfg.regularPlace || "안씨막걸리",
    regularTarget: cfg.regularTarget === "member" ? "member" : "all",
    regularCountForQual: cfg.regularCountForQual === "false" ? "false" : "true"
  };
  for (var k in cfg) {
    if (!cfg.hasOwnProperty(k)) continue;
    if (k.indexOf("approval:") === 0) config[k] = cfg[k];
  }

  return {
    members: members,
    pending: pending,
    events: events,
    rsvps: rsvps,
    attended: attended,
    regNotes: regNotes,
    config: config,
    comments: comments,
    photos: photos,
    likes: likes,
    courses: courses,
    _priv: priv     /* v2.13 — 캐시에만 담기고 응답에서는 fullState_ 가 지웁니다 */
  };
}

/* ─────────────────────────────  토큰  ───────────────────────────── */

function sessions_() {
  var raw = PropertiesService.getScriptProperties().getProperty(SESSION_PROP);
  if (!raw) return {};
  try { return JSON.parse(raw) || {}; } catch (e) { return {}; }
}

function saveSessions_(obj) {
  PropertiesService.getScriptProperties().setProperty(SESSION_PROP, JSON.stringify(obj));
}

function newToken_(memberId) {
  var all = sessions_();
  var t = "t" + Date.now().toString(36) + Math.floor(Math.random() * 1e9).toString(36);
  var exp = Date.now() + TOKEN_DAYS * 86400000;
  all[t] = { id: String(memberId), exp: exp };
  var keys = Object.keys(all), pruned = {}, i;
  for (i = 0; i < keys.length; i++) {
    if (all[keys[i]] && all[keys[i]].exp > Date.now()) pruned[keys[i]] = all[keys[i]];
  }
  saveSessions_(pruned);
  return t;
}

function dropToken_(token) {
  if (!token) return;
  var all = sessions_();
  if (all[token]) { delete all[token]; saveSessions_(all); }
}

function requireToken_(token) {
  var t = str_(token);
  if (!t) return { ok: false, error: "로그인이 필요합니다.", code: "auth" };
  var all = sessions_();
  var s = all[t];
  if (!s) return { ok: false, error: "세션이 만료되었습니다. 다시 로그인해 주세요.", code: "auth" };
  if (!s.exp || s.exp < Date.now()) {
    delete all[t]; saveSessions_(all);
    return { ok: false, error: "세션이 만료되었습니다. 다시 로그인해 주세요.", code: "auth" };
  }
  var mid = str_(s.id);
  var row = findRow_("members", "id", mid);
  if (!row) return { ok: false, error: "명단에서 계정을 찾을 수 없습니다.", code: "auth" };
  return { ok: true, id: mid, row: row, token: t };
}

function isAdminRow_(row) { return truthy_(row && row.isAdmin); }

function actorRow_(b) {
  var who = requireToken_(b.token);
  return who;
}

/* ─────────────────────────────  로그인  ───────────────────────────── */

function actLogin_(b) {
  var id = str_(b.id);
  var pw = String(b.password == null ? "" : b.password);
  if (!id) return { ok: false, error: "아이디(ID)를 입력해 주세요.", code: "id" };
  var row = findMemberByNick_(id);
  if (!row) {
    var preq = pendingByNick_(id);
    if (preq) return { ok: false, error: "막달러 등록이 접수되어 있어요. 운영진 승인 후 로그인할 수 있어요. (요청 " + str_(preq.requestedAt) + ")", code: "waiting" };
    return { ok: false, error: "등록된 아이디(ID)가 없어요.", code: "id" };
  }
  var role = str_(row.role) === "member" ? "member" : "guest";
  if (!truthy_(row.isAdmin) && role !== "member") {
    return { ok: false, error: "게스트는 '게스트' 탭에서 아이디·이름·게스트 코드로 입장해 주세요.", code: "guestOnly" };
  }
  if (!pw) return { ok: false, error: "비밀번호를 입력해 주세요.", code: "pw" };
  if (!str_(row.pwHash) || hashPw_(pw, row.salt) !== str_(row.pwHash)) {
    return { ok: false, error: truthy_(row.isAdmin) ? "운영자 코드가 맞지 않아요." : "비밀번호가 맞지 않아요.", code: "pw" };
  }
  var token = newToken_(str_(row.id));
  return { ok: true, token: token, you: str_(row.id), state: fullState_(str_(row.id)) };
}

/* 게스트 입장 — 명단에 있는 게스트는 이름·코드를 확인해 입장시키고,
   처음 오는 사람은 게스트 코드가 맞을 때만 명단에 게스트로 자동 등록합니다. */
function actGuestEnter_(b) {
  var id = normId_(b.id), displayName = str_(b.name).replace(/\s+/g, " "), name = normName_(b.name);
  var code = normCode_(b.code);
  if (!id) return { ok: false, error: "아이디(ID)를 입력해 주세요.", code: "id" };
  if (!name) return { ok: false, error: "이름을 입력해 주세요.", code: "name" };
  if (!code) return { ok: false, error: "게스트 코드를 입력해 주세요.", code: "code" };
  var cfg = configMap_();
  var shared = normCode_(cfg.guestCode || "RUN2027");
  var row = findMemberByNick_(id);

  if (row) {
    if (truthy_(row.isAdmin) || str_(row.role) === "member") {
      return { ok: false, error: "막달러는 '막달러' 탭에서 아이디·비밀번호로 입장해 주세요.", code: "memberOnly" };
    }
    if (normName_(row.name) !== name) return { ok: false, error: "아이디(ID)와 이름이 서로 맞지 않아요.", code: "name2" };
    if (code !== shared) return { ok: false, error: "게스트 코드가 맞지 않아요.", code: "guestCode" };
    var token = newToken_(str_(row.id));
    return { ok: true, token: token, you: str_(row.id), state: fullState_(str_(row.id)) };
  }

  /* 신규 게스트 — 코드가 맞지 않으면 명단에 행을 만들지 않습니다.
     doPost가 스크립트 잠금을 잡고 있어 같은 아이디가 동시에 두 번 생기지 않습니다. */
  if (code !== shared) return { ok: false, error: "게스트 코드가 맞지 않아요.", code: "guestCode" };
  if (!/^[0-9a-z가-힣._-]{2,16}$/.test(id)) {
    return { ok: false, error: "아이디는 2~16자의 영문·숫자·한글·_ . - 만 쓸 수 있어요.", code: "id" };
  }
  if (displayName.length > 20) return { ok: false, error: "이름은 20자 이내로 입력해 주세요.", code: "name" };

  writeRow_("members", {
    id: id, name: displayName, role: "guest", pwHash: "", salt: "",
    isAdmin: "FALSE", isCaptain: "FALSE",
    joinedAt: today_(), avatar: "", visitsJson: "[]", updatedAt: now_()
  });
  var created = findMemberByNick_(id);
  if (!created) return { ok: false, error: "게스트 등록에 실패했어요. 잠시 후 다시 시도해 주세요.", code: "exception" };
  var newTok = newToken_(str_(created.id));
  return { ok: true, token: newTok, you: str_(created.id), created: true, state: fullState_(str_(created.id)) };
}

function actLogout_(b) {
  dropToken_(b.token);
  return { ok: true };
}

/* ─────────────────────────────  비밀번호 분실 · 임시 비번 메일 (v2.13)  ─────────────────────────────
   [막달러] 로그인 화면의 '비번을 잊으셨나요?' → 아이디(ID) + 등록 이메일.
   · 일치하는 막달러/운영자 계정이 있으면 임시 비밀번호(makdal + 숫자 4자리)를 만들어
     MailApp 으로 발송하고, members 행의 pwHash·salt 를 바꾸고 mustChangePw=TRUE 로 표시합니다.
   · 응답은 일치 여부와 관계없이 항상 같은 문구입니다(계정·이메일 존재 여부를 노출하지 않음).
   · 아이디·이메일마다 5분 간격으로 제한합니다(CacheService).
   · MailApp 의 noReply:true 는 Google Workspace 전용이라 소비자 Gmail 에서 거부되면
     발신자 이름만 붙여 다시 보냅니다(발신: whi2hn@gmail.com · 이름: 막달리기 (발신전용)). */
function pwResetMailBody_(memberName, memberId, tempPw) {
  return [
    "남산 막달리기 · 임시 비밀번호 안내",
    "",
    (memberName ? memberName + " 님, " : "") + "비밀번호 재설정 요청으로 임시 비밀번호를 보내 드립니다.",
    "",
    "아이디(ID): " + memberId,
    "임시 비밀번호: " + tempPw,
    "",
    "앱 주소: " + MAKDAL_APP_URL,
    "",
    "1) [막달러] 탭에서 위 아이디(ID)와 임시 비밀번호로 로그인합니다.",
    "2) ☰ → 계정 설정 → 비밀번호 변경에서 새 비밀번호로 바꿔 주세요.",
    "",
    "임시 비밀번호는 본인만 사용해 주세요. 요청하지 않으셨다면 운영진에게 알려 주세요.",
    "— 남산 막달리기 (발신전용)"
  ].join("\n");
}

function sendResetMail_(to, subject, body) {
  /* 1차: 발신자 이름 + noReply (Workspace 계정이면 그대로, 소비자 Gmail 이면 거부될 수 있음) */
  try {
    MailApp.sendEmail({ to: to, subject: subject, body: body, name: MAIL_FROM_NAME, noReply: true });
    return true;
  } catch (e1) {}
  /* 2차: 소비자 Gmail 폽백 — 발신자 이름만 붙여 발송 */
  try {
    MailApp.sendEmail({ to: to, subject: subject, body: body, name: MAIL_FROM_NAME });
    return true;
  } catch (e2) {
    try { console.error("makdal pwreset mail failed: " + String((e2 && e2.message) || e2)); } catch (e3) {}
    return false;
  }
}

function actRequestPwReset_(b) {
  var idRaw = str_(b.id);
  var em = normEmail_(b.email);
  if (!idRaw) return { ok: false, error: "아이디(ID)를 입력해 주세요.", code: "id" };
  if (!em) return { ok: false, error: "등록한 이메일을 입력해 주세요.", code: "email" };
  if (!emailValid_(em)) return { ok: false, error: "이메일 형식이 올바르지 않습니다. 예: name@example.com", code: "email" };

  /* 5분 간격 제한 — 아이디·이메일 각각 */
  var cache = null, kId = "pwr:id:" + normId_(idRaw), kEm = "pwr:em:" + em;
  try {
    cache = CacheService.getScriptCache();
    if (cache.get(kId) || cache.get(kEm)) {
      return { ok: false, error: "잠시 후 다시 시도해 주세요 (5분 간격).", code: "rate" };
    }
    cache.put(kId, "1", PW_RESET_COOLDOWN);
    cache.put(kEm, "1", PW_RESET_COOLDOWN);
  } catch (e) {}

  var row = findMemberByNick_(idRaw);
  var matched = false;
  if (row) {
    var role = str_(row.role) === "member" ? "member" : "guest";
    var allowed = truthy_(row.isAdmin) || role === "member";
    var rowEmail = normEmail_(row.email);
    if (allowed && rowEmail && rowEmail === em) matched = true;
  }
  /* 일치하지 않아도 같은 성공 문구를 돌려줍니다(계정·이메일 존재 여부 비노출). */
  if (!matched) return { ok: true, message: PW_RESET_MSG };

  var tempPw = "makdal" + ("0000" + Math.floor(Math.random() * 10000)).slice(-4);
  var salt = salt_();
  var mailBody = pwResetMailBody_(str_(row.name), str_(row.id), tempPw);
  var sent = sendResetMail_(em, "[막달리기] 임시 비밀번호 안내", mailBody);
  if (!sent) return { ok: true, message: PW_RESET_MSG };   /* 메일 실패도 같은 문구(운영진이 로그에서 확인) */

  ensureEmailCols_("members");
  row.pwHash = hashPw_(tempPw, salt);
  row.salt = salt;
  row.mustChangePw = "TRUE";
  row.updatedAt = now_();
  writeRow_("members", row, row.__row);
  invalidateCache_();
  return { ok: true, message: PW_RESET_MSG };
}

function findMemberByNick_(rawId) {
  var k = normId_(rawId);
  if (!k) return null;
  var rows = readTable_("members");
  for (var i = 0; i < rows.length; i++) if (normId_(rows[i].id) === k) return rows[i];
  return null;
}

function findMemberByName_(rawName) {
  var k = normName_(rawName);
  if (!k) return null;
  var rows = readTable_("members");
  for (var i = 0; i < rows.length; i++) if (normName_(rows[i].name) === k) return rows[i];
  return null;
}

function pendingByNick_(rawId) {
  var k = normId_(rawId);
  if (!k) return null;
  var rows = readTable_("pending");
  for (var i = 0; i < rows.length; i++) {
    if ((str_(rows[i].status) || "pending") !== "pending") continue;
    if (normId_(rows[i].id) === k) return rows[i];
  }
  return null;
}

/* ─────────────────────────────  막달러 등록 요청·승인  ───────────────────────────── */

function actRegisterPending_(b) {
  var id = str_(b.id), name = str_(b.name), h = str_(b.pwHash), salt = str_(b.salt);
  var email = normEmail_(b.email);   /* v2.13 — 비번 분실 시 임시 비번을 보낼 등록 이메일 */
  if (!id) return { ok: false, error: "아이디(ID)를 입력해 주세요.", code: "id" };
  if (!/^[0-9A-Za-z가-힣._-]{2,16}$/.test(id)) return { ok: false, error: "아이디는 2~16자의 영문·숫자·한글·_ . - 만 쓸 수 있어요.", code: "id" };
  if (!name) return { ok: false, error: "이름을 입력해 주세요.", code: "name" };
  if (email && !emailValid_(email)) return { ok: false, error: "이메일 형식이 올바르지 않습니다. 예: name@example.com", code: "email" };
  if (!h || !salt) return { ok: false, error: "비밀번호를 다시 입력해 주세요.", code: "pw" };
  if (findMemberByNick_(id)) {
    var m = findMemberByNick_(id);
    if (str_(m.pwHash)) return { ok: false, error: "이미 등록된 아이디(ID)예요. [막달러] 탭에서 로그인해 주세요.", code: "dup" };
  }
  var dup = pendingByNick_(id);
  if (dup) return { ok: true, dup: true, at: str_(dup.requestedAt), id: str_(dup.id), name: str_(dup.name) };
  ensureEmailCols_("pending");
  writeRow_("pending", {
    id: id, name: name, pwHash: h, salt: salt,
    requestedAt: str_(b.requestedAt) || now_(), status: "pending", email: email
  });
  return { ok: true, at: str_(b.requestedAt) || now_(), id: id, name: name };
}

function actApprovePending_(b) {
  var who = actorRow_(b);
  if (!who.ok) return { ok: false, error: who.error, code: who.code };
  if (!isAdminRow_(who.row)) return { ok: false, error: "입장 승인 권한이 없습니다.", code: "deny" };
  var pid = str_(b.id);
  var preq = findRow_("pending", "id", pid);
  if (!preq) return { ok: false, error: "요청을 찾을 수 없습니다.", code: "notfound" };

  var byId = findMemberByNick_(pid);
  var byName = byId ? null : findMemberByName_(preq.name);
  var target = byId || byName;
  var result;
  var preqEmail = normEmail_(preq.email);   /* v2.13 — 등록 신청 때 받은 이메일을 멤버 행으로 옮김 */
  if (preqEmail && !emailValid_(preqEmail)) preqEmail = "";
  ensureEmailCols_("members");

  if (target) {
    var patch = { pwHash: str_(preq.pwHash), salt: str_(preq.salt), updatedAt: now_() };
    if (preqEmail) patch.email = preqEmail;
    /* v2.5 — 이미 명단에 있는 게스트가 비밀번호를 정해 막달러 등록을 신청한 경우,
       승인과 함께 role 도 막달러로 올려야 막달러 탭에서 로그인할 수 있습니다.
       (예전에는 해시만 넣어 role 이 guest 로 남아 로그인이 막혔습니다.) */
    if (!truthy_(target.isAdmin) && str_(target.role) !== "member") {
      patch.role = "member";
      patch.joinedAt = dateStr_(target.joinedAt) || today_();
    }
    var newId = str_(target.id);
    if (byName && normId_(byName.id) !== normId_(pid)) {
      if (findMemberByNick_(pid)) return { ok: false, error: "같은 아이디가 이미 있습니다.", code: "dup" };
      newId = pid;
      patch.id = pid;
    }
    var all = {};
    for (var k in target) if (target.hasOwnProperty(k)) all[k] = target[k];
    for (var kk in patch) if (patch.hasOwnProperty(kk)) all[kk] = patch[kk];
    writeRow_("members", all, target.__row);
    if (newId !== str_(target.id)) renameRefs_(str_(target.id), newId);
    result = { created: false, memberId: newId, kept: parseVisits_(target.visitsJson).length };
  } else {
    var mNew = {
      id: pid, name: str_(preq.name), role: "member",
      pwHash: str_(preq.pwHash), salt: str_(preq.salt),
      isAdmin: "FALSE", isCaptain: "FALSE",
      joinedAt: today_(), avatar: "", visitsJson: "[]", updatedAt: now_(),
      email: preqEmail, mustChangePw: "FALSE"
    };
    writeRow_("members", mNew);
    result = { created: true, memberId: pid, kept: 0 };
  }
  deleteRow_("pending", preq.__row);
  return { ok: true, created: result.created, memberId: result.memberId, kept: result.kept, you: who.id, state: fullState_(who.id) };
}

function actRejectPending_(b) {
  var who = actorRow_(b);
  if (!who.ok) return { ok: false, error: who.error, code: who.code };
  if (!isAdminRow_(who.row)) return { ok: false, error: "입장 승인 권한이 없습니다.", code: "deny" };
  var preq = findRow_("pending", "id", str_(b.id));
  if (!preq) return { ok: false, error: "요청을 찾을 수 없습니다.", code: "notfound" };
  preq.status = "rejected";
  writeRow_("pending", preq, preq.__row);
  return { ok: true, you: who.id, state: fullState_(who.id) };
}

function renameRefs_(oldId, newId) {
  var r = readTable_("rsvps");
  for (var i = 0; i < r.length; i++) {
    if (str_(r[i].memberId) === oldId) { r[i].memberId = newId; writeRow_("rsvps", r[i], r[i].__row); }
  }
  var a = readTable_("attendance");
  for (var j = 0; j < a.length; j++) {
    if (str_(a[j].memberId) === oldId) { a[j].memberId = newId; writeRow_("attendance", a[j], a[j].__row); }
  }
  var e = readTable_("events");
  for (var k = 0; k < e.length; k++) {
    if (str_(e[k].creatorId) === oldId) { e[k].creatorId = newId; writeRow_("events", e[k], e[k].__row); }
  }
  var cfg = readTable_("config");
  for (var c = 0; c < cfg.length; c++) {
    if (str_(cfg[c].key) === "approval:" + normId_(oldId)) {
      cfg[c].key = "approval:" + normId_(newId);
      writeRow_("config", cfg[c], cfg[c].__row);
    }
  }
}

/* ─────────────────────────────  참석 신청  ───────────────────────────── */

function actToggleRsvp_(b) {
  var who = actorRow_(b);
  if (!who.ok) return { ok: false, error: who.error, code: who.code };
  var key = str_(b.eventKey);
  var mid = str_(b.memberId) || who.id;
  if (mid !== who.id && !isAdminRow_(who.row)) return { ok: false, error: "다른 사람의 신청은 바꿀 수 없습니다.", code: "deny" };
  var mt = meetingByKey_(key);
  if (!mt) return { ok: false, error: "일정을 찾을 수 없습니다.", code: "notfound" };
  if (mt.closed) return { ok: false, error: "마감된 모임입니다.", code: "closed" };

  var existing = null, rows = readTable_("rsvps");
  for (var i = 0; i < rows.length; i++) {
    if (str_(rows[i].eventKey) === key && str_(rows[i].memberId) === mid) { existing = rows[i]; break; }
  }
  var on;
  if (existing) { deleteRow_("rsvps", existing.__row); on = false; }
  else { writeRow_("rsvps", { eventKey: key, memberId: mid, createdAt: now_() }); on = true; }
  return { ok: true, on: on, you: who.id, state: fullState_(who.id) };
}

/* ─────────────────────────────  출석 체크  ───────────────────────────── */

function actToggleAttendance_(b) {
  var who = actorRow_(b);
  if (!who.ok) return { ok: false, error: who.error, code: who.code };
  var key = str_(b.eventKey);
  var mid = str_(b.memberId) || who.id;
  var mt = meetingByKey_(key);
  if (!mt) return { ok: false, error: "일정을 찾을 수 없습니다.", code: "notfound" };
  if (!canCheck_(who, mt)) return { ok: false, error: "출석 체크 권한이 없습니다.", code: "deny" };
  var target = findRow_("members", "id", mid);
  if (!target) return { ok: false, error: "대상을 찾을 수 없습니다.", code: "notfound" };

  var rows = readTable_("attendance");
  var existing = null;
  for (var i = 0; i < rows.length; i++) {
    if (str_(rows[i].eventKey) === key && str_(rows[i].memberId) === mid) { existing = rows[i]; break; }
  }
  var wantOn = b.on === undefined ? !existing : !!b.on;
  var roleAt = null;

  if (wantOn && !existing) {
    roleAt = roleForDate_(target, mt.date);
    writeRow_("attendance", { eventKey: key, memberId: mid, roleAtVisit: roleAt, checkedAt: now_(), checkedBy: who.id });
    if (mt.kind === "regular" || mt.countForQual) addVisit_(target, mt.date, roleAt);
    if (mt.kind === "event") ensureRsvp_(key, mid);
  } else if (!wantOn && existing) {
    roleAt = str_(existing.roleAtVisit) || null;
    deleteRow_("attendance", existing.__row);
    if (mt.kind === "regular" || mt.countForQual) removeVisit_(target, mt.date);
  }
  return { ok: true, on: wantOn, roleAt: roleAt, you: who.id, state: fullState_(who.id) };
}

function actBulkAttendance_(b) {
  var who = actorRow_(b);
  if (!who.ok) return { ok: false, error: who.error, code: who.code };
  var key = str_(b.eventKey);
  var mt = meetingByKey_(key);
  if (!mt) return { ok: false, error: "일정을 찾을 수 없습니다.", code: "notfound" };
  if (!canCheck_(who, mt)) return { ok: false, error: "출석 체크 권한이 없습니다.", code: "deny" };
  var ids = b.memberIds || [];
  var adone = 0, arows = readTable_("attendance");
  for (var i = 0; i < ids.length; i++) {
    var mid = str_(ids[i]);
    var target = findRow_("members", "id", mid);
    if (!target) continue;
    var has = false;
    for (var j = 0; j < arows.length; j++) {
      if (str_(arows[j].eventKey) === key && str_(arows[j].memberId) === mid) { has = true; break; }
    }
    if (has) continue;
    var roleAt = roleForDate_(target, mt.date);
    writeRow_("attendance", { eventKey: key, memberId: mid, roleAtVisit: roleAt, checkedAt: now_(), checkedBy: who.id });
    if (mt.kind === "regular" || mt.countForQual) addVisit_(target, mt.date, roleAt);
    adone++;
  }
  return { ok: true, count: adone, you: who.id, state: fullState_(who.id) };
}

function canCheck_(who, mt) {
  if (isAdminRow_(who.row)) return true;
  if (truthy_(who.row.isCaptain)) return true;
  if (mt && mt.kind === "event" && mt.creatorId && normId_(mt.creatorId) === normId_(who.id)) return true;
  return false;
}

function ensureRsvp_(key, mid) {
  var rows = readTable_("rsvps");
  for (var i = 0; i < rows.length; i++) {
    if (str_(rows[i].eventKey) === key && str_(rows[i].memberId) === mid) return;
  }
  writeRow_("rsvps", { eventKey: key, memberId: mid, createdAt: now_() });
}

function addVisit_(memberRow, date, role) {
  var visits = parseVisits_(memberRow.visitsJson);
  for (var i = 0; i < visits.length; i++) if (visits[i].d === date) return;
  visits.push({ d: date, role: role === "member" ? "member" : "guest" });
  visits.sort(function (a, b) { return a.d < b.d ? -1 : (a.d > b.d ? 1 : 0); });
  memberRow.visitsJson = JSON.stringify(visits);
  memberRow.updatedAt = now_();
  writeRow_("members", memberRow, memberRow.__row);
}

function removeVisit_(memberRow, date) {
  var visits = parseVisits_(memberRow.visitsJson), out = [];
  for (var i = 0; i < visits.length; i++) if (visits[i].d !== date) out.push(visits[i]);
  if (out.length === visits.length) return;
  memberRow.visitsJson = JSON.stringify(out);
  memberRow.updatedAt = now_();
  writeRow_("members", memberRow, memberRow.__row);
}

/* ─────────────────────────────  일정  ───────────────────────────── */

function meetingByKey_(key) {
  if (!key) return null;
  if (key.indexOf("reg:") === 0) {
    var d = dateStr_(key.slice(4));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return null;
    return { key: key, kind: "regular", date: d, countForQual: true, closed: false, creatorId: "" };
  }
  if (key.indexOf("ev:") === 0) {
    var id = key.slice(3);
    var row = findRow_("events", "id", id);
    if (!row) return null;
    var ev = eventOut_(row);
    return { key: key, kind: "event", date: ev.date, countForQual: ev.countForQual, closed: ev.closed, creatorId: ev.creatorId, id: id };
  }
  return null;
}

function actSaveEvent_(b) {
  var who = actorRow_(b);
  if (!who.ok) return { ok: false, error: who.error, code: who.code };
  var e = b.event || {};
  var id = str_(e.id);
  if (!id) return { ok: false, error: "일정 ID가 없습니다.", code: "id" };
  var existing = findRow_("events", "id", id);
  var cat = str_(e.cat) || "event";
  if (!/^(event|trail|race)$/.test(cat)) cat = "event";
  var date = dateStr_(e.date);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { ok: false, error: "날짜를 확인해 주세요.", code: "date" };

  if (existing) {
    if (!isAdminRow_(who.row) && normId_(str_(existing.creatorId)) !== normId_(who.id)) {
      return { ok: false, error: "이 방은 개설자 본인과 운영자만 고칠 수 있습니다.", code: "deny" };
    }
    existing.type = cat;
    existing.title = str_(e.title) || str_(existing.title) || "새 일정";
    existing.date = date;
    existing.time = str_(e.time) || "19:00";
    existing.place = str_(e.location);
    existing.target = str_(e.target) === "member" ? "member" : "all";
    existing.note = String(e.note == null ? "" : e.note);
    existing.countForQual = truthy_(e.countForQual) ? "TRUE" : "FALSE";
    existing.closed = truthy_(existing.closed) ? "TRUE" : "FALSE";
    existing.updatedAt = now_();
    writeRow_("events", existing, existing.__row);
    return { ok: true, id: id, created: false, you: who.id, state: fullState_(who.id) };
  }

  /* 새 일정 — 운영자 또는 정식 막달러(role=member)만 */
  if (!isAdminRow_(who.row) && str_(who.row.role) !== "member") {
    return { ok: false, error: "일정 개설은 막달러와 운영자만 할 수 있습니다.", code: "deny" };
  }
  writeRow_("events", {
    id: id, type: cat, title: str_(e.title) || "새 일정", date: date, time: str_(e.time) || "19:00",
    place: str_(e.location), target: str_(e.target) === "member" ? "member" : "all",
    note: String(e.note == null ? "" : e.note),
    countForQual: truthy_(e.countForQual) ? "TRUE" : "FALSE",
    creatorId: str_(e.creatorId) || who.id,
    closed: "FALSE", createdAt: now_(), updatedAt: now_()
  });
  return { ok: true, id: id, created: true, you: who.id, state: fullState_(who.id) };
}

function actToggleCloseEvent_(b) {
  var who = actorRow_(b);
  if (!who.ok) return { ok: false, error: who.error, code: who.code };
  var row = findRow_("events", "id", str_(b.eventId));
  if (!row) return { ok: false, error: "일정을 찾을 수 없습니다.", code: "notfound" };
  if (!isAdminRow_(who.row) && normId_(str_(row.creatorId)) !== normId_(who.id)) {
    return { ok: false, error: "방 마감은 개설자 본인과 운영자만 할 수 있습니다.", code: "deny" };
  }
  row.closed = truthy_(row.closed) ? "FALSE" : "TRUE";
  row.updatedAt = now_();
  writeRow_("events", row, row.__row);
  return { ok: true, closed: truthy_(row.closed), you: who.id, state: fullState_(who.id) };
}

function actDeleteEvent_(b) {
  var who = actorRow_(b);
  if (!who.ok) return { ok: false, error: who.error, code: who.code };
  var id = str_(b.eventId);
  var row = findRow_("events", "id", id);
  if (!row) return { ok: false, error: "일정을 찾을 수 없습니다.", code: "notfound" };
  if (!isAdminRow_(who.row) && normId_(str_(row.creatorId)) !== normId_(who.id)) {
    return { ok: false, error: "방 삭제는 개설자 본인과 운영자만 할 수 있습니다.", code: "deny" };
  }
  var key = "ev:" + id;
  deleteRows_("rsvps", function (r) { return str_(r.eventKey) === key; });
  deleteRows_("attendance", function (r) { return str_(r.eventKey) === key; });
  try { deleteRows_("comments", function (c) { return str_(c.eventKey) === key; }); } catch (e) {}
  try { deleteRows_("likes", function (l) { return str_(l.targetType) === "event" && str_(l.targetId) === key; }); } catch (eL) {}
  try { deleteRows_("courses", function (c) { return str_(c.eventKey) === key; }); } catch (eC) {}
  try {
    deleteRows_("photos", function (p) {
      if (str_(p.eventKey) !== key) return false;
      var fid = str_(p.fileId);
      if (fid) { try { DriveApp.getFileById(fid).setTrashed(true); } catch (e2) {} }
      return true;
    });
  } catch (e3) {}
  deleteRow_("events", row.__row);
  return { ok: true, you: who.id, state: fullState_(who.id) };
}

/* ─────────────────────────────  게스트 삭제 (v2.5)  ─────────────────────────────
   운영 콘솔 🗂 막달러 명단 → 게스트 탭의 🗑 삭제.
   실수로 막달러·운영자가 지워지지 않도록 서버에서 한 번 더 막고(운영자만 · isAdmin/role=member 차단),
   그 사람의 rsvps·attendance 행과 승격 승인 스탬프(approval:<id>)를 함께 지워 고아 데이터를 남기지 않습니다. */
function actDeleteGuest_(b) {
  var who = actorRow_(b);
  if (!who.ok) return { ok: false, error: who.error, code: who.code };
  if (!isAdminRow_(who.row)) return { ok: false, error: "게스트 삭제는 운영자만 할 수 있습니다.", code: "deny" };

  var mid = str_(b.memberId);
  if (!mid) return { ok: false, error: "삭제할 게스트를 찾을 수 없습니다.", code: "notfound" };
  var target = findMemberByNick_(mid);
  if (!target) return { ok: false, error: "삭제할 게스트를 찾을 수 없습니다.", code: "notfound" };
  if (isAdminRow_(target)) return { ok: false, error: "운영자는 삭제할 수 없습니다.", code: "deny" };
  if (str_(target.role) === "member") {
    return { ok: false, error: "막달러는 삭제할 수 없습니다. 자격 변경은 승인 절차로 처리해 주세요.", code: "deny" };
  }

  var targetId = str_(target.id);
  var want = normId_(targetId);
  var nRsvp = deleteRows_("rsvps", function (r) { return normId_(str_(r.memberId)) === want; });
  var nAtt = deleteRows_("attendance", function (r) { return normId_(str_(r.memberId)) === want; });
  deleteRow_("members", target.__row);

  /* 이 사람이 눌렀던 좋아요도 함께 정리 (다른 사람이 누른 좋아요는 그대로) */
  try { deleteRows_("likes", function (l) { return normId_(str_(l.memberId)) === want; }); } catch (e) {}

  /* 남겨 두면 같은 아이디가 다시 들어와 한 사람만 스탬프를 찍어도 두 스탬프가 모두 찬 것으로 보입니다. */
  try {
    var cfgKey = findRow_("config", "key", "approval:" + want);
    if (cfgKey) deleteRow_("config", cfgKey.__row);
  } catch (e) {}

  return { ok: true, memberId: targetId, removed: { rsvps: nRsvp, attendance: nAtt }, you: who.id, state: fullState_(who.id) };
}

/* ─────────────────────────────  막달러(정식 멤버) 삭제 (v2.6)  ─────────────────────────────
   운영 콘솔 KPI '막달러' 팝업·🗂 막달러 명단·상세 시트의 🗑.
   실수 방지: 운영자만 · 운영자(isAdmin) 계정과 본인 계정은 서버에서 한 번 더 막습니다.
   그 사람의 rsvps·attendance·likes·pending(승격 신청)·approval 스탬프를 함께 지워
   고아 데이터를 남기지 않습니다(댓글은 모임 기록이라 그대로 둡니다). */
function actDeleteMember_(b) {
  var who = actorRow_(b);
  if (!who.ok) return { ok: false, error: who.error, code: who.code };
  if (!isAdminRow_(who.row)) return { ok: false, error: "명단 삭제는 운영자만 할 수 있습니다.", code: "deny" };

  var mid = str_(b.memberId);
  if (!mid) return { ok: false, error: "삭제할 사람을 찾을 수 없습니다.", code: "notfound" };
  var target = findMemberByNick_(mid);
  if (!target) return { ok: false, error: "삭제할 사람을 찾을 수 없습니다.", code: "notfound" };
  if (isAdminRow_(target)) return { ok: false, error: "운영자 계정은 삭제할 수 없습니다.", code: "deny" };
  if (normId_(str_(target.id)) === normId_(who.id)) {
    return { ok: false, error: "본인 계정은 삭제할 수 없습니다.", code: "deny" };
  }

  var targetId = str_(target.id);
  var want = normId_(targetId);
  var nRsvp = deleteRows_("rsvps", function (r) { return normId_(str_(r.memberId)) === want; });
  var nAtt = deleteRows_("attendance", function (r) { return normId_(str_(r.memberId)) === want; });
  var nLike = 0, nPend = 0;
  try { nLike = deleteRows_("likes", function (l) { return normId_(str_(l.memberId)) === want; }); } catch (e) {}
  deleteRow_("members", target.__row);

  /* 같은 아이디로 다시 들어와 스탬프가 겹쳐 보이지 않도록 승격 신청·스탬프도 지웁니다. */
  try {
    var preq = findRow_("pending", "id", targetId);
    if (preq) { deleteRow_("pending", preq.__row); nPend = 1; }
  } catch (e2) {}
  try {
    var cfgKey = findRow_("config", "key", "approval:" + want);
    if (cfgKey) deleteRow_("config", cfgKey.__row);
  } catch (e3) {}

  return {
    ok: true, memberId: targetId, removed: { rsvps: nRsvp, attendance: nAtt, likes: nLike, pending: nPend },
    you: who.id, state: fullState_(who.id)
  };
}

/* ─────────────────────────────  좋아요 (v2.5)  ─────────────────────────────
   모임(eventKey)과 댓글(commentId)에 사람마다 1개씩. 다시 누르면 취소.
   likes 탭: targetType("comment"|"event") · targetId · memberId · createdAt */
function likesRows_() {
  try { return readTable_("likes"); } catch (e) { return []; }
}

/* likes 탭이 없으면 만들어 줍니다 — 예전 배포본이어도 좋아요가 깨지지 않게. */
function likesSheetReady_() {
  try { sheet_("likes"); return true; } catch (e) {}
  try {
    var sh = ss_().insertSheet("likes");
    sh.getRange(1, 1, 1, SHEETS.likes.length).setValues([SHEETS.likes]);
    __SH_MEMO_["likes"] = sh;
    return true;
  } catch (e2) { return false; }
}

function likesMap_() {
  var out = { comment: {}, event: {} };
  var rows = likesRows_();
  for (var i = 0; i < rows.length; i++) {
    var t = str_(rows[i].targetType);
    if (t !== "comment" && t !== "event") continue;
    var id = str_(rows[i].targetId), mid = str_(rows[i].memberId);
    if (!id || !mid) continue;
    out[t][id] = out[t][id] || [];
    if (out[t][id].indexOf(mid) < 0) out[t][id].push(mid);
  }
  return out;
}

function commentExists_(cid) {
  var rows = commentsRows_();
  for (var i = 0; i < rows.length; i++) if (str_(rows[i].id) === cid) return true;
  return false;
}

function actToggleLike_(b) {
  var who = actorRow_(b);
  if (!who.ok) return { ok: false, error: who.error, code: who.code };
  var type = str_(b.targetType);
  if (type !== "comment" && type !== "event") {
    return { ok: false, error: "좋아요 대상이 올바르지 않습니다.", code: "target" };
  }
  var id = str_(b.targetId);
  if (!id) return { ok: false, error: "좋아요 대상을 찾을 수 없습니다.", code: "target" };
  if (type === "event") {
    if (!meetingByKey_(id)) return { ok: false, error: "일정을 찾을 수 없습니다.", code: "notfound" };
  } else if (!commentExists_(id)) {
    return { ok: false, error: "댓글을 찾을 수 없습니다.", code: "notfound" };
  }
  if (!likesSheetReady_()) {
    return { ok: false, error: "likes 시트를 만들지 못했습니다. 시트 편집 권한을 확인해 주세요.", code: "sheet" };
  }

  var rows = likesRows_();
  var existing = null;
  for (var i = 0; i < rows.length; i++) {
    if (str_(rows[i].targetType) === type &&
        str_(rows[i].targetId) === id &&
        normId_(str_(rows[i].memberId)) === normId_(who.id)) { existing = rows[i]; break; }
  }
  var on;
  if (existing) {
    deleteRow_("likes", existing.__row);
    on = false;
  } else {
    writeRow_("likes", { targetType: type, targetId: id, memberId: who.id, createdAt: now_() });
    on = true;
  }
  return { ok: true, on: on, targetType: type, targetId: id, you: who.id, state: fullState_(who.id) };
}

function actSaveRegNote_(b) {
  var who = actorRow_(b);
  if (!who.ok) return { ok: false, error: who.error, code: who.code };
  if (!isAdminRow_(who.row) && !truthy_(who.row.isCaptain)) {
    return { ok: false, error: "정기런 내용은 운영자·임시 캡틴만 고칠 수 있습니다.", code: "deny" };
  }
  var date = dateStr_(b.date);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { ok: false, error: "날짜를 확인해 주세요.", code: "date" };

  var note = String(b.note == null ? "" : b.note);
  var row = findRow_("regNotes", "date", date);
  if (!note) { if (row) deleteRow_("regNotes", row.__row); }
  else if (row) { row.note = note; row.updatedAt = now_(); row.updatedBy = who.id; writeRow_("regNotes", row, row.__row); }
  else writeRow_("regNotes", { date: date, note: note, updatedAt: now_(), updatedBy: who.id });

  var cfg = [];
  if (b.title !== undefined) cfg.push(["regularTitle", str_(b.title) || "막달리기 정기런"]);
  if (b.time !== undefined) cfg.push(["regularTime", hm24_(b.time) || str_(b.time) || "19:30"]);
  if (b.place !== undefined) cfg.push(["regularPlace", str_(b.place)]);
  if (b.target !== undefined) cfg.push(["regularTarget", str_(b.target) === "member" ? "member" : "all"]);
  if (b.countForQual !== undefined) cfg.push(["regularCountForQual", truthy_(b.countForQual) ? "true" : "false"]);
  for (var i = 0; i < cfg.length; i++) setConfig_(cfg[i][0], cfg[i][1]);
  return { ok: true, you: who.id, state: fullState_(who.id) };
}

function setConfig_(key, value) {
  var row = findRow_("config", "key", key);
  if (row) { row.value = value; row.updatedAt = now_(); writeRow_("config", row, row.__row); }
  else writeRow_("config", { key: key, value: value, updatedAt: now_() });
}

function getConfig_(key, dflt) {
  var row = findRow_("config", "key", key);
  return row && str_(row.value) !== "" ? str_(row.value) : dflt;
}

/* ─────────────────────────────  프로필·운영 설정  ───────────────────────────── */

function actUpdateProfile_(b) {
  var who = actorRow_(b);
  if (!who.ok) return { ok: false, error: who.error, code: who.code };
  var targetId = str_(b.memberId) || who.id;
  var isSelf = normId_(targetId) === normId_(who.id);
  if (!isSelf && !isAdminRow_(who.row)) return { ok: false, error: "다른 사람의 프로필은 운영자만 바꿀 수 있습니다.", code: "deny" };
  var row = findRow_("members", "id", targetId);
  if (!row) return { ok: false, error: "대상을 찾을 수 없습니다.", code: "notfound" };

  var patch = {}, newId = null;
  if (b.name !== undefined && !isAdminRow_(row)) patch.name = str_(b.name);
  if (b.newId !== undefined) {
    var nid = str_(b.newId);
    if (!/^[0-9A-Za-z가-힣._-]{2,16}$/.test(nid)) return { ok: false, error: "아이디는 2~16자의 영문·숫자·한글·_ . - 만 쓸 수 있어요.", code: "id" };
    if (normId_(nid) !== normId_(row.id)) {
      if (findMemberByNick_(nid)) return { ok: false, error: "이미 사용 중인 아이디(ID)예요.", code: "dup" };
      if (pendingByNick_(nid)) return { ok: false, error: "이미 사용 중인 아이디(ID)예요.", code: "dup" };
      patch.id = nid;
      newId = nid;
    }
  }
  if (b.pwHash !== undefined) {
    if (!str_(b.pwHash) || !str_(b.salt)) return { ok: false, error: "비밀번호 해시가 올바르지 않습니다.", code: "pw" };
    patch.pwHash = str_(b.pwHash);
    patch.salt = str_(b.salt);
    patch.mustChangePw = "FALSE";   /* v2.13 — 새 비밀번호로 바꾸면 임시 비번 안내 해제 */
  }
  if (b.email !== undefined) {
    /* v2.13 — 등록 이메일(비번 분실 시 임시 비번 발송용). 본인·운영자만 바꿀 수 있고 형식을 검증합니다. */
    var em = normEmail_(b.email);
    if (!emailValid_(em)) return { ok: false, error: "이메일 형식이 올바르지 않습니다. 예: name@example.com", code: "email" };
    patch.email = em;
  }
  if (b.avatar !== undefined) {
    var av = b.avatar === null ? "" : String(b.avatar);
    if (av && !/^data:image\/(jpeg|png|webp);base64,/.test(av)) return { ok: false, error: "이미지 형식이 올바르지 않습니다.", code: "avatar" };
    if (av.length > AVATAR_MAX_CHARS) return { ok: false, error: "사진 용량이 너무 큽니다. 더 작은 사진으로 시도해 주세요.", code: "avatar" };
    patch.avatar = av;
  }
  if (b.captain !== undefined) {
    if (!isAdminRow_(who.row)) return { ok: false, error: "임시 캡틴 지정은 운영자만 할 수 있습니다.", code: "deny" };
    patch.isCaptain = truthy_(b.captain) ? "TRUE" : "FALSE";
  }
  if (!Object.keys(patch).length) return { ok: true, you: who.id, state: fullState_(who.id) };

  for (var k in patch) if (patch.hasOwnProperty(k)) row[k] = patch[k];
  row.updatedAt = now_();
  if (patch.email !== undefined || patch.mustChangePw !== undefined) ensureEmailCols_("members");
  writeRow_("members", row, row.__row);
  if (newId) {
    renameRefs_(targetId, newId);
    /* 세션 토큰의 대상 ID도 새 아이디로 옮깁니다. */
    var all = sessions_();
    for (var t in all) if (all.hasOwnProperty(t) && normId_(all[t].id) === normId_(targetId)) all[t].id = newId;
    saveSessions_(all);
  }
  var youId = newId && isSelf ? newId : who.id;
  return { ok: true, you: youId, memberId: newId || targetId, state: fullState_(youId) };
}

function actUpdateAdminConfig_(b) {
  var who = actorRow_(b);
  if (!who.ok) return { ok: false, error: who.error, code: who.code };
  if (!isAdminRow_(who.row)) return { ok: false, error: "운영자만 바꿀 수 있습니다.", code: "deny" };

  if (b.guestCode !== undefined) {
    var gc = normCode_(b.guestCode);
    if (gc.length < 4) return { ok: false, error: "게스트 코드는 4자 이상으로 정해 주세요.", code: "code" };
    setConfig_("guestCode", gc);
    setConfig_("guestCodeChangedAt", dateStr_(b.codeChangedAt) || today_());
  }
  if (b.period !== undefined) {
    var p = str_(b.period);
    if (["monthly", "28", "14", "manual"].indexOf(p) < 0) p = "monthly";
    setConfig_("guestCodePeriod", p);
  }
  if (b.codeChangedAt !== undefined && b.guestCode === undefined) {
    setConfig_("guestCodeChangedAt", dateStr_(b.codeChangedAt) || today_());
  }
  if (b.captainId !== undefined) {
    var cid = str_(b.captainId);
    var rows = readTable_("members");
    for (var i = 0; i < rows.length; i++) {
      var want = cid !== "" && normId_(rows[i].id) === normId_(cid);
      var nowv = truthy_(rows[i].isCaptain);
      if (want !== nowv) { rows[i].isCaptain = want ? "TRUE" : "FALSE"; rows[i].updatedAt = now_(); writeRow_("members", rows[i], rows[i].__row); }
    }
  }
  if (b.clearCaptain !== undefined && truthy_(b.clearCaptain)) {
    var rows2 = readTable_("members");
    for (var j = 0; j < rows2.length; j++) {
      if (truthy_(rows2[j].isCaptain)) { rows2[j].isCaptain = "FALSE"; rows2[j].updatedAt = now_(); writeRow_("members", rows2[j], rows2[j].__row); }
    }
  }
  if (b.regularTitle !== undefined) setConfig_("regularTitle", str_(b.regularTitle));
  if (b.regularTime !== undefined) setConfig_("regularTime", str_(b.regularTime));
  if (b.regularPlace !== undefined) setConfig_("regularPlace", str_(b.regularPlace));
  return { ok: true, you: who.id, state: fullState_(who.id) };
}

function actSetApproval_(b) {
  var who = actorRow_(b);
  if (!who.ok) return { ok: false, error: who.error, code: who.code };
  if (!isAdminRow_(who.row)) return { ok: false, error: "운영진만 승격 승인을 할 수 있습니다.", code: "deny" };
  var mid = str_(b.memberId);
  var approver = str_(b.approver) === "ahn" ? "ahn" : "heman";
  var target = findRow_("members", "id", mid);
  if (!target) return { ok: false, error: "대상을 찾을 수 없습니다.", code: "notfound" };
  if (str_(target.role) === "member") return { ok: false, error: "이미 막달러입니다.", code: "member" };

  var key = "approval:" + normId_(mid);
  var cur = { heman: false, ahn: false };
  var raw = getConfig_(key, "");
  if (raw) { try { var o = JSON.parse(raw); cur.heman = !!o.heman; cur.ahn = !!o.ahn; } catch (e) {} }
  cur[approver] = b.on === undefined ? !cur[approver] : !!b.on;
  setConfig_(key, JSON.stringify(cur));

  var promoted = false;
  if (cur.heman && cur.ahn) {
    target.role = "member";
    target.joinedAt = today_();
    target.updatedAt = now_();
    writeRow_("members", target, target.__row);
    setConfig_(key, "");
    promoted = true;
  }
  return { ok: true, approvals: cur, promoted: promoted, you: who.id, state: fullState_(who.id) };
}

function actAddWalkIn_(b) {
  var who = actorRow_(b);
  if (!who.ok) return { ok: false, error: who.error, code: who.code };
  var key = str_(b.eventKey);
  var mt = meetingByKey_(key);
  if (!mt) return { ok: false, error: "일정을 찾을 수 없습니다.", code: "notfound" };
  if (!canCheck_(who, mt)) return { ok: false, error: "출석 체크 권한이 없습니다.", code: "deny" };
  var name = str_(b.name).replace(/\s+/g, " ");
  if (!name) return { ok: false, error: "이름을 입력해 주세요.", code: "name" };

  var existing = findMemberByName_(name);
  var mid, created = false;
  if (existing) {
    mid = str_(existing.id);
  } else {
    var base = name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 14);
    var root = /^[a-z0-9._-]{2,16}$/.test(base) ? base : "guest";
    var cand = root, n = 1;
    while (findMemberByNick_(cand) || pendingByNick_(cand)) { n++; cand = (root + n).slice(0, 16); if (n > 999) break; }
    mid = cand;
    writeRow_("members", {
      id: mid, name: name, role: "guest", pwHash: "", salt: "",
      isAdmin: "FALSE", isCaptain: "FALSE", joinedAt: "", avatar: "", visitsJson: "[]", updatedAt: now_()
    });
    created = true;
  }
  var target = findRow_("members", "id", mid);
  var already = null, rows = readTable_("attendance");
  for (var i = 0; i < rows.length; i++) {
    if (str_(rows[i].eventKey) === key && str_(rows[i].memberId) === mid) { already = rows[i]; break; }
  }
  if (!already) {
    var roleAt = roleForDate_(target, mt.date);
    writeRow_("attendance", { eventKey: key, memberId: mid, roleAtVisit: roleAt, checkedAt: now_(), checkedBy: who.id });
    if (mt.kind === "regular" || mt.countForQual) addVisit_(target, mt.date, roleAt);
    ensureRsvp_(key, mid);
  }
  return { ok: true, memberId: mid, created: created, already: !!already, you: who.id, state: fullState_(who.id) };
}

/* ─────────────────────────────  모임 댓글 (v2.1)  ───────────────────────────── */

function actAddComment_(b) {
  var who = actorRow_(b);
  if (!who.ok) return { ok: false, error: who.error, code: who.code };
  var key = str_(b.eventKey);
  if (!key) return { ok: false, error: "일정을 찾을 수 없습니다.", code: "notfound" };
  if (!meetingByKey_(key)) return { ok: false, error: "일정을 찾을 수 없습니다.", code: "notfound" };
  var body = String(b.body == null ? "" : b.body).replace(/\r\n/g, "\n").trim();
  if (!body) return { ok: false, error: "댓글 내용을 입력해 주세요.", code: "body" };
  if (body.length > COMMENT_MAX) return { ok: false, error: "댓글은 " + COMMENT_MAX + "자까지 쓸 수 있어요.", code: "body" };

  /* v2.10 — 대댓글(parentId). 비어 있으면 최상위 댓글.
     같은 일정(eventKey)에 실제로 있는 댓글인지 확인하고, 깊이는 1단계로 제한합니다
     (답글에 답글을 달려고 하면 그 최상위 부모에 붙입니다). */
  var parentId = "";
  var wantParent = str_(b.parentId);
  if (wantParent) {
    var prow = findRow_("comments", "id", wantParent);
    if (!prow || str_(prow.eventKey) !== key) {
      return { ok: false, error: "답글을 붙일 댓글을 찾을 수 없습니다.", code: "notfound" };
    }
    var rootId = str_(prow.parentId) || str_(prow.id);
    var rootRow = findRow_("comments", "id", rootId);
    if (!rootRow || str_(rootRow.eventKey) !== key) {
      return { ok: false, error: "답글을 붙일 댓글을 찾을 수 없습니다.", code: "notfound" };
    }
    parentId = str_(rootRow.id);
    try { ensureCommentParentCol_(); } catch (e) {}
  }

  var row = {
    id: "c" + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36),
    eventKey: key,
    authorId: who.id,
    authorName: str_(who.row.name),
    authorRole: isAdminRow_(who.row) ? "admin" : (str_(who.row.role) === "member" ? "member" : "guest"),
    body: body,
    createdAt: now_(),
    parentId: parentId
  };
  writeRow_("comments", row);
  return { ok: true, id: row.id, comment: commentOut_(row), you: who.id, state: fullState_(who.id) };
}

function actDeleteComment_(b) {
  var who = actorRow_(b);
  if (!who.ok) return { ok: false, error: who.error, code: who.code };
  var cid = str_(b.commentId);
  if (!cid) return { ok: false, error: "삭제할 댓글을 찾을 수 없습니다.", code: "notfound" };
  var row = findRow_("comments", "id", cid);
  if (!row) return { ok: false, error: "삭제할 댓글을 찾을 수 없습니다.", code: "notfound" };
  var mine = normId_(str_(row.authorId)) === normId_(who.id);
  if (!mine && !isAdminRow_(who.row)) {
    return { ok: false, error: "내 댓글과 운영자만 삭제할 수 있습니다.", code: "deny" };
  }
  /* v2.10 — 최상위 댓글을 지우면 그 아래 답글(깊이 1단계)과 좋아요도 함께 지웁니다. */
  var removedIds = [cid];
  if (!str_(row.parentId)) {
    var all = commentsRows_();
    for (var ci = 0; ci < all.length; ci++) {
      if (str_(all[ci].parentId) === cid && str_(all[ci].id)) removedIds.push(str_(all[ci].id));
    }
  }
  deleteRows_("comments", function (c) { return removedIds.indexOf(str_(c.id)) >= 0; });
  try {
    deleteRows_("likes", function (l) {
      return str_(l.targetType) === "comment" && removedIds.indexOf(str_(l.targetId)) >= 0;
    });
  } catch (e) {}
  return { ok: true, id: cid, removedIds: removedIds, you: who.id, state: fullState_(who.id) };
}

/* ─────────────────────────────  응답  ───────────────────────────── */

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/* ─────────────────────────────  최초 1회 점검용  ───────────────────────────── */
/**
 * Apps Script 편집기에서 이 함수를 한 번 실행하면
 * config 기본값이 없을 때 채워 넣고, 헤더가 비어 있으면 헤더를 씁니다.
 * (이미 값이 있는 칸은 건드리지 않습니다.)
 */
function setupMakdal() {
  var names = Object.keys(SHEETS);
  var ss = ss_();
  for (var i = 0; i < names.length; i++) {
    var sh = ss.getSheetByName(names[i]);
    if (!sh) sh = ss.insertSheet(names[i]);   /* v2.1 — comments 탭이 없으면 만들어 줍니다. */
    if (sh.getLastRow() < 1 || sh.getRange(1, 1).getValue() === "") {
      sh.getRange(1, 1, 1, SHEETS[names[i]].length).setValues([SHEETS[names[i]]]);
    }
  }
  var defaults = {
    guestCode: "RUN2027",
    guestCodePeriod: "monthly",
    guestCodeChangedAt: today_(),
    regularTitle: "막달리기 정기런",
    regularTime: "19:30",
    regularPlace: "안씨막걸리",
    regularTarget: "all",
    regularCountForQual: "true"
  };
  for (var k in defaults) {
    if (!defaults.hasOwnProperty(k)) continue;
    if (!findRow_("config", "key", k)) setConfig_(k, defaults[k]);
  }
  try { ensureCommentParentCol_(); } catch (e) {}   /* v2.10 — 기존 comments 탭에 parentId 헤더 추가 */
  try { ensureEmailCols_("members"); } catch (e2) {}   /* v2.13 — members 끝에 email·mustChangePw 헤더 추가 */
  try { ensureEmailCols_("pending"); } catch (e3) {}   /* v2.13 — pending 끝에 email 헤더 추가 */
  return "setup complete · " + SPREADSHEET_ID;
}
