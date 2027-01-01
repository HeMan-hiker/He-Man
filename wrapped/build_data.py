#!/usr/bin/env python3
"""HE-MAN WRAPPED 2026 — build wrapped-data.json from the nightly-synced Garmin dashboard.

Source of truth: work/gh-heman/garmin/index.html (RAW activities, PULL workouts)
and work/gh-heman/garmin/widget-summary.json (nightly summary, updated 2026-12-28 23:38 KST).

Run:  python3 build_data.py            (from this directory)
"""
import json
import math
import re
import datetime
from collections import defaultdict, Counter
from pathlib import Path

HERE = Path(__file__).resolve().parent
GARMIN_HTML = (HERE.parent / "garmin" / "index.html").read_text(encoding="utf-8")
SUMMARY = json.loads((HERE.parent / "garmin" / "widget-summary.json").read_text(encoding="utf-8"))


def grab(name):
    m = re.search(r"var " + name + r" = ", GARMIN_HTML)
    obj, _ = json.JSONDecoder().raw_decode(GARMIN_HTML[m.end():])
    return obj


TYPES = grab("TYPES")
RAW = grab("RAW")
PULL = grab("PULL")
T = {i: t for i, t in enumerate(TYPES)}


def acts(year_prefix="2026"):
    out = []
    for r in RAW:
        d, ti, name, km, h, e, hr, mx, cal, st, vo2, aid, race = r
        if not d.startswith(year_prefix):
            continue
        tp = T[ti]
        out.append(dict(
            d=d, cat=tp["c"], sub=tp.get("s", ""), tl=tp["l"], tk=tp["k"], n=name,
            km=float(km), h=float(h), e=float(e), hr=hr, mx=mx, cal=cal, st=st,
            aid=aid, race=int(race or 0),
        ))
    return out


Y26 = acts("2026")
ALL = acts("")  # every year
RUN = [a for a in Y26 if a["cat"] == "run"]
HIKE = [a for a in Y26 if a["cat"] == "hike"]
OTHER = [a for a in Y26 if a["cat"] == "other"]
EXCLUDED = [a for a in Y26 if a["cat"] == "ex"]
PULLW26 = [w for w in PULL["workouts"] if w["d"].startswith("2026")]

# ---------------------------------------------------------------- totals
run_km = round(sum(a["km"] for a in RUN), 1)
hike_km = round(sum(a["km"] for a in HIKE), 1)
tot_km = round(sum(a["km"] for a in RUN) + sum(a["km"] for a in HIKE), 1)
tot_elev = round(sum(a["e"] for a in RUN) + sum(a["e"] for a in HIKE))
tot_min = round(sum(a["h"] for a in RUN) * 60 + sum(a["h"] for a in HIKE) * 60)

# ---------------------------------------------------------------- heatmap
daily_km = defaultdict(float)
for a in RUN + HIKE:
    daily_km[a["d"]] += a["km"]
pull_days = set(w["d"] for w in PULLW26)
active_days = set(a["d"] for a in Y26 if a["cat"] != "ex")
runhike_days = set(a["d"] for a in RUN + HIKE)

MONTH_LABELS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"]
MONTH_KO = ["1월", "2월", "3월", "4월", "5월", "6월", "7월", "8월", "9월", "10월", "11월", "12월"]

import calendar
month_lengths = [calendar.monthrange(2026, m)[1] for m in range(1, 13)]
assert month_lengths == [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31], month_lengths

heat_days = []
tier_counts = Counter()
d0 = datetime.date(2026, 1, 1)
for i in range(365):
    dd = (d0 + datetime.timedelta(days=i)).isoformat()
    km = daily_km.get(dd, 0.0)
    if km >= 50:
        tier = 4
    elif km >= 15:
        tier = 3
    elif dd in runhike_days:
        tier = 2
    elif dd in pull_days:
        tier = 1
    else:
        tier = 0
    tier_counts[tier] += 1
    heat_days.append({"d": dd, "km": round(km, 1), "kmExact": round(km, 4), "tier": tier})

