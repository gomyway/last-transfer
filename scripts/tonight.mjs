// node scripts/tonight.mjs [OUTDIR]: tries "Use tonight's trains, live" in the built app in Chrome.
// The clock and BART's replies are set by this script, so every case can be repeated at any hour. REAL=1 adds one request to BART itself.
import { mkdirSync } from "node:fs";
import puppeteer from "puppeteer-core";
import { preview } from "vite";
const out = process.argv[2]; if (out) mkdirSync(out, { recursive: true });
const server = process.env.SITE ? { close() {} } : await preview({ preview: { port: 4395 }, logLevel: "error" }), url = process.env.SITE ?? "http://localhost:4395/";
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const wait = ms => new Promise(r => setTimeout(r, ms)); let bad = 0;
const check = (name, ok, seen = "") => { if (!ok) bad++; console.log(ok ? "ok  " : "FAIL", name, "|", String(seen).slice(0, 260)); };
const row = (abbreviation, destination, minutes, delay, cancelflag = "0") => ({ abbreviation, destination, estimate: [{ minutes: String(minutes), delay: String(delay), cancelflag }] });
/** What the board says at a moment. `time` is Pacific time, as BART writes it. */
const board = (date, time, etd) => JSON.stringify({ root: { date, time, station: [{ abbr: "X", ...(etd ? { etd } : { message: { error: "Updates are temporarily unavailable." } }) }] } });
const done = p => p.waitForFunction(() => { const r = document.querySelector(".reply"), b = document.querySelector(".board"); return !r.classList.contains("busy") && !/Looking|Trying every/.test(r.textContent) && !(b && /Asking BART/.test(b.textContent)); }, { timeout: 15000 }).then(() => wait(100));
async function open({ at, reply, width = 1280 }) {
  const p = await browser.newPage(), said = [], asked = []; p.said = said; p.asked = asked; p.reply = reply;
  p.on("console", m => ["error", "warn"].includes(m.type()) && said.push(m.text())); p.on("pageerror", e => said.push(e.message));
  if (at) await p.evaluateOnNewDocument(t => { const D = Date, gap = D.parse(t) - D.now(); window.Date = class extends D { constructor(...a) { if (a.length) super(...a); else super(D.now() + gap); } static now() { return D.now() + gap; } }; }, at);
  if (reply) { await p.setRequestInterception(true); p.on("request", r => { if (!r.url().startsWith("https://api.bart.gov")) return r.continue(); asked.push(r.url());
    const x = p.reply; x === "down" ? r.abort() : r.respond({ status: x.status ?? 200, headers: { "access-control-allow-origin": "*" }, contentType: "application/json", body: x.body ?? x }); }); }
  await p.setViewport({ width, height: 844 }); await p.goto(url); await p.waitForSelector(".outcome"); await p.waitForSelector("#ride-title"); await p.$eval("#ride-title", e => e.scrollIntoView()); await wait(200); await done(p);
  return p;
}
const press = async (p, sel = ".tonight .primary") => { await p.click(sel); await wait(80); await done(p); };
const text = (p, s) => p.$eval(s, e => e.textContent).catch(() => "nothing"), title = p => text(p, ".reply h3");
const shot = async (p, name) => { if (out) await (await p.$(".ride")).screenshot({ path: `${out}/${name}.png` }); };
const NIGHT = "2026-12-27T08:09:00Z", late7 = board("12/27/2026", "12:09:00 AM PST", [row("COLS", "Coliseum", 13, 420)]);

