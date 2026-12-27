"""Expected answers for "I must be there by ...", from the published timetable archive itself. Shares no code or file with the app.

python3 -I tests/last-transfer/arrive_route.py NETWORK SEED OUT.json ARCHIVE:FIRST:LAST [ARCHIVE:FIRST:LAST]

For every train that leaves the first station before the deadline it rides that one train, on time and 1 to 15 minutes late, and scans every hop
between two stops in order of departure. The app instead searches in rounds, one round for each change of train.
The rules are ours: the delay starts where the rider gets on and stays to the end of that train's run; every other train is on time; changing on one
platform takes no time, another platform 1 minute, or longer where transfers.txt says so; no journey rides back through its first station;
arriving on the minute is in time. Boston only: a train may not reach a platform sooner than 2 minutes (or the planned gap, if shorter) after the train planned ahead of it.
A third of the cases have a tight change (at most 1 minute to spare on time), a third are at a weekend."""
import csv, hashlib, io, json, random, sys
from datetime import date, timedelta
from zipfile import ZipFile

net, seed, out, *sources = sys.argv[1:]
LINES, GAP = (None, None) if net == "bart" else ({"Red", "Orange", "Blue", "Mattapan"}, 120)
WEEK = "monday tuesday wednesday thursday friday saturday sunday".split()
rng, FAR = random.Random(int(seed)), 1 << 40


def secs(t):
    h, m, s = t.split(":")
    return int(h) * 3600 + int(m) * 60 + int(s)


class Book:
    def __init__(self, path):
        self.sha = hashlib.sha256(open(path, "rb").read()).hexdigest()
        with ZipFile(path) as z:
            table = lambda n: list(csv.DictReader(io.TextIOWrapper(z.open(n + ".txt"), "utf-8-sig")))
            self.weeks, self.special = table("calendar"), table("calendar_dates")
            self.service = {t["trip_id"]: t["service_id"] for t in table("trips") if LINES is None or t["route_id"] in LINES}
            self.stops = {}
            for r in table("stop_times"):
                if r["trip_id"] in self.service:
                    self.stops.setdefault(r["trip_id"], []).append((int(r["stop_sequence"]), r["stop_id"], secs(r["arrival_time"]), secs(r["departure_time"])))
            for v in self.stops.values(): v.sort()
            up = {s["stop_id"]: s["parent_station"] or s["stop_id"] for s in table("stops")}
            self.name = {s["stop_id"]: s["stop_name"] for s in table("stops")}
            self.home = {v[1]: up[v[1]] for x in self.stops.values() for v in x}
            self.least = {}
            for r in table("transfers"):
                if r["transfer_type"] == "2" and r["min_transfer_time"]:
                    k = r["from_stop_id"], r["to_stop_id"]
                    self.least[k] = max(self.least.get(k, 0), int(r["min_transfer_time"]))

    def day(self, d):
        s = d.strftime("%Y%m%d")
        on = {w["service_id"] for w in self.weeks if w["start_date"] <= s <= w["end_date"] and w[WEEK[d.weekday()]] == "1"}
        on |= {e["service_id"] for e in self.special if e["date"] == s and e["exception_type"] == "1"}
        on -= {e["service_id"] for e in self.special if e["date"] == s and e["exception_type"] == "2"}
        return {t: v for t, v in self.stops.items() if self.service[t] in on}

    def need(self, a, b): return max(60 if a != b else 0, self.least.get((a, b), 0))


def moved(day, trip, seq, late):
    """trip -> rows of [stop, arrival, departure], the late train moved, and in Boston every train that it holds up."""
    t = {k: [[p, a, d] for _, p, a, d in v] for k, v in day.items()}
    for row, (s, *_) in zip(t[trip], day[trip]):
        if s >= seq: row[1] += late; row[2] += late
    if not GAP or not late: return t
    track = {}
    for k, v in day.items():
        for i, (_, p, a, d) in enumerate(v[:-1]): track.setdefault(p, []).append((d, a, k, i))
    for v in track.values(): v.sort()
    again = True
    while again:
        again = False
        for v in track.values():
            for (d0, _, k0, i0), (_, a1, k1, i1) in zip(v, v[1:]):
                short = t[k0][i0][2] + min(GAP, a1 - d0) - t[k1][i1][1]
                if k0 != k1 and short > 0:
                    again = True
                    for row in t[k1][i1:]: row[1] += short; row[2] += short
    return t