# ---------------------------------------------------------------- monthly
mo = {}
for m in range(1, 13):
    key = f"2026-{m:02d}"
    r = [a for a in RUN if a["d"][5:7] == f"{m:02d}"]
    h = [a for a in HIKE if a["d"][5:7] == f"{m:02d}"]
    pm = PULL["by_month"].get(key, {"n": 0, "sets": 0, "reps": 0})
    mo[m] = dict(
        m=m, label=MONTH_LABELS[m - 1], ko=MONTH_KO[m - 1],
        runKmExact=round(sum(a["km"] for a in r), 4),
        hikeKmExact=round(sum(a["km"] for a in h), 4),
        runElevExact=round(sum(a["e"] for a in r), 2),
        hikeElevExact=round(sum(a["e"] for a in h), 2),
        minutesExact=round(sum(a["h"] for a in r) * 60 + sum(a["h"] for a in h) * 60, 2),
        count=len(r) + len(h), runCount=len(r), hikeCount=len(h),
        activeDays=sum(1 for d in active_days if int(d[5:7]) == m),
        runHikeDays=sum(1 for d in runhike_days if int(d[5:7]) == m),
        pullDays=sum(1 for d in pull_days if int(d[5:7]) == m),
        pullWorkouts=pm.get("sessions", pm["n"]), pullSets=pm["sets"], pullReps=pm["reps"],
    )

# largest-remainder rounding of monthly total km so the displayed labels sum EXACTLY to 2,550.3
exact_tot = [mo[m]["runKmExact"] + mo[m]["hikeKmExact"] for m in range(1, 13)]
tenths = [x * 10 for x in exact_tot]
floors = [int(math.floor(t + 1e-9)) for t in tenths]
target = int(round(tot_km * 10))
left = target - sum(floors)
order = sorted(range(12), key=lambda i: (tenths[i] - floors[i]), reverse=True)
add = set(order[:left]) if left > 0 else set()
for i in range(12):
    mo[i + 1]["km"] = round((floors[i] + (1 if i in add else 0)) / 10, 1)
    mo[i + 1]["kmRawRounded"] = round(exact_tot[i], 1)
# run / hike split labels (1 decimal, natural rounding), keep exact share
for m in range(1, 13):
    mo[m]["runKm"] = round(mo[m]["runKmExact"], 1)
    mo[m]["hikeKm"] = round(mo[m]["hikeKmExact"], 2)
    mo[m]["elevM"] = round(mo[m]["runElevExact"] + mo[m]["hikeElevExact"])
    mo[m]["minutes"] = round(mo[m]["minutesExact"])

monthly = [mo[m] for m in range(1, 13)]

best_month = max(monthly, key=lambda x: x["kmExact"] if "kmExact" in x else x["runKmExact"] + x["hikeKmExact"])
best_elev_month = max(monthly, key=lambda x: x["elevM"])
h1 = sum(mo[m]["runKmExact"] + mo[m]["hikeKmExact"] for m in range(1, 7))
h2 = sum(mo[m]["runKmExact"] + mo[m]["hikeKmExact"] for m in range(7, 13))
year_summary = dict(
    monthlyAvgKm=round(tot_km / 12, 1),
    h2SharePct=round(h2 / (h1 + h2) * 100, 1),
    h2Km=round(h2, 1),
    bestMonth=dict(m=best_month["m"], label=best_month["label"], km=best_month["km"]),
    bestElevMonth=dict(m=best_elev_month["m"], label=best_elev_month["label"], elevM=best_elev_month["elevM"]),
    worstMonth=dict(m=min(monthly, key=lambda x: x["runKmExact"] + x["hikeKmExact"])["m"],
                    km=min(monthly, key=lambda x: x["runKmExact"] + x["hikeKmExact"])["km"]),
)

