// npm run phone: times the built app in Chrome at phone speed and checks the main paths. Needs Chrome (set CHROME to its path).
import { readFile } from "node:fs/promises";
import { writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname } from "node:path";
import { gzipSync } from "node:zlib";
import puppeteer from "puppeteer-core";

// Serves dist/ uncompressed. When slowed, all requests share 1.6 Mbit/s and each waits 150 ms: Lighthouse's "slow 4G".
// Done here because Chrome cannot slow a worker's own connection.
// DIST=folder tests another copy of the built site; OUT=file saves the result elsewhere.
const DIST = process.env.DIST ?? new URL("../dist", import.meta.url).pathname, OUT = process.env.OUT ?? new URL("../proof/cases/phone.json", import.meta.url);
let slow = true, bytes = 0, free = 0;
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = createServer(async (req, res) => {
  const path = new URL(req.url, "http://x").pathname, file = path === "/" ? "/index.html" : path;
  const plain = await readFile(DIST + file).catch(() => null), zip = /^\/data\/(day|bus)-/.test(file) && plain, body = zip ? gzipSync(plain) : plain;
  if (slow) await new Promise(r => setTimeout(r, 150));
  if (!body) return res.writeHead(404).end();
  res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "text/plain", ...(zip ? { "content-encoding": "gzip" } : {}), "content-length": body.length, "cache-control": "max-age=60" });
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
const times = { firstAnswer: [], trainToBeOn: [], tapToHold3: [], ownSearch: [], thereByTimeBart: [], thereByTimeBoston: [] };
let firstBytes = 0;
for (let i = 0; i < runs; i++) {
  const p = await open(true);
  bytes = 0;
  // Measured inside the page: from navigation start until the headline and the outcome are drawn.
  await p.evaluateOnNewDocument(() => new MutationObserver((_, o) => {
    if (document.querySelector(".safehome .go") && !window.adv) { window.adv = 1; requestAnimationFrame(() => setTimeout(() => { window.firstAdvice = performance.now(); })); }
    if (document.querySelector("main:not(.busy) .outcome") && !window.out) { window.out = 1; requestAnimationFrame(() => setTimeout(() => { window.firstAnswer = performance.now(); })); }
  }).observe(document, { childList: true, subtree: true, attributes: true }));
  await p.goto(url); await p.waitForFunction(() => window.firstAnswer);
  times.firstAnswer.push(await p.evaluate(() => window.firstAnswer)); firstBytes = bytes;
  await p.waitForFunction(() => window.firstAdvice); times.trainToBeOn.push(await p.evaluate(() => window.firstAdvice));
  if (!i) { check("first headline", (await text(p, ".verdict")) === "Hold the last train 3 minutes. 35 stations come back.", await text(p, ".verdict")); check("no sideways scroll", await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); }
  times.tapToHold3.push(await p.evaluate(() => new Promise(done => {
    const t = performance.now(); document.querySelectorAll(".bars input")[3].click();
    requestAnimationFrame(() => setTimeout(() => done(performance.now() - t)));
  })));
  if (!i) check("hold 3 restores all 35", (await text(p, ".outcome")).includes("all 35 are back"), await text(p, ".outcome"));
  // A hold scrolls the map into view. Wait until the page stands still, or the click lands beside the button.
  await p.waitForFunction(() => { const y = scrollY, still = window.lastY === y; window.stillFor = still ? (window.stillFor ?? 0) + 1 : 0; window.lastY = y; return window.stillFor >= 5; }, { polling: 100 });
  const t = performance.now();
  await p.$eval(".picker input[type=range]", e => { e.value = 9; e.dispatchEvent(new Event("change", { bubbles: true })); }); await p.waitForSelector("main:not(.busy) .held select");
  times.ownSearch.push(performance.now() - t);
  await p.browserContext().close();
}

