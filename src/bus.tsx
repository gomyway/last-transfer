import type { Feed } from "./last-transfer/engine.ts";
import type { Night } from "./last-transfer/bus.ts";
import { Cap, type Net } from "./last-transfer/nets.ts";
import { clockTime, longDate, name } from "./last-transfer/timetable.ts";

const stop = (s: string) => s.replace(/\.*$/, ".");
const walk = (n: number) => `${n} minute${n === 1 ? "" : "s"} on foot`;
/** The end of the one line in the first answer. */
export const busShort = (n?: Night) => !n ? "looking for a bus…" : n.bus ? `${n.bus.legs.length ? "bus" : "on foot"}, home about ${stop(clockTime(n.bus.arr))}` : n.failed ? "the bus timetable did not arrive." : n.covered ? "we found no bus in this timetable." : "we have no bus timetable for this night.";

/** The night bus that gets the rider home when no train does: every stop, walk and time. */
export function BusWay({ net, feed, night, to, date }: { net: Net; feed: Feed; night?: Night; to: string; date: string }) {
  const n = (s: string) => name(feed, s), train = net.agency.replace("the ", ""), b = night?.bus;
  if (!night) return <div class="act busway"><h4>No {train} train. Looking for a bus…</h4></div>;
  if (!b) return <div class="act busway"><h4>{night.failed ? "The bus timetable did not arrive" : night.covered ? "We found no bus in this timetable" : "No bus timetable for this night"}</h4>
    <p>{night.failed ? "Choose the journey again to try once more." : night.covered ? `None gets you to ${n(to)} by 5 a.m. ${net.bus.without}`
      : date >= net.bus.ends ? `${Cap(net.bus.agency)}'s timetable here ends on ${longDate(net.bus.ends)}.` : "The clocks change on this night, so we show no bus times."} <a href={net.bus.live[1]}>{net.bus.live[0]}</a></p></div>;
  return <div class="act busway"><h4>No {train} train, but {b.legs.length ? "a bus" : "a short walk"}: home about {clockTime(b.arr)}</h4>
    <ol>{night.trains?.map(l => <li key={l.trip}><b>{clockTime(l.dep)}</b> train to {n(l.ends)}. Get off at {n(l.to)} at {stop(clockTime(l.arr))}</li>)}
      {b.legs.map((l, i) => <li key={i}><b>{clockTime(l.dep)} bus {l.route}</b> to {l.sign}, from {l.from} ({walk(l.walk)}). Get off at {l.to} at {stop(clockTime(l.arr))}</li>)}
      <li>{walk(b.walk)} to {n(to)}: about {stop(clockTime(b.arr))}</li></ol>
    <p class="who">By the timetable; walks are estimates. {net.bus.without} <a href={net.bus.live[1]}>{net.bus.live[0]}</a></p></div>;
}
