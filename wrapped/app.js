'use strict';
/* ==========================================================================
   HE-MAN WRAPPED 2026 — Canvas 2D renderer + export UI
   8 slides · 4:5 (1080×1350) & 9:16 (1080×1920) · 3 themes
   ========================================================================== */

const DATA_URL = 'wrapped-data.json';

const SLIDES = [
  { id: 'cover',   file: '01-cover',   label: '표지 · 2,576.2 KM' },
  { id: 'numbers', file: '02-numbers', label: '숫자로 보는 한 해' },
  { id: 'monthly', file: '03-monthly', label: '월별 마일리지' },
  { id: 'map',     file: '04-map',     label: '꾸준함의 지도' },
  { id: 'type',    file: '05-type',    label: '히맨의 타입' },
  { id: 'pullup',  file: '06-pullup',  label: '그리고, 풀업' },
  { id: 'races',   file: '07-races',   label: '2026 대회 타임라인' },
  { id: 'motion',  file: '08-motion',  label: 'MY 2026 IN MOTION' },
];

const THEMES = {
  editorial: { kinds: ['dark', 'light', 'dark', 'light', 'dark', 'accent', 'light', 'dark'] },
  dark:      { kinds: ['dark', 'dark', 'dark', 'dark', 'dark', 'dark', 'dark', 'dark'] },
  light:     { kinds: ['light', 'light', 'light', 'light', 'light', 'light', 'light', 'light'] },
};

/* Matrix Green editorial palette only (phosphor green #00FF41 · obsidian #050805 · pale mint #EEF5F0) */
const PAL = {
  dark: {
    kind: 'dark', bg: '#050805', bg2: '#0A0F0A', panel: '#0A0F0A', panelStroke: '#132618',
    ink: '#E8FFF0', inkSoft: '#B4D6C0', muted: '#7AA88A', line: '#132618',
    accent: '#00FF41', accent2: '#10B981', accentDeep: '#003B0F', accentSoft: 'rgba(0,255,65,0.12)',
    headAccent: '#00FF41', onAccent: '#050805', bar2: '#10B981',
    heat: { 4: '#00FF41', 3: '#00C853', 2: '#12602E', 1: '#E8FFF0' },
    ring: '#E8FFF0', slash: '#050805', axis: '#132618',
  },
  light: {
    kind: 'light', bg: '#EEF5F0', bg2: '#E3EFE7', panel: '#E3EFE7', panelStroke: '#C9DBD0',
    ink: '#0A140D', inkSoft: '#1E3A28', muted: '#4E7360', line: '#C9DBD0',
    accent: '#008F2B', accent2: '#00A832', accentDeep: '#00FF41', accentSoft: 'rgba(0,143,43,0.12)',
    headAccent: '#008F2B', onAccent: '#EEF5F0', bar2: '#00A832',
    heat: { 4: '#007A25', 3: '#00A832', 2: '#8AD3A4', 1: '#0A140D' },
    ring: '#0A140D', slash: '#EEF5F0', axis: '#C9DBD0',
  },
  accent: {
    kind: 'accent', bg: '#00FF41', bg2: '#00FF41', panel: 'rgba(5,8,5,0.06)', panelStroke: 'rgba(5,8,5,0.3)',
    ink: '#050805', inkSoft: '#07210F', muted: '#0B3D1C', line: 'rgba(5,8,5,0.28)',
    accent: '#050805', accent2: '#050805', accentDeep: '#003B0F', accentSoft: 'rgba(5,8,5,0.12)',
    headAccent: '#050805', onAccent: '#00FF41', bar2: '#0B3D1C',
    heat: { 4: '#050805', 3: '#0B3D1C', 2: '#7FE89A', 1: '#003B0F' },
    ring: '#050805', slash: '#00FF41', axis: 'rgba(5,8,5,0.3)',
  },
};

const FONT_SANS = "'Pretendard', 'Noto Sans KR', 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif";
const FONT_MONO = "'JetBrains Mono', 'Pretendard', ui-monospace, Menlo, monospace";

let DATA = null;
const state = {
  ratio: 'feed',           // 'feed' 4:5 | 'story' 9:16
  theme: 'editorial',      // editorial | dark | light
  name: '히맨',
  handle: '@he_man_hiker',
  tagline: '2027, KEEP GOING.',
  idx: 0,
};

/* ==========================================================================
   Utils
   ========================================================================== */
const $ = (s) => document.querySelector(s);
const pad2 = (n) => String(n).padStart(2, '0');
const fmtInt = (n) => Math.round(n).toLocaleString('en-US');
const fmt1 = (n) => Number(n).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

function withAlpha(color, a) {
  if (!color) return color;
  if (color[0] === '#') {
    const hex = color.slice(1);
    const r = parseInt(hex.slice(0, 2), 16), g = parseInt(hex.slice(2, 4), 16), b = parseInt(hex.slice(4, 6), 16);
    return `rgba(${r},${g},${b},${a})`;
  }
  if (color.indexOf('rgba(') === 0) return color.replace(/rgba\(([^,]+),([^,]+),([^,]+),[^)]+\)/, `rgba($1,$2,$3,${a})`);
  if (color.indexOf('rgb(') === 0) return color.replace('rgb(', 'rgba(').replace(')', `,${a})`);
  return color;
}

/* ==========================================================================
   Canvas primitives
   ========================================================================== */
function rrPath(ctx, x, y, w, h, r) {
  r = Math.max(0, Math.min(r || 0, Math.abs(w) / 2, Math.abs(h) / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}
function rrTop(ctx, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h));
  ctx.beginPath();
  ctx.moveTo(x, y + h);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h);
  ctx.closePath();
}
function fillRR(ctx, x, y, w, h, r, color) {
  if (w <= 0 || h <= 0) return;
  rrPath(ctx, x, y, w, h, r);
  ctx.fillStyle = color;
  ctx.fill();
}
function strokeRR(ctx, x, y, w, h, r, color, lw, dash) {
  rrPath(ctx, x, y, w, h, r);
  ctx.save();
  ctx.strokeStyle = color; ctx.lineWidth = lw || 1;
  if (dash) ctx.setLineDash(dash);
  ctx.stroke();
  ctx.restore();
}
function line(ctx, x1, y1, x2, y2, color, lw, dash) {
  ctx.save();
  ctx.beginPath(); ctx.strokeStyle = color; ctx.lineWidth = lw || 1;
  if (dash) ctx.setLineDash(dash);
  ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  ctx.restore();
}
function circ(ctx, cx, cy, r, fill, stroke, lw) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1; ctx.stroke(); }
  ctx.restore();
}
function T(ctx, str, x, y, o) {
  o = o || {};
  const size = o.size || 24;
  const family = o.family === 'mono' ? FONT_MONO : FONT_SANS;
  ctx.save();
  ctx.globalAlpha = o.alpha == null ? 1 : o.alpha;
  ctx.fillStyle = o.color || '#000';
  ctx.font = `${o.weight || 700} ${size}px ${family}`;
  ctx.textAlign = o.align || 'left';
  ctx.textBaseline = o.baseline || 'alphabetic';
  if ('letterSpacing' in ctx) ctx.letterSpacing = (o.ls || 0) + 'px';
  ctx.fillText(String(str), x, y);
  ctx.restore();
}
function tw(ctx, str, o) {
  o = o || {};
  const family = o.family === 'mono' ? FONT_MONO : FONT_SANS;
  ctx.save();
  ctx.font = `${o.weight || 700} ${o.size || 24}px ${family}`;
  if ('letterSpacing' in ctx) ctx.letterSpacing = (o.ls || 0) + 'px';
  const w = ctx.measureText(String(str)).width;
  ctx.restore();
  return w;
}
function fitSize(ctx, str, o, maxW, start, min) {
  let s = start;
  while (s > (min || 18)) {
    if (tw(ctx, str, { weight: o.weight, size: s, ls: o.ls || 0, family: o.family }) <= maxW) break;
    s -= 2;
  }
  return s;
}
function wrapLines(ctx, text, maxW, o) {
  o = o || {};
  const words = String(text).split(' ');
  const lines = [];
  let cur = '';
  const pushCur = () => { if (cur) { lines.push(cur); cur = ''; } };
  for (const w0 of words) {
    const candidate = cur ? cur + ' ' + w0 : w0;
    if (tw(ctx, candidate, o) <= maxW) { cur = candidate; continue; }
    pushCur();
    if (tw(ctx, w0, o) <= maxW) { cur = w0; continue; }
    // break long token by character
    let piece = '';
    for (const ch of w0) {
      if (tw(ctx, piece + ch, o) <= maxW) piece += ch;
      else { lines.push(piece); piece = ch; }
    }
    cur = piece;
  }
  pushCur();
  return lines;
}
function card(ctx, x, y, w, h, P, o) {
  o = o || {};
  fillRR(ctx, x, y, w, h, o.r == null ? 16 : o.r, o.fill || P.panel);
  if (o.stroke !== null) strokeRR(ctx, x, y, w, h, o.r == null ? 16 : o.r, o.stroke || P.panelStroke, o.lw || 1.5);
}

/* ==========================================================================
   Layout + background + chrome
   ========================================================================== */
function dims(ratio) {
  return ratio === 'story' ? { W: 1080, H: 1920 } : { W: 1080, H: 1350 };
}
function getLayout(W, H) {
  const isStory = H > 1400;
  const M = isStory ? 76 : 72;
  const headerY = isStory ? 104 : 82;
  const ruleY = isStory ? 144 : 110;
  const footerY = H - (isStory ? 84 : 58);
  const contentTop = ruleY + (isStory ? 52 : 46);
  const contentBottom = footerY - (isStory ? 72 : 46);
  const contentH = contentBottom - contentTop;
  return { W, H, isStory, M, headerY, ruleY, footerY, contentTop, contentBottom, contentH, ex: Math.max(0, contentH - 1090) };
}

