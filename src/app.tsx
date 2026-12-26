import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import type { Feed } from "./last-transfer/engine.ts";
import { at, best, groups, headline, LONGEST_WAIT, mins, outcome, scenario, trainName, type WaitRow } from "./last-transfer/answer.ts";
import { client } from "./last-transfer/client.ts";
import { EXAMPLES } from "./last-transfer/examples.ts";
import type { Answer, Job, Reply } from "./last-transfer/protocol.ts";
import { type Case, type Connection, clockTime, dateRange, lastStation, lateTrips, longDate, name, real, stationAt, vantage, visitAt } from "./last-transfer/timetable.ts";
import { BENEFIT } from "./benefit.ts";
import { Keep } from "./card.tsx";
import { Bars, Change, Network } from "./pictures.tsx";

const OWN = "own";
const FEED_FAILED = "The timetable did not arrive.";
const BAD_LINK = "This link does not match a train in the timetable.";
const plain = (e: string) => /did not load|fetch|JSON/i.test(e) ? FEED_FAILED : /Inactive trip|Named transfer|Delay must|Wait must|Invalid|No timetable|undefined/.test(e) ? BAD_LINK : e;
const same = ({ wait: _, ...a }: Case, { wait: __, ...b }: Case) => JSON.stringify(a) === JSON.stringify(b);
/** A delay from BART's live board, or one a rider sets for tonight, is not simulated. Links to such a case end in "/live". */
const delayKey = (c: Omit<Case, "connection">) => [c.date, c.late.trip, c.late.minutes].join("/");
const toHash = (c: Case, hold: number, actual: boolean) =>
  "#" + [c.date, c.earliest, c.late.trip, c.late.seq, c.late.minutes, c.connection.from.trip, c.connection.from.seq, c.connection.to.trip, c.connection.to.seq, hold, ...(c.wait ? [c.wait] : []), ...(actual ? ["live"] : [])].join("/");
function fromHash(): { case: Case; hold: number; actual: boolean } | undefined {
  const p = location.hash.slice(1).split("/"), actual = p.at(-1) === "live";
  if (actual) p.pop();
  if ((p.length !== 10 && p.length !== 11) || !/^\d{4}-\d\d-\d\d$/.test(p[0]) || !/^\d\d:\d\d$/.test(p[1]) || !p.slice(2).every(x => /^\d+$/.test(x))) return;
  return { actual, hold: Math.min(5, +p[9]), case: { date: p[0], earliest: p[1], late: { trip: p[2], seq: +p[3], minutes: +p[4] },
    connection: { from: { trip: p[5], seq: +p[6] }, to: { trip: p[7], seq: +p[8] } }, ...(+(p[10] ?? 0) ? { wait: +p[10] } : {}) } };
}

