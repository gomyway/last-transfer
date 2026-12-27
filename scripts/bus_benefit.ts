// node --experimental-strip-types scripts/bus_benefit.ts [boston]: of the journeys of npm run margins whose last train fails within 15 minutes of delay, how many does a night bus still bring home?
import { readFileSync } from "node:fs";
import { BUSES } from "../src/last-transfer/bus-nets.ts";
import { type BusFeed, busHome } from "../src/last-transfer/bus.ts";
import type { Feed } from "../src/last-transfer/engine.ts";
import { fileFor, netById } from "../src/last-transfer/nets.ts";
import { marginsFrom, ride } from "../src/last-transfer/rider.ts";
import { strand } from "../src/last-transfer/strand.ts";
const nights = ["2027-01-20", "2027-01-22", "2027-01-23", "2027-01-24"], net = netById(process.argv[2]), read = (f: string) => JSON.parse(readFileSync(new URL("../public" + f, import.meta.url), "utf8")), feed = read(fileFor(net, nights[0])) as Feed, bus = read(BUSES[net.id].file) as BusFeed;
let fails = 0, home = 0, foot = 0, by2 = 0; const later: number[] = [];
for (const date of nights) for (const from of Object.keys(feed.stations)) for (const [to, rows] of marginsFrom(feed, date, from, 0, undefined, 1)) {
  const last = rows.at(-1)!; if (last.safe >= 15) continue; fails++;
  // The shortest delay that breaks the journey, as the first answer of the page has it.
  const r = ride(feed, { date, from, to, trip: last.train.trip, minutes: last.safe + 1 })!; if (r.home) throw Error(`${date} ${from} ${to}`);
  const b = busHome(bus, date, strand(feed, r).map(s => ({ station: s.station, at: s.at })), to); if (!b) continue;
  home++; if (!b.legs.length) foot++; if (b.arr <= 26 * 3600) by2++; later.push((b.arr - last.arr) / 60);
}
later.sort((a, b) => a - b);
console.log(JSON.stringify({ network: net.id, nights, lastFailsWithin15: fails, busOrWalkHomeBy5: home, ofThoseOnFoot: foot, homeBy2: by2, noBus: fails - home, minutesLaterThanTheTrainMedian: later[later.length >> 1] }));
