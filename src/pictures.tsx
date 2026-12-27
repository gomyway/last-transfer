import type { ComponentChildren } from "preact";
import type { Feed } from "./last-transfer/engine.ts";
import { type Group, type Result, at } from "./last-transfer/answer.ts";
import { type Case, clockTime, lastStation, name, stationAt } from "./last-transfer/timetable.ts";
import { type Drawing, drawing, px as place } from "./map.ts";
import type { Net } from "./last-transfer/nets.ts";

/** Pairs cut off at each hold. It is both the chart and the control. */
export function Bars({ result, hold, best, onHold }: { result: Result; hold: number; best?: number; onHold: (m: number) => void }) {
  const all = [0, 1, 2, 3, 4, 5].map(m => at(result, m)), max = Math.max(1, ...all.map(a => a.cut));
  const h = (n: number) => `${(n / max) * 100}%`;
  return <fieldset class="bars">
    <legend>Station pairs left dark, by length of hold</legend>
    {all.map((a, m) => <label key={m} class={m === best ? "best" : ""}>
      <input type="radio" name="hold" checked={hold === m} onChange={() => onHold(m)}
        aria-label={`${m ? `Hold ${m} minutes` : "No hold"}: ${a.cut} pairs left dark, ${a.fresh.length} of them because of the hold`} />
      <span class="col"><b>{a.cut}</b><i class="fresh" style={{ height: h(a.fresh.length) }} /><i class="still" style={{ height: h(a.still.length) }} /></span>
      <span class="min">{m ? `${m} min` : "No hold"}</span>
    </label>)}
    <p class="key"><span class="still">dark from the delay</span>{all.some(a => a.fresh.length) && <span class="fresh">dark from the hold</span>}</p>
  </fieldset>;
}

/** The change itself: late train in, walk, held train out. One line says how it ends; the drawing opens with a press. */
export function Change({ feed, c, result, hold, children }: { feed: Feed; c: Case; result: Result; hold: number; children?: ComponentChildren }) {
  const t = hold ? result.holds.find(h => h.minutes === hold)!.namedTransfer : result.delayedTransfer;
  const planned = result.scheduledTransfer, ready = t.arrival + t.walkSeconds, slack = Math.floor(t.slackSeconds / 60);
  const from = Math.min(planned.arrival, planned.departure) - 60, to = Math.max(ready, result.delayedTransfer.departure + 300) + 60;
  const x = (s: number) => 10 + ((s - from) / (to - from)) * 440;
  const held = name(feed, lastStation(feed, c.connection.to.trip)), s = t.walkSeconds % 60, walk = [t.walkSeconds >= 60 && `${Math.floor(t.walkSeconds / 60)} min`, s && `${s} s`].filter(Boolean).join(" ");
  return <details class="change">
    <summary>The change at {name(feed, stationAt(feed, c.connection.to))}: <strong class={t.makes ? "ok" : "no"}>{t.makes ? (slack ? `made with ${slack} min to spare` : "just made") : `missed by ${-slack} min`}</strong></summary>
    <svg viewBox="0 0 460 62" aria-hidden="true">
      <line x1={x(planned.arrival)} x2={x(t.arrival)} y1="14" y2="14" class="delay" />
      <circle cx={x(planned.arrival)} cy="14" r="4" class="plan" /><circle cx={x(t.arrival)} cy="14" r="5" class="dot" />
      {t.walkSeconds > 0 && <line x1={x(t.arrival)} x2={x(ready)} y1="14" y2="14" class="walk" />}
      <line x1={x(ready)} x2={x(ready)} y1="6" y2="54" class="ready" />
      <line x1={x(planned.departure)} x2={x(t.departure)} y1="46" y2="46" class="delay" />
      <circle cx={x(planned.departure)} cy="46" r="4" class="plan" /><circle cx={x(t.departure)} cy="46" r="5" class={t.makes ? "dot ok" : "dot no"} />
    </svg>
    <p>Late train in at {clockTime(t.arrival)}{walk ? `, plus ${walk} to change platform` : ""}; {held} train out at {clockTime(t.departure)}{hold ? ` after the hold.` : ""}</p>
    {children}
  </details>;
}

