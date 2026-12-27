import type { Feed } from "./engine.ts";
import { fileFor, netById } from "./nets.ts";
import { type Request, run } from "./protocol.ts";

const files = new Map<string, Promise<Feed>>();
function load(url: string): Promise<Feed> {
  let p = files.get(url);
  if (!p) {
    p = fetch(url).then(r => { if (!r.ok) throw Error(`The timetable did not load (${r.status})`); return r.json() as Promise<Feed>; });
    p.catch(() => files.delete(url)); // a failed load can be tried again
    files.set(url, p);
  }
  return p;
}
let latest = 0;
self.onmessage = (e: MessageEvent<Request>) => {
  const { id, job, net } = e.data;
  latest = id;
  if (job.kind !== "ride" && job.kind !== "by") void run(e.data, {
    feed: () => load(fileFor(netById(net), job.case.date)),
    reply: r => self.postMessage(r), latest: () => latest, now: () => performance.now(),
    pause: () => new Promise(done => setTimeout(done)),
  });
};
