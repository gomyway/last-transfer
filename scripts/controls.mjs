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
  const s = await p.evaluate(() => { const e = document.activeElement; if (e === document.body) return null; const o = e.matches(".bars input") ? e.closest("label") : e, b = o.getBoundingClientRect(), st = getComputedStyle(o);
    return { t: (e.getAttribute("aria-label") ?? e.textContent).slice(0, 30), ring: st.outlineStyle !== "none" && parseFloat(st.outlineWidth) >= 2, seen: b.top >= -1 && b.top < innerHeight }; });
  if (!s) break; stops.push(s.t); if (!s.ring || !s.seen) hidden.push(s);
}
console.log("     tab order:", stops.join(" > "));
check("every stop has a visible ring and is on the screen", !hidden.length, JSON.stringify(hidden));
await p.focus(".bars input"); await p.keyboard.press("ArrowRight"); await p.keyboard.press("ArrowRight"); await p.keyboard.press("ArrowRight");
check("arrow keys move the hold", (await says(p)).startsWith("Held 3 minutes"), await says(p));
await p.focus("main .go .primary"); await p.keyboard.press("Enter"); await wait(100);
check("Enter on the main button holds one minute more and keeps focus", (await says(p)).startsWith("Held 4 minutes") && await p.evaluate(() => document.activeElement.matches("main .go .primary")), await says(p));
await p.keyboard.press("Enter"); await wait(100); check("and once more lets it leave on time", (await says(p)).startsWith("With no hold"), await says(p));
// Second things are folded: closed at first, and one press opens each.
const seen = sel => p.$eval(sel, e => e.checkVisibility({ contentVisibilityAuto: true }) && e.getClientRects().length > 0);
for (const [name, press, sel] of [["is your train already late", ".already > summary", "#late"], ["how the change goes", ".change > summary", ".change svg"], ["the table of waits", ".meet-part summary", "#waits table"], ["keep this night", ".keep > summary", ".keep canvas"]]) {
  await p.waitForSelector(sel); const before = await seen(sel); await p.click(press); await wait(900); check(`opens with one press: ${name}`, !before && await seen(sel));
}
// Every button must change something.
await p.browserContext().overridePermissions(url, ["clipboard-read", "clipboard-write", "clipboard-sanitized-write"]).catch(() => {});
await p.click(".bars label:nth-of-type(5)"); await wait(100);
for (const [name, sel] of [["station button", ".groups button:nth-of-type(2)"], ["copy link", ".buttons button:last-child"], ["save picture", ".buttons .primary"]]) {
  await p.bringToFront(); const state = () => p.evaluate(() => document.querySelector("#app").innerHTML), was = await state(); await p.click(sel); await wait(700);
  for (let i = 0; i < 20 && was === await state(); i++) await wait(200); // a busy machine draws the picture slowly
  check(`does something: ${name}`, was !== await state());
}
await p.$eval(".picker input[type=range]", e => { e.value = 9; e.dispatchEvent(new Event("change", { bubbles: true })); }); await wait(900);
for (const [name, sel] of [["held train", ".held select"], ["late train", ".picker .wide select"], ["delay starts at", ".picker label:nth-child(3) select"]]) {
  if (!await p.$(sel)) { check(name, false, "not on the page"); continue; }
  const v = await p.$$eval(sel + " option", o => o.map(x => x.value)), now = await p.$eval(sel, e => e.value), was = await p.$eval("#app", e => e.innerHTML);
  await p.select(sel, v.find(x => x !== now)); await wait(700); check(`does something: ${name}`, was !== await p.$eval("#app", e => e.innerHTML));
}
await p.click(".cities button:nth-child(2)"); await wait(1500); check("Boston: another network, map and answer", /^Hold the last train 3 minutes\. 84/.test(await p.$eval(".verdict", e => e.textContent)) && p.url().endsWith("#boston"), p.url());
await p.click(".cities button:nth-child(1)"); await wait(1500); check("and back", /35 stations/.test(await p.$eval(".verdict", e => e.textContent)), p.url());
p = await open(p => p.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]));
await p.click("main .go .primary");
check("reduced motion: nothing animates", await p.evaluate(() => document.getAnimations().length === 0));
p = await open(); await p.click("main .go .primary"); await wait(30);
check("otherwise the lamps do", await p.evaluate(() => document.getAnimations().length > 20));
await p.setViewport({ width: 640, height: 400, deviceScaleFactor: 2 }); check("200% zoom: no sideways scroll", await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
await p.setViewport({ width: 320, height: 640 }); await wait(200); check("320 px: no sideways scroll", await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), await p.evaluate(() => document.documentElement.scrollWidth));
check("no console errors", !said.length, said.join("; "));
await browser.close(); await server.close(); process.exit(bad ? 1 : 0);