function drawBackground(ctx, X) {
  const { W, H, P, kind } = X;
  ctx.fillStyle = P.bg;
  ctx.fillRect(0, 0, W, H);

  if (kind === 'dark') {
    let g = ctx.createRadialGradient(W * 0.86, 40, 0, W * 0.86, 40, 760);
    g.addColorStop(0, 'rgba(0,255,65,0.10)');
    g.addColorStop(0.5, 'rgba(0,255,65,0.03)');
    g.addColorStop(1, 'rgba(0,255,65,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    g = ctx.createRadialGradient(W * 0.04, H * 0.98, 0, W * 0.04, H * 0.98, 640);
    g.addColorStop(0, 'rgba(0,255,65,0.055)');
    g.addColorStop(1, 'rgba(0,255,65,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // hairline vertical grid + scanlines
    ctx.save();
    ctx.strokeStyle = 'rgba(0,255,65,0.045)'; ctx.lineWidth = 1;
    for (let x = 0.5; x < W; x += 90) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(0,255,65,0.02)';
    for (let y = 0.5; y < H; y += 6) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    ctx.restore();
  } else if (kind === 'light') {
    const base = X.state.theme === 'light' ? '#F2F7F3' : '#EEF5F0';
    ctx.fillStyle = base; ctx.fillRect(0, 0, W, H);
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(255,255,255,0.42)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.10)');
    g.addColorStop(1, 'rgba(10,20,13,0.045)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.fillStyle = 'rgba(10,20,13,0.055)';
    for (let y = 26; y < H; y += 36) for (let x = 26; x < W; x += 36) ctx.fillRect(x, y, 2, 2);
    ctx.restore();
  } else {
    // full-bleed matrix green
    ctx.save();
    ctx.strokeStyle = 'rgba(5,8,5,0.06)'; ctx.lineWidth = 1;
    for (let x = 0.5; x < W; x += 90) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(5,8,5,0.04)';
    for (let y = 0.5; y < H; y += 6) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    ctx.restore();
  }
}

function drawChrome(ctx, X) {
  const { W, L, P, idx, state, data } = X;
  T(ctx, 'HE-MAN WRAPPED 2026', L.M, L.headerY, { size: L.isStory ? 24 : 22, weight: 700, family: 'mono', color: P.headAccent, ls: 2.2 });
  T(ctx, `${pad2(idx + 1)} / 08`, W - L.M, L.headerY, { size: L.isStory ? 24 : 22, weight: 700, family: 'mono', color: P.ink, align: 'right', ls: 1.2 });
  line(ctx, L.M, L.ruleY, W - L.M, L.ruleY, P.line, 2);
  T(ctx, `${state.handle || ''} · Garmin 기준 ${data.meta.asOfLabel}까지`, L.M, L.footerY, { size: L.isStory ? 22 : 20, weight: 600, color: P.muted });
  T(ctx, 'STACK · REPORT · 2026', W - L.M, L.footerY, { size: 15, weight: 600, family: 'mono', color: P.muted, align: 'right', ls: 1.6 });
}

/* ==========================================================================
   SLIDE 01 — COVER (STACK)
   ========================================================================== */
function slideCover(ctx, X) {
  const { W, L, P, data, state } = X;
  const T0 = L.contentTop, M = L.M;

  T(ctx, 'YEAR IN MOTION · 2026', M, T0 + 30, { size: L.isStory ? 26 : 24, weight: 700, family: 'mono', color: P.accent, ls: 3 });
  T(ctx, `TOTAL ${data.year.total.count} SESSIONS`, W - M, T0 + 30, { size: 19, weight: 600, family: 'mono', color: P.muted, align: 'right', ls: 1.6 });

  const totalStr = fmt1(data.year.total.km);
  const base = T0 + (L.isStory ? 326 : 300);
  const numMax = W - 2 * M - 150;
  const size = fitSize(ctx, totalStr, { weight: 900, ls: -4 }, numMax, L.isStory ? 252 : 228);
  T(ctx, totalStr, M - 4, base, { size, weight: 900, color: P.ink, ls: -4 });
  const wNum = tw(ctx, totalStr, { size, weight: 900, ls: -4 });
  T(ctx, 'KM', M + wNum + 16, base, { size: L.isStory ? 64 : 60, weight: 900, color: P.accent, ls: -1 });

  // big number then the text lines: glyph descent of the comma in Pretendard 900 at ~212px is ~44px,
  // the next line's cap ascent ~36px — keep ≥ 20px of clear space between them (measured with measureText).
  T(ctx, `${state.name || '히맨'}의 액티비티 정산 · 2026`, M, base + 104, { size: L.isStory ? 48 : 44, weight: 800, color: P.ink, ls: -0.5 });
  T(ctx, `${data.year.total.count}회 · +${fmtInt(data.year.total.elevM)}m · 풀업 ${fmtInt(data.year.pullup.reps)}회`, M, base + 148, { size: L.isStory ? 32 : 30, weight: 650, color: P.inkSoft, ls: 0.2 });

  // cumulative distance stack (12 ridges, real monthly km)
  const stackTop = base + 206;
  const stackBottom = L.contentBottom;
  const stackH = stackBottom - stackTop - 34;
  const monthly = data.monthly;
  let cum = 0;
  const cums = monthly.map((m) => (cum += m.runKmExact + m.hikeKmExact));
  const total = cum;
  const N = 140;
  const ridgeY = (i, t) => {
    const frac = cums[i] / total;
    const wav = 0.50 * Math.sin(t * Math.PI * 2 * 2.3 + i * 0.8)
      + 0.30 * Math.sin(t * Math.PI * 2 * 5.2 + i * 1.6)
      + 0.20 * Math.sin(t * Math.PI * 2 * 9.7 + i * 2.4);
    return stackBottom - frac * stackH - wav * (9 + i * 1.7);
  };

  // filled mass under the top ridge
  ctx.save();
  const g = ctx.createLinearGradient(0, stackTop, 0, stackBottom);
  g.addColorStop(0, withAlpha(P.accent, 0.22));
  g.addColorStop(0.55, withAlpha(P.accent, 0.07));
  g.addColorStop(1, withAlpha(P.accent, 0));
  ctx.beginPath();
  ctx.moveTo(0, stackBottom);
  for (let k = 0; k <= N; k++) { const x = (k / N) * W; ctx.lineTo(x, ridgeY(11, x / W)); }
  ctx.lineTo(W, stackBottom);
  ctx.closePath();
  ctx.fillStyle = g; ctx.fill();
  ctx.restore();

  for (let i = 0; i < 12; i++) {
    const top = i === 11;
    ctx.save();
    ctx.beginPath();
    for (let k = 0; k <= N; k++) { const x = (k / N) * W; const y = ridgeY(i, x / W); if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
    ctx.strokeStyle = withAlpha(P.accent, top ? 1 : 0.14 + i * 0.045);
    ctx.lineWidth = top ? 3.5 : 1.3;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.restore();
  }

  [11, 9, 6, 2].forEach((i) => {
    const label = `${monthly[i].label} · ${fmt1(cums[i])}`;
    const y = ridgeY(i, 1) - 10;
    const lw = tw(ctx, label, { size: 15, weight: 600, family: 'mono', ls: 0.6 });
    fillRR(ctx, W - M - lw - 14, y - 18, lw + 16, 25, 6, withAlpha(P.bg, 0.84));
    T(ctx, label, W - M - 4, y, { size: 15, weight: 600, family: 'mono', color: P.muted, align: 'right', ls: 0.6 });
  });
  T(ctx, 'CUMULATIVE DISTANCE STACK · JAN → DEC', M, stackTop - 10, { size: 15, weight: 600, family: 'mono', color: P.muted, ls: 1.5 });
}

/* ==========================================================================
   SLIDE 02 — THE NUMBERS
   ========================================================================== */
function drawProfile(ctx, arr, x, y, w, h, stroke, fill, dash) {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x, y + h);
  arr.forEach((v, i) => ctx.lineTo(x + (i / (arr.length - 1)) * w, y + h - v * h));
  ctx.lineTo(x + w, y + h);
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  arr.forEach((v, i) => { const px = x + (i / (arr.length - 1)) * w; const py = y + h - v * h; if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); });
  ctx.strokeStyle = stroke; ctx.lineWidth = 2.4; ctx.lineJoin = 'round';
  if (dash) ctx.setLineDash(dash);
  ctx.stroke();
  ctx.restore();
}

function gDistance(ctx, b, P) {
  const { x, y, w } = b;
  T(ctx, '395 km × 2 — 왕복', x, y + 14, { size: 15, weight: 600, family: 'mono', color: P.muted, ls: 0.6 });
  const pillH = 34, gap = 12, start = y + 30;
  const pw = w - 14;
  for (let k = 0; k < 3; k++) {
    const yy = start + k * (pillH + gap);
    strokeRR(ctx, x, yy, pw, pillH, 10, P.accent, 2);
    T(ctx, `SEOUL ↔ BUSAN  #${k + 1}`, x + 14, yy + pillH / 2 + 5, { size: 14, weight: 700, family: 'mono', color: P.ink, ls: 1.1 });
  }
  const yy = start + 3 * (pillH + gap);
  fillRR(ctx, x, yy, pw * 0.3, pillH, 10, P.accent);
  T(ctx, '0.3', x + pw * 0.3 + 10, yy + pillH / 2 + 5, { size: 14, weight: 700, family: 'mono', color: P.accent });
  T(ctx, '= 2,607 km ≈ 2,576.2', x + pw, yy + pillH / 2 + 5, { size: 13, weight: 600, family: 'mono', color: P.muted, align: 'right' });
}

function gElevation(ctx, b, P) {
  const { x, y, w, h } = b;
  T(ctx, 'LOTTE WORLD TOWER', x, y + 14, { size: 13, weight: 600, family: 'mono', color: P.muted, ls: 1 });
  T(ctx, '555 m × 145', x + w, y + 14, { size: 15, weight: 700, family: 'mono', color: P.accent, align: 'right' });
  const baseY = y + h - 4;
  const cx = x + w * 0.5;
  const th = Math.max(120, Math.min(h - 44, 236));
  const topY = baseY - th;
  // little ground ridge
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x, baseY);
  const peaks = [0.10, 0.26, 0.18, 0.42, 0.28, 0.5, 0.30, 0.16, 0.24, 0.08];
  peaks.forEach((p, i) => ctx.lineTo(x + (i / (peaks.length - 1)) * w, baseY - p * 40));
  ctx.lineTo(x + w, baseY);
  ctx.strokeStyle = withAlpha(P.accent, 0.4); ctx.lineWidth = 2; ctx.stroke();
  ctx.restore();
  // tapered tower
  const bw = 96, twd = 30;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx - bw / 2, baseY);
  ctx.lineTo(cx - twd / 2, topY);
  ctx.lineTo(cx + twd / 2, topY);
  ctx.lineTo(cx + bw / 2, baseY);
  ctx.closePath();
  ctx.fillStyle = withAlpha(P.accent, 0.14); ctx.fill();
  ctx.strokeStyle = P.accent; ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.stroke();
  for (let k = 1; k < 12; k++) {
    const f = k / 12;
    const yy = baseY - th * f;
    const hw = (bw / 2) + ((twd / 2) - (bw / 2)) * f;
    ctx.beginPath(); ctx.moveTo(cx - hw + 3, yy); ctx.lineTo(cx + hw - 3, yy);
    ctx.strokeStyle = withAlpha(P.accent, 0.38 + f * 0.35); ctx.lineWidth = 1.6; ctx.stroke();
  }
  // spire
  ctx.beginPath(); ctx.moveTo(cx, topY); ctx.lineTo(cx, topY - 30);
  ctx.strokeStyle = P.accent; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.restore();
  circ(ctx, cx, topY - 30, 3.5, P.accent);
}