export function App() {
  const linked = useMemo(fromHash, []);
  const [feed, setFeed] = useState<Feed>();
  const [tab, setTab] = useState(linked ? EXAMPLES.find(e => same(e.case, linked.case))?.id ?? OWN : EXAMPLES[0].id);
  const [draft, setDraft] = useState<Case>(linked?.case ?? EXAMPLES[0].case);
  const [actual, setActual] = useState(linked?.actual ? delayKey(linked.case) : "");
  const [answer, setAnswer] = useState<Answer>();
  const [hold, setHold] = useState(linked?.hold ?? 0);
  const [focus, setFocus] = useState<string>();
  const [progress, setProgress] = useState<[number, number]>();
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string>();
  const [empty, setEmpty] = useState(false);
  const [closed, setClosed] = useState<{ key: string; list: string[] }>();
  const [waits, setWaits] = useState<{ key: string; rows: WaitRow[] }>();
  const [verified, setVerified] = useState<string>();
  const [copied, setCopied] = useState(false);
  const [Rider, setRider] = useState<typeof import("./rider.tsx").Rider>();
  const ask = useRef<(j: Job) => void>(undefined);
  const last = useRef<Job>(undefined);
  const askClosed = useRef<(j: Job) => void>(undefined), wanted = useRef(""), waitsFor = useRef<Case>(undefined), waitsKnown = useRef("");

  const send = (job: Job) => {
    last.current = job;
    setError(undefined); setEmpty(false); setProgress(undefined); setVerified(job.kind === "verify" ? "Loading the whole timetable…" : undefined);
    if (job.kind !== "verify") setBusy(true);
    ask.current?.(job);
  };
  const loadFeed = () => fetch("/data/bart-v72-evening.json").then(r => { if (!r.ok) throw Error(`The timetable did not load (${r.status})`); return r.json(); })
    .then(setFeed).catch(e => { setBusy(false); setError(plain(e.message)); });
  useEffect(() => {
    const worker = new Worker(new URL("./last-transfer/worker.ts", import.meta.url), { type: "module" });
    worker.onerror = () => { setBusy(false); setError("The calculation could not start in this browser."); };
    ask.current = client(worker, (r: Reply) => {
      if ("closed" in r || "ride" in r || "waits" in r) return;
      if ("progress" in r) return setProgress(r.progress);
      if ("verified" in r) return setVerified(r.verified.same
        ? `Same answer from all ${r.verified.trips.toLocaleString("en-GB")} trips in the timetable.` : "The whole timetable gives a different answer. Please report this case.");
      setBusy(false); setProgress(undefined);
      if ("error" in r) return last.current?.kind === "verify" ? setVerified("The whole timetable did not load. Try again.") : setError(plain(r.error));
      setAnswer(r.answer); setDraft(r.answer.case);
    });
    void loadFeed();
    send({ kind: "solve", case: draft, options: tab === OWN });
    return () => worker.terminate();
  }, []);
  // The rider's side is fetched after the first answer, so it never delays it.
  useEffect(() => { if (answer || error) import("./rider.tsx").then(m => setRider(() => m.Rider), () => {}); }, [!answer && !error]);
  // A rider's link stays in the address until the visitor changes something at the desk.
  useEffect(() => { if (answer && !busy && !(location.hash.startsWith("#ride") && tab === EXAMPLES[0].id && !hold)) history.replaceState(null, "", toHash(answer.case, hold, delayKey(answer.case) === actual)); }, [answer, hold, busy]);

  const example = (id: string) => {
    const e = EXAMPLES.find(x => x.id === id)!;
    const next = draft.wait ? { ...e.case, wait: draft.wait } : e.case;
    setTab(id); setHold(0); setFocus(undefined); setDraft(next); send({ kind: "solve", case: next });
  };
  const wait = draft.wait ?? 0;
  const setWait = (w: number) => {
    const next = { ...draft, wait: w }, { connection: _, ...rest } = next;
    setDraft(next);
    // On the visitor's own night the best train to hold can change with the wait, so every train is tried again.
    if (tab === OWN) { setHold(0); setFocus(undefined); send({ kind: "find", case: rest }); } else send({ kind: "solve", case: next });
  };
  const pick = (change: Partial<Omit<Case, "connection">>) => {
    if (!feed) return;
    const next = { ...draft, ...change };
    // A new night or cutoff has its own trains: keep the same run if it is there, else take the first.
    const trips = lateTrips(feed, next.date, next.earliest);
    if (!trips.some(t => t.id === next.late.trip)) {
      const old = feed.trips[next.late.trip], was = old && { from: feed.platforms[old.visits[0][1]], to: lastStation(feed, next.late.trip), dep: old.visits[0][3] };
      const near = was && trips.filter(t => t.from === was.from && t.to === was.to).sort((a, b) => Math.abs(a.departs - was.dep) - Math.abs(b.departs - was.dep))[0];
      const trip = near ?? trips[0];
      if (!trip) { setDraft(next); setTab(OWN); setAnswer(undefined); setError(undefined); setEmpty(true); return; }
      next.late = { ...next.late, trip: trip.id, seq: feed.trips[trip.id].visits[0][0] };
    }
    const { connection: _, ...rest } = next;
    setTab(OWN); setHold(0); setFocus(undefined); setDraft(next); send({ kind: "find", case: rest });
  };
  const connect = (connection: Connection) => {
    const next = { ...draft, connection }, options = answer?.options;
    setTab(OWN); setHold(0); setFocus(undefined); setDraft(next);
    keep.current = options; send({ kind: "solve", case: next });
  };
  const keep = useRef<Answer["options"]>(undefined);
  const options = answer?.options ?? (answer && keep.current?.some(o => o.connection.from.trip === answer.case.late.trip) ? keep.current : undefined);

  const c = answer?.case, r = answer?.result;
  const view = r && groups(r, hold), group = view?.find(g => g.station === focus) ?? view?.[0]
    ?? (feed && c && { ...vantage(feed, c), others: [], cut: 0 });
  const b = r && best(r);
  const someHelp = b?.kind === "none" && !!options?.some(o => o.kind !== "none");
  // Which stations had no journey even on time: asked of a second worker, so it never delays an answer.
  const closedKey = c && group ? JSON.stringify([c, group.station, group.dir]) : "";
  useEffect(() => {
    if (!closedKey || busy) return;
    wanted.current = closedKey; waitsFor.current = c!;
    if (!askClosed.current) {
      const w = new Worker(new URL("./last-transfer/worker.ts", import.meta.url), { type: "module" });
      askClosed.current = client(w, r => {
        if ("waits" in r) return setWaits({ key: waitsKnown.current = waitsKey(waitsFor.current!), rows: r.waits });
        if (!("closed" in r)) return;
        setClosed({ key: wanted.current, list: r.closed });
        const now = waitsFor.current!; // then the same case at every wait, once
        if (waitsKnown.current !== waitsKey(now)) askClosed.current!({ kind: "waits", case: now });
      });
    }
    askClosed.current({ kind: "closed", case: c!, station: group!.station, dir: group!.dir });
  }, [closedKey, busy]);
  const shut = closed?.key === closedKey ? closed.list : undefined;
  const holdable = !!r && !answer?.noConnection;
  const rows = c && waits?.key === waitsKey(c) ? waits.rows : undefined;
  // The address may hold a rider's link, so the desk writes its own case first.
  const copy = () => { if (answer) history.replaceState(null, "", toHash(answer.case, hold, delayKey(answer.case) === actual)); return navigator.clipboard?.writeText(location.href).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); }, () => {}); };

  const few = view && view.length > 3 ? 2 : 3;
  const other = someHelp ? options![0] : undefined, title = r && c && feed && b ? answer.noConnection && r.lost.length ? "This train meets no train to hold."
    : other ? `Not this train. Holding another brings back ${other.rescued}.` : headline(feed, c, r) : "";
  // On a phone the map is below the controls: bring it into view so that the change of light is seen.
  const holdFor = (m: number) => { setHold(m); if (matchMedia("(max-width: 860px)").matches) requestAnimationFrame(() =>
    document.querySelector(".map svg")?.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })); };
  // The one button that plays the story: hold it, then see what one minute more does.
  const net = (m: number) => { const x = r!.holds.find(h => h.minutes === m); return x ? x.rescued.length - x.newLosses.length : 0; };
  const next = !r || !b || !holdable ? undefined : other ? { say: "Show the train that helps", go: () => connect(other.connection) }
    : b.kind === "none" || b.kind === "unneeded" ? undefined
    : hold !== b.minutes && !(hold === b.minutes + 1) ? { say: `Hold it ${b.minutes} minute${b.minutes > 1 ? "s" : ""}`, go: () => holdFor(b.minutes) }
    : hold === b.minutes && b.minutes < 5 && net(hold + 1) < net(hold) ? { say: "Now hold it one minute more", go: () => holdFor(hold + 1) }
    : { say: "Let it leave on time", go: () => holdFor(0) };

  return <>
    <header>
      <p class="brand"><svg viewBox="0 0 44 20" aria-hidden="true"><path d="M8 10h28" /><circle cx="8" cy="10" r="6" class="on" /><circle cx="36" cy="10" r="6" /></svg>Last Transfer</p>
      <p class="tag">Late at night, one late train can strand you. See which to take, and how long the next should wait.</p>
      <button class="toride" onClick={() => { const e = document.querySelector<HTMLElement>("#ride-title"); e?.scrollIntoView({ block: "start" }); e?.focus({ preventScroll: true }); }}><span>Riding? </span>Can I get home?</button>
    </header>
    <nav aria-label="Nights to try">
      {EXAMPLES.map(e => <button key={e.id} aria-pressed={tab === e.id} onClick={() => example(e.id)}><b>{e.label}</b><span>{e.note}</span></button>)}
      <button aria-pressed={tab === OWN} disabled={!feed} onClick={() => { setTab(OWN); if (tab !== OWN) pick({}); }}><b>Pick your own</b><span>Any late train and delay</span></button>
    </nav>
    {tab === OWN && feed && (feed.trips[draft.late.trip] || empty) && <Picker feed={feed} draft={draft} onPick={pick} />}
    <main class={busy ? "busy" : ""} aria-busy={busy}>
      {error || empty ? <>
        <section class="lead error" role="alert">
          <h1>{empty ? "No trains this late." : error}</h1>
          <p class="setup">{empty ? `The timetable has no train still running at the time you count from, on ${longDate(draft.date)}. Pick another night above, or go back to the first one.`
            : error === FEED_FAILED ? "Every answer is worked out here in your browser, so nothing can be shown without it. Check your connection."
            : error === BAD_LINK ? "It may have been cut short, or made for an older timetable. Every night above still works." : "Try it again, or pick one of the nights above."}</p>
          <p class="go">{!empty && error !== BAD_LINK && <button class="primary" onClick={() => { if (!feed) void loadFeed(); if (last.current) send(last.current); }}>Try again</button>}
            {(empty || error !== FEED_FAILED) && <button class={empty || error === BAD_LINK ? "primary" : ""} onClick={() => example(EXAMPLES[0].id)}>Go to the first night</button>}</p>
        </section>
        <section class="picture"><Network /></section>
      </> : !(feed && r && c && b && group) ? <>
        <section class="lead"><h1 class="wait">Checking the last trains…</h1><p class="setup">Reading the night's timetable. The stations light up when it is in.</p></section>
        <section class="picture"><Network /></section>
      </> : <>
        <section class="lead">
          <Setup feed={feed} c={c} simulated={delayKey(c) !== actual} meets={holdable} lost={r.lost.length} />
          <h1>{title.split(/(?<=\.) (?=\d)/).map((x, i) => i ? <> <span class="nb">{x}</span></> : x)}</h1>
          <p class="outcome" aria-live="polite">{outcome(feed, r, holdable ? hold : 0)}</p>
          {holdable && <Bars result={r} hold={hold} best={b.kind === "none" || b.kind === "unneeded" ? undefined : b.minutes} onHold={holdFor} />}
          {next && <p class="go"><button class="primary" onClick={next.go}>{next.say}</button></p>}
          <p class="pairword">Station pair: from one station to another.</p>
          <Wait wait={wait} rows={rows} onWait={setWait} />
          {progress && <p class="progress" role="status">Trying each connecting train: {progress[0]} of {progress[1]}</p>}
        </section>
        <section class="picture" aria-label="Stations">
          {view!.length > 1 ? <div class="groups" role="group" aria-label="Station to look from">
            <span>{group.dir === "from" ? "Starting from" : "Going to"}</span>
            {view!.slice(0, few).map(g => <button key={g.station} aria-pressed={g === group} onClick={() => setFocus(g.station)}>
              {name(feed, g.station)} <b>{g.cut} dark</b></button>)}
            {view!.length > few && <select aria-label="More stations" class={view!.indexOf(group) >= few ? "on" : ""} value={view!.indexOf(group) >= few ? group.station : ""} onChange={e => setFocus(e.currentTarget.value)}>
              <option value="" disabled>{view!.length - few} more</option>
              {view!.slice(few).map(g => <option value={g.station}>{name(feed, g.station)}: {g.cut} dark</option>)}</select>}
          </div> : <p class="seen">{group.dir === "from" ? "Starting from" : "Going to"} <b>{name(feed, group.station)}</b> after {cutoffTime(c)}</p>}
          <Network feed={feed} c={c} group={group} closed={shut} showHeld={holdable} />
        </section>
        <section class="more">
          <Names feed={feed} group={group} />
          {holdable && <><Why feed={feed} c={c} answer={answer} tried={b.kind === "none" && !someHelp ? options?.length : undefined} />
            <Change feed={feed} c={c} result={r} hold={hold} /></>}
          {tab === OWN && options && options.length > 0 && <Held feed={feed} options={options} now={c.connection} onPick={connect} />}
        </section>
      </>}
    </main>
    {Rider && <Rider feed={feed} Pick={WaitPick} wait={wait} onWait={setWait} onDesk={(next, isActual) => { setActual(isActual ? delayKey(next) : ""); const e = document.querySelector("main"); setTab(OWN); setHold(0); setFocus(undefined); setDraft(next); send({ kind: "solve", case: next, options: true }); e?.scrollIntoView({ block: "start" }); }} />}
    {feed && r && c && b && group && !error && !empty && <Keep feed={feed} c={c} simulated={delayKey(c) !== actual} result={r} title={title} group={group} closed={shut} meets={holdable && b.kind !== "unneeded"} holds={!b.minutes ? [5] : b.minutes < 5 && net(b.minutes + 1) < net(b.minutes) ? [b.minutes, b.minutes + 1] : [b.minutes]} onCopy={copy} copied={copied} />}
    <Dana />
    {feed && r && c && !error && !empty && <Meet rows={rows} wait={wait} c={c} feed={feed} meets={holdable} />}
    {feed && r && c && !error && !empty && <Details feed={feed} answer={answer} hold={hold} verified={verified} onVerify={() => send({ kind: "verify", case: c })} onCutoff={earliest => pick({ earliest })} />}
    <footer>Control desk: the published timetable for {longDate(draft.date)}, with {delayKey(draft) === actual ? "the delay from your own journey" : "a simulated delay"}.</footer>
  </>;
}
const waitsKey = ({ wait: _, ...c }: Case) => JSON.stringify(c);
const waitSays = (w: number) => w ? `The last trains wait up to ${mins(w)} for each other at MacArthur here.` : "BART's last trains wait for each other at MacArthur; here that wait is set to 0.";

