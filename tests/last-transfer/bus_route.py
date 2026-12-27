"""python3 -I tests/last-transfer/bus_route.py BUS_GTFS.zip STATIONS.json QUESTIONS.json OUT.json

The night bus home, worked out again from the published archive. It shares no code and no file with the app: it reads the raw trips of the night,
sorts every hop from one stop to the next by time, and passes over them once (the app works in rounds over whole trips).
Each question is [date, [[station, seconds], ...], destination]. OUT gets the earliest arrival on foot and for 1, 2, 3 and 4 buses, or null, and the app's rule is applied to those.
With ROUTES=file, the answers of the app are read from there and each leg is looked up in the archive."""
import collections, csv, io, json, math, os, sys
from datetime import date, timedelta
from zipfile import ZipFile
z = ZipFile(sys.argv[1]); places = json.load(open(sys.argv[2])); questions = json.load(open(sys.argv[3]))
table = lambda n: csv.DictReader(io.TextIOWrapper(z.open(n), "utf-8-sig"))
clock = lambda t: (lambda h, m, s: 3600 * int(h) + 60 * int(m) + int(s))(*t.split(":"))
bus = {r["route_id"]: r["route_short_name"] or r["route_long_name"] for r in table("routes.txt") if r["route_type"] == "3" and not any("huttle" in (r.get(k) or "") for k in ("route_short_name", "route_long_name", "route_desc"))}
weekly, special = list(table("calendar.txt")), collections.defaultdict(dict)
for e in table("calendar_dates.txt"): special[e["date"]][e["service_id"]] = e["exception_type"] == "1"
def runs_on(d):
    s = f"{d:%Y%m%d}"; yes = {c["service_id"]: c["start_date"] <= s <= c["end_date"] and c[f"{d:%A}".lower()] == "1" for c in weekly}
    return {k for k, v in {**yes, **special[s]}.items() if v}
nights = {}
for d, *_ in questions:
    n = date.fromisoformat(d); nights[d] = [(runs_on(n), 0), (runs_on(n + timedelta(1)), 86400)]
wanted = set().union(*(s for v in nights.values() for s, _ in v))
trip = {t["trip_id"]: t for t in table("trips.txt") if t["route_id"] in bus and t["service_id"] in wanted}
rows = collections.defaultdict(list)
for s in table("stop_times.txt"):
    if s["trip_id"] in trip: rows[s["trip_id"]].append((int(s["stop_sequence"]), s["stop_id"], clock(s["arrival_time"]), clock(s["departure_time"]), s["pickup_type"] != "1", s["drop_off_type"] != "1"))
for v in rows.values(): v.sort()
stop = {s["stop_id"]: (float(s["stop_lat"]), float(s["stop_lon"]), s["stop_name"]) for s in table("stops.txt") if s["stop_lat"]}
seen = {x[1] for v in rows.values() for x in v}
def metres(a, b, at=next(iter(places.values()))): return math.hypot((a[0] - b[0]) * 110950, (a[1] - b[1]) * 111320 * math.cos(math.radians(at[0])))
walk = lambda m: 60 * math.ceil(m * 1.25 / 1.1 / 60)
near = {}
def around(s):
    if s not in near: near[s] = [(o, walk(m)) for o in seen if abs(stop[o][0] - stop[s][0]) < .004 and (m := metres(stop[s], stop[o])) <= 400]
    return near[s]
hops, out = {}, []
for d, v in nights.items():
    h = []
    for on, add in v:
        for k, r in rows.items():
            if trip[k]["service_id"] in on: h += [(x[3] + add, i, (k, add), x, y, y[2] + add) for i, (x, y) in enumerate(zip(r, r[1:])) if 23.5 * 3600 <= y[2] + add and x[3] + add < 29 * 3600]
    hops[d] = sorted(h, key=lambda x: x[:3])
INF, END = 10 ** 9, 29 * 3600
for d, starts, to in questions:
    ready = [collections.defaultdict(lambda: INF) for _ in range(5)]; best = [INF] * 5; aboard = [set() for _ in range(5)]
    for st, t in starts:
        for s in seen:
            m = metres(places[st], stop[s][:2])
            if m <= 800: ready[1][s] = min(ready[1][s], t + 180 + walk(m))
        if (m := metres(places[st], places[to])) <= 800: best[0] = min(best[0], t + 180 + walk(m))
    for dep, _, k, x, y, arr in hops[d]:
        for n in range(1, 5):
            if x[4] and ready[n][x[1]] <= dep: aboard[n].add(k)
            if k in aboard[n] and y[5] and arr <= END:
                m = metres(places[to], stop[y[1]][:2])
                if m <= 800 and arr + walk(m) <= END: best[n] = min(best[n], arr + walk(m))
                if n < 4:
                    for o, w in around(y[1]): ready[n + 1][o] = min(ready[n + 1][o], arr + 120 + w)
    pick = None
    for n in range(5):
        if best[n] < INF and (pick is None or best[n] + 600 * (n - pick[0]) < pick[1]): pick = (n, best[n])
    out.append(dict(best=[b if b < INF else None for b in best], arr=pick and pick[1], buses=pick and pick[0]))
wrong = 0
if "ROUTES" in os.environ:
    for (d, *_), r in zip(questions, json.load(open(os.environ["ROUTES"]))):
        for l in r or []:
            ok = any(trip[k]["service_id"] in on and bus[trip[k]["route_id"]] == l["route"] and trip[k]["trip_headsign"] == l["sign"] and any(x[3] + add == l["dep"] and stop[x[1]][2] == l["from"] and x[4] for x in v) and any(x[2] + add == l["arr"] and stop[x[1]][2] == l["to"] and x[5] for x in v) for on, add in nights[d] for k, v in rows.items() if trip[k]["trip_headsign"] == l["sign"])
            if not ok: wrong += 1; print("not in the archive:", d, l)
    print("legs looked up in the archive, not found:", wrong)
json.dump(out, open(sys.argv[4], "w")); print(len(out), "questions,", sum(o["arr"] is None for o in out), "with no bus"); sys.exit(bool(wrong))
