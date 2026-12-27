"""python3 scripts/import_day.py OUTDIR DAYS.ts NAME:FULL.json:FIRST:LAST [NAME:FULL.json:FIRST:LAST ...]

Cuts whole timetables (import_feed.py, import_net.py) into one file for each kind of day, so a browser loads only the day it is asked about.
Days on which the same services run share a file. Every trip of the day is kept, no time is edited, and the format is the one the engine reads.
DAYS.ts gets, for each network, the files and one letter for each date. Give two timetables of one network the same NAME, in order of date."""
import gzip, json, sys
from datetime import date, timedelta
from pathlib import Path
out, index, *sources = sys.argv[1:]
out = Path(out); out.mkdir(parents=True, exist_ok=True)
DAYS = "monday tuesday wednesday thursday friday saturday sunday".split()
nets = {}
for s in sources:
    name, path, a, b = s.split(":")
    feed, day, last = json.loads(Path(path).read_text()), date.fromisoformat(a), date.fromisoformat(b)
    net = nets.setdefault(name, {"first": a, "files": [], "days": ""}); known = {}
    assert day == date.fromisoformat(net["first"]) + timedelta(len(net["days"])), "the timetables must follow each other without a gap"
    running = {t["service"] for t in feed["trips"].values()}
    while day <= last:
        key = day.strftime("%Y%m%d")
        on = {c["service_id"] for c in feed["calendar"] if c["start_date"] <= key <= c["end_date"] and c[DAYS[day.weekday()]] == "1"}
        for e in feed["exceptions"]:
            if e["date"] == key: (on.add if e["exception_type"] == "1" else on.discard)(e["service_id"])
        on = frozenset(on & running)
        if on not in known:
            known[on] = len(net["files"])
            trips = {k: t for k, t in feed["trips"].items() if t["service"] in on}
            used = {v[1] for t in trips.values() for v in t["visits"]}
            cut = {**feed, "platforms": {k: v for k, v in feed["platforms"].items() if k in used}, "trips": trips,
                   "minima": {k: v for k, v in feed["minima"].items() if set(k.split("/")) <= used},
                   "calendar": [c for c in feed["calendar"] if c["service_id"] in on], "exceptions": [e for e in feed["exceptions"] if e["service_id"] in on]}
            file = f"day-{name}-{key}.json"; raw = (json.dumps(cut, separators=(",", ":")) + "\n").encode(); (out / file).write_bytes(raw)
            net["files"].append(f"/data/{file}"); print(file, day.strftime("%A"), len(trips), "trips,", len(raw), "bytes,", len(gzip.compress(raw, 6)), "with gzip")
        net["days"] += chr(97 + known[on]); day += timedelta(1)
Path(index).write_text("// Written by scripts/import_day.py. Each file is named after the first date it serves; the letters give the file of each date from `first` on.\n"
    "export const DAYS: Record<string, { first: string; files: string[]; days: string }> = " + json.dumps(nets, indent=1) + ";\n")
