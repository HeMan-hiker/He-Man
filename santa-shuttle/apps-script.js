/**
 * ============================================================================
 *  🚌 산타 프로젝트 셔틀 출석 DB API  v1.0
 *  Google Apps Script 웹앱 (doGet / doPost)
 * ----------------------------------------------------------------------------
 *  [시트]  SPREADSHEET_ID 의 attendance / config / roster 탭을 씁니다.
 *    · attendance : key | day | leg | no | name | car | time | updatedAt | seq
 *                   key = day_leg_no  예) s1225_go_1
 *    · config     : key | value | updatedAt
 *                   pin = 1225 · hemanCap = 9 · ycCap = 4
 *    · roster     : day | no | name | phone | note   (탑승자 명단 — 서버 전용)
 *                   PIN 을 통과한 state 요청에만 내려가고, 공개 저장소 코드에는 들어가지 않는다.
 *
 *  [API]
 *    GET  ?action=ping                                         → { ok:true, version:"1.0" }
 *    GET  ?action=state&pin=1225                               → 명단(roster) + 전체 체크 dict(attendance)
 *    POST action=state   { pin }                               → 위와 동일
 *    POST action=toggle  { pin, day, leg, no, name, checked }  → 체크(선착순 자동 차량 배정) / 해제
 *         · checked=true  : 아직 없으면 현재 heman 인원 < hemanCap 이면 heman, 아니면 yc 로 저장
 *         · checked=false : 해당 key 행 삭제
 *    POST action=reset   { pin, day, leg }                     → 해당 회차·구간 체크 모두 삭제
 *
 *    PIN 불일치 → { ok:false, code:"pin" }
 *    동시 체크 충돌 방지: toggle / reset 은 LockService 스크립트 잠금 안에서 처리합니다.
 * ============================================================================
 */

var API_VERSION = "1.0";
var SPREADSHEET_ID = "1gR4QXY4jye1XOgH41t6KIYpZR8XQAR3FRwpFEqqrmY4";

var TABS = { attendance: "attendance", config: "config", roster: "roster" };
var ATT_HEADER = ["key", "day", "leg", "no", "name", "car", "time", "updatedAt", "seq"];
var CFG_HEADER = ["key", "value", "updatedAt"];
var ROSTER_HEADER = ["day", "no", "name", "phone", "note"];
var DEFAULT_CONFIG = { pin: "1225", hemanCap: "9", ycCap: "4" };

/* ─────────────────────────────  진입점  ───────────────────────────── */

function doGet(e) {
  try {
    var p = (e && e.parameter) || {};
    var action = String(p.action || "");
    if (action === "ping") return json_({ ok: true, version: API_VERSION });
    if (action === "state") return json_(actState_(p));
    return json_({ ok: false, code: "action", error: "지원하지 않는 action 이에요 (ping · state)" });
  } catch (err) {
    return json_({ ok: false, code: "exception", error: String((err && err.message) || err) });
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

    if (action === "ping") return json_({ ok: true, version: API_VERSION });
    if (action === "state") return json_(actState_(body));

    if (action === "toggle" || action === "reset") {
      var lock = LockService.getScriptLock();
      var locked = false;
      try {
        locked = lock.tryLock(20000);
        if (!locked) lock.waitLock(10000);
      } catch (le) { locked = false; }
      try {
        return json_(action === "toggle" ? actToggle_(body) : actReset_(body));
      } finally {
        if (locked) { try { lock.releaseLock(); } catch (re) {} }
      }
    }
    return json_({ ok: false, code: "action", error: "지원하지 않는 action 이에요 (ping · state · toggle · reset)" });
  } catch (err) {
    return json_({ ok: false, code: "exception", error: String((err && err.message) || err) });
  }
}

/* ─────────────────────────────  동작  ───────────────────────────── */

/* state : PIN 통과 시 명단 + 전체 체크 dict */
function actState_(b) {
  var cfg = readConfig_();
  if (!checkPin_(cfg, b.pin)) return { ok: false, code: "pin", error: "PIN이 올바르지 않아요" };
  var hCap = parseInt(cfg.hemanCap, 10); if (isNaN(hCap)) hCap = 9;
  var yCap = parseInt(cfg.ycCap, 10); if (isNaN(yCap)) yCap = 4;
  var roster = readRoster_();
  var att = readAttendance_();
  var count = 0;
  for (var k in att) if (att.hasOwnProperty(k)) count++;
  return {
    ok: true,
    version: API_VERSION,
    config: { hemanCap: hCap, ycCap: yCap },
    roster: roster,
    attendance: att,
    count: count,
    serverTime: nowStr_()
  };
}

/*
 * toggle : 체크 / 해제
 *  - 체크할 때 서버가 현재 같은 day·leg 의 heman 인원을 세서 < hemanCap 이면 heman, 아니면 yc 자동 배정
 *  - 같은 key 가 이미 체크돼 있으면 새로 배정하지 않고 기존 기록을 그대로 돌려준다 (멱등)
 *  - 시각은 KST HH:mm, updatedAt 도 KST
 */
