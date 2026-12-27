// The rider's side has a worker file of its own, fetched only when it is needed.
import type { Feed } from "./engine.ts";
import type { Reply, Request } from "./protocol.ts";
import { arrive, dayFile } from "./arrive.ts";
import { fileFor, netById } from "./nets.ts";
import { type BusFeed, busHome, type Night } from "./bus.ts";
import { type Ask, FIRST, type Leg, margins, more, ride, type Ride, strand } from "./rider.ts";
import { seconds } from "./timetable.ts";

let latest = 0;
const feeds = new Map<string, Promise<unknown>>();
function load<T = Feed>(file: string): Promise<T> {
  const known = feeds.get(file);
  if (known) return known as Promise<T>;
  const feed = fetch(file).then(r => { if (!r.ok) throw Error(`The timetable did not load (${r.status})`); return r.json() as Promise<T>; })
    .catch(e => { feeds.delete(file); throw e; }); // a failed load can be tried again
  feeds.set(file, feed);
  return feed;
}
function buses(b: BusFeed | undefined, f: Feed, ask: Ask, r: Ride | undefined, now?: number) {
  const night = (starts: { station: string; at: number; trains: Leg[] }[]): Night => {
    if (!b) return { covered: false, failed: true };
    const bus = busHome(b, ask.date, starts, ask.to);
    return { covered: bus !== undefined, ...(bus ? { bus, trains: starts.find(s => s.station === bus.start.station)!.trains } : {}) };
  };
  return { ...(r && !r.home ? { miss: night(strand(f, r)) } : {}), ...(now === undefined ? {} : { here: night([{ station: ask.from, at: now, trains: [] }]) }) };
}
self.onmessage = async (e: MessageEvent<Request>) => {
  const { id, job } = e.data, reply = (r: Reply) => self.postMessage(r);
  latest = id;
  if (job.kind !== "ride" && job.kind !== "by") return;
  try {
    const net = netById(e.data.net);
    if (job.kind === "by") { // the whole day's trains are fetched only for this question
      const f = await load(dayFile(net.id, job.ask.date) ?? ""), by = arrive(f, job.ask);
      return reply({ id, by });
    }
    const f = await load(fileFor(net, job.ask.date));
    if (latest !== id) return;
    const r = ride(f, job.ask);
    reply({ id, ride: r ?? null });
    await new Promise(done => setTimeout(done)); // a newer question goes first
    if (r && latest === id) reply({ id, ride: { ...r, margins: margins(f, r), more: more(f, r) } });
    // The bus timetable is fetched last, and only when no train gets the rider home.
    const gone = job.after !== undefined && !!r && job.after >= r.trains.at(-1)!.departs;
    if (latest !== id || r?.home && !gone) return;
    const b = await load<BusFeed>(net.bus.file).catch(() => undefined);
    if (latest === id) reply({ id, bus: buses(b, f, job.ask, r, gone || !r ? Math.max(seconds(FIRST), job.after ?? 0) : undefined) });
  } catch (x) { if (latest === id) reply({ id, error: x instanceof Error ? x.message : String(x) }); }
};
