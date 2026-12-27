// node scripts/rider.mjs [OUTDIR]: tries the rider's side of the built app in Chrome: 26 inputs, good and bad, every control, the links and both widths.
import { mkdirSync } from "node:fs";
import puppeteer from "puppeteer-core";
import { preview } from "vite";
const out = process.argv[2]; if (out) mkdirSync(out, { recursive: true });
// SITE=http://... checks a site that is already served.
const server = process.env.SITE ? { close() {} } : await preview({ preview: { port: 4394 }, logLevel: "error" }), url = process.env.SITE ?? "http://localhost:4394/";
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const wait = ms => new Promise(r => setTimeout(r, ms)), said = []; let bad = 0;
const check = (name, ok, seen = "") => { if (!ok) bad++; console.log(ok ? "ok  " : "FAIL", name, "|", seen); };
const done = async p => { await wait(60); await p.waitForFunction(() => { const r = document.querySelector(".reply"); return r && !r.classList.contains("busy") && !/Looking|Trying every/.test(r.textContent); }, { timeout: 8000 }).catch(() => {}); await wait(60); };
const open = async (hash = "", width = 1280) => { const p = await browser.newPage(); p.on("console", m => ["error", "warn"].includes(m.type()) && said.push(m.text())); p.on("pageerror", e => said.push(e.message));
  await p.setViewport({ width, height: 800 }); await p.goto(url + hash); await p.waitForSelector(".outcome"); await p.waitForSelector(".already"); await p.$eval(".already", e => { e.open = true; }); await p.$eval("#ride-title", e => e.scrollIntoView()); await wait(200); await done(p); return p; };
const title = p => p.$eval(".reply h3", e => e.textContent), text = (p, s) => p.$eval(s, e => e.textContent);
const set = (p, sel, v) => p.$eval(sel, (e, v) => { e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); }, v);
const S = n => `.journey label:nth-of-type(${n}) select`, DATE = ".journey input[type=date]", LATE = "#late", TRAIN = ".mytrain select";
let p = await open();
check("1 airport to Berkeley, 7 late", await title(p) === "No. You miss the last Richmond train by 3 minutes.", await title(p));
if (out) await (await p.$(".ride")).screenshot({ path: `${out}/ride-lost-1280.png` });
const words = await text(p, ".cando");
check("  it asks for 3 minutes, until 12:36", /wait 3 minutes at Coliseum, until 12:36 a\.m\./.test(words) && /no other station pair/.test(words), words.slice(0, 200));
const plan = p => text(p, ".safehome").catch(() => "");
check("  the train to be on", /^Be on the 12:00 a\.m\. train, not the 12:15 a\.m\./.test(await plan(p)) && /only if it is at most 4 minutes late/.test(await plan(p)) && await p.$$eval(".safehome li:last-child .lit", x => x.length) === 4, (await plan(p)).slice(0, 200));
{ const { mkdtempSync, readdirSync, readFileSync } = await import("node:fs"), dir = mkdtempSync("/tmp/ics-"), cdp = await p.createCDPSession(); await cdp.send("Page.setDownloadBehavior", { behavior: "allow", downloadPath: dir });
  await p.click(".safehome .primary"); await wait(900); const f = readdirSync(dir)[0], ics = f ? readFileSync(`${dir}/${f}`, "utf8") : "";
  check("  its calendar file, with a reminder", f === "train-home-2027-01-23.ics" && /DTSTART:20270124T080000Z/.test(ics) && /TRIGGER:-PT30M/.test(ics) && /Calendar file saved/.test(await plan(p)), f); }
for (const [name, from, to, want] of [["  a journey whose last train is safe", "COLS", "DBRK", /^You can wait for the last train/], ["  a journey with one late train", "DUBL", "MLBR", /11:4\d p\.m\./], ["  no plan where no train goes", "BERY", "SFIA", /^$/], ["  no plan to the same station", "OAKL", "OAKL", /^$/]]) {
  await p.select(S(1), from); await done(p); await p.select(S(2), to); await done(p); check(name, want.test(await plan(p)), (await plan(p)).slice(0, 120)); }
await p.close(); p = await open();
const tries = [["2 4 late", { m: 4 }, /^Yes/], ["3 1 late", { m: 1 }, /^Yes/], ["4 15 late", { m: 15 }, /^No/], ["5 same station", { to: "OAKL" }, /already there/], ["6 back to a real one", { to: "RICH", m: 7 }, /^No/],
  ["7 Antioch to the airport, 5 late", { from: "ANTC", to: "OAKL", m: 5 }, /^No/], ["8 Dublin to Richmond, 9 late", { from: "DUBL", to: "RICH", m: 9 }, /^Yes/], ["9 Berryessa to SF Airport, no train", { from: "BERY", to: "SFIA" }, /No train gets you there/],
  ["10 one stop", { from: "COLS", to: "FTVL", m: 5 }, /^Yes/], ["11 a weekday", { date: "2027-02-10", from: "SFIA", to: "ANTC", m: 8 }, /^(Yes|No)/], ["12 a Sunday", { date: "2027-02-14", from: "MCAR", to: "BERY", m: 10 }, /^(Yes|No)/],
  ["13 a holiday", { date: "2027-05-31", from: "EMBR", to: "DUBL", m: 12 }, /^(Yes|No)/], ["14 first night of the timetable", { date: "2027-01-11", from: "RICH", to: "MLBR", m: 6 }, /^(Yes|No)/], ["15 last night", { date: "2027-08-08", from: "DALY", to: "CONC", m: 6 }, /^(Yes|No)/]];
