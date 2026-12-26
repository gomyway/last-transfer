import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { analyze, type Feed } from "../../src/last-transfer/engine.ts";
import { calendar, moment } from "../../src/last-transfer/calendar.ts";
import { margins, more, ride, safest } from "../../src/last-transfer/rider.ts";
import { anyChange, servicesOn } from "../../src/last-transfer/timetable.ts";

const read = (f: string): Feed => JSON.parse(readFileSync(new URL(`../../public/data/${f}`, import.meta.url), "utf8"));
const feed = read("bart-v72-evening.json"), full = read("bart-v72.json");
const airport = { date: "2027-01-23", from: "OAKL", to: "DBRK", trip: "2049692", minutes: 7 };

test("airport to Berkeley, 7 minutes late: lost at Coliseum by 3 minutes, a 3-minute hold brings it back", () => {
  const r = ride(feed, airport)!, m = more(feed, r);
  assert.equal(r.home, false);
  assert.deepEqual([r.broken!.station, r.broken!.short, r.reach!.station, r.lost.length], ["COLS", 180, "COLS", 35]);
  assert.deepEqual([m.hold!.minutes, m.hold!.train, m.hold!.newLosses], [3, "RICH", 0]);
  assert.deepEqual(m.ok, Array.from({ length: 15 }, (_, i) => i < 4));
});
test("the route finder and the engine agree for every journey tried", () => {
  let journeys = 0, lost = 0, pairs = 0;
  // ALL=1 tries every pair of stations on four nights with three delays (two minutes); otherwise one night and one delay.
  const all = !!process.env.ALL;
  for (const date of all ? ["2027-01-22", "2027-01-23", "2027-01-24", "2027-05-31"] : ["2027-01-23"]) for (const from of Object.keys(feed.stations)) for (const minutes of all ? [2, 6, 11] : [7]) {
    for (const to of Object.keys(feed.stations)) if (to !== from) {
      const r = ride(feed, { date, from, to, minutes });
      if (!r) continue;
      journeys++;
      if (!r.home) { lost++; assert.ok(r.broken && r.broken.short > 0, `${date} ${from}>${to} lost, but no change breaks`); assert.equal(r.now, undefined, `${date} ${from}>${to} lost by the engine, but a route was found`); }
      else assert.ok(r.now && r.now[0].from === from && r.now.at(-1)!.to === to, `${date} ${from}>${to} kept by the engine, but no route found`);
      for (const [i, l] of (r.now ?? r.plan).entries()) if (i) { assert.ok(l.dep >= (r.now ?? r.plan)[i - 1].arr); pairs++; }
    }
  }
  assert.ok(journeys > 1500 && lost > 100, `${journeys} journeys, ${lost} lost`);
  console.log(`# ${journeys} journeys, ${lost} lost, ${pairs} changes`);
});
test("the route finder and the engine agree with a wait at MacArthur too", () => {
  let journeys = 0, lost = 0;
  for (const wait of [1, 2, 4, 10]) for (const from of ["ANTC", "SFIA", "RICH", "BERY", "DUBL", "OAKL", "MLBR", "ROCK"]) for (const minutes of [3, 5, 8, 12]) for (const to of Object.keys(feed.stations)) if (to !== from) {
    const r = ride(feed, { date: "2027-01-22", from, to, minutes, wait });
    if (!r) continue;
    journeys++; if (!r.home) lost++;
    assert.equal(!r.home, !r.now, `${from}>${to} ${minutes} late, wait ${wait}`);
    if (!r.home) assert.ok(r.broken, `${from}>${to} ${minutes} late, wait ${wait}: no change breaks`);
  }
  assert.ok(journeys > 3000 && lost > 100, `${journeys} ${lost}`);
  console.log(`# with a wait: ${journeys} journeys, ${lost} lost`);
});
test("the hold offered really brings the journey back, on the whole timetable too", () => {
  for (const q of [airport, { date: "2027-01-23", from: "ANTC", to: "OAKL", minutes: 5 }, { date: "2027-01-22", from: "SFIA", to: "RICH", minutes: 9 }, { date: "2027-01-24", from: "BERY", to: "ANTC", minutes: 8 }]) {
    const r = ride(feed, q), whole = ride(full, q);
    assert.deepEqual(whole, r);
    if (!r || r.home) continue;
    const h = more(feed, r).hold;
    assert.deepEqual(more(full, r).hold, h);
    if (!h) continue;
    const seq = r.trains.find(t => t.trip === r.ask.trip)!.seq;
    const x = analyze(full, { date: q.date, earliest: r.earliest, late: { trip: r.ask.trip, seq, minutes: q.minutes }, hold: h.connection.to, transfer: h.connection, holds: [h.minutes] });
    assert.ok(x.holds[0].rescued.includes(`${q.from}>${q.to}`)); assert.equal(x.holds[0].newLosses.length, h.newLosses);
  }
});
test("bad input is refused, and a journey with no late train says so", () => {
  assert.throws(() => ride(feed, { ...airport, to: "OAKL" }), /station pair/);
  assert.throws(() => ride(feed, { ...airport, to: "NOPE" }), /station pair/);
  assert.throws(() => ride(feed, { ...airport, minutes: 0 }), /Delay/);
  assert.equal(ride(feed, { ...airport, from: "BERY", to: "SFIA" }), undefined);
  assert.equal(ride(feed, { ...airport, trip: "999" })!.ask.trip, "2049692"); // an unknown train falls back to the last one
});