# ---------------------------------------------------------------- weekday
WD = ["월", "화", "수", "목", "금", "토", "일"]
wd_cnt = [0] * 7
wd_km = [0.0] * 7
wd_hours = [0.0] * 7
wd_pull = [0] * 7
for a in RUN + HIKE:
    w = datetime.date.fromisoformat(a["d"]).weekday()
    wd_cnt[w] += 1
    wd_km[w] += a["km"]
    wd_hours[w] += a["h"]
for d in pull_days:
    wd_pull[datetime.date.fromisoformat(d).weekday()] += 1

# ---------------------------------------------------------------- streaks
def longest_streak(dates):
    ds = sorted(datetime.date.fromisoformat(x) for x in dates)
    best = 1
    cur = 1
    best_end = ds[0]
    for i in range(1, len(ds)):
        if (ds[i] - ds[i - 1]).days == 1:
            cur += 1
        else:
            cur = 1
        if cur > best:
            best = cur
            best_end = ds[i]
    return best, best_end.isoformat(), (best_end - datetime.timedelta(days=best - 1)).isoformat()


st_rh = longest_streak(runhike_days)
st_any = longest_streak(active_days | pull_days)

# ---------------------------------------------------------------- trail / makdalgi / breakdown
TRAIL = [a for a in RUN if a["sub"] == "trail"]
MAK = [a for a in Y26 if "막달리기" in a["n"]]
trail = dict(count=len(TRAIL), km=round(sum(a["km"] for a in TRAIL), 1),
             elevM=round(sum(a["e"] for a in TRAIL)),
             sharePct=round(sum(a["km"] for a in TRAIL) / run_km * 100, 1))
makdalgi = dict(count=len(MAK), km=round(sum(a["km"] for a in MAK), 1),
                elevM=round(sum(a["e"] for a in MAK)),
                allMonday=all(datetime.date.fromisoformat(a["d"]).weekday() == 0 for a in MAK))

# ---------------------------------------------------------------- all-time pull-up curve
# 확정 기준(2026-12-29): 2010-08-29~2026-11-30 엑셀 WEIGHT_DATA(PULL UP 13,773세트) + 2026-12 가민 7건(6일, SEATED ROW 60회 포함)
# pullCurve는 2010-08 ~ 2026-12 구간을 빠진 달 0으로 채운 월별 누적 곡선(197개월)
by_month = PULL["by_month"]

def _month_span(start, end):
    y, m = map(int, start.split("-"))
    ey, em = map(int, end.split("-"))
    out = []
    while (y, m) <= (ey, em):
        out.append(f"{y:04d}-{m:02d}")
        m += 1
        if m == 13:
            y += 1
            m = 1
    return out

CURVE_START, CURVE_END = "2010-08", "2026-12"
pull_curve = []
cum = 0
for k in _month_span(CURVE_START, CURVE_END):
    r = by_month.get(k, {}).get("reps", 0)
    cum += r
    pull_curve.append({"m": k, "reps": r, "cum": cum})
assert all(k in [p["m"] for p in pull_curve] for k in by_month), "by_month month outside curve span"
assert cum == PULL["totals"]["reps"] == 118627, cum
assert pull_curve[0]["m"] == CURVE_START and pull_curve[-1]["m"] == CURVE_END

# exact 100k crossing inside the day log (엑셀 일별 기록 → 2025-07-15)
ws_sorted = sorted(PULL["workouts"], key=lambda w: (w["d"], w["id"]))
c = 0
cross = None
for w in ws_sorted:
    before = c
    c += w["reps"]
    if before < 100000 <= c:
        cross = dict(date=w["d"], name=w["n"], before=before, after=c, reps=w["reps"], sets=w["sets"])
        break
assert cross and cross["date"] == "2025-07-15", cross
assert cross["before"] == 99916 and cross["after"] == 100141, cross

# 2026 monthly pull-up
pull_monthly = [{"m": m, "label": MONTH_LABELS[m - 1], "reps": mo[m]["pullReps"],
                 "sets": mo[m]["pullSets"], "workouts": mo[m]["pullWorkouts"],
                 "days": mo[m]["pullDays"]} for m in range(1, 13)]

