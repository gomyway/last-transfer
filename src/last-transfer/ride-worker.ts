// The rider's side has a worker file of its own, fetched only when it is needed.
import type { Feed } from "./engine.ts";
import type { Reply, Request } from "./protocol.ts";
import { more, ride } from "./rider.ts";

let feed: Promise<Feed> | undefined, latest = 0;
const load = () => feed ??= fetch("/data/bart-v72-evening.json").then(r => { if (!r.ok) throw Error(`The timetable did not load (${r.status})`); return r.json() as Promise<Feed>; })
  .catch(e => { feed = undefined; throw e; }); // a failed load can be tried again
self.onmessage = async (e: MessageEvent<Request>) => {
  const { id, job } = e.data, reply = (r: Reply) => self.postMessage(r);
  latest = id;
  try {
    const f = await load();
    if (latest !== id || job.kind !== "ride") return;
    const r = ride(f, job.ask);
    reply({ id, ride: r ?? null });
    await new Promise(done => setTimeout(done)); // a newer question goes first
    if (r && latest === id) reply({ id, ride: { ...r, more: more(f, r) } });
  } catch (x) { if (latest === id) reply({ id, error: x instanceof Error ? x.message : String(x) }); }
};
