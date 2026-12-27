// Service-day seconds may exceed 86400. All routing below is independent of the host clock.
type Visit = [sequence: number, platform: string, arrival: number, departure: number];
export type Trip = { service: string; route: string; visits: Visit[] };
type Calendar = Record<string, string>;
export type Feed = {
  stations: Record<string, string>; platforms: Record<string, string>; trips: Record<string, Trip>;
  minima: Record<string, number>; calendar: Calendar[]; exceptions: Calendar[]; sha256: string;
  /** Where one track carries trains minutes apart: a train stays behind the one ahead of it, by this many seconds or by the planned gap if that is shorter. Left out: trains pass each other. */
  follow?: number;
};
export type StopEvent = { trip: string; seq: number };
export type Scenario = {
  date: string; earliest: string; late: StopEvent & { minutes: number }; hold: StopEvent;
  transfer: { from: StopEvent; to: StopEvent }; holds?: number[]; od?: [string, string];
  /** How many minutes the last trains may wait for each other at MacArthur, 0 to 10. Left out or 0: they do not wait. */
  wait?: number;
};
type Point = { station: string; platform: string; arr: number; dep: number; scheduled: number };

export function clock(value: string): number {
  if (!/^\d{1,3}:[0-5]\d(?::[0-5]\d)?$/.test(value)) throw Error("Invalid service-day time: " + value);
  const [h, m, s = 0] = value.split(":").map(Number);
  return h * 3600 + m * 60 + s;
}

function activeTrips(feed: Feed, date: string) {
  const d = date.replaceAll("-", "");
  if (!/^\d{8}$/.test(d)) throw Error("Invalid service date");
  const iso = [d.slice(0, 4), d.slice(4, 6), d.slice(6, 8)].join("-");
  const day = new Date(iso + "T12:00:00Z");
  if (!Number.isFinite(+day) || day.toISOString().slice(0,10) !== iso) throw Error("Invalid service date");
  const names = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
  const services = new Set(feed.calendar.filter(c => c.start_date <= d && d <= c.end_date &&
    c[names[day.getUTCDay()]] === "1").map(c => c.service_id));
  for (const e of feed.exceptions) if (e.date === d) {
    if (e.exception_type === "1") services.add(e.service_id);
    else if (e.exception_type === "2") services.delete(e.service_id);
  }
  const trips = new Map(Object.entries(feed.trips).filter(([, t]) => services.has(t.service)));
  if (!trips.size) throw Error("No timetable service on " + date);
  return trips;
}

export const MEETING = "MCAR";
type Stand = Map<string, { seq: number; seconds: number }>;
/**
 * The wait at MacArthur. The last train of each line that leaves there at midnight or later waits for such a train of the
 * other line if its riders can board no more than `wait` minutes after it would have left; otherwise it does not wait for it.
 * Two trains that share an end station are the two directions of one line.
 */
export function standing(feed: Feed, trips: Map<string, Trip>, late: { trip: string; seq: number; minutes: number }, hold: StopEvent & { minutes: number }, wait: number): Stand {
  const stand: Stand = new Map(), last = new Map<string, { id: string; first: Visit; row: Visit; ends: string[] }>();
  if (!wait) return stand;
  for (const [id, { route, visits }] of trips) {
    const rows = visits.filter(v => feed.platforms[v[1]] === MEETING), row = rows.at(-1), old = last.get(route);
    if (!row || row === visits.at(-1) || row[3] < 86400) continue;
    if (!old || row[3] > old.row[3] || (row[3] === old.row[3] && id > old.id))
      last.set(route, { id, first: rows[0], row, ends: [visits[0], visits.at(-1)!].map(v => feed.platforms[v[1]]) });
  }
  const moved = (id: string, seq: number, leaving: boolean) => (id === late.trip && seq >= late.seq ? late.minutes * 60 : 0)
    + (id === hold.trip && (leaving ? seq >= hold.seq : seq > hold.seq) ? hold.minutes * 60 : 0);
  for (const a of last.values()) {
    const leaves = a.row[3] + moved(a.id, a.row[0], true);
    let seconds = 0;
    for (const b of last.values()) {
      if (a.ends.some(e => b.ends.includes(e))) continue; // the same train, or the other direction of its line
      const need = b.first[2] + moved(b.id, b.first[0], false) + walk(feed, b.first[1], a.row[1]) - leaves;
      if (need <= wait * 60) seconds = Math.max(seconds, need);
    }
    if (seconds) stand.set(a.id, { seq: a.row[0], seconds });
  }
  return stand;
}

type Row = { id: string; v: Visit };
const orders = new WeakMap<Map<string, Trip>, Row[]>();
/**
 * What a late or held train does to the trains behind it, in seconds, by trip and stop. Trains leave each platform in the planned order.
 * A train that is pushed back stays that late to the end of its run. The last stop is left out: trains end there on more than one track.
 */
