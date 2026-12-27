// When no train is left: the night bus that still gets the rider home. Works on the files scripts/import_bus.py cuts from the published bus timetables.
import type { Leg } from "./rider.ts";

/** A row of trips with the same stops: route, sign, stops, one digit a stop (1 board, 2 get off, 3 both), the time between stops (and where the bus stands), trips as [group of nights, start, times]. */
type Line = [string, string, number[], string, [number[], Record<string, number>?][], [number, number, number][]];
export type BusFeed = { agency: string; first: string; until: string; nights: string; kinds: number[][]; names: string[]; stops: [number, number, number][]; stations: Record<string, [number, number]>; lines: Line[] };
/** A place the rider can still reach, and when. */
export type Start = { station: string; at: number };
export type BusLeg = { route: string; sign: string; from: string; to: string; dep: number; arr: number; /** Minutes on foot to its first stop. */ walk: number };
/** The bus side of an answer. Not covered: this timetable has no such night. */
export type Night = { covered: boolean; failed?: boolean; bus?: Bus; /** The trains that bring the rider to the first stop. */ trains?: Leg[] };
export type Bus = { start: Start; /** None: walk all the way. */ legs: BusLeg[]; /** Minutes on foot from the last stop. */ walk: number; arr: number };

/** Our own rules, not the timetable's: 3 minutes to leave a station, 2 to spare at every change, 1.1 m a second, a quarter more than the straight line, no walk over 800 m to or from a station or 400 m between buses, home by 5 a.m. */
export const RULES = { out: 180, spare: 120, pace: 1.1, bend: 1.25, far: 800, change: 400, end: 29 * 3600, rides: 4, /** One bus more has to save this much. */ less: 600 };
export const foot = (m: number) => Math.ceil(m * RULES.bend / RULES.pace / 60) * 60;

type Label = { at: number; back?: { line: Line; trip: [number, number, number]; i: number; j: number; from: Label; walk: number }; stop: number; start?: Start; first?: number };
/** Undefined: this timetable does not cover the night. Null: it does, and no bus gets there. */
export function busHome(f: BusFeed, date: string, starts: Start[], to: string): Bus | null | undefined {
  const kind = f.nights[Math.round((Date.parse(date) - Date.parse(f.first)) / 86400000)];
  if (!kind || kind === "-") return;
  const on = new Set(f.kinds["abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ".indexOf(kind)]), goal = f.stations[to], gap = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]), xy = f.stops.map(s => [s[1], s[2]]);
  let ready = new Map<number, Label>(), found: { bus?: Label; start?: Start; arr: number; walk: number; rides: number } | undefined;
  const best = new Map<number, number>(), put = (into: Map<number, Label>, l: Label) => { if (l.at < (best.get(l.stop) ?? Infinity)) { best.set(l.stop, l.at); into.set(l.stop, l); } };
  // One or two stations away, walking all the way can be the answer.
  for (const s of starts) { const d = gap(f.stations[s.station], goal), arr = s.at + RULES.out + foot(d); if (d <= RULES.far && arr < (found?.arr ?? Infinity)) found = { start: s, arr, walk: foot(d), rides: 0 }; }
  for (const s of starts) xy.forEach((p, stop) => { const d = gap(p, f.stations[s.station]); if (d <= RULES.far) put(ready, { stop, at: s.at + RULES.out + foot(d), start: s, first: foot(d) }); });
  const live = f.lines.map(l => ({ l, trips: l[5].filter(t => on.has(t[0])).map(t => ({ t, times: clock(l, t) })) })).filter(x => x.trips.length);
  for (let rides = 1; rides <= RULES.rides && ready.size; rides++) {
    const got = new Map<number, Label>();
    for (const { l, trips } of live) for (const { t, times } of trips) {
      // Of the stops where the rider can board this trip, the one that leaves the shortest walk, then the first.
      let on: { i: number; from: Label } | undefined;
      l[2].forEach((stop, j) => {
        const [arr, dep] = times[j];
        if (on && +l[3][j] & 2 && arr <= RULES.end && arr < (got.get(stop)?.at ?? Infinity)) got.set(stop, { stop, at: arr, back: { line: l, trip: t, i: on.i, j, from: on.from, walk: 0 } });
        const from = ready.get(stop);
        if (from && +l[3][j] & 1 && from.at <= dep && (!on || (from.first ?? 0) < (on.from.first ?? 0))) on = { i: j, from };
      });
    }
    ready = new Map();
    for (const g of got.values()) {
      const d = gap(xy[g.stop], goal), arr = g.at + foot(d);
      if (d <= RULES.far && arr <= RULES.end && (!found || arr + (rides - found.rides) * RULES.less < found.arr)) found = { bus: g, arr, walk: foot(d), rides };
    }
    const cells = grid(xy);
    for (const g of got.values()) for (const stop of cells(xy[g.stop])) { const d = gap(xy[g.stop], xy[stop]); if (d <= RULES.change) put(ready, { stop, at: g.at + RULES.spare + foot(d), first: foot(d), back: g.back }); }
  }
  if (!found) return null;
  const legs: BusLeg[] = [], n = (s: number) => f.names[f.stops[s][0]];
  if (!found.bus) return { start: found.start!, legs, walk: found.walk / 60, arr: found.arr };
  let x: Label = found.bus, start: Start;
  for (;;) {
    const { line, trip, i, j, from } = x.back!, times = clock(line, trip);
    legs.unshift({ route: line[0], sign: line[1], from: n(line[2][i]), to: n(line[2][j]), dep: times[i][1], arr: times[j][0], walk: from.first! / 60 });
    if (from.start) { start = from.start; break; }
    x = from;
  }
  return { start, legs, walk: found.walk / 60, arr: found.arr };
}
const known = new WeakMap<number[], [number, number][]>();
/** The two times of every stop of a trip: arrival and departure. */
function clock(l: Line, t: [number, number, number]): [number, number][] {
  const seen = known.get(t); if (seen) return seen;
  const [legs, stand] = l[4][t[2]], out: [number, number][] = [[t[1], t[1] + (stand?.[0] ?? 0)]];
  legs.forEach((s, i) => { const a = out[i][1] + s; out.push([a, a + (stand?.[i + 1] ?? 0)]); });
  known.set(t, out); return out;
}
/** Stops near a place, without looking at all of them. */
let last: { xy: number[][]; cells: Map<string, number[]> } | undefined;
function grid(xy: number[][]) {
  const c = (v: number) => Math.floor(v / RULES.change);
  if (last?.xy !== xy) { const cells = new Map<string, number[]>(); xy.forEach((p, i) => { const k = `${c(p[0])},${c(p[1])}`; cells.set(k, [...cells.get(k) ?? [], i]); }); last = { xy, cells }; }
  const { cells } = last;
  return (p: number[]) => [-1, 0, 1].flatMap(dx => [-1, 0, 1].flatMap(dy => cells.get(`${c(p[0]) + dx},${c(p[1]) + dy}`) ?? []));
}
