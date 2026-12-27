// node --experimental-strip-types scripts/tonight.mjs [OUTDIR]: tries "Use tonight's trains, live" in the built app in Chrome.
// The clock and the replies are set by this script, so every case can be repeated at any hour. REAL=1 adds one request to BART itself.
// Every board starts from a reply BART really sent (tests/last-transfer/boards). A night board is the Coliseum reply with only its clock, and the minutes, delay and cancel mark of the Richmond train, changed.
import { mkdirSync, readFileSync } from "node:fs";
import puppeteer from "puppeteer-core";
import { preview } from "vite";
const out = process.argv[2]; if (out) mkdirSync(out, { recursive: true });
const server = process.env.SITE ? { close() {} } : await preview({ preview: { port: 4395 }, logLevel: "error" }), url = process.env.SITE ?? "http://localhost:4395/";
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const wait = ms => new Promise(r => setTimeout(r, ms)); let bad = 0;
const check = (name, ok, seen = "") => { if (!ok) bad++; console.log(ok ? "ok  " : "FAIL", name, "|", String(seen).slice(0, 260)); };
const sent = f => readFileSync(new URL(`../tests/last-transfer/boards/${f}.json`, import.meta.url), "utf8");
/** BART's own reply when it has no trains to list, for a station it does cover. */
const none = (date, time) => { const x = JSON.parse(sent("OAKL")); Object.assign(x.root, { date, time }); Object.assign(x.root.station[0], { name: "Coliseum", abbr: "COLS" }); return JSON.stringify(x); };
/** The Coliseum reply at another time of day, cut to its first Richmond train. `time` is Pacific time, as BART writes it. */
const board = (date, time, minutes, delay, change = {}, line = {}) => { const x = JSON.parse(sent("COLS")), s = x.root.station[0]; Object.assign(x.root, { date, time });
  const rich = s.etd.find(e => e.abbreviation === "RICH"); s.etd = [{ ...rich, ...line, estimate: [{ ...rich.estimate[0], minutes: String(minutes), delay: String(delay), ...change }] }]; return JSON.stringify(x); };
const done = p => p.waitForFunction(() => { const r = document.querySelector(".reply"), b = document.querySelector(".board"); return !r.classList.contains("busy") && !/Looking|Trying every/.test(r.textContent) && !(b && /Asking BART/.test(b.textContent)); }, { timeout: 15000 }).then(() => wait(100));
async function open({ at, hash, reply, width = 1280 }) {
  const p = await browser.newPage(), said = [], asked = []; p.said = said; p.asked = asked; p.reply = reply;
  p.on("console", m => ["error", "warn"].includes(m.type()) && said.push(m.text())); p.on("pageerror", e => said.push(e.message));
  if (at) await p.evaluateOnNewDocument(t => { const D = Date, gap = D.parse(t) - D.now(); window.Date = class extends D { constructor(...a) { if (a.length) super(...a); else super(D.now() + gap); } static now() { return D.now() + gap; } }; }, at);
  // Look again within 10 seconds shows the same answer, and at most 12 requests go out in a minute: each press here comes a minute later.
  await p.evaluateOnNewDocument(() => { const n = performance.now.bind(performance); window.later = 0; performance.now = () => n() + window.later; });
  if (reply) { await p.setRequestInterception(true); p.on("request", r => { if (!/^https:\/\/api(-v3)?\.(bart\.gov|mbta\.com)/.test(r.url())) return r.continue(); asked.push(r.url());
    const x = p.reply; x === "down" ? r.abort() : r.respond({ status: x.status ?? 200, headers: { "access-control-allow-origin": "*", ...x.headers }, contentType: "application/json", body: x.body ?? x }); }); }
  await p.setViewport({ width, height: 844 }); await p.goto(url + (hash ?? "")); await p.waitForSelector(".outcome"); await p.waitForSelector(".already"); await p.$eval(".already", e => { e.open = true; }); await p.$eval("#ride-title", e => e.scrollIntoView()); await wait(200); await done(p);
  return p;
}
const press = async (p, sel = ".tonight .primary") => { await p.evaluate(() => { window.later += 61000; }); await p.click(sel); await wait(80); await done(p); };
const text = (p, s) => p.$eval(s, e => e.textContent).catch(() => "nothing"), title = p => text(p, ".reply h3");
const shot = async (p, name) => { if (out) await (await p.$(".ride")).screenshot({ path: `${out}/${name}.png` }); };
const NIGHT = "2026-12-27T08:29:00Z", D = "12/27/2026", T = "12:29:00 AM PST", late7 = board(D, T, 11, 420), FROM = ".journey label:nth-of-type(1) select", TO = ".journey label:nth-of-type(2) select";
const from = async (p, s, sel = FROM) => { await p.select(sel, s); await wait(100); await done(p); };