/** How long the last trains may wait for each other at MacArthur: the visitor's choice, and whether it changes the answer. */
export function WaitPick({ wait, onWait, id }: { wait: number; onWait: (w: number) => void; id: string }) {
  return <select id={id} value={wait} onChange={e => onWait(+e.currentTarget.value)}>
    {Array.from({ length: LONGEST_WAIT + 1 }, (_, w) => <option key={w} value={w}>{w ? `up to ${mins(w)}` : "0 minutes"}</option>)}</select>;
}
function Wait({ wait, rows, onWait }: { wait: number; rows?: WaitRow[]; onWait: (w: number) => void }) {
  const same = rows && new Set(rows.map(x => JSON.stringify(x.best))).size === 1;
  return <details class="waitpick fold"><summary>{wait ? `Last trains wait up to ${mins(wait)}` : "No wait"} at MacArthur. Change this</summary>
    <label for="wait">Last trains wait for each other at MacArthur</label> <WaitPick id="wait" wait={wait} onWait={onWait} />
    <p>{!rows ? "Trying every wait from 0 to 10 minutes…" : same ? `The best hold is the same at every wait from 0 to ${LONGEST_WAIT} minutes.` : "The answer changes with this wait."} <a href="#waits" onClick={e => { e.preventDefault(); const t = document.querySelector("#waits"); t?.querySelector("details")!.setAttribute("open", ""); t?.scrollIntoView({ block: "start" }); }}>See each wait</a></p></details>;
}
const span = (x: WaitRow) => x.from === x.to ? `${x.from} min` : `${x.from} to ${x.to} min`;
function Meet({ rows, wait, c, feed, meets }: { rows?: WaitRow[]; wait: number; c: Case; feed: Feed; meets: boolean }) {
  const advice = ({ best: b, dark }: WaitRow) => b.kind === "unneeded" ? "No hold needed" : b.kind === "none" ? (meets ? "Holding this train does not help" : "No train to hold")
    : `${b.minutes} min: ${b.kind === "all" ? `all ${b.rescued}` : `${b.rescued} of ${dark[0]}`} back${b.newLosses ? `, ${b.newLosses} lost` : ""}`;
  return <section class="meet-part" id="waits" aria-labelledby="waits-title">
    <details><summary><h2 id="waits-title">BART's last trains already meet at MacArthur</h2></summary><div class="cols"><div>
      <p>BART calls it the Grand Meet: <a href="https://bsky.app/profile/bart.gov/post/3mb5f4rvrgk2m">all four platforms fill with the last trains of the night for a timed transfer</a>. If one is delayed, <a href="https://en.wikipedia.org/wiki/MacArthur_station_(BART)">the others wait, Wikipedia says</a>. We found no figure for how long.</p>
      <p>So the wait is yours to set. We start at 0, the printed timetable, because any other number would be a guess. Then we try every wait up to {LONGEST_WAIT} minutes.</p>
      <p>What Last Transfer adds: the trains that meet anywhere else, such as the airport train at Coliseum, and what each minute of holding does to every station pair.</p></div>
    <div>{!rows ? <p role="status">Trying every wait…</p> : <><div class="scroll"><table><caption>Station pairs left dark{meets ? `, if the ${name(feed, lastStation(feed, c.connection.to.trip))} train is held` : ""}</caption>
      <thead><tr><th scope="col">Wait at MacArthur</th>{(meets ? [0, 1, 2, 3, 4, 5] : [0]).map(m => <th key={m} scope="col">{m ? `${m} min` : "No hold"}</th>)}<th scope="col">Best hold</th></tr></thead>
      <tbody>{rows.map(x => <tr key={x.from} class={wait >= x.from && wait <= x.to ? "now" : ""}><th scope="row">{span(x)}</th>
        {(meets ? x.dark : x.dark.slice(0, 1)).map((n, m) => <td key={m} class={n ? "" : "none"}>{n}</td>)}<td class="say">{advice(x)}</td></tr>)}</tbody></table></div>
      <details><summary>Our exact rule for the wait</summary><p>The last train of each line at MacArthur waits for the other line's last trains if their riders can board within the time you set, and otherwise leaves. It stays that much later to the end of its run, so a wait can also cost a change further on. No train waits at other stations here. BART has <a href="https://bsky.app/profile/bart.gov/post/3mb5f7flsp22m">timed last trains at Bay Fair</a> too, on New Year's Eve; we found nothing on a wait there.</p></details></>}</div></div></details>
  </section>;
}
const cutoffTime = (c: Case) => { const [h, m] = c.earliest.split(":").map(Number); return clockTime(h * 3600 + m * 60); };

