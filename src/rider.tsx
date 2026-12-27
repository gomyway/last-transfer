import "./rider.css";
import { useEffect, useRef, useState } from "preact/hooks";
import type { Feed } from "./last-transfer/engine.ts";
import { client } from "./last-transfer/client.ts";
import type { Buses, Job } from "./last-transfer/protocol.ts";
import { nightIn, onBoard } from "./last-transfer/live.ts";
import { address, type Net, toAddress } from "./last-transfer/nets.ts";
import { inBrackets, type Origin, SIMULATED } from "./last-transfer/origin.ts";
import { Plan } from "./plan.tsx";
import { Tonight } from "./tonight.tsx";
import { type Ask, FIRST, type Leg, type Margin, type Ride } from "./last-transfer/rider.ts";
import type { By } from "./last-transfer/arrive.ts";
import { type Case, clockTime, longDate, name, real, seconds } from "./last-transfer/timetable.ts";

/** A delay that is not simulated: read from the live feed, set by a rider for tonight, or carried by a link. */
type Actual = { date: string; minutes: number; trip?: string; origin: Origin };
const isRide = () => address(location.hash).rest.startsWith("ride");
export function rideFromHash(): Ask | undefined {
  const m = /^ride\/(\d{4}-\d\d-\d\d)\/([\w-]{4,20})\/([\w-]{4,20})\/(\d+)\/(\d{1,2})(?:\/live)?$/.exec(address(location.hash).rest);
  if (m && real(m[1]) && +m[5] >= 1 && +m[5] <= 15) return { date: m[1], from: m[2], to: m[3], trip: m[4], minutes: +m[5] };
}
/** "#by/DATE/FROM/TO/HHMM"; "#by" alone opens the first example. */
const isBy = () => /^by(\/|$)/.test(address(location.hash).rest);
function byFromHash(net: Net): (Ask & { by: number }) | undefined {
  const rest = address(location.hash).rest, m = /^by\/(\d{4}-\d\d-\d\d)\/([\w-]{4,20})\/([\w-]{4,20})\/([01]\d|2[0-3])([0-5]\d)$/.exec(rest);
  return rest === "by" ? { ...net.day, minutes: 7 } : m && real(m[1]) ? { date: m[1], from: m[2], to: m[3], minutes: 7, by: serviceTime(net, +m[4] * 3600 + +m[5] * 60) } : undefined;
}
/** A time before 4 a.m. belongs to the night that follows the day. */
const serviceTime = (net: Net, s: number) => s < net.dayEnds ? s + 86400 : s;
const sameTrip = (a: { date: string; from: string; to: string }, b: { date: string; from: string; to: string }) => a.date === b.date && a.from === b.from && a.to === b.to;
const day = (d: string) => longDate(d).replace(/^\w+ /, "");
/** The plan depends on the journey, the night and the wait, not on the train or its delay, so it stays while those change. */
const planKey = (r: Ride) => [r.ask.date, r.ask.from, r.ask.to, r.ask.wait ?? 0].join("/");
const min = (n: number) => `${n} minute${n === 1 ? "" : "s"}`;
/** Ends a sentence that may already end in "a.m." */
const end = (s: string) => s.replace(/\.*$/, ".");
const hhmm = (s: number) => `${String(Math.floor(s / 3600) % 24).padStart(2, "0")}:${String(Math.floor(s / 60) % 60).padStart(2, "0")}`;
const over = (s: number) => Math.max(1, Math.ceil(s / 60));

