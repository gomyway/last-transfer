"""Check kept app results against a second, separately written route finder (check_route.py).

For each sampled case it finds, from every station, all stations reachable on time, with the delay
and with the delay plus each hold, then compares lost, rescued and newly lost pairs with the kept output.
Usage: python3 tests/last-transfer/crosscheck.py [sample size, default 40]
"""
import json
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from check_route import itinerary  # noqa: E402

root = Path(__file__).parents[2]
feed = json.loads((root / "public/data/bart-v72-evening.json").read_text())
rows = [json.loads(x) for x in (root / "proof/cases/cases.jsonl").read_text().splitlines()]
rows = [r for r in rows if r.get("holds")]
size = int(sys.argv[1]) if len(sys.argv) > 1 else 40
random.seed(9388)
sample = random.sample(rows, min(size, len(rows)))


def pairs(case, delay, hold):
    return {f"{a}>{b}" for a in feed["stations"] for b in itinerary(feed, case, a, None, delay, hold)}


checked = wrong = 0
for row in sample:
    case = row["input"]
    late = case["late"]["minutes"]
    delayed = pairs(case, late, 0)
    lost = pairs(case, 0, 0) - delayed
    results = [("lost", lost, row["lost"])]
    for h in row["holds"]:
        held = pairs(case, late, h["minutes"])
        results += [(f"rescued at {h['minutes']}", lost & held, h["rescued"]), (f"newly lost at {h['minutes']}", delayed - held, h["newLosses"])]
    for what, mine, theirs in results:
        checked += 1
        if mine != set(theirs):
            wrong += 1
            print("DIFFERENT", case["date"], case["late"], case["hold"], what, len(mine), len(theirs))
print(f"{checked - wrong} of {checked} pair lists agree, over {len(sample)} cases drawn from {len(rows)}")
sys.exit(1 if wrong else 0)
