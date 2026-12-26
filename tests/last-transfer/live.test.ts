import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import type { Feed } from "../../src/last-transfer/engine.ts";
import { apart, fileFor, minutesLate, NEAREST, onBoard, pacific, readBoard, sameTrain } from "../../src/last-transfer/live.ts";
import { more, ride } from "../../src/last-transfer/rider.ts";
import { servicesOn } from "../../src/last-transfer/timetable.ts";

const read = (f: string): Feed => JSON.parse(readFileSync(new URL("../../public/data/" + f, import.meta.url), "utf8"));
const now = read("bart-to-2027-01-10-evening.json"), main = read("bart-v72-evening.json");
const row = (o: object) => ({ minutes: "4", delay: "0", cancelflag: "0", ...o });
const reply = (time: string, date: string, etd: unknown) => ({ root: { date, time, station: [{ abbr: "OAKL", etd }] } });

test("a night belongs to the day it began, in BART's time zone", () => {
  assert.deepEqual(pacific(new Date("2026-12-27T08:15:30Z")), { date: "2026-12-26", at: 24 * 3600 + 15 * 60 + 30 });
  assert.deepEqual(pacific(new Date("2027-01-01T08:00:00Z")), { date: "2026-12-31", at: 86400 });
  assert.deepEqual(pacific(new Date("2026-12-26T20:00:00Z")), { date: "2026-12-26", at: 43200 });
  assert.deepEqual(pacific(new Date("2027-07-02T06:45:00Z")), { date: "2027-07-01", at: 85500 }); // summer time
});
test("every night has trains in the file chosen for it, and both files name the same stations", () => {
  assert.deepEqual(now.stations, main.stations); assert.deepEqual(now.platforms, main.platforms); assert.deepEqual(now.minima, main.minima);
  for (let d = Date.parse("2026-12-26"); d <= Date.parse("2027-08-08"); d += 864e5) {
    const date = new Date(d).toISOString().slice(0, 10), feed = fileFor(date).includes("v72") ? main : now, on = servicesOn(feed, date);
    assert.ok(Object.values(feed.trips).some(t => on.has(t.service)), date);
  }
});
test("a real reply from BART is read, 26 December 2026, 1:58 a.m.", () => {
  const b = readBoard({ "?xml": {}, root: { date: "12/26/2026", time: "01:58:17 AM PST", station: [{ name: "Milpitas", abbr: "MLPT", etd: [{ destination: "Berryessa", abbreviation: "BERY", limited: "0", estimate: [{ minutes: "Leaving", platform: "1", direction: "South", length: "5", color: "ORANGE", hexcolor: "#ff9933", bikeflag: "1", delay: "611", cancelflag: "0", dynamicflag: "0" }] }] }] } });
  assert.deepEqual(b, { time: { date: "2026-12-25", at: 26 * 3600 - 103 }, trains: [{ to: "BERY", name: "Berryessa", in: 0, late: 611, cancelled: false }] });
  assert.equal(minutesLate(b.trains[0]), 11);
  assert.equal(apart(b.time, { date: "2026-12-26", at: 4 * 3600 }), 121 + 43 / 60);
});
test("bad replies are refused, and a row that cannot be read is left out", () => {
  for (const x of [null, {}, { root: {} }, "no", { root: { date: "02/31/2027", time: "01:00:00 AM PST" } }]) assert.throws(() => readBoard(x));
  assert.deepEqual(readBoard({ root: { date: "12/26/2026", time: "12:10:00 AM PST", station: [{ message: { error: "Updates are temporarily unavailable." } }] } }), { time: { date: "2026-12-25", at: 87000 }, trains: [] });
  const b = readBoard(reply("11:50:00 PM PST", "12/26/2026", [{ destination: "Coliseum", abbreviation: "COLS", estimate: [row({ minutes: "soon" }), row({ delay: undefined }), row({ minutes: "9", cancelflag: "1", delay: "-20" })] }]));
  assert.deepEqual(b.trains, [{ to: "COLS", name: "Coliseum", in: 9, late: 0, cancelled: true }]);
});
test("a row is matched to its train by last station and due time, or not at all", () => {
  const r = ride(now, { date: "2026-12-26", from: "OAKL", to: "DBRK", minutes: 7 })!, last = r.trains.at(-1)!;
  const due = last.departs, at = (s: number) => { const m = Math.floor(s / 60) % 60, h = Math.floor(s / 3600) % 24; return `${String(h % 12 || 12).padStart(2, "0")}:${String(m).padStart(2, "0")}:00 ${h < 12 ? "AM" : "PM"} PST`; };
  const board = (minutes: number, late: number, abbreviation: string) => readBoard(reply(at(due - minutes * 60 + late), due >= 86400 ? "12/27/2026" : "12/26/2026", [{ destination: "x", abbreviation, estimate: [row({ minutes: String(minutes), delay: String(late) })] }]));
  for (const [m, late] of [[4, 0], [4, 420], [0, 600]]) { const b = board(m, late, last.to); assert.equal(sameTrain(b, b.trains[0], r.trains)?.trip, last.trip); }
  const wrong = board(4, 0, "ANTC"); assert.equal(sameTrain(wrong, wrong.trains[0], r.trains), undefined);
});
test("the current timetable: the route finder and the engine agree on who gets home", () => {
  let n = 0, lost = 0;
  for (const date of ["2026-12-26", "2026-12-27", "2026-12-30", "2026-12-31", "2027-01-01"]) for (const from of ["OAKL", "DUBL", "ANTC", "EMBR", "RICH"]) for (const to of ["DBRK", "SFIA", "BERY", "DUBL"]) for (const minutes of [3, 9, 15]) {
    if (from === to) continue;
    const r = ride(now, { date, from, to, minutes }); if (!r) continue;
    n++; assert.equal(r.home, !!r.now, `${date} ${from} ${to} ${minutes}`);
    if (!r.home) { lost++; assert.equal(more(now, r).ok[minutes - 1], false); }
  }
  assert.ok(n > 150 && lost > 20, `${n} journeys, ${lost} lost`);
});
test("late trains to one last station are far enough apart to be told apart by due time", () => {
  let least = Infinity;
  for (const [feed, date] of [[now, "2026-12-26"], [now, "2026-12-30"], [now, "2026-12-31"], [main, "2027-01-23"], [main, "2027-01-24"], [main, "2027-02-10"]] as const) for (const from of Object.keys(feed.stations)) {
    const r = ride(feed, { date, from, to: from === "MCAR" ? "OAKL" : "MCAR", minutes: 1 }), byEnd = new Map<string, number>();
    for (const t of r?.trains ?? []) { const e = t.to === "SFIA" ? "MLBR" : t.to, was = byEnd.get(e); if (was !== undefined) least = Math.min(least, t.departs - was); byEnd.set(e, t.departs); }
  }
  assert.ok(least >= 360, `${least} seconds`);
});
test("replies saved from BART: trains, a station with none, and a refusal", () => {
  const sent = (f: string) => JSON.parse(readFileSync(new URL(`boards/${f}.json`, import.meta.url), "utf8")), at = { date: "2026-12-26", at: 8 * 3600 + 33 * 60 + 33 };
  const cols = readBoard(sent("COLS")); assert.deepEqual(cols.time, at);
  assert.deepEqual(cols.trains.filter(x => x.late).map(x => [x.to, x.in, minutesLate(x)]), [["RICH", 10, 2], ["DALY", 13, 2]]);
  assert.equal(cols.trains.length, sent("COLS").root.station[0].etd.flatMap((e: any) => e.estimate).length);
  assert.deepEqual(readBoard(sent("OAKL")), { time: at, trains: [] });
  assert.throws(() => readBoard(sent("refused")));
});
test("the live side starts at a station BART's board covers", () => {
  assert.equal(onBoard("OAKL"), false); assert.equal(onBoard(NEAREST), true);
  assert.deepEqual(Object.keys(now.stations).filter(s => !onBoard(s)), ["OAKL"]);
});
