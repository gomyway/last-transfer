import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { type BusFeed, busHome, RULES } from "../../src/last-transfer/bus.ts";
import type { Feed } from "../../src/last-transfer/engine.ts";
import { BART, fileFor, MBTA, NETS, type Net } from "../../src/last-transfer/nets.ts";
import { BUSES } from "../../src/last-transfer/bus-nets.ts";
import { ride } from "../../src/last-transfer/rider.ts";
import { strand } from "../../src/last-transfer/strand.ts";

const read = (f: string) => JSON.parse(readFileSync(new URL(f, import.meta.url), "utf8"));
const bus = Object.fromEntries(NETS.map(n => [n.id, read(`../../public${BUSES[n.id].file}`) as BusFeed]));
const home = (net: Net, ask: { date: string; from: string; to: string; minutes: number }) => {
  const f: Feed = read(`../../public${fileFor(net, ask.date)}`), r = ride(f, ask)!;
  assert.equal(r.home, false); const s = strand(f, r).map(x => ({ station: x.station, at: x.at }));
  return busHome(bus[net.id], ask.date, s, ask.to);
};
for (const net of NETS) test(`${net.city}: every night bus agrees with the published timetable, worked out by another program`, () => {
  const cases: [string, [string, number][], string, number | null, number | null][] = read(`./archive/bus-${net.id}.json`); let none = 0;
  for (const [date, starts, to, arr, buses] of cases) {
    const b = busHome(bus[net.id], date, starts.map(([station, at]) => ({ station, at })), to), say = `${date} ${JSON.stringify(starts)} ${to}`;
    assert.notEqual(b, undefined, say); assert.equal(b?.legs.length ?? null, buses, say);
    if (!b) { none++; continue; }
    assert.ok(Math.abs(b.arr - arr!) <= 60, `${say}: ${b.arr} and ${arr}`); // whole metres can round a walk up by a minute
    let t = b.start.at + RULES.out; // each bus can be reached from the one before it
    for (const [i, l] of b.legs.entries()) { t += (i ? RULES.spare : 0) + l.walk * 60; assert.ok(t <= l.dep && l.dep <= l.arr, `${say} ${JSON.stringify(b)}`); t = l.arr; }
    assert.equal(t + b.walk * 60, b.arr); assert.ok(b.arr <= RULES.end);
  }
  assert.ok(cases.length > 100 && none > 20 && none < cases.length - 50, `${cases.length} ${none}`);
});
test("airport to Berkeley, 7 minutes late: the 805 and the 800, home at 2:00 a.m.", () => {
  const b = home(BART, { date: "2027-01-23", from: "OAKL", to: "DBRK", minutes: 7 })!;
  assert.deepEqual([b.start.station, b.legs.map(l => [l.route, Math.floor(l.dep / 60) - 1440, Math.floor(l.arr / 60) - 1440]), Math.floor(b.arr / 60) - 1440], ["COLS", [["805", 47, 85], ["800", 101, 119]], 120]);
});
test("Mattapan to Harvard: the bus starts at the change that fails, not before it", () => assert.equal(home(MBTA, { date: "2027-01-11", from: "place-matt", to: "place-harsq", minutes: 7 })!.start.station, "place-asmnl"));
test("no bus, no timetable for the night, and the night the clocks change are told apart", () => {
  const ask = (date: string, to = "DBRK") => busHome(bus.bart, date, [{ station: "COLS", at: 88320 }], to);
  assert.equal(ask("2027-01-23", "SFIA"), null); assert.ok(ask("2027-04-02")); assert.equal(ask("2027-04-03"), undefined); assert.equal(ask("2027-06-01"), undefined); assert.equal(ask("2027-03-13"), undefined); assert.equal(ask("2026-12-25"), undefined);
});