export type Lamp = "here" | "lit" | "lost" | "new" | "back" | "shut";
/** A lamp is lit only if the engine finds a journey. "shut" had none even with every train on time. */
export function lamps(group: Group, closed: string[] | undefined): (s: string) => Lamp {
  const state = new Map(group.others.map(o => [o.station, o.state])), shut = new Set(closed);
  return s => s === group.station ? "here" : state.get(s) ?? (!closed || shut.has(s) ? "shut" : "lit");
}
const DARK = new Set<Lamp>(["lost", "new", "shut"]);
export const lampOff = (l: Lamp) => DARK.has(l);

/** The network at night: one lamp per station. Without a group it is the unlit drawing used while loading or after an error. */
export function Network({ net, feed, c, group, closed, showHeld }: { net: Net; feed?: Feed; c?: Case; group?: Group; closed?: string[]; showHeld?: boolean }) {
  const d: Drawing = drawing(net), VIEW = d.view, px = (s: string) => place(d, s);
  const ready = feed && c && group, lamp = ready ? lamps(group, closed) : () => "shut" as Lamp;
  const run = (trip: string, seq: number) => feed!.trips[trip].visits.filter(v => v[0] >= seq).map(v => px(feed!.platforms[v[1]]).join(",")).join(" ");
  const change = ready && showHeld ? stationAt(feed, c.connection.to) : undefined, [ox, oy] = px(change ?? group?.station ?? d.middle);
  // The lamps in words, for those who do not see them.
  const says = (state: string, what: string) => { const l = group!.others.filter(o => o.state === state).map(o => name(feed!, o.station)).sort(); return l.length ? `${what}, ${group!.dir === "from" ? "from" : "to"} ${name(feed!, group!.station)}: ${l.join(", ")}. ` : ""; };
  // Lamps change in order of distance from the change, so the light travels down the line.
  const after = (s: string) => ({ transitionDelay: `${Math.round(Math.hypot(px(s)[0] - ox, px(s)[1] - oy) * .9)}ms` });
  return <figure class={`map${ready ? "" : " unlit"}`}>
    <svg viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}`} role="img" aria-label={ready ? `Map of the stations. ${says("lost", "Dark")}${says("new", "Dark because of the hold")}${says("back", "Lit again")}` : "Map of the stations, all dark"}>
      <defs><radialGradient id="glow"><stop offset="0" class="g0" /><stop offset=".35" class="g1" /><stop offset="1" class="g2" /></radialGradient></defs>
      {d.links.map(([a, b]) => <line key={a + b} x1={px(a)[0]} y1={px(a)[1]} x2={px(b)[0]} y2={px(b)[1]} class={`track${lampOff(lamp(a)) || lampOff(lamp(b)) ? "" : " on"}`} style={after(a)} />)}
      {ready && showHeld && <polyline points={run(c.connection.to.trip, c.connection.to.seq)} class="held-run" />}
      {ready && <polyline points={run(c.late.trip, c.late.seq)} class="late-run" />}
      {Object.keys(d.spots).map(s => {
        const [x, y] = px(s), l = lamp(s), side = d.spots[s][2];
        const gap = s === change ? 23 : 15, dx = side === "r" ? gap : side === "l" ? -gap : 0, dy = side === "t" ? -17 : side === "b" ? 32 : 5;
        return <g key={s} class={`stop ${d.main.has(s) || s === change ? "main " : ""}${l}`} style={after(s)}>
          <circle cx={x} cy={y} r="30" class="glow" />
          {s === change && <circle cx={x} cy={y} r="17" class="meet" />}
          {l === "here" ? <rect x={x - 9} y={y - 9} width="18" height="18" rx="3" /> : <circle cx={x} cy={y} r={l === "shut" ? 3.5 : 7.5} class="lamp" />}
          {l === "new" && <path d={`M${x - 11} ${y - 11}l22 22m0 -22l-22 22`} />}
          {feed && <text x={x + dx} y={y + dy} text-anchor={side === "r" ? "start" : side === "l" ? "end" : "middle"}>{name(feed, s)}</text>}
        </g>;
      })}
    </svg>
    {ready && <figcaption><span class="k-here">{group.dir === "from" ? "you start here" : "you end here"}</span><span class="k-lit">lit: still a way there</span>{group.others.some(o => o.state === "lost") && <span class="k-lost">dark: cut off</span>}
      {group.others.some(o => o.state === "new") && <span class="k-new">dark because of the hold</span>}
      {!!closed?.length && <span class="k-shut">no journey even on time</span>}
      <span class="k-late">late train</span>{showHeld && <><span class="k-held">held train</span><span class="k-meet">where they meet</span></>}</figcaption>}
  </figure>;
}
