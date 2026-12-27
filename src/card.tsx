import { useEffect, useRef, useState } from "preact/hooks";
import type { Feed } from "./last-transfer/engine.ts";
import { type Group, type Result, at, groups } from "./last-transfer/answer.ts";
import { type Case, clockTime, lastStation, longDate, name, stationAt } from "./last-transfer/timetable.ts";
import type { Net } from "./last-transfer/nets.ts";
import { lampOff, lamps } from "./pictures.tsx";
import { drawing, px as place } from "./map.ts";

const W = 1200, INK = "#0e141b", CREAM = "#f6ecd9", SOFT = "#aab5bf", LAMP = "#ffc963", RED = "#ff7f68", F = "Overpass, Arial, sans-serif";
type Props = { net: Net; feed: Feed; c: Case; result: Result; title: string; group: Group; closed?: string[]; /** Where the delay comes from, in brackets, and as a sentence. */ from: [string, string]; meets: boolean; holds: number[] };

function draw(ctx: CanvasRenderingContext2D, { net, feed, c, result, title, group, closed, from, meets, holds }: Props) {
  const d = drawing(net), VIEW = d.view, px = (s: string) => place(d, s);
  const text = (s: string, x: number, y: number, font: string, fill: string, width = 9999, line = 0, align: CanvasTextAlign = "left") => {
    ctx.font = `${font} ${F}`; ctx.fillStyle = fill; ctx.textAlign = align;
    let row = "";
    for (const w of s.split(" ")) { if (row && ctx.measureText(row + " " + w).width > width) { ctx.fillText(row, x, y); y += line; row = w; } else row = row ? row + " " + w : w; }
    ctx.fillText(row, x, y); return y;
  };
  const shown = meets ? [0, ...holds] : [0], gap = 40, wide = Math.min(560, (W - 120 - gap * (shown.length - 1)) / shown.length), k = wide / VIEW.w;
  // The headline fits on one line if it can; otherwise it breaks into two even lines.
  const size = [68, 64, 60, 56].find(n => { ctx.font = `800 ${n}px ${F}`; return ctx.measureText(title).width <= W - 120; });
  if (!size) ctx.font = `800 64px ${F}`;
  const twoLines = ctx.measureText(title).width * .58;
  const parts = title.split(/(?<=\.) /), lines = size ? [title] : parts.length === 2 ? parts : undefined; // break between sentences where there are two
  const H = Math.round((size ? 0 : 68) + 306 + VIEW.h * k + 220);
  ctx.canvas.height = H; ctx.fillStyle = INK; ctx.fillRect(0, 0, W, H);
  const v = feed.trips[c.late.trip].visits;
  text("Last Transfer", 60, 82, "800 30px", LAMP); text(longDate(c.date), W - 60, 82, "500 26px", SOFT, 9999, 0, "right");
  let y = 98;
  if (lines) for (const l of lines) y = text(l, 60, y + 68, `800 ${size ?? 64}px`, CREAM); else y = text(title, 60, 166, "800 64px", CREAM, twoLines, 68);
  y = text(`The ${clockTime(v[0][3])} train from ${name(feed, feed.platforms[v[0][1]])} runs ${c.late.minutes} min late${from[0]}.${meets ? ` It is due to meet the train to ${name(feed, lastStation(feed, c.connection.to.trip))} at ${name(feed, stationAt(feed, c.connection.to))}.` : ""}`, 60, y + 52, "400 27px", SOFT, W - 120, 36);
  const top = y + 34;
  shown.forEach((m, i) => {
    const g = groups(result, m).find(x => x.station === group.station && x.dir === group.dir) ?? { ...group, others: [], cut: 0 }, lamp = lamps(g, closed), now = at(result, m);
    const left = shown.length === 1 ? (W - wide) / 2 : 60 + i * (wide + gap), p = (s: string) => { const [a, b] = px(s); return [left + (a - VIEW.x) * k, top + (b - VIEW.y) * k] as const; };
    for (const [a, b] of d.links) { ctx.beginPath(); ctx.moveTo(...p(a)); ctx.lineTo(...p(b)); ctx.lineWidth = 3; ctx.strokeStyle = lampOff(lamp(a)) || lampOff(lamp(b)) ? "#2b3743" : "#8a7343"; ctx.stroke(); }
    for (const s of Object.keys(d.spots)) {
      const [x, z] = p(s), l = lamp(s), dot = (r: number, fill?: string, stroke?: string) => { ctx.beginPath(); ctx.arc(x, z, r, 0, 7); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 2.5; ctx.stroke(); } };
      if (!lampOff(l)) { const q = ctx.createRadialGradient(x, z, 0, x, z, 24); q.addColorStop(0, "rgba(255,201,99,.6)"); q.addColorStop(1, "rgba(255,201,99,0)"); dot(24, q as unknown as string); }
      if (l === "here") { ctx.fillStyle = CREAM; ctx.fillRect(x - 7, z - 7, 14, 14); } else if (l === "shut") dot(2.5, "#5b6976");
      else if (l === "lost" || l === "new") dot(5.5, INK, l === "new" ? RED : "#8797a6"); else dot(6, LAMP);
    }
    const x0 = left;
    text(m ? `Held ${m} minute${m > 1 ? "s" : ""}` : "Leaves on time", x0, H - 160, "700 28px", CREAM);
    text(`${now.cut} station pair${now.cut === 1 ? "" : "s"} cut off`, x0, H - 124, "500 28px", now.cut ? SOFT : LAMP);
  });
  ctx.fillStyle = "#2b3743"; ctx.fillRect(60, H - 96, W - 120, 2);
  text(`From the published timetable. ${from[1]} ${net.meeting ? `At MacArthur the last trains wait ${c.wait ? `up to ${c.wait} min` : "0 min"} here.` : "No train waits unless held."}`, 60, H - 58, "400 23px", SOFT);
  text(`Lamps: journeys ${group.dir === "from" ? "from" : "to"} ${name(feed, group.station)}, the white square. Independent; not made or endorsed by ${net.agency}.${net.meeting ? "" : " Data: MassDOT."}`, 60, H - 28, "400 21px", SOFT);
}

