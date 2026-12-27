// node --experimental-strip-types scripts/bus_cases.ts OUTDIR: asks the app for night buses and writes the questions and answers, for tests/last-transfer/bus_route.py to work out again.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { busHome, type BusFeed } from "../src/last-transfer/bus.ts";
import type { Feed } from "../src/last-transfer/engine.ts";
import { fileFor, NETS } from "../src/last-transfer/nets.ts";
import { BUSES } from "../src/last-transfer/bus-nets.ts";
import { ride } from "../src/last-transfer/rider.ts";
import { strand } from "../src/last-transfer/strand.ts";
import { seconds } from "../src/last-transfer/timetable.ts";
const out = process.argv[2]; mkdirSync(out, { recursive: true });
const read = (f: string) => JSON.parse(readFileSync(new URL(`../public${f}`, import.meta.url), "utf8"));
// Five journeys chosen by hand in each network come first; the rest are spread over all stations and nights.
const HAND: Record<string, [string, string, string, number][]> = {
  bart: [["2027-01-23", "OAKL", "DBRK", 7], ["2027-01-27", "OAKL", "RICH", 9], ["2027-02-13", "ANTC", "FRMT", 15], ["2027-01-23", "BERY", "SFIA", 7], ["2027-04-03", "OAKL", "DBRK", 7]],
  boston: [["2027-01-11", "place-matt", "place-harsq", 7], ["2027-01-16", "place-matt", "place-mlmnl", 9], ["2027-02-06", "place-aport", "place-asmnl", 15], ["2027-01-20", "place-wondl", "place-alfcl", 12], ["2027-03-13", "place-matt", "place-harsq", 7]] };
for (const net of NETS) {
  const b: BusFeed = read(BUSES[net.id].file), feeds = Object.fromEntries(net.files.map(f => [f.url, read(f.url) as Feed])), names = Object.keys(b.stations), list = [...HAND[net.id]];
  for (let i = 0; list.length < 400; i++) { const d = new Date(Date.parse("2026-12-26") + (i * 37 % 97) * 86400000).toISOString().slice(0, 10), x = names[i * 7 % names.length], y = names[(i * 13 + 5 + (i >> 6)) % names.length]; if (x !== y) list.push([d, x, y, 1 + i % 15]); }
  const asked: [string, [string, number][], string][] = [], said: unknown[] = [], cases: unknown[] = [];
  for (const [i, [date, from, to, minutes]] of list.entries()) {
    const f = feeds[fileFor(net, date)]; if (!f.stations[from] || !f.stations[to]) continue;
    // Every fifth question is a rider with no train left at all, at some time of the night.
    const r = i > 4 && i % 5 === 0 ? undefined : ride(f, { date, from, to, minutes }); if (r?.home) continue;
    const starts = r ? strand(f, r).map(s => ({ station: s.station, at: s.at })) : [{ station: from, at: seconds("23:30") + (i > 4 ? i * 613 % 14400 : 0) }];
    const a = busHome(b, date, starts, to); if (i < 5) console.log(net.id, date, from, to, JSON.stringify(a)); if (a === undefined) continue;
    asked.push([date, starts.map(s => [s.station, s.at]), to]); said.push(a?.legs ?? null); cases.push([date, starts.map(s => [s.station, s.at]), to, a && a.arr, a && a.legs.length]);
  }
  writeFileSync(`${out}/${net.id}-asked.json`, JSON.stringify(asked)); writeFileSync(`${out}/${net.id}-routes.json`, JSON.stringify(said)); writeFileSync(`${out}/${net.id}-app.json`, JSON.stringify(cases)); console.log(net.id, asked.length, "questions,", said.filter(x => !x).length, "with no bus");
}