function gTime(ctx, b, P, data) {
  const { x, y, w, h } = b;
  const m = data.monthly;
  let cum = 0;
  const cums = m.map((v) => (cum += v.runKmExact + v.hikeKmExact));
  const total = cum;
  const chartH = Math.min(118, h * 0.44);
  const cy0 = y + 26 + chartH;
  const cx0 = x, cx1 = x + w;
  T(ctx, '누적 거리 (월별)', x, y + 14, { size: 13, weight: 600, family: 'mono', color: P.muted, ls: 0.6 });
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx0, cy0);
  cums.forEach((c, i) => ctx.lineTo(cx0 + ((i + 1) / 12) * (cx1 - cx0), cy0 - (c / total) * chartH));
  ctx.lineTo(cx1, cy0); ctx.closePath();
  ctx.fillStyle = withAlpha(P.accent, 0.16); ctx.fill();
  ctx.beginPath();
  cums.forEach((c, i) => {
    const px = cx0 + ((i + 1) / 12) * (cx1 - cx0), py = cy0 - (c / total) * chartH;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.strokeStyle = P.accent; ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.restore();
  line(ctx, cx0, cy0, cx1, cy0, P.line, 1.5);
  circ(ctx, cx1, cy0 - chartH, 5.5, P.accent);
  T(ctx, '2,576.2', cx1, cy0 - chartH - 12, { size: 14, weight: 700, family: 'mono', color: P.accent, align: 'right' });
  T(ctx, 'JAN', cx0, cy0 + 18, { size: 13, weight: 600, family: 'mono', color: P.muted });
  T(ctx, 'DEC', cx1, cy0 + 18, { size: 13, weight: 600, family: 'mono', color: P.muted, align: 'right' });
  // film strip
  const fy = cy0 + 44;
  const fw = w, fh = 16;
  fillRR(ctx, cx0, fy, fw, fh, 5, withAlpha(P.accent, 0.20));
  for (let k = 0; k <= 9; k++) line(ctx, cx0 + (fw * k) / 9, fy, cx0 + (fw * k) / 9, fy + fh, P.kind === 'light' ? '#EEF5F0' : P.bg, 2);
  T(ctx, '2시간 영화 272편 = 544시간', cx0, fy + fh + 24, { size: 15, weight: 600, color: P.muted });
}

function slideNumbers(ctx, X) {
  const { W, L, P, data } = X;
  const T0 = L.contentTop, M = L.M;

  T(ctx, '02 — THE NUMBERS', M, T0 + 28, { size: 22, weight: 700, family: 'mono', color: P.accent, ls: 2.8 });
  T(ctx, '숫자로 보는 한 해', M, T0 + 112, { size: L.isStory ? 76 : 70, weight: 880, color: P.ink, ls: -1.5 });
  T(ctx, '2,576.2 km를 다른 숫자로 번역하면', M, T0 + 162, { size: 27, weight: 600, color: P.muted });

  const top = T0 + 196;
  const bottom = L.contentBottom;
  const bh = (bottom - top) / 3;
  const blocks = [
    { tag: '01 · DISTANCE', num: '2,576.2', unit: 'km', label: '총 이동 거리 — 러닝 1,807.3 + 하이킹 768.9', analogy: '서울–부산 약 3.3왕복', note: '편도 395 km × 2 × 3.3' },
    { tag: '02 · ELEVATION', num: '+80,198', unit: 'm', label: '누적 상승고도 — 러닝 52,487 + 하이킹 27,711', analogy: '롯데월드타워 145번', note: '555 m × 145 = 80,475 m' },
    { tag: '03 · TIME', num: '544', unit: '시간', label: '움직인 시간 — 32,635분 · 러닝 277h + 하이킹 267h', analogy: '영화 272편', note: '2시간짜리 영화 272편 = 544시간' },
  ];

  for (let i = 0; i < 3; i++) {
    const b = blocks[i];
    const y0 = top + i * bh;
    if (i > 0) line(ctx, M, y0, W - M, y0, P.line, 2);
    const vpad = Math.max(0, (bh - 300) * 0.42);
    T(ctx, b.tag, M, y0 + 34 + vpad, { size: 18, weight: 700, family: 'mono', color: P.accent, ls: 2 });
    const numSize = fitSize(ctx, b.num, { weight: 900, ls: -2.5 }, 480, L.isStory ? 112 : 104);
    const nb = y0 + 34 + vpad + 16 + numSize * 0.80;
    T(ctx, b.num, M - 3, nb, { size: numSize, weight: 900, color: P.ink, ls: -2.5 });
    const wn = tw(ctx, b.num, { size: numSize, weight: 900, ls: -2.5 });
    T(ctx, b.unit, M + wn + 12, nb, { size: numSize * 0.34, weight: 850, color: P.accent });
    T(ctx, b.label, M, nb + 42, { size: 24, weight: 600, color: P.inkSoft });
    T(ctx, b.analogy, M, nb + 96, { size: 40, weight: 850, color: P.accent, ls: -0.5 });
    T(ctx, b.note, M, nb + 128, { size: 19, weight: 500, color: P.muted });

    const gbox = { x: M + 600, y: y0 + 22 + vpad * 0.5, w: W - M - (M + 600), h: bh - 44 - vpad * 0.5 };
    if (i === 0) gDistance(ctx, gbox, P);
    else if (i === 1) gElevation(ctx, gbox, P);
    else gTime(ctx, gbox, P, data);
  }
}

/* ==========================================================================
   SLIDE 03 — MONTHLY MILEAGE
   ========================================================================== */
function slideMonthly(ctx, X) {
  const { W, L, P, data } = X;
  const T0 = L.contentTop, M = L.M;

  T(ctx, '03 — MONTHLY MILEAGE', M, T0 + 28, { size: 22, weight: 700, family: 'mono', color: P.accent, ls: 2.8 });
  T(ctx, '월별 마일리지', M, T0 + 112, { size: L.isStory ? 76 : 70, weight: 880, color: P.ink, ls: -1.5 });
  T(ctx, '매달 얼마나 움직였나 — 러닝 + 하이킹 (km)', M, T0 + 162, { size: 27, weight: 600, color: P.muted });
  T(ctx, '● 하이킹', W - M, T0 + 162, { size: 22, weight: 700, color: P.bar2, align: 'right' });
  T(ctx, '● 러닝', W - M - 112, T0 + 162, { size: 22, weight: 700, color: P.accent, align: 'right' });

  const cardsH = L.isStory ? 168 : 148;
  const cardsY = L.contentBottom - cardsH;
  const chartBottom = cardsY - (L.isStory ? 64 : 54);
  const chartTop = T0 + 214;
  const chartH = chartBottom - chartTop;
  const maxKm = Math.max.apply(null, data.monthly.map((m) => m.runKmExact + m.hikeKmExact));
  const x0 = M + 52, x1 = W - M;
  const slot = (x1 - x0) / 12, barW = Math.min(56, slot * 0.66);

  [0, 100, 200, 300, 400].forEach((v) => {
    const gy = chartBottom - (v / maxKm) * chartH;
    line(ctx, x0, gy, x1, gy, v === 0 ? P.line : withAlpha(P.ink, 0.12), v === 0 ? 2 : 1.2, v === 0 ? null : [2, 7]);
    T(ctx, String(v), M, gy + 5, { size: 15, weight: 600, family: 'mono', color: P.muted });
  });

  const sorted = data.monthly.slice().sort((a, b) => (b.runKmExact + b.hikeKmExact) - (a.runKmExact + a.hikeKmExact));
  const peaks = new Set(sorted.slice(0, 3).map((m) => m.m));

  data.monthly.forEach((m, i) => {
    const bx = x0 + i * slot + (slot - barW) / 2;
    const runH = (m.runKmExact / maxKm) * chartH;
    const hikeH = (m.hikeKmExact / maxKm) * chartH;
    fillRR(ctx, bx, chartBottom - runH, barW, runH, 0, P.accent);
    if (hikeH > 0.4) { rrTop(ctx, bx, chartBottom - runH - hikeH, barW, hikeH, 5); ctx.fillStyle = P.bar2; ctx.fill(); }
    const topY = chartBottom - runH - hikeH;
    T(ctx, fmt1(m.km), bx + barW / 2, topY - 10, { size: 17, weight: peaks.has(m.m) ? 800 : 600, color: peaks.has(m.m) ? P.ink : P.muted, align: 'center' });
    T(ctx, `${m.m}월`, bx + barW / 2, chartBottom + 30, { size: 19, weight: 600, color: peaks.has(m.m) ? P.ink : P.muted, align: 'center' });
  });

  const ys = data.yearSummary;
  const oct = data.monthly[9];
  const cards = [
    { label: 'BEST MONTH', value: `${fmt1(ys.bestMonth.km)} km`, sub: `${ys.bestMonth.m}월 · 하이킹 ${fmt1(oct.hikeKmExact)} km 포함` },
    { label: 'MONTHLY AVG', value: `${fmt1(ys.monthlyAvgKm)} km`, sub: '12개월 평균 · 하루 7.1 km' },
    { label: 'H2 SHARE', value: `${ys.h2SharePct}%`, sub: `7–12월 ${fmt1(ys.h2Km)} km` },
    { label: 'MAX ELEVATION', value: `+${fmtInt(ys.bestElevMonth.elevM)} m`, sub: `${ys.bestElevMonth.m}월 · 연 누적 ${fmtInt(data.year.total.elevM)} m` },
  ];
  const cw = (x1 - M - 3 * 14) / 4;
  cards.forEach((c, i) => {
    const cx = M + i * (cw + 14);
    card(ctx, cx, cardsY, cw, cardsH, P);
    T(ctx, c.label, cx + 16, cardsY + 34, { size: 14, weight: 700, family: 'mono', color: P.muted, ls: 1.3 });
    const vs = fitSize(ctx, c.value, { weight: 900, ls: -1 }, cw - 30, L.isStory ? 40 : 34);
    T(ctx, c.value, cx + 16, cardsY + 84, { size: vs, weight: 900, color: P.accent, ls: -1 });
    const lines = wrapLines(ctx, c.sub, cw - 30, { size: 16, weight: 500 });
    lines.slice(0, 2).forEach((ln, k) => T(ctx, ln, cx + 16, cardsY + 114 + k * 21, { size: 16, weight: 500, color: P.muted }));
  });
}

/* ==========================================================================
   SLIDE 04 — CONSISTENCY MAP (exact month lengths)
   ========================================================================== */
function slideMap(ctx, X) {
  const { W, L, P, data } = X;
  const T0 = L.contentTop, M = L.M;
  const y = data.year;

  T(ctx, '04 — CONSISTENCY MAP', M, T0 + 28, { size: 22, weight: 700, family: 'mono', color: P.accent, ls: 2.8 });
  T(ctx, '꾸준함의 지도', M, T0 + 112, { size: L.isStory ? 76 : 70, weight: 880, color: P.ink, ls: -1.5 });
  T(ctx, `365일 중 ${y.activeDays}일 움직였어요`, M, T0 + 168, { size: L.isStory ? 42 : 38, weight: 850, color: P.accent, ls: -0.5 });
  T(ctx, `그중 러닝·하이킹 ${y.runHikeDays}일 · 최장 연속 ${y.streakRunHike.days}일 (12월)`, W - M, T0 + 166, { size: 22, weight: 600, color: P.muted, align: 'right' });

  const heatTop = T0 + 232;
  const labelW = 50;
  const cw = 22, ch = 22, gx = 6, gy = 5;
  const pitchX = cw + gx, pitchY = ch + gy;
  const x0 = M + labelW;
  const days = data.heatmap.days;
  const raceByDate = {};
  data.heatmap.races.forEach((r) => { raceByDate[r.date] = r; });

  let di = 0;
  data.heatmap.months.forEach((mo, mi) => {
    T(ctx, `${mo.m}월`, x0 - 12, heatTop + mi * pitchY + ch / 2 + 5, { size: 15, weight: 600, color: P.muted, align: 'right' });
    for (let d = 1; d <= mo.days; d++) {
      const day = days[di++];
      const cx = x0 + (d - 1) * pitchX, cy = heatTop + mi * pitchY;
      if (day.tier > 0) fillRR(ctx, cx, cy, cw, ch, 4.5, P.heat[day.tier]);
      const race = raceByDate[day.d];
      if (race) {
        strokeRR(ctx, cx - 4, cy - 4, cw + 8, ch + 8, 8, P.ring, race.status === 'DNF' ? 3.4 : 2.2);
        if (race.status === 'DNF') line(ctx, cx + cw - 3, cy + 3, cx + 3, cy + ch - 3, P.slash, 3);
      }
    }
  });
  const heatBottom = heatTop + 12 * pitchY - gy;

  // legend (wraps if needed)
  const legendItems = [
    { type: 'sw', color: P.heat[4], label: '50km+' },
    { type: 'sw', color: P.heat[3], label: '15km+' },
    { type: 'sw', color: P.heat[2], label: '러닝·하이킹' },
    { type: 'sw', color: P.heat[1], label: '풀업만' },
    { type: 'ring', label: `대회일 ${data.heatmap.races.length}` },
    { type: 'cut', label: '100M 컷오프' },
  ];
  let lx = x0, ly = heatBottom + 34;
  legendItems.forEach((it) => {
    const labW = tw(ctx, it.label, { size: 18, weight: 600 });
    if (lx + 26 + labW > W - M) { lx = x0; ly += 30; }
    if (it.type === 'sw') fillRR(ctx, lx, ly - 17, 18, 16, 4, it.color);
    else if (it.type === 'ring') strokeRR(ctx, lx, ly - 17, 18, 16, 4, P.ring, 2.2);
    else { strokeRR(ctx, lx, ly - 17, 18, 16, 4, P.ring, 3.2); line(ctx, lx + 15, ly - 14, lx + 3, ly - 4, P.slash, 2.6); }
    T(ctx, it.label, lx + 26, ly, { size: 18, weight: 600, color: P.inkSoft });
    lx += 26 + labW + 26;
  });

  // footnote right under the legend
  const footY = ly + 26;
  T(ctx, '※ 색이 없는 칸 = 러닝·하이킹·풀업 기록 없음 (근력·모빌리티만 있던 날 포함)', M, footY, { size: 14, weight: 500, color: P.muted });

  // monthly active-days mini bar chart
  const cardsH = L.isStory ? 128 : 116;
  const cardsY = L.contentBottom - cardsH;
  const miniTitleY = footY + 46 + (L.isStory ? L.ex * 0.12 : 0);
  T(ctx, '월별 활동일수', M, miniTitleY, { size: 22, weight: 700, color: P.ink });
  const maxAD = Math.max.apply(null, data.monthly.map((m) => m.activeDays));
  const maxADm = data.monthly.find((m) => m.activeDays === maxAD);
  T(ctx, `최고 ${maxADm.m}월 · ${maxAD}일`, W - M, miniTitleY, { size: 19, weight: 600, color: P.muted, align: 'right' });
  const miniTop = miniTitleY + 16;
  const miniBase = cardsY - 42;
  const miniH = miniBase - miniTop;
  const ms = (W - 2 * M) / 12, mbw = 44;
  data.monthly.forEach((m, i) => {
    const bx = M + i * ms + (ms - mbw) / 2;
    const hgt = Math.max(3, (m.activeDays / maxAD) * miniH);
    const col = m.activeDays === maxAD ? P.accent : withAlpha(P.accent, 0.42);
    rrTop(ctx, bx, miniBase - hgt, mbw, hgt, 5); ctx.fillStyle = col; ctx.fill();
    T(ctx, String(m.activeDays), bx + mbw / 2, miniBase - hgt - 8, { size: 16, weight: 700, color: m.activeDays === maxAD ? P.ink : P.inkSoft, align: 'center' });
    T(ctx, `${m.m}월`, bx + mbw / 2, miniBase + 24, { size: 16, weight: 600, color: P.muted, align: 'center' });
  });

  const streakStart = y.streakRunHike.start.slice(5).replace('-', '/');
  const streakEnd = y.streakRunHike.end.slice(5).replace('-', '/');
  const anyStart = y.streakAny.start.slice(5).replace('-', '/');
  const anyEnd = y.streakAny.end.slice(5).replace('-', '/');
  const cards = [
    { label: 'ACTIVE DAYS', value: `${y.activeDays} / 365일`, sub: `${y.activeDaysPct}% · 가민 기록 있는 날 전부` },
    { label: 'RUN + HIKE', value: `${y.runHikeDays}일`, sub: `${y.runHikeDaysPct}% · 풀업만 ${data.heatmap.tiers['1']}일` },
    { label: 'BEST STREAK', value: `${y.streakRunHike.days}일 연속`, sub: `${streakStart}–${streakEnd} · 전체 활동 ${y.streakAny.days}일(${anyStart}–${anyEnd})` },
  ];
  const cw3 = (W - 2 * M - 2 * 14) / 3;
  cards.forEach((c, i) => {
    const cx = M + i * (cw3 + 14);
    card(ctx, cx, cardsY, cw3, cardsH, P);
    T(ctx, c.label, cx + 16, cardsY + 28, { size: 13, weight: 700, family: 'mono', color: P.muted, ls: 1.3 });
    T(ctx, c.value, cx + 16, cardsY + 66, { size: 27, weight: 880, color: P.accent, ls: -0.5 });
    const lines = wrapLines(ctx, c.sub, cw3 - 30, { size: 14, weight: 500 });
    lines.slice(0, 2).forEach((ln, k) => T(ctx, ln, cx + 16, cardsY + 92 + k * 18, { size: 14, weight: 500, color: P.muted }));
  });
}

/* ==========================================================================
   SLIDE 05 — RUNNER TYPE
   ========================================================================== */
function slideType(ctx, X) {
  const { W, L, P, data, state } = X;
  const T0 = L.contentTop, M = L.M;

  T(ctx, '05 — RUNNER TYPE', M, T0 + 28, { size: 22, weight: 700, family: 'mono', color: P.accent, ls: 2.8 });
  T(ctx, `${state.name || '히맨'}의 타입`, M, T0 + 112, { size: L.isStory ? 76 : 70, weight: 880, color: P.ink, ls: -1.5 });
  const hlSize = L.isStory ? 86 : 78;
  const hlY = T0 + (L.isStory ? 210 : 206);
  T(ctx, '토요일 산악형,', M, hlY, { size: hlSize, weight: 900, color: P.ink, ls: -2 });
  T(ctx, '월요일은 막달리기형', M, hlY + hlSize * 1.08, { size: hlSize, weight: 900, color: P.accent, ls: -2 });

  const cardsH = L.isStory ? 156 : 148;
  const cardsY = L.contentBottom - cardsH;
  const chartBottom = cardsY - 62;
  const chartTop = hlY + hlSize * 1.08 + (L.isStory ? 54 : 46);
  const wd = data.weekday;

  // weekday bars
  const bw0 = M, bw1 = M + 540;
  T(ctx, '요일별 활동 횟수 (러닝+하이킹)', bw0, chartTop, { size: 20, weight: 700, color: P.inkSoft });
  const maxC = Math.max.apply(null, wd.runHikeCount);
  const slot = (bw1 - bw0) / 7, barW = 44;
  const barsTop = chartTop + 16;
  const barH = chartBottom - barsTop;
  line(ctx, bw0, chartBottom, bw1, chartBottom, P.line, 2);
  wd.runHikeCount.forEach((c, i) => {
    const bx = bw0 + i * slot + (slot - barW) / 2;
    const hgt = (c / maxC) * barH;
    const hi = i === 5 || i === 0;
    const col = i === 5 ? P.accent : (i === 0 ? P.accent2 : withAlpha(P.ink, 0.17));
    rrTop(ctx, bx, chartBottom - hgt, barW, hgt, 6); ctx.fillStyle = col; ctx.fill();
    T(ctx, String(c), bx + barW / 2, chartBottom - hgt - 9, { size: 19, weight: hi ? 800 : 600, color: hi ? P.ink : P.muted, align: 'center' });
    T(ctx, wd.labels[i], bx + barW / 2, chartBottom + 30, { size: 22, weight: 700, color: hi ? P.ink : P.muted, align: 'center' });
  });

  // donut
  const donutCx = (bw1 + (W - M)) / 2;
  const donutCy = chartTop + (chartBottom - chartTop) * 0.40;
  const R = 104, r0 = 68;
  const segs = data.breakdown.sessions;
  const totalS = data.breakdown.total;
  const cols = [P.accent, P.bar2, X.kind === 'light' ? '#6FA184' : '#E8FFF0'];
  let a0 = -Math.PI / 2;
  segs.forEach((s, i) => {
    const a1 = a0 + (s.count / totalS) * Math.PI * 2;
    ctx.save();
    ctx.beginPath();
    ctx.arc(donutCx, donutCy, R, a0, a1);
    ctx.arc(donutCx, donutCy, r0, a1, a0, true);
    ctx.closePath();
    ctx.fillStyle = cols[i]; ctx.fill();
    ctx.strokeStyle = P.bg; ctx.lineWidth = 3; ctx.stroke();
    ctx.restore();
    a0 = a1;
  });
  T(ctx, String(totalS), donutCx, donutCy + 12, { size: 50, weight: 900, color: P.ink, align: 'center', ls: -1 });
  T(ctx, '기록', donutCx, donutCy + 42, { size: 19, weight: 600, color: P.muted, align: 'center' });

  const legX = donutCx - 118;
  let lyy = donutCy + R + 32;
  segs.forEach((s, i) => {
    circ(ctx, legX + 8, lyy - 6, 6, cols[i]);
    const tail = i < 2 ? `${fmt1(s.km)} km` : `${fmtInt(s.reps)}회`;
    T(ctx, `${s.label} ${s.count}${i === 2 ? '일' : '회'} · ${tail}`, legX + 24, lyy, { size: 18, weight: 600, color: P.inkSoft });
    lyy += 27;
  });
  T(ctx, `트레일 러닝 ${fmt1(data.year.trail.km)} km · 러닝의 ${data.year.trail.sharePct}%`, legX, lyy + 2, { size: 17, weight: 700, color: P.accent });

  // stat cards
  const dnf = data.races.find((r) => r.status === 'DNF');
  const satKm = wd.km[5];
  const satAvg = satKm / wd.topCount;
  const cards = [
    { label: 'MOST ACTIVE DAY', value: `${wd.top}요일 ${wd.topCount}회`, sub: `총 ${fmt1(satKm)} km · 하루 평균 ${fmt1(satAvg)} km` },
    { label: 'MONDAY RITUAL', value: `막달리기 ${data.year.makdalgi.count}회`, sub: `남산 · ${fmt1(data.year.makdalgi.km)} km · 월요일 ${wd.runHikeCount[0]}회` },
    { label: 'LONGEST ACTIVITY', value: `${dnf.distKm} km · ${Math.floor(dnf.hours)}h`, sub: `9/18 ${dnf.name} · 컷오프` },
  ];
  const cw3 = (W - 2 * M - 2 * 14) / 3;
  cards.forEach((c, i) => {
    const cx = M + i * (cw3 + 14);
    card(ctx, cx, cardsY, cw3, cardsH, P);
    T(ctx, c.label, cx + 16, cardsY + 34, { size: 13, weight: 700, family: 'mono', color: P.muted, ls: 1.3 });
    const vs = fitSize(ctx, c.value, { weight: 880, ls: -0.6 }, cw3 - 30, 28);
    T(ctx, c.value, cx + 16, cardsY + 80, { size: vs, weight: 880, color: P.accent, ls: -0.6 });
    T(ctx, c.sub, cx + 16, cardsY + 112, { size: 15, weight: 500, color: P.muted });
  });
}

/* ==========================================================================
   SLIDE 06 — PULL-UP (full-bleed matrix green)
   ========================================================================== */
function slidePullup(ctx, X) {
  const { W, L, P, data } = X;
  const T0 = L.contentTop, M = L.M;
  const strong = P.kind === 'accent' ? '#050805' : P.accent;
  const soft = P.kind === 'accent' ? 'rgba(5,8,5,0.66)' : P.muted;
  const p = data.year.pullup, all = data.year.pullupAllTime;

  T(ctx, '06 — PULL-UP', M, T0 + 28, { size: 22, weight: 700, family: 'mono', color: strong, ls: 2.8 });
  T(ctx, '그리고, 풀업', M, T0 + 112, { size: L.isStory ? 76 : 70, weight: 880, color: P.ink, ls: -1.5 });

  const base = T0 + (L.isStory ? 342 : 316);
  const gstr = fmtInt(p.reps);
  const gsize = fitSize(ctx, gstr, { weight: 900, ls: -5 }, W - 2 * M - 150, L.isStory ? 268 : 238);
  T(ctx, gstr, M - 6, base, { size: gsize, weight: 900, color: strong, ls: -5 });
  const gw = tw(ctx, gstr, { size: gsize, weight: 900, ls: -5 });
  T(ctx, '회', M + gw + 18, base, { size: L.isStory ? 96 : 86, weight: 900, color: strong });

  // 큰 숫자 쉼표(,) 꼬리가 다음 줄과 닿지 않도록: descent(238px에서 50px) + 다음 줄 ascent(31px) + 여백.
  T(ctx, `${gstr}회. 그리고 누적 10만 돌파.`, M, base + 104, { size: L.isStory ? 42 : 38, weight: 850, color: P.ink, ls: -0.5 });
  T(ctx, `${p.workouts}일 · ${fmtInt(p.sets)}세트 · 누적 ${fmtInt(all.reps)}회 (2010.08 – 2026.12)`, M, base + 150, { size: L.isStory ? 28 : 25, weight: 600, color: soft });

  const curveBottom = L.contentBottom - 4;
  const curveH = L.isStory ? 300 : 195;
  const curveTop = curveBottom - curveH;
  const barsBottom = curveTop - 74;
  const barsTitle = base + 190;
  const bTop = barsTitle + 36;

  const pm = data.pullMonthly;
  const maxRep = Math.max.apply(null, pm.map((v) => v.reps));
  const maxRepM = pm.find((v) => v.reps === maxRep);
  T(ctx, '월별 풀업 (회)', M, barsTitle, { size: 22, weight: 700, color: P.ink });
  const twTitle = tw(ctx, '월별 풀업 (회)', { size: 22, weight: 700 });
  T(ctx, `· 최고 ${maxRepM.m}월 ${fmtInt(maxRep)}회`, M + twTitle + 10, barsTitle, { size: 19, weight: 600, color: soft });
  T(ctx, data.meta.pullSource || '2010~2026.11 엑셀 정규화 + 2026.12 가민 임시', W - M, barsTitle, { size: 15, weight: 600, color: soft, align: 'right' });
  const slot = (W - 2 * M) / 12, barW = 46;
  pm.forEach((v, i) => {
    const bx = M + i * slot + (slot - barW) / 2;
    const hgt = (v.reps / maxRep) * (barsBottom - bTop);
    rrTop(ctx, bx, barsBottom - hgt, barW, hgt, 5); ctx.fillStyle = strong; ctx.fill();
    T(ctx, fmtInt(v.reps), bx + barW / 2, barsBottom - hgt - 8, { size: 17, weight: v.reps === maxRep ? 800 : 600, color: v.reps === maxRep ? P.ink : soft, align: 'center' });
    T(ctx, `${v.m}월`, bx + barW / 2, barsBottom + 26, { size: 17, weight: 600, color: soft, align: 'center' });
  });

  // cumulative all-time curve with 100,000 milestone (2010-08 ~ 2026-12, 197 months dense)
  const curve = data.pullCurve;
  const cx0 = M + 62, cx1 = W - M;
  const yMax = Math.ceil(all.reps / 25000) * 25000;
  const yOf = (v) => curveBottom - (v / yMax) * curveH;
  const n = curve.length;
  let ci = curve.findIndex((pt) => pt.cum >= 100000);
  if (ci < 0) ci = n - 1;
  let frac = 0;
  if (ci > 0) {
    const cPrev = curve[ci - 1].cum, cCur = curve[ci].cum;
    frac = cCur > cPrev ? (100000 - cPrev) / (cCur - cPrev) : 0;
  }
  const mx = cx0 + ((Math.max(0, ci - 1) + frac) / (n - 1)) * (cx1 - cx0);
  const my = yOf(100000);

  // caption row above the chart + milestone annotation at the right
  T(ctx, '전체 누적 풀업 — 2010.08 → 2026.12', M, curveTop - 12, { size: 16, weight: 600, family: 'mono', color: soft, ls: 0.8 });
  const hk = all.hundredK || {};
  const hkDate = hk.date || '2025-07-15';
  const noteSmall = `${fmtInt(hk.reps || 0)}회 · ${fmtInt(hk.sets || 0)}세트`;
  const noteMain = `${hkDate.slice(0, 4)}.${hkDate.slice(5, 7)}.${hkDate.slice(8, 10)} · 100,000 돌파`;
  const wSmall = tw(ctx, noteSmall, { size: 15, weight: 600 });
  T(ctx, noteSmall, W - M, curveTop - 12, { size: 15, weight: 600, color: soft, align: 'right' });
  T(ctx, noteMain, W - M - wSmall - 14, curveTop - 12, { size: 19, weight: 800, color: P.ink, align: 'right' });

  line(ctx, cx0, my, cx1, my, soft, 1.6, [5, 6]);
  T(ctx, '100,000', M, my + 18, { size: 15, weight: 600, family: 'mono', color: soft });
  line(ctx, cx0, curveBottom, cx1, curveBottom, P.line, 1.5);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx0, curveBottom);
  curve.forEach((pt, i) => ctx.lineTo(cx0 + (i / (curve.length - 1)) * (cx1 - cx0), yOf(pt.cum)));
  ctx.lineTo(cx1, curveBottom);
  ctx.closePath();
  ctx.fillStyle = withAlpha(strong, 0.16); ctx.fill();
  ctx.beginPath();
  curve.forEach((pt, i) => {
    const px = cx0 + (i / (curve.length - 1)) * (cx1 - cx0), py = yOf(pt.cum);
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.strokeStyle = strong; ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.restore();

  line(ctx, mx, my, mx, curveBottom, strong, 1.5, [3, 4]);
  circ(ctx, mx, my, 10, P.bg, strong, 3);
  circ(ctx, mx, my, 4.5, strong);
  T(ctx, fmtInt(all.reps), cx1, curveBottom + 22, { size: 16, weight: 800, family: 'mono', color: P.ink, align: 'right' });

  // year ticks
  ['2012-01', '2016-01', '2020-01', '2024-01'].forEach((ym) => {
    const i = curve.findIndex((pt) => pt.m === ym);
    if (i < 0) return;
    const px = cx0 + (i / (n - 1)) * (cx1 - cx0);
    line(ctx, px, curveBottom, px, curveBottom + 6, soft, 1.4);
    T(ctx, ym.slice(0, 4), px, curveBottom + 22, { size: 13, weight: 600, family: 'mono', color: soft, align: 'center' });
  });
}

/* ==========================================================================
   SLIDE 07 — 2026 RACE TIMELINE
   ========================================================================== */
function slideRaces(ctx, X) {
  const { W, L, P, data } = X;
  const T0 = L.contentTop, M = L.M;
  const races = data.races;
  const rt = data.raceTotals;

  T(ctx, '07 — RACE CALENDAR 2026', M, T0 + 28, { size: 22, weight: 700, family: 'mono', color: P.accent, ls: 2.8 });
  T(ctx, '2026 대회 타임라인', M, T0 + 112, { size: L.isStory ? 72 : 64, weight: 880, color: P.ink, ls: -1.5 });
  T(ctx, '4월의 38K부터 10월의 9PEAKS까지 — 6번의 레이스', M, T0 + 160, { size: 26, weight: 600, color: P.muted });

  const bottomH = L.isStory ? 168 : 148;
  const bottomY = L.contentBottom - bottomH;
  const tlTop = T0 + 204;
  const tlBottom = bottomY - 28;
  const gap = 8;
  const heavy = L.isStory ? 244 : 200;
  const normalH = (tlBottom - tlTop - heavy - gap * (races.length - 1)) / (races.length - 1);
  const axisX = M + 84;
  const x0c = M + 110;
  const x1 = W - M;

  line(ctx, axisX, tlTop + 6, axisX, tlBottom - 6, P.axis, 2);

  let ry = tlTop;
  races.forEach((r) => {
    const heavyRow = r.status === 'DNF';
    const hrow = heavyRow ? heavy : normalH;
    const cy = ry + hrow / 2;

    // axis node
    if (heavyRow) {
      circ(ctx, axisX, cy, 8, P.bg, P.accent, 3.4);
      line(ctx, axisX - 6, cy - 6, axisX + 6, cy + 6, P.accent, 3);
    } else {
      circ(ctx, axisX, cy, 8, P.accent);
    }
    T(ctx, r.mmdd, axisX - 22, cy + 2, { size: 21, weight: 700, family: 'mono', color: P.ink, align: 'right' });

    if (!heavyRow) {
      const pad = Math.max(8, (hrow - 60) / 2);
      const nameY = ry + pad + 24;
      T(ctx, r.name, x0c, nameY, { size: 28, weight: 800, color: P.ink, ls: -0.4 });
      const nw = tw(ctx, r.name, { size: 28, weight: 800, ls: -0.4 });
      // status pill
      const pillTxt = r.statusLabel;
      const pw = tw(ctx, pillTxt, { size: 14, weight: 700 }) + 18;
      const fillP = r.status === 'FINISH' ? withAlpha(P.accent, 0.16) : P.accent;
      fillRR(ctx, x0c + nw + 12, nameY - 24, pw, 28, 8, fillP);
      T(ctx, pillTxt, x0c + nw + 12 + pw / 2, nameY - 5, { size: 14, weight: 700, color: r.status === 'FINISH' ? P.accent : P.bg, align: 'center' });
      const meta = `${r.distKm} km · +${fmtInt(r.elevM)} m · ${r.hm}`;
      T(ctx, meta, x0c, nameY + 30, { size: 19, weight: 600, color: P.muted });
      if (r.result) {
        const mw = tw(ctx, meta, { size: 19, weight: 600 });
        T(ctx, '· ' + r.result, x0c + mw + 10, nameY + 30, { size: 18, weight: 700, color: P.accent });
      }
      // silhouette
      drawProfile(ctx, r.profile, x1 - 208, ry + pad + 4, 208, 46, P.accent, withAlpha(P.accent, 0.22));
    } else {
      const nameY = ry + 32;
      T(ctx, r.name, x0c, nameY, { size: 28, weight: 800, color: P.ink, ls: -0.4 });
      const nw = tw(ctx, r.name, { size: 28, weight: 800, ls: -0.4 });
      const pillTxt = r.statusLabel;
      const pw = tw(ctx, pillTxt, { size: 14, weight: 700 }) + 18;
      fillRR(ctx, x0c + nw + 12, nameY - 24, pw, 28, 8, P.accent);
      T(ctx, pillTxt, x0c + nw + 12 + pw / 2, nameY - 5, { size: 14, weight: 700, color: P.bg, align: 'center' });
      T(ctx, `${r.distKm} km / ${r.courseKm} km 코스 · +${fmtInt(r.elevM)} m · ${r.hm}`, x0c, nameY + 32, { size: 19, weight: 600, color: P.muted });

      // broken profile: real stop at 128.5K, cutoff line at 130.2K
      const sx = x0c, sw = x1 - x0c;
      const sy = ry + 86, sh = Math.max(44, Math.min(74, heavy - 144));
      const arr = r.profile, nn = arr.length;
      const pxt = (f) => sx + f * sw;
      const pyt = (f) => sy + sh - arr[Math.min(nn - 1, Math.round(f * (nn - 1)))] * sh;
      const stopF = r.distKmExact / r.courseKm;
      const cutF = r.cutoffKm / r.courseKm;

      // remaining (unfinished) course — faint dashed
      ctx.save();
      ctx.beginPath();
      for (let i = 0; i < nn; i++) { const px = sx + (i / (nn - 1)) * sw, py = sy + sh - arr[i] * sh; if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); }
      ctx.strokeStyle = withAlpha(P.ink, 0.28); ctx.lineWidth = 1.8; ctx.setLineDash([3, 5]); ctx.stroke();
      ctx.restore();
      line(ctx, sx, sy + sh, x1, sy + sh, withAlpha(P.ink, 0.25), 1.4, [2, 5]);

      // actually covered part — solid accent
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(sx, sy + sh);
      const nStop = Math.round(stopF * (nn - 1));
      for (let i = 0; i <= nStop; i++) { const px = sx + (i / (nn - 1)) * sw, py = sy + sh - arr[i] * sh; ctx.lineTo(px, py); }
      ctx.lineTo(pxt(stopF), sy + sh);
      ctx.closePath();
      ctx.fillStyle = withAlpha(P.accent, 0.26); ctx.fill();
      ctx.beginPath();
      for (let i = 0; i <= nStop; i++) { const px = sx + (i / (nn - 1)) * sw, py = sy + sh - arr[i] * sh; if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); }
      ctx.lineTo(pxt(stopF), pyt(stopF));
      ctx.strokeStyle = P.accent; ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.stroke();
      ctx.restore();

      // stop dot
      circ(ctx, pxt(stopF), pyt(stopF), 6, P.accent, P.bg, 2.5);
      // cutoff line
      const cxCut = pxt(cutF);
      line(ctx, cxCut, sy - 14, cxCut, sy + sh + 6, P.ink, 2, [5, 4]);
      T(ctx, `컷오프 ${r.cutoffKm}K`, cxCut + 8, sy - 16, { size: 16, weight: 800, color: P.ink });
      T(ctx, `${r.distKm}K 중단 · ${r.hm}`, pxt(stopF) - 10, sy - 16, { size: 16, weight: 700, color: P.accent, align: 'right' });

      const note = `${r.distKm}K에서 ${r.hm} 만에 멈춤 — 컷오프 M10 산림레포츠센터(${r.cutoffKm}K) 1.7 km 앞`;
      T(ctx, note, sx, sy + sh + 26, { size: 16, weight: 600, color: P.inkSoft });
      T(ctx, `FINISH ${r.courseKm}K`, x1, sy + sh + 26, { size: 15, weight: 700, family: 'mono', color: P.muted, align: 'right' });
    }
    ry += hrow + gap;
  });

  // bottom stats
  const stats = [
    { label: 'RACES', value: `${rt.count}회`, sub: `완주 ${rt.finish} · DNF ${rt.dnf}` },
    { label: 'RACE KM', value: `${fmt1(rt.km)} km`, sub: '6개 대회에서 달린 거리' },
    { label: 'RACE ELEV', value: `+${fmtInt(rt.elevM)} m`, sub: '가민 기록 합산' },
    { label: 'RACE TIME', value: `${rt.hours} h`, sub: rt.hm },
  ];
  const nextW = 268;
  const statArea = (x1 - M) - nextW - 22;
  const sw4 = statArea / 4;
  line(ctx, M, bottomY, x1, bottomY, P.line, 2);
  stats.forEach((s, i) => {
    const sx = M + i * sw4;
    T(ctx, s.label, sx, bottomY + 36, { size: 13, weight: 700, family: 'mono', color: P.muted, ls: 1.3 });
    const vs = fitSize(ctx, s.value, { weight: 880, ls: -0.6 }, sw4 - 16, 30);
    T(ctx, s.value, sx, bottomY + 76, { size: vs, weight: 880, color: P.accent, ls: -0.6 });
    T(ctx, s.sub, sx, bottomY + 104, { size: 15, weight: 500, color: P.muted });
  });
  // NEXT panel
  const nx = x1 - nextW;
  fillRR(ctx, nx, bottomY + 14, nextW, bottomH - 16, 14, P.panel);
  strokeRR(ctx, nx, bottomY + 14, nextW, bottomH - 16, 14, P.panelStroke, 1.5);
  fillRR(ctx, nx, bottomY + 14, 6, bottomH - 16, 3, P.accent);
  T(ctx, 'NEXT', nx + 26, bottomY + 48, { size: 14, weight: 700, family: 'mono', color: P.muted, ls: 2 });
  T(ctx, 'TOR330', nx + 26, bottomY + 96, { size: 43, weight: 900, color: P.accent, ls: -1.5 });
  T(ctx, 'NEXT CHAPTER · 2027', nx + 26, bottomY + 126, { size: 14, weight: 700, family: 'mono', color: P.muted, ls: 1 });
}

