// Tonight: what a network's own live feed says about late trains, for one station or for all of them. Each feed is read into one shape.
import type { Feed } from "./engine.ts";
import { BART, fileFor as file, MBTA, type Net } from "./nets.ts";
import { type LateTrip, lateTrips, real } from "./timetable.ts";
import type { Train } from "./rider.ts";

/** BART's main timetable starts on MAIN_FROM. Nights before it, from NOW_FROM, are in a file of their own. */
export const NOW_FROM = BART.files[0].from, MAIN_FROM = BART.files[1].from;
export const fileFor = (date: string) => file(BART, date);

export type Moment = { /** The service day: a night belongs to the day it began. */ date: string; /** Seconds after that day's midnight, past 24 hours after midnight. */ at: number };
const DAY = 86400;
function moment(day: string, s: number, ends = BART.dayEnds): Moment {
  if (s >= ends) return { date: day, at: s };
  const before = new Date(Date.parse(day + "T12:00:00Z") - DAY * 1000).toISOString().slice(0, 10);
  return { date: before, at: s + DAY };
}
/** The night it is there now. */
export function nightIn(net: Net, now: Date): Moment {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: net.zone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(now).map(x => [x.type, x.value]));
  return moment(`${p.year}-${p.month}-${p.day}`, +p.hour * 3600 + +p.minute * 60 + +p.second, net.dayEnds);
}
export const pacific = (now: Date) => nightIn(BART, now);

export type Leaving = { to: string; name: string; /** Minutes until it leaves. */ in: number; /** Seconds late. Left out for an extra train that has no planned time. */ late?: number; cancelled: boolean;
  /** The timetable's own number for this trip, where the feed gives it. */ trip?: string; station?: string };
export type Board = { time: Moment; trains: Leaving[] };
export const boardUrl = (station: string) => `https://api.bart.gov/api/etd.aspx?cmd=etd&orig=${station}&key=MW9S-E7SL-26DU-VV8V&json=y`;

/** False for a station the live feed leaves out. BART's board has no trains from or to Oakland Airport: on 26 December 2026 its reply for the airport was always empty, and the airport was the one station missing from its list of all stations. */
export const onBoard = (station: string, net: Net = BART) => station !== net.gap?.station;

const whole = (x: unknown) => typeof x === "string" && /^-?\d+$/.test(x) ? +x : undefined;
/** Reads BART's reply. Throws when it is not a board; a row that cannot be read is left out. */
export function readBoard(reply: any): Board {
  const root = reply?.root, d = /^(\d\d)\/(\d\d)\/(\d{4})$/.exec(root?.date), t = /^(\d\d):(\d\d):(\d\d) ([AP])M/.exec(root?.time);
  if (!d || !t || !real(`${d[3]}-${d[1]}-${d[2]}`)) throw Error("Not a departure board");
  const trains: Leaving[] = [];
  for (const place of root.station ?? []) for (const line of place.etd ?? []) for (const e of line.estimate ?? []) {
    const minutes = e.minutes === "Leaving" ? 0 : whole(e.minutes), late = whole(e.delay);
    if (minutes === undefined || late === undefined || !line.abbreviation) continue;
    trains.push({ to: line.abbreviation, name: line.destination, in: minutes, late: Math.max(0, late), cancelled: e.cancelflag === "1", ...(root.station.length > 1 ? { station: place.abbr } : {}) });
  }
  return { time: moment(`${d[3]}-${d[1]}-${d[2]}`, (+t[1] % 12 + (t[4] === "P" ? 12 : 0)) * 3600 + +t[2] * 60 + +t[3]), trains: trains.sort((a, b) => a.in - b.in) };
}

/** https://api-v3.mbta.com answers any web page without a key, 20 times a minute. The planned time comes with each prediction, so the delay is a subtraction. */
export const mbtaUrl = (station?: string) => `https://api-v3.mbta.com/predictions?${station ? `filter[stop]=${station}&` : ""}filter[route]=Red,Orange,Blue,Mattapan&include=schedule,trip&fields[prediction]=departure_time,schedule_relationship&fields[schedule]=departure_time&fields[trip]=headsign`;
/** Where BART's live side starts instead: the airport train ends there, and BART's board covers it. */
export const NEAREST = BART.gap!.use;
/** Reads the MBTA's reply, which carries its own time in the Last-Modified header. */
export function readMbta(reply: any, modified: string | null): Board {
  const at = new Date(modified ?? "");
  if (!Array.isArray(reply?.data) || Number.isNaN(+at)) throw Error("Not a list of predictions");
  const known = new Map<string, any>((reply.included ?? []).map((x: any) => [`${x.type}/${x.id}`, x.attributes])), trains: Leaving[] = [];
  for (const p of reply.data) {
    const has = (k: string) => p.relationships?.[k]?.data?.id, trip = has("trip"), plan = known.get(`schedule/${has("schedule")}`)?.departure_time, cancelled = /CANCELLED|SKIPPED/.test(p.attributes?.schedule_relationship ?? "");
    const leaves = Date.parse(p.attributes?.departure_time ?? (cancelled ? plan : "")), due = Date.parse(plan ?? "");
    if (!trip || Number.isNaN(leaves) || leaves < +at - 60000) continue; // no departure: the train ends here
    const to = known.get(`trip/${trip}`)?.headsign ?? "";
    trains.push({ to, name: to, in: Math.max(0, Math.floor((leaves - +at) / 60000)), ...(Number.isNaN(due) ? {} : { late: Math.max(0, (leaves - due) / 1000) }), cancelled, trip, station: has("stop") });
  }
  return { time: nightIn(MBTA, at), trains: trains.sort((a, b) => a.in - b.in) };
}

