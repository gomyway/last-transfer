import { useEffect, useState } from "preact/hooks";
import type { Ride } from "./last-transfer/rider.ts";
import { apart, type Board, boardUrl, minutesLate, onBoard, pacific, readBoard, sameTrain } from "./last-transfer/live.ts";
import { clockTime, longDate } from "./last-transfer/timetable.ts";

const mins = (n: number) => `${n} minute${n === 1 ? "" : "s"}`;
/** Tonight's last way home, and the live board of the station the visitor starts from. Nothing is asked of BART before the button is pressed. */
export function Tonight({ on, until, from, fromName, toName, endName, r, instead, moved, simulated, onInstead, onBack, onStart, onTrain }: { on: boolean; /** The last night of the timetable. */ until: string; from: string; fromName: string; toName: string; endName: (s: string) => string; r?: Ride | null; /** The name of the station the live side starts at instead of the airport, or nothing. */ instead?: string; /** It has done so. */ moved: boolean; simulated: boolean; onInstead: () => void; onBack: () => void; onStart: () => void; onTrain: (trip: string, minutes: number, onTheBoard: boolean) => void }) {
  const [board, setBoard] = useState<Board | "asking" | "failed">(), [turn, setTurn] = useState(0), [mine, setMine] = useState<string>();
  useEffect(() => {
    if (!on || !onBoard(from)) return;
    const stop = new AbortController(), late = setTimeout(() => stop.abort(), 10000);
    let gone = false;
    setBoard("asking"); setMine(undefined);
    fetch(boardUrl(from), { signal: stop.signal, credentials: "omit" }).then(x => { if (!x.ok) throw Error(String(x.status)); return x.json(); })
      .then(x => { const b = readBoard(x); if (!gone) setBoard(b); }).catch(() => { if (!gone) setBoard("failed"); }).finally(() => clearTimeout(late));
    return () => { gone = true; clearTimeout(late); stop.abort(); };
  }, [on, from, turn]);
  const now = pacific(new Date());
  if (now.date > until) return <p class="tonight">This timetable ended on {longDate(until)}, so it cannot answer for tonight.</p>;
  if (!on) return <div class="tonight"><button type="button" class="primary" onClick={() => { setTurn(turn + 1); onStart(); }}>Use tonight's trains, live</button>
    <p>Finds your last way home tonight and asks BART how late the trains at your station are. BART is sent the station, nothing else, and only when you press.{instead ? ` It starts at ${instead}: BART's live board does not cover ${fromName}.` : ""}</p></div>;
  const last = r?.trains.at(-1), gone = last ? Math.floor((now.at - last.departs) / 60) : 0;
  const live = typeof board === "object" ? board : undefined, old = live && apart(live.time, now) > 5;
  const rows = live && !old ? live.trains.slice(0, 6).map(x => ({ x, train: r ? sameTrain(live, x, r.trains) : undefined })) : [];
  return <div class="tonight on">
    {moved && <p>BART's live board does not cover Oakland Airport, so this starts at {fromName}. Choose your own station below. <button type="button" class="link" onClick={onBack}>Back to the airport example</button></p>}
    <h3>{longDate(now.date)}: {last ? <>the last train from {fromName} that gets you to {toName} leaves at {clockTime(last.departs).replace(/\.$/, "")}.</> : r === null ? "no late train makes this journey." : "looking…"}</h3>
    {last && gone > 0 && <p>That was {gone < 60 ? `${mins(gone)} ago` : "over an hour ago"} by the timetable.{gone <= 15 ? " If it is late, it may still be coming." : ""}</p>}
    {r && !mine && simulated && <p>Below is what happens if your train runs {mins(r.ask.minutes)} late: a simulated delay, until you pick your train here or move the slider.</p>}
    <div class="board" aria-live="polite">
      {!onBoard(from) ? <><p>BART's live board does not cover {fromName}. Ask at the station how late your train is, and set the delay below.</p>
          {instead && <button type="button" onClick={onInstead}>Start at {instead}, live</button>}</>
        : board === "asking" || !board ? <p>Asking BART about {fromName}…</p>
        : board === "failed" ? <p>BART's live board did not answer. The timetable still works: set the delay yourself.</p>
        : old ? <p>BART's live board was last updated at {clockTime(live!.time.at)}, so it cannot say how late trains are now. The timetable still works: set the delay yourself.</p>
        : !rows.length ? <p>BART lists no train leaving {fromName} at {clockTime(live!.time.at).replace(/\.$/, "")}. The timetable still works: set the delay yourself.</p>
        : <><p>Leaving {fromName}, from BART's live board at {clockTime(live!.time.at)}</p>
          <ul>{rows.map(({ x, train }, i) => { const n = minutesLate(x), key = `${x.to}${i}`; return <li key={key}>
            <b>{x.name}</b><span>{x.cancelled ? "cancelled" : x.in ? `in ${x.in} min` : "leaving now"}</span><span class={n ? "late" : ""}>{x.cancelled ? "" : n ? `${n} min late` : "on time"}</span>
            {train && !x.cancelled && (n <= 15 ? <button type="button" aria-pressed={mine === key} onClick={() => { setMine(key); onTrain(train.trip, Math.max(1, n), n > 0); }}>{mine === key ? "Your train" : "I am on this one"}</button> : <span>Too late for this page: it tries up to 15 minutes</span>)}</li>; })}</ul>
          {mine && rows.some(({ x }, i) => `${x.to}${i}` === mine && !minutesLate(x)) && <p>It is on time now. The answer below is for 1 minute late, the smallest delay this page tries.</p>}
          {last && !onBoard(last.to) ? <p>BART's live board does not list trains to {endName(last.to)}, so set the delay of the {clockTime(last.departs)} yourself.</p> : !rows.some(x => x.train) && <p>{last && now.at < last.departs ? `None of these is a train after 11:30 p.m. that this page covers. Come back when you are waiting for the ${clockTime(last.departs)}${last ? ` to ${endName(last.to)}` : ""}, or try a delay below.` : "We could not match any of these to the timetable. Set the delay yourself."}</p>}</>}
      {onBoard(from) && board && board !== "asking" && <button type="button" onClick={() => setTurn(turn + 1)}>Look again</button>}
    </div>
  </div>;
}