function actToggle_(b) {
  var cfg = readConfig_();
  if (!checkPin_(cfg, b.pin)) return { ok: false, code: "pin", error: "PIN이 올바르지 않아요" };

  var day = String(b.day == null ? "" : b.day).trim();
  var leg = String(b.leg == null ? "" : b.leg).trim();
  var roster = readRoster_();
  if (!roster[day] || !roster[day].length) return { ok: false, code: "day", error: "day 값이 올바르지 않아요 (s1225 · s1226)" };
  if (leg !== "go" && leg !== "back") return { ok: false, code: "leg", error: "leg 값이 올바르지 않아요 (go · back)" };

  var no = parseInt(b.no, 10);
  var person = findPerson_(roster[day], no);
  if (!person) return { ok: false, code: "no", error: "해당 번호의 탑승자가 없어요" };

  var checked = b.checked;
  if (typeof checked === "string") checked = !(checked === "" || checked === "false" || checked === "0");
  checked = !!checked;

  var key = day + "_" + leg + "_" + no;
  var sh = getSheet_(TABS.attendance);
  var rows = readAttendanceRows_(sh);

  var existing = null;
  var i;
  for (i = 0; i < rows.length; i++) {
    if (rows[i].key === key) { existing = rows[i]; break; }
  }

  /* 해제 : 해당 key 행 모두 삭제 */
  if (!checked) {
    var delRows = [];
    for (i = 0; i < rows.length; i++) if (rows[i].key === key) delRows.push(rows[i].row);
    for (i = delRows.length - 1; i >= 0; i--) sh.deleteRow(delRows[i]);
    return { ok: true, key: key, checked: false, removed: delRows.length, entry: null, attendance: readAttendance_() };
  }

  /* 이미 체크됨 : 기존 배정 유지 */
  if (existing) {
    return { ok: true, key: key, checked: true, created: false, entry: publicEntry_(existing), attendance: readAttendance_() };
  }

  /* 새 체크 : 선착순 차량 배정 */
  var hCap = parseInt(cfg.hemanCap, 10); if (isNaN(hCap)) hCap = 9;
  var hemanCount = 0;
  var maxSeq = 0;
  for (i = 0; i < rows.length; i++) {
    if (rows[i].day === day && rows[i].leg === leg && rows[i].car === "heman") hemanCount++;
    if (rows[i].seq > maxSeq) maxSeq = rows[i].seq;
  }
  var car = hemanCount < hCap ? "heman" : "yc";
  var t = kstNow_();
  var entry = {
    key: key, day: day, leg: leg, no: no, name: person.name,
    car: car, time: t.hhmm, updatedAt: t.full, seq: maxSeq + 1
  };
  sh.appendRow([entry.key, entry.day, entry.leg, entry.no, entry.name, entry.car, entry.time, entry.updatedAt, entry.seq]);
  return { ok: true, key: key, checked: true, created: true, entry: publicEntry_(entry), attendance: readAttendance_() };
}

/* reset : 해당 회차(day)·구간(leg) 체크 모두 삭제 */
function actReset_(b) {
  var cfg = readConfig_();
  if (!checkPin_(cfg, b.pin)) return { ok: false, code: "pin", error: "PIN이 올바르지 않아요" };

  var day = String(b.day == null ? "" : b.day).trim();
  var leg = String(b.leg == null ? "" : b.leg).trim();
  var roster = readRoster_();
  if (!roster[day] || !roster[day].length) return { ok: false, code: "day", error: "day 값이 올바르지 않아요 (s1225 · s1226)" };
  if (leg !== "go" && leg !== "back") return { ok: false, code: "leg", error: "leg 값이 올바르지 않아요 (go · back)" };

  var sh = getSheet_(TABS.attendance);
  var rows = readAttendanceRows_(sh);
  var delRows = [];
  for (var i = 0; i < rows.length; i++) {
    if (rows[i].day === day && rows[i].leg === leg) delRows.push(rows[i].row);
  }
  for (i = delRows.length - 1; i >= 0; i--) sh.deleteRow(delRows[i]);
  return { ok: true, day: day, leg: leg, removed: delRows.length, attendance: readAttendance_() };
}

/* ─────────────────────────────  내부 도우미  ───────────────────────────── */

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function checkPin_(cfg, pin) {
  var given = String(pin == null ? "" : pin).trim();
  var want = String(cfg.pin == null ? "" : cfg.pin).trim();
  return given !== "" && want !== "" && given === want;
}

function findPerson_(list, no) {
  for (var i = 0; i < list.length; i++) if (list[i].no === no) return list[i];
  return null;
}

function publicEntry_(e) {
  return { key: e.key, day: e.day, leg: e.leg, no: e.no, name: e.name, car: e.car, time: e.time, updatedAt: e.updatedAt, seq: e.seq };
}

function getSheet_(name) {
  var ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.appendRow(name === TABS.attendance ? ATT_HEADER : (name === TABS.roster ? ROSTER_HEADER : CFG_HEADER));
  }
  return sh;
}

