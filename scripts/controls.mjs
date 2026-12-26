// node scripts/controls.mjs: uses the built app by keyboard only, presses every control, and checks reduced motion.
import puppeteer from "puppeteer-core";
import { preview } from "vite";
// SITE=http://... checks a site that is already served.
const server = process.env.SITE ? { close() {} } : await preview({ preview: { port: 4392 }, logLevel: "error" }), url = process.env.SITE ?? "http://localhost:4392/";
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const wait = ms => new Promise(r => setTimeout(r, ms)), said = []; let bad = 0;
const check = (name, ok, seen = "") => { if (!ok) bad++; console.log(ok ? "ok  " : "FAIL", name, ok ? "" : seen); };
const open = async (f = async () => {}) => { const p = await browser.newPage(); p.on("console", m => ["error", "warn"].includes(m.type()) && said.push(m.text())); p.on("pageerror", e => said.push(e.message));
  await p.setViewport({ width: 1280, height: 800 }); await f(p); await p.goto(url); await p.waitForSelector(".outcome"); await wait(500); return p; };
const says = p => p.$eval(".outcome", e => e.textContent);
let p = await open();
const stops = [], hidden = [];
for (let i = 0; i < 70; i++) {
  await p.keyboard.press("Tab");
  const s = await p.evaluate(() => { const e = document.activeElement; if (e === document.body) return null; const o = e.matches(".bars input") ? e.closest("label") : e, b = o.getBoundingClientRect(), st = getComputedStyle(o), foot = document.querySelector("footer").getBoundingClientRect().top;
    return { t: (e.getAttribute("aria-label") ?? e.textContent).slice(0, 30), ring: st.outlineStyle !== "none" && parseFloat(st.outlineWidth) >= 2, seen: b.top >= 0 && b.bottom <= foot + 1 }; });
  if (!s) break; stops.push(s.t); if (!s.ring || !s.seen) hidden.push(s);
}
console.log("     tab order:", stops.join(" > "));
check("every stop has a visible ring and is not under the bottom line", !hidden.length, JSON.stringify(hidden));
await p.focus(".bars input"); await p.keyboard.press("ArrowRight"); await p.keyboard.press("ArrowRight"); await p.keyboard.press("ArrowRight");
check("arrow keys move the hold", (await says(p)).startsWith("Held 3 minutes"), await says(p));
await p.focus(".go .primary"); await p.keyboard.press("Enter"); await wait(100);
check("Enter on the main button holds one minute more and keeps focus", (await says(p)).startsWith("Held 4 minutes") && await p.evaluate(() => document.activeElement.matches(".go .primary")), await says(p));
await p.keyboard.press("Enter"); await wait(100); check("and once more lets it leave on time", (await says(p)).startsWith("With no hold"), await says(p));
// Second things are folded: closed at first, and one press opens each.
const seen = sel => p.$eval(sel, e => e.checkVisibility({ contentVisibilityAuto: true }) && e.getClientRects().length > 0);
for (const [name, press, sel] of [["the wait at MacArthur", ".lead .fold summary", "#wait"], ["the station names", ".more .fold summary", ".names"], ["what the number assumes", ".assume summary", ".assume ul"], ["the rider's wait", ".ridewait summary", "#ridewait"], ["the table of waits, by its link", ".waitpick a", "#waits table"]]) {
  await p.waitForSelector(sel); const before = await seen(sel); await p.click(press); await wait(900); check(`opens with one press: ${name}`, !before && await seen(sel));
}
await p.select("#wait", "2"); await wait(900); await p.click(".bars label:nth-of-type(5)"); await wait(200);
check("a 2-minute wait at MacArthur makes the 4-minute hold harmless, and the link keeps it", (await says(p)).includes("all 35 are back") && p.url().endsWith("/4/2") && await p.$eval("#waits tr.now th", e => e.textContent) === "2 to 10 min", `${await says(p)} ${p.url()}`);
check("the rider's side uses the same wait", await p.$eval("#ridewait", e => e.value) === "2");
await p.select("#wait", "0"); await wait(900);
// Every button must change something.
await p.browserContext().overridePermissions(url, ["clipboard-read", "clipboard-write", "clipboard-sanitized-write"]).catch(() => {});
await p.click(".bars label:nth-of-type(5)"); await wait(100);
for (const [name, sel] of [["station button", ".groups button:nth-of-type(2)"], ["whole timetable", ".actions button"], ["copy link", ".buttons button:last-child"], ["save picture", ".buttons .primary"], ...[1, 2, 3, 4].map(n => [`details ${n}`, `.details details:nth-of-type(${n}) summary`]), ["less than you think", "nav button:nth-child(2)"], ["wrong train", "nav button:nth-child(3)"], ["pick your own", "nav button:nth-child(4)"]]) {
  await p.bringToFront(); const state = () => p.evaluate(() => document.querySelector("#app").innerHTML), was = await state(); await p.click(sel); await wait(700);
  for (let i = 0; i < 20 && was === await state(); i++) await wait(200); // a busy machine draws the picture slowly
  check(`does something: ${name}`, was !== await state());
}
await p.click("nav button:nth-child(1)"); await wait(400); await p.click("nav button:nth-child(4)"); await wait(700);
for (const [name, sel] of [["held train", ".held select"], ["late train", ".picker .wide select"], ["delay starts at", ".picker label:nth-child(3) select"], ["count from", ".details select"]]) {
  if (!await p.$(sel)) { check(name, false, "not on the page"); continue; }
  const v = await p.$$eval(sel + " option", o => o.map(x => x.value)), now = await p.$eval(sel, e => e.value), was = await p.$eval("#app", e => e.innerHTML);
  await p.select(sel, v.find(x => x !== now)); await wait(700); check(`does something: ${name}`, was !== await p.$eval("#app", e => e.innerHTML));
}
p = await open(p => p.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]));
await p.click(".go .primary");
check("reduced motion: nothing animates", await p.evaluate(() => document.getAnimations().length === 0));
p = await open(); await p.click(".go .primary"); await wait(30);
check("otherwise the lamps do", await p.evaluate(() => document.getAnimations().length > 20));
await p.setViewport({ width: 640, height: 400, deviceScaleFactor: 2 }); check("200% zoom: no sideways scroll", await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
await p.setViewport({ width: 320, height: 640 }); await wait(200); check("320 px: no sideways scroll", await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), await p.evaluate(() => document.documentElement.scrollWidth));
check("no console errors", !said.length, said.join("; "));
await browser.close(); await server.close(); process.exit(bad ? 1 : 0);
