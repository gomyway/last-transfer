// The rider's side has a worker file of its own, fetched only when it is needed.
import type { Feed } from "./engine.ts";
import type { Reply, Request } from "./protocol.ts";
import { fileFor, netById } from "./nets.ts";
import { margins, more, ride } from "./rider.ts";

let latest = 0;
/** The code of the question "there by a time": fetched after the first answers, before it is asked. */
const byTime = () => import("./arrive.ts");
const feeds = new Map<string, Promise<unknown>>();
function load<T = Feed>(file: string): Promise<T> {
  const known = feeds.get(file);
  if (known) return known as Promise<T>;
  const feed = fetch(file).then(r => { if (!r.ok) throw Error(`The timetable did not load (${r.status})`); return r.json() as Promise<T>; })
    .catch(e => { feeds.delete(file); throw e; }); // a failed load can be tried again
  feeds.set(file, feed);
  return feed;
}
self.onmessage = async (e: MessageEvent<Request>) => {
  const { id, job } = e.data, reply = (r: Reply) => self.postMessage(r);
  latest = id;
  if (job.kind !== "ride" && job.kind !== "by") return;
  try {
    const net = netById(e.data.net);
    if (job.kind === "by") { // the whole day's trains are fetched only for this question
      const { arrive, dayFile } = await byTime();
      const f = await load(dayFile(net.id, job.ask.date) ?? ""), by = arrive(f, job.ask);
      return reply({ id, by });
    }
    const f = await load(fileFor(net, job.ask.date));
    if (latest !== id) return;
    const r = ride(f, job.ask);
    reply({ id, ride: r ?? null });
    await new Promise(done => setTimeout(done)); // a newer question goes first
    if (r && latest === id) reply({ id, ride: { ...r, margins: margins(f, r), more: more(f, r) } });
    byTime().catch(() => {});
    // The buses come last, code and timetable, and only when no train gets the rider home.
    const gone = job.after !== undefined && !!r && job.after >= r.trains.at(-1)!.departs;
    if (latest !== id || r?.home && !gone) return;
    const buses = await import("./strand.ts").then(m => m.buses(load, net.id, f, job.ask, r, gone || !r ? job.after ?? 0 : undefined), () => ({ miss: { covered: false, failed: true }, here: { covered: false, failed: true } }));
    if (latest === id) reply({ id, bus: buses });
  } catch (x) { if (latest === id) reply({ id, error: x instanceof Error ? x.message : String(x) }); }
};
