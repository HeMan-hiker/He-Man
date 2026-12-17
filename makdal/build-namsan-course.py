#!/usr/bin/env python3
"""남산 막달리기 GPX → 앱 내장용 경량 JSON (포인트 ~200개, 거리·상승고도 계산)

입력: downloads/activity_25391562012-2.gpx (Garmin Connect GPX, 2026-12-14 남산 막달리기)
      → 원본 사본은 work/makdal-gpx/namsan-makdal-2026-12-14.gpx 에 보관합니다.
        (공개 저장소에는 올리지 않습니다 — GPX 원본에는 초 단위 시각·심박·케이던스가 함께 들어 있습니다)
출력: work/gh-heman/makdal/namsan-makdal.json (경량 포인트)
      work/gh-heman/makdal/namsan-makdal.js  (index.html 에 붙일 상수)
"""
import json, math, os, re, sys

SRC = "downloads/activity_25391562012-2.gpx"
OUT_DIR = "work/gh-heman/makdal"
TARGET_PTS = 200

def parse(path):
    txt = open(path, "r", encoding="utf-8").read()
    pts = []
    for m in re.finditer(r'<trkpt[^>]*lat="([-0-9.]+)"[^>]*lon="([-0-9.]+)"[^>]*>(.*?)</trkpt>', txt, re.S):
        lat = float(m.group(1)); lon = float(m.group(2))
        em = re.search(r"<ele>([-0-9.]+)</ele>", m.group(3))
        ele = float(em.group(1)) if em else None
        pts.append((lat, lon, ele))
    return pts

def hav(a, b):
    R = 6371008.8
    la1, lo1 = math.radians(a[0]), math.radians(a[1])
    la2, lo2 = math.radians(b[0]), math.radians(b[1])
    dla = la2 - la1; dlo = lo2 - lo1
    h = math.sin(dla / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin(dlo / 2) ** 2
    return 2 * R * math.asin(math.sqrt(h))

def dist_m(pts):
    return sum(hav(pts[i], pts[i + 1]) for i in range(len(pts) - 1))

def gain_m(pts, smooth=5, thr=1.0):
    """고도 노이즈를 5점 이동평균으로 누른 뒤, 1m 이상 움직인 구간의 증가분만 누적.
    (같은 방식으로 업로드한 GPX도 계산 → Garmin 총 상승 233m 과 2m 차이)"""
    ele = [p[2] if p[2] is not None else 0.0 for p in pts]
    n = len(ele)
    sm = []
    for i in range(n):
        a = max(0, i - smooth // 2); b = min(n, i + smooth // 2 + 1)
        sm.append(sum(ele[a:b]) / (b - a))
    g = 0.0
    prev = sm[0]
    for i in range(1, n):
        d = sm[i] - prev
        if abs(d) >= thr:
            if d > 0:
                g += d
            prev = sm[i]
    return g

def perp(p, a, b):
    """점 p 에서 선분 ab 까지의 거리(m) — 등장방형 근사."""
    if a == b:
        return hav(p, a)
    kx = math.cos(math.radians((a[0] + b[0]) / 2))
    ax, ay = a[1] * kx, a[0]
    bx, by = b[1] * kx, b[0]
    px, py = p[1] * kx, p[0]
    dx, dy = bx - ax, by - ay
    if dx == 0 and dy == 0:
        return hav(p, a)
    t = ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)
    t = max(0.0, min(1.0, t))
    cx, cy = ax + t * dx, ay + t * dy
    return hav((py, px / kx), (cy, cx / kx))

def dp(pts, eps):
    if len(pts) < 3:
        return pts
    keep = [False] * len(pts)
    keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        i, j = stack.pop()
        if j <= i + 1:
            continue
        dmax, idx = -1.0, None
        for k in range(i + 1, j):
            d = perp(pts[k], pts[i], pts[j])
            if d > dmax:
                dmax, idx = d, k
        if idx is not None and dmax > eps:
            keep[idx] = True
            stack.append((i, idx)); stack.append((idx, j))
    return [pts[i] for i in range(len(pts)) if keep[i]]

def main():
    raw = parse(SRC)
    print("원본 포인트:", len(raw))
    d = dist_m(raw) / 1000.0
    g = gain_m(raw)
    print("원본 거리 %.3f km · 상승(단순누적) %.1f m" % (d, g))
    for sm in (1, 3, 5, 7, 9, 11):
        print("  smooth=%2d → 상승 %.1f m" % (sm, gain_m(raw, smooth=sm)))

    # 목표 포oint 수에 맞춰 epsilon 이분 탐색
    lo, hi = 0.5, 200.0
    best = raw
    for _ in range(40):
        mid = (lo + hi) / 2
        s = dp(raw, mid)
        if len(s) > TARGET_PTS:
            lo = mid
        else:
            hi = mid
            best = s
    s = best
    print("단순화 포인트:", len(s), "· 거리 %.3f km (원본 대비 %.2f%%, 오차 %.0f m)" % (
        dist_m(s) / 1000.0, dist_m(s) / dist_m(raw) * 100, dist_m(s) - dist_m(raw)))
    print("단순화 후 상승 %.1f m" % gain_m(s))

    # 최종 값: 거리·상승은 원본 트랙 기준
    dist_km = round(d, 2)
    gain = int(round(g))

    pts = [[round(p[0], 6), round(p[1], 6), int(round(p[2] or 0))] for p in s]
    obj = {
        "fileName": os.path.basename(SRC),
        "label": "남산 막달리기",
        "source": "Garmin Connect · 2026-12-14 19:41 (9.75km / 상승 233m)",
        "distKm": dist_km,
        "gainM": gain,
        "start": pts[0],
        "end": pts[-1],
        "pts": pts,
    }
    os.makedirs(OUT_DIR, exist_ok=True)
    with open(os.path.join(OUT_DIR, "namsan-makdal.json"), "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, separators=(",", ":"))

    # index.html 에 붙일 JS 상수 (줄바꿈 최소)
    blocks = []
    line = []
    for p in pts:
        line.append("[%s,%s,%s]" % (p[0], p[1], p[2]))
        if len(line) == 10:
            blocks.append(",".join(line)); line = []
    if line:
        blocks.append(",".join(line))
    js = "  var NAMSAN_COURSE = {\n"
    js += "    key: \"namsan-2026-12-14\",\n"
    js += "    fileName: \"activity_25391562012-2.gpx\",\n"
    js += "    label: \"남산 막달리기 · 2026-12-14\",\n"
    js += "    distKm: %s,\n    gainM: %d,\n" % (dist_km, gain)
    js += "    pts: [\n"
    js += ",\n".join("      " + b for b in blocks)
    js += "\n    ]\n  };\n"
    with open(os.path.join(OUT_DIR, "namsan-makdal.js"), "w", encoding="utf-8") as f:
        f.write(js)
    print("JSON:", len(json.dumps(obj, separators=(",", ":"))), "bytes · JS:", len(js), "bytes")

if __name__ == "__main__":
    main()
