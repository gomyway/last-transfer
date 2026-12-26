import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import type { Feed } from "./last-transfer/engine.ts";
import { at, best, groups, headline, outcome, scenario, trainName } from "./last-transfer/answer.ts";
import { client } from "./last-transfer/client.ts";
import { EXAMPLES } from "./last-transfer/examples.ts";
import type { Answer, Job, Reply } from "./last-transfer/protocol.ts";
import { type Case, type Connection, clockTime, dateRange, lastStation, lateTrips, longDate, name, stationAt, visitAt } from "./last-transfer/timetable.ts";
import { Bars, Change, Network } from "./pictures.tsx";

const OWN = "own";
const same = (a: Case, b: Case) => JSON.stringify(a) === JSON.stringify(b);
const toHash = (c: Case, hold: number) =>
  "#" + [c.date, c.earliest, c.late.trip, c.late.seq, c.late.minutes, c.connection.from.trip, c.connection.from.seq, c.connection.to.trip, c.connection.to.seq, hold].join("/");
function fromHash(): { case: Case; hold: number } | undefined {
  const p = location.hash.slice(1).split("/");
  if (p.length !== 10 || !/^\d{4}-\d\d-\d\d$/.test(p[0]) || !/^\d\d:\d\d$/.test(p[1]) || !p.slice(2).every(x => /^\d+$/.test(x))) return;
  return { hold: Math.min(5, +p[9]), case: { date: p[0], earliest: p[1], late: { trip: p[2], seq: +p[3], minutes: +p[4] },
    connection: { from: { trip: p[5], seq: +p[6] }, to: { trip: p[7], seq: +p[8] } } } };
}