slow = false;
const p = await open(false);
await p.goto(url); await ready(p);
// Every late train on the list, one after another, each settled.
const trips = await p.$$eval(".picker .wide option", o => o.map(x => x.value));
for (const t of trips) { await p.select(".picker .wide select", t); await ready(p); await p.waitForSelector(".verdict:not(.wait)"); if (await p.$(".error")) check(`trip ${t}`, false, await text(p, ".error")); }
check(`all ${trips.length} late trains open`, trips.length > 20, trips.length);
// Rapid changes: only the last one may show.
for (const t of trips.slice(0, 12)) p.select(".picker .wide select", t);
await p.select(".picker .wide select", "2049692"); await new Promise(r => setTimeout(r, 1500));
check("rapid changes end on the last pick", (await text(p, ".setup")).startsWith("The 12:15 a.m. train from Oakland Airport") && (await p.url()).includes("/2049692/"), await text(p, ".setup"));
await p.$eval('.picker input[type="date"]', e => { e.value = "2027-01-24"; e.dispatchEvent(new Event("change", { bubbles: true })); }); await new Promise(r => setTimeout(r, 1500));
check("the date line follows the pick", p.url().includes("2027-01-24") && (await text(p, ".setup")).includes("from Oakland Airport"), p.url());
const link = await p.url(), before = await text(p, ".verdict");
const q = await open(false); await q.goto(link); await q.waitForSelector("main:not(.busy) .setup");
check("a copied link opens the same case", (await text(q, ".verdict")) === before, await text(q, ".verdict"));
const bad = await open(false); await bad.goto(url + "#2027-01-23/24:05/999/0/7/999/1/2061280/10/0"); await bad.waitForSelector(".error");
await bad.click(".error .primary"); await ready(bad); check("a broken link recovers", (await text(bad, ".verdict")).startsWith("Hold the last train 3"));
// "There by a time": from the tap on the question to the answer, with the whole day's file still to fetch.
for (const [key, hash] of [["thereByTimeBart", ""], ["thereByTimeBoston", "#boston"]]) for (let i = 0; i < runs; i++) {
  slow = true; const p = await open(true); await p.goto(url + hash); await p.waitForSelector(".safehome .go"); await ready(p); await new Promise(r => setTimeout(r, 1500));
  times[key].push(await p.evaluate(() => new Promise(done => { const t = performance.now(); new MutationObserver((_, o) => { if (document.querySelector(".journey.by .safehome .go")) { o.disconnect(); requestAnimationFrame(() => setTimeout(() => done(performance.now() - t))); } }).observe(document, { childList: true, subtree: true }); document.querySelector(".modes button:last-child").click(); })));
  await p.browserContext().close(); slow = false;
}
const off = await open(false); await off.setRequestInterception(true); let fail = true;
off.on("request", r => fail && r.url().endsWith(".json") ? r.abort() : r.continue());
await off.goto(url); await off.waitForSelector(".error"); fail = false; await off.click(".error .primary"); await ready(off).catch(() => {});
check("a failed download can be retried", (await text(off, ".verdict")).startsWith("Hold the last train 3"), await text(off, ".verdict"));

const median = a => Math.round([...a].sort((x, y) => x - y)[a.length >> 1]);
const out = { at: new Date().toISOString(), setting: "headless Chrome, 390x844, CPU 4x slower, 1.6 Mbit/s shared, 150 ms added to each request, empty cache, no compression except for the whole-day files, which are sent with gzip as the host does", runs, bytesToFirstAnswer: firstBytes,
  note: "firstAnswer: the control desk's; trainToBeOn: the rider's advice at the top; thereByTime: from the tap on that question to its answer. The CPU of the workers cannot be slowed here, so a real phone takes somewhat longer.",
  medianMs: Object.fromEntries(Object.entries(times).map(([k, v]) => [k, median(v)])), allMs: Object.fromEntries(Object.entries(times).map(([k, v]) => [k, v.map(Math.round)])), checks, pageErrors: errors };
writeFileSync(OUT, JSON.stringify(out, null, 1) + "\n");
console.log(JSON.stringify(out, null, 1));
await browser.close(); server.close();
process.exit(checks.every(c => c.ok) && !errors.length ? 0 : 1);
