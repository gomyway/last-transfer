// npm run phone: times the built app in Chrome at phone speed and checks the main paths. Needs Chrome (set CHROME to its path).
import { readFile } from "node:fs/promises";
import { writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname } from "node:path";
import puppeteer from "puppeteer-core";

// Serves dist/ uncompressed. When slowed, all requests share 1.6 Mbit/s and each waits 150 ms: Lighthouse's "slow 4G".
// Done here because Chrome cannot slow a worker's own connection.
// DIST=folder tests another copy of the built site; OUT=file saves the result elsewhere.
const DIST = process.env.DIST ?? new URL("../dist", import.meta.url).pathname, OUT = process.env.OUT ?? new URL("../proof/cases/phone.json", import.meta.url);
let slow = true, bytes = 0, free = 0;
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = createServer(async (req, res) => {
  const path = new URL(req.url, "http://x").pathname, file = path === "/" ? "/index.html" : path;
  const body = await readFile(DIST + file).catch(() => null);
  if (slow) await new Promise(r => setTimeout(r, 150));
  if (!body) return res.writeHead(404).end();
  res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "text/plain", "content-length": body.length, "cache-control": "max-age=60" });
  bytes += body.length;
  for (let i = 0; i < body.length; i += 4000) {
    if (slow) { const now = performance.now(); free = Math.max(free, now) + 4000 / 200; await new Promise(r => setTimeout(r, free - now)); }
    res.write(body.subarray(i, i + 4000));
  }
  res.end();
}).listen(4390);
const url = "http://localhost:4390/", runs = 5;
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const checks = [], errors = [];
const check = (name, ok, seen) => checks.push({ name, ok: !!ok, ...(ok ? {} : { seen }) });
async function open(phone) {
  const context = await browser.createBrowserContext(), page = await context.newPage();
  page.on("pageerror", e => errors.push(e.message));
  if (phone) {
    await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
    await page.emulateCPUThrottling(4);
    // Lighthouse's "slow 4G": 1.6 Mbit/s down, 150 ms round trip.
  }
  return page;
}
const text = (p, s) => p.$eval(s, e => e.textContent);
const ready = p => p.waitForSelector("main:not(.busy) .setup");
const times = { firstAnswer: [], workerMs: [], tapToHold3: [], ownSearch: [] };
let firstBytes = 0;
for (let i = 0; i < runs; i++) {
  const p = await open(true);
  bytes = 0;
  // Measured inside the page: from navigation start until the headline and the outcome are drawn.
  await p.evaluateOnNewDocument(() => new MutationObserver((_, o) => {
    if (document.querySelector("main:not(.busy) .outcome")) { o.disconnect(); requestAnimationFrame(() => setTimeout(() => { window.firstAnswer = performance.now(); })); }
  }).observe(document, { childList: true, subtree: true, attributes: true }));
  await p.goto(url); await p.waitForFunction(() => window.firstAnswer);
  times.firstAnswer.push(await p.evaluate(() => window.firstAnswer)); firstBytes = bytes;
  times.workerMs.push(+(await text(p, ".details")).match(/worked this out in (\d+) ms/)[1]);
  if (!i) { check("first headline", (await text(p, "h1")) === "Hold the last train 3 minutes. 35 stations come back.", await text(p, "h1")); check("no sideways scroll", await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); }
  times.tapToHold3.push(await p.evaluate(() => new Promise(done => {
    const t = performance.now(); document.querySelectorAll(".bars input")[3].click();
    requestAnimationFrame(() => setTimeout(() => done(performance.now() - t)));
  })));
  if (!i) check("hold 3 restores all 35", (await text(p, ".outcome")).includes("all 35 are back"), await text(p, ".outcome"));
  // A hold scrolls the map into view. Wait until the page stands still, or the click lands beside the button.
  await p.waitForFunction(() => { const y = scrollY, still = window.lastY === y; window.stillFor = still ? (window.stillFor ?? 0) + 1 : 0; window.lastY = y; return window.stillFor >= 5; }, { polling: 100 });
  const t = performance.now();
  await p.click("nav button:nth-child(4)"); await p.waitForSelector("main:not(.busy) .held select");
  times.ownSearch.push(performance.now() - t);
  await p.browserContext().close();
}