let p = await open({ at: NIGHT, reply: late7 });
check("nothing is asked of BART before the button is pressed", !p.asked.length, p.asked);
await press(p); const head = await text(p, ".tonight h3");
check("1 airport at 12:09 a.m.: tonight is still Saturday the 26th", /Saturday 26 December 2026: the last train from Oakland Airport that gets you to Downtown Berkeley leaves at 12:15 a\.m\./.test(head), head);
check("  the board shows the train, 7 minutes late", /Coliseum.*in 13 min.*7 min late/.test(await text(p, ".board")), await text(p, ".board"));
check("  one request, with the station and nothing else", p.asked.length === 1 && /orig=OAKL&key=[\w-]+&json=y$/.test(p.asked[0]), p.asked);
await press(p, ".board li button"); check("  its delay is taken over", /7 minutes late/.test(await text(p, ".howlate label")) && /^No\. You miss/.test(await title(p)), await title(p));
check("  the request names tonight's train", /12:15 a\.m\. train from Oakland Airport, 7 minutes late/.test(await text(p, ".cando blockquote")), await text(p, ".cando blockquote"));
check("  no way to the desk, which does not have tonight's timetable", !/does to everyone else/.test(await text(p, ".cando")));
await shot(p, "tonight-1280");
p.reply = board("12/27/2026", "12:09:00 AM PST", [row("COLS", "Coliseum", 6, 0)]); await press(p, ".board > button"); await press(p, ".board li button");
check("2 the same train on time", /on time/.test(await text(p, ".board")) && /^Yes/.test(await title(p)), await title(p));
for (const [name, reply, want] of [
  ["3 more than 15 minutes late", board("12/27/2026", "12:09:00 AM PST", [row("COLS", "Coliseum", 26, 1200)]), /20 min late.*tries up to 15/],
  ["4 cancelled", board("12/27/2026", "12:09:00 AM PST", [row("COLS", "Coliseum", 6, 0, "1")]), /cancelled/],
  ["5 a train we do not know", board("12/27/2026", "12:09:00 AM PST", [row("ZZZZ", "Yard", 6, 0)]), /None of these|could not match/],
  ["6 the board is two hours old", board("12/26/2026", "10:01:00 PM PST", [row("COLS", "Coliseum", 6, 0)]), /last updated at 10:01 p\.m\./],
  ["7 no trains listed", board("12/27/2026", "12:09:00 AM PST"), /lists no train/], ["8 BART answers with an error", { status: 500, body: "{}" }, /did not answer/],
  ["9 BART answers with a web page", "<html>", /did not answer/], ["10 no connection", "down", /did not answer/], ["11 markup in a name is shown as text", board("12/27/2026", "12:09:00 AM PST", [row("COLS", "<img src=x>", 6, 0)]), /<img src=x>/]]) {
  p.reply = reply; await press(p, ".board > button"); const t = await text(p, ".board"); check(name, want.test(t) && !/undefined|NaN/.test(t) && /^(Yes|No)/.test(await title(p)), t); }
p.reply = board("12/27/2026", "12:09:00 AM PST", [row("DALY", "Daly City", 3, 0)]); await p.select(".journey label:nth-of-type(1) select", "DUBL"); await wait(100); await done(p);
check("12 another station asks BART again", /orig=DUBL/.test(p.asked.at(-1)) && /from Dublin/.test(await text(p, ".tonight h3")), await text(p, ".tonight h3"));
await p.select(".journey label:nth-of-type(2) select", "DUBL"); await wait(200); check("13 the same station twice", /already there/.test(await title(p)), await title(p));
await p.close();
for (const [name, at, want] of [["14 noon", "2026-12-26T20:00:00Z", /26 December/], ["15 New Year's Eve", "2027-01-01T07:55:00Z", /31 December/], ["16 last night of the old timetable", "2027-01-11T08:00:00Z", /10 January/], ["17 first night of the new one", "2027-01-12T07:40:00Z", /11 January/], ["18 a summer night", "2027-07-02T06:45:00Z", /1 July/], ["19 after the last train, 2 a.m.", "2026-12-27T10:00:00Z", /26 December/]]) {
  p = await open({ at, reply: "down" }); await press(p); const h = await text(p, ".tonight h3"); check(name, want.test(h) && /leaves at/.test(h) && /^(Yes|No)/.test(await title(p)), h + " / " + await title(p)); if (name[1] === "9") check("  it says so", /over an hour ago/.test(await text(p, ".tonight"))); await p.close(); }
p = await open({ at: "2027-09-01T07:00:00Z", reply: "down" }); check("20 after the timetable ends", /ended on Sunday 8 August 2027/.test(await text(p, ".tonight")) && /^No/.test(await title(p)), await text(p, ".tonight")); await p.close();
p = await open({ at: NIGHT, reply: late7, width: 390 }); await shot(p, "before-390"); await press(p); await press(p, ".board li button"); await shot(p, "tonight-390");
check("390 px: no sideways scroll", await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); check("390 px: buttons are at least 44 px high", await p.$$eval(".tonight button", b => b.every(x => x.getBoundingClientRect().height >= 44)), await p.$$eval(".tonight button", b => b.map(x => x.getBoundingClientRect().height)));
await p.setViewport({ width: 320, height: 640 }); await wait(200); check("320 px: no sideways scroll", await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); check("no console errors", !p.said.length, p.said); await p.close();
if (process.env.REAL) { p = await open({}); await press(p); check("BART itself answers this page", !/did not answer/.test(await text(p, ".board")) && !p.said.length, await text(p, ".board") + p.said); await shot(p, "real-1280"); await p.close(); }
await browser.close(); await server.close(); process.exit(bad ? 1 : 0);
