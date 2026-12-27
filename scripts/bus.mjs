// node scripts/bus.mjs [OUTDIR]: the bus home in the built app, in Chrome, at 390 and 1280 pixels, in both networks. SITE=http://... checks a served site.
import { mkdirSync } from "node:fs";
import puppeteer from "puppeteer-core";
import { preview } from "vite";
const out = process.argv[2]; if (out) mkdirSync(out, { recursive: true });
const server = process.env.SITE ? { close() {} } : await preview({ preview: { port: 4396 }, logLevel: "error" }), url = process.env.SITE ?? "http://localhost:4396/";
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome", args: ["--no-sandbox"] }), said = []; let bad = 0;
const check = (name, ok, seen = "") => { if (!ok) bad++; console.log(ok ? "ok  " : "FAIL", name, "|", seen); }, wait = ms => new Promise(r => setTimeout(r, ms));
/** now: the clock of the page. block: no bus file. */
const open = async (hash, width, { now, block } = {}) => { const c = await browser.createBrowserContext(), p = await c.newPage(); p.asked = []; p.on("request", r => p.asked.push(r.url())); p.on("pageerror", e => said.push(e.message)); if (!block) p.on("console", m => m.type() === "error" && said.push(m.text()));
  if (now) await p.evaluateOnNewDocument(t => { const D = Date, off = t - D.now(); globalThis.Date = class extends D { constructor(...a) { a.length ? super(...a) : super(D.now() + off); } static now() { return D.now() + off; } }; }, Date.parse(now));
  if (block) { await p.setRequestInterception(true); p.on("request", r => block.test(r.url()) ? r.abort() : r.continue()); }
  await p.setViewport({ width, height: width < 500 ? 844 : 800, isMobile: width < 500, hasTouch: width < 500 }); await p.goto(url + hash); await p.waitForSelector(".already"); await p.$eval(".already", e => { e.open = true; }); await settle(p); return p; };
const settle = async p => { await wait(250); await p.waitForFunction(() => { const t = document.querySelector(".ride").textContent; return !/Looking for|looking for|Trying|Checking every/.test(t) && !document.querySelector(".reply.busy"); }, { timeout: 15000 }).catch(() => check("the answer settles", false)); await wait(150); };
const text = (p, s) => p.$$eval(s, e => e.map(x => x.textContent).join(" / "));
const set = async (p, sel, v) => { await p.$eval(sel, (e, v) => { e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); }, v); await settle(p); };
const S = n => `.journey label:nth-of-type(${n}) select`, DATE = ".journey input[type=date]", LATE = "#late", LINE = ".busline", WAY = ".reply .busway", BAD = /undefined|NaN|m\.\.|no way home/;
for (const width of [1280, 390]) {
  let p = await open("", width);
  check(`${width} the line in the first answer`, await text(p, LINE) === "If you miss the Richmond train at Coliseum: bus, home about 2:00 a.m.", await text(p, LINE));
  const way = await text(p, WAY); check("  the steps", /^No BART train, but a bus: home about 2:00 a\.m\./.test(way) && /12:47 a\.m\. bus 805 to Downtown Oakland, from San Leandro St & Coliseum BART/.test(way) && /1:41 a\.m\. bus 800 to Richmond BART/.test(way) && /no Muni/.test(way), way);
  check("  they come first under What you can do", await p.$eval(".cando h3 + p, .cando h3 + .act", e => e.parentElement.querySelector(".act").classList.contains("busway")) && /Ask for a 3-minute hold/.test(await text(p, ".cando")), "");
  check("  no sideways scroll, no bad words", await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth) && !BAD.test(await text(p, ".ride")));
  await p.$eval("footer details", e => { e.open = true; }); await wait(400); check("  the disclaimer is on the page", /AC Transit makes no representations or warranties/.test(await text(p, "footer")), "");
  if (out) { await p.screenshot({ path: `${out}/first-bart-${width}.png` }); await (await p.$(".reply")).screenshot({ path: `${out}/reply-bart-${width}.png` }); }
  await set(p, LATE, 3); check("  3 minutes late: home by train, no bus shown", await text(p, LINE) === "" && await text(p, WAY) === "", await text(p, ".reply h3"));
  await set(p, LATE, 7); await set(p, DATE, "2027-04-10"); check("  after 3 April: no bus times", /no bus timetable for this night/.test(await text(p, LINE)) && /ends on Saturday 3 April 2027/.test(await text(p, WAY)), await text(p, WAY));
  await set(p, DATE, "2027-03-13"); check("  the night the clocks change", /clocks change/.test(await text(p, WAY)), await text(p, WAY));
  await set(p, DATE, "2027-01-23"); await p.select(S(1), "BERY"); await settle(p); await p.select(S(2), "SFIA"); await settle(p);
  check("  no train at all and no bus", /We found no bus in this timetable/.test(await text(p, WAY)), await text(p, ".reply")); if (out) await (await p.$(".reply")).screenshot({ path: `${out}/reply-none-${width}.png` });
  await p.browserContext().close();
  p = await open("#boston", width); check(`${width} Boston: the line and the steps`, /^If you miss the Alewife train at Ashmont: bus, home about 1:39 a\.m\.$/.test(await text(p, LINE)) && /12:40 a\.m\. bus 23 to Ruggles/.test(await text(p, WAY)) && !/BART|AC Transit/.test(await text(p, ".ride") + await text(p, "footer")), await text(p, LINE) + " / " + await text(p, WAY));
  check("  no sideways scroll, no bad words", await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth) && !BAD.test(await text(p, ".ride")));
  if (out) { await p.screenshot({ path: `${out}/first-boston-${width}.png` }); await (await p.$(".reply")).screenshot({ path: `${out}/reply-boston-${width}.png` }); } await p.browserContext().close();
  p = await open("#ride/2027-01-23/OAKL/DBRK/2049692/3", width); check("  a rider who gets home by train never loads the bus file", !p.asked.some(u => /bus-/.test(u))); await p.browserContext().close();
  // Tonight, at 1:20 a.m. at Embarcadero: the last train to Richmond has left. The trip of a link is the last train.
  p = await open("", width, { now: "2027-01-24T09:20:00Z" }); await p.select(S(1), "EMBR"); await settle(p); await p.select(S(2), "RICH"); await settle(p);
  check("  the last train has left: the bus from here, from now on", /^The last train that gets you there, the 1\d:\d\d a\.m\., has left by the timetable/.test(await text(p, ".safehome")) && /home about \d:\d\d a\.m\./.test(await text(p, ".safehome")), await text(p, ".safehome")); if (out) await p.screenshot({ path: `${out}/gone-${width}.png` }); await p.browserContext().close();
  for (const [what, block] of [["timetable", /data\/bus-/], ["program", /assets\/bus-/], ["program in the worker", /assets\/strand-/]]) { p = await open("", width, { block }); check(`  without the bus ${what} the train answer stands`, /did not arrive/.test(await text(p, LINE)) && /^No\. You miss/.test(await text(p, ".reply h3")), await text(p, LINE)); await p.browserContext().close(); }
}
check("no errors in the page", !said.length, said.join("; ")); await browser.close(); await server.close(); process.exit(bad ? 1 : 0);
