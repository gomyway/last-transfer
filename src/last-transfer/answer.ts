// Turning engine results into a choice of hold and into plain words. Every count is read from the result.
import { analyze, type Feed, type Scenario } from "./engine.ts";
import { type Case, type Connection, connections, isLastTrain, lastStation, name, stationAt } from "./timetable.ts";

export type Result = ReturnType<typeof analyze>;
export type Best = { minutes: number; rescued: number; newLosses: number; kind: "all" | "some" | "trade" | "none" | "unneeded" };

export const scenario = (c: Case): Scenario => ({
  date: c.date, earliest: c.earliest, late: c.late, hold: c.connection.to, transfer: c.connection, ...(c.wait ? { wait: c.wait } : {}),
});
export const solve = (feed: Feed, c: Case): Result => analyze(feed, scenario(c));

/** The shortest hold that restores every pair; else the most pairs back with none newly lost; else the best net. */
export function best(r: Result): Best {
  const at = (h: Result["holds"][number], kind: Best["kind"]): Best =>
    ({ minutes: h.minutes, rescued: h.rescued.length, newLosses: h.newLosses.length, kind });
  if (!r.lost.length) return { minutes: 0, rescued: 0, newLosses: 0, kind: "unneeded" };
  const all = r.holds.find(h => h.minutes === r.leastHoldForNetwork);
  if (all) return at(all, "all");
  const top = (list: Result["holds"], score: (h: Result["holds"][number]) => number) =>
    list.reduce<Result["holds"][number] | undefined>((a, h) => score(h) > (a ? score(a) : 0) ? h : a, undefined);
  const clean = top(r.holds.filter(h => !h.newLosses.length), h => h.rescued.length);
  if (clean) return at(clean, "some");
  const net = top(r.holds, h => h.rescued.length - h.newLosses.length);
  return net ? at(net, "trade") : { minutes: 0, rescued: 0, newLosses: 0, kind: "none" };
}

const RANK = { all: 4, some: 3, trade: 2, none: 1, unneeded: 0 };
const changeBroken = (r: Result) => r.scheduledTransfer.makes && !r.delayedTransfer.makes ? 1 : 0;
export type Option = { connection: Connection; best: Best; result: Result; last: boolean };
export const better = (a: Option, b: Option) =>
  RANK[b.best.kind] - RANK[a.best.kind] ||
  (b.best.rescued - b.best.newLosses) - (a.best.rescued - a.best.newLosses) || a.best.minutes - b.best.minutes ||
  changeBroken(b.result) - changeBroken(a.result) || +b.last - +a.last ||
  (a.result.leastHoldForTransfer ?? 9) - (b.result.leastHoldForTransfer ?? 9);

/** Try every connecting train. Changes that fail even on time are left out: the engine decides which. */
export function* search(feed: Feed, c: Omit<Case, "connection">): Generator<{ done: number; total: number; option?: Option }> {
  const all = connections(feed, c.date, c.earliest, c.late);
  for (const [i, connection] of all.entries()) {
    const result = solve(feed, { ...c, connection });
    yield { done: i + 1, total: all.length, option: result.scheduledTransfer.makes ? { connection, best: best(result), result, last: isLastTrain(feed, c.date, connection.to) } : undefined };
  }
}

export type Missed = { minutes: number; station: string; train: string; last: boolean };
/** Why a longer hold loses pairs: a change the held train makes one minute earlier and then misses, onto a train that serves a newly lost pair. */
export function missedByHold(feed: Feed, c: Case, r: Result): Missed[] {
  const first = r.holds.find(h => h.newLosses.length);
  if (!first) return [];
  const ends = new Set(first.newLosses.map(p => p.split(">")[1])), held = c.connection.to, out = new Map<string, Missed>();
  for (const next of connections(feed, c.date, c.earliest, held)) {
    if (next.to.trip === c.late.trip) continue;
    const beyond = feed.trips[next.to.trip].visits.filter(v => v[0] > next.to.seq).map(v => feed.platforms[v[1]]);
    if (!beyond.some(s => ends.has(s))) continue;
    // The engine works out this change too: same delay and hold, with the held train as the arriving one.
    const t = analyze(feed, { ...scenario(c), transfer: next, od: first.newLosses[0].split(">") as [string, string] });
    const makes = (m: number) => m ? t.holds.find(h => h.minutes === m)!.namedTransfer.makes : t.delayedTransfer.makes;
    if (makes(first.minutes - 1) && !makes(first.minutes)) out.set(next.to.trip, { minutes: first.minutes,
      station: stationAt(feed, next.to), train: lastStation(feed, next.to.trip), last: isLastTrain(feed, c.date, next.to) });
  }
  return [...out.values()].filter(m => m.last);
}

/** Stations with no journey to or from this one even when every train is on time. The engine is asked pair by pair. */
export function closedOnTime(feed: Feed, c: Case, station: string, dir: "from" | "to"): string[] {
  return Object.keys(feed.stations).filter(s => s !== station &&
    !analyze(feed, { ...scenario(c), holds: [1], od: dir === "from" ? [station, s] : [s, station] }).scheduledReachable);
}