export function App() {
  const linked = useMemo(fromHash, []);
  const [feed, setFeed] = useState<Feed>();
  const [tab, setTab] = useState(linked ? EXAMPLES.find(e => same(e.case, linked.case))?.id ?? OWN : EXAMPLES[0].id);
  const [draft, setDraft] = useState<Case>(linked?.case ?? EXAMPLES[0].case);
  const [answer, setAnswer] = useState<Answer>();
  const [hold, setHold] = useState(linked?.hold ?? 0);
  const [focus, setFocus] = useState<string>();
  const [progress, setProgress] = useState<[number, number]>();
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string>();
  const [verified, setVerified] = useState<string>();
  const [copied, setCopied] = useState(false);
  const ask = useRef<(j: Job) => void>(undefined);
  const last = useRef<Job>(undefined);

  const send = (job: Job) => {
    last.current = job;
    setError(undefined); setProgress(undefined); setVerified(job.kind === "verify" ? "Loading the whole timetable…" : undefined);
    if (job.kind !== "verify") setBusy(true);
    ask.current?.(job);
  };
  const loadFeed = () => fetch("/data/bart-v72-evening.json").then(r => { if (!r.ok) throw Error(`The timetable did not load (${r.status})`); return r.json(); })
    .then(setFeed).catch(e => { setBusy(false); setError(e.message); });
  useEffect(() => {
    const worker = new Worker(new URL("./last-transfer/worker.ts", import.meta.url), { type: "module" });
    worker.onerror = () => { setBusy(false); setError("The calculation could not start in this browser."); };
    ask.current = client(worker, (r: Reply) => {
      if ("progress" in r) return setProgress(r.progress);
      if ("verified" in r) return setVerified(r.verified.same
        ? `Same answer from all ${r.verified.trips.toLocaleString("en-GB")} trips in the timetable.` : "The whole timetable gives a different answer. Please report this case.");
      setBusy(false); setProgress(undefined);
      if ("error" in r) return last.current?.kind === "verify" ? setVerified(r.error) : setError(r.error);
      setAnswer(r.answer); setDraft(r.answer.case);
    });
    void loadFeed();
    send({ kind: "solve", case: draft, options: tab === OWN });
    return () => worker.terminate();
  }, []);
  useEffect(() => { if (answer && !busy) history.replaceState(null, "", toHash(answer.case, hold)); }, [answer, hold, busy]);

  const example = (id: string) => {
    const e = EXAMPLES.find(x => x.id === id)!;
    setTab(id); setHold(0); setFocus(undefined); setDraft(e.case); send({ kind: "solve", case: e.case });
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
      if (!trip) { setDraft(next); setAnswer(undefined); setError(`The timetable has no late trains on ${longDate(next.date)}.`); return; }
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
  const view = r && groups(r, hold), group = view?.find(g => g.station === focus) ?? view?.[0];
  const b = r && best(r);
  const someHelp = b?.kind === "none" && !!options?.some(o => o.kind !== "none");
  const holdable = !!r && !answer?.noConnection;
  const copy = () => navigator.clipboard?.writeText(location.href).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); }, () => {});

  return <>
    <header>
      <p class="brand">Last Transfer</p>
      <p class="tag">One late train can end the night for stations far down the line. Holding another train can fix that, or make it worse.</p>
    </header>
    <nav aria-label="Cases">
      {EXAMPLES.map(e => <button key={e.id} aria-pressed={tab === e.id} onClick={() => example(e.id)}><b>{e.label}</b><span>{e.note}</span></button>)}
      <button aria-pressed={tab === OWN} disabled={!feed} onClick={() => { setTab(OWN); if (tab !== OWN) pick({}); }}><b>Pick your own</b><span>Any late train, delay and hold</span></button>
    </nav>
    {tab === OWN && feed && <Picker feed={feed} draft={draft} onPick={pick} />}
    {error && <p class="error" role="alert">{error} <button onClick={() => { if (!feed) void loadFeed(); if (last.current) send(last.current); }}>Try again</button></p>}
    <main class={busy ? "busy" : ""} aria-busy={busy}>
      <section class="answer">
        {feed && r && c && b ? <>
          <h1>{answer.noConnection && r.lost.length ? "This train meets no train to hold." : someHelp ? "Holding this train does not help. Another one does." : headline(feed, c, r)}</h1>
          <Setup feed={feed} c={c} meets={holdable} lost={r.lost.length} />
          {holdable && <>
            <Bars result={r} hold={hold} best={b.kind === "none" || b.kind === "unneeded" ? undefined : b.minutes} onHold={setHold} />
            <p class="outcome" aria-live="polite">{outcome(feed, r, hold)}</p>
            <Why feed={feed} c={c} answer={answer} tried={b.kind === "none" && !someHelp ? options?.length : undefined} />
            <Change feed={feed} c={c} result={r} hold={hold} />
          </>}
          {!holdable && r.lost.length > 0 && <p class="outcome">{outcome(feed, r, 0)}</p>}
          {tab === OWN && options && options.length > 0 && <Held feed={feed} options={options} now={c.connection} onPick={connect} />}
        </> : !error && <h1 class="wait">Checking the last trains…</h1>}
        {progress && <p class="progress" role="status">Trying each connecting train: {progress[0]} of {progress[1]}</p>}
      </section>
      <section class="picture" aria-label="Stations">
        {feed && r && c && <>
          {view!.length > 1 && <div class="groups" role="group" aria-label="Station to show">
            {view!.slice(0, 8).map(g => <button key={g.station} aria-pressed={g === group} onClick={() => setFocus(g.station)}>
              {g.dir} {name(feed, g.station)} {g.cut > 0 && <b>{g.cut}</b>}</button>)}
            {view!.length > 8 && <label>More <select value={view!.indexOf(group!) >= 8 ? group!.station : ""} onChange={e => setFocus(e.currentTarget.value)}>
              <option value="" disabled>{view!.length - 8} stations</option>
              {view!.slice(8).map(g => <option value={g.station}>{g.dir} {name(feed, g.station)}: {g.cut}</option>)}</select></label>}
          </div>}
          <Network feed={feed} c={c} group={group} showHeld={holdable} />
          {group && <Names feed={feed} group={group} />}
        </>}
      </section>
    </main>
    {feed && r && c && <Details feed={feed} answer={answer} hold={hold} verified={verified} onVerify={() => send({ kind: "verify", case: c })}
      onCutoff={earliest => pick({ earliest })} onCopy={copy} copied={copied} />}
    <footer>From the published timetable for {longDate(draft.date)}. The delay is an example. BART may already hold trains in practice.</footer>
  </>;
}

