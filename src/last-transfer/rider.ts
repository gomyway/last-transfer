// One rider's side of the same calculation. The engine decides what is lost and which hold brings it back;
// the route finder below only names the trains. A test compares the two for every station.
import { analyze, type Feed, queued, standing, type Trip } from "./engine.ts";
import { type Connection, anyChange, connections, isLastTrain, lastStation, seconds, servicesOn, stationAt } from "./timetable.ts";

export type Ask = { date: string; from: string; to: string; trip?: string; minutes: number; /** Minutes the last trains may wait for each other at MacArthur. */ wait?: number };
export type Train = { trip: string; seq: number; departs: number; to: string };
export type Leg = { trip: string; from: string; to: string; dep: number; arr: number; ends: string; last: boolean };
/** Where the on-time journey fails: the rider is on the next platform `short` seconds after that train has left. */
export type Broken = { leg: number; station: string; ready: number; leaves: number; short: number };
export type Hold = { connection: Connection; minutes: number; station: string; train: string; last: boolean; until: number; newLosses: number };
export type Ride = {
  ask: Ask & { trip: string }; trains: Train[]; earliest: string; plan: Leg[]; home: boolean; now?: Leg[]; broken?: Broken; lost: string[];
  reach?: { station: string; arr: number }; before?: { train: Train; arr: number };
  /** Filled in with the second reply too: the last trains of the night, and how late each may run and still bring the rider home. */
  margins?: Margin[];
  /** Filled in by the second reply. */
  more?: { ok: boolean[]; hold?: Hold };
};
export type Margin = { train: Train; arr: number; /** Home with every delay from 1 to this many minutes; 15 is the most this page tries. */ safe: number };
/** The browser's timetable file is complete for journeys that start at this time or later. */
export const FIRST = "23:30";

export type Stop = { station: string; platform: string; arr: number; dep: number; seq: number };
export type Run = { id: string; stops: Stop[] };
export type Late = { trip: string; seq: number; minutes: number };
const hhmm = (s: number) => `${String(Math.floor(s / 3600)).padStart(2, "0")}:${String(Math.floor(s / 60) % 60).padStart(2, "0")}`;

const nights = new WeakMap<Feed, Map<string, Map<string, Trip>>>();
function tripsOn(feed: Feed, date: string) {
  const known = nights.get(feed) ?? nights.set(feed, new Map()).get(feed)!, on = servicesOn(feed, date);
  if (!known.has(date)) known.set(date, new Map<string, Trip>(Object.entries(feed.trips).filter(([, t]) => on.has(t.service))));
  return known.get(date)!;
}
export function runs(feed: Feed, date: string, late: Late, wait = 0): Run[] {
  const out: Run[] = [], trips = tripsOn(feed, date), push = queued(feed, trips, late, { trip: "", seq: 0, minutes: 0 });
  const stand = standing(feed, trips, late, { trip: "", seq: 0, minutes: 0 }, wait);
  for (const [id, t] of trips) {
    const stood = stand.get(id), pushed = push.get(id), stops: Stop[] = [];
    for (const [seq, platform, arr, dep] of t.visits) {
      const by = (id === late.trip && seq >= late.seq ? late.minutes * 60 : 0) + (pushed?.get(seq) ?? 0), d = by + (stood && seq >= stood.seq ? stood.seconds : 0), a = by + (stood && seq > stood.seq ? stood.seconds : 0), station = feed.platforms[platform], prev = stops.at(-1);
      if (prev?.station === station) prev.dep = dep + d; // two rows at one station are one stop
      else stops.push({ station, platform, arr: arr + a, dep: dep + d, seq });
    }
    out.push({ id, stops });
  }
  return out;
}