/* ==========================================================================
   SLIDE 08 — MY 2026 IN MOTION
   ========================================================================== */
function slideMotion(ctx, X) {
  const { W, L, P, data, state } = X;
  const T0 = L.contentTop, M = L.M;
  const y = data.year, rt = data.raceTotals;
  const dnf = data.races.find((r) => r.status === 'DNF');
  const utnp = data.races.find((r) => r.id === 'utnp');

  T(ctx, '08 — YEAR IN MOTION', M, T0 + 28, { size: 22, weight: 700, family: 'mono', color: P.accent, ls: 2.8 });
  const ts = L.isStory ? 112 : 100;
  T(ctx, 'MY 2026', M - 3, T0 + 122, { size: ts, weight: 900, color: P.ink, ls: -3 });
  T(ctx, 'IN MOTION', M - 3, T0 + 122 + ts * 0.92, { size: ts, weight: 900, color: P.accent, ls: -3 });

  const rows = [
    ['총 거리', `${fmt1(y.total.km)} km`],
    ['러닝 / 하이킹', `${fmt1(y.run.km)} / ${fmt1(y.hike.km)} km`],
    ['상승고도', `+${fmtInt(y.total.elevM)} m`],
    ['활동 / 활동일', `${y.total.count}회 / ${y.activeDays}일`],
    ['풀업', `${fmtInt(y.pullup.reps)}회 · ${y.pullup.workouts}일`],
    ['대회', `${rt.count}회 · ${fmt1(rt.km)} km`],
    ['대표 대회', `${utnp.short} · ${utnp.distKm} km · ${utnp.hm}`],
    ['최장 활동', `${dnf.distKm} km · ${dnf.hm} · 장수 100M`],
    ['타입', '토요일 산악형 · 월요일 막달리기형'],
  ];
  const tableTop = T0 + 122 + ts * 0.92 + 50;
  const nextBase = L.contentBottom;
  const tagBase = nextBase - 54;
  const ruleY = tagBase - 96;
  const rowH = (ruleY - 22 - tableTop) / rows.length;
  const labSize = L.isStory ? 24 : 22;
  const valSize = L.isStory ? 31 : 29;

  rows.forEach((r, i) => {
    const by = tableTop + i * rowH + rowH * 0.62;
    T(ctx, r[0], M, by, { size: labSize, weight: 600, color: P.muted });
    T(ctx, r[1], W - M, by, { size: valSize, weight: 750, color: P.ink, align: 'right', ls: -0.3 });
    const lw = tw(ctx, r[0], { size: labSize, weight: 600 });
    const vw = tw(ctx, r[1], { size: valSize, weight: 750, ls: -0.3 });
    const lx0 = M + lw + 16, lx1 = W - M - vw - 16;
    if (lx1 - lx0 > 30) line(ctx, lx0, by - 8, lx1, by - 8, withAlpha(P.ink, 0.22), 2, [2, 8]);
  });
  line(ctx, M, ruleY, W - M, ruleY, P.line, 2);

  fillRR(ctx, M, tagBase - 86, 96, 6, 3, P.accent);
  const tagSize = fitSize(ctx, state.tagline || '2027, KEEP GOING.', { weight: 900, ls: -2 }, W - 2 * M + 6, L.isStory ? 100 : 86);
  T(ctx, state.tagline || '2027, KEEP GOING.', M - 3, tagBase, { size: tagSize, weight: 900, color: P.ink, ls: -2 });
  T(ctx, data.defaults.next, M, nextBase, { size: 25, weight: 700, family: 'mono', color: P.accent, ls: 2 });
}