/** Why there is no live answer: the feed refused it, or nothing usable came. */
export class NoLive extends Error { refused?: number; constructor(refused?: number) { super("No live answer"); this.refused = refused; } }
const kept = new Map<string, { at: number; board: Promise<Board> }>(), sent: number[] = [];
/** Asks a network's live feed about one station, or about all of them. The same question within 10 seconds gets the same answer, and no more than 12 go out in a minute: the MBTA allows 20. */
export function askLive(net: Net, station?: string): Promise<Board> {
  const url = net === MBTA ? mbtaUrl(station) : boardUrl(station ?? "ALL"), now = performance.now(), old = kept.get(url);
  if (old && now - old.at < 10000) return old.board;
  while (sent.length && now - sent[0] > 60000) sent.shift();
  if (sent.length >= 12) return Promise.reject(new NoLive(429));
  sent.push(now);
  const board = fetch(url, { signal: AbortSignal.timeout(10000), credentials: "omit" }).then(async x => {
    if (!x.ok) throw new NoLive(x.status);
    return net === MBTA ? readMbta(await x.json(), x.headers.get("last-modified")) : readBoard(await x.json());
  }).catch(e => { kept.delete(url); throw e instanceof NoLive ? e : new NoLive(); });
  kept.set(url, { at: now, board });
  return board;
}
/** One plain sentence for a live feed that gave nothing. */
export const noLive = (net: Net, e?: number) => `${net.live[0].toUpperCase()}${net.live.slice(1)} ${e === 429 ? "refused the request: too many in one minute. Try again in a minute" : e ? `refused the request (error ${e})` : "did not answer"}.`;

/** Minutes between two moments. */
export const apart = (a: Moment, b: Moment) => Math.abs((Date.parse(a.date) - Date.parse(b.date)) / 1000 + a.at - b.at) / 60;
/** Older than this many minutes, a live answer is not used. */
export const STALE = 5;

// One line ends at both, and the board may name either.
const end = (s: string) => s === "SFIA" ? "MLBR" : s;
/** The timetable's train for a row of the board. A feed that gives the trip's number needs no more. BART's does not: there it is the same last station, and due within 3 minutes of the time the row implies.
 * The board gives whole minutes, so real rows are off by up to 107 seconds. Trains to one last station are at least 6 minutes apart at night, so 3 cannot name the wrong one. */
export function sameTrain<T extends Pick<Train, "trip" | "departs" | "to">>(b: Board, x: Leaving, trains: T[]): T | undefined {
  if (x.trip) return trains.find(t => t.trip === x.trip);
  const due = b.time.at + x.in * 60 - x.late!, off = (t: T) => Math.abs(t.departs - due);
  return trains.filter(t => end(t.to) === end(x.to) && off(t) <= 180).sort((a, b) => off(a) - off(b))[0];
}

/** The station of a row. At the ends of its lines the MBTA names a track, such as "Braintree-01", which the timetable file does not have: then the station of that name. */
const stationOf = (feed: Feed, stop = "") => // a board of one station does not repeat its name
  feed.platforms[stop] ?? Object.keys(feed.stations).find(s => feed.stations[s] === stop.replace(/-\d\d$/, "")) ?? stop;

export type LateNow = { train: LateTrip; /** The stop it left last: from there on it is late. */ seq: number; minutes: number };
/** Every train of tonight's late timetable that the live feed shows, with its delay at the next stop it leaves. */
export function lateNow(feed: Feed, b: Board, earliest: string): { seen: number; late: LateNow[]; cancelled: number } {
  const trips = lateTrips(feed, b.time.date, earliest), next = new Map<string, { x: Leaving; train: LateTrip; i: number }>();
  const at = new Map<string, { trip: string; departs: number; to: string; train: LateTrip; i: number }[]>();
  for (const train of trips) feed.trips[train.id].visits.slice(0, -1).forEach((v, i) => { const s = feed.platforms[v[1]]; at.set(s, [...at.get(s) ?? [], { trip: train.id, departs: v[3], to: train.to, train, i }]); });
  for (const x of b.trains) { // soonest first, so the first row of a train is its next stop
    const m = x.late === undefined ? undefined : sameTrain(b, x, at.get(stationOf(feed, x.station)) ?? []);
    if (m && !next.has(m.trip)) next.set(m.trip, { x, train: m.train, i: m.i });
  }
  const all = [...next.values()], late = all.filter(n => !n.x.cancelled && minutesLate(n.x) > 0).map(({ x, train, i }) => ({ train, seq: feed.trips[train.id].visits[Math.max(0, i - 1)][0], minutes: minutesLate(x) }));
  return { seen: all.length, late: late.sort((a, b) => b.minutes - a.minutes), cancelled: all.filter(n => n.x.cancelled).length };
}
/** Whole minutes late, rounded up: saying "yes" to someone who then misses the change is the worse mistake. */
export const minutesLate = (x: Leaving) => Math.ceil((x.late ?? 0) / 60);