/** Can I still get home? The visitor's own journey, worked out in a worker of its own so it never slows the first answer. */
export function Rider({ net, feed, onDesk }: { net: Net; feed?: Feed; onDesk: (c: Case, from: Origin) => void }) {
  // The panel of the other question comes after the first answers, or at once when an address asks for it.
  const [byUi, setByUi] = useState<Partial<typeof import("./by.tsx")>>(), loadBy = () => { import("./by.tsx").then(setByUi, () => setByUi({})); };
  const START = net.start, today = () => nightIn(net, new Date()).date;
  const [ask, setAsk] = useState<Ask>(() => rideFromHash() ?? byFromHash(net) ?? (isBy() ? { ...net.day, minutes: START.minutes } : START));
  // Undefined: the way home late at night. A number: be there by then, at any hour.
  const [by, setBy] = useState(() => isBy() ? byFromHash(net)?.by ?? net.day.by : undefined), byNow = useRef(by), [got, setGot] = useState<By>();
  const [ride, setRide] = useState<Ride | null>(), [busy, setBusy] = useState(true), [failed, setFailed] = useState(false), [bus, setBus] = useState<Buses>(), [ui, setUi] = useState<typeof import("./bus.tsx")>();
  const [stray, setStray] = useState(() => isRide() && !rideFromHash() || isBy() && !byFromHash(net));
  const [minutes, setMinutes] = useState(ask.minutes), [live, setLive] = useState(false);
  // The airport of the example gives way to a station on BART's live board. An airport the visitor chose does not.
  const [chosen, setChosen] = useState(() => !!rideFromHash()), [moved, setMoved] = useState(false);
  const [actual, setActual] = useState<Actual | undefined>(() => rideFromHash() && location.hash.endsWith("/live") ? { ...rideFromHash()!, origin: { kind: "link" } } : undefined);
  const origin = actual && actual.date === ask.date && actual.minutes === minutes && (!actual.trip || actual.trip === ask.trip) ? actual.origin : SIMULATED, simulated = origin === SIMULATED;
  const own = (n: number) => { setMinutes(n); if (ask.date === today() && !(actual?.trip === ask.trip && actual?.minutes === n)) setActual({ date: ask.date, minutes: n, origin: { kind: "own" } }); };
  const range = { min: net.files[0].from, max: net.until };
  const rows = useRef<{ key: string; rows: Margin[] }>(undefined);
  const box = useRef<HTMLElement>(null), send = useRef<(j: Job) => void>(undefined), latest = useRef(ask), r0 = useRef(false);
  const go = (a: Ask) => { latest.current = a; setAsk(a); setMinutes(a.minutes); if (r0.current) setStray(false); r0.current = true; if (a.from === a.to) { setBusy(false); return; } setBusy(true); setFailed(false); const now = nightIn(net, new Date()), t = byNow.current;
    send.current?.(t === undefined ? { kind: "ride", ask: a, ...(a.date === now.date ? { after: now.at } : {}) } : { kind: "by", ask: { date: a.date, from: a.from, to: a.to, by: t, ...(a.date === now.date ? { after: now.at } : {}) } }); };
  /** The two questions share the journey and the day; each has its own first example. */
  const mode = (t: number | undefined) => {
    if ((t === undefined) === (byNow.current === undefined)) return;
    byNow.current = t; setBy(t); if (t !== undefined && !byUi?.ByPlan) loadBy(); setStray(false); setGot(undefined); history.replaceState(null, "", t === undefined ? toAddress(net, "") : toAddress(net, "by"));
    go(t !== undefined && sameTrip(ask, START) ? { ...net.day, minutes: START.minutes } : t === undefined && sameTrip(ask, net.day) ? START : ask);
  };
  useEffect(() => {
    if (!feed) return;
    if (byNow.current !== undefined) loadBy();
    const { max, min } = range, a = latest.current;
    // A link made for another timetable falls back to the example.
    if (!feed.stations[a.from] || !feed.stations[a.to] || !(a.date >= min && a.date <= max)) { const first = byNow.current === undefined ? START : { ...net.day, minutes: START.minutes }; setStray(true); latest.current = first; setAsk(first); setMinutes(first.minutes); }
    let w: Worker | undefined;
    const start = () => {
      if (w) return;
      w = new Worker(new URL("./last-transfer/ride-worker.ts", import.meta.url), { type: "module" });
      w.onerror = () => { setBusy(false); setFailed(true); };
      send.current = client(w, r => {
        if ("by" in r) { setGot(r.by); setBusy(false); }
        else if ("bus" in r) { setBus(r.bus); import("./bus.tsx").then(setUi, () => setUi({ busShort: () => "the bus times did not arrive.", BusWay: () => <></>, AC_TRANSIT: "" })); }
        else if ("ride" in r) { if (!r.ride?.more) setBus(undefined); if (r.ride?.margins) rows.current = { key: planKey(r.ride), rows: r.ride.margins }; if (r.ride?.margins) loadBy(); setRide(r.ride); setBusy(false); if (r.ride) { latest.current = r.ride.ask; setAsk(r.ride.ask); } }
        else if ("error" in r) { setBusy(false); setFailed(true); }
      }, net.id);
      go(latest.current);
    };
    const seen = new IntersectionObserver(e => e.some(x => x.isIntersecting) && start(), { rootMargin: "300px" });
    seen.observe(box.current!);
    if (isRide()) box.current!.scrollIntoView({ block: "start" });
    return () => { seen.disconnect(); w?.terminate(); };
  }, [feed]);
  const head = <><h1 id="ride-title" tabIndex={-1}>{by === undefined ? "Can I still get home?" : "Will I be there in time?"}</h1>
    <p class="intro">Your journey in {net.city}, on any {by === undefined ? "night" : "day"} from {day(range.min)} to {day(range.max)}. {by === undefined ? "See which late train to be on." : "See the latest train that can run late and still be in time."}</p>
    <div class="modes" role="group" aria-label="Your question"><button aria-pressed={by === undefined} onClick={() => mode(undefined)}>Home at night</button><button aria-pressed={by !== undefined} onClick={() => mode(net.day.by)}>There by a time, any hour</button></div></>;
  if (!feed) return <section class="ride" ref={box} aria-labelledby="ride-title">{head}</section>;
  const stations = Object.keys(feed.stations).sort((a, b) => name(feed, a).localeCompare(name(feed, b)));
  const same = ask.from === ask.to, r = same || failed ? undefined : ride, n = (s: string) => name(feed, s);
  const pick = (id: "from" | "to") => <select value={ask[id]} onChange={e => { if (id === "from") { setChosen(true); setMoved(false); } go({ ...ask, [id]: e.currentTarget.value }); }}>{stations.map(s => <option key={s} value={s}>{n(s)}</option>)}</select>;
  const near = !onBoard(ask.from, net) && ask.to !== net.gap!.use ? net.gap!.use : undefined;
  const start = (from: string) => { const date = today(); setLive(true); setMoved(from !== ask.from); go({ ...ask, from, date: date < range.min ? range.min : date > range.max ? range.max : date, trip: undefined }); };
  return <section class="ride" ref={box} aria-labelledby="ride-title">
    {head}
    {stray && <p class="stray" role="status">That link does not match this timetable. Here is an example instead.</p>}
    <form class={by === undefined ? "journey" : "journey by"} onSubmit={e => e.preventDefault()}>
      <label>I get on at {pick("from")}</label>
      <label>I am going to {pick("to")}</label>
      <label>{by === undefined ? "Night of" : "Day"} <input type="date" value={ask.date} min={range.min} max={range.max} required
        onChange={e => { const d = e.currentTarget; if (d.validity.valid && d.value) go({ ...ask, date: d.value }); }} /></label>
      {by !== undefined && <label>Be there by <input type="time" value={hhmm(by)} required onChange={e => { const [h, m] = e.currentTarget.value.split(":").map(Number); if (m >= 0) { byNow.current = serviceTime(net, h * 3600 + m * 60); setBy(byNow.current); go(ask); } }} /></label>}
      {by !== undefined ? !byUi?.ByPlan ? <div class="safehome" role="status"><h3>{byUi ? "This part of the page did not load. Load the page again." : "Trying each train of that day…"}</h3></div> : <byUi.ByPlan net={net} feed={feed} by={got && sameTrip(got.ask, ask) && got.ask.by === by ? got : undefined} same={same} failed={failed} busy={busy} retry={() => go({ ...ask })}
        link={toAddress(net, `by/${ask.date}/${ask.from}/${ask.to}/${hhmm(by).replace(":", "")}`)} /> : !same && r !== null && !failed && <Plan net={net} feed={feed} r={r} rows={r && rows.current?.key === planKey(r) ? rows.current.rows : undefined} bus={bus} ui={ui} />}
    </form>
    {by === undefined && <details class="already" open={isRide() && !stray}><summary><h2>Is your train already late?</h2></summary>
    <form class="journey" onSubmit={e => e.preventDefault()}>
      <Tonight net={net} until={range.max} on={live && ask.date === today()} from={ask.from} fromName={n(ask.from)} toName={n(ask.to)} endName={n} r={same || busy && r?.ask.from !== ask.from ? undefined : ride}
        instead={near && (live || !chosen) ? n(near) : undefined} moved={moved} onInstead={() => start(near!)} onBack={() => { setLive(false); setMoved(false); setChosen(false); go(START); }}
        onStart={() => start(near && !chosen ? near : ask.from)} simulated={simulated} onTrain={(trip, minutes, at) => { setActual(at !== undefined ? { date: ask.date, trip, minutes, origin: { kind: "live", at } } : undefined); go({ ...ask, trip, minutes }); }} />
      <label class="mytrain">My train <select disabled={!r} value={r ? r.ask.trip : ""} onChange={e => go({ ...ask, trip: e.currentTarget.value })}>
        {r ? r.trains.map((t, i) => <option key={t.trip} value={t.trip}>{clockTime(t.departs)} to {n(t.to)}{i === r.trains.length - 1 ? " (last)" : ""}</option>) : <option value="">No train to choose</option>}</select></label>
      <div class="howlate"><label for="late">It is {min(minutes)} late{inBrackets(net, origin)}</label>
        <input id="late" type="range" min={1} max={15} value={minutes} onInput={e => own(+e.currentTarget.value)} onChange={e => go({ ...ask, minutes: +e.currentTarget.value })} />
        {r && <Ticks ok={r.more?.ok} now={minutes} />}</div>
    </form>
    <div class={busy ? "reply busy" : "reply"} aria-busy={busy} aria-live="polite">
      {same ? <h3>You are already there. Choose another station.</h3>
        : failed ? <><h3>This journey could not be worked out.</h3><p><button class="primary" onClick={() => go({ ...ask })}>Try again</button></p></>
        : r === null ? <><h3>No train gets you there that late.</h3><p>After {clockTime(seconds(FIRST))} on {longDate(ask.date)} the timetable has no way from {n(ask.from)} to {n(ask.to)}, even with every train on time. Look for an earlier one in <a href={net.planner[1]}>{net.planner[0]}</a>.</p>{ui && bus?.here ? <ui.BusWay net={net} feed={feed} night={bus.here} to={ask.to} date={ask.date} /> : <p>Looking for a bus…</p>}</>
        : r ? <Reply net={net} key={`${r.ask.from}${r.ask.to}${r.ask.trip}${r.ask.date}`} feed={feed} r={r} bus={bus} ui={ui} origin={origin} onDesk={onDesk} onTrain={trip => go({ ...ask, trip })} /> : <h3>Looking for your way home…</h3>}
    </div></details>}
  </section>;
}

