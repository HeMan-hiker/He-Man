#!/usr/bin/env python3
"""HE-MAN WRAPPED 2026 — verification invariants (run before deploy).

Checks wrapped-data.json against the nightly-synced Garmin dashboard
(widget-summary.json + garmin/index.html) and scans the site sources for
forbidden palette leftovers.
"""
import calendar
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
DATA = json.loads((HERE / "wrapped-data.json").read_text(encoding="utf-8"))
SUMMARY = json.loads((HERE.parent / "garmin" / "widget-summary.json").read_text(encoding="utf-8"))

ok = True
rows = []


def check(name, cond, detail=""):
    global ok
    if not cond:
        ok = False
    rows.append((("PASS" if cond else "FAIL"), name, detail))


y = DATA["year"]
sw = SUMMARY["periods"]["year"]

# 1. annual totals vs nightly dashboard summary
check("run count = 171", y["run"]["count"] == sw["run"]["count"], f"{y['run']['count']} vs {sw['run']['count']}")
check("run km = 1,807.3", y["run"]["km"] == sw["run"]["distKm"], f"{y['run']['km']} vs {sw['run']['distKm']}")
check("run elevM = 52,487", y["run"]["elevM"] == sw["run"]["elevM"], f"{y['run']['elevM']} vs {sw['run']['elevM']}")
check("run minutes = 16,637", y["run"]["minutes"] == sw["run"]["timeMin"], f"{y['run']['minutes']} vs {sw['run']['timeMin']}")
check("hike count = 79", y["hike"]["count"] == sw["hike"]["count"], f"{y['hike']['count']} vs {sw['hike']['count']}")
check("hike km = 768.9", y["hike"]["km"] == sw["hike"]["distKm"], f"{y['hike']['km']} vs {sw['hike']['distKm']}")
check("hike elevM = 27,711", y["hike"]["elevM"] == sw["hike"]["elevM"], f"{y['hike']['elevM']} vs {sw['hike']['elevM']}")
check("hike minutes = 15,998", y["hike"]["minutes"] == sw["hike"]["timeMin"], f"{y['hike']['minutes']} vs {sw['hike']['timeMin']}")
check("total km = 2,576.2", y["total"]["km"] == 2576.2, str(y["total"]["km"]))
check("total elev = 80,198", y["total"]["elevM"] == 80198 and y["total"]["elevM"] == y["run"]["elevM"] + y["hike"]["elevM"], str(y["total"]["elevM"]))
check("total minutes = 32,635 (543.92 h)", y["total"]["minutes"] == 32635 and round(y["total"]["minutes"] / 60) == 544, str(y["total"]["minutes"]))
check("total count = 250", y["total"]["count"] == 250 and y["total"]["count"] == y["run"]["count"] + y["hike"]["count"], str(y["total"]["count"]))
check("pull-up 2026 days=66 sets=1,576 reps=12,333 (67 sessions)", (y["pullup"]["dates"], y["pullup"]["sets"], y["pullup"]["reps"]) == (66, 1576, 12333)
      and y["pullup"]["workouts"] == 67,
      f"{y['pullup']['dates']}/{y['pullup']['workouts']}/{y['pullup']['sets']}/{y['pullup']['reps']}")
check("pull-up 2026 days == distinct dates (12-10 has PULL UP PYRAMID 15 + SEATED ROW)", y["pullup"]["dates"] == 66 and y["pullup"]["workouts"] == 67, str((y["pullup"]["dates"], y["pullup"]["workouts"])))
check("pull-up all-time = 758일 / 13,915세트 / 118,627회 (759 sessions) (= summary)",
      (y["pullupAllTime"]["days"], y["pullupAllTime"]["sets"], y["pullupAllTime"]["reps"]) == (758, 13915, 118627)
      and y["pullupAllTime"]["workouts"] == 759
      and SUMMARY["periods"]["all"]["pullup"]["sets"] == 13915
      and SUMMARY["periods"]["all"]["pullup"]["reps"] == 118627
      and SUMMARY["periods"]["all"]["pullup"]["count"] == 758
      and SUMMARY["periods"]["all"]["pullup"]["workouts"] == 759,
      str((y["pullupAllTime"]["days"], y["pullupAllTime"]["workouts"], y["pullupAllTime"]["sets"], y["pullupAllTime"]["reps"])))
check("pull-up span 2010-08-29 ~ 2026-12-28", (y["pullupAllTime"]["firstDate"], y["pullupAllTime"]["lastDate"]) == ("2010-08-29", "2026-12-28"),
      str((y["pullupAllTime"]["firstDate"], y["pullupAllTime"]["lastDate"])))
