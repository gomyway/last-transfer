import "./rider.css";
import { useEffect, useRef, useState } from "preact/hooks";
import type { ComponentType } from "preact";
import type { Feed } from "./last-transfer/engine.ts";
import { client } from "./last-transfer/client.ts";
import type { Job } from "./last-transfer/protocol.ts";
import { MAIN_FROM, NEAREST, NOW_FROM, onBoard, pacific } from "./last-transfer/live.ts";
import { Plan } from "./plan.tsx";
import { Tonight } from "./tonight.tsx";
import { type Ask, FIRST, type Leg, type Margin, type Ride } from "./last-transfer/rider.ts";
import { type Case, clockTime, dateRange, longDate, name, real, seconds } from "./last-transfer/timetable.ts";

const START: Ask = { date: "2027-01-23", from: "OAKL", to: "DBRK", trip: "2049692", minutes: 7 };
/** A delay that is not simulated: read from BART's live board, or set by a rider for tonight. */
type Actual = { date: string; minutes: number; trip?: string };
export function rideFromHash(): Ask | undefined {
  const m = /^#ride\/(\d{4}-\d\d-\d\d)\/(\w{4})\/(\w{4})\/(\d+)\/(\d{1,2})(?:\/live)?$/.exec(location.hash);
  if (m && real(m[1]) && +m[5] >= 1 && +m[5] <= 15) return { date: m[1], from: m[2], to: m[3], trip: m[4], minutes: +m[5] };
}
const day = (d: string) => longDate(d).replace(/^\w+ /, "");
/** The plan depends on the journey, the night and the wait, not on the train or its delay, so it stays while those change. */
const planKey = (r: Ride) => [r.ask.date, r.ask.from, r.ask.to, r.ask.wait ?? 0].join("/");
const min = (n: number) => `${n} minute${n === 1 ? "" : "s"}`;
/** Ends a sentence that may already end in "a.m." */
const end = (s: string) => s.replace(/\.*$/, ".");
const over = (s: number) => Math.max(1, Math.ceil(s / 60));

