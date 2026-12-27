"""Compile the timetable in force until 10 January 2027, so the rider's side can answer for tonight before the main timetable starts.

python3 scripts/import_now.py google_transit_20260810-20270108_v06.zip public/data/bart-to-2027-01-10-evening.json
With a third name, the whole timetable is written there too, for import_day.py.
Same compiler as the main timetable (import_feed.py), then the same evening cut as make_evening.py, and only the services that run from FROM to TO.
"""
import json
import sys
from datetime import date, timedelta
from pathlib import Path

import import_feed

import_feed.SHA = "0147b809d264acbb6b882ffd4d73f886abf2c5c77779c04448899f4416a87202"
FROM, TO, EARLIEST = date(2026, 12, 26), date(2027, 1, 10), 23 * 3600 + 10 * 60
DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]
source, output, *whole = map(Path, sys.argv[1:])
feed = import_feed.compile_feed(source)
for w in whole: w.write_text(json.dumps(feed, separators=(",", ":")) + "\n")
used = set()
for i in range((TO - FROM).days + 1):
    d = FROM + timedelta(i)
    s = d.strftime("%Y%m%d")
    on = {c["service_id"] for c in feed["calendar"] if c["start_date"] <= s <= c["end_date"] and c[DAYS[d.weekday()]] == "1"}
    for e in feed["exceptions"]:
        if e["date"] == s:
            (on.add if e["exception_type"] == "1" else on.discard)(e["service_id"])
    print(d, d.strftime("%a"), len([t for t in feed["trips"].values() if t["service"] in on]), "trips")
    used |= on
clip = lambda s: max(s, FROM.strftime("%Y%m%d"))
feed["calendar"] = [{**c, "start_date": clip(c["start_date"])} for c in feed["calendar"] if c["service_id"] in used]
feed["exceptions"] = [e for e in feed["exceptions"] if e["service_id"] in used and e["date"] >= FROM.strftime("%Y%m%d")]
feed["trips"] = {k: t for k, t in feed["trips"].items() if t["service"] in used and t["visits"][-1][2] >= EARLIEST}
output.write_text(json.dumps(feed, separators=(",", ":")) + "\n")
print(len(feed["trips"]), "trips,", output.stat().st_size, "bytes")