export type State = "lost" | "back" | "new";
export type Group = { station: string; dir: "from" | "to"; others: { station: string; state: State }[]; cut: number };
export function at(r: Result, minutes: number) {
  const h = r.holds.find(x => x.minutes === minutes);
  const back = new Set(h?.rescued ?? []);
  const still = r.lost.filter(p => !back.has(p)), fresh = h?.newLosses ?? [];
  return { still, back: [...back], fresh, cut: still.length + fresh.length };
}
/** Group ordered pairs by whichever end makes fewer groups. */
export function groups(r: Result, minutes: number): Group[] {
  const { still, back, fresh } = at(r, minutes);
  const pairs: [string, State][] = [...still.map(p => [p, "lost"] as [string, State]), ...back.map(p => [p, "back"] as [string, State]), ...fresh.map(p => [p, "new"] as [string, State])];
  const ends = (i: 0 | 1) => new Set(pairs.map(([p]) => p.split(">")[i])).size;
  const i = ends(0) <= ends(1) ? 0 : 1, map = new Map<string, Group>();
  for (const [p, state] of pairs) {
    const e = p.split(">"), g = map.get(e[i]) ?? { station: e[i], dir: i ? "to" : "from", others: [], cut: 0 };
    g.others.push({ station: e[1 - i], state }); if (state !== "back") g.cut++;
    map.set(e[i], g);
  }
  const wasLost = (g: Group) => g.others.filter(o => o.state !== "new").length;
  return [...map.values()].sort((a, b) => wasLost(b) - wasLost(a) || b.cut - a.cut || a.station.localeCompare(b.station));
}

/** The longest wait that is tried. BART gives no figure, so the answer is shown for each of them. */
export const LONGEST_WAIT = 10;
export type WaitRow = { from: number; to: number; dark: number[]; best: Best };
/** The same case at every wait at MacArthur. Neighbouring waits with the same result share a row. */
export function everyWait(feed: Feed, c: Case): WaitRow[] {
  const rows: WaitRow[] = [];
  for (let wait = 0; wait <= LONGEST_WAIT; wait++) {
    const r = solve(feed, { ...c, wait }), row = { from: wait, to: wait, dark: [0, 1, 2, 3, 4, 5].map(m => at(r, m).cut), best: best(r) }, last = rows.at(-1);
    if (last && JSON.stringify([last.dark, last.best]) === JSON.stringify([row.dark, row.best])) last.to = wait; else rows.push(row);
  }
  return rows;
}

export const mins = (n: number) => `${n} minute${n === 1 ? "" : "s"}`;
const pairs = (n: number) => `${n} station pair${n === 1 ? "" : "s"}`;
export function trainName(feed: Feed, c: Case) {
  return `the ${isLastTrain(feed, c.date, c.connection.to) ? "last " : ""}${name(feed, lastStation(feed, c.connection.to.trip))} train`;
}
export function headline(feed: Feed, c: Case, r: Result): string {
  const b = best(r), last = isLastTrain(feed, c.date, c.connection.to);
  const train = last ? "the last train" : trainName(feed, c);
  if (b.kind === "unneeded") return "Nobody needs to hold a train.";
  if (b.kind === "none") return "No hold brings these journeys back.";
  if (b.kind === "all") {
    const one = [0, 1].some(i => new Set(r.lost.map(p => p.split(">")[i])).size === 1), n = r.lost.length;
    return `Hold ${train} ${mins(b.minutes)}. ${n === 1 ? "The lost journey comes" : `${n} ${one ? "stations" : "station pairs"} come`} back.`;
  }
  return `Hold ${train} ${mins(b.minutes)} to save ${b.rescued} of ${r.lost.length}${b.kind === "trade" ? `, at a cost of ${b.newLosses}` : ""}.`;
}
/** One sentence for the hold on screen. */
export function outcome(feed: Feed, r: Result, minutes: number): string {
  const { still, back, fresh } = at(r, minutes), n = r.lost.length;
  const where = (list: string[], none: string) => {
    const from = new Set(list.map(p => p.split(">")[0])), to = new Set(list.map(p => p.split(">")[1]));
    if (from.size === 1) return `${list.length} station${list.length === 1 ? "" : "s"} cannot be reached from ${name(feed, [...from][0])}`;
    if (to.size === 1) return `${name(feed, [...to][0])} cannot be reached from ${list.length} stations`;
    return `${pairs(list.length)} ${none}`;
  };
  const lead = minutes ? `Held ${mins(minutes)}: ` : "With no hold, ";
  if (!n && !fresh.length) return `${lead}no station pair loses its last journey.`;
  if (!minutes) return `${lead}${where(still, "lose their last journey")}.`;
  let s = !n ? "" : !still.length ? `all ${n} are back` : back.length ? `${back.length} of ${n} are back, but ${where(still, "stay lost")}` : `none of the ${n} come back`;
  if (fresh.length) s += `${s ? ". " : ""}${s ? pairs(fresh.length)[0].toUpperCase() + pairs(fresh.length).slice(1) : pairs(fresh.length)} that still worked ${fresh.length === 1 ? "is" : "are"} newly lost`;
  else if (n && back.length) s += still.length ? "" : ", and no new pair is lost";
  return lead + s + ".";
}
