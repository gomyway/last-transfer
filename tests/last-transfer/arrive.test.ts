import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import test from "node:test";
import { arrive, dayFile, type Row } from "../../src/last-transfer/arrive.ts";
import type { Feed } from "../../src/last-transfer/engine.ts";
import { fileFor, NETS } from "../../src/last-transfer/nets.ts";
import { ride, runs } from "../../src/last-transfer/rider.ts";
import { clockTime } from "../../src/last-transfer/timetable.ts";

const read = (f: string) => JSON.parse(readFileSync(new URL(f, import.meta.url), "utf8")), days = new Map<string, Feed>();
const day = (net: string, date: string) => { const f = dayFile(net, date)!; if (!days.has(f)) days.set(f, read(`../../public${f}`)); return days.get(f)!; };
type Want = { late: number; leaves: number; arrives: number; inTimeUpTo: number };
const flat = (rows: Row[]): Want[] => rows.flatMap(r => r.levels.map(late => ({ late, leaves: r.train.departs, arrives: r.arr, inTimeUpTo: r.safe })));

// The expected answers come from the published archives, by arrive_route.py, which shares no code with the app. ARRIVE=file writes every case with inputs and outputs.
const lines: string[] = [];
for (const net of NETS) test(`${net.city}: "be there by" agrees with the published timetable`, () => {
  const want = read(`./archive/arrive-${net.id}.json`); let same = 0, daytime = 0; const bad: string[] = [];
  for (const c of want.cases) {
    const got = arrive(day(net.id, c.date), { date: c.date, from: c.from, to: c.to, by: c.by }), ok = JSON.stringify(flat(got.rows)) === JSON.stringify(c.rows);
    const say = (x: Want[]) => x.map(w => `${w.late}: ${clockTime(w.leaves)} (to ${w.inTimeUpTo} late)`).join(", ") || "no train in time";
    if (c.by >= 6 * 3600 && c.by <= 20 * 3600) daytime++;
    if (ok) same++; else bad.push(`${c.date} ${c.from} to ${c.to} by ${clockTime(c.by)}`);
    lines.push(`${ok ? "same" : "DIFFERS"} | ${net.id} ${c.date} ${c.from} > ${c.to} by ${clockTime(c.by)}${c.spare !== null && c.spare <= 60 ? ", tight" : ""} | timetable ${say(c.rows)}${ok ? "" : ` | app ${say(flat(got.rows))}`}`);
  }
  lines.push(`== ${net.id}: ${same} of ${want.cases.length} agree; ${daytime} with a time between 6 a.m. and 8 p.m., ${want.tight} with a change with a minute or less to spare, ${want.weekend} at a weekend`);
  if (process.env.ARRIVE) writeFileSync(process.env.ARRIVE, lines.join("\n") + "\n");
  assert.ok(daytime >= 100, `${daytime}`); assert.deepEqual(bad, []);
});
test("every date of both networks has a file, and it holds that day's evening trains unchanged", () => {
  for (const net of NETS) for (let d = net.files[0].from; d <= net.until; d = new Date(Date.parse(d) + 864e5).toISOString().slice(0, 10)) {
    const f = dayFile(net.id, d); assert.ok(f && existsSync(new URL(`../../public${f}`, import.meta.url)), d);
    if (+d.slice(8) % 9) continue;
    const pick = (x: Feed) => new Map(runs(x, d, { trip: "", seq: 0, minutes: 0 }).filter(r => r.stops.at(-1)!.arr >= 24 * 3600).map(r => [r.id, r.stops]));
    assert.deepEqual(pick(day(net.id, d)), pick(read(`../../public${fileFor(net, d)}`)), `${net.id} ${d}`);
  }
  assert.equal(dayFile("bart", "2026-12-25"), undefined); assert.equal(dayFile("boston", "2027-04-01"), undefined);
});
test("the whole day gives the late-night side the same answer as the evening file", () => {
  for (const net of NETS) assert.deepEqual(ride(day(net.id, net.start.date), net.start), ride(read(`../../public${fileFor(net, net.start.date)}`), net.start));
});
test("too early, already gone, and bad input", () => {
  const q = { date: "2027-01-25", from: "DBRK", to: "OAKL", by: 5 * 3600 }, f = day("bart", q.date);
  const r = arrive(f, q); assert.equal(r.rows.length, 0); assert.ok(r.first! > q.by);
  const all = arrive(f, { ...q, by: 9 * 3600 }), left = arrive(f, { ...q, by: 9 * 3600, after: 8 * 3600 + 10 * 60 });
  assert.equal(all.rows.at(-1)!.safe, 15); assert.ok(left.rows.length && left.rows.every(x => x.train.departs >= 29400 && x.safe < 15));
  assert.throws(() => arrive(f, { ...q, to: "DBRK" }), /station pair/);
});
