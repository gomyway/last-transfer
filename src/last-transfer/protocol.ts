// The worker's jobs, kept apart from the worker itself so tests can run them.
import type { Feed } from "./engine.ts";
import { type Option, type Result, best, better, type Missed, missedByHold, closedOnTime, search, solve } from "./answer.ts";
import { type Case, type Connection, anyChange } from "./timetable.ts";
import { type Ask, type Ride, more, ride } from "./rider.ts";

export type Job =
  | { kind: "solve"; case: Case; options?: boolean }
  | { kind: "find"; case: Omit<Case, "connection"> }
  | { kind: "verify"; case: Case }
  | { kind: "closed"; case: Case; station: string; dir: "from" | "to" }
  | { kind: "ride"; ask: Ask };
export type Answer = { case: Case; result: Result; ms: number; options?: { connection: Connection; minutes: number; rescued: number; newLosses: number; kind: string }[]; noConnection?: boolean; missed?: Missed[] };
export type Request = { id: number; job: Job };
export type Reply = { id: number } & (
  { ride: Ride | null } | { closed: string[] } | { progress: [number, number] } | { answer: Answer } | { verified: { same: boolean; trips: number; ms: number } } | { error: string });

const listed = (o: Option) => ({ connection: o.connection, ...o.best });

type Env = { feed: () => Promise<Feed>; full: () => Promise<Feed>; reply: (r: Reply) => void; latest: () => number; pause: () => Promise<void>; now: () => number };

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
    if (job.kind === "solve") {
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
    if (job.kind === "ride") {
      const r = ride(feed, job.ask);
      env.reply({ id, ride: r ?? null });
      if (!r) return;
      await env.pause();
      if (env.latest() === id) env.reply({ id, ride: { ...r, more: more(feed, r) } });
      return;
    }
    if (job.kind === "closed") return env.reply({ id, closed: closedOnTime(feed, job.case, job.station, job.dir) });
    if (job.kind === "verify") {
      const full = await env.full(), t1 = env.now();
      const same = JSON.stringify(solve(full, job.case)) === JSON.stringify(solve(feed, job.case));
      if (env.latest() !== id) return;
      return env.reply({ id, verified: { same, trips: Object.keys(full.trips).length, ms: env.now() - t1 } });
    }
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
