// "I must be there by …", at any hour. The late train and the trains stuck behind it move by the engine's rules, and the route
// finder is the one of the late-night side. New here is only the question: which is the latest train that is still in time?
import type { Feed } from "./engine.ts";
import { DAYS } from "./days.ts";
import { departures, type Late, legs, type Margin, type Run, routes, runs } from "./rider.ts";

/** `by` and `after` are seconds of the service day; after midnight they go past 86400. */
export type AskBy = { date: string; from: string; to: string; by: number; /** Trains that left before this time are gone. */ after?: number };
/** `safe`: in time with every delay from 1 to this many minutes. `latest`: the arrival at that delay. */
export type Row = Margin & { latest: number; changes: string[]; /** Of 5, 10 and 15 minutes: those for which this is the latest train. 0: the latest if it is on time. */ levels: number[] };
export type By = { ask: AskBy; rows: Row[]; /** When no train is in time: the first arrival of the day after that. */ first?: number };
export const LEVELS = [0, 5, 10, 15];

/** The timetable file that holds a whole day. */
export function dayFile(net: string, date: string): string | undefined {
  const d = DAYS[net], i = d ? Math.round((Date.parse(date) - Date.parse(d.first)) / 864e5) : -1;
  return d?.files[(d.days.charCodeAt(i) || 0) - 97];
}

/** Cuts every train at the first station, so that no journey rides back through it. Only `own` (or every train, if left out) can be boarded there. */
function cut(all: Run[], from: string, own?: { trip: string; seq: number }): Run[] {
  return all.flatMap(r => {
    if (!r.stops.some(s => s.station === from)) return [r];
    const parts: Run[] = []; let stops: Run["stops"] = [];
    for (const s of r.stops) {
      stops.push(s);
      if (s.station === from) { parts.push({ id: r.id, stops }); stops = !own || own.trip === r.id && own.seq === s.seq ? [s] : []; }
    }
    return [...parts, { id: r.id, stops }];
  });
}
/** The trains that can matter between two times. */
const between = (feed: Feed, a: number, b: number): Feed => ({ ...feed, trips: Object.fromEntries(Object.entries(feed.trips).filter(([, t]) => t.visits[0][3] <= b && t.visits.at(-1)![2] >= a)) });

export function arrive(feed: Feed, q: AskBy): By {
  if (![q.from, q.to].every(s => Object.hasOwn(feed.stations, s)) || q.from === q.to) throw Error("Invalid station pair");
  const none: Late = { trip: "", seq: 0, minutes: 0 }, { date, from, to, by } = q, rows: Row[] = [];
  const day = between(feed, 0, by), trains = departures(runs(day, date, none), from, q.after ?? 0).filter(t => t.departs < by).reverse();
  let since = Infinity, near = day, sched: Run[] = [], open = [...LEVELS], found: Row[] = [], at = Infinity;
  // Of two trains in the same minute the one that may be later wins.
  const settle = () => {
    for (const r of found.sort((a, b) => b.safe - a.safe || (a.train.trip < b.train.trip ? -1 : 1))) { r.levels = open.filter(l => l <= r.safe); open = open.filter(l => l > r.safe); if (r.levels.length) rows.push(r); }
    found = [];
  };
  for (const train of trains) {
    if (train.departs !== at) { settle(); at = train.departs; }
    if (!open.length) break;
    if (train.departs < since) { since = Math.min(train.departs, by) - 5400; near = between(day, since, by); sched = runs(near, date, none); } // most answers need only the last hour or two
    const start = new Map([[train.trip, train.seq]]), go = (all: Run[]) => routes(near, cut(all, from, train), from, start).get(to), plan = go(sched);
    if (!plan || plan.arr > by) continue;
    let safe = 0, latest = plan.arr;
    for (let m = 1; m <= 15; m++) { const l = go(runs(near, date, { trip: train.trip, seq: train.seq, minutes: m })); if (!l || l.arr > by) break; safe = m; latest = Math.max(latest, l.arr); }
    found.push({ train, arr: plan.arr, safe, latest, levels: [], changes: legs(near, date, plan)!.slice(1).map(l => l.from) });
  }
  settle();
  if (rows.length) return { ask: q, rows };
  const all = runs(feed, date, none), first = routes(feed, cut(all, from), from, new Map(departures(all, from, q.after ?? 0).reverse().map(t => [t.trip, t.seq]))).get(to)?.arr;
  return { ask: q, rows, first };
}