# ---------------------------------------------------------------- races (verified against Garmin activities)
def find_activity(day, name_part):
    for a in Y26:
        if a["d"] == day and name_part.lower() in a["n"].lower():
            return a
    raise KeyError((day, name_part))


def fmt_time(hours):
    total = int(round(hours * 3600))
    h, rem = divmod(total, 3600)
    m, s = divmod(rem, 60)
    return f"{h}:{m:02d}:{s:02d}"


def fmt_hm(hours):
    total = int(round(hours * 60))
    h, m = divmod(total, 60)
    return f"{h}h {m:02d}m"


def silhouette(seed, n=44):
    """Deterministic decorative elevation silhouette (0..1) shaped by a seeded wave."""
    out = []
    for i in range(n):
        t = i / (n - 1)
        v = (0.52 + 0.28 * math.sin(t * math.pi * 2.3 + seed * 0.7)
             + 0.16 * math.sin(t * math.pi * 6.1 + seed * 1.9)
             + 0.10 * math.sin(t * math.pi * 11.7 + seed * 2.3))
        edge = min(1.0, min(t, 1 - t) * 9 + 0.12)
        out.append(round(max(0.04, min(1.0, v * edge + 0.06)), 3))
    # place the peak near the middle: scale so max = 1
    mx = max(out)
    return [round(x / mx, 3) for x in out]


RACE_DEFS = [
    dict(id="jts38", date="2026-04-04", match="JANGSU TRAIL RACE SPRING 38-P",
         name="장수트레일레이스 봄 38K-P", short="장수 트레일 봄", tag="38K-P",
         status="FINISH", statusLabel="완주", extra="",
         officialKm=None, officialElev=None, officialTime=None, result=""),
    dict(id="night28", date="2026-07-18", match="KOREA NIGHT RUN 28K",
         name="코리아 나이트런 28K", short="코리아 나이트런", tag="28K",
         status="FINISH", statusLabel="완주", extra="",
         officialKm=None, officialElev=None, officialTime=None, result=""),
    dict(id="jtr100m", date="2026-09-18", match="2026 JANGSU TRAIL RACE 100M",
         name="장수트레일레이스 100M", short="장수 트레일 100M", tag="JTR Miler",
         status="DNF", statusLabel="DNF · 컷오프", extra="130.2K 컷오프",
         officialKm=168.6, officialElev=10760, officialTime=None, result="",
         cutoffKm=130.2, cutoffCP="M10 산림레포츠센터"),
    dict(id="roka", date="2026-10-03", match="ROKA TRAIL",
         name="ROKA 트레일러닝", short="ROKA 트레일", tag="ROKA TRAIL",
         status="FINISH", statusLabel="완주", extra="",
         officialKm=None, officialElev=None, officialTime=None, result=""),
    dict(id="buldak", date="2026-10-24", match="BULDAK BURNING TRAIL RUN 23K",
         name="불닭버닝트레일런 23K", short="불닭버닝트레일런", tag="23K",
         status="FINISH", statusLabel="완주", extra="",
         officialKm=23.9, officialElev=873, officialTime="2:22:52", result="전체 7위 / 161명"),
    dict(id="utnp", date="2026-10-30", match="UTNP 9PEAKS",
         name="UTNP 9PEAKS", short="UTNP 9PEAKS", tag="9 PEAKS",
         status="FINISH", statusLabel="완주", extra="",
         officialKm=124.9, officialElev=8860, officialTime="37:44:11", result="완주 117 / 181명"),
]