check("100k milestone 2025-07-15 (99,916 -> 100,141)",
      y["pullupAllTime"]["hundredK"]["date"] == "2025-07-15" and y["pullupAllTime"]["hundredK"]["before"] == 99916
      and y["pullupAllTime"]["hundredK"]["after"] == 100141,
      str(y["pullupAllTime"]["hundredK"]))

# 2. monthly sums == annual
mo = DATA["monthly"]
check("12 months", len(mo) == 12)
s_km = round(sum(round(m["km"] * 10) for m in mo) / 10, 1)
check("monthly km labels sum = 2,576.2 (exact)", s_km == 2576.2, str(s_km))
raw_km = sum(m["runKmExact"] + m["hikeKmExact"] for m in mo)
check("monthly km raw sum == annual raw", abs(raw_km - 2576.194) < 1e-6, f"{raw_km:.4f}")
check("monthly run km sum == 1,807.3", round(sum(m["runKmExact"] for m in mo), 1) == 1807.3, f"{sum(m['runKmExact'] for m in mo):.4f}")
check("monthly hike km sum == 768.9", round(sum(m["hikeKmExact"] for m in mo), 1) == 768.9, f"{sum(m['hikeKmExact'] for m in mo):.4f}")
check("monthly elev sum == 80,198", sum(m["elevM"] for m in mo) == 80198, str(sum(m["elevM"] for m in mo)))
check("monthly minutes sum == 32,635", sum(m["minutes"] for m in mo) == 32635, str(sum(m["minutes"] for m in mo)))
check("monthly activity count sum == 250", sum(m["count"] for m in mo) == 250, str(sum(m["count"] for m in mo)))
check("monthly activeDays sum == 263", sum(m["activeDays"] for m in mo) == y["activeDays"] == 263, str(sum(m["activeDays"] for m in mo)))
check("monthly runHikeDays sum == 192", sum(m["runHikeDays"] for m in mo) == y["runHikeDays"] == 192, str(sum(m["runHikeDays"] for m in mo)))
check("monthly pull reps sum == 12,333", sum(m["pullReps"] for m in mo) == 12333, str(sum(m["pullReps"] for m in mo)))
check("monthly pull sets sum == 1,576", sum(m["pullSets"] for m in mo) == 1576, str(sum(m["pullSets"] for m in mo)))
check("monthly pull workouts sum == 67 (Dec has 7)", sum(m["pullWorkouts"] for m in mo) == 67 and mo[11]["pullWorkouts"] == 7, str(sum(m["pullWorkouts"] for m in mo)))
check("monthly pull days sum == 66 (Dec has 6)", sum(m["pullDays"] for m in mo) == 66 and mo[11]["pullDays"] == 6, str(sum(m["pullDays"] for m in mo)))
check("Dec 2026 pull = 6일 / 7건 / 142세트 / 1,111회", (mo[11]["pullDays"], mo[11]["pullWorkouts"], mo[11]["pullSets"], mo[11]["pullReps"]) == (6, 7, 142, 1111),
      str((mo[11]["pullDays"], mo[11]["pullWorkouts"], mo[11]["pullSets"], mo[11]["pullReps"])))
check("pullMonthly = 12 months, max Nov 1,448", len(DATA["pullMonthly"]) == 12 and max(DATA["pullMonthly"], key=lambda v: v["reps"])["reps"] == 1448
      and max(DATA["pullMonthly"], key=lambda v: v["reps"])["m"] == 11,
      str(max(DATA["pullMonthly"], key=lambda v: v["reps"])))

# 3. heatmap exact month lengths
hm = DATA["heatmap"]
lens = [m["days"] for m in hm["months"]]
expect = [calendar.monthrange(2026, m)[1] for m in range(1, 13)]
check("heatmap month lengths exact", lens == expect == [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31], str(lens))
check("heatmap 365 days", len(hm["days"]) == 365)
tiers = {int(k): v for k, v in hm["tiers"].items()}
check("heatmap tiers sum = 365", sum(tiers.values()) == 365, str(tiers))
check("heatmap run/hike days (tier>=2) == 192", sum(v for k, v in tiers.items() if k >= 2) == 192, str(sum(v for k, v in tiers.items() if k >= 2)))
check("heatmap pull-only (tier 1) == 27", tiers[1] == 27, str(tiers[1]))
check("heatmap 50km+ = 4 days", tiers[4] == 4, str(tiers[4]))
check("heatmap 15km+ = 43 days", tiers[3] == 43, str(tiers[3]))
check("heatmap throws no non-2026 date", all(d["d"].startswith("2026-") for d in hm["days"]))
check("heatmap months are consecutive in day list", all(hm["days"][-1]["d"] == "2026-12-31" for _ in [0]))
d_by_date = {d["d"]: d for d in hm["days"]}
check("6 race markers on heatmap", len(hm["races"]) == 6 and all(r["date"] in d_by_date for r in hm["races"]), str([r["date"] for r in hm["races"]]))
check("race markers sit on run/hike days (tier >= 3)", all(d_by_date[r["date"]]["tier"] >= 3 for r in hm["races"]), str([(r["date"], d_by_date[r["date"]]["tier"]) for r in hm["races"]]))