let p = await open({ at: "2026-12-26T16:33:40Z", reply: sent("COLS") });
check("0 the example before the button: Oakland Airport, 7 minutes late, a 3-minute hold", /^No\. You miss the last Richmond train by 3 minutes\./.test(await title(p)) && await p.$eval(FROM, e => e.value) === "OAKL", await title(p));
check("  it says beforehand where the live side starts, and why", /starts at Coliseum: BART's live board does not cover Oakland Airport/.test(await text(p, ".tonight")), await text(p, ".tonight"));
await press(p); const real = await text(p, ".board");
check("1 BART's own reply, unchanged, at the minute it was sent", /at 8:33 a\.m\./.test(real) && /Daly Cityin 4 minon time/.test(real) && /Richmondin 10 min2 min late/.test(real) && await p.$$eval(".board li", l => l.length) === 6, real);
check("  in the morning none is a train this page covers, and it says when to come back", /None of these is a train after 11:30 p\.m\..*12:33 a\.m\. to Richmond/.test(real), real);
await p.close();

p = await open({ at: NIGHT, reply: late7 });
check("nothing is asked of BART before the button is pressed", !p.asked.length, p.asked);
await press(p); const head = await text(p, ".tonight h3");
check("2 the button starts at Coliseum; at 12:29 a.m. tonight is still Saturday the 26th", /Saturday 26 December 2026: the last train from Coliseum that gets you to Downtown Berkeley leaves at 12:33 a\.m\./.test(head), head);
check("  the board shows the train, 7 minutes late", /Richmond.*in 11 min.*7 min late/.test(await text(p, ".board")), await text(p, ".board"));
check("  one request, with the station and nothing else", p.asked.length === 1 && /orig=COLS&key=[\w-]+&json=y$/.test(p.asked[0]), p.asked);
await press(p, ".board li button"); check("  its delay is taken over", /7 minutes late/.test(await text(p, ".howlate label")) && /^Yes, 7 minutes later/.test(await title(p)), await title(p));
check("  a delay from the board is never called simulated", !/simulat/i.test(await text(p, ".ride")), await text(p, ".howlate label"));
check("  the message names tonight's train", /12:33 a\.m\. train from Coliseum, 7 minutes late/.test(await text(p, ".cando blockquote")), await text(p, ".cando blockquote"));
await shot(p, "tonight-1280");
p.reply = board(D, T, 4, 0); await press(p, ".board > button"); await press(p, ".board li button");
check("  the same train on time", /on time/.test(await text(p, ".board")) && /^Yes/.test(await title(p)), await title(p));
for (const [name, reply, want] of [
  ["3 more than 15 minutes late", board(D, T, 24, 1200), /20 min late.*tries up to 15/],
  ["4 cancelled", board(D, T, 4, 0, { cancelflag: "1" }), /cancelled/],
  ["5 a train we do not know", board(D, T, 4, 0, {}, { destination: "Yard", abbreviation: "ZZZZ" }), /None of these|could not match/],
  ["6 the board is two hours old", board("12/26/2026", "10:21:00 PM PST", 4, 0), /last updated at 10:21 p\.m\./],
  ["7 a station with no trains, as BART says it", none(D, T), /lists no train leaving Coliseum at 12:29 a\.m\..*Look again/], ["8 BART refuses the request, as it does", { status: 400, body: sent("refused") }, /refused the request \(error 400\).*Look again/],
  ["  the same words with status 200", sent("refused"), /did not answer/], ["  a server error", { status: 500, body: "{}" }, /refused the request \(error 500\)/],
  ["9 BART answers with a web page", "<html>", /did not answer/], ["10 the request fails: no connection", "down", /did not answer/], ["11 markup in a name is shown as text", board(D, T, 4, 0, {}, { destination: "<img src=x>" }), /<img src=x>/]]) {
  p.reply = reply; await press(p, ".board > button"); const t = await text(p, ".board"); check(name, want.test(t) && !/undefined|NaN/.test(t) && /^(Yes|No)/.test(await title(p)), t); }
p.reply = late7; await press(p, ".board > button"); check("  after a failure, Look again finds the train", /7 min late/.test(await text(p, ".board")), await text(p, ".board"));
await press(p, ".board li button"); let before = p.asked.length; await from(p, "OAKL"); const air = await text(p, ".tonight");
check("12 the visitor picks the airport: it says plainly that the board does not cover it", /BART's live board does not cover Oakland Airport/.test(air) && /last train from Oakland Airport .* leaves at 12:15 a\.m\./.test(air), air);
check("  no Look again, no request to BART, and nothing about no train", !/Look again|lists no train/.test(air) && p.asked.length === before, p.asked.length - before);
check("  its own delay still works: 7 minutes late, a 3-minute hold", /^No\. You miss the last Richmond train by 3 minutes/.test(await title(p)) && /12:15 a\.m\. train from Oakland Airport, 7 minutes late/.test(await text(p, ".cando blockquote")), await title(p));
check("  the way to the desk is open, with tonight's timetable", /does to everyone else/.test(await text(p, ".cando"))); await shot(p, "airport-1280");
await press(p, ".board > button"); check("  its button goes to Coliseum, live", /from Coliseum/.test(await text(p, ".tonight h3")) && p.asked.length === before + 1 && /7 min late/.test(await text(p, ".board")), await text(p, ".tonight h3"));
await press(p, ".tonight .link"); check("  back to the airport example", await p.$eval(FROM, e => e.value) === "OAKL" && await p.$eval(".journey input[type=date]", e => e.value) === "2027-01-23" && /^No\. You miss/.test(await title(p)) && !!await p.$(".tonight .primary"), await title(p));
await from(p, "DUBL"); await from(p, "OAKL"); before = p.asked.length; await press(p); check("  an airport the visitor chose stays when the button is pressed", /from Oakland Airport/.test(await text(p, ".tonight h3")) && p.asked.length === before && /does not cover Oakland Airport/.test(await text(p, ".board")), await text(p, ".board"));
await from(p, "COLS", TO); check("  airport to Coliseum: no button to a journey of no length", !await p.$(".board button") && /does not cover/.test(await text(p, ".board")), await text(p, ".board"));
await from(p, "COLS"); await from(p, "OAKL", TO); check("  to the airport: it says the board does not list that train either", /does not list trains to Oakland Airport/.test(await text(p, ".board")), await text(p, ".board"));
p.reply = sent("DUBL"); await from(p, "DUBL"); await from(p, "DBRK", TO);
check("13 another station asks BART again", /orig=DUBL/.test(p.asked.at(-1)) && /from Dublin/.test(await text(p, ".tonight h3")), await text(p, ".tonight h3"));
await p.select(".journey label:nth-of-type(2) select", "DUBL"); await wait(200); check("  the same station twice", /already there/.test(await title(p)), await title(p));
await p.close();
for (const [name, at, want] of [["14 noon", "2026-12-26T20:00:00Z", /26 December/], ["15 New Year's Eve", "2027-01-01T07:55:00Z", /31 December/], ["16 last night of the old timetable", "2027-01-11T08:00:00Z", /10 January/], ["17 first night of the new one", "2027-01-12T07:40:00Z", /11 January/], ["18 a summer night", "2027-07-02T06:45:00Z", /1 July/], ["19 after the last train, 2 a.m.", "2026-12-27T10:00:00Z", /26 December/]]) {
  p = await open({ at, reply: "down" }); await press(p); const h = await text(p, ".tonight h3"); check(name, want.test(h) && /leaves at/.test(h) && /^(Yes|No)/.test(await title(p)), h + " / " + await title(p)); if (name[1] === "9") check("  it says so", /over an hour ago/.test(await text(p, ".tonight"))); await p.close(); }
p = await open({ at: "2027-09-01T07:00:00Z", reply: "down" }); check("20 after the timetable ends", /ended on Sunday 8 August 2027/.test(await text(p, ".tonight")) && /^No/.test(await title(p)), await text(p, ".tonight")); await p.close();
p = await open({ at: NIGHT, reply: late7, width: 390 }); await shot(p, "before-390"); await press(p); await press(p, ".board li button"); await shot(p, "tonight-390"); await from(p, "OAKL"); await shot(p, "airport-390"); await from(p, "COLS");
check("390 px: no sideways scroll", await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); check("390 px: buttons are at least 44 px high", await p.$$eval(".tonight button", b => b.every(x => x.getBoundingClientRect().height >= 44)), await p.$$eval(".tonight button", b => b.map(x => x.getBoundingClientRect().height)));
await p.setViewport({ width: 320, height: 640 }); await wait(200); check("320 px: no sideways scroll", await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); check("no console errors", !p.said.length, p.said); await p.close();
// The control desk: tonight's real delays in place of the simulated one, on both networks.
const D0 = "2026-12-26", at0 = "2026-12-27T05:05:00Z"; // five past midnight in Boston, still the night of Saturday the 26th
const read = f => JSON.parse(readFileSync(new URL(`../public/data/${f}`, import.meta.url), "utf8")), hub = read("mbta-to-2027-03-31-evening.json");
/** Predictions in the shape the MBTA sends (tests/last-transfer/boards/dwnxg.json), for given trips and delays in seconds. */
const mbta = rows => JSON.stringify({ data: rows.map(([trip, late, how = null]) => { const v = hub.trips[trip].visits[0], t = s => new Date(Date.parse(D0 + "T05:00:00Z") + s * 1000).toISOString(); return { type: "prediction", id: "p" + trip, attributes: { departure_time: how ? null : t(v[3] + late), schedule_relationship: how }, relationships: { trip: { data: { id: trip } }, schedule: { data: { id: "s" + trip } }, stop: { data: { id: v[1] } } } }; }),
  included: rows.flatMap(([trip]) => { const v = hub.trips[trip].visits[0]; return [{ type: "schedule", id: "s" + trip, attributes: { departure_time: new Date(Date.parse(D0 + "T05:00:00Z") + v[3] * 1000).toISOString() } }, { type: "trip", id: trip, attributes: { headsign: "Ashmont" } }]; }) });
const answer = (body, modified = "Sun, 27 Dec 2026 05:05:00 GMT", more = {}) => ({ body, headers: { "last-modified": modified }, ...more });
const { servicesOn } = await import("../src/last-transfer/timetable.ts"), on = servicesOn(hub, D0), some = Object.entries(hub.trips).filter(([, t]) => on.has(t.service) && t.visits[0][3] > 86400 + 360 && t.visits[0][3] < 86400 + 5400).sort((a, b) => a[1].visits[0][3] - b[1].visits[0][3]).map(([id]) => id);
const troll = some.filter(id => hub.trips[id].route === "Mattapan" && hub.platforms[hub.trips[id].visits.at(-1)[1]] === "place-asmnl"), LIVE = ".livedesk button", desk = async p => { await p.evaluate(() => { window.later += 61000; }); await p.click(LIVE); await p.waitForFunction(() => !document.querySelector(".livedesk button").disabled && !document.querySelector("main.busy"), { timeout: 15000 }); await wait(500); };
p = await open({ at: at0, hash: "#boston", reply: answer(mbta([[troll.at(-1), 610], [some[0], 0], [some[1], 125]])) });
check("30 Boston, the desk before the press: a simulated delay, and nothing asked", /simulated delay/.test(await text(p, ".lead .setup")) && !p.asked.length, await text(p, ".livedesk"));
await desk(p); const setup = await text(p, ".lead .setup"), row = await text(p, ".livedesk");
check("31 the desk takes over the latest real delay, and names its source and hour", /11 min late \(live from the MBTA, 12:05 a\.m\.\)/.test(setup) && !/simulat/.test(setup) && /3 late-night trains on the MBTA's live feed at 12:05 a\.m\.: 2 late/.test(row), setup + " / " + row);
check("  one request, for the four lines and nothing about the visitor", p.asked.length === 1 && /^https:\/\/api-v3\.mbta\.com\/predictions\?filter\[route\]=/.test(decodeURIComponent(p.asked[0])), p.asked); if (out) await p.screenshot({ path: `${out}/desk-live-1280.png`, fullPage: true });
const kept = p.url(); await p.select(".livedesk select", "1"); await wait(900); check("  the other late train", /3 min late \(live from/.test(await text(p, ".lead .setup")), await text(p, ".lead .setup"));
await p.$eval(".picker input[type=range]", e => { e.value = 9; e.dispatchEvent(new Event("change", { bubbles: true })); }); await wait(900); check("  a delay the visitor sets is simulated again", /9 min late \(simulated delay\)/.test(await text(p, ".lead .setup")), await text(p, ".lead .setup"));
{ const q = await open({ at: "2026-12-28T17:00:00Z", hash: new URL(kept).hash, reply: "down" }); check("  its link, opened later, does not call the delay live", /delay from a link, not live/.test(await text(q, ".lead .setup")), await text(q, ".lead .setup")); await q.close(); }
for (const [name, reply, want] of [["32 all on time", answer(mbta([[some[0], 0], [some[1], 0]])), /all on time, so there is no train to hold.*still a simulated/], ["33 more than 15 minutes late", answer(mbta([[some[0], 1900]])), /over 15 minutes late.*still a simulated/], ["34 cancelled", answer(mbta([[some[0], 0, "CANCELLED"]])), /1 cancelled.*still a simulated/],
  ["35 refused: too many requests", answer("{}", undefined, { status: 429 }), /refused the request: too many in one minute.*still a simulated/], ["36 refused otherwise", answer("{}", undefined, { status: 403 }), /refused the request \(error 403\).*still a simulated/], ["37 no connection", "down", /did not answer.*still a simulated/], ["38 half an hour old", answer(mbta([[some[0], 300]]), "Sun, 27 Dec 2026 04:35:00 GMT"), /last updated at 11:35 p\.m\..*still a simulated/],
  ["39 a reply of another kind", answer("<html>"), /did not answer/], ["40 nothing listed", answer(JSON.stringify({ data: [] })), /lists no trains.*still a simulated/]]) {
  p.reply = reply; await desk(p); const t = await text(p, ".livedesk"); check(name, want.test(t) && /simulated delay/.test(await text(p, ".lead .setup")), t); }
await p.close();
p = await open({ at: at0, hash: "#boston", reply: answer(mbta([[troll[0], 400]])), width: 390 }); await press(p); check("41 the rider in Boston: the board at Mattapan, 7 minutes late", /last train from Mattapan/.test(await text(p, ".tonight h3")) && /Ashmont.*7 min late/.test(await text(p, ".board")), await text(p, ".tonight")); await press(p, ".board li button"); check("  taken over as live", /7 minutes late \(live from the MBTA/.test(await text(p, ".howlate label")) && !/BART/.test(await text(p, ".ride")), await text(p, ".howlate label")); await shot(p, "boston-tonight-390"); await p.close();
{ const all = JSON.parse(late7); all.root.station.push({ name: "Fruitvale", abbr: "FTVL", etd: [] }); p = await open({ at: NIGHT, reply: JSON.stringify(all) }); await desk(p); const s = await text(p, ".lead .setup"); check("42 BART's desk: the last Richmond train, 7 minutes late, by last station and time", /7 min late \(live from BART, 12:29 a\.m\.\)/.test(s) && /orig=ALL/.test(p.asked[0]), s + " / " + await text(p, ".livedesk")); await p.close(); }
for (const hash of ["", "#boston"]) { p = await open({ at: "2026-12-26T20:00:00Z", hash, reply: hash ? answer(JSON.stringify({ data: JSON.parse(readFileSync(new URL("../tests/last-transfer/boards/dwnxg.json", import.meta.url), "utf8")).data.map(x => ({ ...x, relationships: { ...x.relationships, trip: { data: { id: "another" } } } })) }), "Sat, 26 Dec 2026 20:00:00 GMT") : board("12/26/2026", "12:00:00 PM PST", 5, 300) }); await desk(p); check("43 in the afternoon it says that no late train is on the feed yet " + hash, /(None of its trains runs after 11:30 p\.m\.|lists no trains).*still a simulated/.test(await text(p, ".livedesk")), await text(p, ".livedesk")); await p.close(); }
if (process.env.REAL) for (const hash of ["", "#boston"]) { p = await open({ hash }); await desk(p); check("the real feed answers the desk " + hash, /(answered at|late-night trains? on)/.test(await text(p, ".livedesk")) && !p.said.length, await text(p, ".livedesk") + p.said); await p.close(); }
if (process.env.REAL) { p = await open({}); await press(p); check("BART itself answers this page, with trains at Coliseum", /^Leaving Coliseum/.test(await text(p, ".board")) && /in \d+ min|leaving now/.test(await text(p, ".board")) && !p.said.length, await text(p, ".board") + p.said); await shot(p, "real-1280"); await p.close(); }
await browser.close(); await server.close(); process.exit(bad ? 1 : 0);