/** The benefit number, with its assumptions beside it. */
function Dana() {
  const p = Math.round(100 * BENEFIT.nothing / BENEFIT.holds), n = (x: number) => x.toLocaleString("en-GB");
  return <section class="dana">
    <div><h2>{p} of every 100 holds by habit bring nothing back</h2>
      <svg viewBox="0 0 400 80" role="img" aria-label={`100 lamps: ${p} dark, ${100 - p} lit`}>
        {Array.from({ length: 100 }, (_, i) => <circle cx={8 + (i % 25) * 16} cy={10 + Math.floor(i / 25) * 20} r="5.5" class={i < 100 - p ? "lit" : ""} />)}</svg></div>
    <div><p>Dana runs the night desk. A train is late, and the habit is simple: hold the next one just long enough to make the change. Done every time, {n(BENEFIT.nothing)} of {n(BENEFIT.holds)} such holds bring back no station pair at all, and {BENEFIT.harm} put other pairs out of reach. Last Transfer shows that before the train is held.</p>
      <p class="invented">Dana and the habit are our invention; it is not how BART says it works. The trains and times are from the published timetable.</p>
      <details class="assume"><summary>What the number assumes</summary><ul>
      <li>{n(BENEFIT.cases)} simulated delays: every train still running at 12:05 a.m. on {BENEFIT.nights} service days in January 2027, each 1 to 15 minutes late from its first stop.</li>
      <li>We assumed this habit. No train waits at MacArthur in this count. With waits of 1, 2, 5 or 10 minutes there, it is 80 to 86 of every 100.</li>
      </ul><p>Each delay counts the same; real delays are not spread evenly. One train is held at a time, for 1 to 5 minutes, for a change to another line within 20 minutes. Station pairs are counted, never riders.</p></details></div>
  </section>;
}

