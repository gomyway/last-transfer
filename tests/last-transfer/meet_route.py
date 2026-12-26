"""Second route finder with the MacArthur wait: check_route.py's search, on times moved by the wait.

The rule, written before the engine had it. On each night, take the last train that leaves MacArthur on each line
whose last departure there is at midnight or later (four trains in this timetable). Each of them waits for a train
of the four on the OTHER line that is still to come in, if riders from it can be on board no more than W minutes
after the waiting train would have left (its own delay and hold included); otherwise it does not wait for that
train. It leaves when the last train it waits for has been met, and stays that much later to the end of its run.
W = 0 changes nothing.
"""
import json
import sys
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from check_route import itinerary  # noqa: E402

PLACE, MIDNIGHT = "MCAR", 86400


def services(feed, day):
    key = day.replace("-", "")
    on = {r["service_id"] for r in feed["calendar"]
          if r["start_date"] <= key <= r["end_date"] and r[date.fromisoformat(day).strftime("%A").lower()] == "1"}
    for r in feed["exceptions"]:
        if r["date"] == key:
            (on.add if r["exception_type"] == "1" else on.discard)(r["service_id"])
    return on


def meeting(feed, day):
    """The night's last train of each line at MacArthur: trip, and its first and last row there."""
    on, last = services(feed, day), {}
    for tid, trip in feed["trips"].items():
        if trip["service"] not in on:
            continue
        rows = [v for v in trip["visits"] if feed["platforms"][v[1]] == PLACE]
        if not rows or rows[-1] == trip["visits"][-1] or rows[-1][3] < MIDNIGHT:
            continue
        if trip["route"] not in last or (rows[-1][3], tid) > (last[trip["route"]][2][3], last[trip["route"]][0]):
            last[trip["route"]] = (tid, rows[0], rows[-1])
    return last


def waits(feed, case, delay, hold, wait):
    """Extra seconds each of the four stands at MacArthur, by trip."""
    late, held, four = case["late"], case["hold"], meeting(feed, case["date"])
    now = {}
    for tid, first, last in four.values():
        d = delay * 60 if tid == late["trip"] else 0
        h = hold * 60 if tid == held["trip"] else 0
        now[tid] = (first[1], first[2] + (d if first[0] >= late["seq"] else 0) + (h if first[0] > held["seq"] else 0),
                    last[1], last[3] + (d if last[0] >= late["seq"] else 0) + (h if last[0] >= held["seq"] else 0), last[0])
    extra = {}
    for a, (_, _, platform, leaves, seq) in now.items():
        most = 0
        for b, (other, arrives, _, _, _) in now.items():
            if a == b or SAME[feed["trips"][a]["route"]] == SAME[feed["trips"][b]["route"]]:
                continue
            walk = max(60 if other != platform else 0, feed["minima"].get(other + "/" + platform, 0))
            need = arrives + walk - leaves
            if 0 < need <= wait * 60:
                most = max(most, need)
        if most:
            extra[a] = (seq, most)
    return extra


# Route numbers of the timetable: 1 and 2 are the two directions of the Antioch line, 3 and 4 of the Berryessa-Richmond line.
SAME = {"1": "yellow", "2": "yellow", "3": "orange", "4": "orange"}


def pairs(feed, case, delay, hold, wait):
    stand = waits(feed, case, delay, hold, wait)
    return {(a, b) for a in feed["stations"] for b in itinerary(feed, case, a, None, delay, hold, stand)}


def named(feed, case, delay, hold, wait):
    """Seconds to spare at the named change."""
    stand, spot = waits(feed, case, delay, hold, wait), []
    for end, column in (("from", 2), ("to", 3)):
        trip, seq = case["transfer"][end]["trip"], case["transfer"][end]["seq"]
        row = next(v for v in feed["trips"][trip]["visits"] if v[0] == seq)
        t = row[column] + (delay * 60 if trip == case["late"]["trip"] and seq >= case["late"]["seq"] else 0)
        for at, extra, applies in ((case["hold"]["seq"], hold * 60, trip == case["hold"]["trip"]), (*stand.get(trip, (0, 0)), True)):
            if applies and (seq > at or (seq == at and column == 3)):
                t += extra
        spot.append((row[1], t))
    (a, arrives), (b, leaves) = spot
    return leaves - arrives - max(60 if a != b else 0, feed["minima"].get(a + "/" + b, 0))


def answer(feed, case, wait):
    """Every field of the wait test, for one case and one wait."""
    late, od = case["late"]["minutes"], case.get("od")
    only = (lambda s: s & {tuple(od)}) if od else (lambda s: s)
    text = lambda s: " ".join(sorted(f"{a}>{b}" for a, b in s))
    stood = lambda d, h: {t: sec for t, (_, sec) in sorted(waits(feed, case, d, h, wait).items())}
    base, delayed = only(pairs(feed, case, 0, 0, wait)), only(pairs(feed, case, late, 0, wait))
    lost, out = base - delayed, {"baseline_pairs": len(base), "lost": text(base - delayed), "trains_that_wait.0": stood(late, 0)}
    change = 0 if named(feed, case, late, 0, wait) >= 0 else None
    whole = None if lost else 0
    for h in range(1, 6):
        held = only(pairs(feed, case, late, h, wait))
        out |= {f"holds.{h}.rescued": text(lost & held), f"holds.{h}.newly_lost": text(delayed - held), f"trains_that_wait.{h}": stood(late, h)}
        if change is None and named(feed, case, late, h, wait) >= 0:
            change = h
        if whole is None and lost <= held and delayed <= held:
            whole = h
    return out | {"least_hold_for_named_transfer": change, "least_hold_restoring_all_without_new_losses": whole}


if __name__ == "__main__":  # python3 meet_route.py: writes the expected answers. Run once, before the engine had the rule.
    here = Path(__file__).parent
    feed = json.loads((here / "../../public/data/bart-v72.json").read_text())
    asked = json.loads((here / "wait-test/scenarios.json").read_text())
    out = [{"id": c["id"], "wait": w, "fields": answer(feed, c["case"], w)} for c in asked["scenarios"] for w in asked["waits"]]
    (here / "wait-test/answers.json").write_text("[\n" + ",\n".join(json.dumps(x) for x in out) + "\n]\n")
    print(len(out), "cases,", sum(len(x["fields"]) for x in out), "fields")