function Setup({ feed, c, meets, lost }: { feed: Feed; c: Case; meets: boolean; lost: number }) {
  const v = feed.trips[c.late.trip].visits, at = name(feed, stationAt(feed, c.late)), first = c.late.seq === v[0][0];
  return <p class="setup">The {clockTime(v[0][3])} train from {name(feed, feed.platforms[v[0][1]])} to {name(feed, lastStation(feed, c.late.trip))} runs <strong>{c.late.minutes} min late</strong>,
    starting at {at}{first ? ", its first stop" : ""}. {meets
      ? <>At {name(feed, stationAt(feed, c.connection.to))} it meets {trainName(feed, c)}.</>
      : !lost && "Every journey that starts after the cutoff still has a way through."}</p>;
}

function Why({ feed, c, answer, tried }: { feed: Feed; c: Case; answer: Answer; tried?: number }) {
  const r = answer.result, need = r.leastHoldForTransfer, enough = r.leastHoldForNetwork, m = answer.missed ?? [];
  const parts: string[] = tried ? [`All ${tried} possible changes to another train were tried. No hold of 1 to 5 minutes brings any pair back.`] : [];
  if (need && enough && enough < need) parts.push(`The change at ${name(feed, stationAt(feed, c.connection.to))} needs ${need} minutes, but ${enough} is enough: every lost pair has a way through by another change.`);
  if (m.length) parts.push(`Why not ${m[0].minutes}? Held that long, the ${name(feed, lastStation(feed, c.connection.to.trip))} train misses ${m.map(x => `the last ${name(feed, x.train)} train at ${name(feed, x.station)}`).join(" and ")}.`);
  return parts.length ? <p class="why">{parts.join(" ")}</p> : null;
}

function Names({ feed, group }: { feed: Feed; group: ReturnType<typeof groups>[number] }) {
  const list = (s: string) => group.others.filter(o => o.state === s).map(o => name(feed, o.station)).sort();
  const row = (s: string, title: string) => { const l = list(s); return l.length > 0 && <div class={s}><dt>{title} <b>{l.length}</b></dt><dd>{l.join(", ")}</dd></div>; };
  const who = name(feed, group.station);
  const no = group.dir === "from" ? `Cannot be reached from ${who}` : `Cannot reach ${who}`;
  return <dl class="names">{row("lost", no)}{row("new", `${no}, because of the hold`)}{row("back", group.dir === "from" ? `Back within reach of ${who}` : `Can reach ${who} again`)}</dl>;
}

function Picker({ feed, draft, onPick }: { feed: Feed; draft: Case; onPick: (c: Partial<Omit<Case, "connection">>) => void }) {
  const range = dateRange(feed), trips = lateTrips(feed, draft.date, draft.earliest), visits = feed.trips[draft.late.trip]?.visits ?? [];
  const [minutes, setMinutes] = useState(draft.late.minutes);
  useEffect(() => setMinutes(draft.late.minutes), [draft.late.minutes]);
  const late = draft.late;
  return <form class="picker" onSubmit={e => e.preventDefault()}>
    <label>Night of <input type="date" value={draft.date} min={range.min} max={range.max} required
      onChange={e => { const d = e.currentTarget; if (d.validity.valid && d.value) onPick({ date: d.value }); }} /></label>
    <label class="wide">Late train <select value={late.trip} onChange={e => onPick({ late: { ...late, trip: e.currentTarget.value, seq: feed.trips[e.currentTarget.value].visits[0][0] } })}>
      {trips.map(t => <option key={t.id} value={t.id}>{clockTime(t.departs)} {name(feed, t.from)} to {name(feed, t.to)}</option>)}</select></label>
    <label>Delay starts at <select value={late.seq} onChange={e => onPick({ late: { ...late, seq: +e.currentTarget.value } })}>
      {visits.slice(0, -1).map((v, i) => <option key={v[0]} value={v[0]}>{name(feed, feed.platforms[v[1]])}{i ? "" : " (first stop)"}</option>)}</select></label>
    <label>Delay: {minutes} min <input type="range" min={1} max={15} value={minutes} onInput={e => setMinutes(+e.currentTarget.value)}
      onChange={e => onPick({ late: { ...late, minutes: +e.currentTarget.value } })} /></label>
  </form>;
}