test("the train to be on: from the airport to Berkeley the 12:00 a.m. survives 15 minutes, the 12:15 only 4", () => {
  const rows = margins(feed, ride(feed, airport)!), best = safest(rows)!;
  assert.deepEqual(rows.map(m => [m.train.departs / 60 - 1440, m.safe]), [[-25, 15], [-19, 15], [0, 15], [15, 4]]);
  assert.equal(best.train.departs, 86400);
});
test("the margin of every train shown is the engine's own answer", () => {
  let trains = 0, short = 0;
  const s = Object.keys(feed.stations);
  for (const [i, from] of s.entries()) for (const [date, wait, step] of [["2027-01-23", 0, 7], ["2027-02-10", 3, 19]] as const) {
    const to = s[(i + step) % s.length], r = ride(feed, { date, from, to, minutes: 7, wait });
    if (r) for (const m of margins(feed, r)) {
      const ok = more(feed, ride(feed, { date, from, to, minutes: 7, wait, trip: m.train.trip })!).ok, bad = ok.indexOf(false);
      assert.equal(m.safe, bad < 0 ? 15 : bad, `${date} ${from}>${to} ${m.train.trip}`); trains++; if (m.safe < 15) short++;
    }
  }
  assert.ok(trains > 200 && short > 20, `${trains} trains, ${short} short`);
});
test("the calendar event has the right moment in winter, in summer and on the nights the clocks change, and a reminder", () => {
  assert.equal(moment("2027-01-23", 86400).toISOString(), "2027-01-24T08:00:00.000Z");
  assert.equal(moment("2027-07-10", 86400).toISOString(), "2027-07-11T07:00:00.000Z");
  assert.equal(moment("2027-03-13", 88200).toISOString(), "2027-03-14T08:30:00.000Z");
  const m = safest(margins(feed, ride(feed, airport)!))!, text = calendar("2027-01-23", m, "Oakland Airport", "Downtown Berkeley", "Coliseum", "home, even 15 minutes late", new Date(0));
  assert.match(text, /DTSTART:20270124T080000Z\r\n/); assert.match(text, /TRIGGER:-PT30M/); assert.match(text.replace(/\r\n /g, ""), /even 15 minutes late/);
  assert.ok(text.split("\r\n").every(l => l.length <= 75));
});
