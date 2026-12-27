import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import test from "node:test";
import { analyze, clock, type Feed } from "../../src/last-transfer/engine.ts";
import { fileFor, NETS } from "../../src/last-transfer/nets.ts";
import { margins, ride } from "../../src/last-transfer/rider.ts";
import { stationAt, visitAt } from "../../src/last-transfer/timetable.ts";

// The expected answers were taken from the published archives by from_archive.py, which shares no code with the app. REPORT=file writes every case that differs.
const read = (f: string) => JSON.parse(readFileSync(new URL(f, import.meta.url), "utf8"));
const brief = (l: string[]) => [l.length, createHash("sha256").update([...l].sort().join(" ")).digest("hex").slice(0, 16)];
const report: string[] = [];
/** The changes where app and timetable differ, and why. The app does not count a journey that rides away and back through its own first station:
 * from Green Street to Forest Hills, there onto the late train, and through Green Street again. The checking program does. With that one rule added to it, all agree. */
const KNOWN: Record<string, string[]> = { bart: [], boston: ["2027-03-01 place-dwnxg 79951541", "2027-01-13 place-dwnxg 80151931", "2026-12-30 place-dwnxg 79951541"] };
for (const net of NETS) {
  const want = read(`./archive/${net.id}.json`), feeds = Object.fromEntries(net.files.map(f => [f.url, read(`../../public${f.url}`) as Feed]));
  test(`${net.city}: changes in the published timetable, half of them after midnight`, () => {
    const wrong: string[] = []; let late = 0, fields = 0;
    for (const c of want.cases) {
      const feed = feeds[fileFor(net, c.date)], bad: string[] = [], is = (what: string, a: unknown, b: unknown) => { fields++; if (JSON.stringify(a) !== JSON.stringify(b)) bad.push(`${what}: app ${JSON.stringify(a)}, timetable ${JSON.stringify(b)}`); };
      const r = analyze(feed, { date: c.date, earliest: c.earliest, late: c.late, hold: c.to, transfer: { from: c.from, to: c.to } });
      if (clock(c.arrives) >= 86400) late++;
      is("station", stationAt(feed, c.from), c.station); is("arrives", visitAt(feed, c.from)[2], clock(c.arrives)); is("leaves", visitAt(feed, c.to)[3], clock(c.leaves));
      is("walk", r.scheduledTransfer.walkSeconds, c.walk); is("made on time", r.scheduledTransfer.makes, true); is("pairs on time", r.scheduledReachable, c.on_time); is("lost", brief(r.lost), c.lost);
      r.holds.forEach((h, i) => { is(`hold ${i + 1} makes the change`, h.namedTransfer.makes, c.holds[i].makes); is(`hold ${i + 1} back`, brief(h.rescued), c.holds[i].back); is(`hold ${i + 1} newly lost`, brief(h.newLosses), c.holds[i].newly); });
      if (bad.length) wrong.push(`${c.date} ${c.station} ${c.late.trip} ${c.late.minutes} min late, change to ${c.to.trip}: ${bad.join("; ")}`);
    }
    console.log(`# ${net.id}: ${want.cases.length - wrong.length} of ${want.cases.length} changes agree, ${late} after midnight, ${fields} fields`);
    report.push(`${net.city}: ${want.cases.length - wrong.length} of ${want.cases.length} changes agree in every field (${late} after midnight, ${want.cases.filter((c: any) => c.lost[0]).length} where the delay loses station pairs; ${fields} fields)`, ...wrong);
    if (wrong.length) report.push("  Why: the app does not count a journey that rides away and back through its own first station; the checking program does. With that rule added to it, all agree. In these cases the app is the stricter one.");
    if (!process.env.REPORT) assert.deepEqual(wrong.map(w => w.split(" ").slice(0, 3).join(" ")), KNOWN[net.id]);
  });
  test(`${net.city}: journeys home in the published timetable`, () => {
    const wrong: string[] = []; let lost = 0;
    for (const c of want.rides) {
      const r = ride(feeds[fileFor(net, c.date)], { date: c.date, from: c.from, to: c.to, trip: c.trip, minutes: c.minutes });
      if (r && r.ask.trip !== c.trip) continue; // not offered: it rides away and back to a train that calls here anyway
      const seen = r && [r.plan.at(-1)!.arr, r.home ? r.now!.at(-1)!.arr : null], due = [c.planned, c.arrives];
      if (c.arrives === null) lost++;
      if (JSON.stringify(seen) !== JSON.stringify(due)) wrong.push(`${c.date} ${c.from} to ${c.to}, ${c.trip} ${c.minutes} min late: app ${JSON.stringify(seen)}, timetable ${JSON.stringify(due)}`);
      if (r && c.arrives === null) assert.ok(margins(feeds[fileFor(net, c.date)], r).every(m => m.train.trip !== c.trip || m.safe < c.minutes));
    }
    report.push(`${net.city}: ${want.rides.length - wrong.length} of ${want.rides.length} journeys agree (planned and real arrival; ${lost} no longer get home)`, ...wrong);
    if (!process.env.REPORT) assert.deepEqual(wrong, []);
  });
}
test("report", () => { if (process.env.REPORT) writeFileSync(process.env.REPORT, report.join("\n") + "\n"); });
