// The worker's jobs, kept apart from the worker itself so tests can run them.
import type { Feed } from "./engine.ts";
import { type Option, type Result, best, better, type Missed, missedByHold, closedOnTime, everyWait, search, solve, type WaitRow } from "./answer.ts";
import { type Case, type Connection, anyChange, connections, servicesOn } from "./timetable.ts";
import type { Ask, Ride } from "./rider.ts";
import type { Night } from "./bus.ts";
import type { AskBy, By } from "./arrive.ts";

export type Job =
  | { kind: "solve"; case: Case; options?: boolean; /** The case came from an address: see `meets`. */ link?: boolean }
  | { kind: "find"; case: Omit<Case, "connection"> }
  | { kind: "closed"; case: Case; station: string; dir: "from" | "to" }
  | { kind: "waits"; case: Case }
  | { kind: "ride"; ask: Ask; /** The time now, if the question is about tonight. */ after?: number }
  | { kind: "by"; ask: AskBy };
export type Answer = { case: Case; result: Result; ms: number; options?: { connection: Connection; minutes: number; rescued: number; newLosses: number; kind: string }[]; noConnection?: boolean; missed?: Missed[] };
/** `miss`: from where the late train leaves the rider. `here`: from the first station, when no train is left there. */
export type Buses = { miss?: Night; here?: Night };
export type Request = { id: number; job: Job; /** Which network's timetable. Left out: the first. */ net?: string };
export type Reply = { id: number } & (
  { ride: Ride | null } | { bus: Buses } | { by: By } | { closed: string[] } | { waits: WaitRow[] } | { progress: [number, number] } | { answer: Answer } | { error: string });

const listed = (o: Option) => ({ connection: o.connection, ...o.best });

/** The named change is one a rider could plan: to another line, leaving within 20 minutes, with time to walk. */
export function meets(feed: Feed, c: Case): boolean {
  const { from, to } = c.connection, v = feed.trips[from.trip]?.visits.find(x => x[0] === from.seq), w = feed.trips[to.trip]?.visits.find(x => x[0] === to.seq);
  const on = servicesOn(feed, c.date);
  if (!v || !w || ![from, to, c.late].every(e => on.has(feed.trips[e.trip]?.service))) return true; // the engine names what is wrong
  if (from.trip !== c.late.trip || !connections(feed, c.date, c.earliest, c.late).some(x => x.from.seq === from.seq && x.to.trip === to.trip && x.to.seq === to.seq)) return false;
  return solve(feed, { ...c, wait: 0 }).scheduledTransfer.makes;
}

type Env = { feed: () => Promise<Feed>; reply: (r: Reply) => void; latest: () => number; pause: () => Promise<void>; now: () => number };

/** Runs one request. It stops early, without an answer, when a newer request has arrived. */
export async function run({ id, job }: Request, env: Env): Promise<void> {
  try {
    const feed = await env.feed();
    if (env.latest() !== id) return;
    const t = env.now();
    const tryAll = async (c: Omit<Case, "connection">): Promise<Option[] | undefined> => {
      const found: Option[] = [];
      for (const step of search(feed, c)) {
        if (step.option) found.push(step.option);
        if (step.done % 4 === 0) { env.reply({ id, progress: [step.done, step.total] }); await env.pause(); if (env.latest() !== id) return; }
      }
      return found.sort(better);
    };
    // A link can name two trains that only share a station: the engine needs a named change even when none is left to hold.
    // Such a pair is not a change to show ("missed by 63 min"), so the connecting trains are tried afresh.
    if (job.kind === "solve" && !(job.link && !meets(feed, job.case))) {
      const result = solve(feed, job.case), ms = env.now() - t;
      const answer: Answer = { case: job.case, result, ms, missed: missedByHold(feed, job.case, result) };
      // "No hold helps" is said only after every connecting train has been tried.
      if (job.options || best(result).kind === "none") {
        const tried = await tryAll(job.case);
        if (!tried) return;
        answer.options = tried.map(listed);
      }
      return env.reply({ id, answer });
    }
    if (job.kind === "ride" || job.kind === "by") throw Error("Asked in the wrong worker"); // ride-worker.ts answers these
    if (job.kind === "closed") return env.reply({ id, closed: closedOnTime(feed, job.case, job.station, job.dir) });
    if (job.kind === "waits") return env.reply({ id, waits: everyWait(feed, job.case) });
    // Count what the delay alone loses first: most delays lose nothing and need no search.
    const plain: Case = { ...job.case, connection: anyChange(feed, job.case.date, job.case.late.trip) };
    const alone = solve(feed, plain);
    const found = alone.lost.length ? await tryAll(job.case) : [];
    if (!found) return;
    if (!found.length) return env.reply({ id, answer: { case: plain, result: alone, ms: env.now() - t, noConnection: true } });
    env.reply({ id, answer: { case: { ...job.case, connection: found[0].connection }, result: found[0].result, ms: env.now() - t,
      missed: missedByHold(feed, { ...job.case, connection: found[0].connection }, found[0].result),
      options: found.map(listed) } });
  } catch (e) {
    if (env.latest() === id) env.reply({ id, error: e instanceof Error ? e.message : String(e) });
  }
}