races = []
for i, rd in enumerate(RACE_DEFS):
    a = find_activity(rd["date"], rd["match"])
    dt = datetime.date.fromisoformat(rd["date"])
    r = dict(
        id=rd["id"], date=rd["date"], mmdd=dt.strftime("%m.%d"), month=dt.month,
        name=rd["name"], short=rd["short"], tag=rd["tag"],
        distKm=round(a["km"], 1), distKmExact=round(a["km"], 2),
        elevM=round(a["e"]), hours=round(a["h"], 3),
        time=fmt_time(a["h"]), hm=fmt_hm(a["h"]),
        paceMinPerKm=round(a["h"] * 60 / a["km"], 1),
        status=rd["status"], statusLabel=rd["statusLabel"], extra=rd["extra"],
        officialKm=rd["officialKm"], officialElev=rd["officialElev"],
        officialTime=rd["officialTime"], result=rd["result"],
        cutoffKm=rd.get("cutoffKm"), cutoffCP=rd.get("cutoffCP"),
        profile=silhouette(i + 1),
        garminName=a["n"], garminId=a["aid"],
    )
    if rd["id"] == "jtr100m":
        r["courseKm"] = rd["officialKm"]
        r["progressPct"] = round(a["km"] / rd["officialKm"] * 100, 1)
        r["cutoffPct"] = round(rd["cutoffKm"] / rd["officialKm"] * 100, 1)
    races.append(r)

race_total_min = round(sum(r["hours"] for r in races) * 60)
race_totals = dict(
    count=len(races),
    km=round(sum(r["distKmExact"] for r in races), 1),
    elevM=round(sum(r["elevM"] for r in races)),
    hours=round(sum(r["hours"] for r in races), 1),
    hm=f"{race_total_min // 60}h {race_total_min % 60:02d}m",
    finish=sum(1 for r in races if r["status"] == "FINISH"),
    dnf=sum(1 for r in races if r["status"] == "DNF"),
)

