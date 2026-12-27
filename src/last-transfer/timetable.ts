// Reading the timetable for the picker. No reachability is worked out here: that is the engine's job.
import type { Feed, StopEvent } from "./engine.ts";

export type Case = {
  date: string; earliest: string; late: StopEvent & { minutes: number };
  /** The change that the held train serves. */
  connection: Connection;
  /** Minutes the last trains may wait for each other at MacArthur. Left out: 0. */
  wait?: number;
};
export type Connection = { from: StopEvent; to: StopEvent };
export type LateTrip = { id: string; from: string; to: string; departs: number; route: string };

const SHORT: Record<string, string> = {
  "12TH": "12th St Oakland", "19TH": "19th St Oakland", "16TH": "16th St Mission", "24TH": "24th St Mission",
  MONT: "Montgomery", POWL: "Powell", CIVC: "Civic Center", DBRK: "Downtown Berkeley", PLZA: "El Cerrito Plaza",
  DELN: "El Cerrito del Norte", PHIL: "Pleasant Hill", NCON: "North Concord", PITT: "Bay Point", PCTR: "Pittsburg Ctr",
  WDUB: "West Dublin", DUBL: "Dublin", SSAN: "South San Francisco", SFIA: "SF Airport", OAKL: "Oakland Airport",
  WARM: "Warm Springs", BERY: "Berryessa",
  "place-masta": "Mass Ave", "place-tumnl": "Tufts Medical", "place-gover": "Gov't Center", "place-cenav": "Central Ave", "place-capst": "Capen St", "place-sull": "Sullivan Sq", "place-jaksn": "Jackson Sq",
};
export const name = (feed: Feed, station: string) => SHORT[station] ?? feed.stations[station];

export const seconds = (t: string) => { const [h, m] = t.split(":").map(Number); return h * 3600 + m * 60; };
export function clockTime(s: number): string {
  const m = Math.floor(s / 60) % 1440, h = Math.floor(m / 60);
  return `${h % 12 || 12}:${String(m % 60).padStart(2, "0")} ${h < 12 ? "a.m." : "p.m."}`;
}
/** A date that is on the calendar: 31 February is not. */
export const real = (d: string) => { const t = new Date(d + "T12:00:00Z"); return !Number.isNaN(+t) && t.toISOString().slice(0, 10) === d; };
export const longDate = (iso: string) => {
  const d = new Date(iso + "T12:00:00Z");
  const f = (o: Intl.DateTimeFormatOptions) => d.toLocaleDateString("en-GB", { ...o, timeZone: "UTC" });
  return `${f({ weekday: "long" })} ${f({ day: "numeric" })} ${f({ month: "long" })} ${f({ year: "numeric" })}`;
};

const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
export function servicesOn(feed: Feed, date: string): Set<string> {
  const d = date.replaceAll("-", ""), day = DAYS[new Date(date + "T12:00:00Z").getUTCDay()];
  const on = new Set(feed.calendar.filter(c => c.start_date <= d && d <= c.end_date && c[day] === "1").map(c => c.service_id));
  for (const e of feed.exceptions) if (e.date === d) {
    if (e.exception_type === "1") on.add(e.service_id); else on.delete(e.service_id);
  }
  return on;
}
export const dateRange = (feed: Feed) => {
  const iso = (d: string) => `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}`;
  return { min: iso(feed.calendar.map(c => c.start_date).sort()[0]), max: iso(feed.calendar.map(c => c.end_date).sort().at(-1)!) };
};
const active = (feed: Feed, date: string) => {
  const on = servicesOn(feed, date);
  return Object.entries(feed.trips).filter(([, t]) => on.has(t.service));
};
export const stationAt = (feed: Feed, e: StopEvent) => feed.platforms[feed.trips[e.trip].visits.find(v => v[0] === e.seq)![1]];
export const visitAt = (feed: Feed, e: StopEvent) => feed.trips[e.trip].visits.find(v => v[0] === e.seq)!;
export const lastStation = (feed: Feed, trip: string) => feed.platforms[feed.trips[trip].visits.at(-1)![1]];

/** Trips still running at or after the cutoff: an earlier trip can carry nobody past it. */
export function lateTrips(feed: Feed, date: string, earliest: string): LateTrip[] {
  const from = seconds(earliest);
  return active(feed, date).filter(([, t]) => t.visits.at(-1)![2] >= from).map(([id, t]) => ({
    id, route: t.route, from: feed.platforms[t.visits[0][1]], to: feed.platforms[t.visits.at(-1)![1]], departs: t.visits[0][3],
  })).sort((a, b) => a.departs - b.departs || a.id.localeCompare(b.id));
}

/** Where to look from when nothing is lost: the first stop the late train leaves after the cutoff, else its last stop. */
export function vantage(feed: Feed, c: Case): { station: string; dir: "from" | "to" } {
  const v = feed.trips[c.late.trip].visits, on = v.slice(0, -1).find(x => x[3] >= seconds(c.earliest));
  return on ? { station: feed.platforms[on[1]], dir: "from" } : { station: feed.platforms[v.at(-1)![1]], dir: "to" };
}

/** Changes from the late trip, after the delay starts, to another line leaving within 20 minutes. */
export function connections(feed: Feed, date: string, earliest: string, late: StopEvent): Connection[] {
  const A = feed.trips[late.trip], from = seconds(earliest), out: Connection[] = [];
  const others = active(feed, date).filter(([id, t]) => id !== late.trip && t.route !== A.route);
  for (const v of A.visits) if (v[0] > late.seq) for (const [id, B] of others) for (const w of B.visits.slice(0, -1)) {
    if (feed.platforms[v[1]] !== feed.platforms[w[1]] || w[3] < from || w[3] < v[2] || w[3] - v[2] > 1200) continue;
    out.push({ from: { trip: late.trip, seq: v[0] }, to: { trip: id, seq: w[0] } });
  }
  return out;
}

/** Any two trips at one station. The engine needs a named change even to count what a delay alone loses. */
export function anyChange(feed: Feed, date: string, trip: string): Connection {
  const others = active(feed, date).filter(([id]) => id !== trip);
  for (const v of feed.trips[trip].visits) for (const [id, B] of others) for (const w of B.visits)
    if (feed.platforms[v[1]] === feed.platforms[w[1]]) return { from: { trip, seq: v[0] }, to: { trip: id, seq: w[0] } };
  throw Error("This train shares no station with another train");
}

/** True when no later trip of the same line leaves that station that night and reaches this train's last station. Some feeds give both directions of a line one name, so the line alone is not enough. */
export function isLastTrain(feed: Feed, date: string, e: StopEvent): boolean {
  const t = feed.trips[e.trip], v = visitAt(feed, e), at = feed.platforms[v[1]], end = lastStation(feed, e.trip);
  return !active(feed, date).some(([id, o]) => id !== e.trip && o.route === t.route &&
    o.visits.some((w, i) => feed.platforms[w[1]] === at && w[3] > v[3] && o.visits.slice(i + 1).some(x => feed.platforms[x[1]] === end)));
}
