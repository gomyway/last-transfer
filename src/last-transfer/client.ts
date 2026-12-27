import type { Job, Reply, Request } from "./protocol.ts";

type Port = { postMessage: (r: Request) => void; onmessage: ((e: MessageEvent<Reply>) => void) | null };
/** Numbers each request and passes on only replies to the newest one, so a slow old answer never shows. */
export function client(port: Port, on: (r: Reply) => void, net?: string) {
  let id = 0;
  port.onmessage = e => { if (e.data.id === id) on(e.data); };
  return (job: Job) => port.postMessage({ id: ++id, job, net });
}