/* ==========================================================================
   Master draw
   ========================================================================== */
const DRAW = [slideCover, slideNumbers, slideMonthly, slideMap, slideType, slidePullup, slideRaces, slideMotion];

function drawSlide(ctx, idx, W, H, ratio) {
  const theme = THEMES[state.theme] || THEMES.editorial;
  const kind = theme.kinds[idx];
  const P = PAL[kind];
  const L = getLayout(W, H);
  const X = { W, H, ratio: ratio || state.ratio, L, P, kind, idx, data: DATA, state };

  ctx.save();
  drawBackground(ctx, X);
  ctx.restore();

  ctx.save();
  DRAW[idx](ctx, X);
  ctx.restore();

  ctx.save();
  drawChrome(ctx, X);
  ctx.restore();
}

function renderCanvasAt(idx, ratio) {
  const d = dims(ratio);
  const c = document.createElement('canvas');
  c.width = d.W; c.height = d.H;
  const ctx = c.getContext('2d');
  drawSlide(ctx, idx, d.W, d.H, ratio);
  return c;
}

/* ==========================================================================
   Export (PNG + ZIP via built-in store-mode ZIP writer)
   ========================================================================== */
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(u8) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < u8.length; i++) c = CRC_TABLE[(c ^ u8[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
function makeZip(entries) {
  const enc = new TextEncoder();
  const chunks = [];
  const central = [];
  let offset = 0;
  const now = new Date();
  const dosTime = ((now.getHours() & 31) << 11) | ((now.getMinutes() & 63) << 5) | ((now.getSeconds() / 2) & 31);
  const dosDate = (((now.getFullYear() - 1980) & 127) << 9) | (((now.getMonth() + 1) & 15) << 5) | (now.getDate() & 31);
  entries.forEach((e) => {
    const nameB = enc.encode(e.name);
    const crc = crc32(e.data);
    const size = e.data.length;
    const lh = new Uint8Array(30 + nameB.length);
    const dv = new DataView(lh.buffer);
    dv.setUint32(0, 0x04034b50, true);
    dv.setUint16(4, 20, true); dv.setUint16(6, 0x0800, true); dv.setUint16(8, 0, true);
    dv.setUint16(10, dosTime, true); dv.setUint16(12, dosDate, true);
    dv.setUint32(14, crc, true); dv.setUint32(18, size, true); dv.setUint32(22, size, true);
    dv.setUint16(26, nameB.length, true); dv.setUint16(28, 0, true);
    lh.set(nameB, 30);
    chunks.push(lh, e.data);
    central.push({ nameB, crc, size, offset });
    offset += lh.length + size;
  });
  const cdStart = offset;
  let cdSize = 0;
  central.forEach((c) => {
    const cd = new Uint8Array(46 + c.nameB.length);
    const dv = new DataView(cd.buffer);
    dv.setUint32(0, 0x02014b50, true);
    dv.setUint16(4, 20, true); dv.setUint16(6, 20, true); dv.setUint16(8, 0x0800, true); dv.setUint16(10, 0, true);
    dv.setUint16(12, dosTime, true); dv.setUint16(14, dosDate, true);
    dv.setUint32(16, c.crc, true); dv.setUint32(20, c.size, true); dv.setUint32(24, c.size, true);
    dv.setUint16(28, c.nameB.length, true); dv.setUint16(30, 0, true); dv.setUint16(32, 0, true);
    dv.setUint16(34, 0, true); dv.setUint16(36, 0, true); dv.setUint32(38, 0, true); dv.setUint32(42, c.offset, true);
    cd.set(c.nameB, 46);
    chunks.push(cd);
    cdSize += cd.length;
  });
  const eocd = new Uint8Array(22);
  const dv = new DataView(eocd.buffer);
  dv.setUint32(0, 0x06054b50, true); dv.setUint16(4, 0, true); dv.setUint16(6, 0, true);
  dv.setUint16(8, central.length, true); dv.setUint16(10, central.length, true);
  dv.setUint32(12, cdSize, true); dv.setUint32(16, cdStart, true); dv.setUint16(20, 0, true);
  chunks.push(eocd);
  return new Blob(chunks, { type: 'application/zip' });
}

function canvasBlob(c) {
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('toBlob failed'))), 'image/png'));
}
function fileBase(idx, ratio) {
  const r = ratio === 'story' ? '9x16' : '4x5';
  return `heman-wrapped-2026-${SLIDES[idx].file}-${r}`;
}
function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; a.rel = 'noopener';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 6000);
}
function setStatus(html) { const el = $('#status'); if (el) el.innerHTML = html; }