function Held({ feed, options, now, onPick }: { feed: Feed; options: NonNullable<Answer["options"]>; now: Connection; onPick: (c: Connection) => void }) {
  const key = (x: Connection) => `${x.from.seq}/${x.to.trip}/${x.to.seq}`;
  const says = (o: (typeof options)[number]) => o.kind === "none" ? "no hold helps" : `${o.minutes} min brings back ${o.rescued}${o.newLosses ? `, loses ${o.newLosses}` : ""}`;
  return <label class="held">Train to hold. We tried {options.length}; the best is first.
    <select value={key(now)} onChange={e => onPick(options.find(o => key(o.connection) === e.currentTarget.value)!.connection)}>
      {options.map(o => { const e = o.connection.to; return <option key={key(o.connection)} value={key(o.connection)}>
        {name(feed, lastStation(feed, e.trip))} train, {clockTime(visitAt(feed, e)[3])} at {name(feed, stationAt(feed, e))}: {says(o)}</option>; })}
    </select></label>;
}

const CUTOFFS = ["23:30", "23:45", "24:00", "24:05", "24:10", "24:15", "24:20", "24:30", "24:45"];
function Details({ feed, answer, hold, verified, onVerify, onCutoff, onCopy, copied }: {
  feed: Feed; answer: Answer; hold: number; verified?: string; onVerify: () => void; onCutoff: (e: string) => void; onCopy: () => void; copied: boolean;
}) {
  const { case: c, result: r } = answer, [h, m] = c.earliest.split(":").map(Number), now = at(r, hold);
  const cutoff = clockTime(h * 3600 + m * 60), list = (p: string[]) => p.map(x => x.split(">").map(s => name(feed, s)).join(" to ")).join("; ") || "None";
  return <section class="details">
    <h2>Check this answer</h2>
    <div class="actions"><button onClick={onVerify}>Run it again on the whole timetable</button><button onClick={onCopy}>{copied ? "Link copied" : "Copy a link to this case"}</button>
      {verified && <span role="status">{verified}</span>}</div>
    <details open><summary>What is counted</summary>
      <p>Ordered station pairs, from one station to another, never riders. A pair is lost when no train or change of trains still makes the journey that night.
        Only journeys that start at <strong>{cutoff}</strong> or later by the timetable count.</p>
      <p>{r.scheduledReachable.toLocaleString("en-GB")} pairs have a journey after {cutoff} when every train is on time. With this delay, {r.delayedReachable.toLocaleString("en-GB")} do.</p>
      <label>Count journeys from <select value={c.earliest} onChange={e => onCutoff(e.currentTarget.value)}>
        {CUTOFFS.map(t => { const [a, b] = t.split(":").map(Number); return <option value={t}>{clockTime(a * 3600 + b * 60)}</option>; })}</select></label></details>
    <details><summary>Rules the calculation follows</summary>
      <p>Changing on the same platform needs no time. Another platform needs 1 minute, or longer where the timetable says so: 4 minutes between the airport train and the main platforms at Coliseum. Every route that night is allowed, not only the change shown.</p>
      <p>The delay stays the same to the end of the late train's run. The held train leaves the hold station late and stays that late to the end of its run. Trains do not make up time.</p></details>
    <details><summary>Every pair, with {hold ? `a ${hold}-minute hold` : "no hold"}</summary>
      <h3>Lost: {now.still.length}</h3><p>{list(now.still)}</p>
      {hold > 0 && <><h3>Back: {now.back.length}</h3><p>{list(now.back)}</p><h3>Newly lost: {now.fresh.length}</h3><p>{list(now.fresh)}</p></>}</details>
    <details><summary>Input and source</summary>
      <pre>{JSON.stringify(scenario(c), null, 1)}</pre>
      <p>Timetable archive SHA-256 <code>{feed.sha256}</code>. The files, licence and receipt are in <a href="/data/SOURCE.md">SOURCE.md</a>. Your browser worked this out in {Math.max(1, Math.round(answer.ms))} ms; nothing was sent to a server.
        Last Transfer is independent and not endorsed by the transit agency.</p></details>
  </section>;
}