function Setup({ feed, c, simulated, meets, lost }: { feed: Feed; c: Case; simulated: boolean; meets: boolean; lost: number }) {
  const v = feed.trips[c.late.trip].visits, at = name(feed, stationAt(feed, c.late)), first = c.late.seq === v[0][0];
  return <p class="setup">The {clockTime(v[0][3])} train from {name(feed, feed.platforms[v[0][1]])} to {name(feed, lastStation(feed, c.late.trip))} runs <strong>{c.late.minutes} min late</strong>{simulated && " (simulated delay)"}{first ? " from its first stop" : ` from ${at}`}. {meets
      ? <>At {name(feed, stationAt(feed, c.connection.to))} it should meet {trainName(feed, c)}. How long should that train wait?</>
      : !lost && "Every journey that starts after the cutoff still has a way through."}</p>;
}

function Why({ feed, c, answer, tried }: { feed: Feed; c: Case; answer: Answer; tried?: number }) {
  const r = answer.result, need = r.leastHoldForTransfer, enough = r.leastHoldForNetwork, m = answer.missed ?? [];
  const parts: string[] = tried ? [`All ${tried} possible changes to another train were tried. No hold of 1 to 5 minutes brings any pair back.`] : [];
  if (need && enough && enough < need) parts.push(`The change at ${name(feed, stationAt(feed, c.connection.to))} needs ${need} minutes, but ${enough} is enough: every lost pair has a way through by another change.`);
  if (m.length) parts.push(`${c.wait ? `Trains at MacArthur wait up to ${mins(c.wait)} here` : "With no wait at MacArthur"}, ${m[0].minutes} minutes is too long. Held that long, the ${name(feed, lastStation(feed, c.connection.to.trip))} train misses ${m.map(x => `the last ${name(feed, x.train)} train at ${name(feed, x.station)}`).join(" and ")}.`);
  return parts.length ? <p class="why">{parts.join(" ")}</p> : null;
}

