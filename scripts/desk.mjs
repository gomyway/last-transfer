// SITE=http://... node scripts/desk.mjs: 20 inputs, good and bad, on the control desk's side of a served site.
import puppeteer from "puppeteer-core";
const url = process.env.SITE, browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const wait = ms => new Promise(r => setTimeout(r, ms)), said = []; let bad = 0;
const page = async hash => { const p = await browser.newPage(); p.on("console", m => ["error", "warn"].includes(m.type()) && said.push(m.text())); p.on("pageerror", e => said.push(e.message)); await p.setViewport({ width: 1280, height: 800 }); await p.goto(url + (hash ?? "")); await done(p); return p; };
const done = async p => { await wait(150); await p.waitForFunction(() => { const m = document.querySelector("main"); return m && !m.classList.contains("busy") && !document.querySelector(".wait"); }, { timeout: 20000 }); };
const h1 = p => p.$eval("h1", e => e.textContent), check = (n, ok, seen) => { if (!ok) bad++; console.log(ok ? "ok  " : "FAIL", n, "|", seen); };
const REAL = /^(Hold |Nobody needs|No hold brings|Not this train|This train meets)/, BAD = /does not match a train/;
const base = ["2027-01-23", "24:05", "2049692", "0", "7", "2049692", "1", "2061280", "10", "0"], link = x => "#" + base.map((v, i) => x[i] ?? v).join("/");
for (const [n, h, want] of [["1 the first case", link({}), /3 minutes\. 35 stations come back/], ["2 held 4 in the link", link({ 9: 4 }), /3 minutes\. 35 stations come back/], ["3 one minute late", link({ 4: 1 }), /Nobody/], ["4 fifteen late", link({ 4: 15 }), REAL], ["5 delay of 0", link({ 4: 0 }), BAD],
  ["6 delay of 99", link({ 4: 99 }), BAD], ["7 a train that does not exist", link({ 2: 999 }), BAD], ["8 a night before the timetable", link({ 0: "2026-12-26" }), BAD], ["9 a night after it", link({ 0: "2030-01-01" }), BAD], ["10 a date that does not exist", link({ 0: "2027-02-31" }), BAD], ["11 a cutoff of 99:99", link({ 1: "99:99" }), BAD], ["12 a link cut short", "#2027-01-23/24:05", /3 minutes\. 35 stations come back/], ["13 plain words after the #", "#hello", /3 minutes\. 35 stations come back/]]) {
  const p = await page(h), t = await h1(p); check(n, want.test(t), t); await p.close(); }
const p = await page(); await p.click("nav button:nth-child(4)"); await done(p);
const set = async (s, v) => { await p.$eval(s, (e, v) => { e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); }, v); await done(p); };
const date = ".picker input[type=date]", late = ".picker input[type=range]", train = ".picker .wide select";
for (const [n, f] of [["14 a weekday", () => set(date, "2027-02-10")], ["15 a Sunday, 12 late", async () => { await set(date, "2027-02-14"); await set(late, 12); }], ["16 the last train on the list", async () => { await p.select(train, await p.$eval(train + " option:last-child", e => e.value)); await done(p); }],
  ["17 a holiday", () => set(date, "2027-05-31")], ["18 a Saturday, first train, 15 late", async () => { await set(date, "2027-03-13"); await p.select(train, await p.$eval(train + " option", e => e.value)); await done(p); await set(late, 15); }], ["19 an empty date", () => set(date, "")], ["20 a date years away", () => set(date, "2040-01-01")]]) {
  await f(); const t = await h1(p); check(n, REAL.test(t) && !/undefined|NaN/.test(await p.$eval("main", e => e.textContent)), t); }
check("no console errors", !said.length, said.join("; ")); await browser.close(); process.exit(bad ? 1 : 0);
