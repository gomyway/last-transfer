import type { Feed } from "./last-transfer/engine.ts";
import { type Group, type Result, at } from "./last-transfer/answer.ts";
import { type Case, clockTime, lastStation, name, stationAt } from "./last-transfer/timetable.ts";
import { LINKS, SPOTS } from "./map.ts";

/** Pairs cut off at each hold. It is both the chart and the control. */
export function Bars({ result, hold, best, onHold }: { result: Result; hold: number; best?: number; onHold: (m: number) => void }) {
  const all = [0, 1, 2, 3, 4, 5].map(m => at(result, m)), max = Math.max(1, ...all.map(a => a.cut));
  const h = (n: number) => `${(n / max) * 100}%`;
  return <fieldset class="bars">
    <legend>Station pairs cut off, by length of hold</legend>
    {all.map((a, m) => <label key={m} class={m === best ? "best" : ""}>
      <input type="radio" name="hold" checked={hold === m} onChange={() => onHold(m)}
        aria-label={`${m ? `Hold ${m} minutes` : "No hold"}: ${a.cut} pairs cut off, ${a.fresh.length} of them because of the hold`} />
      <span class="col"><b>{a.cut}</b><i class="fresh" style={{ height: h(a.fresh.length) }} /><i class="still" style={{ height: h(a.still.length) }} /></span>
      <span class="min">{m ? `${m} min` : "No hold"}</span>
    </label>)}
    <p class="key"><span class="still">lost to the delay</span>{all.some(a => a.fresh.length) && <span class="fresh">lost to the hold</span>}</p>
  </fieldset>;
}

/** The change itself: late train in, walk, held train out. */
export function Change({ feed, c, result, hold }: { feed: Feed; c: Case; result: Result; hold: number }) {
  const t = hold ? result.holds.find(h => h.minutes === hold)!.namedTransfer : result.delayedTransfer;
  const planned = result.scheduledTransfer, ready = t.arrival + t.walkSeconds, slack = Math.round(t.slackSeconds / 60);
  const from = Math.min(planned.arrival, planned.departure) - 60, to = Math.max(ready, result.delayedTransfer.departure + 300) + 60;
  const x = (s: number) => 10 + ((s - from) / (to - from)) * 440;
  const held = name(feed, lastStation(feed, c.connection.to.trip)), walk = t.walkSeconds / 60;
  return <figure class="change">
    <figcaption>The change at {name(feed, stationAt(feed, c.connection.to))}: <strong class={t.makes ? "ok" : "no"}>{t.makes ? (slack ? `made with ${slack} min to spare` : "just made") : `missed by ${-slack} min`}</strong></figcaption>
    <svg viewBox="0 0 460 62" aria-hidden="true">
      <line x1={x(planned.arrival)} x2={x(t.arrival)} y1="14" y2="14" class="delay" />
      <circle cx={x(planned.arrival)} cy="14" r="4" class="plan" /><circle cx={x(t.arrival)} cy="14" r="5" class="dot" />
      {t.walkSeconds > 0 && <line x1={x(t.arrival)} x2={x(ready)} y1="14" y2="14" class="walk" />}
      <line x1={x(ready)} x2={x(ready)} y1="6" y2="54" class="ready" />
      <line x1={x(planned.departure)} x2={x(t.departure)} y1="46" y2="46" class="delay" />
      <circle cx={x(planned.departure)} cy="46" r="4" class="plan" /><circle cx={x(t.departure)} cy="46" r="5" class={t.makes ? "dot ok" : "dot no"} />
    </svg>
    <p>Late train in at {clockTime(t.arrival)}{walk ? `, plus ${walk} min to change platform` : ""}; {held} train out at {clockTime(t.departure)}{hold ? ` after the hold.` : ""}</p>
  </figure>;
}

const U = 46, V = 38;
const px = (s: string) => [SPOTS[s][0] * U, SPOTS[s][1] * V] as const;
const MAIN = new Set(["RICH", "ANTC", "DUBL", "BERY", "MLBR", "MCAR", "EMBR"]);
export function Network({ feed, c, group, showHeld }: { feed: Feed; c: Case; group?: Group; showHeld: boolean }) {
  const state = new Map(group?.others.map(o => [o.station, o.state]));
  const run = (trip: string, seq: number) => feed.trips[trip].visits.filter(v => v[0] >= seq).map(v => px(feed.platforms[v[1]]).join(",")).join(" ");
  const change = showHeld ? stationAt(feed, c.connection.to) : undefined;
  const order = Object.keys(SPOTS).sort((a, b) => +state.has(a) - +state.has(b));
  return <figure class="map">
    <svg viewBox={`-46 -42 ${17.9 * U + 60} ${20.8 * V + 66}`} role="img" aria-label="Map of the stations. The same information is listed in words below it.">
      {LINKS.map(([a, b]) => <line key={a + b} x1={px(a)[0]} y1={px(a)[1]} x2={px(b)[0]} y2={px(b)[1]} class="track" />)}
      {showHeld && <polyline points={run(c.connection.to.trip, c.connection.to.seq)} class="held-run" />}
      <polyline points={run(c.late.trip, c.late.seq)} class="late-run" />
      {order.map(s => {
        const [x, y] = px(s), st = state.get(s), here = s === group?.station, side = SPOTS[s][2];
        const gap = s === change ? 23 : 15, dx = side === "r" ? gap : side === "l" ? -gap : 0, dy = side === "t" ? -17 : side === "b" ? 32 : 5;
        return <g key={s} class={`stop ${MAIN.has(s) ? "main " : ""}${here ? "here" : st ?? ""}`}>
          {s === change && <circle cx={x} cy={y} r="17" class="meet" />}
          {here ? <rect x={x - 9} y={y - 9} width="18" height="18" rx="3" /> : <circle cx={x} cy={y} r={st ? 8.5 : 5} />}
          {st === "new" && <path d={`M${x - 4} ${y - 4}l8 8m0 -8l-8 8`} />}
          <text x={x + dx} y={y + dy} text-anchor={side === "r" ? "start" : side === "l" ? "end" : "middle"}>{name(feed, s)}</text>
        </g>;
      })}
    </svg>
    <figcaption><span class="k-late">late train</span>{showHeld && <><span class="k-held">held train</span><span class="k-meet">where they meet</span></>}
      {group && <span class="k-here">{group.dir === "from" ? "starting" : "ending"} station</span>}<span class="k-lost">cut off</span><span class="k-back">back</span></figcaption>
  </figure>;
}