export function queued(feed: Feed, trips: Map<string, Trip>, late: { trip: string; seq: number; minutes: number }, hold: StopEvent & { minutes: number }): Map<string, Map<number, number>> {
  const push = new Map<string, Map<number, number>>(), now = new Map<string, number>(), ahead = new Map<string, { left: number; planned: number }>();
  if (!feed.follow) return push;
  let rows = orders.get(trips);
  if (!rows) orders.set(trips, rows = [...trips].flatMap(([id, t]) => t.visits.slice(0, -1).map(v => ({ id, v }))).sort((a, b) => a.v[3] - b.v[3] || a.v[2] - b.v[2] || (a.id < b.id ? -1 : 1)));
  for (const { id, v: [seq, platform, arr, dep] } of rows) {
    const own = id === late.trip && seq >= late.seq ? late.minutes * 60 : 0, held = id === hold.trip ? hold.minutes * 60 : 0;
    const before = ahead.get(platform), was = now.get(id) ?? 0;
    const need = before ? before.left + Math.min(feed.follow, arr - before.planned) - (arr + own + was + (seq > hold.seq ? held : 0)) : 0, by = was + Math.max(0, need);
    if (by) { now.set(id, by); if (!push.has(id)) push.set(id, new Map()); push.get(id)!.set(seq, by); }
    ahead.set(platform, { left: dep + own + by + (seq >= hold.seq ? held : 0), planned: dep });
  }
  for (const [id, m] of push) m.set(trips.get(id)!.visits.at(-1)![0], now.get(id)!);
  return push;
}

function walk(feed: Feed, from: string, to: string) {
  return Math.max(from === to ? 0 : 60, feed.minima[from + "/" + to] ?? 0);
}

// Find the first departure whose actual time is at or after the rider is ready.
function firstDeparture(ids: number[], points: Point[], ready: number) {
  let lo = 0, hi = ids.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (points[ids[mid]].dep < ready) lo = mid + 1;
    else hi = mid;
  }
  return ids[lo];
}

function network(feed: Feed, trips: Map<string, Trip>, s: Scenario, late: number, held: number, earliest: number) {
  const stand = standing(feed, trips, { ...s.late, minutes: late }, { ...s.hold, minutes: held }, s.wait ?? 0);
  const push = queued(feed, trips, { ...s.late, minutes: late }, { ...s.hold, minutes: held });
  const points: Point[] = [];
  const departures = new Map<string, number[]>();
  const stationPlatforms = new Map<string, Set<string>>();
  const starts = new Map<string, number[]>();
  const nextStop: number[] = [];
  let inbound: Point | undefined, outbound: Point | undefined;
  for (const [id, trip] of trips) {
    let previous = -1;
    const stood = stand.get(id), pushed = push.get(id);
    for (const [seq, platform, arr, dep] of trip.visits) {
      const delay = (id === s.late.trip && seq >= s.late.seq ? late * 60 : 0) + (pushed?.get(seq) ?? 0);
      const waitArrival = stood && seq > stood.seq ? stood.seconds : 0, waitDeparture = stood && seq >= stood.seq ? stood.seconds : 0;
      const holdArrival = id === s.hold.trip && seq > s.hold.seq ? held * 60 : 0;
      const holdDeparture = id === s.hold.trip && seq >= s.hold.seq ? held * 60 : 0;
      const station = feed.platforms[platform];
      const raw = { station, platform, arr: arr + delay + holdArrival + waitArrival, dep: dep + delay + holdDeparture + waitDeparture, scheduled: dep };
      if (id === s.transfer.from.trip && seq === s.transfer.from.seq) inbound = raw;
      if (id === s.transfer.to.trip && seq === s.transfer.to.seq) outbound = raw;
      // Consecutive calls at one station are a dwell. The named transfer still uses its exact raw rows.
      if (previous >= 0 && points[previous].station === station) {
        if (points[previous].platform !== platform) throw Error("Adjacent same-station calls change platforms in this feed");
        points[previous] = {...points[previous], dep:raw.dep, scheduled:raw.scheduled};
        continue;
      }
      const at = points.length;
      points.push(raw);
      nextStop.push(-1);
      if (previous >= 0) nextStop[previous] = at;
      previous = at;
    }
  }
  if (!inbound || !outbound || inbound.station !== outbound.station || s.transfer.from.trip === s.transfer.to.trip) {
    throw Error("Named transfer must reference two trips at the same station");
  }
  const walkSeconds = walk(feed, inbound.platform, outbound.platform);
  const slack = outbound.dep - inbound.arr - walkSeconds;
  // Even node = arrival; odd node = waiting/boarding at this platform departure.
  const edges: number[][] = Array.from({ length: 2 * points.length }, () => []);
  for (const [i, p] of points.entries()) {
    const next = nextStop[i];
    if (next < 0 || p.dep < earliest) continue;
    if (!departures.has(p.platform)) departures.set(p.platform, []);
    departures.get(p.platform)!.push(i);
    if (!stationPlatforms.has(p.station)) stationPlatforms.set(p.station, new Set());
    stationPlatforms.get(p.station)!.add(p.platform);
    edges[2*i+1].push(2*next);
    edges[2*i].push(2*next); // stay on the same train
    if (p.scheduled >= earliest) {
      if (!starts.has(p.station)) starts.set(p.station, []);
      // First boarding must move: waiting edges here could admit an ineligible delayed train.
      starts.get(p.station)!.push(2*next);
    }
  }
  for (const ids of departures.values()) {
    ids.sort((a,b) => points[a].dep - points[b].dep || a-b);
    for (let i = 1; i < ids.length; i++) edges[2*ids[i-1]+1].push(2*ids[i]+1);
  }
  for (const [i,p] of points.entries()) {
    if (p.arr < earliest) continue;
    for (const platform of stationPlatforms.get(p.station) ?? []) {
      const dest = firstDeparture(departures.get(platform)!, points, p.arr + walk(feed, p.platform, platform));
      if (dest !== undefined) edges[2*i].push(2*dest+1);
    }
  }
  const pairs = new Set<string>();
  for (const [origin, seeds] of starts) {
    if (s.od && origin !== s.od[0]) continue;
    const stack = seeds.slice();
    const seen = new Uint8Array(edges.length);
    while (stack.length) {
      const node = stack.pop()!;
      if (seen[node]) continue;
      seen[node] = 1;
      if (!(node & 1)) {
        const dest = points[node >> 1].station;
        if (dest === origin) continue;
        if (!s.od || dest === s.od[1]) pairs.add(origin + ">" + dest);
      }
      for (const neighbor of edges[node]) if (!seen[neighbor]) stack.push(neighbor);
    }
  }
  return { pairs, waiting: s.wait ? { waiting: Object.fromEntries([...stand].map(([id, x]) => [id, x.seconds])) } : {}, transfer: { arrival: inbound.arr, departure: outbound.dep, walkSeconds, slackSeconds: slack, makes: slack >= 0 } };
}

