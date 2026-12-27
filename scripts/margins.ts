// npm run margins [-- boston]: over every pair of stations on four January nights, does the last train survive a short delay, and how much earlier is the train that does?
import { readFileSync } from "node:fs";
import type { Feed } from "../src/last-transfer/engine.ts";
import { fileFor, netById } from "../src/last-transfer/nets.ts";
import { marginsFrom, safest } from "../src/last-transfer/rider.ts";
const nights = ["2027-01-20", "2027-01-22", "2027-01-23", "2027-01-24"], net = netById(process.argv[2]), feed = JSON.parse(readFileSync(new URL("../public" + fileFor(net, nights[0]), import.meta.url), "utf8")) as Feed, wait = Number(process.argv[3] ?? 0), gaps: number[] = [];
let all = 0, five = 0, ten = 0, risky = 0, saved = 0;
for (const date of nights) for (const from of Object.keys(feed.stations)) for (const rows of marginsFrom(feed, date, from, wait, undefined, 99).values()) {
  const last = rows.at(-1)!, best = safest(rows)!; all++;
  if (last.safe < 5) five++; if (last.safe < 10) ten++;
  if (last.safe < 15) { risky++; if (best.safe === 15) { saved++; gaps.push((last.train.departs - best.train.departs) / 60); } }
}
gaps.sort((a, b) => a - b);
console.log(JSON.stringify({ network: net.id, nights, wait, journeys: all, lastFailsWithin5: five, lastFailsWithin10: ten, lastFailsWithin15: risky, saferTrainAfter2330: saved, minutesEarlierMedian: gaps[gaps.length >> 1], minutesEarlierMost: gaps.at(-1) }));