type Label = { arr: number; platform: string; trip: string; from: string; dep: number; back?: Label };
/** Earliest arrival at every station, with the fewest changes; `first` is the only train the journey may start with. */
export function routes(feed: Feed, all: Run[], from: string, starts: Map<string, number>): Map<string, Label> {
  const goal = new Map<string, Label>(), at = new Map<string, Label>();
  let fresh = new Map<string, Label>();
  const reach = (l: Label, station: string) => {
    if ((at.get(l.platform)?.arr ?? Infinity) <= l.arr) return;
    at.set(l.platform, l); fresh.set(l.platform, l);
    if ((goal.get(station)?.arr ?? Infinity) > l.arr) goal.set(station, l);
  };
  const ride = (run: Run, board: (s: Stop) => { slack: number; back?: Label } | undefined) => {
    let on: { slack: number; back?: Label; station: string; dep: number } | undefined;
    for (const s of run.stops) {
      if (on) reach({ arr: s.arr, platform: s.platform, trip: run.id, from: on.station, dep: on.dep, back: on.back }, s.station);
      const b = board(s);
      if (b && (!on || b.slack > on.slack)) on = { ...b, station: s.station, dep: s.dep };
    }
  };
  for (const run of all) if (starts.has(run.id)) ride(run, s => s.station === from && s.seq >= starts.get(run.id)! ? { slack: 0 } : undefined);
  while (fresh.size) {
    const marked = new Map<string, Label[]>();
    for (const l of fresh.values()) { const s = feed.platforms[l.platform]; marked.set(s, [...marked.get(s) ?? [], l]); }
    fresh = new Map();
    for (const run of all) ride(run, s => {
      let top: { slack: number; back: Label } | undefined;
      for (const l of marked.get(s.station) ?? []) {
        const slack = s.dep - l.arr - walk(feed, l.platform, s.platform);
        if (l.trip !== run.id && slack >= 0 && slack > (top?.slack ?? -1)) top = { slack, back: l };
      }
      return top;
    });
  }
  return goal;
}
const walk = (feed: Feed, a: string, b: string) => Math.max(a === b ? 0 : 60, feed.minima[`${a}/${b}`] ?? 0);

export function legs(feed: Feed, date: string, l: Label | undefined): Leg[] | undefined {
  if (!l) return;
  const out: Leg[] = [];
  for (let x: Label | undefined = l; x; x = x.back) {
    const seq = feed.trips[x.trip].visits.find(v => feed.platforms[v[1]] === x!.from)![0];
    out.unshift({ trip: x.trip, from: x.from, to: feed.platforms[x.platform], dep: x.dep, arr: x.arr, ends: lastStation(feed, x.trip), last: isLastTrain(feed, date, { trip: x.trip, seq }) });
  }
  return out;
}

/** Riding away from home only to board a train that calls at this station later anyway. Such a start is no choice of its own. */
function detour(feed: Feed, l: Label, from: string, departs: number): boolean {
  let next: Label | undefined, x = l;
  while (x.back) { next = x; x = x.back; }
  return !!next && feed.trips[next.trip].visits.slice(0, -1).some(v => feed.platforms[v[1]] === from && v[3] >= departs);
}

/** Every train leaving a station at or after a time, by the timetable. */
export function departures(all: Run[], from: string, since: number): Train[] {
  return all.flatMap(r => r.stops.slice(0, -1).filter(s => s.station === from && s.dep >= since)
    .map(s => ({ trip: r.id, seq: s.seq, departs: s.dep, to: r.stops.at(-1)!.station }))).sort((a, b) => a.departs - b.departs || a.trip.localeCompare(b.trip));
}