/** Can I still get home? The visitor's own journey, worked out in a worker of its own so it never slows the first answer. */
export function Rider({ feed, wait, onWait, Pick, onDesk }: { feed?: Feed; wait: number; onWait: (w: number) => void; Pick: ComponentType<{ id: string; wait: number; onWait: (w: number) => void }>; onDesk: (c: Case, actual: boolean) => void }) {
  const [ask, setAsk] = useState<Ask>(() => rideFromHash() ?? START);
  const [ride, setRide] = useState<Ride | null>(), [busy, setBusy] = useState(true), [failed, setFailed] = useState(false);
  const [stray, setStray] = useState(() => location.hash.startsWith("#ride") && !rideFromHash());
  const [minutes, setMinutes] = useState(ask.minutes), [live, setLive] = useState(false);
  // The airport of the example gives way to a station on BART's live board. An airport the visitor chose does not.
  const [chosen, setChosen] = useState(() => !!rideFromHash()), [moved, setMoved] = useState(false);
  const [actual, setActual] = useState<Actual | undefined>(() => rideFromHash() && location.hash.endsWith("/live") ? rideFromHash() : undefined);
  const simulated = !(actual && actual.date === ask.date && actual.minutes === minutes && (!actual.trip || actual.trip === ask.trip));
  const own = (n: number) => { setMinutes(n); if (ask.date === pacific(new Date()).date && !(actual?.trip === ask.trip && actual?.minutes === n)) setActual({ date: ask.date, minutes: n }); };
  const rows = useRef<{ key: string; rows: Margin[] }>(undefined);
  const box = useRef<HTMLElement>(null), send = useRef<(j: Job) => void>(undefined), latest = useRef(ask), r0 = useRef(false), waiting = useRef(wait);
  const go = (a: Ask) => { latest.current = a; setAsk(a); setMinutes(a.minutes); if (r0.current) setStray(false); r0.current = true; if (a.from === a.to) { setBusy(false); return; } setBusy(true); setFailed(false); send.current?.({ kind: "ride", ask: { ...a, wait: waiting.current } }); };
  useEffect(() => {
    if (!feed) return;
    const { max } = dateRange(feed), min = NOW_FROM, a = latest.current;
    // A link made for another timetable falls back to the example.
    if (!feed.stations[a.from] || !feed.stations[a.to] || !(a.date >= min && a.date <= max)) { setStray(true); latest.current = START; setAsk(START); setMinutes(START.minutes); }
    let w: Worker | undefined;
    const start = () => {
      if (w) return;
      w = new Worker(new URL("./last-transfer/ride-worker.ts", import.meta.url), { type: "module" });
      w.onerror = () => { setBusy(false); setFailed(true); };
      send.current = client(w, r => {
        if ("ride" in r) { if (r.ride?.margins) rows.current = { key: planKey(r.ride), rows: r.ride.margins }; setRide(r.ride); setBusy(false); if (r.ride) { latest.current = r.ride.ask; setAsk(r.ride.ask); } }
        else if ("error" in r) { setBusy(false); setFailed(true); }
      });
      go(latest.current);
    };
    const seen = new IntersectionObserver(e => e.some(x => x.isIntersecting) && start(), { rootMargin: "300px" });
    seen.observe(box.current!);
    if (location.hash.startsWith("#ride")) box.current!.scrollIntoView({ block: "start" });
    return () => { seen.disconnect(); w?.terminate(); };
  }, [feed]);
  useEffect(() => { if (waiting.current !== wait) { waiting.current = wait; if (send.current) go(latest.current); } }, [wait]);
  if (!feed) return null;
  const stations = Object.keys(feed.stations).sort((a, b) => name(feed, a).localeCompare(name(feed, b))), range = { min: NOW_FROM, max: dateRange(feed).max };
  const same = ask.from === ask.to, r = same || failed ? undefined : ride, n = (s: string) => name(feed, s);
  const pick = (id: "from" | "to") => <select value={ask[id]} onChange={e => { if (id === "from") { setChosen(true); setMoved(false); } go({ ...ask, [id]: e.currentTarget.value }); }}>{stations.map(s => <option key={s} value={s}>{n(s)}</option>)}</select>;
  const near = !onBoard(ask.from) && ask.to !== NEAREST;
  const start = (from: string) => { const { date } = pacific(new Date()); setLive(true); setMoved(from !== ask.from); go({ ...ask, from, date: date < range.min ? range.min : date > range.max ? range.max : date, trip: undefined }); };
  return <section class="ride" ref={box} aria-labelledby="ride-title">
    <h2 id="ride-title" tabIndex={-1}>Can I still get home?</h2>
    <p class="intro">Put in your own journey, tonight or on any night from {day(range.min)} to {day(range.max)}. See which late train to be on, and what to do if it runs late.</p>
    {stray && <p class="stray" role="status">That link does not match this timetable. Here is an example instead.</p>}
    <form class="journey" onSubmit={e => e.preventDefault()}>
      <label>I get on at {pick("from")}</label>
      <label>I am going to {pick("to")}</label>
      <label>Night of <input type="date" value={ask.date} min={range.min} max={range.max} required
        onChange={e => { const d = e.currentTarget; if (d.validity.valid && d.value) go({ ...ask, date: d.value }); }} /></label>
      {!same && r !== null && !failed && <Plan feed={feed} r={r} rows={r && rows.current?.key === planKey(r) ? rows.current.rows : undefined} />}
      <h3 class="already">Is your train already late?</h3>
      <Tonight until={range.max} on={live && ask.date === pacific(new Date()).date} from={ask.from} fromName={n(ask.from)} toName={n(ask.to)} endName={n} r={same || busy && r?.ask.from !== ask.from ? undefined : ride}
        instead={near && (live || !chosen) ? n(NEAREST) : undefined} moved={moved} onInstead={() => start(NEAREST)} onBack={() => { setLive(false); setMoved(false); setChosen(false); go(START); }}
        onStart={() => start(near && !chosen ? NEAREST : ask.from)} simulated={simulated} onTrain={(trip, minutes, onTheBoard) => { setActual(onTheBoard ? { date: ask.date, trip, minutes } : undefined); go({ ...ask, trip, minutes }); }} />
      <label>My train <select disabled={!r} value={r ? r.ask.trip : ""} onChange={e => go({ ...ask, trip: e.currentTarget.value })}>
        {r ? r.trains.map((t, i) => <option key={t.trip} value={t.trip}>{clockTime(t.departs)} to {n(t.to)}{i === r.trains.length - 1 ? " (last)" : ""}</option>) : <option value="">No train to choose</option>}</select></label>
      <div class="howlate"><label for="late">It is {min(minutes)} late{simulated ? " (simulated delay)" : ""}</label>
        <input id="late" type="range" min={1} max={15} value={minutes} onInput={e => own(+e.currentTarget.value)} onChange={e => go({ ...ask, minutes: +e.currentTarget.value })} />
        {r && <Ticks ok={r.more?.ok} now={minutes} />}</div>
      <details class="ridewait fold"><summary>{wait ? `Last trains wait up to ${min(wait)}` : "No wait"} at MacArthur. Change this</summary>
        <label for="ridewait">Last trains wait for each other at MacArthur <Pick id="ridewait" wait={wait} onWait={onWait} /></label></details>
    </form>
    <div class={busy ? "reply busy" : "reply"} aria-busy={busy} aria-live="polite">
      {same ? <h3>You are already there. Choose another station.</h3>
        : failed ? <><h3>This journey could not be worked out.</h3><p><button class="primary" onClick={() => go({ ...ask })}>Try again</button></p></>
        : r === null ? <><h3>No train gets you there that late.</h3><p>After {clockTime(seconds(FIRST))} on {longDate(ask.date)} the timetable has no way from {n(ask.from)} to {n(ask.to)}, even with every train on time. Look for an earlier one in <a href="https://www.bart.gov/planner">BART's trip planner</a>.</p></>
        : r ? <Reply key={`${r.ask.from}${r.ask.to}${r.ask.trip}${r.ask.date}`} feed={feed} r={r} simulated={simulated} onDesk={onDesk} onTrain={trip => go({ ...ask, trip })} /> : <h3>Looking for your way home…</h3>}
    </div>
    <p class="who">In BART's autumn 2024 survey, 2,113 of 4,687 riders said they have no car or motorcycle (<a href="https://www.bart.gov/sites/default/files/2025-05/CS2024_Report_050225.pdf">report, PDF</a>). That is riders at all hours. We found no public count for the last trains.</p>
  </section>;
}

