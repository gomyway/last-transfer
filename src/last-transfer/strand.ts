// The bus side of the rider's worker. Loaded only when no train gets the rider home.
import { BUSES } from "./bus-nets.ts";
import { type BusFeed, busHome, type Night } from "./bus.ts";
import type { Feed } from "./engine.ts";
import type { Buses } from "./protocol.ts";
import { type Ask, departures, FIRST, type Leg, legs, type Ride, routes, runs } from "./rider.ts";
import { seconds } from "./timetable.ts";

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

/** `now` is given when the rider has no train left at the first station. */
export async function buses(load: <T>(file: string) => Promise<T>, net: string, f: Feed, ask: Ask, r: Ride | undefined, now?: number): Promise<Buses> {
  const b = await load<BusFeed>(BUSES[net].file).catch(() => undefined);
  const night = (starts: { station: string; at: number; trains: Leg[] }[]): Night => {
    if (!b) return { covered: false, failed: true };
    const bus = busHome(b, ask.date, starts, ask.to);
    return { covered: bus !== undefined, ...(bus ? { bus, trains: starts.find(s => s.station === bus.start.station)!.trains } : {}) };
  };
  return { ...(r && !r.home ? { miss: night(strand(f, r)) } : {}), ...(now === undefined ? {} : { here: night([{ station: ask.from, at: Math.max(seconds(FIRST), now), trains: [] }]) }) };
}