function diff(a: Set<string>, b: Set<string>) {
  return [...a].filter(x => !b.has(x)).sort();
}

export function analyze(feed: Feed, s: Scenario) {
  const trips = activeTrips(feed, s.date);
  for (const e of [s.late, s.hold, s.transfer.from, s.transfer.to]) {
    if (!trips.get(e.trip)?.visits.some(v => v[0] === e.seq)) throw Error("Inactive trip or unknown stop sequence: " + JSON.stringify(e));
  }
  if (!Number.isInteger(s.late.minutes) || s.late.minutes < 1 || s.late.minutes > 15) throw Error("Delay must be 1–15 whole minutes");
  const holds = [...new Set(s.holds ?? [1,2,3,4,5])].sort((a,b)=>a-b);
  if (!holds.length || !holds.every(h=>Number.isInteger(h) && h>=1 && h<=5)) throw Error("Holds must be 1–5 whole minutes");
  if (s.od && (s.od.length !== 2 || s.od[0] === s.od[1] || s.od.some(k=>!Object.hasOwn(feed.stations,k)))) throw Error("Invalid station pair");
  if (s.wait !== undefined && !(Number.isInteger(s.wait) && s.wait >= 0 && s.wait <= 10)) throw Error("Wait must be 0–10 whole minutes");
  const earliest = clock(s.earliest);
  const scheduled = network(feed,trips,s,0,0,earliest);
  const delayed = network(feed,trips,s,s.late.minutes,0,earliest);
  const lost = diff(scheduled.pairs,delayed.pairs);
  const results = holds.map(minutes => {
    const n = network(feed,trips,s,s.late.minutes,minutes,earliest);
    return { minutes, reachable: n.pairs.size, namedTransfer: n.transfer, rescued: lost.filter(p=>n.pairs.has(p)),
      newLosses: diff(delayed.pairs,n.pairs), ...n.waiting as { waiting?: Record<string, number> } };
  });
  return { scheduledReachable: scheduled.pairs.size, delayedReachable: delayed.pairs.size, lost,
    scheduledTransfer: scheduled.transfer, delayedTransfer: delayed.transfer,
    leastHoldForTransfer: delayed.transfer.makes ? 0 : results.find(h=>h.namedTransfer.makes)?.minutes ?? null,
    leastHoldForNetwork: !lost.length ? 0 : results.find(h=>h.rescued.length === lost.length && !h.newLosses.length)?.minutes ?? null,
    holds: results, ...delayed.waiting as { waiting?: Record<string, number> } };
}
