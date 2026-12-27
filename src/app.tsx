import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import type { Feed } from "./last-transfer/engine.ts";
import { best, groups, headline, LONGEST_WAIT, mins, outcome, trainName, type WaitRow } from "./last-transfer/answer.ts";
import { client } from "./last-transfer/client.ts";
import { askLive, apart, lateNow, NoLive, nightIn, noLive, STALE } from "./last-transfer/live.ts";
import { address, BART, Cap, fileFor, type Net, NETS, toAddress } from "./last-transfer/nets.ts";
import { asSentence, inBrackets, type Origin, SIMULATED } from "./last-transfer/origin.ts";
import type { Answer, Job, Reply } from "./last-transfer/protocol.ts";
import { FIRST } from "./last-transfer/rider.ts";
import { type Case, type Connection, clockTime, lastStation, lateTrips, longDate, name, real, seconds, stationAt, vantage, visitAt } from "./last-transfer/timetable.ts";
import { Keep } from "./card.tsx";
import { Bars, Change, Network } from "./pictures.tsx";
import { Rider } from "./rider.tsx";

/** The request start.js made before this program arrived. */
declare global { interface Window { early?: { url: string; reply: Promise<Response> } } }

/** From its Data Terms and Conditions, which ask that an application shows it. */
const AC_TRANSIT = "Data is provided on an “as is” and “as available” basis. AC Transit makes no representations or warranties of any kind, express or implied. AC Transit disclaims all warranties, express or implied, including but not limited to implied warranties of merchantability and fitness for a particular purpose. AC Transit and its employees, officers, directors and agents will not be liable for damages of any kind arising from the use of Data including but not limited to direct, indirect, incidental, punitive and consequential damages. AC Transit does not warrant that Data will be error-free and assumes no responsibility for anyone’s use of the information.";
const FEED_FAILED = "The timetable did not arrive.";
const BAD_LINK = "This link does not match a train in the timetable.";
const plain = (e: string) => /did not load|fetch|JSON/i.test(e) ? FEED_FAILED : /Inactive trip|Named transfer|Delay must|Wait must|Invalid|No timetable|undefined/.test(e) ? BAD_LINK : e;
/** Which delay an origin belongs to. Links to a case whose delay is not simulated end in "/live". */
const delayKey = (c: Omit<Case, "connection">) => [c.date, c.late.trip, c.late.minutes].join("/");
const toHash = (net: Net, c: Case, hold: number, actual: boolean) =>
  toAddress(net, [c.date, c.earliest, c.late.trip, c.late.seq, c.late.minutes, c.connection.from.trip, c.connection.from.seq, c.connection.to.trip, c.connection.to.seq, hold, ...(c.wait ? [c.wait] : []), ...(actual ? ["live"] : [])].join("/"));
function fromHash(): { case: Case; hold: number; actual: boolean } | undefined {
  const p = address(location.hash).rest.split("/"), actual = p.at(-1) === "live";
  if (actual) p.pop();
  if ((p.length !== 10 && p.length !== 11) || !/^\d{4}-\d\d-\d\d$/.test(p[0]) || !/^\d\d:\d\d$/.test(p[1]) || !p.slice(2).every(x => /^\d+$/.test(x))) return;
  return { actual, hold: Math.min(5, +p[9]), case: { date: p[0], earliest: p[1], late: { trip: p[2], seq: +p[3], minutes: +p[4] },
    connection: { from: { trip: p[5], seq: +p[6] }, to: { trip: p[7], seq: +p[8] } }, ...(+(p[10] ?? 0) ? { wait: +p[10] } : {}) } };
}

/** The page for one network. Choosing another starts it afresh with that network's timetable, zone and live feed. */
export function App() {
  const [net, setNet] = useState(() => address(location.hash).net);
  const choose = (n: Net) => { const by = address(location.hash).rest.startsWith("by"); history.replaceState(null, "", by ? toAddress(n, "by") : n === NETS[0] ? location.pathname : `#${n.id}`); setNet(n); };
  return <>
    <header>
      <p class="brand"><svg viewBox="0 0 44 20" aria-hidden="true"><path d="M8 10h28" /><circle cx="8" cy="10" r="6" class="on" /><circle cx="36" cy="10" r="6" /></svg>Last Transfer</p>
      <p class="tag">Late at night, one late train can strand you.</p>
      <div class="cities" role="group" aria-label="City">{NETS.map(n => <button key={n.id} aria-pressed={n === net} onClick={() => n !== net && choose(n)}>{n.city}</button>)}</div>
    </header>
    <City key={net.id} net={net} />
  </>;
}

