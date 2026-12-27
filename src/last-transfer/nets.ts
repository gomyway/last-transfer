// What differs from one network to the next. The timetable format, the engine and the page are the same for all of them.
import type { Ask } from "./rider.ts";
import type { Case } from "./timetable.ts";

export type Net = {
  id: string; city: string; /** As in "Ask BART". */ agency: string; /** "BART's" or "the MBTA's". */ whose: string; live: string;
  zone: string; /** The service day ends at this many seconds after midnight; until then a night belongs to the day it began. */ dayEnds: number;
  /** Timetable files, each from its first night. */ files: { from: string; url: string }[]; until: string;
  /** Where the page starts: a journey, and a late train. */ start: Ask; example: Case; earliest: string;
  /** A station whose last trains wait for each other. */ meeting?: string;
  /** A station the live feed leaves out, and the one to start at instead. */ gap?: { station: string; use: string };
  /** Night buses, for when no train is left. */ bus: { file: string; agency: string; /** The last day of its timetable. */ ends: string; live: [string, string]; /** What is not in it. */ without: string };
  planner: [string, string]; departures: [string, string]; night?: [string, string]; credit: string;
  /** Counted by scripts/margins.ts: how often the last train fails, and how often another late train does not. */
  count: { journeys: string; fails: number; saved: string; earlier: number };
  /** The journey "there by a time" starts with, and in how many of 100 the latest train by the timetable is too late at 5 minutes of delay (scripts/arrive.ts). */
  day: { date: string; from: string; to: string; by: number; fails: number };
};

export const BART: Net = {
  id: "bart", city: "San Francisco", agency: "BART", whose: "BART's", live: "BART's live board", zone: "America/Los_Angeles", dayEnds: 4 * 3600,
  files: [{ from: "2026-12-26", url: "/data/bart-to-2027-01-10-evening.json" }, { from: "2027-01-11", url: "/data/bart-v72-evening.json" }], until: "2027-08-08",
  start: { date: "2027-01-23", from: "OAKL", to: "DBRK", trip: "2049692", minutes: 7 }, earliest: "24:05",
  example: { date: "2027-01-23", earliest: "24:05", late: { trip: "2049692", seq: 0, minutes: 7 }, connection: { from: { trip: "2049692", seq: 1 }, to: { trip: "2061280", seq: 10 } } },
  meeting: "MCAR", gap: { station: "OAKL", use: "COLS" },
  bus: { file: "/data/bus-bart.json", agency: "AC Transit", ends: "2027-04-03", live: ["Check the bus with AC Transit", "https://www.actransit.org/realtime"], without: "Only AC Transit's buses are here: no Muni, SamTrans or other company." },
  planner: ["BART's trip planner", "https://www.bart.gov/planner"], departures: ["Live departures from BART", "https://www.bart.gov/schedules/eta"], night: ["BART on late-night travel", "https://www.bart.gov/guide/latenight"],
  credit: "Timetable and live delays: San Francisco Bay Area Rapid Transit District. Night buses: AC Transit.",
  count: { journeys: "9,784", fails: 48, saved: "94", earlier: 12 },
  day: { date: "2027-01-25", from: "DBRK", to: "OAKL", by: 9 * 3600, fails: 46 },
};
export const MBTA: Net = {
  id: "boston", city: "Boston", agency: "the MBTA", whose: "the MBTA's", live: "the MBTA's live feed", zone: "America/New_York", dayEnds: 4 * 3600,
  files: [{ from: "2026-12-26", url: "/data/mbta-to-2027-03-31-evening.json" }], until: "2027-03-31",
  start: { date: "2027-01-11", from: "place-matt", to: "place-harsq", trip: "79921528", minutes: 7 }, earliest: "24:05",
  example: { date: "2027-01-11", earliest: "24:05", late: { trip: "79921528", seq: 1, minutes: 7 }, connection: { from: { trip: "79921528", seq: 8 }, to: { trip: "80151688", seq: 50 } } },
  bus: { file: "/data/bus-boston.json", agency: "the MBTA", ends: "2027-03-31", live: ["Check the bus with the MBTA", "https://www.mbta.com/schedules/bus"], without: "Only the MBTA's buses are here." },
  planner: ["the MBTA's trip planner", "https://www.mbta.com/trip-planner"], departures: ["Live departures from the MBTA", "https://www.mbta.com/schedules/subway"],
  credit: "Timetable and live delays: provided by MassDOT, for the MBTA's Red, Orange, Blue and Mattapan lines and its buses. The Green Line is not in this page.",
  count: { journeys: "13,688", fails: 61, saved: "more than 99", earlier: 15 },
  day: { date: "2027-01-25", from: "place-harsq", to: "place-aport", by: 9 * 3600, fails: 72 },
};
export const NETS = [BART, MBTA];
export const netById = (id?: string) => NETS.find(n => n.id === id) ?? BART;
export const fileFor = (net: Net, date: string) => (net.files.findLast(f => date >= f.from) ?? net.files[0]).url;

/** An address after the #: a network other than the first is named at its start. */
export function address(hash: string): { net: Net; rest: string } {
  const s = hash.replace(/^#/, ""), net = NETS.slice(1).find(n => s === n.id || s.startsWith(n.id + "/"));
  return net ? { net, rest: s.slice(net.id.length + 1) } : { net: BART, rest: s };
}
export const toAddress = (net: Net, rest: string) => "#" + (net === BART ? rest : `${net.id}/${rest}`);
/** Capital at the start of a sentence. */
export const Cap = (s: string) => s[0].toUpperCase() + s.slice(1);
