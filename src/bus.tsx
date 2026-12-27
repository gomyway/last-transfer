import type { Feed } from "./last-transfer/engine.ts";
import type { Night } from "./last-transfer/bus.ts";
import { BUSES } from "./last-transfer/bus-nets.ts";
import { Cap, type Net } from "./last-transfer/nets.ts";
import { clockTime, longDate, name } from "./last-transfer/timetable.ts";

const stop = (s: string) => s.replace(/\.*$/, ".");
const walk = (n: number) => `${n} minute${n === 1 ? "" : "s"} on foot`;
/** From its Data Terms and Conditions, which ask that an application shows it. */
export const AC_TRANSIT: string = "Data is provided on an “as is” and “as available” basis. AC Transit makes no representations or warranties of any kind, express or implied. AC Transit disclaims all warranties, express or implied, including but not limited to implied warranties of merchantability and fitness for a particular purpose. AC Transit and its employees, officers, directors and agents will not be liable for damages of any kind arising from the use of Data including but not limited to direct, indirect, incidental, punitive and consequential damages. AC Transit does not warrant that Data will be error-free and assumes no responsibility for anyone’s use of the information.";
/** The end of the one line in the first answer. */
export const busShort = (n: Night) => n.bus ? `${n.bus.legs.length ? "bus" : "on foot"}, home about ${stop(clockTime(n.bus.arr))}` : n.failed ? "the bus times did not arrive." : n.covered ? "we found no bus in this timetable." : "we have no bus timetable for this night.";

/** The night bus that gets the rider home when no train does: every stop, walk and time. */
export function BusWay({ net, feed, night, to, date }: { net: Net; feed: Feed; night: Night; to: string; date: string }) {
  const at = BUSES[net.id], n = (s: string) => name(feed, s), train = net.agency.replace("the ", ""), b = night.bus;
  if (!b) return <div class="act busway"><h4>{night.failed ? "The bus timetable did not arrive" : night.covered ? "We found no bus in this timetable" : "No bus timetable for this night"}</h4>
    <p>{night.failed ? "Choose the journey again to try once more." : night.covered ? `None gets you to ${n(to)} by 5 a.m. ${at.without}`
      : date >= at.ends ? `${Cap(at.agency)}'s timetable here ends on ${longDate(at.ends)}.` : "The clocks change on this night, so we show no bus times."} <a href={at.live[1]}>{at.live[0]}</a></p></div>;
  return <div class="act busway"><h4>No {train} train, but {b.legs.length ? "a bus" : "a short walk"}: home about {clockTime(b.arr)}</h4>
    <ol>{night.trains?.map(l => <li key={l.trip}><b>{clockTime(l.dep)}</b> train to {n(l.ends)}. Get off at {n(l.to)} at {stop(clockTime(l.arr))}</li>)}
      {b.legs.map((l, i) => <li key={i}><b>{clockTime(l.dep)} bus {l.route}</b> to {l.sign}, from {l.from} ({walk(l.walk)}). Get off at {l.to} at {stop(clockTime(l.arr))}</li>)}
      <li>{walk(b.walk)} to {n(to)}: about {stop(clockTime(b.arr))}</li></ol>
    <p class="who">By the timetable; walks are estimates. {at.without} <a href={at.live[1]}>{at.live[0]}</a></p></div>;
}