slow = false;
const p = await open(false);
await p.goto(url); await ready(p);
await p.click("nav button:nth-child(4)"); await p.waitForSelector("main:not(.busy) .held");
// Every late train on the list, one after another, each settled.
const trips = await p.$$eval(".picker .wide option", o => o.map(x => x.value));
for (const t of trips) { await p.select(".picker .wide select", t); await ready(p); await p.waitForSelector("h1:not(.wait)"); if (await p.$(".error")) check(`trip ${t}`, false, await text(p, ".error")); }
check(`all ${trips.length} late trains open`, trips.length > 20, trips.length);
// Rapid changes: only the last one may show.
for (const t of trips.slice(0, 12)) p.select(".picker .wide select", t);
await p.select(".picker .wide select", "2049692"); await new Promise(r => setTimeout(r, 1500));
check("rapid changes end on the last pick", (await text(p, ".setup")).startsWith("The 12:15 a.m. train from Oakland Airport") && (await p.url()).includes("/2049692/"), await text(p, ".setup"));
await p.$eval('input[type="date"]', e => { e.value = "2027-01-24"; e.dispatchEvent(new Event("change", { bubbles: true })); }); await new Promise(r => setTimeout(r, 1500));
check("the date line follows the pick", (await text(p, "footer")).includes("Sunday 24 January 2027") && (await text(p, ".setup")).includes("from Oakland Airport"), await text(p, "footer"));
const link = await p.url(), before = await text(p, "h1");
const q = await open(false); await q.goto(link); await q.waitForSelector("main:not(.busy) .setup");
check("a copied link opens the same case", (await text(q, "h1")) === before, await text(q, "h1"));
await q.click(".actions button"); await q.waitForFunction(() => /trips in the timetable|different/.test(document.querySelector(".actions span")?.textContent ?? ""));
check("whole timetable agrees", (await text(q, ".actions span")).startsWith("Same answer"), await text(q, ".actions span"));
const bad = await open(false); await bad.goto(url + "#2027-01-23/24:05/999/0/7/999/1/2061280/10/0"); await bad.waitForSelector(".error");
await bad.click("nav button:nth-child(1)"); await ready(bad); check("a broken link recovers", (await text(bad, "h1")).startsWith("Hold the last train 3"));
const off = await open(false); await off.setRequestInterception(true); let fail = true;
off.on("request", r => fail && r.url().endsWith(".json") ? r.abort() : r.continue());
await off.goto(url); await off.waitForSelector(".error"); fail = false; await off.click(".error button"); await ready(off).catch(() => {});
check("a failed download can be retried", (await text(off, "h1")).startsWith("Hold the last train 3"), await text(off, "h1"));

const median = a => Math.round([...a].sort((x, y) => x - y)[a.length >> 1]);
const out = { at: new Date().toISOString(), setting: "headless Chrome, 390x844, CPU 4x slower, 1.6 Mbit/s shared, 150 ms added to each request, empty cache, no compression", runs, bytesToFirstAnswer: firstBytes,
  note: "The worker's CPU cannot be slowed here. Its first answer took workerMs at full speed; at a quarter of the speed it adds about three times that.",
  medianMs: Object.fromEntries(Object.entries(times).map(([k, v]) => [k, median(v)])), allMs: Object.fromEntries(Object.entries(times).map(([k, v]) => [k, v.map(Math.round)])), checks, pageErrors: errors };
writeFileSync(OUT, JSON.stringify(out, null, 1) + "\n");
console.log(JSON.stringify(out, null, 1));
await browser.close(); server.close();
process.exit(checks.every(c => c.ok) && !errors.length ? 0 : 1);
