"""python3 scripts/import_net.py GTFS.zip OUT.json FROM TO CUTOFF ROUTE,ROUTE,... [FOLLOW]

Cuts any GTFS archive to one network's late trips, in the one timetable format the engine reads: every trip on the named routes (or "all") that is
still running at CUTOFF or later on some night from FROM to TO. No time is edited.
FOLLOW is our own rule, not the archive's: the seconds a train stays behind the one ahead of it on the same platform."""
import csv, hashlib, io, json, sys, gzip
from datetime import date, timedelta
from zipfile import ZipFile
src, out, a, b, cut, routes, *follow = sys.argv[1:]
FROM, TO, routes = date.fromisoformat(a), date.fromisoformat(b), None if routes == "all" else set(routes.split(","))
sec = lambda t: sum(int(x) * m for x, m in zip(t.split(":"), (3600, 60, 1)))
EARLY = sec(cut)
z = ZipFile(src)
def rows(t):
    with z.open(t + ".txt") as f: yield from csv.DictReader(io.TextIOWrapper(f, encoding="utf-8-sig"))
DAYS = "monday tuesday wednesday thursday friday saturday sunday".split()
cal = list(rows("calendar")); exc = list(rows("calendar_dates")) if "calendar_dates.txt" in z.namelist() else []
used, perday = set(), {}
for i in range((TO - FROM).days + 1):
    d = FROM + timedelta(i); s = d.strftime("%Y%m%d")
    on = {c["service_id"] for c in cal if c["start_date"] <= s <= c["end_date"] and c[DAYS[d.weekday()]] == "1"}
    for e in exc:
        if e["date"] == s: (on.add if e["exception_type"] == "1" else on.discard)(e["service_id"])
    perday[str(d)] = on; used |= on
trips = {t["trip_id"]: {"service": t["service_id"], "route": t["route_id"], "visits": []} for t in rows("trips") if (routes is None or t["route_id"] in routes) and t["service_id"] in used}
restricted = 0
for s in rows("stop_times"):
    t = trips.get(s["trip_id"])
    if t is None: continue
    t["visits"].append([int(s["stop_sequence"]), s["stop_id"], sec(s["arrival_time"] or s["departure_time"]), sec(s["departure_time"] or s["arrival_time"])])
for t in trips.values(): t["visits"].sort()
whole = len(trips)
trips = {k: t for k, t in trips.items() if t["visits"] and t["visits"][-1][2] >= EARLY}
stops = {s["stop_id"]: s for s in rows("stops")}
plat = {v[1]: stops[v[1]]["parent_station"] or v[1] for t in trips.values() for v in t["visits"]}
minima = {}
for r in rows("transfers") if "transfers.txt" in z.namelist() else []:
    x, y = r["from_stop_id"], r["to_stop_id"]
    if x in plat and y in plat and plat[x] == plat[y] and r["transfer_type"] == "2" and r["min_transfer_time"]:
        minima[x + "/" + y] = max(int(r["min_transfer_time"]), minima.get(x + "/" + y, 0))
live = {t["service"] for t in trips.values()}
clip = lambda d: min(max(d, a.replace("-", "")), b.replace("-", ""))
keep = lambda c: {**{k: c[k] for k in ["service_id", *DAYS]}, "start_date": clip(c["start_date"]), "end_date": clip(c["end_date"])}
feed = dict(sha256=hashlib.sha256(open(src, "rb").read()).hexdigest(), stations={s: stops[s]["stop_name"] for s in sorted(set(plat.values()))}, platforms=plat,
  calendar=[keep(c) for c in cal if c["service_id"] in live and c["start_date"] <= b.replace("-", "") and c["end_date"] >= a.replace("-", "")], exceptions=[{k: e[k] for k in ("service_id", "date", "exception_type")} for e in exc if e["service_id"] in live and a.replace("-", "") <= e["date"] <= b.replace("-", "")], trips=trips, minima=minima, **({"follow": int(follow[0])} if follow else {}))
raw = (json.dumps(feed, separators=(",", ":")) + "\n").encode(); open(out, "wb").write(raw)
print("sha", feed["sha256"]); print(whole, "trips on these lines,", len(trips), "late;", len(feed["stations"]), "stations;", len(raw), "bytes,", len(gzip.compress(raw, 9)), "gzip;", len(minima), "minima")
for d, on in perday.items(): print(d, sum(t["service"] in on for t in trips.values()), end="; ")
print()