/** The result as one picture to keep or send. */
export function Keep(p: Props & { onCopy: () => void; copied: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null), [note, setNote] = useState("");
  const key = JSON.stringify([p.c, p.holds, p.title, p.group.station, p.closed, p.from]);
  useEffect(() => {
    let live = true; setNote("");
    const go = () => { const x = ref.current?.getContext("2d"); if (live && x) draw(x, p); };
    Promise.all(["400", "500", "700", "800"].map(w => document.fonts.load(`${w} 30px Overpass`))).then(go, go);
    return () => { live = false; };
  }, [key]);
  const file = (then: (f: File) => void) => ref.current!.toBlob(b => b ? then(new File([b], `last-transfer-${p.c.date}.png`, { type: "image/png" })) : setNote("The picture could not be made in this browser."), "image/png");
  const save = () => file(f => { const a = document.createElement("a"); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); setNote("Picture saved."); });
  const canShare = !!navigator.canShare?.({ files: [new File([""], "a.png", { type: "image/png" })] });
  const share = () => file(f => navigator.share({ files: [f], title: "Last Transfer", text: p.title, url: location.href }).catch(() => {}));
  const cut = (m: number) => at(p.result, m).cut;
  return <section class="keep">
    <div><h2>Keep this night</h2>
      <p>One picture of the answer: the stations if the train leaves on time{p.meets ? ", then the stations if it waits" : ""}. The link opens the same case, so anyone can check it.</p>
      <div class="buttons">{canShare && <button class="primary" onClick={share}>Share the picture</button>}<button class={canShare ? "" : "primary"} onClick={save}>Save the picture</button><button onClick={p.onCopy}>{p.copied ? "Link copied" : "Copy the link"}</button></div>
      <p role="status" class="note">{note}</p></div>
    <canvas ref={ref} width={W} role="img" aria-label={`${p.title} Leaves on time: ${cut(0)} station pairs cut off.${p.meets ? p.holds.map(m => ` Held ${m} min: ${cut(m)} cut off.`).join("") : ""}`} />
  </section>;
}