for (const [name, x, want] of tries) {
  if (x.date) { await set(p, DATE, x.date); await done(p); }
  if (x.from) { await p.select(S(1), x.from); await done(p); }
  if (x.to) { await p.select(S(2), x.to); await done(p); }
  if (x.m) { await set(p, LATE, x.m); await done(p); }
  const t = await title(p); check(name, want.test(t) && !/undefined|NaN|m\.\./.test(await text(p, ".ride")), t + " / " + await text(p, ".limit").catch(() => "no lamps"));
}
for (const [name, v] of [["16 an empty date is left alone", ""], ["17 a date outside the timetable is left alone", "2031-01-01"]]) { const was = await title(p); await set(p, DATE, v); await done(p); check(name, was === await title(p), await title(p)); }
for (const [name, hash] of [["18 a link with a wrong station", "#ride/2027-01-23/ZZZZ/DBRK/2049692/7"], ["19 a link cut short", "#ride/2027-01-23/OAKL"], ["20 a link with an unknown train", "#ride/2027-01-23/OAKL/DBRK/999/7"], ["21 a link with a date that does not exist", "#ride/2027-02-31/OAKL/DBRK/2049692/7"], ["22 a link with a delay of 99", "#ride/2027-01-23/OAKL/DBRK/2049692/99"]]) {
  const q = await open(hash), t = await title(q); check(name, /^No\. You miss the last Richmond/.test(t), t); await q.close(); }
{ const q = await open("#boston"); check("Boston: Mattapan to Harvard, 7 late", /^No\. You miss the last Alewife train by \d minutes?\.$/.test(await title(q)) && /^Be on the 11:59 p\.m\. train, not the 12:12 a\.m\./.test(await text(q, ".safehome")), await title(q) + " / " + (await text(q, ".safehome")).slice(0, 60));
  check("  a request for a 3-minute hold, and nothing of BART", /Could the last Alewife train wait 3 minutes at Ashmont/.test(await text(q, ".cando")) && !/BART|MacArthur/.test(await text(q, ".ride")), (await text(q, ".cando")).slice(0, 220));
  for (const [f, t, d, m] of [["place-aport", "place-harsq", "2027-01-15", 12], ["place-harsq", "place-aport", "2026-12-31", 9], ["place-brntn", "place-ogmnl", "2027-03-13", 8], ["place-wondl", "place-matt", "2027-03-31", 15], ["place-ccmnl", "place-ccmnl", "2027-01-11", 5]]) {
    await set(q, DATE, d); await done(q); await q.select(S(1), f); await done(q); await q.select(S(2), t); await done(q); await set(q, LATE, m); await done(q); const x = await title(q); check(`  Boston ${d} ${f} to ${t}, ${m} late`, /^(Yes|No|You are already)/.test(x) && !/undefined|NaN|m\.\./.test(await text(q, ".ride")), x); }
  await q.close(); const w = await open("#boston/ride/2027-01-11/place-matt/place-harsq/79921528/7"); check("  its link opens the same journey", /^No\. You miss the last Alewife/.test(await title(w)), await title(w)); await w.close(); }
// Every control does something, and the way to the desk and back works.
await p.close(); p = await open();
await p.browserContext().overridePermissions(url, ["clipboard-read", "clipboard-write", "clipboard-sanitized-write"]).catch(() => {});
const clip = async () => { await p.bringToFront(); return p.evaluate(() => navigator.clipboard.readText()); };
const press = async (name, sel, k = 0) => { await p.bringToFront(); const was = await p.$eval("#app", e => e.innerHTML); await (await p.$$(sel))[k].click(); await wait(300); await done(p); check(`does something: ${name}`, was !== await p.$eval("#app", e => e.innerHTML)); };
await press("copy the request", "blockquote button"); check("  the request is on the clipboard", /Could the last Richmond train wait 3 minutes/.test(await clip()), await clip());
await press("copy the message", "blockquote button", 1); check("  the message is on the clipboard", /Can you meet me there/.test(await clip()), await clip());
await press("stations out of reach", ".way summary"); await press("copy a link", ".links .link");
const link = await clip(), q = await open(new URL(link).hash); check("  the link opens the same journey", await title(q) === await title(p), new URL(link).hash); await q.close();
await press("the earlier train", ".act .link", 1); check("  the earlier train still gets there", /^Yes/.test(await title(p)), await title(p));
await p.select(TRAIN, await p.$eval(TRAIN + " option:last-child", e => e.value)); await done(p); check("choosing the last train again", /^No/.test(await title(p)), await title(p));
await (await p.$(".act .link")).click(); await wait(1500); check("the desk opens on this hold", await text(p, ".verdict") === "Hold the last train 3 minutes. 35 stations come back.", await text(p, ".verdict"));
for (const u of new Set(await p.$$eval(".ride a", a => a.map(x => x.href)))) { const s = await fetch(u).then(r => r.status, () => 0); check("link answers", s === 200, u + " " + s); }
await p.close(); p = await open("", 390); check("390 px: no sideways scroll", await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
if (out) {
  await (await p.$(".ride")).screenshot({ path: `${out}/ride-lost-390.png` }); await p.evaluate(() => scrollTo(0, 0)); await wait(300); await p.screenshot({ path: `${out}/first-390.png` });
  await set(p, LATE, 3); await done(p); await (await p.$(".ride")).screenshot({ path: `${out}/ride-home-390.png` }); await p.close();
  p = await open("#ride/2027-01-23/ANTC/OAKL/2061133/5"); await (await p.$(".ride")).screenshot({ path: `${out}/ride-costs-1280.png` }); await p.evaluate(() => scrollTo(0, 0)); await wait(300); await p.screenshot({ path: `${out}/first-1280.png` });
}
await p.setViewport({ width: 320, height: 640 }); await wait(200); check("320 px: no sideways scroll", await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
check("no console errors", !said.length, said.join("; "));
await browser.close(); await server.close(); process.exit(bad ? 1 : 0);
