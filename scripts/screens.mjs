// node scripts/screens.mjs OUTDIR: photographs every state of the built app at 390 and 1280 pixels wide, and checks each one.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import puppeteer from "puppeteer-core";
import { preview } from "vite";
const out = process.argv[2]; mkdirSync(out, { recursive: true });
// SITE=http://... checks a site that is already served.
const server = process.env.SITE ? { close() {} } : await preview({ preview: { port: 4391 }, logLevel: "error" }), url = process.env.SITE ?? "http://localhost:4391/";
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const wait = ms => new Promise(r => setTimeout(r, ms));
const settled = async p => { await p.waitForSelector("main:not(.busy) .outcome"); await wait(900); };
const tab = n => async p => { await settled(p); await p.click(`nav button:nth-child(${n})`); await wait(200); await settled(p); };
const go = async p => { await p.click(".go .primary"); await wait(200); await settled(p); };
const own = (trip, minutes) => async p => { await tab(4)(p); await p.select(".picker .wide select", trip); await wait(200); await settled(p);
  await p.$eval(".picker input[type=range]", (e, m) => { e.value = m; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); }, minutes); await wait(200); await settled(p); };
const STATES = {
  "01-loading": { block: "hang", run: () => wait(700) },
  "02-first-no-hold": { run: settled, full: true },
  "03-first-held-3": { tapped: true, run: async p => { await settled(p); await go(p); } },
  "04-first-held-4": { run: async p => { await settled(p); await go(p); await go(p); }, full: true },
  "05-less-no-hold": { run: tab(2) },
  "06-less-held-1": { run: async p => { await tab(2)(p); await go(p); } },
  "07-wrong-train": { run: tab(3), full: true },
  "08-the-train-that-helps": { run: async p => { await tab(3)(p); await go(p); await go(p); }, full: true },
  "15-first-wait-2": { run: async p => { await settled(p); await p.select("#wait", "2"); await wait(300); await settled(p); await go(p); await wait(1500); }, full: true },
  "16-less-wait-2": { run: async p => { await tab(2)(p); await p.select("#wait", "2"); await wait(300); await settled(p); await wait(1500); }, full: true },
  "09-pick-your-own": { run: tab(4) },
  "10-nothing-lost": { run: own("2061132", 5), full: true },
  // No night in this timetable is empty, so this state is made by taking every service off one date.
  "11-empty-night": { block: "empty", run: async p => { await settled(p); await tab(4)(p);
    await p.$eval('input[type="date"]', e => { e.value = "2027-02-03"; e.dispatchEvent(new Event("change", { bubbles: true })); }); await wait(500); } },
  "12-timetable-failed": { block: "abort", run: () => wait(700) },
  "13-bad-link": { hash: "#2027-01-23/24:05/999/0/7/999/1/2061280/10/0", run: () => wait(900) },
  "14-details-open": { run: async p => { await settled(p); await go(p); await p.click(".actions button"); await wait(900); await p.evaluate(() => document.querySelectorAll("details").forEach(d => d.open = true)); }, full: true },
};
const audit = () => {
  const lum = c => { const [r, g, b] = c.map(v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
  const rgb = s => { const m = s.match(/[\d.]+/g).map(Number); return m[3] === 0 ? null : m.slice(0, 3); }, low = [], small = [];
  for (const e of document.querySelectorAll("#app *")) {
    const st = getComputedStyle(e), box = e.getBoundingClientRect(); if (!box.width || st.visibility === "hidden") continue;
    if ([...e.childNodes].some(n => n.nodeType === 3 && n.data.trim())) {
      let p = e, bg; while (p && !(bg = rgb(getComputedStyle(p).backgroundColor))) p = p.parentElement;
      const fg = rgb(e.closest("svg") ? st.fill : st.color), a = lum(fg), b = lum(bg ?? [14, 20, 27]), k = (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
      if (k < 4.5 && !e.closest(":disabled, .busy")) low.push(`${e.className?.baseVal ?? e.className ?? e.tagName} "${e.textContent.slice(0, 24)}" ${k.toFixed(1)}`);
    }
    if (e.matches("button, select, summary, input:not([type=radio])") && box.height < 43.5) small.push(`${e.textContent.slice(0, 20)} ${Math.round(box.height)}px`);
  }
  const wide = [...document.querySelectorAll("#app *")].filter(e => !e.closest("svg, pre") && e.getBoundingClientRect().right > innerWidth + 1).map(e => e.tagName + "." + e.className);
  return { low: [...new Set(low)], small: [...new Set(small)], wide, sideways: document.documentElement.scrollWidth > innerWidth };
};
const feed = JSON.parse(readFileSync(new URL("../public/data/bart-v72-evening.json", import.meta.url), "utf8"));
for (const c of feed.calendar) feed.exceptions.push({ service_id: c.service_id, date: "20270203", exception_type: "2" });
feed.exceptions = feed.exceptions.filter(e => e.date !== "20270203" || e.exception_type === "2");
const emptied = JSON.stringify(feed), report = [];
const only = process.argv[3];
for (const width of [390, 1280]) for (const [name, s] of Object.entries(STATES)) {
  if (only && !name.match(only)) continue;
  const context = await browser.createBrowserContext(), p = await context.newPage(), said = [];
  p.on("console", m => ["error", "warn"].includes(m.type()) && said.push(m.text())); p.on("pageerror", e => said.push(e.message));
  await p.setViewport({ width, height: width === 390 ? 844 : 800, deviceScaleFactor: 1, hasTouch: width === 390, isMobile: width === 390 });
  if (s.block) { await p.setRequestInterception(true); p.on("request", r => !r.url().endsWith(".json") ? r.continue() : s.block === "abort" ? r.abort() : s.block === "empty" ? r.respond({ contentType: "application/json", body: emptied }) : undefined); }
  const row = { name, width };
  try { await p.goto(url + (s.hash ?? ""), { waitUntil: s.block ? "domcontentloaded" : "load" }); await s.run(p);
    row.h1 = await p.$eval("h1", e => e.textContent); Object.assign(row, await p.evaluate(audit)); if (!s.tapped) await p.evaluate(() => scrollTo(0, 0)); await wait(100);
    await p.screenshot({ path: `${out}/${name}-${width}.png` });
    if (s.full) { await p.$eval("footer", e => { e.style.position = "static"; }); await p.screenshot({ path: `${out}/${name}-${width}-full.png`, fullPage: true }); }
  } catch (e) { row.failed = e.message; }
  row.console = said; report.push(row); await context.close();
}
writeFileSync(`${out}/checks.json`, JSON.stringify(report, null, 1) + "\n");
for (const r of report) console.log(r.width, r.name, "|", r.h1, "|", JSON.stringify({ failed: r.failed, low: r.low, small: r.small, wide: r.wide?.slice(0, 4), side: r.sideways || undefined, console: r.console }));
await browser.close(); await server.close(); process.exit(0);
