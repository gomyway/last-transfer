"""python3 scripts/import_bus.py BUS_GTFS.zip OUT.json FROM TO STATIONS.json AGENCY

Cuts the night buses out of a published GTFS archive, for one use: when no train is left, which bus still gets the rider home.
A night has the trips of its own service day that still run at 11:30 p.m. or later, and the trips of the next service day that start before 5 a.m.
(moved by 24 hours, so that one night has one clock). No time is edited. STATIONS.json: {id: [lat, lon]} of the train stations.
Trips that share a route, a sign and the same stops share one row. Places are metres east and north of the first station.
The night on which the clocks go forward or back has no buses here: archives disagree on what 1 a.m. means then."""
import csv, gzip, hashlib, io, json, math, string, sys
from datetime import date, datetime, timedelta
from zipfile import ZipFile
from zoneinfo import ZoneInfo
src, out, a, b, where, agency = sys.argv[1:]
FIRST, LAST, DAY = date.fromisoformat(a), date.fromisoformat(b), 86400
START, END, WALK = 23 * 3600 + 1800, 29 * 3600, 800
z = ZipFile(src)
def rows(t):
    with z.open(t + ".txt") as f: yield from csv.DictReader(io.TextIOWrapper(f, encoding="utf-8-sig"))
sec = lambda t: sum(int(x) * m for x, m in zip(t.split(":"), (3600, 60, 1)))
DAYS = "monday tuesday wednesday thursday friday saturday sunday".split()
cal, exc = list(rows("calendar")), list(rows("calendar_dates"))
zone = next(r["agency_timezone"] for r in rows("agency") if r["agency_id"] == "1"); zone = ZoneInfo({"US/Pacific": "America/Los_Angeles"}.get(zone, zone))
def on(d):
    s = d.strftime("%Y%m%d")
    x = {c["service_id"] for c in cal if c["start_date"] <= s <= c["end_date"] and c[DAYS[d.weekday()]] == "1"}
    for e in exc:
        if e["date"] == s: (x.add if e["exception_type"] == "1" else x.discard)(e["service_id"])
    return x
steady = lambda d: datetime(d.year, d.month, d.day, 12, tzinfo=zone).utcoffset() == datetime.combine(d + timedelta(1), datetime.min.time(), zone).replace(hour=12).utcoffset()
routes = {r["route_id"]: r["route_short_name"] or r["route_long_name"] for r in rows("routes") if r["route_type"] == "3" and "huttle" not in r["route_long_name"] + r["route_short_name"] + r.get("route_desc", "")}
trips = {t["trip_id"]: t for t in rows("trips") if t["route_id"] in routes}
visits = {}
for s in rows("stop_times"):
    if s["trip_id"] in trips:
        t = s["arrival_time"] or s["departure_time"]
        if not t: sys.exit(f"a stop without a time: {s}")
        visits.setdefault(s["trip_id"], []).append((int(s["stop_sequence"]), s["stop_id"], sec(t), sec(s["departure_time"] or t), s["pickup_type"] in ("", "0"), s["drop_off_type"] in ("", "0")))
places = {s["stop_id"]: s for s in rows("stops")}
stations = json.load(open(where)); lat0, lon0 = next(iter(stations.values()))
spot = lambda lat, lon: (round((float(lon) - lon0) * 111320 * math.cos(math.radians(lat0))), round((float(lat) - lat0) * 110950))
nights = [FIRST + timedelta(i) for i in range((LAST - FIRST).days + 1)]
kinds, letters, used = {}, "", set()
for d in nights:
    key = frozenset((s, 0) for s in on(d)) | frozenset((s, 1) for s in on(d + timedelta(1))) if steady(d) else frozenset()
    kinds.setdefault(key, None); used |= key
runs = {}
for k, v in visits.items():
    v.sort()
    for shift in (0, 1):
        g = (trips[k]["service_id"], shift)
        if g not in used: continue
        w = [(s, x + shift * DAY, y + shift * DAY, p, q) for _, s, x, y, p, q in v]
        if shift and v[0][3] >= END - DAY or w[-1][1] < START or w[0][2] >= END: continue
        runs[k, shift] = (g, w)
groups = sorted({g for g, _ in runs.values()}); index = {g: i for i, g in enumerate(groups)}
real, names = {}, []
for key in kinds: kinds[key] = tuple(sorted(index[g] for g in key if g in index))
sets = sorted(set(kinds.values()))
for d in nights:
    key = frozenset((s, 0) for s in on(d)) | frozenset((s, 1) for s in on(d + timedelta(1))) if steady(d) else frozenset()
    letters += string.ascii_letters[sets.index(kinds[key])] if steady(d) else "-"
assert len(sets) <= 52, len(sets)
stops = sorted({s for _, w in runs.values() for s, *_ in w}); at = {s: i for i, s in enumerate(stops)}
rowsout = {}
for (k, shift), (g, w) in sorted(runs.items()):
    key = (routes[trips[k]["route_id"]], trips[k]["trip_headsign"], tuple(at[x[0]] for x in w), "".join("0123"[x[3] + 2 * x[4]] for x in w))
    # the start, then the seconds from each departure to the next arrival; a stop where the bus stands is named with its two times
    legs = [y[1] - x[2] for x, y in zip(w, w[1:])]; stand = {i: x[2] - x[1] for i, x in enumerate(w) if x[2] != x[1]}
    p = rowsout.setdefault(key, {"times": [], "trips": []}); shape = [legs, stand] if stand else [legs]
    if shape not in p["times"]: p["times"].append(shape)
    p["trips"].append([index[g], w[0][1], p["times"].index(shape)])
xy = [spot(places[s]["stop_lat"], places[s]["stop_lon"]) for s in stops]
text = sorted({places[s]["stop_name"] for s in stops}); say = {t: i for i, t in enumerate(text)}
data = dict(agency=agency, sha256=hashlib.sha256(open(src, "rb").read()).hexdigest(), first=a, until=b, nights=letters, kinds=sets, names=text, stops=[[say[places[s]["stop_name"]], *p] for s, p in zip(stops, xy)],
  stations={s: spot(*p) for s, p in stations.items()}, lines=[[r, h, list(p), f, v["times"], v["trips"]] for (r, h, p, f), v in sorted(rowsout.items())])
raw = (json.dumps(data, separators=(",", ":"), ensure_ascii=False) + "\n").encode(); open(out, "wb").write(raw)
print("archive", data["sha256"]); print(len(runs), "trips,", len(rowsout), "rows,", len(stops), "stops,", len(sets), "kinds of night;", len(raw), "bytes,", len(gzip.compress(raw, 6)), "with gzip; file", hashlib.sha256(raw).hexdigest())
near = lambda p: min(math.dist(p, q) for q in xy)
print("stations with no night bus within", WALK, "m:", ", ".join(s for s, p in data["stations"].items() if near(p) > WALK)); print(letters)