/** The first answer. Undefined when no train that night gets there after FIRST, even on time. */
export function ride(feed: Feed, q: Ask): Ride | undefined {
  if (![q.from, q.to].every(s => Object.hasOwn(feed.stations, s)) || q.from === q.to) throw Error("Invalid station pair");
  if (!Number.isInteger(q.minutes) || q.minutes < 1 || q.minutes > 15) throw Error("Delay must be 1–15 whole minutes");
  const { date, from, to } = q, wait = q.wait ?? 0, sched = runs(feed, date, { trip: "", seq: 0, minutes: 0 }, wait);
  const found = departures(sched, from, seconds(FIRST)).map(train => ({ train, on: routes(feed, sched, from, new Map([[train.trip, train.seq]])) })).filter(x => x.on.has(to) && !detour(feed, x.on.get(to)!, from, x.train.departs));
  if (!found.length) return;
  const i = Math.max(found.findIndex(x => x.train.trip === q.trip), -1), k = i < 0 ? found.length - 1 : i, { train, on } = found[k];
  const plan = legs(feed, date, on.get(to))!, earliest = hhmm(train.departs), late = { trip: train.trip, seq: train.seq, minutes: q.minutes };
  const change = anyChange(feed, date, train.trip);
  const r = analyze(feed, { date, earliest, late, hold: change.to, transfer: change, holds: [1], wait });
  const lost = r.lost.filter(p => p.startsWith(from + ">")).map(p => p.split(">")[1]);
  const run = runs(feed, date, late, wait), starts = new Map(departures(sched, from, seconds(earliest)).map(t => [t.trip, t.seq]));
  const then = routes(feed, run, from, starts), home = !lost.includes(to);
  let broken: Broken | undefined;
  for (const [n, leg] of plan.entries()) if (n && !broken) {
    const a = run.find(x => x.id === plan[n - 1].trip)!.stops.find(s => s.station === leg.from)!, b = run.find(x => x.id === leg.trip)!.stops.find(s => s.station === leg.from)!;
    const ready = a.arr + walk(feed, a.platform, b.platform);
    if (ready > b.dep) broken = { leg: n, station: leg.from, ready, leaves: b.dep, short: ready - b.dep };
  }
  // How far along the same way the rider still gets.
  const way = plan.flatMap(l => { const s = sched.find(x => x.id === l.trip)!.stops.map(x => x.station); return s.slice(s.indexOf(l.from) + 1, s.indexOf(l.to) + 1); });
  const far = home ? undefined : way.filter(s => s !== from && !lost.includes(s) && then.has(s)).at(-1);
  const prev = found.slice(0, k).filter(x => x.train.departs < train.departs).at(-1);
  return { ask: { ...q, trip: train.trip }, trains: found.map(x => x.train), earliest, plan, home, now: legs(feed, date, then.get(to)), broken, lost,
    reach: far ? { station: far, arr: then.get(far)!.arr } : undefined, before: prev && { train: prev.train, arr: prev.on.get(to)!.arr } };
}

/** Where a rider on the late train still gets on the way they planned, from the missed change on, when, and by which trains: the places a night bus can start from. */
export function strand(feed: Feed, r: Ride): { station: string; at: number; trains: Leg[] }[] {
  const { date, from, trip, minutes } = r.ask, train = r.trains.find(t => t.trip === trip)!, wait = r.ask.wait ?? 0;
  const none = { trip: "", seq: 0, minutes: 0 }, sched = runs(feed, date, none, wait), starts = new Map(departures(sched, from, seconds(r.earliest)).map(t => [t.trip, t.seq]));
  const then = routes(feed, runs(feed, date, { trip, seq: train.seq, minutes }, wait), from, starts);
  const way = r.plan.flatMap(l => { const s = sched.find(x => x.id === l.trip)!.stops.map(x => x.station); return s.slice(s.indexOf(l.from) + 1, s.indexOf(l.to) + 1); });
  // Not before the change that fails: until there, the rider can still hope that the train waits.
  const kept = [...new Set(way.slice(Math.max(0, way.indexOf(r.broken?.station ?? ""))))].filter(s => s !== from && then.has(s)).map(station => ({ station, at: then.get(station)!.arr, trains: legs(feed, date, then.get(station))! }));
  return kept.length ? kept : [{ station: from, at: train.departs, trains: [] }];
}