/** One lamp for each delay: lit while the rider still gets there. */
function Ticks({ ok, now }: { ok?: boolean[]; now: number }) {
  const bad = ok?.indexOf(false) ?? -1, says = !ok ? "Checking every delay…" : bad < 0 ? "You get there with any delay up to 15 minutes."
    : ok.slice(bad).some(x => x) ? `You get there in ${ok.filter(x => x).length} of the 15 cases.` : bad ? `You get there if it is up to ${min(bad)} late. From ${bad + 1}, you do not.` : "You do not get there if it is late at all.";
  return <><svg class="ticks" viewBox="0 0 300 20" aria-hidden="true">{Array.from({ length: 15 }, (_, i) => <circle cx={10 + i * 20} cy="10" r={i + 1 === now ? 7.5 : 4.5} class={!ok ? "" : ok[i] ? "lit" : "out"} />)}</svg><span class="limit">{says}</span></>;
}

function Reply({ feed, r, simulated, onDesk, onTrain }: { feed: Feed; r: Ride; simulated: boolean; onDesk: (c: Case, actual: boolean) => void; onTrain: (trip: string) => void }) {
  const n = (s: string) => name(feed, s), { broken, plan, now, more, ask } = r, due = plan.at(-1)!.arr, hold = more?.hold;
  const missed = broken && plan[broken.leg], later = r.home && now ? Math.round((now.at(-1)!.arr - due) / 60) : 0, dest = n(ask.to);
  const train = (l: Leg) => `the ${l.last ? "last " : ""}${n(l.ends)} train`;
  const title = r.home ? later > 0 ? `Yes, ${min(later)} later than planned.` : later < 0 ? "Yes, and no later than planned." : "Yes, and at the time you planned."
    : missed ? `No. You miss ${train(missed)} by ${min(over(broken.short))}.` : "No. This delay loses your last way there.";
  const mine = `I am on the ${clockTime(plan[0].dep)} train from ${n(ask.from)}, ${min(ask.minutes)} late.`;
  const please = hold && `${mine} I am going to ${dest}. Could the ${hold.last ? "last " : ""}${n(hold.train)} train wait ${min(hold.minutes)} at ${n(hold.station)}, until ${clockTime(hold.until)}? After that, no train gets me there tonight.`;
  const fetchMe = r.home ? `${mine} I should be at ${dest} at ${clockTime(now!.at(-1)!.arr)}${later > 0 ? `, not ${clockTime(due)}` : ""}.`.replace("m..", "m.")
    : `${mine} No train gets me to ${dest} after that. ${r.reach ? `I can get as far as ${n(r.reach.station)}, at ${clockTime(r.reach.arr)}.` : `I am at ${n(ask.from)}.`} Can you meet me there?`.replace("m..", "m.");
  return <>
    <div class="way"><h3>{title}</h3>
      {!r.home && broken?.station === "MCAR" && missed!.last && <p>That is with {ask.wait ? `a wait of up to ${min(ask.wait)}` : "no wait"} at MacArthur. BART says its last trains meet there, but we found no figure for how long they wait. Yours may still be there: go and look.</p>}
      {r.home && broken && <p>Your change at {n(broken.station)} fails, but another train still gets you there.</p>}
      <Line feed={feed} r={r} />
      {r.lost.length > 0 && <details><summary>{r.lost.length} station{r.lost.length === 1 ? "" : "s"} this delay puts out of reach from {n(ask.from)}</summary><p>{r.lost.map(n).sort().join(", ")}</p></details>}</div>
    <div class="cando"><h3>What you can do</h3>
      {simulated && <p>These messages use the simulated delay of {min(ask.minutes)}.</p>}
      {!r.home && (!more ? <p role="status">Trying every train that could wait for you…</p> : hold ? <div class="act"><h4>Ask for a {hold.minutes}-minute hold</h4>
        <p>Show this to the station agent or the train operator. It {hold.newLosses ? <>brings you home, but it puts <strong>{hold.newLosses} other station pair{hold.newLosses === 1 ? "" : "s"}</strong> out of reach, so they may say no.</> : <>brings you home and puts no other station pair out of reach.</>} The decision is BART's.</p>
        <Say text={please!} />
        {ask.date >= MAIN_FROM && <button class="link" onClick={() => onDesk({ date: ask.date, earliest: r.earliest, late: { trip: ask.trip, seq: r.trains.find(t => t.trip === ask.trip)!.seq, minutes: ask.minutes }, connection: hold.connection, ...(ask.wait ? { wait: ask.wait } : {}) }, !simulated)}>See what this hold does to everyone else</button>}</div>
        : <div class="act"><h4>A hold would not help</h4><p>We tried every train you could change to. Holding any one of them for 1 to 5 minutes does not get you there.</p></div>)}
      <div class="act"><h4>{r.home ? "Tell someone when you will arrive" : r.reach ? `Get as far as ${n(r.reach.station)}, and be met there` : "Ask to be met"}</h4>
        <Say text={fetchMe} /></div>
      {r.before && !r.home && <div class="act"><h4>Not left yet? Take the {clockTime(r.before.train.departs)}</h4><p>On time, that train gets you to {dest} at {end(clockTime(r.before.arr))} <button class="link" onClick={() => onTrain(r.before!.train.trip)}>Check it with the same delay</button></p></div>}
      <p class="links">{!r.home && <><a href="https://www.bart.gov/guide/latenight">BART on late-night travel</a>. </>}<a href="https://www.bart.gov/schedules/eta">Live departures from BART</a>: apart from the delay you choose or take from the live board, this page uses the timetable. <LinkTo ask={r.ask} simulated={simulated} /></p>
    </div>
  </>;
}

