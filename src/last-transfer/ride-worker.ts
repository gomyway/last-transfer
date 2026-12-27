// The rider's side has a worker file of its own, fetched only when it is needed.
import type { Feed } from "./engine.ts";
import type { Reply, Request } from "./protocol.ts";
import { arrive, dayFile } from "./arrive.ts";
import { fileFor, netById } from "./nets.ts";
import { margins, more, ride } from "./rider.ts";

let latest = 0;
const feeds = new Map<string, Promise<Feed>>();
function load(file: string): Promise<Feed> {
  const known = feeds.get(file);
  if (known) return known;
  const feed = fetch(file).then(r => { if (!r.ok) throw Error(`The timetable did not load (${r.status})`); return r.json() as Promise<Feed>; })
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
      const f = await load(dayFile(net.id, job.ask.date) ?? ""), by = arrive(f, job.ask);
      return reply({ id, by });
    }
    const f = await load(fileFor(net, job.ask.date));
    if (latest !== id) return;
    const r = ride(f, job.ask);
    reply({ id, ride: r ?? null });
    await new Promise(done => setTimeout(done)); // a newer question goes first
    if (r && latest === id) reply({ id, ride: { ...r, margins: margins(f, r), more: more(f, r) } });
  } catch (x) { if (latest === id) reply({ id, error: x instanceof Error ? x.message : String(x) }); }
};