/** The slower part: every delay from 1 to 15 minutes, and the hold that brings this journey back. The engine decides both. */
export function more(feed: Feed, r: Ride): NonNullable<Ride["more"]> {
  const { date, from, to, trip, minutes } = r.ask, seq = r.trains.find(t => t.trip === trip)!.seq, od: [string, string] = [from, to];
  const any = anyChange(feed, date, trip), wait = r.ask.wait ?? 0, base = { date, earliest: r.earliest, od, wait };
  const ok = Array.from({ length: 15 }, (_, i) => !analyze(feed, { ...base, late: { trip, seq, minutes: i + 1 }, hold: any.to, transfer: any, holds: [1] }).lost.length);
  if (r.home) return { ok };
  const late = { trip, seq, minutes }, found: { connection: Connection; minutes: number }[] = [];
  for (const connection of connections(feed, date, r.earliest, late)) {
    const h = analyze(feed, { ...base, late, hold: connection.to, transfer: connection }).holds.find(x => x.rescued.length);
    if (h) found.push({ connection, minutes: h.minutes });
  }
  // Fewest pairs lost to others first, then the shortest hold, then the change the rider had planned.
  const planned = r.broken && r.plan[r.broken.leg].trip;
  const best = found.sort((a, b) => a.minutes - b.minutes).slice(0, 6).map(x => {
    const h = analyze(feed, { date, earliest: r.earliest, late, hold: x.connection.to, transfer: x.connection, holds: [x.minutes], wait }).holds[0];
    return { ...x, newLosses: h.newLosses.length, planned: x.connection.to.trip === planned && stationAt(feed, x.connection.to) === r.broken!.station };
  }).sort((a, b) => a.newLosses - b.newLosses || a.minutes - b.minutes || +b.planned - +a.planned)[0];
  if (!best) return { ok };
  const { connection, newLosses } = best, e = connection.to;
  return { ok, hold: { connection, minutes: best.minutes, newLosses, station: stationAt(feed, e), train: lastStation(feed, e.trip), last: isLastTrain(feed, date, e),
    until: feed.trips[e.trip].visits.find(v => v[0] === e.seq)![3] + best.minutes * 60 } };
}

/** The last trains that make the journey, each with the largest delay it survives. Works for every destination at once, so a count over all journeys is quick. */
export function marginsFrom(feed: Feed, date: string, from: string, wait = 0, to?: string, most = 6): Map<string, Margin[]> {
  const none = { trip: "", seq: 0, minutes: 0 }, sched = runs(feed, date, none, wait), all = departures(sched, from, seconds(FIRST)), out = new Map<string, Margin[]>();
  for (let k = all.length - 1; k >= 0; k--) {
    const train = all[k], on = routes(feed, sched, from, new Map([[train.trip, train.seq]]));
    const open = [...on.keys()].filter(s => s !== from && !detour(feed, on.get(s)!, from, train.departs) && (!to || s === to) && (out.get(s)?.length ?? 0) < most), safe = new Map(open.map(s => [s, 0]));
    const starts = new Map(all.filter(t => t.departs >= train.departs).map(t => [t.trip, t.seq]));
    let left = open;
    for (let m = 1; m <= 15 && left.length; m++) {
      const then = routes(feed, runs(feed, date, { trip: train.trip, seq: train.seq, minutes: m }, wait), from, starts);
      left = left.filter(s => then.has(s)); for (const s of left) safe.set(s, m);
    }
    for (const s of open) out.set(s, [{ train, arr: on.get(s)!.arr, safe: safe.get(s)! }, ...out.get(s) ?? []]);
    if (to && (out.get(to)?.length ?? 0) >= most) break;
  }
  return out;
}
export const margins = (feed: Feed, r: Ride): Margin[] => marginsFrom(feed, r.ask.date, r.ask.from, r.ask.wait ?? 0, r.ask.to).get(r.ask.to) ?? [];
/** The train to be on: the latest that survives every delay this page tries, or else the one that survives most. */
export const safest = (rows: Margin[]): Margin | undefined => rows.reduce<Margin | undefined>((a, b) => !a || b.safe >= a.safe ? b : a, undefined);
