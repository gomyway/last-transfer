// npm run arrive [-- boston]: over every pair of stations, how often does the latest train that is in time by the timetable miss the deadline when it runs a little late, and how much earlier is the train that does not?
import { readFileSync } from "node:fs";
import { arrive, dayFile } from "../src/last-transfer/arrive.ts";
import type { Feed } from "../src/last-transfer/engine.ts";
import { netById } from "../src/last-transfer/nets.ts";
const net = netById(process.argv[2]), dates = ["2027-01-25", "2027-01-30"], hours = Array.from({ length: 14 }, (_, i) => i + 7), gaps: number[] = [];
let asked = 0, all = 0, five = 0, ten = 0, fifteen = 0, turn = 0;
for (const date of dates) {
  const feed = JSON.parse(readFileSync(new URL("../public" + dayFile(net.id, date), import.meta.url), "utf8")) as Feed, s = Object.keys(feed.stations);
  for (const from of s) for (const to of s) if (from !== to) {
    asked++;
    const { rows } = arrive(feed, { date, from, to, by: hours[turn++ % hours.length] * 3600 }), plain = rows.find(r => r.levels.includes(0)), safe = rows.find(r => r.levels.includes(15));
    if (!plain) continue;
    all++; if (plain.safe < 5) five++; if (plain.safe < 10) ten++; if (plain.safe < 15) { fifteen++; if (safe) gaps.push((plain.train.departs - safe.train.departs) / 60); }
  }
}
gaps.sort((a, b) => a - b);
const pct = (n: number) => Math.round(100 * n / all);
console.log(`${net.city}: in ${pct(five)} of 100 journeys the latest train that is in time by the timetable gets you there too late when it runs 5 minutes late.`);
console.log(JSON.stringify({ network: net.id, dates, hours: "7 a.m. to 8 p.m.", asked, journeys: all, tooLateAt5: five, tooLateAt10: ten, tooLateAt15: fifteen, withATrainSafeFor15: gaps.length, minutesEarlierMedian: gaps[gaps.length >> 1], minutesEarlierMost: gaps.at(-1) }));
console.log("Assumptions: every pair of stations counts once on a Monday and once on a Saturday, not weighted by riders; the deadlines are the whole hours from 7 a.m. to 8 p.m., taken in turn;\nthe delay is simulated, on the first train only and to the end of its run; every other train is on time; the person would otherwise take the latest train that is in time by the timetable.");
