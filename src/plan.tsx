import { useState } from "preact/hooks";
import type { Feed } from "./last-transfer/engine.ts";
import { nightIn } from "./last-transfer/live.ts";
import type { Net } from "./last-transfer/nets.ts";
import { type Margin, type Ride, safest } from "./last-transfer/rider.ts";
import type { Buses } from "./last-transfer/protocol.ts";
import { calendar } from "./last-transfer/calendar.ts";
import { clockTime, name } from "./last-transfer/timetable.ts";

/** Before the night goes wrong: the train to be on, chosen by how late each of the last trains may run and still bring the rider home. */
export function Plan({ net, feed, r, rows, bus, ui }: { net: Net; feed: Feed; r?: Ride; rows?: Margin[]; bus?: Buses; /** Arrives with the first bus. */ ui?: typeof import("./bus.tsx") }) {
  const [saved, setSaved] = useState("");
  if (!r || !rows) return <div class="safehome"><h3>Trying each late train…</h3></div>;
  const now = nightIn(net, new Date()), left = r.ask.date === now.date ? rows.filter(m => m.train.departs > now.at) : rows, best = safest(left);
  if (!best) return r.ask.date === now.date && rows.length ? <div class="safehome"><div><h3>The last train that gets you there, the {clockTime(rows.at(-1)!.train.departs)}, has left by the timetable</h3>{ui && bus?.here ? <ui.BusWay net={net} feed={feed} night={bus.here} to={r.ask.to} date={r.ask.date} /> : <p>Looking for a bus…</p>}</div></div> : null;
  const missed = !r.home && r.broken ? r.plan[r.broken.leg] : undefined;
  const last = left.at(-1)!, to = name(feed, r.ask.to), t = (m: Margin) => clockTime(m.train.departs), key = `${r.ask.date}${r.ask.from}${r.ask.to}${best.train.trip}`;
  // Two trains can leave in the same minute, so each row names its train by where it ends.
  const from = Math.max(0, Math.min(left.indexOf(best), left.length - 3)), shown = left.slice(from).slice(-5);
  const limit = (m: Margin) => m.safe === 15 ? "home, even 15 minutes late" : m.safe ? `home if at most ${m.safe} minute${m.safe > 1 ? "s" : ""} late` : "home only if it is on time";
  const save = () => {
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([calendar(r.ask.date, best, name(feed, r.ask.from), to, name(feed, best.train.to), limit(best), new Date(), net)], { type: "text/calendar" }));
    a.download = `train-home-${r.ask.date}.ics`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); setSaved(key);
  };
  return <div class="safehome">
    <div><h3>{best === last ? best.safe === 15 ? `You can wait for the last train, the ${t(best)}` : `Be on the ${t(best)} train.` : <>Be on the {t(best)} train, <span class="nb">not the {t(last)}</span></>}</h3>
      <p>{best.safe === 15 ? `It gets you to ${to} at ${clockTime(best.arr)}, or later the same night if it runs up to 15 minutes late.` : `It is the safest of the late trains, but it gets you to ${to} only if it is ${best.safe ? `at most ${best.safe} minute${best.safe > 1 ? "s" : ""} late` : "on time"}. An earlier evening train is safer.`}
        {best !== last && ` The last train, the ${t(last)}, ${last.safe ? `gets you there only if it is at most ${last.safe} minute${last.safe > 1 ? "s" : ""} late.` : "gets you there only if it is on time."}`}</p>
      {!r.home && <p class="busline">If you miss {missed ? `the ${name(feed, missed.ends)} train at ${name(feed, missed.from)}` : "it"}: {ui && bus?.miss ? ui.busShort(bus.miss) : "looking for a bus…"}</p>}
      <p class="go"><button type="button" class="primary" onClick={save}>Put the {t(best)} in my calendar</button> <span role="status">{saved === key ? "Calendar file saved. It reminds you 30 minutes before." : ""}</span></p></div>
    <ul>{shown.map(m => <li key={m.train.trip} class={m === best ? "best" : ""}><b>{t(m)}</b> to {name(feed, m.train.to)}
      <svg viewBox="0 0 300 20" class="ticks" aria-hidden="true">{Array.from({ length: 15 }, (_, i) => <circle cx={10 + i * 20} cy="10" r="4.5" class={i < m.safe ? "lit" : "out"} />)}</svg><span>{limit(m)}</span></li>)}</ul>
    <p class="count">One lamp for each minute this train is late; every other train on time. In {net.city}, the last train fails within 15 minutes of delay on {net.count.fails} of 100 journeys. For {net.count.saved} of 100 of those, a train after 11:30 p.m. does not, typically {net.count.earlier} minutes earlier. ({net.count.journeys} journeys, four January nights.)</p>
  </div>;
}