function Say({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return <blockquote><p>{text}</p><button onClick={() => navigator.clipboard?.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 2000); }, () => {})}>{done ? "Copied" : "Copy"}</button></blockquote>;
}
function LinkTo({ ask: a, simulated }: { ask: Ride["ask"]; simulated: boolean }) {
  const [done, setDone] = useState(false), hash = `#ride/${a.date}/${a.from}/${a.to}/${a.trip}/${a.minutes}${simulated ? "" : "/live"}`;
  return <button class="link" onClick={() => { history.replaceState(null, "", hash); void navigator.clipboard?.writeText(location.href).then(() => { setDone(true); setTimeout(() => setDone(false), 2000); }, () => {}); }}>{done ? "Link copied" : "Copy a link to this journey"}</button>;
}

/** The journey as a line of lamps. If it fails, the lamps after the missed change are out. */
function Line({ feed, r }: { feed: Feed; r: Ride }) {
  const n = (s: string) => name(feed, s), legs = r.home ? r.now! : r.plan, cut = r.home ? undefined : r.broken;
  const late = (l: Leg, i: number) => !r.home && i === 0 ? r.ask.minutes * 60 : 0; // the plan's own times, moved by the delay on the late train
  return <ol class="line">
    {legs.map((l, i) => { const out = !!cut && i >= cut.leg, prev = legs[i - 1]; return <li class={out ? "out" : "lit"}>
      <b>{n(l.from)}</b>
      {cut?.leg === i && <span class="miss">You are on the platform at {end(clockTime(cut.ready))} The train left at {end(clockTime(cut.leaves))}</span>}
      {prev && !out && <span>Arrive {clockTime(prev.arr + late(prev, i - 1))}, change trains</span>}
      <span>{out ? `${clockTime(l.dep)} train to ${n(l.ends)}${l.last ? ", the last one" : ""}: missed` : `${clockTime(l.dep + late(l, i))} train to ${n(l.ends)}`}</span></li>; })}
    <li class={r.home ? "lit" : "out"}><b>{n(r.ask.to)}</b><span>{r.home ? `Arrive ${clockTime(legs.at(-1)!.arr)}` : `${clockTime(legs.at(-1)!.arr)} by the timetable, now out of reach`}</span></li>
  </ol>;
}