/** One lamp for each delay: lit while the rider still gets there. */
function Ticks({ ok, now }: { ok?: boolean[]; now: number }) {
  const bad = ok?.indexOf(false) ?? -1, says = !ok ? "Checking every delay…" : bad < 0 ? "You get there with any delay up to 15 minutes."
    : ok.slice(bad).some(x => x) ? `You get there in ${ok.filter(x => x).length} of the 15 cases.` : bad ? `You get there if it is up to ${min(bad)} late. From ${bad + 1}, you do not.` : "You do not get there if it is late at all.";
  return <><svg class="ticks" viewBox="0 0 300 20" aria-hidden="true">{Array.from({ length: 15 }, (_, i) => <circle cx={10 + i * 20} cy="10" r={i + 1 === now ? 7.5 : 4.5} class={!ok ? "" : ok[i] ? "lit" : "out"} />)}</svg><span class="limit">{says}</span></>;
}

function Reply({ net, feed, r, bus, ui, origin, onDesk, onTrain }: { net: Net; feed: Feed; r: Ride; bus?: Buses; ui?: typeof import("./bus.tsx"); origin: Origin; onDesk: (c: Case, from: Origin) => void; onTrain: (trip: string) => void }) {
  const simulated = origin === SIMULATED, n = (s: string) => name(feed, s), { broken, plan, now, more, ask } = r, due = plan.at(-1)!.arr, hold = more?.hold;
  const missed = broken && plan[broken.leg], later = r.home && now ? Math.round((now.at(-1)!.arr - due) / 60) : 0, dest = n(ask.to);
  const train = (l: Leg) => `the ${l.last ? "last " : ""}${n(l.ends)} train`;
  const title = r.home ? later > 0 ? `Yes, ${min(later)} later than planned.` : later < 0 ? "Yes, and no later than planned." : "Yes, and at the time you planned."
    : missed ? `No. You miss ${train(missed)} by ${min(over(broken.short))}.` : `No. With this delay, no ${net.agency.replace("the ", "")} train gets you there.`;
  const mine = `I am on the ${clockTime(plan[0].dep)} train from ${n(ask.from)}, ${min(ask.minutes)} late.`;
  const please = hold && `${mine} I am going to ${dest}. Could the ${hold.last ? "last " : ""}${n(hold.train)} train wait ${min(hold.minutes)} at ${n(hold.station)}, until ${clockTime(hold.until)}? After that, no train gets me there tonight.`;
  const fetchMe = r.home ? `${mine} I should be at ${dest} at ${clockTime(now!.at(-1)!.arr)}${later > 0 ? `, not ${clockTime(due)}` : ""}.`.replace("m..", "m.")
    : `${mine} No train gets me to ${dest} after that. ${r.reach ? `I can get as far as ${n(r.reach.station)}, at ${clockTime(r.reach.arr)}.` : `I am at ${n(ask.from)}.`} Can you meet me there?`.replace("m..", "m.");
  return <>
    <div class="way"><h3>{title}</h3>
      {!r.home && net.meeting && broken?.station === net.meeting && missed!.last && <p>That is with {ask.wait ? `a wait of up to ${min(ask.wait)}` : "no wait"} at MacArthur. BART says its last trains meet there, but we found no figure for how long they wait. Yours may still be there: go and look.</p>}
      {!r.home && !net.meeting && missed?.last && <p>That is if the {n(missed.ends)} train does not wait for yours. We do not know whether {net.agency} holds its last trains for each other: go and look.</p>}
      {r.home && broken && <p>Your change at {n(broken.station)} fails, but another train still gets you there.</p>}
      <Line feed={feed} r={r} />
      {r.lost.length > 0 && <details><summary>{r.lost.length} station{r.lost.length === 1 ? "" : "s"} this delay puts out of reach from {n(ask.from)}</summary><p>{r.lost.map(n).sort().join(", ")}</p></details>}</div>
    <div class="cando"><h3>What you can do</h3>
      {!r.home && (ui && bus?.miss ? <ui.BusWay net={net} feed={feed} night={bus.miss} to={ask.to} date={ask.date} /> : <p>Looking for a bus…</p>)}
      {simulated && <p>These messages use the simulated delay of {min(ask.minutes)}.</p>}
      {!r.home && (!more ? <p role="status">Trying every train that could wait for you…</p> : hold ? <div class="act"><h4>Ask for a {hold.minutes}-minute hold</h4>
        <p>Show this to the station agent or the train operator. It {hold.newLosses ? <>brings you home, but it puts <strong>{hold.newLosses} other station pair{hold.newLosses === 1 ? "" : "s"}</strong> out of reach, so they may say no.</> : <>brings you home and puts no other station pair out of reach.</>} The decision is {net.whose}.</p>
        <Say text={please!} />
        <button class="link" onClick={() => onDesk({ date: ask.date, earliest: r.earliest, late: { trip: ask.trip, seq: r.trains.find(t => t.trip === ask.trip)!.seq, minutes: ask.minutes }, connection: hold.connection, ...(ask.wait ? { wait: ask.wait } : {}) }, origin)}>See what this hold does to everyone else</button></div>
        : <div class="act"><h4>A hold would not help</h4><p>We tried every train you could change to. Holding any one of them for 1 to 5 minutes does not get you there.</p></div>)}
      <div class="act"><h4>{r.home ? "Tell someone when you will arrive" : r.reach ? `Get as far as ${n(r.reach.station)}, and be met there` : "Ask to be met"}</h4>
        <Say text={fetchMe} /></div>
      {r.before && !r.home && <div class="act"><h4>Not left yet? Take the {clockTime(r.before.train.departs)}</h4><p>On time, that train gets you to {dest} at {end(clockTime(r.before.arr))} <button class="link" onClick={() => onTrain(r.before!.train.trip)}>Check it with the same delay</button></p></div>}
      <p class="links">{!r.home && net.night && <><a href={net.night[1]}>{net.night[0]}</a>. </>}<a href={net.departures[1]}>{net.departures[0]}</a>: apart from the delay you choose or take from the live feed, this page uses the timetable. <LinkTo net={net} ask={r.ask} simulated={simulated} /></p>
    </div>
  </>;
}

function Say({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return <blockquote><p>{text}</p><button onClick={() => navigator.clipboard?.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 2000); }, () => {})}>{done ? "Copied" : "Copy"}</button></blockquote>;
}
function LinkTo({ net, ask: a, simulated }: { net: Net; ask: Ride["ask"]; simulated: boolean }) {
  const [done, setDone] = useState(false), hash = toAddress(net, `ride/${a.date}/${a.from}/${a.to}/${a.trip}/${a.minutes}${simulated ? "" : "/live"}`);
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