function Names({ feed, group }: { feed: Feed; group: ReturnType<typeof groups>[number] }) {
  const list = (s: string) => group.others.filter(o => o.state === s).map(o => name(feed, o.station)).sort();
  const row = (s: string, title: string) => { const l = list(s); return l.length > 0 && <div class={s}><dt>{title} <b>{l.length}</b></dt><dd>{l.join(", ")}</dd></div>; };
  const who = name(feed, group.station);
  const no = group.dir === "from" ? `Dark from ${who}` : `Cannot reach ${who}`;
  const dark = list("lost").length + list("new").length, back = list("back").length;
  return dark + back > 0 ? <details class="fold"><summary>Station names: {[dark && `${dark} dark`, back && `${back} lit again`].filter(Boolean).join(", ")}</summary>
    <dl class="names">{row("lost", no)}{row("new", `${no}, because of the hold`)}{row("back", group.dir === "from" ? `Lit again from ${who}` : `Can reach ${who} again`)}</dl></details> : null;
}

function Picker({ feed, draft, onPick }: { feed: Feed; draft: Case; onPick: (c: Partial<Omit<Case, "connection">>) => void }) {
  const range = dateRange(feed), trips = lateTrips(feed, draft.date, draft.earliest), visits = feed.trips[draft.late.trip]?.visits ?? [];
  const [minutes, setMinutes] = useState(draft.late.minutes);
  useEffect(() => setMinutes(draft.late.minutes), [draft.late.minutes]);
  const late = draft.late;
  return <form class="picker" onSubmit={e => e.preventDefault()}>
    <label>Night of <input type="date" value={real(draft.date) ? draft.date : ""} min={range.min} max={range.max} required
      onChange={e => { const d = e.currentTarget; if (d.validity.valid && d.value) onPick({ date: d.value }); }} /></label>
    <label class="wide">Late train <select disabled={!trips.length} value={late.trip} onChange={e => onPick({ late: { ...late, trip: e.currentTarget.value, seq: feed.trips[e.currentTarget.value].visits[0][0] } })}>
      {!trips.length && <option value={late.trip}>No trains this late</option>}
      {trips.map(t => <option key={t.id} value={t.id}>{clockTime(t.departs)} {name(feed, t.from)} to {name(feed, t.to)}</option>)}</select></label>
    <label class="wide">Delay starts at <select disabled={!trips.length} value={late.seq} onChange={e => onPick({ late: { ...late, seq: +e.currentTarget.value } })}>
      {visits.slice(0, -1).map((v, i) => <option key={v[0]} value={v[0]}>{name(feed, feed.platforms[v[1]])}{i ? "" : " (first stop)"}</option>)}</select></label>
    <label>Delay: {minutes} min <input type="range" disabled={!trips.length} min={1} max={15} value={minutes} onInput={e => setMinutes(+e.currentTarget.value)}
      onChange={e => onPick({ late: { ...late, minutes: +e.currentTarget.value } })} /></label>
  </form>;
}

