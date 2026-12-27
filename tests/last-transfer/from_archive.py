"""Expected answers taken from the published timetable archive itself, by a route that shares no code or file with the app.

python3 -I tests/last-transfer/from_archive.py NETWORK SEED OUT.json ARCHIVE:FIRST:LAST [ARCHIVE:FIRST:LAST]

It reads the GTFS zip (not our cut files), draws cases, and answers them with a connection scan: every hop between two stops, in order of
departure, taken if the rider can be there. The engine instead searches a graph of events. Each case keeps the times as the archive prints them.
The rules are ours, written here again: changing on one platform takes no time; another platform takes 1 minute, or longer where transfers.txt says so;
a journey counts if its first train is planned to leave at the cutoff or later; a late or held train stays that late to its last stop.
Boston only: a train may not reach a platform sooner than 2 minutes (or the planned gap, if shorter) after the train planned ahead of it has left.
"""
import csv, hashlib, io, json, random, sys
from datetime import date, timedelta
from zipfile import ZipFile

net, seed, out, *sources = sys.argv[1:]
LINES = {"bart": None, "boston": {"Red", "Orange", "Blue", "Mattapan"}}[net]
GAP = {"bart": None, "boston": 120}[net]
DAYS = "monday tuesday wednesday thursday friday saturday sunday".split()
rng = random.Random(int(seed))
secs = lambda t: sum(int(x) * m for x, m in zip(t.split(":"), (3600, 60, 1)))
hhmm = lambda s: f"{s // 3600:02}:{s // 60 % 60:02}"


class Archive:
    def __init__(self, path):
        self.sha = hashlib.sha256(open(path, "rb").read()).hexdigest()
        z = ZipFile(path)
        def rows(n):
            with z.open(n + ".txt") as f:
                yield from csv.DictReader(io.TextIOWrapper(f, "utf-8-sig"))
        self.calendar, self.changes = list(rows("calendar")), list(rows("calendar_dates"))
        self.trips = {t["trip_id"]: t for t in rows("trips") if LINES is None or t["route_id"] in LINES}
        self.calls = {}
        for r in rows("stop_times"):
            if r["trip_id"] in self.trips:
                self.calls.setdefault(r["trip_id"], []).append((int(r["stop_sequence"]), r["stop_id"], r["arrival_time"], r["departure_time"]))
        for c in self.calls.values(): c.sort()
        parent = {s["stop_id"]: s["parent_station"] or s["stop_id"] for s in rows("stops")}
        self.place = {c[1]: parent[c[1]] for v in self.calls.values() for c in v}
        self.at = {}
        for p, s in self.place.items(): self.at.setdefault(s, []).append(p)
        self.least = {}
        for r in rows("transfers"):
            if r["transfer_type"] == "2" and r["min_transfer_time"]:
                k = (r["from_stop_id"], r["to_stop_id"]); self.least[k] = max(self.least.get(k, 0), int(r["min_transfer_time"]))

    def night(self, day):
        d = day.strftime("%Y%m%d")
        on = {c["service_id"] for c in self.calendar if c["start_date"] <= d <= c["end_date"] and c[DAYS[day.weekday()]] == "1"}
        for e in self.changes:
            if e["date"] == d: (on.add if e["exception_type"] == "1" else on.discard)(e["service_id"])
        # Trains that ended before 11 p.m. can carry nobody who starts at 11:30.
        return {t: self.calls[t] for t in self.calls if self.trips[t]["service_id"] in on and secs(self.calls[t][-1][2]) >= 23 * 3600}

    def walk(self, a, b): return max(0 if a == b else 60, self.least.get((a, b), 0))


def times(night, late=None, hold=None):
    """trip -> [arrival, departure] by stop, with the delay (trip, seq, seconds) and the hold (trip, seq, seconds)."""
    t = {}
    for k, calls in night.items():
        t[k] = []
        for seq, _, a, d in calls:
            x = late[2] if late and k == late[0] and seq >= late[1] else 0
            t[k].append([secs(a) + x + (hold[2] if hold and k == hold[0] and seq > hold[1] else 0), secs(d) + x + (hold[2] if hold and k == hold[0] and seq >= hold[1] else 0)])
    if GAP is None or not late: return t
    line = {}
    for k, calls in night.items():
        for i, (_, p, a, d) in enumerate(calls[:-1]): line.setdefault(p, []).append((secs(d), secs(a), k, i))
    for v in line.values(): v.sort()
    moved, back = True, {k: [0] * len(v) for k, v in night.items()}  # back: how far each train is pushed at each stop
    while moved:  # push trains back until nothing moves any more
        moved = False
        for v in line.values():
            for (d0, _, k0, i0), (_, a1, k1, i1) in zip(v, v[1:]):
                short = t[k0][i0][1] + min(GAP, a1 - d0) - t[k1][i1][0]
                if short > 0 and k0 != k1:
                    moved, back[k1][i1:], was = True, [max(x, back[k1][i1] + short) for x in back[k1][i1:]], back[k1][i1:]
                    for row, x, y in zip(t[k1][i1:], was, back[k1][i1:]): row[0] += y - x; row[1] += y - x
    return t