async function exportOne() {
  const c = renderCanvasAt(state.idx, state.ratio);
  const blob = await canvasBlob(c);
  downloadBlob(blob, fileBase(state.idx, state.ratio) + '.png');
  setStatus(`<b>${SLIDES[state.idx].label}</b> PNG 저장 완료 (${c.width}×${c.height})`);
}

async function exportZip(ratio) {
  const btn = ratio === 'story' ? $('#btnZipStory') : $('#btnZipFeed');
  const all = [$('#btnZipFeed'), $('#btnZipStory'), $('#btnOne')];
  all.forEach((b) => { if (b) b.disabled = true; });
  try {
    const entries = [];
    for (let i = 0; i < SLIDES.length; i++) {
      setStatus(`8장 렌더링 중… ${i + 1} / 8`);
      await new Promise((r) => setTimeout(r, 10));
      const c = renderCanvasAt(i, ratio);
      const blob = await canvasBlob(c);
      const buf = new Uint8Array(await blob.arrayBuffer());
      entries.push({ name: fileBase(i, ratio) + '.png', data: buf });
    }
    const zip = makeZip(entries);
    downloadBlob(zip, `heman-wrapped-2026-${ratio === 'story' ? '9x16' : '4x5'}.zip`);
    setStatus(`전체 8장 ZIP 저장 완료 — ${ratio === 'story' ? '9:16 1080×1920' : '4:5 1080×1350'}`);
  } catch (err) {
    setStatus('ZIP 생성 실패: ' + (err && err.message ? err.message : err));
  } finally {
    all.forEach((b) => { if (b) b.disabled = false; });
  }
}