# ---------------------------------------------------------------- assembly
data = {
    "meta": {
        "title": "HE-MAN WRAPPED 2026",
        "year": 2026,
        "generatedAt": "2026-12-31",
        "sourceUpdatedAt": SUMMARY["updatedAt"],
        "latestActivityDate": SUMMARY["latestActivityDate"],
        "asOfLabel": "12/31",
        "allTimeActivities": SUMMARY["activityCount"],
        "activities2026": len(Y26),
        "source": "He-Man Garmin Dashboard nightly sync (work/gh-heman/garmin/index.html, PULL workouts)",
        "pullSource": "풀업 2010~2026.11 엑셀 정규화(WEIGHT_DATA) + 2026.12 가민 7건(6일)",
        "note": "모든 거리·상승고도·시간은 가민 기록 기준. 대회 순위/공식 기록이 있는 항목은 공식값을 별도 표기. 풀업은 2010-08-29~2026-11-30 엑셀 정규화(WEIGHT_DATA, PULL UP 13,773세트) + 2026-12-01~12-28 가민 기록 7건(6일, SEATED ROW 포함) 기준.",
    },
    "defaults": {
        "name": "히맨",
        "handle": "@he_man_hiker",
        "tagline": "2027, KEEP GOING.",
        "next": "NEXT CHAPTER · TOR330",
    },
    "year": {
        "run": {"count": len(RUN), "km": run_km, "elevM": round(sum(a["e"] for a in RUN)),
                "minutes": round(sum(a["h"] for a in RUN) * 60), "hours": round(sum(a["h"] for a in RUN), 1)},
        "hike": {"count": len(HIKE), "km": hike_km, "elevM": round(sum(a["e"] for a in HIKE)),
                 "minutes": round(sum(a["h"] for a in HIKE) * 60), "hours": round(sum(a["h"] for a in HIKE), 1)},
        "total": {"count": len(RUN) + len(HIKE), "km": tot_km, "elevM": tot_elev,
                  "minutes": tot_min, "hours": round(tot_min / 60, 2),
                  "hoursLabel": f"{tot_min // 60}시간 {tot_min % 60:02d}분"},
        "pullup": {"workouts": len(PULLW26), "dates": len(set(w["d"] for w in PULLW26)),
                   "sets": sum(w["sets"] for w in PULLW26), "reps": sum(w["reps"] for w in PULLW26)},
        "pullupAllTime": {
            "workouts": PULL["totals"].get("sessions", PULL["totals"]["n"]), "days": PULL["totals"]["n"],
            "sets": PULL["totals"]["sets"], "reps": PULL["totals"]["reps"],
            "firstDate": PULL["totals"]["first"], "lastDate": PULL["totals"]["last"],
            "best": PULL["totals"]["best"], "bestDate": PULL["totals"]["best_d"],
            "hundredK": cross,
        },
        "activeDays": len(active_days), "runHikeDays": len(runhike_days),
        "activeDaysPct": round(len(active_days) / 365 * 100, 1),
        "runHikeDaysPct": round(len(runhike_days) / 365 * 100, 1),
        "streakRunHike": {"days": st_rh[0], "end": st_rh[1], "start": st_rh[2]},
        "streakAny": {"days": st_any[0], "end": st_any[1], "start": st_any[2]},
        "trail": trail,
        "makdalgi": makdalgi,
        "others": {"count": len(OTHER)},
        "excluded2026": len(EXCLUDED),
    },
    "analogies": {
        "seoulBusanKm": 395,
        "seoulBusanTrips": round(tot_km / (395 * 2), 1),
        "lotteTowerM": 555,
        "lotteTowerTimes": round(tot_elev / 555),
        "movieMin": 120,
        "movieCount": round(tot_min / 120),
    },
    "yearSummary": year_summary,
    "monthly": monthly,
    "heatmap": {
        "months": [{"m": m, "label": MONTH_LABELS[m - 1], "days": month_lengths[m - 1]} for m in range(1, 13)],
        "days": heat_days,
        "tiers": {"4": tier_counts[4], "3": tier_counts[3], "2": tier_counts[2], "1": tier_counts[1], "0": tier_counts[0]},
        "races": [{"date": r["date"], "id": r["id"], "name": r["short"], "status": r["status"]} for r in races],
    },
    "weekday": {
        "labels": WD,
        "runHikeCount": wd_cnt,
        "km": [round(x, 2) for x in wd_km],
        "hours": [round(x, 1) for x in wd_hours],
        "pullWorkouts": wd_pull,
        "top": WD[wd_cnt.index(max(wd_cnt))],
        "topCount": max(wd_cnt),
    },
    "breakdown": {
        "sessions": [
            {"key": "run", "label": "러닝", "count": len(RUN), "km": run_km},
            {"key": "hike", "label": "하이킹", "count": len(HIKE), "km": hike_km},
            {"key": "pullup", "label": "풀업", "count": len(pull_days), "reps": sum(w["reps"] for w in PULLW26)},
        ],
        "total": len(RUN) + len(HIKE) + len(pull_days),
    },
    "races": races,
    "raceTotals": race_totals,
    "pullMonthly": pull_monthly,
    "pullCurve": pull_curve,
    "pullMonth2026": {"reps": mo[12]["pullReps"], "sets": mo[12]["pullSets"], "workouts": mo[12]["pullWorkouts"]},
}

out = HERE / "wrapped-data.json"
out.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
print("wrote", out, len(out.read_text(encoding="utf-8")), "bytes")
print(json.dumps({
    "run": data["year"]["run"], "hike": data["year"]["hike"], "total": data["year"]["total"],
    "pullup": data["year"]["pullup"], "pullAll": {k: data["year"]["pullupAllTime"][k] for k in ("days","workouts","sets","reps")},
    "activeDays": data["year"]["activeDays"], "runHikeDays": data["year"]["runHikeDays"],
    "streakRH": data["year"]["streakRunHike"], "streakAny": data["year"]["streakAny"],
    "yearSummary": data["yearSummary"], "analogies": data["analogies"],
    "raceTotals": race_totals, "tiers": data["heatmap"]["tiers"],
    "weekday": data["weekday"], "trail": trail, "makdalgi": makdalgi,
    "monthlyKm": [m["km"] for m in data["monthly"]],
    "monthlyKmRaw": [m["kmRawRounded"] for m in data["monthly"]],
}, ensure_ascii=False, indent=1))