def reach(ar, night, t, start, only=None):
    """Earliest arrival at every station from every station. only = (origin, trips it may start with)."""
    hops = sorted((t[k][i][1], t[k][i + 1][0], k, i) for k in night for i in range(len(night[k]) - 1) if t[k][i][1] >= start)
    result = {}
    for origin in ([only[0]] if only else ar.at):
        ready, aboard, got = {}, set(), {}
        for d, a, k, i in hops:
            p, q = night[k][i][1], night[k][i + 1][1]
            if k not in aboard:
                first = ar.place[p] == origin and secs(night[k][i][3]) >= start and (not only or k in only[1])
                if not first and ready.get(p, 1 << 30) > d: continue
                aboard.add(k)
            s = ar.place[q]
            if s != origin and a < got.get(s, 1 << 30): got[s] = a
            for x in ar.at[s]:
                w = a + ar.walk(q, x)
                if w < ready.get(x, 1 << 30): ready[x] = w
        result[origin] = got
    return result


pairs = lambda r: {f"{a}>{b}" for a in r for b in r[a]}
brief = lambda s: [len(s), hashlib.sha256(" ".join(sorted(s)).encode()).hexdigest()[:16]]
archives, cases, rides = [], [], []
for s in sources:
    path, first, last = s.split(":"); archives.append((Archive(path), date.fromisoformat(first), date.fromisoformat(last)))
nights = {}
def draw():
    ar, a, b = rng.choice(archives); d = a + timedelta(rng.randrange((b - a).days + 1))
    if (id(ar), d) not in nights: nights[id(ar), d] = ar.night(d)
    return ar, d, nights[id(ar), d]

while len(cases) < 120:
    ar, day, night = draw(); start = secs(rng.choice(["23:30:00", "24:00:00", "24:05:00", "24:20:00"])); after = len(cases) % 2 == 0
    k = rng.choice(sorted(t for t in night if secs(night[t][-1][2]) >= start))
    i0 = rng.choice([0, 0, rng.randrange(len(night[k]) - 1)]); minutes = rng.randint(1, 15); changes = []
    for c in night[k][i0 + 1:]:
        for o, v in night.items():
            if ar.trips[o]["route_id"] == ar.trips[k]["route_id"]: continue
            for e in v[:-1]:
                gap = secs(e[3]) - secs(c[2])
                if ar.place[e[1]] == ar.place[c[1]] and ar.walk(c[1], e[1]) <= gap <= 1200 and secs(e[3]) >= start and (secs(c[2]) >= 86400) == after: changes.append((c, o, e))
    if not changes: continue
    c, o, e = rng.choice(sorted(changes)); late = (k, night[k][i0][0], minutes * 60)
    plan, bad = pairs(reach(ar, night, times(night), start)), pairs(reach(ar, night, times(night, late), start)); lost = plan - bad; holds = []
    if after and not lost: continue  # every case after midnight is one where the delay costs somebody the way home
    for m in range(1, 6):
        t = times(night, late, (o, e[0], m * 60)); now = pairs(reach(ar, night, t, start)); x, y = night[k].index(c), night[o].index(e)
        holds.append({"makes": t[k][x][0] + ar.walk(c[1], e[1]) <= t[o][y][1], "back": brief(lost & now), "newly": brief(bad - now)})
    cases.append({"date": str(day), "earliest": hhmm(start), "late": {"trip": k, "seq": late[1], "minutes": minutes}, "from": {"trip": k, "seq": c[0]}, "to": {"trip": o, "seq": e[0]},
                  "station": ar.place[c[1]], "arrives": c[2], "leaves": e[3], "walk": ar.walk(c[1], e[1]), "on_time": len(plan), "lost": brief(lost), "holds": holds})
while len(rides) < 80:
    ar, day, night = draw(); k = rng.choice(sorted(night)); go = [c for c in night[k][:-1] if secs(c[3]) >= 84600]
    if not go: continue
    c = rng.choice(go); origin, start = ar.place[c[1]], secs(c[3]); on = reach(ar, night, times(night), start, (origin, {k}))[origin]
    if not on: continue
    to = rng.choice(sorted(on)); minutes = rng.randint(1, 15); starts = {x for x in night for y in night[x][:-1] if ar.place[y[1]] == origin and secs(y[3]) >= start}
    now = reach(ar, night, times(night, (k, c[0], minutes * 60)), start, (origin, starts))[origin].get(to)
    rides.append({"date": str(day), "from": origin, "to": to, "trip": k, "leaves": c[3], "minutes": minutes, "planned": on[to], "arrives": now})
json.dump({"network": net, "seed": int(seed), "archives": [{"sha256": a.sha, "from": str(f), "to": str(l)} for a, f, l in archives], "cases": cases, "rides": rides}, open(out, "w"), indent=None, separators=(",", ":"))
print(net, len(cases), "changes,", sum(secs(c["arrives"]) >= 86400 for c in cases), "after midnight,", sum(c["lost"][0] > 0 for c in cases), "lose pairs;", len(rides), "journeys,", sum(r["arrives"] is None for r in rides), "lost")