/* ==========================================================================
   UI
   ========================================================================== */
let saveTimer = null;
let renderTimer = null;

function persist() {
  try {
    localStorage.setItem('heman-wrapped-2026', JSON.stringify({ ratio: state.ratio, theme: state.theme, name: state.name, handle: state.handle, tagline: state.tagline }));
  } catch (e) { /* ignore */ }
}

function renderStage() {
  const stage = $('#stage');
  const d = dims(state.ratio);
  stage.width = d.W; stage.height = d.H;
  const ctx = stage.getContext('2d');
  drawSlide(ctx, state.idx, d.W, d.H, state.ratio);
  $('#counter').textContent = `${pad2(state.idx + 1)} / 08`;
  $('#slideName').textContent = SLIDES[state.idx].label;
  $('#oneSize').textContent = `${d.W}×${d.H}`;
  document.querySelectorAll('.thumb').forEach((el, i) => el.classList.toggle('on', i === state.idx));
}

function buildThumbs() {
  const box = $('#thumbs');
  box.innerHTML = '';
  const d = dims(state.ratio);
  SLIDES.forEach((s, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'thumb' + (i === state.idx ? ' on' : '');
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-label', `${pad2(i + 1)} ${s.label}`);
    const c = document.createElement('canvas');
    const twd = 216, tht = Math.round((twd * d.H) / d.W);
    c.width = twd; c.height = tht;
    const cctx = c.getContext('2d');
    cctx.save();
    cctx.scale(twd / d.W, tht / d.H);
    drawSlide(cctx, i, d.W, d.H, state.ratio);
    cctx.restore();
    b.appendChild(c);
    const sp = document.createElement('span');
    sp.textContent = pad2(i + 1);
    b.appendChild(sp);
    b.addEventListener('click', () => setSlide(i));
    box.appendChild(b);
  });
}