type LiveSays = { say: string; late: { case: Omit<Case, "connection">; label: string }[]; at?: number };
function City({ net }: { net: Net }) {
  const linked = useMemo(fromHash, []);
  const [feeds, setFeeds] = useState<Record<string, Feed>>({});
  const [draft, setDraft] = useState<Case>(linked?.case ?? net.example);
  /** The visitor has chosen something: from here on the address names the case. */
  const [touched, setTouched] = useState(!!linked);
  const [origin, setOrigin] = useState<{ key: string; from: Origin }>(linked?.actual ? { key: delayKey(linked.case), from: { kind: "link" } } : { key: "", from: SIMULATED });
  const [answer, setAnswer] = useState<Answer>();
  const [hold, setHoldOnly] = useState(linked?.hold ?? 0), setHold = (m: number) => { setHoldOnly(m); setTouched(true); };
  const [focus, setFocus] = useState<string>();
  const [progress, setProgress] = useState<[number, number]>();
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string>();
  const [empty, setEmpty] = useState(false);
  const [closed, setClosed] = useState<{ key: string; list: string[] }>();
  const [waits, setWaits] = useState<{ key: string; rows: WaitRow[] }>();
  const [copied, setCopied] = useState(false);
  const [live, setLive] = useState<LiveSays | "asking">();
  const ask = useRef<(j: Job) => void>(undefined);
  const last = useRef<Job>(undefined), main = useRef<HTMLElement>(null);
  const askClosed = useRef<(j: Job) => void>(undefined), wanted = useRef(""), waitsFor = useRef<Case>(undefined), waitsKnown = useRef("");
  const feed = feeds[fileFor(net, draft.date)], anyFeed = feed ?? Object.values(feeds)[0];
  const from = (c: Omit<Case, "connection">) => origin.key === delayKey(c) ? origin.from : SIMULATED;

  const send = (job: Job) => {
    last.current = job;
    setError(undefined); setEmpty(false); setProgress(undefined); setBusy(true);
    ask.current?.(job);
  };
  /** The timetable that covers a night: one file for most networks, two for BART. */
  const need = async (date: string) => {
    const url = fileFor(net, date);
    if (feeds[url]) return feeds[url];
    const early = window.early; window.early = undefined; // start.js has asked already, for one file, once
    const r = await (early?.url === url ? early.reply : fetch(url));
    if (!r.ok) throw Error(`The timetable did not load (${r.status})`);
    const f = await r.json() as Feed;
    setFeeds(x => ({ ...x, [url]: f }));
    return f;
  };
  const failed = (e: Error) => { setBusy(false); setError(plain(e.message)); };
  useEffect(() => {
    const worker = new Worker(new URL("./last-transfer/worker.ts", import.meta.url), { type: "module" });
    worker.onerror = () => { setBusy(false); setError("The calculation could not start in this browser."); };
    ask.current = client(worker, (r: Reply) => {
      if ("closed" in r || "ride" in r || "bus" in r || "by" in r || "waits" in r) return;
      if ("progress" in r) return setProgress(r.progress);
      setBusy(false); setProgress(undefined);
      if ("error" in r) return setError(plain(r.error));
      setAnswer(r.answer); setDraft(r.answer.case);
    }, net.id);
    need(draft.date).catch(failed);
    send({ kind: "solve", case: draft, options: !!linked, link: !!linked });
    if (linked) main.current?.scrollIntoView({ block: "start" });
    return () => worker.terminate();
  }, []);
  // The rider's own link stays in the address until the visitor changes something at the desk.
  useEffect(() => { if (answer && !busy && touched) history.replaceState(null, "", toHash(net, answer.case, hold, from(answer.case) !== SIMULATED)); }, [answer, hold, busy, touched]);

  const start = () => { setTouched(false); setHoldOnly(0); setFocus(undefined); setDraft(net.example); history.replaceState(null, "", toAddress(net, "")); need(net.example.date).catch(failed); send({ kind: "solve", case: net.example }); };
  const find = (next: Case, options = false) => { const { connection: _, ...rest } = next; setHold(0); setFocus(undefined); setDraft(next); send(options ? { kind: "solve", case: next, options } : { kind: "find", case: rest }); };
  const pick = async (change: Partial<Omit<Case, "connection">>) => {
    const next = { ...draft, earliest: touched ? draft.earliest : net.earliest, ...change };
    if (change.date) { setDraft(next); setBusy(true); }
    try {
      const f = await need(next.date);
      // A new night or cutoff has its own trains: keep the same run if it is there, else take the first.
      const trips = lateTrips(f, next.date, next.earliest);
      if (!trips.some(t => t.id === next.late.trip)) {
        const old = anyFeed?.trips[next.late.trip], was = old && { from: anyFeed.platforms[old.visits[0][1]], to: lastStation(anyFeed, next.late.trip), dep: old.visits[0][3] };
        const near = was && trips.filter(t => t.from === was.from && t.to === was.to).sort((a, b) => Math.abs(a.departs - was.dep) - Math.abs(b.departs - was.dep))[0];
        const trip = near ?? trips[0];
        if (!trip) { setBusy(false); setDraft(next); setAnswer(undefined); setError(undefined); setEmpty(true); return; }
        next.late = { ...next.late, trip: trip.id, seq: f.trips[trip.id].visits[0][0] };
      }
      find(next);
    } catch (e) { failed(e as Error); }
  };
  const connect = (connection: Connection) => { keep.current = answer?.options; const next = { ...draft, connection }; setHold(0); setFocus(undefined); setDraft(next); send({ kind: "solve", case: next }); };
  const keep = useRef<Answer["options"]>(undefined);
  const options = answer?.options ?? (answer && keep.current?.some(o => o.connection.from.trip === answer.case.late.trip) ? keep.current : undefined);
  /** Tonight's real delays, asked for only when the visitor presses the button. They take the place of the simulated one. */
  const goLive = async () => {
    setLive("asking");
    const now = nightIn(net, new Date()), say = (say: string, late: LiveSays["late"] = [], at?: number) => setLive({ say, late, at }), still = "The delay below is still a simulated one.";
    if (now.date > net.until) return say(`This timetable ended on ${longDate(net.until)}, so it cannot be used tonight. ${still}`);
    try {
      const board = await askLive(net);
      if (apart(board.time, now) > STALE) return say(`${Cap(net.live)} was last updated at ${clockTime(board.time.at)}, so it cannot say how late trains are now. ${still}`);
      const f = await need(now.date), floor = seconds(FIRST), since = Math.max(floor, now.at - now.at % 60);
      const earliest = `${String(Math.floor(since / 3600)).padStart(2, "0")}:${String(Math.floor(since / 60) % 60).padStart(2, "0")}`, x = lateNow(f, board, earliest), at = clockTime(board.time.at);
      if (!x.seen) return say(`${Cap(net.live)} answered at ${at} (${net.city} time). ${board.trains.length ? "None of its trains runs after 11:30 p.m., the time this page starts from" : "It lists no trains"}. ${still}`);
      const can = x.late.filter(t => t.minutes <= 15), over = x.late.length - can.length, more = `${over ? ` ${over} more ${over === 1 ? "is" : "are"} over 15 minutes late, which this page does not try.` : ""}${x.cancelled ? ` ${x.cancelled} cancelled.` : ""}`;
      const count = `${x.seen} late-night train${x.seen === 1 ? "" : "s"} on ${net.live} at ${at}`;
      if (!can.length) return say(`${count}: ${over ? "" : "all on time, so there is no train to hold."}${more} ${still}`);
      const late = can.slice(0, 5).map(t => ({ case: { date: board.time.date, earliest, late: { trip: t.train.id, seq: t.seq, minutes: t.minutes } }, label: `${clockTime(t.train.departs)} ${name(f, t.train.from)} to ${name(f, t.train.to)}: ${t.minutes} min late` }));
      say(`${count}: ${can.length} late, rounded up to whole minutes.${more}`, late, board.time.at);
      take(late[0].case, board.time.at);
    } catch (e) { if (e instanceof NoLive) say(`${noLive(net, e.refused)} ${still}`); else { say(`${FEED_FAILED} ${still}`); } }
  };
  const take = (c: Omit<Case, "connection">, at: number) => { setOrigin({ key: delayKey(c), from: { kind: "live", at } }); find({ ...c, connection: draft.connection }); };

  // An answer is drawn only with the timetable it came from: when the night moves to the other file, the old answer waits for the new one.
  const fits = !!answer && fileFor(net, answer.case.date) === fileFor(net, draft.date), c = fits ? answer.case : undefined, r = fits ? answer.result : undefined;
  // Among stations that lose equally much, the late train's own first stop leads.
  const own = feed && c && feed.trips[c.late.trip] ? feed.platforms[feed.trips[c.late.trip].visits[0][1]] : "", list = r && groups(r, hold), mine = list?.find(g => g.station === own);
  const view = mine && mine.others.length === list![0].others.length ? [mine, ...list!.filter(g => g !== mine)] : list, group = view?.find(g => g.station === focus) ?? view?.[0]
    ?? (feed && c && feed.trips[c.late.trip] && { ...vantage(feed, c), others: [], cut: 0 });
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
        if (net.meeting && waitsKnown.current !== waitsKey(now)) askClosed.current!({ kind: "waits", case: now });
      }, net.id);
    }
    askClosed.current({ kind: "closed", case: c!, station: group!.station, dir: group!.dir });
  }, [closedKey, busy]);
  const shut = closed?.key === closedKey ? closed.list : undefined;
  const holdable = !!r && !answer?.noConnection;
  const rows = c && waits?.key === waitsKey(c) ? waits.rows : undefined;
  // The address may hold a rider's link, so the desk writes its own case first.
  const copy = () => { if (answer) history.replaceState(null, "", toHash(net, answer.case, hold, from(answer.case) !== SIMULATED)); return navigator.clipboard?.writeText(location.href).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); }, () => {}); };

  const few = view && view.length > 3 ? 2 : 3;
  const other = someHelp ? options![0] : undefined, title = r && c && feed && b ? answer!.noConnection && r.lost.length ? "This train meets no train to hold."
    : other ? `Not this train. Holding another brings back ${other.rescued}.` : headline(feed, c, r) : "";
  // On a phone the map is below the controls: bring it into view so that the change of light is seen.
  const holdFor = (m: number) => { setHold(m); if (matchMedia("(max-width: 860px)").matches) requestAnimationFrame(() =>
    document.querySelector(".map svg")?.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })); };
  // The one button that plays the story: hold it, then see what one minute more does.
  const net5 = (m: number) => { const x = r!.holds.find(h => h.minutes === m); return x ? x.rescued.length - x.newLosses.length : 0; };
  const next = !r || !b || !holdable ? undefined : other ? { say: "Show the train that helps", go: () => connect(other.connection) }
    : b.kind === "none" || b.kind === "unneeded" ? undefined
    : hold !== b.minutes && !(hold === b.minutes + 1) ? { say: `Hold it ${b.minutes} minute${b.minutes > 1 ? "s" : ""}`, go: () => holdFor(b.minutes) }
    : hold === b.minutes && b.minutes < 5 && net5(hold + 1) < net5(hold) ? { say: "Now hold it one minute more", go: () => holdFor(hold + 1) }
    : { say: "Let it leave on time", go: () => holdFor(0) };

  const says = c && from(c);
  return <>
    <Rider net={net} feed={anyFeed} onDesk={(next, isFrom) => { setOrigin({ key: delayKey(next), from: isFrom }); need(next.date).catch(failed); find(next, true); main.current?.scrollIntoView({ block: "start" }); }} />
    <section class="desk" ref={main} aria-labelledby="desk-title">
      <h2 id="desk-title">At the control desk: hold the next train?</h2>
      <div class="livedesk"><button onClick={goLive} disabled={live === "asking"}>{live === "asking" ? `Asking ${net.agency}…` : live ? "Ask again for tonight's delays" : "Use tonight's delays, live"}</button>
        <p role="status">{live && live !== "asking" ? live.say : "The delay below is simulated until you press."}</p>
        {live && live !== "asking" && live.late.length > 1 && <label>Late now <select value={live.late.findIndex(l => delayKey(l.case) === delayKey(draft))} onChange={e => take(live.late[+e.currentTarget.value].case, live.at!)}>
          {live.late.every(l => delayKey(l.case) !== delayKey(draft)) && <option value="-1">Choose a late train</option>}{live.late.map((l, i) => <option key={i} value={i}>{l.label}</option>)}</select></label>}</div>
    {feed && (feed.trips[draft.late.trip] || empty) && <Picker net={net} feed={feed} draft={draft} onPick={x => void pick(x)} />}
    <main class={busy ? "busy" : ""} aria-busy={busy}>
      {error || empty ? <>
        <section class="lead error" role="alert">
          <h3 class="verdict">{empty ? "No trains this late." : error}</h3>
          <p class="setup">{empty ? `The timetable has no train still running at the time you count from, on ${longDate(draft.date)}. Pick another night above, or go back to the first one.`
            : error === FEED_FAILED ? "Every answer is worked out here in your browser, so nothing can be shown without it. Check your connection."
            : error === BAD_LINK ? "It may have been cut short, or made for an older timetable. The first case still works." : "Try it again, or go back to the first case."}</p>
          <p class="go">{!empty && error !== BAD_LINK && <button class="primary" onClick={() => { if (!feed) need(draft.date).catch(failed); if (last.current) send(last.current); }}>Try again</button>}
            {(empty || error !== FEED_FAILED) && <button class={empty || error === BAD_LINK ? "primary" : ""} onClick={start}>Go to the first night</button>}</p>
        </section>
        <section class="picture"><Network net={net} /></section>
      </> : !(feed && r && c && b && group && feed.trips[c.late.trip]) ? <>
        <section class="lead"><h3 class="verdict wait">Checking the last trains…</h3><p class="setup">Reading the night's timetable. The stations light up when it is in.</p></section>
        <section class="picture"><Network net={net} /></section>
      </> : <>
        <section class="lead">
          <Setup feed={feed} c={c} from={inBrackets(net, says!)} meets={holdable} lost={r.lost.length} />
          <h3 class="verdict">{title.split(/(?<=\.) (?=\d)/).map((x, i) => i ? <> <span class="nb">{x}</span></> : x)}</h3>
          <p class="outcome" aria-live="polite">{outcome(feed, r, holdable ? hold : 0)}</p>
          {holdable && <Bars result={r} hold={hold} best={b.kind === "none" || b.kind === "unneeded" ? undefined : b.minutes} onHold={holdFor} />}
          {next && <p class="go"><button class="primary" onClick={next.go}>{next.say}</button></p>}
          <p class="pairword">Station pair: from one station to another, starting after {cutoffTime(c)} {!net.meeting && "No other train is assumed to wait."}</p>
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
          <Network net={net} feed={feed} c={c} group={group} closed={shut} showHeld={holdable} />
        </section>
        {holdable && <section class="more">
          {b.kind === "none" && !someHelp && !!options?.length && <p class="why">All {options.length} possible changes to another train were tried. No hold of 1 to 5 minutes brings any pair back.</p>}
          <Change feed={feed} c={c} result={r} hold={hold}><Why net={net} feed={feed} c={c} answer={answer!} /></Change>
          {touched && options && options.length > 0 && <Held feed={feed} options={options} now={c.connection} onPick={connect} />}
        </section>}
      </>}
    </main></section>
    {feed && r && c && b && group && !error && !empty && <Keep net={net} feed={feed} c={c} from={[inBrackets(net, says!), asSentence(net, says!)]} result={r} title={title} group={group} closed={shut} meets={holdable && b.kind !== "unneeded"} holds={!b.minutes ? [5] : b.minutes < 5 && net5(b.minutes + 1) < net5(b.minutes) ? [b.minutes, b.minutes + 1] : [b.minutes]} onCopy={copy} copied={copied} />}
    {net.meeting && feed && r && c && !error && !empty && <Meet rows={rows} wait={c.wait ?? 0} c={c} feed={feed} meets={holdable} />}
    <footer>{net.credit} <a href="/data/SOURCE.md">Sources and licences</a>. Independent, not endorsed by {net.agency}{net === BART && " or AC Transit"}.{net === BART && <details><summary>AC Transit's disclaimer</summary><p>{AC_TRANSIT}</p></details>}</footer>
  </>;
}
const waitsKey = ({ wait: _, ...c }: Case) => JSON.stringify(c);
const span = (x: WaitRow) => x.from === x.to ? `${x.from} min` : `${x.from} to ${x.to} min`;
function Meet({ rows, wait, c, feed, meets }: { rows?: WaitRow[]; wait: number; c: Case; feed: Feed; meets: boolean }) {
  const advice = ({ best: b, dark }: WaitRow) => b.kind === "unneeded" ? "No hold needed" : b.kind === "none" ? (meets ? "Holding this train does not help" : "No train to hold")
    : `${b.minutes} min: ${b.kind === "all" ? `all ${b.rescued}` : `${b.rescued} of ${dark[0]}`} back${b.newLosses ? `, ${b.newLosses} lost` : ""}`;
  return <section class="meet-part" id="waits" aria-labelledby="waits-title">
    <details><summary><h2 id="waits-title">BART's last trains already meet at MacArthur</h2></summary><div class="cols"><div>
      <p>BART calls it the Grand Meet: <a href="https://bsky.app/profile/bart.gov/post/3mb5f4rvrgk2m">all four platforms fill with the last trains of the night for a timed transfer</a>. If one is delayed, <a href="https://en.wikipedia.org/wiki/MacArthur_station_(BART)">the others wait, Wikipedia says</a>. We found no figure for how long.</p>
      <p>So the answer above uses 0, the printed timetable, because any other number would be a guess. This table has every wait up to {LONGEST_WAIT} minutes.</p>
      <p>What Last Transfer adds: the trains that meet anywhere else, such as the airport train at Coliseum, and what each minute of holding does to every station pair.</p></div>
    <div>{!rows ? <p role="status">Trying every wait…</p> : <><div class="scroll"><table><caption>Station pairs left dark{meets ? `, if the ${name(feed, lastStation(feed, c.connection.to.trip))} train is held` : ""}</caption>
      <thead><tr><th scope="col">Wait at MacArthur</th>{(meets ? [0, 1, 2, 3, 4, 5] : [0]).map(m => <th key={m} scope="col">{m ? `${m} min` : "No hold"}</th>)}<th scope="col">Best hold</th></tr></thead>
      <tbody>{rows.map(x => <tr key={x.from} class={wait >= x.from && wait <= x.to ? "now" : ""}><th scope="row">{span(x)}</th>
        {(meets ? x.dark : x.dark.slice(0, 1)).map((n, m) => <td key={m} class={n ? "" : "none"}>{n}</td>)}<td class="say">{advice(x)}</td></tr>)}</tbody></table></div>
      <details><summary>Our exact rule for the wait</summary><p>The last train of each line at MacArthur waits for the other line's last trains if their riders can board within the time you set, and otherwise leaves. It stays that much later to the end of its run, so a wait can also cost a change further on. No train waits at other stations here. BART has <a href="https://bsky.app/profile/bart.gov/post/3mb5f7flsp22m">timed last trains at Bay Fair</a> too, on New Year's Eve; we found nothing on a wait there.</p></details></>}</div></div></details>
  </section>;
}
const cutoffTime = (c: Case) => { const [h, m] = c.earliest.split(":").map(Number); return clockTime(h * 3600 + m * 60); };