function readConfig_() {
  var out = {};
  var k;
  for (k in DEFAULT_CONFIG) if (DEFAULT_CONFIG.hasOwnProperty(k)) out[k] = DEFAULT_CONFIG[k];
  var sh = getSheet_(TABS.config);
  var last = sh.getLastRow();
  if (last >= 2) {
    var vals = sh.getRange(2, 1, last - 1, 2).getDisplayValues();
    for (var i = 0; i < vals.length; i++) {
      var key = String(vals[i][0] || "").trim();
      if (!key) continue;
      out[key] = String(vals[i][1] == null ? "" : vals[i][1]).trim();
    }
  }
  return out;
}

/* roster 탭 → { s1225: [{no,name,phone,note}], s1226: [...] } (번호 순 정렬) */
function readRoster_() {
  var out = {};
  var sh = getSheet_(TABS.roster);
  var last = sh.getLastRow();
  if (last < 2) return out;
  var vals = sh.getRange(2, 1, last - 1, 5).getDisplayValues();
  for (var i = 0; i < vals.length; i++) {
    var r = vals[i];
    var day = String(r[0] || "").trim();
    var no = parseInt(r[1], 10);
    var name = String(r[2] || "").trim();
    if (!day || !no || !name) continue;
    if (!out[day]) out[day] = [];
    out[day].push({ no: no, name: name, phone: String(r[3] || "").trim(), note: String(r[4] || "").trim() });
  }
  for (var d in out) {
    if (out.hasOwnProperty(d)) out[d].sort(function (a, b) { return a.no - b.no; });
  }
  return out;
}

/* attendance 탭의 데이터 행을 [{row, key, ...}] 로 읽는다 (헤더 제외) */
function readAttendanceRows_(sh) {
  var last = sh.getLastRow();
  if (last < 2) return [];
  var vals = sh.getRange(2, 1, last - 1, ATT_HEADER.length).getValues();
  var rows = [];
  for (var i = 0; i < vals.length; i++) {
    var r = vals[i];
    var key = String(r[0] == null ? "" : r[0]).trim();
    if (!key) continue;
    rows.push({
      row: i + 2,
      key: key,
      day: String(r[1] == null ? "" : r[1]).trim(),
      leg: String(r[2] == null ? "" : r[2]).trim(),
      no: parseInt(r[3], 10) || 0,
      name: String(r[4] == null ? "" : r[4]).trim(),
      car: String(r[5] == null ? "" : r[5]).trim(),
      time: normTime_(r[6]),
      updatedAt: String(r[7] == null ? "" : r[7]).trim(),
      seq: parseInt(r[8], 10) || 0
    });
  }
  return rows;
}

/* 전체 체크 dict { key: entry } */
function readAttendance_() {
  var rows = readAttendanceRows_(getSheet_(TABS.attendance));
  var out = {};
  for (var i = 0; i < rows.length; i++) out[rows[i].key] = publicEntry_(rows[i]);
  return out;
}

/* 시트가 '09:05' 를 시간 값으로 바꿔 버린 경우에도 HH:mm 문자열로 되돌린다 */
function normTime_(v) {
  if (v == null || v === "") return "";
  if (Object.prototype.toString.call(v) === "[object Date]") {
    var d = new Date(v.getTime() + 9 * 3600 * 1000);
    return pad2_(d.getUTCHours()) + ":" + pad2_(d.getUTCMinutes());
  }
  if (typeof v === "number") {
    var mins = Math.round((v % 1) * 24 * 60);
    return pad2_(Math.floor(mins / 60) % 24) + ":" + pad2_(mins % 60);
  }
  return String(v).trim();
}

function pad2_(n) { return n < 10 ? "0" + n : "" + n; }

/* 현재 시각 (KST · 스프레드시트 시간대와 무관하게 직접 +9h) */
function kstNow_() {
  var d = new Date(Date.now() + 9 * 3600 * 1000);
  var hh = pad2_(d.getUTCHours()), mm = pad2_(d.getUTCMinutes()), ss = pad2_(d.getUTCSeconds());
  var ymd = d.getUTCFullYear() + "-" + pad2_(d.getUTCMonth() + 1) + "-" + pad2_(d.getUTCDate());
  return { hhmm: hh + ":" + mm, full: ymd + " " + hh + ":" + mm + ":" + ss };
}

function nowStr_() { return kstNow_().full; }

/* 편집기에서 직접 실행해 시트 구조를 점검할 때 쓰는 보조 함수 */
function setup() {
  var ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  var att = ss.getSheetByName(TABS.attendance) || ss.insertSheet(TABS.attendance);
  if (att.getLastRow() === 0) att.appendRow(ATT_HEADER);
  var cfg = ss.getSheetByName(TABS.config) || ss.insertSheet(TABS.config);
  if (cfg.getLastRow() === 0) {
    cfg.appendRow(CFG_HEADER);
    cfg.appendRow(["pin", "1225", ""]);
    cfg.appendRow(["hemanCap", "9", ""]);
    cfg.appendRow(["ycCap", "4", ""]);
  }
  return { ok: true, sheets: ss.getSheets().map(function (s) { return s.getName(); }) };
}
