"""Independent, single-origin timetable check. Enumerates rides and transfers."""
import heapq
import json
import sys
from collections import defaultdict
from datetime import date


def itinerary(feed, scenario, origin, destination, delay, hold, stand=None):
    # stand: {trip: (stop sequence, seconds)}, extra time a train waits at a stop, worked out in meet_route.py.
    day = date.fromisoformat(scenario["date"])
    key = day.strftime("%Y%m%d")
    service = {r["service_id"] for r in feed["calendar"]
               if r["start_date"] <= key <= r["end_date"] and r[day.strftime("%A").lower()] == "1"}
    for row in feed["exceptions"]:
        if row["date"] == key:
            (service.add if row["exception_type"] == "1" else service.discard)(row["service_id"])
    earliest = sum(int(n) * unit for n, unit in zip(scenario["earliest"].split(":"), (3600, 60, 1)))
    departure = defaultdict(list)
    runs = {}
    for tid, trip in feed["trips"].items():
        if trip["service"] not in service:
            continue
        visits = []
        for seq, platform, arr, dep in trip["visits"]:
            late = delay * 60 if tid == scenario["late"]["trip"] and seq >= scenario["late"]["seq"] else 0
            held = tid == scenario["hold"]["trip"]
            at, extra = (stand or {}).get(tid, (0, 0))
            arrival = arr + late + (extra if seq > at else 0) + (hold * 60 if held and seq > scenario["hold"]["seq"] else 0)
            departure_time = dep + late + (extra if seq >= at else 0) + (hold * 60 if held and seq >= scenario["hold"]["seq"] else 0)
            if visits and feed["platforms"][visits[-1][0]] == feed["platforms"][platform]:
                visits[-1] = (platform, visits[-1][1], departure_time, dep)
            else:
                visits.append((platform, arrival, departure_time, dep))
        runs[tid] = visits
        for i, (platform, _, dep, scheduled) in enumerate(visits[:-1]):
            if dep >= earliest:
                departure[feed["platforms"][platform]].append((platform, tid, i, dep, scheduled))
    # For each attainable platform, try every departing train; enumerate every downstream alighting.
    # Earlier arrival dominates later arrival at the same platform, as all changes use a platform floor.
    queue = [(earliest, "", [])]
    seen = set()
    witnesses = {}
    while queue:
        when, platform, legs = heapq.heappop(queue)
        if platform in seen:
            continue
        seen.add(platform)
        here = feed["platforms"][platform] if platform else origin
        if here != origin:
            witnesses.setdefault(here, legs)
        if destination is not None and here == destination:
            return legs
        for boarding, train, ix, dep, scheduled in departure[here]:
            if not platform and scheduled < earliest:
                continue
            walk = max(60 if platform and platform != boarding else 0,
                       feed["minima"].get(platform + "/" + boarding, 0))
            if when + walk > dep:
                continue
            for end, arrival, _, _ in runs[train][ix + 1:]:
                if feed["platforms"][end] == origin:
                    break
                if end not in seen:
                    if legs and legs[-1][0] == train:
                        route = legs[:-1] + [(train, legs[-1][1], legs[-1][2], end, arrival)]
                    else:
                        route = legs + [(train, boarding, dep, end, arrival)]
                    heapq.heappush(queue, (arrival, end, route))
    return witnesses if destination is None else None


if __name__ == "__main__":
    source, origin, dest, delay, hold = sys.argv[1:]
    with open("data/timetable.json") as f:
        feed = json.load(f)
    with open(source) as f:
        scenario = json.load(f)
    print(json.dumps(itinerary(feed, scenario, origin, dest, int(delay), int(hold))))