function Held({ feed, options, now, onPick }: { feed: Feed; options: NonNullable<Answer["options"]>; now: Connection; onPick: (c: Connection) => void }) {
  const key = (x: Connection) => `${x.from.seq}/${x.to.trip}/${x.to.seq}`;
  const says = (o: (typeof options)[number]) => o.kind === "none" ? "no help" : o.newLosses ? `${o.minutes} min, +${o.rescued} −${o.newLosses}` : `${o.minutes} min, ${o.rescued} back`;
  return <label class="held">Train to hold. We tried {options.length}; the best is first.{options.some(o => o.newLosses) && " + is pairs back, − is pairs lost."}
    <select value={key(now)} onChange={e => onPick(options.find(o => key(o.connection) === e.currentTarget.value)!.connection)}>
      {options.map(o => { const e = o.connection.to; return <option key={key(o.connection)} value={key(o.connection)}>
        {name(feed, lastStation(feed, e.trip))} {clockTime(visitAt(feed, e)[3]).slice(0, -5)}, {name(feed, stationAt(feed, e)).replace(" St Oakland", " St")}: {says(o)}</option>; })}
    </select></label>;
}

const CUTOFFS = ["23:30", "23:45", "24:00", "24:05", "24:10", "24:15", "24:20", "24:30", "24:45"];
function Details({ feed, answer, hold, verified, onVerify, onCutoff }: {
  feed: Feed; answer: Answer; hold: number; verified?: string; onVerify: () => void; onCutoff: (e: string) => void;
}) {
  const { case: c, result: r } = answer, [h, m] = c.earliest.split(":").map(Number), now = at(r, hold);
  const cutoff = clockTime(h * 3600 + m * 60), list = (p: string[]) => p.map(x => x.split(">").map(s => name(feed, s)).join(" to ")).join("; ") || "None";
  return <section class="details">
    <h2>Check this answer</h2>
    <div class="actions"><button onClick={onVerify}>Run it again on the whole timetable</button>
      {verified && <span role="status">{verified}</span>}</div>
    <details><summary>What is counted</summary>
      <p>Ordered station pairs, from one station to another, never riders. A pair is lost when no train or change of trains still makes the journey that night.
        Only journeys that start at <strong>{cutoff}</strong> or later by the timetable count.</p>
      <p>{r.scheduledReachable.toLocaleString("en-GB")} pairs have a journey after {cutoff} when every train is on time. With this delay, {r.delayedReachable.toLocaleString("en-GB")} do.</p>
      <label>Count journeys from <select value={c.earliest} onChange={e => onCutoff(e.currentTarget.value)}>
        {[...new Set([...CUTOFFS, c.earliest])].sort().map(t => { const [a, b] = t.split(":").map(Number); return <option value={t}>{clockTime(a * 3600 + b * 60)}</option>; })}</select></label></details>
    <details><summary>Rules the calculation follows</summary>
      <p>Changing on the same platform needs no time. Another platform needs 1 minute, or longer where the timetable says so: 4 minutes between the airport train and the main platforms at Coliseum. Every route that night is allowed, not only the change shown.</p>
      <p>The delay stays the same to the end of the late train's run. The held train leaves the hold station late and stays that late to the end of its run. {waitSays(c.wait ?? 0)} Trains do not make up time.</p></details>
    <details><summary>Every pair, with {hold ? `a ${hold}-minute hold` : "no hold"}</summary>
      <h3>Lost: {now.still.length}</h3><p>{list(now.still)}</p>
      {hold > 0 && <><h3>Back: {now.back.length}</h3><p>{list(now.back)}</p><h3>Newly lost: {now.fresh.length}</h3><p>{list(now.fresh)}</p></>}</details>
    <details><summary>Input and source</summary>
      <pre>{JSON.stringify(scenario(c), null, 1)}</pre>
      <p>Timetable archive SHA-256 <code>{feed.sha256}</code>. The files, licence and receipt are in <a href="/data/SOURCE.md">SOURCE.md</a>. Your browser worked this out in {Math.max(1, Math.round(answer.ms))} ms; nothing was sent to a server.
        Last Transfer is independent and not endorsed by the transit agency.</p></details>
  </section>;
}
