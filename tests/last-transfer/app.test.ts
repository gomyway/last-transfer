import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { type Feed } from "../../src/last-transfer/engine.ts";
import { best, better, groups, headline, closedOnTime, everyWait, missedByHold, outcome, search, solve } from "../../src/last-transfer/answer.ts";
import { client } from "../../src/last-transfer/client.ts";
import { EXAMPLES } from "../../src/last-transfer/examples.ts";
import { BENEFIT } from "../../src/benefit.ts";
import { type Reply, type Request, run } from "../../src/last-transfer/protocol.ts";
import { anyChange, clockTime, lateTrips, longDate } from "../../src/last-transfer/timetable.ts";

const read = (f: string): Feed => JSON.parse(readFileSync(new URL(`../../public/data/${f}`, import.meta.url), "utf8"));
const feed = read("bart-v72-evening.json"), full = read("bart-v72.json");
const [lt02, lt10, lt07] = EXAMPLES.map(e => e.case);
const counts = (c: typeof lt02) => solve(feed, c).holds.map(h => [h.rescued.length, h.newLosses.length]);

test("LT-02: 35 lost, 3 minutes restores all, 4 minutes breaks 20 more", () => {
  const r = solve(feed, lt02);
  assert.equal(r.lost.length, 35);
  assert.ok(r.lost.every(p => p.startsWith("OAKL>")));
  assert.deepEqual(counts(lt02), [[0, 0], [0, 0], [35, 0], [25, 20], [25, 20]]);
  const four = groups(r, 4).map(g => [g.station, g.cut]);
  assert.deepEqual(four, [["OAKL", 10], ["FRMT", 10], ["UCTY", 10]]);
  assert.equal(headline(feed, lt02, r), "Hold the last train 3 minutes. 35 stations come back.");
  assert.equal(outcome(feed, r, 0), "With no hold, 35 stations cannot be reached from Oakland Airport.");
  assert.equal(outcome(feed, r, 3), "Held 3 minutes: all 35 are back, and no new pair is lost.");
  assert.equal(outcome(feed, r, 4), "Held 4 minutes: 25 of 35 are back, but 10 stations cannot be reached from Oakland Airport. 20 station pairs that still worked are newly lost.");
});
test("the first example's headline holds at every wait at MacArthur; the 4-minute harm does not", () => {
  for (let wait = 0; wait <= 10; wait++) { const c = { ...lt02, wait }; assert.equal(headline(feed, c, solve(feed, c)), "Hold the last train 3 minutes. 35 stations come back."); }
  assert.deepEqual(everyWait(feed, lt02).map(x => [x.from, x.to, x.dark]), [[0, 0, [35, 35, 35, 0, 30, 30]], [1, 1, [35, 35, 35, 0, 0, 30]], [2, 10, [35, 35, 35, 0, 0, 0]]]);
});
test("the second example holds only without a wait; from 2 minutes the wait itself costs 27 pairs", () => {
  assert.deepEqual(everyWait(feed, lt10).map(x => [x.from, x.to, x.dark[0], x.dark[1], x.best.kind]), [[0, 0, 12, 0, "all"], [1, 1, 0, 0, "unneeded"], [2, 10, 27, 27, "none"]]);
});
test("LT-10: the change needs 3 minutes, 1 restores every pair", () => {
  const r = solve(feed, lt10);
  assert.deepEqual([r.scheduledReachable, r.lost.length, r.leastHoldForTransfer, r.leastHoldForNetwork], [2033, 12, 3, 1]);
  assert.deepEqual(counts(lt10), Array(5).fill([12, 0]));
  assert.ok(r.lost.every(p => /^(SBRN|SSAN)>/.test(p)));
});
test("LT-07: 116 lost, holding this train brings none back, holding another brings back 28", () => {
  const r = solve(feed, lt07);
  assert.deepEqual([r.scheduledReachable, r.lost.length, r.leastHoldForTransfer, r.leastHoldForNetwork], [1842, 116, null, null]);
  assert.deepEqual(counts(lt07), Array(5).fill([0, 0]));
  const options = [...search(feed, lt07)].flatMap(s => s.option ? [s.option] : []);
  assert.ok(options.length > 5);
  const top = options.sort(better)[0].best;
  assert.deepEqual([top.minutes, top.rescued, top.newLosses], [3, 28, 0]);
  assert.equal(best(r).kind, "none");
});
test("the evening file gives the same answers as the whole timetable", () => {
  for (const date of ["2027-01-13", "2027-01-18", "2027-01-23", "2027-01-24"]) for (const earliest of ["23:30", "24:05"]) {
    const a = lateTrips(full, date, earliest);
    assert.deepEqual(lateTrips(feed, date, earliest), a);
    for (const t of a.filter((_, i) => i % 6 === 0)) {
      const c = { date, earliest, late: { trip: t.id, seq: 0, minutes: 9 }, connection: anyChange(feed, date, t.id) };
      assert.deepEqual(solve(feed, c), solve(full, c));
    }
  }
});
test("search finds a hold at least as good as the example's", () => {
  const all = [...search(feed, lt02)].flatMap(s => s.option ? [s.option] : []);
  assert.ok(all.some(o => o.best.kind === "all" && o.best.minutes === 3));
});
test("replies to an old request are dropped", () => {
  const port: any = { sent: [], postMessage(r: Request) { this.sent.push(r); }, onmessage: null }, seen: Reply[] = [];
  const ask = client(port, r => seen.push(r));
  ask({ kind: "solve", case: lt02 }); ask({ kind: "solve", case: lt10 });
  for (const { id } of [...port.sent].reverse()) port.onmessage({ data: { id, error: "x" } });
  assert.deepEqual(seen.map(s => s.id), [2]);
});
test("a search stops when a newer request arrives", async () => {
  let latest = 1; const out: Reply[] = [];
  await run({ id: 1, job: { kind: "find", case: lt02 } }, { feed: async () => feed, full: async () => full, reply: r => out.push(r),
    latest: () => latest, now: () => 0, pause: async () => { latest = 2; } });
  assert.ok(!out.some(r => "answer" in r));
});
test("times and dates read as a person says them", () => {
  assert.equal(clockTime(24 * 3600 + 300), "12:05 a.m.");
  assert.equal(longDate("2027-01-23"), "Saturday 23 January 2027");
});
test("the reason 4 minutes fails is a missed change that the engine confirms", () => {
  const m = missedByHold(feed, lt02, solve(feed, lt02));
  assert.deepEqual(m.map(x => [x.minutes, x.train, x.last]), [[4, "ANTC", true]]);
});
test("a lamp is lit only where the engine finds a journey on time", () => {
  const closed = closedOnTime(feed, lt02, "OAKL", "from"), r = solve(feed, lt02);
  assert.ok(r.lost.every(p => !closed.includes(p.split(">")[1])));
  assert.equal(new Set([...closed, ...r.lost.map(p => p.split(">")[1])]).size, closed.length + 35);
});
test("the benefit figures on the page are the measured ones", () => {
  const s = JSON.parse(readFileSync(new URL("../../proof/cases/summary.json", import.meta.url), "utf8"));
  assert.deepEqual(BENEFIT, { cases: s.cases, holds: s.rule.holds, nothing: s.rule.bringNothingBack, harm: s.rule.breakOtherPairs, nights: s.nights.length });
});
