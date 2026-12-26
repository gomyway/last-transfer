"""Compile the pinned public GTFS archive to a browser-readable timetable."""
import csv
import hashlib
import io
import json
import sys
from pathlib import Path
from zipfile import ZipFile

SHA = "6f254a5d3d4c728f0b96241cbc5cf87017cca1d9b290c17fda97d179c04a213f"


def seconds(stamp):
    h, m, s = map(int, stamp.split(":"))
    return h * 3600 + m * 60 + s


def compile_feed(source):
    if hashlib.sha256(source.read_bytes()).hexdigest() != SHA:
        raise ValueError("Archive differs from the committed BART timetable")
    with ZipFile(source) as archive:
        def rows(table):
            with archive.open(table + ".txt") as stream:
                return list(csv.DictReader(io.TextIOWrapper(stream, encoding="utf-8-sig")))

        stops = rows("stops")
        stations = {s["stop_id"]: s["stop_name"] for s in stops if s["location_type"] == "1"}
        platforms = {s["stop_id"]: s["parent_station"] for s in stops if s["location_type"] == "0"}
        trips = {t["trip_id"]: {"service": t["service_id"], "route": t["route_id"], "visits": []}
                 for t in rows("trips")}
        for s in rows("stop_times"):
            if s["pickup_type"] not in ("0", "") or s["drop_off_type"] not in ("0", ""):
                raise ValueError("Restricted boarding/alighting in this feed")
            trips[s["trip_id"]]["visits"].append([int(s["stop_sequence"]), s["stop_id"],
                                                   seconds(s["arrival_time"]), seconds(s["departure_time"])])
        for trip in trips.values():
            visits = trip["visits"]
            visits.sort()
            assert all(v[1] in platforms and v[2] <= v[3] for v in visits)
            assert all(a[0] < b[0] and a[3] <= b[2] for a, b in zip(visits, visits[1:]))
        minima = {}
        for rule in rows("transfers"):
            a, b = rule["from_stop_id"], rule["to_stop_id"]
            if rule["transfer_type"] != "2" or platforms[a] != platforms[b]:
                raise ValueError("Unsupported transfer rule in pinned feed")
            value = int(rule["min_transfer_time"])
            # Route-specific zeroes cannot raise either walking floor in this snapshot.
            if value:
                assert not any(rule[k] for k in ("from_route_id", "to_route_id", "from_trip_id", "to_trip_id"))
                minima[a + "/" + b] = max(value, minima.get(a + "/" + b, 0))
        return dict(sha256=SHA, stations=stations, platforms=platforms, calendar=rows("calendar"),
                    exceptions=rows("calendar_dates"), trips=trips, minima=minima)


if __name__ == "__main__":
    archive, output = map(Path, sys.argv[1:])
    compiled = compile_feed(archive)
    output.write_text(json.dumps(compiled, separators=(",", ":")) + "\n")