function renderAll() {
  renderStage();
  buildThumbs();
}
function scheduleRender() {
  clearTimeout(renderTimer);
  renderTimer = setTimeout(renderAll, 60);
}

function setSlide(i) {
  state.idx = ((i % SLIDES.length) + SLIDES.length) % SLIDES.length;
  renderStage();
  persist();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function syncControls() {
  document.querySelectorAll('#ratioSeg button').forEach((b) => b.classList.toggle('on', b.dataset.ratio === state.ratio));
  document.querySelectorAll('#themeSeg button').forEach((b) => b.classList.toggle('on', b.dataset.theme === state.theme));
  const fn = $('#fName'), fh = $('#fHandle'), ft = $('#fTag');
  if (fn) fn.value = state.name;
  if (fh) fh.value = state.handle;
  if (ft) ft.value = state.tagline;
}

function bindUI() {
  document.querySelectorAll('#ratioSeg button').forEach((b) => {
    b.addEventListener('click', () => {
      if (state.ratio === b.dataset.ratio) return;
      state.ratio = b.dataset.ratio;
      syncControls(); persist(); renderAll();
    });
  });
  document.querySelectorAll('#themeSeg button').forEach((b) => {
    b.addEventListener('click', () => {
      if (state.theme === b.dataset.theme) return;
      state.theme = b.dataset.theme;
      syncControls(); persist(); renderAll();
    });
  });
  const fn = $('#fName'), fh = $('#fHandle'), ft = $('#fTag');
  fn.addEventListener('input', () => { state.name = fn.value; persist(); scheduleRender(); });
  fh.addEventListener('input', () => { state.handle = fh.value; persist(); scheduleRender(); });
  ft.addEventListener('input', () => { state.tagline = ft.value; persist(); scheduleRender(); });

  $('#prevBtn').addEventListener('click', () => setSlide(state.idx - 1));
  $('#nextBtn').addEventListener('click', () => setSlide(state.idx + 1));
  $('#btnOne').addEventListener('click', () => { exportOne().catch((e) => setStatus('PNG 저장 실패: ' + e.message)); });
  $('#btnZipFeed').addEventListener('click', () => exportZip('feed'));
  $('#btnZipStory').addEventListener('click', () => exportZip('story'));

  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if (e.key === 'ArrowLeft') setSlide(state.idx - 1);
    else if (e.key === 'ArrowRight') setSlide(state.idx + 1);
  });

  // swipe on stage
  const box = document.querySelector('.stageBox');
  let sx = 0, sy = 0, tracking = false;
  box.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1) return;
    sx = e.touches[0].clientX; sy = e.touches[0].clientY; tracking = true;
  }, { passive: true });
  box.addEventListener('touchend', (e) => {
    if (!tracking) return; tracking = false;
    const t = e.changedTouches[0];
    const dx = t.clientX - sx, dy = t.clientY - sy;
    if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.4) setSlide(state.idx + (dx < 0 ? 1 : -1));
  }, { passive: true });
  // pointer swipe (desktop trackpads)
  let px0 = null;
  box.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') px0 = e.clientX; });
  box.addEventListener('pointerup', (e) => {
    if (px0 == null) return;
    const dx = e.clientX - px0; px0 = null;
    if (Math.abs(dx) > 60) setSlide(state.idx + (dx < 0 ? 1 : -1));
  });
}

async function loadFonts() {
  if (!document.fonts) return;
  try {
    await Promise.all([
      document.fonts.load('500 20px Pretendard', '가나다 히맨 2026'),
      document.fonts.load('700 20px Pretendard', '가나다 히맨 2026'),
      document.fonts.load('800 20px Pretendard', '가나다 히맨 2026'),
      document.fonts.load('900 20px Pretendard', '가나다 히맨 2026'),
      document.fonts.load('600 20px "JetBrains Mono"', '0123456789'),
      document.fonts.load('700 20px "JetBrains Mono"', '0123456789'),
    ]);
    await document.fonts.ready;
  } catch (e) { /* fall back to system fonts */ }
}

async function init() {
  try {
    const res = await fetch(DATA_URL, { cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    DATA = await res.json();
  } catch (err) {
    setStatus(`데이터를 불러오지 못했어요 (${err.message}). 로컬 서버로 열어 주세요.`);
    document.body.insertAdjacentHTML('afterbegin', '<div style="padding:20px;color:#ff6b6b;font-family:sans-serif">wrapped-data.json 로드 실패: ' + err.message + '</div>');
    throw err;
  }
  const d = DATA.defaults || {};
  state.name = d.name || state.name;
  state.handle = d.handle || state.handle;
  state.tagline = d.tagline || state.tagline;
  try {
    const saved = JSON.parse(localStorage.getItem('heman-wrapped-2026') || 'null');
    if (saved) {
      if (saved.ratio === 'feed' || saved.ratio === 'story') state.ratio = saved.ratio;
      if (saved.theme && THEMES[saved.theme]) state.theme = saved.theme;
      if (typeof saved.name === 'string' && saved.name) state.name = saved.name;
      if (typeof saved.handle === 'string') state.handle = saved.handle;
      if (typeof saved.tagline === 'string' && saved.tagline) state.tagline = saved.tagline;
    }
  } catch (e) { /* ignore */ }

  await loadFonts();
  syncControls();
  bindUI();
  renderAll();

  window.__WRAPPED = {
    ready: true, state, DATA, SLIDES, THEMES, PAL,
    renderCanvasAt, drawSlide, setSlide, renderAll,
    exportOne, exportZip, makeZip,
  };
}

init().catch((e) => { console.error(e); });
