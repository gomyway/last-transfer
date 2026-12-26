import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { analyze, type Feed } from "../../src/last-transfer/engine.ts";

// The sealed wait test. wait-test/answers.json came from the second route finder (meet_route.py) and was committed before the engine had the rule.
const read = (f: string) => JSON.parse(readFileSync(new URL(f, import.meta.url), "utf8"));
const { scenarios } = read("wait-test/scenarios.json"), answers: { id: string; wait: number; fields: Record<string, unknown> }[] = read("wait-test/answers.json");
const list = (l: string[]) => [...l].sort().join(" ");

test("every field of the sealed wait test", () => {
  const feed: Feed = read("../../public/data/bart-v72.json");
  let passed = 0, total = 0;
  for (const { id, wait, fields } of answers) {
    const s = scenarios.find((x: { id: string }) => x.id === id).case, r = analyze(feed, { ...s, wait });
    const got: Record<string, unknown> = { baseline_pairs: r.scheduledReachable, lost: list(r.lost), "trains_that_wait.0": r.waiting ?? {},
      least_hold_for_named_transfer: r.leastHoldForTransfer, least_hold_restoring_all_without_new_losses: r.leastHoldForNetwork };
    for (const h of r.holds) Object.assign(got, { [`holds.${h.minutes}.rescued`]: list(h.rescued), [`holds.${h.minutes}.newly_lost`]: list(h.newLosses), [`trains_that_wait.${h.minutes}`]: h.waiting ?? {} });
    assert.deepEqual(Object.keys(got).sort(), Object.keys(fields).sort());
    for (const [k, want] of Object.entries(fields)) { total++; try { assert.deepEqual(got[k], want); passed++; } catch { console.log(`# DIFFERENT ${id} wait ${wait} ${k}`); } }
    if (!wait) assert.deepEqual(r, analyze(feed, s), "a wait of 0 is the old engine");
  }
  console.log(`# wait test ${passed}/${total}`);
  assert.equal(passed, total);
});
test("a wait that is not 0 to 10 whole minutes is refused", () => {
  const feed: Feed = read("../../public/data/bart-v72-evening.json");
  for (const wait of [-1, 11, 1.5, NaN]) assert.throws(() => analyze(feed, { ...scenarios[0].case, wait }), /Wait must be/);
});
