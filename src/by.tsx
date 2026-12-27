import { useState } from "preact/hooks";
import type { Feed } from "./last-transfer/engine.ts";
import type { By, Row } from "./last-transfer/arrive.ts";
import { calendar } from "./last-transfer/calendar.ts";
import type { Net } from "./last-transfer/nets.ts";
import { clockTime, longDate, name } from "./last-transfer/timetable.ts";

const or = (n: (number | string)[], w = "or") => n.length > 1 ? `${n.slice(0, -1).join(", ")} ${w} ${n.at(-1)}` : `${n[0]}`;
const most = (r: Row) => r.safe === 15 ? "even 15 minutes late" : r.safe ? `only if it is at most ${r.safe} minute${r.safe > 1 ? "s" : ""} late` : "only if it is on time";
const stop = (s: string) => s.replace(/\.*$/, ".");

/** "I must be there by …": the latest train that is still in time when it runs 5, 10 or 15 minutes late. */
export function ByPlan({ net, feed, by, same, failed, busy, retry, link }: { net: Net; feed: Feed; by?: By; same: boolean; failed: boolean; busy: boolean; retry: () => void; link: string }) {
  const [done, setDone] = useState("");
  if (same) return <div class="safehome" role="status"><h3>You are already there. Choose another station.</h3></div>;
  if (failed) return <div class="safehome" role="alert"><div><h3>That day's timetable did not arrive.</h3><p class="go"><button type="button" class="primary" onClick={retry}>Try again</button></p></div></div>;
  if (!by) return <div class="safehome" role="status"><h3>{busy ? "Trying each train of that day…" : ""}</h3></div>;
  const { rows, ask } = by, to = name(feed, ask.to), goal = clockTime(ask.by), t = (r: Row) => clockTime(r.train.departs), night = ask.by >= 86400 ? ` That is after midnight, at the end of ${longDate(ask.date)}.` : "";
  if (!rows.length) return <div class="safehome" role="status"><div><h3>No train {ask.after === undefined ? "" : "still to leave "}gets you there by {stop(goal)}</h3>
    <p>{by.first === undefined ? `The timetable has no later one that day either.` : `The first one after that gets you to ${to} at ${stop(clockTime(by.first))}`}{night}</p></div></div>;
  const plain = rows[0], best = rows.at(-1)!, safe = best.safe === 15, shown = rows.slice(-3).reverse(), missing = [5, 10, 15].filter(l => l > best.safe), key = link + best.train.trip;
  const flash = (s: string) => { setDone(s + key); setTimeout(() => setDone(x => x === s + key ? "" : x), 5000); };
  const save = () => {
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([calendar(ask.date, best, name(feed, ask.from), to, name(feed, best.train.to), `there by ${goal.replace(/\.$/, "")}, ${most(best)}`, new Date(), net, false)], { type: "text/calendar" }));
    a.download = `train-${ask.date}.ics`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); flash("calendar");
  };
  return <div class="safehome" aria-live="polite">
    <div><h3>{!safe ? `No train is safe if it runs ${or(missing)} minutes late.` : best === plain ? `Be on the ${t(best)} train.` : <>Be on the {t(best)} train, <span class="nb">not the {t(plain)}</span></>}</h3>
      <p>{safe ? `It gets you to ${to} at ${clockTime(best.arr)}, and by ${clockTime(best.latest)} at the latest if it runs up to 15 minutes late.` : `The safest is the ${t(best)}. It gets you to ${to} at ${clockTime(best.arr)}, and is in time ${stop(most(best))}`}
        {best.changes.length > 0 && ` Change at ${or(best.changes.map(s => name(feed, s)), "and")}.`}{best !== plain && ` The ${t(plain)} is the latest by the timetable, but it is in time ${stop(most(plain))}`}{night}</p>
      <p class="go"><button type="button" class="primary" onClick={save}>Put the {t(best)} in my calendar</button> <button type="button" class="link" onClick={() => { history.replaceState(null, "", link); void navigator.clipboard?.writeText(location.href).then(() => flash("link"), () => {}); }}>{done === "link" + key ? "Link copied" : "Copy a link"}</button>
        <span role="status">{done === "calendar" + key ? "Calendar file saved. It reminds you 30 minutes before." : ""}</span></p></div>
    <ul>{shown.map(r => { const l = r.levels.filter(x => x); return <li key={r.train.trip} class={r === best ? "best" : ""}><b>{t(r)}</b> to {name(feed, r.train.to)}
      <svg viewBox="0 0 300 20" class="ticks" aria-hidden="true">{Array.from({ length: 15 }, (_, i) => <circle cx={10 + i * 20} cy="10" r="4.5" class={i < r.safe ? "lit" : "out"} />)}</svg>
      <span>{l.length ? `the latest that can run ${or(l)} minutes late` : `in time ${most(r)}`}</span></li>; })}</ul>
    <p class="count">One lamp for each minute this train is late (a simulated delay); every other train on time. In {net.city}, the latest train by the timetable gets you there too late in {net.day.fails} of 100 journeys if it runs 5 minutes late. (Every pair of stations, a Monday and a Saturday, 7 a.m. to 8 p.m.)</p>
  </div>;
}
