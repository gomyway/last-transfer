"""Cut the compiled timetable to the trips that can matter from 11:30 p.m. on.

A trip that has reached its last stop before the cutoff can carry nobody after it, so the engine
gives the same answer with or without it. tests/last-transfer/evening.test.ts checks this.
"""
import json
import sys
from pathlib import Path

# 20 minutes before the earliest cutoff: the longest delay (15) plus the longest hold (5).
EARLIEST = 23 * 3600 + 10 * 60
source, output = map(Path, sys.argv[1:])
feed = json.loads(source.read_text())
feed["trips"] = {k: t for k, t in feed["trips"].items() if t["visits"][-1][2] >= EARLIEST}
output.write_text(json.dumps(feed, separators=(",", ":")) + "\n")
print(len(feed["trips"]), "trips,", output.stat().st_size, "bytes")
