/* He-Man Explore · 3D 위성 트랙 탐색 + 구간 영상 제작(Clip)
 * MapLibre GL JS v5 · Esri World Imagery · AWS Terrarium DEM · 100% client-side (no API key)
 */
(function () {
  'use strict';

  /* ============================================================
   *  0. 유틸
   * ============================================================ */
  var $ = function (id) { return document.getElementById(id); };
  var clamp = function (v, a, b) { return v < a ? a : (v > b ? b : v); };
  var lerp = function (a, b, f) { return a + (b - a) * f; };
  var FONT = '-apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Pretendard", "Noto Sans CJK KR", "Noto Sans KR", "Malgun Gothic", "Segoe UI", Roboto, sans-serif';
  var EARTH_R = 6371000;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fmt1(v) { return (Math.round(v * 10) / 10).toFixed(1); }
  function fmtInt(v) { return Math.round(v).toLocaleString('en-US'); }
  function fmtElapsed(sec) {
    sec = Math.max(0, Math.round(sec));
    var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    return h + ':' + (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }
  function fmtPace(speedKmh) {
    if (!(speedKmh > 0.35)) return '–';
    var spk = 3600 / speedKmh;
    if (spk > 99 * 60) return '–';
    var m = Math.floor(spk / 60), s = Math.round(spk % 60);
    if (s === 60) { m += 1; s = 0; }
    return m + "'" + (s < 10 ? '0' : '') + s + '"';
  }
  var KST_FMT = null;
  function fmtClock(startIso, elapsedSec) {
    if (!startIso) return '';
    try {
      var t0 = Date.parse(startIso);
      if (!isFinite(t0)) return '';
      if (!KST_FMT) KST_FMT = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
      var parts = KST_FMT.formatToParts(new Date(t0 + elapsedSec * 1000));
      var o = {};
      parts.forEach(function (p) { o[p.type] = p.value; });
      var hh = o.hour === '24' ? '00' : o.hour;
      return o.month + '/' + o.day + ' ' + hh + ':' + o.minute;
    } catch (e) { return ''; }
  }
  function kstDateStr(ms) {
    try {
      var parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(ms));
      var o = {}; parts.forEach(function (p) { o[p.type] = p.value; });
      return o.year + '-' + o.month + '-' + o.day;
    } catch (e) { return ''; }
  }
  function haversine(lat1, lon1, lat2, lon2) {
    var p1 = lat1 * Math.PI / 180, p2 = lat2 * Math.PI / 180;
    var dp = p2 - p1, dl = (lon2 - lon1) * Math.PI / 180;
    var a = Math.sin(dp / 2) * Math.sin(dp / 2) + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) * Math.sin(dl / 2);
    return 2 * EARTH_R * Math.asin(Math.min(1, Math.sqrt(a)));
  }
  function idxAtDist(dist, m) {
    var n = dist.length;
    if (m <= dist[0]) return 0;
    if (m >= dist[n - 1]) return n - 1;
    var lo = 0, hi = n - 1;
    while (hi - lo > 1) {
      var mid = (lo + hi) >> 1;
      if (dist[mid] <= m) lo = mid; else hi = mid;
    }
    return lo;
  }
  function toast(msg, cls) {
    var t = $('toast');
    t.textContent = msg;
    t.className = 'toast' + (cls === 'err' ? ' err' : '');
    t.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.hidden = true; }, cls === 'err' ? 5200 : 3400);
  }

  /* ============================================================
   *  1. 색상 클래스 (Grade / Velocity)
   * ============================================================ */
  var GRADE_COLORS = ['#d90429', '#ff4d1a', '#ff8a00', '#ffc400', '#7ed957', '#38bdf8', '#3b82f6', '#4f46e5'];
  var VEL_COLORS = ['#22c55e', '#a3e635', '#facc15', '#f59e0b', '#a855f7', '#3b82f6'];
  function gradeClass(g) {
    if (g >= 20) return 0; if (g >= 12) return 1; if (g >= 7) return 2; if (g >= 3) return 3;
    if (g > -3) return 4; if (g > -7) return 5; if (g > -12) return 6; return 7;
  }
  function velClass(v) {
    if (v >= 10) return 0; if (v >= 7) return 1; if (v >= 5) return 2; if (v >= 3) return 3; if (v >= 1.5) return 4; return 5;
  }
  function matchExpr(prop, colors) {
    var e = ['match', ['get', prop]];
    for (var i = 0; i < colors.length; i++) e.push(i, colors[i]);
    e.push(colors[colors.length - 1]);
    return e;
  }
  var GRADE_COLOR_EXPR = matchExpr('g', GRADE_COLORS);
  var VEL_COLOR_EXPR = matchExpr('v', VEL_COLORS);
  var BASE_COLOR = '#ff9a1f';

  /* ============================================================
   *  2. 코스 모델
   * ============================================================ */
  function decodeEncTrack(t) {
    var n = t.n;
    var lat = new Float64Array(n), lon = new Float64Array(n), ele = new Float32Array(n), dist = new Float64Array(n);
    var a = 0, b = 0, d = 0, i;
    for (i = 0; i < n; i++) {
      a += t.lat[i]; b += t.lon[i]; d += t.dist[i];
      lat[i] = a / 1e5; lon[i] = b / 1e5; ele[i] = t.ele[i] / 10; dist[i] = d;
    }
    var time = null, timed = false;
    if (t.t && t.t.length === n) {
      time = new Float64Array(n);
      var tt = 0;
      for (i = 0; i < n; i++) { tt += t.t[i]; time[i] = tt / 10; }
      timed = true;
    }
    return { lat: lat, lon: lon, ele: ele, dist: dist, time: time, timed: timed };
  }

  function encodeArrays(lat, lon, ele, dist, time) {
    var n = lat.length, i;
    var dlat = new Array(n), dlon = new Array(n), el = new Array(n), dd = new Array(n);
    var pla = 0, plo = 0, pd = 0;
    for (i = 0; i < n; i++) {
      var la = Math.round(lat[i] * 1e5), lo = Math.round(lon[i] * 1e5), di = Math.round(dist[i]);
      dlat[i] = la - pla; dlon[i] = lo - plo; dd[i] = di - pd;
      pla = la; plo = lo; pd = di; el[i] = Math.round(ele[i] * 10);
    }
    var trk = { n: n, lat: dlat, lon: dlon, ele: el, dist: dd };
    if (time) {
      var dt = new Array(n), pt = 0;
      for (i = 0; i < n; i++) { var ti = Math.round(time[i] * 10); dt[i] = ti - pt; pt = ti; }
      trk.t = dt;
    }
    return trk;
  }

  /** raw(내장 data 또는 업로드 산출물) → 계산 배열이 포함된 코스 모델 */
  function buildCourse(raw) {
    var dec = decodeEncTrack(raw.trk);
    var n = dec.lat.length, lat = dec.lat, lon = dec.lon, ele = dec.ele, dist = dec.dist;
    var time = dec.time, timed = dec.timed, i, j;
    var total = dist[n - 1];
    var avgStep = total / Math.max(1, n - 1);

    // 고도 평활 + 경사도
    var w = Math.max(1, Math.min(12, Math.round(120 / Math.max(avgStep, 1e-3))));
    var eleS = new Float32Array(n);
    for (i = 0; i < n; i++) {
      var s = 0, c = 0;
      for (j = Math.max(0, i - w); j <= Math.min(n - 1, i + w); j++) { s += ele[j]; c++; }
      eleS[i] = s / c;
    }
    var grade = new Float32Array(n);
    for (i = 0; i < n; i++) {
      var j0 = Math.max(0, i - w), j1 = Math.min(n - 1, i + w);
      var dd = Math.max(dist[j1] - dist[j0], 1);
      grade[i] = clamp((eleS[j1] - eleS[j0]) / dd * 100, -35, 35);
    }

    // 시간 (없으면 Tobler 경사 모델로 추정, du가 있으면 총 시간에 맞춤)
    var est = !timed;
    if (!timed) {
      var f = new Float32Array(n), sumH = 0;
      for (i = 0; i < n; i++) {
        var gp = i < n - 1 ? ((eleS[i + 1] - eleS[i]) / Math.max(1e-3, dist[i + 1] - dist[i])) * 100 : grade[i];
        var vv = Math.max(0.4, 6 * Math.exp(-3.5 * Math.abs(gp / 100 + 0.05)));
        f[i] = vv;
        if (i < n - 1) sumH += (Math.max(dist[i + 1] - dist[i], 0.01) / 1000) / vv;
      }
      var scale = (raw.du && sumH > 0) ? ((raw.du / 3600) / sumH) : 1;
      time = new Float64Array(n);
      var tt = 0;
      for (i = 1; i < n; i++) {
        var L = Math.max(dist[i] - dist[i - 1], 0.01) / 1000;
        var v2 = Math.max(0.3, 0.5 * (f[i - 1] + f[i]) * scale);
        tt += L / v2 * 3600;
        time[i] = tt;
      }
    }

    // 속도 km/h (시간 기준, 구간 평활)
    var w2 = Math.max(1, Math.min(10, Math.round(100 / Math.max(avgStep, 1e-3))));
    var speed = new Float32Array(n);
    for (i = 0; i < n; i++) {
      var a0 = Math.max(0, i - w2), a1 = Math.min(n - 1, i + w2);
      var dt = time[a1] - time[a0];
      speed[i] = dt > 0.05 ? Math.max(0, (dist[a1] - dist[a0]) / dt * 3.6) : 0;
    }

    var gc = new Uint8Array(n), vc = new Uint8Array(n);
    for (i = 0; i < n; i++) { gc[i] = gradeClass(grade[i]); vc[i] = velClass(speed[i]); }

    // 상승고 (평활 고도 기준 양의 증가 합)
    var gain = raw.gain;
    if (gain == null) {
      gain = 0;
      for (i = 1; i < n; i++) { var de = eleS[i] - eleS[i - 1]; if (de > 0) gain += de; }
      gain = Math.round(gain);
    }

    // 웨이포인트
    var wps = (raw.wps || []).map(function (wp) { return Object.assign({}, wp); });
    wps.forEach(function (wp) {
      if (wp.sec == null) {
        var k = idxAtDist(dist, clamp(wp.km * 1000, 0, total));
        wp.sec = Math.round(time[k]);
      }
    });
    wps.sort(function (a, b) { return (a.km - b.km) || (a.sec - b.sec); });

    var minLat = 90, maxLat = -90, minLon = 180, maxLon = -180;
    for (i = 0; i < n; i++) {
      if (lat[i] < minLat) minLat = lat[i]; if (lat[i] > maxLat) maxLat = lat[i];
      if (lon[i] < minLon) minLon = lon[i]; if (lon[i] > maxLon) maxLon = lon[i];
    }

    return {
      id: raw.id, name: raw.name, sub: raw.sub || '', kind: raw.kind || '', date: raw.date || '',
      startIso: raw.startIso || null, src: raw.src || '',
      km: total / 1000, gain: gain, du: raw.du != null ? raw.du : Math.round(time[n - 1]),
      timed: timed, est: est, uploaded: !!raw.uploaded,
      n: n, lat: lat, lon: lon, ele: ele, eleS: eleS, dist: dist, total: total,
      time: time, speed: speed, grade: grade, gc: gc, vc: vc,
      wps: wps, bounds: [minLon, minLat, maxLon, maxLat],
      _imgIds: []
    };
  }

  function sampleAt(c, p) {
    var target = clamp(p, 0, 1) * c.total;
    var i = idxAtDist(c.dist, target);
    var i1 = Math.min(c.n - 1, i + 1);
    var d0 = c.dist[i], d1 = c.dist[i1];
    var f = d1 > d0 ? clamp((target - d0) / (d1 - d0), 0, 1) : 0;
    return {
      i: i, f: f, dist: target, frac: target / c.total,
      lat: lerp(c.lat[i], c.lat[i1], f), lon: lerp(c.lon[i], c.lon[i1], f),
      ele: lerp(c.ele[i], c.ele[i1], f),
      time: lerp(c.time[i], c.time[i1], f),
      grade: lerp(c.grade[i], c.grade[i1], f),
      speed: lerp(c.speed[i], c.speed[i1], f)
    };
  }

  /** [i0..i1] 구간을 클래스(g,v)가 유지되는 런(run) LineString 피처들로 분할 */
  function buildRuns(c, i0, i1) {
    var f = [];
    if (i1 <= i0) return { type: 'FeatureCollection', features: f };
    var s = i0, i, j;
    for (i = i0 + 1; i <= i1; i++) {
      if (i === i1 || c.gc[i] !== c.gc[i - 1] || c.vc[i] !== c.vc[i - 1]) {
        var co = [];
        for (j = s; j <= i; j++) co.push([c.lon[j], c.lat[j]]);
        f.push({ type: 'Feature', properties: { g: c.gc[s], v: c.vc[s] }, geometry: { type: 'LineString', coordinates: co } });
        s = i;
      }
    }
    return { type: 'FeatureCollection', features: f };
  }
  var EMPTY_FC = { type: 'FeatureCollection', features: [] };

  /* ============================================================
   *  3. 상태
   * ============================================================ */
  var st = {
    course: null, p: 0,
    style: 'base', basemap: 'sat', exag: 2.2, showWps: true, follow: false, view3d: true,
    clipStartKm: 0, clipEndKm: 0, clipI0: 0, clipI1: 0,
    outside: 'dim', dur: 15, loop: false, includeHud: true,
    playing: false,
    // v1.2: 트림 라인 스타일 · 미도달 구간 숨김 (localStorage 저장)
    lineWidth: 6, lineColor: '#ff9a1f', hideUnreached: false,
    // v1.3: 카메라 키프레임 (코스별 localStorage 저장)
    kfMode: 'fixed', kfEase: 'smooth', kfs: [], kfSel: -1
  };
  var LS_WIDTH = 'heman_explore_lineWidth', LS_COLOR = 'heman_explore_lineColor', LS_HIDE = 'heman_explore_hideUnreached';
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { } }
  function loadSavedStyle() {
    var w = parseFloat(lsGet(LS_WIDTH));
    if (isFinite(w)) st.lineWidth = clamp(Math.round(w * 2) / 2, 2, 16);
    var c = lsGet(LS_COLOR);
    if (c && /^#[0-9a-fA-F]{6}$/.test(c)) st.lineColor = c.toLowerCase();
    var h = lsGet(LS_HIDE);
    if (h === '1') st.hideUnreached = true; else if (h === '0') st.hideUnreached = false;
  }
  function hexToRgb(hex) {
    var m = /^#?([0-9a-fA-F]{2})([0-9a-fA-F]{2})([0-9a-fA-F]{2})$/.exec(hex || '');
    if (!m) return [255, 154, 31];
    return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
  }
  function mixRgb(a, b, t) { return [Math.round(lerp(a[0], b[0], t)), Math.round(lerp(a[1], b[1], t)), Math.round(lerp(a[2], b[2], t))]; }
  // 케이싱: 선택 색을 어둡게 물들인 톤 (기본 오렌지 → 기존 짙은 톤과 유사)
  function trimCasingColor() { var m = mixRgb(hexToRgb(st.lineColor), [8, 11, 16], 0.8); return 'rgba(' + m[0] + ',' + m[1] + ',' + m[2] + ',0.8)'; }
  function trimBeadGlowColor() { var m = mixRgb(hexToRgb(st.lineColor), [255, 255, 255], 0.6); return 'rgb(' + m[0] + ',' + m[1] + ',' + m[2] + ')'; }
  var PITCH_3D = 60;
  var play = {
    active: false, rec: false, startFrac: 0, endFrac: 0, t0: 0, durMs: 0, raf: 0, lastGeom: 0, lastDraw: 0,
    exportCanvas: null, exportCtx: null, recorder: null, stream: null, track: null, chunks: [], mime: '',
    recStarted: false, fps: 30, totalFrames: 0, frameK: 0, pending: false, emitTimer: 0, kickTimer: 0,
    warm: 0, overlayBase: null, recDpr: 0, stats: null, hold: false, stopRequested: false, endHoldMs: 2500
  };
  var map = null, mapReady = false;
  var allCourses = [];
  var mapErrors = [];

  /* ============================================================
   *  4. 지도 초기화
   * ============================================================ */
  var ESRI_IMAGERY = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
  var ESRI_TOPO = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}';
  // AWS Terrain Tiles(terrarium)는 XYZ 순서 {z}/{x}/{y} — Esri의 {z}/{y}/{x}와 다름 (잘못 쓰면 남반구 바다 타일을 받아 지형이 평평해짐)
  var TERRARIUM = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';

  function initMap() {
    var style = {
      version: 8,
      sources: {
        sat: {
          type: 'raster', tiles: [ESRI_IMAGERY], tileSize: 256, maxzoom: 19,
          attribution: 'Imagery © Esri — Esri, Maxar, Earthstar Geographics, GIS User Community'
        },
        topo: {
          type: 'raster', tiles: [ESRI_TOPO], tileSize: 256, maxzoom: 19,
          attribution: 'Topo © Esri — Esri, HERE, Garmin, USGS'
        },
        dem: {
          type: 'raster-dem', tiles: [TERRARIUM], tileSize: 256, minzoom: 0, maxzoom: 15,
          encoding: 'terrarium',
          attribution: 'Elevation: Mapzen / AWS Terrain Tiles'
        },
        demh: {
          type: 'raster-dem', tiles: [TERRARIUM], tileSize: 256, minzoom: 0, maxzoom: 15,
          encoding: 'terrarium'
        }
      },
      layers: [
        { id: 'sat', type: 'raster', source: 'sat' },
        { id: 'topo', type: 'raster', source: 'topo', layout: { visibility: 'none' } }
      ]
    };
    map = new maplibregl.Map({
      container: 'map',
      style: style,
      center: [129.0, 35.6], zoom: 9.6, pitch: PITCH_3D, bearing: -16,
      maxPitch: 85, minZoom: 2, maxZoom: 19,
      // v1.2: 프레임버퍼 보존(모바일 GPU 추가 복사) 생략 — 녹화 합성은 지도 'render' 이벤트 직후 같은 태스크에서 수행
      antialias: true, preserveDrawingBuffer: false,
      attributionControl: { compact: true }
    });
    map.on('error', function (e) {
      var msg = e && e.error ? (e.error.message || String(e.error)) : 'map error';
      mapErrors.push(msg);
    });
    map.on('load', onMapLoad);
    map.on('rotate', updateCompass);
    map.on('pitch', syncViewSeg);
    map.on('zoom', updateWpZoom);
    map.on('webglcontextlost', function () { st.glLost = true; });
    map.on('webglcontextrestored', function () {
      st.glLost = false;
      setTimeout(function () {
        if (!st.course || !mapReady) return;
        try { applyCourseToMap(st.course); updateClipGeometry(); setScrub(st.p, true); PF.rebuild(); }
        catch (e) { mapErrors.push('restore: ' + e.message); }
      }, 80);
    });
    map.on('idle', function () {
      if (st.pendingApply && st.course) {
        st.pendingApply = false;
        try { applyCourseToMap(st.course); updateClipGeometry(); refreshLayers(); } catch (e) { }
      }
    });
    ['wp-symbol', 'wp-symbol-stack'].forEach(function (lyr) {
      map.on('click', lyr, onWpClick);
      map.on('mouseenter', lyr, function () { map.getCanvas().style.cursor = 'pointer'; });
      map.on('mouseleave', lyr, function () { map.getCanvas().style.cursor = ''; });
    });
  }

  function lineWidthExpr(keys, vals) {
    var e = ['interpolate', ['linear'], ['zoom']];
    for (var i = 0; i < keys.length; i++) { e.push(keys[i], vals[i]); }
    return e;
  }
  var W_ALL = lineWidthExpr([7, 10, 13, 16], [2.8, 3.8, 5.0, 7.2]);
  var W_CAS_ALL = lineWidthExpr([7, 10, 13, 16], [5.8, 6.8, 8.2, 11.2]);
  // v1.2: 트림 라인(선택 구간·주행 선) 굵기 = 슬라이더 px(줌 13 기준) × 줌별 배율
  //   v1.1 기본값(줌 13에서 선 6.4px · 케이싱 +2.0 · 글로우 ×2.6)과 자연스럽게 이어지는 배율
  var TRIM_Z = [7, 10, 13, 16];
  var TRIM_PROFILE = [0.578, 0.766, 1, 1.438];
  var TRIM_CAS_PAD = 2.0, TRIM_GLOW_MULT = 2.6;
  function trimWidthExpr(kind) {
    var e = ['interpolate', ['linear'], ['zoom']];
    for (var i = 0; i < TRIM_Z.length; i++) {
      var v = st.lineWidth * TRIM_PROFILE[i];
      if (kind === 'casing') v += TRIM_CAS_PAD;
      else if (kind === 'glow') v *= TRIM_GLOW_MULT;
      e.push(TRIM_Z[i], Math.round(v * 100) / 100);
    }
    return e;
  }
  var CASING_COLOR = 'rgba(8, 11, 16, 0.74)';

  function addRouteLayers() {
    map.addSource('all', { type: 'geojson', data: EMPTY_FC });
    map.addSource('sel', { type: 'geojson', data: EMPTY_FC });
    map.addSource('play', { type: 'geojson', data: EMPTY_FC });
    map.addSource('wps', { type: 'geojson', data: EMPTY_FC });
    map.addSource('marker', { type: 'geojson', data: EMPTY_FC });

    map.addLayer({
      id: 'hillshade', type: 'hillshade', source: 'demh',
      paint: {
        'hillshade-exaggeration': hillshadeExag(),
        'hillshade-illumination-direction': 315,
        'hillshade-shadow-color': 'rgba(0,0,0,0.78)',
        'hillshade-highlight-color': 'rgba(255,255,255,0.34)',
        'hillshade-accent-color': 'rgba(0,0,0,0.30)'
      }
    });

    function parts(source, prefix, idx) {
      // idx: 0 = all, 1 = sel, 2 = play
      map.addLayer({
        id: prefix + '-casing', type: 'line', source: source,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': idx === 0 ? CASING_COLOR : trimCasingColor(), 'line-width': idx === 0 ? W_CAS_ALL : trimWidthExpr('casing'), 'line-blur': 0.4, 'line-opacity': 0.75 }
      });
      if (idx === 2) {
        map.addLayer({
          id: 'glow-play', type: 'line', source: source,
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: { 'line-color': st.lineColor, 'line-width': trimWidthExpr('glow'), 'line-blur': 7, 'line-opacity': 0.5 }
        });
      }
      map.addLayer({
        id: 'base-' + prefix, type: 'line', source: source,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': idx === 0 ? BASE_COLOR : st.lineColor, 'line-width': idx === 0 ? W_ALL : trimWidthExpr('line'), 'line-opacity': 0.95 }
      });
      map.addLayer({
        id: 'grade-' + prefix, type: 'line', source: source,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': GRADE_COLOR_EXPR, 'line-width': idx === 0 ? W_ALL : trimWidthExpr('line'), 'line-opacity': 0.95 }
      });
      map.addLayer({
        id: 'vel-' + prefix, type: 'line', source: source,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': VEL_COLOR_EXPR, 'line-width': idx === 0 ? W_ALL : trimWidthExpr('line'), 'line-opacity': 0.95 }
      });
    }
    parts('all', 'all', 0);
    parts('sel', 'sel', 1);
    parts('play', 'play', 2);

    // 웨이포인트 (아이콘 이미지 심볼)
    map.addLayer({
      id: 'wp-symbol', type: 'symbol', source: 'wps',
      filter: ['!=', ['get', 'stack'], true],
      layout: {
        'icon-image': ['get', 'img'],
        'icon-anchor': 'bottom',
        'icon-allow-overlap': false,
        'icon-ignore-placement': false,
        'icon-padding': 2,
        'symbol-sort-key': ['get', 'ord']
      }
    });
    map.addLayer({
      id: 'wp-symbol-stack', type: 'symbol', source: 'wps',
      filter: ['==', ['get', 'stack'], true],
      layout: {
        'icon-image': ['get', 'img'],
        'icon-anchor': 'bottom',
        'icon-offset': [0, -44],
        'icon-allow-overlap': false,
        'icon-ignore-placement': false,
        'icon-padding': 2,
        'symbol-sort-key': ['get', 'ord']
      }
    });

    // 진행 마커 (지도 캔버스에 렌더 → 녹화에 포함) — v1.2: 선택 색상이 비드 강조색에 반영
    map.addLayer({
      id: 'mk-glow', type: 'circle', source: 'marker',
      paint: {
        'circle-color': trimBeadGlowColor(), 'circle-blur': 1, 'circle-opacity': 0.55,
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 7, 16, 12, 24, 16, 34]
      }
    });
    map.addLayer({
      id: 'mk-pulse', type: 'circle', source: 'marker',
      paint: { 'circle-color': 'rgba(0,0,0,0)', 'circle-radius': 14, 'circle-stroke-color': st.lineColor, 'circle-stroke-width': 2, 'circle-stroke-opacity': 0 }
    });
    map.addLayer({
      id: 'mk-ring', type: 'circle', source: 'marker',
      paint: { 'circle-color': 'rgba(255,255,255,0.0)', 'circle-radius': 9.5, 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 1.8, 'circle-stroke-opacity': 0.9 }
    });
    map.addLayer({
      id: 'mk-core', type: 'circle', source: 'marker',
      paint: { 'circle-color': '#ffffff', 'circle-radius': 6, 'circle-stroke-color': st.lineColor, 'circle-stroke-width': 2.4 }
    });
  }

  function onMapLoad() {
    mapReady = true;
    addRouteLayers();
    applyTrimStyle();
    map.setTerrain({ source: 'dem', exaggeration: st.exag });
    map.once('idle', hideLoading);
    setTimeout(hideLoading, 14000);
    // 첫 코스
    if (allCourses.length) {
      var first = pickInitialCourse();
      selectCourse(first.id, { fit: true, dur: 0 });
    }
  }
  function pickInitialCourse() {
    var m = /[?&]c=([^&]+)/.exec(location.search);
    if (m) {
      var hit = allCourses.filter(function (c) { return c.id === decodeURIComponent(m[1]); })[0];
      if (hit) return hit;
    }
    return allCourses[0];
  }
  function hideLoading() {
    var l = $('loading');
    if (l && !l.classList.contains('hide')) l.classList.add('hide');
  }

  /* ---------- 지도 레이어 상태 반영 ---------- */
  var lineLayerIds = ['all-casing', 'base-all', 'grade-all', 'vel-all', 'sel-casing', 'base-sel', 'grade-sel', 'vel-sel', 'glow-play', 'play-casing', 'base-play', 'grade-play', 'vel-play'];
  function vis(id, v) { try { if (mapReady && map.getLayer(id)) map.setLayoutProperty(id, 'visibility', v ? 'visible' : 'none'); } catch (e) { } }
  var WP_LAYERS = ['wp-symbol', 'wp-symbol-stack'];
  function setOp(id, v) { try { if (mapReady && map.getLayer(id)) map.setPaintProperty(id, 'line-opacity', v); } catch (e) { } }
  function safePaint(id, k, v) { try { if (mapReady && map.getLayer(id)) map.setPaintProperty(id, k, v); } catch (e) { } }
  function safeSetData(id, data) {
    if (!mapReady) return false;
    try {
      var s = map.getSource(id);
      if (s && s.setData) { s.setData(data); return true; }
    } catch (e) { mapErrors.push('setData ' + id + ': ' + e.message); }
    return false;
  }

  function refreshLayers() {
    if (!mapReady) return;
    var s = st.style, out = st.outside;
    var hideUn = !!st.hideUnreached;
    var clipLen = st.clipEndKm - st.clipStartKm;
    var selOn = clipLen > 0.05 && st.course != null;
    var playing = st.playing;

    // v1.2: 미도달 구간 숨김 ON — 잔여 경로(전체 코스·선택 구간 안내선)와 그 케이싱을 전부 숨김
    var showAll = out !== 'hide' && !hideUn;
    var opAll = out === 'show' ? 0.92 : (out === 'dim' ? 0.2 : 0);
    var casAll = out === 'show' ? 0.78 : (out === 'dim' ? 0.16 : 0);

    vis('all-casing', showAll);
    if (showAll) setOp('all-casing', casAll);

    var selShow = selOn && !hideUn;
    var opSel = playing ? 0.26 : 0.95;
    var casSel = playing ? 0.2 : 0.78;
    vis('sel-casing', selShow);
    if (selShow) setOp('sel-casing', casSel);

    // 진행선(도달 구간): 재생 중에는 항상, 정지 중에는 미도달 숨김 미리보기에서만
    var playShow = selOn && (playing || hideUn);
    vis('play-casing', playShow);
    if (playShow) setOp('play-casing', 0.78);
    vis('glow-play', playShow);

    ['base', 'grade', 'vel'].forEach(function (k) {
      var on = showAll && s === k;
      vis(k + '-all', on);
      if (on) setOp(k + '-all', opAll);
      var selOnK = selShow && s === k;
      vis(k + '-sel', selOnK);
      if (selOnK) setOp(k + '-sel', opSel);
      var playOnK = playShow && s === k;
      vis(k + '-play', playOnK);
      if (playOnK) setOp(k + '-play', 1);
    });
    WP_LAYERS.forEach(function (id) { vis(id, st.showWps); });
  }

  /** 상수 색상은 일부 레이어(라인)에서 setPaintProperty만으로 재버킷되지 않아 화면에 안 바뀜 →
   *  기능(feature) 참조 표현식으로 감싸 색 변경 시 타일 재버킷을 유도 (값은 항상 같은 색) */
  function featColor(c) { return ['case', ['to-boolean', ['get', '__explore_none']], c, c]; }

  /** v1.2: 트림 라인 굵기·색상(선택 구간 · 주행 선 · 케이싱 · 글로우 · 진행 비드)을 지도와 UI에 반영 */
  function applyTrimStyle() {
    if (mapReady) {
      var wLine = trimWidthExpr('line'), wCas = trimWidthExpr('casing'), wGlow = trimWidthExpr('glow');
      ['base', 'grade', 'vel'].forEach(function (k) {
        safePaint(k + '-sel', 'line-width', wLine);
        safePaint(k + '-play', 'line-width', wLine);
      });
      safePaint('sel-casing', 'line-width', wCas);
      safePaint('play-casing', 'line-width', wCas);
      safePaint('glow-play', 'line-width', wGlow);
      safePaint('base-sel', 'line-color', featColor(st.lineColor));
      safePaint('base-play', 'line-color', featColor(st.lineColor));
      safePaint('glow-play', 'line-color', featColor(st.lineColor));
      safePaint('sel-casing', 'line-color', featColor(trimCasingColor()));
      safePaint('play-casing', 'line-color', featColor(trimCasingColor()));
      safePaint('mk-glow', 'circle-color', featColor(trimBeadGlowColor()));
      safePaint('mk-pulse', 'circle-stroke-color', featColor(st.lineColor));
      safePaint('mk-core', 'circle-stroke-color', featColor(st.lineColor));
      try { map.triggerRepaint(); } catch (e) { }
    }
    syncTrimUI();
  }

  function syncTrimUI() {
    var root = document.documentElement;
    if (root && root.style) root.style.setProperty('--trim-color', st.lineColor);
    var wv = $('lineWidthVal'); if (wv) wv.textContent = st.lineWidth.toFixed(1) + ' px';
    var wr = $('lineWidthRange');
    if (wr && document.activeElement !== wr) wr.value = String(st.lineWidth);
    var hex = st.lineColor.toUpperCase();
    var ph = $('palHex'); if (ph) ph.textContent = hex;
    var pc = $('palCustom'); if (pc && pc.value.toLowerCase() !== st.lineColor.toLowerCase()) pc.value = st.lineColor;
    var grid = $('palGrid');
    if (grid) Array.prototype.forEach.call(grid.children, function (b) {
      b.classList.toggle('on', (b.getAttribute('data-color') || '').toLowerCase() === st.lineColor.toLowerCase());
    });
  }

  function paletteOpen() { var p = $('palettePop'); return !!p && !p.hidden; }
  function openPalette(open) {
    var p = $('palettePop'), btn = $('lineColorBtn');
    if (!p || !btn) return;
    p.hidden = !open;
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  function setLineWidth(v, save) {
    v = clamp(Math.round(v * 2) / 2, 2, 16);
    st.lineWidth = v;
    applyTrimStyle();
    if (save !== false) lsSet(LS_WIDTH, String(v));
  }
  function setLineColor(hex, save) {
    if (!/^#[0-9a-fA-F]{6}$/.test(hex || '')) return;
    st.lineColor = hex.toLowerCase();
    applyTrimStyle();
    if (save !== false) lsSet(LS_COLOR, st.lineColor);
  }
  function setHideUnreached(on, save) {
    st.hideUnreached = !!on;
    var cb = $('hideUnreached'); if (cb) cb.checked = st.hideUnreached;
    refreshLayers();
    if (!play.active) updateReachedGeometry();
    if (save !== false) lsSet(LS_HIDE, st.hideUnreached ? '1' : '0');
  }

  /* ---------- v1.3: 카메라 키프레임 (GES식 타임라인 카메라 연출) ----------
   *  키프레임 = { u: 구간 타임라인 진행률 0~1, c:[lng,lat], z:zoom, p:pitch, b:bearing }
   *  코스별 localStorage(heman_explore_kf_<courseId>)에 자동 저장 */
  var LS_KF_PREFIX = 'heman_explore_kf_';
  var kfClearArm = 0;
  function kfLsKey(id) { return LS_KF_PREFIX + id; }
  function normBearing(b) {
    b = +b || 0;
    b = b % 360;
    if (b > 180) b -= 360;
    if (b <= -180) b += 360;
    return b;
  }
  function kfValid(k) {
    return !!k && isFinite(k.u) && !!k.c && isFinite(k.c[0]) && isFinite(k.c[1]) && isFinite(k.z) && isFinite(k.p) && isFinite(k.b);
  }
  function kfNorm(k) {
    return { u: clamp(+k.u, 0, 1), c: [r6(+k.c[0]), r6(+k.c[1])], z: r2(+k.z), p: r2(+k.p), b: r2(normBearing(+k.b)) };
  }
  function r6(v) { return Math.round(v * 1e6) / 1e6; }
  function r2(v) { return Math.round(v * 100) / 100; }
  function kfSort(a, b) { return a.u - b.u; }
  function kfSave() {
    if (!st.course) return;
    try { lsSet(kfLsKey(st.course.id), JSON.stringify({ v: 1, mode: st.kfMode, ease: st.kfEase, kfs: st.kfs })); } catch (e) { }
  }
  function kfLoad(id) {
    st.kfMode = 'fixed'; st.kfEase = 'smooth'; st.kfs = []; st.kfSel = -1;
    var raw = lsGet(kfLsKey(id));
    if (!raw) return;
    try {
      var o = JSON.parse(raw);
      if (!o || typeof o !== 'object') return;
      if (o.mode === 'keyframe') st.kfMode = 'keyframe';
      if (o.ease === 'linear') st.kfEase = 'linear';
      if (Array.isArray(o.kfs)) st.kfs = o.kfs.filter(kfValid).map(kfNorm).sort(kfSort);
    } catch (e) { }
  }
  function kfActive() { return st.kfMode === 'keyframe' && st.kfs.length >= 2; }
  /** 현재 스크럽/재생 위치 → 구간 타임라인 진행률 0~1 */
  function kfCurU() {
    var c = st.course; if (!c) return 0;
    var span = st.clipEndKm - st.clipStartKm;
    if (!(span > 0.001)) return 0;
    return clamp(((st.p * c.total / 1000) - st.clipStartKm) / span, 0, 1);
  }
  /** 지도의 현재 카메라 상태를 키프레임으로 스냅 */
  function kfSnapCamera(u) {
    var ct = map.getCenter();
    return {
      u: Math.round(clamp(u, 0, 1) * 1000) / 1000,
      c: [r6(ct.lng), r6(ct.lat)],
      z: r2(map.getZoom()), p: r2(map.getPitch()), b: r2(normBearing(map.getBearing()))
    };
  }
  function kfCamOf(k) { return { center: [k.c[0], k.c[1]], zoom: k.z, pitch: k.p, bearing: k.b }; }
  /** u(0~1)의 카메라 상태 — 인접 키프레임 사이를 이징 보간(부드럽게=Ease In-Out / 선형).
   *  경도는 ±180° wrap 최단 경로, bearing은 최단 회전각(±180°)으로 보간해 빙글 도는 현상 방지 */
  function kfEval(u, kfs, ease) {
    kfs = kfs || st.kfs;
    ease = ease || st.kfEase;
    var n = kfs.length;
    if (!n) return null;
    u = clamp(u, 0, 1);
    if (u <= kfs[0].u) return kfCamOf(kfs[0]);
    if (u >= kfs[n - 1].u) return kfCamOf(kfs[n - 1]);
    var i = 0;
    for (; i < n - 2; i++) { if (u <= kfs[i + 1].u) break; }
    var A = kfs[i], B = kfs[i + 1];
    var span = B.u - A.u;
    var s = span > 1e-9 ? clamp((u - A.u) / span, 0, 1) : 1;
    if (ease !== 'linear') s = s < 0.5 ? 2 * s * s : 1 - Math.pow(-2 * s + 2, 2) / 2;
    var dl = B.c[0] - A.c[0];
    if (dl > 180) dl -= 360; else if (dl < -180) dl += 360;
    var db = ((B.b - A.b) % 360 + 540) % 360 - 180;
    return {
      center: [A.c[0] + dl * s, A.c[1] + (B.c[1] - A.c[1]) * s],
      zoom: A.z + (B.z - A.z) * s,
      pitch: A.p + (B.p - A.p) * s,
      bearing: A.b + db * s
    };
  }
  function kfApplyCamera(cam) {
    if (!cam || !mapReady) return;
    try { map.jumpTo(cam); } catch (e) { }
  }
  function kfPct(u) { return Math.round(u * 100) + '%'; }
  function kfFmtMeta(k) {
    var b = Math.round(k.b);
    return 'z' + k.z.toFixed(1) + ' · p' + Math.round(k.p) + '° · b' + (b > 0 ? '+' : '') + b + '°';
  }
  /** 현재 타임라인 위치(스크럽 위치)에 지금 지도 카메라를 키프레임으로 저장 (같은 지점이면 교체) */
  function kfAdd() {
    if (!st.course || !mapReady) return;
    if (play.active) { toast('재생 중에는 키프레임을 찍을 수 없습니다'); return; }
    var u = Math.round(kfCurU() * 1000) / 1000;
    var k = kfSnapCamera(u);
    var near = -1;
    for (var i = 0; i < st.kfs.length; i++) { if (Math.abs(st.kfs[i].u - u) <= 0.005) { near = i; break; } }
    if (near >= 0) {
      st.kfs[near] = k;
      st.kfSel = near;
      kfSave(); renderKfUI();
      toast('키프레임 ' + (near + 1) + ' 교체 · ' + kfPct(u) + ' 지점');
      return;
    }
    st.kfs.push(k);
    st.kfs.sort(kfSort);
    st.kfSel = st.kfs.indexOf(k);
    kfSave(); renderKfUI();
    toast('키프레임 ' + (st.kfSel + 1) + ' 추가 · ' + kfPct(u) + ' · ' + kfFmtMeta(k));
  }
  /** 해당 키프레임 시점으로 타임라인 이동 + 카메라 즉시 복원 */
  function kfJump(i) {
    var k = st.kfs[i]; if (!k || !st.course) return;
    if (play.active) stopPlayback(false);
    var c = st.course, totalKm = c.total / 1000;
    var km = st.clipStartKm + (st.clipEndKm - st.clipStartKm) * k.u;
    st.kfSel = i;
    followTarget = null;
    setScrub(clamp(km / totalKm, 0, 1));
    followTarget = null;
    kfApplyCamera(kfCamOf(k));
    renderKfUI();
  }
  /** 현재 지도 카메라로 키프레임 덮어쓰기 (시점 u 유지) */
  function kfOverwrite(i) {
    var k = st.kfs[i]; if (!k || !mapReady) return;
    if (play.active) { toast('재생 중에는 수정할 수 없습니다. 정지 후 다시 시도해 주세요'); return; }
    st.kfs[i] = kfSnapCamera(k.u);
    st.kfSel = i;
    kfSave(); renderKfUI();
    toast('키프레임 ' + (i + 1) + ' 수정 · 현재 카메라로 덮어씀 · ' + kfFmtMeta(st.kfs[i]));
  }
  function kfDelete(i) {
    if (!st.kfs[i]) return;
    var sel = st.kfSel;
    st.kfs.splice(i, 1);
    if (!st.kfs.length) st.kfSel = -1;
    else if (sel === i) st.kfSel = Math.min(i, st.kfs.length - 1);
    else if (sel > i) st.kfSel = sel - 1;
    kfSave(); renderKfUI();
    toast('키프레임 삭제 · 남은 ' + st.kfs.length + '개');
  }
  function kfClear() {
    if (!st.kfs.length) return;
    st.kfs = []; st.kfSel = -1;
    kfSave(); renderKfUI();
    toast('키프레임 전체 지우기 완료');
  }
  function setKfMode(mode, save, silent) {
    st.kfMode = mode === 'keyframe' ? 'keyframe' : 'fixed';
    if (save !== false) kfSave();
    renderKfUI();
    if (!silent && st.kfMode === 'keyframe' && st.kfs.length < 2) toast('키프레임을 2개 이상 찍어 주세요 · 현재 ' + st.kfs.length + '개');
  }
  function setKfEase(e, save) {
    st.kfEase = e === 'linear' ? 'linear' : 'smooth';
    if (save !== false) kfSave();
    renderKfUI();
  }
  function renderKfUI() {
    var ms = $('kfModeSeg');
    if (ms) Array.prototype.forEach.call(ms.children, function (b) { b.classList.toggle('on', b.getAttribute('data-kfmode') === st.kfMode); });
    var es = $('kfEaseSeg');
    if (es) Array.prototype.forEach.call(es.children, function (b) { b.classList.toggle('on', b.getAttribute('data-kfease') === st.kfEase); });
    var cnt = $('kfCount'); if (cnt) cnt.textContent = st.kfs.length + '개';
    var list = $('kfList');
    if (list) {
      var html = '';
      st.kfs.forEach(function (k, i) {
        html += '<div class="kf-chip' + (i === st.kfSel ? ' on' : '') + '" data-i="' + i + '">' +
          '<button type="button" class="kf-jump" data-act="jump" data-i="' + i + '" title="이 시점(' + kfPct(k.u) + ')으로 이동하고 카메라 복원">' +
          '<span class="dia">◆</span><b>' + kfPct(k.u) + '</b><span class="kf-meta">' + esc(kfFmtMeta(k)) + '</span></button>' +
          '<button type="button" class="kf-ic" data-act="overwrite" data-i="' + i + '" title="현재 카메라로 덮어쓰기" aria-label="키프레임 ' + (i + 1) + ' 현재 카메라로 덮어쓰기">⟳</button>' +
          '<button type="button" class="kf-ic del" data-act="delete" data-i="' + i + '" title="삭제" aria-label="키프레임 ' + (i + 1) + ' 삭제">✕</button>' +
          '</div>';
      });
      list.innerHTML = html;
    }
    var pins = $('pbKfPins');
    if (pins) {
      var ph = '';
      st.kfs.forEach(function (k, i) {
        ph += '<button type="button" class="kf-pin' + (i === st.kfSel ? ' on' : '') + (st.kfMode === 'fixed' ? ' dim' : '') + '" data-i="' + i + '" style="left:' + (k.u * 100).toFixed(2) + '%" title="키프레임 ' + (i + 1) + ' · ' + kfPct(k.u) + ' · 탭하면 이 시점·카메라로 이동" aria-label="키프레임 ' + (i + 1) + ' ' + kfPct(k.u) + '로 이동">◆</button>';
      });
      pins.innerHTML = ph;
      pins.hidden = !st.kfs.length;
    }
    var note = $('kfNote');
    if (note) {
      if (st.kfMode === 'fixed') note.innerHTML = '고정 각도 — 지금 보이는 카메라 그대로 재생·녹화합니다.';
      else if (st.kfs.length < 2) note.innerHTML = '키프레임을 <b>2개 이상</b> 찍으면 재생·녹화 때 카메라가 보간 이동합니다. (현재 ' + st.kfs.length + '개)';
      else note.innerHTML = '<b>' + st.kfs.length + '개</b> 키프레임 · ' + (st.kfEase === 'linear' ? '선형' : '부드럽게') + ' 이징으로 재생·녹화 때 카메라가 이동합니다.';
    }
    var hint = $('clipHint');
    if (hint) {
      if (kfActive()) hint.innerHTML = '지도를 움직여 원하는 각도를 잡고 타임라인 위치에서 <b>+ 키프레임</b> · 재생·녹화 때 키프레임 사이를 <b>부드럽게 보간</b> 이동합니다.';
      else hint.innerHTML = '지도를 <b>원하는 각도</b>로 맞춘 뒤 재생 — 카메라는 고정, <b>트림 라인과 마커만</b> 이동합니다.';
    }
    var addBtn = $('btnAddKf'); if (addBtn) addBtn.disabled = !!play.active;
    var clrBtn = $('btnClearKf');
    if (clrBtn) {
      clrBtn.disabled = !st.kfs.length;
      if (!st.kfs.length && kfClearArm) { clearTimeout(kfClearArm); kfClearArm = 0; clrBtn.classList.remove('arm'); clrBtn.textContent = '전체 지우기'; }
    }
  }

  function hillshadeExag() {
    // 지형 과장이 커질수록 음영 대비도 함께 강해지게 (1.0x → 0.46, 2.2x → 0.65, 4.0x → 0.94)
    return clamp(0.30 + 0.16 * st.exag, 0.3, 1.0);
  }
  function applyTerrain() {
    if (!mapReady) return;
    try {
      map.setTerrain({ source: 'dem', exaggeration: st.exag });
      if (map.getLayer('hillshade')) map.setPaintProperty('hillshade', 'hillshade-exaggeration', hillshadeExag());
    } catch (e) { mapErrors.push('terrain: ' + e.message); }
  }

  /* ---------- 2D / 3D 시점 토글 ---------- */
  function syncViewSeg() {
    var el = $('viewSeg');
    if (!el) return;
    var p = (mapReady && map) ? map.getPitch() : PITCH_3D;
    var mode = p > 12 ? '3d' : '2d';
    Array.prototype.forEach.call(el.children, function (b) {
      b.classList.toggle('on', b.getAttribute('data-view') === mode);
    });
  }
  function setViewMode(mode, dur) {
    st.view3d = mode !== '2d';
    if (mapReady) map.easeTo({ pitch: st.view3d ? PITCH_3D : 0, duration: dur == null ? 650 : dur });
    syncViewSeg();
  }

  function updateCompass() {
    if (!map) return;
    var b = map.getBearing();
    var el = $('compassNeedle');
    if (el) el.style.transform = 'rotate(' + (-b) + 'deg)';
  }

  /* ============================================================
   *  5. 웨이포인트 아이콘 + 심볼
   * ============================================================ */
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function makeWpImage(wp) {
    var S = 2;
    var isPeak = wp.k === 'peak';
    var isEnd = wp.k === 'start' || wp.k === 'finish';
    var code = isPeak ? '▲' : (wp.k === 'start' ? 'START' : wp.k === 'finish' ? 'FINISH' : (wp.c || 'CP'));
    var name = wp.n || '';
    var mcv = document.createElement('canvas');
    var mx = mcv.getContext('2d');
    var fCode = '700 12.5px ' + FONT, fName = '600 11px ' + FONT;
    mx.font = fCode; var wCode = mx.measureText(code).width;
    mx.font = fName; var wName = name ? mx.measureText(name).width : 0;
    var gap = name ? 5 : 0;
    var padX = isEnd ? 10 : 8, pillH = 25, notch = 6;
    var W = Math.ceil(padX * 2 + wCode + gap + wName);
    var H = pillH + notch + 2;

    var cv = document.createElement('canvas');
    cv.width = W * S; cv.height = H * S;
    var x = cv.getContext('2d');
    x.scale(S, S);

    var fill = isPeak ? 'rgba(12,16,23,0.88)' : (isEnd ? '#ff9a1f' : 'rgba(255,255,255,0.96)');
    var stroke = isPeak ? 'rgba(255,255,255,0.42)' : (isEnd ? 'rgba(255,255,255,0.72)' : 'rgba(8,12,18,0.22)');
    var txt = isPeak ? '#f3f7fc' : (isEnd ? '#1a1206' : '#0d1219');

    x.save();
    x.shadowColor = 'rgba(0,0,0,0.55)'; x.shadowBlur = 4; x.shadowOffsetY = 1.5;
    roundRect(x, 0.5, 0.5, W - 1, pillH, 12.5);
    x.fillStyle = fill; x.fill();
    x.restore();
    // notch
    x.beginPath();
    x.moveTo(W / 2 - 5, pillH - 1);
    x.lineTo(W / 2, pillH + notch);
    x.lineTo(W / 2 + 5, pillH - 1);
    x.closePath();
    x.fillStyle = fill; x.fill();
    // border
    roundRect(x, 0.5, 0.5, W - 1, pillH, 12.5);
    x.strokeStyle = stroke; x.lineWidth = 1; x.stroke();
    // text
    x.textBaseline = 'middle';
    x.font = fCode; x.fillStyle = txt;
    x.fillText(code, padX, pillH / 2 + 0.6);
    if (name) {
      x.globalAlpha = 0.78; x.font = fName;
      x.fillText(name, padX + wCode + gap, pillH / 2 + 0.8);
      x.globalAlpha = 1;
    }
    return { data: x.getImageData(0, 0, cv.width, cv.height), w: W, h: H };
  }

  function applyWaypoints() {
    var c = st.course;
    if (!c) return;
    var fc = { type: 'FeatureCollection', features: [] };
    c._imgIds.forEach(function (id) { try { if (map.hasImage(id)) map.removeImage(id); } catch (e) { } });
    c._imgIds = [];
    var hasStart = c.wps.some(function (w) { return w.k === 'start'; });
    c.wps.forEach(function (wp, i) {
      var img = makeWpImage(wp);
      var id = 'wpi-' + c.id + '-' + i;
      try {
        map.addImage(id, img.data, { pixelRatio: 2 });
        c._imgIds.push(id);
      } catch (e) { }
      // 루프 코스: START와 같은 자리의 FINISH는 위로 쌓아 겹침 방지
      var stack = false;
      if (wp.k === 'finish' && hasStart) {
        var s0 = c.wps.filter(function (w) { return w.k === 'start'; })[0];
        if (s0) {
          var ddx = (s0.la - wp.la) * 111000, ddy = (s0.lo - wp.lo) * 91000;
          if (Math.sqrt(ddx * ddx + ddy * ddy) < 650) stack = true;
        }
      }
      fc.features.push({
        type: 'Feature',
        properties: {
          img: id, idx: i, c: wp.c || '', n: wp.n || '', k: wp.k || 'cp', stack: stack,
          km: wp.km, el: wp.el || 0, tm: wp.tm || '', cot: wp.cot || '', sec: wp.sec != null ? wp.sec : null,
          ord: wp.k === 'start' || wp.k === 'finish' ? 0 : (wp.k === 'peak' ? 2 : 1)
        },
        geometry: { type: 'Point', coordinates: [wp.lo, wp.la] }
      });
    });
    safeSetData('wps', fc);
    updateWpZoom();
  }

  function updateWpZoom() {
    if (!map) return;
    var z = map.getZoom();
    document.body.classList.toggle('z-low', z < 10.4);
    document.body.classList.toggle('z-mid', z >= 10.4 && z < 11.6);
    // 낮은 줌에서는 정상(peak) 핀을 숨겨 과밀 방지
    if (mapReady && map.getLayer('wp-symbol')) {
      var hidePeak = z < 10.2;
      try {
        map.setFilter('wp-symbol', hidePeak ? ['all', ['!=', ['get', 'stack'], true], ['!=', ['get', 'k'], 'peak']] : ['!=', ['get', 'stack'], true]);
        map.setFilter('wp-symbol-stack', hidePeak ? ['all', ['==', ['get', 'stack'], true], ['!=', ['get', 'k'], 'peak']] : ['==', ['get', 'stack'], true]);
      } catch (e) { }
    }
  }

  var wpPopup = null;
  function onWpClick(e) {
    if (!e.features || !e.features.length) return;
    var p = e.features[0].properties;
    var coords = e.features[0].geometry.coordinates.slice();
    var title = (p.c ? '<b>' + esc(p.c) + '</b> ' : '') + esc(p.n);
    var rows = '';
    rows += '<div class="pop-r"><span>거리</span><b>' + fmt1(+p.km) + ' km</b></div>';
    if (p.el) rows += '<div class="pop-r"><span>고도</span><b>' + fmtInt(+p.el) + ' m</b></div>';
    if (p.sec != null) rows += '<div class="pop-r"><span>통과</span><b>' + fmtElapsed(+p.sec) + (p.tm ? ' · ' + esc(p.tm) : '') + '</b></div>';
    if (p.cot) rows += '<div class="pop-r"><span>COT</span><b>' + esc(p.cot) + '</b></div>';
    var frac = clamp(+p.km / (st.course.total / 1000), 0, 1);
    var html = '<div class="pop-t">' + title + '</div>' + rows + '<button class="pop-go" data-frac="' + frac + '">이 지점으로 이동</button>';
    if (wpPopup) wpPopup.remove();
    wpPopup = new maplibregl.Popup({ className: 'wp-popup', offset: [0, -24], closeButton: false, maxWidth: '240px' })
      .setLngLat(coords).setHTML(html).addTo(map);
  }

  /* ============================================================
   *  6. 고도 프로파일 차트
   * ============================================================ */
  var PF = {
    cv: null, ctx: null, base: null, W: 0, H: 0, dpr: 1, dragging: false,
    init: function () {
      this.cv = $('profile');
      this.ctx = this.cv.getContext('2d');
      var self = this;
      if (window.ResizeObserver) {
        new ResizeObserver(function () { self.resize(); }).observe(this.cv);
      }
      window.addEventListener('resize', function () { self.resize(); });
      this.resize();
      this.cv.addEventListener('pointerdown', function (e) {
        if (play.active || !st.course) return;
        e.preventDefault();
        try { self.cv.setPointerCapture(e.pointerId); } catch (err) { }
        self.dragging = true;
        self.fromX(e.clientX);
      });
      this.cv.addEventListener('pointermove', function (e) {
        if (!self.dragging || play.active) return;
        self.fromX(e.clientX);
      });
      var stop = function (e) { self.dragging = false; try { self.cv.releasePointerCapture(e.pointerId); } catch (err) { } };
      this.cv.addEventListener('pointerup', stop);
      this.cv.addEventListener('pointercancel', stop);
    },
    resize: function () {
      var r = this.cv.getBoundingClientRect();
      var W = Math.max(60, Math.round(r.width)), H = Math.max(40, Math.round(r.height));
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (W === this.W && H === this.H && dpr === this.dpr) return;
      this.W = W; this.H = H; this.dpr = dpr;
      this.cv.width = Math.round(W * dpr); this.cv.height = Math.round(H * dpr);
      if (st.course) this.rebuild(); else this.draw();
    },
    fromX: function (clientX) {
      var r = this.cv.getBoundingClientRect();
      var g = chartGeom(this.W, this.H);
      var frac = clamp((clientX - r.left - g.x0) / g.w, 0, 1);
      setScrub(frac);
    },
    geom: function (W, H) { return chartGeom(W, H); },
    rebuild: function () {
      var c = st.course;
      if (!c || !this.W) return;
      var b = document.createElement('canvas');
      b.width = Math.round(this.W * this.dpr); b.height = Math.round(this.H * this.dpr);
      var bx = b.getContext('2d');
      bx.scale(this.dpr, this.dpr);
      this.paintStatic(bx, this.W, this.H, chartGeom(this.W, this.H));
      this.base = b;
      this.draw();
    },
    paintStatic: function (ctx, W, H, g) {
      var c = st.course;
      if (!c) return;
      var i, n = c.n;
      // 수평 그리드
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      for (i = 1; i <= 3; i++) {
        var gy = Math.round(g.y0 + g.h * i / 4) + 0.5;
        ctx.beginPath(); ctx.moveTo(g.x0, gy); ctx.lineTo(g.x1, gy); ctx.stroke();
      }
      // km 눈금
      var totalKm = c.total / 1000;
      var steps = [0.5, 1, 2, 5, 10, 20, 25, 50, 100, 200];
      var step = steps[steps.length - 1];
      for (i = 0; i < steps.length; i++) { if (totalKm / steps[i] <= 6.5) { step = steps[i]; break; } }
      ctx.font = '500 10px ' + FONT;
      ctx.fillStyle = 'rgba(222,232,244,0.46)';
      ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      for (var k = step; k < totalKm - step * 0.3; k += step) {
        var x = Math.round(g.x0 + (k / totalKm) * g.w) + 0.5;
        ctx.strokeStyle = 'rgba(255,255,255,0.075)';
        ctx.beginPath(); ctx.moveTo(x, g.y0); ctx.lineTo(x, g.y1); ctx.stroke();
        ctx.fillText((step < 1 ? fmt1(k) : Math.round(k)) + '', x, g.y1 + 5);
      }
      ctx.textAlign = 'right';
      ctx.fillText(fmt1(totalKm) + ' km', g.x1, g.y1 + 5);
      // 고도 라벨
      ctx.textAlign = 'right'; ctx.textBaseline = 'top';
      ctx.fillStyle = 'rgba(255,255,255,0.38)';
      ctx.font = '600 10px ' + FONT;
      ctx.fillText('최고 ' + fmtInt(g.emaxRaw) + ' m', g.x1 - 2, g.y0 + 1);

      // 곡선
      var stepI = Math.max(1, Math.ceil(n / 2600));
      var area = new Path2D(), line = new Path2D();
      var started = false;
      for (i = 0; i < n; i += stepI) {
        var px = g.x0 + (c.dist[i] / c.total) * g.w;
        var py = g.y1 - (c.eleS[i] - g.ymin) / (g.ymax - g.ymin) * g.h;
        if (!started) { area.moveTo(px, py); line.moveTo(px, py); started = true; }
        else { area.lineTo(px, py); line.lineTo(px, py); }
      }
      var lx = g.x0 + g.w, ly = g.y1 - (c.eleS[n - 1] - g.ymin) / (g.ymax - g.ymin) * g.h;
      area.lineTo(lx, ly); line.lineTo(lx, ly);
      area.lineTo(g.x1, g.y1); area.lineTo(g.x0, g.y1); area.closePath();
      var grad = ctx.createLinearGradient(0, g.y0, 0, g.y1);
      grad.addColorStop(0, 'rgba(255,176,64,0.95)');
      grad.addColorStop(0.55, 'rgba(255,140,26,0.72)');
      grad.addColorStop(1, 'rgba(255,110,0,0.22)');
      ctx.fillStyle = grad; ctx.fill(area);
      ctx.strokeStyle = 'rgba(255,241,212,0.92)'; ctx.lineWidth = 1.6; ctx.lineJoin = 'round';
      ctx.stroke(line);

      // 웨이포인트 표시
      c.wps.forEach(function (wp) {
        var f = clamp(wp.km / totalKm, 0, 1);
        var x = g.x0 + f * g.w;
        var e = wp.el || c.eleS[idxAtDist(c.dist, f * c.total)];
        var y = g.y1 - (e - g.ymin) / (g.ymax - g.ymin) * g.h;
        if (wp.k === 'peak') {
          ctx.fillStyle = 'rgba(255,255,255,0.82)';
          ctx.beginPath(); ctx.arc(x, y, 2.1, 0, 6.3); ctx.fill();
        } else {
          ctx.fillStyle = '#ffffff'; ctx.strokeStyle = 'rgba(10,14,20,0.85)'; ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.arc(x, y, 2.8, 0, 6.3); ctx.fill(); ctx.stroke();
          if (g.w > 540 || wp.k === 'start' || wp.k === 'finish') {
            var lab = wp.c || (wp.k === 'start' ? 'START' : wp.k === 'finish' ? 'FINISH' : '');
            if (lab) {
              ctx.font = '700 9px ' + FONT;
              ctx.fillStyle = 'rgba(255,226,180,0.9)';
              ctx.textBaseline = 'bottom';
              var ty = y - 6 < g.y0 + 10 ? y + 15 : y - 6;
              if (wp.k === 'start' || wp.k === 'finish') {
                // 양 끝 라벨은 가장자리에서 잘리지 않게 안쪽 정렬
                ctx.textAlign = wp.k === 'start' ? 'left' : 'right';
                ctx.fillText(lab, wp.k === 'start' ? g.x0 : g.x1, ty);
              } else {
                ctx.textAlign = 'center';
                ctx.fillText(lab, x, ty);
              }
            }
          }
        }
      });
    },
    paintDynamic: function (ctx, W, H, g) {
      var c = st.course;
      if (!c) return;
      var totalKm = c.total / 1000;
      var a = clamp(st.clipStartKm / totalKm, 0, 1), b = clamp(st.clipEndKm / totalKm, 0, 1);
      var xa = g.x0 + a * g.w, xb = g.x0 + b * g.w;
      var clipSel = (b - a) > 0.0008;
      if (clipSel && (a > 0.001 || b < 0.999)) {
        ctx.fillStyle = 'rgba(6,9,14,0.58)';
        if (xa > g.x0) ctx.fillRect(0, 0, xa, H);
        if (xb < W) ctx.fillRect(xb, 0, W - xb, H);
        // 선택 구간 곡선 강조
        var i0 = st.clipI0, i1 = st.clipI1, stepI = Math.max(1, Math.ceil((i1 - i0 + 1) / 1600));
        ctx.beginPath();
        var started = false;
        for (var i = i0; i <= i1; i += stepI) {
          var px = g.x0 + (c.dist[i] / c.total) * g.w;
          var py = g.y1 - (c.eleS[i] - g.ymin) / (g.ymax - g.ymin) * g.h;
          if (!started) { ctx.moveTo(px, py); started = true; } else ctx.lineTo(px, py);
        }
        ctx.strokeStyle = '#ffb648'; ctx.lineWidth = 2.4; ctx.lineJoin = 'round';
        ctx.stroke();
        // 핸들
        [xa, xb].forEach(function (hx) {
          roundRect(ctx, hx - 4, g.y0 - 6, 8, 15, 3);
          ctx.fillStyle = '#ffb648'; ctx.fill();
          ctx.strokeStyle = 'rgba(20,14,6,0.8)'; ctx.lineWidth = 1; ctx.stroke();
        });
      }
      // 커서
      var cx = g.x0 + clamp(st.p, 0, 1) * g.w;
      var ci = idxAtDist(c.dist, clamp(st.p, 0, 1) * c.total);
      var cy = g.y1 - (c.eleS[ci] - g.ymin) / (g.ymax - g.ymin) * g.h;
      ctx.beginPath(); ctx.moveTo(cx, g.y0 - 6); ctx.lineTo(cx, g.y1 + 2);
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.3; ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, 5.2, 0, 6.3);
      ctx.fillStyle = '#ffffff'; ctx.fill();
      ctx.strokeStyle = '#ff8a00'; ctx.lineWidth = 2.2; ctx.stroke();
    },
    draw: function () {
      if (!this.ctx || !this.W) return;
      var ctx = this.ctx;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.clearRect(0, 0, this.W, this.H);
      if (this.base) ctx.drawImage(this.base, 0, 0, this.W, this.H);
      if (!st.course) return;
      this.paintDynamic(ctx, this.W, this.H, chartGeom(this.W, this.H));
    }
  };

  function chartGeom(W, H) {
    var L = 16, R = 16, T = 12, B = 21;
    var g = { x0: L, x1: W - R, y0: T, y1: H - B, w: Math.max(10, W - L - R), h: Math.max(10, H - T - B) };
    var c = st.course;
    if (c) {
      var mn = Infinity, mx = -Infinity;
      for (var i = 0; i < c.n; i++) { var e = c.eleS[i]; if (e < mn) mn = e; if (e > mx) mx = e; }
      var pad = Math.max(18, (mx - mn) * 0.1);
      g.emaxRaw = mx; g.eminRaw = mn;
      g.ymin = mn - pad; g.ymax = mx + pad;
    } else { g.ymin = 0; g.ymax = 100; }
    return g;
  }

  /* ============================================================
   *  7. 스크럽 · HUD · 마커
   * ============================================================ */
  var markerSrc = null;
  function updateMarker(s) {
    if (!mapReady) return;
    safeSetData('marker', { type: 'Feature', geometry: { type: 'Point', coordinates: [s.lon, s.lat] }, properties: {} });
  }

  function updateHud(s) {
    var c = st.course;
    $('hDist').textContent = fmt1(s.dist / 1000);
    $('hEle').textContent = fmtInt(s.ele);
    var approx = c.est ? '≈' : '';
    $('hTime').textContent = approx + fmtElapsed(s.time);
    var sub = c.est ? '경사 기반 추정' : fmtClock(c.startIso, s.time);
    $('hClock').textContent = sub;
    var g = s.grade;
    var gEl = $('hGrade');
    gEl.textContent = (g >= 0 ? '+' : '') + g.toFixed(1);
    gEl.className = g > 1.5 ? 'up' : (g < -1.5 ? 'down' : 'flat');
    $('hPace').textContent = (c.est && s.speed > 0.35 ? '≈' : '') + fmtPace(s.speed);
    $('hSpeed').textContent = s.speed > 0.05 ? s.speed.toFixed(1) + ' km/h' : '';
  }

  function updateProfileDyn(s) {
    var c = st.course;
    if (!c) return;
    var txt = '현재 ' + fmt1(s.dist / 1000) + ' km · ' + fmtInt(s.ele) + ' m · ' + (c.est ? '≈' : '') + fmtElapsed(s.time);
    $('profileDyn').textContent = txt;
  }

  var followTarget = null, followRaf = 0;
  function requestFollow(ll) {
    if (!st.follow || play.active) return;
    followTarget = ll;
    if (!followRaf) followRaf = requestAnimationFrame(followStep);
  }
  function followStep() {
    followRaf = 0;
    if (!followTarget || !st.follow || play.active) { followTarget = null; return; }
    var c = map.getCenter();
    var dx = followTarget[0] - c.lng, dy = followTarget[1] - c.lat;
    map.jumpTo({ center: [c.lng + dx * 0.2, c.lat + dy * 0.2] });
    if (Math.abs(dx) + Math.abs(dy) > 0.00008) followRaf = requestAnimationFrame(followStep);
    else followTarget = null;
  }

  function setScrub(frac, fromPlay) {
    if (!st.course) return;
    st.p = clamp(frac, 0, 1);
    var s = sampleAt(st.course, st.p);
    updateMarker(s);
    if (!play.active && st.hideUnreached) updateReachedGeometry();
    updateHud(s);
    updateProfileDyn(s);
    PF.draw();
    syncPlayBar();
    if (!fromPlay && !play.active) requestFollow([s.lon, s.lat]);
  }

  /* ============================================================
   *  8. 코스 선택 / 적용
   * ============================================================ */
  function courseSelectBuild() {
    var sel = $('courseSelect');
    var html = '';
    var builtin = allCourses.filter(function (c) { return !c.uploaded; });
    var ups = allCourses.filter(function (c) { return c.uploaded; });
    html += '<optgroup label="내장 코스">';
    builtin.forEach(function (c) { html += '<option value="' + esc(c.id) + '">' + esc(c.name) + ' · ' + fmt1(c.km) + ' km</option>'; });
    html += '</optgroup>';
    if (ups.length) {
      html += '<optgroup label="업로드한 파일">';
      ups.forEach(function (c) { html += '<option value="' + esc(c.id) + '">' + esc(c.name) + ' · ' + fmt1(c.km) + ' km</option>'; });
      html += '</optgroup>';
    }
    sel.innerHTML = html;
    if (st.course) sel.value = st.course.id;
  }

  function selectCourse(id, opts) {
    opts = opts || {};
    var c = allCourses.filter(function (x) { return x.id === id; })[0];
    if (!c) return;
    stopPlayback(true, true);
    st.course = c;
    st.p = 0;
    var totalKm = c.total / 1000;
    st.clipStartKm = 0; st.clipEndKm = totalKm; st.clipI0 = 0; st.clipI1 = c.n - 1;
    $('courseSelect').value = c.id;
    // v1.3: 이 코스에 저장된 카메라 키프레임 불러오기
    kfLoad(c.id);

    // 통계
    var stats = '<b>' + fmt1(c.km) + ' km</b><span class="dot">·</span>상승 <b>+' + fmtInt(c.gain) + ' m</b>' +
      '<span class="dot">·</span>시간 <b>' + (c.est ? '≈' : '') + fmtElapsed(c.du) + '</b>' +
      (c.date ? '<span class="dot">·</span>' + esc(c.date) : '') +
      (c.src ? '<span class="dot">·</span>' + esc(c.src) : '');
    $('courseStats').innerHTML = stats;

    // 지도 반영
    $('recStatus').hidden = true;
    $('velNote').textContent = c.est
      ? '경사 기반 추정 페이스 (이 코스는 시간 기록 없음) · 빠를수록 초록, 느릴수록 보라·파랑'
      : '실측 시간 기준 페이스 · 빠를수록 초록, 느릴수록 보라·파랑';
    if (mapReady) {
      try { applyCourseToMap(c); }
      catch (e) { st.pendingApply = true; mapErrors.push('applyCourse: ' + e.message); }
    }

    buildClipControls();
    updateClipUI();
    updateClipGeometry();
    PF.rebuild();
    setScrub(0, true);
    renderKfUI();

    if (opts.fit !== false) fitCourse(opts.dur || 0);
  }

  function applyCourseToMap(c) {
    if (!mapReady || !c) return;
    safeSetData('all', buildRuns(c, 0, c.n - 1));
    safeSetData('sel', buildRuns(c, st.clipI0, st.clipI1));
    safeSetData('play', EMPTY_FC);
    applyWaypoints();
  }

  function fitCourse(dur) {
    var c = st.course;
    if (!mapReady || !c) return;
    var narrow = window.innerWidth <= 980;
    var pitch = st.view3d ? PITCH_3D : 0;
    var pad;
    if (narrow) pad = { top: 84, bottom: 200, left: 22, right: 22 };
    else pad = { top: 96, bottom: 240, left: 60, right: 60 };
    try {
      if (!map.style || st.glLost) return;
      // 3D 기울기(pitch)로 세로가 눌리는 만큼 살짝 당겨 코스가 크게 보이도록
      var cam = map.cameraForBounds([[c.bounds[0], c.bounds[1]], [c.bounds[2], c.bounds[3]]], { padding: pad, bearing: -16 });
      if (cam && isFinite(cam.zoom)) {
        var target = { center: cam.center, zoom: Math.min(15.2, cam.zoom + (pitch ? 0.5 : 0.1)), pitch: pitch, bearing: -16, duration: dur || 0 };
        if (dur) map.easeTo(target); else map.jumpTo(target);
      } else {
        map.fitBounds([[c.bounds[0], c.bounds[1]], [c.bounds[2], c.bounds[3]]], { padding: pad, pitch: pitch, bearing: -16, duration: dur || 0, maxZoom: 15.2 });
      }
    } catch (e) { }
  }

  /* ============================================================
   *  9. 구간(Clip) UI · 듀얼 슬라이더
   * ============================================================ */
  function cpList() {
    var c = st.course;
    if (!c) return [];
    return c.wps.filter(function (w) { return w.k === 'start' || w.k === 'finish' || w.k === 'cp'; });
  }
  function cpLabel(wp) {
    var code = wp.k === 'start' ? 'START' : wp.k === 'finish' ? 'FINISH' : (wp.c || 'CP');
    return code + ' ' + (wp.n || '') + ' · ' + fmt1(wp.km) + ' km';
  }
  function cpShort(wp) {
    return wp.k === 'start' ? 'START' : wp.k === 'finish' ? 'FINISH' : (wp.c || wp.n || 'CP');
  }

  function buildClipControls() {
    var list = cpList(), c = st.course;
    var html = '<option value="">— 직접 선택 —</option>';
    list.forEach(function (w, i) { html += '<option value="' + i + '">' + esc(cpLabel(w)) + '</option>'; });
    $('clipStartCp').innerHTML = html;
    $('clipEndCp').innerHTML = html;

    // 프리셋 칩: CP → 다음 CP
    var chips = '';
    if (list.length >= 2) {
      for (var i = 0; i < list.length - 1; i++) {
        var a = list[i], b = list[i + 1];
        if (b.km - a.km < 0.2) continue;
        chips += '<button data-ci="' + i + '" title="' + esc(cpLabel(a) + ' → ' + esc(cpLabel(b))) + '">' +
          esc(cpShort(a)) + '→' + esc(cpShort(b)) + '</button>';
      }
    } else if (c) {
      chips += '<button data-ci="full">전체 구간</button>';
    }
    $('presetChips').innerHTML = chips || '<span class="empty">이 코스에는 CP가 없습니다</span>';
    $('clipStartNum').max = fmt1(c.total / 1000);
    $('clipEndNum').max = fmt1(c.total / 1000);
    $('dualTotal').textContent = fmt1(c.total / 1000) + ' km';
  }

  function updateClipUI() {
    var c = st.course;
    if (!c) return;
    var totalKm = c.total / 1000;
    var a = st.clipStartKm, b = st.clipEndKm;
    $('clipRangeText').textContent = fmt1(a) + ' → ' + fmt1(b) + ' km';
    // 구간 메타
    var sa = sampleAt(c, clamp(a / totalKm, 0, 1)), sb = sampleAt(c, clamp(b / totalKm, 0, 1));
    var segGain = 0;
    for (var i = Math.max(1, st.clipI0); i <= st.clipI1; i++) { var de = c.eleS[i] - c.eleS[i - 1]; if (de > 0) segGain += de; }
    $('clipMeta').textContent = '구간 ' + fmt1(b - a) + ' km · ' + (c.est ? '≈' : '') + fmtElapsed(Math.max(0, sb.time - sa.time)) + ' · 상승 +' + fmtInt(segGain) + ' m';

    // 듀얼 슬라이더
    var pa = clamp(a / totalKm, 0, 1) * 100, pb = clamp(b / totalKm, 0, 1) * 100;
    var tA = $('thumbA'), tB = $('thumbB');
    tA.style.left = pa + '%'; tB.style.left = pb + '%';
    $('dualFill').style.left = pa + '%';
    $('dualFill').style.width = Math.max(0, pb - pa) + '%';
    $('bubA').textContent = fmt1(a) + ' km';
    $('bubB').textContent = fmt1(b) + ' km';
    tA.setAttribute('aria-valuenow', fmt1(a)); tB.setAttribute('aria-valuenow', fmt1(b));
    tA.setAttribute('aria-valuemin', '0'); tA.setAttribute('aria-valuemax', fmt1(b)); tB.setAttribute('aria-valuemin', fmt1(a)); tB.setAttribute('aria-valuemax', fmt1(totalKm));

    // 숫자 입력 (편집 중이 아닐 때만)
    var nA = $('clipStartNum'), nB = $('clipEndNum');
    if (document.activeElement !== nA) nA.value = fmt1(a);
    if (document.activeElement !== nB) nB.value = fmt1(b);

    // CP 셀렉트 동기화
    var list = cpList();
    var ia = -1, ib = -1;
    list.forEach(function (w, k) { if (Math.abs(w.km - a) < 0.07) ia = k; if (Math.abs(w.km - b) < 0.07) ib = k; });
    $('clipStartCp').value = ia >= 0 ? String(ia) : '';
    $('clipEndCp').value = ib >= 0 ? String(ib) : '';

    // 프리셋 칩 active
    Array.prototype.forEach.call($('presetChips').children, function (el) {
      var ci = el.getAttribute('data-ci');
      var on = false;
      if (ci === 'full') on = a < 0.06 && Math.abs(b - totalKm) < 0.06;
      else if (ci != null) {
        var w1 = list[+ci], w2 = list[+ci + 1];
        if (w1 && w2) on = Math.abs(w1.km - a) < 0.07 && Math.abs(w2.km - b) < 0.07;
      }
      el.classList.toggle('on', on);
    });

    syncPlayBar();
  }

  function setClip(s, e, o) {
    o = o || {};
    var c = st.course;
    if (!c) return;
    var totalKm = c.total / 1000;
    if (o.which === 'a') s = Math.min(s, e - 0.1);
    else if (o.which === 'b') e = Math.max(e, s + 0.1);
    s = clamp(s, 0, Math.max(0, totalKm - 0.1));
    e = clamp(e, s + 0.1, totalKm);
    if (totalKm >= 0.1) { e = Math.min(e, totalKm); }
    s = Math.round(s * 10) / 10; e = Math.round(e * 10) / 10;
    if (e <= s) e = Math.min(totalKm, Math.round((s + 0.1) * 10) / 10);
    if (s === st.clipStartKm && e === st.clipEndKm && !o.force) { updateClipUI(); return; }
    if (play.active) stopPlayback(true, true);
    st.clipStartKm = s; st.clipEndKm = e;
    st.clipI0 = idxAtDist(c.dist, s * 1000);
    st.clipI1 = idxAtDist(c.dist, e * 1000);
    if (st.clipI1 <= st.clipI0) st.clipI1 = Math.min(c.n - 1, st.clipI0 + 1);
    updateClipUI();
    scheduleClipGeom();
  }

  var clipGeomRaf = 0;
  function scheduleClipGeom() {
    if (clipGeomRaf) return;
    clipGeomRaf = requestAnimationFrame(function () { clipGeomRaf = 0; updateClipGeometry(); });
  }
  function updateClipGeometry() {
    if (!mapReady || !st.course) { PF.draw(); return; }
    var c = st.course;
    safeSetData('sel', buildRuns(c, st.clipI0, st.clipI1));
    refreshLayers();
    if (!play.active && st.hideUnreached) updateReachedGeometry();
    PF.draw();
  }

  /* ---------- 듀얼 슬라이더 드래그 ---------- */
  function initDual() {
    var dual = $('dual'), tA = $('thumbA'), tB = $('thumbB');
    var dragging = null, pid = null;
    function totalKm() { return st.course ? st.course.total / 1000 : 1; }
    function kmAt(clientX) {
      var r = dual.getBoundingClientRect();
      return clamp((clientX - r.left) / Math.max(1, r.width), 0, 1) * totalKm();
    }
    function move(which, clientX) {
      var km = Math.round(kmAt(clientX) * 10) / 10;
      if (which === 'a') setClip(km, st.clipEndKm, { which: 'a' });
      else setClip(st.clipStartKm, km, { which: 'b' });
    }
    function down(which, e) {
      if (!st.course) return;
      e.preventDefault(); e.stopPropagation();
      dragging = which; pid = e.pointerId;
      var th = which === 'a' ? tA : tB;
      th.classList.add('drag'); th.style.zIndex = 6;
      try { th.setPointerCapture(pid); } catch (err) { }
    }
    tA.addEventListener('pointerdown', function (e) { down('a', e); });
    tB.addEventListener('pointerdown', function (e) { down('b', e); });
    [tA, tB].forEach(function (th) {
      th.addEventListener('pointermove', function (e) {
        if (!dragging) return;
        if (e.pointerId !== pid) return;
        move(dragging, e.clientX);
      });
      var up = function (e) {
        if (!dragging) return;
        try { th.releasePointerCapture(pid); } catch (err) { }
        th.classList.remove('drag'); th.style.zIndex = '';
        dragging = null; pid = null;
      };
      th.addEventListener('pointerup', up);
      th.addEventListener('pointercancel', up);
    });
    dual.addEventListener('pointerdown', function (e) {
      if (dragging || !st.course) return;
      if (e.target === tA || e.target === tB) return;
      var km = kmAt(e.clientX);
      var which = Math.abs(km - st.clipStartKm) <= Math.abs(km - st.clipEndKm) ? 'a' : 'b';
      move(which, e.clientX);
      down(which, e);
    });
    // 키보드
    [['a', tA], ['b', tB]].forEach(function (pair) {
      pair[1].addEventListener('keydown', function (e) {
        var step = e.shiftKey ? 1 : 0.1;
        if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); if (pair[0] === 'a') setClip(st.clipStartKm - step, st.clipEndKm, { which: 'a' }); else setClip(st.clipStartKm, st.clipEndKm - step, { which: 'b' }); }
        if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); if (pair[0] === 'a') setClip(st.clipStartKm + step, st.clipEndKm, { which: 'a' }); else setClip(st.clipStartKm, st.clipEndKm + step, { which: 'b' }); }
      });
    });
  }

  /* ============================================================
   * 10. 재생 · 녹화
   * ============================================================ */
  function updatePlayButtons() {
    var playing = play.active;
    $('btnPlay').disabled = playing;
    $('btnStop').disabled = !playing || play.rec;
    $('btnRecord').disabled = playing;
    var addBtn = $('btnAddKf'); if (addBtn) addBtn.disabled = playing;
    syncPlayBar();
  }

  /** 도달 구간(클립 시작 ~ 현재 위치) 형상 — 재생 중 진행선, 정지 중 미도달 숨김 미리보기 공용 */
  function updateReachedGeometry() {
    if (!mapReady) return;
    var c = st.course;
    if (!c) return;
    var totalKm = c.total / 1000;
    var fa = clamp(st.clipStartKm / totalKm, 0, 1), fb = clamp(st.clipEndKm / totalKm, 0, 1);
    var p = clamp(st.p, fa, fb);
    if (p <= fa + 1e-9) { safeSetData('play', EMPTY_FC); return; }
    var s = sampleAt(c, p);
    var i0 = st.clipI0;
    var cur = Math.max(i0, Math.min(c.n - 1, s.i));
    var fc = buildRuns(c, i0, cur);
    var tip = [s.lon, s.lat];
    if (fc.features.length) {
      var co = fc.features[fc.features.length - 1].geometry.coordinates;
      var last = co[co.length - 1];
      if (last[0] !== tip[0] || last[1] !== tip[1]) co.push(tip);
    } else {
      fc.features.push({
        type: 'Feature', properties: { g: c.gc[i0], v: c.vc[i0] },
        geometry: { type: 'LineString', coordinates: [[c.lon[i0], c.lat[i0]], tip] }
      });
    }
    safeSetData('play', fc);
  }

  function startPlayback(record) {
    var c = st.course;
    if (!c || play.active) return;
    if (record && (typeof MediaRecorder === 'undefined')) { toast('이 브라우저는 WebM 녹화를 지원하지 않습니다', 'err'); return; }
    var totalKm = c.total / 1000;
    var a = clamp(st.clipStartKm / totalKm, 0, 1), b = clamp(st.clipEndKm / totalKm, 0, 1);
    if (b - a < 0.0005) { toast('구간이 너무 짧습니다. 시작·끝 거리를 조정해 주세요', 'err'); return; }
    if (record && !startRecorder()) return;

    play.active = true; play.rec = !!record;
    play.startFrac = a; play.endFrac = b;
    play.durMs = st.dur * 1000;
    play.t0 = 0; play.lastGeom = 0; play.lastDraw = 0;
    play.fps = REC_FPS;
    play.totalFrames = Math.max(2, Math.round(st.dur * REC_FPS));
    play.frameK = 0; play.pending = false;
    clearTimeout(play.emitTimer); clearTimeout(play.kickTimer);
    play.stats = { emitted: 0, skipped: 0, renders: 0, k: [], t: [], cams: [] };
    st.playing = true;
    refreshLayers();
    updatePlayButtons();
    applyPlayProgress(a, true);
    if (window.innerWidth <= 980) closeClipSheet();
    if (play.rec) {
      // 예열 렌더 2회 → 고정 30fps 타임라인 시작 (MediaRecorder 'start' 이벤트에 의존하지 않음)
      map.on('render', onRecRender);
      beginRecordingTimeline();
    } else {
      play.raf = requestAnimationFrame(playFrame);
    }
  }

  /** 미리보기 재생(녹화 아님): rAF · 실제 시각 기준 */
  function playFrame(now) {
    if (!play.active || play.rec) return;
    if (!play.t0) play.t0 = now;
    var elapsed = now - play.t0;
    var frac;
    if (play.loop) {
      frac = play.startFrac + (play.endFrac - play.startFrac) * ((elapsed % play.durMs) / play.durMs);
    } else {
      frac = play.startFrac + (play.endFrac - play.startFrac) * Math.min(1, elapsed / play.durMs);
    }
    applyPlayProgress(frac, false);
    if (!play.loop && elapsed >= play.durMs) {
      applyPlayProgress(play.endFrac, true);
      stopPlayback(false);
      return;
    }
    play.raf = requestAnimationFrame(playFrame);
  }

  /** 미리보기 재생 프레임 적용 (DOM HUD·프로파일 포함) */
  function applyPlayProgress(frac, force) {
    var c = st.course;
    st.p = frac;
    // v1.3: 키프레임 연출 모드 — 타임라인 진행률에 맞춰 카메라를 보간 이동
    if (kfActive()) {
      var kspan = play.endFrac - play.startFrac;
      var ku = kspan > 1e-9 ? clamp((frac - play.startFrac) / kspan, 0, 1) : 0;
      kfApplyCamera(kfEval(ku));
    }
    var s = sampleAt(c, frac);
    var now = performance.now();
    updateMarker(s);
    updateHud(s);
    updateProfileDyn(s);
    if (force || now - play.lastGeom >= 30) {
      play.lastGeom = now;
      updateReachedGeometry();
      // 펄스 링
      var ph = (now % 1200) / 1200;
      safePaint('mk-pulse', 'circle-radius', 10 + 22 * ph);
      safePaint('mk-pulse', 'circle-stroke-opacity', (1 - ph) * 0.55);
    }
    if (force || now - play.lastDraw >= 33) {
      play.lastDraw = now;
      PF.draw();
      syncPlayBar();
    }
    map.triggerRepaint();
  }

  function stopPlayback(resetToStart, silent) {
    if (!play.active) {
      if (!silent) { st.playing = false; refreshLayers(); updatePlayButtons(); }
      return;
    }
    cancelAnimationFrame(play.raf); play.raf = 0;
    clearTimeout(play.emitTimer); clearTimeout(play.kickTimer);
    play.emitTimer = 0; play.kickTimer = 0;
    if (play.rec) { // 녹화 중 정지 → 지금까지 저장 (방금 프레임 커밋 후 종료)
      holdRecFrame();
      return;
    }
    map.off('render', onRecRender);
    play.active = false; st.playing = false; play.rec = false; play.pending = false;
    safePaint('mk-pulse', 'circle-stroke-opacity', 0);
    safeSetData('play', EMPTY_FC);
    refreshLayers();
    updatePlayButtons();
    if (resetToStart !== false && st.course) {
      var f = clamp(st.clipStartKm / (st.course.total / 1000), 0, 1);
      st.p = f;
      var s = sampleAt(st.course, f);
      updateMarker(s);
      if (st.hideUnreached) updateReachedGeometry();
      updateHud(s); updateProfileDyn(s); PF.draw(); syncPlayBar();
      if (kfActive()) kfApplyCamera(kfEval(0));
      if (!silent && !kfActive()) requestFollow([s.lon, s.lat]);
    } else if (st.hideUnreached) {
      updateReachedGeometry();
    }
  }

  /* ---------- 녹화 (v1.2: 렌더 동기화 · 수동 프레임 · 고정 30fps 타임라인) ---------- */
  var REC_FPS = 30;          // 출력 타임라인 (초당 프레임)
  var REC_LEAD_MS = 18;      // 다음 슬롯보다 이만큼 먼저 렌더 요청 (다음 애니메이션 프레임에 렌더되도록)
  var REC_MAX_SIDE = 1920;   // 녹화 중 캔버스 긴 변 상한 (px)
  var REC_WARMUP = 2;        // 시작 전 예열 렌더 횟수

  function startRecorder() {
    // 1) 녹화 중 해상도 상한 — 렌더·복사·인코딩 부하를 줄여 30fps 유지
    try {
      var cont = map.getContainer();
      var cw = Math.max(1, cont.clientWidth), ch = Math.max(1, cont.clientHeight);
      var baseDpr = window.devicePixelRatio || 1;
      var recDpr = Math.max(0.75, Math.min(baseDpr, REC_MAX_SIDE / Math.max(cw, ch)));
      play.recDpr = recDpr;
      map.setPixelRatio(recDpr);
      map.resize();
    } catch (e) { play.recDpr = 0; }

    var glCanvas = map.getCanvas();
    var ex = document.createElement('canvas');
    // VP9/VP8 4:2:0 인코딩을 위해 짝수 크기로 맞춤
    ex.width = Math.max(2, glCanvas.width - (glCanvas.width % 2));
    ex.height = Math.max(2, glCanvas.height - (glCanvas.height % 2));
    play.exportCanvas = ex;
    play.exportCtx = ex.getContext('2d');
    var mime = '';
    var cands = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'];
    for (var i = 0; i < cands.length; i++) {
      try { if (MediaRecorder.isTypeSupported(cands[i])) { mime = cands[i]; break; } } catch (e) { }
    }
    if (!mime) { restoreMapDpr(); toast('이 브라우저는 WebM 녹화를 지원하지 않습니다', 'err'); return false; }
    try {
      play.stream = ex.captureStream(0); // 수동 모드: requestFrame()으로만 새 프레임 전송 → 중복 프레임 0
      play.track = play.stream.getVideoTracks()[0];
      var bps = Math.round(clamp(ex.width * ex.height * REC_FPS * 0.09, 2500000, 10000000));
      var rec = new MediaRecorder(play.stream, { mimeType: mime, videoBitsPerSecond: bps });
      play.chunks = []; play.mime = mime; play.recorder = rec; play.recStarted = false;
      play.exportSize = [ex.width, ex.height];
      rec.ondataavailable = function (e) { if (e.data && e.data.size) play.chunks.push(e.data); };
      rec.onstart = function () { play.recStarted = true; };
      rec.onerror = function (e) { play.recErr = 'recorder: ' + String((e && e.error) || e); };
      rec.onstop = function () { finalizeRecording(); };
      rec.start();
    } catch (err) {
      restoreMapDpr();
      toast('녹화를 시작하지 못했습니다: ' + (err && err.message ? err.message : err), 'err');
      return false;
    }
    document.body.classList.add('recording');
    var badge = $('recBadge'); badge.hidden = false;
    $('recTime').textContent = '00:00 / ' + fmtSecs(st.dur);
    return true;
  }

  function restoreMapDpr() {
    if (!mapReady) return;
    try { map.setPixelRatio(null); map.resize(); map.triggerRepaint(); } catch (e) { }
    play.recDpr = 0;
  }

  function fmtSecs(s) { s = Math.max(0, Math.round(s)); return (s < 10 ? '0' : '') + s; }

  function updateRecBadge(elapsed) {
    var e = Math.min(elapsed, play.durMs) / 1000;
    $('recTime').textContent = '00:' + fmtSecs(e) + ' / 00:' + fmtSecs(st.dur);
  }

  /* 타임라인: 프레임 인덱스 k → 진행률, 30fps 슬롯 시각에 맞춰 지도 'render' 완료 뒤 합성·전송 */
  function beginRecordingTimeline() {
    if (!play.active || !play.rec) return;
    // 정적 오버레이 캐시 (스크림·고도차트·코스명) — 매 프레임 재드로잉 제거
    play.overlayBase = null;
    if (st.includeHud) { try { buildOverlayBase(); } catch (e) { play.overlayBase = null; } }
    play.t0 = 0; play.frameK = 0; play.pending = false; play.warm = REC_WARMUP;
    applyProgressForFrame(0);
    warmupStep();
  }

  function warmupStep() {
    if (!play.active || !play.rec) return;
    if (play.warm <= 0) {
      play.t0 = performance.now();
      play.frameK = 0;
      var due = 0;
      if (mapReady && map.areTilesLoaded && !map.areTilesLoaded()) {
        // 해상도 변경 뒤 타일 로딩이 끝나기를 잠깐 기다림 (최대 1.2초)
        var fired = false;
        var go = function () { if (fired) return; fired = true; play.t0 = performance.now(); kickRecFrame(); };
        map.once('idle', go);
        setTimeout(go, 1200);
      } else {
        kickRecFrame();
      }
      return;
    }
    play.warm--;
    map.once('render', function () {
      if (!play.active || !play.rec) return;
      try { drawRecComposite(); } catch (e) { }
      warmupStep();
    });
    map.triggerRepaint();
  }

  function applyProgressForFrame(k) {
    var c = st.course; if (!c) return;
    var f = play.totalFrames > 1 ? k / (play.totalFrames - 1) : 1;
    var frac = play.startFrac + (play.endFrac - play.startFrac) * f;
    st.p = frac;
    // v1.3: 녹화 프레임 타임라인 진행률 f(=구간 진행률)에 맞춰 카메라를 보간 이동
    if (kfActive()) kfApplyCamera(kfEval(f));
    var s = sampleAt(c, frac);
    updateReachedGeometry();
    safeSetData('marker', { type: 'Feature', geometry: { type: 'Point', coordinates: [s.lon, s.lat] }, properties: {} });
    var ph = ((k / play.fps) % 1.2) / 1.2;
    safePaint('mk-pulse', 'circle-radius', 10 + 22 * ph);
    safePaint('mk-pulse', 'circle-stroke-opacity', (1 - ph) * 0.55);
  }

  function kickRecFrame() {
    if (!play.active || !play.rec || play.pending) return;
    var now = performance.now();
    var T = 1000 / play.fps;
    var due = play.t0 + play.frameK * T;
    if (now > due + T) {
      // 렌더가 밀려 뒤처지면 프레임 인덱스를 현재 시각으로 재동기화(중복 대신 건너뛰기 → 실시간 속도 유지)
      var nk = Math.round((now - play.t0) / T);
      if (nk > play.frameK) {
        if (nk > play.totalFrames - 1) nk = play.totalFrames - 1;
        play.stats.skipped += nk - play.frameK;
        play.frameK = nk;
      }
    }
    applyProgressForFrame(play.frameK);
    play.pending = true;
    map.triggerRepaint();
  }

  function onRecRender() {
    if (!play.active || !play.rec || !play.pending) return;
    play.pending = false;
    play.stats.renders++;
    if (play.hold) {
      // 종료 직전 hold: 마지막 프레임과 같은 내용을 렌더 경로로 한 번 더 방출 → 커밋 보장
      play.hold = false;
      drawRecComposite();
      try { if (play.track && play.track.requestFrame) play.track.requestFrame(); } catch (e) { }
      play.stats.holds = (play.stats.holds || 0) + 1;
      // 마지막 hold 프레임이 캡처·인코더로 전달될 여유를 두고 종료 (느린 기기·소프트웨어 렌더에서 꼬리 프레임 유실 방지)
      clearTimeout(play.kickTimer);
      play.kickTimer = setTimeout(function () { if (play.active && play.rec) endRecording(); }, endHoldDelay());
      return;
    }
    var k = play.frameK;
    // 지도 'render' 직후 같은 태스크에서 합성 → 방금 그려진 GL 프레임을 그대로 복사
    drawRecComposite();
    var now = performance.now();
    var slot = play.t0 + k * (1000 / play.fps);
    if (now < slot - 1) {
      clearTimeout(play.emitTimer);
      play.emitTimer = setTimeout(function () { emitRecFrame(k); }, Math.ceil(slot - now));
    } else {
      emitRecFrame(k);
    }
    updateRecBadge(Math.min(play.durMs, (k * 1000) / play.fps));
  }

  /** 종료 전 hold 대기: 이 녹화의 실제 프레임 간격에 비례 (빠른 기기 ~0.4s · 느린 소프트웨어 렌더 ~2.6s) */
  function endHoldDelay() {
    var stt = play.stats;
    var gap = 33;
    if (stt && stt.t && stt.t.length > 1) gap = (stt.t[stt.t.length - 1] - stt.t[0]) / (stt.t.length - 1);
    return Math.round(clamp(gap * 3.5, 380, 2600));
  }

  /** 마지막 프레임을 같은 내용으로 한 번 더 렌더·방출 (종료 전 커밋 보장용) */
  function holdRecFrame() {
    if (!play.active || !play.rec || play.hold) return;
    play.hold = true;
    play.pending = true;
    map.triggerRepaint();
  }

  function emitRecFrame(k) {
    if (!play.active || !play.rec) return;
    if (play.track && play.track.requestFrame) {
      try { play.track.requestFrame(); }
      catch (e) { play.recErr = 'requestFrame: ' + (e && e.message ? e.message : e); }
    }
    play.stats.emitted++;
    if (play.stats.k.length < 4000) { play.stats.k.push(k); play.stats.t.push(Math.round(performance.now() - play.t0)); }
    if (kfActive() && play.stats.cams && play.stats.cams.length < 4000) {
      // v1.3 검수용: 방출 프레임 시점의 실제 지도 카메라 기록
      var cm = map.getCenter();
      play.stats.cams.push({ k: k, lng: r6(cm.lng), lat: r6(cm.lat), z: r2(map.getZoom()), p: r2(map.getPitch()), b: r2(normBearing(map.getBearing())) });
    }
    var T = 1000 / play.fps;
    if (k >= play.totalFrames - 1) {
      // 마지막 프레임은 hold 렌더로 한 번 더 자연 방출(같은 내용) → 그 뒤 종료: 마지막 프레임 커밋 보장
      clearTimeout(play.kickTimer);
      play.kickTimer = setTimeout(holdRecFrame, Math.round(T));
      return;
    }
    play.frameK = k + 1;
    var nextSlot = play.t0 + (k + 1) * T;
    var delay = Math.max(0, nextSlot - performance.now() - REC_LEAD_MS);
    clearTimeout(play.kickTimer);
    play.kickTimer = setTimeout(kickRecFrame, delay);
  }

  function endRecording() {
    cancelAnimationFrame(play.raf); play.raf = 0;
    clearTimeout(play.emitTimer); clearTimeout(play.kickTimer);
    play.emitTimer = 0; play.kickTimer = 0;
    play.pending = false;
    clearTimeout(play.stopFallback);
    var rec = play.recorder;
    if (!rec) { finishRecordingFallback(); return; }
    if (rec.state !== 'inactive') {
      setTimeout(function () { try { rec.stop(); } catch (e) { } }, 120);
    } else {
      finalizeRecording();
    }
  }

  function cleanupAfterRecord() {
    map.off('render', onRecRender);
    document.body.classList.remove('recording');
    $('recBadge').hidden = true;
    play.recorder = null; play.stream = null; play.track = null;
    play.active = false; play.rec = false; st.playing = false; play.pending = false;
    play.overlayBase = null; play.exportCanvas = null; play.exportCtx = null;
    play.hold = false; play.stopRequested = false;
    clearTimeout(play.emitTimer); clearTimeout(play.kickTimer); clearTimeout(play.stopFallback);
    restoreMapDpr();
    safePaint('mk-pulse', 'circle-stroke-opacity', 0);
    safeSetData('play', EMPTY_FC);
    refreshLayers(); updatePlayButtons();
    if (st.course) {
      var f = clamp(st.clipStartKm / (st.course.total / 1000), 0, 1);
      st.p = f;
      var s = sampleAt(st.course, f);
      updateMarker(s);
      if (st.hideUnreached) updateReachedGeometry();
      updateHud(s); updateProfileDyn(s);
      if (kfActive()) kfApplyCamera(kfEval(0));
    }
    PF.draw(); syncPlayBar();
  }

  function finishRecordingFallback() {
    cleanupAfterRecord();
  }

  function finalizeRecording() {
    var blob = new Blob(play.chunks, { type: (play.mime || 'video/webm').split(';')[0] });
    var stats = play.stats || null;
    var recInfo = { width: play.exportSize ? play.exportSize[0] : 0, height: play.exportSize ? play.exportSize[1] : 0, fps: play.fps, frames: play.totalFrames, stats: stats, mime: play.mime, err: play.recErr || null, trackState: play.track ? play.track.readyState : null, chunks: play.chunks.length, blobBytes: blob.size };
    play.chunks = [];
    cleanupAfterRecord();
    var c = st.course;
    if (!blob.size) { toast('녹화 파일이 비어 있습니다 (브라우저 녹화 미지원 가능)', 'err'); return; }
    var url = URL.createObjectURL(blob);
    var name = clipFileName();
    var a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    var stEl = $('recStatus');
    stEl.hidden = false;
    stEl.innerHTML = '저장 완료 · <a href="' + url + '" download="' + esc(name) + '">' + esc(name) + '</a> (' + (blob.size / 1048576).toFixed(1) + ' MB)';
    toast('영상 저장 완료 · ' + name);
    window.__lastRecording = { name: name, size: blob.size, url: url, info: recInfo };
  }

  function clipFileName() {
    var c = st.course;
    var id = (c ? c.id : 'course').replace(/[^a-zA-Z0-9_-]+/g, '-').slice(0, 28);
    var ext = /mp4/.test(play.mime || '') ? 'mp4' : 'webm';
    return 'heman-explore-' + id + '-' + fmt1(st.clipStartKm) + '-' + fmt1(st.clipEndKm) + 'km-' + st.dur + 's.' + ext;
  }

  /* ---------- 녹화 합성 (v1.2: 정적 오버레이 1회 캐시 + 동적 부분만 매 프레임) ---------- */
  function overlayScale() {
    var ex = play.exportCanvas;
    var W = ex.width, H = ex.height;
    var mw = map.getContainer().clientWidth || W;
    var scale = W / mw;
    return { W: W, H: H, scale: scale, Wc: W / scale, Hc: H / scale };
  }

  function buildOverlayBase() {
    var s = overlayScale();
    var cv = document.createElement('canvas');
    cv.width = s.W; cv.height = s.H;
    var x = cv.getContext('2d');
    x.setTransform(s.scale, 0, 0, s.scale, 0, 0);
    drawOverlayStatic(x, s.Wc, s.Hc);
    play.overlayBase = cv;
  }

  function drawRecComposite() {
    var ex = play.exportCanvas, ctx = play.exportCtx;
    if (!ex || !ctx) return;
    var W = ex.width, H = ex.height;
    var gl = map.getCanvas();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.drawImage(gl, 0, 0, W, H);
    if (!st.includeHud) return;
    var s = overlayScale();
    if (play.overlayBase) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(play.overlayBase, 0, 0);
    }
    ctx.setTransform(s.scale, 0, 0, s.scale, 0, 0);
    drawOverlayDynamic(ctx, s.Wc, s.Hc);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  function drawExportComposite() {
    // 호환용 (단발 합성): 정적+동적 전부 그리기
    var ex = play.exportCanvas, ctx = play.exportCtx;
    if (!ex || !ctx) return;
    var W = ex.width, H = ex.height;
    var gl = map.getCanvas();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.drawImage(gl, 0, 0, W, H);
    if (!st.includeHud) return;
    var s = overlayScale();
    ctx.setTransform(s.scale, 0, 0, s.scale, 0, 0);
    drawOverlayStatic(ctx, s.Wc, s.Hc);
    drawOverlayDynamic(ctx, s.Wc, s.Hc);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  function profileH() {
    var v = getComputedStyle(document.documentElement).getPropertyValue('--profile-h');
    var n = parseFloat(v);
    return isFinite(n) ? n : 152;
  }

  function drawOverlay(ctx, Wc, Hc) { drawOverlayStatic(ctx, Wc, Hc); drawOverlayDynamic(ctx, Wc, Hc); }

  /** 정적: 하단 스크림 · 고도 프로파일(기본 곡선·눈금·웨이포인트) · 코스명 */
  function drawOverlayStatic(ctx, Wc, Hc) {
    var c = st.course; if (!c) return;
    var ph = profileH();
    var g = ctx.createLinearGradient(0, Hc - 230, 0, Hc);
    g.addColorStop(0, 'rgba(5,8,13,0)');
    g.addColorStop(0.45, 'rgba(5,8,13,0.5)');
    g.addColorStop(1, 'rgba(5,8,13,0.88)');
    ctx.fillStyle = g; ctx.fillRect(0, Hc - 230, Wc, 230);
    var chartH = ph - 4;
    var gy = Hc - chartH;
    ctx.save();
    ctx.translate(0, gy);
    var pg = chartGeom(Wc, chartH);
    PF.paintStatic(ctx, Wc, chartH, pg);
    ctx.restore();
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.7)'; ctx.shadowBlur = 8;
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.font = '800 22px ' + FONT; ctx.fillStyle = '#ffffff';
    ctx.fillText(c.name, 20, 18);
    ctx.restore();
  }

  /** 동적: 프로파일 커서·선택 구간 · HUD 카드 · 구간 설명 */
  function drawOverlayDynamic(ctx, Wc, Hc) {
    var c = st.course; if (!c) return;
    var ph = profileH();
    var chartH = ph - 4;
    var gy = Hc - chartH;
    ctx.save();
    ctx.translate(0, gy);
    var pg = chartGeom(Wc, chartH);
    PF.paintDynamic(ctx, Wc, chartH, pg);
    ctx.restore();

    // HUD 카드
    var s = sampleAt(c, st.p);
    var items = [
      ['거리', fmt1(s.dist / 1000) + ' km'],
      ['고도', fmtInt(s.ele) + ' m'],
      ['시간', (c.est ? '≈' : '') + fmtElapsed(s.time)],
      ['경사도', (s.grade >= 0 ? '+' : '') + s.grade.toFixed(1) + ' %'],
      ['페이스', (c.est && s.speed > 0.35 ? '≈' : '') + fmtPace(s.speed)]
    ];
    var padX = 14, itemW = 104, cardW = padX * 2 + itemW * items.length, cardH = 58;
    var cx = 16, cy = Hc - ph - 12 - cardH;
    roundRect(ctx, cx, cy, cardW, cardH, 12);
    ctx.fillStyle = 'rgba(13,17,24,0.78)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 1; ctx.stroke();
    for (var i = 0; i < items.length; i++) {
      var ix = cx + padX + i * itemW;
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      ctx.font = '700 9.5px ' + FONT; ctx.fillStyle = 'rgba(226,233,242,0.5)';
      ctx.fillText(items[i][0], ix, cy + 19);
      ctx.font = '700 17px ' + FONT; ctx.fillStyle = '#ffffff';
      ctx.fillText(items[i][1], ix, cy + 42);
      if (i > 0) { ctx.strokeStyle = 'rgba(255,255,255,0.1)'; ctx.beginPath(); ctx.moveTo(ix - 12, cy + 10); ctx.lineTo(ix - 12, cy + cardH - 10); ctx.stroke(); }
    }

    // 구간 설명 (동적)
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.7)'; ctx.shadowBlur = 8;
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.font = '600 12.5px ' + FONT; ctx.fillStyle = 'rgba(255,236,205,0.92)';
    var totalKm = c.total / 1000;
    var sa = sampleAt(c, clamp(st.clipStartKm / totalKm, 0, 1)), sb = sampleAt(c, clamp(st.clipEndKm / totalKm, 0, 1));
    var line2 = fmt1(st.clipStartKm) + ' → ' + fmt1(st.clipEndKm) + ' km · ' + fmtElapsed(sb.time - sa.time) + ' · ' + fmt1(st.p * totalKm - st.clipStartKm) + ' km 지점';
    ctx.fillText(line2, 21, 46);
    ctx.restore();
  }

  /* ============================================================
   * 10b. 상시 재생 바 · 구간 설정 시트 · 바깥 탭 자동 닫기
   * ============================================================ */
  function sheetIsOpen() {
    var cp = $('clipPanel');
    if (window.innerWidth <= 980) return cp.classList.contains('open');
    return !cp.classList.contains('collapsed');
  }
  function openClipSheet() {
    var cp = $('clipPanel');
    if (window.innerWidth <= 980) {
      cp.classList.add('open');
      $('clipToggle').setAttribute('aria-expanded', 'true');
      collapseLayers();
    } else {
      cp.classList.remove('collapsed');
      $('clipToggle').setAttribute('aria-expanded', 'true');
    }
    syncPlayBar();
  }
  function closeClipSheet() {
    var cp = $('clipPanel');
    if (window.innerWidth <= 980) {
      cp.classList.remove('open');
      cp.style.transform = '';
      $('clipToggle').setAttribute('aria-expanded', 'false');
    } else {
      cp.classList.add('collapsed');
      $('clipToggle').setAttribute('aria-expanded', 'false');
    }
    syncPlayBar();
  }
  function toggleClipSheet() {
    if (sheetIsOpen()) closeClipSheet(); else openClipSheet();
  }
  function collapseLayers() {
    $('layersPanel').classList.add('collapsed');
    $('layersToggle').setAttribute('aria-expanded', 'false');
  }

  function syncPlayBar() {
    var btn = $('pbPlay');
    if (!btn) return;
    var c = st.course;
    if (!c) { btn.disabled = true; return; }
    btn.disabled = false;
    var totalKm = c.total / 1000;
    var a = st.clipStartKm, b = st.clipEndKm;
    $('pbStart').textContent = fmt1(a);
    $('pbEnd').textContent = fmt1(b);
    $('pbNow').textContent = '현재 ' + fmt1(st.p * totalKm) + ' km';
    var fa = clamp(a / totalKm, 0, 1), fb = clamp(b / totalKm, 0, 1);
    var prog = fb > fa ? clamp((st.p - fa) / (fb - fa), 0, 1) : 0;
    $('pbFill').style.width = (prog * 100).toFixed(2) + '%';
    $('pbThumb').style.left = (prog * 100).toFixed(2) + '%';
    btn.classList.toggle('playing', play.active);
    btn.setAttribute('aria-label', play.active ? '정지' : '구간 재생');
    $('pbClipBtn').classList.toggle('on', sheetIsOpen());
    var track = $('pbTrack');
    track.setAttribute('aria-valuemin', fmt1(a));
    track.setAttribute('aria-valuemax', fmt1(b));
    track.setAttribute('aria-valuenow', fmt1(clamp(st.p * totalKm, a, b)));
  }

  function initPlayBar() {
    var track = $('pbTrack');
    var dragging = false;
    function scrubTo(clientX) {
      var c = st.course;
      if (!c) return;
      var r = track.getBoundingClientRect();
      var f = clamp((clientX - r.left) / Math.max(1, r.width), 0, 1);
      var totalKm = c.total / 1000;
      var fa = clamp(st.clipStartKm / totalKm, 0, 1), fb = clamp(st.clipEndKm / totalKm, 0, 1);
      if (play.active) stopPlayback(false);
      setScrub(fa + (fb - fa) * f);
    }
    track.addEventListener('pointerdown', function (e) {
      if (!st.course) return;
      e.preventDefault();
      dragging = true;
      track.classList.add('drag');
      try { track.setPointerCapture(e.pointerId); } catch (err) { }
      scrubTo(e.clientX);
    });
    track.addEventListener('pointermove', function (e) { if (dragging) scrubTo(e.clientX); });
    var up = function (e) {
      if (!dragging) return;
      dragging = false;
      track.classList.remove('drag');
      try { track.releasePointerCapture(e.pointerId); } catch (err) { }
    };
    track.addEventListener('pointerup', up);
    track.addEventListener('pointercancel', up);
    track.addEventListener('keydown', function (e) {
      if (!st.course) return;
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      var totalKm = st.course.total / 1000;
      var span = Math.max(0.002, (clamp(st.clipEndKm / totalKm, 0, 1) - clamp(st.clipStartKm / totalKm, 0, 1)) * 0.02);
      if (play.active) stopPlayback(false);
      setScrub(st.p + (e.key === 'ArrowRight' ? span : -span));
    });
    $('pbPlay').addEventListener('click', function () {
      if (!st.course) return;
      if (play.active) stopPlayback(true); else startPlayback(false);
    });
    $('pbClipBtn').addEventListener('click', function () { toggleClipSheet(); });
  }

  /** 모바일 시트: 상단 그립을 아래로 끌어서 닫기 */
  function initClipGrip() {
    var grip = $('clipGrip'), panel = $('clipPanel');
    if (!grip) return;
    var sy = 0, dy = 0, dragging = false, pid = null;
    grip.addEventListener('pointerdown', function (e) {
      if (window.innerWidth > 980) return;
      dragging = true; sy = e.clientY; dy = 0; pid = e.pointerId;
      try { grip.setPointerCapture(pid); } catch (err) { }
      panel.style.transition = 'none';
    });
    grip.addEventListener('pointermove', function (e) {
      if (!dragging || e.pointerId !== pid) return;
      dy = Math.max(0, e.clientY - sy);
      panel.style.transform = 'translateY(' + dy + 'px)';
    });
    var end = function (e) {
      if (!dragging) return;
      dragging = false;
      try { grip.releasePointerCapture(pid); } catch (err) { }
      panel.style.transition = '';
      panel.style.transform = '';
      if (dy > 70) closeClipSheet();
    };
    grip.addEventListener('pointerup', end);
    grip.addEventListener('pointercancel', end);
  }

  /** 패널 바깥 탭(짧은 탭/클릭) → Layers · 구간 설정 시트 자동 닫기 (드래그·스크롭은 방해하지 않음) */
  function initOutsideDismiss() {
    var down = null;
    document.addEventListener('pointerdown', function (e) {
      down = { x: e.clientX, y: e.clientY, t: Date.now() };
    }, true);
    document.addEventListener('pointerup', function (e) {
      if (!down) return;
      var dx = e.clientX - down.x, dy = e.clientY - down.y;
      down = null;
      if (dx * dx + dy * dy > 64) return; // 8px 넘게 움직였으면 드래그/스크롤
      var target = e.target;
      // 색상 팔레트: 바이탈 영역(칩·팔레트) 바깥 탭 → 닫힘
      if (paletteOpen()) {
        var pop = $('palettePop'), chip = $('lineColorBtn');
        if (!(pop && pop.contains(target)) && !(chip && chip.contains(target))) openPalette(false);
      }
      // Layers
      var lp = $('layersPanel');
      if (lp && !lp.classList.contains('collapsed') && !lp.contains(target)) collapseLayers();
      // 구간 설정 시트 (모바일)
      var cp = $('clipPanel');
      if (window.innerWidth <= 980 && cp.classList.contains('open') && !cp.contains(target)) {
        var keep = ['playBar', 'profilePanel', 'coursebar', 'controls', 'recBadge', 'toast'];
        var blocked = keep.some(function (id) { var el = $(id); return el && el.contains(target); });
        if (!blocked) closeClipSheet();
      }
    }, true);
  }

  /* ============================================================
   * 11. GPX / FIT 업로드 파서
   * ============================================================ */
  function parseGPX(text) {
    var doc = new DOMParser().parseFromString(text, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) throw new Error('GPX(XML) 형식이 아닙니다');
    var root = doc.documentElement;
    if (!root || !/gpx$/i.test(root.nodeName || '')) throw new Error('GPX 파일이 아닙니다');
    var nodes = doc.getElementsByTagName('trkpt');
    if (!nodes.length) nodes = doc.getElementsByTagName('rtept');
    if (nodes.length < 2) throw new Error('GPX 파일에 트랙 포인트가 없습니다');
    var pts = [];
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      var lat = parseFloat(el.getAttribute('lat')), lon = parseFloat(el.getAttribute('lon'));
      if (!isFinite(lat) || !isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) continue;
      var ele = NaN, t = NaN;
      for (var k = 0; k < el.children.length; k++) {
        var ch = el.children[k], nm = (ch.nodeName || '').toLowerCase();
        if (nm === 'ele') ele = parseFloat(ch.textContent);
        else if (nm === 'time') { var ms = Date.parse(ch.textContent); if (isFinite(ms)) t = ms / 1000; }
      }
      pts.push({ lat: lat, lon: lon, ele: isFinite(ele) ? ele : NaN, t: isFinite(t) ? t : NaN });
    }
    if (pts.length < 2) throw new Error('유효한 GPX 트랙 포인트가 부족합니다');
    // <wpt>
    var wpts = [];
    var wn = doc.getElementsByTagName('wpt');
    for (var j = 0; j < wn.length && wpts.length < 40; j++) {
      var wel = wn[j];
      var wlat = parseFloat(wel.getAttribute('lat')), wlon = parseFloat(wel.getAttribute('lon'));
      if (!isFinite(wlat) || !isFinite(wlon)) continue;
      var nmEl = wel.getElementsByTagName('name')[0];
      wpts.push({ lat: wlat, lon: wlon, name: nmEl ? (nmEl.textContent || '').trim().slice(0, 40) : '' });
    }
    return { pts: pts, wpts: wpts };
  }

  /** 최소 FIT 파서: record 메시지(global 20)의 timestamp · position · altitude */
  function parseFIT(buf) {
    var dv = new DataView(buf);
    if (buf.byteLength < 14) throw new Error('FIT 파일이 너무 짧습니다');
    var hs = dv.getUint8(0);
    if (hs < 12 || hs > 14 || dv.getUint8(8) !== 0x2E || dv.getUint8(9) !== 0x46 || dv.getUint8(10) !== 0x49 || dv.getUint8(11) !== 0x54) throw new Error('FIT 파일 헤더가 아닙니다');
    var dataSize = dv.getUint32(4, true);
    var off = hs, end = Math.min(off + dataSize, buf.byteLength);
    var FIT_EPOCH = 631065600; // 1989-12-31T00:00:00Z
    var defs = {}; // localType -> def
    var lastTs = 0;
    var recs = [];
    function readField(p, size, type, le) {
      if (size === 1) return type === 1 ? dv.getInt8(p) : dv.getUint8(p);
      if (size === 2) return type === 3 ? dv.getInt16(p, le) : dv.getUint16(p, le);
      if (size === 4) return type === 5 ? dv.getInt32(p, le) : dv.getUint32(p, le);
      if (size === 8) return type === 9 ? dv.getFloat64(p, le) : null;
      if (size === 4 && type === 8) return dv.getFloat32(p, le);
      return null;
    }
    while (off < end) {
      var hdr = dv.getUint8(off++);
      if (hdr & 0x80) {
        // compressed timestamp data record
        var lt = (hdr >> 5) & 0x03;
        var lo5 = hdr & 0x1F;
        var def0 = defs[lt];
        if (!def0) break;
        var tsC;
        if (lo5 >= (lastTs & 0x1F)) tsC = (lastTs & ~0x1F) | lo5;
        else tsC = ((lastTs & ~0x1F) + 0x20) | lo5;
        lastTs = tsC;
        var res = parseRec(def0, off, tsC);
        off += def0.fsize + def0.devSize;
        if (res) recs.push(res);
        continue;
      }
      if (hdr & 0x40) {
        // definition message
        var ltD = hdr & 0x0F;
        var hasDev = (hdr & 0x20) !== 0;
        off++; // reserved
        var arch = dv.getUint8(off++);
        var le = arch === 0;
        var gnum = dv.getUint16(off, le); off += 2;
        var nf = dv.getUint8(off++);
        var fields = [], fsize = 0;
        for (var i = 0; i < nf; i++) {
          var fnum = dv.getUint8(off++), sz = dv.getUint8(off++), ty = dv.getUint8(off++);
          fields.push({ num: fnum, size: sz, type: ty });
          fsize += sz;
        }
        var devSize = 0;
        if (hasDev) {
          var nd = dv.getUint8(off++);
          for (var d = 0; d < nd; d++) { off += 3; var dsz = dv.getUint8(off++); devSize += dsz; }
        }
        defs[ltD] = { le: le, gnum: gnum, fields: fields, fsize: fsize, devSize: devSize };
        continue;
      }
      // normal data message
      var ltN = hdr & 0x0F;
      var def = defs[ltN];
      if (!def) break;
      var r2 = parseRec(def, off, null);
      off += def.fsize + def.devSize;
      if (r2) recs.push(r2);
    }
    function parseRec(def, p, tsOverride) {
      if (def.gnum !== 20) return null;
      var lat, lon, alt, altEnh, tsField, dist, q;
      for (var i = 0; i < def.fields.length; i++) {
        var f = def.fields[i];
        var v = readField(p, f.size, f.type, def.le);
        if (f.num === 253) tsField = v;
        else if (f.num === 0) lat = v;
        else if (f.num === 1) lon = v;
        else if (f.num === 2) alt = v;
        else if (f.num === 78) altEnh = v;
        else if (f.num === 5) dist = v;
        p += f.size;
      }
      var ts;
      if (tsOverride != null) ts = tsOverride;
      else if (tsField != null && tsField !== 0xFFFFFFFF) { ts = tsField; lastTs = ts; }
      else return null;
      if (lat == null || lon == null) return null;
      if (lat === 0x7FFFFFFF || lon === 0x7FFFFFFF) return null;
      var latD = lat * (180 / 2147483648), lonD = lon * (180 / 2147483648);
      if (!isFinite(latD) || !isFinite(lonD) || Math.abs(latD) > 90 || Math.abs(lonD) > 180) return null;
      if (latD === 0 && lonD === 0) return null;
      var ele = NaN;
      if (altEnh != null && altEnh !== 0xFFFFFFFF) ele = altEnh / 5 - 500;
      else if (alt != null && alt !== 0xFFFF) ele = alt / 5 - 500;
      return { lat: latD, lon: lonD, ele: ele, t: ts + FIT_EPOCH, dist: dist != null && dist !== 0xFFFFFFFF ? dist / 100 : NaN };
    }
    if (!recs.length) throw new Error('FIT 파일에서 트랙 레코드를 찾지 못했습니다');
    recs.sort(function (a, b) { return a.t - b.t; });
    return { pts: recs, wpts: [] };
  }

  /** 업로드 포인트 → 코스 raw */
  function uploadToCourse(fileName, parsed) {
    var pts = parsed.pts.filter(function (p) { return isFinite(p.lat) && isFinite(p.lon); });
    if (pts.length < 2) throw new Error('유효한 트랙 포인트가 부족합니다');
    var N = pts.length, i;
    // 전체 해상도로 거리·시간을 먼저 누적 (다운샘플 후 코드 길이 손실 방지)
    var distF = new Float64Array(N);
    var dCount = 0;
    for (i = 0; i < N; i++) if (isFinite(pts[i].dist)) dCount++;
    var useDistField = dCount >= N * 0.5 && isFinite(pts[N - 1].dist) && pts[N - 1].dist > 0;
    var prevFld = 0;
    if (useDistField) {
      for (i = 0; i < N; i++) {
        var dv = isFinite(pts[i].dist) ? pts[i].dist : prevFld;
        if (dv < prevFld) dv = prevFld;
        prevFld = dv; distF[i] = dv;
        if (!isFinite(pts[i].dist)) { /* keep prev */ }
      }
    }
    for (i = 1; i < N; i++) {
      if (!useDistField) distF[i] = distF[i - 1] + haversine(pts[i - 1].lat, pts[i - 1].lon, pts[i].lat, pts[i].lon);
    }
    // 시간 판정
    var tCount = 0;
    for (i = 0; i < N; i++) if (isFinite(pts[i].t)) tCount++;
    var timed = tCount >= N * 0.6;
    var timeF = null, t0 = null, du = null, startIso = null, dateStr = '';
    if (timed) {
      timeF = new Float64Array(N);
      var pt = null;
      for (i = 0; i < N; i++) {
        var t = isFinite(pts[i].t) ? pts[i].t : pt;
        if (t == null) t = 0;
        if (pt != null && t < pt) t = pt;
        if (t0 == null) t0 = t;
        pt = t;
        timeF[i] = t - t0;
      }
      du = timeF[N - 1];
      startIso = new Date(t0 * 1000).toISOString();
      dateStr = kstDateStr(t0 * 1000);
    } else {
      dateStr = kstDateStr(Date.now());
    }
    // 다운샘플 (≤ 6000점)
    var stride = Math.max(1, Math.ceil(N / 6000));
    var idxs = [];
    for (var j = 0; j < N; j += stride) idxs.push(j);
    if (idxs[idxs.length - 1] !== N - 1) idxs.push(N - 1);
    var n = idxs.length;
    var lat = new Float64Array(n), lon = new Float64Array(n), ele = new Float64Array(n), dist = new Float64Array(n), time = timed ? new Float64Array(n) : null;
    var eCount = 0;
    for (i = 0; i < n; i++) { if (isFinite(pts[idxs[i]].ele)) eCount++; }
    var hasEle = eCount >= n * 0.5;
    var lastE = NaN;
    for (i = 0; i < n; i++) {
      var src = pts[idxs[i]];
      lat[i] = src.lat; lon[i] = src.lon;
      var e = hasEle && isFinite(src.ele) ? src.ele : lastE;
      if (!isFinite(e)) e = 0;
      lastE = e; ele[i] = e;
      dist[i] = distF[idxs[i]];
      if (time) time[i] = timeF[idxs[i]];
    }
    // 웨이포인트
    var wps = [];
    var kStart = 0, kEnd = n - 1, kMax = 0;
    for (i = 1; i < n; i++) if (ele[i] > ele[kMax]) kMax = i;
    wps.push({ c: 'START', n: '출발', k: 'start', la: Math.round(lat[0] * 1e5) / 1e5, lo: Math.round(lon[0] * 1e5) / 1e5, km: 0, el: Math.round(ele[0]), sec: 0 });
    wps.push({ c: '', n: '최고점', k: 'peak', la: Math.round(lat[kMax] * 1e5) / 1e5, lo: Math.round(lon[kMax] * 1e5) / 1e5, km: Math.round(dist[kMax] / 100) / 10, el: Math.round(ele[kMax]) });
    wps.push({ c: 'FINISH', n: '도착', k: 'finish', la: Math.round(lat[n - 1] * 1e5) / 1e5, lo: Math.round(lon[n - 1] * 1e5) / 1e5, km: Math.round(dist[n - 1] / 100) / 10, el: Math.round(ele[n - 1]) });
    (parsed.wpts || []).forEach(function (w) {
      if (!w.name) return;
      if (/^(start|finish|출발|도착)$/i.test(w.name.trim())) return;
      var best = 0, bd = Infinity;
      for (var q = 0; q < n; q++) { var dd = haversine(lat[q], lon[q], w.lat, w.lon); if (dd < bd) { bd = dd; best = q; } }
      if (bd > 300) return;
      if (dist[best] < 60 || dist[best] > dist[n - 1] - 60) return;
      wps.push({ c: '', n: w.name || '포인트', k: 'cp', la: Math.round(w.lat * 1e5) / 1e5, lo: Math.round(w.lon * 1e5) / 1e5, km: Math.round(dist[best] / 100) / 10, el: Math.round(ele[best]) });
    });
    var baseName = fileName.replace(/\.[^.]+$/, '').trim().slice(0, 44) || '업로드한 코스';
    var trk = encodeArrays(lat, lon, ele, dist, time);
    var raw = {
      id: 'upload-' + Date.now().toString(36) + '-' + Math.floor(Math.random() * 1e4).toString(36),
      name: baseName, sub: '업로드한 파일', kind: 'upload', date: dateStr, startIso: startIso,
      km: Math.round(dist[n - 1]) / 1000, gain: null, du: du != null ? Math.round(du) : null,
      timed: timed, est: !timed, uploaded: true,
      src: '업로드 · ' + fileName + (hasEle ? '' : ' · 고도 없음'),
      trk: trk, wps: wps
    };
    return buildCourse(raw);
  }

  function handleFile(file) {
    if (!file) return;
    var nm = file.name || 'file';
    var low = nm.toLowerCase();
    var isFit = /\.fit$/.test(low);
    var isGpx = /\.gpx$/.test(low) || /\.xml$/.test(low);
    if (!isFit && !isGpx) { toast('GPX 또는 FIT 파일만 열 수 있습니다', 'err'); return; }
    toast((isFit ? 'FIT' : 'GPX') + ' 파일 읽는 중… ' + nm);
    var reader = new FileReader();
    reader.onerror = function () { toast('파일을 읽지 못했습니다', 'err'); };
    reader.onload = function () {
      try {
        var parsed = isFit ? parseFIT(reader.result) : parseGPX(String(reader.result));
        var course = uploadToCourse(nm, parsed);
        allCourses.push(course);
        courseSelectBuild();
        selectCourse(course.id, { fit: true, dur: 700 });
        toast('코스 불러오기 완료 · ' + course.name + ' (' + fmt1(course.km) + ' km' + (course.est ? ' · 시간 없음 → 경사 기반 추정' : '') + ')');
      } catch (err) {
        toast('파일을 해석하지 못했습니다: ' + (err && err.message ? err.message : err), 'err');
      }
    };
    if (isFit) reader.readAsArrayBuffer(file); else reader.readAsText(file);
  }

  /* ============================================================
   * 12. UI 바인딩
   * ============================================================ */
  function initUI() {
    // 코스 선택
    $('courseSelect').addEventListener('change', function () {
      selectCourse(this.value, { fit: true, dur: 750 });
    });
    // 업로드
    $('btnUpload').addEventListener('click', function () { $('fileInput').click(); });
    $('fileInput').addEventListener('change', function () {
      var f = this.files && this.files[0];
      this.value = '';
      if (f) handleFile(f);
    });
    // 드래그 앤 드롭
    var dragDepth = 0, ov = $('dropOverlay');
    window.addEventListener('dragenter', function (e) { e.preventDefault(); dragDepth++; if (e.dataTransfer && Array.prototype.some.call(e.dataTransfer.types || [], function (t) { return t === 'Files'; })) ov.hidden = false; });
    window.addEventListener('dragover', function (e) { e.preventDefault(); });
    window.addEventListener('dragleave', function (e) { e.preventDefault(); dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) ov.hidden = true; });
    window.addEventListener('drop', function (e) {
      e.preventDefault(); dragDepth = 0; ov.hidden = true;
      var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (f) handleFile(f);
    });

    // 지도 컨트롤
    $('btnZoomIn').addEventListener('click', function () { map.zoomIn({ duration: 260 }); });
    $('btnZoomOut').addEventListener('click', function () { map.zoomOut({ duration: 260 }); });
    $('btnFit').addEventListener('click', function () { fitCourse(900); });
    $('btnNorth').addEventListener('click', function () { map.easeTo({ bearing: 0, duration: 550 }); });

    // Layers 패널 접기/펼치기 (바깥 탭으로도 자동 닫힘)
    $('layersToggle').addEventListener('click', function () {
      var p = $('layersPanel');
      var opening = p.classList.contains('collapsed');
      p.classList.toggle('collapsed');
      this.setAttribute('aria-expanded', opening ? 'true' : 'false');
      // 모바일: Layers를 펼치면 구간 설정 시트는 접어 겹침 방지
      if (opening && window.innerWidth <= 980 && $('clipPanel').classList.contains('open')) closeClipSheet();
    });
    $('clipToggle').addEventListener('click', function () { toggleClipSheet(); });
    $('clipClose').addEventListener('click', function (e) { e.stopPropagation(); closeClipSheet(); });
    // 모바일에서 구간 영상 버튼 → 시트 열기/닫기
    $('btnClipMobile').addEventListener('click', function () { toggleClipSheet(); });

    // 트랙 스타일
    $('styleSeg').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      st.style = b.getAttribute('data-style');
      Array.prototype.forEach.call(this.children, function (x) { x.classList.toggle('on', x === b); });
      $('legendGrade').hidden = st.style !== 'grade';
      $('legendVel').hidden = st.style !== 'vel';
      refreshLayers();
    });
    // 베이스맵
    $('baseSeg').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      st.basemap = b.getAttribute('data-base');
      Array.prototype.forEach.call(this.children, function (x) { x.classList.toggle('on', x === b); });
      if (mapReady) {
        vis('sat', st.basemap === 'sat');
        vis('topo', st.basemap === 'topo');
      }
    });
    // 지형 과장
    $('exagRange').addEventListener('input', function () {
      st.exag = parseFloat(this.value);
      $('exagVal').textContent = st.exag.toFixed(1) + 'x';
      applyTerrain();
    });
    // 2D / 3D 시점 토글
    $('viewSeg').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      setViewMode(b.getAttribute('data-view'));
    });
    // 웨이포인트
    $('wpCheck').addEventListener('change', function () { st.showWps = this.checked; refreshLayers(); });

    // v1.2: 트림 라인 굵기 슬라이더 · 색상 팔레트 팝오버 · 미도달 구간 숨김
    $('lineWidthRange').addEventListener('input', function () { setLineWidth(parseFloat(this.value)); });
    $('lineWidthRange').addEventListener('change', function () { setLineWidth(parseFloat(this.value)); });
    $('lineColorBtn').addEventListener('click', function (e) {
      e.stopPropagation();
      openPalette(!paletteOpen());
    });
    $('palGrid').addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('button.sw') : null;
      if (!b) return;
      setLineColor(b.getAttribute('data-color'));
      openPalette(false);
    });
    $('palCustom').addEventListener('input', function () { setLineColor(this.value); });
    $('palCustom').addEventListener('change', function () { setLineColor(this.value); openPalette(false); });
    $('hideUnreached').addEventListener('change', function () { setHideUnreached(this.checked); });

    // v1.3: 카메라 키프레임 — 모드/이징/추가/칩(이동·덮어쓰기·삭제)/전체 지우기 · 재생 바 트랙 핀
    $('kfModeSeg').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      setKfMode(b.getAttribute('data-kfmode'));
    });
    $('kfEaseSeg').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      setKfEase(b.getAttribute('data-kfease'));
      toast('이징 · ' + (st.kfEase === 'linear' ? '선형' : '부드럽게 (Ease In-Out)'));
    });
    $('btnAddKf').addEventListener('click', function () { kfAdd(); });
    $('btnClearKf').addEventListener('click', function () {
      if (!st.kfs.length) return;
      var btn = this;
      if (!btn.classList.contains('arm')) {
        btn.classList.add('arm');
        btn.textContent = '한 번 더 누르기';
        clearTimeout(kfClearArm);
        kfClearArm = setTimeout(function () { kfClearArm = 0; btn.classList.remove('arm'); btn.textContent = '전체 지우기'; }, 2600);
        return;
      }
      clearTimeout(kfClearArm); kfClearArm = 0;
      btn.classList.remove('arm'); btn.textContent = '전체 지우기';
      kfClear();
    });
    $('kfList').addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('button[data-act]') : null; if (!b) return;
      var i = +b.getAttribute('data-i'), act = b.getAttribute('data-act');
      if (act === 'jump') kfJump(i);
      else if (act === 'overwrite') kfOverwrite(i);
      else if (act === 'delete') kfDelete(i);
    });
    (function () {
      var pinBox = $('pbKfPins');
      if (!pinBox) return;
      pinBox.addEventListener('pointerdown', function (e) {
        // 핀 탭이 타임라인 스크럽 드래그로 번지지 않게
        var b = e.target.closest ? e.target.closest('.kf-pin') : null;
        if (b) e.stopPropagation();
      });
      pinBox.addEventListener('click', function (e) {
        var b = e.target.closest ? e.target.closest('.kf-pin') : null; if (!b) return;
        e.stopPropagation();
        kfJump(+b.getAttribute('data-i'));
      });
    })();

    // 구간 밖 트랙
    $('outsideSeg').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      st.outside = b.getAttribute('data-out');
      Array.prototype.forEach.call(this.children, function (x) { x.classList.toggle('on', x === b); });
      refreshLayers();
    });
    // 재생 시간
    $('durSeg').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      st.dur = +b.getAttribute('data-dur');
      Array.prototype.forEach.call(this.children, function (x) { x.classList.toggle('on', x === b); });
    });
    $('loopCheck').addEventListener('change', function () { st.loop = this.checked; });
    $('hudCheck').addEventListener('change', function () { st.includeHud = this.checked; });

    // 따라가기
    $('btnFollow').addEventListener('click', function () {
      st.follow = !st.follow;
      this.setAttribute('aria-pressed', st.follow ? 'true' : 'false');
      if (st.follow && st.course) {
        var s = sampleAt(st.course, st.p);
        requestFollow([s.lon, s.lat]);
        toast('따라가기 켜짐 · 고도 프로파일을 드래그하면 카메라가 따라갑니다');
      }
    });

    // 숫자 입력
    function numChange(which) {
      var c = st.course; if (!c) return;
      var totalKm = c.total / 1000;
      var v = parseFloat(which === 'a' ? $('clipStartNum').value : $('clipEndNum').value);
      if (!isFinite(v)) { updateClipUI(); return; }
      if (which === 'a') setClip(clamp(v, 0, totalKm), st.clipEndKm, { which: 'a' });
      else setClip(st.clipStartKm, clamp(v, 0, totalKm), { which: 'b' });
      $(which === 'a' ? 'clipStartNum' : 'clipEndNum').blur();
    }
    $('clipStartNum').addEventListener('change', function () { numChange('a'); });
    $('clipEndNum').addEventListener('change', function () { numChange('b'); });
    $('clipStartNum').addEventListener('keydown', function (e) { if (e.key === 'Enter') numChange('a'); });
    $('clipEndNum').addEventListener('keydown', function (e) { if (e.key === 'Enter') numChange('b'); });

    // CP 선택
    $('clipStartCp').addEventListener('change', function () {
      var list = cpList(); var w = list[+this.value];
      if (w) setClip(w.km, st.clipEndKm, { which: 'a' });
    });
    $('clipEndCp').addEventListener('change', function () {
      var list = cpList(); var w = list[+this.value];
      if (w) setClip(st.clipStartKm, w.km, { which: 'b' });
    });
    // 프리셋 칩
    $('presetChips').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      var ci = b.getAttribute('data-ci'), c = st.course;
      if (ci === 'full') { setClip(0, c.total / 1000, { force: true }); return; }
      var list = cpList(); var w1 = list[+ci], w2 = list[+ci + 1];
      if (w1 && w2) setClip(w1.km, w2.km, { force: true });
    });

    // 재생/정지/녹화
    $('btnPlay').addEventListener('click', function () { startPlayback(false); });
    $('btnStop').addEventListener('click', function () { if (play.active) stopPlayback(true); });
    $('btnRecord').addEventListener('click', function () { startPlayback(true); });
    $('btnRecStop').addEventListener('click', function () { if (play.rec) endRecording(); });

    // 팝업 내 "이 지점으로 이동"
    document.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('.pop-go') : null;
      if (!b) return;
      var f = parseFloat(b.getAttribute('data-frac'));
      if (isFinite(f) && st.course) { setScrub(f); if (wpPopup) wpPopup.remove(); }
    });

    // 리사이즈
    window.addEventListener('resize', function () {
      if (map) map.resize();
      if (PF.cv) PF.resize();
      updateClipUI();
    });

    // 모바일 기본 상태: Layers 접힘
    if (window.innerWidth <= 980) {
      $('layersPanel').classList.add('collapsed');
      $('layersToggle').setAttribute('aria-expanded', 'false');
    }
  }

  /* ============================================================
   * 13. 부트
   * ============================================================ */
  function boot() {
    loadSavedStyle();
    var src = (window.EXPLORE_DATA && window.EXPLORE_DATA.courses) || [];
    src.forEach(function (raw) {
      try { allCourses.push(buildCourse(raw)); } catch (e) { mapErrors.push('course ' + raw.id + ': ' + e.message); }
    });
    courseSelectBuild();
    PF.init();
    initUI();
    initDual();
    initPlayBar();
    initClipGrip();
    initOutsideDismiss();
    if ($('hideUnreached')) $('hideUnreached').checked = st.hideUnreached;
    syncTrimUI();
    renderKfUI();
    initMap();
    updatePlayButtons();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  // QA/디버그용
  window.__explore = {
    version: '1.3',
    st: st, play: play, mapErrors: mapErrors,
    get map() { return map; },
    get mapReady() { return mapReady; },
    selectCourse: selectCourse, setClip: setClip, setScrub: setScrub,
    startPlayback: startPlayback, stopPlayback: stopPlayback,
    setViewMode: setViewMode, openClipSheet: openClipSheet, closeClipSheet: closeClipSheet,
    sampleAt: function (p) { return st.course ? sampleAt(st.course, p) : null; },
    courses: allCourses,
    PF: PF,
    setLineWidth: setLineWidth, setLineColor: setLineColor, setHideUnreached: setHideUnreached,
    openPalette: openPalette, paletteOpen: paletteOpen, applyTrimStyle: applyTrimStyle,
    // v1.3: 카메라 키프레임
    kfEval: kfEval, kfAdd: kfAdd, kfJump: kfJump, kfOverwrite: kfOverwrite, kfDelete: kfDelete, kfClear: kfClear,
    kfActive: kfActive, kfCurU: kfCurU, kfSnapCamera: kfSnapCamera, kfLoad: kfLoad, kfSave: kfSave,
    setKfMode: setKfMode, setKfEase: setKfEase, renderKfUI: renderKfUI
  };
})();
