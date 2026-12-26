// Tonight: which timetable covers it, and what BART's live board says about the trains leaving one station.
// https://api.bart.gov answers any web page, with the public key BART prints at https://www.bart.gov/schedules/developers/api
import { real } from "./timetable.ts";
import type { Train } from "./rider.ts";

/** The main timetable starts on MAIN_FROM. Nights before it, from NOW_FROM, are in a file of their own. */
export const NOW_FROM = "2026-12-26", MAIN_FROM = "2027-01-11";
export const fileFor = (date: string) => date < MAIN_FROM ? "/data/bart-to-2027-01-10-evening.json" : "/data/bart-v72-evening.json";

export type Moment = { /** The service day: a night belongs to the day it began. */ date: string; /** Seconds after that day's midnight, past 24 hours after midnight. */ at: number };
const DAY = 86400, ENDS = 4 * 3600; // no BART train runs at 4 a.m.
function moment(day: string, s: number): Moment {
  if (s >= ENDS) return { date: day, at: s };
  const before = new Date(Date.parse(day + "T12:00:00Z") - DAY * 1000).toISOString().slice(0, 10);
  return { date: before, at: s + DAY };
}
export function pacific(now: Date): Moment {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(now).map(x => [x.type, x.value]));
  return moment(`${p.year}-${p.month}-${p.day}`, +p.hour * 3600 + +p.minute * 60 + +p.second);
}

export type Leaving = { to: string; name: string; /** Minutes until it leaves. */ in: number; /** Seconds late. */ late: number; cancelled: boolean };
export type Board = { time: Moment; trains: Leaving[] };
export const boardUrl = (station: string) => `https://api.bart.gov/api/etd.aspx?cmd=etd&orig=${station}&key=MW9S-E7SL-26DU-VV8V&json=y`;

/** BART's live board has no trains from or to Oakland Airport: on 26 December 2026 its reply for the airport was always empty, and the airport was the one station missing from its list of all stations. */
export const onBoard = (station: string) => station !== "OAKL";
/** Where the live side starts instead: the airport train ends there, and BART's board covers it. */
export const NEAREST = "COLS";

const whole = (x: unknown) => typeof x === "string" && /^-?\d+$/.test(x) ? +x : undefined;
/** Reads BART's reply. Throws when it is not a board; a row that cannot be read is left out. */
export function readBoard(reply: any): Board {
  const root = reply?.root, d = /^(\d\d)\/(\d\d)\/(\d{4})$/.exec(root?.date), t = /^(\d\d):(\d\d):(\d\d) ([AP])M/.exec(root?.time);
  if (!d || !t || !real(`${d[3]}-${d[1]}-${d[2]}`)) throw Error("Not a departure board");
  const trains: Leaving[] = [];
  for (const line of root.station?.[0]?.etd ?? []) for (const e of line.estimate ?? []) {
    const minutes = e.minutes === "Leaving" ? 0 : whole(e.minutes), late = whole(e.delay);
    if (minutes === undefined || late === undefined || !line.abbreviation) continue;
    trains.push({ to: line.abbreviation, name: line.destination, in: minutes, late: Math.max(0, late), cancelled: e.cancelflag === "1" });
  }
  return { time: moment(`${d[3]}-${d[1]}-${d[2]}`, (+t[1] % 12 + (t[4] === "P" ? 12 : 0)) * 3600 + +t[2] * 60 + +t[3]), trains: trains.sort((a, b) => a.in - b.in) };
}
/** Minutes between two moments. */
export const apart = (a: Moment, b: Moment) => Math.abs((Date.parse(a.date) - Date.parse(b.date)) / 1000 + a.at - b.at) / 60;

// One line ends at both, and the board may name either.
const end = (s: string) => s === "SFIA" ? "MLBR" : s;
/** The timetable's train for a row of the board: same last station, and due within 3 minutes of the time the row implies.
 * The board gives whole minutes, so real rows are off by up to 107 seconds. Trains to one last station are at least 6 minutes apart at night, so 3 cannot name the wrong one. */
export function sameTrain(b: Board, x: Leaving, trains: Train[]): Train | undefined {
  const due = b.time.at + x.in * 60 - x.late, off = (t: Train) => Math.abs(t.departs - due);
  return trains.filter(t => end(t.to) === end(x.to) && off(t) <= 180).sort((a, b) => off(a) - off(b))[0];
}
/** Whole minutes late, rounded up: saying "yes" to someone who then misses the change is the worse mistake. */
export const minutesLate = (x: Leaving) => Math.ceil(x.late / 60);