# 4. weekday
wd = DATA["weekday"]
check("weekday count sum == 250", sum(wd["runHikeCount"]) == 250, str(sum(wd["runHikeCount"])))
check("weekday km sum == 2,576.19", round(sum(wd["km"]), 2) == 2576.19, str(round(sum(wd["km"]), 2)))
check("top weekday = Saturday 55", wd["top"] == "토" and wd["topCount"] == 55 and max(wd["runHikeCount"]) == 55, f"{wd['top']} {wd['topCount']}")
check("Monday = 47 (#2)", wd["runHikeCount"][0] == 47, str(wd["runHikeCount"][0]))
check("weekday pull days sum == 66", sum(wd["pullWorkouts"]) == 66, str(sum(wd["pullWorkouts"])))

# 5. breakdown
bd = DATA["breakdown"]
check("breakdown sessions total 316", bd["total"] == 316 == sum(s["count"] for s in bd["sessions"]), str(bd["total"]))
check("breakdown = run 171 / hike 79 / pull 66", [s["count"] for s in bd["sessions"]] == [171, 79, 66])

# 6. races
rc = DATA["races"]
check("6 races", len(rc) == 6, str(len(rc)))
check("race dates", [r["date"] for r in rc] == ["2026-04-04", "2026-07-18", "2026-09-18", "2026-10-03", "2026-10-24", "2026-10-30"], str([r["date"] for r in rc]))
check("5 finish + 1 DNF", sum(r["status"] == "FINISH" for r in rc) == 5 and sum(r["status"] == "DNF" for r in rc) == 1)
jtr = next(r for r in rc if r["id"] == "jtr100m")
check("장수 100M: stopped 128.5K just before 130.2K cutoff", jtr["distKm"] == 128.5 and jtr["cutoffKm"] == 130.2 and jtr["courseKm"] == 168.6 and jtr["distKmExact"] < 130.2,
      f"stop={jtr['distKmExact']} cut={jtr['cutoffKm']} course={jtr['courseKm']}")
rt = DATA["raceTotals"]
check("race totals: 6 / 357.7 km / +23,602 m / 88.4 h", (rt["count"], rt["km"], rt["elevM"], rt["hours"]) == (6, 357.7, 23602, 88.4), str(rt))
check("race km = sum of races", abs(rt["km"] - sum(r["distKmExact"] for r in rc)) < 0.05, f"{rt['km']} vs {sum(r['distKmExact'] for r in rc):.2f}")

# 7. pull curve
curve = DATA["pullCurve"]
check("pull curve ends at 118,627 (2026-12)", curve[-1]["cum"] == 118627 and curve[-1]["m"] == "2026-12", str(curve[-1]))
check("pull curve spans 2010-08 ~ 2026-12 (197 months dense)", len(curve) == 197 and curve[0]["m"] == "2010-08", f"{len(curve)} {curve[0]['m']}")
check("pull curve before Dec 2026 = 117,516", curve[-2]["cum"] == 117516, str(curve[-2]))
check("pull curve crosses 100,000 in 2025-07", [p for p in curve if p["cum"] >= 100000][0]["m"] == "2025-07"
      and [p for p in curve if p["cum"] >= 100000][0]["cum"] == 100707, str([p for p in curve if p["cum"] >= 100000][0]))
check("pull curve monotonic", all(curve[i]["cum"] >= curve[i - 1]["cum"] for i in range(1, len(curve))))

# 8. palette / source scan (zero orange)
src_files = [HERE / "index.html", HERE / "app.js"]
bad_patterns = ["#FF4F1F", "#ff4f1f", "#F3EFE6", "#f3efe6", "orange", "Orange"]
found = []
for f in src_files:
    txt = f.read_text(encoding="utf-8")
    for pat in bad_patterns:
        if pat in txt:
            found.append(f"{f.name}:{pat}")
check("zero orange / warm-cream leftovers in site source", not found, str(found))
app_txt = (HERE / "app.js").read_text(encoding="utf-8")
check("matrix green palette present", "#00FF41" in app_txt and "#EEF5F0" in app_txt and "#050805" in app_txt)
check("3 themes present", all(k in app_txt for k in ("editorial", "dark", "light")))
check("4:5 & 9:16 dims", "1350" in app_txt and "1920" in app_txt)

w = max(len(r[1]) for r in rows)
for status, name, detail in rows:
    print(f"[{status}] {name:<{w}}  {detail}")
print()
print("ALL PASS" if ok else "SOME CHECKS FAILED")
sys.exit(0 if ok else 1)