def arrival(book, day, t, trip, seq, goal, by):
    """Earliest arrival at goal, riding this train from where it is boarded, and the least time to spare at a change on that way."""
    at = next(i for i, v in enumerate(day[trip]) if v[0] == seq); start = book.home[day[trip][at][1]]
    hops = sorted((v[i][2], v[i + 1][1], k, i) for k, v in t.items() for i in range(len(v) - 1) if v[i][2] >= t[trip][at][2] and v[i + 1][1] <= by)
    here, on, best = {}, {}, (FAR, 0)   # here: stop -> list of (time, spare); on: train -> spare
    for d, a, k, i in hops:
        p, q = t[k][i][0], t[k][i + 1][0]
        if k == trip and i == at: on[k] = FAR
        elif book.home[p] == start: on.pop(k, None); continue
        for x, spare, came in here.get(book.home[p], ()):
            left = d - x[1] - book.need(x[0], p)
            if came != k and left >= 0: on[k] = max(on.get(k, -1), min(spare, left))
        if k not in on: continue
        if book.home[q] == start: on.pop(k); continue
        if book.home[q] == goal and a < best[0]: best = a, on[k]
        elif book.home[q] == goal and a == best[0]: best = a, max(best[1], on[k])
        here.setdefault(book.home[q], []).append(((q, a), on[k], k))
    return best


def answer(book, day, a, b, by):
    open_, rows, spare = [0, 5, 10, 15], [], None
    leave = {}
    for k, v in day.items():
        for s, p, _, d in v[:-1]:
            if book.home[p] == a and d < by: leave.setdefault(d, []).append((k, s))
    for d in sorted(leave, reverse=True):
        here = []
        near = {k: v for k, v in day.items() if v[-1][2] >= d and v[0][3] <= by}
        for k, s in leave[d]:
            if day[k][-1][0] == s: continue
            on_time, gap = arrival(book, near, moved(near, k, s, 0), k, s, b, by)
            if on_time > by: continue
            safe = 0
            while safe < 15 and arrival(book, near, moved(near, k, s, 60 * safe + 60), k, s, b, by)[0] <= by: safe += 1
            here.append((safe, on_time, k))
            if spare is None: spare = gap
        for safe, on_time, k in sorted(here, key=lambda x: (-x[0], x[2])):
            for level in [x for x in open_ if x <= safe]: rows.append({"late": level, "leaves": d, "arrives": on_time, "inTimeUpTo": safe}); open_.remove(level)
        if not open_: break
    return rows, spare


books = []
for s in sources:
    path, first, last = s.split(":"); books.append((Book(path), date.fromisoformat(first), date.fromisoformat(last)))
cases, days, tight, free, weekend = [], {}, 0, 0, 0
while len(cases) < 150:
    book, first, last = rng.choice(books); d = first + timedelta(rng.randrange((last - first).days + 1)); end = d.weekday() > 4
    if len(cases) % 3 == 0 and not end: continue
    if (id(book), d) not in days: days[id(book), d] = book.day(d)
    day = days[id(book), d]; a, b = rng.sample(sorted(set(book.home.values())), 2); by = rng.randrange(5 * 12, 23 * 12) * 300
    rows, spare = answer(book, day, a, b, by)
    is_tight = spare is not None and spare <= 60
    if len(cases) % 3 == 1 and not is_tight: continue
    tight += is_tight; weekend += end
    cases.append({"date": str(d), "from": a, "to": b, "by": by, "spare": None if spare in (None, FAR) else spare, "rows": rows})
json.dump({"network": net, "seed": int(seed), "archives": [b.sha for b, *_ in books], "tight": tight, "weekend": weekend, "cases": cases}, open(out, "w"), separators=(",", ":"))
print(net, len(cases), "cases,", tight, "with a tight change,", weekend, "at a weekend,", sum(not c["rows"] for c in cases), "with no train in time,", sum(len(c["rows"]) < 4 for c in cases), "where a level has no train")
