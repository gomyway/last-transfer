// SITE=http://localhost:4400/ node scripts/arrive.mjs [OUTDIR]: "I must be there by a time", in Chrome, on both networks at both widths. The answers on the page
// are compared with tests/last-transfer/archive/arrive-*.json, which come from the published timetables by another program.
import { mkdirSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import puppeteer from "puppeteer-core";
const site = process.env.SITE ?? "http://localhost:4400/", out = process.argv[2]; if (out) mkdirSync(out, { recursive: true });
const b = await puppeteer.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome", args: ["--no-sandbox"] }), wait = ms => new Promise(r => setTimeout(r, ms));
let bad = 0; const check = (name, ok, seen = "") => { if (!ok) bad++; console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : " | saw: " + String(seen).slice(0, 400)}`); };
const time = s => { const m = Math.floor(s / 60) % 1440, h = Math.floor(m / 60); return `${h % 12 || 12}:${String(m % 60).padStart(2, "0")} ${h < 12 ? "a.m." : "p.m."}`; };
const text = p => p.$eval(".safehome", e => e.innerText), count = p => p.evaluate(() => [...document.body.querySelectorAll("*")].filter(e => e.checkVisibility({ contentVisibilityAuto: true }) && e.getClientRects().length > 0).length);
const MOST = { "bart-390": 406, "bart-1280": 448, "boston-390": 439, "boston-1280": 491 }; // visible elements of build f09a06d
const set = (p, s, v) => p.$eval(s, (e, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(e, v); e.dispatchEvent(new Event("change", { bubbles: true })); }, v);
const done = p => p.waitForFunction(() => { const e = document.querySelector(".safehome h3"); return e && !/^(Trying|$)/.test(e.innerText); });
for (const net of ["bart", "boston"]) for (const w of [390, 1280]) {
  const today = new Date(Date.now() + 864e5).toISOString().slice(0, 10); // on the day itself the page leaves out trains that have gone
  const at = `${net} ${w}:`, p = await b.newPage(), said = [], asked = [], id = `${net}-${w}`; await p.setViewport({ width: w, height: w < 500 ? 844 : 800 });
  p.on("console", m => /warn|error/.test(m.type()) && said.push(m.text())); p.on("pageerror", e => said.push(e.message)); p.on("request", r => asked.push(r.url()));
  await p.goto(site + (net === "bart" ? "" : "#boston")); await p.waitForSelector("main:not(.busy) .outcome"); await p.waitForSelector(".safehome .go"); await wait(4000);
  let n = await count(p); check(`${at} the first page has ${n} visible elements, at most ${MOST[id]}`, n <= MOST[id], n);
  check(`${at} the first page loads no whole day`, !asked.some(u => u.includes("/day-")), asked);
  check(`${at} one main button on the first screen`, await p.evaluate(() => [...document.querySelectorAll(".primary")].filter(e => { const r = e.getBoundingClientRect(); return r.height > 0 && r.top >= 0 && r.top < innerHeight; }).length) === 1);
  if (out) { await p.screenshot({ path: `${out}/first-${id}.png` }); await p.screenshot({ path: `${out}/page-${id}.png`, fullPage: true }); }
  const before = await text(p);
  await p.click(".modes button:last-child"); await p.waitForFunction(() => /9:00/.test(document.querySelector("input[type=time]")?.value.replace("09", "9") ?? "")); await done(p); await wait(1500);
  const first = await text(p); check(`${at} the first example names a train and its last arrival`, /^Be on the \d+:\d\d a\.m\. train.*by \d+:\d\d a\.m\. at the latest if it runs up to 15 minutes late/s.test(first) && /simulated delay/.test(first), first);
  n = await count(p); check(`${at} with the new question ${n} visible elements, at most ${MOST[id]}`, n <= MOST[id], n);
  if (out) { await p.screenshot({ path: `${out}/by-${id}.png` }); await p.screenshot({ path: `${out}/bypage-${id}.png`, fullPage: true }); }
  const cases = JSON.parse(readFileSync(new URL(`../tests/last-transfer/archive/arrive-${net}.json`, import.meta.url), "utf8")).cases, some = cases.filter((c, i) => c.date > today && (i % 6 === (w === 390 ? 0 : 3) || !c.rows.length && i % 2 === +(w === 390)));
  let same = 0; const wrong = [];
  for (const c of some) {
    const S = i => `.journey.by label:nth-child(${i}) select`;
    await set(p, "input[type=time]", `${String(Math.floor(c.by / 3600)).padStart(2, "0")}:${String(c.by / 60 % 60).padStart(2, "0")}`); await set(p, ".journey.by input[type=date]", c.date); await p.select(S(1), c.from); await p.select(S(2), c.to); await wait(150); await done(p); await wait(100);
    const t = await text(p), rows = await p.$$eval(".safehome li", l => l.map(x => [x.querySelector("b").innerText, x.querySelectorAll(".lit").length].join(" "))), distinct = [...new Map(c.rows.map(r => [r.leaves + "/" + r.inTimeUpTo, `${time(r.leaves)} ${r.inTimeUpTo}`])).values()].slice(-3).reverse(), best = c.rows.at(-1);
    const head = !best ? t.startsWith("No train gets you there by") : best.inTimeUpTo === 15 ? t.startsWith(`Be on the ${time(best.leaves)}`) : /^No train is safe if it runs (5, 10 or 15|10 or 15|15) minutes late/.test(t) && t.includes(`The safest is the ${time(best.leaves)}`);
    if (head && JSON.stringify(rows) === JSON.stringify(distinct) && !/undefined|NaN|m\.\./.test(t)) same++; else wrong.push(JSON.stringify([c.date, c.from, c.to, time(c.by), distinct, rows, t.slice(0, 160)]));
  }
  check(`${at} ${same} of ${some.length} journeys from the published timetable agree`, same === some.length, wrong.slice(0, 2).join("\n"));
  await set(p, "input[type=time]", "00:30"); await wait(200); await done(p); check(`${at} after midnight belongs to the night of that day`, /after midnight, at the end of/.test(await text(p)), await text(p));
  await set(p, "input[type=time]", "04:30"); await wait(200); await done(p); check(`${at} half past four in the morning: no train, and the first one after`, /^No train gets you there by 4:30 a\.m\.\s+The first one after that/.test(await text(p)), await text(p));
  if (out) await p.screenshot({ path: `${out}/none-${id}.png` });
  await p.select(".journey.by label:nth-child(2) select", await p.$eval(".journey.by label:nth-child(1) select", e => e.value)); await wait(200); check(`${at} the same station twice`, /already there/.test(await text(p)), await text(p));
  await p.click(".modes button:last-child"); check(`${at} no sideways scroll`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  // back to the late night: the example is as before
  await p.goto(site + (net === "bart" ? "#by" : "#boston/by")); await p.reload(); await done(p); await p.click(".modes button:first-child"); await p.waitForFunction(() => /even 15 minutes late/.test(document.querySelector(".safehome li")?.innerText ?? "") && document.querySelector(".already") && !/looking for a bus/.test(document.querySelector(".busline")?.innerText ?? "looking for a bus"));
  check(`${at} back at the late-night question, the first example is unchanged`, await text(p) === before, await text(p));
  // a link, the calendar and a lost connection
  const c = cases.find(c => c.rows.at(-1)?.inTimeUpTo === 15 && c.date > "2027-01-12"), hash = `#${net === "bart" ? "" : "boston/"}by/${c.date}/${c.from}/${c.to}/${time(c.by) && `${String(Math.floor(c.by / 3600)).padStart(2, "0")}${String(c.by / 60 % 60).padStart(2, "0")}`}`;
  const q = await b.newPage(); await q.setViewport({ width: w, height: 844 }); await q.goto(site + hash); await done(q); check(`${at} a link opens the same question`, (await text(q)).startsWith(`Be on the ${time(c.rows.at(-1).leaves)}`), await text(q));
  const dir = `${tmpdir()}/ics-${process.pid}-${id}`; mkdirSync(dir); const cdp = await q.createCDPSession(); await cdp.send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: dir });
  await q.click(".safehome .primary"); await wait(900); const f = readdirSync(dir)[0], ics = f ? readFileSync(`${dir}/${f}`, "utf8").replace(/\r\n /g, "") : ""; check(`${at} the calendar file`, /SUMMARY:Train: /.test(ics) && /there by .*even 15 minutes late/.test(ics), ics);
  await q.goto("about:blank"); await q.goto(site + (net === "bart" ? "#by/2027-13-99/NOPE/x/99" : "#boston/by/2020-01-01/place-harsq/place-aport/0900")); await done(q); check(`${at} a broken link falls back to the example and says so`, /does not match/.test(await q.$eval(".ride", e => e.innerText)), await text(q));
  await q.setRequestInterception(true); let cut = true; q.on("request", r => cut && r.url().includes("/day-") ? r.abort() : r.continue());
  await q.goto("about:blank"); await q.goto(site + (net === "bart" ? "#by" : "#boston/by")); await q.waitForSelector(".safehome[role=alert] .primary", { timeout: 9000 }).catch(() => {}); check(`${at} a day that does not load says so`, /did not arrive/.test(await text(q).catch(() => "")), await text(q).catch(() => ""));
  await q.close(); check(`${at} console clean`, !said.length, said); await p.close();
}
await b.close(); process.exit(bad ? 1 : 0);