function Setup({ feed, c, from, meets, lost }: { feed: Feed; c: Case; from: string; meets: boolean; lost: number }) {
  const v = feed.trips[c.late.trip].visits, at = name(feed, stationAt(feed, c.late)), first = c.late.seq === v[0][0];
  return <p class="setup">The {clockTime(v[0][3])} train from {name(feed, feed.platforms[v[0][1]])} to {name(feed, lastStation(feed, c.late.trip))} runs <strong>{c.late.minutes} min late</strong>{from}{first ? "" : ` from ${at}`}. {meets
      ? <>At {name(feed, stationAt(feed, c.connection.to))} it should meet {trainName(feed, c)}. How long should that train wait?</>
      : !lost && "Every journey that starts after the cutoff still has a way through."}</p>;
}

/** The reasons behind the numbers, folded with the change. */
function Why({ net, feed, c, answer }: { net: Net; feed: Feed; c: Case; answer: Answer }) {
  const r = answer.result, need = r.leastHoldForTransfer, enough = r.leastHoldForNetwork, m = answer.missed ?? [];
  const parts: string[] = net.meeting ? [] : [`We assume no train waits unless you hold it, and a train behind a late one stays behind it. What ${net.agency} does, we do not know.`];
  if (need && enough && enough < need) parts.push(`The change at ${name(feed, stationAt(feed, c.connection.to))} needs ${need} minutes, but ${enough} is enough: every lost pair has a way through by another change.`);
  if (m.length) parts.push(`${c.wait ? `Trains at MacArthur wait up to ${mins(c.wait)} here` : "With no wait at MacArthur"}, ${m[0].minutes} minutes is too long. Held that long, the ${name(feed, lastStation(feed, c.connection.to.trip))} train misses ${m.map(x => `the last ${name(feed, x.train)} train at ${name(feed, x.station)}`).join(" and ")}.`);
  return parts.length ? <p>{parts.join(" ")}</p> : null;
}

function Picker({ net, feed, draft, onPick }: { net: Net; feed: Feed; draft: Case; onPick: (c: Partial<Omit<Case, "connection">>) => void }) {
  const range = { min: net.files[0].from, max: net.until }, trips = lateTrips(feed, draft.date, draft.earliest), visits = feed.trips[draft.late.trip]?.visits ?? [];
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

